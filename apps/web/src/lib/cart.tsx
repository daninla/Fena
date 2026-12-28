import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

/** Only what the customer chose: names and prices always come from the server. */
export interface CartItem {
  productId: string;
  quantity: number;
}

export const MAX_QUANTITY = 1_000;
export const isValidQuantity = (quantity: number) =>
  Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY;

const STORAGE_KEY = 'cart';

function loadItems(): CartItem[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    return (saved as CartItem[]).filter(
      (item) => typeof item.productId === 'string' && isValidQuantity(item.quantity),
    );
  } catch {
    // Damaged data must not break the shop.
    return [];
  }
}

function useCartState() {
  const [items, setItems] = useState(loadItems);
  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(items)), [items]);

  const setQuantity = (productId: string, quantity: number) =>
    setItems((current) =>
      current.map((item) => (item.productId === productId ? { ...item, quantity } : item)),
    );

  return {
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    setQuantity,
    add(productId: string) {
      setItems((current) => {
        const existing = current.find((item) => item.productId === productId);
        if (!existing) return [...current, { productId, quantity: 1 }];
        const quantity = Math.min(existing.quantity + 1, MAX_QUANTITY);
        return current.map((item) => (item === existing ? { ...item, quantity } : item));
      });
    },
    remove: (productId: string) =>
      setItems((current) => current.filter((item) => item.productId !== productId)),
    clear: () => setItems([]),
  };
}

const CartContext = createContext<ReturnType<typeof useCartState> | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  return <CartContext.Provider value={useCartState()}>{children}</CartContext.Provider>;
}

export function useCart() {
  const cart = useContext(CartContext);
  if (!cart) throw new Error('useCart needs a CartProvider');
  return cart;
}
