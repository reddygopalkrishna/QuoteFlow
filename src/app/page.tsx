import { redirect } from "next/navigation";
import Dashboard from "@/components/Dashboard";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace, loadWorkspaceSnapshot } from "@/lib/supabase/workspace";

export default async function Home() {
  if (!isSupabaseConfigured()) return <Dashboard />;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const workspace = await getCurrentWorkspace(supabase);
  if (!workspace) redirect("/onboarding");
  const snapshot = await loadWorkspaceSnapshot(supabase, workspace);
  return <Dashboard mode="live" workspaceName={workspace.name} workspaceRole={workspace.role} initialProducts={snapshot.products} initialEnquiries={snapshot.enquiries} />;
}
