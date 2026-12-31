/**
 * Startup watchdog for a live stream.
 *
 * Some browsers (Edge on Windows in particular) need well over 10 seconds of
 * received MP3 data before they report the stream as playable. Tearing the
 * connection down while it is still loading throws that data away and the
 * station never starts, so a loading stream is left alone until the hard limit.
 */
export const STARTUP_CHECK_MS = 5_000;
export const STARTUP_RETRY_AFTER_MS = 10_000;
export const STARTUP_MAX_MS = 70_000;
export const STARTUP_NOTICE_AFTER_MS = 10_000;

/** HTMLMediaElement.NETWORK_LOADING */
const NETWORK_LOADING = 2;
/** HTMLMediaElement.HAVE_FUTURE_DATA */
const HAVE_FUTURE_DATA = 3;

export type StartupAction = "done" | "wait" | "retry" | "giveUp";

export function nextStartupAction(input: {
  elapsedMs: number;
  readyState: number;
  networkState: number;
  retried: boolean;
  dead: boolean;
}): StartupAction {
  const { elapsedMs, readyState, networkState, retried, dead } = input;
  if (dead || readyState >= HAVE_FUTURE_DATA) return "done";
  if (elapsedMs >= STARTUP_MAX_MS) return "giveUp";
  // The browser is still downloading: never cut a connection that is loading.
  if (networkState === NETWORK_LOADING) return "wait";
  // Nothing is being loaded any more: one fresh connection, then keep waiting.
  if (!retried && elapsedMs >= STARTUP_RETRY_AFTER_MS) return "retry";
  return "wait";
}
