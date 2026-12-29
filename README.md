# Santara Bakehouse

Ordering website for Santara Bakehouse banana cakes. Customers pick a bake day, build a bag of cakes, pay through HitPay and collect from the outlet.

- **Pick-up only** at 17 Ground Floor, Jalan Balai Polis, 50000 Kuala Lumpur, Friday to Sunday, 10am to 5pm. No delivery. Customers may send their own Lalamove or Grab rider with the order number.
- **Bake days** follow a weekly default set in the admin panel: at first Friday, Saturday and Sunday, **500 cakes each** (1,000 capacity units: fresh bake = 2, half loaf = 1, spreads and snacks = 0).
- **Orders close at 11:59pm MYT the day before** each bake day, unless the default is changed.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, Supabase Postgres, HitPay hosted checkout, Vercel.

## What is in Phase 1

| Area | Where |
| --- | --- |
| Database schema, capacity and payment rules | `supabase/migrations/` |
| Menu and the coming bake days | `supabase/seed.sql` |
| Database tests (capacity, cut-off, idempotent payment) | `supabase/tests/capacity.sql` |
| Pricing (pure, shared by server and browser) | `src/lib/pricing.ts` |
| Order creation, capacity hold, HitPay request | `src/lib/orders.ts`, `POST /api/orders` |
| HitPay client and webhook verification | `src/lib/hitpay.ts`, `POST /api/webhooks/hitpay` |
| WhatsApp messages behind an interface | `src/lib/messaging/`, `src/lib/notifications.ts` |
| Pages: home, `/order` wizard, `/order/[orderNo]` status, `/pick-up` | `src/app/` |

### Admin (Phase 2)

Staff use `/admin`, signing in with an email and password. A one-time email link also works.

| Screen | What it does |
| --- | --- |
| `/admin` | Next bake days: cakes sold against capacity, paid and unpaid orders, revenue; alerts for overbooked orders and failed messages |
| `/admin/collect` | Pick-up day: every paid order for one bake day in three steps (new, preparing, collected), in pick-up time order. Tick many orders to mark them collected together. Search by order number (e.g. `0042` or `261223-0042`), phone or name |
| `/admin/bake-days/[id]/labels` | Bag labels, one per collection bag, printed together on A4 sticker sheets (10 per page, 99.1 × 57 mm) or a 100 × 150 mm label printer |
| `/admin/orders` | All orders with filters by day, status and search; order page with items, customer, collector, payments, messages, history, notes and status changes |
| `/admin/test-orders` | Owner only: place an order without paying, to try the whole flow, and delete test orders afterwards |
| `/admin/analytics` | Owner only: sales, customers and products for today, yesterday, this week, month to date or chosen dates, against a comparison period |
| `/admin/customers` | Customers with paid orders, total spent and last purchase; search by name, phone or email. Each customer page shows their full purchase history |
| `/admin/bake-days` | Owner only: the weekly default (open weekdays, pick-up times and interval, capacity, cut-off, weeks ahead), special opening and closing dates, and changes to a single day |
| `/admin/bake-days/[id]/production` | Baking list (totals by cake, size, option and cut, from paid orders) and printable box labels |
| `/admin/users` | Owner only: add users with a password and role, change a role, set a new password, turn access off |
| `/admin/account` | Everyone: change your own password |

There are two roles, defined in `src/lib/roles.ts`:

- **Owner** (`owner`): everything.
- **Order processing** (`staff` in the database): dashboard without revenue, pick-up day, orders, baking lists and bag labels.

Every staff change is written to `order_event` and `audit_log`. Only the owner can cancel an order or confirm an overbooked one; refunds are made in the HitPay dashboard, and the owner then records the amount on the order page.

### Analytics

Figures come from the `analytics_*` functions in Postgres, so they are not cut off by the API's 1,000-row limit. They all read the `sale` view: real orders that were paid and kept, dated by when they were paid (Malaysia time), after recorded refunds. Test, cancelled, unpaid and fully refunded orders are left out. Periods and comparisons are worked out in `src/lib/analytics.ts`.

## How an order works

