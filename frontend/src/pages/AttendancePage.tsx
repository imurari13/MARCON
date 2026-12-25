import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { gsap } from "gsap";
import { reduced } from "../lib/gsap";
import { apiRequest } from "../services/api";
import { Card, Empty, PageHead, Pill, Skeleton } from "../components/ui";
import { useToast } from "../components/Toast";
import { IconClock } from "../components/Icons";
import { ColumnChart, type Bar } from "../components/Charts";
import AnalogClock from "../components/AnalogClock";
import { celebrate } from "../lib/city";
import ActionBurst, { type BurstKind } from "../components/ActionBurst";
import { useAuth } from "../context/AuthContext";
import { dayLabel, fmtMinutes } from "../lib/format";

interface Rec { _id: string; date: string; checkIn: string; checkOut: string | null; lateMinutes?: number; shortMinutes?: number; lateReason?: string | null; earlyCheckoutReason?: string | null }
interface Fix { _id: string; date: string; reason: string; status: string; requestedCheckIn?: string | null; requestedCheckOut?: string | null }
interface MonthDay { date: string; status: "present" | "incomplete" | "leave" | "holiday" | "weekend" | "absent" | "upcoming" | "na"; minutes: number; missedPunchOut: boolean; shortMinutes?: number }
interface MonthSummary { lateDays?: number; earlyDays?: number; shortMinutes?: number; workingDays: number; present: number; incomplete: number; minutes: number; rate: number }
interface PersonalMonth { summary: MonthSummary; days: MonthDay[] }
interface DayPolicy { isSunday: boolean; holiday?: string | null; canCheckIn: boolean; canCheckOut: boolean }
const blankFix = { date: "", requestedCheckIn: "", requestedCheckOut: "", reason: "" };
/** "YYYY-MM-DDTHH:mm" for a datetime-local input. */
const localInput = (date: string, hhmm: string) => `${date}T${hhmm}`;
const tm = (v: string | null) => (v ? new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—");
const todayKey = () => new Date().toLocaleDateString("en-CA");
const dur = (r: Rec) => {
  if (!r.checkOut && r.date !== todayKey()) return "—";
  const m = Math.max(0, Math.round(((r.checkOut ? new Date(r.checkOut).getTime() : Date.now()) - new Date(r.checkIn).getTime()) / 60000));
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
};

const mins = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + (m || 0); };
/** Shifts ending at or before their start continue into the following day. */
const shiftDurationMinutes = (start: string, end: string) => {
  const duration = mins(end) - mins(start);
  return duration > 0 ? duration : duration + 24 * 60;
};

/** Circular shift-progress gauge, drawn with DrawSVG. */
function ShiftRing({ assigned, checkIn, checkOut, now }: { assigned: number; checkIn: string | null; checkOut: string | null; now: Date }) {
  const arc = useRef<SVGCircleElement>(null);
  const checkedInAt = checkIn ? new Date(checkIn) : null;
  const elapsedMinutes = checkedInAt ? Math.max(0, ((checkOut ? new Date(checkOut) : now).getTime() - checkedInAt.getTime()) / 60_000) : 0;
  const p = checkedInAt ? Math.max(0, Math.min(1, assigned ? elapsedMinutes / assigned : 1)) : 0;
  const tick = Math.round(p * 200);
  useLayoutEffect(() => { if (arc.current) gsap.set(arc.current, { drawSVG: "0% 0%" }); }, []);
  useEffect(() => {
    if (!arc.current) return;
    const to = { drawSVG: `0% ${(tick / 200) * 100}%` };
    if (reduced()) gsap.set(arc.current, to); else gsap.to(arc.current, { ...to, duration: 1.8, ease: "expo.out" });
  }, [tick]);
  return (
    <div className="shift-ring" aria-label={checkedInAt ? `${Math.round(p * 100)}% of assigned hours worked` : "Work progress starts when you check in"}>
      <svg viewBox="0 0 200 200">
        <circle cx="100" cy="100" r="86" fill="none" className="ring-track" strokeWidth="14" />
        <circle ref={arc} cx="100" cy="100" r="86" fill="none" className="ring-fill" strokeWidth="14" strokeLinecap="round" transform="rotate(-90 100 100)" />
      </svg>
      <div><b>{Math.round(p * 100)}%</b><small>{checkedInAt ? "of your hours" : "check in to start"}</small></div>
    </div>
  );
}

