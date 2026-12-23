import { useEffect, useMemo, useRef, useCallback } from "react";
import { X } from "lucide-react";
import { usePlayer, globalAudio } from "@/contexts/PlayerContext";
import { useStreamBuffer } from "@/contexts/StreamBufferContext";
import { useSleepTimer } from "@/contexts/SleepTimerContext";
import { useTranslation } from "@/contexts/LanguageContext";
import { isAndroid, isCapacitorNative, isInAppBrowser } from "@/utils/inAppBrowser";
import { safeGetItem, safeSetItem } from "@/utils/safeStorage";
import { umamiTrack } from "@/utils/umamiTracking";
import { setSpotUiState, useSpotUiState } from "@/utils/spotStore";
import {
  SPOT_AFTER_SECONDS,
  SPOT_LAST_DATE_KEY,
  SPOT_OPTOUT_KEY,
  SPOT_TEST_AFTER_SECONDS,
  SPOT_TEST_KEY,
  SPOT_TEST_MIN_STATION_SECONDS,
  localDateKey,
  shouldPlaySpot,
  spotFileForLanguage,
} from "@/utils/promoSpot";

const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.fhm.radiosphere&referrer=utm_source%3Dradiosphere.be%26utm_medium%3Dspot-card";
/** The recording is downloaded this long before it is due. */
const PRELOAD_LEAD_SECONDS = 60;
/** The message must be audible within this delay, else straight back to live. */
const START_TIMEOUT_MS = 3000;
const MAX_SPOT_MS = 30000;
/** Delay before the card, to know whether the delayed resume really holds. */
const CARD_DELAY_MS = 4000;

function readTestMode(): boolean {
  try {
    if (new URLSearchParams(window.location.search).get("spot-test") === "1") {
      sessionStorage.setItem(SPOT_TEST_KEY, "1");
      return true;
    }
    return sessionStorage.getItem(SPOT_TEST_KEY) === "1";
  } catch {
    return false;
  }
}

/** Seconds of audio the player has received but not played yet. */
function playerLagSeconds(audio: HTMLAudioElement): number {
  try {
    const b = audio.buffered;
    if (!b.length) return 0;
    const lag = b.end(b.length - 1) - audio.currentTime;
    return Number.isFinite(lag) ? Math.max(0, Math.min(lag, 30)) : 0;
  } catch {
    return 0;
  }
}

/**
 * Radio Sphere's own audio message (one per day, Android, after 9 minutes of
 * listening), followed by a card linking to the Android app. Rules live in
 * `src/utils/promoSpot.ts`.
 */
