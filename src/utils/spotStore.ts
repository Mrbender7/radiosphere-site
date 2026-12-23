import { useSyncExternalStore } from "react";

/** UI state of the Radio Sphere audio message, shared with the player bars. */
export interface SpotUiState {
  /** True while the message itself is on air. */
  spotPlaying: boolean;
  /** Card shown after the message: delayed resume worked ("tbm") or not ("live"). */
  card: null | "tbm" | "live";
  /** Test mode only (`?spot-test=1`): what the message is doing, shown on screen. */
  testStatus: string | null;
}

let state: SpotUiState = { spotPlaying: false, card: null, testStatus: null };
const SERVER_STATE: SpotUiState = { spotPlaying: false, card: null, testStatus: null };
const listeners = new Set<() => void>();

export function setSpotUiState(patch: Partial<SpotUiState>): void {
  if ((Object.keys(patch) as (keyof SpotUiState)[]).every((k) => state[k] === patch[k])) return;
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
