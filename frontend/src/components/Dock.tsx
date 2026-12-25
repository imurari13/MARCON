import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { ACCOUNT, visibleNav } from "../lib/nav";
import type { UserRole } from "../types";
import { PLACES } from "../world/places";
import { IconBell, IconHome, IconLogout, IconMoon, IconSearch, IconSun, IconUsers, IconClock, IconChart } from "./Icons";
import { Avatar } from "./ui";

const GROUP_ICON: Record<string, React.ReactNode> = { time: <IconClock />, collab: <IconUsers />, company: <IconChart /> };
const WHERE = new Map(PLACES.map((p) => [p.to, p.what]));

interface Props { role: UserRole; name: string; email: string; unread: number; dark: boolean; onTheme: () => void; onSearch: () => void; onSignOut: () => void }

/** The floating control bar that replaces a sidebar: districts open upwards, everything stays one or two clicks away. */
export default function Dock({ role, name, email, unread, dark, onTheme, onSearch, onSignOut }: Props) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState<string | null>(null);
  const root = useRef<HTMLElement>(null);
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(null); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const groups = visibleNav(role).filter((g) => g.label);
  const shown = groups.find((g) => g.id === open);
  const inGroup = (id: string) => groups.find((g) => g.id === id)?.items.find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));

  return (
    <nav className="citydock" aria-label="Main" ref={root}>
      {shown && (
        <div className="district" key={shown.id} id="district">
          {shown.items.map((i, n) => <NavLink key={i.to} to={i.to} style={{ animationDelay: `${n * 28}ms` }}><i>{i.icon}</i><span><b>{i.label}</b><small>{WHERE.get(i.to)}</small></span></NavLink>)}
        </div>
      )}
      {open === "me" && (
        <div className="district me-menu" id="district">
          <div className="um-head"><b>{name}</b><small>{email}</small></div>
          {ACCOUNT.map((i) => <NavLink key={i.to} to={i.to}><i>{i.icon}</i><span><b>{i.label}</b><small>{WHERE.get(i.to)}</small></span></NavLink>)}
          <button onClick={onSignOut}><i><IconLogout /></i><span><b>Sign out</b></span></button>
        </div>
      )}
      <NavLink to="/dashboard" className="dk"><IconHome /><span>Home</span></NavLink>
      {groups.map((g) => { const here = inGroup(g.id); return (
        <button key={g.id} className={`dk${here ? " active" : ""}${open === g.id ? " open" : ""}`} aria-expanded={open === g.id} aria-controls="district" onClick={() => setOpen(open === g.id ? null : g.id)} onPointerEnter={(e) => { if (open && e.pointerType === "mouse") setOpen(g.id); }}>
          {here?.icon ?? GROUP_ICON[g.id]}<span>{here?.label ?? g.label}</span>
        </button>); })}
      <hr />
      <button className="dk round" onClick={onSearch} aria-label="Search" title="Search (Ctrl K)"><IconSearch /></button>
      <button className="dk round" onClick={onTheme} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title={dark ? "Bring back the day" : "Turn it to night"}>{dark ? <IconSun /> : <IconMoon />}</button>
      <NavLink to="/updates" className="dk round" aria-label={unread ? `Updates, ${unread} unread` : "Updates"} title="Updates"><IconBell />{unread > 0 && <em className="count-badge dot">{unread > 9 ? "9+" : unread}</em>}</NavLink>
      <button className={`dk round${open === "me" ? " open" : ""}`} aria-expanded={open === "me"} aria-controls="district" aria-label={`Account, ${name}`} onClick={() => setOpen(open === "me" ? null : "me")}><Avatar name={name} /></button>
    </nav>
  );
}
