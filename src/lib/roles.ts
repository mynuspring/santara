/** Staff roles and what each can open. Safe to import in browser code. */
export type StaffRole = "owner" | "staff";

/** "staff" is the value stored in the database for the order processing role. */
export const ROLES: Record<StaffRole, { label: string; summary: string }> = {
  owner: {
    label: "Owner",
    summary: "Everything, including the menu, bake days, customers, sales figures, cancelling orders and users.",
  },
  staff: {
    label: "Order processing",
    summary: "Dashboard, pick-up day, orders, baking lists and bag labels. No sales figures, and can't cancel orders.",
  },
};

export const ADMIN_LINKS: { href: string; label: string; roles: StaffRole[] }[] = [
  { href: "/admin", label: "Dashboard", roles: ["owner", "staff"] },
  { href: "/admin/collect", label: "Pick-up day", roles: ["owner", "staff"] },
  { href: "/admin/orders", label: "Orders", roles: ["owner", "staff"] },
  { href: "/admin/analytics", label: "Analytics", roles: ["owner"] },
  { href: "/admin/customers", label: "Customers", roles: ["owner"] },
  { href: "/admin/bake-days", label: "Bake days", roles: ["owner"] },
  { href: "/admin/products", label: "Menu", roles: ["owner"] },
  { href: "/admin/users", label: "Users", roles: ["owner"] },
];

export function linksFor(role: StaffRole) {
  return ADMIN_LINKS.filter((l) => l.roles.includes(role));
}
