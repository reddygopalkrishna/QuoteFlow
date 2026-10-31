# Supabase setup

QuoteFlow uses Supabase Auth and Postgres with row-level security. The service-role key is not required by the web app.

## Create a project

1. Create or sign in to a Supabase account and create a project in your organization. Mumbai (`ap-south-1`) is the nearest listed region for this India-focused product.
2. Choose the plan and database password in the Supabase dashboard. Keep the database password in your password manager; QuoteFlow does not need it.
3. In **Project Settings → API**, copy the project URL and a publishable key (`sb_publishable_…`) or legacy anon key.
4. In **SQL Editor**, apply the migrations **in this order**:
   - `supabase/migrations/0001_quoteflow.sql` — tables, enums, RLS, membership helper
   - `supabase/migrations/0002_workspace_onboarding.sql` — workspace creation RPC, tightened policies
   - `supabase/migrations/0003_updated_at_triggers.sql` — auto-update triggers for `updated_at` columns
5. In **Authentication → URL Configuration**, keep the local Site URL at `http://localhost:3000` and allow `http://localhost:3000/auth/callback` as a redirect URL.
6. Copy `.env.example` to `.env.local` and fill these values locally:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SARVAM_API_KEY=YOUR_SARVAM_KEY
```

7. Restart `pnpm dev`, open `http://localhost:3000`, create an account, confirm its email if required, then create a workspace. The optional sample catalogue is fictional; clear the checkbox to start with an empty catalogue.

## Security notes

- Never add a service-role or secret key to `NEXT_PUBLIC_` variables, commit `.env.local`, or paste secrets into chat.
- Workspace setup and data access run as the signed-in user under RLS. Private membership-check functions support policy evaluation; workspace creation itself runs with caller permissions.
- Owners can import or change catalogue prices and stock. Workspace members can process enquiries and review quotes.
- Quote approval records internal approval only. No email, WhatsApp, or other customer message is sent.
- The Supabase management connector is not currently returning project tools in this chat. Once it is connected, it can list your organizations/projects and help verify migrations and RLS advisories.
