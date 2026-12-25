import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../services/api";
import { Card, Empty, PageHead, Skeleton } from "../components/ui";
import { useToast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import { notifyNotificationsChanged } from "../hooks/useUnread";
import { IconBell, IconCalendar, IconCheck, IconClock, IconInbox, IconUsers } from "../components/Icons";

type Notification = { _id: string; title: string; body: string; type: string; link?: string | null; readAt: string | null; createdAt: string };
type Announcement = { _id: string; title: string; body: string; publishedAt: string; acknowledgedBy: string[] };

const tone = (type: string) => type === "MISSED_CHECKOUT" ? "bad" : type === "REMINDER" || type === "TEAM_ALERT" ? "warn" : type === "LEAVE" || type === "WFH" ? "info" : "mute";
const icon = (type: string) => type === "REMINDER" || type === "MISSED_CHECKOUT" || type === "ATTENDANCE" ? <IconClock /> : type === "LEAVE" || type === "WFH" ? <IconCalendar /> : type === "TEAM_ALERT" ? <IconUsers /> : type === "ANNOUNCEMENT" ? <IconInbox /> : <IconBell />;

function ago(iso: string): string {
  const seconds = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
const dayGroup = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  return same(d, t) ? "Today" : same(d, y) ? "Yesterday" : "Earlier";
};

export default function NotificationsPage() {
  const toast = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [notes, setNotes] = useState<Notification[] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [announcement, setAnnouncement] = useState({ title: "", body: "", audience: "ALL" as "ALL" | "MANAGERS" });
  const [publishing, setPublishing] = useState(false);
  const canPublish = user?.role === "CEO" || user?.role === "HR";

  const load = useCallback(async () => {
    const [notifications, companyAnnouncements] = await Promise.all([
      apiRequest<{ notifications: Notification[] }>("/communications/notifications"),
      apiRequest<{ announcements: Announcement[] }>("/communications/announcements"),
    ]);
    setNotes(notifications.notifications);
    setAnnouncements(companyAnnouncements.announcements);
    notifyNotificationsChanged();
  }, []);
  useEffect(() => { void load().catch((error: Error) => toast(error.message, "bad")); }, [load, toast]);

  const unread = notes?.filter((n) => !n.readAt).length ?? 0;
  const groups = useMemo(() => {
    const shown = (notes ?? []).filter((n) => filter === "all" || !n.readAt);
    const order = ["Today", "Yesterday", "Earlier"];
    return order.map((label) => ({ label, items: shown.filter((n) => dayGroup(n.createdAt) === label) })).filter((g) => g.items.length);
  }, [notes, filter]);

  const markRead = async (id: string) => { await apiRequest(`/communications/notifications/${id}/read`, { method: "POST" }); };
  const open = async (note: Notification) => {
    try { if (!note.readAt) await markRead(note._id); } catch { /* opening the link matters more than the read flag */ }
    if (note.link) navigate(note.link); else await load();
  };
  const readOne = async (id: string) => { try { await markRead(id); await load(); } catch (error) { toast((error as Error).message, "bad"); } };
  const readAll = async () => {
    try { await apiRequest("/communications/notifications/read-all", { method: "POST" }); await load(); toast("All caught up"); }
    catch (error) { toast((error as Error).message, "bad"); }
  };
  const acknowledge = async (id: string) => {
    try { await apiRequest(`/communications/announcements/${id}/acknowledge`, { method: "POST" }); await load(); toast("Acknowledged"); }
    catch (error) { toast((error as Error).message, "bad"); }
  };
  const publish = async (event: FormEvent) => {
    event.preventDefault();
    setPublishing(true);
    try {
      await apiRequest("/communications/announcements", { method: "POST", body: JSON.stringify(announcement) });
      setAnnouncement({ title: "", body: "", audience: "ALL" });
      await load();
      toast("Announcement published");
    } catch (error) { toast((error as Error).message, "bad"); }
    finally { setPublishing(false); }
  };

  return <>
    <PageHead title="Updates" sub="Reminders, approvals and company notices in one place" />
    <Card>
      <div className="notice-head">
        <h3>Notifications{unread > 0 && <span className="pill role">{unread} new</span>}</h3>
        <div className="notice-tools">
          <div className="seg" role="tablist" aria-label="Filter notifications">
            <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All</button>
            <button role="tab" aria-selected={filter === "unread"} className={filter === "unread" ? "on" : ""} onClick={() => setFilter("unread")}>Unread</button>
          </div>
          <button className="btn sm" disabled={!unread} onClick={() => void readAll()}><IconCheck /> Mark all read</button>
        </div>
      </div>
      {!notes ? <Skeleton /> : !groups.length ? <Empty icon={<IconCheck />} text={filter === "unread" ? "Nothing unread — you’re all caught up" : "No notifications yet"} /> : groups.map((g) => (
        <div key={g.label} className="notice-group">
          <small className="group-label">{g.label}</small>
          <div className="notice-list">{g.items.map((note) => (
            <article key={note._id} className={`notice ${tone(note.type)} ${note.readAt ? "" : "unread"}`}>
              <span className="notice-icon">{icon(note.type)}</span>
              <button className="notice-main" onClick={() => void open(note)}>
                <b>{note.title}</b><p>{note.body}</p><small>{ago(note.createdAt)}{note.link ? " · tap to open" : ""}</small>
              </button>
              {!note.readAt && <button className="btn sm ghost" onClick={() => void readOne(note._id)} aria-label={`Mark "${note.title}" as read`}>Mark read</button>}
            </article>
          ))}</div>
        </div>
      ))}
    </Card>
    {canPublish && <Card>
      <h3>Publish announcement</h3>
      <form className="grid-form" onSubmit={publish}>
        <label>Title<input required minLength={3} maxLength={160} value={announcement.title} onChange={(event) => setAnnouncement({ ...announcement, title: event.target.value })} /></label>
        <label>Audience<select value={announcement.audience} onChange={(event) => setAnnouncement({ ...announcement, audience: event.target.value as "ALL" | "MANAGERS" })}><option value="ALL">Everyone</option><option value="MANAGERS">Managers only</option></select></label>
        <label className="span">Message<textarea required minLength={3} maxLength={5000} value={announcement.body} onChange={(event) => setAnnouncement({ ...announcement, body: event.target.value })} /></label>
        <button className="btn primary" disabled={publishing}>{publishing ? "Publishing…" : "Publish"}</button>
      </form>
    </Card>}
    <Card>
      <h3>Announcements</h3>
      {!announcements ? <Skeleton /> : !announcements.length ? <Empty icon={<IconInbox />} text="No announcements" /> : <div className="notice-list">{announcements.map((item) => {
        const acked = Boolean(user && item.acknowledgedBy?.includes(user.id));
        return <article key={item._id} className="notice mute"><span className="notice-icon"><IconInbox /></span><div className="notice-main static"><b>{item.title}</b><p>{item.body}</p><small>{new Date(item.publishedAt).toLocaleDateString()}</small></div>{acked ? <span className="pill approved">Acknowledged</span> : <button className="btn sm" onClick={() => void acknowledge(item._id)}>Acknowledge</button>}</article>;
      })}</div>}
    </Card>
  </>;
}
