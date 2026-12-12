import type { Product } from "@/lib/types";

export function normalize(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
}

export function catalogueIndex(products: Product[]) {
  const index = new Map<string, Product[]>();
  for (const product of products) {
    for (const term of new Set([product.sku, product.name, ...product.aliases].map(normalize).filter(Boolean))) {
      const candidates = index.get(term) ?? [];
      candidates.push(product);
      index.set(term, candidates);
    }
  }
  return (mention: string) => {
    const key = normalize(mention);
    const candidates = index.get(key) ?? [];
    const exactSku = candidates.filter((product) => normalize(product.sku) === key);
    return exactSku.length ? exactSku : candidates;
  };
}
