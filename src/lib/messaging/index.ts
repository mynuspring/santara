import "server-only";
import { env } from "@/lib/env";
import { consoleSender } from "./console";
import { striveSender } from "./strive";
import { twilioSender } from "./twilio";
import type { Channel, MessageSender, TemplateName } from "./types";

export type { Channel, MessageSender, OutgoingMessage, SendResult, TemplateName } from "./types";

/** WhatsApp through Strive, for a kind of message whose flow key is set. */
function strive(template: TemplateName): MessageSender | null {
  const key = env.messagingProvider() === "strive" ? env.striveFlowKey(template) : "";
  return key ? striveSender(key) : null;
}

function smsSender(): MessageSender | null {
  const provider = env.smsProvider();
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

/** The sender for a message, or null when that kind of message is not set up. */
export function getSender(channel: Channel, template: TemplateName): MessageSender | null {
  if (channel === "sms") return smsSender();
  // Order confirmations are only logged until their WhatsApp flow is set up.
  return strive(template) ?? (template === "order_confirmed" ? consoleSender : null);
}

/**
 * How checkout codes and "ready to pick up" messages reach customers: WhatsApp when its
 * Strive flow is set up, otherwise SMS, otherwise null (nothing is sent, and staff are told).
 */
export function customerChannel(template: "order_ready" | "phone_code"): Channel | null {
  if (strive(template)) return "whatsapp";
  return smsSender() ? "sms" : null;
}
