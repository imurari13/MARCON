import { Suspense, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useReveal } from "../hooks/useMotion";
import { useUnread } from "../hooks/useUnread";
import { ACCOUNT, locate, visibleNav } from "../lib/nav";
import { applyPreferences, onPreferencesChange, readPreferences, updatePreferences, type Festival } from "../lib/prefs";
import { reduced } from "../lib/gsap";
import { Avatar } from "./ui";
import CommandPalette from "./CommandPalette";
import Embers from "./Embers";
import Snowfall from "./Snowfall";
import { IconBell, IconCalendar, IconChevronDown, IconClock, IconGrid, IconHome, IconLogout, IconMoon, IconSearch, IconSun, IconX } from "./Icons";

const COLLAPSE_KEY = "marcon.nav-collapsed";
const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export default function Layout() {
  const { user, logout } = useAuth();
  const main = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();
  const unread = useUnread(Boolean(user));
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [theme, setTheme] = useState(() => readPreferences().theme);
  const [festival, setFestival] = useState<Festival>(() => readPreferences().festival);
  const [collapsed, setCollapsed] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(COLLAPSE_KEY) ?? "[]"); } catch { return []; } });

  useEffect(() => { setMore(false); setMenu(false); window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    applyPreferences(readPreferences(), false);
    return onPreferencesChange(() => { const p = readPreferences(); setTheme(p.theme); setFestival(p.festival); });
  }, []);
  useEffect(() => {
    // Warm the most-used page chunks while the browser is idle so navigation feels instant.
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback ?? ((f: () => void) => window.setTimeout(f, 800));
    idle(() => { void import("../pages/AttendancePage"); void import("../pages/LeavePage"); void import("../pages/CalendarPage"); void import("../pages/HolidaysPage"); });
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); }
      else if (e.key === "/" && !(e.target instanceof HTMLElement && e.target.closest("input,textarea,select,[contenteditable]"))) { e.preventDefault(); setPalette(true); }
      else if (e.key === "Escape") { setMenu(false); setMore(false); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const away = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [menu]);

  useReveal(main, [pathname]);

  if (!user) return null;
  const groups = visibleNav(user.role);
  const here = locate(pathname);
  const dark = theme !== "daylight";
  const toggleTheme = () => updatePreferences({ theme: dark ? "daylight" : "midnight" });
  const toggleGroup = (id: string) => setCollapsed((c) => { const next = c.includes(id) ? c.filter((x) => x !== id) : [...c, id]; localStorage.setItem(COLLAPSE_KEY, JSON.stringify(next)); return next; });
  const badge = (to: string) => to === "/updates" && unread > 0 ? <em className="count-badge" aria-label={`${unread} unread`}>{unread > 99 ? "99+" : unread}</em> : null;
  const signOut = () => void logout();
  const title = user.designation || user.role.charAt(0) + user.role.slice(1).toLowerCase();

  const bell = (
    <NavLink to="/updates" className="icon-btn bell" aria-label={unread ? `Updates, ${unread} unread` : "Updates"} title="Updates">
      <IconBell />{unread > 0 && <em className="count-badge dot">{unread > 9 ? "9+" : unread}</em>}
    </NavLink>
  );

  return (
    <>
      {festival === "christmas" && !reduced() && <Snowfall />}
      {festival === "diwali" && !reduced() && <Embers fixed intensity={0.4} />}
      <a className="skip-link" href="#main">Skip to content</a>
      <div className="shell">
        <aside aria-label="Sidebar">
          <Link to="/dashboard" className="brand" aria-label="MarcOn home">
            <img src="/marcamor-mark.png" width="28" height="28" alt="" />
            <span><b>MarcOn</b><small>Marcamor workspace</small></span>
          </Link>
          <button className="search-trigger" onClick={() => setPalette(true)}>
            <IconSearch /><span>Search</span><kbd>{isMac ? "⌘" : "Ctrl"} K</kbd>
          </button>
          <nav className="side-nav" aria-label="Main">
            {groups.map((g) => {
              const shut = g.label && collapsed.includes(g.id) && !g.items.some((i) => pathname.startsWith(i.to));
              return (
                <div className="nav-group" key={g.id}>
                  {g.label && (
                    <button className={`nav-label${shut ? " shut" : ""}`} onClick={() => toggleGroup(g.id)} aria-expanded={!shut}>
                      {g.label}<IconChevronDown />
                    </button>
                  )}
                  {!shut && g.items.map((i) => <NavLink key={i.to} to={i.to}>{i.icon}<span>{i.label}</span></NavLink>)}
                </div>
              );
            })}
          </nav>
          <div className="side-foot" ref={menuRef}>
            {menu && (
              <div className="user-menu" role="menu">
                <div className="um-head"><b>{user.fullName}</b><small>{user.email}</small></div>
                {ACCOUNT.map((i) => <NavLink key={i.to} to={i.to} role="menuitem">{i.icon}<span>{i.label}</span>{badge(i.to)}</NavLink>)}
                <button role="menuitem" onClick={toggleTheme}>{dark ? <IconSun /> : <IconMoon />}<span>{dark ? "Light theme" : "Dark theme"}</span></button>
                <hr />
                <button role="menuitem" className="danger" onClick={signOut}><IconLogout /><span>Sign out</span></button>
              </div>
            )}
            <button className={`me${menu ? " open" : ""}`} onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu}>
              <Avatar name={user.fullName} />
              <span className="me-text"><b>{user.fullName}</b><small>{title}</small></span>
              <IconChevronDown />
            </button>
          </div>
        </aside>

        <div className="workspace">
          <header className="appbar">
            <nav className="crumbs" aria-label="Breadcrumb">
              {here?.group && <><span>{here.group}</span><i>/</i></>}
              <b>{here?.label ?? "MarcOn"}</b>
            </nav>
            <div className="appbar-r">
              <button className="icon-btn" onClick={() => setPalette(true)} aria-label="Search" title={`Search (${isMac ? "⌘" : "Ctrl"} K)`}><IconSearch /></button>
              <button className="icon-btn" onClick={toggleTheme} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Light theme" : "Dark theme"}>{dark ? <IconSun /> : <IconMoon />}</button>
              {bell}
            </div>
          </header>
          <header className="topbar">
            <Link to="/dashboard" className="brand" aria-label="MarcOn home"><img src="/marcamor-mark.png" width="26" height="26" alt="" /><b>{here?.label ?? "MarcOn"}</b></Link>
            <div className="topbar-r">
              <button className="icon-btn" onClick={() => setPalette(true)} aria-label="Search"><IconSearch /></button>
              {bell}
            </div>
          </header>
          <main id="main" ref={main}><Suspense fallback={<div className="page-loading"><span /><span /><span /></div>}><Outlet /></Suspense></main>
        </div>
      </div>

      <nav className="tabbar" aria-label="Primary">
        <NavLink to="/dashboard" className="tab"><IconHome /><span>Home</span></NavLink>
        <NavLink to="/attendance" className="tab"><IconClock /><span>Attendance</span></NavLink>
        <NavLink to="/leave" className="tab"><IconCalendar /><span>Leave</span></NavLink>
        <NavLink to="/calendar" className="tab"><IconCalendar /><span>Calendar</span></NavLink>
        <button className={`tab${more ? " active" : ""}`} onClick={() => setMore((v) => !v)} aria-expanded={more}><IconGrid /><span>More</span></button>
      </nav>
      {more && (
        <>
          <div className="sheet-scrim" onClick={() => setMore(false)} />
          <div className="sheet" role="dialog" aria-label="More">
            <div className="sheet-me">
              <Avatar name={user.fullName} /><div><b>{user.fullName}</b><small>{title}</small></div>
              <button className="icon-btn" onClick={() => setMore(false)} aria-label="Close"><IconX /></button>
            </div>
            {[...groups.filter((g) => g.label), { id: "account", label: "Account", items: ACCOUNT }].map((g) => (
              <div key={g.id} className="sheet-group">
                <small>{g.label}</small>
                <div className="sheet-grid">{g.items.map((i) => <NavLink key={i.to} to={i.to}>{i.icon}<span>{i.label}</span>{badge(i.to)}</NavLink>)}</div>
              </div>
            ))}
            <div className="sheet-actions">
              <button className="btn" onClick={toggleTheme}>{dark ? <IconSun /> : <IconMoon />} {dark ? "Light theme" : "Dark theme"}</button>
              <button className="btn" onClick={signOut}><IconLogout /> Sign out</button>
            </div>
          </div>
        </>
      )}
      <CommandPalette open={palette} onClose={() => setPalette(false)} role={user.role} onSignOut={signOut} />
    </>
  );
}
