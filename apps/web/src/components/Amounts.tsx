import type { QuoteDto } from '@fena/contracts';
import { formatMoney } from '@/lib/money';

/** The amounts exactly as the server calculated them. */
export function Amounts({ amounts }: { amounts: QuoteDto }) {
  const money = (minor: number) => formatMoney(minor, amounts.currency);
  const rows = [
    ['Subtotal', money(amounts.subtotalMinor)],
    ...(amounts.discountMinor > 0 ? [['Discount', `-${money(amounts.discountMinor)}`]] : []),
    [`VAT ${amounts.vatRateBps / 100}%`, money(amounts.vatMinor)],
    ['Total', money(amounts.totalMinor)],
  ];

  return (
    <dl className="my-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between py-1 text-slate-600 last:mt-2 last:border-t last:border-slate-200 last:pt-3 last:text-lg last:font-bold last:text-slate-900">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
