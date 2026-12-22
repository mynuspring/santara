# Santara Bakehouse

Ordering website for Santara Bakehouse banana cakes. Customers pick a bake day, build a bag of cakes, pay through HitPay and collect from the outlet.

- **Pick-up only** at 17 Ground Floor, Jalan Balai Polis, 50000 Kuala Lumpur, Friday to Sunday, 10am to 5pm. No delivery. Customers may send their own Lalamove or Grab rider with the order number.
- **Bake days** default to Friday, Saturday and Sunday, **500 cakes each** (1,000 capacity units: full box = 2, half box = 1).
- **Orders close at 11:59pm MYT the day before** each bake day.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, Supabase Postgres, HitPay hosted checkout, Vercel.

## What is in Phase 1

| Area | Where |
| --- | --- |
| Database schema, capacity and payment rules | `supabase/migrations/` |
| Sample menu and the next 6 bake days | `supabase/seed.sql` |
| Database tests (capacity, cut-off, idempotent payment) | `supabase/tests/capacity.sql` |
| Pricing (pure, shared by server and browser) | `src/lib/pricing.ts` |
| Order creation, capacity hold, HitPay request | `src/lib/orders.ts`, `POST /api/orders` |
| HitPay client and webhook verification | `src/lib/hitpay.ts`, `POST /api/webhooks/hitpay` |
| WhatsApp messages behind an interface | `src/lib/messaging/`, `src/lib/notifications.ts` |
| Pages: home, `/order` wizard, `/order/[orderNo]` status, `/pick-up` | `src/app/` |

### Admin (Phase 2)

Staff use `/admin`, signing in with a one-time email link.

| Screen | What it does |
| --- | --- |
| `/admin` | Next bake days: cakes sold against capacity, paid and unpaid orders, revenue; alerts for overbooked orders and failed messages |
| `/admin/collect` | Pick-up day: every paid order for one bake day in four steps (to label, preparing, ready to pick up, collected). Search by order number (e.g. `0042`), phone or name |
| `/admin/bake-days/[id]/labels` | Bag labels, one per collection bag, printed together on A4 sticker sheets (10 per page, 99.1 × 57 mm) or a 100 × 150 mm label printer |
| `/admin/orders` | All orders with filters by day, status and search; order page with items, customer, collector, payments, messages, history, notes and status changes |
| `/admin/customers` | Customers with paid orders, total spent and last purchase; search by name, phone or email. Each customer page shows their full purchase history |
| `/admin/bake-days` | Add every Fri–Sun for the next N weeks or one date; change capacity, cut-off or status (open, closed, cancelled) |
| `/admin/bake-days/[id]/production` | Baking list (totals by cake, size, option and cut, from paid orders) and printable box labels |

Every staff change is written to `order_event` and `audit_log`. Only the owner can cancel an order or confirm an overbooked one; refunds are done in the HitPay dashboard for now.

## How an order works

1. The browser sends the bag to `POST /api/orders`. The server **re-prices every line from the database**; if the total differs from what the customer saw, it returns `409 PRICE_CHANGED`.
2. `create_order()` in Postgres locks the bake-day row (`SELECT ... FOR UPDATE`), checks the cut-off and remaining units, and creates a `pending_payment` order that **holds capacity for 20 minutes**. Two buyers can never take the last cake.
3. The server creates a HitPay payment request and redirects the customer to HitPay.
4. HitPay calls `POST /api/webhooks/hitpay`. The signature is checked (HMAC-SHA256 of the raw body with the webhook salt). `mark_order_paid()` checks the amount and currency and marks the order paid. Replays are ignored. **Only the webhook marks an order paid**; the redirect back is display only.
5. The WhatsApp confirmation, prepared when the order was created, is released and sent.
6. If payment arrives after the hold expired and the day has since filled up, the order becomes `paid_overbooked` for the owner to sort out instead of silently overbooking.

