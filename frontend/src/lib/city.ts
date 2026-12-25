import { useSyncExternalStore } from "react";

/** Small bridge between pages and the 3D city, so either can change without knowing about the other. */
export interface CityState { hour: number | null; badges: Record<string, string>; ready: boolean }
let state: CityState = { hour: null, badges: {}, ready: false };
const subs = new Set<() => void>();
export function setCity(patch: Partial<CityState>) { state = { ...state, ...patch }; subs.forEach((f) => f()); }
export function setBadge(to: string, text: string | null) {
  if ((state.badges[to] ?? null) === text) return;
  const badges = { ...state.badges }; if (text) badges[to] = text; else delete badges[to]; setCity({ badges });
}
export const useCity = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => state);

const PARTY = "marcon:celebrate";
export const celebrate = () => window.dispatchEvent(new CustomEvent(PARTY));
export const onCelebrate = (fn: () => void) => { window.addEventListener(PARTY, fn); return () => window.removeEventListener(PARTY, fn); };
