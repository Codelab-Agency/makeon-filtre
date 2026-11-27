import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Makeon Service", template: "%s · Makeon Service" },
  description: "Mentenanță filtre de apă.",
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
