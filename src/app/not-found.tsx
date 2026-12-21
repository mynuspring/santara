import Link from "next/link";
import { btn, cx } from "@/components/ui/styles";

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-xl px-4 py-24 text-center">
      <h1 className="text-4xl">Nothing baking here</h1>
      <p className="mt-3 text-muted">That page doesn&apos;t exist. Try one of these instead.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/order" className={cx(btn.base, btn.primary)}>Order a cake</Link>
        <Link href="/" className={cx(btn.base, btn.secondary)}>Home</Link>
      </div>
    </main>
  );
}
