import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { gsap } from "gsap";
import { apiRequest } from "../services/api";
import { reduced } from "../lib/gsap";
import { Card, Empty, PageHead, Skeleton } from "../components/ui";
import { useToast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import HappeningNow from "../components/HappeningNow";
import { IconCalendarDays, IconCopy, IconPlus, IconVideo } from "../components/Icons";

interface MeetingRow { id: string; title: string; description: string; host: string; isHost: boolean; startsAt: string; durationMinutes: number; audience: string; invitees: number; inRoom: number; live: boolean; over: boolean }
interface Person { id: string; name: string; designation: string }
const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const dayHead = (iso: string) => { const d = new Date(iso), t = new Date(); const tomorrow = new Date(t); tomorrow.setDate(t.getDate() + 1); return d.toDateString() === t.toDateString() ? "Today" : d.toDateString() === tomorrow.toDateString() ? "Tomorrow" : d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" }); };

export default function MeetingsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState<MeetingRow[] | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState({ title: "", description: "", startsAt: toLocalInput(new Date(Date.now() + 3600_000)), durationMinutes: 30, audience: "INVITED" as "ALL" | "INVITED", invitees: [] as string[] });
  const hero = useRef<HTMLDivElement>(null);
  const canAll = user?.role !== "EMPLOYEE";

  const load = useCallback(async () => setRows((await apiRequest<{ meetings: MeetingRow[] }>("/meetings")).meetings), []);
  useEffect(() => { void load().catch((e: Error) => toast(e.message, "bad")); const t = window.setInterval(() => void load().catch(() => undefined), 30_000); return () => clearInterval(t); }, [load, toast]);
  useEffect(() => { apiRequest<{ people: Person[] }>("/meetings/people").then((r) => setPeople(r.people.filter((p) => p.id !== user?.id))).catch(() => undefined); }, [user?.id]);

  useLayoutEffect(() => {
    if (reduced() || !hero.current) return;
    const ctx = gsap.context(() => {
      gsap.to(".cam-orb", { y: -14, rotate: 4, duration: 3, ease: "sine.inOut", repeat: -1, yoyo: true });
      gsap.fromTo(".hero-ring", { scale: 0.6, opacity: 0.55 }, { scale: 2.2, opacity: 0, duration: 3.2, ease: "power1.out", repeat: -1, stagger: 1.05 });
    }, hero);
    return () => ctx.revert();
  }, []);

  const groups = useMemo(() => {
    const upcoming = (rows ?? []).filter((m) => !m.over || m.live);
    const map = new Map<string, MeetingRow[]>();
    for (const m of upcoming) { const k = dayHead(m.startsAt); map.set(k, [...(map.get(k) ?? []), m]); }
    return [...map.entries()];
  }, [rows]);
  const shown = people.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()));

  async function create(payload: object, then: (id: string) => void) {
    setBusy(true);
    try { const r = await apiRequest<{ meeting: { id: string } }>("/meetings", { method: "POST", body: JSON.stringify(payload) }); then(r.meeting.id); }
    catch (e) { toast((e as Error).message, "bad"); }
    finally { setBusy(false); }
  }
  const instant = () => void create({ title: `${user?.fullName.split(" ")[0] ?? "Quick"}’s quick meeting`, audience: "INVITED", invitees: form.invitees, durationMinutes: 30 }, (id) => navigate(`/meetings/${id}`));
  const schedule = (e: FormEvent) => {
    e.preventDefault();
    void create({ title: form.title, description: form.description || undefined, startsAt: new Date(form.startsAt).toISOString(), durationMinutes: form.durationMinutes, audience: form.audience, invitees: form.audience === "ALL" ? [] : form.invitees }, () => { toast("Meeting scheduled — invitations sent"); setOpen(false); setForm({ ...form, title: "", description: "", invitees: [] }); void load(); });
  };
  const copy = async (id: string) => { const url = `${window.location.origin}/meetings/${id}`; try { await navigator.clipboard.writeText(url); toast("Meeting link copied"); } catch { toast(url); } };
  const cancel = async (id: string) => { if (!window.confirm("Cancel this meeting for everyone?")) return; try { await apiRequest(`/meetings/${id}/cancel`, { method: "POST" }); toast("Meeting cancelled"); await load(); } catch (e) { toast((e as Error).message, "bad"); } };
  const toggle = (id: string) => setForm((f) => ({ ...f, invitees: f.invitees.includes(id) ? f.invitees.filter((x) => x !== id) : [...f.invitees, id] }));

  return <>
    <PageHead title="Meetings" sub="Video rooms for your team — invite by app, email or WhatsApp" action={<button className="btn primary" onClick={() => setOpen(!open)}><IconPlus /> Schedule</button>} />
    <section className="meet-hero card spot" data-r ref={hero}>
      <div className="cam-stage" aria-hidden="true"><i className="hero-ring" /><i className="hero-ring" /><i className="hero-ring" /><span className="cam-orb"><IconVideo /></span></div>
      <div className="meet-hero-copy"><h2>Talk face to face, wherever the team is.</h2><p className="mute">Start one instantly or schedule it. Everyone invited gets an in-app alert, an email and — if they’ve added a number — a WhatsApp message, then a reminder 10 minutes before.</p></div>
      <button className="btn primary big" disabled={busy} onClick={instant}><IconVideo /> Start instant meeting</button>
    </section>
    <HappeningNow compact />
    {open && <Card>
      <h3>Schedule a meeting</h3>
      <form className="grid-form" onSubmit={schedule}>
        <label className="span">Title<input required minLength={2} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Weekly design sync" /></label>
        <label>Starts<input required type="datetime-local" min={toLocalInput(new Date())} value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></label>
        <label>Duration<select value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}>{[15, 30, 45, 60, 90, 120].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></label>
        <label className="span">Agenda (optional)<textarea maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <label>Who can join<select value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value as "ALL" | "INVITED" })}><option value="INVITED">Only people I invite</option>{canAll && <option value="ALL">Everyone in the company</option>}</select></label>
        {form.audience === "INVITED" && <div className="span invite-box">
          <label>Invite people ({form.invitees.length} selected)<input placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)} /></label>
          <div className="invite-list">{shown.map((p) => <button type="button" key={p.id} className={`invite${form.invitees.includes(p.id) ? " on" : ""}`} onClick={() => toggle(p.id)}><b>{p.name}</b><small>{p.designation}</small></button>)}{!shown.length && <p className="mute">No one matches.</p>}</div>
        </div>}
        <button className="btn primary" disabled={busy}>{busy ? "Scheduling…" : "Schedule & send invitations"}</button>
      </form>
    </Card>}
    <Card>
      <h3>Upcoming</h3>
      {!rows ? <Skeleton /> : !groups.length ? <Empty icon={<IconCalendarDays />} text="No meetings yet — start one above" /> : groups.map(([label, list]) => (
        <div key={label} className="notice-group"><small className="group-label">{label}</small>
          <div className="notice-list">{list.map((m) => (
            <article key={m.id} className={`notice meeting ${m.live ? "bad unread" : "info"}`}>
              <span className="notice-icon"><IconVideo /></span>
              <Link className="notice-main" to={`/meetings/${m.id}`}><b>{m.title}{m.live && <span className="pill rejected live-tag">Live · {m.inRoom}</span>}</b><p>{new Date(m.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {m.durationMinutes} min · {m.isHost ? "You’re hosting" : `Host ${m.host}`} · {m.audience === "ALL" ? "Everyone" : `${m.invitees} invited`}</p></Link>
              <div className="row"><button className="icon-btn" onClick={() => void copy(m.id)} aria-label="Copy link"><IconCopy /></button>{m.isHost && <button className="btn sm ghost" onClick={() => void cancel(m.id)}>Cancel</button>}<Link className="btn sm primary" to={`/meetings/${m.id}`}>{m.live ? "Join" : "Open"}</Link></div>
            </article>
          ))}</div>
        </div>
      ))}
    </Card>
  </>;
}
