"use client";

import { ArrowLeft, ArrowRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import type { Enquiry } from "@/lib/types";

export type View = "enquiries" | "catalogue" | "follow-ups";
export type Page<T> = { rows: T[]; total: number };
export type Notice = (text: string, error?: boolean) => void;

export const enquiryFilters = [
  ["", "All enquiries"], ["needs_review", "Needs review"], ["quote_ready", "Quote ready"],
  ["approved", "Approved"], ["shared", "Shared"], ["accepted", "Accepted"], ["declined", "Declined"],
] as const;

export function href(query: { view?: View; page?: number; status?: string; enquiry?: string; search?: string } = {}) {
  const search = new URLSearchParams();
  if (query.view && query.view !== "enquiries") search.set("view", query.view);
  if (query.page && query.page > 1) search.set("page", String(query.page));
  if (query.status) search.set("status", query.status);
  if (query.enquiry) search.set("enquiry", query.enquiry);
  if (query.search) search.set("q", query.search);
  return search.size ? `/?${search}` : "/";
}

export async function post<T>(url: string, payload: object | FormData): Promise<T> {
  const form = payload instanceof FormData;
  const response = await fetch(url, {
    method: "POST", headers: form ? undefined : { "Content-Type": "application/json" },
    body: form ? payload : JSON.stringify(payload),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "Could not complete the request. Try again.");
  return data;
}

export function Status({ item }: { item: Pick<Enquiry, "status" | "sharedAt"> & { response?: "accepted" | "declined" | null } }) {
  const state = item.response ?? (item.sharedAt ? "shared" : item.status);
  return <span className={`status status-${state}`}>{enquiryFilters.find(([key]) => key === state)?.[1]}</span>;
}

export function Filters({ view, filters, current, search, label }: {
  view: View; filters: ReadonlyArray<readonly [string, string]>; current: string; search?: string; label: string;
}) {
  return <nav className="filters" aria-label={label}>
    {filters.map(([key, text]) => <Link key={text} href={href({ view, status: key, search })}
      aria-current={current === key ? "page" : undefined}>{text}</Link>)}
  </nav>;
}

export function DeskSearch({ view, current, filter, label, placeholder }: {
  view: View; current: string; filter: string; label: string; placeholder: string;
}) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(() => router.push(href({ view, status: filter, search: value.trim() })));
  }
  return <form className="desk-search" role="search" aria-label={label} onSubmit={search}>
    <div className="search-box"><Search size={16} aria-hidden="true" />
      <input type="search" aria-label={label} maxLength={120} value={value} placeholder={placeholder}
        onChange={(event) => {
          setValue(event.target.value);
          if (!event.target.value && current) startTransition(() => router.push(href({ view, status: filter })));
        }} />
    </div>
    <button className="secondary-button search-submit" type="submit" disabled={pending}>Search</button>
  </form>;
}

export function Pagination({ page, total, view, filter, search }: { page: number; total: number; view: View; filter?: string; search?: string }) {
  const last = Math.max(1, Math.ceil(total / 25));
  if (last === 1 && page === 1) return null;
  return <nav className="pagination" aria-label="Pagination">
    {page > 1 && <Link href={href({ view, page: Math.min(page - 1, last), status: filter, search })}><ArrowLeft size={14} aria-hidden="true" /> Previous</Link>}
    {page <= last && <span>Page {page} of {last}</span>}
    {page < last && <Link href={href({ view, page: page + 1, status: filter, search })}>Next <ArrowRight size={14} aria-hidden="true" /></Link>}
  </nav>;
}

export function EmptyState({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children?: ReactNode }) {
  return <div className="empty">
    <span className="empty-icon" aria-hidden="true">{icon}</span>
    <strong>{title}</strong><p>{description}</p>{children}
  </div>;
}
