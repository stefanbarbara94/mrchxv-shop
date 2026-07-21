# MRCHXV Shop

The shop sub-site for MRCHXV, built on the Makito supplier API. Visitors browse the catalogue, build a cart, and request a quote. You confirm quotes and (later) place the supplier order — a visitor can never trigger a real Makito order.

## How it works

Makito's API is a feed API: it hands over whole catalogue, stock and price files. A nightly sync downloads them into our own Postgres database; the shop reads only from that database. Benefits: the site is fast, supplier cost prices never reach the browser, and the shop keeps working when Makito is down.

Selling prices are computed as Makito cost × your markup (`DEFAULT_MARKUP`, or a per-category rule in the `MarkupRule` table). Any price you set by hand in `/admin` is marked manual and the sync never overwrites it. Ticking "fully manual" on a product freezes all its prices.

## First-time setup

1. **Install:** `npm install` (needs Node 18+).
2. **Configure:** copy `.env.example` to `.env` and fill it in. Put the Makito **test** credentials there for now. When production credentials arrive, they go in `.env` (locally) and in Vercel's environment variables — never in code, chats, or email.
3. **Database:** create a Postgres database (Vercel Postgres or Neon are the easy options), put its URL in `DATABASE_URL`, then run `npm run db:push`.
4. **Verify the feed mapping (important):** run `npm run dump`. This logs into Makito and writes trimmed samples of each feed to `./samples/`. Open them and compare the field names with `src/lib/makito/mapping.ts` — that file contains best-guess field names marked TODO. Send me the sample files and I'll finalise the mapping, including the `CATEGORY_MAP` from Makito's categories to yours.
5. **First sync:** `npm run sync`. Watch the count it reports; if it maps 0 products, the mapping needs step 4.
6. **Run the shop:** `npm run dev` → http://localhost:3000. Admin at `/admin` (Basic auth from `ADMIN_USER`/`ADMIN_PASSWORD`).

## Deploying (Vercel)

1. Push the repo to GitHub, import it in Vercel.
2. Add every variable from `.env.example` in Vercel → Settings → Environment Variables. Setting `CRON_SECRET` makes Vercel Cron authenticate the nightly `/api/sync` call automatically (schedule is in `vercel.json`, 03:00 UTC).
3. Point a subdomain at it, e.g. `shop.mrchxv.com`: add the domain in Vercel, then a CNAME record at your DNS provider.
4. For quote emails, create a free account at resend.com, verify your sending domain, and set `RESEND_API_KEY`. Until then quotes are still saved in the database and visible in `/admin` — nothing is lost, you just don't get an email.

## What's deliberately left for later

- **Checkout/payments** — the quote flow is the conversion for now, as agreed. When checkout lands: Stripe or PayPal hosted checkout, never raw card handling.
- **Client accounts & order history** — needs proper auth (Auth.js); the Basic-auth admin is a single-user stopgap.
- **Placing Makito orders from admin** — the API client already supports `createOrder()`, but it stays unwired until you've done a few manual test orders in Makito's test environment and we agree the flow.
- **Decoration pricing** — the print-price-list feed is downloaded by the dump script but not yet synced; quote-first means you price decoration when quoting. Can be automated later.

## Where things live

```
src/lib/makito/client.ts    the ONLY file that talks to Makito
src/lib/makito/mapping.ts   feed field names + category map (verify via npm run dump)
src/lib/makito/sync.ts      nightly sync + pricing rules
src/lib/quotes.ts           quote validation, rate limiting, email
src/app/…                   pages: home, catalogue, product, cart, admin
src/middleware.ts           Basic auth on /admin
prisma/schema.prisma        database schema
```

## GDPR notes

Quote submissions store name, company, email, phone and IP (the IP only for rate-limiting spam). That's the minimum needed to answer a quote. If a client asks for deletion, delete their rows from the `Quote` table (Prisma Studio: `npm run db:studio`). The form links to your privacy policy — make sure that page mentions quote data and where it's hosted (your database provider's region; pick an EU region when creating the database).

test line
