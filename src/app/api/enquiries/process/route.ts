import { NextResponse } from "next/server";
import { z } from "zod";
import { runSalesAgent } from "@/lib/agent/run";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace } from "@/lib/supabase/workspace";
import type { Product } from "@/lib/types";

const requestSchema = z.object({ message: z.string().trim().min(2).max(5000), language: z.string().max(40).default("English"), retailer: z.string().trim().max(120).default("") });

async function processLive(message: string, language: string, retailer: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in to process an enquiry in your workspace." }, { status: 401 });
  const workspace = await getCurrentWorkspace(supabase);
  if (!workspace) return Response.json({ error: "Create a business workspace before processing enquiries." }, { status: 409 });
  const { data: rows, error: productError } = await supabase.from("products")
    .select("id, sku, name, aliases, unit, unit_price, stock_quantity")
    .eq("business_id", workspace.id).eq("active", true);
  if (productError) throw productError;
  const products: Product[] = (rows ?? []).map((row) => ({ id: row.id, sku: row.sku, name: row.name, aliases: row.aliases ?? [], unit: row.unit, price: Number(row.unit_price), stock: row.stock_quantity }));
  const result = await runSalesAgent(message, language, products);
  const { data: enquiry, error: enquiryError } = await supabase.from("enquiries").insert({
    business_id: workspace.id,
    created_by: user.id,
    retailer_name: retailer || "New retailer",
    source: "manual",
    original_message: message,
    language: result.extraction.language,
    status: result.status === "Quote ready" ? "quote_ready" : "needs_review",
    reply_draft: result.reply,
  }).select("id").single();
  if (enquiryError) throw enquiryError;

  const lineRows = result.extraction.items.map((item, index) => {
    const line = result.lines[index];
    return { enquiry_id: enquiry.id, raw_mention: item.mention, quantity: item.quantity, requested_unit: item.unit, product_id: line?.product?.id ?? null, resolution_state: line?.status ?? "unknown" };
  });
  const { data: policy } = await supabase.from("policies").select("follow_up_hours").eq("business_id", workspace.id).maybeSingle();
  const followUpDueAt = result.status === "Quote ready" ? new Date(Date.now() + (policy?.follow_up_hours ?? 24) * 60 * 60 * 1000).toISOString() : undefined;

  const writes = await Promise.all([
    lineRows.length ? supabase.from("enquiry_lines").insert(lineRows) : Promise.resolve({ error: null }),
    supabase.from("quotes").insert({ business_id: workspace.id, enquiry_id: enquiry.id, status: result.status === "Quote ready" ? "ready" : "draft", currency: workspace.currency, subtotal: result.total }).select("id").single(),
    supabase.from("activities").insert(result.activity.map((label) => ({ business_id: workspace.id, enquiry_id: enquiry.id, actor: user.id, event_type: label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 80), details: { label } }))),
    supabase.from("agent_runs").insert({ business_id: workspace.id, enquiry_id: enquiry.id, provider: result.provider, model: result.provider === "sarvam-105b" ? "sarvam-105b" : "demo-parser", state: "completed", completed_at: new Date().toISOString() }),
    followUpDueAt ? supabase.from("follow_up_tasks").insert({ business_id: workspace.id, enquiry_id: enquiry.id, due_at: followUpDueAt, status: "open", assigned_to: user.id }) : Promise.resolve({ error: null }),
  ]);
  const writeError = writes.find((write) => write.error)?.error;
  if (writeError) throw writeError;
  const quoteResponse = writes[1];
  const quoteId = "data" in quoteResponse ? quoteResponse.data?.id as string | undefined : undefined;
  const quoteRows = result.lines.filter((line) => line.product && line.lineTotal !== null).map((line) => ({ quote_id: quoteId, product_id: line.product!.id, product_name_snapshot: line.product!.name, sku_snapshot: line.product!.sku, quantity: line.quantity, unit: line.unit, unit_price_snapshot: line.product!.price, line_total: line.lineTotal }));
  if (quoteId && quoteRows.length) {
    const { error } = await supabase.from("quote_lines").insert(quoteRows);
    if (error) throw error;
  }
  return Response.json({ ...result, enquiryId: enquiry.id, followUpDueAt });
}

export async function POST(request: Request) {
  try {
    const input = requestSchema.parse(await request.json());
    if (isSupabaseConfigured()) return await processLive(input.message, input.language, input.retailer);
    const result = await runSalesAgent(input.message, input.language);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof z.ZodError ? "Please enter an enquiry with at least one product or request." : "We couldn't process this enquiry. Your text is still available to retry.";
    return NextResponse.json({ error: message }, { status: error instanceof z.ZodError ? 400 : 500 });
  }
}
