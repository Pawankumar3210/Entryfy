import { ShieldCheck, Sparkles, Ticket } from "lucide-react";
import { SiteHeader } from "./site-header";
import { Card } from "@/components/ui";

export async function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader />
      <main id="main" className="hero-aurora relative overflow-hidden">
        <div className="relative mx-auto grid min-h-[calc(100dvh-4rem)] max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:px-8">
          <section className="animate-fade-up hidden lg:block">
            <span className="kicker">Smart ticketing</span>
            <h2 className="display-title mt-4 max-w-md text-4xl font-semibold leading-[1.08]">
              Every experience, <span className="text-gradient">one gateway.</span>
            </h2>
            <p className="mt-4 max-w-md text-muted">Book in seconds, carry a verified QR ticket and check in without friction. Organizers get live inventory, coupons, waitlists and analytics.</p>
            <ul className="mt-8 space-y-3 text-sm">
              {[
                { icon: Ticket, text: "Instant digital tickets with server-verified QR codes" },
                { icon: ShieldCheck, text: "Overbooking-proof inventory and role-based access" },
                { icon: Sparkles, text: "Demo payments — no real money will ever be charged" },
              ].map((f) => (
                <li key={f.text} className="flex items-center gap-3 text-muted">
                  <span className="glass grid h-9 w-9 place-items-center rounded-xl border border-line text-accent transition-transform duration-500 hover:-rotate-6 hover:scale-110"><f.icon size={16} /></span>{f.text}
                </li>
              ))}
            </ul>
            <div className="glass-card mt-10 grid max-w-md grid-cols-3 gap-3 rounded-2xl p-4 text-center">
              {[["177", "E2E tests"], ["132", "DB tests"], ["100%", "Pass rate"]].map(([v, l]) => (
                <div key={l}><p className="display-title text-2xl font-semibold">{v}</p><p className="text-[11px] uppercase tracking-wide text-muted">{l}</p></div>
              ))}
            </div>
          </section>
          <Card className="animate-scale-in w-full p-6 sm:p-8">
            <h1 className="display-title text-2xl font-semibold">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            <div className="mt-6 [&_form>button[type=submit]]:w-full">{children}</div>
          </Card>
        </div>
      </main>
    </>
  );
}
