"use client";

import Link from "next/link";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type CartItem = {
  ref: string;
  sku: string;
  name: string;
  colour?: string;
  qty: number;
  moq: number;
  unitPriceShown: number | null; // indicative price at time of adding
};

type CartApi = {
  items: CartItem[];
  add: (item: CartItem) => void;
  remove: (sku: string) => void;
  setQty: (sku: string, qty: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartApi | null>(null);
const STORAGE_KEY = "mrchxv-cart-v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setItems(JSON.parse(raw));
    } catch {
      /* corrupted cart — start fresh */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items, hydrated]);

  const add = useCallback((item: CartItem) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.sku === item.sku);
      if (existing) {
        return prev.map((i) =>
          i.sku === item.sku ? { ...i, qty: i.qty + item.qty } : i
        );
      }
      return [...prev, item];
    });
  }, []);

  const remove = useCallback(
    (sku: string) => setItems((prev) => prev.filter((i) => i.sku !== sku)),
    []
  );

  const setQty = useCallback(
    (sku: string, qty: number) =>
      setItems((prev) =>
        prev.map((i) => (i.sku === sku ? { ...i, qty: Math.max(1, qty) } : i))
      ),
    []
  );

  const clear = useCallback(() => setItems([]), []);

  const api = useMemo(
    () => ({ items, add, remove, setQty, clear }),
    [items, add, remove, setQty, clear]
  );

  return <CartContext.Provider value={api}>{children}</CartContext.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}

export function CartLink() {
  const { items } = useCart();
  const count = items.reduce((n, i) => n + i.qty, 0);
  return (
    <Link href="/cart">
      Cart{count > 0 ? ` (${count.toLocaleString()})` : ""}
    </Link>
  );
}
