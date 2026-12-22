import "server-only";
import { env } from "@/lib/env";
import { consoleSender } from "./console";
import type { MessageSender } from "./types";

export type { MessageSender, OutgoingMessage, SendResult, TemplateName } from "./types";

/**
 * Pick the sender from MESSAGING_PROVIDER. Only "console" exists until the
 * WhatsApp provider is chosen; add the real one here.
 */
export function getSender(): MessageSender {
  const provider = env.messagingProvider();
  switch (provider) {
    case "console":
      return consoleSender;
    default:
      console.warn(`[messaging] unknown MESSAGING_PROVIDER "${provider}", falling back to console`);
      return consoleSender;
  }
}
