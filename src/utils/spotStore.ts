import { useSyncExternalStore } from "react";

/** UI state of the Radio Sphere audio message, shared with the player bars. */
export interface SpotUiState {
  /** True while the message itself is on air. */
  spotPlaying: boolean;
  /** Card shown after the message: delayed resume worked ("tbm") or not ("live"). */
  card: null | "tbm" | "live";
}

let state: SpotUiState = { spotPlaying: false, card: null };
const SERVER_STATE: SpotUiState = { spotPlaying: false, card: null };
const listeners = new Set<() => void>();

export function setSpotUiState(patch: Partial<SpotUiState>): void {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

export function useSpotUiState(): SpotUiState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}
