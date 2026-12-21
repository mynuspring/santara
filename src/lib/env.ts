import "server-only";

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
  /** "console" (default, logs only) or a real provider once chosen. */
  messagingProvider: () => process.env.MESSAGING_PROVIDER ?? "console",
};
