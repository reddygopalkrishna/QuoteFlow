import { NextResponse } from "next/server";
import { getSiteOrigin } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  const token = params.get("token_hash");
  const type = params.get("type");
  const origin = getSiteOrigin();
  const supabase = await createClient();
  const response = token && (type === "email" || type === "recovery")
    ? await supabase.auth.verifyOtp({ token_hash: token, type })
    : code ? await supabase.auth.exchangeCodeForSession(code) : null;
  if (response && !response.error) {
    return NextResponse.redirect(new URL(type === "recovery" || params.get("flow") === "recovery" ? "/login?mode=reset" : "/", origin));
  }
  return NextResponse.redirect(new URL("/login?message=This%20email%20link%20is%20invalid%20or%20has%20expired.", origin));
}
