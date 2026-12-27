"use client";

import { useEffect, useState } from "react";
import { fetchAccountPreferences, saveAccountPreferences } from "@/lib/api";

export default function SettingsPage() {
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetchAccountPreferences()
      .then(saved => {
        if (!active) return;
        setFirstName(saved.profile.firstName || "");
        setLastName(saved.profile.lastName || "");
        setLoadFailed(false);
      })
      .catch(() => {
        if (active) {
          setLoadFailed(true);
          setNotice("Could not load your profile. Check your connection or sign-in, then retry.");
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [retryCount]);

  function retryProfile() {
    setLoading(true);
    setNotice("Retrying profile load…");
    setRetryCount(count => count + 1);
  }

  async function saveProfile() {
    setSaving(true);
    setNotice("");
    try {
      await saveAccountPreferences({
        profile: { firstName: firstName.trim(), lastName: lastName.trim() },
        preferences: { toggles: {}, selects: {} },
      });
      setNotice("Profile saved.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save your profile.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="tf-settings-layout">
      <section className="tf-settings-main">
        <div className="tf-settings-topbar"><a href="/workspace/" className="tf-settings-wordmark">Nexora</a><a href="/workspace/" className="tf-settings-dashboard-link" aria-label="Back to dashboard">← <span>Back to Dashboard</span></a></div>
        <div className="tf-settings-content">
          <header className="tf-settings-header">
            <p className="tf-settings-eyebrow">NEXORA / ACCOUNT</p>
            <h1>Settings</h1>
            <p>Manage your workspace profile.</p>
          </header>
          <section className="tf-settings-card" aria-labelledby="profile-heading">
            <div className="tf-settings-section-heading">
              <h2 id="profile-heading">Profile</h2>
              <p>Your name is shown in your Nexora workspace.</p>
            </div>
            <div className="tf-settings-form-grid">
              <label>
                First name
                <input value={firstName} onChange={event => setFirstName(event.target.value)} autoComplete="given-name" disabled={loading || saving || loadFailed} />
              </label>
              <label>
                Last name
                <input value={lastName} onChange={event => setLastName(event.target.value)} autoComplete="family-name" disabled={loading || saving || loadFailed} />
              </label>
            </div>
            <div className="tf-settings-footer">
              <p role="status" aria-live="polite">{loading ? "Loading profile…" : notice}</p>
              {loadFailed && <button className="tf-settings-retry" type="button" onClick={retryProfile} disabled={loading || saving}>Retry</button>}
              <button className="tf-settings-primary" type="button" onClick={() => void saveProfile()} disabled={loading || saving || loadFailed}>
                {saving ? "Saving…" : "Save changes"}
              </button>
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
