"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSiteOrigin } from "@/lib/supabase/config";

function withMessage(mode: string, message: string): never {
  redirect(`/login?${new URLSearchParams({ mode, message })}`);
}

export async function signInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!z.email().safeParse(email).success || !password) withMessage("signin", "Enter your email and password.");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) withMessage("signin", error.code === "email_not_confirmed" ? "Confirm your email before signing in." : "Sign-in failed. Check your details or reset your password.");
  redirect("/");
}

export async function signUpAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!z.email().safeParse(email).success || password.length < 10) withMessage("signup", "Enter a valid email and a password with at least 10 characters.");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${getSiteOrigin()}/auth/callback` } });
  if (error) withMessage("signup", "Could not create the account. Check the details or try again in a few minutes.");
  if (data.session) redirect("/onboarding");
  withMessage("signin", "Check your inbox for a confirmation link.");
}

export async function forgotPasswordAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!z.email().safeParse(email).success) withMessage("forgot", "Enter a valid email address.");
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${getSiteOrigin()}/auth/callback?flow=recovery` });
  withMessage("signin", "If that address has an account, you’ll receive a password reset link.");
}

export async function updatePasswordAction(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  if (password.length < 10) withMessage("reset", "Use a password with at least 10 characters.");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) withMessage("reset", "Could not reset your password. Request a new link and try again.");
  redirect("/");
}

export async function resendConfirmationAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!z.email().safeParse(email).success) withMessage("resend", "Enter a valid email address.");
  const supabase = await createClient();
  await supabase.auth.resend({ email, type: "signup", options: { emailRedirectTo: `${getSiteOrigin()}/auth/callback` } });
  withMessage("signin", "If your account needs confirmation, check your inbox for a new link.");
}
