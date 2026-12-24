"""Capability security and actual offline Chromium comparisons, no paid provider."""
import hashlib
from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, update

from app.api.companion import DeviceRow, PairingRow, _attempts
from app.api.twin import TwinRow
from app.config import Settings
from app.main import create_app
from app.llm.fake import FakeLLM
from tests.fakes import FakeBrowser, FakeRuntime


@pytest.fixture
def client(tmp_path):
    _attempts.clear()
    settings = Settings(_env_file=None, data_dir=tmp_path,
        database_url=f"sqlite+aiosqlite:///{tmp_path / 'product.db'}", api_key="product-test-key")
    app = create_app(settings=settings, llm=FakeLLM([]), runtime=FakeRuntime(FakeBrowser()))
    with TestClient(app) as c:
        yield c


ADMIN = {"X-API-Key": "product-test-key"}


def paired(client):
    code = client.post("/api/pocket/pair", headers=ADMIN).json()["code"]
    response = client.post("/api/pocket/claim", json={"code": code, "name": "QA phone"})
    assert response.status_code == 200, response.text
    data = response.json()
    return {"Authorization": "Bearer " + data["token"]}, data, code


def test_pairing_requires_desktop_auth_and_device_auth(client):
    assert client.post("/api/pocket/pair").status_code == 401
    assert client.get("/api/pocket/devices").status_code == 401
    assert client.get("/api/pocket/remote/runs").status_code == 401
    assert client.get("/api/pocket/remote/runs", headers=ADMIN).status_code == 401


def test_pairing_single_use_and_revocation(client):
    headers, data, code = paired(client)
    assert client.post("/api/pocket/claim", json={"code": code}).status_code == 401
    assert client.get("/api/pocket/remote/runs", headers=headers).status_code == 200
    devices = client.get("/api/pocket/devices", headers=ADMIN).json()
    assert devices[0]["name"] == "QA phone" and devices[0]["active"]
    assert "token" not in str(devices)
    assert client.delete(f"/api/pocket/devices/{data['device_id']}", headers=ADMIN).status_code == 200
    assert client.get("/api/pocket/remote/runs", headers=headers).status_code == 401


def test_capability_cannot_access_account_or_general_api(client):
    headers, _, _ = paired(client)
    assert client.get("/api/runs", headers=headers).status_code == 401
    assert client.get("/api/pocket/devices", headers=headers).status_code == 401
    assert client.post("/api/twin/compare", headers=headers, json={}).status_code == 401
    assert client.get("/api/auth/me", headers=headers).status_code == 401


def test_expired_code_and_device_are_rejected_and_tokens_are_hashed(client):
    headers, data, _ = paired(client)
    async def expire():
        async with client.app.state.sessions() as db:
            row = await db.get(DeviceRow, data["device_id"])
            assert row.token_hash == hashlib.sha256(data["token"].encode()).hexdigest()
            assert row.token_hash != data["token"]
            row.expires_at = datetime.now(UTC) - timedelta(seconds=1)
            await db.commit()
    client.portal.call(expire)
    assert client.get("/api/pocket/remote/runs", headers=headers).status_code == 401
    code = client.post("/api/pocket/pair", headers=ADMIN).json()["code"]
    async def expire_code():
        async with client.app.state.sessions() as db:
            await db.execute(update(PairingRow).values(expires_at=datetime.now(UTC) - timedelta(seconds=1)))
            await db.commit()
    client.portal.call(expire_code)
    assert client.post("/api/pocket/claim", json={"code": code}).status_code == 401


def test_pairing_brute_force_is_rate_limited(client):
    for _ in range(5):
        assert client.post("/api/pocket/claim", json={"code": "AAAAAAAAAA"}).status_code == 401
    assert client.post("/api/pocket/claim", json={"code": "AAAAAAAAAA"}).status_code == 429


def test_workspace_scoping_blocks_other_workspace_devices(client):
    headers, data, _ = paired(client)
    async def move():
        async with client.app.state.sessions() as db:
            row = await db.get(DeviceRow, data["device_id"])
            row.workspace_id = "other-workspace"
            await db.commit()
    client.portal.call(move)
    assert client.get("/api/pocket/devices", headers=ADMIN).json() == []
    assert client.delete(f"/api/pocket/devices/{data['device_id']}", headers=ADMIN).status_code == 404
    assert client.get("/api/pocket/remote/runs", headers=headers).status_code == 401



