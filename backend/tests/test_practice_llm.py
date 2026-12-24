"""Scripted rehearsal must never imply unobserved success or arbitrary inference."""
import json
import pytest
from app.llm.practice import PracticeLLM
from app.llm.base import LLMError

@pytest.mark.asyncio
async def test_practice_requires_observed_shop_prompt():
    with pytest.raises(LLMError):
        await PracticeLLM().complete('Test any website')
    with pytest.raises(LLMError):
        await PracticeLLM().complete('<page_state>Unknown page</page_state>')

@pytest.mark.asyncio
async def test_practice_success_requires_visible_confirmation():
    reply = json.loads(await PracticeLLM().complete('<page_state>Order confirmed</page_state>'))
    assert reply['action'] == 'done' and reply['evidence'] == 'Order confirmed'

@pytest.mark.asyncio
async def test_practice_reports_visible_checkout_failure():
    reply = json.loads(await PracticeLLM().complete('<page_state>Your order was not placed</page_state>'))
    assert reply['action'] == 'report_bug'

@pytest.mark.asyncio
async def test_practice_uses_current_observed_reference():
    reply = json.loads(await PracticeLLM().complete('<page_state>Interactive elements:\n[92] button "Accept cookies"\nVisible page text</page_state>'))
    assert reply['action'] == 'click' and reply['element_ref'] == 92
