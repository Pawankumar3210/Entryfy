import type { Metadata, Viewport } from "next";
import { Manrope, Sora } from "next/font/google";
import "./globals.css";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const sora = Sora({ subsets: ["latin"], variable: "--font-sora", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Entryfy — Your Gateway to Every Experience", template: "%s · Entryfy" },
  description: "Discover events, register, and get QR tickets. Entryfy is an event registration and smart ticketing platform (demo payments).",
  applicationName: "Entryfy",
  keywords: ["events", "tickets", "event registration", "QR tickets", "Entryfy"],
  openGraph: {
    title: "Entryfy — Your Gateway to Every Experience",
    description: "Discover events, secure your spot and walk in with a QR ticket. Built as a software-testing showcase.",
    type: "website",
  },
};

export const viewport: Viewport = { themeColor: "#050814", width: "device-width", initialScale: 1 };

const themeScript = `try{var t=localStorage.getItem('entryfy-theme');document.documentElement.classList.toggle('dark',t!=='light')}catch(e){document.documentElement.classList.add('dark')}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${sora.variable} dark`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:p-2 focus:text-accent-fg">Skip to content</a>{children}</body>
    </html>
  );
}
