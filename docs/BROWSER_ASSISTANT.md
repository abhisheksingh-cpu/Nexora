# Browser Assistant

Nexora now has two separate modes: contract-backed QA and a general Browser Assistant at `/assistant/`. Assistant observations never count as verified QA passes. The assistant uses the existing Gemini planner and Playwright browser execution engine, with screenshots, a streamed timeline, cancellation, and persistent run records.

## Windows installation

Stop your existing server with Ctrl+C. Back up your configured database before updating. Extract the patch into your existing Nexora directory, preserving directory structure.

```powershell
$project = "$HOME\Downloads\Nexora-source\Nexora"
Expand-Archive -LiteralPath "$HOME\Downloads\Nexora-browser-assistant.zip" -DestinationPath $project -Force
cd "$project\frontend"
$env:NEXT_EXPORT = "1"
$env:NEXT_PUBLIC_API_URL = "same-origin"
npm.cmd run build
cd ..\backend
$env:DEMO_MODE = "false"
$env:LLM_PROVIDER = "gemini"
$env:GEMINI_MODEL = "gemini-3.5-flash-lite"
$env:LLM_CASSETTE_MODE = "auto"
$env:REQUIRE_APPROVAL = "true"
$env:ALLOW_PRIVATE_URLS = "false"
$env:MAX_CONCURRENT_RUNS = "1"
..\.venv\Scripts\python.exe -m uvicorn app.main:create_app --factory --host 127.0.0.1 --port 7860
```

Keep your existing Gemini key configured locally. Never commit it. No additional dependencies are introduced by this patch. On startup, SQLite receives the new run-kind column automatically. Open `http://127.0.0.1:7860/assistant/` and sign in as usual.

## First tasks

1. Website: `https://example.com/`. Goal: `Open this page and report its title and first heading.`
2. Website: `https://www.youtube.com/`. Goal: `Search for Playwright tutorials and report the first three visible video titles.`
3. Website: `https://www.amazon.in/`. Goal: `Search for wireless keyboards and report three visible product titles and displayed prices. Do not purchase anything.`

An explicit public website works beyond these examples. If Website is blank, an unambiguous YouTube or Amazon mention supplies the starting URL. Unknown or ambiguous sites require an explicit URL.

Each click, typing action, and key press needs approval, even when apparently harmless. Navigation, scrolling, and hovering can proceed without that approval. Approve only actions you understand. Credential requests accept authorized accounts through the existing credential flow. Do not provide human-owned credentials for unrelated testing.

The paired PocketQA remote page also offers Browser Assistant mode. Its existing revocable device capability controls starting, approving, observing, and stopping sessions. A physical phone needs a securely reachable server; localhost on a phone is not your computer. Do not publicly expose an unauthenticated server.

## Honest boundaries

This is not a claim that the assistant can complete every task on every website. CAPTCHAs, anti-bot protections, cross-domain restrictions, authentication, dynamic layouts, Gemini quotas, and time or step limits can prevent completion. The assistant does not bypass site protection. Purchases, posts, messages, and deletion should never be undertaken without explicit authorization and action approval.

An inspection-finished label means the planner finished its inspection, not that the requested task was independently verified. Assistant runs remain inconclusive in the QA verdict system. Review the AI report, steps, and screenshots. Errors and cancellation remain errors and cancellation. Existing QA contract gating remains enabled separately.

The UI can reconnect after a page reload. This does not guarantee recovery of an active browser after a server restart. Existing recovery can dispatch eligible never-started queued work; interrupted active tasks should be inspected and restarted deliberately.

Gemini's free tier and Oracle Cloud's free resources are quota- and availability-limited, not unlimited or guaranteed free forever.

## Validation

Automated backend tests cover endpoint authorization, safe configuration, URL restrictions, mode persistence, neutral results, approval gates in both execution engines, and Pocket device revocation. Frontend tests and production compilation cover application compatibility. `scripts/verify_browser_assistant_ui.py` exercises real Chromium with mocked API/SSE responses for submission, approval, timeline, reload restoration, and narrow-screen layout.

Those checks are not proof of live Gemini execution on YouTube or Amazon. Complete those manual checks with your configured key. For interview demonstrations, record the goal, website, approved actions, screenshots, outcome, duration, and limitations. Show a successful task, a rejected approval, a blocked site, and a QA mismatch rather than presenting only ideal results.
