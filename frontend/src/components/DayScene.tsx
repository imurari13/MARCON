import { useEffect, useMemo, useState } from "react";

export type Phase = "dawn" | "day" | "dusk" | "night";

/** Which sky to paint for a local hour. */
export const phaseAt = (hour: number): Phase => (hour < 5 || hour >= 20 ? "night" : hour < 9 ? "dawn" : hour < 16 ? "day" : "dusk");

/** Re-renders once a minute so the sky and the sun keep moving while a page stays open. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = window.setInterval(() => setNow(new Date()), 60_000); return () => window.clearInterval(t); }, []);
  return now;
}

const toMinutes = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

/** 0 → 1 across the shift, or null outside it. Shifts that end past midnight are supported. */
export function shiftProgress(now: Date, start: string, end: string): number | null {
  const s = toMinutes(start), length = (toMinutes(end) - s + 1440) % 1440 || 1440;
  const gone = (now.getHours() * 60 + now.getMinutes() - s + 1440) % 1440;
  return gone <= length ? gone / length : null;
}

/** Outside the shift the sun waits at whichever end of the arc is nearer; at night the moon rests at the top. */
function waiting(now: Date, phase: Phase, start?: string, end?: string) {
  if (phase === "night" || !start || !end) return null;
  const mins = now.getHours() * 60 + now.getMinutes();
  const untilStart = (toMinutes(start) - mins + 1440) % 1440, sinceEnd = (mins - toMinutes(end) + 1440) % 1440;
  return { left: untilStart <= sinceEnd ? "0%" : "100%", top: "72%" };
}

/** Fixed star positions (percent of width / height, radius) so the sky never reshuffles between renders. */
const STARS = Array.from({ length: 64 }, (_, i) => ({ x: (i * 61.8034) % 100, y: (i * 37.7) % 62, r: 0.7 + ((i * 7) % 5) * 0.28 })).filter((s) => s.x > 46 || s.y < 11); // keep the text side clear

function Hill({ name, d }: { name: string; d: string }) {
  return <svg className={`hill ${name}`} viewBox="0 0 1200 200" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>;
}

/* ---------- the town: one window per person ---------- */
const CELL_W = 15, CELL_H = 19, GAP = 9;
type Plan = { cols: number; share: number; roof: "flat" | "pitch" | "mast" | "tank" | "step" };
const SMALL: Plan[] = [{ cols: 2, share: 0.22, roof: "pitch" }, { cols: 3, share: 0.5, roof: "mast" }, { cols: 2, share: 0.28, roof: "flat" }];
const MEDIUM: Plan[] = [
  { cols: 2, share: 0.1, roof: "pitch" }, { cols: 3, share: 0.26, roof: "tank" }, { cols: 2, share: 0.13, roof: "flat" },
  { cols: 3, share: 0.34, roof: "mast" }, { cols: 2, share: 0.17, roof: "step" },
];
const LARGE: Plan[] = [
  { cols: 3, share: 0.07, roof: "pitch" }, { cols: 4, share: 0.17, roof: "tank" }, { cols: 3, share: 0.09, roof: "flat" }, { cols: 5, share: 0.28, roof: "mast" },
  { cols: 3, share: 0.1, roof: "step" }, { cols: 4, share: 0.21, roof: "flat" }, { cols: 3, share: 0.08, roof: "pitch" },
];
const MAX_WINDOWS = 160;

/** Splits `total` windows over the buildings so the counts add up exactly. */
function allocate(total: number, plans: Plan[]): number[] {
  const counts = plans.map((p) => Math.floor(p.share * total));
  let left = total - counts.reduce((a, b) => a + b, 0);
  for (let i = 0; left > 0; i = (i + 1) % counts.length, left--) counts[i]!++;
  return counts;
}

