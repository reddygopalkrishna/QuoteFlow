import { z } from "zod";
import { errorResponse, readJson, sameOrigin } from "@/lib/http";
import { cleanSearch, listCatalogue, workspaceAccess } from "@/lib/supabase/workspace";

const productInput = z.object({
  id: z.uuid().optional(),
  updatedAt: z.iso.datetime({ offset: true }).optional(),
  sku: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30),
  unit: z.string().trim().min(1).max(32),
  price: z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/).transform(Number).pipe(z.number().min(0).max(1_000_000_000)),
  stock: z.number().int().min(0).max(100_000_000),
  active: z.boolean(),
}).refine((value) => Boolean(value.id) === Boolean(value.updatedAt));

export async function GET(request: Request) {
  try {
    const { supabase, user, workspace } = await workspaceAccess();
    if (!user || !workspace) return Response.json({ error: "Sign in to search the catalogue." }, { status: 401 });
    const search = cleanSearch(new URL(request.url).searchParams.get("q"));
    const result = search.length >= 2 ? await listCatalogue(supabase, workspace.id, 1, search, true, 12) : { rows: [], total: 0 };
    return Response.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { supabase, user, workspace } = await workspaceAccess();
    if (!user) return Response.json({ error: "Sign in to edit products." }, { status: 401 });
    if (workspace?.role !== "owner") return Response.json({ error: "A workspace owner can edit products." }, { status: 403 });
    const parsed = productInput.safeParse(await readJson(request));
    if (!parsed.success) return Response.json({ error: "Check the SKU, unit, price, quantity, and aliases." }, { status: 400 });
    const { id, updatedAt, sku, name, unit, aliases, price, stock, active } = parsed.data;
    const values = { sku, name, unit, aliases, unit_price: price, stock_quantity: stock, active };
    const result = id
      ? await supabase.from("products").update(values).eq("business_id", workspace.id)
        .eq("id", id).eq("updated_at", updatedAt!).select("id").maybeSingle()
      : await supabase.from("products").insert({ ...values, business_id: workspace.id }).select("id").single();
    if (result.error?.code === "23505") return Response.json({ error: "A product with this SKU already exists." }, { status: 409 });
    if (result.error) throw result.error;
    if (!result.data) return Response.json({ error: "This product changed. Refresh the catalogue before saving again." }, { status: 409 });
    return Response.json(result.data, { status: id ? 200 : 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
