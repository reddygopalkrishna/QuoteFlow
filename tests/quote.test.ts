import { describe, expect, it } from "vitest";
import { demoProducts, findProductCandidates } from "@/lib/catalogue";
import { buildQuote } from "@/lib/agent/run";
import { parseCatalogueCsv } from "@/lib/catalogue/csv";

describe("catalogue matching", () => {
  it("prioritizes an exact alias over similar catalogue terms", () => {
    expect(findProductCandidates("LED bulbs")[0].sku).toBe("LGT-009");
  });

  it("does not invent a match for an unknown product", () => {
    const quote = buildQuote({ items: [{ mention: "industrial inverter", quantity: 2, unit: null }], delivery_request: null, language: "English", uncertainties: [] });
    expect(quote.blocked).toBe(true);
    expect(quote.lines[0].status).toBe("unknown");
    expect(quote.total).toBe(0);
  });

  it("calculates totals from saved price and stock", () => {
    const quote = buildQuote({ items: [{ mention: "LED bulbs", quantity: 12, unit: null }, { mention: "ceiling fans", quantity: 4, unit: null }], delivery_request: null, language: "English", uncertainties: [] });
    expect(quote.blocked).toBe(false);
    expect(quote.total).toBe(12420);
    expect(quote.lines.map((line) => line.status)).toEqual(["matched", "matched"]);
  });

  it("blocks a quote when requested quantity exceeds stock", () => {
    const quote = buildQuote({ items: [{ mention: "fans", quantity: 30, unit: null }], delivery_request: null, language: "English", uncertainties: [] });
    expect(quote.blocked).toBe(true);
    expect(quote.lines[0].status).toBe("insufficient_stock");
    expect(quote.lines[0].product?.stock).toBe(24);
  });

  it("uses the product facts supplied by the selected catalogue", () => {
    const custom = [{ ...demoProducts[0], price: 100, stock: 3 }];
    const quote = buildQuote({ items: [{ mention: "led bulb", quantity: 2, unit: null }], delivery_request: null, language: "English", uncertainties: [] }, custom);
    expect(quote.total).toBe(200);
    expect(quote.lines[0].product?.stock).toBe(3);
  });

  it("parses a catalogue CSV with escaped commas and aliases", () => {
    const [product] = parseCatalogueCsv('sku,name,aliases,unit,price,stock\nCAB-01,"Copper cable, 2 core",wire|cable,roll,25.5,18');
    expect(product).toEqual({ sku: "CAB-01", name: "Copper cable, 2 core", aliases: ["wire", "cable"], unit: "roll", price: 25.5, stock: 18 });
  });

  it("rejects duplicate catalogue SKUs in one upload", () => {
    expect(() => parseCatalogueCsv("sku,name,price,stock\nA-1,First,10,1\nA-1,Second,12,2")).toThrow(/duplicate SKU/i);
  });
});
