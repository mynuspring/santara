import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Add an item" };

export default async function NewProductPage() {
  await requireStaff(["owner"]);
  return (
    <div>
      <Link href="/admin/products" className="text-sm font-bold text-primary underline">
        Full menu
      </Link>
      <h1 className="mt-2 text-3xl">Add an item</h1>
      <ProductForm product={null} />
    </div>
  );
}
