import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./mvp.css";
import "./monochrome.css";
import "./marketing.css";


export const metadata: Metadata = {
  title: "Nexora — Your AI QA Teammate",
  description: "Talk to your AI QA teammate. Describe a user journey and watch Nexora explore, verify, and report with browser evidence.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
