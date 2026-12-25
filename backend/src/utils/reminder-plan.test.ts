import assert from "node:assert/strict";
import test from "node:test";
import { dueReminder, managerAlertDue, toMinutes } from "./reminder-plan.js";

// 2026-12-21 is a Monday, 2026-12-20 a Sunday, 2026-12-26 a Saturday (not the second one), 2026-12-12 the second Saturday.
const base = { date: "2026-12-21", start: "09:30", end: "18:30", checkedIn: false, checkedOut: false, lead: 15, grace: 10 };
const at = (time: string, extra: Partial<typeof base> = {}) => dueReminder({ ...base, nowMinutes: toMinutes(time), ...extra });

test("walks through the morning without overlapping", () => {
  assert.equal(at("09:00"), null);
  assert.equal(at("09:15"), "PRE_SHIFT");
  assert.equal(at("09:29"), "PRE_SHIFT");
  assert.equal(at("09:30"), "SHIFT_STARTED");
  assert.equal(at("09:39"), "SHIFT_STARTED");
  assert.equal(at("09:40"), "RUNNING_LATE");
  assert.equal(at("12:39"), "RUNNING_LATE");
  assert.equal(at("12:40"), null);
});
test("nothing is due once the person has checked in", () => {
  assert.equal(at("09:20", { checkedIn: true }), null);
  assert.equal(at("10:00", { checkedIn: true }), null);
});
test("check-out nudge appears after the shift ends and expires", () => {
  assert.equal(at("18:29", { checkedIn: true }), null);
  assert.equal(at("18:30", { checkedIn: true }), "CHECKOUT_DUE");
  assert.equal(at("18:30", { checkedIn: true, checkedOut: true }), null);
  assert.equal(at("20:31", { checkedIn: true }), null);
});
test("no reminders on Sundays or the second Saturday", () => {
  assert.equal(at("09:20", { date: "2026-12-20" }), null);
  assert.equal(at("10:50", { date: "2026-12-12" }), null);
});
test("working Saturdays follow the same shift as weekdays", () => {
  assert.equal(at("09:20", { date: "2026-12-26" }), "PRE_SHIFT");
  assert.equal(at("18:29", { date: "2026-12-26", checkedIn: true }), null);
  assert.equal(at("18:30", { date: "2026-12-26", checkedIn: true }), "CHECKOUT_DUE");
});
test("overnight shifts get no same-day check-out nudge", () => {
  assert.equal(dueReminder({ ...base, start: "22:00", end: "07:00", checkedIn: true, nowMinutes: toMinutes("07:00") }), null);
});
test("manager is alerted 30 minutes after start only while there is no check-in", () => {
  const i = { date: base.date, start: base.start, end: base.end, checkedIn: false };
  assert.equal(managerAlertDue({ ...i, nowMinutes: toMinutes("09:59") }, 30), false);
  assert.equal(managerAlertDue({ ...i, nowMinutes: toMinutes("10:00") }, 30), true);
  assert.equal(managerAlertDue({ ...i, nowMinutes: toMinutes("10:00"), checkedIn: true }, 30), false);
});
