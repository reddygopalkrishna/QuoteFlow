import { describe, expect, it, vi } from "vitest";
import { extractText, matchSuggestions, suggestLines } from "@/lib/agent/run";
import { parseCatalogueCsv } from "@/lib/catalogue/csv";
import type { Product } from "@/lib/types";

const bulb: Product = { id: "bulb", sku: "LGT-009", name: "LED Bulb 9W", aliases: ["bulbs", "बल्ब"], unit: "piece", price: 85.5, stock: 120 };
const fan: Product = { id: "fan", sku: "FAN-12", name: "Ceiling Fan", aliases: ["fans"], unit: "piece", price: 2500, stock: 4 };

describe("line suggestions", () => {
  it("keeps unknown requests visible and never matches a different voltage", () => {
    const matches = matchSuggestions(extractText("Need 12 bulbs and 4 fans, 2 LED bulb 12W"), [bulb, fan]);
    expect(matches.map((line) => [line.product_id, line.quantity])).toEqual([["bulb", 12], ["fan", 4], [null, 2]]);
  });

  it("keeps ambiguous variants and incompatible pack units unresolved", () => {
    const largerBulb = { ...bulb, id: "bulb-12", sku: "LGT-012", name: "LED Bulb 12W" };
    const matches = matchSuggestions(extractText("12 bulbs, 3 boxes of LGT-009, 2 pcs LGT-012"), [bulb, largerBulb]);
    expect(matches.map((line) => line.product_id)).toEqual([null, null, "bulb-12"]);
    expect(matches[1].mention).toContain("boxes");
  });

  it("cleans provider quantity echoes while retaining an exact numbered product name", () => {
    const variant = { ...bulb, id: "fuse", sku: "FUSE-6", name: "6 Amp Fuse", aliases: [] };
    const matches = matchSuggestions({ items: [
      { mention: "12 bulbs", quantity: 12, unit: "bulbs" },
      { mention: "6 Amp Fuse", quantity: 6, unit: "each" },
      { mention: "12 bulbs", quantity: 12, unit: "boxes" },
    ] }, [bulb, variant]);
    expect(matches.map(({product_id}) => product_id)).toEqual(["bulb", "fuse", null]);
    expect(matches[0].mention).toBe("bulbs");
  });

  it("preserves Indic text normalization and unspecified quantities", () => {
    const output = matchSuggestions({ items: [{ mention: "बल्ब", unit: null, quantity: null }] }, [bulb]);
    expect(output).toEqual([{ mention: "बल्ब", product_id: "bulb", quantity: null }]);
  });

  it("uses validated suggestions from the provider for quantities written as words", async () => {
    vi.stubEnv("SARVAM_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      choices: [{ message: { content: JSON.stringify({ items: [{ mention: "bulbs", quantity: 3, unit: null }] }) } }],
    })));
    try {
      await expect(suggestLines("Need three bulbs", "English", async () => [bulb])).resolves.toEqual([
        { mention: "bulbs", product_id: "bulb", quantity: 3 },
      ]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });

  it("falls back to local parsing when the provider fails", async () => {
    vi.stubEnv("SARVAM_API_KEY", "test-key");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({}, { status: 429 })));
    try {
      await expect(suggestLines("3 bulbs", "English", async () => [bulb])).resolves.toEqual([{ mention: "bulbs", product_id: "bulb", quantity: 3 }]);
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    }
  });
});

describe("catalogue import", () => {
  it("reads quoted commas, aliases, and decimal prices", () => {
    expect(parseCatalogueCsv('sku,name,aliases,unit,price,stock\r\nCAB-01,"Copper cable, 2 core",wire|cable,roll,25.5,18')).toEqual([
      { sku: "CAB-01", name: "Copper cable, 2 core", aliases: ["wire", "cable"], unit: "roll", price: 25.5, stock: 18 },
    ]);
  });

  it("rejects duplicate SKUs and malformed prices or stock", () => {
    expect(() => parseCatalogueCsv("sku,name,price,stock\nA-1,First,10,1\na-1,Second,12,2")).toThrow(/duplicate SKU/i);
    for (const row of ["sku,Item,,2", "sku,Item,1.999,2", "sku,Item,1,1.5", "sku,Item,1"]) {
      expect(() => parseCatalogueCsv(`sku,name,price,stock\n${row}`)).toThrow(/row 2/i);
    }
  });
});
