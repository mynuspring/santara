import type { Metadata } from "next";
import Link from "next/link";
import { loadCatalog } from "@/lib/catalog";
import { listBakeDays } from "@/lib/bake-days";
import { requireStaff } from "@/lib/staff";
import { Wizard } from "@/components/order/wizard";
import { placeTestOrder } from "../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Test order", robots: { index: false, follow: false } };

/** The customer's order page, except that the last step places the order without paying. */
export default async function NewTestOrderPage() {
  await requireStaff(["owner"]);
  const [products, days] = await Promise.all([loadCatalog(), listBakeDays()]);
  return (
    <main id="main" className="flex-1">
      <p className="bg-ink px-4 py-3 text-center text-sm text-white">
        <strong>Test order.</strong> Same steps as a customer, but nothing is charged.{" "}
        <Link href="/admin/test-orders" className="font-bold underline">
          Back to test orders
        </Link>
      </p>
      <Wizard products={products} days={days} placeTestOrder={placeTestOrder} />
    </main>
  );
}
