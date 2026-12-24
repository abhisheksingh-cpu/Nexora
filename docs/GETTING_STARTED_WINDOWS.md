# Nexora: Windows quick start

This is a tested development build and a private cloud-pilot candidate, not a guarantee of error-free automation on every website.

## Install and launch

1. Install Python 3.12 (include the Python launcher), Node.js LTS, and Microsoft Edge.
2. Extract the source ZIP to a new folder. Do not overwrite your credentials or database with someone else's files.
3. Open PowerShell in the extracted Nexora folder and run:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\run-nexora-windows.ps1 -Rebuild
```

The launcher installs dependencies, builds the frontend, prompts for a Gemini key if needed, and starts the local server. Initial setup requires internet access. It keeps the entered key in process memory, not a new credentials file. Existing environment configuration may still be loaded by the application. Do not share .env files.

4. After the server announces startup, open http://127.0.0.1:7860/assistant/ . Keep PowerShell open. Ctrl+C stops the server. Restart with the same command; omit -Rebuild when the frontend is unchanged.
5. For existing installations, stop the old backend before launching this version. Copy only your own required configuration, not old application code.

## First task

Website: https://example.com/

Goal: Read the page title and first heading. Report their exact text. Do not follow links.

Then try a public shopping comparison: explicitly request three numbered products, price, rating, connection type and a recommendation. Approve required interactions in the conversation. Stop on CAPTCHA; never expect bypasses.

## What is included

- Compact conversation panel, pinned composer and recorded browser evidence.
- Gemini-driven browsing with explicit interaction approvals, cancellation and bounded execution.
- Deterministic QA contracts separate from unverified AI reports.
- A conservative report-format safeguard: incomplete counted comparisons receive up to two additional planning attempts, within the existing step budget. Exhaustion remains incomplete, never a QA pass.
- Native Edge compatibility, run history, evidence exports, PocketQA and existing Twin functionality.
- Docker/Caddy private cloud-pilot configuration. See PRODUCTION_PILOT.md.

## What remains your responsibility

Provide a working Gemini key and available model/quota. Free tiers have limits and may change. No guarantee of free Oracle capacity or unlimited memory exists. Use a public DNS name and a provisioned cloud server for deployment. The supplied cloud configuration has not been deployed or load-tested in this session.

The completion safeguard checks report structure, not whether prices or recommendations are true. Review evidence. Live Amazon/Gemini acceptance, native Windows launcher execution, cloud certificates, backup restoration, and production security/load testing remain release checks. Never expose the local development server directly to the internet.
