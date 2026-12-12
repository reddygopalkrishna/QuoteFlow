import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthLayout } from "@/components/AuthLayout";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { forgotPasswordAction, resendConfirmationAction, signInAction, signUpAction, updatePasswordAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string; mode?: string }> }) {
  if (!getSupabaseConfig()) return <AuthLayout title="QuoteFlow is unavailable" description="The workspace service is being configured. Try again later." />;
  const { message, mode } = await searchParams;
  const reset = mode === "reset";
  if (reset) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login?mode=forgot");
  }
  const signUp = mode === "signup";
  const forgot = mode === "forgot";
  const resend = mode === "resend";
  const title = reset ? "Set a new password" : forgot ? "Reset your password" : resend ? "Resend confirmation" : signUp ? "Create an account" : "Sign in to QuoteFlow";
  const action = reset ? updatePasswordAction : forgot ? forgotPasswordAction : resend ? resendConfirmationAction : signUp ? signUpAction : signInAction;
  const description = reset ? "Choose a password with at least 10 characters." : forgot ? "We’ll email you a reset link." : resend ? "Request a fresh link to verify your email." : signUp ? "Use your work email to get started." : "Open your workspace to manage quotes and follow-ups.";
  return <AuthLayout title={title} description={description} message={typeof message === "string" ? message : undefined}>
    <form action={action} className="auth-form">
      {!reset && <label>Work email<input name="email" type="email" autoComplete="email" required /></label>}
      {!forgot && !resend && <label>Password<input name="password" type="password" minLength={reset || signUp ? 10 : undefined} autoComplete={reset || signUp ? "new-password" : "current-password"} required /></label>}
      <button className="primary-button" type="submit">{reset ? "Save password" : forgot ? "Send reset link" : resend ? "Send confirmation link" : signUp ? "Create account" : "Sign in"}</button>
    </form>
    <div className="auth-links">
      {signUp || forgot || resend ? <Link href="/login">Back to sign in</Link> : !reset && <>
        <Link href="/login?mode=signup">Create an account</Link><Link href="/login?mode=forgot">Forgot password?</Link><Link href="/login?mode=resend">Resend confirmation</Link>
      </>}
    </div>
  </AuthLayout>;
}
