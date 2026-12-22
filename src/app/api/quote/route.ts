import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";
import { quote } from "@/lib/pricing";
import { quoteInputSchema } from "@/lib/order-input";
import { apiError } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const parsed = quoteInputSchema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return apiError(400, "VALIDATION", issue?.message ?? "Invalid request", { field: issue?.path.join(".") });
  }
  const q = quote(await loadCatalog(), parsed.data.items);
  return NextResponse.json({ quote: q });
}
