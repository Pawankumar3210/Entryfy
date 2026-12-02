"use client";
import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

const subscribe = (cb: () => void) => { const o = new MutationObserver(cb); o.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] }); return () => o.disconnect(); };
const isDark = () => document.documentElement.classList.contains("dark");

/** Theme preference is a per-viewer convenience stored in localStorage (wrapped in try/catch). */
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, isDark, () => true);
  return (
    <button type="button" aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} title="Toggle theme" data-testid="theme-toggle"
      className="glass inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-muted transition-all duration-300 hover:-translate-y-px hover:rotate-6 hover:border-accent/50 hover:text-fg active:scale-95"
      onClick={() => { const n = !dark; document.documentElement.classList.toggle("dark", n); try { localStorage.setItem("entryfy-theme", n ? "dark" : "light"); } catch {} }}>
      {dark ? <Sun size={16} /> : <Moon size={16} />}
    </button>
  );
}
