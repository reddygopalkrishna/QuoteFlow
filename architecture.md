# Architecture

QuoteFlow runs on Next.js and Supabase Auth with a Postgres data layer. It uses server-side sessions and the publishable project key. Workspace membership controls which rows a signed-in user can read and which transitions they can perform.

```mermaid
flowchart LR
  Staff[Sales operator] --> Web[QuoteFlow workspace]
  Web --> Auth[Supabase Auth]
  Web --> API[Next.js routes]
  API --> Parse[Text parser]
  API -. Optional .-> Sarvam[Sarvam extraction and speech transcription]
  API --> DB[(Postgres with tenant RLS)]
  Web --> Share[Copy, print, or open WhatsApp]
```

## Data and transactions

- Businesses, memberships, and owner-maintained catalogue products define the workspace.
- An enquiry preserves the original message and its suggested or corrected lines. Text matching uses exact SKU, name, or alias after normalization. An unresolved alias or incompatible unit leaves the product unselected.
- Capturing an enquiry uses an idempotency key. The review transaction validates edited lines, locks the relevant catalogue rows, checks aggregate stock, and snapshots exact decimal prices.
- Approval checks the current catalogue against the reviewed snapshot. A revision number rejects stale edits. Repeated approvals and share confirmations are idempotent.
- An approval freezes the quote. Recording that it was shared schedules a task based on the workspace's follow-up interval, which defaults to 24 hours. Both operations record an activity event.
- Database routines enforce the same workflow for web requests and authorized Data API callers. Membership reads use row-level security. Direct writes to transaction-owned records are revoked.

## Integration boundaries

Supplier stock is maintained through CSV updates. Approved quotes reference stock at approval time and leave inventory management to the distributor's source system. WhatsApp opens a provider compose window. The operator confirms sharing in QuoteFlow. Follow-ups are in-app work items. Sarvam receives only the submitted text or recording when enabled and supplies suggestions or transcription. Commercial facts are always sourced from the workspace catalogue.
