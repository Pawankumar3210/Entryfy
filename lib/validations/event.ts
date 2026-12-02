import { z } from "zod";
import { fromIstInput } from "@/lib/utils/format";

const istDate = z.string().refine((v) => fromIstInput(v) !== null, "Enter a valid date and time");

export const ticketTypeSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "Ticket name is required").max(60),
  description: z.string().trim().max(300).optional(),
  price: z.number({ error: "Enter a price" }).min(0, "Price cannot be negative").max(1_000_000, "Price is too high"),
  quantity: z.number({ error: "Enter a quantity" }).int("Quantity must be a whole number").min(1, "Quantity must be at least 1").max(100_000),
  max_per_booking: z.number().int().min(1).max(20),
});

export const eventSchema = z.object({
  title: z.string().trim().min(3, "Title must be at least 3 characters").max(150),
  description: z.string().trim().max(5000),
  category_id: z.number().int().positive("Choose a category"),
  venue: z.string().trim().min(2, "Venue is required").max(150),
  city: z.string().trim().min(2, "City is required").max(80),
  address: z.string().trim().max(250).optional(),
  starts_at: istDate, ends_at: istDate, reg_opens_at: istDate, reg_closes_at: istDate,
  capacity: z.number({ error: "Enter the total capacity" }).int("Capacity must be a whole number").min(1, "Capacity must be a positive number").max(100_000),
  cancellation_hours: z.number().int().min(0).max(720),
  terms: z.string().trim().max(3000).optional(),
  image_url: z.string().trim().max(500).refine((v) => {
    if (!v) return true;
    if (/^\/events\/[a-z0-9-]+\.(?:webp|jpe?g|png)$/i.test(v)) return true;
    try { return new URL(v).protocol === "https:"; } catch { return false; }
  }, "Image URL must use https or a local /events image").optional(),
  ticket_types: z.array(ticketTypeSchema).min(1, "Add at least one ticket type").max(8),
}).superRefine((v, ctx) => {
  const t = (s: string) => new Date(fromIstInput(s) ?? 0).getTime();
  if (t(v.ends_at) <= t(v.starts_at)) ctx.addIssue({ code: "custom", path: ["ends_at"], message: "End time must be later than the start time" });
  if (t(v.reg_closes_at) <= t(v.reg_opens_at)) ctx.addIssue({ code: "custom", path: ["reg_closes_at"], message: "Registration must close after it opens" });
  if (t(v.reg_closes_at) > t(v.ends_at)) ctx.addIssue({ code: "custom", path: ["reg_closes_at"], message: "Registration must close before the event ends" });
  const total = v.ticket_types.reduce((a, x) => a + (x.quantity || 0), 0);
  if (total > v.capacity) ctx.addIssue({ code: "custom", path: ["ticket_types"], message: `Ticket quantities (${total}) exceed the event capacity (${v.capacity})` });
  const names = v.ticket_types.map((x) => x.name.trim().toLowerCase());
  if (new Set(names).size !== names.length) ctx.addIssue({ code: "custom", path: ["ticket_types"], message: "Ticket type names must be unique" });
});
export type EventInput = z.infer<typeof eventSchema>;
