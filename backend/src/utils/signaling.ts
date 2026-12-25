import crypto from "node:crypto";
import { ServerResponse, type IncomingMessage, type Server } from "node:http";
import type { Duplex } from "node:stream";
import type { RequestHandler } from "express";
import { WebSocket, WebSocketServer } from "ws";
import { env } from "../config/env.js";
import Meeting from "../models/Meeting.js";
import User from "../models/User.js";
import { tenants } from "../tenancy/context.js";

const MAX_PEOPLE = 8; // full-mesh WebRTC: every person uploads to every other person
interface Peer { id: string; ws: WebSocket; userId: string; name: string; roomId: string; mic: boolean; cam: boolean; messages: number[] }
const rooms = new Map<string, Map<string, Peer>>();

/** How many people are in a room right now (used for the "Live" badge). */
export const liveCount = (roomId: string): number => rooms.get(roomId)?.size ?? 0;
export const liveRoomIds = (): string[] => [...rooms.keys()];
const send = (ws: WebSocket, data: unknown) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); };
const originAllowed = (origin: string | undefined) => !origin || env.CORS_ORIGINS.includes(origin) || (env.NODE_ENV !== "production" && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
const brief = (p: Peer) => ({ id: p.id, userId: p.userId, name: p.name, mic: p.mic, cam: p.cam });

function leave(peer: Peer) {
  const room = rooms.get(peer.roomId);
  if (!room || room.get(peer.id) !== peer) return;
  room.delete(peer.id);
  if (!room.size) rooms.delete(peer.roomId);
  else for (const other of room.values()) send(other.ws, { t: "peer-left", id: peer.id });
}

/** WebSocket signaling for video rooms, authenticated with the normal login session. */
export function attachSignaling(server: Server, sessionMiddleware: RequestHandler): void {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });

  server.on("upgrade", (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    if (!req.url?.startsWith("/ws/meetings")) { socket.destroy(); return; }
    const reject = (code: number, text: string) => { socket.write(`HTTP/1.1 ${code} ${text}\r\nConnection: close\r\n\r\n`); socket.destroy(); };
    if (!originAllowed(req.headers.origin)) { reject(403, "Forbidden"); return; }
    sessionMiddleware(req as never, new ServerResponse(req) as never, () => {
      const session = (req as unknown as { session?: { userId?: string; organizationId?: string } }).session;
      if (!session?.userId) { reject(401, "Unauthorized"); return; }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, { userId: session.userId, organizationId: session.organizationId ?? "default" }));
    });
  });

  wss.on("connection", (ws: WebSocket, auth: { userId: string; organizationId: string }) => {
    let me: Peer | null = null;
    let alive = true;
    ws.on("pong", () => { alive = true; });
    const heartbeat = setInterval(() => { if (!alive) { ws.terminate(); return; } alive = false; ws.ping(); }, 30_000);

    ws.on("message", (raw) => {
      let msg: { t?: string; [k: string]: unknown };
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (me) { // flood guard: 300 messages per 10 s covers ICE bursts but stops abuse
        const now = Date.now();
        me.messages = me.messages.filter((x) => now - x < 10_000); me.messages.push(now);
        if (me.messages.length > 300) { ws.close(1008, "Too many messages"); return; }
      }

      if (msg.t === "join" && !me) {
        void tenants.run({ organizationId: auth.organizationId }, async () => {
          const [user, meeting] = await Promise.all([User.findById(auth.userId).select("name isActive").lean(), Meeting.findById(String(msg.meetingId)).lean()]);
          const allowed = !!user?.isActive && !!meeting && meeting.status === "SCHEDULED" && (meeting.audience === "ALL" || String(meeting.hostId) === auth.userId || meeting.invitees.some((i) => String(i) === auth.userId));
          if (!allowed || !user || !meeting) { send(ws, { t: "error", message: "You can’t join this meeting." }); ws.close(1008); return; }
          if (Date.now() > meeting.startsAt.getTime() + meeting.durationMinutes * 60_000 + 6 * 3600_000) { send(ws, { t: "error", message: "This meeting is over." }); ws.close(1000); return; }
          const room = rooms.get(meeting.roomId) ?? new Map<string, Peer>();
          for (const old of room.values()) if (old.userId === auth.userId) { send(old.ws, { t: "replaced" }); old.ws.close(1000); leave(old); }
          if (room.size >= MAX_PEOPLE) { send(ws, { t: "error", message: `This room is full (${MAX_PEOPLE} people).` }); ws.close(1013); return; }
          if (ws.readyState !== WebSocket.OPEN) return;
          me = { id: crypto.randomBytes(6).toString("hex"), ws, userId: auth.userId, name: user.name, roomId: meeting.roomId, mic: msg.mic !== false, cam: msg.cam !== false, messages: [] };
          rooms.set(meeting.roomId, room);
          const others = [...room.values()];
          room.set(me.id, me);
          send(ws, { t: "joined", you: brief(me), peers: others.map(brief), host: String(meeting.hostId) === auth.userId });
          for (const other of others) send(other.ws, { t: "peer-joined", peer: brief(me) });
        }).catch((error) => { console.error("Meeting join failed", error); ws.close(1011); });
        return;
      }
      if (!me) return;
      const room = rooms.get(me.roomId);
      if (!room) return;
      if (msg.t === "signal" && typeof msg.to === "string") { const target = room.get(msg.to); if (target) send(target.ws, { t: "signal", from: me.id, data: msg.data }); }
      else if (msg.t === "state") { me.mic = msg.mic !== false; me.cam = msg.cam !== false; for (const o of room.values()) if (o !== me) send(o.ws, { t: "state", id: me.id, mic: me.mic, cam: me.cam }); }
      else if (msg.t === "chat" && typeof msg.text === "string" && msg.text.trim()) { const out = { t: "chat", id: me.id, name: me.name, text: msg.text.trim().slice(0, 1000), at: Date.now() }; for (const o of room.values()) send(o.ws, out); }
      else if (msg.t === "reaction" && typeof msg.emoji === "string" && ["👍", "👏", "🎉", "❤️", "😂", "✋"].includes(msg.emoji)) for (const o of room.values()) send(o.ws, { t: "reaction", id: me.id, emoji: msg.emoji });
    });
    ws.on("close", () => { clearInterval(heartbeat); if (me) leave(me); });
    ws.on("error", () => ws.terminate());
  });
}
