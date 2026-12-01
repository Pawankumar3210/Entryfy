import { SiteHeader } from "@/components/layout/site-header";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="hero-aurora relative overflow-hidden">
        <div aria-hidden className="bg-grid absolute inset-0 opacity-50" />
        <div className="relative mx-auto max-w-md px-4 py-28 text-center">
          <p className="display-title text-7xl font-semibold text-gradient">404</p>
          <h1 className="mt-4 text-2xl font-semibold">Page not found</h1>
          <p className="mt-2 text-muted">We couldn&apos;t find what you were looking for. It may have been moved or removed.</p>
          <div className="mt-7 flex justify-center gap-2"><LinkButton href="/events">Browse events</LinkButton><LinkButton href="/" variant="secondary">Back home</LinkButton></div>
        </div>
      </main>
    </>
  );
}
