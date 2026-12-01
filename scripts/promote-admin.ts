/**
 * Grants the admin role to an EXISTING user, using the service-role key (server-side only).
 * Usage: ENTRYFY_ALLOW_DEMO_SEED=true npx tsx scripts/promote-admin.ts you@example.com
 * For a real production project run this once from your own machine with your own service key, then unset the key.
 */
import { serviceClient } from "./lib";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) { console.error("Usage: tsx scripts/promote-admin.ts <email>"); process.exit(1); }
if (process.env.ENTRYFY_ENV === "production" && process.env.ENTRYFY_CONFIRM_PROD_ADMIN !== "yes") { console.error("Refused: set ENTRYFY_CONFIRM_PROD_ADMIN=yes to promote an admin in production deliberately."); process.exit(1); }
const svc = serviceClient();
const { data, error } = await svc.from("profiles").update({ role: "admin" }).eq("email", email).select("id,email,role");
if (error || !data?.length) { console.error("No such user (they must sign up first):", error?.message ?? email); process.exit(1); }
await svc.from("audit_logs").insert({ actor_id: data[0].id, action: "admin.promoted", entity_type: "user", entity_id: data[0].id, details: { via: "scripts/promote-admin.ts" } });
console.log(`Promoted ${data[0].email} to admin.`);
