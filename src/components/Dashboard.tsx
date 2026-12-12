"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { Brand } from "@/components/AuthLayout";
import { languageCode, languageName, supportedLanguages } from "@/lib/languages";
import type { Enquiry, Product } from "@/lib/types";
import type { EnquirySummary, FollowUp, Workspace } from "@/lib/supabase/workspace";

type View = "enquiries" | "catalogue" | "follow-ups";
type Page<T> = { rows: T[]; total: number };
type DashboardProps = {
  workspace: Workspace;
  products: Product[];
  inbox: Page<EnquirySummary>;
  followUps: Page<FollowUp>;
  view: View;
  enquiry: Enquiry | null;
  page: number;
  filter?: string;
  voiceEnabled: boolean;
};
type Notice = (text: string, error?: boolean) => void;

const navigation = [
  { view: "enquiries", label: "Enquiries", icon: "▤", href: "/" },
  { view: "catalogue", label: "Catalogue", icon: "▦", href: "/?view=catalogue" },
  { view: "follow-ups", label: "Follow-ups", icon: "◷", href: "/?view=follow-ups" },
] as const;

const filters = [
  ["", "All enquiries"], ["needs_review", "Needs review"], ["quote_ready", "Quote ready"],
  ["approved", "Approved"], ["shared", "Shared"],
];

function href(query: { view?: View; page?: number; status?: string; enquiry?: string } = {}) {
  const search = new URLSearchParams();
  if (query.view && query.view !== "enquiries") search.set("view", query.view);
  if (query.page && query.page > 1) search.set("page", String(query.page));
  if (query.status) search.set("status", query.status);
  if (query.enquiry) search.set("enquiry", query.enquiry);
  return search.size ? `/?${search}` : "/";
}

function money(amount: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amount);
}

function date(value: string, timeZone: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(new Date(value));
}

function quoteNumber(id: string) {
  return `QF-${id.slice(0, 8).toUpperCase()}`;
}

