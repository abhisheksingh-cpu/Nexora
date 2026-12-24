import pytest
from app.agent.intent import resolve_destination, explicit_destination
from app.models.api import CreateRunRequest


class LLM:
    def __init__(self, answer):
        self.answer = answer
        self.calls = 0

    async def complete(self, prompt, image_png=None):
        self.calls += 1
        return self.answer


@pytest.mark.asyncio
async def test_explicit_url_avoids_model_call():
    llm = LLM('invalid')
    result = await resolve_destination('Open https://example.com and inspect the heading.', llm)
    assert str(result.url) == 'https://example.com/'
    assert llm.calls == 0


@pytest.mark.asyncio
async def test_named_site_uses_model():
    llm = LLM('{"status":"resolved","url":"https://www.wikipedia.org","explanation":"Wikipedia homepage"}')
    result = await resolve_destination('Find the article about cats on Wikipedia', llm)
    assert result.status == 'resolved'
    assert llm.calls == 1


@pytest.mark.asyncio
async def test_ambiguous_goal_does_not_invent_url():
    llm = LLM('{"status":"needs_clarification","url":null,"explanation":"Which application should I open?"}')
    result = await resolve_destination('Check my company dashboard', llm)
    assert result.url is None


@pytest.mark.asyncio
@pytest.mark.parametrize('reply', [
    '{}', 'not JSON',
    '{"status":"resolved","url":null,"explanation":"Done"}',
    '{"status":"resolved","url":"file:///etc/passwd","explanation":"Done"}',
    '{"status":"resolved","url":"https://user:pass@example.com","explanation":"Done"}',
])
async def test_rejects_invalid_model_destinations(reply):
    with pytest.raises(ValueError):
        await resolve_destination('Open the company dashboard', LLM(reply))


def test_goal_only_request_is_valid():
    request = CreateRunRequest(goal='Find cats on Wikipedia')
    assert request.url is None


def test_multiple_sites_are_not_silently_selected():
    assert explicit_destination('Compare https://example.com and https://example.org') is None
