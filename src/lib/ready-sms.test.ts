import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const orders = [
  { id: "a1", phone: "+60120000001" },
  { id: "b1", phone: "+60120000002" },
  { id: "a2", phone: "+60120000001" },
].map((o) => ({
  id: o.id,
  order_no: o.id,
  customer: { name: "Aisyah", phone_e164: o.phone },
  bake_day: { date: "2026-12-25", pickup_start: "10:00", pickup_end: "17:00" },
}));
const sent: { id: string; at: number }[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  db: () => ({ from: () => ({ select: () => ({ in: () => ({ eq: async () => ({ data: orders }) }) }) }) }),
}));
vi.mock("@/lib/notifications", () => ({
  holdMessage: async () => {},
  requeueMessage: async (id: string) => id,
  releaseMessage: async (id: string) => id,
  sendNotification: async (id: string) => {
    sent.push({ id, at: Date.now() });
    return "sent";
  },
}));

import { sendReadySms } from "./ready-sms";

describe("sendReadySms", () => {
  beforeEach(() => {
    sent.length = 0;
    vi.useFakeTimers({ now: 0 });
    vi.stubEnv("SMS_PROVIDER", "");
    vi.stubEnv("MESSAGING_PROVIDER", "");
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("sends nothing until a channel is set up", async () => {
    expect(await sendReadySms(["a1"])).toEqual({ sent: 0, failed: 0, off: true });
    vi.stubEnv("MESSAGING_PROVIDER", "strive"); // no flow key yet
    expect((await sendReadySms(["a1"])).off).toBe(true);
    expect(sent).toEqual([]);
  });

  it("spaces out WhatsApp messages to the same customer only", async () => {
    vi.stubEnv("MESSAGING_PROVIDER", "strive");
    vi.stubEnv("STRIVE_FLOW_ORDER_READY", "key");
    const run = sendReadySms(["a1", "b1", "a2"]);
    await vi.runAllTimersAsync();
    expect(await run).toEqual({ sent: 3, failed: 0, off: false });
    expect(sent).toEqual([{ id: "a1", at: 0 }, { id: "b1", at: 0 }, { id: "a2", at: 5000 }]);
  });
});
