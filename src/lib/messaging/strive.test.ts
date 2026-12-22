import { describe, expect, it, vi } from "vitest";
import { striveSender, striveVariables } from "./strive";

const msg = {
  to: "+60123456789",
  channel: "whatsapp" as const,
  template: "order_confirmed" as const,
  params: { orderNo: "SNT-2612-0001", name: "Aisyah" },
  text: "Hello",
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const accepted = { responses: [{ status: 201, message: "Flowbuilder triggered" }], message: "Webhook received" };

describe("striveSender", () => {
  it("starts the flow for the customer's number", async () => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(reply(200, accepted));
    await striveSender("key1", f).send(msg);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://api.strive.asia/custom/strive/flowbuilder/webhook.php");
    expect((init!.headers as Record<string, string>)["strive-flowbuilder-key"]).toBe("key1");
    expect(JSON.parse(String(init!.body))).toEqual({
      phone: "60123456789",
      santara_order_no: "SNT-2612-0001",
      santara_name: "Aisyah",
    });
  });

  it.each([
    ["an unknown key", 404, { message: "Flow not found" }, "Strive 404: Flow not found"],
    ["a refusal inside a 200", 200, { responses: [{ status: 400, message: "No channel" }] }, "Strive 400: No channel"],
    ["a 200 that started nothing", 200, { responses: [] }, "Strive 200"],
  ])("fails once on %s", async (_name, status, body, error) => {
    const f = vi.fn<typeof fetch>().mockResolvedValue(reply(status, body));
    await expect(striveSender("k", f).send(msg)).rejects.toThrow(error);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("striveVariables", () => {
  it("keeps every value on one line and never empty", () => {
    expect(striveVariables({ items: "1 x Classic\n2 x Choc  chip", when: "" })).toEqual({
      santara_items: "1 x Classic; 2 x Choc chip",
      santara_when: "-",
    });
  });
});
