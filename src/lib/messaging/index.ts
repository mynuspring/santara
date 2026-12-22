import "server-only";
import { env } from "@/lib/env";
import { consoleSender } from "./console";
import { twilioSender } from "./twilio";
import type { Channel, MessageSender } from "./types";

export type { Channel, MessageSender, OutgoingMessage, SendResult, TemplateName } from "./types";

/**
 * The sender for a channel. SMS (SMS_PROVIDER) returns null until a provider is set
 * up, so staff are told the customer has not been texted. WhatsApp (MESSAGING_PROVIDER)
 * only has the "console" logger until its provider is chosen; add the real one here.
 */
export function getSender(channel: "whatsapp"): MessageSender;
export function getSender(channel: Channel): MessageSender | null;
export function getSender(channel: Channel): MessageSender | null {
  const provider = channel === "sms" ? env.smsProvider() : env.messagingProvider();
  if (channel === "sms") {
    switch (provider) {
      case "":
        return null;
      case "console":
        return consoleSender;
      case "twilio": {
        const cfg = env.twilio();
        if (!cfg) console.error("[messaging] SMS_PROVIDER is twilio but its settings are incomplete");
        return cfg && twilioSender(cfg);
      }
      default:
        console.error(`[messaging] unknown SMS_PROVIDER "${provider}"`);
        return null;
    }
  }
  if (provider !== "console") {
    console.warn(`[messaging] unknown MESSAGING_PROVIDER "${provider}", falling back to console`);
  }
  return consoleSender;
}
