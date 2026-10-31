"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createWorkspaceAction(formData: FormData) {
  const name = String(formData.get("workspace_name") ?? "").trim();
  if (name.length < 2 || name.length > 120) {
    redirect("/onboarding?message=Use%20a%20workspace%20name%20between%202%20and%20120%20characters.");
  }

  let businessId: string | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) redirect("/login");

    const { data, error } = await supabase.rpc("create_business_workspace", { workspace_name: name });
    if (error || !data) {
      redirect("/onboarding?message=Could%20not%20create%20the%20workspace.%20Apply%20the%20QuoteFlow%20database%20migrations%20first.");
    }
    businessId = data;

    if (formData.get("load_demo_catalogue") === "on") {
      const { error: seedError } = await supabase.rpc("seed_demo_catalogue", { target_business: businessId });
      if (seedError) {
        redirect("/onboarding?message=Workspace%20created,%20but%20the%20sample%20catalogue%20could%20not%20be%20loaded.");
      }
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("NEXT_REDIRECT")) throw error;
    redirect(`/onboarding?message=${encodeURIComponent(error instanceof Error ? error.message : "Error creating workspace.")}`);
  }

  redirect("/");
}
