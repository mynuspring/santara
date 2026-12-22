import { z } from "zod";
import { toE164 } from "@/lib/phone";
import { MAX_LINES, MAX_QTY_PER_LINE } from "@/lib/pricing";

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Enter a mobile number.")
  .transform((v, ctx) => {
    const e164 = toE164(v);
    if (!e164) {
      ctx.addIssue({ code: "custom", message: "Enter a valid mobile number, e.g. 012-345 6789." });
      return z.NEVER;
    }
    return e164;
  });

export const bagLineSchema = z.object({
  variantId: z.string().uuid(),
  qty: z.number().int().min(1).max(MAX_QTY_PER_LINE),
  cut: z.string().max(40).nullish(),
  optionCode: z.string().max(40).nullish(),
});

export const quoteInputSchema = z.object({
  items: z.array(bagLineSchema).min(1, "Your bag is empty.").max(MAX_LINES),
});

const stripTags = (s: string) => s.replace(/<[^>]*>/g, "").trim();

export const orderInputSchema = z
  .object({
    bakeDayId: z.string().uuid(),
    items: z.array(bagLineSchema).min(1, "Your bag is empty.").max(MAX_LINES),
    customer: z.object({
      name: z.string().trim().min(1, "Enter your name.").max(80).transform(stripTags),
      phone: phoneSchema,
      email: z.union([z.string().trim().email("Enter a valid email.").max(120), z.literal("")]).optional(),
      marketingOptIn: z.boolean().optional(),
    }),
    collector: z
      .object({
        name: z.string().trim().min(1, "Enter the collector's name.").max(80).transform(stripTags),
        phone: phoneSchema,
      })
      .nullish(),
    remarks: z.string().max(300).optional().transform((v) => (v ? stripTags(v) : "")),
    acceptTerms: z.literal(true, { message: "Please accept the order terms." }),
    clientTotalCents: z.number().int().min(0),
  });

export type OrderInput = z.input<typeof orderInputSchema>;
export type OrderInputParsed = z.output<typeof orderInputSchema>;
