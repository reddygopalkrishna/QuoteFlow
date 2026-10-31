export type Product = {
  id: string;
  sku: string;
  name: string;
  aliases: string[];
  unit: string;
  price: number;
  stock: number;
};

export type ExtractedLine = {
  mention: string;
  quantity: number;
  unit: string | null;
};

export type QuoteLine = {
  mention: string;
  quantity: number;
  unit: string;
  product: Product | null;
  lineTotal: number | null;
  status: "matched" | "ambiguous" | "unknown" | "insufficient_stock";
  candidates?: Product[];
};

export type Enquiry = {
  id: string;
  recordId?: string;
  retailer: string;
  message: string;
  language: string;
  status: "New" | "Needs review" | "Quote ready" | "Approved" | "Follow-up due";
  time: string;
  total?: number;
  lines?: QuoteLine[];
  reply?: string;
  activities?: string[];
  followUpDueAt?: string;
  followUpDone?: boolean;
};
