# QR Genie developer guide

How QR Genie works and how to build, test and ship changes. The [README](README.md) is the short version.

> This repository is public. Keep passwords, keys, server addresses and other private details out of this file and out of git: they belong in `.env` files and the team's password manager.

**Contents:** [What the app does](#what-the-app-does) · [Stack](#stack) · [Project layout](#project-layout) · [Local development](#local-development) · [Environment variables](#environment-variables) · [Data model](#data-model) · [Accounts and sign-in](#accounts-and-sign-in) · [Plans and the free trial](#plans-and-the-free-trial) · [QR codes](#qr-codes) · [Scanning and analytics](#scanning-and-analytics) · [Payments](#payments-razorpay) · [Email](#email) · [Blog](#blog-wordpress) · [Coding conventions](#coding-conventions) · [Deploying](#deploying) · [Production](#production) · [Troubleshooting](#troubleshooting) · [Not built yet](#not-built-yet)

---

## What the app does

QR Genie lets businesses create QR codes whose destination can be changed after printing, and see how often they're scanned.

| Page | What's there |
|---|---|
| `/` | Landing page: hero with a product preview and stats that count up when scrolled into view, the kinds of business it's made for (restaurants, retail, events, hotels, real estate, marketing; the four with their own page link to it), **QR code types** (a small square box with just the name for every released type, 3 rows of 7 on a computer with the last row centred, leading to its own page or to its card on `/qr-code-types`, and a button to that page), features, how it works, pricing (the three plan cards in rupees for visitors in India, US dollars everywhere else, and a **See full pricing** panel linking to `/pricing`), testimonials, **FAQ**, and a closing panel with an illustration (a scannable sign-up QR code for signed-out visitors). The buttons are rendered on the server from the signed-in state, so there's no placeholder flash. The header's section links glide to their section and underline the one being read; **QR types**, **Pricing**, **Blog** and **Contact** open their own pages (underlined there, and **Blog** on every article too). |
| `/pricing` | The plan cards (3 \| 12 \| 6 months, the 12-month plan featured as *Best value*; same as the landing page, in the visitor's currency), **Payment methods** (logos of the ways to pay a subscription in that currency: Visa, Mastercard, RuPay, UPI AutoPay and net banking in India; Visa and Mastercard elsewhere), **All plans include** (a grid of what every plan has), **Compare all plans** (free trial, 3, 6 and 12 months side by side: price, billing and every feature, with a button per plan; it scrolls sideways on phones with the feature column fixed), how billing works and a pricing FAQ. |
| `/qr-code-types` | Every QR code type, grouped (Links and pages, Social and chat, Calls, messages and places, Business, Media), each with what it does, dynamic or static, *New*, a **Create** button and a link to its own page when there is one; then any types still to come, dynamic vs static and an FAQ. Built from `lib/qr/qrTypes.js`, so a released type appears here by itself. The header's **QR types** link opens it. |
| `/website-qr-code`, `/multiple-links-qr-code`, `/wifi-qr-code`, `/whatsapp-qr-code`, `/instagram-qr-code` | One page per QR type, for people searching for that kind of generator. |
| `/restaurant-menu-qr-code`, `/qr-codes-for-events`, `/qr-codes-for-real-estate`, `/qr-codes-for-hotels` | One page per kind of business. These and the type pages share `components/landing/LandingPage.js`: a medium-height banner (`PageBanner`: title, tagline and a one-line summary beside a picture of the code as it looks in the dashboard, with its scans and a note; a compact version on phones and tablets; sized so nothing is cut off), the breadcrumb, an overview with the buttons, benefits, steps, ideas (linked to the type pages), FAQ and links to the other pages. Their text is in `components/landing/landingPages.js`. Inner pages use this calmer banner on purpose; only the home page has the large hero. |
| `/blog`, `/blog/page/<n>` | The blog, written in WordPress (see [Blog](#blog-wordpress)): the banner (`PageBanner`), **Latest articles** with the count and "page 2 of 4", topic links (shown when there are two topics or more), then 12 articles as cards, newest first: 4 across from 1280 px, 3 on laptops, 2 on tablets, 1 on phones. The card picture has the share-image shape (1200×630), so featured images made at that size show uncut. Page numbers underneath (Previous, 1 … 5 6 7 … 12, Next) are real links; they and the topic links land on the grid (`#articles`). `/blog/page/1` redirects to `/blog`; a page past the end is "not found". Without articles: "Our first articles are on the way". |
| `/blog/category/<slug>`, `/blog/category/<slug>/page/<n>` | One topic (a WordPress category): the same list with the topic's name as the heading, its WordPress description under it and as the search description, and its own page numbers. An unknown topic is "not found". |
| `/blog/<slug>` | One article, laid out in the site container like the other inner pages: a light banner with the topics, title, the written excerpt as an introduction, author, date and reading time; the breadcrumb row (Home › Blog › topic › title, the title cut short on phones); then the featured image and the text on the left, with the sidebar on the right beside both (**On this page**, the article's h2 and h3 headings with the current one marked, and a sign-up card; it stays in view while scrolling). On phones and tablets **On this page** is a folding box under the picture. After the text: tags, **Written by** with share buttons (X, LinkedIn, Facebook, WhatsApp, copy link; plain links, nothing loads from those sites), and **Keep reading** (4 articles, same topic first). A thin gradient line at the top of the screen fills as the article is read. |
| `/auth/register`, `/auth/login`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password` | Sign-up (starts a 7-day free trial; the Terms of Service and Privacy Policy must be accepted), email confirmation with a 6-digit code, login, password reset by email. Login, sign-up and verification share `components/auth/AuthShell.js` (brand panel, animated form, field components). Sign-up, login and forgot-password are protected by a Cloudflare Turnstile check. |
| `/dashboard` (**My QR codes**) | Stats (codes, active, paused, total scans), folders as chips, search, status tabs (All / Active / Paused), type filter, sorting, pagination. Each code shows its type, dynamic/static, status, a **Protected** badge when it has a password, destination, short link (copy button), folder and scan count, with Download, Details and a menu (preview, copy link, duplicate, move to folder, pause/resume, delete). Select several codes for bulk move, pause, resume or delete. |
| `/dashboard/create-qr` | Three steps with a live phone preview, which from 1024 px wide stays on screen while the form scrolls. The phone has a real phone's shape: it's always drawn at 320 × 693 px (9:19.5) and scaled as a whole to what the window has room for (`usePhoneScale`), and its screen scrolls without scrollbars (`.phone-screen`). **Type** (`components/qr/QrTypePicker.js`: the released types as small cards in one grid, sized so all of them fit on screen without scrolling (`.dash-type-grid` shares out the window's height; update its row counts when the number of types changes); new ones are marked *New*. Previewing and choosing are separate: nothing is chosen at first; resting the pointer on a card, or focusing it with the keyboard, previews it, and the preview stays until another card is previewed; clicking, pressing Enter or **Use …** in the preview chooses it. On touch screens a tap previews: below 1024 px in a sheet with its own **Use …** button, from there beside the cards, where a second tap chooses) → **content** (the form for the type, name, folder, dynamic or static — WiFi is always static, hosted pages always dynamic — and, for websites, an optional password; for a hosted page the preview is the real page, with every option shown as faded example content until it's filled in, see [Live preview](#qr-codes)) → **design** (pattern color or gradient, background color, gradient or transparent, pattern style, corner styles and colors, frame with text, and a logo — big images are shrunk in the browser to 150 KB at most). After **Create QR code** a success screen shows the short link and offers Download (PNG, SVG, PDF, JPEG or print), View details and Create another. `?type=website` (or another released type) opens straight at step 2 with that type chosen; the landing page links there. `?edit=<id>` edits an existing hosted page: only the content step, saved with **Save changes** (`PUT api/qrs/[id]` with `content`); the printed code doesn't change. |
| `/dashboard/qrs/[id]` | One code: details, change the destination (for a hosted page: **Edit page**, which opens the create page with `?edit=`), add, change or remove its password, set a custom paused message, and its scans over time, by country and by device. |
| `/dashboard/analytics` | **Where the dashboard opens** (`DASHBOARD_HOME` in `lib/site.js`: after logging in, and from the website's Dashboard links). All codes or one code over 7 days, 30 days, 90 days or 12 months: total and unique scans with the change against the previous period, daily average, busiest day, scans over time, devices, operating systems, browsers, top countries and cities, a weekday × hour heatmap (in the viewer's time zone), per-code performance and CSV export. The chosen code is kept in the address (`?qrId=`). |
| `/dashboard/account` | **Delete account** at the end of General information (see [Deleting an account](#deleting-an-account)). Profile, email change (needs the current password, then a 6-digit code sent to the new address), password change with a strength meter (signs out other devices), language, billing details (the same form as the checkout step, `components/billing/BillingFields.js`: a country list, and in India a state list, PIN code and GSTIN checks). Fields use the same components as login and sign-up (`components/auth/AuthShell.js`). |
| `/dashboard/billing` | Current plan (name, price, renewal date, and *Paid months start* for a plan bought during the free days), trial countdown, the three plan cards with Razorpay checkout in the visitor's currency, payment methods, and **Cancel subscription** on the plan card (a confirmation window with an optional reason; the card then shows *Cancelled* and the end date; during the free days it says the payment will be refunded in full). `?plan=3m` / `6m` / `12m` (from **Subscribe** on the public pages) opens that plan's checkout straight away. **Billing details first:** if the account's billing details aren't enough for a GST invoice, **Subscribe** opens *Your billing details* (`components/billing/BillingDetailsModal.js`), filled in from the account, and saving them carries on to Razorpay. Once saved, later purchases go straight to Razorpay. |
| `/contact` | Contact form (saved to the database and emailed to support): name, email, the topic as cards (with a tip for billing, cancellation, refund and "something isn't working" messages), message. `?topic=billing` (or another topic value from `lib/site.js`) preselects a topic. Beside it: the support email with a copy button, billing guidance and policy links. Once a message is saved, the visitor goes to `/contact/thank-you` with a full page load (not `router.push`), because Tag Manager's page-view triggers fire only when a page loads. If they come back with the Back button, the message is emptied and the button is ready again. |
| `/contact/thank-you` | Where the contact form sends people once their message is saved: thanks by name, the email we'll reply to, the support email, and buttons back home or to send another message. The name and email come from `sessionStorage` (`CONTACT_SENT_KEY` in `lib/site.js`), never the address, so analytics doesn't record them; opened directly, it just says thanks. The heading and reply line fade in once the page runs in the browser, so the generic text never flashes before the name. It isn't indexed, isn't in the sitemap and nothing links to it, so Tag Manager can count a visit to it as a contact conversion (people who send a message twice count twice). |
| `/privacy`, `/terms`, `/refund-policy` | Legal pages. |
| `/r/<slug>` | Where every dynamic QR code points: logs the scan and redirects (after asking for the password when the code is protected), or shows the hosted page for page types such as List of links. |
| `/<ADMIN_PATH>` (admin area) | For admins only, at an address that isn't in the code: overview, users, QR codes, payments, messages and the activity log. See [Admin area](#admin-area). `/admin` itself is "not found". |
| `/robots.txt`, `/sitemap.xml` | For search engines, generated by `pages/robots.txt.js` and `pages/sitemap.xml.js` (see "Search engines" under Coding conventions). |
| `/llms.txt` | A plain-text summary of QR Genie for AI assistants: plans, trial, features and links to the main pages. A plain file, `public/llms.txt`. |

Public pages end with `components/layout/SiteFooter.js`: the brand, a card with the support email, QR codes / Use cases / Product (with the Blog) / Account / Support links, the Razorpay note and a **Back to top** button (the landing, pricing, QR type, industry and blog pages add the closing sign-up panel above it).

All dashboard pages share `components/layout/DashboardLayout.js`, an app shell of its own rather than the website's header and footer:
- **Sidebar:** icons only, to leave the page as much room as possible: *Create QR code*, *Analytics*, *My QR codes*, *My account*, *Billing*, *Help & support*, then the plan and **Keep open**. It opens over the page on hover (after a short pause) or when tabbed into. **Keep open** holds it open and moves the page aside from 1280 px up, remembered in the browser (`localStorage`); below that it opens over the page and tapping beside it closes it. How it opens is CSS (`.dash-rail` in `styles/globals.css`). Every item looks the same: a 40 px tile with an 18 px icon, grey with no background. Only the current page's tile is filled, and the plan icon turns amber when the plan has ended.
- **Top bar** (scrolls away with the page): the page's title, description and actions, a chip for a free trial or an ended plan, **New QR code**, and the round account button with its menu (name, email, plan, account links, the website, Admin for admins, log out; arrow keys and Escape work).
- **Phones:** a menu button opens a drawer with every page, the plan and log out.
- **Complete your profile** (`components/dashboard/ProfileNudge.js`): a small card at the top of the dashboard's first page (Analytics) while the account's personal details (name, phone, address, city, state, postal code, country) have gaps, with how many are filled in and a link to the account page. Nothing requires them: **Not now** hides it for 14 days in that browser, and it goes for good once they're all filled in. Sign-up stays short; billing details are asked for at the first purchase.
- **An ended plan** is explained at the top of every dashboard page except Billing and the create page, which say it themselves, because Analytics, not the list of codes, is now the first screen.
- Each page renders the layout itself, so it remounts on every page change. The account and the sidebar's state are kept in the module, so there's no flicker; the account is forgotten on leaving the dashboard.
- **The admin area uses the same shell** with its own menu: pass `navigation={{ primary, groups, isActive }}` (items may have a `badge` count). With `navigation` the plan card, plan notices and New QR code button are left out. The loading outlines learn the admin address at runtime (`setAdminBase` in `PageSkeleton.js`), since it isn't in the code.

**The dashboard's look is frosted glass; the rest of the site stays as it is.** The classes are in `styles/globals.css`: `glass` (a card or bar), `glass-strong` (floating things), `glass-hover` (lifts on hover), `dash-field` (controls on glass), `dash-skeleton` (loading placeholder). Cards arrive with the site's `rise` entrance (see Motion below). The whole dashboard, sidebar included, sits in the same container as the public pages (`--dash-edge` on `.dash-rail` and `.dash-main`): the sidebar starts where the website's logo starts and the page ends where its header ends, at every window size. The top bar scrolls away with the page; the sidebar stays in view. A short dashboard page keeps the scrollbar's room (`scrollbar-gutter`), so it doesn't sit a few pixels further right than a long one. Blur is only used from 768 px up, because repainting it while scrolling makes phones stutter, and it's dropped for `prefers-reduced-transparency`. The backdrop's soft shapes are three QR finder patterns placed like the corners of a code; phones get only the gradient. Shared parts are in `components/dashboard/DashboardUi.js`: `CountUp`, `AnimatedBar`, `BarList`, `SegmentedControl` (tabs with a sliding pill), `useToast` + `ToastHost`, `Portal`.

## Stack

| Part | What |
|---|---|
| Framework | Next.js 16 with the **Pages Router** (no App Router), React 19, Turbopack builds |
| Styling | Tailwind CSS 3.4 (theme in `tailwind.config.js`; `max-w-site` is the site width) |
| Fonts | Inter (text, `font-sans`) and Plus Jakarta Sans (headings, `font-display`), loaded with `next/font/google` in `pages/_app.js`: downloaded at build time and served from our own domain |
| Database | PostgreSQL 16 through Prisma 6 |
| Auth | JWT in an httpOnly cookie (`jsonwebtoken`, `cookie`, `bcryptjs`) |
| Payments | Razorpay subscriptions |
| Email | nodemailer over SMTP (AWS SES); imapflow + mailparser to read customers' answers from the mailbox |
| Invoice PDFs | `pdfkit`, on the server, with the font files in `assets/fonts` |
| Bot protection | Cloudflare Turnstile |
| QR rendering | `qr-code-styling` (designed codes in the browser), `qrcode` (server PNGs) |
| Charts | `recharts` |
| Dashboard animation | `motion` (Motion for React, MIT), through `LazyMotion` in `DashboardLayout`, so the website's pages don't load it. Used for what CSS can't do: sliding pills, and things that animate out (pages in the phone preview, the sheet, drawer, menus, messages). Entrances and hovers are plain CSS. |
| Uploaded files | On the server's disk, in `UPLOADS_DIR`, behind `lib/qr/fileStore.js` |
| Blog | Articles written in WordPress, read over GraphQL (the WPGraphQL plugin) and cleaned with `sanitize-html` |
| Location | `geoip-lite` (bundled IP database) |
| Runtime | Node 26 LTS in production, Node 22 or newer locally |

**Next.js is pinned to an exact version on purpose** (16.5.3): a new release can add inline scripts, which the Content Security Policy blocks. Since 16.4.0 that's Turbopack's shared runtime, turned off with `experimental.turbopackSharedRuntime: false` in `next.config.js`; don't remove it. Before upgrading Next.js, build it, open the pages in a browser and check the console for "Content Security Policy" errors; if there are any, fix them before the upgrade goes ahead.

`npm audit` reported no issues on 21 December 2026. Prisma 7 and Tailwind 4 are major rewrites and haven't been adopted yet. The two `overrides` entries in `package.json` (`deepmerge-ts`, `effect`) patch Prisma CLI dependencies; drop each once Prisma ships the fix. If `npm audit fix` is run with `--omit=dev`, it also removes the build tools from `node_modules`; run `npm install` afterwards.

## Project layout

```
pages/                 routes (see "What the app does"); pages/api/ is the JSON API. Every file here is a URL.
components/
  layout/              SiteHeader, SiteFooter, PublicLayout, DashboardLayout (the dashboard's own shell), LegalPage, SeoMeta
  landing/             marketing pages: LandingUi (shared sections, buttons, FAQ accordion), PageBanner (inner page
                       banner, and BreadcrumbBar, the breadcrumb row under it), LandingPage + landingPages
                       (the QR type and industry pages and their content), typePages (which types have their own page), PricingCards
                       (plan cards, PricingFootnote, PaymentMethods, AllPlansInclude)
  blog/                BlogListPage (the article list with topic links and page numbers, for all four list
                       addresses), BlogUi (article cards, byline, topic chips, the banner picture) and
                       ArticleParts (reading progress, On this page, share buttons, the sign-up card)
  auth/                AuthShell (sign-in page shell and form fields), CodeInput, Turnstile
  qr/                  DesignedQRCode, QrDownloadModal, QrOverviewModal, qrTypeVisuals (icon and colours per type)
  qr/fields/           the schema-driven form used by create-qr (DynamicForm, FieldComponents, PageFields, UploadFields)
  qr/landing/          the pages QR-Genie hosts for "page" types (LandingShell with the shared header and button,
                       LinksLanding, SocialLanding, ContactLanding, BusinessLanding, CouponLanding, AppLanding, MenuLanding,
                       VideoLanding, ImagesLanding, AudioLanding, PdfLanding, QrLanding), ContactBlocks
                       (call / email / website / directions, details card, Save contact) and brandIcons (social platform icons and colours),
                       shown at /r/<slug> and as the create page's live preview
  billing/             PaymentResultModal, CancelSubscriptionModal, BillingDetailsModal (the step before payment), BillingFields
  dashboard/           FolderHeader
lib/                   shared helpers at the top level; one folder per domain below
  billing/             plans, prices, plan rules, Razorpay, plan emails, billing details, trial reminders
  blog/                the blog's WordPress articles: reading them, cleaning their HTML, addresses and dates
  invoices/            GST invoices: numbering, tax, PDF, email
  qr/                  QR types, content rules, page themes, form definitions, design config, downloads, passwords,
                       image limits, redirect checks
prisma/                schema.prisma and migrations/
scripts/               deploy.sh (production deploy), backup-db.sh (database backup), test-email.mjs
assets/fonts/          Inter and Plus Jakarta Sans TTF files for invoice PDFs (SIL Open Font License, texts alongside)
.github/workflows/     deploy.yml (deploys on every push to main)
jsconfig.json          the "@/" import alias (see Coding conventions)
proxy.js               runs before every /api request: blocks cross-site requests (see Coding conventions)
instrumentation.js     runs once when a production server starts: the hourly free-trial reminders, the admin's monthly summary, reading the mailbox every 2 minutes
```

**`lib/`**

| File | Job |
|---|---|
| `auth.js` | Session cookie; `getUserFromRequest(req)` returns the signed-in user or `null`. |
| `prisma.js` | The shared Prisma client (leaves QR password hashes out of every query). |
| `emailCheck.js` | Sign-up email rules (format, no temporary-mail providers, domain can receive mail). |
| `emailVerification.js` | The 6-digit email codes, for sign-up (`sendVerificationCode`, `checkVerificationCode`) and for changing the email (`sendEmailChangeCode`, `confirmEmailChange`, `cancelEmailChange`): expiry, tries and resend cooldown. |
| `email.js` | All outgoing email: password reset, email confirmation code, contact messages and our replies to them, trial reminders, plan emails, invoice emails and the admin notices (new sign-up, first QR code); a shared branded HTML layout, except our replies, which are plain. |
| `contactReplies.js` | Server only. `contactInbox` (where contact messages are emailed and customers answer) and `newEmailMessageId` (the Message-ID our replies are sent with, so answers can be matched to their conversation). |
| `inboxSync.js` | Server only. Reads customers' emailed answers into the admin area's conversations over IMAP (`IMAP_*`): `syncInbox`, `attachInboundEmail` (only an answer to one of our replies, from that customer), `inboxStatus`, `startInboxSync` (every 2 minutes, from `instrumentation.js`). Read-only: nothing in the mailbox is marked as read, moved or deleted. |
| `replyText.js` | `stripQuotedReply`: the new part of an emailed answer, without the history mail apps quote below it (Gmail, Outlook, Apple Mail, a few languages). |
| `turnstile.js` | Checks a Turnstile token with Cloudflare. |
| `rateLimit.js` | `isRateLimited(key, windowMs, max)`: true when a request should be refused. |
| `clientIp.js` | The visitor's IP as passed on by Nginx. |
| `scanUtils.js`, `geoIp.js` | Scan details: hashed IP, device, OS, browser, country and city. |
| `accountDeletion.js` | Server only. `closeAccount` (the whole deletion: stop the subscription, delete, email; used by the customer's own delete and by the admin area), `deleteAccountData` (everything, in one transaction, then the files), `accountDataSummary` (the counts in the warning), `planState`, `hadDeletedAccount` (no second free trial). |
| `admin/` | Server code of the admin area (plus `labels.js` and `period.js`, the users list's time periods, shared with its pages). `access.js`: the address (`adminPath`), the role check, the emailed-code lock and `adminApi`, the wrapper every admin API uses. `unlock.js` (the code), `users.js`, `codes.js`, `payments.js`, `messages.js`, `overview.js`, `monthlySummary.js` (the email on the 1st), `log.js` (the activity log). |
| `resetToken.js` | Password-reset tokens and their hashes. |
| `useCurrentUser.js` | Browser hook that loads the signed-in user (if any) for public pages and their header. |
| `seo.js` | Structured data for search engines (JSON-LD): the organisation, breadcrumbs, FAQ, the blog (`blogSchema`) and its articles (`blogPostingSchema`), and the product with its prices (`softwareApplicationSchema`); `pricesForSearch` gives search result text the lowest monthly price in both currencies ("$19.99/month (₹2,000 in India)") whoever is looking. |
| `site.js` | `SUPPORT_EMAIL`, `SITE_URL`, contact topics, `TRIAL_PLAN_FEATURES` and `PAID_PLAN_FEATURES` (billing page, plan email), `LEGAL_LAST_UPDATED` (update when the legal pages change). |
| `billing/subscription.js` | Plan rules: `getUserSubscriptionStatus`, `canCreateQR`, `checkQRCodeLimit`, `getQrPauseReason`, `TRIAL_DAYS`, `TRIAL_QR_LIMIT`. No server dependencies, so pages can import it. |
| `billing/subscriptionSync.js` | Applies plan changes: pauses codes when a plan ends. |
| `billing/activateBasicSubscription.js` | Turns a paid plan on after payment (records its length in `subscriptionMonths`; for a plan bought during the free days, the paid months start when they end) and restores plan-paused codes; tells the caller whether it was a renewal. |
| `billing/terms.js` | The plan lengths (`PLAN_TERMS`: 3, 6 and 12 months, with their names and "every …" text), `BEST_VALUE_TERM`, `planNameFor(months)`. No dependencies, so pages can import it. |
| `billing/plans.js`, `billing/price.js` | Reads the six Razorpay plans (prices, currencies; a plan whose billing period doesn't match its length is not offered), picks the currency by the visitor's location (`currencyForIp`: India → INR, elsewhere USD), formats prices (`formatMonthly` "₹2,000/month", `formatBilled` "₹24,000 every year", `savingsFor` against the 3-month plan). |
| `billing/razorpayClient.js`, `razorpayVerify.js`, `razorpayError.js` | Razorpay SDK, signature checks, readable error messages. |
| `billing/subscriptionEmails.js` | `sendPlanEmails`: the customer and admin emails for a new subscription or a renewal, each sent once. |
| `billing/billingDetails.js` | Billing details, shared by the browser and the server: `checkBillingDetails` (cleans and checks; `complete: true` for checkout), `billingComplete`, `billingStartingValues`, the `COUNTRIES` and `INDIAN_STATES` lists. |
| `billing/trialReminders.js` | Server only. `sendTrialReminders` (the four free-trial reminder emails, each claimed before sending so it goes once) and `startTrialReminders` (hourly, started by `instrumentation.js`). |
| `billing/cancelSubscription.js` | `cancelSubscriptionForUser`: cancels the subscription in Razorpay (at the end of the billing cycle; straight away with a full refund during the free days), records it and sends the cancellation emails; `recordRazorpayCancellation` for the `subscription.cancelled` webhook. |
| `blog/wordpress.js` | Server only. Reads the blog from WordPress over GraphQL: `getBlogListPage({ page, category })` (one page of 12 cards, `POSTS_PER_PAGE`, with the page count and topics, or `null`), `blogListStaticProps` (getStaticProps for the list pages), `pageParam`, `getBlogPost(slug)` (one post with its cleaned HTML, headings, tags and search text, or `null`), `getRelatedPosts`, `getBlogSitemapEntries`; `BLOG_REVALIDATE_SECONDS` (how often pages refresh) and `isBuildPhase`. |
| `blog/postHtml.js` | Server only. `cleanPostHtml` (see [Blog](#blog-wordpress)), plus text helpers: `decodeEntities`, `plainText`, `excerptText`, `readingMinutes`, `shortDescription`. |
| `blog/format.js` | `BLOG_PATH`, `postPath(slug)`, `categoryPath(slug)`, `blogListPath({ page, category })` and `formatPostDate` ("30 October 2026", or "30 Oct 2026"). Safe for pages and components. |
| `invoices/invoices.js` | `issueInvoiceForPayment`: creates the GST invoice for a payment (once, numbered) and emails it with the PDF; `sellerDetails` reads the `INVOICE_*` settings. |
| `invoices/gst.js` | GST maths and rules with no dependencies: the tax inside a GST-inclusive price, CGST + SGST / IGST / export, state codes, GSTIN check, financial year and invoice number, amount in words. |
| `invoices/invoicePdf.js`, `invoiceFormat.js` | Draws the invoice PDF (`renderInvoicePdf`); the display text shared by the PDF and the invoice email (`describeInvoice`). |
| `qr/qrTypes.js` | The list of QR types: label, sentence name, group, `kind` (`redirect`, `page` or `static`) and whether it's `released`. Everything that lists or checks types reads it, including the API. `releasedTypeNames()` gives copy such as "website, list of links, Wi-Fi, WhatsApp and Instagram". |
| `qr/qrActions.js` | `actionPayload` for Email, SMS and Phone call (the `mailto:`, `SMSTO:` or `tel:` text printed into a static code) and Location (a Google Maps link): `{ payload, meta }` or `{ error }`, shared by the create page and the API. |
| `qr/vcard.js` | `buildVCard`: a vCard 3.0 file for "Save contact" (values escaped, lines folded at 75, photo embedded when it's PNG or JPEG) and `vcardFileName`. |
| `qr/socialPlatforms.js` | The social platforms for Social media pages and Facebook codes: `socialProfileLink(platform, typed)` turns a username ("@cafe"), a WhatsApp number or a pasted link into the profile link, or returns the message for a bad value. |
| `qr/qrContent.js` | Content rules for hosted pages: `emptyContent`, `normalizeContent` (cleans and checks; returns `{ content }` or `{ error }` with the message to show) and `contentSummary` ("4 links"). Shared by the create page and the server, which always re-checks. |
| `qr/fileRules.js` | What can be uploaded (`FILE_KINDS`, `MAX_UPLOAD_BYTES`, `MAX_GALLERY_IMAGES`, `MAX_GALLERY_BYTES`), file addresses and display helpers. Safe for pages and components. |
| `qr/fileStore.js` | Server only. Keeps uploads on disk: `sniffFile` (the real type, from the bytes), `saveUpload`, `storageUsed`, `checkContentFiles` (a page's files must be this account's, the right kind and within the gallery's total), `removeUnusedFiles`, `fileIdsOfCode`, `deleteStoredFiles`. Other storage later means changing this file and `pages/api/files/`. |
| `qr/uploadFile.js` | Browser only: `uploadFile` (with progress), `fileProblem` (a message before uploading), `shrinkPhoto`. |
| `qr/previewSamples.js` | Example content for the create page's preview: `previewContent(type, form)`. |
| `qr/landingThemes.js` | The colour themes of hosted pages (plain colours, applied as inline styles). |
| `qr/qrSchemas.js` | Form definitions for each QR type. |
| `qr/qrConfig.js` | `createQRConfig`: the qr-code-styling options for a design, shared by the on-screen code and the downloads. Gradients go in the library's `gradient` option (rotation in radians), not in `color`. Logos keep `saveAsBlob: false`: the library would otherwise fetch the data URL, which the site's security policy blocks, and the whole code comes out blank (only in production, where the policy applies). |
| `qr/qrDownload.js` | PNG / JPG / SVG / PDF / print export of a designed code, in the browser. |
| `qr/qrVector.js` | `downloadQrSvg` and `downloadQrPdf`: the SVG and PDF downloads, used by `qrDownload.js` and the create page. Draws the frame, text, background and code as shapes (the PDF with `svg2pdf.js` on `jspdf`), laid out like the create page's preview, so both stay sharp at any print size, as the site and `public/llms.txt` promise, and open in design programs. Only a logo, and in a PDF a frame text the built-in font can't write (emoji, non-Latin scripts), is a picture. If the preview's frame changes, change its measurements here too. |
| `qr/qrPassword.js` | QR code passwords: length rules, hashing and checking; also reads a `WIFI:` string back into network name and password. |
| `qr/imageUpload.js` | The 150 KB image limit, and `prepareLogo`, which shrinks an uploaded logo in the browser (max 600 px, PNG or WebP) to fit it. |
| `qr/redirectValidation.js` | Accepts only http(s) URLs as redirect targets. |

**API (`pages/api/`)**

| Area | Routes |
|---|---|
| Auth | `auth/register`, `auth/login`, `auth/logout`, `auth/me`, `auth/verify-email`, `auth/resend-verification`, `auth/forgot-password`, `auth/reset-password`, `account/email-change` |
| Account | `account/update`, `account/password`, `account/billing`, `account/delete` (GET what would go; POST deletes) |
| QR codes | `create-dynamic`, `my-qr-codes`, `qrs/[id]` (GET, PUT), `qrs/[id]/pause`, `qrs/[id]/resume`, `qrs/[id]/analytics`, `update-qr-name`, `duplicate-qr`, `delete-qr`, `move-to-folder` |
| Files | `files` (POST, upload one file; the body is the raw file), `files/[id]` (GET, public: the file) |
| Folders | `folders` (list, create), `folders/[id]` (rename, delete) |
| Analytics | `analytics/overview` |
| Billing | `billing/plans`, `billing/cancel`, `checkout/razorpay/create-subscription`, `checkout/razorpay/verify`, `webhooks/razorpay` |
| Public | `r/[slug]/unlock` (password check for protected codes), `r/[slug]/vcard` (the "Save contact" file of a Contact card or Business page; only while the code is active and its owner's plan runs; not counted as a scan), `contact` |
| Admin | `admin/unlock` (POST send or check the code, DELETE lock), `admin/overview`, `admin/users` (GET list), `admin/users/summary` (GET who joined in a period), `admin/users/[id]` (GET details, POST an action), `admin/qrs` (GET list), `admin/qrs/[id]` (POST pause, resume, delete), `admin/invoices` (GET list and revenue), `admin/invoices/[id]` (GET with the Razorpay payment, POST refund), `admin/invoices/[id]/pdf`, `admin/messages` (GET list), `admin/messages/[id]` (POST reply, handle, reopen, delete), `admin/activity`. All 404 for non-admins and 401 `{ locked: true }` until the code is entered. |

## Local development

```bash
cp .env.example .env       # fill it in, see below
npm install                # also runs prisma generate
npx prisma migrate deploy  # creates the tables
npm run dev                # http://localhost:3002
```

Use a local PostgreSQL database, never the production one. Recommended local settings:

| Variable | Local value | Why |
|---|---|---|
| `DATABASE_URL` | `postgresql://user:password@localhost:5432/qr_genie_dev` | Your own local database. |
| `NEXT_PUBLIC_BASE_URL` | `http://localhost:3002` | Codes made locally point at your machine. |
| `RAZORPAY_*` | Test-mode keys (`rzp_test_...`) and test-mode plan IDs | No real payments. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `1x00000000000000000000AA` | Cloudflare's public test key: always passes, so forms work on localhost. |
| `TURNSTILE_SECRET_KEY` | `1x0000000000000000000000000000000AA` | Matching test secret. |
| `SMTP_*` | Empty | Emails are printed in the terminal instead of sent. |

**Commands**

| Command | Does |
|---|---|
| `npm run dev` | Development server with hot reload, on port 3002. |
| `npm run build` then `npm start` | Production build and server (listens on 127.0.0.1:3000, the port Nginx and `scripts/deploy.sh` expect on the server). |
| `npm run prisma:studio` | Browse and edit the database in the browser. |
| `npx prisma migrate dev --name what_changed` | Create and apply a migration after editing the schema. |
| `npm run email:test -- you@example.com` | Send a test email with the current SMTP settings. |

Restart `npm run dev` after `npm install` or `prisma generate`; the running server keeps the old Prisma client. On Windows, stop the dev server before `prisma generate` or it can fail with `EPERM`.

If `AGENTS.md` and `CLAUDE.md` appear in the project folder, `next dev` wrote them because an AI coding assistant started it. The project doesn't use them: they're ignored by git and can be deleted.

**Changing the database:** edit `prisma/schema.prisma`, run `npx prisma migrate dev --name short_description`, and commit the new folder in `prisma/migrations/`. The next deploy applies it. Never edit or delete a migration that has already been deployed.

## Environment variables

All are listed with comments in `.env.example`. Values never go into git.

| Variable | Used for |
|---|---|
| `DATABASE_URL` | PostgreSQL connection. |
| `NEXT_PUBLIC_BASE_URL` | Public site address; used in QR short links and email links. Baked in at build time. |
| `NEXT_PUBLIC_APP_URL` | Optional; overrides the base URL for links. |
| `JWT_SECRET` | Signs login cookies. Changing it signs everyone out. |
| `SCAN_IP_HASH_SECRET` | Key for hashing scanner IPs. Changing it makes returning visitors count as new. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API keys. |
| `RAZORPAY_PLAN_ID_INR_3M`, `_INR_6M`, `_INR_12M`, `_USD_3M`, `_USD_6M`, `_USD_12M` | The paid plans: one Razorpay plan per length and currency, priced for the whole period (GST included). 3M = monthly every 3, 6M = monthly every 6, 12M = yearly every 1. A plan is offered only when its ID is set and its period matches. |
| `RAZORPAY_WEBHOOK_SECRET` | Verifies Razorpay webhook calls. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile. The site key is baked in at build time; with the secret empty the check is skipped. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | Outgoing email. Empty = emails are printed to the log. |
| `ADMIN_NOTIFY_EMAIL` | Optional. Where new-subscriber and renewal notices go (comma-separated for several). Empty = the support address. |
| `CONTACT_NOTIFY_EMAIL` | Optional. Where contact-form messages are emailed (comma-separated for several). Empty = the support address. |
| `IMAP_HOST`, `IMAP_USER`, `IMAP_PASS` | Optional. The mailbox our contact replies are sent from (`EMAIL_FROM`), read over IMAP so customers' emailed answers appear in the admin area's conversations. Empty = not read. `IMAP_PORT` (default 993, TLS) and `IMAP_MAILBOX` (default `INBOX`) are optional. `INBOX_SYNC=off` stops the 2-minute reading. |
| `ADMIN_PATH` | Optional. The admin area's address, without slashes: lowercase letters, digits and hyphens, 6 to 64 characters, and not the name of a page of the site. Empty (or unusable) = an address made from `JWT_SECRET`. Either way, admins reach it from the Admin link in their account menu. Never put it in the code or the docs: the repository is public. |
| `INVOICE_SELLER_NAME`, `INVOICE_SELLER_ADDRESS`, `INVOICE_SELLER_GSTIN` | The business printed on GST invoices (address lines separated by `\|`). All three, with a valid GSTIN, are needed before any invoice is issued. |
| `INVOICE_SAC` | Optional. SAC code shown on invoices. |
| `INVOICE_LUT_ARN` | Optional. With a Letter of Undertaking, dollar payments are invoiced as exports without GST; without it they include IGST. |
| `TRIAL_REMINDERS` | Optional. `off` stops the free-trial reminder emails. They only ever run on a production server (`next start`), never in `npm run dev`. |
| `MONTHLY_SUMMARY` | Optional. `off` stops the summary emailed to the admin on the 1st of each month. Production server only, like the reminders. |
| `UPLOADS_DIR` | Where uploaded files are kept. Default: `uploads/` in the app folder (gitignored). On a server, use a folder outside the app. |
| `WORDPRESS_GRAPHQL_URL` | Optional. The blog's WordPress GraphQL address; the default is in `lib/blog/wordpress.js`. |

## Data model

`prisma/schema.prisma`:

| Model | Holds |
|---|---|
| `User` | Email, password hash, profile and billing details, `role`, plan dates, Razorpay IDs, password-reset token hash, `sessionVersion`, `emailVerifiedAt` and the current confirmation code (`emailCodeHash`, expiry, wrong tries, sent time), `pendingEmail` (a new address waiting for its code), `termsAcceptedAt`, `lastPlanEmailKey` (what the plan emails were last sent for), `subscriptionMonths` (3, 6 or 12: the paid plan's length), `subscriptionCancelledAt` and `cancellationReason` (set when the subscription is cancelled; cleared when a new subscription starts), the trial reminders sent (`trialEndingEmailAt`, `trialTomorrowEmailAt`, `trialEndedEmailAt`, `trialLastEmailAt`), `suspendedAt` and `suspendedReason` (set in the admin area), and for admins the admin-area code (`adminCodeHash`, expiry, wrong tries, sent time). `subscriptionPlan` is `BASIC` for every paid plan. |
| `QRCode` | `slug`, `type`, `targetUrl`, `linkType` (`DYNAMIC` / `STATIC`), `status` (`ACTIVE` / `PAUSED` / `DELETED`), `deactivatedReason` (`MANUAL` / `TRIAL_EXPIRED` / `SUBSCRIPTION_EXPIRED` / `SUSPENDED`), `pausedMessage`, `passwordHash` (bcrypt, only for protected codes), `scanCount`, colors, `meta`, folder. |
| `ScanEvent` | One logged scan: hashed IP, device, OS, browser, referrer, country, region, city. |
| `Folder` | A user's folder. |
| `ContactMessage` | Contact-form messages, with `handledAt` and `handledBy` once an admin marks them handled, and `lastActivityAt` (the message or its latest reply: the admin inbox's order). |
| `ContactReply` | The conversation after a contact message: our replies (`fromAdmin`, the admin's email, subject, the sent email's `emailMessageId` for threading) and the customer's answers, read from the mailbox (their email's `emailMessageId`, so each is added once). Deleted with the message. |
| `MailboxState` | How far `lib/inboxSync.js` has read a mailbox: the IMAP `uidValidity`, `lastUid`, when it was last checked and the last error. |
| `SentReport` | Reports already emailed, so each goes once: `monthly-summary:2026-12`. |
| `AdminAction` | The admin area's activity log: who (`adminId`, `adminEmail`), what (`action`, such as `user.suspend`), to what (`targetType`, `targetId`, and `targetLabel`, the email or number it had then), `details` (JSON). No links to other tables, so entries outlive what they were about. |
| `Invoice` | One GST invoice per Razorpay payment (`razorpayPaymentId` is unique): number, financial year and sequence, amounts in paise / cents (`total`, `taxableValue`, `cgst`, `sgst`, `igst`), `supplyType`, place of supply, service period, `seller` and `customer` as printed (JSON), `emailedAt`. Kept when the account is deleted (`userId` becomes empty). |
| `InvoiceCounter` | The last invoice number used in each financial year. |
| `DeletedAccountEmail` | A one-way fingerprint (HMAC) of the email of each deleted account, and when; nothing else about them. |
| `UploadedFile` | One file uploaded for a hosted page: random `id` (also its name on disk and its address), `kind` (`image`, `audio`, `pdf`), `mime` (from the file's own bytes), `size`, the original `name`, the owner. Pages refer to the id in `meta.content`. |

- **`QRCode.meta`** is a JSON string: data for the type (e.g. WiFi network name, Instagram username, WhatsApp number and message; for a hosted page, its cleaned `content`, including its photo as a data URL of at most 150 KB) plus `designConfig` (the design chosen in step 3, including the logo as an image data URL). Logos live in the database, not in files, which is why they're capped at 150 KB.
- **Deleting a QR code** also removes its uploaded files from the server, and sets `status = DELETED`: the short link shows "not found", the code leaves all lists and the trial count, and its scan history stays.
- **Deleting a folder** moves its codes to "no folder".
- **Secrets are left out of every query by default** (`omit` in `lib/prisma.js`): `QRCode.passwordHash`, and `User.password`, `resetToken`, `emailCodeHash` and `adminCodeHash`. Login asks for the password hash with `omit: { password: false }`; password and email changes `select` it. For `passwordHash`: code that checks a password asks for it with `omit: { passwordHash: false }`; API responses only ever say `hasPassword: true/false`.
- `scanCount` is what the dashboard list shows; the analytics pages count `ScanEvent` rows.
- IDs are CUIDs; date calculations use UTC.

## Accounts and sign-in

- **Session:** an httpOnly, SameSite=Lax cookie (Secure in production) holding a signed JWT with the user ID and `sessionVersion`, valid 7 days. `lib/auth.js`.
- **Every protected API route** starts with `getUserFromRequest(req)` and returns 401 without a user; dashboard pages call `accountRedirect(user)` in `getServerSideProps` (signed out → login, email not confirmed → `/auth/verify-email`). Queries on QR codes and folders always include the user's ID, so nobody can read or change someone else's data.
- **Signing out other devices:** changing or resetting the password increments `sessionVersion`, which invalidates every older cookie. The device that made the change gets a new cookie.
- **Passwords** are stored as bcrypt hashes; 8–128 characters.
- **Password reset:** the email link holds a one-time token that expires after an hour; only a hash of it is stored. The forgot-password form answers the same way whether or not the email has an account.
- **Sign-up** refuses addresses from temporary/disposable mail providers (`mailchecker`) and domains that can't receive email, and includes a hidden honeypot field for bots. The Terms of Service and Privacy Policy checkbox is required by the form and by `api/auth/register` (`acceptTerms: true`); the time is stored in `termsAcceptedAt`.
- **Email confirmation:** sign-up signs the person in and emails a 6-digit code (`lib/emailVerification.js`). Until it is entered on `/auth/verify-email`, the dashboard pages redirect there and creating codes, duplicating them and starting a subscription return 403 (`VERIFY_EMAIL_FIRST`). A code lasts 10 minutes and allows 5 wrong tries (each try is counted in one atomic database update, so parallel guesses can't beat it); a new code can be sent once a minute and 5 times an hour, and replaces the old one. Only an HMAC of the code is stored (keyed with `JWT_SECRET`) and it is left out of every query by default. Login tells unconfirmed accounts to go to the verification page. A password reset through the emailed link also confirms the address. Accounts created before this existed were marked confirmed by the migration.
- **Changing the email** (account page) needs the current password and passes the same email checks. It doesn't switch straight away: the address is kept in `pendingEmail` and a 6-digit code is sent to it; the sign-in email changes only once that code is entered (`api/account/email-change`: GET the pending change, POST the code, PUT to resend, DELETE to cancel), and the old address then gets a notice that it was changed. Saving the form again within a minute doesn't send another code. The code is tied to the new address, follows the same expiry, tries and resend rules as sign-up, and an address taken by another account in the meantime is refused.
- **Back where they were going:** a signed-out visit to a dashboard page goes to `/auth/login?next=<that page>`, and logging in returns there (`safeReturnPath` in `lib/site.js` allows only `/dashboard` addresses, so the link can't send anyone to another site). The trial reminder emails rely on this to land people on the billing page.
- **Bot checks:** Cloudflare Turnstile (Managed mode) on sign-up, login, forgot-password and contact. `components/auth/Turnstile.js` renders the widget; `lib/turnstile.js` verifies the token.
- **Rate limits** protect login, sign-up, email confirmation (checking and resending codes), password reset, password/email change, the contact form, scans and password guesses on protected QR codes. Each route sets its own limit with `isRateLimited`; limits are kept in memory, so they reset when the app restarts.
- **Admin:** users with `role = "admin"` can open the admin area (see [Admin area](#admin-area)), and their account is free (see [Plans and the free trial](#plans-and-the-free-trial)). Everyone else gets a "not found" page, so the admin area can't be discovered.
- **Suspended accounts** (set in the admin area): suspending bumps `sessionVersion`, so every session ends at once; `getUserFromRequest` treats a suspended account as signed out, and login answers "This account has been suspended" (only after the right password, so it doesn't reveal which addresses have accounts). Their codes are paused with `deactivatedReason = SUSPENDED`, and `getQrPauseReason` returns `SUSPENDED` for them whatever their plan, so scan pages, files, contact cards and protected codes all stop together. A Razorpay subscription keeps renewing unless it's cancelled too.

### Deleting an account

**Delete account** on `/dashboard/account` opens `components/dashboard/DeleteAccountModal.js`, in two steps: a warning with the real counts and what happens to the plan, then typing **CONFIRM** with the account's password. `POST api/account/delete` checks the same things on the server (`DELETE_ACCOUNT_WORD` in `lib/site.js`), so a stolen or unattended session can't do it, and five wrong tries lock it for 15 minutes. Afterwards the person sees `/auth/account-deleted`.

What it does, in this order:
1. **Stops the subscription** (`stopSubscriptionForDeletedAccount` in `lib/billing/cancelSubscription.js`), straight away rather than at the end of the cycle. If Razorpay can't confirm that, **nothing is deleted** and the person is told: an account must never go while it can still be charged. An id Razorpay doesn't know (old, or from test mode) can't charge, so it doesn't hold things up. A plan bought during the free days is refunded in full; otherwise the rest of the period isn't refunded, as in the refund policy, and the warning offers cancelling instead.
2. **Deletes everything in one transaction** (`deleteAccountData` in `lib/accountDeletion.js`), so it all goes or none of it does: QR codes, including ones deleted earlier, with their scans, folders, the person's contact messages (signed in or from the same address), and the account with its profile, billing details and file records.
3. **Removes their files from the disk**, used or not, and clears the sign-in cookie. Other sessions stop working because the account is gone. Printed codes then show "QR not found or removed"; static codes (Wi-Fi, Email, SMS, Phone call) hold their details themselves, so they keep working.
4. **Sends a confirmation** to the person, and a notice to the admin that only says who it was when a subscription was involved, because a payment may need following up.

What stays:
- **GST invoices**, which tax law requires. `Invoice.user` is `SetNull`, so they're no longer linked to an account, but they hold the customer's details as printed.
- **A one-way fingerprint of the email address** (`DeletedAccountEmail`), so deleting and signing up again doesn't give another free trial: the same address can register, but its trial has already ended.
- **Copies in the database backups**, until they're overwritten (about three months at most), and Razorpay's own payment records.

Admin accounts can't be deleted this way, so the owner can't lock themselves out of the admin pages. If a charge reaches Razorpay's webhook for an account that's gone (it was already on its way), the webhook tries to cancel the subscription again and emails the admin *REFUND NEEDED*. Update this list, and the privacy policy's "How long we keep it", when a new table holds personal data: add it to `deleteAccountData`.

## Plans and the free trial

| Status (`getUserSubscriptionStatus`) | Meaning |
|---|---|
| `TRIAL_ACTIVE` | New account: 7 days (`TRIAL_DAYS`), up to 2 QR codes (`TRIAL_QR_LIMIT`). Accounts keep the trial length they signed up with. |
| `TRIAL_EXPIRED` | Trial over without paying; codes are paused. |
| `SUBSCRIPTION_ACTIVE` | A paid plan (3, 6 or 12 months): unlimited codes. Also every admin account, with `adminPlan: true`. |
| `SUBSCRIPTION_EXPIRED` | Plan lapsed; codes are paused. |
| `NONE` | No plan. |

**Admin accounts are free.** An account with `role = "admin"` counts as active whatever its plan dates say: unlimited codes, the paid file space, nothing to pay and nothing that ends, so the owner can use and check everything on the live site. Billing shows **Admin plan** with the plans for reference, and checkout refuses. Codes that plan expiry paused come back the next time that account signs in or opens a page (`syncSubscriptionState`). The role is set directly in the database, never through the site. Admins aren't counted as subscribers, because the count uses the plan dates. Code that checks a plan for a user loaded with a `select` must include `role`: `PLAN_STATUS_FIELDS` does.

**The paid plans** (`lib/billing/terms.js`) differ only in length and price; every plan has every feature. The customer pays for the whole period upfront, and it renews for the same length until cancelled. Prices include GST and come from the Razorpay plans, so the site always shows what is charged. The site shows each plan per month (the amount divided by the months) and the saving against the 3-month plan.

**Choosing a plan during the free days.** A first-time subscriber who still has more than an hour of trial left pays at checkout, but the paid months start when the trial ends, so no free day is lost. `create-subscription` makes the Razorpay subscription with an *addon* for the full price (charged when the customer authorises it) and `start_at` set one plan length after the trial's end, so Razorpay's own first charge is the first renewal. The trial's end is kept in the subscription's `notes.periodStart`; activation sets `subscriptionStartedAt` to it (a future date) and `subscriptionEndsAt` to `start_at`. While `subscriptionStartedAt` is in the future, the plan counts as active (unlimited codes), the billing page shows *Paid months start*, and cancelling refunds the payment in full (see Cancelling below).

- Status is calculated from the plan dates every time.
- A plan ending is applied the next time the user signs in or opens the dashboard, or when one of their codes is scanned; their active codes are then paused with a plan reason.
- Paid codes keep working for 3 days after the paid-until date, so a late renewal doesn't take printed codes offline. A cancelled subscription gets no extra days: nothing is going to renew it, so its codes pause on the end date.
- Paying restores codes paused for plan reasons; codes the user paused or deleted stay as they are.
- **Trial reminders** (`lib/billing/trialReminders.js`), for people on a trial who haven't bought a plan, each sent once per trial: 2 days before the trial ends (48 to 24 hours before: *Subscribe Now: your QR-Genie free trial ends in 2 days*), 24 hours before (*Subscribe Now: your QR-Genie free trial ends tomorrow*; a trial that starts with less than 2 days left gets only this one), as soon as it has ended (the first hourly run after), and 3 days after, the final one (both *Subscribe Now to switch your QR codes back on*). The subjects lead with the button's words, *Subscribe Now*, so it's clear payment is the next step. Each has a coloured status badge (indigo 2 days before, amber the day before, rose once codes are paused), the codes, scans and end date at stake in a row of figures, a short ticked list (what every plan includes, or after the end that nothing is lost), a full-width **Subscribe Now** button that opens the billing page, a payment and cancellation note under it, and a line inviting a reply (the From address is the support mailbox); the helpers are `emailBadge`, `emailStats`, `emailChecklist` and `emailCta` in `lib/email.js` (signed-out people log in first and come straight back to it). The job runs a minute after the server starts and then every hour (`instrumentation.js`, production only); the later two only go within a few days of their date, so a server that was down doesn't send them late, and old trials never get any. Admins, suspended accounts and unconfirmed addresses get none. `User.trialEndingEmailAt`, `trialTomorrowEmailAt`, `trialEndedEmailAt` and `trialLastEmailAt` record what was sent; a new trial given in the admin area clears them.
- The trial length is `TRIAL_DAYS` in `lib/billing/subscription.js`; pages, landing text, terms and the refund policy all use it. The share image `public/og-image.png` also says "Free for 7 days" and must be redrawn if it changes. The code limit (2) is written into the site copy in several places: search for it when changing it.

## QR codes

**Open types (20):** Website, List of links, WiFi, WhatsApp, Instagram, Social media, Facebook, Email, SMS, Phone call, Location, Business, Contact card (vCard), Coupon, App download, Menu, Video, Images, MP3, PDF, in five groups on the create page (Links and pages, Social and chat, Calls messages and places, Business, Media) (`released` in `lib/qr/qrTypes.js`; the API refuses the rest). The others in that list (images, MP3) are shown as coming soon; they need file storage outside the database first (see "Releasing another type"). PDF and vCard codes were removed in October 2026 and will be rebuilt from scratch.

**Three kinds of type** (`kind` in `lib/qr/qrTypes.js`):
- **redirect** (Website, WhatsApp, Instagram, Facebook, Location): the short link forwards to an address made from the content, saved in `targetUrl`.
- **page** (List of links, Social media, Business, Contact card, Coupon, App download, Menu, Video, Images, MP3, PDF): QR-Genie hosts a mobile page built from the content. The cleaned content is saved in `meta.content` and `targetUrl` is the code's own short link. Always dynamic, never password protected. The page component (`components/qr/landing/`) is used both at `/r/<slug>` and as the create page's preview, so the preview is exactly what scanners see. The scan page cleans the content again before showing it. Pages can be edited after printing (create page with `?edit=<id>`); the list API sends only the page's title and summary (`meta.page`), not its photo.
- **static** (WiFi, Email, SMS, Phone call): the content is printed into the code, so the camera acts on it straight away, even offline. Not tracked, can't be edited; the create page explains this instead of offering Dynamic/Static. The short link of a static Email, SMS or Phone code shows "not found" (it has no page).

**Contact card (`vcard`):** first and/or last name (one is required), photo, job title, company, a short note, a mobile and a work phone, email, website, address (at least a phone, email or website), up to 10 social profiles and a theme. The page has one-tap Call, Email, Website and Directions (Google Maps search) buttons, **Save contact** (`api/r/[slug]/vcard`), the details and the profiles.

**Business:** business name (`businessName`; required), logo, about (500), phone, email, website, address (at least one of them), opening hours (free text per day; empty days are hidden), up to 10 social profiles and a theme. Same actions as a contact card, plus opening hours; **Save contact** saves the business as an organisation.

**Coupon:** the offer (required, 80), details (300), a code (40) with a **Copy** button, an optional last day (`validUntil`, YYYY-MM-DD), optional logo and business name, an optional button (link and text, "Use the offer" by default) and terms (500, folded away under *Terms and conditions*). After the last day (`offerEnded`: once that day is over everywhere, i.e. its end in UTC plus 14 hours) the page says *This offer ended on …* and hides the button; the code still opens. Dates are shown in English with a fixed time zone so the server and the phone render the same text.

**App download (`apps`):** app name (required), icon, description, an App Store link (apps.apple.com or itunes.apple.com) and/or a Google Play link (play.google.com) and an optional website. On a scan, iPhones and iPads go straight to the App Store and Android phones to Google Play (`redirect` in its rules, applied by the scan page through `contentRedirect`); other devices, or a phone whose store isn't set, see the page with both store buttons. Every visit is counted, redirected or not.

**Menu:** a name (`venueName`; required), logo, description (300), up to 20 sections of dishes (200 dishes in all; each a name (80), a price as text (20) and a description (200); blank rows and empty sections are left out) and notes (300, e.g. allergens). The page has shortcuts to the named sections and shows the dishes on white cards so they read well in every theme. The restaurant landing page offers it (and a Website code for a menu that's already online).

**Video:** a YouTube or Vimeo link (`parseVideoUrl` accepts watch, youtu.be, shorts, embed and live links, and Vimeo links with a private hash; it's saved as `{ provider, videoId, hash, url }`), a title, a description and an optional button. Until the visitor taps play the page shows only a play card, so nothing is requested from YouTube or Vimeo; the tap loads the player from `www.youtube-nocookie.com` or `player.vimeo.com` (`videoEmbedUrl`, both in the CSP's frame-src) with autoplay. The privacy policy says so.

**Images:** up to 8 photos (JPG, PNG or WebP; at least one) that add up to 5 MB at most, a title (100), a description (500), an optional button and a colour theme. A photo can be picked at up to 50 MB: anything over 640 KB (its share of the 5 MB) or 1600 px is made smaller in the browser before uploading, in steps until it fits (`shrinkPhoto`), so any 8 photos fit together. That also drops camera details such as GPS position. Browsers that can't write WebP, such as Safari, get a JPEG instead, with see-through parts turned white. The total counts the stored sizes, and the form shows it ("3 of 8 photos · 1.2 MB of 5 MB"). The page shows the first photo large and the rest in two columns; tapping one opens a full-screen viewer to swipe through (arrows and Escape on a computer).

**MP3:** one MP3 of up to 5 MB, a title (100; the file's name when empty), an artist (80), a cover picture (150 KB, kept in the content like other page photos), a description (500), an optional download button (`allowDownload`, off by default), an optional button and a colour theme. The player is our own on top of an `<audio>` element.

**PDF:** one PDF of up to 5 MB, a title (100; the file's name when empty), a cover picture (150 KB), a description (500), an optional button and a colour theme. The page has **Open the PDF** and **Save to my phone** rather than showing it inside the page, because phones open PDFs far better in their own viewer.

**Video files aren't uploaded:** the Video type plays YouTube and Vimeo links.

**Uploaded files** (Images, MP3, PDF):
- The form uploads each file straight away (`POST api/files?kind=…&name=…`, the raw file as the body, because `proxy.js` refuses form uploads) and keeps `{ id, name, size }` in the content. Creating or saving the code then checks every id belongs to the account and is the right kind (`checkContentFiles`) and takes the name and size from the database.
- The real type comes from the file's first bytes (`sniffFile`), not its name or what the browser says. SVG isn't accepted because it can carry scripts.
- `GET api/files/<id>` serves a file to anyone with its address (the id is random, and the page it's on is public): with `nosniff`, the type from `mime`, a policy that allows nothing (except PDFs, whose viewers don't load under one), `noindex`, ranges for audio seeking and `?download=1` to save it. It stops when the owner's plan ends. Requests aren't counted as scans.
- **Limits:** the server stores files of up to 5 MB (a photo can be picked larger, because it's made smaller first), 8 photos and 5 MB in total on an Images page, and 50 MB of space on the free trial or 500 MB on a paid plan (`storageLimitFor`), so one account can't fill the disk. **Compare all plans** on the pricing page shows these two numbers from the same constants in `fileRules.js`, because the plans promise unlimited codes and customers should know file space is limited. Uploads need a verified email and an active plan.
- **Removing files:** deleting a code, or taking a file off its page, removes the file from the server straight away (row and bytes, `removeUnusedFiles`), unless a duplicated code still uses it; it goes with the last code using it. Files that were uploaded but never saved on a page, because a form was abandoned, are removed after a day, the next time that account uploads, edits or deletes. Deleting the account removes everything at once.

<a id="live-preview"></a>**Live preview:** hosted pages use the same components in the preview as on the scan page. While a type is being chosen or its form filled in, `previewContent` (`lib/qr/previewSamples.js`) puts example content in every empty field, so people see the whole layout, including optional parts such as a button, and a dummy video until a link is added. It lists those fields in `__sample`; `Part` (`LandingShell.js`) fades a part while all its fields are still examples, and its `data-field` lets the phone scroll to the part being edited. On the design step, after creating and when editing, only real content is shown. Examples never reach the server: it only gets the form. **A new page type** needs an entry in `SAMPLES` and its parts wrapped in `Part`.

**Email, SMS, Phone call, Location** (`lib/qr/qrActions.js`): Email holds `mailto:address?subject=…&body=…` (encoded); SMS holds `SMSTO:+number:message`; Phone holds `tel:+number` (digits and a leading + only). Location forwards to `https://www.google.com/maps/search/?api=1&query=<address>` and, like Website, can be made static instead. Their `meta` (address, number) is what the dashboard list shows.

Field ids `name` and `folder` are reserved in the form: DynamicForm always stores them at the top level (the code's private name and folder), so a page's own name field needs another id (`businessName`, `title`).

**Social media:** a name (required, 80), photo, description (300), up to 20 profiles and a colour theme. Each profile is a platform from `lib/qr/socialPlatforms.js` plus a username, a WhatsApp number or a link; it's saved as `{ platform, handle, url }` and shown with the platform's icon. `contentToForm` turns saved profiles back into what the edit form shows.

**Facebook:** a page name (`cafearoma`, becomes `https://www.facebook.com/cafearoma`) or a link, which must be on facebook.com, fb.com, fb.me or fb.watch.

**List of links:** a title (required, 80 characters), an optional photo or logo (shrunk in the browser to 150 KB), a description (300), up to 20 buttons (title of 60 characters + an http(s) address; blank rows are left out) and one of eight colour themes. Links open in the same tab with `rel="noopener noreferrer nofollow"`.

**Dynamic vs static**
- **Dynamic** (default): the code holds the short link `/r/<slug>`. The destination can be changed any time, scans are counted, and the code can be paused.
- **Static:** the code holds the destination itself (a URL or, for WiFi, the network details). Nothing is tracked and it can't be edited or paused.
- **WiFi codes are always static**, because a phone's camera can only join a network from the `WIFI:` text inside the code itself, not from a web page. The API enforces this whatever the form sends.

**Password protection** (dynamic codes except WiFi; offered on the Website form):
- The password (4–64 characters) is stored only as a bcrypt hash.
- Scanning a protected code shows a password page instead of redirecting. The browser sends the password to `api/r/[slug]/unlock`, which returns the destination only when it's right; the destination never appears in the page itself.
- Wrong guesses are rate-limited per visitor and per code.
- A static code can't be protected (there's no page in between), so the form switches to Dynamic when the password is turned on.
- The owner can add, change or remove the password on the code's details page; duplicating a code copies its password.

**Creating** (`api/create-dynamic.js`): checks the plan and trial limit, then validates the input for the type (URLs must be http(s), colors must be hex, Instagram usernames and WhatsApp numbers must be valid, hosted pages go through `normalizeContent`, names have length limits, a logo and a page photo may each be at most 150 KB and the whole request 600 KB), then saves the code with a random 6-character slug. The create page sends only the chosen type's page content.

**The form system:** each type's fields are defined in `lib/qr/qrSchemas.js` and drawn by `components/qr/fields/DynamicForm.js` with the field components in `components/qr/fields/FieldComponents.js` (text, url, email, tel, password, textarea, select, folder, toggle (shown as a switch), color, file, repeater, icon selector; fields can depend on a toggle) and, for hosted pages, `components/qr/fields/PageFields.js` (image, linkList, profileList, hours, menuSections, theme; text fields also accept `type: "date"`). DynamicForm passes each change to the create page as a function of the latest form data, so fields filled at once (browser autofill) don't overwrite each other. Every type except Website keeps its fields under its own name in the form data (`formData.links.title`).

**Releasing another type:**
1. Set `released: true` (and `isNew: true` for the *New* badge) in `lib/qr/qrTypes.js`; its icon and colours are in `components/qr/qrTypeVisuals.js`.
2. Write its fields in `lib/qr/qrSchemas.js`.
3. A hosted page: add its rules to `RULES` in `lib/qr/qrContent.js` and its page to `components/qr/landing/` (registered in `QrLanding.js`); the API, scan page, preview and editing then work without further changes. A redirect type: add its validation to `api/create-dynamic.js` and its preview to `MobilePreview` in `pages/dashboard/create-qr.js`.
4. If the type uploads files (PDFs, videos, audio), store them outside the database (e.g. object storage) first; the forms only keep images, and those are capped at 150 KB.
5. If it needs its own landing page or file, make sure it escapes everything it shows (React does this for text; anything built by hand, such as a downloadable file, must strip line breaks and markup), and that a password-protected code can't be opened there directly, bypassing `/r/<slug>`.
6. It appears on `/qr-code-types` by itself; add a one-line description and "Great for" to `BLURBS` in `pages/qr-code-types.js`. Give it its own page when it's worth one (see "A new QR type or industry page" under Coding conventions). It also appears on the home page by itself; when it gets its own page, add it to `TYPE_PAGES` (`components/landing/typePages.js`) so its card links there. Copy that lists the types (pricing, dashboard) uses `releasedTypeNames()` and updates itself.

**Downloads** are made in the browser (`lib/qr/qrDownload.js`, and the create page's own export) using the address of the page you're on, so download codes from the live site, not from localhost. On the create page, downloading is only offered after the code is created, so the file always holds the real short link (for dynamic codes) or the final content (for static ones).

## Scanning and analytics

`pages/r/[slug].js` handles every scan:

| Code | Visitor sees | Scan logged |
|---|---|---|
| Doesn't exist or deleted | "QR not found or removed" | No |
| Paused, or the owner's plan has ended | "QR code paused" (or the owner's custom message) | No |
| Password protected | Password page; the right password sends the visitor on | Yes (once, on the password page) |
| Active dynamic WiFi code (made before WiFi became static-only) | Network name and password with a copy button and joining steps | Yes |
| Static Email, SMS or Phone call (short link opened by hand) | "QR not found or removed" | Yes |
| App download, from an iPhone or Android phone | Redirect to that phone's store | Yes |
| Hosted page (List of links, Social media, Business, Contact card, Coupon, App download, Menu, Video, Images, MP3, PDF) | The page, from its saved content | Yes |
| Any other active code | Redirect to the destination | Yes |

- A logged scan adds a `ScanEvent` and increases `scanCount`.
- **Unique scans** are counted from a hash of the IP address and browser; raw IPs are never stored.
- **Country and city** come from the bundled `geoip-lite` database (refreshed when the package is updated). Local and private IPs have no location, so scans from localhost show "Unknown".
- Analytics endpoints: `api/analytics/overview` for the Analytics page (`days` up to 365, optional `qrId`, and `tz` — the browser's time-zone offset — so days and hours are counted in the viewer's local time) and `api/qrs/[id]/analytics` for a code's details page. Both only read scans of the signed-in user's own codes.

## Payments (Razorpay)

1. `/dashboard/billing` loads the prices from `api/billing/plans` (every plan by currency and length, the visitor's currency, and the subscriber's current plan). Prices come from the Razorpay plans. **The currency is set by location, not chosen:** visitors connecting from India pay in INR, everyone else in USD (by IP, so a foreign VPN means USD). The landing, pricing and billing pages show only that currency; subscribers also see the currency they already pay in.
2. **Billing details.** Every payment gets a GST invoice, so a plan can only be bought once the account's billing details are complete (`billingComplete` in `lib/billing/billingDetails.js`: name, address, city and country, plus the state and a 6-digit PIN code in India). The billing page asks for them first; `create-subscription` checks again and answers 400 `{ needsBilling: true }` if they're missing. Sign-up stays short: name, email and password.
3. **Subscribe** on a plan card calls `api/checkout/razorpay/create-subscription` with the currency and the length (`term`: `3m`, `6m` or `12m`). The server works out the currency again; if the page showed a different one (say a VPN was switched on after loading), it answers 409 and the page reloads the prices, so nobody is charged an amount they weren't shown. The subscription renews for up to 5 years (`total_count`). During the free days it's made with an addon and a later `start_at` (see [Plans](#plans-and-the-free-trial)). Then Razorpay Checkout opens.
4. After payment the browser calls `api/checkout/razorpay/verify`, which checks the payment signature and activates the plan until Razorpay's current period end (or `start_at` for a plan bought during the free days).
5. `api/webhooks/razorpay` receives `subscription.activated` and `subscription.charged` (renewals) and also covers the case where the browser never called verify. `subscription.authenticated` is used only for plans bought during the free days (the upfront payment is taken then, and Razorpay only "activates" them when the paid months start). A payment is never applied twice. `subscription.cancelled` marks the customer's current subscription as cancelled when that happens outside the billing page (Razorpay dashboard, failed payments).
6. Both paths then send the plan emails (see [Email](#email)) in the background, so checkout never waits for them.
7. Both paths also issue the **GST invoice** for the payment in the background (`lib/invoices/invoices.js`), for the first payment and every renewal.

**GST invoices.** Prices include 18% GST, so the tax is worked out backwards from the amount paid: ₹12,000 = ₹10,169.49 taxable value + ₹1,830.51 GST. The service period is the plan's period (for a plan bought during the free days, from the end of the trial). Which GST applies:
- **Paid in INR** (customers in India): CGST 9% + SGST 9% when the customer is in the seller's state, IGST 18% when they're in another one. The customer's state comes from their GSTIN (if they entered a valid one as the tax ID on the account page), otherwise from the state in their billing or general details; if it's unknown, the seller's state is used.
- **Paid in USD** (customers outside India): an export. With `INVOICE_LUT_ARN` set it carries no GST ("export under LUT"); without it, IGST 18% is included.

Invoices are numbered `QG/<financial year>/<sequence>` (e.g. `QG/2026-27/0001`), restarting each April in India time. The number is taken in the same database transaction that saves the invoice, so the series has no gaps or repeats, and `razorpayPaymentId` is unique, so each payment gets one invoice however often checkout and the webhooks report it. Seller and customer details are copied into the invoice when it's issued, so an invoice never changes later. Nothing is issued until the `INVOICE_SELLER_*` settings are complete; a warning is logged instead and the plan still activates. Refunds don't create credit notes yet.

**Razorpay dashboard setup:** six plans, one per length and currency, each priced for the whole period with GST included: billing frequency monthly every 3 months (`RAZORPAY_PLAN_ID_INR_3M` / `_USD_3M`), monthly every 6 months (`_6M`) and yearly every 1 year (`_12M`). To change a price, create a new plan and swap the ID. A webhook to `<site>/api/webhooks/razorpay` for `subscription.authenticated`, `subscription.activated`, `subscription.charged` and `subscription.cancelled`, with its secret in `RAZORPAY_WEBHOOK_SECRET`. USD needs Razorpay's international payments to be enabled.

**Payment methods** for subscriptions are whatever the Razorpay account allows for recurring payments: in India, Visa, Mastercard and RuPay cards, UPI AutoPay and net banking (e-mandate); international Visa and Mastercard cards for USD. Wallets, Amex, Google Pay and Apple Pay can't pay renewals. The logos on the pricing and billing pages (`PaymentMethods` in `components/landing/PricingCards.js`) must match the account: update them if methods are switched on or off. Card and UPI renewals above ₹15,000 need the customer's approval each time under RBI e-mandate rules (Razorpay handles the notice), so net banking suits the 6 and 12-month plans best.

**Cancelling** is self-service: **Cancel subscription** on the billing page's plan card calls `api/billing/cancel` (`lib/billing/cancelSubscription.js`).
- **During the free days** (a plan bought during the trial whose paid months haven't started): the Razorpay subscription is cancelled straight away, the account goes back to its trial (ending on the original date), and the upfront payment is refunded in full automatically (`payments.refund`, once, after the cancellation is recorded). The customer gets *Your QR-Genie plan is cancelled and refunded*; the admin notice includes the refund and the invoice number, because a refund after a GST invoice needs a credit note (not automated yet). If Razorpay refuses the refund, the admin subject starts with *REFUND NEEDED*.
- **Otherwise** Razorpay cancels the subscription at the end of the current billing cycle, so the customer keeps the period they paid for, is never charged again and gets no refund for the rest of it. A subscription with no cycle running (not charged yet, or retrying a failed payment) is cancelled straight away, because Razorpay refuses an end-of-cycle cancel then.
- `User.subscriptionCancelledAt` is set (with the optional reason in `cancellationReason`); the plan runs to `subscriptionEndsAt`, then ends without the renewal grace days. The billing card and the sidebar show *Ends on* instead of *Renews on*.
- The customer gets a confirmation email and the admin a notice with the reason. Asking again is harmless: it returns the same answer and sends nothing.
- There's no "undo" (Razorpay can't revive a cancelled subscription). The customer can subscribe again once the period ends; until then `create-subscription` explains that, because a new subscription would charge for days already paid. A new subscription clears the cancellation.
- There are no refunds for the rest of a period that has started (see the refund policy); payments charged by mistake are refunded on request through the contact form. Customers who can't sign in can still ask through the contact form and be cancelled from the Razorpay dashboard; the webhook then records it.
- To switch to a longer or shorter plan, the customer cancels and chooses the new plan when the current one ends.

## Email

`lib/email.js` sends these emails over SMTP (AWS SES):
- **Password reset** links to the user.
- **Email confirmation code** after sign-up, to the new address when changing the email, or when a new code is requested; after a change, a **notice to the old address**.
- **Contact-form messages** to `CONTACT_NOTIFY_EMAIL`, or the support address (`SUPPORT_EMAIL` in `lib/site.js`) when it's empty, with Reply-To set to the sender. Every message is also saved in `ContactMessage` first.
- **Our replies to contact messages** (`sendContactReplyEmail`), written in the admin area: a plain personal email (just the text, no site layout or links) from `EMAIL_FROM`, threaded under the previous reply (Message-ID / In-Reply-To), with their message quoted below if wanted (*On 7 December 2026, Alice wrote:*). Their answer goes to that mailbox, and `lib/inboxSync.js` brings it into the conversation.
- **Trial reactivated** (`sendTrialReactivatedEmail`), when an admin gives someone a new free trial: how many days, until when, that their codes work again, and *Subscribe Now* to keep them working after.
- **Free-trial reminders** to people who haven't bought a plan: 2 days before the trial ends, 24 hours before, as soon as it has ended, and 3 days after (see [Plans and the free trial](#plans-and-the-free-trial)).
- **New sign-up** to the admin (`ADMIN_NOTIFY_EMAIL`, else the support address) when someone creates an account (`sendNewUserAdminEmail`, from `api/auth/register`): name, email, time (India), country from their IP, the free trial given (none when the address had an account before), and the number of users. Sent in the background; a failure never affects the sign-up.
- **Monthly summary** to the admin on the 1st, from 9:00 India time (`sendMonthlySummaryEmail`, from `lib/admin/monthlySummary.js`): how many joined last month and what became of them (the users page's *Last month* figures), the month next to the one before (new users, payments, revenue before refunds, cancellations, trials that ended without a plan, QR codes made, scans, contact messages), up to 15 of the new users by name, and the totals today. The job checks every hour on a production server and claims the month in `SentReport` first, so it goes once; a failed send is tried again the next hour, and a server that was down on the 1st sends it up to the 7th. `MONTHLY_SUMMARY=off` stops it.
- **First QR code** to the admin when someone makes their first code ever (`sendFirstQrAdminEmail`, from `api/create-dynamic`; deleted codes count, so it goes once; not for admins): the code's name, type, short link, where it points (not for Wi-Fi, whose content holds the password) and their plan.
- **Plan emails** (`lib/billing/subscriptionEmails.js`), when someone subscribes or a renewal payment goes through:
  - to the customer: *Your QR-Genie 12-month plan is active* (or 3- / 6-month: plan, price, amount paid, payment method, the date the paid months start when bought during the free days, start and next renewal dates, payment and subscription IDs, what's included, links to the dashboard, billing, cancelling and the refund policy; replies go to support), or *Payment received: your plan is renewed* for later payments;
  - to the admin (`ADMIN_NOTIFY_EMAIL`, else the support address): *New subscriber* (customer name, email, company, phone, country, sign-up date, plan before, payment details, how it was confirmed, the number of paying subscribers, links to the payment and subscription in the Razorpay dashboard; replies go to the customer), or a *Renewal* notice.

  Checkout and the Razorpay webhooks report the same events in any order, so each plan email is sent once: a new subscription is claimed by its subscription ID (whichever call switches the plan on first, which still knows the plan before and the paused codes it restored; if that call has no payment, the payment is looked up from Razorpay), a renewal by its payment ID, in `User.lastPlanEmailKey`. A mail failure is logged and never undoes the plan.
- **GST invoice** to the customer after every payment (`sendInvoiceEmail` from `lib/invoices/invoices.js`): amount paid, invoice number, service period, payment method, the price breakdown (taxable value, CGST/SGST or IGST, total), a link to the billing page, and the invoice PDF attached (`lib/invoices/invoicePdf.js`, about 30 KB). See [GST invoices](#payments-razorpay). The email is claimed in `Invoice.emailedAt` before sending; if SMTP fails three times (over about two minutes) the claim is released, so the next checkout or webhook call for that payment sends it.
- **Cancellation** (`lib/billing/cancelSubscription.js`), when a customer cancels on the billing page: to the customer, *Your QR-Genie subscription is cancelled* (the date the plan stays active until, that QR codes pause after it and nothing is deleted, links to billing and the refund policy), or *Your QR-Genie plan is cancelled and refunded* during the free days; to the admin, *Cancelled* with the customer, end date, reason given, any refund (with the GST invoice that needs a credit note) and a link to the subscription in Razorpay (replies go to the customer).

- **Account deleted** (`lib/email.js`): a confirmation to the person; a notice to the admin, naming the customer only when a subscription was involved, with *REFUND NEEDED* in the subject if an automatic refund failed; and *REFUND NEEDED - payment for a deleted account* if a charge arrives after the account has gone.

Without SMTP settings all of them are printed to the log. The SMTP connection is created once, so restart the app after changing SMTP settings. Check delivery with `npm run email:test -- you@example.com`.

## Admin area

Where the site's owner manages everything: `pages/[adminPath]/[[...section]].js`, drawn by `components/admin/` in the dashboard's shell (`DashboardLayout` with a `navigation` of its own, so no plan card or New QR code button), with the server side in `lib/admin/`.

**Getting in: three checks, all on the server**

1. **The admin role.** Anyone else gets the normal "not found" page for every admin address and API. The admin pages sit on a top-level dynamic route, so any unknown top-level address goes through the same check and gets the same "not found": nothing shows which address is the admin one.
2. **The address.** `ADMIN_PATH`, or without it an address made from `JWT_SECRET` (`adminPath()` in `lib/admin/access.js`). It's never in the code, the docs, `robots.txt` or the sitemap, and the unlock email doesn't mention it. `/api/auth/me` tells admins (only) where it is, for the Admin link in the account menu.
3. **An emailed code.** The first visit in a browser shows the unlock screen; it emails a 6-digit code (`lib/admin/unlock.js`, 10 minutes, 5 wrong tries, a new one after 60 seconds) and entering it sets the `qrgenie_admin` cookie (HttpOnly, SameSite=Strict) for 12 hours. The cookie is tied to the admin's `sessionVersion`, so changing the password locks it, and logging out clears it. **Lock** in the top bar locks it at once. This needs working email: with `SMTP_*` empty on a local machine the code is printed in the terminal.

Every admin API is wrapped in `adminApi` (`lib/admin/access.js`): role check, method check, the lock, `Cache-Control: no-store`, and errors as `{ error }`. Changes go through the cross-site guard in `proxy.js` like every other API, and have their own rate limits.

**What's there**

| Section | What it does |
|---|---|
| Overview | Users (new this week and month), paying, on trial, open messages, revenue this month and all time (₹ and $), QR codes, scans; newest sign-ups, latest payments, recent admin actions. |
| Users | Search (email, name, company), filters (trial, paying, cancelled, plan ended, has or has no QR codes, email not confirmed, suspended, admins) and when they joined: today, yesterday, last 7 or 30 days, this or last month, or any dates from a calendar (`components/admin/DateRange.js`: click the first day, then the last; arrow keys and Page Up / Down work too). Above the list, who joined in that period (`usersSummary`): how many, next to the period before (for a month, the same days of the month before); how many have QR codes, are on a trial or pay now, each opening the list filtered to them; and the sign-ups per day, week or month, where a bar opens its days. Days are India days (`lib/admin/period.js`). Deleted accounts are gone from the database, so past periods don't count them. A user's page: account, plan, profile and billing, codes, payments, messages and their admin history. |
| QR codes | Every user's codes: search (name, short link, destination, owner's email), status and type filters; pause, resume, delete. A code's badge says why scans show a paused page, including codes the database still calls active because their owner hasn't signed in since the plan ended (`offReason`). Resuming a code whose owner's plan has ended is refused: reactivate the trial or change the plan instead. |
| Payments | Revenue totals and every invoice (search by number, payment ID or customer); an invoice opens with its payment as Razorpay has it now (refunded so far, each refund), the PDF, and **Refund**. |
| Messages | Contact-form messages as conversations, the latest activity first: open, handled or all. **Reply** writes and sends the email from the page (`lib/admin/messages.js`): subject and greeting filled in, their message quoted, marked handled after sending (both can be unticked). Nothing is saved if the email can't be sent. The reply is a plain personal email from `EMAIL_FROM`. **Their answers**: when they press Reply, it lands in that mailbox as normal, and the site reads the mailbox every 2 minutes (`lib/inboxSync.js`, **Check now** to read it at once): an email that answers one of our replies (its In-Reply-To / References) and comes from that customer joins the thread without the quoted history, marked *New reply*, and reopens the message. Other emails are left alone. The page shows when the mailbox was last read, and why if it couldn't be. Mark handled, reopen, delete. The menu shows how many are open. |
| Activity log | Every change made in the admin area, who made it and when (`AdminAction`). Unlocking is logged too. |

**What an admin can do to an account** (`lib/admin/users.js`), each reusing the code customers' own actions go through:

- **Edit profile and billing details.** A new email address passes the sign-up checks, must be free, and becomes unconfirmed: they confirm it with a code at their next sign-in.
- **Change plan:** a paid plan until a date (free months, or a payment made another way; nothing is charged), a free trial until a date, or end access now. Their codes follow straight away (`pauseActiveQrCodes` / `restorePlanPausedQrCodes`). An account with a running Razorpay subscription can't be put on a trial or ended until the subscription is cancelled, and a later end date it's given is reset by its next renewal.
- **Reactivate trial** (for someone whose trial or plan has ended, not while a paid plan runs or while suspended): a new free trial starting today, `TRIAL_DAYS` by default (1 to 30). The codes the plan ending paused come back on at once (codes they paused themselves stay paused), the trial reminders start again, and unless unticked they get *Your QR-Genie free trial is active again* with a link to their dashboard. The user page offers it in the Plan card and, when codes are off because the trial ended, above their codes.
- **Cancel the subscription:** `cancelSubscriptionForUser`, as on the billing page (including the full refund during the free days), and the customer gets the usual email.
- **Mark the email confirmed, sign out everywhere** (bumps `sessionVersion`), **send a password reset link.**
- **Suspend / lift** (see [Accounts and sign-in](#accounts-and-sign-in)). Lifting brings back the codes the suspension paused, unless their plan has ended meanwhile.
- **Delete the account:** `closeAccount`, exactly as when they delete it themselves, after typing their email to confirm.
- Admin accounts can't be suspended, deleted or given a plan here, and an admin can't sign themselves out or change their own plan from the admin area.

**Refunds** go through Razorpay (`lib/admin/payments.js`): in full or in part, never more than what's still refundable (checked with Razorpay first), always with a reason, which is kept in the refund's notes and the activity log. A refund doesn't change the plan; cancel it separately if it should stop. No credit note is issued yet (see [Not built yet](#not-built-yet)).

## Blog (WordPress)

Articles are written in a separate WordPress site and shown at `/blog` on qr-genie.co. The WordPress site needs the **WPGraphQL** plugin. With the **WPGraphQL Yoast SEO Addon** plugin as well, each post's Yoast title, description and social image are used. The WordPress site's own pages must stay hidden from search engines (Settings → Reading → *Discourage search engines*), so search engines index each article once, at qr-genie.co. That setting makes Yoast call every post "noindex", so the blog ignores Yoast's noindex: every published post is shown and listed in the sitemap.

**Writing a post in WordPress:**
- **Title** and **content**: the content's headings become the **On this page** list. Use Heading 2 for sections and Heading 3 inside them; a Heading 1 is shown as a Heading 2, because the page title is the only h1.
- **Featured image**: the card picture and the large picture at the top of the article. Wide images (16:9 or 16:10) look best. Without one, a soft placeholder is shown.
- **Excerpt**: the card text, and the introduction under the article's title. Without one, WordPress uses the article's opening words; they're then not repeated as an introduction.
- **Categories**: the topics. *Uncategorized* is never shown.
- **Tags** are shown at the end of the article.
- **Author**: the user's public display name (Users → Profile → *Display name publicly as*), or their first and last name while the display name is still the login. The team account ("QR Genie Team", or no name at all) shows as *QR-Genie Team* with the QR-Genie mark; anyone else shows with their initials.
- **Yoast** (with the add-on): SEO title (its ending "- <site name>" is replaced with "| QR-Genie"), meta description (the excerpt otherwise) and social image (the featured image otherwise).
- Drafts, scheduled and private posts don't appear; publishing is what puts a post on the site. To take a post off the blog, switch it back to draft or private.

**How it's built.** Every blog page uses `getStaticProps` with `revalidate` (incremental static regeneration). `/blog` is built during the deploy; every other list page and each article is built the first time someone opens it. Pages are then served from that stored copy and refreshed from WordPress in the background at most every 5 minutes (`BLOG_REVALIDATE_SECONDS`): a new, edited or deleted post shows within about 5 minutes of the next visit.

**Pages of the list.** WPGraphQL has no page numbers or total count, so a list page first reads a small index of every published post (id and topics, 100 per request), works out the pages and topic counts from it, then reads the full cards (text for the reading time, picture, author) of its own 12 posts only. A blog with hundreds of articles stays quick, and every page is in the HTML for search engines.

If WordPress can't be reached:
- During a refresh, the last good copy stays up.
- During a deploy's build, the build still succeeds: `/blog` starts empty and tries again a minute later.
- For an article never opened before, there's no copy yet, so it shows an error until WordPress answers.

`/sitemap.xml` reads the article list from WordPress on each request and leaves the articles out if it can't.

**What's kept from a post's HTML** (`cleanPostHtml` in `lib/blog/postHtml.js`):
- Text, headings, lists, quotes, tables, images, figures and code.
- The WordPress block classes the blog styles (`.blog-content` in `styles/globals.css`): images and galleries, alignment, pullquotes, buttons, columns, embeds, separators.
- Video embeds from YouTube (moved to `youtube-nocookie.com`) and Vimeo only, the two players the Content Security Policy allows.

Scripts, inline styles, forms, other iframes and links that aren't web, email or phone links are removed. Links between posts on the WordPress site point to `/blog/<slug>` instead (a category link to `/blog/category/<slug>`). Links to qr-genie.co become paths (`/pricing`), so they also work locally; links to other websites open in a new tab. Headings get ids for **On this page**. Wide tables scroll sideways on phones. Images load lazily from WordPress, at the size WordPress made for the screen.

To show something new from WordPress (a block type, an embed provider), allow it in `cleanPostHtml`, style it in `.blog-content`, and for an embed add its domain to `frame-src` in `next.config.js`.

## Coding conventions

- **API responses:** JSON. On failure `{ error: "message for the user" }` with a matching status code (400, 401, 403, 404, 405, 429, 500). Never send internal error details (`error.message`, stack traces) to the browser; log them with `console.error`.
- **Check the user and ownership** in every API route that touches user data (`getUserFromRequest`, and `userId: user.id` in every query).
- **Validate input on the server** even when the form already does: types, lengths, allowed values. Use `lib/qr/redirectValidation.js` for any URL that will be redirected to.
- **Rate-limit** anything a bot could abuse: ``if (isRateLimited(`name:${ip}`, windowMs, max)) return res.status(429).json({ error: "…" })``. Signed-in actions that create things are limited per user too (QR codes 60 an hour, checkouts 10, payment confirmations 30, cancellations 10).
- **Never send secrets or hashes to the browser.** Users' password hashes, reset-token hashes and email confirmation code hashes, and QR password hashes, are left out of every query by default (`omit` in `lib/prisma.js`); code that needs one asks for it (`select: { password: true }` or `omit: { password: false }`). If you add another secret field, omit it the same way. Page props are visible in the HTML, so pass a page only the fields it uses.
- **Cross-site requests:** `proxy.js` refuses any POST/PUT/PATCH/DELETE to `/api` that comes from another website (by `Origin`, else `Referer`) or has a body a plain HTML form could send (`text/plain`, form-encoded, multipart). Browser code must send JSON (`Content-Type: application/json`). Razorpay webhooks are exempt; they're checked by signature. This is on top of the `SameSite=Lax` login cookie.
- **Database lookups by id:** pass ids as plain strings (`String(id)` or a `typeof` check). An object from a JSON body would be read by Prisma as a filter.
- **Saved designs** go through `sanitizeDesign` (`lib/qr/qrConfig.js`): colour fields must be colours, text is capped, only flat values are kept. When building HTML or CSS by hand (print windows, SVG export), escape text with `escapeHtml` and pass colours through `safeColor`.
- **Logs:** never log passwords, tokens, codes or full email bodies. In production, `lib/email.js` logs only the recipient and subject if SMTP isn't set up.
- **Server-only modules** (`lib/prisma`, `lib/auth`, `lib/email`, `lib/scanUtils`, `lib/blog/wordpress`, …) may be used in pages only inside `getServerSideProps` or `getStaticProps`. Don't leave unused imports of them in a page: Next.js can then ship the module to the browser.
- **Content Security Policy** (`next.config.js`, production only): scripts may come only from the site, Razorpay, Cloudflare Turnstile and Google Tag Manager; inline `<script>` and `eval` are blocked. When adding a third-party script, iframe, font or API, add its domain to the policy and test with `npm run build && npm start`: the dev server doesn't apply the policy.
- **Google Tag Manager and Search Console:**
  - `pages/_document.js` holds the Search Console verification tag and loads Tag Manager (container `GTM-M2HW6QST`), plus the `noscript` fallback.
  - Google's snippet is in `public/gtm-init.js`, a file rather than inline code, so the CSP allows it.
  - It runs only on qr-genie.co, and never on QR scan pages (`/r/…`, our customers' visitors) or on the password reset and email confirmation pages (their addresses carry one-time codes).
  - The CSP also allows the YouTube (`www.youtube-nocookie.com`) and Vimeo (`player.vimeo.com`) players in frames, for Video QR code pages.
  - The CSP allows Google's domains for Tag Manager, its Preview mode, Google Analytics and the Google tag's advertising (Google Ads conversions and remarketing send to `www.googleadservices.com`, `pagead2.googlesyndication.com`, `*.doubleclick.net` and `www.google.com`, allowed in `connect-src`, and load a script from `googleads.g.doubleclick.net`, allowed in `script-src`). `www.google.com` redirects visitors to their own country's Google domain (`www.google.co.in` in India), and a CSP can't wildcard the end of a host name, so `GOOGLE_COUNTRY_DOMAINS` in `next.config.js` lists the countries allowed: India plus the main English-speaking, Gulf and European markets. Add a country when Google Ads starts targeting it. Listing all of Google's ~190 domains would add about 5 KB to every response's headers. Tag Assistant reports a blocked redirect under the original `www.google.com` address. Tags that load anything else (other ads pixels, chat widgets, custom HTML) are blocked until their domains are added. One inline script the container adds is still blocked, on purpose: allowing inline scripts would weaken the policy for the whole site.
  - The privacy policy's Cookies, How we use your information and Service providers sections describe Google Analytics, and Google Ads measurement and remarketing: update them if the tags change.
- **Pop-ups and dropdown menus inside dashboard pages** should be rendered with `Portal` (`components/dashboard/DashboardUi.js`): glass cards use a blur effect, which would trap fixed overlays inside the card. Render a portal only after something opens it, or after mounting (see `ToastHost`): the server has no `<body>` to portal to, so drawing one on first load is a hydration error.
- **Links styled as buttons** need `!text-…` color classes (e.g. `!text-white`), because the global link style sets link colors.
- **Brand look:** indigo→purple gradient (`from-indigo-600 to-purple-600`) for primary actions. Public pages: white cards with `rounded-2xl` and light borders, `max-w-site` for page width. Dashboard: the glass classes above, in the same container (`.dash-main`), with tighter corners: inside the dashboard `rounded-3xl`, `rounded-2xl`, `rounded-xl` and `rounded-lg` are 14, 12, 8 and 6 px (a block in `styles/globals.css`, which also covers shared parts such as the pricing cards and FAQ, and pop-ups). The phone preview is left out because it must match the real scan page, and a corner that must stay exact in the dashboard needs a literal value such as `rounded-[8px]`.
- **Buttons:** give every button and button-styled link the class `btn-shine` (coloured or dark buttons) or `btn-shine btn-shine-soft` (white or light ones). On hover a band of light sweeps once from the top-left to the bottom-right corner; it's defined in `styles/globals.css` and is off for reduced motion. It makes the element `position: relative` with `overflow: hidden`, so don't add it to elements that show content outside their box (menus, tooltips) or that already use `before:` classes. Navigation links, tabs, toggles and menu items don't get it.
- **Typography:** `h1`–`h4` use the heading font automatically (`styles/globals.css`); add `font-display` for anything else that should match, such as the logo or big numbers. The fonts are set as CSS variables on `:root` in `pages/_app.js`, so pop-ups portaled into `<body>` get them too. The build needs to reach Google Fonts once to download them; nothing is fetched from Google when the site runs, so the CSP needs no font domains.
- **Loading:** the site's loading look is a skeleton, a shimmering outline of what's coming (`components/layout/PageSkeleton.js`, `.site-skeleton` on white and `.dash-skeleton` on glass). `RouteSkeleton` in `pages/_app.js` covers the page when moving to another one takes more than 120 ms, in the shape of that page; a new page or dashboard page needs an entry in `PublicPageSkeleton` or `DashboardContentSkeleton` if the default outline doesn't suit it. Between dashboard pages the sidebar and top bar stay and only the content area changes. A page loading its own data shows the same outline (`AnalyticsSkeleton`, `CodesSkeleton`, ...) so it carries on seamlessly. Spinners are only for buttons, as feedback on the action just pressed.
- **Section titles** go through `SectionHeading` (`components/landing/LandingUi.js`), which keeps them to two lines on a computer: 42 px in a wide box, with the lines balanced.
- **Entrances:** everything arriving on a page, on the website and in the dashboard, fades in and rises from below, one after another. Add `rise` to an element (its turn is `--i`: `style={{ "--i": 2 }}` or `[--i:2]`) or `rise-group` to a parent (its children in order). It's plain CSS (`styles/globals.css`), so it plays from the first paint and without JavaScript. `components/layout/useRiseOnScroll.js` (in `pages/_app.js`) keeps whatever is below the fold waiting with `.rise-wait`, so it rises when it's scrolled to; items added later, such as rows after their data arrives, are picked up too. Don't put `rise` on an element a link jumps to (its `id`), because the jump would be measured from the raised position, or on a parent of `.glass` cards, because a parent fading in stops their blur until it ends: put it on the card. A new section built from `SectionHeading`, `FeatureGrid`, `StepsList`, `FaqList` or `PricingCards` already has it.
- **The changing word in the home page hero:** `components/landing/RotatingWord.js`, through `moreWords` on `HeroTitle` in `pages/index.js`. "Generator" is the real text and stays in the heading throughout, so search engines and screen readers only ever read "Dynamic QR Code Generator". The other words are drawn from an attribute with CSS, which keeps them out of the page's text. Its width holds the space, so nothing moves when the word changes; that means the first word must be the longest.
- **Motion:** animations are decoration only. Use `motion-safe:` / `motion-reduce:` so they stop for people who turn motion off (the count-up stats, floating cards and smooth scrolling already do). In the dashboard, `MotionConfig reducedMotion="user"` does the same for `motion`, `CountUp` shows its number at once, and charts take `isAnimationActive={!reducedMotion}`. Animate `transform` and `opacity`, and end CSS animations with `backwards`, not `both`: a transform left behind would trap fixed overlays and sticky elements. Smooth scrolling for in-page links comes from `styles/globals.css` plus `data-scroll-behavior="smooth"` on `<html>` in `pages/_document.js`, which makes Next.js jump instantly on page changes. Landing page sections that the header links to need an `id` and an entry in `SECTION_LINKS` (`components/layout/SiteHeader.js`).
- **Colour contrast:** text must meet WCAG AA (4.5:1, or 3:1 for large text). On white, `gray-500`/`slate-500` is the lightest grey allowed for text; don't use `gray-400` or lighter for anything people need to read.
- **Search engines:**
  - Every public page sets its title and description with `components/layout/SeoMeta.js`. It also adds:
    - the canonical address on `SITE_URL`, so www and other variants count as the same page;
    - Open Graph and Twitter tags, with the 1200×630 share image `public/og-image.png` (blog articles share their own picture: `image`, with `type="article"` and the article dates as children);
    - structured data, from the `jsonLd` prop (nodes from `lib/seo.js`), written as one JSON-LD block. JSON-LD is a data block, not a script, so the CSP allows it; `SeoMeta` escapes `<` in it.
  - Pages that shouldn't show up in search, such as password reset, email codes and logout, pass `noindex`.
  - Keep titles under about 60 characters and descriptions under about 160.
  - Structured data per page:
    - Home: Organization, WebSite, SoftwareApplication (with both currencies' prices) and FAQPage.
    - Pricing: the same plus breadcrumbs.
    - QR type and industry pages: Organization, breadcrumbs and FAQPage.
    - Blog: Organization, breadcrumbs and Blog (with the newest 20 articles); an article: Organization, breadcrumbs and BlogPosting.
  - FAQ structured data must match questions that are visible on the page. `FaqList` (`components/landing/LandingUi.js`) and `faqPageSchema` take the same list, so keep answers as plain text. `FaqList` is an accordion: one answer open at a time, sliding open (the answer's grid row grows from 0 to its height). It's the only FAQ design: the dashboard billing page uses it too (its answers may contain links, since it has no structured data; `className` sets the list's width). Closed answers stay in the HTML, collapsed rather than removed, so search engines still read them; keep it that way if you change it.
  - Search result text and structured data show the same prices to everyone, both currencies (`pricesForSearch`), because search engines crawl from abroad. The visible page still shows only the visitor's own price.
  - Don't add review or rating structured data for the sample testimonials: search engines only allow it for real, verifiable reviews.
  - Add new public pages to `PAGES` in `pages/sitemap.xml.js` (blog articles are added from WordPress by themselves, with the date they last changed). Add private or one-time URLs to `DISALLOW` in `pages/robots.txt.js`; `/r/` is there because a crawler visit would count as a scan.
  - `public/llms.txt` is written by hand, so nothing updates it by itself. Update it when prices, the trial, limits, QR types, refund terms or public page addresses change.
  - Headings (`h1`–`h4`) are for real section titles. Use `p` with `font-display` for names and labels that only look like headings. Each page has one `h1`: `HeroTitle` puts the search phrase first and the promise after it.
  - **A new QR type or industry page:**
    1. Add its content to `LANDING_PAGES` in `components/landing/landingPages.js`, following the comment at the top.
    2. Add a two-line page file in `pages/` (copy `pages/website-qr-code.js`).
    3. Add it to `LANDING_LINKS`, the footer, the sitemap, and the `related` lists of nearby pages.
    4. Only describe what the product does today.
- **Icons and share image:**
  - `public/icon-32.png` and `icon-192.png` are for browser tabs and search results.
  - `apple-touch-icon.png` (180 px, white corners) is for iPhone home screens.
  - `logo-512.png` is the logo in structured data.
  - These four are small copies of `public/favicon.png`, made with `sharp`. Keep `favicon.png`, because emails and the QR code centre images use it.
  - `og-image.png` (1200×630) is the share image. It was drawn as an HTML page with the site's fonts and a real QR code for qr-genie.co, then captured in a headless browser.
  - If the logo or the headline changes, regenerate them all.
- **Imports:** use `@/` for files outside the importing file's folder (`import prisma from "@/lib/prisma"`) and `./Name` for files in the same folder. The alias is set in `jsconfig.json`; plain Node scripts in `scripts/` can't use it. Don't use `../` imports.
- **Where new files go:**
  - A new URL or API endpoint goes in `pages/`, and nothing else does: every file in it becomes a URL.
  - UI used by one page starts inside that page file; move it to `components/<feature>/` when the page grows past about 400 lines or a second page needs it. The page frame (header, footer, layouts) is in `components/layout/`.
  - Server-only code (database, email, Razorpay, files, secrets) goes in `lib/` and is imported only from API routes, `getServerSideProps` or other server-side `lib` files, never from `components/`.
  - Logic and constants used by both the browser and the server go in `lib/`, without Node or database imports.
  - A domain with three or more `lib` files gets its own folder (`lib/billing/`, `lib/invoices/`, `lib/qr/`); helpers used across domains stay at the top of `lib/`.
  - Anything with Tailwind classes must live under `pages/` or `components/`: only those folders are scanned for styles (`tailwind.config.js`).
  - Files the server reads at run time go in `assets/`; files visitors download go in `public/`. Customers' uploads go through `lib/qr/fileStore.js`, never into `public/`.
- **Naming:** components are PascalCase files with a default export (write `Qr`, not `QR`, in new names); `lib` modules are camelCase files with named exports, functions start with a verb (`getUserFromRequest`, `issueInvoiceForPayment`); constants are `UPPER_SNAKE`; hooks are `useX.js`; folders are lowercase (kebab-case for several words). New API routes are resource-style (`qrs/[id]/…`); existing routes keep their names because the pages call them.
- **Keep the docs current.** Any change that adds, changes or removes a feature, page, API route, environment variable, database field, dependency or deploy step updates the matching part of this guide (and the README if it's affected) **in the same commit**. Delete the docs for anything you remove. Never put secrets or private server details in either file: the repository is public.

## Deploying

**Every push to `main` goes live** (about 3 minutes). Use a branch for work that isn't ready.

`.github/workflows/deploy.yml` connects to the server over SSH, moves the app to the pushed commit and runs `scripts/deploy.sh`:

1. Installs dependencies (only when `package-lock.json` changed).
2. Applies database migrations.
3. Checks there's enough memory for a build, then builds the new version next to the running one.
4. Swaps it in and restarts the app (a few seconds of downtime).
5. Checks the site answers. If not, it puts the previous build back and the workflow fails, and GitHub emails you.

- **Watch or re-run** deploys in the repository's **Actions** tab (**Run workflow** redeploys `main`).
- **Undo a bad release:** `git revert <commit>` and push.
- **Migrations run before the new code is live**, and undoing a release doesn't undo the database. Keep migrations backward compatible: adding tables and columns (with defaults) is safe; to rename or remove a column, first deploy code that no longer uses it, then remove it in a later release.
- **`NEXT_PUBLIC_*` values are baked in at build time.** After changing one on the server, redeploy. Other `.env` changes only need an app restart.
- Files on the server other than `.env` are reset on every deploy, so change them in git, not on the server. Uploaded files aren't touched: they're outside the app folder (`UPLOADS_DIR`), and `uploads/` is gitignored.

## Production

- The app runs with **PM2** (process `qr-genie-next`, started with `npm start`) behind **Nginx**, which handles HTTPS (Let's Encrypt, renewed automatically). PM2 restarts the app on crashes and reboots.
- Node.js comes from the NodeSource apt repository (`node_26.x`), and Node 26 needs the `libatomic1` library. To update it, upgrade the `nodejs` package and then run `sudo systemctl restart pm2-ubuntu`. Don't use `pm2 update` there: it clashes with that service and leaves the app stopped.
- The app listens on `127.0.0.1:3000` only; Nginx forwards requests to it and **must pass the visitor's address** (`X-Real-IP` and `X-Forwarded-For`). Scan analytics and rate limits depend on it. If a CDN or proxy is ever added in front of Nginx, configure Nginx's real-IP handling first.
- Nginx sends `www.qr-genie.co` to `qr-genie.co` with a permanent redirect (path and query kept), so the site has one address. Razorpay webhook paths (`/api/webhooks/`) are passed through on www too, because a redirected POST would be lost.
- Nginx's `client_max_body_size` must allow at least 6 MB, or uploads over its default of 1 MB fail. The app applies its own smaller limits per route.
- Uploaded files live in `UPLOADS_DIR`, which the app's user must be able to write to.
- Production secrets live in the `.env` file in the app folder on the server.
- The app sends its own security headers in production (see `next.config.js`).
- Useful commands on the server: `pm2 list`, `pm2 logs qr-genie-next`, `pm2 restart qr-genie-next`, `sudo nginx -t && sudo systemctl reload nginx`.
- **Uploaded files aren't in the database backups:** back up `UPLOADS_DIR` separately.
- **Database backups:** `scripts/backup-db.sh` runs every night from cron as the `postgres` system user. It writes a compressed `pg_dump`, checks the file can be read back, keeps every backup for 14 days and Sunday's for 12 weeks, and logs one line per run to `backup.log` in the backup folder. Cron runs an installed copy of the script, so after changing it, install it on the server again. How to restore is in the script's header; to check a backup, restore it into a new, empty database rather than the live one. For copies off the server, keep the hosting provider's automatic snapshots of the whole server turned on (they include the backup folder).

## Troubleshooting

| Problem | Check |
|---|---|
| Site shows 502 | The app isn't running: `pm2 list`, then `pm2 logs qr-genie-next`. |
| Deploy failed | Actions tab → the failed run shows which step broke. If the health check failed, the previous version is already back. |
| Deploy stops during the build with `Killed` (exit 137), or says there's too little memory | The server ran out of memory. The build needs about 1.5 GB including swap: check `swapon --show`, and that the swap file is listed in `/etc/fstab` so it comes back after a reboot. |
| Deploy can't connect (`i/o timeout` on port 22) | The server's firewall must allow SSH, and the repository's deploy secrets must be correct. |
| Prisma `P1001` | The database can't be reached; check that PostgreSQL is running and `DATABASE_URL`. |
| Prisma `P2002` | A unique value already exists (e.g. an email that's already registered). |
| Emails not arriving | `npm run email:test -- you@example.com`; check the SMTP settings and the SES console. |
| No invoice after a payment | The log says "Invoices are off" until `INVOICE_SELLER_NAME`, `INVOICE_SELLER_ADDRESS` and a valid `INVOICE_SELLER_GSTIN` are set (then restart the app). "Invoice email failed" means SMTP refused it. |
| "Please complete the security check" on every form | The Turnstile site key doesn't allow this hostname. Locally, use the test keys. |
| Browser console shows "Content Security Policy" errors | A new third-party resource isn't in the policy in `next.config.js`. |
| A visitor can't open a protected QR code | They may have hit the guessing limit ("Too many attempts"): it clears after 15 minutes. The owner can set a new password on the code's details page. |
| Uploads over 1 MB fail with "The upload didn't finish" or a 413 | Nginx's `client_max_body_size` is too small (see [Production](#production)). |
| "The file couldn't be saved" | The app can't write to `UPLOADS_DIR`, or the disk is full. The log has the details. |
| An uploaded photo, MP3 or PDF shows "not found" | The owner's plan has ended, or the file was removed from its pages. The log says if a stored file is missing from the disk. |
| Something changed in `schema.prisma` but the app doesn't see it | Run `npx prisma generate` and restart the app. |
| A new or edited blog post isn't showing | Pages refresh at most every 5 minutes, on the next visit after that: open the page, wait a moment, reload. Check the post is published (not a draft or scheduled). The log shows "Blog: WordPress could not be read" when the GraphQL address doesn't answer. |
| Blog posts show the post title in search results instead of the Yoast title | The WPGraphQL Yoast SEO Addon plugin isn't active in WordPress; without it the blog uses the title and excerpt. |

**After a deploy**, a quick check on the live site: log in, create a code, scan it with a phone and see the scan counted, open Analytics. For changes to payments or email, also start a checkout and request a password reset.

## Not built yet

- **Failed renewals:** Razorpay's `subscription.halted` / `pending` events aren't handled; an unpaid plan simply ends at `subscriptionEndsAt` (after the grace days).
- **Credit notes** for refunds (free-days refunds flag the invoice in the admin email, and refunds made in the admin area are in its activity log; issue the credit note by hand for now), and a list of past invoices to download on the billing page (invoices are only emailed for now).
- **Admin area:** payments without an invoice (from before invoices were switched on) aren't listed, so refund those in the Razorpay dashboard. Making another account an admin is done in the database for now.
- **Changing plan length** in place (upgrade or downgrade): customers cancel and subscribe again when the plan ends.
- **Translations:** only English is available, although a language can be chosen in the account settings.
- **Blog extras:** search, author pages, a page per topic (topics are a filter on `/blog`), comments, previews of drafts, and an instant refresh when a post is published (WordPress could call a revalidate endpoint; for now pages refresh within about 5 minutes).
- **Uploaded video files:** the Video type plays YouTube and Vimeo links only.
- **File storage away from the server** (S3 or similar), and showing an account how much of its file space is used.
