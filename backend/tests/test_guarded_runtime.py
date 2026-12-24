import asyncio
from contextlib import asynccontextmanager
from types import SimpleNamespace

import pytest

from app.browser.base import ActionError, ActionOutcomeUnknown
from app.browser.guarded_runtime import GuardedBrowserRuntime
from app.models.agent import AgentAction


class FakeBrowser:
    def __init__(self, *, observe_hangs=False, screenshot_hangs=False, perform_hangs=False):
        self.observe_hangs = observe_hangs
        self.screenshot_hangs = screenshot_hangs
        self.perform_hangs = perform_hangs
        self.observe_calls = 0

    async def observe(self, max_elements):
        self.observe_calls += 1
        if self.observe_hangs:
            await asyncio.Event().wait()
        return SimpleNamespace(elements=[])

    async def screenshot(self):
        if self.screenshot_hangs:
            await asyncio.Event().wait()
        return b"png"

    async def page_text(self, limit=3000):
        return "page"

    async def page_title(self):
        return "title"

    async def page_rating_class(self):
        return None

    async def open(self, url):
        await asyncio.Event().wait()

    async def perform(self, action, element, value):
        if self.perform_hangs:
            await asyncio.Event().wait()
        return SimpleNamespace(locator_used=None, fallback_used=False)


class FakeRuntime:
    def __init__(self, *, enter_hangs=False, exit_hangs=False, browser=None):
        self.enter_hangs = enter_hangs
        self.exit_hangs = exit_hangs
        self.browser = browser or FakeBrowser()
        self.started = False
        self.closed = False
        self.session_entered = asyncio.Event()
        self.session_exited = asyncio.Event()

    async def start(self):
        self.started = True

    async def close(self):
        self.closed = True

    @asynccontextmanager
    async def new_session(self):
        self.session_entered.set()
        if self.enter_hangs:
            await asyncio.Event().wait()
        try:
            yield self.browser
        finally:
            if self.exit_hangs:
                await asyncio.Event().wait()
            self.session_exited.set()


@pytest.mark.asyncio
async def test_runtime_start_and_close_are_delegated():
    inner = FakeRuntime()
    runtime = GuardedBrowserRuntime(inner)
    await runtime.start()
    await runtime.close()
    assert inner.started
    assert inner.closed


@pytest.mark.asyncio
async def test_hung_session_start_fails_with_bounded_diagnostic():
    inner = FakeRuntime(enter_hangs=True)
    runtime = GuardedBrowserRuntime(inner, session_start_timeout_seconds=0.02)

    with pytest.raises(TimeoutError, match="Browser session did not initialize"):
        async with runtime.new_session():
            pytest.fail("a session that never initialized must not be yielded")


@pytest.mark.asyncio
async def test_hung_session_cleanup_does_not_hide_successful_agent_result():
    inner = FakeRuntime(exit_hangs=True)
    runtime = GuardedBrowserRuntime(inner, session_close_timeout_seconds=0.02)

    async with runtime.new_session():
        result = "agent completed"

    assert result == "agent completed"
    assert not inner.session_exited.is_set()


@pytest.mark.asyncio
async def test_execution_exception_is_preserved_when_cleanup_also_hangs():
    inner = FakeRuntime(exit_hangs=True)
    runtime = GuardedBrowserRuntime(inner, session_close_timeout_seconds=0.02)

    with pytest.raises(ValueError, match="agent failure"):
        async with runtime.new_session():
            raise ValueError("agent failure")


@pytest.mark.asyncio
async def test_observation_gets_one_fresh_retry_then_fails_bounded():
    browser = FakeBrowser(observe_hangs=True)
    runtime = GuardedBrowserRuntime(
        FakeRuntime(browser=browser),
        observation_timeout_seconds=0.02,
    )

    async with runtime.new_session() as session:
        with pytest.raises(ActionError, match="two bounded observation attempts"):
            await session.observe(20)

    assert browser.observe_calls == 2


@pytest.mark.asyncio
async def test_optional_screenshot_timeout_does_not_block_run():
    browser = FakeBrowser(screenshot_hangs=True)
    runtime = GuardedBrowserRuntime(
        FakeRuntime(browser=browser),
        screenshot_timeout_seconds=0.02,
    )

    async with runtime.new_session() as session:
        assert await session.screenshot() is None


@pytest.mark.asyncio
async def test_timed_out_side_effect_is_marked_unknown_not_retryable():
    browser = FakeBrowser(perform_hangs=True)
    runtime = GuardedBrowserRuntime(
        FakeRuntime(browser=browser),
        action_timeout_seconds=0.02,
    )

    async with runtime.new_session() as session:
        with pytest.raises(ActionOutcomeUnknown, match="outcome is unknown"):
            await session.perform(AgentAction(action="click", element_ref=1, reasoning="click the observed target"), None, None)


@pytest.mark.asyncio
async def test_navigation_timeout_becomes_action_error():
    browser = FakeBrowser()
    runtime = GuardedBrowserRuntime(
        FakeRuntime(browser=browser),
        navigation_timeout_seconds=0.02,
    )

    async with runtime.new_session() as session:
        with pytest.raises(ActionError, match="Opening the requested page"):
            await session.open("https://example.com")
