"use client";
import { useEffect, useState } from "react";
import WorkspaceSidebar from "@/components/WorkspaceSidebar";
import { productApi } from "@/lib/api";

type Device = { id: string; name: string; active: boolean; expires_at: string };
export default function Pocket() {
  const [code, setCode] = useState("");
  const [expires, setExpires] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [devices, setDevices] = useState<Device[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState("");
  async function refresh() { try { setDevices(await productApi<Device[]>("/api/pocket/devices")); } catch (e) { setError(String(e)); } }
  useEffect(() => { setOrigin(window.location.origin); void refresh(); }, []);
  useEffect(() => { const timer = setInterval(() => setSeconds(Math.max(0, Math.ceil((expires - Date.now()) / 1000))), 1000); return () => clearInterval(timer); }, [expires]);
  async function pair() {
    setBusy(true); setError("");
    try { const result = await productApi<{ code: string; expires_at: string }>("/api/pocket/pair", {}); setCode(result.code); setExpires(Date.parse(result.expires_at)); setSeconds(120); }
    catch (e) { setError(String(e)); } finally { setBusy(false); }
  }
  return <div className="tf-shell tf-product-shell"><WorkspaceSidebar /><main className="tf-product-main nx-product-page nx-pocket-page">
    <header className="nx-page-header"><div className="nx-page-header-copy"><span className="nx-page-kicker">REMOTE QUALITY CONTROL</span><h1>PocketQA</h1><p>Control browser test runs from a trusted phone while execution stays on your computer.</p></div><div className="nx-header-tag"><span className="nx-live-dot"/> Companion workspace</div></header>
    <div className="nx-feature-strip"><div><b>01</b><span>Pair a device</span></div><div><b>02</b><span>Monitor live runs</span></div><div><b>03</b><span>Review evidence</span></div></div>
    <section className="tf-product-card nx-panel nx-pair-panel"><div className="nx-panel-heading"><div><span className="nx-panel-kicker">DEVICE CONNECTION</span><h2>Pair a trusted phone</h2><p>Connect a phone to this Nexora workspace using a one-time code.</p></div><span className="nx-panel-index">01</span></div><div className="nx-pair-content"><p>Open <a href="/remote/">{origin}/remote/</a> on your phone, then enter this single-use code.</p>
      <button className="tf-product-primary" disabled={busy} onClick={pair}>{busy ? "Creating…" : "Create pairing code"}</button>
      {code && seconds > 0 && <div className="tf-pair-code"><strong>{code}</strong><small>Expires in {seconds}s · single use</small></div>}
      {code && seconds === 0 && <p>Code expired. Create a new one.</p>}
      <p className="tf-product-note">Use the same reachable HTTPS address on both devices. A localhost address will not reach your computer from your phone. For local development, use your computer’s LAN address on a trusted network; do not expose the unauthenticated replay demo publicly.</p>
      <p className="tf-product-note">Pairing allows test starts, screenshots, approvals and stopping runs for this workspace. It does not allow shell access, account settings or unrestricted desktop control. Access expires after 12 hours.</p></div></section>
    <section className="tf-product-card nx-panel nx-devices-panel"><div className="tf-product-row nx-panel-heading"><div><span className="nx-panel-kicker">ACCESS MANAGEMENT</span><h2>Paired devices</h2><p>Review and revoke devices connected to this workspace.</p></div><button onClick={refresh}>Refresh</button></div>
      {!devices.length && <div className="nx-empty-state"><span className="nx-empty-icon">⌁</span><b>No devices paired</b><p>Generate a pairing code to connect your first trusted phone.</p></div>}
      {devices.map(device => <div className="tf-device nx-device-row" key={device.id}><div><b>{device.name}</b><small>{device.active ? "Active" : "Expired or revoked"} · {new Date(device.expires_at).toLocaleString()}</small></div>
        <button disabled={!device.active} onClick={async () => { try { await productApi(`/api/pocket/devices/${device.id}`, undefined, "DELETE"); await refresh(); } catch (e) { setError(String(e)); } }}>Revoke</button></div>)}
    </section>{error && <p role="alert" className="tf-error-text">{error}</p>}
  </main></div>;
}
