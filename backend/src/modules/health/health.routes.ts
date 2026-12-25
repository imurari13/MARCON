
import { Router } from "express";
import mongoose from "mongoose";
import crypto from "node:crypto";
import { env } from "../../config/env.js";
import { runAttendanceReminders } from "../../utils/reminder-runner.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "marcon-api"
  });
});

healthRouter.get("/ready", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    ok: connected,
    database: connected ? "connected" : "disconnected"
  });
});

/** For hosts that sleep: ping this every 1-5 minutes with the CRON_SECRET to wake the API and run reminders. Idempotent. */
healthRouter.get("/tick", async (req, res, next) => {
  try {
    if (!env.CRON_SECRET) { res.status(404).json({ error: "Not found" }); return; }
    const given = String(req.get("x-cron-secret") ?? req.query.secret ?? "");
    const a = Buffer.from(given), b = Buffer.from(env.CRON_SECRET);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) { res.status(401).json({ error: "Invalid secret" }); return; }
    res.json({ ok: true, ...(await runAttendanceReminders()) });
  } catch (error) { next(error); }
});