export function PromoSpot() {
  const { currentStation, isPlaying, isCasting } = usePlayer();
  const { isLive, isPromoDelay, resumeDelayedFrom, resumeLive, parkOnLive } = useStreamBuffer();
  const { isActive: sleepActive, remainingSeconds } = useSleepTimer();
  const { language, t } = useTranslation();
  const { card, testStatus } = useSpotUiState();

  const testMode = useMemo(readTestMode, []);
  const realDevice = useMemo(() => ({
    android: isAndroid(),
    embedded: isInAppBrowser() || isCapacitorNative(),
  }), []);
  // Test mode runs everywhere, so the message can be tried on a computer.
  const eligibleDevice = testMode || (realDevice.android && !realDevice.embedded);
  /** Test mode only: says on screen what the message is doing. */
  const report = useCallback((text: string) => {
    if (testMode) setSpotUiState({ testStatus: text });
  }, [testMode]);

  // Latest values for the timer and audio callbacks (avoids stale closures).
  const latest = useRef({ currentStation, isPlaying, isCasting, isLive, isPromoDelay, sleepActive, remainingSeconds, language, t, resumeDelayedFrom, resumeLive, parkOnLive });
  latest.current = { currentStation, isPlaying, isCasting, isLive, isPromoDelay, sleepActive, remainingSeconds, language, t, resumeDelayedFrom, resumeLive, parkOnLive };

  const phaseRef = useRef<"idle" | "spot" | "done">("idle");
  const listenedRef = useRef(0);
  const stationSecondsRef = useRef(0);
  const stationIdRef = useRef<string | null>(null);
  const spotUrlRef = useRef<string | null>(null);
  const fetchingRef = useRef(false);
  const cleanupRef = useRef<() => void>(() => {});
  const spotStationIdRef = useRef<string | null>(null);
  const cardTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const preload = useCallback(async () => {
    fetchingRef.current = true;
    try {
      const res = await fetch(spotFileForLanguage(latest.current.language));
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      spotUrlRef.current = URL.createObjectURL(new Blob([blob], { type: "audio/mpeg" }));
    } catch {
      // No message today rather than a broken one; listening goes on untouched.
      phaseRef.current = "done";
      umamiTrack("app-spot-failed", { reason: "download" });
      report("Message not played: recording could not be downloaded");
    }
  }, [report]);

  const start = useCallback(() => {
    const url = spotUrlRef.current;
    const station = latest.current.currentStation;
    if (!url || !station) return;
    phaseRef.current = "spot";
    spotStationIdRef.current = station.id;

    const audio = globalAudio;
    // What the listener hears is behind what the recording connection receives
    // by the player's own buffer: resume from there, so nothing is skipped.
    const fromTime = Date.now() - playerLagSeconds(audio) * 1000 - 300;
    const volume = audio.volume;
    if (!testMode) safeSetItem(SPOT_LAST_DATE_KEY, localDateKey());

    let savedMetadata: MediaMetadata | null = null;
    try {
      if ("mediaSession" in navigator) {
        savedMetadata = navigator.mediaSession.metadata;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: latest.current.t("spot.nowPlaying"),
          artist: "Radio Sphere",
          artwork: [{ src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" }],
        });
      }
    } catch { /* noop */ }
    setSpotUiState({ spotPlaying: true, card: null });
    report("Message on air…");

    let started = false;
    let closed = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const onPlaying = () => { started = true; };
    const onEnded = () => finish(true, "ended");
    const onError = () => finish(false, "error");

    const close = (restoreMetadata: boolean) => {
      if (closed) return;
      closed = true;
      timers.forEach(clearTimeout);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
      audio.volume = volume;
      if (restoreMetadata && savedMetadata) {
        try { navigator.mediaSession.metadata = savedMetadata; } catch { /* noop */ }
      }
      setSpotUiState({ spotPlaying: false });
      cleanupRef.current = () => {};
    };
    cleanupRef.current = () => close(false);

    const finish = (ok: boolean, reason: string) => {
      if (closed) return;
      close(true);
      phaseRef.current = "done";
      const now = latest.current;
      let resumedDelayed = false;
      if (ok) resumedDelayed = now.resumeDelayedFrom(fromTime);
      // Never leave the listener in silence: anything else goes back to live.
      if (!resumedDelayed && audio.src && audio.src.startsWith("blob:")) now.resumeLive();

      if (!ok) {
        umamiTrack("app-spot-failed", { reason });
        report(`Message failed (${reason}), back to live`);
        return;
      }
      report(resumedDelayed ? "Message played, programme resumed where it stopped" : "Message played, programme resumed live");
      umamiTrack("app-spot-played", { lang: now.language, resume: resumedDelayed ? "tbm" : "live" });
      cardTimerRef.current = setTimeout(() => {
        const variant = latest.current.isPromoDelay ? "tbm" : "live";
        setSpotUiState({ card: variant });
        umamiTrack("app-spot-card-shown", { variant });
      }, CARD_DELAY_MS);
    };

    // Quick fade of the station, then the message on the same audio element
    // (same media session, so it also works with the screen locked).
    [0.66, 0.33, 0.05].forEach((k, i) => {
      timers.push(setTimeout(() => { audio.volume = volume * k; }, (i + 1) * 100));
    });
    timers.push(setTimeout(() => {
      if (closed) return;
      audio.addEventListener("playing", onPlaying);
      audio.addEventListener("ended", onEnded);
      audio.addEventListener("error", onError);
      audio.pause();
      audio.src = url;
      audio.load();
      audio.volume = volume;
      audio.play().catch(() => finish(false, "play-rejected"));
      timers.push(setTimeout(() => { if (!started) finish(false, "no-start"); }, START_TIMEOUT_MS));
      timers.push(setTimeout(() => finish(false, "too-long"), MAX_SPOT_MS));
    }, 400));
  }, [testMode, report]);

  // One-second clock: counts real listening time and decides when to play.
  useEffect(() => {
    if (!eligibleDevice) return;
    report("Start a station to begin");
    const id = setInterval(() => {
      if (phaseRef.current !== "idle") return;
      const s = latest.current;
      if (!s.isPlaying || !s.currentStation || globalAudio.paused) {
        if (listenedRef.current > 0) report(`Paused at ${listenedRef.current} s (counts only while a station plays)`);
        return;
      }
      if (s.currentStation.id !== stationIdRef.current) {
        stationIdRef.current = s.currentStation.id;
        stationSecondsRef.current = 0;
      }
      listenedRef.current += 1;
      stationSecondsRef.current += 1;

      const decision = shouldPlaySpot({
        listenedSeconds: listenedRef.current,
        stationSeconds: stationSecondsRef.current,
        isAndroid: realDevice.android,
        isEmbeddedBrowser: realDevice.embedded,
        optedOut: safeGetItem(SPOT_OPTOUT_KEY) === "1",
        lastPlayedDate: safeGetItem(SPOT_LAST_DATE_KEY),
        today: localDateKey(),
        playedThisVisit: false,
        isCasting: s.isCasting,
        isLive: s.isLive,
        sleepRemainingSeconds: s.sleepActive ? s.remainingSeconds : null,
        testMode,
      });
      if (decision === "never") {
        phaseRef.current = "done";
        return;
      }
      const after = testMode ? SPOT_TEST_AFTER_SECONDS : SPOT_AFTER_SECONDS;
      if (!spotUrlRef.current && !fetchingRef.current && listenedRef.current >= after - PRELOAD_LEAD_SECONDS) {
        void preload();
      }
      if (decision === "play" && spotUrlRef.current) {
        start();
      } else if (testMode) {
        const minStation = SPOT_TEST_MIN_STATION_SECONDS;
        if (listenedRef.current < after) report(`${listenedRef.current} / ${after} s of listening`);
        else if (stationSecondsRef.current < minStation) report(`Waiting for ${minStation} s on this station (${stationSecondsRef.current} s)`);
        else if (s.isCasting) report("Postponed: Chromecast in use");
        else if (!s.isLive) report("Postponed: TimeBack Machine rewind in use");
        else if (decision === "wait") report("Postponed: sleep timer about to end");
        else report("Downloading the recording…");
      }
    }, 1000);
    return () => clearInterval(id);
  }, [eligibleDevice, testMode, realDevice, preload, start, report]);

  // Pause or station change during the message: drop it.
  useEffect(() => {
    if (phaseRef.current !== "spot") return;
    const sameStation = currentStation?.id === spotStationIdRef.current;
    if (isPlaying && sameStation) return;
    cleanupRef.current();
    phaseRef.current = "done";
    umamiTrack("app-spot-failed", { reason: "interrupted" });
    report("Message dropped: paused or station changed");
    // Paused on the same station: the next play must be the live stream.
    if (sameStation) parkOnLive();
  }, [isPlaying, currentStation?.id, parkOnLive, report]);

  useEffect(() => () => {
    cleanupRef.current();
    if (cardTimerRef.current) clearTimeout(cardTimerRef.current);
    if (spotUrlRef.current) URL.revokeObjectURL(spotUrlRef.current);
  }, []);

  const testBadge = testMode && testStatus ? (
    <div
      role="status"
      data-testid="app-message-test"
      className="fixed z-[70] top-2 left-1/2 -translate-x-1/2 max-w-[92vw] rounded-full border border-primary/40 bg-card/95 backdrop-blur px-3 py-1.5 text-[11px] font-medium text-foreground shadow-lg pointer-events-none text-center"
      style={{ top: "calc(8px + env(safe-area-inset-top, 0px))" }}
    >
      Test · {testStatus}
    </div>
  ) : null;

  if (!card) return testBadge;

  const closeCard = () => {
    umamiTrack("app-spot-card-closed", { variant: card });
    setSpotUiState({ card: null });
  };
  const alreadyHaveApp = () => {
    safeSetItem(SPOT_OPTOUT_KEY, "1");
    umamiTrack("app-spot-optout", { variant: card });
    setSpotUiState({ card: null });
  };

  return (
    <>
    {testBadge}
    <div
      role="dialog"
      aria-label={t("spot.cardTitle")}
      data-testid="app-message-card"
      className="fixed z-[60] left-3 right-3 mx-auto max-w-md lg:left-auto lg:right-6 lg:mx-0 lg:bottom-28 animate-in fade-in slide-in-from-bottom-4 duration-500"
      style={{ bottom: "calc(132px + env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="relative rounded-2xl border border-primary/30 bg-card/95 backdrop-blur-xl p-4 shadow-2xl shadow-primary/20 overflow-hidden">
        <div className="absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-primary via-[hsl(280,80%,60%)] to-primary/0" />
        <button
          onClick={closeCard}
          aria-label={t("aria.close")}
          className="absolute top-2 end-2 p-1.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-start gap-3 pe-7">
          <img src="/hiro-ok.webp" alt="" aria-hidden="true" width={64} height={64} className="w-16 h-16 object-contain flex-shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-heading font-bold text-foreground">
              {card === "tbm" ? t("spot.cardTitle") : t("spot.cardTitleLive")}
            </p>
            {card === "tbm" && (
              <p className="text-xs text-foreground/90 leading-snug mt-1">{t("spot.cardTbm")}</p>
            )}
            <p className="text-xs text-muted-foreground leading-snug mt-1">{t("spot.cardApp")}</p>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 mt-3">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => umamiTrack("play-store-click", { location: "spot-card", variant: card })}
            className="inline-block hover:opacity-90 transition-opacity flex-shrink-0"
          >
            <img
              src="https://play.google.com/intl/en_us/badges/static/images/badges/en_badge_web_generic.png"
              alt="Get it on Google Play"
              className="h-12"
            />
          </a>
          <button
            onClick={alreadyHaveApp}
            className="text-[11px] text-muted-foreground underline underline-offset-2 hover:text-foreground transition-colors text-end"
          >
            {t("spot.haveApp")}
          </button>
        </div>
      </div>
    </div>
    </>
  );
}
