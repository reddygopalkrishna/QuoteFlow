import { z } from "zod";
import { suggestLines } from "@/lib/agent/run";
import { errorResponse, readJson, sameOrigin } from "@/lib/http";
import { activeCatalogue, workspaceAccess } from "@/lib/supabase/workspace";

const inputSchema = z.object({
  requestId: z.uuid(),
  retailer: z.string().trim().min(1).max(120),
  message: z.string().trim().min(2).max(5000),
  language: z.string().trim().min(1).max(40),
});

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { supabase, user, workspace } = await workspaceAccess();
    if (!user) return Response.json({ error: "Sign in to capture an enquiry." }, { status: 401 });
    if (!workspace) return Response.json({ error: "Create a workspace first." }, { status: 409 });
    const input = inputSchema.safeParse(await readJson(request));
    if (!input.success) return Response.json({ error: "Enter a retailer name and an enquiry of 2–5,000 characters." }, { status: 400 });
    const { requestId, retailer, message, language } = input.data;
    const { data: existing, error: findError } = await supabase.from("enquiries")
      .select("id").eq("id", requestId).eq("business_id", workspace.id).eq("created_by", user.id)
      .eq("retailer_name", retailer).eq("original_message", message).maybeSingle();
    if (findError) throw findError;
    if (existing) return Response.json({ id: existing.id });
    const products = await activeCatalogue(supabase, workspace.id);
    const suggestions = await suggestLines(message, language, products);
    const { data, error } = await supabase.rpc("save_enquiry", {
      workspace: workspace.id, enquiry: null, request_key: requestId, expected_revision: null,
      retailer, message, requested_language: language, suggestions,
    });
    if (error) throw error;
    return Response.json({ id: data }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
