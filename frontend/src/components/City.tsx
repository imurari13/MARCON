import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { onCelebrate, setBadge, setCity, useCity } from "../lib/city";
import { ACCOUNT, NAV, isAdmin } from "../lib/nav";
import { onPreferencesChange, readPreferences } from "../lib/prefs";
import { apiRequest } from "../services/api";
import { PLACES, placeFor } from "../world/places";
import type { Frame, Sign, Town, World } from "../world/engine";
import DayScene, { phaseAt, useMinute } from "./DayScene";

interface Dash { mine: { pendingLeave: number }; org: { headcount: number; presentToday: number; pendingApprovals: number } | null; charts: { id: string; slices: { label: string; value: number }[] }[] }
interface Now { live: unknown[] }

const ITEMS = new Map([...NAV.flatMap((g) => g.items), ...ACCOUNT].map((i) => [i.to, i]));
/** Only an explicit wish for less motion freezes the city; phones and tablets still get the moving one. */
const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches || readPreferences().reduceMotion;
const small = () => window.innerWidth <= 860;

/** Pages without a view of the city: the camera rests while they are open. */
export const isIndoors = (path: string) => /^\/meetings\/.+/.test(path) || path === "/change-password";

function framing(kind: "login" | "overview" | "place"): Frame {
  const narrow = small(), tall = window.innerHeight / window.innerWidth;
  if (kind === "login") return narrow ? { x: 0.5, y: 0.83, zoom: 2.2 } : { x: 0.4, y: 0.74, zoom: 1.16 };
  if (kind === "overview") return narrow ? { x: 0.5, y: 0.52, zoom: Math.min(2.1, 0.98 * tall) } : { x: 0.625, y: 0.52, zoom: Math.max(1.1, 1.78 * tall) };
  return narrow ? { x: 0.66, y: 0.24, zoom: 2.3 } : { x: 0.68, y: 0.27, zoom: 1.62 };
}

/**
 * The living city behind every page. It stays mounted from sign-in onwards, so changing page is a flight
 * across the island rather than a reload. Falls back to the painted landscape where 3D is unavailable or off.
 */
