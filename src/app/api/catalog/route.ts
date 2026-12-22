import { NextResponse } from "next/server";
import { loadCatalog } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = await loadCatalog();
  return NextResponse.json({ products });
}
