import { redirect } from "next/navigation";
import { z } from "zod";
import Dashboard from "@/components/Dashboard";
import { getSupabaseConfig } from "@/lib/supabase/config";
import { activeCatalogue, listEnquiries, listFollowUps, loadEnquiry, workspaceAccess } from "@/lib/supabase/workspace";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: {
  searchParams: Promise<{ view?: string; page?: string; enquiry?: string; status?: string }>;
}) {
  if (!getSupabaseConfig()) redirect("/login");
  const { supabase, user, workspace } = await workspaceAccess();
  if (!user) redirect("/login");
  if (!workspace) redirect("/onboarding");
  const query = await searchParams;
  const view = query.view === "catalogue" || query.view === "follow-ups" ? query.view : "enquiries";
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const filter = ["shared", "approved", "quote_ready", "needs_review"].includes(query.status ?? "") ? query.status : undefined;
  const [products, inbox, followUps] = await Promise.all([
    view === "follow-ups" ? [] : activeCatalogue(supabase, workspace.id),
    view === "enquiries" ? listEnquiries(supabase, workspace.id, page, filter) : { rows: [], total: 0 },
    view === "follow-ups" ? listFollowUps(supabase, workspace.id, page) : { rows: [], total: 0 },
  ]);
  const selectedId = typeof query.enquiry === "string" ? query.enquiry : inbox.rows[0]?.id;
  const enquiry = view === "enquiries" && z.uuid().safeParse(selectedId).success
    ? await loadEnquiry(supabase, workspace, selectedId!) : null;
  return <Dashboard workspace={workspace} products={products} inbox={inbox}
    followUps={followUps} view={view} enquiry={enquiry} page={page} filter={filter}
    voiceEnabled={Boolean(process.env.SARVAM_API_KEY)} />;
}