def test_companion_does_not_accept_credentials(client):
    headers, _, _ = paired(client)
    response = client.post("/api/pocket/remote/runs", headers=headers,
        json={"url": "https://example.com", "goal": "Verify page title is visible", "credentials": {"password": "not-for-phone"}})
    assert response.status_code == 422


def experiment():
    return {"baseline_html": '<h1>Join</h1><input id="email"><button id="continue">Continue</button>',
        "candidate_html": '<h1>Join</h1><input id="email"><button id="start">Start</button>',
        "journey": [{"action": "fill", "selector": "#email", "value": "qa@example.com"},
                    {"action": "visible", "selector": "#continue"}, {"action": "text", "selector": "h1", "value": "Join"}]}


def test_twin_requires_auth_and_validates_bounds(client):
    assert client.post("/api/twin/compare", json=experiment()).status_code == 401
    assert client.post("/api/twin/compare", headers=ADMIN, json={**experiment(), "width": 10000}).status_code == 422
    assert client.post("/api/twin/compare", headers=ADMIN, json={**experiment(), "journey": []}).status_code == 422
    assert client.post("/api/twin/generate", headers=ADMIN,
        json={"baseline_html": "<h1>Hello</h1>", "instruction": "Make the UI better"}).status_code == 503


@pytest.mark.integration
def test_twin_real_browser_detects_regression_and_persists(client):
    response = client.post("/api/twin/compare", headers=ADMIN, json=experiment())
    assert response.status_code == 200, response.text
    report = response.json()
    assert report["baseline"]["passed"] is True
    assert report["candidate"]["passed"] is False
    assert report["candidate"]["steps"][2]["passed"] is None
    assert report["transitions"] == [{"index": 1, "kind": "regression"}]
    assert report["baseline"]["initial_screenshot"].startswith("iVBOR")
    assert client.get(f"/api/twin/{report['id']}", headers=ADMIN).json() == report
    async def move():
        async with client.app.state.sessions() as db:
            row = await db.get(TwinRow, report["id"])
            row.workspace_id = "someone-else"
            await db.commit()
    client.portal.call(move)
    assert client.get(f"/api/twin/{report['id']}", headers=ADMIN).status_code == 404


@pytest.mark.integration
def test_twin_scripts_disabled_and_external_resources_blocked(client):
    html = '<h1>Safe</h1><img src="https://example.invalid/image.png"><script>document.querySelector("h1").textContent="Executed"</script>'
    payload = {"baseline_html": html, "candidate_html": html,
        "journey": [{"action": "text", "selector": "h1", "value": "Safe"}]}
    response = client.post("/api/twin/compare", headers=ADMIN, json=payload)
    assert response.status_code == 200, response.text
    assert response.json()["baseline"]["passed"] is True
    assert response.json()["baseline"]["blocked_requests"] > 0
    assert response.json()["candidate"]["passed"] is True


@pytest.mark.integration
def test_twin_improvement_and_invalid_selector_recovery(client):
    payload = experiment()
    payload["baseline_html"], payload["candidate_html"] = payload["candidate_html"], payload["baseline_html"]
    response = client.post("/api/twin/compare", headers=ADMIN, json=payload)
    assert response.status_code == 200
    assert response.json()["transitions"] == [{"index": 1, "kind": "improvement"}]
    payload["journey"] = [{"action": "visible", "selector": "[invalid"}]
    response = client.post("/api/twin/compare", headers=ADMIN, json=payload)
    assert response.status_code == 200
    assert response.json()["baseline"]["passed"] is False


def test_account_paired_phone_can_review_without_account_cookies(tmp_path):
    from tests.test_contract_compiler_api import client_for, register, GOAL
    with client_for(tmp_path) as c:
        register(c)
        code = c.post('/api/pocket/pair').json()['code']
        claimed = c.post('/api/pocket/claim', json={'code': code}).json()
        c.cookies.clear()
        c.headers.clear()
        headers = {'Authorization': 'Bearer ' + claimed['token']}
        response = c.post('/api/pocket/remote/contract-draft', headers=headers,
            json={'url': 'https://shop.example/checkout', 'goal': GOAL})
        assert response.status_code == 200, response.text
        draft = response.json()
        assert draft['status'] == 'draft'
        assert c.app.state.llm.prompts == []
        confirmed = c.post(f"/api/pocket/remote/contract-drafts/{draft['draft_id']}/confirm", headers=headers)
        assert confirmed.status_code == 200, confirmed.text
        assert confirmed.json()['status'] == 'confirmed'
        assert c.get('/api/runs', headers=headers).status_code == 401
