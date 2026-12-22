import type { MessageSender, OutgoingMessage } from "./types";

const ENDPOINT = "https://api.strive.asia/custom/strive/flowbuilder/webhook.php";

/**
 * The fields a Strive flow can use, e.g. {{santara_order_no}}. WhatsApp refuses template
 * values that are empty or contain line breaks, so lists become one line.
 */
export function striveVariables(params: OutgoingMessage["params"]): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).map(([k, v]) => [
      `santara_${k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)}`,
      v.trim().replace(/\s*[\r\n]+\s*/g, "; ").replace(/\s+/g, " ") || "-",
    ]),
  );
}

/**
 * WhatsApp through Strive. Each kind of message has its own Strive flow, which starts from
 * a webhook and sends one approved WhatsApp template; `flowKey` is that flow's secret key.
 *
 * Strive only confirms that the flow started. It does not report whether WhatsApp delivered
 * the message, and it does not drop repeats, so a failed request is not repeated here.
 */
export function striveSender(flowKey: string, fetcher: typeof fetch = fetch): MessageSender {
  return {
    name: "strive",
    async send(message) {
      const res = await fetcher(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "strive-flowbuilder-key": flowKey },
        body: JSON.stringify({ phone: message.to.replace(/\D/g, ""), ...striveVariables(message.params) }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        message?: string;
        responses?: { status?: number; message?: string }[];
      };
      // A 200 can still hold a refusal for the WhatsApp number behind the flow.
      const replies = json.responses ?? [];
      const refused = replies.find((r) => r.status !== 201);
      if (!res.ok || replies.length === 0 || refused) {
        throw new Error(`Strive ${refused?.status ?? res.status}: ${refused?.message ?? json.message ?? "no details"}`);
      }
      return {};
    },
  };
}
