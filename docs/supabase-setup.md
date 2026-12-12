# Deployment runbook

## Provision Supabase

1. Create or select a Supabase project for QuoteFlow. Configure backups according to your retention needs.
2. From the repository, link the project and apply the migrations. The local `supabase/config.toml` controls the local stack.

   ```sh
   pnpm dlx supabase@3.6.0 login
   pnpm dlx supabase@3.6.0 link --project-ref YOUR_PROJECT_REF
   pnpm dlx supabase@3.6.0 db push --remote --dry-run
   pnpm dlx supabase@3.6.0 db push --remote
   pnpm dlx supabase@3.6.0 migration list --remote
   ```

   For an older workspace set up through the SQL editor, inspect the existing schema and reconcile the applied migration versions with the CLI migration history before pushing.

3. In **Authentication → URL Configuration**, set **Site URL** to your canonical app origin and allow its `/auth/callback` URL. Allow the recovery URL with the `flow=recovery` query when using the provider's default recovery link. Keep separate origins for distinct app environments.
4. Enable email confirmation and configure a production SMTP sender. Supabase's built-in mail service is intended for restricted development use. Set up confirmation and recovery templates that use a token hash so links can be opened from a different browser.

   - **Confirm signup** link target is `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email`.
   - **Reset password** link target is `{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery`.

   [Supabase SMTP configuration](https://supabase.com/docs/guides/auth/auth-smtp), [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

## Deploy the web app

### Vercel

Import this repository, select the Next.js preset and Node.js 24, and enter the runtime variables listed in the [README](../README.md#deploy). Deploy the `main` branch. Set `QUOTEFLOW_SITE_URL` to the production domain and redeploy after any configuration change. [Vercel CLI deployment](https://vercel.com/docs/projects/deploy-from-cli)

### Container host

```sh
docker build -t quoteflow:1.1.0 .
docker run --env-file /secure/path/quoteflow.env -p 3000:3000 quoteflow:1.1.0
```

Terminate TLS at the load balancer and forward the app origin. Use `/api/health` as an origin readiness probe. It returns HTTP 200 when the app can reach Supabase Auth.

## Verify the deployment

1. Confirm `/api/health` returns `{"status":"ready"}` over HTTPS. Check that a signed-out visit to `/` opens sign in.
2. Sign up with a controlled address and verify that the confirmation email lands and returns to the intended origin. Confirm password recovery works as well.
3. Create an isolated workspace, import a small catalogue, and capture a controlled retailer request. Prepare and approve it. Confirm print and copy, then open a customer quote link in a signed-out browser and record a response.
4. Record sharing and complete the follow-up. Refresh and verify it stays complete. Check that a second workspace cannot open the enquiry URL.
5. Enable Sarvam only if needed for the workspace. Verify a short recording and check usage in the provider dashboard.

Review the [Supabase migration guide](https://supabase.com/docs/guides/deployment/database-migrations) before applying changes to an existing production project.
