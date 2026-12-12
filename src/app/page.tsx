import { redirect } from "next/navigation";
import { z } from "zod";
import Dashboard from "@/components/Dashboard";
import { getSiteOrigin, getSupabaseConfig } from "@/lib/supabase/config";
import {
  cleanSearch, listCatalogue, listEnquiries, listFollowUps, loadDeskSummary, loadEnquiry, productsById, workspaceAccess,
} from "@/lib/supabase/workspace";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }: {
  searchParams: Promise<{ view?: string; page?: string; enquiry?: string; status?: string; q?: string }>;
}) {
  if (!getSupabaseConfig()) redirect("/login");
  const { supabase, user, workspace } = await workspaceAccess();
  if (!user) redirect("/login");
  if (!workspace) redirect("/onboarding");
  const query = await searchParams;
  const view = query.view === "catalogue" || query.view === "follow-ups" ? query.view : "enquiries";
  const page = /^\d{1,5}$/.test(query.page ?? "") ? Math.max(1, Number(query.page)) : 1;
  const filters = view === "enquiries" ? ["shared", "approved", "quote_ready", "needs_review", "accepted", "declined"]
    : view === "follow-ups" ? ["due", "upcoming", "completed"] : ["archived"];
  const filter = filters.includes(query.status ?? "") ? query.status! : "";
  const search = cleanSearch(query.q);
  const now = new Date().toISOString();
  const empty = { rows: [], total: 0 };
  const [catalogue, summary, inbox, followUps] = await Promise.all([
    view === "catalogue" ? listCatalogue(supabase, workspace.id, page, search, filter !== "archived") : empty,
    view === "enquiries" ? loadDeskSummary(supabase, workspace.id) : null,
    view === "enquiries" ? listEnquiries(supabase, workspace.id, page, filter, search) : empty,
    view === "follow-ups" ? listFollowUps(supabase, workspace.id, page, filter, now) : empty,
  ]);
  const selectedId = query.enquiry ?? inbox.rows[0]?.id;
  const enquiry = view === "enquiries" && typeof selectedId === "string" && z.uuid().safeParse(selectedId).success
    ? await loadEnquiry(supabase, workspace, selectedId) : null;
  const lineProducts = enquiry && enquiry.status !== "approved"
    ? await productsById(supabase, workspace.id, enquiry.lines.flatMap((line) => line.productId ? [line.productId] : [])) : [];
  return <Dashboard workspace={workspace} catalogue={catalogue} summary={summary} inbox={inbox}
    followUps={followUps} view={view} enquiry={enquiry} lineProducts={lineProducts} page={page} filter={filter} search={search}
    voiceEnabled={Boolean(process.env.SARVAM_API_KEY)} now={now} siteOrigin={getSiteOrigin()} />;
}
