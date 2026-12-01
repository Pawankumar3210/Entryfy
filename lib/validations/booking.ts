import { z } from "zod";

export const bookingItemsSchema = z.array(z.object({ ticket_type_id: z.string().uuid(), quantity: z.number().int().min(1).max(20) })).min(1).max(8);
export const createBookingSchema = z.object({
  event_id: z.string().uuid(),
  items: bookingItemsSchema,
  coupon_code: z.string().trim().toUpperCase().max(30).optional().or(z.literal("")),
  idempotency_key: z.string().min(8).max(100).optional(),
});
export const couponPreviewSchema = z.object({ event_id: z.string().uuid(), items: bookingItemsSchema, code: z.string().trim().toUpperCase().min(1).max(30) });
export const paySchema = z.object({
  action: z.enum(["pay", "cancel"]).default("pay"),
  method: z.enum(["card", "upi"]).default("card"),
  card_number: z.string().max(30).nullish(), expiry: z.string().max(10).nullish(), cvc: z.string().max(4).nullish(), holder: z.string().max(100).nullish(),
  upi_id: z.string().max(60).nullish(),
  idempotency_key: z.string().min(8).max(100),
});
export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,30}$/, "Code must be 3-30 characters: A-Z, 0-9, _ or -"),
  event_id: z.string().uuid().nullable().optional(),
  discount_type: z.enum(["percent", "fixed"]),
  discount_value: z.number().positive("Discount must be greater than 0"),
  min_amount: z.number().min(0).default(0),
  max_uses: z.number().int().positive().nullable().optional(),
  per_user_limit: z.number().int().positive().default(1),
  valid_until: z.string().nullable().optional(),
}).superRefine((v, ctx) => {
  if (v.discount_type === "percent" && (v.discount_value > 100 || !Number.isInteger(v.discount_value))) ctx.addIssue({ code: "custom", path: ["discount_value"], message: "Percentage must be a whole number from 1 to 100" });
});
