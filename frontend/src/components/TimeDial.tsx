import { setCity, useCity } from "../lib/city";
import { useMinute } from "./DayScene";

const clock = (h: number) => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };

/** Drag through the day and watch the light change. "Now" hands it back to the real clock. */
export default function TimeDial() {
  const { hour, ready } = useCity();
  const now = useMinute(), live = now.getHours() + now.getMinutes() / 60, h = hour ?? live;
  if (!ready) return null;
  return (
    <div className="timedial">
      <output>{clock(h)}</output>
      <input type="range" min="0" max="23.95" step="0.05" value={h} aria-label="Time of day in the 3D view" aria-valuetext={clock(h)} onChange={(e) => setCity({ hour: Number(e.target.value) })} />
      <button onClick={() => setCity({ hour: null })} disabled={hour === null}>Now</button>
    </div>
  );
}
