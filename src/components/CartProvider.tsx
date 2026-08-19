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

export type CartDecoration = {
  areaCode: string;
  areaLabel: string | null;
  techniqueId: string;
  techniqueDescription: string;
  colours: number;
  unitCost: number; // per-piece decoration cost at time of adding
  setupCost: number; // one-time setup cost at time of adding
};

export type CartItem = {
  lineId: string; // stable per-line id, generated on add — NOT the same as sku
  ref: string;
  sku: string;
  name: string;
  colour?: string;
  qty: number;
  moq: number;
  unitPriceShown: number | null; // indicative product price at time of adding
  decoration?: CartDecoration | null;
};

type CartApi = {
  items: CartItem[];
  add: (item: Omit<CartItem, "lineId">) => void;
  remove: (lineId: string) => void;
  setQty: (lineId: string, qty: number) => void;
  clear: () => void;
};

const CartContext = createContext<CartApi | null>(null);
const STORAGE_KEY = "mrchxv-cart-v2"; // bumped: v1 carts predate decoration/lineId support

function decorationKey(d?: CartDecoration | null): string {
  if (!d) return "none";
  return `${d.areaCode}|${d.techniqueId}|${d.colours}`;
}

function makeLineId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `line-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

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

  const add = useCallback((item: Omit<CartItem, "lineId">) => {
    setItems((prev) => {
      // Same sku AND same decoration choice (or both undecorated) -> bump
      // quantity on the existing line. Different decoration -> a distinct
      // line, so nothing gets silently merged away.
      const existing = prev.find(
        (i) => i.sku === item.sku && decorationKey(i.decoration) === decorationKey(item.decoration)
      );
      if (existing) {
        return prev.map((i) =>
          i.lineId === existing.lineId ? { ...i, qty: i.qty + item.qty } : i
        );
      }
      return [...prev, { ...item, lineId: makeLineId() }];
    });
  }, []);

  const remove = useCallback(
    (lineId: string) => setItems((prev) => prev.filter((i) => i.lineId !== lineId)),
    []
  );

  const setQty = useCallback(
    (lineId: string, qty: number) =>
      setItems((prev) =>
        prev.map((i) => (i.lineId === lineId ? { ...i, qty: Math.max(1, qty) } : i))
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