export function Town({ total, lit }: { total: number; lit: number }) {
  const scene = useMemo(() => {
    const plans = total < 16 ? SMALL : total < 80 ? MEDIUM : LARGE;
    const counts = allocate(total, plans);
    // Light windows in a scattered but stable order rather than floor by floor.
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => ((a * 7919) % 104729) % 97 - ((b * 7919) % 104729) % 97 || a - b);
    const on = new Set(order.slice(0, Math.min(lit, total)));
    const floors = counts.map((n, i) => Math.max(2, Math.ceil(n / plans[i]!.cols)));
    const height = Math.max(...floors) * CELL_H + 58;
    let x = 4, index = 0;
    const buildings = plans.map((p, b) => {
      const w = p.cols * CELL_W + 12, h = floors[b]! * CELL_H + 24, left = x, top = height - h;
      x += w + GAP;
      const windows = Array.from({ length: counts[b]! }, (_, i) => {
        const id = index++;
        return { id, x: left + 9 + (i % p.cols) * CELL_W, y: top + 10 + Math.floor(i / p.cols) * CELL_H, on: on.has(id) };
      });
      return { ...p, w, h, left, top, windows, key: b };
    });
    return { buildings, width: x - GAP + 4, height };
  }, [total, lit]);

  return (
    <svg className="town" viewBox={`0 0 ${scene.width} ${scene.height}`} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      {scene.buildings.map((b) => (
        <g key={b.key}>
          <g className="town-roof">
            {b.roof === "pitch" && <path d={`M${b.left - 3} ${b.top + 1}L${b.left + b.w / 2} ${b.top - 17}L${b.left + b.w + 3} ${b.top + 1}Z`} />}
            {b.roof === "mast" && <path d={`M${b.left + b.w / 2 - 9} ${b.top + 1}v-7h18v7zM${b.left + b.w / 2 - 1} ${b.top - 5}v-22h2v22z`} />}
            {b.roof === "tank" && <path d={`M${b.left + 8} ${b.top + 1}v-7h2v-11q7 -6 14 0v11h2v7h-2v-6h-14v6z`} />}
            {b.roof === "step" && <path d={`M${b.left + b.w * 0.42} ${b.top + 1}v-11h${b.w * 0.58}v11z`} />}
          </g>
          <rect className="town-wall" x={b.left} y={b.top} width={b.w} height={b.h} />
          <rect className="town-shade" x={b.left + b.w - 5} y={b.top} width="5" height={b.h} />
          {b.windows.map((w) => <rect key={w.id} className={w.on ? "win on" : "win"} x={w.x} y={w.y} width="8" height="11" rx="1.5" style={w.on ? { animationDelay: `${(w.id % 24) * 35}ms` } : undefined} />)}
        </g>
      ))}
    </svg>
  );
}

/** Headcounts above MAX_WINDOWS are scaled down; the caption says how many people each window stands for. */
export function townScale(people: number) {
  const per = Math.max(1, Math.ceil(people / MAX_WINDOWS));
  return { per, windows: Math.ceil(people / per), litFor: (n: number) => Math.round(n / per) };
}

interface Props {
  /** `full` paints the sun's path and the town; `band` is the short strip behind page titles. */
  variant?: "full" | "band";
  start?: string;
  end?: string;
  town?: { total: number; lit: number };
}

/**
 * The picture behind MarcOn: a landscape that follows the real time of day. During a shift the sun
 * (or the moon, on night shifts) travels an arc from the start time to the end time.
 */
export default function DayScene({ variant = "full", start, end, town }: Props) {
  const now = useMinute();
  const phase = phaseAt(now.getHours());
  const t = start && end ? shiftProgress(now, start, end) : null;
  const at = t === null ? waiting(now, phase, start, end) : { left: `${50 - 50 * Math.cos(Math.PI * t)}%`, top: `${100 - 100 * Math.sin(Math.PI * t)}%` };
  const orb = phase === "night" ? "moon" : "sun";

  return (
    <div className={`scene ${variant} ${phase}`} aria-hidden="true">
      {(phase === "night" || phase === "dusk") && (
        <div className="stars">{STARS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2 }} />)}</div>
      )}
      {variant === "full" && start && end ? (
        <div className="arc">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M0 100A50 100 0 0 1 100 100" vectorEffect="non-scaling-stroke" /></svg>
          {at ? <span className={orb} style={at} /> : <span className={`${orb} resting`} />}
        </div>
      ) : <span className={`${orb} resting`} />}
      <svg className="cloud c1" viewBox="0 0 220 60"><path d="M22 58h176c16 0 20-22 2-25-4-19-30-22-41-9-12-28-54-29-64-3-16-10-37-1-37 15-21-3-52 8-36 22z" /></svg>
      <svg className="cloud c2" viewBox="0 0 220 60"><path d="M22 58h176c16 0 20-22 2-25-4-19-30-22-41-9-12-28-54-29-64-3-16-10-37-1-37 15-21-3-52 8-36 22z" /></svg>
      <Hill name="far" d={variant === "band" ? "M0 196C260 190 400 170 540 104S760 10 880 58s180 52 320-8V200H0Z" : "M0 120C90 60 170 40 270 90S430 150 540 84 740 10 860 66s190 60 340-6V200H0Z"} />
      <Hill name="mid" d={variant === "band" ? "M0 176c240 10 380-20 560-62s250-50 380-12 170 20 260-18V200H0Z" : "M0 92c130-54 250-30 370 22s260 40 400-20 290-50 430 10V200H0Z"} />
      {variant === "full" && town && town.total > 0 && <Town {...town} />}
      <Hill name="near" d="M0 62c200 30 380 18 570-2s400-52 630 4V200H0Z" />
      {variant === "full" && start && end && <div className="arc ends"><em className="arc-start">{start}</em><em className="arc-end">{end}</em></div>}
    </div>
  );
}
