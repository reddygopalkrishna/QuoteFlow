"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { customerQuoteClient } from "@/lib/supabase/public-quotes";

export async function recordQuoteResponse(token: string, form: FormData) {
  if (!z.uuid().safeParse(token).success) redirect("/q/unavailable");
  const choice = form.get("choice");
  if (choice !== "accepted" && choice !== "declined") redirect(`/q/${token}`);
  const supabase = customerQuoteClient();
  const { error } = await supabase?.rpc("respond_to_quote", { access_token: token, choice }) ?? {};
  redirect(error && error.code !== "PT409" ? `/q/${token}?retry=1` : `/q/${token}`);
}
