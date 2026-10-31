# Implementation Plan

## Current workspace status

The local demo and browser-verified responsive UI are complete. The code now includes Supabase email/password auth, owner workspace onboarding, tenant-scoped server reads/writes, catalogue CSV upsert, and quote/follow-up persistence under RLS. Migrations and provider integration still need verification against a real Supabase project; multi-workspace switching, operator invites, audit/retention hardening, real channel delivery, and Stitch-generated screen assets remain future work.

## Phase 1 — Foundation

- Scaffold Next.js, TypeScript, CSS tokens, environment example, and README.
- Create Supabase migration and seed for tenant, memberships, products, policies, enquiries, quote snapshots, follow-ups, agent runs, and activities.
- Build no-credential demo mode and resettable sample catalogue.

## Phase 2 — Operations UI

- Build overview, enquiry queue/detail, catalogue, and policy screens from `DESIGN.md`.
- Add text intake, browser microphone capture, editable transcript, language selector, and local demo persistence.
- Add empty/loading/error/review states and accessible responsive behavior.

## Phase 3 — Business workflow

- Implement validated extraction schema, catalogue alias matching, stock/price lookup, deterministic totals, policy checks, quote drafts, follow-up creation, and activity history.
- Ensure ambiguity/stock/policy issues block readiness and explain next action.
- Add idempotency for workflow writes and tenant authorization at every query.

## Phase 4 — AI and voice

- Integrate Sarvam chat completions behind a provider module; add tool calling with strict allowlist and a maximum of four tool rounds.
- Integrate Saaras v4 transcription server-side; normalize API errors and preserve text fallback.
- Use response language preference for reply drafts; expose supported language options from a maintained server-side list.

## Phase 5 — Quality and demo

- Add unit tests for matching/calculation/policy, integration tests for agent tools and API errors, and end-to-end demo workflow.
- Verify unsupported/ambiguous items, insufficient stock, API 402/429/timeout, transcription failure, duplicate submissions, approval, simulated send, and tenant isolation.
- Rehearse from clean reset and report observed timings only.

## Future milestones

1. Validate interviews and pilot demand.
2. Add WhatsApp Cloud API or a channel bridge after account setup, webhooks, opt-in, and message-policy review.
3. Add ERP/POS imports and scheduled stock sync.
4. Add RAG only for validated unstructured knowledge use cases; keep exact commerce facts in relational records.
5. Add production auth/roles, billing, audit export, retention controls, observability, and deployment hardening before external customers.
