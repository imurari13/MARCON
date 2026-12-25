import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";

type Recipient = { email?: string | null; name?: string | null };
export type SendResult = { delivered: boolean; reason?: "not_configured" | "no_recipients" | "provider_error" };

const smtpConfigured = Boolean(env.SMTP_HOST);
const resendConfigured = Boolean(env.RESEND_API_KEY);

/** True when at least one delivery provider (SMTP or Resend) is set up. */
export const emailConfigured = (): boolean => smtpConfigured || resendConfigured;

let transport: Transporter | null = null;
const smtp = (): Transporter => (transport ??= nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  secure: env.SMTP_SECURE,
  ...(env.SMTP_USER && env.SMTP_PASS ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
}));

export const esc = (value: string): string => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** Sends through SMTP when configured, otherwise Resend. A missing provider is a no-op so
 * in-app notifications keep working in local development. */
export async function sendEmail(recipients: Recipient[], subject: string, html: string): Promise<SendResult> {
  if (!emailConfigured()) return { delivered: false, reason: "not_configured" };
  const to = recipients.flatMap((person) => person.email ? [person.name ? `${person.name.replace(/[<>"]/g, "")} <${person.email}>` : person.email] : []);
  if (!to.length) return { delivered: false, reason: "no_recipients" };
  try {
    if (smtpConfigured) {
      await smtp().sendMail({ from: env.EMAIL_FROM, to, subject, html });
      return { delivered: true };
    }
    const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html }) });
    if (!response.ok) console.error("Email was rejected by provider", await response.text());
    return { delivered: response.ok, ...(response.ok ? {} : { reason: "provider_error" as const }) };
  } catch (error) { console.error("Email could not be sent", error); return { delivered: false, reason: "provider_error" }; }
}

type Tone = "info" | "warn" | "bad" | "ok";
const accent: Record<Tone, string> = { info: "#c62828", warn: "#d98200", bad: "#b3261e", ok: "#1b8a4b" };

/** One branded layout for every MarcOn email. `message` and `heading` are escaped here. */
export const brandedEmail = (opts: { heading: string; message: string; tone?: Tone; cta?: { label: string; url: string }; footer?: string }): string => {
  const colour = accent[opts.tone ?? "info"];
  const button = opts.cta ? `<p style="margin:22px 0 4px"><a href="${esc(opts.cta.url)}" style="display:inline-block;background:${colour};color:#fff;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:10px">${esc(opts.cta.label)}</a></p>` : "";
  return `<main style="font-family:Arial,Helvetica,sans-serif;background:#f7f4f1;padding:28px 14px;color:#251d1a"><section style="max-width:560px;margin:auto;background:#fff;border-radius:16px;padding:28px;border-top:5px solid ${colour}"><p style="letter-spacing:2px;font-size:11px;color:${colour};margin:0 0 10px">MARCON · PEOPLE OPERATIONS</p><h1 style="margin:0 0 14px;font-size:22px;line-height:1.3">${esc(opts.heading)}</h1><p style="line-height:1.6;font-size:15px;margin:0">${esc(opts.message)}</p>${button}<p style="color:#756865;font-size:12.5px;margin:22px 0 0">${esc(opts.footer ?? "Open MarcOn to see the full details.")}</p></section></main>`;
};

export const leaveEmail = (heading: string, message: string) => brandedEmail({ heading, message, footer: "Open MarcOn to review the request and its full history." });
