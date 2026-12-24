"""Bounded browser lifecycle and operation deadlines.

The agent loop uses a bounded observe -> decide -> act -> observe cycle. It
does not embed a model-writable Python REPL or grant generated code direct
access to the host process. This adapter keeps Nexora's structured Playwright
tools and adds hard deadlines, fresh-observation retries, and explicit
unknown-outcome handling.
"""
from __future__ import annotations

import asyncio
import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from app.browser.base import ActionError, ActionOutcomeUnknown, BrowserPort, BrowserRuntime
from app.models.agent import AgentAction, PageElement

log = logging.getLogger(__name__)


class _BoundedBrowserPort:
    """Time-bound browser operations without changing the agent-facing protocol."""

    def __init__(
        self,
        browser: BrowserPort,
        *,
        navigation_timeout_seconds: float,
        observation_timeout_seconds: float = 25.0,
        screenshot_timeout_seconds: float = 8.0,
        text_timeout_seconds: float = 8.0,
        action_timeout_seconds: float = 30.0,
    ) -> None:
        self._browser = browser
        self._navigation_timeout = navigation_timeout_seconds
        self._observation_timeout = observation_timeout_seconds
        self._screenshot_timeout = screenshot_timeout_seconds
        self._text_timeout = text_timeout_seconds
        self._action_timeout = action_timeout_seconds

    def __getattr__(self, name: str):
        # Preserve Playwright-specific safety hooks (action guard/journal/step),
        # recording_bytes, page, url, and any optional browser capabilities.
        return getattr(self._browser, name)

    async def open(self, url: str) -> None:
        started = time.monotonic()
        log.info("Browser stage=open started")
        try:
            await asyncio.wait_for(self._browser.open(url), timeout=self._navigation_timeout)
        except TimeoutError as exc:
            log.error("Browser stage=open timed out after %.1fs", self._navigation_timeout)
            raise ActionError(
                f"Opening the requested page exceeded {self._navigation_timeout:.0f} seconds."
            ) from exc
        log.info("Browser stage=open completed in %.1fs", time.monotonic() - started)

    async def observe(self, max_elements: int):
        # One fresh retry handles transient document replacement / navigation
        # races. A second timeout is terminal instead of leaving a run spinning.
        for attempt in range(2):
            started = time.monotonic()
            log.info("Browser stage=observe attempt=%d started", attempt + 1)
            try:
                observation = await asyncio.wait_for(
                    self._browser.observe(max_elements),
                    timeout=self._observation_timeout,
                )
            except TimeoutError as exc:
                log.warning(
                    "Browser stage=observe attempt=%d timed out after %.1fs",
                    attempt + 1,
                    self._observation_timeout,
                )
                if attempt == 1:
                    raise ActionError(
                        "The page could not be inspected after two bounded observation attempts. "
                        "The browser may be unresponsive or the page may be continuously navigating."
                    ) from exc
            else:
                log.info(
                    "Browser stage=observe completed in %.1fs elements=%d",
                    time.monotonic() - started,
                    len(observation.elements),
                )
                return observation
        raise ActionError("Browser observation did not complete.")

    async def screenshot(self) -> bytes | None:
        started = time.monotonic()
        try:
            result = await asyncio.wait_for(
                self._browser.screenshot(),
                timeout=self._screenshot_timeout,
            )
        except TimeoutError:
            log.warning("Browser stage=screenshot timed out; continuing without visual evidence")
            return None
        log.info("Browser stage=screenshot completed in %.1fs", time.monotonic() - started)
        return result

    async def page_text(self, limit: int = 3000) -> str:
        try:
            return await asyncio.wait_for(
                self._browser.page_text(limit),
                timeout=self._text_timeout,
            )
        except TimeoutError as exc:
            raise ActionError("Reading visible page text exceeded its time limit.") from exc

    async def page_title(self) -> str:
        try:
            return await asyncio.wait_for(
                self._browser.page_title(),
                timeout=min(5.0, self._text_timeout),
            )
        except TimeoutError as exc:
            raise ActionError("Reading the page title exceeded its time limit.") from exc

    async def page_rating_class(self) -> str | None:
        try:
            return await asyncio.wait_for(
                self._browser.page_rating_class(),
                timeout=min(5.0, self._text_timeout),
            )
        except TimeoutError as exc:
            raise ActionError("Reading the page rating exceeded its time limit.") from exc

    async def _perform_with_deadline(self, action, element, value, timeout):
        marker = getattr(self._browser, "set_operation_deadline_expired", None)
        if marker is None:
            return await asyncio.wait_for(self._browser.perform(action, element, value), timeout=timeout)
        marker(False)
        task = asyncio.create_task(self._browser.perform(action, element, value))
        try:
            done, _ = await asyncio.wait({task}, timeout=timeout)
            if done:
                return task.result()
            marker(True)
            task.cancel()
            try:
                return await asyncio.wait_for(task, timeout=5.0)
            except asyncio.CancelledError:
                if asyncio.current_task().cancelling():
                    raise
                raise TimeoutError from None
        except asyncio.CancelledError:
            marker(False)
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
            raise
        finally:
            marker(False)

    async def perform(
        self,
        action: AgentAction,
        element: PageElement | None,
        value: str | None,
    ):
        timeout = self._navigation_timeout if action.action == "navigate" else self._action_timeout
        started = time.monotonic()
        log.info("Browser stage=perform action=%s started", action.action)
        try:
            result = await self._perform_with_deadline(action, element, value, timeout)
        except TimeoutError as exc:
            log.error("Browser stage=perform action=%s timed out after %.1fs", action.action, timeout)
            if getattr(self._browser, "action_dispatch_state", None) == "not_sent":
                raise ActionError(
                    "The browser action timed out before dispatch. No interaction was sent. "
                    "Re-observe the page before selecting another locator."
                ) from exc
            if action.action in {"click", "type", "press_key"}:
                raise ActionOutcomeUnknown(
                    f"The {action.action} operation exceeded its deadline; its website outcome is unknown. "
                    "Nexora stopped without retrying the action."
                ) from exc
            raise ActionError(
                f"The {action.action} browser operation exceeded its {timeout:.0f}-second deadline."
            ) from exc
        log.info(
            "Browser stage=perform action=%s completed in %.1fs",
            action.action,
            time.monotonic() - started,
        )
        return result


