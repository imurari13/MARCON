
import "dotenv/config";
import { z } from "zod";

const schema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),

    PORT: z.coerce.number().int().positive().default(4000),

    MONGODB_URI: z.string().min(1),

    SESSION_SECRET: z.string().min(32),

    FRONTEND_ORIGIN: z
      .string()
      .url()
      .default("http://localhost:5173"),

    CORS_ORIGINS: z
      .string()
      .default("http://localhost:5173"),

    COOKIE_SECURE: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),

    COOKIE_SAME_SITE: z
      .enum(["lax", "strict", "none"])
      .default("lax"),

    SESSION_MAX_AGE_HOURS: z.coerce.number().positive().default(12),

    APP_TIMEZONE: z.string().default("Asia/Kolkata"),

    INITIAL_ADMIN_NAME: z.string().optional(),

    INITIAL_ADMIN_EMAIL: z.string().email().optional(),

    INITIAL_ADMIN_PASSWORD: z.string().min(12).optional(),

    AI_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    AI_PROVIDER: z.enum(["ollama"]).default("ollama"),
    OLLAMA_BASE_URL: z.string().url().default("http://127.0.0.1:11434"),
    OLLAMA_MODEL: z.string().min(1).default("llama3.2:3b"),
    OLLAMA_EMBEDDING_MODEL: z.string().min(1).default("nomic-embed-text"),
    AI_REQUESTS_PER_15_MINUTES: z.coerce.number().int().positive().max(100).default(15),
    RESEND_API_KEY: z.preprocess(
      (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
      z.string().min(1).optional(),
    ),
    EMAIL_FROM: z.string().min(3).default("MarcOn <onboarding@resend.dev>"),
    // Optional SMTP (Gmail / Google Workspace / any provider). Takes priority over Resend when SMTP_HOST is set.
    SMTP_HOST: z.string().min(1).optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_SECURE: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
    SMTP_USER: z.string().min(1).optional(),
    SMTP_PASS: z.string().min(1).optional(),
    // Attendance reminders (email + in-app).
    REMINDERS_ENABLED: z.enum(["true", "false"]).default("true").transform((value) => value === "true"),
    REMINDER_LEAD_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
    LATE_GRACE_MINUTES: z.coerce.number().int().min(0).max(60).default(10),
    MANAGER_ALERT_MINUTES: z.coerce.number().int().min(5).max(240).default(30),
    // WhatsApp Business Cloud API (Meta). Needs an approved template with two body variables: {{1}} title, {{2}} message.
    WHATSAPP_TOKEN: z.string().min(1).optional(),
    WHATSAPP_PHONE_NUMBER_ID: z.string().min(1).optional(),
    WHATSAPP_TEMPLATE: z.string().min(1).default("marcon_update"),
    WHATSAPP_TEMPLATE_LANG: z.string().min(2).default("en"),
    DEFAULT_COUNTRY_CODE: z.string().regex(/^\d{1,3}$/).default("91"),
    // Video rooms: JSON array of RTCIceServer objects. Add a TURN server for people behind strict firewalls.
    ICE_SERVERS: z.string().optional(),
    // Lets an external pinger (cron-job.org, Render cron, GitHub Actions) run reminders on hosts that sleep.
    CRON_SECRET: z.string().min(16).optional(),
  })
  .superRefine((value, context) => {
    if (
      value.NODE_ENV === "production" &&
      !value.COOKIE_SECURE
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["COOKIE_SECURE"],
        message: "Must be true in production",
      });
    }

    if (
      value.COOKIE_SAME_SITE === "none" &&
      !value.COOKIE_SECURE
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["COOKIE_SAME_SITE"],
        message: "SameSite=None requires secure cookies",
      });
    }

    try {
      new Intl.DateTimeFormat("en-CA", { timeZone: value.APP_TIMEZONE });
    } catch {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["APP_TIMEZONE"],
        message: "Must be a valid IANA time zone, e.g. Asia/Kolkata",
      });
    }

    if (
      value.MONGODB_URI &&
      !value.MONGODB_URI.startsWith("mongodb://") &&
      !value.MONGODB_URI.startsWith("mongodb+srv://")
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["MONGODB_URI"],
        message: "Must be a valid MongoDB connection URI",
      });
    }
  });

const result = schema.safeParse(process.env);

if (!result.success) {
  console.error(result.error.flatten().fieldErrors);
  throw new Error("Invalid environment configuration");
}

export const env = {
  ...result.data,
  CORS_ORIGINS: result.data.CORS_ORIGINS
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
};
