"use client";

import { usePathname } from "next/navigation";

export default function WorkspaceSidebar({ onNew, onSignOut, accountEmail }: {
  selected?: string | null;
  onSelect?: (id: string, url: string) => void;
  onNew?: () => void;
  onSignOut?: () => void;
  accountEmail?: string | null;
}) {
  const pathname = (usePathname() || "/").replace(/\\/+$/, "") || "/";
  const isCurrent = (href: string) => {
    const target = href.replace(/\\/+$/, "") || "/";
    return target === "/" ? pathname === "/" : pathname === target || pathname.startsWith(target + "/");
  };

  return (
    <header className="tf-left tf-top-navigation">
      <a className="tf-brand" href="/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>
        <span className="tf-brand-wordmark">Nexora</span>
      </a>
      <nav className="tf-top-links" aria-label="Primary navigation">
        <a href="/" className="tf-top-link" aria-current={isCurrent("/") ? "page" : undefined}>Workspace</a>
        <a href="/runs/" className="tf-top-link" aria-current={isCurrent("/runs/") ? "page" : undefined}>Test history</a>
        <a href="/pocket/" className="tf-top-link" aria-current={isCurrent("/pocket/") ? "page" : undefined}>PocketQA</a>
        <a href="/twin/" className="tf-top-link" aria-current={isCurrent("/twin/") ? "page" : undefined}>Compare</a>
        <a href="/settings/" className="tf-top-link" aria-current={isCurrent("/settings/") ? "page" : undefined}>Settings</a>
      </nav>
      <div className="tf-top-actions">
        <a className="tf-top-new" href="/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>New test</a>
        {accountEmail && <a className="tf-account-link" href="/settings/" title={accountEmail} aria-label={`Account settings for ${accountEmail}`}>
          <span className="tf-account-avatar" aria-hidden="true">{accountEmail.slice(0, 1).toUpperCase()}</span>
          <span className="tf-account-email">{accountEmail}</span>
        </a>}
        {onSignOut && <button className="tf-top-signout" type="button" onClick={onSignOut}>Sign out</button>}
      </div>
    </header>
  );
}
