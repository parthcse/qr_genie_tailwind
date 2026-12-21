# QR Genie

SaaS for creating QR codes that can be edited after printing and tracked when scanned (https://qr-genie.co).
New accounts get a 7-day trial (2 QR codes); the paid plans are 3, 6 or 12-month Razorpay subscriptions, paid upfront.

**Stack:** Next.js 16 (Pages Router), React 19, Tailwind 3, Prisma 6 + PostgreSQL 16, JWT cookie auth, Razorpay, email over SMTP (AWS SES), Cloudflare Turnstile. Node 26 LTS in production (22+ locally).

**Full reference: [DEVELOPER_GUIDE.md](DEVELOPER_GUIDE.md)**: features, project layout, environment variables, data model, sign-in, plans, payments, email, coding conventions, deploying and troubleshooting.

## How it works

- **Create:** `pages/api/create-dynamic.js` saves a code with a 6-character slug. Dynamic codes encode `/r/<slug>`; static codes encode the target directly (no tracking, can't be edited or paused). The types are listed in `lib/qr/qrTypes.js`; open now (20): Website, List of links, WiFi, WhatsApp, Instagram, Social media, Facebook, Email, SMS, Phone call, Location, Business, Contact card, Coupon, App download, Menu, Video, Images, MP3, PDF (all listed on `/qr-code-types`). WiFi codes are always static so phones can join the network straight from the camera; website codes can be password protected. List of links is a mobile page QR-Genie hosts (`components/qr/landing/`), checked by `lib/qr/qrContent.js` and editable after printing.
- **Downloads:** PNG and JPEG are pictures; SVG and PDF are drawn as shapes (`lib/qr/qrVector.js`), so they stay sharp on large prints.
- **Dashboard:** frosted glass with a compact sidebar, opening on Analytics (`components/layout/DashboardLayout.js`, `components/dashboard/DashboardUi.js`, classes in `styles/globals.css`). The rest of the site keeps its own look, at the same page width.
- **Entrances:** across the site, things fade in and rise from below as they arrive, and the home page hero's last word changes with its letters sliding up (`rise` in `styles/globals.css`, `components/landing/RotatingWord.js`). Off for people who turn motion off.
- **Deleting an account:** `/dashboard/account`, with a warning, then typing CONFIRM and the password. The subscription is stopped first; if that fails nothing is deleted. Everything goes except GST invoices, which the law requires (`lib/accountDeletion.js`).
- **Admin area:** for accounts with the admin role, at an address set by `ADMIN_PATH` (never in the code) and unlocked with a code emailed to the admin. Users and their plans, with sign-ups for any period, every QR code, payments with refunds through Razorpay, contact messages as conversations (reply from the page as a normal email; customers' emailed answers are read from the mailbox over IMAP and appear in the thread), and a log of every change (`components/admin/`, `lib/admin/`; see "Admin area" in DEVELOPER_GUIDE.md).
- **Uploads:** Images pages hold up to 8 photos and 5 MB in total, MP3 and PDF pages one file of up to 5 MB. Files are uploaded through `pages/api/files/`, kept on disk in `UPLOADS_DIR` and checked by their real type (`lib/qr/fileStore.js`). On a server, Nginx must allow requests of at least 6 MB.
- **Scan:** `pages/r/[slug].js` checks the code's status and the owner's plan, records a `ScanEvent` (hashed IP, device, country), asks for the password if the code is protected (`api/r/[slug]/unlock` checks it), then redirects, or shows the hosted page.
- **Plans:** `lib/billing/subscription.js` decides what a user may do; `lib/billing/subscriptionSync.js` pauses codes when a trial or subscription ends; `lib/billing/activateBasicSubscription.js` restores them after payment. Paid codes keep working for 3 days after the end date to cover late renewals (not after a cancellation). Customers cancel themselves on the billing page (`api/billing/cancel`, `lib/billing/cancelSubscription.js`): the plan runs to the end of the paid period, except during the free days, when it's cancelled at once and refunded in full. People on a trial who haven't bought a plan get four reminder emails: 2 days before it ends, 24 hours before, when it ends and 3 days after (`lib/billing/trialReminders.js`, hourly from `instrumentation.js` on a production server). The admin is emailed a summary of the month before on the 1st (`lib/admin/monthlySummary.js`), and for every new sign-up, every new subscriber and each person's first QR code.
- **Pricing:** the plan lengths are in `lib/billing/terms.js`; the prices come from the six Razorpay plans in `RAZORPAY_PLAN_ID_{INR|USD}_{3M|6M|12M}` (`lib/billing/plans.js`). `/pricing` has the cards, payment methods, what every plan includes and a full comparison; the home page shows the cards and links there.
- **Blog:** articles are written in a separate WordPress site (WPGraphQL plugin, plus the WPGraphQL Yoast SEO Addon for Yoast titles and descriptions) and shown at `/blog` (12 per page, `/blog/page/<n>`; topics at `/blog/category/<slug>`) and `/blog/<slug>`. `lib/blog/wordpress.js` reads them over GraphQL and `lib/blog/postHtml.js` cleans their HTML; pages are stored and refreshed from WordPress at most every 5 minutes, and the sitemap lists every article.
- **Payments:** billing page → billing details (asked for once, the first time someone buys; needed for the GST invoice; `lib/billing/billingDetails.js`) → `api/checkout/razorpay/create-subscription` → Razorpay Checkout → `api/checkout/razorpay/verify`. `api/webhooks/razorpay` handles renewals and is the backup if the browser never calls verify. Visitors in India pay in INR and everyone else in USD, decided by IP (`lib/billing/plans.js`) and enforced at checkout. Every payment gets a GST tax invoice by email with a PDF attached (`lib/invoices/invoices.js`; set the `INVOICE_*` variables first).

## Local setup

Needs Node 22+ and a local PostgreSQL.

```bash
cp .env.example .env        # then fill it in (see below)
npm install
npx prisma migrate deploy   # creates the tables
npm run dev                 # http://localhost:3002
```

For local work use `NEXT_PUBLIC_BASE_URL=http://localhost:3002`, Razorpay `rzp_test_` keys with test-mode plans, and Cloudflare's Turnstile test keys (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`), which always pass. Leave the `SMTP_*` settings empty to see emails in the terminal instead of sending them. Restart `npm run dev` after `npm install` or `prisma generate`.

## Changing the database

1. Edit `prisma/schema.prisma`.
2. `npx prisma migrate dev --name short_description` creates a migration folder and applies it locally.
3. Commit the new folder under `prisma/migrations/`. The next deploy applies it on the server.

Never edit or delete a migration folder that has already been applied on the server, and keep migrations backward compatible (they run before the new code goes live).

## Deploying

**Every push to `main` deploys to the live site automatically** (about 3 minutes). `.github/workflows/deploy.yml` connects to the server over SSH, moves the app to the pushed commit and runs `scripts/deploy.sh`, which installs dependencies (only when the lockfile changed), applies migrations, builds beside the running site, swaps the build in, restarts PM2 and checks the site answers. If it doesn't, the previous build is put back and the workflow fails (GitHub emails you).

Watch deploys in the repository's **Actions** tab; **Run workflow** there redeploys `main` by hand. The server keeps its secrets in its own `.env` file (see `.env.example` for the list); never edit other files on the server by hand, because the next deploy resets them.

Production setup, Razorpay, email, Turnstile and troubleshooting: see the [developer guide](DEVELOPER_GUIDE.md#production).

## Support

Support email shown on the site: `info@qr-genie.co` (`lib/site.js`, `SUPPORT_EMAIL`).
