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
    <dl className="my-3">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between border-b py-1 last:font-semibold">
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
