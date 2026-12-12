import type { CatalogueProduct, Enquiry, Product, QuoteLink } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";

type DatabaseClient = Awaited<ReturnType<typeof createClient>>;
export type Workspace = { id: string; name: string; currency: string; timezone: string; role: "owner" | "operator" };

export async function getCurrentWorkspace(supabase: DatabaseClient, userId: string): Promise<Workspace | null> {
  const { data, error } = await supabase.from("memberships")
    .select("role, businesses ( id, name, currency, timezone )")
    .eq("user_id", userId).order("created_at").order("business_id").limit(1).maybeSingle();
  if (error) throw error;
  const business = Array.isArray(data?.businesses) ? data.businesses[0] : data?.businesses;
  return business ? { ...business, role: data!.role } : null;
}

export async function workspaceAccess() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const workspace = user ? await getCurrentWorkspace(supabase, user.id) : null;
  return { supabase, user, workspace };
}

const productFields = "id, sku, name, aliases, unit, unit_price, stock_quantity, active, updated_at" as const;

type ProductRow = {
  id: string; sku: string; name: string; aliases: string[]; unit: string;
  unit_price: string | number; stock_quantity: number; active: boolean; updated_at: string;
};

function productRecord(row: ProductRow): CatalogueProduct {
  return {
    id: row.id, sku: row.sku, name: row.name, aliases: row.aliases, unit: row.unit,
    price: Number(row.unit_price), stock: row.stock_quantity, active: row.active, updatedAt: row.updated_at,
  };
}

export function cleanSearch(value: unknown) {
  return typeof value === "string" ? value.replace(/[\x00-\x1f\x7f]/g, " ").trim().slice(0, 120) : "";
}

function containsSearch(value: string) {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

export async function listCatalogue(supabase: DatabaseClient, workspace: string, page: number, search: string, active = true, limit = pageSize) {
  let query = supabase.from("products").select(productFields, { count: "exact" })
    .eq("business_id", workspace).eq("active", active);
  if (search) query = query.ilike("search_text", containsSearch(search));
  const { data, error, count } = await query.order("name").order("id").range((page - 1) * limit, page * limit - 1);
  if (error && error.code !== "PGRST103") throw error;
  return { rows: (data ?? []).map(productRecord), total: count ?? 0 };
}

export async function productsById(supabase: DatabaseClient, workspace: string, ids: string[]): Promise<Product[]> {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("products").select(productFields)
    .eq("business_id", workspace).eq("active", true).in("id", ids);
  if (error) throw error;
  return data.map(productRecord);
}

export async function catalogueCandidates(supabase: DatabaseClient, workspace: string, mentions: string[]): Promise<Product[]> {
  if (!mentions.length) return [];
  const { data, error } = await supabase.rpc("catalogue_candidates", { workspace, mentions }).select(productFields);
  if (error) throw error;
  return Array.isArray(data) ? data.map(productRecord) : [];
}

export type DeskSummary = { hasCatalogue: boolean; review: number; ready: number; toShare: number; due: number };

export async function loadDeskSummary(supabase: DatabaseClient, workspace: string): Promise<DeskSummary> {
  const { data, error } = await supabase.rpc("sales_desk_summary", { workspace });
  if (error) throw error;
  return data;
}

const summaryFields = "id, retailer_name, status, original_message, created_at, shared_at, customer_response, parent_enquiry_id" as const;
export const pageSize = 25;

export function displayStatus(status: string, sharedAt: string | null): Enquiry["status"] {
  if (sharedAt || status === "approved" || status === "follow_up_due") return "approved";
  return status === "quote_ready" ? "quote_ready" : "needs_review";
}

export async function listEnquiries(supabase: DatabaseClient, workspace: string, page: number, filter?: string, search = "") {
  let query = supabase.from("enquiries").select(summaryFields, { count: "exact" }).eq("business_id", workspace);
  if (search) query = query.ilike("search_text", containsSearch(search));
  if (filter === "accepted" || filter === "declined") query = query.eq("customer_response", filter);
  if (filter === "shared") query = query.not("shared_at", "is", null);
  if (filter === "approved") query = query.in("status", ["approved", "follow_up_due"]).is("shared_at", null);
  if (filter === "quote_ready") query = query.eq("status", filter);
  if (filter === "needs_review") query = query.in("status", ["new", "processing", "needs_review"]);
  const { data, error, count } = await query.order("created_at", { ascending: false }).order("id")
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error && error.code !== "PGRST103") throw error;
  return {
    total: count ?? 0,
    rows: (data ?? []).map((row) => ({
      id: row.id, retailer: row.retailer_name, message: row.original_message,
      createdAt: row.created_at, sharedAt: row.shared_at, response: row.customer_response as QuoteLink["response"], status: displayStatus(row.status, row.shared_at),
    })),
  };
}
export type EnquirySummary = Awaited<ReturnType<typeof listEnquiries>>["rows"][number];

