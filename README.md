# Nexora

**Autonomous browser QA for real web applications.**

Nexora is an independent browser quality-assurance workspace built around Playwright, deterministic verification contracts, evidence-backed verdicts, and optional Gemini-assisted planning.

## Capabilities

- FastAPI backend and Next.js / React workspace.
- Playwright browser execution with guarded actions and navigation recovery.
- Verification contracts, explicit PASS / FAIL / INCONCLUSIVE verdicts, and run evidence.
- Test-case authoring, exploration, analytics, schedules, and run history.
- Pocket companion workflows and offline Twin Lab comparisons.
- Optional Gemini integration, plus scripted practice mode when a provider is unavailable.
- Browser extension, demo fixtures, and automated backend/frontend checks.

## Execution boundaries

- Practice mode is scripted; it is not live AI inference.
- Contract drafting is deterministic.
- Browser action planning and optional prototype generation may use the configured provider.
- Twin Lab compares offline static prototypes; it does not perform live production-site comparisons.
- Provider availability, quotas, and model support can affect AI-assisted operations.
- Verdicts are based on verification evidence, not an LLM deciding whether a run passed.

## Technology

- **Backend:** Python, FastAPI, Playwright, SQLAlchemy
- **Frontend:** Next.js, React, TypeScript
- **LLM provider:** Gemini (optional)
- **Persistence:** SQLite for local development; configure a supported PostgreSQL database for hosted deployments.

## Local development

### Windows PowerShell

Install Python 3.12, Node.js LTS, and Microsoft Edge. From the repository root:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\run-nexora-windows.ps1 -Rebuild
```

When startup completes, open `http://127.0.0.1:7860/assistant/`. Keep the PowerShell window open; press Ctrl+C to stop the server. Run the same command without `-Rebuild` when the frontend has not changed.

The launcher installs backend and frontend dependencies, builds the frontend, and prompts for a Gemini key if one is not already configured. The key is kept in process memory by the launcher.

For the full setup and first-run guide, see [Windows quick start](docs/GETTING_STARTED_WINDOWS.md).

Environment variable names and safe placeholders are documented in `backend/.env.example`. Never commit real API keys, database credentials, session cookies, or production secrets.

## Project status

This repository is a clean-history Nexora source snapshot. Run the test suites and configure deployment secrets before using it against real applications.

## License and third-party components

Original Nexora project material is licensed under the MIT License; see [`LICENSE`](LICENSE). Third-party dependencies, fonts, and other bundled components remain under their respective licences and notices. The MIT License does not grant rights to third-party material. See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md); a complete dependency licence report and file-by-file provenance review remain outstanding.
