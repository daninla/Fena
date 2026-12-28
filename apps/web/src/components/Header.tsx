import { Link, NavLink } from 'react-router';
import { useCart } from '@/lib/cart';

const tab = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-3 py-1.5 text-sm font-medium ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'
  }`;

export function Header() {
  const { count } = useCart();
  return (
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
      <nav className="mx-auto flex max-w-4xl items-center gap-1 px-4 py-3">
        <Link to="/" className="mr-auto text-lg font-bold text-indigo-600">
          Fena
        </Link>
        <NavLink to="/" end className={tab}>
          Catalogue
        </NavLink>
        <NavLink to="/orders" className={tab}>
          My orders
        </NavLink>
        <NavLink to="/checkout" className={tab}>
          Cart ({count})
        </NavLink>
      </nav>
    </header>
  );
}
