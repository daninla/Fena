import type { Currency, ProductDto } from '@fena/contracts';
import { Button, ErrorMessage } from '@/components/ui';
import { useCart } from '@/lib/cart';
import { formatMoney } from '@/lib/money';
import { useProducts } from '@/lib/products';

export function CatalogPage() {
  const products = useProducts();

  return (
    <>
      <h1 className="title">Catalogue</h1>
      <p className="mt-1 text-slate-600">
        Prices exclude VAT. Your currency and VAT rate are applied when you enter your email.
      </p>
      {products.isPending && <p>Loading products…</p>}
      {products.isError && (
        <ErrorMessage error={products.error} onRetry={() => void products.refetch()} />
      )}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {products.data?.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </ul>
    </>
  );
}

function ProductCard({ product }: { product: ProductDto }) {
  const { add, items } = useCart();
  const inCart = items.find((item) => item.productId === product.id)?.quantity;
  const soldOut = product.inStock === 0;

  const price = (minor: number | null, currency: Currency) =>
    minor === null ? `not sold in ${currency}` : formatMoney(minor, currency);

  return (
    <li className="card flex flex-col gap-2 transition-shadow hover:shadow-md">
      <h2 className="font-semibold">{product.name}</h2>
      <p className="grow text-sm text-slate-500">{product.shortDescription}</p>
      <p className="text-lg font-bold">
        {price(product.priceGbpMinor, 'GBP')} · {price(product.priceEurMinor, 'EUR')}
      </p>
      <p className={`text-sm ${soldOut ? 'text-amber-700' : 'text-green-700'}`}>
        {!soldOut && `In stock: ${product.inStock}`}
        {soldOut &&
          (product.allowSellingWhenOutOfStock ? 'Available on backorder' : 'Out of stock')}
        {inCart && ` · In cart: ${inCart}`}
      </p>
      <Button
        aria-label={`Add ${product.name} to cart`}
        disabled={soldOut && !product.allowSellingWhenOutOfStock}
        onClick={() => add(product.id)}
      >
        Add to cart
      </Button>
    </li>
  );
}
