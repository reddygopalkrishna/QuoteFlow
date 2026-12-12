import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";

export default async function localMailReady() {
  const supabase = createClient(process.env.E2E_SUPABASE_URL!, process.env.E2E_SUPABASE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const mailpit = process.env.E2E_MAILPIT_URL;
  const addresses = new Set<string>();
  for (let attempt = 0; attempt < 3; attempt++) {
    const email = `mail-readiness-${randomUUID()}@example.com`;
    addresses.add(email);
    const { error } = await supabase.auth.signUp({
      email, password: randomUUID(), options: { emailRedirectTo: "http://127.0.0.1:3100/auth/callback" },
    });
    if (error) throw new Error(`Local Supabase mail readiness failed: ${error.code ?? error.status}`);

    for (let poll = 0; poll < 8; poll++) {
      const response = await fetch(`${mailpit}/api/v1/messages?limit=20`);
      if (response.ok) {
        const { messages } = await response.json() as { messages: { To: { Address: string }[] }[] };
        if (messages.some((message) => message.To.some(({ Address }) => addresses.has(Address)))) return;
      }
      await setTimeout(500);
    }
  }
  throw new Error("Local Auth could not deliver a confirmation message to Mailpit.");
}
