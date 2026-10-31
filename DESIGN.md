# Design System: QuoteFlow

## 1. Visual Theme & Atmosphere

Design a confident, independent B2B operations product: calm, precise, and human. Use a balanced working density (6/10), slight asymmetry to direct attention (5/10), and restrained fluid motion (2/10). The product should feel like a capable sales desk, not a chatbot, fintech clone, or Paytm-branded surface.

## 2. Color Palette & Roles

- **Paper Canvas** (`#F7F5F1`) — application background.
- **Pure Surface** (`#FFFFFF`) — primary work surfaces.
- **Charcoal Ink** (`#242522`) — headings and primary content; never pure black.
- **Soft Graphite** (`#696A64`) — labels, metadata, supporting copy.
- **Quiet Border** (`#E4E1DA`) — dividers and input outlines.
- **Kiln Terracotta** (`#A9563F`) — the sole accent for primary actions, active navigation, and focus states; muted and below 80% saturation.
- **Review Amber** (`#8A5A1F`) — semantic review state only, not a second brand accent.
- **Success Green** (`#386B50`) — semantic completion state only.
- **Error Red** (`#A64137`) — blocking errors only.

No gradients, neon, or accent-colored glows. Semantic status colors never replace text labels.

## 3. Typography Rules

- **Display and UI:** Geist Sans — crisp, restrained hierarchy, controlled tracking.
- **Body:** Geist Sans — relaxed line height; keep explanatory text to roughly 65 characters per line.
- **Mono:** Geist Mono — SKUs, quantities, prices, timestamps, and structured values.
- Use weight and spacing instead of oversized headings. Serif type is not used in the dashboard.

## 4. Component Stylings

- **Buttons:** 44px minimum height; terracotta fill for one primary action; neutral outline for secondary actions; tactile 1px press; no glow.
- **Inputs:** label above, helper/error below, visible focus outline, transcript remains editable.
- **Data rows:** prefer fine dividers and alignment over nested cards. Highlight price/stock evidence inline beside each quote line.
- **Quote review:** customer-facing preview is visually distinct from internal evidence; always label `Draft · not sent` until approved.
- **Status:** pair label with icon/shape; review and blocked states explain the reason and next action.
- **Loaders:** content-shaped skeletons, no generic spinner-only state.
- **Empty states:** show how to add the first product/enquiry and offer clearly marked sample data.
- **Motion:** brief opacity/transform transitions for navigation and state changes; respect reduced-motion settings. No perpetual animation in work screens.

## 5. Layout Principles

- Maximum content width 1440px; desktop shell with a compact 224px navigation rail and a flexible work area.
- Enquiries screen uses a queue plus selected-case panel; detail view prioritizes source message, extracted items, verified business data, quote draft, then activity.
- Use asymmetric emphasis (roughly 40/60 queue-detail split) where it improves scanning; do not use three equal feature cards.
- Below 768px, collapse to a single column with full-screen enquiry detail. No horizontal overflow. Touch targets remain at least 44px.
- Keep language, status, and review affordances in predictable positions across screens.

## 6. Motion & Interaction

Use restrained CSS transitions on `transform` and `opacity`, 160–220ms, with ease-out curves. Keep loading states stable and avoid layout shifts. Preserve keyboard navigation, focus order, and reduced-motion preferences.

## 7. Screen Guidance for Stitch

Create: (1) overview/enquiry queue, (2) enquiry detail with editable source text and extracted order, (3) quote preview with product/stock/price evidence, policy checks, simulated-send approval, and event timeline, (4) catalogue list/import, (5) compact business policy settings. Use an electrical distributor only for realistic demo content; keep product identity and interface reusable across B2B verticals.

**Stitch prompt:** “Design a premium, independent B2B sales operations SaaS named QuoteFlow. It helps distributors process retailer orders. Build a 1440px desktop enquiry workspace with a compact navigation rail, an enquiry queue, and a selected order detail. Show an editable Telugu voice transcript with English operator interface, product mentions, quantities, candidate catalogue matches, verified stock and price, and a draft quote marked ‘Draft · not sent’. Include one ambiguous line that needs operator review, a follow-up task, an activity timeline, and a button that clearly marks sending as simulated. Use Paper Canvas #F7F5F1, white surfaces, Charcoal Ink #242522, one muted terracotta accent #A9563F, Geist typography, fine dividers, and clear data provenance. Include mobile single-column, empty, loading, error, and review-blocked states. Do not use Paytm colors/logos, AI purple/blue neon, gradients, chatbot-first layout, fake metrics, three equal cards, or generic placeholder company names.”

## 8. Anti-Patterns

Never use Paytm branding; AI purple/blue neon; pure black; gradients; glow shadows; emoji as interface decoration; Inter; generic serif dashboard typography; three equal horizontal cards; chatbot-only layouts; unexplained confidence percentages; fake traction/analytics; unlabelled sample values; or a send control that hides the simulated nature of the demo.
