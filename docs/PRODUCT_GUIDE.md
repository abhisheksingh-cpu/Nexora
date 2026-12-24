# Nexora: QA coworker + Twin + PocketQA

## What is shipped

The existing independently designed three-panel desktop workspace remains the core: propose a goal, review a deterministic verification contract, explicitly confirm, queue a bounded browser run, inspect observations and screenshots, and download evidence. The backend already supports workspace accounts, suites, schedules, SSE reconnects, locator recovery, action approval, and scoped durable execution.

Two additional product surfaces are implemented:

- **Nexora Twin** (`/twin/`): compare an original standalone HTML prototype and a proposed redesign using the same explicit journey. Real Chromium executes visibility, text, click and fill steps. The report contains initial/final screenshots, pass/fail/untested steps, regressions/improvements, content fingerprints and a downloadable JSON report. Experiments persist in the database, scoped to the originating workspace.
- **PocketQA** (`/pocket/` on computer, `/remote/` on phone): create a two-minute single-use code, pair a device, start browser tests, poll progress and screenshots, approve/reject gated actions, stop active runs, and revoke device access. The token expires after 12 hours and is limited to companion endpoints. It is not your account/API key and cannot access arbitrary shell commands or account settings.

Nexora's browser execution, verification, evidence, and companion workflows are implemented in this repository. The project does not claim affiliation with another software vendor.

## Run locally

Requirements: Linux/macOS, Python 3.12+ and Node 20+. Chromium needs system libraries; on a clean Ubuntu host run `python -m playwright install --with-deps chromium` after installing requirements. On Windows, use WSL2 or Docker.

```sh
make demo
# Browse http://localhost:7860
```

The script installs dependencies, builds a static frontend, and starts one FastAPI process. SQLite and local evidence require no managed database. The practice shop runs in a real browser with a deterministic scripted driver; **it is not live AI inference**. Legacy practice runs can end inconclusive because they have no human-confirmed verification contract, even when the browser reaches the confirmation page. That distinction is intentional, not a passing certification. This avoids stale recorded prompt hashes and needs no Gemini key. Twin's offline comparison works in demo mode; AI prototype generation does not.

For subsequent development you can run `make build`, then launch uvicorn with the same environment; the convenience script installs/builds each time for reproducibility. Keep one browser run concurrent on machines around 4 GB RAM. Twin permits only one additional prototype comparison at a time; memory is still finite.

### Live Gemini mode

```sh
export GEMINI_API_KEY='your-private-key'
export API_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
bash scripts/run-local.sh live
```

Use account sign-in over HTTPS for reviewed runs and phone pairing. The separate API key remains available for supported local API/CI operations; it does not replace an account for contract confirmation. Contract drafting is deterministic and does not call Gemini; browser action planning and candidate generation use the configured provider. The Gemini key stays server-side. Choose a model available to your AI Studio project. Free-tier availability, region access, quotas and data-use terms may change. Never paste real customer data or credentials into model prompts. A configured key does not mean a successful model call; the runtime panel deliberately does not claim provider verification.

Optional Docker:

```sh
docker build -t nexora .
docker run --rm -p 127.0.0.1:7860:7860 -v nexora-data:/data nexora
# Live: copy .env.example to .env and fill it privately
docker compose -f compose.live.yml up --build -d
```

The Docker recipe is supplied but was not executed in the current sandbox, which has no Docker daemon. Local production static export and Chromium execution were tested instead.

## Three-minute interview demo

1. Open the desktop workspace and inspect the runtime panel's explicit scripted/replay status.
2. Open Twin and click **Compare prototypes**. The included example renames `#continue`; the original journey passes and the candidate fails. Inspect screenshots and download the JSON evidence.
3. Copy Original HTML to Proposed HTML, compare again, and show the corrected candidate passes. Change the viewport to phone width to show a bounded responsive experiment.
4. Open PocketQA, create a pairing code, and open the same server's `/remote/` in another browser or phone. Pair and start the practice checkout test; show screenshot updates, then revoke the device from the computer.
5. With a Gemini key, use the desktop flow on a website you own: review requirements before starting, inspect the actual result, and export the report. Do not demonstrate on a real payment site.

### Phone networking

A phone's `localhost` refers to the phone, not your computer. For a trusted local demonstration run with `HOST=0.0.0.0` and open `http://YOUR_COMPUTER_LAN_IP:7860` on both devices. This temporary demo is unauthenticated and **must not be exposed publicly**. For remote use deploy live mode behind HTTPS and account authentication, keep backend port private, and open the same HTTPS origin on both devices. Do not share codes or screenshots with untrusted people.

