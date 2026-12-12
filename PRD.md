# Product requirements

## Product

QuoteFlow is a quotation and follow-up workspace for B2B distributors. The customer pays for a sales desk that can process incoming retailer enquiries and keep a traceable record of what was quoted and shared.

## Users

| User | Responsibility |
| --- | --- |
| Workspace owner | Sets up the business workspace and imports SKU, price, unit, aliases, and stock records. |
| Sales operator | Captures a retailer enquiry, reviews items, approves and shares the quote, and completes follow-ups. |
| Retailer | Receives a quote in the existing conversation or as a document. |

## Acceptance criteria

- A new workspace starts with an empty catalogue and enquiry inbox.
- Pasted text creates a persisted enquiry with its original wording. The operator can correct products, add or remove items, and edit quantities.
- Every requested line must have a catalogue product and a whole quantity within total available stock before the quote can be approved.
- Quotes use catalogue prices at preparation. An operator must reprepare the quote if price, unit, SKU, or available stock makes the snapshot stale.
- Approved quotes are printable and copyable, and can be opened for sharing in WhatsApp.
- Recording sharing schedules a follow-up. Completion survives reloads and appears in activity.
- An account can access only its own business data.
- With Sarvam configured, a short recording produces editable text before capture. The text workflow remains available when the provider is unavailable.

The first workflow uses INR pricing and quotations exclude tax and delivery. Measure quote turnaround, correction rate, and on-time follow-up during a pilot. [Product research](docs/problem-research.md)
