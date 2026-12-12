"use client";

import { ArrowRight, CheckCircle2, ClipboardList, Clock3, Files, Inbox, LogOut, Package, Plus, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Brand } from "./AuthLayout";
import { CatalogueView } from "./CatalogueView";
import { DeskSearch, EmptyState, Filters, Pagination, Status, enquiryFilters, href, type Notice, type Page, type View } from "./DeskUI";
import { EnquiryForm } from "./EnquiryForm";
import { FollowUps } from "./FollowUps";
import { QuoteDetail } from "./QuoteDetail";
import { quoteNumber } from "@/lib/format";
import type { CatalogueProduct, Enquiry, Product } from "@/lib/types";
import type { DeskSummary, EnquirySummary, FollowUp, Workspace } from "@/lib/supabase/workspace";

type DashboardProps = {
  workspace: Workspace;
  lineProducts: Product[];
  catalogue: Page<CatalogueProduct>;
  summary: DeskSummary | null;
  inbox: Page<EnquirySummary>;
  followUps: Page<FollowUp>;
  view: View;
  enquiry: Enquiry | null;
  page: number;
  filter: string;
  search: string;
  voiceEnabled: boolean;
  now: string;
  siteOrigin: string;
};

const navigation = [
  { view: "enquiries", label: "Enquiries", icon: Inbox, help: "Review requests, approve quotations, and track customer responses." },
  { view: "catalogue", label: "Catalogue", icon: Package, help: "Keep the prices, units, and stock used in your quotations current." },
  { view: "follow-ups", label: "Follow-ups", icon: Clock3, help: "Prioritize callbacks and update the next contact time." },
] as const;

