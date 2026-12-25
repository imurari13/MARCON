import { useCallback, useEffect, useRef, useState } from "react";
import { apiRequest } from "../services/api";

export interface Participant { id: string; userId: string; name: string; mic: boolean; cam: boolean; stream: MediaStream | null; self?: boolean }
export interface ChatLine { id: string; name: string; text: string; at: number; mine: boolean }
export interface Reaction { key: number; id: string; emoji: string }
type Status = "idle" | "connecting" | "live" | "ended" | "error";

const wsUrl = () => {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) || (import.meta.env.PROD ? "https://agibble-hrms-api.onrender.com/api" : "/api");
  const origin = base.startsWith("http") ? base.replace(/\/api\/?$/, "") : window.location.origin;
  return `${origin.replace(/^http/, "ws")}/ws/meetings`;
};

/**
 * Full-mesh WebRTC room. The newcomer calls everyone already inside; the server only relays signalling messages.
 * Camera/microphone are toggled with `track.enabled` so no renegotiation is ever needed; screen share swaps the video track.
 */
export function useMeetingRoom(meetingId: string, local: MediaStream | null, enabled: boolean) {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [people, setPeople] = useState<Participant[]>([]);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [sharing, setSharing] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const meId = useRef("");
  const links = useRef(new Map<string, { pc: RTCPeerConnection; queue: RTCIceCandidateInit[] }>());
  const ice = useRef<RTCIceServer[]>([{ urls: "stun:stun.l.google.com:19302" }]);
  const screen = useRef<MediaStream | null>(null);
  const reactionKey = useRef(0);

  const send = (data: unknown) => { if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(data)); };
  const patch = (id: string, change: Partial<Participant>) => setPeople((list) => list.map((p) => p.id === id ? { ...p, ...change } : p));

  const connect = useCallback((peerId: string, initiator: boolean) => {
    if (links.current.has(peerId)) return links.current.get(peerId)!;
    const pc = new RTCPeerConnection({ iceServers: ice.current });
    const link = { pc, queue: [] as RTCIceCandidateInit[] };
    links.current.set(peerId, link);
    local?.getTracks().forEach((track) => pc.addTrack(track, local));
    // Someone without a camera or microphone can still see and hear everyone else.
    for (const kind of ["audio", "video"] as const) if (!local?.getTracks().some((t) => t.kind === kind)) pc.addTransceiver(kind, { direction: "recvonly" });
    pc.onicecandidate = (e) => { if (e.candidate) send({ t: "signal", to: peerId, data: { candidate: e.candidate } }); };
    pc.ontrack = (e) => patch(peerId, { stream: e.streams[0] ?? new MediaStream([e.track]) });
    pc.onconnectionstatechange = () => { if (pc.connectionState === "failed") pc.restartIce(); };
    if (initiator) void pc.createOffer().then(async (offer) => { await pc.setLocalDescription(offer); send({ t: "signal", to: peerId, data: { description: pc.localDescription } }); });
    return link;
  }, [local]);

  const drop = (peerId: string) => { links.current.get(peerId)?.pc.close(); links.current.delete(peerId); setPeople((l) => l.filter((p) => p.id !== peerId)); };

  const onSignal = useCallback(async (from: string, data: { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }) => {
    const link = connect(from, false);
    const { pc } = link;
    if (data.description) {
      await pc.setRemoteDescription(data.description);
      for (const c of link.queue.splice(0)) await pc.addIceCandidate(c).catch(() => undefined);
      if (data.description.type === "offer") { const answer = await pc.createAnswer(); await pc.setLocalDescription(answer); send({ t: "signal", to: from, data: { description: pc.localDescription } }); }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => undefined); else link.queue.push(data.candidate);
    }
  }, [connect]);

  useEffect(() => {
    if (!enabled || !local) return;
    let closed = false;
    setStatus("connecting");
    const open = async () => {
      try { ice.current = (await apiRequest<{ iceServers: RTCIceServer[] }>("/meetings/ice")).iceServers; } catch { /* the STUN default still works on most networks */ }
      if (closed) return;
      const ws = new WebSocket(wsUrl());
      socket.current = ws;
      ws.onopen = () => ws.send(JSON.stringify({ t: "join", meetingId, mic: local.getAudioTracks()[0]?.enabled ?? false, cam: local.getVideoTracks()[0]?.enabled ?? false }));
      ws.onmessage = (event) => {
        const m = JSON.parse(event.data as string);
        if (m.t === "joined") {
          meId.current = m.you.id; setIsHost(Boolean(m.host)); setStatus("live");
          setPeople([{ ...m.you, stream: local, self: true }, ...m.peers.map((p: Participant) => ({ ...p, stream: null }))]);
          for (const p of m.peers as Participant[]) connect(p.id, true);
        } else if (m.t === "peer-joined") { setPeople((l) => [...l, { ...m.peer, stream: null }]); connect(m.peer.id, false); }
        else if (m.t === "peer-left") drop(m.id);
        else if (m.t === "signal") void onSignal(m.from, m.data);
        else if (m.t === "state") patch(m.id, { mic: m.mic, cam: m.cam });
        else if (m.t === "chat") setChat((l) => [...l.slice(-199), { id: m.id, name: m.name, text: m.text, at: m.at, mine: m.id === meId.current }]);
        else if (m.t === "reaction") { const key = ++reactionKey.current; setReactions((l) => [...l, { key, id: m.id, emoji: m.emoji }]); window.setTimeout(() => setReactions((l) => l.filter((r) => r.key !== key)), 3200); }
        else if (m.t === "replaced") { setStatus("ended"); setError("You joined this meeting from another tab or device."); }
        else if (m.t === "error") { setStatus("error"); setError(m.message); }
      };
      ws.onclose = () => { if (!closed) setStatus((s) => s === "error" || s === "ended" ? s : "ended"); };
    };
    void open();
    return () => { closed = true; socket.current?.close(); for (const l of links.current.values()) l.pc.close(); links.current.clear(); screen.current?.getTracks().forEach((t) => t.stop()); setPeople([]); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, local, meetingId]);

  const setMedia = (mic: boolean, cam: boolean) => { local?.getAudioTracks().forEach((t) => { t.enabled = mic; }); local?.getVideoTracks().forEach((t) => { t.enabled = cam; }); send({ t: "state", mic, cam }); patch(meId.current, { mic, cam }); };
  const swapVideo = (track: MediaStreamTrack | undefined) => { if (!track) return; for (const { pc } of links.current.values()) pc.getSenders().find((s) => s.track?.kind === "video")?.replaceTrack(track).catch(() => undefined); };

  const toggleShare = async (stop = false) => {
    const camera = local?.getVideoTracks()[0];
    if (sharing || stop) { screen.current?.getTracks().forEach((t) => t.stop()); screen.current = null; swapVideo(camera); setSharing(false); patch(meId.current, { stream: local }); return; }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screen.current = display; const track = display.getVideoTracks()[0];
      swapVideo(track); setSharing(true); patch(meId.current, { stream: new MediaStream([track, ...(local?.getAudioTracks() ?? [])]) });
      track!.onended = () => { swapVideo(camera); setSharing(false); screen.current = null; patch(meId.current, { stream: local }); };
    } catch { /* the person closed the picker */ }
  };

  return {
    status, error, people, chat, reactions, sharing, isHost, meId: meId.current,
    setMedia, toggleShare,
    say: (text: string) => send({ t: "chat", text }),
    react: (emoji: string) => send({ t: "reaction", emoji }),
    leave: () => { socket.current?.close(); },
  };
}
