import { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../services/api";
import { Card, Empty, PageHead, Skeleton } from "../components/ui";
import { useToast } from "../components/Toast";
import HappeningNow from "../components/HappeningNow";

type Announcement = { _id: string; title: string; body: string; publishedAt: string; acknowledgedBy: string[] };
export default function AnnouncementsPage() {
  const toast = useToast(); const [items, setItems] = useState<Announcement[] | null>(null);
  const load = useCallback(async () => setItems((await apiRequest<{ announcements: Announcement[] }>("/communications/announcements")).announcements), []);
  useEffect(() => { void load().catch((error: Error) => toast(error.message, "bad")); }, [load, toast]);
  async function acknowledge(id: string) { try { await apiRequest(`/communications/announcements/${id}/acknowledge`, { method: "POST" }); await load(); toast("Announcement acknowledged"); } catch (error) { toast((error as Error).message, "bad"); } }
  return <><PageHead title="Announcements" sub="Important company updates for everyone." /><HappeningNow /><section className="announcement-hero" data-r><h2>What the whole team needs to know.</h2><p>Announcements are visible here for every member of your organization.</p></section><Card>{!items ? <Skeleton rows={4} /> : !items.length ? <Empty icon={<span>—</span>} text="No announcements yet" /> : <div className="announcement-feed">{items.map(item => <article key={item._id} className="announcement-card"><time>{new Date(item.publishedAt).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })}</time><h2>{item.title}</h2><p>{item.body}</p><button className="btn sm" onClick={() => void acknowledge(item._id)}>Mark as read</button></article>)}</div>}</Card></>;
}
