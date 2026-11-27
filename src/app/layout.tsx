import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Makeon Service", template: "%s · Makeon Service" },
  description: "Clienți, filtre de apă și mentenanță, într-un singur loc.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ro">
      <body>{children}</body>
    </html>
  );
}
