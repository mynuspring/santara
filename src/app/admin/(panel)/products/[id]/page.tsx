import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { notFound } from "next/navigation";
import { getAdminProduct } from "@/lib/admin-products";
import { DeleteProduct, ProductForm } from "@/components/admin/product-form";

export const metadata = { title: "Edit item" };

export default async function EditProductPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  await requireStaff(["owner"]);
  const [{ id }, sp] = await Promise.all([params, searchParams]);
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
      <div className="mt-10 border-t border-line pt-6">
        <DeleteProduct id={product.id} name={product.name} />
      </div>
    </div>
  );
}
