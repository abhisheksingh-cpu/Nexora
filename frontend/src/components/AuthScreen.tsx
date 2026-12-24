"use client";

import { useState, type FormEvent } from "react";

type Props = {
  mode: "login" | "register";
  email: string; password: string; workspaceName: string; error: string; busy: boolean;
  onEmail: (value: string) => void; onPassword: (value: string) => void;
  onWorkspace: (value: string) => void; onSwitch: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

export default function AuthScreen(props: Props) {
  const [showPassword, setShowPassword] = useState(false);
  const register = props.mode === "register";
  return <main className="tf-auth-screen">
    <div className="tf-auth-layout">
      <section className="tf-auth-story" aria-label="About Nexora">
        <a href="/" className="tf-auth-wordmark"><img src="/nexora-mark.svg" width="26" height="26" alt="" /><span>nexora</span></a>
        <div className="tf-auth-story-copy">
          <span className="tf-auth-kicker">YOUR BROWSER QA WORKSPACE</span>
          <h1>Less guesswork.<br />More evidence.</h1>
          <p>Describe the outcome. Review the checks. Inspect what your browser actually did.</p>
          <ul><li><span>01</span> Human-reviewed test plans</li><li><span>02</span> Browser steps and screenshots</li><li><span>03</span> Prototype comparisons and remote control</li></ul>
        </div>
        <div className="tf-auth-story-foot">Nexora · Independent QA project</div>
      </section>
      <section className="tf-auth-form-panel" aria-labelledby="tf-account-heading">
        <div className="tf-auth-form-head"><span className="tf-auth-kicker">{register ? "GET STARTED" : "YOUR WORKSPACE"}</span>
          <h2 id="tf-account-heading">{register ? "Create your workspace" : "Welcome back"}</h2>
          <p>{register ? "A clear place for your tests, runs and evidence." : "Sign in to continue your testing session."}</p>
        </div>
        <form onSubmit={props.onSubmit} aria-busy={props.busy}>
          {register && <label htmlFor="tf-account-workspace">Workspace name<input id="tf-account-workspace" name="workspace" required maxLength={100} disabled={props.busy} value={props.workspaceName} onChange={event => props.onWorkspace(event.target.value)} placeholder="Your team or project" /></label>}
          <label htmlFor="tf-account-email">Email address<input id="tf-account-email" name="email" type="email" autoComplete="email" required maxLength={320} disabled={props.busy} value={props.email} onChange={event => props.onEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label htmlFor="tf-account-password">Password<div className="tf-auth-password"><input id="tf-account-password" aria-label="Password" name="password" type={showPassword ? "text" : "password"} autoComplete={register ? "new-password" : "current-password"} minLength={12} maxLength={256} required disabled={props.busy} value={props.password} onChange={event => props.onPassword(event.target.value)} aria-describedby={register ? "tf-password-help" : undefined} /><button type="button" disabled={props.busy} onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>{showPassword ? "Hide" : "Show"}</button></div></label>
          {register && <small id="tf-password-help" className="tf-auth-password-help">Use at least 12 characters. Choose a password you do not use elsewhere.</small>}
          {props.error && <div className="tf-auth-form-error" role="alert">{props.error}</div>}
          <button className="tf-auth-submit" type="submit" disabled={props.busy}>{props.busy ? (register ? "Creating workspace…" : "Signing in…") : (register ? "Create workspace" : "Sign in")}<span aria-hidden="true">→</span></button>
        </form>
        <p className="tf-auth-switch-line">{register ? "Already have an account?" : "New to Nexora?"} <button type="button" disabled={props.busy} onClick={() => { setShowPassword(false); props.onSwitch(); }}>{register ? "Sign in" : "Create a workspace"}</button></p>
        <div className="tf-auth-local-note">This account belongs to this Nexora installation. Your Gemini key stays on the server.</div>
      </section>
    </div>
  </main>;
}
