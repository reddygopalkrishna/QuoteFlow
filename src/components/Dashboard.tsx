"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { demoProducts } from "@/lib/catalogue";
import { languageCode, languageName, supportedLanguages } from "@/lib/languages";
import type { Enquiry, Product, QuoteLine } from "@/lib/types";

const demoInitialEnquiries: Enquiry[] = [
  { id: "QF-1042", retailer: "Ravi Electricals", message: "Need 12 LED bulbs and 4 ceiling fans. Please share your price.", language: "English", status: "Quote ready", time: "10:42 AM", total: 12420, lines: [{ mention: "LED bulbs", quantity: 12, unit: "piece", product: demoProducts[0], lineTotal: 1020, status: "matched" }, { mention: "ceiling fans", quantity: 4, unit: "piece", product: demoProducts[1], lineTotal: 11400, status: "matched" }], reply: "Your draft quote is ready for review.", activities: ["Enquiry received via demo inbox", "Products matched to catalogue", "Stock and price checked", "Quote draft calculated"] },
  { id: "QF-1041", retailer: "Lakshmi Traders", message: "Need 30 fans, can you deliver this week?", language: "English", status: "Needs review", time: "10:18 AM", total: 0, lines: [{ mention: "fans", quantity: 30, unit: "piece", product: demoProducts[1], lineTotal: null, status: "insufficient_stock" }], reply: "We are checking availability and delivery.", activities: ["Enquiry received via demo inbox", "Stock check found a shortfall", "Delivery request needs confirmation; no promise was made", "Waiting for operator review"] },
  { id: "QF-1039", retailer: "City Power & Lights", message: "Please send 50 LED bulbs and 10 switchboards.", language: "English", status: "Follow-up due", time: "Yesterday", total: 7350, lines: [{ mention: "LED bulbs", quantity: 50, unit: "piece", product: demoProducts[0], lineTotal: 4250, status: "matched" }, { mention: "switchboards", quantity: 10, unit: "piece", product: demoProducts[2], lineTotal: 3100, status: "matched" }], reply: "Quote sent in demo mode.", followUpDueAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(), activities: ["Quote approved by sales operator", "Demo send recorded", "Follow-up reminder created"] },
];

const navItems = ["Overview", "Enquiries", "Catalogue", "Follow-ups", "Settings"] as const;
type NavItem = typeof navItems[number];

type DashboardProps = {
  mode?: "demo" | "live";
  workspaceName?: string;
  workspaceRole?: "owner" | "operator";
  initialProducts?: Product[];
  initialEnquiries?: Enquiry[];
};

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);
}

