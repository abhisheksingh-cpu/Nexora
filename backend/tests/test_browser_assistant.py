import asyncio
import pytest
from app.agent.approval import ApprovalGate
from app.agent.browser_assistant import assistant_goal, assistant_outcome, resolve_assistant_url
from app.models.agent import Outcome
from app.models.api import CreateRunRequest
from tests.test_api import api, wait_until_finished
from tests.fakes import CLICK_1, DONE, TYPE_1, reply

@pytest.mark.parametrize('goal,url', [
    ('Go to YouTube and find tutorials', 'https://www.youtube.com/'),
    ('Search Amazon for headphones', 'https://www.amazon.com/'),
    ('Search Amazon.in for keyboards', 'https://www.amazon.in/'),
])
def test_named_destination(goal, url):
    assert resolve_assistant_url(goal) == url

@pytest.mark.parametrize('goal', ['Find good websites', 'Compare Amazon and YouTube'])
def test_ambiguous_start_requires_url(goal):
    with pytest.raises(ValueError):
        resolve_assistant_url(goal)

def test_assistant_never_produces_a_qa_pass():
    source = Outcome(status='passed', summary='Looks good')
    result = assistant_outcome(source, finished=True)
    assert result.status == 'inconclusive'
    assert result.reason_code == 'assistant_inspection_finished'
    assert 'unverified' in result.summary
    assert source.status == 'passed'

@pytest.mark.parametrize('status', ['cancelled', 'error'])
def test_assistant_preserves_interruption(status):
    source = Outcome(status=status, summary='Stopped')
    assert assistant_outcome(source, finished=False) == source

def test_maximum_goal_fits_existing_engine():
    CreateRunRequest(url='https://example.com', goal=assistant_goal('a' * 4500))

@pytest.mark.parametrize('settings,detail', [
    ({'demo_mode':True}, 'live mode'),
    ({'allow_private_urls':True}, 'ALLOW_PRIVATE_URLS'),
    ({'require_approval':False}, 'REQUIRE_APPROVAL'),
])
def test_api_requires_safe_configuration(tmp_path, settings, detail):
    options = dict(demo_mode=False, allow_private_urls=False, require_approval=True)
    options.update(settings)
    with api(tmp_path, [], **options) as client:
        response = client.post('/api/browser-tasks', json={'url':'https://example.com/', 'goal':'Inspect the page title'})
        assert response.status_code == 403
        assert detail in response.json()['detail']

def test_api_execution_persists_assistant_result(tmp_path, monkeypatch):
    from tests.fakes import FakeBrowser, make_obs
    class PublicBrowser(FakeBrowser):
        def __init__(self):
            super().__init__(observations=[make_obs("Search").model_copy(update={"url": "https://example.com/"})])
        @property
        def url(self):
            return "https://example.com/"
    monkeypatch.setattr("tests.test_api.FakeBrowser", PublicBrowser)
    with api(tmp_path, [DONE], demo_mode=False, allow_private_urls=False, require_approval=True) as client:
        response = client.post('/api/browser-tasks', json={'url':'https://example.com/', 'goal':'Inspect the page title'})
        assert response.status_code == 202, response.text
        detail = wait_until_finished(client, response.json()['run_id'])
        assert detail['status'] == 'inconclusive', detail
        assert detail['reason_code'] == 'assistant_inspection_finished'
        assert 'not a verified QA verdict' in detail['summary']
        assert detail['steps'][-1]['action'] == 'done'

