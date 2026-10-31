import Link from "next/link";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { signInAction, signUpAction } from "@/app/login/actions";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  if (!isSupabaseConfigured()) return <main className="auth-page"><section className="auth-card"><a className="brand auth-brand" href="/"><span className="brand-mark">q</span><span>quoteflow<span className="brand-period">.</span></span></a><h1>Connect your workspace</h1><p>Add the Supabase project URL and publishable key to `.env.local` to enable account sign-in.</p><Link className="primary-button auth-link" href="/">Open the demo workspace <span>→</span></Link></section></main>;
  const { message } = await searchParams;
  return <main className="auth-page"><section className="auth-card"><a className="brand auth-brand" href="/"><span className="brand-mark">q</span><span>quoteflow<span className="brand-period">.</span></span></a><div className="eyebrow">DISTRIBUTION SALES WORKSPACE</div><h1>Welcome back</h1><p>Sign in to continue, or create an account to set up your business workspace.</p>{message && <div className="auth-message" role="status">{message}</div>}<form action={signInAction} className="auth-form"><label>Email<input name="email" type="email" autoComplete="email" required /></label><label>Password<input name="password" type="password" autoComplete="current-password" required /></label><button className="primary-button" type="submit">Sign in <span>→</span></button></form><div className="auth-divider">NEW TO QUOTEFLOW?</div><form action={signUpAction} className="auth-form"><label>Create account email<input name="email" type="email" autoComplete="email" required /></label><label>Create password<input name="password" type="password" minLength={10} autoComplete="new-password" required /></label><button className="secondary-button" type="submit">Create account</button></form><Link className="auth-back" href="/">Back to demo workspace</Link></section></main>;
}
