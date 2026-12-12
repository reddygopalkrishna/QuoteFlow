import { NextResponse } from "next/server";
import { sameOrigin } from "@/lib/http";
import { getSiteOrigin } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return new Response("Invalid request origin.", { status: 403 });
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  return NextResponse.redirect(new URL("/login", getSiteOrigin()), { status: 303 });
}
