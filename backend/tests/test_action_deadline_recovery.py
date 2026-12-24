import asyncio
from types import SimpleNamespace

import pytest

from app.browser.base import ActionError, ActionOutcomeUnknown
from app.browser.guarded_runtime import GuardedBrowserRuntime
from app.browser.playwright_browser import PlaywrightSession
from app.models.agent import AgentAction
from tests.test_guarded_runtime import FakeRuntime


class DeadlineBrowser:
    def __init__(self, state="dispatched", recover=False):
        self.action_dispatch_state = state
        self.expired = False
        self.recover = recover
        self.calls = 0
        self.started = asyncio.Event()

    def set_operation_deadline_expired(self, value):
        self.expired = value

    async def perform(self, *args):
        self.calls += 1
        self.started.set()
        try:
            await asyncio.Event().wait()
        except asyncio.CancelledError:
            if self.expired and self.recover:
                return SimpleNamespace(verification="Loaded destination confirmed")
            raise


@pytest.mark.asyncio
async def test_internal_deadline_recovers_loaded_result_without_repeating_action():
    browser = DeadlineBrowser(recover=True)
    async with GuardedBrowserRuntime(
        FakeRuntime(browser=browser), action_timeout_seconds=0.01
    ).new_session() as port:
        result = await port.perform(
            AgentAction(action="click", element_ref=1, reasoning="Open article"), None, None
        )
    assert result.verification == "Loaded destination confirmed"
    assert browser.calls == 1
    assert not browser.expired


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "state,error",
    [("not_sent", ActionError), ("dispatched", ActionOutcomeUnknown)],
)
async def test_deadline_distinguishes_pre_dispatch_and_dispatched_actions(state, error):
    browser = DeadlineBrowser(state=state)
    async with GuardedBrowserRuntime(
        FakeRuntime(browser=browser), action_timeout_seconds=0.01
    ).new_session() as port:
        with pytest.raises(error):
            await port.perform(
                AgentAction(action="click", element_ref=1, reasoning="Open article"), None, None
            )
    assert browser.calls == 1


@pytest.mark.asyncio
async def test_user_cancellation_does_not_enable_deadline_recovery():
    browser = DeadlineBrowser(recover=True)
    async with GuardedBrowserRuntime(FakeRuntime(browser=browser)).new_session() as port:
        task = asyncio.create_task(
            port.perform(
                AgentAction(action="click", element_ref=1, reasoning="Open article"), None, None
            )
        )
        await browser.started.wait()
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
    assert browser.calls == 1
    assert not browser.expired


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "url,loaded,expected",
    [
        ("https://example.org/article", True, True),
        ("https://example.org/wrong", True, False),
        ("https://example.org/article", False, False),
        ("https://example.org/", True, False),
    ],
)
async def test_click_reconciliation_requires_expected_destination_and_loaded_document(
    url, loaded, expected
):
    class Page:
        async def wait_for_load_state(self, *args, **kwargs):
            return None

        async def evaluate(self, expression):
            return loaded

    page = Page()
    page.url = url
    session = object.__new__(PlaywrightSession)
    session._page = page
    session._settings = SimpleNamespace(action_timeout_ms=100)
    assert await session._reconcile_click_navigation(
        "https://example.org/", "https://example.org/article"
    ) is expected