export default function Dashboard({ mode = "demo", workspaceName = "Suryan Electrical", workspaceRole = "owner", initialProducts = demoProducts, initialEnquiries = demoInitialEnquiries }: DashboardProps) {
  const isDemo = mode === "demo";
  const [section, setSection] = useState<NavItem>("Enquiries");
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [enquiries, setEnquiries] = useState<Enquiry[]>(initialEnquiries);
  const [selectedId, setSelectedId] = useState(initialEnquiries[0]?.id ?? "");
  const [message, setMessage] = useState("");
  const [language, setLanguage] = useState("English");
  const [retailer, setRetailer] = useState("");
  const [processing, setProcessing] = useState(false);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");
  const [importing, setImporting] = useState(false);
  const [filter, setFilter] = useState("All enquiries");
  const recorder = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const selected = enquiries.find((enquiry) => enquiry.id === selectedId) ?? enquiries[0];

  useEffect(() => {
    if (!isDemo) return;
    const saved = localStorage.getItem("quoteflow-demo-enquiries");
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as Enquiry[];
        if (parsed.length) { setEnquiries(parsed); setSelectedId(parsed[0].id); }
      } catch { localStorage.removeItem("quoteflow-demo-enquiries"); }
    }
  }, [isDemo]);

  useEffect(() => {
    if (!isDemo) return;
    localStorage.setItem("quoteflow-demo-enquiries", JSON.stringify(enquiries));
  }, [enquiries, isDemo]);

  const filtered = useMemo(() => filter === "All enquiries" ? enquiries : enquiries.filter((item) => item.status === filter), [enquiries, filter]);
  const readyCount = enquiries.filter((item) => item.status === "Quote ready").length;
  const reviewCount = enquiries.filter((item) => item.status === "Needs review").length;
  const followupCount = enquiries.filter((item) => item.followUpDueAt && !item.followUpDone).length;

  async function processEnquiry() {
    if (!message.trim()) { setNotice("Add the retailer’s message before processing."); return; }
    setProcessing(true); setNotice("");
    try {
      const response = await fetch("/api/enquiries/process", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message, language, retailer }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not process this enquiry.");
      const nextSequence = Math.max(1043, ...enquiries.map((item) => (Number(item.id.match(/\d+$/)?.[0]) || 1042) + 1));
      const id = data.enquiryId ? `QF-${String(data.enquiryId).slice(0, 8).toUpperCase()}` : `QF-${nextSequence}`;
      const item: Enquiry = { id, recordId: data.enquiryId, retailer: retailer.trim() || "New retailer", message, language: data.extraction.language || language, status: data.status, time: new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(new Date()), total: data.total, lines: data.lines as QuoteLine[], reply: data.reply, activities: data.activity, followUpDueAt: data.followUpDueAt ?? (data.status === "Quote ready" ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() : undefined) };
      setEnquiries((current) => [item, ...current]); setSelectedId(id); setSection("Enquiries"); setMessage(""); setRetailer(""); setNotice(data.provider === "demo-parser" ? "Processed with demo fallback. Configure Sarvam to enable multilingual AI extraction." : "QuoteFlow checked the catalogue and prepared a draft.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not process this enquiry.");
    } finally { setProcessing(false); }
  }

  async function toggleRecording() {
    if (recording) { recorder.current?.stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { setNotice("This browser cannot record audio. Paste the enquiry text instead."); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      chunks.current = [];
      mediaRecorder.ondataavailable = (event) => { if (event.data.size) chunks.current.push(event.data); };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop()); setRecording(false);
        const blob = new Blob(chunks.current, { type: mediaRecorder.mimeType || "audio/webm" });
        const form = new FormData(); form.append("audio", blob, "retailer-enquiry.webm"); form.append("language", language === "Auto detect" ? "auto" : languageCode(language));
        setProcessing(true);
        try {
          const response = await fetch("/api/speech/transcribe", { method: "POST", body: form }); const data = await response.json();
          if (!response.ok) throw new Error(data.error ?? "Transcription failed.");
          setMessage((current) => [current, data.transcript].filter(Boolean).join(" ")); if (language === "Auto detect") setLanguage(languageName(data.language)); setNotice(`Transcript ready (${languageName(data.language)}). Review it before processing.`);
        } catch (error) { setNotice(error instanceof Error ? error.message : "Transcription failed."); }
        finally { setProcessing(false); }
      };
      recorder.current = mediaRecorder; mediaRecorder.start(); setRecording(true); setNotice("Recording enquiry. Select stop when finished.");
    } catch { setNotice("Microphone permission is unavailable. Paste the enquiry text instead."); }
  }

  function updateEnquiry(next: Enquiry) { setEnquiries((current) => current.map((item) => item.id === next.id ? next : item)); }
  async function markApproved() {
    if (!selected || selected.status !== "Quote ready") return;
    if (!isDemo) {
      if (!selected.recordId) { setNotice("This enquiry is missing its database record ID. Refresh and try again."); return; }
      try {
        const response = await fetch(`/api/enquiries/${selected.recordId}/approve`, { method: "POST" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Could not approve this quote.");
      } catch (error) { setNotice(error instanceof Error ? error.message : "Could not approve this quote."); return; }
    }
    updateEnquiry({ ...selected, status: "Approved", activities: [...(selected.activities ?? []), "Operator approved quote", "Simulated send recorded — no external message sent", "Follow-up reminder created"] });
    setNotice(isDemo ? "Approved in demo mode. No customer message was actually sent." : "Quote approved. No customer message was sent because no channel is connected.");
  }
  async function completeFollowUp(id: string) {
    const target = enquiries.find((item) => item.id === id);
    if (!target) return;
    if (!isDemo) {
      if (!target.recordId) return;
      const response = await fetch(`/api/follow-ups/${target.recordId}/complete`, { method: "POST" });
      if (!response.ok) { setNotice("Could not complete this follow-up. Try again."); return; }
    }
    updateEnquiry({ ...target, followUpDone: true, activities: [...(target.activities ?? []), "Operator completed follow-up task"] });
  }
  async function importCatalogue(file: File) {
    if (isDemo) { setNotice("Catalogue import is available in a connected business workspace."); return; }
    setImporting(true);
    const form = new FormData(); form.set("file", file);
    try {
      const response = await fetch("/api/catalogue/import", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Catalogue import failed.");
      setNotice(`Imported ${data.imported} catalogue rows. Reloading your workspace…`);
      window.location.reload();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Catalogue import failed."); }
    finally { setImporting(false); }
  }
  async function signOut() {
    if (isDemo) return;
    await fetch("/api/auth/signout", { method: "POST" });
    window.location.assign("/login");
  }
  function resetDemo() { if (!isDemo) return; localStorage.removeItem("quoteflow-demo-enquiries"); setProducts(demoProducts); setEnquiries(demoInitialEnquiries); setSelectedId("QF-1042"); setNotice("Demo data restored."); }

  return <main className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#home" onClick={(event) => { event.preventDefault(); setSection("Overview"); }}><span className="brand-mark">q</span><span>quoteflow<span className="brand-period">.</span></span></a>
      <div className="workspace-label">WORKSPACE</div>
      <button className="workspace-switch"><span className="workspace-avatar">{workspaceName.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span><span className="workspace-copy"><strong>{workspaceName}</strong><small>{isDemo ? "Demo distributor" : workspaceRole === "owner" ? "Workspace owner" : "Sales operator"}</small></span><span className="chevron">⌄</span></button>
      <div className="nav-label">WORKSPACE</div>
      <nav className="main-nav" aria-label="Main navigation">{navItems.map((item, index) => <button key={item} className={`nav-item ${section === item ? "active" : ""}`} onClick={() => setSection(item)}><span className="nav-icon">{["⌂", "▤", "◫", "◷", "⚙"][index]}</span><span>{item}</span>{item === "Enquiries" && reviewCount > 0 && <span className="nav-count">{reviewCount}</span>}</button>)}</nav>
      <div className="sidebar-bottom">{isDemo && <div className="plan-card"><span className="plan-kicker">DEMO MODE</span><strong>Sample workspace</strong><p>Quotes and customer sends are simulated.</p><button onClick={resetDemo}>Reset demo data <span>↻</span></button></div>}<button className="profile" onClick={signOut} aria-label={isDemo ? "Demo profile" : "Sign out of QuoteFlow"}><span className="profile-avatar">{workspaceRole === "owner" ? "OW" : "OP"}</span><span className="profile-copy"><strong>{workspaceRole === "owner" ? "Workspace owner" : "Sales operator"}</strong><small>{isDemo ? "Demo profile" : "Sign out"}</small></span><span className="chevron">{isDemo ? "···" : "↗"}</span></button></div>
    </aside>

    <section className="main-column">
      <header className="topbar"><div className="breadcrumbs"><span>{workspaceName}</span><span className="crumb-sep">/</span><strong>{section}</strong></div><div className="topbar-actions"><span className="environment-pill"><i /> {isDemo ? "Demo environment" : "Live workspace"}</span><button className="help-button" aria-label="Help">?</button></div></header>
      {notice && <div className="notice" role="status"><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
      {section === "Enquiries" || section === "Overview" ? <div className="content-area">
        <div className="page-heading"><div><div className="eyebrow">SALES OPERATIONS <span>·</span> {isDemo ? "DEMO WORKSPACE" : "LIVE WORKSPACE"}</div><h1>{section === "Overview" ? "Good morning" : "Enquiries"}</h1><p>{section === "Overview" ? "Here’s what needs your attention today." : "Your sales teammate is keeping every request moving."}</p></div><button className="primary-button" onClick={() => document.getElementById("new-enquiry")?.scrollIntoView({ behavior: "smooth", block: "center" })}><span>＋</span> New enquiry</button></div>
        <div className="metric-row"><div className="metric-card"><span>Waiting for review</span><strong>{reviewCount.toString().padStart(2, "0")}</strong><small><b className="metric-dot amber" /> Needs your attention</small></div><div className="metric-card"><span>Quotes ready</span><strong>{readyCount.toString().padStart(2, "0")}</strong><small><b className="metric-dot green" /> Checked against catalogue</small></div><div className="metric-card"><span>Follow-ups due</span><strong>{followupCount.toString().padStart(2, "0")}</strong><small><b className="metric-dot terracotta" /> Keep the conversation going</small></div><div className="metric-note"><span className="note-icon">✳</span><div><strong>Your teammate is on it</strong><p>Incoming requests are checked against your catalogue before a quote is prepared.</p></div></div></div>
        <div className="work-grid">
          <section className="queue-panel"><div className="panel-heading"><div><h2>Recent enquiries</h2><p>Track requests from first message to follow-up.</p></div><button className="text-button" onClick={() => setFilter(filter === "All enquiries" ? "Needs review" : "All enquiries")}>{filter} <span>⌄</span></button></div>
            <div className="queue-list">{filtered.map((item) => <button key={item.id} className={`queue-item ${selectedId === item.id ? "selected" : ""}`} onClick={() => setSelectedId(item.id)}><span className={`queue-avatar avatar-${item.id.slice(-1)}`}>{item.retailer.split(" ").map((word) => word[0]).slice(0, 2).join("")}</span><span className="queue-main"><span className="queue-top"><strong>{item.retailer}</strong><time>{item.time}</time></span><span className="queue-preview">{item.message}</span><span className={`status-chip status-${item.status.toLowerCase().replaceAll(" ", "-")}`}><i />{item.status}</span></span></button>)}{filtered.length === 0 && <div className="empty-state"><span>⌁</span><strong>No enquiries in this view</strong><p>Switch to all enquiries or add a new request.</p></div>}</div>
            <div className="queue-footer"><span>Showing {filtered.length} of {enquiries.length} enquiries</span><button onClick={() => setFilter("All enquiries")}>View all <span>→</span></button></div>
          </section>

          <section className="detail-panel">{selected && <><div className="detail-heading"><div><div className="detail-id">ENQUIRY <span>{selected.id}</span></div><h2>{selected.retailer}</h2><p>Received today at {selected.time} <span>·</span> {selected.language}</p></div><button className="more-button" aria-label="More options">···</button></div>
            <div className="source-card"><div className="section-caption"><span>RETAILER MESSAGE</span><span className="channel-tag"><i /> In-app simulator</span></div><p>“{selected.message}”</p><button className="view-original" onClick={() => setNotice("This is the complete original demo message.")}>View original message <span>↗</span></button></div>
            <div className="agent-header"><div className="agent-avatar">q</div><div><strong>QuoteFlow handled the first pass</strong><span>Here’s what I found in your catalogue.</span></div><span className={`verified-label ${selected.lines?.some((line) => line.status !== "matched") ? "needs-check" : ""}`}><i />{selected.lines?.some((line) => line.status !== "matched") ? "Review needed" : "Data checked"}</span></div>
            <div className="lines-table"><div className="table-head"><span>PRODUCT</span><span>QTY</span><span>UNIT PRICE</span><span>AMOUNT</span></div>{selected.lines?.length ? selected.lines.map((line, index) => <div className="product-line" key={`${line.mention}-${index}`}><div className="product-name"><span className="product-thumb">{line.product?.sku.startsWith("LGT") ? "◉" : line.product?.sku.startsWith("FAN") ? "◌" : "▦"}</span><span><strong>{line.product?.name ?? line.mention}</strong><small>{line.product?.sku ?? "Product needs matching"}{line.status === "matched" && <em> · {line.product?.stock} in stock</em>}</small></span></div><span className="quantity-cell">{line.quantity} <small>{line.unit}</small></span><span>{line.product ? formatINR(line.product.price) : "—"}</span><strong>{line.lineTotal !== null ? formatINR(line.lineTotal) : "Review"}</strong>{line.status !== "matched" && <div className="line-warning">{line.status === "insufficient_stock" ? `Only ${line.product?.stock ?? 0} available — adjust quantity or confirm supply.` : "Choose a catalogue match before preparing this quote."}</div>}</div>) : <div className="empty-state compact-empty">No resolved products yet. Review the original enquiry and add a catalogue match.</div>}</div>
            <div className="quote-total"><span>Quote subtotal <small>· Demo values, before any configured tax</small></span><strong>{formatINR(selected.total ?? 12420)}</strong></div>
            <div className={`policy-note ${selected.lines?.some((line) => line.status !== "matched") ? "review-note" : ""}`}><span className="policy-icon">{selected.lines?.some((line) => line.status !== "matched") ? "!" : "✓"}</span><p><strong>{selected.lines?.some((line) => line.status !== "matched") ? "Some details need review" : "Price and availability verified"}</strong><br />{selected.lines?.some((line) => line.status !== "matched") ? "This amount is not a final quote until each requested line is resolved." : "Totals use your saved catalogue price and current demo stock."}</p></div>
            {selected.activities?.some((entry) => entry.includes("delivery")) && <div className="policy-note review-note"><span className="policy-icon">!</span><p><strong>Delivery needs confirmation</strong><br />No delivery schedule is configured; the agent did not promise a date.</p></div>}
            <div className="reply-draft"><div className="section-caption"><span>CUSTOMER REPLY DRAFT</span><span className="draft-tag">NOT SENT</span></div><p>{selected.reply ?? "Thanks for your enquiry. Our team will confirm the details shortly."}</p></div>
            <div className="detail-actions"><button className="secondary-button" onClick={() => setNotice("Quote draft saved. No external message has been sent.")}>Save draft</button><button className="approve-button" disabled={selected.status !== "Quote ready"} onClick={markApproved}>Approve quote (demo) <span>→</span></button></div><div className="simulated-caption">Demo only · Approval is recorded; no customer message is sent</div>
            <div className="timeline"><div className="timeline-title">ACTIVITY <button onClick={() => setNotice("Activity is stored in this browser demo.")}>View log <span>↗</span></button></div>{(selected.activities ?? []).slice(0, 4).map((entry, index) => <div className="timeline-row" key={`${entry}-${index}`}><span className={`timeline-marker ${index === 0 ? "first" : ""}`} /><span>{entry}</span><time>{index === 0 ? selected.time : "Just now"}</time></div>)}</div>
          </>}</section>
        </div>

          <section className="new-enquiry" id="new-enquiry"><div className="new-enquiry-intro"><span className="eyebrow">LET YOUR TEAMMATE TAKE THE FIRST PASS</span><h2>Bring in a new enquiry</h2><p>Paste what the retailer sent or record a short voice note. QuoteFlow checks the request against your catalogue.</p><div className="trust-line"><span>✓</span> Your prices and stock stay the source of truth</div></div><div className="composer"><div className="composer-meta"><label>RETAILER <input value={retailer} onChange={(event) => setRetailer(event.target.value)} placeholder="e.g. Ravi Electricals" /></label><label>LANGUAGE <select value={language} onChange={(event) => setLanguage(event.target.value)}>{supportedLanguages.map((item) => <option key={item.code}>{item.name}</option>)}<option>Auto detect</option></select></label></div><textarea value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Paste the retailer’s order message here… e.g. Need 12 LED bulbs and 4 ceiling fans for tomorrow. Please share your price." rows={3} /><div className="composer-actions"><button className={`record-button ${recording ? "recording" : ""}`} onClick={toggleRecording}><span>{recording ? "■" : "●"}</span>{recording ? "Stop recording" : "Record voice"}</button><span className="composer-hint">Your teammate will prepare a draft for review.</span><button className="primary-button process-button" disabled={processing} onClick={processEnquiry}>{processing ? <><span className="mini-loader" /> Working…</> : <>Process enquiry <span>→</span></>}</button></div></div></section>
        <footer className="page-footer"><span>QuoteFlow is an independent demo product. Sample catalogue values are fictional.</span><span>Questions? <button onClick={() => setNotice("This prototype is for demonstration and workflow validation.")}>About this demo</button></span></footer>
      </div> : <SimpleSection section={section} products={products} enquiries={enquiries} onCompleteFollowUp={completeFollowUp} onBack={() => setSection("Enquiries")} onReset={resetDemo} onCatalogueImport={importCatalogue} importing={importing} canManageCatalogue={isDemo || workspaceRole === "owner"} isDemo={isDemo} />}
    </section>
  </main>;
}

function SimpleSection({ section, products, enquiries, onCompleteFollowUp, onBack, onReset, onCatalogueImport, importing, canManageCatalogue, isDemo }: { section: NavItem; products: Product[]; enquiries: Enquiry[]; onCompleteFollowUp: (id: string) => void; onBack: () => void; onReset: () => void; onCatalogueImport: (file: File) => void; importing: boolean; canManageCatalogue: boolean; isDemo: boolean }) {
  const csvInput = useRef<HTMLInputElement>(null);
  return <div className="content-area simple-page"><div className="page-heading"><div><div className="eyebrow">QUOTEFlow WORKSPACE</div><h1>{section}</h1><p>{section === "Catalogue" ? "Products and prices used to check every retailer quote." : section === "Follow-ups" ? "Keep retailer conversations moving with clear next steps." : section === "Settings" ? "Business rules that guide your sales teammate." : "A quick view of your sales operations."}</p></div>{section === "Catalogue" && canManageCatalogue && <><input ref={csvInput} className="visually-hidden" type="file" accept=".csv,text/csv" aria-label="Upload catalogue CSV" onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) onCatalogueImport(file); event.currentTarget.value = ""; }} /><button className="primary-button" disabled={importing} onClick={() => csvInput.current?.click()}>{importing ? "Importing…" : "＋ Import catalogue"}</button></>}</div>
    {section === "Catalogue" ? <div className="catalogue-panel"><div className="catalogue-toolbar"><strong>{products.length} {isDemo ? "demo products" : "active products"}</strong><span>{isDemo ? "Sample values · INR" : "Business catalogue · prices in INR"}</span></div><div className="catalogue-table"><div className="catalogue-head"><span>PRODUCT</span><span>SKU</span><span>ALIASES</span><span>PRICE</span><span>STOCK</span></div>{products.map((product) => <div className="catalogue-row" key={product.id}><strong>{product.name}</strong><code>{product.sku}</code><span>{product.aliases.slice(0, 2).join(", ")}</span><span>{formatINR(product.price)} / {product.unit}</span><span>{product.stock} {product.unit}</span></div>)}</div><p className="catalogue-footnote">{isDemo ? "Sample values are fictional. Connect a business workspace to import and maintain your own products." : <a href="/catalogue-template.csv" download>Download the CSV template</a>}</p></div> : section === "Settings" ? <div className="settings-grid"><div className="settings-card"><span className="settings-icon">⌘</span><h3>Quote approval</h3><p>Every quote in this prototype is reviewed by a person before it is marked sent.</p><div className="setting-line"><span>Human approval required</span><span className="toggle on"><i /></span></div></div><div className="settings-card"><span className="settings-icon">◉</span><h3>Business identity</h3><p>Business workspace profile and team settings.</p><div className="setting-line"><span>Default currency</span><strong>INR · ₹</strong></div></div><div className="settings-card"><span className="settings-icon">↗</span><h3>Connected channels</h3><p>Retailer messages are entered manually in this workspace. WhatsApp can be connected later.</p><div className="setting-line"><span>WhatsApp</span><span className="coming-soon">Not connected</span></div></div></div> : section === "Follow-ups" ? <div className="followup-list">{enquiries.filter((item) => item.followUpDueAt && !item.followUpDone).map((item) => <div className="followup-card" key={item.id}><div className="followup-calendar">24h</div><div><span className="followup-label">SCHEDULED · {item.id}</span><h3>Follow up with {item.retailer}</h3><p>Check whether they need changes to the quote or are ready to order.</p></div><button className="followup-status" onClick={() => onCompleteFollowUp(item.id)}>Mark complete</button></div>)}{!enquiries.some((item) => item.followUpDueAt && !item.followUpDone) && <div className="empty-state"><strong>No open follow-ups</strong><p>QuoteFlow schedules a reminder when a quote draft is ready.</p></div>}</div> : <div className="overview-card"><div className="overview-illustration">q.</div><div><span className="eyebrow">SALES OPERATIONS</span><h2>Every enquiry, moving forward.</h2><p>QuoteFlow reads retailer requests, checks verified business data, and prepares the next best action for your team.</p><button className="primary-button" onClick={onBack}>Open enquiries <span>→</span></button></div>{isDemo && <button className="reset-link" onClick={onReset}>Reset demo data</button>}</div>}
    <footer className="page-footer"><span>{isDemo ? "QuoteFlow is an independent demo product. Sample catalogue values are fictional." : `QuoteFlow workspace · ${products.length} active catalogue products`}</span><span><button onClick={onBack}>Return to enquiries</button>{isDemo && <> · <button onClick={onReset}>Reset demo data</button></>}</span></footer></div>;
}
