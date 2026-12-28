import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { useStreamBuffer } from "@/contexts/StreamBufferContext";
import { useSpotUiState } from "@/utils/spotStore";
import { cleanSongTitle, SongTitle } from "@/utils/songTitle";
import { canAskForTitle, readStreamTitle } from "@/utils/icyTitle";

/** How often the current title is read again while the station plays. */
const REFRESH_MS = 30_000;
/** First read shortly after playback started, so it never competes with it. */
const FIRST_READ_MS = 3_000;

interface NowPlayingContextType {
  /** Song to show for the station being played, or null (unknown, paused, time-shifted) */
  song: SongTitle | null;
}

const NowPlayingContext = createContext<NowPlayingContextType>({ song: null });

export function NowPlayingProvider({ children }: { children: React.ReactNode }) {
  const { currentStation, isPlaying } = usePlayer();
  const { isLive } = useStreamBuffer();
  const { spotPlaying } = useSpotUiState();
  const [current, setCurrent] = useState<(SongTitle & { stationId: string }) | null>(null);

  const stationId = currentStation?.id ?? null;
  const stationName = currentStation?.name ?? "";
  const streamUrl = currentStation?.streamUrl ?? "";
  // The title read from the station is the live one: while listening in the past it would be wrong.
  const active = isPlaying && isLive && !spotPlaying && !!stationId;

  useEffect(() => {
    setCurrent(null);
    if (!active || !stationId || typeof window === "undefined") return;
    if (!canAskForTitle(streamUrl, window.location.protocol)) return;

    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let reading = false;

    const schedule = (delay: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(read, delay);
    };

    const read = async () => {
      if (controller.signal.aborted || reading) return;
      // Nobody is looking: wait for the page to come back instead of using data.
      if (document.visibilityState === "hidden") return;
      reading = true;
      const result = await readStreamTitle(streamUrl, controller.signal);
      reading = false;
      if (controller.signal.aborted) return;
      // No title on this station: stop asking until another station is played.
      if (result.status === "unavailable") return;
      const cleaned = cleanSongTitle(result.raw, stationName);
      setCurrent(prev => {
        if (!cleaned) return null;
        return prev && prev.display === cleaned.display ? prev : { ...cleaned, stationId };
      });
      schedule(REFRESH_MS);
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") schedule(500);
    };
    document.addEventListener("visibilitychange", onVisible);
    schedule(FIRST_READ_MS);

    return () => {
      controller.abort();
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [active, stationId, stationName, streamUrl]);

  const song = useMemo<SongTitle | null>(() => {
    if (!active || !current || current.stationId !== stationId) return null;
    return { artist: current.artist, title: current.title, display: current.display };
  }, [active, current, stationId]);

  const value = useMemo(() => ({ song }), [song]);
  return <NowPlayingContext.Provider value={value}>{children}</NowPlayingContext.Provider>;
}

export function useNowPlaying(): NowPlayingContextType {
  return useContext(NowPlayingContext);
}