export default function AttendancePage() {
  const toast = useToast();
  const { user } = useAuth();
  const [today, setToday] = useState<Rec | null>(null);
  const [rows, setRows] = useState<Rec[] | null>(null);
  const [month, setMonth] = useState<PersonalMonth | null>(null);
  const [now, setNow] = useState(new Date());
  const [busy, setBusy] = useState(false);
  const [burst, setBurst] = useState<{ kind: BurstKind; caption: string } | null>(null);
  const [correction, setCorrection] = useState(blankFix);
  const [blockedBy, setBlockedBy] = useState<string | null>(null);
  const [dayPolicy, setDayPolicy] = useState<DayPolicy>({ isSunday: false, canCheckIn: true, canCheckOut: true });
  const [fixes, setFixes] = useState<Fix[] | null>(null);
  const [checkoutReason, setCheckoutReason] = useState("");
  const [assigned, setAssigned] = useState<number | null>(null);
  const [limits, setLimits] = useState<{ lateFrom?: string | null; shiftEndsAt?: string | null }>({});
  const [showCheckout, setShowCheckout] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const load = useCallback(async () => {
    const [a, b, c, d] = await Promise.all([apiRequest<{ record: Rec | null; assignedMinutes?: number; lateFrom?: string | null; shiftEndsAt?: string | null; blockedBy: string | null; dayPolicy: DayPolicy }>("/attendance/today"), apiRequest<{ records: Rec[] }>("/attendance"), apiRequest<{ requests: Fix[] }>("/attendance/regularizations/mine"), apiRequest<PersonalMonth>("/attendance/summary")]);
    setToday(a.record); setAssigned(a.assignedMinutes ?? null); setLimits({ lateFrom: a.lateFrom, shiftEndsAt: a.shiftEndsAt }); setBlockedBy(a.blockedBy); setDayPolicy(a.dayPolicy); setRows(b.records); setFixes(c.requests); setMonth(d);
  }, []);
  useEffect(() => { load().catch((e: Error) => toast(e.message, "bad")); }, [load, toast]);
  useEffect(() => {
    const refresh = window.setInterval(() => { load().catch(() => undefined); }, 30_000);
    return () => window.clearInterval(refresh);
  }, [load]);
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);

  async function act(path: string, kind: BurstKind, body?: unknown) {
    setBusy(true);
    try {
      const { record } = await apiRequest<{ record: Rec }>(path, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      await load();
      setShowCheckout(false); setCheckoutReason("");
      if (kind === "in") celebrate();
      setBurst({ kind, caption: kind === "in" ? `Checked in at ${tm(record.checkIn)}` : `You worked ${dur(record)} today` });
    }
    catch (e) { toast((e as Error).message, "bad"); }
    finally { setBusy(false); }
  }
  async function checkOut(event: FormEvent) {
    event.preventDefault();
    if (state === "out") await act("/attendance/check-in", "in", { reason: checkoutReason.trim() || undefined });
    else await act("/attendance/check-out", "out", { reason: checkoutReason.trim() || undefined });
  }
  const state = !today ? "out" : today.checkOut ? "done" : "in";
  const assignedMinutes = assigned ?? shiftDurationMinutes(user?.workStartTime ?? "09:30", user?.workEndTime ?? "18:30");
  const workedMinutes = today ? Math.round(((today.checkOut ? new Date(today.checkOut).getTime() : now.getTime()) - new Date(today.checkIn).getTime()) / 60_000) : 0;
  const short = today ? Math.max(0, assignedMinutes - workedMinutes) : 0;
  const late = state === "out" && !!limits.lateFrom && now >= new Date(limits.lateFrom);
  const early = state === "in" && short > 0 && !!limits.shiftEndsAt && now < new Date(limits.shiftEndsAt);
  async function submitCorrection(event: FormEvent) {
    event.preventDefault();
    try {
      await apiRequest("/attendance/regularizations", { method: "POST", body: JSON.stringify({ date: correction.date, requestedCheckIn: correction.requestedCheckIn ? new Date(correction.requestedCheckIn).toISOString() : null, requestedCheckOut: correction.requestedCheckOut ? new Date(correction.requestedCheckOut).toISOString() : null, reason: correction.reason }) });
      setCorrection(blankFix); await load(); toast("Attendance correction sent for review");
    } catch (error) { toast((error as Error).message, "bad"); }
  }
  /** Jump to the form with the missed day and the end of the shift already filled in. */
  function fixMissed(date: string) {
    setCorrection({ date, requestedCheckIn: "", requestedCheckOut: localInput(date, user?.workEndTime ?? "18:30"), reason: "Forgot to check out" });
    form.current?.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "center" });
  }
  const monthBars: Bar[] = (month?.days ?? []).filter((d) => d.status !== "na").map((d) => ({
    key: String(Number(d.date.slice(8))),
    label: dayLabel(d.date),
    value: Math.round((d.minutes / 60) * 10) / 10,
    faded: !["present", "incomplete"].includes(d.status),
    tone: d.status === "incomplete" ? "warn" as const : "accent" as const,
    hint: d.status === "present" ? `${fmtMinutes(d.minutes)} worked${d.shortMinutes ? ` · ${fmtMinutes(d.shortMinutes)} short` : ""}` : d.status === "incomplete" ? `${fmtMinutes(d.minutes)} so far${d.missedPunchOut ? " · missed check-out" : ""}` : d.status,
  }));
  return (
    <>
      <PageHead title="Attendance" sub={`Your shift: ${user?.workStartTime ?? "09:30"} – ${user?.workEndTime ?? "18:30"}`} />
      {blockedBy && (
        <Card className="alert-card">
          <div><b>You didn't check out on {blockedBy}.</b><p>Send a correction for that day, then you can check in again.</p></div>
          <button className="btn primary" onClick={() => fixMissed(blockedBy)}>Request correction</button>
        </Card>
      )}
      <Card className="clock-card">
        <div className="clock-wrap">
          <AnalogClock size={200} />
          <small>{now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}</small>
          <small>{state === "out" ? "You haven't checked in yet" : state === "in" ? `In since ${tm(today!.checkIn)} · ${dur(today!)}` : `Worked ${dur(today!)} today`}</small>
        </div>
        <ShiftRing assigned={assignedMinutes} checkIn={today?.checkIn ?? null} checkOut={today?.checkOut ?? null} now={now} />
        {dayPolicy.isSunday && <p className="mute">Attendance check-in and check-out are unavailable on Sundays.</p>}
        {!dayPolicy.isSunday && <p className="mute">{dayPolicy.holiday ? `Day off: ${dayPolicy.holiday}` : `Late login and early logout are allowed with a reason, and are marked. Your day is ${fmtMinutes(assignedMinutes)}; anything less is recorded as a shortage.`}</p>}
        {state === "done" && short > 0 && <span className="pill pending">{fmtMinutes(short)} short</span>}
        {state !== "out" && (today?.lateMinutes ?? 0) > 0 && <span className="pill pending">Late login · {today!.lateMinutes} min</span>}
        {state === "out" && !showCheckout && <button className="btn primary" disabled={busy || !!blockedBy || !dayPolicy.canCheckIn} title={blockedBy ? "Request a correction for your missed check-out first" : undefined} onClick={() => late ? setShowCheckout(true) : void act("/attendance/check-in", "in")}>Check in</button>}
        {state === "in" && !showCheckout && <button className="btn" disabled={busy || !dayPolicy.canCheckOut} onClick={() => setShowCheckout(true)}>Check out</button>}
        {(state === "in" || (state === "out" && !blockedBy && dayPolicy.canCheckIn)) && showCheckout && <form className="grid-form" onSubmit={checkOut}><label className="span">{late ? "Reason for late login" : early ? "Reason for early logout" : "Reason (optional)"}<small>{late ? "This day will be marked as a late login." : early ? `This day will be marked as an early logout, ${fmtMinutes(short)} short.` : short ? `If you check out now, this day is recorded as ${fmtMinutes(short)} short.` : "Your assigned hours are complete."}</small><input autoFocus required={late || early} value={checkoutReason} onChange={(e) => setCheckoutReason(e.target.value)} minLength={checkoutReason ? 3 : undefined} maxLength={500} placeholder={late || early ? "Type your reason" : "Add a note"} /></label><button className="btn primary" disabled={busy || (state === "in" && !dayPolicy.canCheckOut)}>{state === "out" ? "Check in" : "Confirm check out"}</button><button type="button" className="btn ghost" disabled={busy} onClick={() => setShowCheckout(false)}>Cancel</button></form>}
        {state === "done" && <span className="pill approved">Done for today</span>}
      </Card>
      <Card>
        <h3>My attendance this month</h3>
        {!month ? <Skeleton rows={3} /> : <>
          <div className="drawer-kpis">
            <div className="kpi"><span className="kpi-num">{month.summary.present}<em>/{month.summary.workingDays}</em></span><small>Present / working days</small></div>
            <div className="kpi"><span className="kpi-num">{(month.summary.minutes / 60).toFixed(1)}<em>h</em></span><small>Hours worked</small></div>
            <div className="kpi"><span className="kpi-num">{month.summary.rate}<em>%</em></span><small>Attendance rate</small></div>
            <div className="kpi"><span className="kpi-num">{((month.summary.shortMinutes ?? 0) / 60).toFixed(1)}<em>h</em></span><small>Shortage of hours</small></div>
            <div className="kpi"><span className="kpi-num">{month.summary.lateDays ?? 0}</span><small>Late logins</small></div>
            <div className="kpi"><span className="kpi-num">{month.summary.earlyDays ?? 0}</span><small>Early logouts</small></div>
            <div className="kpi"><span className="kpi-num">{month.summary.incomplete}</span><small>Incomplete punches</small></div>
          </div>
          <h3>Daily hours</h3>
          <ColumnChart bars={monthBars} label="Your daily hours for this month" height={170} />
        </>}
      </Card>
      <Card>
        <h3>Attendance correction</h3>
        <form className="grid-form" ref={form} onSubmit={submitCorrection}>
          <label>Date<input required type="date" max={todayKey()} value={correction.date} onChange={e => setCorrection({ ...correction, date: e.target.value })} /></label>
          <label>Corrected check-in<input type="datetime-local" value={correction.requestedCheckIn} onChange={e => setCorrection({ ...correction, requestedCheckIn: e.target.value })} /></label>
          <label>Corrected check-out<input type="datetime-local" value={correction.requestedCheckOut} onChange={e => setCorrection({ ...correction, requestedCheckOut: e.target.value })} /></label>
          <label className="span">Reason<input required minLength={3} value={correction.reason} onChange={e => setCorrection({ ...correction, reason: e.target.value })} placeholder="Explain the missed or incorrect punch" /></label>
          <button className="btn primary">Request correction</button>
        </form>
      </Card>
      {fixes && fixes.length > 0 && (
        <Card>
          <h3>My correction requests</h3>
          <div className="table-wrap"><table><tbody>{fixes.map((r) => <tr key={r._id}><td><b>{r.date}</b></td><td className="mute">{r.requestedCheckIn && `In ${tm(r.requestedCheckIn)} `}{r.requestedCheckOut && `Out ${tm(r.requestedCheckOut)}`}</td><td className="mute">{r.reason}</td><td className="right"><Pill s={r.status} /></td></tr>)}</tbody></table></div>
        </Card>
      )}
      <Card>
        <h3>Recent days</h3>
        {!rows ? <Skeleton /> : rows.length === 0 ? <Empty icon={<IconClock />} text="No attendance yet" /> : (
          <div className="table-wrap"><table><thead><tr><th>Date</th><th>In</th><th>Out</th><th>Total</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r._id}><td>{r.date}</td><td>{tm(r.checkIn)}{(r.lateMinutes ?? 0) > 0 && <small className="late-note"> · late {r.lateMinutes}m</small>}{r.lateReason && <small className="mute"> · {r.lateReason}</small>}</td><td>{tm(r.checkOut)}{!r.checkOut && r.date !== todayKey() && <span className="flag" title="No check-out recorded">!</span>}{r.earlyCheckoutReason && <><small className="late-note"> · early</small><small className="mute"> · {r.earlyCheckoutReason}</small></>}</td><td>{dur(r)}{(r.shortMinutes ?? 0) > 0 && <small className="late-note"> · {fmtMinutes(r.shortMinutes!)} short</small>}</td></tr>)}</tbody></table></div>
        )}
      </Card>
      {burst && <ActionBurst kind={burst.kind} caption={burst.caption} onDone={() => setBurst(null)} />}
    </>
  );
}
