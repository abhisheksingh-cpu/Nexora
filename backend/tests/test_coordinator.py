import asyncio
import httpx
import pytest
from app.coordinator import Coordinator


@pytest.mark.asyncio
async def test_parallel_tasks_keep_results_separate(tmp_path):
    started = []
    active = 0
    peak = 0

    async def handle(request):
        nonlocal active, peak
        if request.method == 'POST' and request.url.path == '/api/runs':
            rid = str(len(started))
            started.append(rid)
            return httpx.Response(202, json={'run_id': rid})
        active += 1
        peak = max(peak, active)
        await asyncio.sleep(.02)
        active -= 1
        return httpx.Response(200, json={'id': request.url.path.split('/')[-1], 'status': 'passed', 'bug': None})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handle), base_url='http://backend') as client:
        coordinator = Coordinator(client, workers=2, output=tmp_path)
        results = await coordinator.run('https://example.com', ['Search', 'Navigation'])
    assert len(results) == 2
    assert peak == 2
    assert {r['run_id'] for r in results} == {'0', '1'}
    assert (tmp_path / 'campaign.json').exists()


@pytest.mark.asyncio
async def test_sensitive_action_is_not_approved(tmp_path):
    paths = []
    async def handle(request):
        paths.append(request.url.path)
        if request.url.path.endswith('/cancel'):
            return httpx.Response(200, json={'status': 'cancelled'})
        if request.method == 'POST':
            return httpx.Response(202, json={'run_id': 'one'})
        return httpx.Response(200, json={'status': 'needs_approval'})
    async with httpx.AsyncClient(transport=httpx.MockTransport(handle), base_url='http://backend') as client:
        result = await Coordinator(client, output=tmp_path).run('https://example.com', ['Checkout'])
    assert result[0]['coverage_status'] == 'blocked'
    assert '/api/runs/one/cancel' in paths
    assert not any(p.endswith('/approval') for p in paths)


@pytest.mark.asyncio
async def test_deadline_records_unfinished_work(tmp_path):
    async with httpx.AsyncClient(base_url='http://backend') as client:
        coordinator = Coordinator(client, deadline_seconds=.001, output=tmp_path)
        await asyncio.sleep(.01)
        result = await coordinator.run('https://example.com', ['Search'])
    assert result[0]['coverage_status'] == 'blocked'


@pytest.mark.asyncio
async def test_two_failures_are_not_automatic_confirmation(tmp_path):
    async def handle(request):
        if request.url.path.endswith('/reproductions'):
            return httpx.Response(202, json={'reproduction_run_id': 'second'})
        if request.method == 'POST':
            return httpx.Response(202, json={'run_id': 'first'})
        return httpx.Response(200, json={'status': 'failed', 'bug': {'actual': 'Mismatch'}})
    async with httpx.AsyncClient(transport=httpx.MockTransport(handle), base_url='http://backend') as client:
        result = await Coordinator(client, output=tmp_path).run('https://example.com', ['Search'])
    assert result[0]['finding_status'] == 'needs_evidence_review'
