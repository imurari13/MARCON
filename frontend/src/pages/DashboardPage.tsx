import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../services/api";
import { Skeleton } from "../components/ui";
import DayScene, { townScale } from "../components/DayScene";
import StatCard from "../components/StatCard";
import HappeningNow from "../components/HappeningNow";
import ShiftNudge from "../components/ShiftNudge";
import LeaveRoster, { type OutPerson } from "../components/LeaveRoster";
import Confetti from "../components/Confetti";
import { PieCard, type Slice } from "../components/Charts";
import { whenReady } from "../lib/gsap";
import { IconCake, IconCalendar, IconChart, IconInbox, IconSparkles, IconUserCheck, IconUsers, IconVideo } from "../components/Icons";

interface Birthday { name: string; isMe: boolean }
interface Upcoming extends Birthday { date: string; daysAway: number }
interface Stats {
  date: string;
  mine: { pendingLeave: number; checkedInToday: boolean };
  org: { headcount: number; presentToday: number; pendingApprovals: number; onLeaveToday: OutPerson[]; upcomingLeave: OutPerson[] } | null;
  charts: { id: string; title: string; slices: Slice[] }[];
  birthdays: { today: Birthday[]; upcoming: Upcoming[] };
}

const list = (names: string[]) => names.length <= 2 ? names.join(" & ") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
const when = (u: Upcoming) => u.daysAway === 1 ? "Tomorrow" : new Date(`${u.date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

export default function DashboardPage() {
  const { user } = useAuth();
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState("");
  const [shower, setShower] = useState(0); // bump to (re)start the confetti
  useEffect(() => { apiRequest<Stats>("/dashboard").then(setS).catch((e: Error) => setErr(e.message)); }, []);

  // Confetti plays once per session each birthday-day (and on demand from the banner button).
  const hasBirthday = (s?.birthdays.today.length ?? 0) > 0;
  useEffect(() => {
    if (!s || !hasBirthday) return;
    const key = `mm-bday-${s.date}`;
    try { if (sessionStorage.getItem(key)) return; sessionStorage.setItem(key, "1"); } catch { /* private mode */ }
    return whenReady(() => setShower((n) => n + 1));
  }, [s, hasBirthday]);

  const h = new Date().getHours();
  const greet = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  const first = (n: string) => n.split(" ")[0] ?? n;
  const named = (slices: Slice[]) => slices.map((x) => (x.label === "Ceo" || x.label === "Hr" ? { ...x, label: x.label.toUpperCase() } : x));
  const today = s?.birthdays.today ?? [];
  const mine = today.find((b) => b.isMe);
  const others = today.filter((b) => !b.isMe).map((b) => b.name);

  const start = user?.workStartTime ?? "09:30", end = user?.workEndTime ?? "18:30";

  // The town in the hero is a live chart: admins see one window per person, everyone else one per day this month.
  const month = s?.charts.find((c) => c.id === "my-month")?.slices ?? [];
  const daysSoFar = Math.round(month.reduce((n, x) => n + x.value, 0));
  const daysIn = month.find((x) => x.label === "Present")?.value ?? 0;
  const people = s?.org?.headcount ?? 0;
  const scale = townScale(s?.org ? people : daysSoFar);
  const lit = s?.org ? s.org.presentToday : daysIn;
  const town = s ? { total: scale.windows, lit: scale.litFor(lit) } : undefined;

  return (
    <>
      {shower > 0 && <Confetti key={shower} onDone={() => undefined} />}
      <section className="hero" data-r>
        <DayScene start={start} end={end} town={town} />
        <div className="hero-copy">
          <p className="hero-date">{new Date().toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</p>
          <h1>{greet},<br />{user?.fullName.split(" ")[0] ?? ""}</h1>
          <ShiftNudge />
        </div>
        {s && town && town.total > 0 && (
          <p className="hero-key"><i />{s.org
            ? <span><b>{s.org.presentToday} of {people}</b> people are in. {scale.per === 1 ? "Each lit window is one of them." : `Each window is about ${scale.per} people.`}</span>
            : <span><b>{daysIn} of {daysSoFar}</b> days in this month. Each lit window is one of them.</span>}</p>
        )}
      </section>
      <HappeningNow compact />
      {err && <p className="form-error">{err}</p>}
      {!s && !err && <Skeleton rows={2} />}
      {s && hasBirthday && (
        <section className="card spot birthday" data-r>
          <div className="balloons" aria-hidden="true">{["#e4442f", "#ffc65c", "#ff8a5c", "#4f8df0", "#1fa67c", "#d0609a"].map((c, i) => <span key={i} style={{ background: c, animationDelay: `${i * 0.45}s`, left: `${6 + i * 17}%` }} />)}</div>
          <span className="bday-icon"><IconCake /></span>
          <div className="bday-copy">
            <small>Birthday</small>
            <p className="bday-title">{mine ? `Happy birthday, ${first(mine.name)}! 🎉` : `It's ${list(others.map(first))}'s birthday today 🎂`}</p>
            <p className="mute">{mine ? (others.length ? `The team is also celebrating ${list(others)} today.` : "The whole team is wishing you a wonderful day.") : `Send ${others.length > 1 ? "them" : "a"} your wishes!`}</p>
          </div>
          <button className="btn sm" onClick={() => setShower((n) => n + 1)}>Celebrate</button>
        </section>
      )}
      {s && (
        <div className="statlinks">
          {s.org ? (<>
            <StatCard tone="hot" label="Awaiting approval" value={s.org.pendingApprovals} icon={<IconInbox />} about="Leave requests that need a decision" to="/leave" />
            <StatCard label="Present today" value={s.org.presentToday} icon={<IconUserCheck />} about="Checked in against their shift" to="/reports" />
            <StatCard label="On leave today" value={s.org.onLeaveToday.length} icon={<IconCalendar />} about="Approved leave covering today" to="/calendar" />
            <StatCard label="Active people" value={s.org.headcount} icon={<IconUsers />} about="Everyone in the organisation" to="/employees" />
          </>) : (<>
            <StatCard tone="hot" label="Pending leave" value={s.mine.pendingLeave} icon={<IconInbox />} about="Your requests waiting for a decision" to="/leave" />
            <StatCard label="Days in this month" value={daysIn} icon={<IconUserCheck />} about={s.mine.checkedInToday ? "Including today" : "You haven’t checked in today"} to="/attendance" />
          </>)}
        </div>
      )}
      {s?.org && <LeaveRoster today={s.org.onLeaveToday} upcoming={s.org.upcomingLeave} />}
      {s && <div className="charts">{(s.org ? s.charts.filter((c) => c.id.startsWith("org-")) : s.charts).map((c) => <PieCard key={c.id} title={c.title} slices={named(c.slices)} />)}</div>}
      {s && s.org && <div className="charts two">{s.charts.filter((c) => c.id.startsWith("my-")).map((c) => <PieCard key={c.id} title={c.title} slices={c.slices} />)}</div>}
      {s && s.birthdays.upcoming.length > 0 && (
        <section className="card spot" data-r>
          <h3>Upcoming birthdays</h3>
          <ul className="bday-list">{s.birthdays.upcoming.slice(0, 6).map((u) => <li key={`${u.name}-${u.date}`}><IconCake /><b>{u.isMe ? `${u.name} (you)` : u.name}</b><small>{when(u)}</small></li>)}</ul>
        </section>
      )}
      <nav className="jump" aria-label="Shortcuts" data-r>
        <Link to="/leave"><IconCalendar />Request time off</Link>
        <Link to="/meetings"><IconVideo />Start a meeting</Link>
        <Link to="/projects"><IconUsers />Open projects</Link>
        <Link to="/ai"><IconSparkles />Ask MarcOn AI</Link>
        {s?.org && <Link to="/reports"><IconChart />Export a report</Link>}
      </nav>
    </>
  );
}