export default function City() {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  const go = useNavigate();
  const { hour, badges, ready } = useCity();
  const now = useMinute();
  const canvas = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const signs = useRef(new Map<string, HTMLAnchorElement>());
  const press = useRef<{ x: number; y: number; far: boolean } | null>(null);
  const [prefs, setPrefs] = useState(readPreferences);
  const [failed, setFailed] = useState(false);
  const [town, setTown] = useState<Town | null>(null);
  const [hover, setHover] = useState<string | null>(null);

  const home = Boolean(user) && pathname === "/dashboard";
  const place = user ? placeFor(pathname) : undefined;
  const indoors = isIndoors(pathname);
  const on = prefs.city && !failed && !loading;
  const admin = isAdmin(user?.role);
  const open = useMemo(() => PLACES.filter((p) => admin || !ITEMS.get(p.to)?.admin), [admin]);
  const allowed = useMemo(() => new Set(open.map((p) => p.to)), [open]);
  const allowedRef = useRef(allowed); allowedRef.current = allowed;
  const homeRef = useRef(home); homeRef.current = home;

  useEffect(() => onPreferencesChange(() => setPrefs(readPreferences())), []);

  /* start and stop the engine */
  useEffect(() => {
    if (!on || !canvas.current) return;
    let gone = false, tidy = () => undefined as void;
    const el = canvas.current;
    void import("../world/engine").then(({ World }) => {
      if (gone) return;
      let w: World;
      try { w = new World(el, still()); } catch { setFailed(true); return; }
      world.current = w;
      let tick = 0, sizes = new Map<string, number>();
      w.onFrame = (list) => { if (homeRef.current) placeSigns(list, signs.current, allowedRef.current, still() || tick++ % 8 === 0, sizes); else { const s = list.find((x) => signs.current.has(x.to)); const a = s && signs.current.get(s.to); if (s && a) { a.style.transform = `translate(${s.x}px,${Math.max(s.y, small() ? 106 : 124)}px)`; a.style.opacity = s.visible ? "1" : "0"; } } };
      const wake = () => { const covered = window.scrollY > window.innerHeight * (homeRef.current ? 0.98 : 0.5); if (document.hidden || covered || still()) w.stop(); else w.start(); };
      const size = () => { sizes = new Map(); w.resize(); };
      wake(); setCity({ ready: true });
      window.addEventListener("resize", size); window.addEventListener("scroll", wake, { passive: true }); document.addEventListener("visibilitychange", wake);
      const party = onCelebrate(() => w.celebrate());
      tidy = () => { window.removeEventListener("resize", size); window.removeEventListener("scroll", wake); document.removeEventListener("visibilitychange", wake); party(); w.dispose(); world.current = null; setCity({ ready: false }); };
    }).catch(() => setFailed(true));
    return () => { gone = true; tidy(); };
  }, [on, prefs.reduceMotion]);

  /* fly to wherever the app is */
  const flown = useRef(false);
  useEffect(() => { if (!ready) flown.current = false; }, [ready]);
  useEffect(() => {
    const w = world.current; if (!ready || !w) return;
    const fly = (first = false) => w.goTo(home || !place ? null : place.to, framing(!user ? "login" : home ? "overview" : "place"), first);
    fly(!flown.current); flown.current = true; w.setHover(null);
    if (indoors) w.stop(); else if (!document.hidden && !still()) w.start();
    const again = () => fly(); window.addEventListener("resize", again); return () => window.removeEventListener("resize", again);
  }, [ready, home, place, user, indoors]);

  /* time of day: the clock on the wall, the dark theme, or the hand-turned dial */
  const live = now.getHours() + now.getMinutes() / 60, dark = prefs.theme !== "daylight";
  const shown = hour ?? (dark ? 21.4 : live);
  const lit = useRef(false);
  useEffect(() => { if (!ready) { lit.current = false; return; } world.current?.setHour(shown, lit.current && hour === null); lit.current = true; }, [ready, shown, hour]);
  useEffect(() => { if (ready) world.current?.setSnow(prefs.festival === "christmas"); }, [ready, prefs.festival]);

  // Before sign-in there are no numbers to show, so the tower is simply lit.
  useEffect(() => { if (ready) world.current?.setTown(user ? town ?? { total: 0, lit: 0 } : { total: 96, lit: 62 }); }, [ready, user, town]);

  /* real numbers from the office */
  useEffect(() => {
    if (!user) return;
    let gone = false;
    apiRequest<Dash>("/dashboard").then((d) => {
      if (gone) return;
      const month = d.charts.find((c) => c.id === "my-month")?.slices ?? [], days = Math.round(month.reduce((n, s) => n + s.value, 0)), present = month.find((s) => s.label === "Present")?.value ?? 0;
      const per = d.org ? Math.max(1, Math.ceil(d.org.headcount / 160)) : 1;
      setTown(d.org ? { total: Math.ceil(d.org.headcount / per), lit: Math.round(d.org.presentToday / per) } : { total: days, lit: present });
      if (d.org) { setBadge("/employees", `${d.org.presentToday} in`); setBadge("/leave", d.org.pendingApprovals ? `${d.org.pendingApprovals} to approve` : null); }
      else { setBadge("/employees", null); setBadge("/leave", d.mine.pendingLeave ? `${d.mine.pendingLeave} pending` : null); }
    }).catch(() => undefined);
    apiRequest<Now>("/meetings/now").then((n) => { if (gone) return; world.current?.setLive(n.live.length > 0); setBadge("/meetings", n.live.length ? "Live now" : null); }).catch(() => undefined);
    return () => { gone = true; };
  }, [user, home, ready]);
  useEffect(() => { if (!user) setTown(null); }, [user]);

  useEffect(() => { if (home) world.current?.setHover(hover); }, [hover, home]);

  /* drag to turn the island, click a building to go in */
  const down = (e: PointerEvent) => { press.current = { x: e.clientX, y: e.clientY, far: false }; };
  const move = (e: PointerEvent) => {
    const w = world.current; if (!w) return;
    w.lookAt((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    const p = press.current;
    if (p && home) { const dx = e.clientX - p.x; if (p.far || Math.abs(dx) > 5) { p.far = true; w.turn(dx); p.x = e.clientX; } return; }
    if (home && e.pointerType === "mouse") { const to = w.pick(e.clientX, e.clientY); setHover(to && allowed.has(to) ? to : null); }
  };
  const up = (e: PointerEvent) => {
    const p = press.current; press.current = null;
    if (!home || !p || p.far) return;
    const to = world.current?.pick(e.clientX, e.clientY); if (to && allowed.has(to)) go(to);
  };

  const shownSigns = home ? open : place && !indoors ? [place] : [];
  return (
    <div className={`city ${phaseAt(Math.floor(shown))}${ready ? " ready" : ""}${home ? " home" : ""}${hover ? " aim" : ""}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { press.current = null; }} onPointerLeave={() => { press.current = null; setHover(null); }}>
      {on ? <canvas ref={canvas} aria-hidden="true" /> : <DayScene start={user?.workStartTime ?? "09:00"} end={user?.workEndTime ?? "18:00"} town={user ? town ?? undefined : { total: 96, lit: 58 }} />}
      {on && ready && (
        <nav className="signs" aria-label="Workspace map">
          {shownSigns.map((p) => {
            const item = ITEMS.get(p.to)!, badge = badges[p.to];
            return (
              <Link key={p.to} to={p.to} ref={(el) => { if (el) signs.current.set(p.to, el); else signs.current.delete(p.to); }} data-rank={p.rank} className={`sign${hover === p.to ? " on" : ""}${badge && home ? " told" : ""}${badge === "Live now" ? " live" : ""}`} aria-label={badge ? `${item.label}, ${badge}` : item.label} onPointerEnter={() => setHover(p.to)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(p.to)} onBlur={() => setHover(null)}>
                <span>{item.icon}<b>{home ? item.label : p.what}</b>{badge && home && <em>{badge}</em>}</span>
              </Link>
            );
          })}
        </nav>
      )}
    </div>
  );
}

/** Pins signs to their buildings; when two would overlap, the less used one shrinks to its icon. */
function placeSigns(list: Sign[], els: Map<string, HTMLAnchorElement>, allowed: Set<string>, sort: boolean, sizes: Map<string, number>) {
  const shown = list.filter((s) => allowed.has(s.to) && els.has(s.to));
  for (const s of shown) { const el = els.get(s.to)!; const half = (el.classList.contains("mini") ? 34 : sizes.get(s.to) ?? 120) / 2 + 8; s.x = Math.min(Math.max(s.x, half), window.innerWidth - half); el.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px)`; el.style.opacity = s.visible ? "1" : "0"; el.style.pointerEvents = s.visible ? "" : "none"; el.style.zIndex = String(500 - Math.round(s.depth)); }
  if (!sort) return;
  // Signs keep clear of the greeting and controls that sit over the city.
  const blocks = [...document.querySelectorAll(".hero h1, .hero .nudge, .timedial, .hero-key, .citydock, .appbar .brand")].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
  const boxes: { x: number; y: number; w: number }[] = [], narrow = window.innerWidth <= 860;
  const rank = (s: Sign) => (els.get(s.to)!.classList.contains("told") ? -10 : 0) + Number(els.get(s.to)!.dataset.rank);
  for (const s of [...shown].sort((a, b) => rank(a) - rank(b))) {
    const el = els.get(s.to)!, body = el.firstElementChild as HTMLElement;
    if (!sizes.has(s.to)) { el.classList.remove("mini"); sizes.set(s.to, body.offsetWidth); }
    const hits = (w: number) => boxes.some((b) => Math.abs(b.x - s.x) < (b.w + w) / 2 + 5 && Math.abs(b.y - s.y) < 38) || blocks.some((r) => s.x + w / 2 > r.left - 4 && s.x - w / 2 < r.right + 4 && s.y - 43 < r.bottom && s.y > r.top);
    const w = sizes.get(s.to)!, mini = (narrow && rank(s) > 1) || hits(w); el.classList.toggle("mini", mini); el.classList.toggle("gone", mini && hits(34)); if (!(mini && hits(34))) boxes.push({ x: s.x, y: s.y, w: mini ? 34 : w });
  }
}