@pytest.mark.asyncio
@pytest.mark.parametrize('engine', ['graph','loop'])
@pytest.mark.parametrize('reply', [CLICK_1, TYPE_1])
async def test_assistant_gates_even_non_risky_clicks_and_typing(tmp_path, engine, reply):
    if engine == 'graph':
        from tests.test_graph_agent import build, run
        agent, browser, recorder, _ = build(tmp_path, [reply, DONE], browser_assistant_mode=True, require_approval=True)
    else:
        from tests.test_agent_loop import build, run
        agent, browser, recorder = build(tmp_path, [reply, DONE], browser_assistant_mode=True, require_approval=True)
    task = asyncio.create_task(run(agent, browser))
    for _ in range(200):
        if agent._gate.pending(agent._run_id):
            break
        await asyncio.sleep(.01)
    assert agent._gate.pending(agent._run_id) is not None
    assert browser.performed == []
    agent._gate.resolve(agent._run_id, False)
    result = await asyncio.wait_for(task, 3)
    assert result.status != 'passed'
    assert browser.performed == []

def test_browser_task_rejects_loopback_and_missing_auth(tmp_path):
    with api(tmp_path, [], demo_mode=False, allow_private_urls=False, require_approval=True) as client:
        response = client.post('/api/browser-tasks', json={'url':'http://127.0.0.1:7860/', 'goal':'Inspect the page title'})
        assert response.status_code == 422
        assert client.post('/api/browser-tasks', headers={'X-API-Key':''}, json={'url':'https://example.com/', 'goal':'Inspect the page title'}).status_code == 401


def test_phone_assistant_uses_revocable_capability(tmp_path):
    with api(tmp_path, [], demo_mode=False, allow_private_urls=False, require_approval=True) as client:
        code = client.post('/api/pocket/pair').json()['code']
        claim = client.post('/api/pocket/claim', json={'code':code, 'name':'Assistant phone'})
        assert claim.status_code == 200
        data = claim.json()
        headers = {'Authorization':'Bearer ' + data['token'], 'X-API-Key':''}
        response = client.post('/api/pocket/remote/browser-tasks', headers=headers, json={'url':'http://127.0.0.1:7860/', 'goal':'Inspect the page title'})
        assert response.status_code == 422  # same SSRF guard as desktop
        assert client.delete('/api/pocket/devices/' + data['device_id']).status_code == 200
        assert client.post('/api/pocket/remote/browser-tasks', headers=headers, json={'url':'https://example.com/', 'goal':'Inspect the page title'}).status_code == 401


@pytest.mark.asyncio
@pytest.mark.parametrize("engine", ["graph", "loop"])
async def test_assistant_done_does_not_infer_qa_heading_checks(tmp_path, monkeypatch, engine):
    module = "app.agent.graph" if engine == "graph" else "app.agent.loop"
    def forbidden_verifier(*args, **kwargs):
        raise AssertionError("Assistant observations must not invoke QA navigation verification")
    monkeypatch.setattr(module + ".verify_navigation_goal", forbidden_verifier)
    if engine == "graph":
        from tests.test_graph_agent import build
        agent, browser, recorder, _ = build(tmp_path, [reply(action="done", summary="1. Goals\n2. Reasoning\n3. Knowledge\n4. Planning\n5. Learning")], browser_assistant_mode=True)
    else:
        from tests.test_agent_loop import build
        agent, browser, recorder = build(tmp_path, [reply(action="done", summary="1. Goals\n2. Reasoning\n3. Knowledge\n4. Planning\n5. Learning")], browser_assistant_mode=True)
    result = await agent.run(
        browser=browser, start_url="http://demo.test/", credentials={}, max_steps=3,
        goal="Read the introduction and list the first five section headings.",
    )
    assert result.status == "inconclusive"
    assert result.reason_code == "assistant_inspection_finished"
    assert result.requirement_results == []
    assert "Verification:" not in result.summary
    assert "target_not_found" not in result.summary
    assert recorder.steps[-1].action == "done"
    assert recorder.steps[-1].status == "ok"
    assert not recorder.steps[-1].error


