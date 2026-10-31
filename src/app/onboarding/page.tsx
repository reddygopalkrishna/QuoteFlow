import { redirect } from "next/navigation";
import { createWorkspaceAction } from "@/app/onboarding/actions";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: membership } = await supabase.from("memberships").select("business_id").limit(1).maybeSingle();
  if (membership) redirect("/");
  const { message } = await searchParams;
  return <main className="auth-page"><section className="auth-card"><a className="brand auth-brand" href="/"><span className="brand-mark">q</span><span>quoteflow<span className="brand-period">.</span></span></a><div className="eyebrow">FIRST, YOUR BUSINESS</div><h1>Set up your workspace</h1><p>Use the name your sales team recognizes. You can update it later.</p>{message && <div className="auth-message" role="alert">{message}</div>}<form action={createWorkspaceAction} className="auth-form"><label>Business or team name<input name="workspace_name" required minLength={2} maxLength={120} placeholder="e.g. Suryan Electrical Supply" /></label><label className="checkbox-label"><input name="load_demo_catalogue" type="checkbox" defaultChecked />Load the sample electrical catalogue so you can try the flow</label><button className="primary-button" type="submit">Create workspace <span>→</span></button></form><p className="auth-footnote">The sample catalogue is fictional. You can replace it with your own products and pricing.</p></section></main>;
}
