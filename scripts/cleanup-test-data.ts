/**
 * Removes ONLY automated-test data: users whose email matches e2e-*@entryfy.test and everything they own.
 * Never touches demo seed data or real users. Uses a direct DB connection (TEST_DATABASE_URL) because many FKs are RESTRICT.
 */
import pg from "pg";
import { config } from "dotenv";
config({ path: ".env.local" });

if ((process.env.ENTRYFY_ENV ?? "development") === "production") throw new Error("cleanup-test-data: refused on production.");
if (process.env.ENTRYFY_ALLOW_DEMO_SEED !== "true") throw new Error("cleanup-test-data: set ENTRYFY_ALLOW_DEMO_SEED=true (test/dev databases only).");
const url = process.env.TEST_DATABASE_URL ?? "postgres://postgres@127.0.0.1:54322/entryfy_test";
if (!/127\.0\.0\.1|localhost/.test(url) && process.env.ENTRYFY_ALLOW_REMOTE_CLEANUP !== "yes") throw new Error("cleanup-test-data: remote database - set ENTRYFY_ALLOW_REMOTE_CLEANUP=yes if this is a dedicated TEST project.");
const c = new pg.Client({ connectionString: url });
await c.connect();
try {
  await c.query("begin");
  await c.query("create temp table _u on commit drop as select id from profiles where email like 'e2e-%@entryfy.test'");
  await c.query("create temp table _e on commit drop as select id from events where organizer_id in (select id from _u)");
  await c.query("create temp table _b on commit drop as select id from bookings where user_id in (select id from _u) or event_id in (select id from _e)");
  const steps = [
    "update bookings set waitlist_entry_id = null where id in (select id from _b)", "update waitlist_entries set booking_id = null where event_id in (select id from _e) or user_id in (select id from _u)",
    "delete from check_ins where event_id in (select id from _e) or ticket_id in (select id from tickets where booking_id in (select id from _b))",
    "delete from refunds where booking_id in (select id from _b)", "delete from cancellations where booking_id in (select id from _b)", "delete from coupon_redemptions where booking_id in (select id from _b)",
    "delete from payments where booking_id in (select id from _b)", "delete from tickets where booking_id in (select id from _b)", "delete from booking_items where booking_id in (select id from _b)",
    "delete from bookings where id in (select id from _b)", "delete from waitlist_entries where event_id in (select id from _e) or user_id in (select id from _u)",
    "delete from coupon_redemptions where coupon_id in (select id from coupons where organizer_id in (select id from _u))", "delete from coupons where organizer_id in (select id from _u)",
    "delete from event_reports where event_id in (select id from _e) or reporter_id in (select id from _u)", "delete from event_reviews where event_id in (select id from _e) or user_id in (select id from _u)",
    "delete from notifications where user_id in (select id from _u)", "delete from ticket_types where event_id in (select id from _e)", "delete from events where id in (select id from _e)",
    "delete from organizer_profiles where user_id in (select id from _u)", "delete from audit_logs where actor_id in (select id from _u)", "delete from profiles where id in (select id from _u)",
    "delete from auth.users where id in (select id from _u)",
  ];
  for (const s of steps) await c.query(s);
  const n = (await c.query("select count(*)::int n from _u")).rows[0].n;
  await c.query("commit");
  console.log(`[cleanup] removed ${n} automated-test user(s) and their data.`);
} catch (e) { await c.query("rollback"); throw e; } finally { await c.end(); }