Expired holds stop counting towards capacity on their own; the cron job only tidies their status.

## From order to collection

1. **To label.** Paid orders appear on `/admin/collect`. Set how many bags an order fills (one by default), then print all the labels. Each has the order number, name, cakes and a QR code that opens the order for signed-in staff. Only orders without a label are included, so late orders print on their own.
2. **Preparing.** "Labels are on the bags" moves those orders on.
3. **Ready to pick up.** Tick the packed bags and mark them ready. Each customer (the person who ordered) is messaged once. Any order whose message did not go out is listed with a "Send message" button and a WhatsApp link.
4. **Collected.** Scan the label or search the number, then "Mark collected".

The customer's order page shows the same steps. In the database, "preparing" is the `in_production` status and "collected" is `completed`.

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
| `MESSAGING_PROVIDER` | WhatsApp: `console` only logs, `strive` sends |
| `STRIVE_FLOW_PHONE_CODE`, `STRIVE_FLOW_ORDER_READY`, `STRIVE_FLOW_ORDER_CONFIRMED` | Secret key of the Strive flow for each message. See [WhatsApp](#whatsapp) |
| `SMS_PROVIDER` | Empty until SMS is set up (staff see that nothing was sent). `twilio` sends, `console` only logs |
| `TWILIO_ACCOUNT_SID`, `TWILIO_API_KEY`, `TWILIO_API_SECRET` | Twilio credentials. `TWILIO_AUTH_TOKEN` works instead of the key and secret |
| `TWILIO_FROM` | Messaging Service SID (`MG...`), number or registered sender name |
| `PHONE_VERIFICATION` | `on` makes customers confirm their mobile number with a code before paying. Empty = off |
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
3. Add each staff member in the SQL editor. Only these emails can sign in:

```sql
insert into staff_user (email, name, role) values ('owner@example.com', 'Owner name', 'owner');
insert into staff_user (email, name, role) values ('staff@example.com', 'Staff name', 'staff');
```

To remove access: `update staff_user set is_active = false where email = '...';`

Supabase's built-in email sender is rate-limited to a few emails an hour, which is fine for a handful of staff. Add your own SMTP under Authentication > Emails if you need more.

### HitPay

1. In the HitPay **sandbox** dashboard, create an API key and put it in `HITPAY_API_KEY`.
2. Under Developers > Webhooks, add an endpoint `https://<your-site>/api/webhooks/hitpay` subscribed to **payment request completed**. Put its salt in `HITPAY_WEBHOOK_SALT`.
3. Place a test order and pay with a sandbox method. The order page should flip to "Order confirmed" within a few seconds.

**Switching to live:** create a live API key and a live webhook endpoint in the live dashboard, then set `HITPAY_MODE=live`, `HITPAY_API_KEY` and `HITPAY_WEBHOOK_SALT` to the live values and redeploy. Test with one real low-value order before announcing.

### Adding bake days

Use `/admin/bake-days`. You can also add days in the Supabase SQL editor; capacity, cut-off and pick-up hours fill in from settings:

```sql
insert into bake_day (date) values ('2027-01-08'), ('2027-01-09'), ('2027-01-10');
```

To change a day's capacity (in units, 2 per full cake): `update bake_day set capacity_units = 600 where date = '2027-01-08';`
To close a day: `update bake_day set status = 'closed' where date = '2027-01-08';`

Defaults live in the `setting` table (`default_capacity_units`, `cutoff_days_before`, `cutoff_local_time`, `hold_minutes`, `pickup_start`, `pickup_end`).

### Menu

The seeded menu is a **placeholder** (names and prices to be confirmed). Edit `product`, `product_variant` and `product_option` in Supabase, or change `supabase/seed.sql` and re-run it (it upserts by slug). Prices are in sen: RM 68.00 = `6800`. Price changes never alter existing orders, which keep a snapshot.

### WhatsApp

`MESSAGING_PROVIDER=strive` sends WhatsApp messages through [Strive](https://strive.asia). WhatsApp only lets a business start a conversation with a template approved by Meta, so each kind of message needs an approved template and one Strive flow (Flowbuilder, trigger "webhook", then a "Send WA API" step). The site starts the flow with the customer's number and these values:

| Message | Variable for the flow's key | Template category | Values for the flow |
| --- | --- | --- | --- |
| Checkout code | `STRIVE_FLOW_PHONE_CODE` | Authentication | `{{santara_code}}` |
| Ready to pick up | `STRIVE_FLOW_ORDER_READY` | Utility | `{{santara_name}}`, `{{santara_order_no}}`, `{{santara_when}}`, `{{santara_pickup_hours}}` |
| Order confirmed | `STRIVE_FLOW_ORDER_CONFIRMED` | Utility | `{{santara_name}}`, `{{santara_order_no}}`, `{{santara_bake_date}}`, `{{santara_pickup_hours}}`, `{{santara_items}}`, `{{santara_total}}`, `{{santara_status_url}}`, `{{santara_outlet_address}}` |

- Messages switch over one at a time: without its key, a checkout code or "ready" message goes by SMS if that is set up, and an order confirmation is only logged.
- **Test the checkout code with a real phone before turning on phone confirmation.** Strive's guide does not say whether its "Send WA API" step can fill in the code of an Authentication template (WhatsApp needs it in both the message and the "Copy code" button).
- Use a separate flow for each message, with only the Santara WhatsApp number selected: Strive sends once per selected number.
- Strive only confirms that a flow started. "Sent" in the admin panel therefore means handed to Strive; delivery and failures (for example, a number without WhatsApp) show in Strive.
- To add another provider, implement `send()` in a new file under `src/lib/messaging/` and register it in `index.ts`.

### SMS

SMS is used for checkout codes and "ready to pick up" when WhatsApp is not set up for them. It goes through `src/lib/messaging/`; to use a provider other than Twilio, add a sender there. Malaysian networks block texts that contain links or phone numbers, and business texts start with "RM0" and name the brand, so keep to that when editing `readySmsText()` in `src/lib/pickup.ts`. It is kept to 160 characters so it is charged as one message. Failed "ready" messages are never retried by the nightly cron job; staff resend them from the board.

### Phone confirmation at checkout

With `PHONE_VERIFICATION=on`, pressing "Pay" sends a 6-digit code to the customer's number by WhatsApp, or by SMS if WhatsApp is not set up for codes, and `POST /api/orders` refuses the order until the code is entered. The check comes before any cakes are held. A confirmed number is remembered in that browser for 30 days, so regular customers are not asked every time.

- **Turning it on:** apply `20261222000009_phone_verification.sql`, set up WhatsApp or SMS and check a real code arrives, then set the variable and redeploy.
- **Turning it off** (for example if Strive or the SMS provider has an outage): clear the variable and redeploy. While it is on, an outage stops new customers from ordering.
- If neither is configured, or on the live site SMS is only `console`, the setting is ignored so that customers are never locked out.
- Limits: a code lasts 10 minutes and allows 5 tries. One code a minute and 5 an hour per number, 30 an hour per internet address, 300 an hour in total. They are in `start_phone_verification()`. Also limit which countries can be texted in the provider's settings, so nobody can run up the bill with foreign numbers.

### Cron

`vercel.json` runs `/api/cron/tick` once a day (Vercel Hobby allows daily crons only). It expires lapsed holds and retries failed WhatsApp messages. On Vercel Pro, change the schedule to every 5 minutes (`*/5 * * * *`).

## Checks

```bash
npm run lint
npm run typecheck
npm test                     # pricing, phone, HitPay signature and amounts, time zone
npm run build
psql -f supabase/tests/capacity.sql   # against a database with the migrations and seed applied
```

CI runs all of these on every pull request, including the database tests against Postgres 17.
