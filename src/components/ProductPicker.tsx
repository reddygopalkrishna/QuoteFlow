"use client";

import { Search } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { money } from "@/lib/format";
import type { Product } from "@/lib/types";

const labelFor = (product: Product) => `${product.sku} · ${product.name}`;

export function ProductPicker({ label, product, onSelect, currency }: {
  label: string; product: Product | null; onSelect: (product: Product | null) => void; currency: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(product ? labelFor(product) : "");
  const [lookup, setLookup] = useState<{ term: string; rows: Product[]; error?: boolean }>();
  const [focused, setFocused] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const term = value.trim();
  const looking = focused && !product && term.length >= 2;
  const rows = lookup?.term === term ? lookup.rows : [];

  useEffect(() => {
    input.current?.setCustomValidity(!product && value.trim() ? "Choose a product from the search results or clear this field." : "");
  }, [product, value]);

  useEffect(() => {
    if (!looking) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/catalogue?${new URLSearchParams({ q: term })}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Lookup unavailable");
        const result = await response.json() as { rows: Product[] };
        setLookup({ term, rows: result.rows });
        setHighlight(0);
      } catch {
        if (!controller.signal.aborted) setLookup({ term, rows: [], error: true });
      }
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [looking, term]);

  function select(item: Product) {
    setValue(labelFor(item));
    onSelect(item);
    input.current?.focus();
  }

  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && looking) {
      event.preventDefault();
      setFocused(false);
    } else if (event.key === "ArrowDown" && rows.length && looking) {
      event.preventDefault();
      setHighlight((current) => Math.min(rows.length - 1, current + 1));
    } else if (event.key === "ArrowUp" && rows.length && looking) {
      event.preventDefault();
      setHighlight((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter" && looking) {
      event.preventDefault();
      if (rows[highlight]) select(rows[highlight]);
    }
  }

  return <div className="product-picker">
    <label htmlFor={id}>{label}</label>
    <div className="picker-input">
      <Search size={15} aria-hidden="true" />
      <input id={id} ref={input} type="text" role="combobox" aria-autocomplete="list" aria-expanded={looking && rows.length > 0}
        aria-controls={`${id}-options`} aria-activedescendant={looking && rows[highlight] ? `${id}-${rows[highlight].id}` : undefined}
        autoComplete="off" placeholder="Find by SKU or name" value={value} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onKeyDown={keyboard} onChange={(event) => { setValue(event.target.value); setFocused(true); if (product) onSelect(null); }} />
    </div>
    <div hidden={!looking} className="picker-results">
      {looking && lookup?.term !== term && <span role="status" className="picker-message">Searching catalogue…</span>}
      {looking && lookup?.term === term && !rows.length && <span role="status" className="picker-message">
        {lookup.error ? "Search unavailable. Try entering the SKU again." : "No matching active products."}</span>}
      <ul id={`${id}-options`} role="listbox" aria-label="Matching catalogue products">
        {rows.map((item, index) => <li key={item.id} id={`${id}-${item.id}`} role="option" aria-selected={index === highlight}
          onPointerDown={(event) => event.preventDefault()} onClick={() => select(item)}>
          <div><strong>{item.name}</strong><small className="mono">{item.sku}</small></div>
          <span>{money(item.price, currency)}<small>{item.stock} in stock</small></span>
        </li>)}
      </ul>
    </div>
  </div>;
}
