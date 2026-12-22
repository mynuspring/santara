import "server-only";
import type { TemplateName } from "@/lib/messaging/types";

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export const env = {
  supabaseUrl: () => required("SUPABASE_URL"),
  supabaseServiceRoleKey: () => required("SUPABASE_SERVICE_ROLE_KEY"),
  siteUrl: () => (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
  hitpayApiKey: () => required("HITPAY_API_KEY"),
  hitpayWebhookSalt: () => required("HITPAY_WEBHOOK_SALT"),
  /** "sandbox" (default) or "live". */
  hitpayMode: () => (process.env.HITPAY_MODE === "live" ? "live" : "sandbox"),
  cronSecret: () => process.env.CRON_SECRET ?? "",
  /** "" (default: no texts are sent), "console" (logs only) or "twilio". */
  smsProvider: () => process.env.SMS_PROVIDER ?? "",
  /** "on" asks customers to confirm their phone with a code. Needs WhatsApp or SMS set up. */
  phoneVerification: () => process.env.PHONE_VERIFICATION ?? "",
  isLiveSite: () => process.env.VERCEL_ENV === "production",
  /** Twilio settings, or null when any is missing. */
  twilio: () => {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const username = process.env.TWILIO_API_KEY || accountSid;
    const password = process.env.TWILIO_API_KEY ? process.env.TWILIO_API_SECRET : process.env.TWILIO_AUTH_TOKEN;
    const from = process.env.TWILIO_FROM;
    return accountSid && username && password && from ? { accountSid, username, password, from } : null;
  },
  /** Secret key of the Strive flow that sends this kind of message, or "" when it has none. */
  striveFlowKey: (template: TemplateName) =>
    ({
      order_confirmed: process.env.STRIVE_FLOW_ORDER_CONFIRMED,
      order_ready: process.env.STRIVE_FLOW_ORDER_READY,
      phone_code: process.env.STRIVE_FLOW_PHONE_CODE,
    })[template] ?? "",
  /** WhatsApp: "console" (default, logs only) or "strive". */
  messagingProvider: () => process.env.MESSAGING_PROVIDER ?? "console",
};
