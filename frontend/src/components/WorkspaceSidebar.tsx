"use client";

export default function WorkspaceSidebar({ onNew, onSignOut }: {
  selected?: string | null;
  onSelect?: (id: string, url: string) => void;
  onNew?: () => void;
  onSignOut?: () => void;
}) {
  return (
    <header className="tf-left tf-top-navigation">
      <a className="tf-brand" href="/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>
        <img className="tf-brand-symbol" src="/nexora-mark.svg" alt="" aria-hidden="true" />
        <span>Nexora</span>
      </a>
      <nav className="tf-top-links" aria-label="Primary navigation">
        <a href="/" className="tf-top-link">Workspace</a>
        <a href="/runs/" className="tf-top-link">Test history</a>
        <a href="/settings/" className="tf-top-link">Settings</a>
      </nav>
      <div className="tf-top-actions">
        <a className="tf-top-new" href="/" onClick={onNew ? (event) => { event.preventDefault(); onNew(); } : undefined}>New test</a>
        {onSignOut && <button className="tf-top-signout" type="button" onClick={onSignOut}>Sign out</button>}
      </div>
    </header>
  );
}
