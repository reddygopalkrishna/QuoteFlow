# Testing

```sh
pnpm install --frozen-lockfile
pnpm db:start
pnpm typecheck
pnpm test
pnpm build
pnpm exec playwright install chromium
pnpm test:e2e
```

Playwright runs against the standalone production build on port 3100 with the local Supabase stack. It creates isolated accounts and workspaces, uses fresh CSV data, and runs in desktop and mobile Chromium profiles. Cloud API credentials are unnecessary for this suite. Set `CHROME_PATH` to override the bundled Chromium executable.

The suite checks email confirmation and password recovery through Mailpit, text capture, catalogue matching, unavailable stock, quote approval and sharing controls, follow-up completion, persisted price snapshots, repricing after catalogue changes, and tenant boundaries. Provider failure is exercised by unit tests. Actual WhatsApp delivery takes place in the customer's conversation.

The suite also exercises a 1,201-SKU catalogue, individual product edits and archival, revoked buyer links, retailer decisions, and quote revisions. Axe checks cover the shared-quote workspace and the mobile retailer quotation.
