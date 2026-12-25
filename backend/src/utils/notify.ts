import type { Types } from "mongoose";
import { env } from "../config/env.js";
import Notification from "../models/Notification.js";
import { brandedEmail, emailConfigured, sendEmail } from "./mailer.js";
import { sendWhatsApp, whatsappConfigured } from "./whatsapp.js";

const MAX_ATTEMPTS = 3;
export const appLink = (path: string) => `${env.FRONTEND_ORIGIN.replace(/\/$/, "")}${path}`;

export interface Recipient { _id: Types.ObjectId; name: string; email: string; phone?: string | null; emailReminders?: boolean; whatsappReminders?: boolean }
export interface Notice { key: string; type: string; title: string; body: string; link: string; subject: string; tone: "info" | "warn" | "bad" | "ok"; cta: string }
export interface Delivery { created: boolean; emailed: boolean; whatsapped: boolean }

/**
 * One notification, three channels. The in-app item is created exactly once per (person, key); the email and the
 * WhatsApp message are each claimed with an atomic attempt counter, so restarts and several servers never double-send,
 * and a provider outage is retried a few times on later runs.
 */
export async function notifyUser(person: Recipient, m: Notice): Promise<Delivery> {
  let created = false;
  try {
    const result = await Notification.updateOne({ userId: person._id, dedupeKey: m.key }, { $setOnInsert: { title: m.title, body: m.body, type: m.type, link: m.link } }, { upsert: true });
    created = result.upsertedCount === 1;
  } catch (error) {
    if ((error as { code?: number }).code !== 11000) throw error; // another instance created it first
  }
  const out: Delivery = { created, emailed: false, whatsapped: false };

  if (emailConfigured() && person.emailReminders !== false) {
    const note = await Notification.findOneAndUpdate({ userId: person._id, dedupeKey: m.key, emailedAt: null, emailAttempts: { $lt: MAX_ATTEMPTS } }, { $inc: { emailAttempts: 1 } }, { returnDocument: "after" }).select("_id").lean();
    if (note) {
      const r = await sendEmail([person], m.subject, brandedEmail({ heading: m.title, message: m.body, tone: m.tone, cta: { label: m.cta, url: appLink(m.link) }, footer: "You can change how MarcOn contacts you in Preferences." }));
      if (r.delivered) { await Notification.updateOne({ _id: note._id }, { $set: { emailedAt: new Date() } }); out.emailed = true; }
    }
  }

  if (whatsappConfigured() && person.phone && person.whatsappReminders !== false) {
    const note = await Notification.findOneAndUpdate({ userId: person._id, dedupeKey: m.key, whatsappAt: null, whatsappAttempts: { $lt: MAX_ATTEMPTS } }, { $inc: { whatsappAttempts: 1 } }, { returnDocument: "after" }).select("_id").lean();
    if (note) {
      const r = await sendWhatsApp(person.phone, m.title, `${m.body} ${appLink(m.link)}`);
      if (r.delivered) { await Notification.updateOne({ _id: note._id }, { $set: { whatsappAt: new Date() } }); out.whatsapped = true; }
    }
  }
  return out;
}

/** Notifies many people a few at a time so one slow mailbox cannot stall the rest. */
export async function notifyMany(people: Recipient[], build: (person: Recipient) => Notice, concurrency = 5): Promise<Delivery> {
  const total: Delivery = { created: false, emailed: false, whatsapped: false };
  let next = 0;
  const worker = async () => {
    while (next < people.length) {
      const person = people[next++]!;
      try { const d = await notifyUser(person, build(person)); total.created ||= d.created; total.emailed ||= d.emailed; total.whatsapped ||= d.whatsapped; }
      catch (error) { console.error("Notification failed for one recipient", error); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, people.length) }, worker));
  return total;
}

export const RECIPIENT_FIELDS = "name email phone emailReminders whatsappReminders";
