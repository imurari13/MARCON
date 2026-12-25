import { useEffect, useRef } from "react";
import { gsap } from "gsap";
import { reduced } from "../lib/gsap";
import type { Participant } from "../hooks/useMeetingRoom";
import { IconMicOff } from "./Icons";

const initials = (name: string) => name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

/** One person in the room: video, avatar fallback, mute badge and a glow that breathes with their voice. */
export default function MeetingTile({ person, spotlight, onPin }: { person: Participant; spotlight: boolean; onPin: () => void }) {
  const tile = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hasVideo = person.cam && !!person.stream?.getVideoTracks().length;

  useEffect(() => { if (video.current && video.current.srcObject !== person.stream) video.current.srcObject = person.stream; }, [person.stream]);

  // Entrance: the tile snaps in with a spring and a ring flash.
  useEffect(() => {
    const el = tile.current;
    if (!el || reduced()) return;
    const tween = gsap.fromTo(el, { scale: 0.6, opacity: 0, rotateX: -18, transformPerspective: 800 }, { scale: 1, opacity: 1, rotateX: 0, duration: 0.7, ease: "back.out(1.6)", clearProps: "transform" });
    gsap.fromTo(el.querySelector(".tile-flash"), { opacity: 0.9, scale: 0.9 }, { opacity: 0, scale: 1.12, duration: 0.9, ease: "power2.out" });
    return () => { tween.kill(); };
  }, []);

  // Voice activity -> glow. Works for the local mic too (the <video> is muted, the analyser still hears it).
  useEffect(() => {
    const el = tile.current, stream = person.stream;
    if (!el || !stream || !stream.getAudioTracks().length || reduced()) return;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const analyser = ctx.createAnalyser(); analyser.fftSize = 256;
    ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks())).connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);
    const glow = gsap.quickTo(el, "--voice", { duration: 0.18, ease: "power2.out" });
    let raf = 0;
    const loop = () => {
      analyser.getByteFrequencyData(data);
      const level = data.reduce((a, b) => a + b, 0) / data.length / 90;
      glow(person.mic ? Math.min(1, level) : 0);
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => { cancelAnimationFrame(raf); void ctx.close(); el.style.setProperty("--voice", "0"); };
  }, [person.stream, person.mic]);

  return (
    <div ref={tile} className={`m-tile${spotlight ? " spot-big" : ""}${person.self ? " me" : ""}`} data-flip-id={person.id} onDoubleClick={onPin} style={{ "--voice": 0 } as React.CSSProperties}>
      <span className="tile-flash" aria-hidden="true" />
      <video ref={video} autoPlay playsInline muted={person.self} className={hasVideo ? "on" : ""} />
      {!hasVideo && <div className="m-avatar"><span>{initials(person.name)}</span></div>}
      <div className="m-name"><b>{person.self ? `${person.name} (you)` : person.name}</b>{!person.mic && <i title="Muted"><IconMicOff /></i>}</div>
    </div>
  );
}
