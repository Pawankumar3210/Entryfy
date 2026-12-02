import { SiteHeader } from "@/components/layout/site-header";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="hero-aurora relative overflow-hidden"><div className="px-4 py-24">
        <div className="glass-panel panel-accent relative mx-auto max-w-md rounded-3xl px-8 py-14 text-center animate-scale-in">
          <p className="display-title text-7xl font-semibold text-gradient">404</p>
          <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
          <p className="mt-2 text-muted">We couldn&apos;t find what you were looking for. It may have been moved or removed.</p>
          <div className="mt-7 flex justify-center gap-2"><LinkButton href="/events">Browse events</LinkButton><LinkButton href="/" variant="secondary">Back home</LinkButton></div>
        </div>
</div></main>
    </>
  );
}
