import { useEffect, useRef } from "react";

export default function Snowfall() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current; if (!host) return;
    const reduce = document.documentElement.classList.contains("user-reduce-motion") || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mobile = window.matchMedia("(max-width: 860px), (pointer: coarse)").matches;
    const count = reduce ? 0 : mobile ? 24 : 74;
    host.replaceChildren(...Array.from({ length: count }, (_, index) => {
      const dot = document.createElement("i");
      dot.style.setProperty("--x", `${Math.random() * 100}%`); dot.style.setProperty("--size", `${2 + Math.random() * 5}px`);
      dot.style.setProperty("--duration", `${7 + Math.random() * 12}s`); dot.style.setProperty("--delay", `${-Math.random() * 16}s`);
      dot.style.setProperty("--drift", `${-70 + Math.random() * 140}px`); dot.style.opacity = String(.25 + Math.random() * .7); dot.dataset.key = String(index);
      return dot;
    }));
  }, []);
  return <div ref={ref} className="snowfall" aria-hidden="true" />;
}
