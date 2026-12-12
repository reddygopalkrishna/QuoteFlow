import { BadgeCheck, FileText } from "lucide-react";
import { z } from "zod";
import { Brand } from "@/components/AuthLayout";
import { QuoteAmounts } from "@/components/QuoteAmounts";
import { money } from "@/lib/format";
import { getCustomerQuote } from "@/lib/supabase/public-quotes";
import { recordQuoteResponse } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Customer quotation · QuoteFlow", robots: { index: false, follow: false } };

export default async function CustomerQuotePage({ params, searchParams }: {
  params: Promise<{ token: string }>; searchParams: Promise<{ retry?: string }>;
}) {
  const [{ token }, { retry }] = await Promise.all([params, searchParams]);
  const quote = z.uuid().safeParse(token).success ? await getCustomerQuote(token) : null;
  const formatDate = (value: string) => new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(value));
  if (!quote) return <main className="customer-page">
    <section className="customer-sheet unavailable">
      <Brand /><FileText className="customer-icon" aria-hidden="true" />
      <h1>Quote link unavailable</h1>
      <p>Ask your supplier for a current quotation link.</p>
    </section>
  </main>;
  const respond = recordQuoteResponse.bind(null, token);
  return <main className="customer-page">
    <div className="customer-bar"><Brand /><span className="mono">{quote.reference}</span></div>
    <article className="customer-sheet">
      <header className="customer-heading">
        <div><p className="eyebrow">Quotation from {quote.business}</p>
          <h1>Prepared for {quote.retailer}</h1>
          <p>{quote.issuedAt ? `Issued ${formatDate(quote.issuedAt)} · ` : ""}Link valid through {formatDate(quote.expiresAt)}</p>
        </div>
        <div className="customer-total"><span>Quote subtotal</span><strong>{money(quote.subtotal, quote.currency)}</strong></div>
      </header>
      <QuoteAmounts lines={quote.lines} subtotal={quote.subtotal} currency={quote.currency} />
      <p className="customer-terms">Your supplier confirms tax, delivery, and stock availability separately.</p>
      {quote.response ? <div className="customer-decision" role="status">
        <BadgeCheck size={21} aria-hidden="true" /><div>
          <strong>{quote.response === "accepted" ? "Quote accepted" : "Quote declined"}</strong>
          <p>Your supplier can see your response in QuoteFlow.</p>
        </div>
      </div> : <div className="customer-decision decision-form">
        <div><strong>Respond to this quote</strong><p>Your response goes to {quote.business}.</p>
          {retry && <p role="alert" className="form-error">We couldn’t record your response. Please try again.</p>}
        </div>
        <form action={respond}>
          <button className="secondary-button" type="submit" name="choice" value="declined">Decline quote</button>
          <button className="primary-button" type="submit" name="choice" value="accepted">Accept quote</button>
        </form>
      </div>}
    </article>
  </main>;
}
