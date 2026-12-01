import { SiteHeader } from "@/components/layout/site-header";
import { LinkButton } from "@/components/ui";

export default function NotFound() {
  return (<><SiteHeader /><main id="main" className="mx-auto max-w-md px-4 py-24 text-center"><p className="text-sm font-semibold text-accent">404</p>
    <h1 className="mt-2 text-2xl font-semibold">Page not found</h1><p className="mt-2 text-muted">We couldn&apos;t find what you were looking for.</p>
    <div className="mt-6"><LinkButton href="/events">Browse events</LinkButton></div></main></>);
}
