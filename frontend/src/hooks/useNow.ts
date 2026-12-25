import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../services/api";

export interface LiveMeeting { id: string; title: string; host: string; isHost: boolean; startsAt: string; durationMinutes: number; inRoom: number; live: boolean; startsInSeconds: number }
export interface NowFeed {
  live: LiveMeeting[]; soon: LiveMeeting[];
  announcements: { id: string; title: string; body: string; publishedAt: string; acknowledged: boolean }[];
  today: { date: string; holiday: string | null; onLeave: number };
}

/** The "what is happening right now" feed; refreshes every 20 s while the tab is visible. */
export function useNow(): { feed: NowFeed | null; reload: () => void } {
  const [feed, setFeed] = useState<NowFeed | null>(null);
  const reload = useCallback(() => { apiRequest<NowFeed>("/meetings/now").then(setFeed).catch(() => undefined); }, []);
  useEffect(() => {
    reload();
    const tick = () => { if (document.visibilityState === "visible") reload(); };
    const t = window.setInterval(tick, 20_000);
    window.addEventListener("focus", tick);
    return () => { window.clearInterval(t); window.removeEventListener("focus", tick); };
  }, [reload]);
  return { feed, reload };
}
