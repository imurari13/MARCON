import test from "node:test";
import assert from "node:assert/strict";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017";
process.env.SESSION_SECRET ??= "test-secret-test-secret-test-secret-1234";
process.env.APP_TIMEZONE = "UTC";
const { buildMonth, firstOpenPunch, shortageOf } = await import("./attendance-calc.js");
const { isSaturday, isSunday, shiftDurationMinutes } = await import("./date.js");

const at = (date: string, hhmm: string) => new Date(`${date}T${hhmm}:00Z`);
const base = { month: "2026-10", today: "2026-10-15", now: at("2026-10-15", "12:00"), holidays: new Set(["2026-10-02"]) };

test("Sunday is a no-attendance day and Saturday is a working day", () => {
  assert.equal(isSunday("2026-10-04"), true);
  assert.equal(isSaturday("2026-10-03"), true);
});

test("shift duration supports shifts that finish on the following day", () => {
  assert.equal(shiftDurationMinutes("09:30", "18:30"), 540);
  assert.equal(shiftDurationMinutes("22:00", "07:00"), 540);
  assert.equal(shiftDurationMinutes("10:00", "07:00"), 1260);
});

test("a completed Saturday counts as a full attendance day", () => {
  const { days, summary } = buildMonth({
    ...base,
    today: "2026-10-04",
    records: [{ date: "2026-10-03", checkIn: at("2026-10-03", "10:00"), checkOut: at("2026-10-03", "18:30") }],
    leaves: [],
  });
  assert.equal(days.find((day) => day.date === "2026-10-03")?.status, "present");
  assert.equal(summary.present, 1);
});

test("counts present days, hours, leave and absences for a month so far", () => {
  const { days, summary } = buildMonth({
    ...base,
    records: [
      { date: "2026-10-01", checkIn: at("2026-10-01", "09:00"), checkOut: at("2026-10-01", "17:30") },  // 8.5h
      { date: "2026-10-05", checkIn: at("2026-10-05", "09:30"), checkOut: at("2026-10-05", "18:30") },  // 9h
      { date: "2026-10-06", checkIn: at("2026-10-06", "09:30") },                                       // never closed
      { date: "2026-10-15", checkIn: at("2026-10-15", "09:00") },                                       // still on the clock (3h)
    ],
    leaves: [{ startDate: "2026-10-07", endDate: "2026-10-08", halfDay: false, leaveType: "SICK" }],
  });
  // Sundays and the second Saturday are weekly holidays; 3 Oct remains a working Saturday.
  assert.equal(summary.workingDays, 11);
  assert.equal(summary.calendarDays, 15);
  assert.equal(summary.present, 2);
  assert.equal(summary.leave, 2);
  assert.equal(summary.absent, 5);                    // 3rd, 9th, 12th, 13th and 14th
  assert.equal(summary.minutes, 510 + 540 + 0 + 180);
  assert.equal(summary.missedPunchOuts, 1);
  assert.equal(summary.incomplete, 2);
  assert.equal(summary.avgMinutes, Math.round((510 + 540) / 2));
  assert.equal(days.find((d) => d.date === "2026-10-02")?.status, "holiday");
  assert.equal(days.find((d) => d.date === "2026-10-03")?.status, "absent");
  assert.equal(days.find((d) => d.date === "2026-10-10")?.status, "holiday");
  assert.equal(days.find((d) => d.date === "2026-10-06")?.missedPunchOut, true);
  assert.equal(days.find((d) => d.date === "2026-10-06")?.status, "incomplete");
  assert.equal(days.find((d) => d.date === "2026-10-15")?.status, "incomplete");
  assert.equal(days.find((d) => d.date === "2026-10-20")?.status, "upcoming");
});

test("a check-in-only correction does not count as a full present day", () => {
  const { summary, days } = buildMonth({
    ...base,
    records: [{ date: "2026-10-09", checkIn: at("2026-10-09", "09:30") }],
    leaves: [],
  });
  assert.equal(days.find((d) => d.date === "2026-10-09")?.status, "incomplete");
  assert.equal(summary.present, 0);
  assert.equal(summary.incomplete, 1);
  assert.equal(summary.missedPunchOuts, 1);
});

test("today without a check-in is not yet absent", () => {
  const { days, summary } = buildMonth({ ...base, records: [], leaves: [] });
  assert.equal(days.find((d) => d.date === "2026-10-15")?.status, "upcoming");
  assert.equal(summary.present, 0);
  assert.equal(summary.rate, 0);
});

test("a half-day leave without attendance is half leave, half absent", () => {
  const { summary } = buildMonth({ ...base, records: [], leaves: [{ startDate: "2026-10-09", endDate: "2026-10-09", halfDay: true, leaveType: "CASUAL" }] });
  assert.equal(summary.leave, 0.5);
  assert.ok(summary.absent >= 0.5);
});

