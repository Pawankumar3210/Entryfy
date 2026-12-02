import Link from "next/link";

/**
 * Entryfy brand mark: a crystal ticket gate with a perforated "E" seam.
 * Built inline so it stays sharp at every size and animates with pure CSS.
 */
export function Logo() {
  return (
    <Link href="/" className="group flex items-center gap-2.5 font-semibold" aria-label="Entryfy home">
      <span className="logo-mark h-10 w-10 shrink-0">
        <svg viewBox="0 0 32 32" fill="none" aria-hidden="true" className="h-[21px] w-[21px] text-accent-fg">
          <path
            d="M7.2 9.4c0-.99.8-1.8 1.8-1.8h14c1 0 1.8.81 1.8 1.8v2.55a4.6 4.6 0 0 0 0 8.1v2.55c0 1-.8 1.8-1.8 1.8H9c-1 0-1.8-.8-1.8-1.8v-2.55a4.6 4.6 0 0 0 0-8.1V9.4Z"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <path d="M15.5 11.2v9.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeDasharray="1.2 2.2" opacity=".75" />
          <path d="M19 12.5h4M19 16h3.2M19 19.5h4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="24.8" cy="7.4" r="1.15" fill="currentColor" opacity=".9" />
        </svg>
      </span>
      <span className="logo-word text-[1.08rem] leading-none">Entryfy<span className="text-accent">.</span></span>
    </Link>
  );
}