@pytest.mark.parametrize("engine", ["graph", "loop"])
def test_incremental_scroll_is_not_an_idempotent_click(tmp_path, engine):
    from app.models.agent import AgentAction, StepRecord
    if engine == "graph":
        from tests.test_graph_agent import build
        agent, _, _, _ = build(tmp_path, [])
    else:
        from tests.test_agent_loop import build
        agent, _, _ = build(tmp_path, [])
    url = "https://www.amazon.in/s?k=keyboards"
    action = AgentAction(action="scroll", value="down", reasoning="Inspect more results")
    history = [StepRecord(index=i, action="scroll", value_display="down", status="ok", url=url) for i in range(1, 4)]
    assert not agent._is_repeating(history[:1], action, page_url=url)
    assert not agent._is_repeating(history[:2], action, page_url=url)
    assert agent._is_repeating(history, action, page_url=url)
    history.append(StepRecord(index=4, action="click", element_label="Product", status="ok", url=url))
    assert not agent._is_repeating(history, action, page_url=url)


@pytest.mark.asyncio
@pytest.mark.parametrize("engine", ["graph", "loop"])
async def test_assistant_can_scroll_results_twice_then_report(tmp_path, engine):
    from tests.fakes import reply
    scroll = reply(action="scroll", value="down", reasoning="Inspect more results")
    if engine == "graph":
        from tests.test_graph_agent import build, run
        agent, browser, recorder, _ = build(tmp_path, [scroll, scroll, DONE], browser_assistant_mode=True)
    else:
        from tests.test_agent_loop import build, run
        agent, browser, recorder = build(tmp_path, [scroll, scroll, DONE], browser_assistant_mode=True)
    result = await run(agent, browser)
    assert result.reason_code == "assistant_inspection_finished"
    assert [step.action for step in recorder.steps] == ["scroll", "scroll", "done"]


def test_report_completeness_is_not_fact_verification():
    from app.agent.browser_assistant import assistant_report_gaps
    goal = 'Compare three products by price, rating and connection type. Recommend one.'
    assert assistant_report_gaps(goal, 'Found wireless keyboards under ₹2,000.')
    report = '1. A: price ₹100; rating not shown; USB\n2. B: price ₹200; rating not shown; Bluetooth\n3. C: price ₹300; rating not shown; USB\nRecommendation: A.'
    assert assistant_report_gaps(goal, report) == []
    assert assistant_report_gaps(goal, 'Blocked by CAPTCHA; could not collect products.')


@pytest.mark.asyncio
@pytest.mark.parametrize('engine', ['graph', 'loop'])
async def test_incomplete_report_replans_then_finishes(tmp_path, engine):
    reports = [reply(action='done', summary='Found keyboards.'), reply(action='done', summary='1. A\n2. B\n3. C\nRecommendation: A')]
    if engine == 'graph':
        from tests.test_graph_agent import build
        agent, browser, recorder, _ = build(tmp_path, reports, browser_assistant_mode=True)
    else:
        from tests.test_agent_loop import build
        agent, browser, recorder = build(tmp_path, reports, browser_assistant_mode=True)
    result = await agent.run(browser=browser, start_url='http://demo.test/', credentials={}, max_steps=5, goal='Compare three products. Recommend one.')
    assert result.reason_code == 'assistant_inspection_finished'
    assert len(recorder.steps) == 2
    assert recorder.steps[0].status == 'inconclusive'


@pytest.mark.asyncio
@pytest.mark.parametrize('engine', ['graph', 'loop'])
async def test_incomplete_report_has_bounded_recovery(tmp_path, engine):
    reports = [reply(action='done', summary='Found keyboards.')] * 3
    if engine == 'graph':
        from tests.test_graph_agent import build
        agent, browser, recorder, _ = build(tmp_path, reports, browser_assistant_mode=True)
    else:
        from tests.test_agent_loop import build
        agent, browser, recorder = build(tmp_path, reports, browser_assistant_mode=True)
    result = await agent.run(browser=browser, start_url='http://demo.test/', credentials={}, max_steps=8, goal='Compare three products. Recommend one.')
    assert result.reason_code == 'assistant_incomplete'
    assert len(recorder.steps) == 3
    assert assistant_outcome(result, finished=True).reason_code == 'assistant_incomplete'


