import Image from "next/image";
import logo from "@/assets/logo.png";

/** The official logo. Set the height with className; the width follows. */
export function Logo({ className = "h-12", alt = "Santara Bakehouse", priority = false }: { className?: string; alt?: string; priority?: boolean }) {
  return <Image src={logo} alt={alt} priority={priority} sizes="280px" className={`w-auto ${className}`} />;
}
