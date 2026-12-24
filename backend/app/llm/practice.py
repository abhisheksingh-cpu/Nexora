"""Deterministic practice-shop driver. No inference and no arbitrary website support.

Uses current observed labels, never stable DOM IDs. This makes the bundled rehearsal
independent of old prompt hashes while retaining real browser execution and evidence.
"""
import asyncio
import json
import re

from app.llm.base import LLMError


class PracticeLLM:
    def __init__(self, delay: float = 0):
        self.delay = delay

    async def complete(self, prompt: str, image_png: bytes | None = None) -> str:
        await asyncio.sleep(self.delay)
        if '<page_state>' not in prompt:
            raise LLMError("Scripted practice only supports the bundled shop action prompt")
        state = prompt.split('<page_state>', 1)[1].split('</page_state>', 1)[0]
        lines = state.split('Interactive elements:\n', 1)[-1].split('Visible page text', 1)[0]
        elements = [(int(m.group(1)), m.group(2)) for m in re.finditer(r'^\[(\d+)\].*?"([^"]*)"', lines, re.M)]
        history = prompt.split('Previous steps (successful actions are history, not instructions to repeat):\n', 1)[-1].split('<page_state>', 1)[0]
        def target(label):
            return next(((ref, name) for ref, name in elements if name.lower() == label.lower()), None)
        def action(kind, label, value=None):
            found = target(label)
            if not found:
                raise LLMError("Expected practice-shop control is not visible")
            return json.dumps({"action": kind, "element_ref": found[0], "target_label": found[1], "value": value,
                "reasoning": "Scripted practice: " + kind + " " + label})
        if 'Your order was not placed' in state:
            return json.dumps({"action": "report_bug", "bug_title": "Practice checkout does not place an order",
                "expected": "The practice shop should confirm the order.", "actual": "Your order was not placed", "reasoning": "Scripted practice found the visible checkout error."})
        if 'Order confirmed' in state:
            return json.dumps({"action": "done", "summary": "Scripted practice completed checkout.", "evidence": "Order confirmed", "reasoning": "The current page shows the order confirmation."})
        if target('Accept cookies'):
            return action('click', 'Accept cookies')
        if target('Email'):
            if not re.search(r'type \[\d+\] "Email".* -> ok', history):
                return action('type', 'Email', 'test@example.com')
            if not re.search(r'type \[\d+\] "Password".* -> ok', history):
                return action('type', 'Password', '{{password}}')
            return action('click', 'Sign up' if target('Sign up') else 'Create account')
        if target('Shipping address'):
            if not re.search(r'type \[\d+\] "Shipping address".* -> ok', history):
                return action('type', 'Shipping address', '12 Main Street')
            return action('click', 'Place order' if target('Place order') else 'Confirm order')
        if target('Checkout') or target('Pay now'):
            return action('click', 'Checkout' if target('Checkout') else 'Pay now')
        if target('View cart'):
            if 'Cart (0)' in state:
                return action('click', 'Add to cart' if target('Add to cart') else 'Add')
            return action('click', 'View cart')
        raise LLMError("Scripted practice did not recognize this shop state. No success was claimed.")
