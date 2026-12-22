import type { Metadata } from "next";
import { loadCatalog } from "@/lib/catalog";
import { listBakeDays } from "@/lib/bake-days";
import { phoneVerificationOn } from "@/lib/phone-verification";
import { Wizard } from "@/components/order/wizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Order",
  description: "Pick a bake day, choose your banana cakes and pay online. Pick-up in Kuala Lumpur.",
};

export default async function OrderPage() {
  const [products, days] = await Promise.all([loadCatalog(), listBakeDays()]);
  return <Wizard products={products} days={days} phoneCheck={phoneVerificationOn()} />;
}
