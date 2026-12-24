import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./mvp.css";
import "./monochrome.css";


export const metadata: Metadata = {
  title: "Nexora — Your AI QA Teammate",
  description: "Talk to your AI QA teammate. Describe a user journey and watch Nexora explore, verify, and report with browser evidence.",
  icons: { icon: "/nexora-mark.svg", shortcut: "/nexora-mark.svg", apple: "/nexora-mark.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
