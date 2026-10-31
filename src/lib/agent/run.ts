import { demoProducts, findProductCandidates } from "@/lib/catalogue";
import { enquiryExtractionSchema, type EnquiryExtraction } from "@/lib/agent/schema";
import { languageCode, languageName } from "@/lib/languages";
import type { Product, QuoteLine } from "@/lib/types";

const SARVAM_URL = "https://api.sarvam.ai/v2/chat/completions";
const CHAT_LANGUAGES = new Set(["en-IN", "bn-IN", "gu-IN", "hi-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"]);

async function translate(text: string, sourceLanguage: string, targetLanguage: string) {
  const key = process.env.SARVAM_API_KEY;
  if (!key || text.length > 2000 || sourceLanguage === targetLanguage) return text;
  const response = await fetch("https://api.sarvam.ai/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-subscription-key": key },
    body: JSON.stringify({ input: text, source_language_code: sourceLanguage, target_language_code: targetLanguage, model: "sarvam-translate:v1" }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Sarvam translation failed (${response.status})`);
  const payload = await response.json();
  return typeof payload.translated_text === "string" ? payload.translated_text : text;
}

async function extractWithSarvam(message: string, selectedLanguage: string): Promise<EnquiryExtraction | null> {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return null;

  const response = await fetch(SARVAM_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", "api-subscription-key": key },
    body: JSON.stringify({
      model: "sarvam-105b",
      temperature: 0,
      max_tokens: 900,
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "order_enquiry",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              items: { type: "array", items: { type: "object", additionalProperties: false, properties: { mention: { type: "string" }, quantity: { type: "integer" }, unit: { type: ["string", "null"] } }, required: ["mention", "quantity", "unit"] } },
              delivery_request: { type: ["string", "null"] },
              language: { type: "string" },
              uncertainties: { type: "array", items: { type: "string" } },
            },
            required: ["items", "delivery_request", "language", "uncertainties"],
          },
        },
      },
      messages: [
        { role: "system", content: `Extract only order details from the retailer message. Do not invent products, quantities, delivery dates, prices, or stock. Keep product mentions in their original wording. Selected language: ${selectedLanguage}. Return an empty items array if no order is present.` },
        { role: "user", content: message },
      ],
    }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Sarvam extraction failed (${response.status})`);
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string") throw new Error("Sarvam returned no structured content");
  return enquiryExtractionSchema.parse(JSON.parse(content));
}

function extractDeterministically(message: string, products: Product[]): EnquiryExtraction {
  const items: EnquiryExtraction["items"] = [];
  for (const product of products) {
    const aliases = [...product.aliases, product.name, product.sku].sort((a, b) => b.length - a.length);
    const alias = aliases.find((candidate) => message.toLowerCase().includes(candidate.toLowerCase()));
    if (!alias) continue;
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const before = new RegExp(`(\\d[\\d,]*)\\s*(?:x\\s*)?(?:${escaped})`, "i").exec(message);
    const after = new RegExp(`(?:${escaped})\\s*(?:x\\s*)?(\\d[\\d,]*)`, "i").exec(message);
    const quantity = Number((before?.[1] ?? after?.[1] ?? "1").replaceAll(",", ""));
    items.push({ mention: alias, quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1, unit: product.unit });
  }
  return { items, delivery_request: /tomorrow|today|deliver|delivery|రేపు|డెలివరీ/i.test(message) ? "Delivery requested; exact date/availability needs confirmation." : null, language: "English", uncertainties: items.length ? [] : ["No catalogue product was confidently identified."] };
}

export function buildQuote(extraction: EnquiryExtraction, products: Product[] = demoProducts) {
  const lines: QuoteLine[] = extraction.items.map((item) => {
    const candidates = findProductCandidates(item.mention, products);
    if (candidates.length === 0) return { mention: item.mention, quantity: item.quantity, unit: item.unit || "unit", product: null, lineTotal: null, status: "unknown" };
    if (candidates.length > 1 && candidates[0].id !== candidates[1].id && candidates[0].name !== item.mention) {
      const top = candidates.slice(0, 3);
      const topNorm = top[0].name.toLowerCase();
      const secondNorm = top[1]?.name.toLowerCase() ?? "";
      if (topNorm !== secondNorm && item.mention.toLowerCase() !== top[0].name.toLowerCase() && item.mention.toLowerCase() !== top[0].sku.toLowerCase()) {
        return { mention: item.mention, quantity: item.quantity, unit: item.unit || top[0].unit, product: null, lineTotal: null, status: "ambiguous", candidates: top };
      }
    }
    const product = candidates[0];
    if (item.quantity > product.stock) return { mention: item.mention, quantity: item.quantity, unit: item.unit || product.unit, product, lineTotal: item.quantity * product.price, status: "insufficient_stock" };
    return { mention: item.mention, quantity: item.quantity, unit: item.unit || product.unit, product, lineTotal: item.quantity * product.price, status: "matched" };
  });
  const total = lines.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0);
  const blocked = lines.some((line) => line.status !== "matched") || lines.length === 0;
  return { lines, total, blocked };
}

export async function runSalesAgent(message: string, selectedLanguage: string, products: Product[] = demoProducts) {
  const language = selectedLanguage === "Auto detect" ? "English" : selectedLanguage;
  const languageId = languageCode(language);
  let modelInput = message;
  if (process.env.SARVAM_API_KEY && !CHAT_LANGUAGES.has(languageId) && languageId !== "en-IN") {
    try { modelInput = await translate(message, languageId, "en-IN"); } catch { modelInput = message; }
  }
  let extraction = extractDeterministically(modelInput, products);
  let provider: "sarvam-105b" | "demo-parser" = "demo-parser";
  if (process.env.SARVAM_API_KEY) {
    try {
      extraction = (await extractWithSarvam(modelInput, language)) ?? extraction;
      provider = "sarvam-105b";
    } catch {
      provider = "demo-parser";
    }
  }
  extraction.language = language;
  const quote = buildQuote(extraction, products);
  let reply = quote.blocked
    ? "Thanks for your enquiry. Our team is checking a product or availability detail and will confirm shortly."
    : `Thanks for your enquiry. We have prepared a draft quote for ${quote.lines.length} line item${quote.lines.length === 1 ? "" : "s"}. Our team will confirm the details with you.`;
  if (process.env.SARVAM_API_KEY && languageId !== "en-IN") {
    try { reply = await translate(reply, "en-IN", languageId); } catch {}
  }
  const activity = [
    provider === "sarvam-105b" ? "Request understood by Sarvam 105B" : "Request processed with demo fallback",
    `Checked ${extraction.items.length} requested line item${extraction.items.length === 1 ? "" : "s"} against the demo catalogue`,
    quote.blocked ? "Review required before quote is ready" : "Quote calculated from stored catalogue prices and stock",
    ...(extraction.delivery_request ? ["Delivery request needs confirmation; no promise was made"] : []),
    ...(quote.blocked ? [] : ["Follow-up task scheduled for 24 hours after quote preparation"]),
    "No external message was sent",
  ];
  return {
    extraction,
    lines: quote.lines,
    total: quote.total,
    status: quote.blocked ? "Needs review" : "Quote ready",
    reply,
    provider,
    activity,
  };
}
