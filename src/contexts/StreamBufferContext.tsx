import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from "react";
import { usePlayer } from "@/contexts/PlayerContext";
import { globalAudio } from "@/contexts/PlayerContext";
import { useTranslation } from "@/contexts/LanguageContext";
import { toast } from "sonner";

interface TimestampedChunk {
  data: Uint8Array;
  time: number;
  byteOffset: number;
}

interface StreamBufferContextType {
  bufferSeconds: number;
  isRecording: boolean;
  recordingDuration: number;
  isLive: boolean;
  canSeekBack: boolean;
  bufferAvailable: boolean;
  recordingAvailable: boolean;
  currentSeekOffsetSeconds: number;
  startRecording: () => void;
  stopRecording: () => Promise<{ blob: Blob; fileName: string } | null>;
  seekBack: (seconds: number) => void;
  returnToLive: () => void;
  /** True while playback runs slightly behind live after the Radio Sphere message. */
  isPromoDelay: boolean;
  /**
   * Continuous delayed playback from what was recorded at `fromTime` (ms epoch):
   * the programme resumes where it was interrupted and stays that far behind
   * live, without any jump. Returns false when this station/browser cannot do it.
   */
  resumeDelayedFrom: (fromTime: number) => boolean;
  /** Reconnect to the live stream and play it. */
  resumeLive: () => void;
  /** Point the player back at the live stream without starting playback. */
  parkOnLive: () => void;
}

/** State of the continuous delayed playback (Media Source Extensions). */
interface DelayedPlayback {
  ms: MediaSource;
  sb: SourceBuffer | null;
  queue: Uint8Array[];
  url: string;
  lastTime: number;
  lastProgressAt: number;
  pausedSince: number;
}

function mseMimeFor(mime: string): string {
  const m = mime.toLowerCase();
  if (m === "audio/aacp" || m === "audio/x-aac") return "audio/aac";
  if (m === "audio/mp3" || m === "audio/x-mpeg") return "audio/mpeg";
  return m;
}

const StreamBufferContext = createContext<StreamBufferContextType | null>(null);

export function useStreamBuffer() {
  const ctx = useContext(StreamBufferContext);
  if (!ctx) throw new Error("useStreamBuffer must be inside StreamBufferProvider");
  return ctx;
}

const MAX_BUFFER_DURATION = 5 * 60;
const MAX_RECORDING_DURATION = 10 * 60;
const MAX_BUFFER_BYTES = 5 * 60 * 20 * 1024;

