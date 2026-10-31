# QuoteFlow

An independent SaaS for B2B distributors. QuoteFlow turns retailer order enquiries into catalogue-checked quote drafts and follow-up tasks. It supports a local demo mode and a Supabase-backed authenticated workspace. WhatsApp delivery is not connected.

## Run locally

1. Install Node.js 20 or newer and pnpm.
2. Run `pnpm install`.
3. Run `pnpm dev` and open `http://localhost:3000`.

Run `pnpm test`, `pnpm typecheck`, and `pnpm build` for local validation.

The demo works without API credentials using seeded electrical-goods catalogue data and a deterministic extraction fallback. Copy `.env.example` to `.env.local` and add your Sarvam key locally as `SARVAM_API_KEY` to enable Sarvam model-assisted extraction and speech transcription. Do not paste private keys into chat or commit `.env.local`.

## Supabase workspace setup

Create a Supabase project (Mumbai region `ap-south-1` is closest for India). In the project **SQL Editor**, apply the three migrations in order:

1. `supabase/migrations/0001_quoteflow.sql` — tables, enums, RLS, membership helper
2. `supabase/migrations/0002_workspace_onboarding.sql` — workspace creation RPC, tightened owner/operator policies
3. `supabase/migrations/0003_updated_at_triggers.sql` — auto-update triggers for `updated_at` columns

Copy the **Project URL** and **publishable/anon key** into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never put the service-role or secret key in a `NEXT_PUBLIC_` variable or commit `.env.local`.

In **Authentication → URL Configuration**, set Site URL to `http://localhost:3000` and add `http://localhost:3000/auth/callback` to the redirect list.

With Supabase configured, QuoteFlow enables email/password sign-up, workspace creation, owner/operator membership, tenant-scoped product/enquiry/quote/follow-up persistence, quote approval records, and catalogue CSV import. RLS policies isolate business data per workspace. Without Supabase env vars the app runs entirely in demo mode using browser localStorage.

See [docs/supabase-setup.md](docs/supabase-setup.md) for the full walkthrough.

Set `NEXT_PUBLIC_SITE_URL` to the deployed app origin before using email confirmation outside localhost. WhatsApp remains disconnected; approved quotes are saved internally and no external message is sent.

## Product workflow

The distributor's owner maintains catalogue, prices, stock, and rules. Sales staff paste or record a retailer request. QuoteFlow identifies requested products, checks deterministic business data, prepares a draft and follow-up, and highlights unresolved facts for human review. No external messages are sent by this prototype.

## Planning

- `PRD.md`: users, workflow, MVP, measures, and constraints.
- `architecture.md`: application boundaries, agent flow, data model, and integration plan.
- `DESIGN.md`: Stitch-oriented visual system and screen guidance.
- `docs/problem-research.md`: problem choice and evidence caveats.
- `docs/demo-script.md`: repeatable English-presented walkthrough.
- `docs/implementation-plan.md`: phased build and validation tasks.
