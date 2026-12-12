export type Product = {
  id: string;
  sku: string;
  name: string;
  aliases: string[];
  unit: string;
  price: number;
  stock: number;
};

export type CatalogueProduct = Product & { active: boolean; updatedAt: string };

export type QuoteLink = {
  token: string;
  expiresAt: string;
  revokedAt: string | null;
  response: "accepted" | "declined" | null;
  respondedAt: string | null;
};

export type CustomerQuote = {
  reference: string;
  business: string;
  retailer: string;
  currency: string;
  subtotal: number;
  issuedAt: string | null;
  expiresAt: string;
  response: QuoteLink["response"];
  respondedAt: string | null;
  lines: PricedLine[];
};

export type QuoteLine = {
  id: string;
  mention: string;
  productId: string | null;
  quantity: number | null;
  state: "matched" | "ambiguous" | "unknown" | "insufficient_stock";
};

export type PricedLine = {
  position: number;
  sku: string | null;
  name: string;
  quantity: number;
  unit: string;
  price: number;
  amount: number;
};

export type Enquiry = {
  id: string;
  retailer: string;
  message: string;
  language: string;
  revision: number;
  status: "needs_review" | "quote_ready" | "approved";
  subtotal: number;
  currency: string;
  createdAt: string;
  approvedAt: string | null;
  sharedAt: string | null;
  lines: QuoteLine[];
  pricedLines: PricedLine[];
  activities: { id: string; label: string; at: string }[];
  quoteLink: QuoteLink | null;
  parentEnquiryId: string | null;
  followUp: { dueAt: string; status: string } | null;
};
