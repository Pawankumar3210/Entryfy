import { SiteHeader } from "@/components/layout/site-header";
import { LinkButton } from "@/components/ui";

export const metadata = { title: "Access denied" };
export default function Forbidden() {
  return (<><SiteHeader /><main id="main" className="mx-auto max-w-md px-4 py-24 text-center">
    <p className="text-sm font-semibold text-danger">403</p><h1 className="mt-2 text-2xl font-semibold" data-testid="forbidden-title">Access denied</h1>
    <p className="mt-2 text-muted">Your account does not have permission to view this page.</p><div className="mt-6"><LinkButton href="/">Back to home</LinkButton></div></main></>);
}
