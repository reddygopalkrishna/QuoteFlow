"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

function messageRedirect(message: string): never {
  redirect(`/login?message=${encodeURIComponent(message)}`);
}

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) messageRedirect("Enter your email and password.");

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) messageRedirect(error.message || "Sign-in failed. Check your details and try again.");
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    messageRedirect(error instanceof Error ? error.message : "Connection to authentication service failed. Please retry.");
  }

  redirect("/");
}

export async function signUpAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || password.length < 10) messageRedirect("Enter an email and a password with at least 10 characters.");

  let hasSession = false;
  try {
    const supabase = await createClient();
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${siteUrl}/auth/callback` },
    });
    if (error) messageRedirect(error.message);
    if (data.session) hasSession = true;
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    messageRedirect(error instanceof Error ? error.message : "Could not reach Supabase. Check your internet connection.");
  }

  if (hasSession) redirect("/onboarding");
  messageRedirect("Check your email to confirm your account, then sign in.");
}
