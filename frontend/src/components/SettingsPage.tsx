"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { createRun, fetchAccountPreferences, saveAccountPreferences } from "@/lib/api";

type Section = "Profile" | "Repositories" | "PR testing";
const sections: { title: string; items: Section[] }[] = [
  { title: "Account", items: ["Profile"] },
  { title: "Testing", items: ["Repositories", "PR testing"] },
];
const descriptions: Record<Section, string> = {
  Profile: "Manage the name saved to your Nexora workspace.",
  Repositories: "Inspect a GitHub repository and its open pull requests.",
  "PR testing": "Run a browser smoke test against a deployed pull-request preview.",
};
type RepoInfo = { full_name: string; html_url: string; default_branch: string };
type Pull = { number: number; title: string; html_url: string; user: { login: string }; head: { ref: string }; base: { ref: string } };

export default function SettingsPage() {
  const [section, setSection] = useState<Section>("Profile");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [notice, setNotice] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [repoToken, setRepoToken] = useState("");
  const [repo, setRepo] = useState<RepoInfo | null>(null);
  const [pulls, setPulls] = useState<Pull[]>([]);
  const [repoBusy, setRepoBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [testingPr, setTestingPr] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    fetchAccountPreferences().then(saved => {
      if (!active) return;
      setFirstName(saved.profile.firstName || "");
      setLastName(saved.profile.lastName || "");
    }).catch(() => {
      if (active) setNotice("Sign in to load and save your profile.");
    });
    return () => { active = false; };
  }, []);

  async function saveProfile() {
    try {
      await saveAccountPreferences({ profile: { firstName, lastName }, preferences: { toggles: {}, selects: {} } });
      setNotice("Profile saved to your Nexora workspace.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save profile.");
    }
  }

  async function inspectRepository() {
    setRepoBusy(true); setNotice(""); setRepo(null); setPulls([]);
    try {
      const parsed = new URL(repoUrl.trim());
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parsed.hostname !== "github.com" || parts.length < 2) throw new Error("Enter a GitHub repository URL.");
      const slug = parts.slice(0, 2).join("/");
      const token = repoToken.trim() || sessionStorage.getItem("nexora_github_token") || "";
      const headers: HeadersInit = token
        ? { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" }
        : { Accept: "application/vnd.github+json" };
      const response = await fetch(`https://api.github.com/repos/${slug}`, { headers });
      if (!response.ok) throw new Error(response.status === 404 ? "Repository not found or private. Add a read-only GitHub token." : `GitHub returned ${response.status}.`);
      setRepo(await response.json() as RepoInfo);
      const prs = await fetch(`https://api.github.com/repos/${slug}/pulls?state=open&per_page=30`, { headers });
      if (!prs.ok) throw new Error(`Could not load pull requests (${prs.status}).`);
      setPulls(await prs.json() as Pull[]);
      setNotice("Repository inspected for this session. Credentials are used only for this browser request.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not inspect repository.");
    } finally { setRepoBusy(false); }
  }

  async function runPrTest(pr: Pull) {
    try {
      const url = new URL(previewUrl.trim());
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Enter a valid deployed preview URL.");
      setTestingPr(pr.number); setNotice("");
      const run = await createRun({
        url: url.toString(),
        goal: `Smoke-test the preview for PR #${pr.number}: ${pr.title}. Check navigation and primary flows, then report reproducible regressions.`,
        max_steps: 20,
      });
      setNotice(`Started browser run ${run.run_id} for PR #${pr.number}. Open Test history to follow it.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not start the preview test.");
    } finally { setTestingPr(null); }
  }

  const row = (title: string, detail: string, control: ReactNode) => (
    <div className="tf-setting-row"><div className="tf-setting-copy"><b>{title}</b>{detail && <p>{detail}</p>}</div><div className="tf-setting-control">{control}</div></div>
  );

  return <div className="tf-settings-layout">
    <aside className="tf-settings-sidebar">
      <a className="tf-settings-brand" href="/">Nexora</a>
      <div className="tf-settings-back"><a href="/" aria-label="Back to workspace">←</a><b>Settings</b></div>
      <nav aria-label="Settings navigation">
        {sections.map(group => <div className="tf-settings-group" key={group.title}>
          <p>{group.title}</p>
          {group.items.map(item => <button type="button" key={item} onClick={() => { setSection(item); setNotice(""); }} className={section === item ? "active" : ""}>{item}</button>)}
        </div>)}
      </nav>
    </aside>
    <main className="tf-settings-main"><div className="tf-settings-content">
      <header className="tf-settings-header"><h1>{section}</h1><p>{descriptions[section]}</p></header>
      {notice && <p className="tf-settings-notice" role="status">{notice}</p>}
      {section === "Profile" && <>
        <h2>Workspace profile</h2>
        <div className="tf-settings-card">
          {row("First name", "Your preferred name in this workspace.", <input value={firstName} onChange={e => setFirstName(e.target.value)} autoComplete="given-name" />)}
          {row("Last name", "Your family name.", <input value={lastName} onChange={e => setLastName(e.target.value)} autoComplete="family-name" />)}
        </div>
        <button className="tf-settings-primary" type="button" onClick={() => void saveProfile()}>Save profile</button>
      </>}
      {section === "Repositories" && <>
        <h2>Inspect a repository</h2>
        <p className="tf-settings-muted">Load repository metadata and open pull requests. Public repositories work without a token. A token is optional for private repositories and is not saved by Nexora.</p>
        <div className="tf-settings-card tf-settings-form">
          <label>GitHub repository URL<input value={repoUrl} onChange={e => setRepoUrl(e.target.value)} placeholder="https://github.com/owner/repository" /></label>
          <label>Read-only GitHub token (optional)<input type="password" autoComplete="off" value={repoToken} onChange={e => setRepoToken(e.target.value)} placeholder="Fine-grained token" /></label>
          <button className="tf-settings-primary" type="button" onClick={() => void inspectRepository()} disabled={repoBusy || !repoUrl.trim()}>{repoBusy ? "Inspecting…" : "Inspect repository"}</button>
        </div>
        {repo && <div className="tf-settings-card tf-settings-repo-result">
          <b>{repo.full_name}</b><a href={repo.html_url} target="_blank" rel="noreferrer">Open on GitHub ↗</a>
          <p className="tf-settings-muted">Default branch: {repo.default_branch} · {pulls.length} open pull requests</p>
          {pulls.map(pr => <div className="tf-settings-pr" key={pr.number}><div><b>#{pr.number} {pr.title}</b><small>{pr.head.ref} → {pr.base.ref} · {pr.user.login}</small></div><a href={pr.html_url} target="_blank" rel="noreferrer">View PR ↗</a></div>)}
          {!pulls.length && <p className="tf-settings-muted">No open pull requests were found.</p>}
        </div>}
      </>}
      {section === "PR testing" && <>
        <h2>Preview environment</h2>
        <div className="tf-settings-card">
          {row("Deployed preview URL", "The URL Nexora should open for each selected pull request.", <input value={previewUrl} onChange={e => setPreviewUrl(e.target.value)} placeholder="https://preview.example.com" />)}
        </div>
        {pulls.length ? <div className="tf-settings-card">{pulls.map(pr => <div className="tf-settings-pr" key={pr.number}>
          <div><b>#{pr.number} {pr.title}</b><small>{pr.head.ref} → {pr.base.ref}</small></div>
          <button type="button" onClick={() => void runPrTest(pr)} disabled={testingPr !== null || !previewUrl.trim()}>{testingPr === pr.number ? "Starting…" : "Run browser test"}</button>
        </div>)}</div> : <div className="tf-settings-card"><p>Inspect a repository first to load its open pull requests.</p><button type="button" onClick={() => setSection("Repositories")}>Go to repositories</button></div>}
        <p className="tf-settings-muted">Tests are started manually against a deployed preview. Automatic GitHub webhooks are not enabled.</p>
      </>}
    </div></main>
  </div>;
}
