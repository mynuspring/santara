import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdminProduct } from "@/lib/admin-products";
import { getStaff } from "@/lib/staff";
import { DeleteProduct, ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Edit item" };

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ id }, sp, staff] = await Promise.all([params, searchParams, getStaff()]);
  const product = await getAdminProduct(id);
  if (!product) notFound();
  return (
    <div>
      <Link href="/admin/products" className="text-sm font-bold text-primary underline">
        Full menu
      </Link>
      <h1 className="mt-2 text-3xl">{product.name}</h1>
      {sp.created && (
        <p role="status" className="mt-2 text-sm text-leaf">
          Item added{product.isActive ? " and showing in the shop" : ""}.
        </p>
      )}
      <ProductForm key={JSON.stringify(product)} product={product} />
      {staff?.role === "owner" && (
        <div className="mt-10 border-t border-line pt-6">
          <DeleteProduct id={product.id} name={product.name} />
        </div>
      )}
    </div>
  );
}
