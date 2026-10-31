# QuoteFlow Architecture

## Overview

Next.js serves the dashboard and server-side workflow endpoints. A bounded TypeScript agent runner uses Sarvam to extract order details into a validated structure. Application code then performs catalogue matching, stock checks, pricing, quote calculation, and follow-up scheduling; model output never supplies commercial facts. The current prototype stores demo state in the browser. Supabase schema and seed data establish the planned production direction but are not connected to the app yet.

```mermaid
flowchart LR
  Staff[Distributor staff] --> UI[Next.js dashboard and intake]
  Retailer[Demo retailer simulator] --> UI
  UI --> API[Next.js route handlers]
  API --> Agent[Bounded TypeScript agent runner]
  Agent --> LLM[Sarvam structured extraction]
  Agent --> Tools[Deterministic catalogue, quote, follow-up functions]
  Tools --> DB[(Supabase Postgres / demo store)]
  UI --> Speech[Server speech endpoint]
  Speech --> Saaras[Sarvam Saaras v4]
  Agent --> Audit[Activities and state transitions]
  Audit --> DB
  Later[Future WhatsApp adapter] -. later .-> API
```

## Stack

- Next.js App Router, React, TypeScript, CSS design tokens.
- Supabase Postgres/Auth/Storage and RLS for SaaS persistence; local demo state when no Supabase project is configured.
- Sarvam Chat Completions v2 with `sarvam-105b` for tool calling and structured outputs; Saaras v4 for speech-to-text.
- Vercel deployment for web app; Supabase-managed Postgres.
- No LangGraph or n8n in the MVP. The bounded workflow is short and persisted in application tables; introduce a framework only if real asynchronous resume requirements justify it.

## Agent flow

1. Validate channel, tenant, user, and enquiry input.
2. Persist raw text/transcript and start an agent run.
3. Ask Sarvam to extract `{items:[{mention, quantity, unit}], delivery_request, language, uncertainties}`. Validate with Zod. Current implementation does not expose model-invoked tools.
4. Resolve each mention against SKU/name/aliases using normalized exact and trigram matching. Ambiguous candidates require operator choice.
5. Read current stock/prices from canonical business records.
6. Calculate line totals/subtotal in deterministic TypeScript; apply configured rules.
7. Persist quote draft, customer reply draft, follow-up, agent run status, and activity events.
8. Return reviewable result. Simulated approval marks the demo state only; no outbound message is sent.

Planned application operations: `search_catalogue`, `get_stock_and_price`, `create_quote_draft`, `create_follow_up`, `request_human_review`. When persistence and model tool calls are added, validate every argument, cap tool rounds, prevent duplicate writes with idempotency keys, and reject unauthorized tenant IDs.

## Data model

| Table | Purpose / important fields |
|---|---|
| `businesses` | tenant, display name, currency, timezone |
| `memberships` | user, business, role (`owner`, `operator`) |
| `products` | business, SKU, name, aliases, unit, price, stock, active |
| `policies` | business, approval thresholds, allowed terms, follow-up defaults |
| `enquiries` | business, source, raw text/transcript, language, status, created by |
| `enquiry_lines` | raw mention, quantity/unit, canonical product, resolution state |
| `quotes` | enquiry, status, subtotal, currency, approved by, sent simulation timestamp |
| `quote_lines` | quote, product, quantity, unit-price snapshot, line total |
| `follow_up_tasks` | business, enquiry/quote, due time, status, assignee |
| `agent_runs` | enquiry, run state, provider/model, error code, started/completed times |
| `activities` | business, entity, actor, event, minimal JSON details, timestamp |

Use UUIDs, `business_id` on every tenant-owned row, indexes on tenant/SKU/status, numeric money columns, and row-level security. Quote lines store price snapshots so later catalogue changes do not rewrite old quotes.

## API routes

- `POST /api/enquiries`: validate and create enquiry.
- `POST /api/enquiries/:id/process`: run extraction and quote preparation.
- `POST /api/enquiries/:id/resolve`: set an operator-selected product match.
- `POST /api/quotes/:id/approve`: mark demo approval/send and log activity.
- `POST /api/follow-ups`: create or update reminder.
- `POST /api/speech/transcribe`: validate audio and call Sarvam with server-side key.
- `GET /api/catalogue`, `POST /api/catalogue/import`: list/import products.

Return typed JSON errors with request IDs; never return provider secrets or raw internal prompts.

## Security and failure handling

- Keep all provider and service-role credentials server-side. Do not commit `.env.local`.
- Enforce tenant access in server queries and database RLS; the local demo is explicitly non-production.
- Treat model output and voice transcripts as untrusted; validate schema, quantity bounds, and tool arguments.
- Use deterministic matching and calculation. Fail closed for missing prices, unknown stock, unmatched items, and unsafe discounts.
- Handle Sarvam timeout, 402 quota, 429 rate limit, malformed response, and transcription failure with retry-safe errors and text fallback.
- Log event summaries and provider status, not secrets or unnecessary audio.

## Demo and future channels

Seed electrical-goods catalogue and one distributor policy. Browser text/voice input simulates a retailer channel. A future `ChannelAdapter` can accept and send WhatsApp events; WhatsApp setup, templates, recipient rules, and account credentials are separate integration work. n8n may bridge a later integration but is not required for the product to function.
