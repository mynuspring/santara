import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { amountToCents, centsToAmount, createPaymentRequest, verifyWebhookSignature } from "./hitpay";

const salt = "test-salt";
const sign = (body: string, key = salt) => createHmac("sha256", key).update(body).digest("hex");

describe("verifyWebhookSignature", () => {
  const body = JSON.stringify({ id: "pr_1", status: "completed", amount: "68.00", currency: "myr", reference_number: "SNT-2612-0001" });

  it("accepts a valid signature over the raw body", () => {
    expect(verifyWebhookSignature(body, sign(body), salt)).toBe(true);
    expect(verifyWebhookSignature(body, sign(body).toUpperCase(), salt)).toBe(true);
  });
  it("rejects a forged or tampered payload", () => {
    expect(verifyWebhookSignature(body, sign(body, "other"), salt)).toBe(false);
    expect(verifyWebhookSignature(body.replace("68.00", "1.00"), sign(body), salt)).toBe(false);
  });
  it("rejects missing or malformed signatures and an empty salt", () => {
    expect(verifyWebhookSignature(body, null, salt)).toBe(false);
    expect(verifyWebhookSignature(body, "abc", salt)).toBe(false);
    expect(verifyWebhookSignature(body, sign(body, ""), "")).toBe(false);
  });
});

describe("amounts", () => {
  it("converts between sen and HitPay amounts without float drift", () => {
    expect(centsToAmount(6800)).toBe("68.00");
    expect(centsToAmount(4205)).toBe("42.05");
    expect(amountToCents("68.00")).toBe(6800);
    expect(amountToCents("0.1")).toBe(10);
    expect(amountToCents("1234.56")).toBe(123456);
    expect(amountToCents(19.99)).toBe(1999);
    expect(amountToCents("-5")).toBeNaN();
    expect(amountToCents("abc")).toBeNaN();
  });
});

describe("createPaymentRequest", () => {
  it("posts a form-encoded request to the sandbox and returns the checkout url", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ id: "pr_9", url: "https://checkout.example/pr_9", status: "pending" }), { status: 201 }),
    );
    const pr = await createPaymentRequest(
      { amountCents: 6800, referenceNumber: "SNT-2612-0001", redirectUrl: "https://site/order/SNT-2612-0001?t=x" },
      { apiKey: "k", mode: "sandbox", fetchImpl: fetchImpl as unknown as typeof fetch },
    );
    expect(pr).toEqual({ id: "pr_9", url: "https://checkout.example/pr_9", status: "pending" });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sandbox.hit-pay.com/v1/payment-requests");
    expect((init.headers as Record<string, string>)["X-BUSINESS-API-KEY"]).toBe("k");
    const form = init.body as URLSearchParams;
    expect(form.get("amount")).toBe("68.00");
    expect(form.get("currency")).toBe("MYR");
    expect(form.get("reference_number")).toBe("SNT-2612-0001");
  });

  it("throws when HitPay refuses", async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ message: "bad key" }), { status: 401 }));
    await expect(
      createPaymentRequest(
        { amountCents: 100, referenceNumber: "x", redirectUrl: "https://site" },
        { apiKey: "k", mode: "live", fetchImpl: fetchImpl as unknown as typeof fetch },
      ),
    ).rejects.toThrow(/401/);
  });
});
