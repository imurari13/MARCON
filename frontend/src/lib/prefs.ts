/** Interface preferences stored on this device. Shared by the top bar theme toggle and the Preferences page. */
export type Theme = "midnight" | "daylight" | "calm";
export type Density = "comfortable" | "compact";
export type Festival = "christmas" | "diwali" | "standard";
export interface Preferences { theme: Theme; density: Density; reduceMotion: boolean; focusMode: boolean; festival: Festival; city: boolean }

const KEY = "marcon.interface-preferences";
const EVENT = "marcon:preferences";
export const DEFAULT_PREFERENCES: Preferences = { theme: "daylight", density: "comfortable", reduceMotion: false, focusMode: false, festival: "standard", city: true };

export function readPreferences(): Preferences {
  try { return { ...DEFAULT_PREFERENCES, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }; }
  catch { return DEFAULT_PREFERENCES; }
}

/** Applies preferences to <html> and persists them; other listeners are told so they can re-read. */
export function applyPreferences(p: Preferences, persist = true) {
  const root = document.documentElement;
  root.dataset.theme = p.theme;
  root.dataset.density = p.density;
  root.dataset.focus = String(p.focusMode);
  root.dataset.festival = p.festival;
  root.classList.toggle("user-reduce-motion", p.reduceMotion);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = p.theme === "daylight" ? "#f4eff1" : p.theme === "calm" ? "#101f28" : "#150a10";
  if (!persist) return;
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function updatePreferences(patch: Partial<Preferences>) { applyPreferences({ ...readPreferences(), ...patch }); }

export function onPreferencesChange(fn: () => void) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
