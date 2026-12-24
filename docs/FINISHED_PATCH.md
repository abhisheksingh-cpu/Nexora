# Nexora hardening release

## Install on your existing Windows project

1. Stop the old Nexora terminal with Ctrl+C.
2. Back up your project and configured database locally. Keep your .env files, .venv, database and browser sessions private.
3. Extract Nexora-finished-patch.zip into the existing Nexora project root, overwriting source files. The archive excludes dependencies, compiled output, databases and credentials.
4. Run in PowerShell:

```powershell
$project = "$HOME\Downloads\Nexora-source\Nexora"
Expand-Archive "$HOME\Downloads\Nexora-finished-patch.zip" -DestinationPath $project -Force
cd $project
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\run-nexora-windows.ps1 -Rebuild
```

The launcher builds the frontend, uses installed Edge and asks for your Gemini key privately. It does not disable Windows Application Control. After startup open http://127.0.0.1:7860/assistant/ and press Ctrl+F5. Rebuilding and restarting are mandatory: an old running backend continues serving old Python code.

## Improvements

- Repeated scrolling has bounded replanning rather than immediately stopping. Relative pixel scroll directions are recognized correctly. Observations include current viewport text and a bounded document introduction; deterministic verification retains full-page text.
- Compact conversation timeline, approvals, evidence, fixed composer, scrollable sidebar and adjustable width. Narrowing the window no longer overwrites the preferred width.
- New session clears the form without deleting previous run recordings.
- Temporary event-stream 503 errors retry. Screenshot recovery clears stale error messages. Missing history is unavailable rather than queued.
- PocketQA device names wrap safely. Switching remote sessions clears old approvals and hides mismatched run controls.
- Twin detects edits made during comparisons. Pull-request and session lists ignore outdated responses. Schedule refresh updates the linked execution and periodically refreshes.
- Recurring schedules require an owned non-demo workspace. Dispatcher supplies an execution-capable workspace actor; schedules without an eligible member are disabled.
- Action-only Playwright exports explicitly skip instead of falsely passing without assertions.
- Settings search focus, default-reviewer draft, sign-out recovery, application registration and folder filtering are improved.

## Checks performed

- Backend non-integration suite: 811 passed, 7 skipped. Additional latest critical regression selection: 62 passed, including three schedule guard tests.
- Real browser integration suite: 28 passed.
- Frontend unit checks and TypeScript checking passed. Production static build completed.
- Windowed layout audit: 68 route/viewport combinations, no horizontal-overflow failures or JavaScript errors. Sizes: 1366x650, 1280x500, 1024x640, 390x740.
- Local browser checks passed for approvals, confirmation, retry, cancellation, history, evidence downloads, sidebar controls, PocketQA, Twin stale results, folder filters and request ordering. Some error/race checks used controlled API responses, not live providers.
- An owned recurring schedule dispatched its saved test and advanced the next UTC date. Completion of that scheduled suite was not established.

## Limitations — not production certification

Native Windows/Edge, live Gemini and provisioned cloud runtime were not available here. Google OAuth is not configured. Some integrations are explicitly setup links, not implemented authorizations. Settings preferences do not automatically implement every CI integration described by their labels. Arbitrary websites can block automation or return CAPTCHAs. AI observations are not independently verified QA passes.

Hosted evidence verification could not reach sandbox localhost; local Playwright was used. The release is a tested project/pilot baseline, not a guarantee of zero defects. Use authorized test accounts and staging sites. Keep approval and private-network protection enabled.

Cloud deployment instructions are in PRODUCTION_PILOT.md and compose.production.yml. Provisioning Oracle resources, DNS and TLS requires your account and host; free-tier quotas/capacity are not unlimited or guaranteed.

## First acceptance checks

1. URL: https://example.com/ — Goal: Verify that the page title contains "Example Domain". Use QA testing, review and confirm the contract. Expected: passed.
2. Same URL — Goal: Verify that the page title contains "Definitely Not The Title". Expected: failed, with recorded mismatch.
3. Browser Assistant, URL: https://www.python.org/ — Goal: Report the page title and three visible news headlines. Do not sign in or download anything. Expected: evidence-backed AI observation, not a QA pass.
4. Stop an active run, reopen it from Sessions, and confirm evidence remains available.
5. Resize the window without F11, scroll both panels and confirm the prompt and sidebar Settings are reachable.
