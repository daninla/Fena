import type { OrderRequestDto, ProductDto, QuoteDto } from '@fena/contracts';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { createOrder, quoteOrder } from '@/api/client';
import { Amounts } from '@/components/Amounts';
import { Button, ErrorMessage } from '@/components/ui';
import { isValidQuantity, useCart, type CartItem } from '@/lib/cart';
import { forgetIdempotencyKey, idempotencyKeyFor } from '@/lib/idempotency';
import { useProducts } from '@/lib/products';

/** A quote the customer has seen, with the key under which it will be ordered. */
interface Review {
  request: string;
  quote: QuoteDto;
  idempotencyKey: string;
}

export function CheckoutPage() {
  const { items, clear } = useCart();
  const products = useProducts();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [coupon, setCoupon] = useState('');
  const [review, setReview] = useState<Review | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const hasInvalidQuantity = items.some((item) => {
    const draft = drafts[item.productId];
    return draft !== undefined && parseQuantity(draft.text) === null;
  });

  const request: OrderRequestDto = {
    email: email.trim(),
    items,
    ...(coupon.trim() && { couponCode: coupon.trim() }),
  };
  const current = JSON.stringify(request);

  const quoting = useMutation({
    mutationFn: quoteOrder,
    onSuccess: (quote, sent) => {
      const asSent = JSON.stringify(sent);
      setReview({ request: asSent, quote, idempotencyKey: idempotencyKeyFor(asSent) });
    },
  });

  const placing = useMutation({
    mutationFn: (sent: { order: OrderRequestDto; idempotencyKey: string }) =>
      createOrder(sent.order, sent.idempotencyKey),
    onSuccess: (order) => {
      clear();
      forgetIdempotencyKey();
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void navigate(`/orders/${order.id}`);
    },
  });

  // Anything shown must belong to the order as it is now.
  const reviewed = !hasInvalidQuantity && review?.request === current ? review : null;
  const quoteError = JSON.stringify(quoting.variables) === current ? quoting.error : null;
  const orderError =
    JSON.stringify(placing.variables?.order) === current ? placing.error : null;

  function submit(event: FormEvent) {
    event.preventDefault();
    quoting.mutate(request);
  }

  if (items.length === 0) {
    return (
      <div className="card mx-auto max-w-md text-center">
        <p>Your cart is empty.</p>
        <Link to="/" className="btn btn-primary mt-3 inline-block">
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="title mb-4">Checkout</h1>
      {products.isPending && <p>Loading your cart…</p>}
      {products.isError && (
        <ErrorMessage error={products.error} onRetry={() => void products.refetch()} />
      )}
      {products.data && (
        <ul className="card py-1">
          {items.map((item) => (
            <CartLine
              key={item.productId}
              item={item}
              product={products.data.find((product) => product.id === item.productId)}
              draft={drafts[item.productId]}
              onDraft={(draft) =>
                setDrafts((all) => {
                  const next = { ...all };
                  if (draft) next[item.productId] = draft;
                  else delete next[item.productId];
                  return next;
                })
              }
            />
          ))}
        </ul>
      )}

      <form onSubmit={submit} className="card mt-4 flex flex-col gap-3">
        <label className="field">
          Email
          <input
            type="email"
            required
            className="input"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <label className="field">
          Coupon (optional)
          <input
            className="input"
            value={coupon}
            onChange={(event) => setCoupon(event.target.value)}
          />
        </label>
        <Button type="submit" disabled={quoting.isPending || hasInvalidQuantity}>
          Review order
        </Button>
      </form>
      {quoteError && <ErrorMessage error={quoteError} />}

      {reviewed && (
        <section aria-label="Order total" className="card mt-4 flex flex-col">
          <Amounts amounts={reviewed.quote} />
          {orderError && <ErrorMessage error={orderError} />}
          <Button
            disabled={placing.isPending}
            onClick={() =>
              placing.mutate({ order: request, idempotencyKey: reviewed.idempotencyKey })
            }
          >
            {placing.isPending ? 'Placing order…' : 'Place order'}
          </Button>
        </section>
      )}
    </div>
  );
}

/** What is being typed into a quantity field, and what the cart held before. */
interface Draft {
  text: string;
  before: number;
}

function parseQuantity(text: string): number | null {
  const quantity = Number(text);
  return /^\d+$/.test(text) && isValidQuantity(quantity) ? quantity : null;
}

function CartLine({
  item,
  product,
  draft,
  onDraft,
}: {
  item: CartItem;
  product: ProductDto | undefined;
  draft: Draft | undefined;
  onDraft: (draft: Draft | null) => void;
}) {
  const { setQuantity, remove } = useCart();
  const name = product?.name ?? 'Unavailable product';
  const invalid = draft !== undefined && parseQuantity(draft.text) === null;

  return (
    <li className="flex flex-wrap items-center gap-3 border-b border-slate-100 py-3 last:border-0">
      <span className="flex-1 font-medium">{name}</span>
      <input
        aria-label={`Quantity of ${name}`}
        aria-invalid={invalid}
        inputMode="numeric"
        className="input w-20 text-center"
        value={draft?.text ?? item.quantity}
        onChange={(event) => {
          const text = event.target.value;
          const before = draft?.before ?? item.quantity;
          onDraft({ text, before });
          // An invalid entry leaves the earlier quantity, never a part of what was typed.
          setQuantity(item.productId, parseQuantity(text) ?? before);
        }}
        onBlur={() => {
          if (!invalid) onDraft(null);
        }}
      />
      <button
        type="button"
        aria-label={`Remove ${name}`}
        className="text-sm text-slate-500 hover:text-red-600"
        onClick={() => remove(item.productId)}
      >
        Remove
      </button>
      {invalid && (
        <p className="w-full text-sm text-red-700">Enter a whole number from 1 to 1,000.</p>
      )}
    </li>
  );
}
