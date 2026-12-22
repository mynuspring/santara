import type { MessageSender } from "./types";

/** Development sender: logs the message instead of sending it. */
export const consoleSender: MessageSender = {
  name: "console",
  async send(message) {
    console.info(`[messaging:console] to=${message.to} template=${message.template}\n${message.text}`);
    return { providerRef: `console-${Date.now()}` };
  },
};
