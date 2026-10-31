import type { Enquiry, Product, QuoteLine } from "@/lib/types";

export type Workspace = { id: string; name: string; currency: string; timezone: string; role: "owner" | "operator" };

export async function getCurrentWorkspace(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>): Promise<Workspace | null> {
  const { data } = await supabase
    .from("memberships")
    .select("business_id, role, businesses ( id, name, currency, timezone )")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const business = Array.isArray(data.businesses) ? data.businesses[0] : data.businesses;
  if (!business) return null;
  return { id: business.id, name: business.name, currency: business.currency, timezone: business.timezone, role: data.role };
}

export async function loadWorkspaceSnapshot(supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>, workspace: Workspace) {
  const [productResult, enquiryResult] = await Promise.all([
    supabase.from("products").select("id, sku, name, aliases, unit, unit_price, stock_quantity, active").eq("business_id", workspace.id).eq("active", true).order("name"),
    supabase.from("enquiries").select("id, retailer_name, original_message, language, status, reply_draft, created_at").eq("business_id", workspace.id).order("created_at", { ascending: false }).limit(100),
  ]);
  if (productResult.error) throw productResult.error;
  if (enquiryResult.error) throw enquiryResult.error;

  const products: Product[] = (productResult.data ?? []).map((row) => ({ id: row.id, sku: row.sku, name: row.name, aliases: row.aliases ?? [], unit: row.unit, price: Number(row.unit_price), stock: row.stock_quantity }));
  const enquiries = enquiryResult.data ?? [];
  const enquiryIds = enquiries.map((row) => row.id);
  if (!enquiryIds.length) return { products, enquiries: [] as Enquiry[] };

  const [lineResult, quoteResult, taskResult, activityResult] = await Promise.all([
    supabase.from("enquiry_lines").select("id, enquiry_id, raw_mention, quantity, requested_unit, product_id, resolution_state, products ( id, sku, name, aliases, unit, unit_price, stock_quantity )").in("enquiry_id", enquiryIds),
    supabase.from("quotes").select("id, enquiry_id, status, subtotal").in("enquiry_id", enquiryIds),
    supabase.from("follow_up_tasks").select("id, enquiry_id, due_at, status").in("enquiry_id", enquiryIds),
    supabase.from("activities").select("id, enquiry_id, event_type, details, created_at").in("enquiry_id", enquiryIds).order("created_at", { ascending: false }),
  ]);
  if (lineResult.error) throw lineResult.error;
  if (quoteResult.error) throw quoteResult.error;
  if (taskResult.error) throw taskResult.error;
  if (activityResult.error) throw activityResult.error;

  const productById = new Map(products.map((product) => [product.id, product]));
  const quoteIds = (quoteResult.data ?? []).map((quote) => quote.id);
  const { data: quoteLineRows, error: quoteLineError } = quoteIds.length
    ? await supabase.from("quote_lines").select("quote_id, product_id, product_name_snapshot, sku_snapshot, quantity, unit, unit_price_snapshot, line_total").in("quote_id", quoteIds)
    : { data: [], error: null };
  if (quoteLineError) throw quoteLineError;
  const quoteByEnquiry = new Map((quoteResult.data ?? []).map((quote) => [quote.enquiry_id, quote]));
  const quoteLinesByQuote = new Map<string, NonNullable<typeof quoteLineRows>>();
  for (const row of quoteLineRows ?? []) quoteLinesByQuote.set(row.quote_id, [...(quoteLinesByQuote.get(row.quote_id) ?? []), row]);
  const toTime = (value: string) => new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(new Date(value));
  const linesFor = new Map<string, QuoteLine[]>();
  for (const row of lineResult.data ?? []) {
    const quote = quoteByEnquiry.get(row.enquiry_id);
    const quoteRows = quote ? quoteLinesByQuote.get(quote.id) ?? [] : [];
    const snapshotIndex = quoteRows.findIndex((candidate) => candidate.product_id === row.product_id && candidate.quantity === row.quantity && candidate.unit === (row.requested_unit ?? candidate.unit));
    const snapshot = snapshotIndex >= 0 ? quoteRows.splice(snapshotIndex, 1)[0] : undefined;
    const currentProduct = row.product_id ? productById.get(row.product_id) ?? null : null;
    const product = snapshot ? { id: row.product_id ?? snapshot.product_id, sku: snapshot.sku_snapshot ?? currentProduct?.sku ?? "", name: snapshot.product_name_snapshot, aliases: currentProduct?.aliases ?? [], unit: snapshot.unit, price: Number(snapshot.unit_price_snapshot), stock: currentProduct?.stock ?? 0 } : currentProduct;
    const next: QuoteLine = {
      mention: row.raw_mention,
      quantity: row.quantity,
      unit: row.requested_unit ?? product?.unit ?? "unit",
      product,
      lineTotal: snapshot ? Number(snapshot.line_total) : row.resolution_state === "matched" && product ? row.quantity * product.price : null,
      status: row.resolution_state as QuoteLine["status"],
    };
    linesFor.set(row.enquiry_id, [...(linesFor.get(row.enquiry_id) ?? []), next]);
  }
  const quotes = new Map((quoteResult.data ?? []).map((quote) => [quote.enquiry_id, quote]));
  const tasks = new Map((taskResult.data ?? []).map((task) => [task.enquiry_id, task]));
  const activities = new Map<string, string[]>();
  for (const row of activityResult.data ?? []) {
    const details = row.details as { label?: string } | null;
    const label = details?.label ?? row.event_type.replaceAll("_", " ");
    activities.set(row.enquiry_id, [...(activities.get(row.enquiry_id) ?? []), label]);
  }

  const statusMap: Record<string, Enquiry["status"]> = { new: "New", processing: "New", needs_review: "Needs review", quote_ready: "Quote ready", approved: "Approved", follow_up_due: "Follow-up due" };
  const items: Enquiry[] = enquiries.map((row) => {
    const task = tasks.get(row.id);
    const quote = quotes.get(row.id);
    return {
      id: `QF-${row.id.slice(0, 8).toUpperCase()}`,
      recordId: row.id,
      retailer: row.retailer_name,
      message: row.original_message,
      language: row.language,
      status: statusMap[row.status] ?? "New",
      time: toTime(row.created_at),
      total: Number(quote?.subtotal ?? 0),
      lines: linesFor.get(row.id) ?? [],
      reply: row.reply_draft ?? "Thanks for your enquiry. Our team will confirm the details shortly.",
      activities: activities.get(row.id) ?? [],
      followUpDueAt: task?.status === "open" ? task.due_at : undefined,
      followUpDone: task?.status === "done",
    };
  });
  return { products, enquiries: items };
}
