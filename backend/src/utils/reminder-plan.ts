import { isCompanyWeeklyHoliday, isSaturday } from "./date.js";

export type ReminderKind = "PRE_SHIFT" | "SHIFT_STARTED" | "RUNNING_LATE" | "CHECKOUT_DUE";

export const toMinutes = (time: string): number => {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours ?? 0) * 60 + (minutes ?? 0);
};

export interface PlanInput {
  date: string;          // YYYY-MM-DD in company time zone
  nowMinutes: number;    // minutes since local midnight
  start: string;         // HH:MM
  end: string;           // HH:MM
  checkedIn: boolean;
  checkedOut: boolean;
  lead: number;          // minutes before start for the first nudge
  grace: number;         // late grace period, minutes
}

/** Saturdays only open for check-in at 10:00 and for check-out at 17:00. */
export function effectiveHours(date: string, start: string, end: string): { start: number; end: number } | null {
  if (isCompanyWeeklyHoliday(date)) return null;
  if (isSaturday(date)) return { start: Math.max(toMinutes(start), 10 * 60), end: 17 * 60 };
  const s = toMinutes(start), e = toMinutes(end);
  return e > s ? { start: s, end: e } : { start: s, end: e + 24 * 60 };
}

/**
 * Which reminder (at most one) is due right now. Windows never overlap and each one expires, so a server
 * restart at midday cannot fire a stale "your shift starts soon" message.
 */
export function dueReminder(i: PlanInput): ReminderKind | null {
  const hours = effectiveHours(i.date, i.start, i.end);
  if (!hours) return null;
  const { start, end } = hours;
  if (!i.checkedIn) {
    if (i.nowMinutes >= start - i.lead && i.nowMinutes < start) return "PRE_SHIFT";
    if (i.nowMinutes >= start && i.nowMinutes < start + i.grace) return "SHIFT_STARTED";
    if (i.nowMinutes >= start + i.grace && i.nowMinutes < start + i.grace + 180) return "RUNNING_LATE";
    return null;
  }
  // Overnight shifts end after midnight, so there is no same-day check-out nudge for them.
  if (!i.checkedOut && end <= 24 * 60 && i.nowMinutes >= end && i.nowMinutes < end + 120) return "CHECKOUT_DUE";
  return null;
}

/** Manager heads-up: still no check-in `after` minutes past the start, for up to three hours. */
export const managerAlertDue = (i: Pick<PlanInput, "date" | "nowMinutes" | "start" | "end" | "checkedIn">, after: number): boolean => {
  const hours = effectiveHours(i.date, i.start, i.end);
  return !!hours && !i.checkedIn && i.nowMinutes >= hours.start + after && i.nowMinutes < hours.start + after + 180;
};

export const hhmm = (minutes: number): string => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
