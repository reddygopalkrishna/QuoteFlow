import { money } from "@/lib/format";
import type { PricedLine } from "@/lib/types";

export function QuoteAmounts({ lines, subtotal, currency }: { lines: PricedLine[]; subtotal: number; currency: string }) {
  return <>
    <div className="table-scroll"><table className="quote-table" role="table">
      <thead><tr><th scope="col">Product</th><th scope="col">Quantity</th><th scope="col">Unit price</th><th scope="col">Amount</th></tr></thead>
      <tbody role="rowgroup">{lines.map((line, index) => <tr key={index} role="row">
        <td role="cell"><strong>{line.name}</strong><small className="mono">{line.sku}</small></td>
        <td role="cell">{line.quantity} {line.unit}<span className="mobile-rate"> · {money(line.price, currency)} / {line.unit}</span></td>
        <td role="cell" className="desktop-rate">{money(line.price, currency)}</td><td role="cell">{money(line.amount, currency)}</td>
      </tr>)}</tbody>
    </table></div>
    <div className="quote-total"><span>Subtotal</span><strong>{money(subtotal, currency)}</strong></div>
  </>;
}