async function post<T>(url: string, payload: object | FormData): Promise<T> {
  const form = payload instanceof FormData;
  const response = await fetch(url, {
    method: "POST", headers: form ? undefined : { "Content-Type": "application/json" },
    body: form ? payload : JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Could not complete the request. Try again.");
  return data;
}

function Status({ item }: { item: Pick<Enquiry, "status" | "sharedAt"> }) {
  const state = item.sharedAt ? "shared" : item.status;
  return <span className={`status status-${state}`}>{filters.find(([key]) => key === state)?.[1]}</span>;
}

function Pagination({ page, total, view, filter }: { page: number; total: number; view: View; filter?: string }) {
  const last = Math.max(1, Math.ceil(total / 25));
  if (last === 1 && page === 1) return null;
  return <nav className="pagination" aria-label="Pagination">
    {page > 1 && <Link href={href({ view, page: Math.min(page - 1, last), status: filter })}>← Previous</Link>}
    {page <= last && <span>Page {page} of {last}</span>}
    {page < last && <Link href={href({ view, page: page + 1, status: filter })}>Next →</Link>}
  </nav>;
}

export default function Dashboard({ workspace, view, products, inbox, enquiry, followUps, page, filter, voiceEnabled }: DashboardProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const flash: Notice = (text, error = false) => setNotice({ text, error });
  const dialog = useRef<HTMLDialogElement>(null);
  const [refreshing, refresh] = useTransition();
  const [completing, setCompleting] = useState<string | null>(null);
  const heading = navigation.find((item) => item.view === view)!.label;

  async function complete(id: string) {
    setCompleting(id);
    try {
      await post(`/api/enquiries/${id}`, { action: "complete" });
      flash("Follow-up completed.");
      refresh(() => router.refresh());
    } catch (error) { flash((error as Error).message, true); }
    finally { setCompleting(null); }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <div className="workspace-label">
        <span className="workspace-avatar" aria-hidden="true">{workspace.name.slice(0, 1).toUpperCase()}</span>
        <div><strong>{workspace.name}</strong><small>{workspace.role === "owner" ? "Workspace owner" : "Sales operator"}</small></div>
      </div>
      <nav className="main-nav" aria-label="Workspace">
        {navigation.map((item) => <Link key={item.view} href={item.href} aria-current={view === item.view ? "page" : undefined}
          onClick={() => setNotice(undefined)}><span aria-hidden="true">{item.icon}</span>{item.label}</Link>)}
      </nav>
      <form className="signout" action="/api/auth/signout" method="post">
        <button type="submit" className="quiet-button">Sign out <span aria-hidden="true">↗</span></button>
      </form>
    </aside>

    <main className="main-column">
      <header className="topbar"><span>{workspace.name}</span><span aria-hidden="true">/</span><strong>{heading}</strong></header>
      <div className="content">
        <div className="page-heading">
          <div>
            <h1>{heading}</h1>
            <p>{view === "enquiries" ? "Review retailer requests, prepare quotes, and share them with confidence."
              : view === "catalogue" ? "Manage SKU, pricing, and stock used in your quotes."
              : "See who needs a reply after you share a quote."}</p>
          </div>
          {view === "enquiries" && <button className="primary-button" onClick={() => dialog.current?.showModal()}>＋ New enquiry</button>}
        </div>
        {notice && <div className={`notice ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>
          <span>{notice.text}</span><button className="quiet-button" onClick={() => setNotice(undefined)} aria-label="Dismiss message">×</button>
        </div>}

        {view === "enquiries" && <>
          <div className="desk">
            <section className="panel inbox" aria-label="Enquiry inbox">
              <div className="panel-title"><h2>Inbox</h2><span>{inbox.total} {inbox.total === 1 ? "enquiry" : "enquiries"}</span></div>
              <div className="filters" aria-label="Filter enquiries">
                {filters.map(([key, label]) => <Link key={label} href={href({ status: key })} aria-current={(filter ?? "") === key ? "true" : undefined}>{label}</Link>)}
              </div>
              <div className="inbox-list">
                {inbox.rows.map((item) => <Link key={item.id} className="enquiry-item"
                  aria-current={enquiry?.id === item.id ? "true" : undefined}
                  href={`${href({ page, status: filter, enquiry: item.id })}#quote`} onClick={() => setNotice(undefined)}>
                  <span className="inbox-name">{item.retailer}</span>
                  <span className="inbox-preview">{item.message}</span>
                  <span className="meta-line"><Status item={item} /><time dateTime={item.createdAt}>{date(item.createdAt, workspace.timezone)}</time></span>
                </Link>)}
                {!inbox.rows.length && <div className="empty"><strong>No enquiries in this view</strong><p>Choose another filter or capture a retailer request.</p></div>}
              </div>
              <Pagination page={page} total={inbox.total} view={view} filter={filter} />
            </section>
            <section id="quote" className="panel detail" aria-label="Enquiry detail">
              {enquiry ? <QuoteDetail key={`${enquiry.id}:${enquiry.revision}`} enquiry={enquiry} workspace={workspace} products={products} flash={flash} />
                : <div className="empty detail-empty">
                  <strong>{products.length ? "Open an enquiry to get started" : "Start by adding your products"}</strong>
                  <p>{products.length ? "Capture what the retailer asked for and review the requested items against your catalogue." : "Import your catalogue to quote from your own prices and available stock."}</p>
                  {products.length ? <button className="secondary-button" onClick={() => dialog.current?.showModal()}>New enquiry</button>
                    : <Link className="primary-button" href="/?view=catalogue">Open catalogue</Link>}
                </div>}
            </section>
          </div>
          <dialog ref={dialog} aria-label="New enquiry" onCancel={(event) => event.preventDefault()}>
            <EnquiryForm voiceEnabled={voiceEnabled} close={() => dialog.current?.close()} onCreate={(id) => {
              dialog.current?.close();
              setNotice(undefined);
              router.push(`${href({ enquiry: id })}#quote`);
              router.refresh();
            }} />
          </dialog>
        </>}

        {view === "catalogue" && <Catalogue products={products} workspace={workspace} flash={flash} />}
        {view === "follow-ups" && <section className="panel follow-up-list" aria-label="Open follow-ups">
          <div className="panel-title"><h2>Open follow-ups</h2><span>{followUps.total}</span></div>
          {followUps.rows.map((task) => <div className="follow-up" key={task.id}>
            <div><Link href={`${href({ enquiry: task.enquiryId })}#quote`}><strong>{task.retailer}</strong></Link>
              <div className="meta-line"><span>{quoteNumber(task.enquiryId)}</span><time dateTime={task.dueAt}>Due {date(task.dueAt, workspace.timezone)}</time></div>
            </div>
            <button className="secondary-button" disabled={completing !== null || refreshing} onClick={() => complete(task.enquiryId)}>Mark complete</button>
          </div>)}
          {!followUps.rows.length && <div className="empty"><strong>No open follow-ups</strong><p>A follow-up appears here after you record a quote as shared.</p></div>}
          <Pagination page={page} total={followUps.total} view={view} />
        </section>}
      </div>
    </main>
  </div>;
}

function EnquiryForm({ voiceEnabled, close, onCreate }: { voiceEnabled: boolean; close: () => void; onCreate: (id: string) => void }) {
  const [message, setMessage] = useState("");
  const [retailer, setRetailer] = useState("");
  const [language, setLanguage] = useState("English");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const prior = useRef<{ data: string; id: string }>(null);
  const recordingRef = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: number }>(null);

  function stopRecording(discard = false) {
    const current = recordingRef.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    if (discard) current.recorder.onstop = null;
    if (current.recorder.state !== "inactive") current.recorder.stop();
    current.stream.getTracks().forEach((track) => track.stop());
    recordingRef.current = null;
  }

  useEffect(() => () => stopRecording(true), []);

  async function record() {
    if (recording) { stopRecording(); return; }
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("This browser cannot record audio. Paste or type the enquiry.");
      return;
    }
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm", "audio/mp4", "audio/ogg"].find((format) => MediaRecorder.isTypeSupported(format));
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        setRecording(false);
        setBusy(true);
        const format = recorder.mimeType.split(";")[0] || "audio/webm";
        const form = new FormData();
        form.set("audio", new Blob(chunks, { type: format }), `enquiry.${format.split("/")[1]}`);
        form.set("language", language === "Auto detect" ? "auto" : languageCode(language));
        try {
          const result = await post<{ transcript: string; language: string }>("/api/speech/transcribe", form);
          setMessage((text) => [text, result.transcript].filter(Boolean).join("\n").slice(0, 5000));
          if (language === "Auto detect") setLanguage(languageName(result.language));
        } catch (error) { setError((error as Error).message); }
        finally { setBusy(false); }
      };
      recorder.start();
      recordingRef.current = { recorder, stream, timer: window.setTimeout(() => stopRecording(), 29_000) };
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setError("Microphone unavailable. Paste or type the enquiry.");
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { retailer: retailer.trim(), message: message.trim(), language };
    const key = JSON.stringify(data);
    if (prior.current?.data !== key) prior.current = { data: key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const result = await post<{ id: string }>("/api/enquiries/process", { ...data, requestId: prior.current.id });
      setMessage("");
      setRetailer("");
      prior.current = null;
      onCreate(result.id);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  return <form className="capture-form" onSubmit={submit}>
    <div className="dialog-title"><h2>New enquiry</h2><button type="button" className="quiet-button" aria-label="Close"
      disabled={busy} onClick={() => { stopRecording(true); setRecording(false); close(); }}>×</button></div>
    <div className="field-grid">
      <label>Retailer or company<input required maxLength={120} value={retailer} onChange={(event) => setRetailer(event.target.value)} /></label>
      <label>Enquiry language<select disabled={recording} value={language} onChange={(event) => setLanguage(event.target.value)}>
        {voiceEnabled && <option>Auto detect</option>}
        {supportedLanguages.map((item) => <option key={item.code}>{item.name}</option>)}
      </select></label>
    </div>
    <label>Retailer message<textarea required minLength={2} maxLength={5000} rows={5} value={message}
      placeholder="Paste or type the request, including quantities and product details." onChange={(event) => setMessage(event.target.value)} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions">
      {voiceEnabled && <button type="button" className="secondary-button" disabled={busy} onClick={record}>{recording ? "Stop recording" : "Record voice"}</button>}
      <button className="primary-button" type="submit" disabled={busy || recording}>{busy ? "Working…" : "Capture enquiry"}</button>
    </div>
    {voiceEnabled && <small className="muted">Text and recordings may be processed by Sarvam AI. Recordings are limited to 29 seconds.</small>}
  </form>;
}

type EditableLine = { id: string; mention: string; product: string; quantity: string };

function QuoteDetail({ enquiry, workspace, products, flash }: { enquiry: Enquiry; workspace: Workspace; products: Product[]; flash: Notice }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [editing, setEditing] = useState(enquiry.status !== "approved");
  const label = (product: Product) => `${product.sku} · ${product.name}`;
  const [lines, setLines] = useState<EditableLine[]>(() => enquiry.lines.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    return { id: line.id, mention: line.mention, product: product ? label(product) : "", quantity: line.quantity?.toString() ?? "" };
  }));
  const [dirty, setDirty] = useState(false);
  const productByLabel = new Map(products.flatMap((product) => [[label(product), product], [product.sku, product]]));
  const reference = quoteNumber(enquiry.id);
  const shareText = [
    `${workspace.name} | Quote ${reference}`,
    `Prepared for ${enquiry.retailer}`,
    ...enquiry.pricedLines.map((line) => `${line.quantity} ${line.unit} × ${line.name} (${line.sku ?? "SKU unavailable"}) — ${money(line.amount, enquiry.currency)}`),
    `Subtotal: ${money(enquiry.subtotal, enquiry.currency)}`,
    "Taxes and delivery confirmed separately. Subject to availability.",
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

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lines.some((line) => line.product && !productByLabel.has(line.product))) {
      flash("Choose a catalogue suggestion or enter its exact SKU.", true);
      return;
    }
    const selected = lines.map((line) => {
      const product = productByLabel.get(line.product);
      return { mention: line.mention || product?.name || "Unresolved request", product_id: product?.id ?? null, quantity: line.quantity ? Number(line.quantity) : null };
    });
    await update({ action: "review", revision: enquiry.revision, lines: selected }, "Reviewed lines saved. Check the quote status.");
  }

  return <>
    <header className="detail-heading">
      <div><p className="eyebrow">{reference}</p><h2>{enquiry.retailer}</h2>
        <p className="muted">{date(enquiry.createdAt, workspace.timezone)} · {enquiry.language}</p></div>
      <Status item={enquiry} />
    </header>
    <div className="original"><h3>Retailer message</h3><p>{enquiry.message}</p></div>

    {editing && <form className="quote-editor" onSubmit={review}>
      <div className="section-heading"><h3>Review requested items</h3>
        {enquiry.status === "quote_ready" && !dirty && <button type="button" className="quiet-button" onClick={() => setEditing(false)}>Hide editor</button>}
      </div>
      <p className="muted">Compare the lines with the message. Select the exact SKU and confirm the quantity in its catalogue unit.</p>
      <datalist id="catalogue-products">{products.map((product) => <option key={product.id} value={label(product)} />)}</datalist>
      {lines.map((line, index) => {
        const product = productByLabel.get(line.product);
        const saved = enquiry.lines.find((item) => item.id === line.id);
        return <div className="editor-row" key={line.id}>
          <p className="line-mention">{line.mention || `Item ${index + 1}`}</p>
          <div className="line-fields">
            <label>Catalogue product {index + 1}<input type="text" list="catalogue-products" value={line.product}
              placeholder="Search by SKU or product" autoComplete="off" onChange={(event) => changeLine(line.id, { product: event.target.value })} /></label>
            <label>Quantity {index + 1}<input type="number" min={1} max={100000} step={1}
              value={line.quantity} onChange={(event) => changeLine(line.id, { quantity: event.target.value })} /></label>
            <button className="quiet-button remove-line" type="button" aria-label={`Remove item ${index + 1}`} onClick={() => {
              setLines((current) => current.filter((item) => item.id !== line.id)); setDirty(true);
            }}>×</button>
          </div>
          {product && <small className={saved?.state === "insufficient_stock" ? "form-error" : "muted"}>
            {money(product.price, workspace.currency)} / {product.unit} · {product.stock} in stock
            {saved?.state === "insufficient_stock" && " · Confirm a quantity within available stock"}
          </small>}
        </div>;
      })}
      <div className="form-actions">
        <button type="button" className="secondary-button" disabled={lines.length >= 30} onClick={() => {
          setLines((current) => [...current, { id: crypto.randomUUID(), mention: "", product: "", quantity: "" }]); setDirty(true);
        }}>＋ Add item</button>
        <button className="primary-button" disabled={busy || refreshing || !lines.length}>Prepare quote</button>
      </div>
    </form>}

    {(enquiry.status !== "needs_review" || enquiry.pricedLines.length > 0) && <div className="quote-block">
      <div className="section-heading"><h3>{enquiry.status === "needs_review" ? "Priced items" : "Quotation"}</h3>
        {!editing && enquiry.status === "quote_ready" && <button className="quiet-button" onClick={() => setEditing(true)}>Edit lines</button>}</div>
      <QuoteTable enquiry={enquiry} />
      <p className="muted">Taxes and delivery are confirmed separately. Stock is subject to availability.</p>
      {enquiry.status === "quote_ready" && <button className="primary-button" disabled={busy || refreshing || dirty}
        onClick={() => update({ action: "approve", revision: enquiry.revision }, "Quote approved and ready to share.")}>Approve quote</button>}
    </div>}

    {enquiry.status === "approved" && enquiry.pricedLines.length > 0 && <div className="share-panel">
      <h3>{enquiry.sharedAt ? "Quote shared" : "Share the quote"}</h3>
      <p className="muted">{enquiry.sharedAt ? `Recorded ${date(enquiry.sharedAt, workspace.timezone)}`
        : "Send the quote to the retailer, then record sharing to schedule a follow-up."}</p>
      <div className="share-actions">
        <button className="secondary-button" onClick={async () => {
          try { await navigator.clipboard.writeText(shareText); flash("Quote copied."); }
          catch { flash("Clipboard access is unavailable. Use Print or save PDF.", true); }
        }}>Copy quote</button>
        <button className="secondary-button" onClick={() => window.print()}>Print or save PDF</button>
        {whatsapp.length <= 3900 && <a className="secondary-button" href={whatsapp} target="_blank" rel="noreferrer">Open WhatsApp ↗</a>}
        {!enquiry.sharedAt && <button className="primary-button" disabled={busy || refreshing} onClick={() =>
          update({ action: "share", revision: enquiry.revision }, "Sharing recorded and follow-up scheduled.")}>Record as shared</button>}
      </div>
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
      <QuoteTable enquiry={enquiry} />
      <p>Taxes and delivery are confirmed separately. Stock is subject to availability.</p>
    </article>}
  </>;
}

