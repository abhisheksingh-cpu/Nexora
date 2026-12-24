"""Secret-free deployment diagnostics. Configuration is not an inference probe."""
from pathlib import Path

from app.config import Settings


def runtime_status(settings: Settings, readiness: dict) -> dict:
    replay = bool(settings.llm_cassette_path) and settings.llm_cassette_mode == "replay"
    configured = bool(settings.gemini_api_key if settings.llm_provider == "gemini" else settings.openai_api_key)
    model = settings.gemini_model if settings.llm_provider == "gemini" else settings.openai_model
    mode = "replay" if replay else "demo" if settings.demo_mode else "live"
    warnings = []
    if not configured and not replay:
        warnings.append("Set the provider API key on the server before running AI-assisted tests.")
    if not readiness["browser_ready"]:
        warnings.append("The browser runtime is not ready. Install Playwright Chromium and restart the server.")
    if not readiness["ready"]:
        warnings.append("Reviewed test execution needs a healthy queued dispatcher. Set QUEUED_V1_DISPATCH_ENABLED=true and check the worker.")
    if settings.allow_private_urls and not settings.demo_mode:
        warnings.append("Private-network targets are enabled. Only expose this server to trusted users.")
    memory_mb = None
    try:
        # VmRSS measures this API process, not Chromium, other workers, or container limits.
        for line in Path("/proc/self/status").read_text().splitlines():
            if line.startswith("VmRSS:"):
                memory_mb = round(int(line.split()[1]) / 1024, 1)
                break
    except (OSError, ValueError, IndexError):
        pass
    return {
        "mode": mode,
        "provider": settings.llm_provider,
        "model": model,
        "provider_configured": configured,
        "provider_verified": False,
        "execution": readiness,
        "limits": {
            "concurrent_runs": settings.max_concurrent_runs,
            "run_timeout_seconds": settings.run_timeout_seconds,
            "default_max_steps": settings.max_steps_default,
            "approval_required": settings.require_approval,
        },
        "api_process_memory_mb": memory_mb,
        "warnings": warnings,
    }
