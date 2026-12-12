import { z } from "zod";
import type { Product } from "@/lib/types";

const productRowSchema = z.object({
  sku: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(200),
  aliases: z.string().optional().default(""),
  unit: z.string().trim().min(1).max(32).optional().default("piece"),
  price: z.string().trim().regex(/^\d+(?:\.\d{1,2})?$/, "Use a price with up to two decimal places.").transform(Number).pipe(z.number().min(0).max(1_000_000_000)),
  stock: z.string().trim().regex(/^\d+$/, "Enter stock as a whole number.").transform(Number).pipe(z.number().int().min(0).max(100_000_000)),
});

function parseCsvRows(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < input.length; index++) {
    const char = input[index];
    if (quoted && char === '"' && input[index + 1] === '"') { cell += '"'; index++; }
    else if (char === '"') quoted = !quoted;
    else if (!quoted && char === ",") { row.push(cell); cell = ""; }
    else if (!quoted && (char === "\n" || char === "\r")) {
      if (char === "\r" && input[index + 1] === "\n") index++;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (quoted) throw new Error("The CSV contains an unclosed quoted value.");
  if (cell.length || row.length) { row.push(cell); if (row.some((value) => value.trim())) rows.push(row); }
  return rows;
}

export function parseCatalogueCsv(input: string): Omit<Product, "id">[] {
  const rows = parseCsvRows(input.replace(/^\uFEFF/, ""));
  if (rows.length < 2) throw new Error("Add a header row and at least one product.");
  if (rows.length > 5001) throw new Error("Import up to 5,000 products at a time.");
  const headers = rows[0].map((header) => header.trim().toLowerCase());
  if (new Set(headers).size !== headers.length) throw new Error("CSV headers must be unique.");
  const required = ["sku", "name", "price", "stock"];
  const missing = required.filter((header) => !headers.includes(header));
  if (missing.length) throw new Error(`Missing required CSV columns: ${missing.join(", ")}.`);
  const seen = new Set<string>();
  return rows.slice(1).map((values, index) => {
    if (values.length !== headers.length) throw new Error(`Row ${index + 2}: column count does not match the header.`);
    const raw: Record<string, string | undefined> = Object.fromEntries(headers.map((header, cellIndex) => [header, values[cellIndex]]));
    if (raw.unit?.trim() === "") raw.unit = undefined;
    const parsed = productRowSchema.safeParse(raw);
    if (!parsed.success) throw new Error(`Row ${index + 2}: ${parsed.error.issues[0]?.message ?? "invalid product data"}.`);
    const skuKey = parsed.data.sku.toLowerCase();
    if (seen.has(skuKey)) throw new Error(`Row ${index + 2}: duplicate SKU ${parsed.data.sku}.`);
    seen.add(skuKey);
    return { sku: parsed.data.sku, name: parsed.data.name, aliases: parsed.data.aliases.split("|").map((alias) => alias.trim()).filter(Boolean), unit: parsed.data.unit, price: parsed.data.price, stock: parsed.data.stock };
  });
}
