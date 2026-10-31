import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace } from "@/lib/supabase/workspace";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to update this follow-up." }, { status: 401 });
  const workspace = await getCurrentWorkspace(supabase);
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  const { data: task, error: findError } = await supabase.from("follow_up_tasks").select("id").eq("enquiry_id", id).eq("business_id", workspace.id).eq("status", "open").maybeSingle();
  if (findError) return NextResponse.json({ error: "Could not load this follow-up." }, { status: 500 });
  if (!task) return NextResponse.json({ error: "Open follow-up not found." }, { status: 404 });
  const [update, activity] = await Promise.all([
    supabase.from("follow_up_tasks").update({ status: "done" }).eq("id", task.id),
    supabase.from("activities").insert({ business_id: workspace.id, enquiry_id: id, actor: user.id, event_type: "follow_up_completed", details: { label: "Operator completed follow-up task" } }),
  ]);
  if (update.error || activity.error) return NextResponse.json({ error: "Could not complete this follow-up." }, { status: 500 });
  return NextResponse.json({ status: "done" });
}
