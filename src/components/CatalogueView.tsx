"use client";

import { Download, Package, Pencil, Plus, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { DeskSearch, EmptyState, Filters, Pagination, post, type Notice, type Page } from "./DeskUI";
import type { CatalogueProduct } from "@/lib/types";
import type { Workspace } from "@/lib/supabase/workspace";
import { money } from "@/lib/format";

export function CatalogueView({ catalogue, workspace, page, filter, search, flash }: {
  catalogue: Page<CatalogueProduct>; workspace: Workspace; page: number; filter: string; search: string; flash: Notice;
}) {
  const router = useRouter();
  const uploader = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<CatalogueProduct | null>(null);
  const [editKey, setEditKey] = useState(0);
  const [refreshing, refresh] = useTransition();

  function open(product: CatalogueProduct | null) {
    setEditing(product);
    setEditKey((key) => key + 1);
    dialog.current?.showModal();
  }

  async function upload(file: File) {
    setBusy(true);
    try {
      const data = new FormData();
      data.set("file", file);
      const result = await post<{ imported: number }>("/api/catalogue/import", data);
      flash(`Imported ${result.imported} catalogue ${result.imported === 1 ? "row" : "rows"}.`);
      refresh(() => router.refresh());
    } catch (error) { flash((error as Error).message, true); }
    finally { setBusy(false); }
  }

  return <section className="panel catalogue" aria-label="Product catalogue">
    <div className="catalogue-toolbar">
      <div><h2>{filter === "archived" ? "Archived products" : "Products"}</h2>
        <span className="muted">{catalogue.total} {catalogue.total === 1 ? "product" : "products"}</span></div>
      {workspace.role === "owner" && <div className="share-actions">
        <a className="quiet-button template-link" href="/catalogue-template.csv" download><Download size={15} aria-hidden="true" /> CSV template</a>
        <input className="sr-only" ref={uploader} type="file" accept=".csv,text/csv" aria-label="Upload catalogue CSV" onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void upload(file);
          event.currentTarget.value = "";
        }} />
        <button className="secondary-button" disabled={busy || refreshing} onClick={() => uploader.current?.click()}><Upload size={15} aria-hidden="true" />{busy ? "Importing…" : "Import catalogue"}</button>
        <button className="primary-button" onClick={() => open(null)}><Plus size={16} aria-hidden="true" /> Add product</button>
      </div>}
    </div>
    <div className="catalogue-tools">
      <Filters view="catalogue" filters={[["", "Active"], ["archived", "Archived"]]} current={filter} search={search} label="Filter catalogue" />
      <DeskSearch key={search} current={search} filter={filter} view="catalogue" label="Search products" placeholder="Name, SKU, or alias" />
    </div>
    {catalogue.rows.length ? <div className="table-scroll"><table className="catalogue-table">
      <thead><tr><th scope="col">Product</th><th scope="col">SKU</th><th scope="col">Unit price</th><th scope="col">In stock</th>{workspace.role === "owner" && <th scope="col"><span className="sr-only">Actions</span></th>}</tr></thead>
      <tbody>{catalogue.rows.map((item) => <tr key={item.id}>
        <td><strong>{item.name}</strong>{item.aliases.length > 0 && <small>{item.aliases.join(", ")}</small>}</td>
        <td><code>{item.sku}</code></td>
        <td>{money(item.price, workspace.currency)} <span className="muted">/ {item.unit}</span></td>
        <td><span className={item.stock ? "stock-current" : "stock-empty"}>{item.stock.toLocaleString("en-IN")}</span></td>
        {workspace.role === "owner" && <td><button className="quiet-button icon-button" onClick={() => open(item)} aria-label={`Edit ${item.name}`}><Pencil size={16} aria-hidden="true" /></button></td>}
      </tr>)}</tbody>
    </table></div> : <EmptyState icon={<Package size={22} />}
      title={search ? "No matching products" : filter === "archived" ? "No archived products" : "Your catalogue is empty"}
      description={search ? "Try a different product name, SKU, or alias." : filter === "archived" ? "Products removed from quoting will appear here." : "Add individual products or import a CSV price list with prices and available stock."} />}
    <Pagination view="catalogue" page={page} total={catalogue.total} filter={filter} search={search} />
    {workspace.role === "owner" && <dialog ref={dialog} aria-label="Catalogue product">
      <ProductForm key={editKey} product={editing} currency={workspace.currency} close={() => dialog.current?.close()} saved={(feedback) => {
        dialog.current?.close();
        flash(feedback);
        refresh(() => router.refresh());
      }} />
    </dialog>}
  </section>;
}

function ProductForm({ product, currency, close, saved }: {
  product: CatalogueProduct | null; currency: string; close: () => void; saved: (feedback: string) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await post("/api/catalogue", {
        id: product?.id, updatedAt: product?.updatedAt, sku: fields.get("sku"), name: fields.get("name"),
        unit: fields.get("unit"), price: fields.get("price"), stock: Number(fields.get("stock")),
        aliases: String(fields.get("aliases")).split(/[|\n]/).map((alias) => alias.trim()).filter(Boolean),
        active: fields.get("active") === "on",
      });
      saved(product ? "Product updated." : "Product added.");
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  return <form className="capture-form" onSubmit={submit}>
    <div className="dialog-title"><h2>{product ? "Edit product" : "Add product"}</h2>
      <button className="quiet-button icon-button" type="button" aria-label="Close product editor" disabled={busy} onClick={close}><X size={18} /></button></div>
    <label>Product name<input name="name" required maxLength={200} defaultValue={product?.name} /></label>
    <div className="field-grid">
      <label>SKU<input name="sku" required maxLength={80} defaultValue={product?.sku} /></label>
      <label>Unit<input name="unit" required maxLength={32} defaultValue={product?.unit ?? "piece"} /></label>
      <label>Unit price ({currency})<input name="price" required type="number" min={0} max={1_000_000_000} step=".01" defaultValue={product?.price} /></label>
      <label>Available stock<input name="stock" required type="number" min={0} max={100_000_000} step="1" defaultValue={product?.stock ?? 0} /></label>
    </div>
    <label>Aliases <small className="muted">Enter each alternate name on its own line.</small>
      <textarea name="aliases" rows={2} maxLength={3630} defaultValue={product?.aliases.join("\n")} /></label>
    <label className="checkbox-field"><input name="active" type="checkbox" defaultChecked={product?.active ?? true} />
      <span>Available for quoting <small className="muted">Clear this to archive the SKU. Existing quote snapshots are preserved.</small></span></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions"><button type="button" className="secondary-button" disabled={busy} onClick={close}>Cancel</button>
      <button type="submit" className="primary-button" disabled={busy}>{busy ? "Saving…" : product ? "Save changes" : "Add product"}</button></div>
  </form>;
}
