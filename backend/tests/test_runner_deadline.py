import asyncio
import pytest

from app.config import Settings
from app.runner import RunManager


class RecordingRepository:
    def __init__(self):
        self.outcomes = []

    async def finish_run(self, run_id, outcome, *, lease_grant=None):
        self.outcomes.append((run_id, outcome))


@pytest.mark.asyncio
async def test_end_to_end_deadline_covers_browser_startup_and_agent(monkeypatch):
    repo = RecordingRepository()
    settings = Settings(run_timeout_seconds=1, require_approval=False)
    manager = RunManager(
        repo=repo,
        runtime=None,
        llm=None,
        cache=None,
        settings=settings,
    )

    async def never_finishes(*args, **kwargs):
        await asyncio.Event().wait()

    monkeypatch.setattr(manager, "_execute_scoped", never_finishes)

    await manager._execute("run-1", "https://example.com", "inspect page", {}, 3)

    assert len(repo.outcomes) == 1
    run_id, outcome = repo.outcomes[0]
    assert run_id == "run-1"
    assert outcome.status == "error"
    assert "timed out" in outcome.summary.lower()


@pytest.mark.asyncio
async def test_user_cancellation_is_persisted_as_terminal_cancelled():
    repo = RecordingRepository()
    settings = Settings(run_timeout_seconds=30, require_approval=False)
    manager = RunManager(
        repo=repo,
        runtime=None,
        llm=None,
        cache=None,
        settings=settings,
    )
    started = asyncio.Event()

    async def never_finishes(*args, **kwargs):
        started.set()
        await asyncio.Event().wait()

    manager._execute_scoped = never_finishes
    task = asyncio.create_task(
        manager._execute("run-2", "https://example.com", "inspect page", {}, 3)
    )
    await started.wait()
    task.cancel()

    with pytest.raises(asyncio.CancelledError):
        await task

    assert len(repo.outcomes) == 1
    run_id, outcome = repo.outcomes[0]
    assert run_id == "run-2"
    assert outcome.status == "cancelled"
