# QuoteFlow

**A sales desk for B2B distributors.** Capture retailer requests from messages and calls, turn them into catalogue-priced quotes, and keep follow-ups in one place.

[![CI](https://github.com/Reddygopalkrishna/QuoteFlow/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Reddygopalkrishna/QuoteFlow/actions/workflows/ci.yml)

![QuoteFlow pipeline showing an accepted quotation and scheduled follow-up](docs/images/workspace.png)

[View the mobile retailer quote](docs/images/customer-quote.png)

## How it works

1. **Maintain your catalogue.** Add or edit products directly, or upload SKUs, aliases, units, prices, and stock by CSV. Archive products you no longer quote.
2. **Capture a retailer enquiry.** Paste the request and keep the original beside the suggested lines. Review quantities and exact SKUs, or enter lines directly. Voice transcription is available when Sarvam is configured.
3. **Prepare and approve.** QuoteFlow calculates line amounts from the saved catalogue. Approval rechecks price, unit, and aggregate stock. The approved quote keeps its own price snapshot.
4. **Share and capture a decision.** Create a customer link, copy the quote, or print it as a PDF. A retailer can accept or decline through the link. Start a revised draft with the previous quote preserved as a record.
5. **Follow up.** A reminder appears after you record sharing. Review due and upcoming tasks, reschedule contact, and mark the follow-up complete.

QuoteFlow is built for distributor sales teams that receive requests in chat or over the phone and maintain SKU, pricing, and stock records elsewhere. Workspaces start with INR and Asia/Kolkata defaults. Quote amounts are subtotals. Confirm tax, delivery, and availability with the retailer. See the [product research](docs/problem-research.md).

## Run locally

Use Node.js **24 LTS**, pnpm **12.16.1**, and Docker Desktop or another Docker-compatible runtime.

```sh
npm install --global pnpm@12.16.1
pnpm install --frozen-lockfile
pnpm db:start
pnpm db:env
pnpm dev
```

Open the [local workspace](http://127.0.0.1:3000) and create an account. The confirmation email appears in the local [Mailpit inbox](http://127.0.0.1:54324). `pnpm db:env` creates `.env.local` from the local Supabase stack. If your checkout already has that file, set the variables using the output of `pnpm --silent dlx supabase@3.6.0 status` or keep your existing hosted settings.

### Catalogue CSV

Start from [the CSV template](public/catalogue-template.csv). Use UTF-8 and the same case-sensitive SKU across imports. The columns `sku`, `name`, `price`, and `stock` are required. Use stock as a whole count in the listed unit, price with up to two decimal places, and `|` between aliases. Imports accept up to 5,000 rows and files up to 2 MB.

```csv
sku,name,aliases,unit,price,stock
BLB-9,LED Bulb 9W,led bulb|bulbs,piece,85.50,120
FAN-12,Ceiling Fan 1200mm,ceiling fan|fans,piece,2400.00,24
```

## Verify the release

```sh
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

The browser suite uses the production Next.js build and a real local Supabase stack, exercising desktop and mobile sign-up, email confirmation and recovery, catalogue import and search across 1,201 SKUs, quote review, price and stock checks, customer acceptance and decline, revisions, follow-up scheduling, and tenant isolation. The suite also checks the workspace and customer quote with axe. [Test guide](tests/README.md)

## Deploy

Prepare a hosted Supabase project, then deploy this Next.js app to **Vercel** or a Node.js container host. Production authentication needs a sender for customer email confirmation and password recovery. The deployment runbook covers migrations, SMTP, redirect URLs, and smoke tests. [Deployment runbook](docs/supabase-setup.md)

| Runtime variable | Value |
| --- | --- |
| `QUOTEFLOW_SUPABASE_URL` | HTTPS origin of your Supabase project |
| `QUOTEFLOW_SUPABASE_KEY` | Project publishable key |
| `QUOTEFLOW_SITE_URL` | Canonical HTTPS origin for the app |
| `SARVAM_API_KEY` | Optional server-side key for text extraction and short recordings |

The app uses the signed-in user's permissions. Database policies isolate businesses. Quote transitions, price snapshots, and audit records commit together. With Sarvam configured, enquiry text and audio are processed by Sarvam. Text entry and manual line review work without a provider key. [Architecture](architecture.md)
