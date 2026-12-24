"""Diagnostics must stay truthful and never expose deployment secrets."""
import json

from fastapi.testclient import TestClient

from app.config import Settings
from app.llm.fake import FakeLLM
from app.main import create_app
from app.system_status import runtime_status
from tests.fakes import FakeBrowser, FakeRuntime

READY = {"ready": True, "browser_ready": True, "dispatcher_enabled": True, "dispatcher_healthy": True, "reason": None}


def test_configured_key_is_not_claimed_to_be_verified():
    settings = Settings(_env_file=None, gemini_api_key="private-test-provider-key", api_key="private-test-api-key")
    result = runtime_status(settings, READY)
    assert result["provider_configured"] is True
    assert result["provider_verified"] is False
    assert "private-test-provider-key" not in json.dumps(result)
    assert "private-test-api-key" not in json.dumps(result)
    assert result["mode"] == "live"


def test_missing_provider_configuration_has_actionable_warning():
    result = runtime_status(Settings(_env_file=None), READY)
    assert result["provider_configured"] is False
    assert any("API key" in warning for warning in result["warnings"])


def test_replay_is_labelled_and_does_not_require_provider_key():
    settings = Settings(_env_file=None, demo_mode=True, llm_cassette_path="private/replay.json", llm_cassette_mode="replay")
    result = runtime_status(settings, READY)
    assert result["mode"] == "replay"
    assert not any("API key" in warning for warning in result["warnings"])
    assert "private/replay.json" not in json.dumps(result)


def test_disabled_dispatcher_and_browser_explain_setup():
    readiness = {**READY, "ready": False, "browser_ready": False}
    result = runtime_status(Settings(_env_file=None), readiness)
    assert any("Chromium" in warning for warning in result["warnings"])
    assert any("QUEUED_V1_DISPATCH_ENABLED" in warning for warning in result["warnings"])


def test_openai_configuration_uses_selected_provider():
    result = runtime_status(Settings(_env_file=None, llm_provider="openai", gemini_api_key="unused", openai_api_key=""), READY)
    assert result["provider"] == "openai"
    assert result["provider_configured"] is False


def test_system_status_requires_authentication(tmp_path):
    settings = Settings(_env_file=None, data_dir=tmp_path, database_url=f"sqlite+aiosqlite:///{tmp_path / 'status.db'}", api_key="status-test-key")
    app = create_app(settings=settings, llm=FakeLLM([]), runtime=FakeRuntime(FakeBrowser()))
    with TestClient(app) as client:
        assert client.get("/api/system/status").status_code == 401
        response = client.get("/api/system/status", headers={"X-API-Key": "status-test-key"})
        assert response.status_code == 200
        assert response.json()["limits"]["concurrent_runs"] == 1
        assert response.json()["execution"]["browser_ready"] is True
        assert "status-test-key" not in response.text
