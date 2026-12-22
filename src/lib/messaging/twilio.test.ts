import { describe, expect, it, vi } from "vitest";
import { twilioSender } from "./twilio";

const cfg = { accountSid: "AC1", username: "SK1", password: "secret", from: "MG123" };
const msg = { to: "+60123456789", channel: "sms" as const, template: "order_confirmed" as const, params: {}, text: "Hello" };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("twilioSender", () => {
  it("posts the text and returns the message id", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(reply(201, { sid: "SM1", status: "accepted" }));
    expect(await twilioSender(cfg, f).send(msg)).toEqual({ providerRef: "SM1" });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.twilio.com/2010-04-01/Accounts/AC1/Messages.json");
    expect(String(init!.body)).toBe("To=%2B60123456789&Body=Hello&MessagingServiceSid=MG123");
    expect((init!.headers as Record<string, string>).Authorization).toBe(`Basic ${btoa("SK1:secret")}`);
  });

  it("uses From for a number or sender name", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(reply(201, { sid: "SM1" }));
    await twilioSender({ ...cfg, from: "+60111111111" }, f).send(msg);
    expect(String(f.mock.calls[0][1]!.body)).toContain("From=%2B60111111111");
  });

  it("reports a refusal without sending again", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(reply(400, { code: 21211, message: "Invalid 'To' Phone Number" }));
    await expect(twilioSender(cfg, f).send(msg)).rejects.toThrow("Twilio 400 (21211): Invalid 'To' Phone Number");
    expect(f).toHaveBeenCalledTimes(1);
  });
});
