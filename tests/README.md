# QuoteFlow validation

Unit tests cover exact catalogue resolution and quote safety. The following broader acceptance scenarios remain for connected API and UI validation:

- Known items with adequate stock produce exact totals from seeded prices.
- Unknown or ambiguous product, or insufficient stock, blocks quote readiness and identifies the line.
- Provider timeout/quota/malformed response falls back to demo parsing without exposing credentials.
- Simulated approval is available only for a ready quote and records an explicit simulated event.
- Tenant-scoped reads/writes never cross business boundaries when Supabase auth is configured.