test("days before a person joined are not counted against them", () => {
  const { days, summary } = buildMonth({ ...base, joined: "2026-10-12", records: [], leaves: [] });
  assert.equal(days.find((d) => d.date === "2026-10-05")?.status, "na");
  assert.equal(summary.workingDays, 4); // 12, 13, 14, 15
});

test("attendance records before a person joined do not inflate their attendance rate", () => {
  const { days, summary } = buildMonth({
    ...base,
    joined: "2026-10-12",
    records: [
      { date: "2026-10-05", checkIn: at("2026-10-05", "09:30"), checkOut: at("2026-10-05", "18:30") },
      { date: "2026-10-12", checkIn: at("2026-10-12", "09:30"), checkOut: at("2026-10-12", "18:30") },
    ],
    leaves: [],
  });
  assert.equal(days.find((d) => d.date === "2026-10-05")?.status, "na");
  assert.equal(summary.workingDays, 4);
  assert.equal(summary.present, 1);
  assert.equal(summary.rate, 25);
});

test("firstOpenPunch returns the oldest earlier day with no check-out", () => {
  const recs = [{ date: "2026-10-09", checkOut: null }, { date: "2026-10-06", checkOut: null }, { date: "2026-10-07", checkOut: new Date() }, { date: "2026-10-15", checkOut: null }];
  assert.equal(firstOpenPunch(recs, "2026-10-15"), "2026-10-06");
  assert.equal(firstOpenPunch([], "2026-10-15"), null);
});

test("shortage is assigned hours minus worked hours, whatever the clock time", () => {
  const rec = (a: string, b: string | null, assignedMinutes: number | null = 540) => ({ checkIn: at("2026-10-05", a), checkOut: b ? at("2026-10-05", b) : null, assignedMinutes });
  assert.equal(shortageOf(rec("11:00", "20:00")), 0);       // late start, full hours
  assert.equal(shortageOf(rec("06:00", "15:00")), 0);
  assert.equal(shortageOf(rec("11:00", "18:30")), 90);
  assert.equal(shortageOf(rec("09:00", "20:00")), 0);       // extra time is not negative
  assert.equal(shortageOf(rec("09:30", null)), 0);          // still open
  assert.equal(shortageOf(rec("09:30", "10:30", null)), 0); // from before flexible hours
  assert.equal(shortageOf(rec("09:30", "14:00"), true), 0); // half-day leave halves the hours
  assert.equal(shortageOf(rec("09:30", "12:30"), true), 90);
});

test("a month adds up shortage on working days only, Saturday included", () => {
  const day = (date: string, a: string, b: string) => ({ date, checkIn: at(date, a), checkOut: at(date, b), assignedMinutes: 540 });
  const { days, summary } = buildMonth({
    ...base,
    records: [
      day("2026-10-02", "10:00", "11:00"),   // holiday
      day("2026-10-03", "08:00", "15:00"),   // working Saturday, 2h short
      day("2026-10-05", "12:00", "21:00"),   // full hours
      day("2026-10-06", "09:30", "18:00"),   // 30m short
      day("2026-10-07", "09:30", "13:00"),   // half-day leave, 1h short
      day("2026-10-10", "10:00", "11:00"),   // second Saturday, a day off
    ],
    leaves: [{ startDate: "2026-10-07", endDate: "2026-10-07", halfDay: true, leaveType: "CASUAL" }],
  });
  assert.equal(summary.shortMinutes, 120 + 30 + 60);
  assert.equal(summary.shortDays, 3);
  assert.equal(days.find((d) => d.date === "2026-10-03")?.shortMinutes, 120);
  assert.equal(days.find((d) => d.date === "2026-10-10")?.shortMinutes, 0);
});

test("late logins and early logouts are counted with their reasons, new-rule working days only", () => {
  const day = (date: string, extra: object) => ({ date, checkIn: at(date, "11:00"), checkOut: at(date, "16:00"), assignedMinutes: 540 as number | null, lateMinutes: 80, lateReason: "Traffic", earlyCheckoutReason: "Doctor", ...extra });
  const { days, summary } = buildMonth({
    ...base,
    records: [
      day("2026-10-05", {}),
      day("2026-10-06", { lateMinutes: 0, lateReason: null }),
      day("2026-10-07", { assignedMinutes: null }), // from before flexible hours
      day("2026-10-10", {}),                        // second Saturday, a day off
    ],
    leaves: [],
  });
  assert.equal(summary.lateDays, 1);
  assert.equal(summary.earlyDays, 2);
  const first = days.find((d) => d.date === "2026-10-05");
  assert.deepEqual([first?.lateMinutes, first?.lateReason, first?.earlyReason], [80, "Traffic", "Doctor"]);
});
