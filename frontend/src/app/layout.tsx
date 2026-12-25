import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./mvp.css";
import "./monochrome.css";
import "./marketing.css";


export const metadata: Metadata = {
  title: "Nexora — Autonomous Quality Engineering",
  description: "Describe a user journey. Nexora explores it in a real browser and returns an inspectable record of steps, screenshots, and evidence.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
