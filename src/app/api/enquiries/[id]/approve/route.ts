import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace } from "@/lib/supabase/workspace";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to approve this quote." }, { status: 401 });
  const workspace = await getCurrentWorkspace(supabase);
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const { data: enquiry, error: findError } = await supabase.from("enquiries").select("id, status").eq("id", id).eq("business_id", workspace.id).maybeSingle();
  if (findError) return NextResponse.json({ error: "Could not load this enquiry." }, { status: 500 });
  if (!enquiry) return NextResponse.json({ error: "Enquiry not found." }, { status: 404 });
  if (enquiry.status !== "quote_ready") return NextResponse.json({ error: "Only a quote with all lines resolved can be approved." }, { status: 409 });

  const now = new Date().toISOString();
  const [enquiryUpdate, quoteUpdate, activityInsert] = await Promise.all([
    supabase.from("enquiries").update({ status: "approved" }).eq("id", id).eq("business_id", workspace.id),
    supabase.from("quotes").update({ status: "approved", approved_by: user.id, approved_at: now }).eq("enquiry_id", id).eq("business_id", workspace.id),
    supabase.from("activities").insert({ business_id: workspace.id, enquiry_id: id, actor: user.id, event_type: "quote_approved", details: { label: "Quote approved by workspace member. No external message sent." } }),
  ]);
  const error = enquiryUpdate.error ?? quoteUpdate.error ?? activityInsert.error;
  if (error) return NextResponse.json({ error: "Could not save approval. Please retry." }, { status: 500 });
  return NextResponse.json({ status: "Approved" });
}
