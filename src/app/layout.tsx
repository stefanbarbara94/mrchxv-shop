import type { Metadata } from "next";
import Link from "next/link";
import "@fontsource-variable/mona-sans";
import "./globals.css";
import { CartProvider, CartLink } from "@/components/CartProvider";
import { getCategories } from "@/lib/categories";

export const metadata: Metadata = {
  title: { default: "Shop — MRCHXV", template: "%s — MRCHXV Shop" },
  description:
    "Branded merchandise for Maltese businesses, clubs and events. Browse the catalogue and request a quote.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const categories = await getCategories();
  return (
    <html lang="en">
      <body>
        <CartProvider>
          <header className="site-header">
            <div className="inner">
              <nav className="nav-links">
                <Link href="/">Catalogue</Link>
                <a href="https://mrchxv.vercel.app">About us</a>
              </nav>
              <Link href="/" aria-label="MRCHXV shop home">
                <span className="logo-box">
                  MRCH<span className="xv">XV</span>
                </span>
              </Link>
              <nav className="nav-links">
                <a href="https://mrchxv.vercel.app">Contact</a>
                <CartLink />
              </nav>
            </div>
            <div className="search-row">
              <form action="/search" className="search-form" role="search">
                <input
                  type="search"
                  name="q"
                  placeholder="Search products by name or reference"
                  aria-label="Search products"
                />
                <button type="submit" className="btn">
                  Search
                </button>
              </form>
            </div>
          </header>

          <main className="container">{children}</main>

          <footer className="site-footer">
            <div className="container" style={{ display: "flex", flexWrap: "wrap", gap: 48, justifyContent: "space-between" }}>
              <span className="logo-box">
                MRCH<span className="xv">XV</span>
              </span>
              <div className="footer-col">
                <h4>Catalogue</h4>
                <ul>
                  {categories.slice(0, 12).map((c) => (
                    <li key={c.slug}>
                      <Link href={`/catalogue/${c.slug}`}>{c.label}</Link>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="footer-col">
                <h4>MRCHXV</h4>
                <ul>
                  <li><a href="https://mrchxv.vercel.app">About us</a></li>
                  <li><a href="https://mrchxv.vercel.app">Our work</a></li>
                  <li><a href="https://mrchxv.vercel.app">Contact</a></li>
                  <li><a href="https://mrchxv.vercel.app">FAQs</a></li>
                </ul>
              </div>
              <p className="small muted" style={{ alignSelf: "flex-end" }}>
                © MRCHXV {new Date().getFullYear()} · Prices shown {process.env.VAT_NOTE ?? "excl. VAT"}
              </p>
            </div>
          </footer>
        </CartProvider>
      </body>
    </html>
  );
}
