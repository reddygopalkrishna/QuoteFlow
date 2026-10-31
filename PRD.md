# QuoteFlow Product Requirements

**Product:** QuoteFlow (working name)  
**Category:** Independent B2B distributor sales-operations SaaS  
**Status:** MVP build · 31 October 2026

## Product decision

QuoteFlow is a single AI sales teammate that turns a retailer's informal order enquiry into a checked quote draft and follow-up. It is designed for distributors of different sizes and across product verticals. Electrical goods are the repeatable demo dataset, not a market limitation. The paying customer is the distributor; the operator is its sales staff; the retailer is the distributor's customer and need not install QuoteFlow.

## Problem

Retailer orders arrive through calls and messages in inconsistent language and format. Staff must translate product names into catalogue entries, confirm quantities, check stock and price, calculate a quote, respond, and remember the next action. Delays and manual transcription can create rework and missed follow-up. This is a problem hypothesis; interview distributors before asserting frequency, cost, or revenue impact.

## Users

| User | Goal | MVP interaction |
|---|---|---|
| Distributor owner/manager | Maintain catalogue and rules; control risky actions | Business settings, catalogue, approval policy |
| Sales operator | Process enquiries quickly and accurately | Enquiry queue, quote review, follow-up list |
| Retailer | Ask for products, quantities, price, and availability | Simulated customer message/voice intake in demo; future messaging channels |

## Outcome and measures

Turn an unstructured enquiry into a verified, editable quote draft. Measure demo draft-preparation time, extraction accuracy, unresolved-item detection, stock/price grounding, and follow-up completion. These are prototype measurements, not guaranteed savings or conversion uplift.

## MVP scope

### Required

- SaaS-style operations dashboard and seeded demo distributor.
- Catalogue with SKU, aliases, unit, fixed price, stock, and active status.
- Text intake and browser voice recording with language selection; retain original transcript.
- Structured extraction of line items, quantities, delivery request, and ambiguity.
- Exact catalogue/stock/price lookup and deterministic quote calculation.
- Quote draft with customer reply draft, policy checks, review state, and activity timeline.
- Follow-up task creation and demo reset.
- Safe fallback when speech/model APIs are unavailable.
- Clearly marked simulated send; no WhatsApp account required.

### Later

- WhatsApp Business/Cloud API, n8n connector bridge if useful, ERP/POS sync, invoice/order placement, advanced multi-user permissions, tax configuration, audit export, billing, product FAQ RAG, and unattended sending after policy validation.

## Agent autonomy and boundaries

The agent may parse a request, search the catalogue, check stock and price, calculate a quote through application code, save a draft, create a follow-up, and draft a reply. It must not invent price, stock, discounts, delivery promises, or customer details. It flags unmatched products, insufficient stock, unclear units/quantities, unconfigured tax/delivery facts, and policy exceptions. An operator resolves these before approval. External sending is simulated in the MVP.

## Acceptance criteria

- A text request creates extracted line items and a quote draft grounded in seeded products.
- A voice request can be recorded and transcribed when Sarvam is configured; failures preserve text fallback.
- Every line item displays its catalogue match, stock, and stored unit price.
- Unknown/ambiguous items and insufficient stock block quote readiness and explain why.
- Totals are computed in server-side deterministic code, never supplied by the model.
- The operator can save, approve/mark simulated sent, and create a follow-up; actions appear in history.
- The app makes demo mode and simulated delivery clear.

## Business hypothesis

Potential buyers include electrical, building-material, auto-parts, packaging, and industrial-supply distributors. Value hypotheses are reduced repetitive sales-admin work, faster replies, fewer quote errors, and fewer forgotten follow-ups. Interview owners/operators and measure a pilot before presenting quantified savings. Potential pricing could be per branch/team with usage-based voice costs, subject to validation.

## Risks

| Risk | Mitigation |
|---|---|
| Inaccurate speech or code-mixed product name | Editable transcript, language selection, match review, text fallback |
| Model invents commercial facts | Facts and calculations come from tools/database; schema and policy validation |
| No WhatsApp credentials | Functional in-app simulator; isolate channel interface for later integration |
| API credit/quota unavailable | Deterministic fallback and saved demo scenario |
| Overstated business impact | Label demo data and report measured prototype observations only |

## API choice

Use Sarvam Saaras v4 for transcription and Sarvam 105B for extraction/tool calling when the API key and quota are available. Sarvam documents 22 Indic languages plus English for Saaras v4 and supports function calling/structured outputs in Chat Completions. A verified-user ₹100 credit offer and current rates are documented, but the actual account balance must be checked. [Sarvam models](https://docs.sarvam.ai/api/getting-started/models), [chat completions](https://docs.sarvam.ai/api/token-factory/chat-completions), [pricing](https://docs.sarvam.ai/api/getting-started/pricing)
