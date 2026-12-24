# Nexora reliability milestone: Windows and cloud

This is a private-pilot deployment candidate, not a claim of zero bugs, arbitrary website compatibility, or completed production certification.

## Changes

- Relative scrolling can advance through a results page more than once. The old shared repeat guard treated a second identical downward scroll as a repeated successful target. Both execution engines now permit up to three consecutive identical relative scrolls on a page before the guard intervenes. Other action repetition protection remains unchanged. This is a bounded allowance, not a semantic proof of visual progress; the run's step and time limits still apply.
- The enforced browser proxy retains SSRF protection and uses HTTP/1.1 compatibility. The user's Windows diagnostic opened YouTube through the proxy after disabling HTTP/2. The patch includes that browser option permanently.
- Assistant observations no longer invoke QA navigation verification at completion. Assistant results never become verified QA passes. QA checks remain separate.
- Existing Gemini transient-failure retries, timeouts, and hard-quota handling are retained and tested rather than duplicated.
- Cloud pilot configuration adds HTTPS, an additional password gate, persistent storage, bounded resource usage, rotating container logs, and health-based gateway startup.

The Amazon screenshot established that search results loaded. It did not prove the exact action value repeated. The relative-scroll defect is independently covered by regression tests; the reported Amazon task still needs a fresh live retest.

## Windows in-place upgrade

Stop the previous Nexora server with Ctrl+C. Back up your existing project, database and private configuration locally. Extract `Nexora-finished-patch.zip` directly into the existing project root, preserving `.env`, `.venv`, browser sessions and databases. This release changes frontend source: **a rebuild is required**. Do not reuse old `frontend/out` output.

```powershell
$project = "$HOME\Downloads\Nexora-source\Nexora"
Expand-Archive "$HOME\Downloads\Nexora-finished-patch.zip" -DestinationPath $project -Force
cd $project
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\run-nexora-windows.ps1 -Rebuild
```

The launcher uses installed Microsoft Edge, asks for your Gemini key privately, retains approval and private-network protection, and builds the current frontend. Do not disable Windows Application Control. After startup, open http://127.0.0.1:7860/assistant/ and press Ctrl+F5. Start a new run; old evidence is not rewritten. The free Gemini tier has quotas and models can return temporary errors. Cloud free-tier capacity is not guaranteed or unlimited.

## Cloud pilot

Use the complete project, not the patch alone. On a Docker-capable host, place the Compose file, Dockerfile, source directories, and Caddyfile together. Native Windows development remains supported. Docker Desktop can validate the stack on Windows; cloud containers use Linux. Provisioning a VM, a domain, and Docker is not performed by this patch.

Set these variables privately: GEMINI_API_KEY, TESTFLOW_API_KEY (a separate random application key), TESTFLOW_HOST (hostname without https://), and PILOT_PASSWORD_HASH. Generate the additional gateway password hash interactively, without putting the password in command history:

```powershell
docker run --rm -it caddy:2-alpine caddy hash-password
```

Set PILOT_PASSWORD_HASH to that result. The gateway username is `pilot`. Do not commit secrets. Configure DNS to the cloud VM and expose only HTTP/HTTPS; do not expose application port 7860, database files, or Docker's socket.

```powershell
docker compose -f compose.production.yml config --quiet
docker compose -f compose.production.yml up -d --build
docker compose -f compose.production.yml ps
```

Caddy obtains certificates when the hostname resolves correctly and ports 80/443 are reachable. Application API authentication remains required. Retain the application's sign-in/workspace controls; the extra gateway gate only limits pilot access. The Dockerfile health check verifies /health. Real deployment and certificate issuance must be validated on your host.

Use one application instance: SQLite and in-memory approvals are not a distributed architecture. Do not add replicas merely because Compose can scale. The service limit is three GiB plus a small gateway; build-time memory is separate. A bigger cloud VM may be needed for image builds. Oracle Always Free capacity, eligibility, architecture, idle reclamation, and region availability vary. Gemini free quotas also vary. Neither is unlimited or guaranteed available. ARM deployment and image building have not been validated here.

## Release checklist

Before inviting pilot users:

1. Run backend regression tests and the frontend production build.
2. Retest Example Domain, YouTube search, Wikipedia reading, and Amazon comparison with live Gemini. Confirm observations against screenshots and keep blocked outcomes.
3. Reject an approval and verify the action does not execute. Cancel a running task and confirm it stops.
4. Verify signed-out access, workspace isolation, credential redaction, and remote-device revocation in the deployed environment.
5. Verify HTTPS, persistent data after restart, health checks, and log rotation. Take a consistent database/evidence backup while the app is stopped; restore it into an isolated instance and verify it opens.
6. Record latency, completion rate, transient errors, blocked sites, memory peaks, and cost. Set actual pilot service targets from measurements rather than inventing them.
7. Restrict pilot users and authorized sites until this checklist is demonstrated. Do not advertise reliable purchases, messaging, or destructive workflows.

Outstanding production work includes a deployed access audit, real browser compatibility matrix, load and soak tests, dependency/container scanning, retention/deletion policies, restore exercises, provider budget enforcement, and distributed execution design before scaling. Those items are not claimed complete by the regression suite.
