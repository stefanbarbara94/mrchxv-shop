# Categories for mrchxv.vercel.app — handoff note

The shop (shop.mrchxv.com, once deployed) now uses Makito's own product
categories directly — no separate invented list to keep in sync by hand.

## Fetch the live list

```
GET https://shop.mrchxv.com/api/categories
```

Returns JSON, most popular first:

```json
[
  { "slug": "technology-and-accessories", "label": "Technology And Accessories", "count": 555 },
  { "slug": "drinkware", "label": "Drinkware", "count": 525 },
  { "slug": "writing", "label": "Writing", "count": 391 }
]
```

(Swap the domain for `http://localhost:3000` while the shop is only running
locally.)

## Linking to a category

Each category page lives at:

```
https://shop.mrchxv.com/catalogue/{slug}
```

e.g. `https://shop.mrchxv.com/catalogue/drinkware`

## Recommended approach

Fetch `/api/categories` at build time (or with a short revalidate, e.g.
hourly) rather than hardcoding the list — it currently has **~26
categories**, and that number will drift as the Makito catalogue changes.
Since that's a lot for a flat footer, consider:

- Top 8–10 by `count`, with a "View full catalogue" link for the rest, or
- A grouped/mega-menu, or
- A simple dropdown/"more" disclosure.

That's a main-site design decision, not something the shop dictates —
whatever fits the existing site's nav pattern best.

## Current live list (snapshot, 2026-07 — will change; always prefer the API above over this list)

Technology And Accessories · Drinkware · Writing · Gifts And Premiums ·
Bags · Backpacks · Decoration And Home · Textile · Office And Business ·
Personal Care And Pharma · Pads, Notebooks, And Sticky Notes · Summer And
Beach · Tools And Diy · Sport · Rain And Cold · Take Away · Caps And Hats ·
Bar, Wine And Hotel · Childish · Journey · Outdoor · Events And Party ·
Pets · Agriculture · Christmas · Packaging

## Note on the two MRCHXV-only categories

The old static list had "Conference Merch" and "Corporate Gifts" — these
are MRCHXV's own audience-based groupings, not Makito product categories,
so they won't appear in `/api/categories`. If the main site still wants
those as curated collections, that's a main-site-only concept (e.g. a
hand-picked list of product refs/slugs) — outside what the shop's category
system covers.
