/** The one pick-up point. Santara does not deliver. */
export const OUTLET = {
  name: "Santara Bakehouse",
  addressLines: ["17 Ground Floor, Jalan Balai Polis", "50000 Kuala Lumpur"],
  address: "17 Ground Floor, Jalan Balai Polis, 50000 Kuala Lumpur",
  mapsUrl:
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent("17 Jalan Balai Polis, 50000 Kuala Lumpur"),
  hoursText: "Friday to Sunday, 10am to 5pm",
  /** Outlet phone for riders and questions. Set NEXT_PUBLIC_OUTLET_PHONE once known (E.164). */
  phone: process.env.NEXT_PUBLIC_OUTLET_PHONE || null,
} as const;
