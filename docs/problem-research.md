# Product research

Updated December 2026

## The problem

A distributor receives a message such as “need 12 bulbs and four fans, can you deliver Friday?” The sales desk has to identify the retailer and exact SKUs, confirm unit and quantity, check price and available stock, and send an estimate. That information may be spread across a chat thread, a spreadsheet and billing software. When a detail is unclear, staff need a way to resolve it and pick up the conversation later.

The initial buyer is an Indian small or midsize distributor with a SKU catalogue, repeat retailer orders, and a sales desk that already uses WhatsApp or takes orders over the phone. The first workflow fits businesses that can export price and available stock as CSV. Electrical distribution is a useful pilot because variants such as wattage and pack size materially change a quote.

## What the evidence supports

- An interview and ethnographic study describes how businesses in India adopt WhatsApp for customer and business workflows. Meta's India updates corroborate the use of messaging as a customer channel. Neither source measures order-entry errors or quote turnaround for distributors. [Academic field study](https://arxiv.org/abs/2404.16124), [Meta India product announcement](https://about.fb.com/news/2025/09/bringing-new-tools-to-help-businesses-boost-engagement-customer-support-and-discoverability/)
- IndiaMART's prospectus documents a B2B request-for-quote flow where buyers provide product descriptions and estimated quantities. The marketplace helps connect buyers and suppliers. [IndiaMART prospectus, page 164](https://d2un9pqbzgw43g.cloudfront.net/main/IndiaMart-RHP.pdf#page=164)
- Quotation and sharing are established features in billing tools such as Vyapar. Meta offers WhatsApp automation for general customer conversations. QuoteFlow's hypothesis is that converting the original request into reviewed SKU lines and keeping a follow-up with the quote is valuable as its own daily workflow. [Vyapar estimates](https://vyaparapp.in/guides/create-estimate-quotation-in-vyapar-app), [Meta Business AI](https://about.fb.com/news/2026/05/introducing-business-ai-on-whatsapp-for-small-businesses-in-india/)

## Product decisions

| Workflow need | Product decision |
| --- | --- |
| Preserve the buyer's wording | Store the original enquiry next to editable lines. Accept pasted text and optionally transcribe audio. |
| Handle aliases, variants and uncertain quantities | Suggest catalogue lines and have staff confirm each SKU and quantity. Staff can enter lines manually. |
| Quote from business records | Import CSV by SKU. Calculate amounts in the database and recheck price and stock at approval. |
| Send in the existing conversation | Provide a printable quote and copyable text. Open WhatsApp with the quote for the operator to send. Record when the operator confirms sharing. |
| See whether the retailer is ready to proceed | Use an optional revocable customer link, with acceptance or decline recorded in the quote desk. |
| Follow up at the right time | Create a task after recorded sharing, surface due work, and let staff reschedule the next contact. |

## Pilot measurement

Recruit three to five distributor sales desks with their consent. Ask each to walk through their last three orders and observe live requests where possible. Compare median time from receipt to shared quote, percentage of requests that need corrections, and percentage of reminders completed by the due date. Customer interviews, willingness to pay, and measured productivity impact remain open.

## First customer and operating metric

Start with distributors receiving repeat SKU-based requests from retailers and who can keep CSV price and stock records current. A buyer can respond from the same conversation without creating an account. Quotation acceptance is familiar from accounting products, so the product's opportunity lies before and around that step: capture, SKU resolution, and the operator's next action. [Zoho Books customer portal](https://www.zoho.com/in/books/help/customer-portal/)

For a pilot, track the share of enquiries turned into an approved quote on the same business day, the share that receive a recorded buyer decision, and the share of due follow-ups completed on time. Review exceptions with operators before prioritizing inventory integrations, seat management, or further automation.
