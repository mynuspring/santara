# Santara Bakehouse

Ordering website for Santara Bakehouse banana cakes. Customers pick a bake day, build a bag of cakes, pay through HitPay and collect from the outlet.

- **Pick-up only** at 17 Ground Floor, Jalan Balai Polis, 50000 Kuala Lumpur, Friday to Sunday, 10am to 5pm. No delivery. Customers may send their own Lalamove or Grab rider with the order number.
- **Bake days** default to Friday, Saturday and Sunday, **500 cakes each** (1,000 capacity units: fresh bake = 2, half loaf = 1, spreads and snacks = 0).
- **Orders close at 11:59pm MYT the day before** each bake day.

Stack: Next.js 15 (App Router, TypeScript), Tailwind CSS 4, Supabase Postgres, HitPay hosted checkout, Vercel.

## What is in Phase 1

| Area | Where |
| --- | --- |
| Database schema, capacity and payment rules | `supabase/migrations/` |
| Menu and the next 6 bake days | `supabase/seed.sql` |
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
| `/admin/collect` | Pick-up day: every paid order for one bake day in three steps (new, preparing, collected), in pick-up time order. Tick many orders to mark them collected together. Search by order number (e.g. `0042`), phone or name |
| `/admin/bake-days/[id]/labels` | Bag labels, one per collection bag, printed together on A4 sticker sheets (10 per page, 99.1 × 57 mm) or a 100 × 150 mm label printer |
| `/admin/orders` | All orders with filters by day, status and search; order page with items, customer, collector, payments, messages, history, notes and status changes |
| `/admin/test-orders` | Owner only: place an order without paying, to try the whole flow, and delete test orders afterwards |
| `/admin/customers` | Customers with paid orders, total spent and last purchase; search by name, phone or email. Each customer page shows their full purchase history |
| `/admin/bake-days` | Add every Fri–Sun for the next N weeks or one date; change capacity, cut-off or status (open, closed, cancelled) |
| `/admin/bake-days/[id]/production` | Baking list (totals by cake, size, option and cut, from paid orders) and printable box labels |
| `/admin/users` | Owner only: add users with a password and role, change a role, set a new password, turn access off |
| `/admin/account` | Everyone: change your own password |

There are two roles, defined in `src/lib/roles.ts`:

- **Owner** (`owner`): everything.
- **Order processing** (`staff` in the database): dashboard without revenue, pick-up day, orders, baking lists and bag labels.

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

1. **New.** The customer chooses a day and a one-hour pick-up time within its pick-up hours (there is no limit per hour). Paid orders appear on `/admin/collect`. Set how many bags an order fills (one by default), then print all the labels. Each has the order number, name, items, pick-up time and a QR code that opens the order for signed-in staff. Only orders without a label are included, so late orders print on their own.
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
| `MESSAGING_PROVIDER` | WhatsApp: `console` only logs, `strive` sends |
| `STRIVE_FLOW_PHONE_CODE`, `STRIVE_FLOW_ORDER_CONFIRMED` | Secret key of the Strive flow for each message. See [WhatsApp](#whatsapp) |
| `SMS_PROVIDER` | Empty until SMS is needed. `twilio` sends, `console` only logs |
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

### Adding bake days

Use `/admin/bake-days`. You can also add days in the Supabase SQL editor; capacity, cut-off and pick-up hours fill in from settings:

```sql
insert into bake_day (date) values ('2027-01-08'), ('2027-01-09'), ('2027-01-10');
```

To change a day's capacity (in units, 2 per full cake): `update bake_day set capacity_units = 600 where date = '2027-01-08';`
To close a day: `update bake_day set status = 'closed' where date = '2027-01-08';`

Defaults live in the `setting` table (`default_capacity_units`, `cutoff_days_before`, `cutoff_local_time`, `hold_minutes`, `pickup_start`, `pickup_end`).

### Menu

The menu has three sections: Freshly Baked, Spreads, and Cookies & Snacks. Change items, prices and photos in `/admin/products`. `supabase/seed.sql` only adds items that are missing, so re-running it never overwrites admin changes.

Each item is sold as a half and/or full size, or in one size (a bottle, a box, 3 pieces). Only Freshly Baked items use the day's capacity: 2 units each, 1 for a half loaf. Spreads and snacks use none.

Prices are in sen: RM 38.90 = `3890`. Price changes never alter existing orders, which keep a snapshot.

### WhatsApp

`MESSAGING_PROVIDER=strive` sends WhatsApp messages through [Strive](https://strive.asia). WhatsApp only lets a business start a conversation with a template approved by Meta, so each kind of message needs an approved template and one Strive flow (Flowbuilder, trigger "webhook", then a "Send WA API" step). The site starts the flow with the customer's number and these values:

| Message | Variable for the flow's key | Template category | Values for the flow |
| --- | --- | --- | --- |
| Checkout code | `STRIVE_FLOW_PHONE_CODE` | Authentication | `{{santara_code}}` |
| Order confirmed | `STRIVE_FLOW_ORDER_CONFIRMED` | Utility | `{{santara_name}}`, `{{santara_order_no}}`, `{{santara_bake_date}}`, `{{santara_pickup_hours}}`, `{{santara_items}}`, `{{santara_total}}`, `{{santara_status_url}}`, `{{santara_outlet_address}}` |

- Messages switch over one at a time: without its key, a checkout code goes by SMS if that is set up, and an order confirmation is only logged.
- **Test the checkout code with a real phone before turning on phone confirmation.** Strive's guide does not say whether its "Send WA API" step can fill in the code of an Authentication template (WhatsApp needs it in both the message and the "Copy code" button).
- Use a separate flow for each message, with only the Santara WhatsApp number selected: Strive sends once per selected number.
- Strive only confirms that a flow started. "Sent" in the admin panel therefore means handed to Strive; delivery and failures (for example, a number without WhatsApp) show in Strive.
- To add another provider, implement `send()` in a new file under `src/lib/messaging/` and register it in `index.ts`.

### SMS

SMS is only used for checkout codes, when WhatsApp is not set up for them. It goes through `src/lib/messaging/`; to use a provider other than Twilio, add a sender there. Malaysian networks block texts that contain links or phone numbers, and business texts start with "RM0" and name the brand, so keep to that when editing `codeSmsText()` in `src/lib/phone-code.ts`.

### Phone confirmation at checkout

With `PHONE_VERIFICATION=on`, pressing "Pay" sends a 6-digit code to the customer's number by WhatsApp, or by SMS if WhatsApp is not set up for codes, and `POST /api/orders` refuses the order until the code is entered. The check comes before any cakes are held. A confirmed number is remembered in that browser for 30 days, so regular customers are not asked every time.

- **Turning it on:** apply `20261223000002_phone_verification.sql`, set up WhatsApp or SMS and check a real code arrives, then set the variable and redeploy.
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
