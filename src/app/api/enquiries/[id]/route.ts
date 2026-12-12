import { z } from "zod";
import { errorResponse, readJson, sameOrigin } from "@/lib/http";
import { workspaceAccess } from "@/lib/supabase/workspace";

const revision = z.number().int().min(0);
const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("review"),
    revision,
    lines: z.array(z.object({
      mention: z.string().trim().min(1).max(200),
      product_id: z.uuid().nullable(),
      quantity: z.number().int().min(1).max(100000).nullable(),
    })).min(1).max(30),
  }),
  z.object({ action: z.enum(["approve", "share"]), revision }),
  z.object({ action: z.enum(["complete", "publish_link", "revoke_link"]) }),
  z.object({ action: z.literal("revise"), requestId: z.uuid() }),
  z.object({ action: z.literal("reschedule"), previousDue: z.iso.datetime({ offset: true }),
    localDue: z.iso.datetime({ local: true, precision: -1 }) }),

]);

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { supabase, user, workspace } = await workspaceAccess();
    if (!user) return Response.json({ error: "Sign in to update this enquiry." }, { status: 401 });
    if (!workspace) return Response.json({ error: "Workspace unavailable." }, { status: 404 });
    const { id } = await params;
    if (!z.uuid().safeParse(id).success) return Response.json({ error: "Enquiry unavailable." }, { status: 404 });
    const parsed = schema.safeParse(await readJson(request));
    if (!parsed.success) return Response.json({ error: "Check the product choices and whole-number quantities." }, { status: 400 });
    const input = parsed.data;
    const target = { workspace: workspace.id, enquiry: id };
    let result;
    switch (input.action) {
      case "review":
        result = await supabase.rpc("save_enquiry", {
          ...target, expected_revision: input.revision, request_key: null,
          retailer: null, message: null, requested_language: null, suggestions: input.lines,
        });
        break;
      case "revise":
        result = await supabase.rpc("revise_quote", { workspace: workspace.id, source_id: id, request_key: input.requestId });
        break;
      case "reschedule":
        result = await supabase.rpc("reschedule_follow_up", {
          ...target, previous_due: input.previousDue, workspace_due: input.localDue,
        });
        break;
      case "publish_link":
      case "revoke_link":
        result = await supabase.rpc("manage_quote_link", { ...target, action: input.action === "publish_link" ? "publish" : "revoke" });
        break;
      default:
        result = await supabase.rpc("transition_quote", {
          ...target, expected_revision: "revision" in input ? input.revision : null, action: input.action,
        });
    }
    const { error } = result;
    if (error) throw error;
    return Response.json({ ok: true, result: result.data });
  } catch (error) {
    return errorResponse(error);
  }
}
