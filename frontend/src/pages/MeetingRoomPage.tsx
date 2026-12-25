import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { apiRequest } from "../services/api";
import { reduced } from "../lib/gsap";
import { useToast } from "../components/Toast";
import { useAuth } from "../context/AuthContext";
import { useMeetingRoom } from "../hooks/useMeetingRoom";
import MeetingTile from "../components/MeetingTile";
import { IconChat, IconCopy, IconMic, IconMicOff, IconPhoneOff, IconScreen, IconSend, IconSmile, IconVideo, IconVideoOff, IconX } from "../components/Icons";

interface Meeting { id: string; title: string; description: string; host: string; startsAt: string; durationMinutes: number; status: string; isHost: boolean }
const EMOJI = ["👍", "👏", "🎉", "❤️", "😂", "✋"];
const clock = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function MeetingRoomPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const [meeting, setMeeting] = useState<Meeting | null>(null);
  const [missing, setMissing] = useState("");
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [joined, setJoined] = useState(false);
  const [mediaNote, setMediaNote] = useState("");
  const [pinned, setPinned] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [seconds, setSeconds] = useState(0);
  const preview = useRef<HTMLVideoElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const chatEnd = useRef<HTMLDivElement>(null);
  const room = useMeetingRoom(id, local, joined);

  useEffect(() => { apiRequest<{ meeting: Meeting }>(`/meetings/${id}`).then((r) => setMeeting(r.meeting)).catch((e: Error) => setMissing(e.message)); }, [id]);

  // Camera + microphone for the lobby. Falls back gracefully when one of them is missing or blocked.
  useEffect(() => {
    let stream: MediaStream | null = null, gone = false;
    (async () => {
      const attempts: MediaStreamConstraints[] = [{ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } }, { video: false, audio: true }, { video: true, audio: false }];
      for (const c of attempts) {
        try { stream = await navigator.mediaDevices.getUserMedia(c); break; } catch { /* try the next combination */ }
      }
      if (gone) { stream?.getTracks().forEach((t) => t.stop()); return; }
      if (!stream) { setMediaNote("Camera and microphone are blocked. You can still watch and listen."); stream = new MediaStream(); setMic(false); setCam(false); }
      else {
        if (!stream.getVideoTracks().length) { setCam(false); setMediaNote("No camera found — you’ll join with audio only."); }
        if (!stream.getAudioTracks().length) { setMic(false); setMediaNote((n) => n || "No microphone found — you’ll join muted."); }
      }
      setLocal(stream);
    })();
    return () => { gone = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  useEffect(() => { local?.getAudioTracks().forEach((t) => { t.enabled = mic; }); local?.getVideoTracks().forEach((t) => { t.enabled = cam; }); }, [local, mic, cam]);
  useEffect(() => { if (preview.current && local && preview.current.srcObject !== local) preview.current.srcObject = local; }, [local, joined]);
  useEffect(() => { if (room.status !== "live") return; const t = window.setInterval(() => setSeconds((s) => s + 1), 1000); return () => clearInterval(t); }, [room.status]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ behavior: "smooth" }); }, [room.chat.length, chatOpen]);

  // Lobby entrance.
  useLayoutEffect(() => {
    if (joined || reduced() || !meeting) return;
    const ctx = gsap.context(() => {
      gsap.from(".lobby-card", { y: 40, opacity: 0, duration: 0.8, ease: "expo.out" });
      gsap.from(".lobby-preview", { scale: 0.92, opacity: 0, duration: 0.9, ease: "back.out(1.4)", delay: 0.1 });
      gsap.from(".lobby-title span", { yPercent: 110, stagger: 0.04, duration: 0.7, ease: "expo.out", delay: 0.15 });
    });
    return () => ctx.revert();
  }, [joined, meeting]);

  // Drifting colour orbs behind the stage.
  useLayoutEffect(() => {
    if (!joined || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(".orb").forEach((orb, i) => gsap.to(orb, { x: () => gsap.utils.random(-160, 160), y: () => gsap.utils.random(-110, 110), scale: () => gsap.utils.random(0.8, 1.4), duration: gsap.utils.random(7, 12), ease: "sine.inOut", repeat: -1, yoyo: true, delay: i * 0.6 }));
    }, stage);
    return () => ctx.revert();
  }, [joined]);

  // Tiles glide to their new places whenever someone joins, leaves or is pinned.
  const flipState = useRef<Flip.FlipState | null>(null);
  const layoutKey = `${room.people.map((p) => p.id).join(",")}|${pinned}`;
  useLayoutEffect(() => {
    if (flipState.current && !reduced()) Flip.from(flipState.current, { duration: 0.65, ease: "power3.inOut", absolute: true, simple: true });
    flipState.current = grid.current ? Flip.getState(grid.current.querySelectorAll(".m-tile")) : null;
  }, [layoutKey]);

  // Floating reactions.
  const lastReaction = useRef(0);
  useEffect(() => {
    const r = room.reactions[room.reactions.length - 1];
    if (!r || r.key === lastReaction.current || !stage.current) return;
    lastReaction.current = r.key;
    const el = document.createElement("span");
    el.className = "float-emoji"; el.textContent = r.emoji; el.style.left = `${12 + Math.random() * 76}%`;
    stage.current.appendChild(el);
    if (reduced()) { window.setTimeout(() => el.remove(), 1500); return; }
    gsap.fromTo(el, { y: 0, scale: 0.4, opacity: 0 }, { keyframes: [{ scale: 1.5, opacity: 1, duration: 0.25 }, { y: -320, x: gsap.utils.random(-60, 60), scale: 1, opacity: 0, duration: 2.4, ease: "power1.out" }], onComplete: () => el.remove() });
  }, [room.reactions]);

  const ordered = useMemo(() => {
    const list = [...room.people];
    const top = pinned ? list.findIndex((p) => p.id === pinned) : -1;
    if (top > 0) list.unshift(list.splice(top, 1)[0]!);
    return list;
  }, [room.people, pinned]);

  const toggleMic = () => { const next = !mic; setMic(next); if (joined) room.setMedia(next, cam); };
  const toggleCam = () => { const next = !cam; setCam(next); if (joined) room.setMedia(mic, next); };
  const sendChat = (e: FormEvent) => { e.preventDefault(); if (draft.trim()) { room.say(draft); setDraft(""); } };
  const copyLink = async () => { try { await navigator.clipboard.writeText(window.location.href); toast("Meeting link copied"); } catch { toast(window.location.href); } };
  const leave = () => { room.leave(); setJoined(false); local?.getTracks().forEach((t) => t.stop()); navigate("/meetings"); };
  const hasCam = !!local?.getVideoTracks().length, hasMic = !!local?.getAudioTracks().length;

  if (missing) return <section className="card spot"><h3>Meeting</h3><p className="form-error">{missing}</p><Link className="btn" to="/meetings">Back to meetings</Link></section>;
  if (!meeting) return <div className="loading">Opening the room…</div>;
  if (meeting.status === "CANCELLED") return <section className="card spot"><h3>{meeting.title}</h3><p>This meeting was cancelled.</p><Link className="btn" to="/meetings">Back to meetings</Link></section>;

  if (room.status === "error" || room.status === "ended") {
    return <section className="card spot room-end"><h3>{room.status === "error" ? "Couldn’t join" : "You left the meeting"}</h3><p className="mute">{room.error || "Thanks for joining."}</p><div className="row"><button className="btn primary" onClick={() => window.location.reload()}>Rejoin</button><Link className="btn" to="/meetings">Back to meetings</Link></div></section>;
  }

  if (!joined) {
    return (
      <div className="lobby">
        <div className="lobby-card card">
          <small className="eyebrow">{meeting.isHost ? "You’re hosting" : `Hosted by ${meeting.host}`}</small>
          <h1 className="lobby-title">{meeting.title.split(" ").map((w, i) => <span key={i}>{w}&nbsp;</span>)}</h1>
          {meeting.description && <p className="mute">{meeting.description}</p>}
          <p className="mute">{new Date(meeting.startsAt).toLocaleString([], { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })} · {meeting.durationMinutes} min</p>
          {mediaNote && <p className="form-error">{mediaNote}</p>}
          <div className="lobby-controls">
            <button className={`round ${mic ? "" : "off"}`} onClick={() => setMic(!mic)} disabled={!hasMic} aria-label={mic ? "Mute microphone" : "Unmute microphone"}>{mic ? <IconMic /> : <IconMicOff />}</button>
            <button className={`round ${cam ? "" : "off"}`} onClick={() => setCam(!cam)} disabled={!hasCam} aria-label={cam ? "Turn camera off" : "Turn camera on"}>{cam ? <IconVideo /> : <IconVideoOff />}</button>
          </div>
          <button className="btn primary join-btn" disabled={!local} onClick={() => setJoined(true)}>{local ? "Join meeting" : "Checking your devices…"}</button>
          <Link to="/meetings" className="mute back-link">Not now</Link>
        </div>
        <div className="lobby-preview">
          <video ref={preview} autoPlay playsInline muted className={cam && hasCam ? "on" : ""} />
          {(!cam || !hasCam) && <div className="m-avatar big"><span>{(user?.fullName ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span></div>}
          <span className="preview-tag">Preview — only you can see this</span>
        </div>
      </div>
    );
  }

  const count = room.people.length;
  return (
    <div className="room" ref={stage}>
      <header className="room-top">
        <div><span className="live-pill"><i /> LIVE</span><b>{meeting.title}</b></div>
        <div className="room-meta"><span>{clock(seconds)}</span><span>{count} {count === 1 ? "person" : "people"}</span><button className="icon-btn" onClick={() => void copyLink()} aria-label="Copy meeting link"><IconCopy /></button></div>
      </header>
      <div className={`m-grid n${Math.min(count, 9)}${pinned ? " has-pin" : ""}`} ref={grid}>
        {room.status === "connecting" && <div className="loading">Connecting…</div>}
        {ordered.map((p, i) => <MeetingTile key={p.id} person={p} spotlight={!!pinned && i === 0} onPin={() => setPinned(pinned === p.id ? null : p.id)} />)}
      </div>
      {count === 1 && room.status === "live" && <p className="alone">You’re the first one here. Share the link and wait for others to join.</p>}
      <aside className={`room-chat${chatOpen ? " open" : ""}`} aria-hidden={!chatOpen}>
        <div className="chat-head"><b>In-meeting chat</b><button className="icon-btn" onClick={() => setChatOpen(false)} aria-label="Close chat"><IconX /></button></div>
        <div className="chat-lines">{room.chat.length === 0 && <p className="mute">Messages disappear when the meeting ends.</p>}{room.chat.map((c, i) => <div key={i} className={`chat-line${c.mine ? " mine" : ""}`}><small>{c.mine ? "You" : c.name}</small><p>{c.text}</p></div>)}<div ref={chatEnd} /></div>
        <form onSubmit={sendChat}><input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Message everyone" maxLength={1000} /><button className="icon-btn" aria-label="Send"><IconSend /></button></form>
      </aside>
      <footer className="dock">
        <button className={`round ${mic ? "" : "off"}`} onClick={toggleMic} disabled={!hasMic} aria-label={mic ? "Mute" : "Unmute"}>{mic ? <IconMic /> : <IconMicOff />}</button>
        <button className={`round ${cam ? "" : "off"}`} onClick={toggleCam} disabled={!hasCam} aria-label={cam ? "Camera off" : "Camera on"}>{cam ? <IconVideo /> : <IconVideoOff />}</button>
        <button className={`round ${room.sharing ? "active" : ""}`} onClick={() => void room.toggleShare()} disabled={!hasCam || !navigator.mediaDevices?.getDisplayMedia} aria-label="Share screen"><IconScreen /></button>
        <div className="emoji-wrap">
          {emojiOpen && <div className="emoji-pop">{EMOJI.map((e) => <button key={e} onClick={() => { room.react(e); setEmojiOpen(false); }}>{e}</button>)}</div>}
          <button className="round" onClick={() => setEmojiOpen(!emojiOpen)} aria-label="Reactions"><IconSmile /></button>
        </div>
        <button className={`round ${chatOpen ? "active" : ""}`} onClick={() => setChatOpen(!chatOpen)} aria-label="Chat"><IconChat />{!chatOpen && room.chat.length > 0 && <em className="count-badge dot">{Math.min(room.chat.length, 9)}</em>}</button>
        <button className="round hang" onClick={leave} aria-label="Leave meeting"><IconPhoneOff /></button>
      </footer>
    </div>
  );
}