export default function Dashboard({ workspace, view, catalogue, summary, lineProducts, inbox, enquiry, followUps, page, filter, search, voiceEnabled, now, siteOrigin }: DashboardProps) {
  const router = useRouter();
  const [notice, setNotice] = useState<{ text: string; error: boolean }>();
  const flash: Notice = (text, error = false) => setNotice({ text, error });
  const dialog = useRef<HTMLDialogElement>(null);
  const current = navigation.find((item) => item.view === view)!;

  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <div className="workspace-label">
        <span className="workspace-avatar" aria-hidden="true">{workspace.name.slice(0, 1).toUpperCase()}</span>
        <div><strong title={workspace.name}>{workspace.name}</strong><small>{workspace.role === "owner" ? "Workspace owner" : "Sales operator"}</small></div>
      </div>
      <nav className="main-nav" aria-label="Workspace">
        {navigation.map(({ view: tab, label, icon: Icon }) => <Link key={tab} href={href({ view: tab })}
          aria-current={view === tab ? "page" : undefined} onClick={() => setNotice(undefined)}>
          <Icon size={18} strokeWidth={1.8} aria-hidden="true" />{label}</Link>)}
      </nav>
      <form className="signout" action="/api/auth/signout" method="post">
        <button type="submit" className="quiet-button"><LogOut size={17} aria-hidden="true" /> Sign out</button>
      </form>
    </aside>

    <main className="main-column">
      <header className="topbar"><span className="workspace-crumb">{workspace.name}</span><span aria-hidden="true">/</span><strong>{current.label}</strong></header>
      <div className="content">
        <div className="page-heading">
          <div><h1>{current.label}</h1><p>{current.help}</p></div>
          {view === "enquiries" && <button className="primary-button" onClick={() => dialog.current?.showModal()}><Plus size={17} aria-hidden="true" /> New enquiry</button>}
        </div>
        {notice && <div className={`notice ${notice.error ? "error" : ""}`} role={notice.error ? "alert" : "status"}>
          <span>{notice.text}</span><button className="quiet-button" onClick={() => setNotice(undefined)} aria-label="Dismiss message"><X size={16} /></button>
        </div>}

        {view === "enquiries" && <>
          {summary && (summary.hasCatalogue || inbox.total > 0) && <Pipeline summary={summary} />}
          {!summary?.hasCatalogue && !inbox.total && !search && !filter && !enquiry
            ? <section className="panel start-panel">
              <div className="start-intro">
                <div className="start-icon"><ClipboardList size={28} strokeWidth={1.5} aria-hidden="true" /></div>
                <h2>Set up your sales desk</h2>
                <p>Add the products you quote most often. Every price and stock check will use your catalogue.</p>
                <Link className="primary-button" href="/?view=catalogue">Open catalogue <ArrowRight size={16} aria-hidden="true" /></Link>
              </div>
              <ol className="start-steps">
                <li><Package /><div><strong>Add catalogue products</strong><p>Enter a SKU or import your price list.</p></div></li>
                <li><Inbox /><div><strong>Capture a retailer request</strong><p>Paste the message and confirm the requested lines.</p></div></li>
                <li><Send /><div><strong>Send and track a quote</strong><p>Give your retailer a link and see their response here.</p></div></li>
              </ol>
            </section>
            : <div className="desk">
              <section className="panel inbox" aria-label="Enquiry inbox">
                <div className="panel-title"><h2>Inbox</h2><span>{inbox.total} {inbox.total === 1 ? "enquiry" : "enquiries"}</span></div>
                <div className="inbox-search"><DeskSearch key={search} current={search} filter={filter} view="enquiries"
                  label="Search enquiries" placeholder="Retailer, request, or quote ID" /></div>
                <Filters view={view} filters={enquiryFilters} current={filter} search={search} label="Filter enquiries" />
                <div className="inbox-list">
                  {inbox.rows.map((item) => <Link key={item.id} className="enquiry-item"
                    aria-current={enquiry?.id === item.id ? "true" : undefined}
                    href={`${href({ page, status: filter, search, enquiry: item.id })}#quote`} onClick={() => setNotice(undefined)}>
                    <span className="enquiry-icon" aria-hidden="true">{item.retailer.slice(0, 1).toUpperCase()}</span>
                    <div className="enquiry-text">
                      <span className="inbox-name">{item.retailer}</span>
                      <span className="inbox-preview">{item.message}</span>
                      <span className="meta-line"><Status item={item} /><span className="mono enquiry-reference">{quoteNumber(item.id)}</span></span>
                    </div>
                  </Link>)}
                  {!inbox.rows.length && <EmptyState icon={<Inbox size={20} />} title={search ? "No matching enquiries" : "No enquiries in this view"}
                    description={search ? "Try a different retailer, phrase, or quote ID." : "Choose another status or capture a new retailer request."} />}
                </div>
                <Pagination page={page} total={inbox.total} view={view} filter={filter} search={search} />
              </section>
              <section id="quote" className="panel detail" aria-label="Enquiry detail">
                {enquiry ? <QuoteDetail key={`${enquiry.id}:${enquiry.revision}`} enquiry={enquiry} workspace={workspace}
                  products={lineProducts} flash={flash} now={now} siteOrigin={siteOrigin} />
                  : <EmptyState icon={<Files size={22} />} title="Open an enquiry" description="Select an enquiry to see the original message, quotation, and activity." />}
              </section>
            </div>}
          <dialog ref={dialog} aria-label="New enquiry" onCancel={(event) => event.preventDefault()}>
            <EnquiryForm voiceEnabled={voiceEnabled} close={() => dialog.current?.close()} onCreate={(id) => {
              dialog.current?.close();
              setNotice(undefined);
              router.push(`${href({ enquiry: id })}#quote`);
              router.refresh();
            }} />
          </dialog>
        </>}

        {view === "catalogue" && <CatalogueView catalogue={catalogue} workspace={workspace} page={page} filter={filter} search={search} flash={flash} />}
        {view === "follow-ups" && <FollowUps workspace={workspace} followUps={followUps} page={page} filter={filter} flash={flash} />}
      </div>
    </main>
  </div>;
}

function Pipeline({ summary }: { summary: DeskSummary }) {
  const stages = [
    { label: "Needs review", value: summary.review, icon: ClipboardList, href: href({ status: "needs_review" }) },
    { label: "Ready to approve", value: summary.ready, icon: CheckCircle2, href: href({ status: "quote_ready" }) },
    { label: "Ready to share", value: summary.toShare, icon: Send, href: href({ status: "approved" }) },
    { label: "Follow-ups due", value: summary.due, icon: Clock3, href: href({ view: "follow-ups", status: "due" }) },
  ];
  return <section className="pipeline" aria-label="Sales pipeline">
    {stages.map(({ label, value, icon: Icon, href }) => <Link key={label} href={href} className="pipeline-stage">
      <span className="metric-icon"><Icon size={18} strokeWidth={1.7} aria-hidden="true" /></span>
      <span className="metric-heading"><strong className="mono">{value.toLocaleString("en-IN")}</strong><span>{label}</span></span>
      <ArrowRight className="metric-arrow" size={15} aria-hidden="true" />
    </Link>)}
  </section>;
}