function QuoteTable({ enquiry }: { enquiry: Enquiry }) {
  return <>
    <div className="table-scroll"><table>
      <thead><tr><th>Product</th><th>Quantity</th><th>Unit price</th><th>Amount</th></tr></thead>
      <tbody>{enquiry.pricedLines.map((line, index) => <tr key={index}>
        <td><strong>{line.name}</strong><small>{line.sku}</small></td>
        <td>{line.quantity} {line.unit}</td><td>{money(line.price, enquiry.currency)}</td><td>{money(line.amount, enquiry.currency)}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="quote-total"><span>Subtotal</span><strong>{money(enquiry.subtotal, enquiry.currency)}</strong></div>
  </>;
}

function Catalogue({ products, workspace, flash }: { products: Product[]; workspace: Workspace; flash: Notice }) {
  const router = useRouter();
  const uploader = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [visible, setVisible] = useState(50);
  const term = search.trim().toLowerCase();
  const matches = products.filter((item) => [item.name, item.sku, ...item.aliases].some((value) => value.toLowerCase().includes(term)));

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.set("file", file);
      const result = await post<{ imported: number }>("/api/catalogue/import", data);
      flash(`Imported ${result.imported} catalogue ${result.imported === 1 ? "row" : "rows"}.`);
      router.refresh();
    } catch (error) { flash((error as Error).message, true); }
    finally { setBusy(false); }
  }

  return <section className="panel catalogue" aria-label="Product catalogue">
    <div className="catalogue-toolbar">
      <label>Search products<input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setVisible(50); }} placeholder="Name, SKU or alias" /></label>
      {workspace.role === "owner" && <div className="share-actions">
        <a className="secondary-button" href="/catalogue-template.csv" download>Download CSV template</a>
        <input className="sr-only" ref={uploader} type="file" accept=".csv,text/csv" aria-label="Upload catalogue CSV" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void upload(file);
          event.currentTarget.value = "";
        }} />
        <button className="primary-button" disabled={busy} onClick={() => uploader.current?.click()}>{busy ? "Importing…" : "Import catalogue"}</button>
      </div>}
    </div>
    {matches.length ? <>
      <div className="table-scroll"><table>
        <thead><tr><th>Product</th><th>SKU</th><th>Aliases</th><th>Unit price</th><th>Stock</th></tr></thead>
        <tbody>{matches.slice(0, visible).map((item) => <tr key={item.id}>
          <td><strong>{item.name}</strong></td><td><code>{item.sku}</code></td><td>{item.aliases.join(", ") || "—"}</td>
          <td>{money(item.price, workspace.currency)} / {item.unit}</td><td>{item.stock}</td>
        </tr>)}</tbody>
      </table></div>
      <div className="pagination"><span>Showing {Math.min(visible, matches.length)} of {matches.length} products</span>
        {visible < matches.length && <button className="quiet-button" onClick={() => setVisible((current) => current + 50)}>Show more</button>}</div>
    </> : <div className="empty"><strong>{products.length ? "No matching products" : "Your catalogue is empty"}</strong>
      <p>{products.length ? "Try a different name, SKU, or alias." : "Use the CSV template to add products, prices, and stock. Uploading a SKU again updates that product."}</p></div>}
  </section>;
}
