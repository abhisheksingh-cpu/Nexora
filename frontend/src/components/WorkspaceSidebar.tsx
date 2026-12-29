"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";

const commands = [
  { label: "Browser Automation", detail: "Launch and monitor the autonomous browser agent", href: "/workspace/" },
  { label: "Testing", detail: "Create, organize and execute reusable test cases", href: "/test-cases/" },
  { label: "Test History", detail: "Search executions and inspect evidence", href: "/runs/" },
  { label: "Neural Map", detail: "Explore discovered application journeys", href: "/workspace/#neural-map" },
  { label: "Quality Intelligence", detail: "Review quality signals and failure trends", href: "/analytics/" },
  { label: "PocketQA", detail: "Manage paired devices and remote runs", href: "/pocket/" },
  { label: "Compare", detail: "Compare original and proposed interfaces", href: "/twin/" },
  { label: "Settings", detail: "Manage your account profile", href: "/settings/" },
];

export default function WorkspaceSidebar({ onNew, onSignOut, accountEmail }: {
  selected?: string | null;
  onSelect?: (id: string, url: string) => void;
  onNew?: () => void;
  onSignOut?: () => void;
  accountEmail?: string | null;
}) {
  const pathname = (usePathname() || "/").replace(/\/+$/, "") || "/";
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState("");
  const isCurrent = (href: string) => {
    const target = href.replace(/\/+$/, "") || "/";
    return target === "/" ? pathname === "/" : pathname === target || pathname.startsWith(target + "/");
  };
  const filtered = useMemo(() => commands.filter(item =>
    (item.label + " " + item.detail).toLowerCase().includes(query.trim().toLowerCase())
  ), [query]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(open => !open);
        setQuery("");
      } else if (event.key === "Escape") {
        setPaletteOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function startNew() {
    setPaletteOpen(false);
    if (onNew) onNew();
    else window.location.href = "/workspace/";
  }

  return (
    <>
      <header className="tf-left tf-top-navigation">
        <a className="tf-brand" href="/workspace/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>
          <span className="tf-brand-wordmark">Nexora</span>
        </a>
        <nav className="tf-top-links" aria-label="Primary navigation">
          {commands.map(item => <a key={item.href} href={item.href} className="tf-top-link" aria-current={isCurrent(item.href) ? "page" : undefined}>{item.label}</a>)}
        </nav>
        <div className="tf-top-actions">
          <button className="tf-command-trigger" type="button" onClick={() => { setPaletteOpen(true); setQuery(""); }} aria-haspopup="dialog" aria-label="Open command palette">⌕ <span>Search</span> <kbd>Ctrl K</kbd></button>
          <a className="tf-top-new" href="/workspace/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>New test</a>
          {accountEmail && <a className="tf-account-link" href="/settings/" title={accountEmail} aria-label={`Account settings for ${accountEmail}`}>
            <span className="tf-account-avatar" aria-hidden="true">{accountEmail.slice(0, 1).toUpperCase()}</span>
            <span className="tf-account-email">{accountEmail}</span>
          </a>}
          {onSignOut && <button className="tf-top-signout" type="button" onClick={onSignOut}>Sign out</button>}
        </div>
      </header>
      {paletteOpen && <div className="nx-command-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setPaletteOpen(false); }}>
        <section className="nx-command-palette" role="dialog" aria-modal="true" aria-labelledby="nx-command-title">
          <div className="nx-command-search"><span aria-hidden="true">⌕</span><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Search pages and actions…" aria-label="Search commands" /><kbd>ESC</kbd></div>
          <h2 id="nx-command-title">Quick navigation</h2>
          <div className="nx-command-results">
            {filtered.map(item => <a key={item.href} href={item.href} className={isCurrent(item.href) ? "nx-command-item current" : "nx-command-item"} onClick={() => setPaletteOpen(false)}><span><b>{item.label}</b><small>{item.detail}</small></span><kbd>↵</kbd></a>)}
            <button type="button" className="nx-command-item" onClick={startNew}><span><b>New test</b><small>Start a fresh browser verification</small></span><kbd>↵</kbd></button>
            {!filtered.length && <p className="nx-command-empty">No matching pages or actions.</p>}
          </div>
          <footer><span>Navigate with your keyboard</span><span><kbd>Ctrl</kbd> + <kbd>K</kbd> to toggle</span></footer>
        </section>
      </div>}
    </>
  );
}
