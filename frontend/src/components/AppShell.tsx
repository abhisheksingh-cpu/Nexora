"use client";

import type { ReactNode } from "react";
import WorkspaceSidebar from "./WorkspaceSidebar";

export default function AppShell({ children }: { children: ReactNode; active?: string }) {
  return (
    <main className="tf-app-shell tf-secondary-page">
      <WorkspaceSidebar />
      <section className="tf-center tf-secondary-center">
        <div className="tf-secondary-content">{children}</div>
      </section>
    </main>
  );
}
