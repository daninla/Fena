import type { OrderDto } from '@fena/contracts';
import { formatMoney } from '@/lib/money';

/** Four columns, so that it fits a phone screen. Line totals include VAT. */
export function OrderLines({ order }: { order: OrderDto }) {
  const money = (minor: number) => formatMoney(minor, order.currency);

  return (
    <table className="my-3 w-full text-right text-xs sm:text-sm [&_td+td]:pl-2 [&_th+th]:pl-2">
      <thead>
        <tr className="border-b">
          <th className="py-1 text-left">Product</th>
          <th>Discount</th>
          <th>VAT</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        {order.items.map((item) => (
          <tr key={item.productId} className="border-b">
            <td className="py-2 text-left">
              {item.productName}
              <span className="block text-slate-600">
                {item.quantity} × {money(item.unitPriceMinor)}
              </span>
            </td>
            <td>{money(item.discountMinor)}</td>
            <td>{money(item.vatMinor)}</td>
            <td>{money(item.totalMinor)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
