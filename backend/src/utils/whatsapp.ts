import { env } from "../config/env.js";

export const whatsappConfigured = (): boolean => Boolean(env.WHATSAPP_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID);

/** "98765 43210", "09876543210" or "+91 98765-43210" → "+919876543210"; null when it cannot be a real number. */
export function normalizePhone(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  const international = digits.startsWith("+");
  digits = digits.replace(/\D/g, "");
  if (!international) {
    digits = digits.replace(/^0+/, "");
    if (digits.length === 10) digits = env.DEFAULT_COUNTRY_CODE + digits;
  }
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

/** WhatsApp template variables may not contain newlines, tabs or long runs of spaces. */
const clean = (value: string, max: number) => value.replace(/\s+/g, " ").trim().slice(0, max);

/** Sends the approved template through the WhatsApp Business Cloud API. Never throws. */
export async function sendWhatsApp(phone: string, title: string, message: string): Promise<{ delivered: boolean; reason?: "not_configured" | "no_phone" | "provider_error" }> {
  if (!whatsappConfigured()) return { delivered: false, reason: "not_configured" };
  if (!phone) return { delivered: false, reason: "no_phone" };
  try {
    const response = await fetch(`https://graph.facebook.com/v21.0/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: phone.replace(/^\+/, ""),
        type: "template",
        template: { name: env.WHATSAPP_TEMPLATE, language: { code: env.WHATSAPP_TEMPLATE_LANG }, components: [{ type: "body", parameters: [{ type: "text", text: clean(title, 120) }, { type: "text", text: clean(message, 600) }] }] },
      }),
    });
    if (!response.ok) { console.error("WhatsApp message was rejected", response.status, await response.text()); return { delivered: false, reason: "provider_error" }; }
    return { delivered: true };
  } catch (error) { console.error("WhatsApp message could not be sent", error); return { delivered: false, reason: "provider_error" }; }
}
