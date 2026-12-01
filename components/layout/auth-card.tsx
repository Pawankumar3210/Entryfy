import { SiteHeader } from "./site-header";
import { Card } from "@/components/ui";

export async function AuthCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (<><SiteHeader /><main id="main" className="hero-bg min-h-[80vh] px-4 py-12"><Card className="mx-auto w-full max-w-md p-6 shadow-xl">
    <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}<div className="mt-6">{children}</div></Card></main></>);
}
