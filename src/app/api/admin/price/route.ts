import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";

export const runtime = "nodejs";

// /admin/* is gated by Basic auth in middleware.ts; this API route lives
// under /api/admin/* which the same middleware also protects.

const bodySchema = z.object({
  productId: z.string().min(1),
  minQty: z.coerce.number().int().min(1),
  // number = set override, null = clear override, absent = tier untouched
  price: z.coerce.number().min(0).nullable().optional(),
  lockAllPricing: z.boolean().optional(), // product-level manualPricing flag
});

export async function POST(req: NextRequest) {
  try {
    const parsed = bodySchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid input" }, { status: 400 });
    }
    const { productId, minQty, price, lockAllPricing } = parsed.data;

    if (price === null) {
      await prisma.priceTier.updateMany({
        where: { productId, minQty },
        data: { priceIsManual: false },
      });
    } else if (price !== undefined) {
      await prisma.priceTier.upsert({
        where: { productId_minQty: { productId, minQty } },
        create: { productId, minQty, price, priceIsManual: true },
        update: { price, priceIsManual: true },
      });
    }

    if (lockAllPricing !== undefined) {
      await prisma.product.update({
        where: { ref: productId },
        data: { manualPricing: lockAllPricing },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[/api/admin/price]", err);
    return NextResponse.json({ ok: false, error: "Update failed" }, { status: 500 });
  }
}
