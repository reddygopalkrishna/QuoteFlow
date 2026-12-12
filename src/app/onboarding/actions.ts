"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function createWorkspaceAction(formData: FormData) {
  const name = String(formData.get("workspace_name") ?? "").trim();
  if (name.length < 2 || name.length > 120) {
    redirect("/onboarding?message=Use%20a%20name%20between%202%20and%20120%20characters.");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_business_workspace", { workspace_name: name });
  if (error) redirect("/onboarding?message=Workspace%20could%20not%20be%20created.%20Please%20try%20again.");
  redirect("/");
}
