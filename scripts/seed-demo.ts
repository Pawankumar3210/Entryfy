/**
 * Seeds DEMO data (users, events, coupons, bookings, waitlist) for development/test projects ONLY.
 * Guarded: requires ENTRYFY_ALLOW_DEMO_SEED=true, ENTRYFY_ENV != production and a DEMO_PASSWORD (never stored in the repo).
 * Admin privileges are granted with the service-role key (the only way roles can be assigned).
 */
import { guard, serviceClient, userClient } from "./lib";

guard("seed-demo");
const PASSWORD = process.env.DEMO_PASSWORD;
if (!PASSWORD || PASSWORD.length < 8) throw new Error("seed-demo: set DEMO_PASSWORD (min 8 chars) in your environment.");
const svc = serviceClient();
const D = "demo.entryfy.test";
const day = 86_400_000;
const at = (days: number, hour = 10) => { const d = new Date(Date.now() + days * day); d.setUTCHours(hour - 5, 30 - 0, 0, 0); return d.toISOString(); };

async function ensureUser(email: string, name: string, role: "attendee" | "organizer" | "admin", org?: string) {
  const { data: existing } = await svc.from("profiles").select("id").eq("email", email).maybeSingle();
  let id = existing?.id as string | undefined;
  if (!id) {
    const { data, error } = await svc.auth.admin.createUser({ email, password: PASSWORD!, email_confirm: true, user_metadata: { full_name: name } });
    if (error || !data.user) throw new Error(`createUser ${email}: ${error?.message}`);
    id = data.user.id;
  }
  if (role !== "attendee") await svc.from("profiles").update({ role }).eq("id", id);
  if (org) await svc.from("organizer_profiles").upsert({ user_id: id, org_name: org, bio: "Demo organizer (fictional).", status: "approved", reviewed_at: new Date().toISOString() });
  return id;
}