@pytest.mark.asyncio
@pytest.mark.parametrize('engine', ['graph', 'loop'])
@pytest.mark.parametrize('summary', ['The current page contains no wireless keyboards, prices, or ratings; the page is Example Domain used only for documentation.', 'Blocked by CAPTCHA; unable to inspect products.'])
async def test_disclosed_limitation_stops_without_missing_field_retries(tmp_path, engine, summary):
    reports = [reply(action='done', summary=summary)]
    if engine == 'graph':
        from tests.test_graph_agent import build
        agent, browser, recorder, _ = build(tmp_path, reports, browser_assistant_mode=True)
    else:
        from tests.test_agent_loop import build
        agent, browser, recorder = build(tmp_path, reports, browser_assistant_mode=True)
    result = await agent.run(browser=browser, start_url='http://demo.test/', credentials={}, max_steps=8, goal='Compare three wireless keyboards by price and rating. Recommend one.')
    assert result.reason_code == 'assistant_limited'
    assert result.status == 'inconclusive'
    assert result.summary == summary
    assert len(recorder.steps) == 1
    normalized = assistant_outcome(result, finished=True)
    assert normalized.reason_code == 'assistant_limited'
    assert 'report needs' not in normalized.summary


def test_limitation_does_not_match_noisy_product_names():
    from app.agent.browser_assistant import assistant_report_limitation
    assert not assistant_report_limitation('1. No Limits Keyboard — ₹999 — rating not shown')
    assert not assistant_report_limitation('1. Wireless keyboard with no numpad. Recommendation: suitable.')


@pytest.mark.parametrize("value", ["down:600", "up:1000"])
def test_pixel_scroll_allows_incremental_steps(tmp_path, value):
    from tests.test_agent_loop import build
    from app.models.agent import AgentAction, StepRecord
    agent, _, _ = build(tmp_path, [])
    url = "https://docs.python.org/3/library/"
    action = AgentAction(action="scroll", value=value, reasoning="Read more")
    history = [StepRecord(index=i, action="scroll", value_display=value, status="ok", url=url) for i in range(1, 4)]
    assert not agent._is_repeating(history[:1], action, page_url=url)
    assert not agent._is_repeating(history[:2], action, page_url=url)
    assert agent._is_repeating(history, action, page_url=url)


@pytest.mark.asyncio
@pytest.mark.parametrize("recover", [True, False])
async def test_loop_duplicate_scroll_has_bounded_replanning(tmp_path, recover):
    from tests.test_agent_loop import build, run
    scroll = reply(action="scroll", value="bottom", reasoning="Read footer")
    responses = [scroll, scroll, DONE] if recover else [scroll] * 4
    agent, browser, recorder = build(tmp_path, responses, browser_assistant_mode=True)
    result = await run(agent, browser)
    if recover:
        assert result.reason_code == "assistant_inspection_finished"
        assert [s.action for s in recorder.steps] == ["scroll", "done"]
    else:
        assert result.status == "inconclusive"
        assert "repeating" in result.summary
        assert len(recorder.steps) == 1


@pytest.mark.parametrize("engine", ["graph", "loop"])
def test_scroll_into_view_distinguishes_targets(tmp_path, engine):
    from app.models.agent import AgentAction, PageElement, StepRecord
    if engine == "graph":
        from tests.test_graph_agent import build
        agent, _, _, _ = build(tmp_path, [])
    else:
        from tests.test_agent_loop import build
        agent, _, _ = build(tmp_path, [])
    url = "https://docs.python.org/3/library/"
    history = [StepRecord(index=1, action="scroll", value_display="into_view", element_ref=1, element_label="asyncio", status="ok", url=url)]
    action = AgentAction(action="scroll", value="into_view", element_ref=2, reasoning="Read another module")
    assert not agent._is_repeating(history, action, PageElement(ref=2, role="link", text="queue"), url)
    assert agent._is_repeating(history, action, PageElement(ref=2, role="link", text="asyncio"), url)
