"use client";

import { ArrowUpRight, Clipboard, Files, Link2, Plus, Printer, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { date, money, quoteNumber } from "@/lib/format";
import type { Enquiry, Product } from "@/lib/types";
import type { Workspace } from "@/lib/supabase/workspace";
import { href, post, Status, type Notice } from "./DeskUI";
import { QuoteAmounts } from "./QuoteAmounts";
import { ProductPicker } from "./ProductPicker";

type EditableLine = { id: string; mention: string; product: Product | null; quantity: string };

export function QuoteDetail({ enquiry, workspace, products, flash, siteOrigin, now }: { enquiry: Enquiry; workspace: Workspace; products: Product[]; flash: Notice; siteOrigin: string; now: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const revisionRequest = useRef<string | null>(null);
  const [refreshing, refresh] = useTransition();
  const [editing, setEditing] = useState(enquiry.status === "needs_review");
  const [lines, setLines] = useState<EditableLine[]>(() => enquiry.lines.map((line) => {
    const product = products.find((item) => item.id === line.productId) ?? null;
    return { id: line.id, mention: line.mention, product, quantity: line.quantity?.toString() ?? "" };
  }));
  const [dirty, setDirty] = useState(false);
  const reference = quoteNumber(enquiry.id);
  const quoteLink = enquiry.quoteLink;
  const linkAvailable = quoteLink && !quoteLink.revokedAt && new Date(quoteLink.expiresAt).getTime() > new Date(now).getTime();
  const customerUrl = linkAvailable ? `${siteOrigin}/q/${quoteLink.token}` : null;
  const shareText = [
    `${workspace.name} | Quote ${reference}`,
    `Prepared for ${enquiry.retailer}`,
    ...enquiry.pricedLines.map((line) => `${line.quantity} ${line.unit} × ${line.name} (${line.sku ?? "SKU unavailable"}) — ${money(line.amount, enquiry.currency)}`),
    `Subtotal: ${money(enquiry.subtotal, enquiry.currency)}`,
    "Taxes and delivery confirmed separately. Subject to availability.",
    ...(customerUrl ? [`View and respond: ${customerUrl}`] : []),
  ].join("\n");
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

  function changeLine(id: string, values: Partial<EditableLine>) {
    setLines((current) => current.map((line) => line.id === id ? { ...line, ...values } : line));
    setDirty(true);
  }

  async function update(payload: object, feedback: string) {
    setBusy(true);
    try {
      await post(`/api/enquiries/${enquiry.id}`, payload);
      flash(feedback);
      refresh(() => router.refresh());
    } catch (error) { flash((error as Error).message, true); }
    finally { setBusy(false); }
  }

  async function revise() {
    setBusy(true);
    revisionRequest.current ??= crypto.randomUUID();
    try {
      const data = await post<{ result: string }>(`/api/enquiries/${enquiry.id}`, { action: "revise", requestId: revisionRequest.current });
      flash("Revised draft created.");
      router.push(`${href({ enquiry: data.result })}#quote`);
    } catch (error) { flash((error as Error).message, true); }
    finally { setBusy(false); }
  }

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selected = lines.map((line) => ({
      mention: line.mention || line.product?.name || "Unresolved request",
      product_id: line.product?.id ?? null,
      quantity: line.quantity ? Number(line.quantity) : null,
    }));
    await update({ action: "review", revision: enquiry.revision, lines: selected }, "Reviewed lines saved. Check the quote status.");
  }

  return <>
    <header className="detail-heading">
      <div><p className="eyebrow mono">{reference}</p><h2>{enquiry.retailer}</h2>
        <p className="muted">{date(enquiry.createdAt, workspace.timezone)} · {enquiry.language}</p></div>
      <Status item={enquiry} />
    </header>
    {enquiry.parentEnquiryId && <a className="revision-reference" href={`${href({ enquiry: enquiry.parentEnquiryId })}#quote`}>Revision of {quoteNumber(enquiry.parentEnquiryId)}</a>}
    <div className="original"><h3>Retailer message</h3><p>{enquiry.message}</p></div>

    {editing && <form className="quote-editor" onSubmit={review}>
      <div className="section-heading"><h3>Review requested items</h3>
        {enquiry.status === "quote_ready" && !dirty && <button type="button" className="quiet-button" onClick={() => setEditing(false)}>Hide editor</button>}
      </div>
      <p className="muted">Compare the lines with the message. Select the exact SKU and confirm the quantity in its catalogue unit.</p>
      {lines.map((line, index) => {
        const product = line.product;
        const saved = enquiry.lines.find((item) => item.id === line.id);
        return <div className="editor-row" key={line.id}>
          <p className="line-mention">{line.mention || `Item ${index + 1}`}</p>
          <div className="line-fields">
            <ProductPicker label={`Catalogue product ${index + 1}`} product={product} currency={workspace.currency}
              onSelect={(value) => changeLine(line.id, { product: value })} />
            <label>Quantity {index + 1}<input type="number" min={1} max={100000} step={1}
              value={line.quantity} onChange={(event) => changeLine(line.id, { quantity: event.target.value })} /></label>
            <button className="quiet-button remove-line" type="button" aria-label={`Remove item ${index + 1}`} onClick={() => {
              setLines((current) => current.filter((item) => item.id !== line.id)); setDirty(true);
            }}><X size={16} /></button>
          </div>
          {product && <small className={saved?.state === "insufficient_stock" ? "form-error" : "muted"}>
            {money(product.price, workspace.currency)} / {product.unit} · {product.stock} in stock
            {saved?.state === "insufficient_stock" && " · Confirm a quantity within available stock"}
          </small>}
        </div>;
      })}
      <div className="form-actions">
        <button type="button" className="secondary-button" disabled={lines.length >= 30} onClick={() => {
          setLines((current) => [...current, { id: crypto.randomUUID(), mention: "", product: null, quantity: "" }]); setDirty(true);
        }}><Plus size={16} aria-hidden="true" /> Add item</button>
        <button className="primary-button" disabled={busy || refreshing || !lines.length}>Prepare quote</button>
      </div>
    </form>}

    {(enquiry.status !== "needs_review" || enquiry.pricedLines.length > 0) && <div className="quote-block">
      <div className="section-heading"><h3>{enquiry.status === "needs_review" ? "Priced items" : "Quotation"}</h3>
        {!editing && enquiry.status === "quote_ready" && <button className="quiet-button" onClick={() => setEditing(true)}>Edit lines</button>}</div>
      <QuoteAmounts lines={enquiry.pricedLines} subtotal={enquiry.subtotal} currency={enquiry.currency} />
      <p className="muted">Taxes and delivery are confirmed separately. Stock is subject to availability.</p>
      {enquiry.status === "quote_ready" && <button className="primary-button" disabled={busy || refreshing || dirty}
        onClick={() => update({ action: "approve", revision: enquiry.revision }, "Quote approved and ready to share.")}>Approve quote</button>}
    </div>}

    {enquiry.status === "approved" && enquiry.pricedLines.length > 0 && <div className="share-panel">
      <h3>{enquiry.sharedAt ? "Quote shared" : "Share the quote"}</h3>
      <p className="muted">{enquiry.sharedAt ? `Recorded ${date(enquiry.sharedAt, workspace.timezone)}`
        : "Send the quote to the retailer, then record sharing to schedule a follow-up."}</p>
      {quoteLink?.response && <div className={`buyer-response buyer-${quoteLink.response}`} role="status">
        <strong>{quoteLink.response === "accepted" ? "Retailer accepted" : "Retailer declined"}</strong>
        {quoteLink.respondedAt && <time dateTime={quoteLink.respondedAt}>{date(quoteLink.respondedAt, workspace.timezone)}</time>}
      </div>}
      <div className="link-controls">
        <div className="section-heading">
          <h4><Link2 size={17} aria-hidden="true" /> Customer link</h4>
          {customerUrl && <span className="status status-quote_ready">Active</span>}
        </div>
        {customerUrl ? <><p className="muted">Expires {date(quoteLink!.expiresAt, workspace.timezone)}</p>
          <div className="share-actions">
            <button className="secondary-button" onClick={async () => {
              try { await navigator.clipboard.writeText(customerUrl); flash("Customer link copied."); }
              catch { flash("Open the customer link and copy its address.", true); }
            }}><Clipboard size={15} aria-hidden="true" /> Copy customer link</button>
            <a className="quiet-button" href={customerUrl} target="_blank" rel="noreferrer">Open customer quote <ArrowUpRight size={15} aria-hidden="true" /></a>
            <button className="quiet-button revoke-link" disabled={busy || refreshing} onClick={() =>
              update({ action: "revoke_link" }, "Customer link revoked.")}>Revoke link</button>
          </div></> : <><p className="muted">{quoteLink?.response ? "The retailer’s response is saved with this quote."
          : "Let the retailer review and respond to this quote without signing in."}</p>
          {!quoteLink?.response && <button className="secondary-button" disabled={busy || refreshing} onClick={() =>
            update({ action: "publish_link" }, "Customer quote link created.")}><Link2 size={15} aria-hidden="true" /> Create customer link</button>}</>}
      </div>
      <div className="share-actions">
        <button className="secondary-button" onClick={async () => {
          try { await navigator.clipboard.writeText(shareText); flash("Quote copied."); }
          catch { flash("Clipboard access is unavailable. Use Print or save PDF.", true); }
        }}><Clipboard size={15} aria-hidden="true" /> Copy quote</button>
        <button className="secondary-button" onClick={() => window.print()}><Printer size={15} aria-hidden="true" /> Print or save PDF</button>
        {whatsapp.length <= 3900 && <a className="secondary-button" href={whatsapp} target="_blank" rel="noreferrer">Open WhatsApp <ArrowUpRight size={15} aria-hidden="true" /></a>}
        {!enquiry.sharedAt && <button className="primary-button" disabled={busy || refreshing} onClick={() =>
          update({ action: "share", revision: enquiry.revision }, "Sharing recorded and follow-up scheduled.")}>Record as shared</button>}
      </div>
      {quoteLink?.response !== "accepted" && <div className="revise-actions"><button className="quiet-button" disabled={busy || refreshing} onClick={revise}>
        <Files size={16} aria-hidden="true" /> Create revised draft</button>
        <small className="muted">Closes the previous customer link and carries the requested items into a new draft.</small>
      </div>}
      {enquiry.followUp && <p className="follow-up-summary">{enquiry.followUp.status === "done" ? "Follow-up completed"
        : `Follow-up due ${date(enquiry.followUp.dueAt, workspace.timezone)}`}</p>}
    </div>}
    <details className="activity">
      <summary>Activity</summary>
      <ol>{enquiry.activities.map((event) => <li key={event.id}>{event.label} <time dateTime={event.at}>{date(event.at, workspace.timezone)}</time></li>)}</ol>
    </details>

    {enquiry.status === "approved" && enquiry.pricedLines.length > 0 && <article className="print-quote">
      <p>{workspace.name}</p><h1>Quotation {reference}</h1>
      <p>Prepared for {enquiry.retailer}</p>
      <p>{date(enquiry.approvedAt ?? enquiry.createdAt, workspace.timezone)}</p>
      <QuoteAmounts lines={enquiry.pricedLines} subtotal={enquiry.subtotal} currency={enquiry.currency} />
      <p>Taxes and delivery are confirmed separately. Stock is subject to availability.</p>
    </article>}
  </>;
}