Phone tokens are stored in sessionStorage for the current browser tab, never in URLs. Refresh keeps that tab's pairing. Closing the tab can lose it; pair again. **Forget this phone** removes the local token, while **Revoke** invalidates the server-side capability. The single-process pairing attempt limiter is suitable for this deployment, not distributed internet-scale brute-force protection. Add a shared limiter before horizontal scaling.

## Twin boundaries (important)

- The shipped Twin is an **offline static UI prototype lab**, not an arbitrary live-site clone or deployed redesign.
- Both prototypes have JavaScript, service workers and all browser network requests disabled. API behavior, authentication, real payments and application state machines are outside this prototype test.
- Candidate generation can use Gemini or OpenAI, then requires user review. Without a key, paste candidate HTML directly.
- Steps after the first failure are marked untested; they are not counted as fresh regressions or improvements.
- A click completing only proves the control was clicked. Add explicit subsequent text/visibility checks for the expected outcome.
- Initial/final screenshots are provided for Twin. Continuous run recordings are part of core QA; Twin does not claim a full video recording.
- Model generation was not live-tested without a configured key. A physical phone/network path was not tested by mobile browser emulation.

## Engineering decisions worth discussing

- **Control plane vs execution:** FastAPI authenticates and scopes commands; server-run jobs own Playwright. Closing the dashboard does not stop an accepted job while the server process stays alive.
- **Outcome honesty:** observed browser evidence and deterministic checks, not fluent model narration, drive verification. Unsupported checks remain visible.
- **Capability security:** two-minute code; atomic consume; only token hashes in DB; explicit limited endpoints; workspace filtering; originating membership rechecked; revocation/expiry every request. A phone never inherits a broad administrator secret.
- **Replay vs inference:** the deterministic practice driver is visibly a rehearsal. Live models use bounded calls, retries and quotas. One is not presented as proof of the other.
- **Resource bounds:** one normal browser job, one Twin experiment, 50 KB per HTML input, eight journey steps, global prototype timeout. These reduce risk but cannot promise no OOM.
- **Isolation:** Twin HTML is never served as executable app-origin content. Users see PNG evidence, not an unsafe iframe with account cookies.
- **Trade-off:** SQLite + a single worker is easy and free. Distributed leases, shared Redis limits, PostgreSQL, container-per-run isolation, retention and stronger network policies become priorities at production scale.

## Free deployment roadmap

1. **Local-first baseline:** laptop/college Linux machine + SQLite + Chromium. This is the most reliable no-cloud-billing path.
2. **Oracle Cloud if available:** check your region's current Always Free eligibility and Ampere A1 capacity. Oracle has advertised allocations up to 4 OCPUs/24 GB across eligible A1 instances, but capacity, quotas, signup/verification and reclamation rules apply. It is not unlimited RAM and an instance is not guaranteed. Avoid paid shapes/upgrades; inspect billing and budgets before provisioning.
3. **Deploy:** Ubuntu VM, free Docker Engine/Compose, persistent volume for `/data`, a free Caddy HTTPS reverse proxy and firewall rules exposing only SSH/HTTPS. A domain may cost money; use a free hostname you control if available. Keep the application HTTP port loopback-bound.
4. **Storage/operations:** back up the SQLite volume, rotate logs, enforce artifact retention, monitor RSS/disk, keep single concurrency initially. Do not attach production credentials to a public demo.
5. **CI:** existing GitHub Actions workflows run tests/builds. Public-repository allowances and private minutes have limits; they are not unconditional free unlimited compute.
6. **Fallback:** run the interview demo locally if cloud capacity or Gemini quotas fail. Offline Twin and scripted practice remain usable.

## Validation commands

```sh
make install
make test
make build
# With the local replay server running:
make verify
```

`verify_product.py` uses mocked planning/queue responses only to test review and retry UX, with real Chromium and real runtime diagnostics. `verify_extensions.py` uses real pairing, run starts, screenshot retrieval, revocation and Twin comparisons, without mocking endpoints. It emulates phone dimensions, not a physical phone. Provider inference needs a separately configured key and authorized target.

## Remaining production roadmap

The implemented bounded project is ready to explain and demonstrate; it is not enterprise certification. Next: live Gemini end-to-end acceptance; physical-phone HTTPS acceptance; browser-per-job OS isolation; distributed pairing rate limits; artifact retention and backup restore checks; accessibility coverage; full JS-enabled Twin only inside a dedicated untrusted-origin execution environment with authenticated fixture APIs; and optional generated pull requests after human-reviewed patches. These are intentionally not mislabeled as shipped.
