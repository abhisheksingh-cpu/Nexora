import json
from tests.test_api import api


def test_destination_api_requires_authentication(tmp_path):
    with api(tmp_path, [], headers={}) as client:
        response = client.post('/api/assistant/destination', json={'goal': 'Open Wikipedia and find cats'})
    assert response.status_code == 401


def test_destination_api_rejects_private_ip(tmp_path):
    with api(tmp_path, []) as client:
        response = client.post('/api/assistant/destination', json={'goal': 'Open http://127.0.0.1 and inspect the page'})
    assert response.status_code == 422


def test_destination_api_rejects_embedded_secrets(tmp_path):
    with api(tmp_path, []) as client:
        response = client.post('/api/assistant/destination', json={'goal': 'Open https://user:password@example.com and inspect the page'})
    assert response.status_code == 502
    assert 'password' not in response.text


def test_destination_api_preserves_ambiguity(tmp_path):
    answer = json.dumps({'status': 'needs_clarification', 'url': None, 'explanation': 'Which application should I open?'})
    with api(tmp_path, [answer]) as client:
        response = client.post('/api/assistant/destination', json={'goal': 'Check my company application'})
    assert response.status_code == 200
    assert response.json()['status'] == 'needs_clarification'


def test_destination_request_validation(tmp_path):
    with api(tmp_path, []) as client:
        assert client.post('/api/assistant/destination', json={'goal': 10}).status_code == 422
        assert client.post('/api/assistant/destination', json={'goal': 'short'}).status_code == 422
