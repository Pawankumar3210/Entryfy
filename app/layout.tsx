import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Entryfy — Your Gateway to Every Experience", template: "%s · Entryfy" },
  description: "Discover events, register, and get QR tickets. Entryfy is an event registration and smart ticketing platform (demo payments).",
};

const themeScript = `try{var t=localStorage.getItem('entryfy-theme');document.documentElement.classList.toggle('dark',t!=='light')}catch(e){document.documentElement.classList.add('dark')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:p-2 focus:text-accent-fg">Skip to content</a>{children}</body>
    </html>
  );
}
