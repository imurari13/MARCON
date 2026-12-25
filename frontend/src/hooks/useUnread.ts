import { useCallback, useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { apiRequest } from "../services/api";

export const NOTIFICATIONS_CHANGED = "marcon:notifications-changed";
export const notifyNotificationsChanged = () => window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));

/** Unread notification count: refreshed every minute, on focus, on navigation and after any read action. */
export function useUnread(enabled: boolean): number {
  const [count, setCount] = useState(0);
  const { pathname } = useLocation();
  const load = useCallback(() => {
    if (!enabled) return;
    apiRequest<{ count: number }>("/communications/notifications/unread-count").then((r) => setCount(r.count)).catch(() => undefined);
  }, [enabled]);
  useEffect(load, [load, pathname]);
  useEffect(() => {
    const visible = () => { if (document.visibilityState === "visible") load(); };
    const timer = window.setInterval(visible, 60_000);
    window.addEventListener("focus", visible);
    window.addEventListener(NOTIFICATIONS_CHANGED, load);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", visible); window.removeEventListener(NOTIFICATIONS_CHANGED, load); };
  }, [load]);
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\)\s*/, "");
    document.title = count > 0 ? `(${count}) ${base}` : base;
    return () => { document.title = base; };
  }, [count]);
  return count;
}
