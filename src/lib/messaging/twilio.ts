import type { MessageSender } from "./types";

interface TwilioConfig {
  accountSid: string;
  /** API key SID, or the account SID when using the auth token */
  username: string;
  password: string;
  /** Sender: a Messaging Service SID ("MG..."), a phone number or a registered sender name */
  from: string;
}

/** SMS through Twilio's Messages API. */
export function twilioSender(cfg: TwilioConfig, fetcher: typeof fetch = fetch): MessageSender {
  return {
    name: "twilio",
    async send(message) {
      const body = new URLSearchParams({ To: message.to, Body: message.text });
      body.set(cfg.from.startsWith("MG") ? "MessagingServiceSid" : "From", cfg.from);
      const post = () =>
        fetcher(`https://api.twilio.com/2010-04-01/Accounts/${cfg.accountSid}/Messages.json`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${cfg.username}:${cfg.password}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body,
          signal: AbortSignal.timeout(10_000),
        });
      let res = await post();
      if (res.status === 429) {
        // Too many at once: nothing was sent, so one more try is safe.
        await new Promise((r) => setTimeout(r, 1500));
        res = await post();
      }
      const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string; code?: number };
      if (!res.ok || !json.sid) {
        throw new Error(`Twilio ${res.status}${json.code ? ` (${json.code})` : ""}: ${json.message ?? "no details"}`);
      }
      return { providerRef: json.sid };
    },
  };
}
