import { NextResponse } from "next/server";
import { parseCatalogueCsv } from "@/lib/catalogue/csv";
import { createClient } from "@/lib/supabase/server";
import { getCurrentWorkspace } from "@/lib/supabase/workspace";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in to import products." }, { status: 401 });
  const workspace = await getCurrentWorkspace(supabase);
  if (!workspace) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  if (workspace.role !== "owner") return NextResponse.json({ error: "Only a workspace owner can update product prices and stock." }, { status: 403 });
  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) return NextResponse.json({ error: "Choose a CSV file." }, { status: 400 });
  if (file.size > 5 * 1024 * 1024) return NextResponse.json({ error: "CSV must be 5 MB or smaller." }, { status: 413 });
  try {
    const products = parseCatalogueCsv(await file.text());
    const rows = products.map((product) => ({ business_id: workspace.id, sku: product.sku, name: product.name, aliases: product.aliases, unit: product.unit, unit_price: product.price, stock_quantity: product.stock, active: true }));
    const { error } = await supabase.from("products").upsert(rows, { onConflict: "business_id,sku" });
    if (error) throw error;
    return NextResponse.json({ imported: rows.length });
  } catch (error) {
    const message = error instanceof Error && error.message.length < 300 ? error.message : "Could not import this catalogue. Check the CSV and try again.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
