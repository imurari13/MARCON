import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ACCOUNT, visibleNav } from "../lib/nav";
import { readPreferences, updatePreferences } from "../lib/prefs";
import type { UserRole } from "../types";
import { IconArrowRight, IconCalendar, IconCornerDownLeft, IconLogout, IconMoon, IconSearch, IconSun, IconVideo } from "./Icons";

interface Entry { id: string; group: string; label: string; hint?: string; icon: ReactNode; keywords?: string; run: () => void }

/** Score a candidate against the query: prefix > word-start > substring > in-order letters. 0 means no match. */
function score(q: string, text: string): number {
  if (!q) return 1;
  const t = text.toLowerCase();
  if (t.startsWith(q)) return 100 - t.length / 100;
  if (t.includes(` ${q}`)) return 80;
  if (t.includes(q)) return 60;
  let i = 0;
  for (const ch of t) if (ch === q[i]) i++;
  return i === q.length ? 20 : 0;
}

export default function CommandPalette({ open, onClose, role, onSignOut }: { open: boolean; onClose: () => void; role?: UserRole; onSignOut: () => void }) {
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => { if (open) { setQ(""); setActive(0); requestAnimationFrame(() => input.current?.focus()); } }, [open]);

  const entries = useMemo<Entry[]>(() => {
    const go = (to: string) => () => { navigate(to); onClose(); };
    const pages = [...visibleNav(role).flatMap((g) => g.items.map((i) => ({ ...i, group: g.label || "Workspace" }))), ...ACCOUNT.map((i) => ({ ...i, group: "Account" }))];
    const dark = readPreferences().theme !== "daylight";
    return [
      ...pages.map((p) => ({ id: p.to, group: "Go to", label: p.label, hint: p.group, icon: p.icon, keywords: p.keywords, run: go(p.to) })),
      { id: "a-leave", group: "Actions", label: "Request time off", icon: <IconCalendar />, keywords: "leave vacation new", run: go("/leave") },
      { id: "a-meet", group: "Actions", label: "Schedule a meeting", icon: <IconVideo />, keywords: "call video new", run: go("/meetings") },
      { id: "a-theme", group: "Actions", label: dark ? "Switch to light theme" : "Switch to dark theme", icon: dark ? <IconSun /> : <IconMoon />, keywords: "theme appearance mode dark light", run: () => { updatePreferences({ theme: dark ? "daylight" : "midnight" }); onClose(); } },
      { id: "a-out", group: "Actions", label: "Sign out", icon: <IconLogout />, keywords: "logout log out", run: () => { onClose(); onSignOut(); } },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, open]);

  const results = useMemo(() => {
    const query = q.trim().toLowerCase();
    return entries
      .map((e) => ({ e, s: Math.max(score(query, e.label), score(query, e.keywords ?? "") * 0.8, score(query, e.hint ?? "") * 0.5) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => (query ? b.s - a.s : 0))
      .map((r) => r.e);
  }, [entries, q]);

  useEffect(() => { setActive(0); }, [q]);
  useEffect(() => { list.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  if (!open) return null;
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); results[active]?.run(); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  // Group in display order while keeping one running index for keyboard focus.
  const groups: { name: string; rows: { e: Entry; i: number }[] }[] = [];
  results.forEach((e, i) => {
    const name = q.trim() ? "Results" : e.group;
    const g = groups.find((x) => x.name === name) ?? (groups.push({ name, rows: [] }), groups[groups.length - 1]!);
    g.rows.push({ e, i });
  });

  return createPortal(
    <div className="cmdk-scrim" onMouseDown={onClose}>
      <div className="cmdk" role="dialog" aria-modal="true" aria-label="Command menu" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}>
        <div className="cmdk-input">
          <IconSearch />
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search pages and actions…" aria-label="Search pages and actions"
            role="combobox" aria-expanded="true" aria-controls="cmdk-list" aria-activedescendant={results[active] ? `cmdk-${results[active]!.id}` : undefined} />
          <kbd>Esc</kbd>
        </div>
        <div className="cmdk-list" id="cmdk-list" role="listbox" ref={list}>
          {results.length === 0 && <p className="cmdk-empty">No matches for “{q}”</p>}
          {groups.map((g) => (
            <div key={g.name} className="cmdk-group" role="presentation">
              <small>{g.name}</small>
              {g.rows.map(({ e, i }) => (
                <button key={e.id} id={`cmdk-${e.id}`} data-i={i} role="option" aria-selected={i === active} className={i === active ? "on" : ""}
                  onMouseMove={() => setActive(i)} onClick={e.run}>
                  <span className="cmdk-ico">{e.icon}</span>
                  <span className="cmdk-label">{e.label}</span>
                  {e.hint && <span className="cmdk-hint">{e.hint}</span>}
                  {i === active && <IconArrowRight />}
                </button>
              ))}
            </div>
          ))}
        </div>
        <div className="cmdk-foot"><span><kbd>↑</kbd><kbd>↓</kbd> to move</span><span><kbd><IconCornerDownLeft /></kbd> to open</span></div>
      </div>
    </div>,
    document.body,
  );
}
