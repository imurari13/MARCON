import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { celebrate } from "../lib/city";
import { apiRequest } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "./Toast";
import { IconClock } from "./Icons";

interface Today { record: { checkIn: string; checkOut: string | null; lateMinutes?: number } | null; blockedBy: string | null; dayPolicy: { isSunday: boolean; isSaturday: boolean; holiday: string | null; canCheckIn: boolean } }
const GRACE = 10;
const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };
const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const span = (m: number) => m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m} min`;
const tm = (v: string) => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** The one thing a person needs first thing in the morning: where they stand against their shift, and a one-tap check-in. */
export default function ShiftNudge() {
  const { user } = useAuth();
  const toast = useToast();
  const [today, setToday] = useState<Today | null>(null);
  const [now, setNow] = useState(new Date());
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { apiRequest<Today>("/attendance/today").then(setToday).catch(() => undefined); }, []);
  useEffect(load, [load]);
  useEffect(() => { const i = window.setInterval(() => setNow(new Date()), 15_000); const r = window.setInterval(load, 60_000); return () => { clearInterval(i); clearInterval(r); }; }, [load]);

  if (!user || !today) return null;
  const { record, dayPolicy, blockedBy } = today;
  if (dayPolicy.isSunday) return null;
  const start = dayPolicy.isSaturday ? Math.max(mins(user.workStartTime), 600) : mins(user.workStartTime);
  const end = dayPolicy.isSaturday ? 1020 : mins(user.workEndTime);
  const nowM = now.getHours() * 60 + now.getMinutes();

  let tone = "info", title = "", sub = "", action: "checkin" | "checkout" | "fix" | null = null;
  if (dayPolicy.holiday) { tone = "ok"; title = `Enjoy the day off`; sub = dayPolicy.holiday; }
  else if (record?.checkOut) { tone = "ok"; title = "You’re done for today"; sub = `Checked in ${tm(record.checkIn)} · out ${tm(record.checkOut)}`; }
  else if (record) {
    const late = (record.lateMinutes ?? 0) > 0;
    if (nowM >= end) { tone = "warn"; title = "Shift complete — check out"; sub = `Your hours ended at ${clock(end)}.`; action = "checkout"; }
    else { tone = late ? "warn" : "ok"; title = late ? `Checked in at ${tm(record.checkIn)} · ${record.lateMinutes} min late` : `Checked in at ${tm(record.checkIn)} · on time`; sub = `${span(end - nowM)} left in your shift (ends ${clock(end)}).`; }
  } else if (blockedBy) { tone = "bad"; title = "Fix yesterday’s check-out first"; sub = `You didn’t check out on ${blockedBy}. Send a correction, then you can check in.`; action = "fix"; }
  else if (nowM < start - 60) { tone = "info"; title = `Your shift starts at ${clock(start)}`; sub = "Check-in opens shortly before then."; }
  else if (nowM < start) { tone = "info"; title = `Shift starts in ${span(start - nowM)}`; sub = `Check in at ${clock(start)} — you have ${GRACE} minutes of grace.`; action = dayPolicy.canCheckIn ? "checkin" : null; }
  else if (nowM < start + GRACE) { tone = "warn"; title = "Your shift has started"; sub = `Check in within ${span(start + GRACE - nowM)} to stay on time.`; action = "checkin"; }
  else if (nowM < end) { tone = "bad"; title = `You’re ${span(nowM - start - GRACE)} late`; sub = "Check in now, or request leave / work from home if you’re not coming in."; action = dayPolicy.canCheckIn ? "checkin" : null; }
  else { tone = "mute"; title = "No check-in today"; sub = "If you worked today, send an attendance correction."; action = "fix"; }

  async function act(path: string, ok: string) {
    setBusy(true);
    try { await apiRequest(path, { method: "POST" }); toast(ok); if (path.endsWith("check-in")) celebrate(); load(); }
    catch (error) { toast((error as Error).message, "bad"); }
    finally { setBusy(false); }
  }

  return (
    <section className={`card spot nudge ${tone}`} data-r role="status">
      <span className="nudge-icon"><IconClock /></span>
      <div className="nudge-copy"><b>{title}</b><p>{sub}</p></div>
      {action === "checkin" && <button className="btn primary" disabled={busy} onClick={() => void act("/attendance/check-in", "Checked in — have a great day")}>{busy ? "Checking in…" : "Check in"}</button>}
      {action === "checkout" && <Link to="/attendance" className="btn primary">Check out</Link>}
      {action === "fix" && <Link to="/attendance" className="btn primary">Request correction</Link>}
    </section>
  );
}