export function StreamBufferProvider({ children }: { children: React.ReactNode }) {
  const { currentStation, isPlaying } = usePlayer();
  const { t } = useTranslation();

  const chunksRef = useRef<TimestampedChunk[]>([]);
  const totalBytesRef = useRef(0);
  const cumulativeBytesRef = useRef(0);
  const recordingStartIdxRef = useRef(-1);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const seekBlobUrlRef = useRef<string | null>(null);
  const stationIdRef = useRef<string | null>(null);
  const fetchControllerRef = useRef<AbortController | null>(null);
  const fetchStartedForRef = useRef<string | null>(null);
  const bufferAvailableRef = useRef(false);
  const detectedMimeRef = useRef("audio/mpeg");
  const delayedRef = useRef<DelayedPlayback | null>(null);
  const delayedFallbackRef = useRef<() => void>(() => {});

  const [bufferSeconds, setBufferSeconds] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [isLive, setIsLive] = useState(true);
  const [bufferAvailable, setBufferAvailable] = useState(false);
  const [recordingAvailable, setRecordingAvailable] = useState(false);
  const [currentSeekOffsetSeconds, setCurrentSeekOffsetSeconds] = useState(0);
  const [isPromoDelay, setIsPromoDelay] = useState(false);

  const teardownDelayed = useCallback(() => {
    const d = delayedRef.current;
    if (!d) return;
    delayedRef.current = null;
    try { URL.revokeObjectURL(d.url); } catch { /* noop */ }
    setIsPromoDelay(false);
  }, []);

  // Feed the delayed player: append what the recording connection received,
  // and drop what was already played so memory stays flat.
  const pumpDelayed = useCallback(() => {
    const d = delayedRef.current;
    if (!d || !d.sb || d.sb.updating || d.ms.readyState !== "open") return;
    try {
      const t = globalAudio.currentTime;
      const b = d.sb.buffered;
      if (b.length > 0 && t - b.start(0) > 60) {
        d.sb.remove(b.start(0), t - 20);
        return; // 'updateend' pumps again
      }
      if (d.queue.length === 0) return;
      let total = 0;
      for (const q of d.queue) total += q.byteLength;
      const merged = new Uint8Array(total);
      let off = 0;
      for (const q of d.queue) { merged.set(q, off); off += q.byteLength; }
      d.queue = [];
      d.sb.appendBuffer(merged);
    } catch (e) {
      console.warn("[StreamBuffer] Delayed playback failed, back to live:", e);
      delayedFallbackRef.current();
    }
  }, []);

  const clearBuffer = useCallback(() => {
    teardownDelayed();
    chunksRef.current = [];
    totalBytesRef.current = 0;
    cumulativeBytesRef.current = 0;
    setBufferSeconds(0);
    setIsRecording(false);
    setRecordingDuration(0);
    setIsLive(true);
    setCurrentSeekOffsetSeconds(0);
    setBufferAvailable(false);
    recordingStartIdxRef.current = -1;
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    bufferAvailableRef.current = false;
    if (seekBlobUrlRef.current) {
      URL.revokeObjectURL(seekBlobUrlRef.current);
      seekBlobUrlRef.current = null;
    }
  }, [teardownDelayed]);

  const trimBuffer = useCallback(() => {
    while (totalBytesRef.current > MAX_BUFFER_BYTES && chunksRef.current.length > 0) {
      const removed = chunksRef.current.shift()!;
      totalBytesRef.current -= removed.data.byteLength;
      if (recordingStartIdxRef.current > 0) {
        recordingStartIdxRef.current--;
      } else if (recordingStartIdxRef.current === 0) {
        recordingStartIdxRef.current = 0;
      }
    }
  }, []);

  const updateBufferSeconds = useCallback(() => {
    const chunks = chunksRef.current;
    if (chunks.length < 2) {
      setBufferSeconds(0);
      return;
    }
    const duration = (chunks[chunks.length - 1].time - chunks[0].time) / 1000;
    setBufferSeconds(Math.min(duration, MAX_BUFFER_DURATION));
  }, []);

  const stopFetch = useCallback(() => {
    if (fetchControllerRef.current) {
      fetchControllerRef.current.abort();
      fetchControllerRef.current = null;
    }
  }, []);

  const startFetch = useCallback(async (streamUrl: string) => {
    stopFetch();
    const controller = new AbortController();
    fetchControllerRef.current = controller;

    console.log("[StreamBuffer] Connexion directe au flux (pas de proxy) :", streamUrl);

    try {
      const response = await fetch(streamUrl, {
        signal: controller.signal,
        headers: { 'Accept': '*/*' },
      });

      if (!response.ok || !response.body) {
        console.error("[StreamBuffer] Échec du fetch direct. Status:", response.status);
        setBufferAvailable(false);
        setRecordingAvailable(false);
        return;
      }

      const contentType = response.headers.get('Content-Type') || 'audio/mpeg';
      detectedMimeRef.current = contentType.split(';')[0].trim();
      console.log("[StreamBuffer] Flux connecté. MIME:", detectedMimeRef.current);

      const reader = response.body.getReader();

      const readLoop = async () => {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value || value.byteLength === 0) continue;

            const chunk: TimestampedChunk = {
              data: value,
              time: Date.now(),
              byteOffset: cumulativeBytesRef.current,
            };
            cumulativeBytesRef.current += value.byteLength;
            chunksRef.current.push(chunk);
            totalBytesRef.current += value.byteLength;

            if (!bufferAvailableRef.current) {
              bufferAvailableRef.current = true;
              setBufferAvailable(true);
            }

            trimBuffer();
            updateBufferSeconds();

            const delayed = delayedRef.current;
            if (delayed) {
              delayed.queue.push(value);
              pumpDelayed();
            }
          }
        } catch (err: any) {
          // On ignore les erreurs d'annulation normales
        }
        // The recording connection ended: delayed playback has nothing left to play.
        if (!controller.signal.aborted && delayedRef.current) delayedFallbackRef.current();
      };
      readLoop();
    } catch (e: any) {
      if (e.name !== 'AbortError') {
        console.error("[StreamBuffer] Erreur lors du fetch direct :", e);
      }
      setBufferAvailable(false);
      setRecordingAvailable(false);
    }
  }, [stopFetch, trimBuffer, updateBufferSeconds, pumpDelayed]);

  // Surveillance de la station pour lancer le fetch
  useEffect(() => {
    const stationId = currentStation?.id ?? null;

    if (!currentStation?.streamUrl) {
      stopFetch();
      clearBuffer();
      stationIdRef.current = null;
      return;
    }

    if (stationId !== stationIdRef.current) {
      stationIdRef.current = stationId;
      fetchStartedForRef.current = null;
      stopFetch();
      clearBuffer();
    }

    // Wait until the station is actually playing before opening the recording
    // connection, so playback never competes with it at startup.
    if (isPlaying && fetchStartedForRef.current !== stationId) {
      console.log("[StreamBuffer] Station en lecture, démarrage du fetch direct.");
      fetchStartedForRef.current = stationId;
      startFetch(currentStation.streamUrl);
    }
  }, [currentStation?.id, currentStation?.streamUrl, isPlaying, startFetch, stopFetch, clearBuffer]);

  useEffect(() => {
    return () => {
      if (seekBlobUrlRef.current) URL.revokeObjectURL(seekBlobUrlRef.current);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, []);

  const startRecording = useCallback(() => {
    if (!bufferAvailable || chunksRef.current.length === 0) return;
    if (!isLive && currentSeekOffsetSeconds > 0) {
      const now = Date.now();
      const targetTime = now - currentSeekOffsetSeconds * 1000;
      let startIdx = 0;
      for (let i = 0; i < chunksRef.current.length; i++) {
        if (chunksRef.current[i].time >= targetTime) {
          startIdx = i;
          break;
        }
      }
      recordingStartIdxRef.current = startIdx;
    } else {
      recordingStartIdxRef.current = chunksRef.current.length - 1;
    }
    setIsRecording(true);
    setRecordingDuration(0);
    const startTime = Date.now();
    recordingTimerRef.current = setInterval(() => {
      setRecordingDuration(Math.floor((Date.now() - startTime) / 1000));
    }, 1000);
    toast.success(t("player.recordingStarted"));
  }, [t, bufferAvailable, isLive, currentSeekOffsetSeconds]);

  const stopRecording = useCallback(async (): Promise<{ blob: Blob; fileName: string } | null> => {
    if (!isRecording) return null;
    setIsRecording(false);
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
    if (recordingStartIdxRef.current < 0) return null;
    const chunks = chunksRef.current;
    const startIdx = Math.max(0, recordingStartIdxRef.current);
    const recordedChunks = chunks.slice(startIdx);
    recordingStartIdxRef.current = -1;
    if (recordedChunks.length === 0) return null;

    const parts: BlobPart[] = [];
    for (const c of recordedChunks) parts.push(new Uint8Array(c.data));
    const mime = detectedMimeRef.current;
    const blob = new Blob(parts, { type: mime });
    let ext = 'mp3';
    if (mime.includes('aac') || mime.includes('mp4')) ext = 'aac';
    else if (mime.includes('ogg')) ext = 'ogg';
    else if (mime.includes('flac')) ext = 'flac';

    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    const stationName = (currentStation?.name ?? 'Station').replace(/[^a-zA-Z0-9À-ÿ\s-]/g, '').replace(/\s+/g, '_').slice(0, 40);
    const fileName = `RadioSphere_${stationName}_${dateStr}_${timeStr}.${ext}`;
    toast.success(t("player.recordingStopped"));
    setRecordingDuration(0);
    return { blob, fileName };
  }, [isRecording, currentStation?.name, t]);

  const returnToLiveInternal = useCallback(() => {
    teardownDelayed();
    if (seekBlobUrlRef.current) {
      URL.revokeObjectURL(seekBlobUrlRef.current);
      seekBlobUrlRef.current = null;
    }
    const streamUrl = currentStation?.streamUrl;
    if (streamUrl) {
      console.log("[StreamBuffer] Retour au direct via URL directe :", streamUrl);
      globalAudio.pause();
      globalAudio.src = streamUrl;
      globalAudio.load();
      globalAudio.play().catch(() => {});
    }
    setIsLive(true);
    setCurrentSeekOffsetSeconds(0);
  }, [currentStation?.streamUrl, teardownDelayed]);

  const parkOnLive = useCallback(() => {
    teardownDelayed();
    if (seekBlobUrlRef.current) {
      URL.revokeObjectURL(seekBlobUrlRef.current);
      seekBlobUrlRef.current = null;
    }
    const streamUrl = currentStation?.streamUrl;
    if (streamUrl && globalAudio.src && globalAudio.src.startsWith("blob:")) {
      globalAudio.pause();
      globalAudio.src = streamUrl;
    }
    setIsLive(true);
    setCurrentSeekOffsetSeconds(0);
  }, [currentStation?.streamUrl, teardownDelayed]);

  // Any failure of the delayed playback falls back to the live stream; when
  // the player is paused (user pause, Cast), it must not start playing again.
  useEffect(() => {
    delayedFallbackRef.current = () => {
      if (globalAudio.paused) parkOnLive();
      else returnToLiveInternal();
    };
  }, [parkOnLive, returnToLiveInternal]);

  const resumeDelayedFrom = useCallback((fromTime: number): boolean => {
    try {
      const MS = (window as unknown as { MediaSource?: typeof MediaSource }).MediaSource;
      if (!MS || !bufferAvailableRef.current) return false;
      const mime = mseMimeFor(detectedMimeRef.current);
      if (!MS.isTypeSupported(mime)) return false;

      const chunks = chunksRef.current;
      if (chunks.length < 2) return false;
      // The recording must reach back to the interruption.
      if (chunks[0].time > fromTime + 2000) return false;
      let startIdx = -1;
      for (let i = 0; i < chunks.length; i++) {
        if (chunks[i].time >= fromTime) { startIdx = i; break; }
      }
      if (startIdx < 0) return false;

      teardownDelayed();
      if (seekBlobUrlRef.current) {
        URL.revokeObjectURL(seekBlobUrlRef.current);
        seekBlobUrlRef.current = null;
      }

      const ms = new MS();
      const url = URL.createObjectURL(ms);
      const now = Date.now();
      const d: DelayedPlayback = {
        ms, sb: null, url,
        queue: chunks.slice(startIdx).map((c) => c.data),
        lastTime: 0, lastProgressAt: now, pausedSince: 0,
      };
      delayedRef.current = d;
      ms.addEventListener("sourceopen", () => {
        if (delayedRef.current !== d) return;
        try {
          d.sb = ms.addSourceBuffer(mime);
          d.sb.addEventListener("updateend", pumpDelayed);
          d.sb.addEventListener("error", () => {
            if (delayedRef.current === d) delayedFallbackRef.current();
          });
          pumpDelayed();
        } catch (e) {
          console.warn("[StreamBuffer] Delayed playback unavailable, back to live:", e);
          if (delayedRef.current === d) delayedFallbackRef.current();
        }
      }, { once: true });

      console.log("[StreamBuffer] Reprise en différé continu, retard ≈", Math.round((now - chunks[startIdx].time) / 1000), "s");
      globalAudio.pause();
      globalAudio.src = url;
      globalAudio.load();
      globalAudio.play().catch(() => {});
      setIsLive(false);
      setCurrentSeekOffsetSeconds(Math.round((now - chunks[startIdx].time) / 1000));
      setIsPromoDelay(true);
      return true;
    } catch (e) {
      console.warn("[StreamBuffer] Delayed playback could not start:", e);
      teardownDelayed();
      return false;
    }
  }, [pumpDelayed, teardownDelayed]);

  // Watchdog of the delayed playback: it is skipped by the player's own
  // heartbeat (blob: source), so a stall or a long pause is handled here.
  useEffect(() => {
    if (!isPromoDelay) return;
    const id = setInterval(() => {
      const d = delayedRef.current;
      if (!d) return;
      const now = Date.now();
      if (!globalAudio.src || !globalAudio.src.startsWith("blob:")) {
        // The player was reloaded elsewhere (Cast, recovery): just forget the delay.
        teardownDelayed();
        setIsLive(true);
        setCurrentSeekOffsetSeconds(0);
        return;
      }
      if (globalAudio.paused) {
        if (!d.pausedSince) d.pausedSince = now;
        else if (now - d.pausedSince > 5000) parkOnLive();
        return;
      }
      d.pausedSince = 0;
      if (globalAudio.currentTime !== d.lastTime) {
        d.lastTime = globalAudio.currentTime;
        d.lastProgressAt = now;
      } else if (now - d.lastProgressAt > 10000) {
        console.warn("[StreamBuffer] Delayed playback stalled, back to live");
        returnToLiveInternal();
      }
    }, 2000);
    return () => clearInterval(id);
  }, [isPromoDelay, parkOnLive, returnToLiveInternal, teardownDelayed]);

  // A pause during the delayed playback ends it: the next play is live.
  useEffect(() => {
    if (isPromoDelay && !isPlaying) parkOnLive();
  }, [isPromoDelay, isPlaying, parkOnLive]);

  const seekBack = useCallback((seconds: number) => {
    if (seconds <= 0) {
      returnToLiveInternal();
      return;
    }
    const chunks = chunksRef.current;
    if (chunks.length < 2) return;
    teardownDelayed();
    const now = Date.now();
    const targetTime = now - seconds * 1000;
    let startIdx = 0;
    for (let i = 0; i < chunks.length; i++) {
      if (chunks[i].time >= targetTime) {
        startIdx = i;
        break;
      }
    }
    const selectedChunks = chunks.slice(startIdx);
    if (selectedChunks.length === 0) return;

    const parts: BlobPart[] = [];
    for (const c of selectedChunks) parts.push(new Uint8Array(c.data));
    const blob = new Blob(parts, { type: detectedMimeRef.current });
    if (seekBlobUrlRef.current) URL.revokeObjectURL(seekBlobUrlRef.current);
    const blobUrl = URL.createObjectURL(blob);
    seekBlobUrlRef.current = blobUrl;
    const actualOffset = (now - selectedChunks[0].time) / 1000;
    setCurrentSeekOffsetSeconds(Math.round(actualOffset));
    globalAudio.pause();
    globalAudio.src = blobUrl;
    globalAudio.load();
    globalAudio.play().catch(() => {});
    setIsLive(false);
  }, [returnToLiveInternal, teardownDelayed]);

  const returnToLive = useCallback(() => {
    if (isLive) return;
    returnToLiveInternal();
  }, [isLive, returnToLiveInternal]);

  const canSeekBack = bufferAvailable && bufferSeconds > 2;

  useEffect(() => {
    setRecordingAvailable(bufferAvailable);
  }, [bufferAvailable]);

  useEffect(() => {
    const handleBlobEnded = () => {
      if (!isLive && seekBlobUrlRef.current && globalAudio.src.startsWith('blob:')) {
        returnToLiveInternal();
      }
    };
    const handleBlobError = () => {
      if (globalAudio.src && globalAudio.src.startsWith('blob:')) {
        returnToLiveInternal();
      }
    };
    globalAudio.addEventListener('ended', handleBlobEnded);
    globalAudio.addEventListener('error', handleBlobError);
    return () => {
      globalAudio.removeEventListener('ended', handleBlobEnded);
      globalAudio.removeEventListener('error', handleBlobError);
    };
  }, [isLive, returnToLiveInternal]);

  return (
    <StreamBufferContext.Provider value={{
      bufferSeconds, isRecording, recordingDuration, isLive, canSeekBack,
      bufferAvailable, recordingAvailable, currentSeekOffsetSeconds,
      startRecording, stopRecording, seekBack, returnToLive,
      isPromoDelay, resumeDelayedFrom, resumeLive: returnToLiveInternal, parkOnLive,
    }}>
      {children}
    </StreamBufferContext.Provider>
  );
}
