import Link from "next/link";
import { ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Add a cake" };

export default function NewProductPage() {
  return (
    <div>
      <Link href="/admin/products" className="text-sm font-bold text-primary underline">
        All cakes
      </Link>
      <h1 className="mt-2 text-3xl">Add a cake</h1>
      <ProductForm product={null} />
    </div>
  );
}
