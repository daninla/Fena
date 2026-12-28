import { Link } from 'react-router';
import { useCart } from '@/lib/cart';

export function Header() {
  const { count } = useCart();
  return (
    <header className="border-b">
      <nav className="mx-auto flex max-w-3xl justify-between p-4">
        <Link to="/">Catalogue</Link>
        <Link to="/orders">My orders</Link>
        <Link to="/checkout">Cart ({count})</Link>
      </nav>
    </header>
  );
}
