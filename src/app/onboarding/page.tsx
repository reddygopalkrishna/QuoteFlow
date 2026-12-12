import { redirect } from "next/navigation";
import { createWorkspaceAction } from "@/app/onboarding/actions";
import { AuthLayout } from "@/components/AuthLayout";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { workspaceAccess } from "@/lib/supabase/workspace";

export const dynamic = "force-dynamic";

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  if (!getSupabaseConfig()) redirect("/login");
  const { user, workspace } = await workspaceAccess();
  if (!user) redirect("/login");
  if (workspace) redirect("/");
  const { message } = await searchParams;
  return <AuthLayout title="Create your workspace" description="Set up your distributor sales desk, then import your catalogue." message={message}>
    <form action={createWorkspaceAction} className="auth-form">
      <label>Business name<input name="workspace_name" required minLength={2} maxLength={120} autoComplete="organization" /></label>
      <button className="primary-button" type="submit">Create workspace</button>
    </form>
  </AuthLayout>;
}
