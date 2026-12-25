import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { celebrate } from "../lib/city";
import { fmtMinutes } from "../lib/format";
import { apiRequest } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "./Toast";
import { IconClock } from "./Icons";

interface Today { record: { checkIn: string; checkOut: string | null } | null; assignedMinutes?: number; lateFrom?: string | null; shiftEndsAt?: string | null; blockedBy: string | null; dayPolicy: { isSunday: boolean; holiday: string | null; canCheckIn: boolean } }
const tm = (v: string) => new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/**
 * The first thing on the home page: one big button to check in or out. Either is allowed at any time, but a
 * late login or an early logout needs a reason first, and missing hours are recorded as a shortage.
 */
export default function ShiftNudge() {
  const { user } = useAuth();
  const toast = useToast();
  const [today, setToday] = useState<Today | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");
  const load = useCallback(() => apiRequest<Today>("/attendance/today").then((t) => { setToday(t); setFailed(false); setNow(Date.now()); }).catch(() => setFailed(true)), []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const i = window.setInterval(() => setNow(Date.now()), 15_000); const r = window.setInterval(() => void load(), 60_000); return () => { clearInterval(i); clearInterval(r); }; }, [load]);

  async function punch(path: "check-in" | "check-out", ok: string) {
    setBusy(true);
    try {
      await apiRequest(`/attendance/${path}`, { method: "POST", ...(note.trim() ? { body: JSON.stringify({ reason: note.trim() }) } : {}) });
      toast(ok); setConfirming(false); setNote("");
      if (path === "check-in") celebrate();
      await load();
    } catch (error) { toast((error as Error).message, "bad"); await load(); }
    finally { setBusy(false); }
  }

  if (!user) return null;
  if (!today) return (
    <section className="card spot nudge mute" role="status">
      <span className="nudge-icon"><IconClock /></span>
      <div className="nudge-copy"><b>{failed ? "Couldn’t load your attendance" : "Checking your attendance…"}</b>{failed && <p>Check your connection and try again.</p>}</div>
      {failed && <button className="btn primary nudge-go" onClick={() => void load()}>Try again</button>}
    </section>
  );

  const { record, dayPolicy, blockedBy } = today;
  const goal = today.assignedMinutes ?? 540;
  const worked = record ? Math.max(0, Math.round(((record.checkOut ? new Date(record.checkOut).getTime() : now) - new Date(record.checkIn).getTime()) / 60_000)) : 0;
  const short = Math.max(0, goal - worked);
  const late = !record && !!today.lateFrom && now >= new Date(today.lateFrom).getTime();
  const early = !!record && short > 0 && !!today.shiftEndsAt && now < new Date(today.shiftEndsAt).getTime();
  const dayOff = dayPolicy.isSunday ? "Sunday" : dayPolicy.holiday;

  let tone = "info", title = "", sub = "", action: "in" | "out" | "fix" | null = null;
  if (record?.checkOut) { tone = short ? "warn" : "ok"; title = short ? `${fmtMinutes(short)} short today` : "You’re done for today"; sub = `In ${tm(record.checkIn)} · out ${tm(record.checkOut)} · ${fmtMinutes(worked)} worked`; }
  else if (record) { tone = "ok"; title = `${fmtMinutes(worked)} worked`; sub = `In since ${tm(record.checkIn)}. ${short ? `${fmtMinutes(short)} left of your ${fmtMinutes(goal)}.` : goal ? "Your assigned hours are complete." : "Today is a day off, so no hours are expected."}`; action = "out"; }
  else if (dayOff) { tone = "ok"; title = "Enjoy your day off"; sub = dayOff; }
  else if (blockedBy) { tone = "bad"; title = "Fix your last check-out first"; sub = `You didn’t check out on ${blockedBy}. Send a correction, then you can check in.`; action = "fix"; }
  else { title = "You haven’t checked in"; sub = late ? "Your shift has started. You can still check in with a reason." : `Your shift is ${user.workStartTime} – ${user.workEndTime}.`; action = "in"; }

  return (
    <section className={`card spot nudge ${tone}`} data-r aria-label="Check in and check out">
      <span className="nudge-icon"><IconClock /></span>
      <div className="nudge-copy" role="status"><b>{title}</b><p>{sub}</p></div>
      {record && goal > 0 && <span className="nudge-bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (worked / goal) * 100)}%` }} /></span>}
      {action === "in" && !confirming && <button className="btn primary nudge-go" disabled={busy || !dayPolicy.canCheckIn} onClick={() => late ? setConfirming(true) : void punch("check-in", "Checked in — have a great day")}>{busy ? "Checking in…" : "Check in"}</button>}
      {action === "out" && !confirming && <button className="btn primary nudge-go" disabled={busy} onClick={() => short ? setConfirming(true) : void punch("check-out", "Checked out — see you tomorrow")}>{busy ? "Checking out…" : "Check out"}</button>}
      {(action === "in" || action === "out") && confirming && (
        <form className="nudge-confirm" onSubmit={(e) => { e.preventDefault(); if (action === "in") void punch("check-in", late ? "Checked in — marked as late login" : "Checked in"); else void punch("check-out", early ? `Checked out — early logout, ${fmtMinutes(short)} short` : short ? `Checked out — ${fmtMinutes(short)} short` : "Checked out"); }}>
          <label>{action === "in" ? "Why are you late? This will be marked as a late login." : early ? `Why are you leaving early? This will be marked as an early logout, ${fmtMinutes(short)} short.` : short ? `This will be recorded as ${fmtMinutes(short)} short.` : "Your assigned hours are complete."}
            <input autoFocus required={late || early} value={note} onChange={(e) => setNote(e.target.value)} minLength={3} maxLength={500} placeholder={late || early ? "Type your reason" : "Reason (optional)"} /></label>
          <div><button className="btn primary" disabled={busy || ((late || early) && note.trim().length < 3)}>{busy ? "Saving…" : action === "in" ? "Check in" : "Check out now"}</button><button type="button" className="btn" disabled={busy} onClick={() => setConfirming(false)}>{action === "in" ? "Cancel" : "Keep working"}</button></div>
        </form>
      )}
      {action === "fix" && <Link to="/attendance" className="btn primary nudge-go">Request correction</Link>}
    </section>
  );
}
