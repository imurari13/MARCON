import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { gsap } from "gsap";
import { reduced } from "../lib/gsap";
import { useNow, type LiveMeeting } from "../hooks/useNow";
import { IconCalendarDays, IconInbox, IconRadio, IconVideo } from "./Icons";

const countdown = (s: number) => s <= 0 ? "now" : s < 90 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m`;

function LiveCard({ m }: { m: LiveMeeting }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(".ring", { scale: 0.4, opacity: 0.7 }, { scale: 2.6, opacity: 0, duration: 2.4, ease: "power1.out", repeat: -1, stagger: 0.8 });
      gsap.fromTo(el, { y: 24, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.7, ease: "back.out(1.5)" });
      gsap.to(".sweep", { xPercent: 260, duration: 2.8, ease: "power2.inOut", repeat: -1, repeatDelay: 1.4 });
    }, el);
    return () => ctx.revert();
  }, []);
  return (
    <div className="now-live" ref={ref}>
      <span className="sweep" aria-hidden="true" />
      <div className="beacon" aria-hidden="true"><i className="ring" /><i className="ring" /><i className="ring" /><IconRadio /></div>
      <div className="now-copy"><small>Live now · {m.inRoom} in the room</small><b>{m.title}</b><span className="mute">Hosted by {m.isHost ? "you" : m.host}</span></div>
      <Link className="btn primary" to={`/meetings/${m.id}`}><IconVideo /> Join now</Link>
    </div>
  );
}

/** Live rooms, what starts soon, fresh announcements and today's calendar — all in one animated panel. */
export default function HappeningNow({ compact = false }: { compact?: boolean }) {
  const { feed } = useNow();
  const tickerRef = useRef<HTMLDivElement>(null);
  const [, force] = useState(0);
  useEffect(() => { const t = window.setInterval(() => force((n) => n + 1), 30_000); return () => clearInterval(t); }, []);

  const headlines = feed?.announcements ?? [];
  useLayoutEffect(() => {
    const track = tickerRef.current;
    if (!track || reduced() || !headlines.length) return;
    const tween = gsap.to(track, { xPercent: -50, duration: Math.max(18, headlines.length * 9), ease: "none", repeat: -1 });
    const pause = () => tween.timeScale(0.2), play = () => tween.timeScale(1);
    track.parentElement?.addEventListener("pointerenter", pause); track.parentElement?.addEventListener("pointerleave", play);
    return () => { tween.kill(); track.parentElement?.removeEventListener("pointerenter", pause); track.parentElement?.removeEventListener("pointerleave", play); };
  }, [headlines.length]);

  if (!feed) return null;
  const nothing = !feed.live.length && !feed.soon.length && !headlines.length && !feed.today.holiday;
  if (nothing && compact) return null;

  return (
    <section className="card spot happening" data-r aria-label="Happening now">
      <div className="happening-head"><h3><span className={`dotlive${feed.live.length ? " on" : ""}`} />Happening now</h3><Link to="/meetings" className="btn sm ghost">All meetings</Link></div>
      {feed.live.map((m) => <LiveCard key={m.id} m={m} />)}
      {feed.soon.length > 0 && <div className="now-soon">{feed.soon.map((m) => (
        <Link key={m.id} to={`/meetings/${m.id}`} className="soon-row"><IconCalendarDays /><div><b>{m.title}</b><small>{m.isHost ? "You host" : m.host} · {new Date(m.startsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</small></div><span className="pill pending">{m.startsInSeconds > 0 ? `in ${countdown(m.startsInSeconds)}` : "starting"}</span></Link>
      ))}</div>}
      {(feed.today.holiday || feed.today.onLeave > 0) && <p className="now-today">{feed.today.holiday ? `🎉 Today is ${feed.today.holiday}. ` : ""}{feed.today.onLeave > 0 ? `${feed.today.onLeave} ${feed.today.onLeave === 1 ? "person is" : "people are"} on leave today.` : ""}</p>}
      {headlines.length > 0 && !compact && (
        <div className="ticker" aria-label="Latest announcements"><div className="ticker-track" ref={tickerRef}>{[0, 1].map((k) => <div className="ticker-half" key={k}>{headlines.map((a) => <Link key={a.id + k} to="/announcements"><IconInbox /><b>{a.title}</b><span>{a.body.slice(0, 90)}</span></Link>)}</div>)}</div></div>
      )}
      {nothing && <p className="mute">Nothing live right now. Start a quick meeting any time.</p>}
    </section>
  );
}
