import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig } from "./config";
import type { CustomerQuote } from "@/lib/types";

export function customerQuoteClient() {
  const config = getSupabaseConfig();
  if (!config) return null;
  return createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
}

export async function getCustomerQuote(token: string) {
  const { data, error } = await customerQuoteClient()?.rpc("customer_quote", { access_token: token }) ?? {};
  if (error) throw error;
  const quote = data as CustomerQuote | null;
  return quote?.lines?.length ? quote : null;
}
