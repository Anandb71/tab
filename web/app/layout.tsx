import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter/opsz.css";
import "./globals.css";
import "./ribbon.css";

export const metadata: Metadata = {
  title: "SOLISTAIR: authorization for usage-based billing",
  description:
    "Open a tab with a spending limit, meter work in sub-cent pours, pause at the limit, and settle only what was used on Stripe.",
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full">{children}</body>
    </html>
  );
}
