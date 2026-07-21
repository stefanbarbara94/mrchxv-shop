import { z } from "zod";
import { Resend } from "resend";
import { prisma } from "./db";

export const quoteSchema = z.object({
  name: z.string().trim().min(2).max(120),
  company: z.string().trim().max(160).optional().or(z.literal("")),
  email: z.string().trim().email().max(200),
  phone: z
    .string()
    .trim()
    .min(6)
    .max(30)
    .regex(/^[+\d\s()-]+$/, "Phone may only contain digits, spaces, + ( ) -"),
  merchType: z.string().trim().min(2).max(120),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  designType: z.enum(["ready", "needs-help", "concept"]),
  comments: z.string().trim().max(3000).optional().or(z.literal("")),
  items: z
    .array(
      z.object({
        ref: z.string().max(40),
        sku: z.string().max(60),
        name: z.string().max(200),
        colour: z.string().max(80).optional(),
        qty: z.number().int().min(1).max(1_000_000),
        unitPriceShown: z.number().nullable(),
      })
    )
    .max(100)
    .default([]),
});

export type QuoteInput = z.infer<typeof quoteSchema>;

/** DB-backed rate limit: max 5 quotes per IP per hour (works on serverless). */
export async function isRateLimited(ip: string): Promise<boolean> {
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const count = await prisma.quote.count({
    where: { ip, createdAt: { gte: oneHourAgo } },
  });
  return count >= 5;
}

export async function saveAndNotify(input: QuoteInput, ip: string) {
  const quote = await prisma.quote.create({
    data: {
      name: input.name,
      company: input.company || null,
      email: input.email,
      phone: input.phone,
      merchType: input.merchType,
      quantity: input.quantity,
      designType: input.designType,
      comments: input.comments || null,
      items: input.items,
      ip,
    },
  });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn(`[quote ${quote.id}] saved, but RESEND_API_KEY unset — no email sent.`);
    return quote;
  }

  const to = process.env.QUOTE_TO_EMAIL ?? "hello@mrchxv.com";
  const from = process.env.QUOTE_FROM_EMAIL ?? "shop@mrchxv.com";
  const itemLines =
    input.items.length > 0
      ? input.items
          .map(
            (i) =>
              `• ${i.name} (${i.sku}${i.colour ? `, ${i.colour}` : ""}) × ${i.qty}` +
              (i.unitPriceShown ? ` — shown at €${i.unitPriceShown.toFixed(2)}/pc` : "")
          )
          .join("\n")
      : "(no cart items — general enquiry)";

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from: `MRCHXV Shop <${from}>`,
      to,
      reply_to: input.email,
      subject: `New quote request — ${input.name}${input.company ? `, ${input.company}` : ""}`,
      text: [
        `Quote ${quote.id}`,
        ``,
        `Name:      ${input.name}`,
        `Company:   ${input.company || "—"}`,
        `Email:     ${input.email}`,
        `Phone:     ${input.phone}`,
        `Merch:     ${input.merchType}`,
        `Quantity:  ~${input.quantity}`,
        `Design:    ${input.designType}`,
        ``,
        `Items:`,
        itemLines,
        ``,
        `Comments:`,
        input.comments || "—",
      ].join("\n"),
    });
  } catch (err) {
    // The quote is already safely in the DB — never lose it over email.
    console.error(`[quote ${quote.id}] email failed:`, err);
  }
  return quote;
}
