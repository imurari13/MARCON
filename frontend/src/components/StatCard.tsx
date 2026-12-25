import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { countUp } from "../hooks/useMotion";
import { IconArrowUpRight } from "./Icons";

/** One headline number that links straight to the page behind it. */
export default function StatCard({ label, value, icon, about, to, tone = "" }: { label: string; value: number; icon: ReactNode; about: string; to: string; tone?: "" | "hot" | "sun" | "sky" }) {
  const num = useRef<HTMLSpanElement>(null);
  useEffect(() => countUp(num.current, value), [value]);
  return (
    <Link to={to} className={`statlink ${tone}`} data-r aria-label={`${label}: ${value}. ${about}`}>
      <span className="statlink-top">{icon}<b>{label}</b><IconArrowUpRight /></span>
      <span ref={num} className="statlink-num">0</span>
      <small>{about}</small>
    </Link>
  );
}