1. The browser sends the bag to `POST /api/orders`. The server **re-prices every line from the database**; if the total differs from what the customer saw, it returns `409 PRICE_CHANGED`.
2. `create_order()` in Postgres locks the bake-day row (`SELECT ... FOR UPDATE`), checks the cut-off and remaining units, and creates a `pending_payment` order that **holds capacity for 20 minutes**. Two buyers can never take the last cake.
3. The server creates a HitPay payment request and redirects the customer to HitPay.
4. HitPay calls `POST /api/webhooks/hitpay`. The signature is checked (HMAC-SHA256 of the raw body with the webhook salt). `mark_order_paid()` checks the amount and currency and marks the order paid. Replays are ignored. **Only the webhook marks an order paid**; the redirect back is display only.
5. The WhatsApp confirmation, prepared when the order was created, is released and sent.
6. If payment arrives after the hold expired and the day has since filled up, the order becomes `paid_overbooked` for the owner to sort out instead of silently overbooking.

Expired holds stop counting towards capacity on their own; the cron job only tidies their status.

## From order to collection

1. **New.** The customer chooses a day and a pick-up time within its pick-up hours (there is no limit per time). Paid orders appear on `/admin/collect`. Set how many bags an order fills (one by default), then print all the labels, or tick some orders and print only theirs. Each has the order number (`SNT-YYMMDD-XXXX`: the bake day, then a running number that starts at 0001 for each bake day), name, part of the phone number (`012***9204`), every item, pick-up time and a QR code that opens the order for signed-in staff. Longer orders print in two columns of smaller text, and very long ones carry on to a second label marked 2/2. Only orders without a label are included, so late orders print on their own.
2. **Preparing.** Printing the labels moves those orders here by itself. Browsers don't report a cancelled print window, so a cancelled print counts too; print again from the same page or with "Reprint labels".
3. **Collected.** Tick the orders handed over, on `/admin/collect` or `/admin/orders`, and mark them collected together. Or scan a label and mark that one. "Undo collected" returns an order to Preparing.

No message is sent to customers at these steps.

The customer's order page shows the same steps. In the database, "preparing" is the `in_production` status and "collected" is `completed`.

## Test orders

The owner can go through the whole flow without paying: `/admin/test-orders` > Place a test order. It uses the customer's order steps and server checks, but the order is created already paid and HitPay is never called. It then moves through Pick-up day like any other order.

- Only a signed-in owner can do this. The public `POST /api/orders` has no option for it.
- Test orders have `TEST-` numbers and `is_test = true`. They are left out of revenue, capacity, the customer list and the baking list, and bag labels say TEST.
- Messages go to the phone number typed in, exactly as for a real order.
- "Delete all test orders" removes them and their test customers. It cannot touch a real order.

