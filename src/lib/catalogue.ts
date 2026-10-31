import type { Product } from "@/lib/types";

export const demoProducts: Product[] = [
  { id: "p-led-9w", sku: "LGT-009", name: "LED Bulb 9W", aliases: ["led bulb", "led bulbs", "9w bulb", "bulb"], unit: "piece", price: 85, stock: 120 },
  { id: "p-fan-1200", sku: "FAN-1200", name: "Ceiling Fan 1200mm", aliases: ["ceiling fan", "ceiling fans", "fan", "1200mm fan"], unit: "piece", price: 2850, stock: 24 },
  { id: "p-board-8m", sku: "SWB-008", name: "Modular Switchboard 8M", aliases: ["switchboard", "switch boards", "8 module board", "modular board"], unit: "piece", price: 310, stock: 80 },
  { id: "p-wire-90m", sku: "WIRE-090", name: "Copper Wire 1.5 sq mm (90m)", aliases: ["copper wire", "wire 1.5", "1.5 sq mm wire", "wire roll"], unit: "roll", price: 1740, stock: 16 },
  { id: "p-mcb-32a", sku: "MCB-032", name: "MCB 32A Single Pole", aliases: ["mcb", "32 amp mcb", "single pole breaker"], unit: "piece", price: 185, stock: 42 },
  { id: "p-tube-20w", sku: "LGT-T20", name: "LED Batten 20W", aliases: ["led batten", "tube light", "batten light"], unit: "piece", price: 240, stock: 55 },
];

export function normalize(value: string) {
  return value.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
}

export function findProductCandidates(mention: string, products = demoProducts) {
  const query = normalize(mention);
  const ranked = products
    .map((product) => {
      const terms = [product.name, product.sku, ...product.aliases].map(normalize);
      const exact = terms.some((term) => term === query || query.includes(term) || term.includes(query));
      const overlap = Math.max(...terms.map((term) => {
        const queryWords = new Set(query.split(" "));
        const words = term.split(" ");
        return words.filter((word) => queryWords.has(word)).length / Math.max(words.length, queryWords.size, 1);
      }));
      return { product, score: exact ? 1 : overlap };
    })
    .filter((result) => result.score >= 0.42)
    .sort((a, b) => b.score - a.score)
  const exact = ranked.filter((result) => result.score === 1);
  return (exact.length ? exact : ranked).map((result) => result.product);
}