export async function listFollowUps(supabase: DatabaseClient, workspace: string, page: number, filter: string, now: string) {
  let query = supabase.from("follow_up_tasks")
    .select("id, enquiry_id, due_at, status, enquiries!inner ( retailer_name, shared_at )", { count: "exact" })
    .eq("business_id", workspace).eq("status", filter === "completed" ? "done" : "open")
    .not("enquiries.shared_at", "is", null);
  if (filter === "due") query = query.lte("due_at", now);
  if (filter === "upcoming") query = query.gt("due_at", now);
  const { data, error, count } = await query.order("due_at", { ascending: filter !== "completed" }).order("id")
    .range((page - 1) * pageSize, page * pageSize - 1);
  if (error && error.code !== "PGRST103") throw error;
  return {
    total: count ?? 0,
    rows: (data ?? []).map((row) => ({
      id: row.id, enquiryId: row.enquiry_id, dueAt: row.due_at, status: row.status,
      dueNow: row.status === "open" && new Date(row.due_at).getTime() <= new Date(now).getTime(),
      retailer: (Array.isArray(row.enquiries) ? row.enquiries[0] : row.enquiries).retailer_name,
    })),
  };
}
export type FollowUp = Awaited<ReturnType<typeof listFollowUps>>["rows"][number];

export async function loadEnquiry(supabase: DatabaseClient, workspace: Workspace, id: string): Promise<Enquiry | null> {
  const { data: row, error } = await supabase.from("enquiries")
    .select(`${summaryFields}, revision, language`).eq("business_id", workspace.id).eq("id", id).maybeSingle();
  if (error) throw error;
  if (!row) return null;
  const [lines, quote, tasks, events, link] = await Promise.all([
    supabase.from("enquiry_lines").select("id, raw_mention, quantity, product_id, resolution_state").eq("enquiry_id", id).order("position").order("created_at").order("id"),
    supabase.from("quotes").select("id, currency, subtotal, approved_at, quote_lines ( position, sku_snapshot, product_name_snapshot, quantity, unit, unit_price_snapshot, line_total )").eq("business_id", workspace.id).eq("enquiry_id", id).maybeSingle(),
    supabase.from("follow_up_tasks").select("due_at, status").eq("business_id", workspace.id).eq("enquiry_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("activities").select("id, event_type, details, created_at").eq("business_id", workspace.id).eq("enquiry_id", id).order("created_at", { ascending: false }).limit(100),
    row.status === "approved"
      ? supabase.rpc("quote_link_info", { workspace: workspace.id, enquiry: id })
      : { data: null, error: null },
  ]);
  const readError = lines.error ?? quote.error ?? tasks.error ?? events.error ?? link.error;
  if (readError) throw readError;
  return {
    id,
    retailer: row.retailer_name,
    message: row.original_message,
    language: row.language,
    revision: row.revision,
    status: displayStatus(row.status, row.shared_at),
    subtotal: Number(quote.data?.subtotal ?? 0),
    currency: quote.data?.currency ?? workspace.currency,
    createdAt: row.created_at,
    approvedAt: quote.data?.approved_at ?? null,
    sharedAt: row.shared_at,
    lines: (lines.data ?? []).map((line) => ({
      id: line.id, mention: line.raw_mention, quantity: line.quantity,
      productId: line.product_id, state: line.resolution_state as Enquiry["lines"][number]["state"],
    })),
    pricedLines: (quote.data?.quote_lines ?? []).map((line) => ({
      position: line.position, sku: line.sku_snapshot, name: line.product_name_snapshot, quantity: line.quantity,
      unit: line.unit, price: Number(line.unit_price_snapshot), amount: Number(line.line_total),
    })).sort((left, right) => left.position - right.position),
    activities: (events.data ?? []).map((event) => ({
      id: event.id, label: event.details?.label ?? event.event_type.replaceAll("_", " "), at: event.created_at,
    })),
    quoteLink: link.data as QuoteLink | null,
    parentEnquiryId: row.parent_enquiry_id,
    followUp: row.shared_at && tasks.data ? { dueAt: tasks.data.due_at, status: tasks.data.status } : null,
  };
}
