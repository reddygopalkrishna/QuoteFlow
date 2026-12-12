import { parseCatalogueCsv } from "@/lib/catalogue/csv";
import { errorResponse, sameOrigin } from "@/lib/http";
import { workspaceAccess } from "@/lib/supabase/workspace";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { supabase, user, workspace } = await workspaceAccess();
    if (!user) return Response.json({ error: "Sign in to import products." }, { status: 401 });
    if (!workspace || workspace.role !== "owner") return Response.json({ error: "A workspace owner can import products." }, { status: 403 });
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) return Response.json({ error: "Choose a CSV file." }, { status: 400 });
    if (file.size > 2_000_000) return Response.json({ error: "Choose a CSV under 2 MB." }, { status: 413 });
    let products;
    try { products = parseCatalogueCsv(await file.text()); }
    catch (error) { return Response.json({ error: (error as Error).message }, { status: 400 }); }
    const rows = products.map((product) => ({
      business_id: workspace.id, sku: product.sku, name: product.name, aliases: product.aliases,
      unit: product.unit, unit_price: product.price, stock_quantity: product.stock, active: true,
    }));
    const { error } = await supabase.from("products").upsert(rows, { onConflict: "business_id,sku" });
    if (error) throw error;
    return Response.json({ imported: rows.length });
  } catch (error) {
    return errorResponse(error);
  }
}
