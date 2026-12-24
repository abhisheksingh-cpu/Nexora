import pytest
from app.agent.parser import get_next_action
from app.llm.fake import FakeLLM
from app.llm.base import LLMError
from app.llm.factory import _wrap
from app.config import Settings
from app.runner import unexpected_error_summary
from tests.fakes import make_obs, reply

async def test_long_explanation_does_not_require_an_extra_provider_request():
    llm = FakeLLM([reply(action="click", element_ref=1, reasoning="Inspect the visible section. " * 20)])
    action = await get_next_action("p", make_obs("Economics"), llm)
    assert action.element_ref == 1
    assert len(llm.prompts) == 1

@pytest.mark.parametrize("error, expected", [
    (LLMError("503 secret", transient=True), "temporarily unavailable after bounded retries"),
    (LLMError("quota secret", quota_exhausted=True), "quota was exhausted"),
    (LLMError("bad key secret"), "Check the provider configuration"),
])
def test_provider_error_is_readable_and_does_not_expose_raw_payload(error, expected):
    summary = unexpected_error_summary(error, {})
    assert expected in summary
    assert "secret" not in summary
    assert "incomplete" in summary

def test_factory_uses_three_bounded_attempts_with_longer_backoff():
    client = _wrap(FakeLLM([]), Settings())
    assert client._max_attempts == 3
    assert client._base_delay == 3.0