## Setup

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
```

### Environment variables

See `.env.example`. On Vercel, add them under Project Settings > Environment Variables.

| Name | Notes |
| --- | --- |
| `SITE_URL` | Public URL, e.g. `https://santara.vercel.app`. Used in payment redirects and messages. |
| `SUPABASE_URL` | `https://wmseykpcznvpoiurzqzh.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase > Project Settings > API keys. Server only. |
| `HITPAY_MODE` | `sandbox` (default) or `live` |
| `HITPAY_API_KEY` | HitPay > Developers > API keys |
| `HITPAY_WEBHOOK_SALT` | Salt of the webhook endpoint (HitPay > Developers > Webhooks) |
| `MESSAGING_PROVIDER` | `console` until the WhatsApp provider is chosen |
| `SMS_PROVIDER` | Empty until SMS is needed; no text is sent at the moment. `twilio` sends, `console` only logs |
| `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY`, `TWILIO_API_SECRET` | Twilio credentials. `TWILIO_AUTH_TOKEN` works instead of the key and secret |
| `TWILIO_FROM` | Messaging Service SID (`MG...`), number or registered sender name |
| `CRON_SECRET` | Any long random string; protects `/api/cron/tick` |
| `NEXT_PUBLIC_OUTLET_PHONE` | Outlet phone in E.164, shown to customers and riders. Optional for now. |

### Database

The migrations in `supabase/migrations/` were applied to the Supabase project on 21 Dec 2026, along with `supabase/seed.sql`. To set up another database, run them in order, then the seed:

```bash
for f in supabase/migrations/*.sql; do psql "$DATABASE_URL" -f "$f"; done
psql "$DATABASE_URL" -f supabase/seed.sql
```

All tables have Row Level Security on with no policies, so the browser cannot read or write them directly. Only the server, using the service role key, can.

### Staff sign-in

1. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase > Project Settings > API keys, the publishable or anon key).
2. In Supabase > Authentication > URL Configuration, set the Site URL to your site and add `https://<your-site>/admin/auth/callback` to the redirect URLs.
3. Add the first owner in the SQL editor, then sign in with the email link and set a password under **My account**:

```sql
insert into staff_user (email, name, role) values ('owner@example.com', 'Owner name', 'owner');
```

Add everyone else at `/admin/users`. The owner chooses each password and passes it on; no email is sent. Setting a new password signs that user out everywhere, and turning access off works on their next click. After 10 wrong passwords an account has to wait 15 minutes, though the email link still works.

Every admin page and action must call `requireStaff()` itself, with `["owner"]` when it is owner only. The layout check alone is not enough.

Supabase's built-in email sender is rate-limited to a few emails an hour, which is fine for a handful of staff. Add your own SMTP under Authentication > Emails if you need more.

### HitPay

1. In the HitPay **sandbox** dashboard, create an API key and put it in `HITPAY_API_KEY`.
2. Under Developers > Webhooks, add an endpoint `https://<your-site>/api/webhooks/hitpay` subscribed to **payment request completed**. Put its salt in `HITPAY_WEBHOOK_SALT`.
3. Place a test order and pay with a sandbox method. The order page should flip to "Order confirmed" within a few seconds.

**Switching to live:** create a live API key and a live webhook endpoint in the live dashboard, then set `HITPAY_MODE=live`, `HITPAY_API_KEY` and `HITPAY_WEBHOOK_SALT` to the live values and redeploy. Test with one real low-value order before announcing.

### Bake days

Use `/admin/bake-days`. The weekly default lives in the `setting` table and `sync_bake_days()` turns it into `bake_day` rows: when the default is saved, and nightly from the cron job. It only touches upcoming rows with `is_special = false`. A special opening, a closure or any edited day has `is_special = true` and stays as it is until "Use default" is pressed. Days with orders are never deleted; if their weekday is no longer open they close to new orders.

You can also add days in the Supabase SQL editor (they count as special); capacity, cut-off and pick-up hours fill in from settings:

```sql
insert into bake_day (date) values ('2027-01-08'), ('2027-01-09'), ('2027-01-10');
```

To change a day's capacity (in units, 2 per full cake): `update bake_day set capacity_units = 600 where date = '2027-01-08';`
To close a day: `update bake_day set status = 'closed' where date = '2027-01-08';`

Defaults live in the `setting` table (`default_capacity_units`, `cutoff_days_before`, `cutoff_local_time`, `hold_minutes`, `pickup_start`, `pickup_end`, `slot_minutes`, `open_weekdays`, `booking_weeks`). Change them in the admin panel, which also updates the upcoming days.

### Menu

The menu has three sections: Freshly Baked, Spreads, and Cookies & Snacks. Change items, prices and photos in `/admin/products`. `supabase/seed.sql` only adds items that are missing, so re-running it never overwrites admin changes.

Each item is sold as a half and/or full size, or in one size (a bottle, a box, 3 pieces). Only Freshly Baked items use the day's capacity: 2 units each, 1 for a half loaf. Spreads and snacks use none.

**SST:** menu prices are before SST. `SST_PERCENT` (6) in `src/lib/pricing.ts` is added on top at checkout for every product with `product.sst_applies` on, which is the default; the owner unticks "Charge 6% SST" on an item in `/admin/products` to leave it out. It is worked out on the total of the taxed lines and rounded once. Orders keep their own rate, amount and taxed lines. Sales figures leave SST out and Analytics > Sales shows the SST collected.

Prices are in sen: RM 38.90 = `3890`. Price changes never alter existing orders, which keep a snapshot.

### WhatsApp

Messages go through the `MessageSender` interface in `src/lib/messaging/types.ts`. With `MESSAGING_PROVIDER=console`, messages are only logged. To add a provider (for example Strive or the WhatsApp Cloud API), implement `send()` in a new file under `src/lib/messaging/` and register it in `getSender()`.

### SMS

Nothing sends a text at the moment. The channel and a Twilio sender are in `src/lib/messaging/` for when it is needed. Malaysian networks block texts that contain links or phone numbers, and business texts start with "RM0" and name the brand. Failed texts are never retried by the nightly cron job.

### Cron

`vercel.json` runs `/api/cron/tick` once a day (Vercel Hobby allows daily crons only). It expires lapsed holds, adds bake days from the weekly default and retries failed WhatsApp messages. On Vercel Pro, change the schedule to every 5 minutes (`*/5 * * * *`).

## Checks

```bash
npm run lint
npm run typecheck
npm test                     # pricing, phone, HitPay signature and amounts, time zone
npm run build
psql -f supabase/tests/capacity.sql   # against a database with the migrations and seed applied
```

CI runs all of these on every pull request, including the database tests against Postgres 17.
