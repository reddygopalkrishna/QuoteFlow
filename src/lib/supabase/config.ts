export function getSupabaseConfig() {
  const url = (process.env.QUOTEFLOW_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL)?.trim();
  const key = (process.env.QUOTEFLOW_SUPABASE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)?.trim();
  return url && key ? { url, key } : null;
}

export function getSiteOrigin() {
  const value = process.env.QUOTEFLOW_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL;
  return value ? new URL(value).origin : "http://127.0.0.1:3000";
}