class GuardedBrowserRuntime:
    """Apply hard deadlines and lifecycle telemetry to any BrowserRuntime."""

    def __init__(
        self,
        runtime: BrowserRuntime,
        *,
        start_timeout_seconds: float = 90.0,
        session_start_timeout_seconds: float = 25.0,
        session_close_timeout_seconds: float = 8.0,
        close_timeout_seconds: float = 10.0,
        navigation_timeout_seconds: float = 100.0,
        observation_timeout_seconds: float = 25.0,
        screenshot_timeout_seconds: float = 8.0,
        action_timeout_seconds: float = 30.0,
    ) -> None:
        self._runtime = runtime
        self._start_timeout = start_timeout_seconds
        self._session_start_timeout = session_start_timeout_seconds
        self._session_close_timeout = session_close_timeout_seconds
        self._close_timeout = close_timeout_seconds
        self._navigation_timeout = navigation_timeout_seconds
        self._observation_timeout = observation_timeout_seconds
        self._screenshot_timeout = screenshot_timeout_seconds
        self._action_timeout = action_timeout_seconds

    async def start(self) -> None:
        started = time.monotonic()
        log.info("Browser runtime startup started")
        try:
            await asyncio.wait_for(self._runtime.start(), timeout=self._start_timeout)
        except TimeoutError as exc:
            log.error("Browser runtime startup exceeded %.1fs", self._start_timeout)
            raise TimeoutError(
                f"Browser runtime did not start within {self._start_timeout:.0f} seconds."
            ) from exc
        log.info("Browser runtime ready in %.1fs", time.monotonic() - started)

    async def close(self) -> None:
        started = time.monotonic()
        try:
            await asyncio.wait_for(self._runtime.close(), timeout=self._close_timeout)
        except TimeoutError:
            log.error("Browser runtime shutdown exceeded %.1fs; continuing application shutdown", self._close_timeout)
        else:
            log.info("Browser runtime stopped in %.1fs", time.monotonic() - started)

    @asynccontextmanager
    async def new_session(self) -> AsyncIterator[BrowserPort]:
        manager = self._runtime.new_session()
        started = time.monotonic()
        log.info("Browser session initialization started")
        try:
            browser = await asyncio.wait_for(
                manager.__aenter__(),
                timeout=self._session_start_timeout,
            )
        except TimeoutError as exc:
            log.error("Browser session initialization exceeded %.1fs", self._session_start_timeout)
            raise TimeoutError(
                f"Browser session did not initialize within {self._session_start_timeout:.0f} seconds. "
                "The browser runtime may be unhealthy or out of resources."
            ) from exc
        log.info("Browser session ready in %.1fs", time.monotonic() - started)

        bounded = _BoundedBrowserPort(
            browser,
            navigation_timeout_seconds=self._navigation_timeout,
            observation_timeout_seconds=self._observation_timeout,
            screenshot_timeout_seconds=self._screenshot_timeout,
            action_timeout_seconds=self._action_timeout,
        )
        try:
            yield bounded
        except BaseException as exc:
            try:
                await asyncio.wait_for(
                    manager.__aexit__(type(exc), exc, exc.__traceback__),
                    timeout=self._session_close_timeout,
                )
            except TimeoutError:
                log.error("Browser session cleanup exceeded %.1fs after an execution error", self._session_close_timeout)
            except Exception:
                log.exception("Browser session cleanup failed after an execution error")
            raise
        else:
            close_started = time.monotonic()
            try:
                await asyncio.wait_for(
                    manager.__aexit__(None, None, None),
                    timeout=self._session_close_timeout,
                )
            except TimeoutError:
                log.error(
                    "Browser session cleanup exceeded %.1fs; preserving the agent outcome",
                    self._session_close_timeout,
                )
            except Exception:
                # Video finalization is diagnostic only. It must not turn a verified
                # browser outcome into a permanently running or failed task.
                log.exception("Browser session cleanup failed; preserving the agent outcome")
            else:
                log.info("Browser session closed in %.1fs", time.monotonic() - close_started)