async function main() {
  const { data: seeded } = await svc.from("events").select("id").eq("title", "Entryfy Tech Summit 2027").maybeSingle();
  if (seeded) { console.log("[seed] demo data already present - nothing to do."); return; }
  const admin = await ensureUser(`admin@${D}`, "Demo Admin", "admin");
  const org1 = await ensureUser(`organizer1@${D}`, "Aarav Mehta", "organizer", "Nova Events Collective");
  const org2 = await ensureUser(`organizer2@${D}`, "Isha Kapoor", "organizer", "Campus Culture Club");
  await Promise.all([1, 2, 3, 4, 5].map((i) => ensureUser(`attendee${i}@${D}`, ["Rohan Iyer", "Meera Nair", "Kabir Singh", "Ananya Das", "Vikram Rao"][i - 1], "attendee")));
  const { data: cats } = await svc.from("event_categories").select("id,slug");
  const cat = (s: string) => cats!.find((c) => c.slug === s)!.id;

  type T = { name: string; price: number; qty: number; max?: number; description?: string };
  const mk = async (org: string, o: { title: string; cat: string; city: string; venue: string; in: number; hours?: number; tickets: T[]; featured?: boolean; status?: string; desc?: string; cancelHours?: number; image?: string }) => {
    const start = at(o.in, 10), end = new Date(+new Date(start) + (o.hours ?? 4) * 3600_000).toISOString();
    const { data, error } = await svc.from("events").insert({ organizer_id: org, category_id: cat(o.cat), title: o.title, description: o.desc ?? `${o.title} — a fictional demo event hosted on Entryfy.`, image_url: o.image ?? null, venue: o.venue, city: o.city, address: "Demo address, fictional",
      starts_at: start, ends_at: end, reg_opens_at: at(-10), reg_closes_at: end, capacity: o.tickets.reduce((a, t) => a + t.qty, 0), status: o.status ?? "published", is_featured: !!o.featured, cancellation_hours: o.cancelHours ?? 24, terms: "Demo terms: tickets are non-transferable. Fictional event." }).select("id").single();
    if (error) throw new Error(`event ${o.title}: ${error.message}`);
    const { error: e2 } = await svc.from("ticket_types").insert(o.tickets.map((t, i) => ({ event_id: data.id, name: t.name, description: t.description ?? null, price_minor: t.price * 100, quantity: t.qty, max_per_booking: t.max ?? 10, sort_order: i })));
    if (e2) throw new Error(`tickets ${o.title}: ${e2.message}`);
    return data.id as string;
  };

  const summit = await mk(org1, { title: "Entryfy Tech Summit 2027", cat: "technology", city: "Bengaluru", venue: "Nova Convention Centre", image: "/events/tech-summit.webp", in: 30, hours: 8, featured: true, tickets: [{ name: "General", price: 1499, qty: 200, description: "Full-day access" }, { name: "VIP", price: 4999, qty: 20, max: 4, description: "Front rows + lounge" }] });
  await mk(org1, { title: "Intro to React Workshop", cat: "workshops", city: "Pune", venue: "Hub 21 Lab", image: "/events/react-workshop.webp", in: 12, hours: 5, tickets: [{ name: "Standard", price: 299, qty: 40 }] });
  await mk(org1, { title: "Campus Music Night", cat: "music", city: "Mumbai", venue: "Seaview Amphitheatre", image: "/events/campus-music-night.webp", in: 20, hours: 4, featured: true, tickets: [{ name: "Entry", price: 499, qty: 300 }, { name: "Front Row", price: 1299, qty: 30, max: 4 }] });
  await mk(org1, { title: "AI & Ethics Seminar", cat: "education", city: "Delhi", venue: "Lakshmi Auditorium", image: "/events/ai-ethics-seminar.webp", in: 9, tickets: [{ name: "Free Pass", price: 0, qty: 120 }] });
  await mk(org1, { title: "Startup Pitch Day", cat: "business", city: "Hyderabad", venue: "Founders Loft", image: "/events/startup-pitch-day.webp", in: 25, tickets: [{ name: "Audience", price: 199, qty: 80 }, { name: "Investor", price: 999, qty: 10, max: 2 }] });
  await mk(org1, { title: "City Marathon 5K", cat: "sports", city: "Chennai", venue: "Marina Promenade", image: "/events/city-marathon.webp", in: 40, hours: 3, tickets: [{ name: "Runner", price: 0, qty: 500, max: 5 }] });
  await mk(org1, { title: "Dandiya Night", cat: "cultural", city: "Ahmedabad", venue: "Riverfront Grounds", image: "/events/dandiya-night.webp", in: 33, hours: 5, tickets: [{ name: "Couple", price: 700, qty: 100, max: 5 }, { name: "Single", price: 350, qty: 200 }] });
  await mk(org2, { title: "Open Source Conference India", cat: "conferences", city: "Bengaluru", venue: "Garden City Hall", image: "/events/open-source-conference.webp", in: 45, hours: 9, tickets: [{ name: "Early Bird", price: 999, qty: 50 }, { name: "Regular", price: 1499, qty: 300 }] });
  await mk(org2, { title: "Winter Food Festival", cat: "festivals", city: "Kolkata", venue: "Maidan Food Court", image: "/events/winter-food-festival.webp", in: 18, hours: 8, tickets: [{ name: "Free Entry", price: 0, qty: 1000, max: 10 }] });
  await mk(org2, { title: "Community Clean-up Drive", cat: "community", city: "Jaipur", venue: "Lake Side Park", image: "/events/community-cleanup.webp", in: 6, hours: 3, tickets: [{ name: "Volunteer", price: 0, qty: 60 }] });
  await mk(org2, { title: "Photography Masterclass", cat: "workshops", city: "Goa", venue: "Beach Studio", image: "/events/photography-masterclass.webp", in: 27, hours: 6, tickets: [{ name: "Seat", price: 799, qty: 25, max: 3 }] });
  const jazz = await mk(org1, { title: "Sold-Out Jazz Evening", cat: "music", city: "Bengaluru", venue: "Blue Note Hall", image: "/events/sold-out-jazz.webp", in: 15, hours: 3, tickets: [{ name: "General", price: 0, qty: 2, max: 2 }] });
  await mk(org1, { title: "Upcoming Robotics Expo", cat: "technology", city: "Pune", venue: "Tech Park Arena", image: "/events/robotics-expo.webp", in: 60, status: "draft", tickets: [{ name: "General", price: 100, qty: 100 }] });
  await mk(org2, { title: "Rain-Check Concert", cat: "music", city: "Mumbai", venue: "Open Air Stage", image: "/events/rain-check-concert.webp", in: 22, status: "cancelled", tickets: [{ name: "General", price: 500, qty: 100 }] });

  // Past (completed) event with bookings + reviews: book while it is still open, then move it into the past.
  const hack = await mk(org1, { title: "Hackathon 2026", cat: "technology", city: "Bengaluru", venue: "Nova Convention Centre", image: "/events/hackathon-2026.webp", in: 5, hours: 6, tickets: [{ name: "Participant", price: 0, qty: 50 }] });

  // Coupons
  const coupon = (c: Record<string, unknown>) => svc.from("coupons").insert({ organizer_id: org1, ...c });
  await coupon({ code: "WELCOME10", discount_type: "percent", discount_value: 10 });
  await coupon({ code: "FLAT100", discount_type: "fixed", discount_value: 10000, min_amount_minor: 50000 });
  await coupon({ code: "HUGE5000", discount_type: "fixed", discount_value: 500000 });
  await coupon({ code: "ONCEONLY", discount_type: "percent", discount_value: 20, max_uses: 1 });
  await coupon({ code: "EXPIRED20", discount_type: "percent", discount_value: 20, valid_from: at(-30), valid_until: at(-1) });
  await coupon({ code: "SUMMIT25", discount_type: "percent", discount_value: 25, event_id: summit });

  // Bookings (made as real users through the same SQL functions the app uses)
  const login = async (email: string) => { const c = userClient(); const { error } = await c.auth.signInWithPassword({ email, password: PASSWORD! }); if (error) throw error; return c; };
  const ttOf = async (eventId: string, name: string) => (await svc.from("ticket_types").select("id").eq("event_id", eventId).eq("name", name).single()).data!.id as string;
  const a1 = await login(`attendee1@${D}`), a2 = await login(`attendee2@${D}`), a3 = await login(`attendee3@${D}`);
  const must = (r: { data: unknown; error: unknown }) => { if (r.error) throw r.error; const d = r.data as { ok: boolean; message?: string }; if (!d.ok) throw new Error(d.message); return d; };
  must(await a1.rpc("create_booking", { p_event_id: jazz, p_items: [{ ticket_type_id: await ttOf(jazz, "General"), quantity: 2 }] })); // sells out the jazz evening
  must(await a3.rpc("join_waitlist", { p_ticket_type_id: await ttOf(jazz, "General"), p_quantity: 1 }));
  must(await a1.rpc("create_booking", { p_event_id: hack, p_items: [{ ticket_type_id: await ttOf(hack, "Participant"), quantity: 1 }] }));
  must(await a2.rpc("create_booking", { p_event_id: hack, p_items: [{ ticket_type_id: await ttOf(hack, "Participant"), quantity: 1 }] }));
  must(await a2.rpc("create_booking", { p_event_id: summit, p_items: [{ ticket_type_id: await ttOf(summit, "General"), quantity: 1 }] })); // pending payment (paid event)
  // Move the hackathon into the past and complete it, then add reviews.
  await svc.from("events").update({ starts_at: at(-3), ends_at: at(-3, 16), reg_opens_at: at(-20), reg_closes_at: at(-4) }).eq("id", hack);
  await svc.from("events").update({ status: "completed" }).eq("id", hack);
  must(await a1.rpc("submit_review", { p_event_id: hack, p_rating: 5, p_comment: "Brilliantly organised hackathon, great mentors and food!" }));
  must(await a2.rpc("submit_review", { p_event_id: hack, p_rating: 4, p_comment: "Very good event overall; the venue got crowded in the evening." }));
  await svc.from("audit_logs").insert({ actor_id: admin, action: "seed.completed", entity_type: "system", entity_id: "seed-demo", details: { note: "Demo data seeded" } });
  console.log("[seed] done. Demo accounts: admin@, organizer1@, organizer2@, attendee1..5@ " + D + " (password = DEMO_PASSWORD)");
}
main().catch((e) => { console.error("[seed] failed:", e instanceof Error ? e.message : e); process.exit(1); });
