import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { reduced } from "../lib/gsap";
import { Card } from "./ui";

export type Tone = "ok" | "warn" | "bad" | "accent" | "info" | "mute";
export interface Slice { label: string; value: number; tone?: Tone }

const TONES: Record<Tone, string> = { ok: "var(--c-ok)", warn: "var(--c-warn)", bad: "var(--c-bad)", accent: "var(--c-accent)", info: "var(--c-info)", mute: "var(--c-mute)" };
const FALLBACK = [TONES.accent, TONES.warn, TONES.info, TONES.ok, TONES.bad, TONES.mute];
const R = 74, LEN = Math.PI * 2 * R;

/** Donut with the total in the middle. It sweeps open once; hovering a slice or its row shows that value in the centre. */
export function PieChart({ slices, label }: { slices: Slice[]; label: string }) {
  const data = slices.map((s, i) => ({ ...s, color: s.tone ? TONES[s.tone] : FALLBACK[i % FALLBACK.length]! })).filter((s) => s.value > 0);
  const total = data.reduce((n, s) => n + s.value, 0);
  const key = data.map((s) => `${s.label}:${s.value}`).join("|");
  const [p, setP] = useState(reduced() ? 1 : 0);
  const [hot, setHot] = useState<number | null>(null);

  useEffect(() => {
    if (reduced()) { setP(1); return; }
    const o = { v: 0 };
    setP(0);
    const t = gsap.to(o, { v: 1, duration: 1.1, ease: "power3.out", onUpdate: () => setP(o.v) });
    return () => { t.kill(); };
  }, [key]);

  let acc = 0;
  const gap = data.length > 1 ? 3 : 0;
  const arcs = data.map((s, i) => {
    const from = (acc / total) * LEN; acc += s.value;
    const len = Math.max(0.5, (s.value / total) * LEN * p - gap);
    return <circle key={s.label} cx="100" cy="100" r={R} fill="none" stroke={s.color} strokeWidth={hot === i ? 34 : 26} strokeDasharray={`${len} ${LEN - len}`} strokeDashoffset={-from * p} transform="rotate(-90 100 100)"
      onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)} />;
  });
  const summary = total ? `${label}: ${data.map((s) => `${s.label} ${s.value}`).join(", ")}` : `${label}: no data yet`;
  const focus = hot === null ? null : data[hot];

  return (
    <div className="pie">
      <svg viewBox="0 0 200 200" role="img" aria-label={summary}>
        {total === 0 ? <circle cx="100" cy="100" r={R} fill="none" className="pie-none" strokeWidth="26" /> : arcs}
        <text x="100" y="94" className="pie-total">{focus ? focus.value : total}</text>
        <text x="100" y="128" className="pie-word">{focus ? focus.label : "total"}</text>
      </svg>
      {total === 0 ? <p className="mute pie-empty">No data yet</p> : (
        <ul className="pie-legend">
          {data.map((s, i) => (
            <li key={s.label} className={hot === i ? "on" : ""} onPointerEnter={() => setHot(i)} onPointerLeave={() => setHot(null)}>
              <i style={{ background: s.color }} /><span>{s.label}</span><b>{s.value}</b><small>{Math.round((s.value / total) * 100)}%</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const PieCard = ({ title, slices }: { title: string; slices: Slice[] }) => (
  <Card className="pie-card"><h3>{title}</h3><PieChart slices={slices} label={title} /></Card>
);

export interface Bar { key: string; label: string; value: number; tone?: Tone; hint?: string; faded?: boolean }
const toneColor = (t?: Tone) => (t ? TONES[t] : TONES.accent);

/** Replays a short entrance on a chart's bars whenever its data (`sig`) changes. Skipped for reduced motion. */
function useGrow(root: React.RefObject<HTMLElement | null>, selector: string, from: gsap.TweenVars, sig: string) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(selector, from, { scaleX: 1, scaleY: 1, opacity: 1, duration: 0.9, ease: "expo.out", stagger: { amount: 0.55, from: "start" }, clearProps: "transform,opacity" });
    }, el);
    return () => ctx.revert();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}

/** Vertical columns, one per item (e.g. one per day). Bars grow from the baseline; hover shows a tip. */
export function ColumnChart({ bars, max, label, height = 190, onPick }: { bars: Bar[]; max?: number; label: string; height?: number; onPick?: (b: Bar) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const top = max ?? Math.max(1, ...bars.map((b) => b.value));
  useGrow(root, ".col-bar", { scaleY: 0, transformOrigin: "50% 100%" }, bars.map((b) => `${b.key}:${b.value}`).join("|"));
  const every = bars.length > 20 ? 2 : 1;
  return (
    <div className="colchart" ref={root} role="img" aria-label={`${label}: ${bars.map((b) => `${b.label} ${b.hint ?? b.value}`).join(", ")}`} style={{ height }}>
      {bars.map((b, i) => (
        <div key={b.key} className={`col${b.faded ? " faded" : ""}${onPick && !b.faded ? " pick" : ""}`} onClick={onPick && !b.faded ? () => onPick(b) : undefined}>
          <span className="tip">{b.label} · {b.hint ?? b.value}</span>
          <div className="col-track"><i className="col-bar" style={{ height: `${Math.max(b.value > 0 ? 4 : 2, (b.value / top) * 100)}%`, background: b.value > 0 ? toneColor(b.tone) : "var(--line)" }} /></div>
          <small>{i % every === 0 ? b.key : ""}</small>
        </div>
      ))}
    </div>
  );
}

/** Horizontal ranking: one labelled row per item with a bar that sweeps in from the left. */
export function RankChart({ rows, max, label, onPick }: { rows: Bar[]; max?: number; label: string; onPick?: (b: Bar) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  useGrow(root, ".rank-fill", { scaleX: 0, transformOrigin: "0% 50%" }, rows.map((r) => `${r.key}:${r.value}`).join("|"));
  if (!rows.length) return <p className="mute pie-empty">No data yet</p>;
  return (
    <div className="rankchart" ref={root} role="img" aria-label={`${label}: ${rows.map((r) => `${r.label} ${r.hint ?? r.value}`).join(", ")}`}>
      {rows.map((r) => (
        <button type="button" key={r.key} className="rank-row" onClick={() => onPick?.(r)} disabled={!onPick}>
          <span className="rank-name">{r.label}</span>
          <span className="rank-track"><i className="rank-fill" style={{ width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%`, background: toneColor(r.tone) }} /></span>
          <b>{r.hint ?? r.value}</b>
        </button>
      ))}
    </div>
  );
}
