import { NextRequest, NextResponse } from "next/server";
import { quoteSchema, isRateLimited, saveAndNotify } from "@/lib/quotes";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  try {
    if (await isRateLimited(ip)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "You've sent several requests in a short time. Give it an hour, or email us directly at hello@mrchxv.com.",
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = quoteSchema.safeParse(body);
    if (!parsed.success) {
      const first = parsed.error.issues[0];
      return NextResponse.json(
        { ok: false, error: `${first.path.join(".")}: ${first.message}` },
        { status: 400 }
      );
    }

    const quote = await saveAndNotify(parsed.data, ip);
    return NextResponse.json({ ok: true, id: quote.id });
  } catch (err) {
    console.error("[/api/quote]", err);
    return NextResponse.json(
      {
        ok: false,
        error:
          "Something went wrong sending your quote — please email us at hello@mrchxv.com and we'll pick it up.",
      },
      { status: 500 }
    );
  }
}
