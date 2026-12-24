# Gemini browser coworker implementation

## Architecture

The existing FastAPI application owns authenticated workspace APIs, SQLite repositories,
a bounded execution manager, isolated Playwright contexts, and SSE event streams.
The agent engine observes DOM/visible evidence, requests structured Gemini actions,
executes through guarded browser operations, recovers with bounded healing, and
assesses requirements separately from action execution. The Next.js application
provides login, task composition, screenshots, timelines, history, approvals, and reports.

This change adds:

- `app/agent/intent.py`: validated goal-to-destination resolution. An explicit URL
  avoids a Gemini call. Named websites use Gemini; ambiguity requests clarification.
- `POST /api/assistant/destination`: authenticated, rate-limited resolution with
  public-network validation. Resolving a URL does not grant permission to browse it.
  The existing execution/network policy remains authoritative.
- Goal-only `POST /api/runs` requests. Existing explicit URL requests still work.
- The primary task composer resolves websites before compiling its existing
  evidence-based execution contract. No separate URL field is required.
- `app/coordinator.py`: parallel, bounded area assignments using existing task APIs.
  Each task has its own browser context. Findings with evidence receive a separate
  reproduction run; they are not automatically called confirmed.
- A live Docker Compose configuration that overrides the original image's replay-demo defaults.

## Local development

Python 3.11+ and Node.js 20+ are required.

```bash
cd backend
python -m venv .venv
# Activate .venv for your platform.
pip install -r requirements-week2.txt
playwright install --with-deps chromium
export GEMINI_API_KEY='your-private-key'
export GEMINI_MODEL='gemini-2.5-flash'
export API_KEY='a-separate-long-random-nexora-key'
export DEMO_MODE=false
export REQUIRE_APPROVAL=true
export QUEUED_V1_DISPATCH_ENABLED=true
export MAX_CONCURRENT_RUNS=2
uvicorn app.main:create_app --factory --host 127.0.0.1 --port 8000
```

Start the Next.js development server using the repository's frontend instructions.
Use HTTPS for account-based browser access: authentication cookies are deliberately
Secure. Do not remove cookie security to accommodate a public HTTP deployment.
A local CLI can use the separate backend API key.

## Live container deployment

```bash
export GEMINI_API_KEY='your-private-key'
export TESTFLOW_API_KEY='a-separate-long-random-nexora-key'
export PUBLIC_ORIGIN='https://your-domain.example'
docker compose -f compose.live.yml up --build -d
```

The service binds only to localhost. Place an HTTPS reverse proxy in front of port
7860, preserve streaming responses, disable SSE response buffering, and set generous
stream read timeouts. Keep `/data` persistent and backed up. Never publish keys in
source control or embed them in the frontend. Docker/hosting was not available for
an actual deployment during this implementation; the container configuration was
not live-tested.

The Gemini key is a backend secret. `TESTFLOW_API_KEY` is a different API credential
for administrative/legacy access: do not distribute it to users. Public users should
register/login and receive workspace-scoped sessions. Do not disable network guards.

## Parallel QA

```bash
cd backend
export TESTFLOW_API_KEY='same-value-as-backend-API_KEY'
python -m app.coordinator https://your-authorized-app.example \
  --area 'Search and result filtering' \
  --area 'Navigation and public detail pages' \
  --workers 2 --seconds 600
```

Use distinct areas to avoid duplicate work. The CLI does not share authenticated
browser cookies between runs. Protected reproduction can therefore be blocked;
it must not be counted as confirmation. Approvals/credential requests are stopped
and recorded as blocked instead of silently approved. Campaign JSON contains backend
run evidence; treat it as potentially private application data.

Start with one worker on Gemini's free tier. Increase only after measuring quotas,
latency, memory, and browser behavior. Match backend `MAX_CONCURRENT_RUNS` to the
campaign allowance. Two workers are a conservative choice for a 4-vCPU, 3.8-GiB host.
There is no guarantee of the reference product-equivalent speed or free unlimited Gemini usage.

## Validation performed

- Backend: 755 passed, 7 skipped, 2 warnings, including real Chromium fixture episodes,
  network enforcement, agent loop, recovery, approval, API auth, and new coordinator tests.
- New intent/coordinator/API/network tests: 26 passed.
- Frontend: `npx tsc --noEmit` passed; `npm run build` passed.
- Tests using fake model responses validate deterministic control logic, not Gemini's
  real reasoning accuracy. Browser fixture episodes are not unseen-site benchmarks.

## Acceptance and remaining work

Implemented in the source: goal-only composition, destination inference, dynamic
browser execution, bounded healing, independent outcome assessment, SSE evidence,
workspace isolation, backend Gemini secrets, and deployment packaging.

Not established by this delivery:

- Real Gemini end-to-end execution: no usable Gemini key was supplied.
- Unseen-site reliability or performance parity: no live benchmark was run.
- Public deployment: no hosting credentials or Docker engine were available.
- Dedicated model actions for tabs, native dialogs, and file downloads: the current
  browser action schema does not provide the complete requested capability set.
- Fully automated proof that a reproduction is the same bug: the coordinator retains
  `needs_evidence_review`, deliberately avoiding false confirmation.
- An exhaustive security audit or guarantee of production readiness. Approval uses
  risk classification and must be adversarially tested before broad public exposure.
- Autonomous assignment discovery/rebalancing in the web UI: the campaign CLI takes
  explicit user-selected areas; it is not a complete multi-agent manager.

Consequently this is a tested extension of the existing autonomous application,
not a claim that every requested production acceptance criterion is complete.
