"""Conservative deterministic extraction for explicit page-title and section targets."""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Any

_QUOTED = r"""(?:"(?P<dq>[^"\n]+)"|'(?P<sq>[^'\n]+)'|“(?P<tq>[^”\n]+)”)"""
_TITLE_PREFIX = r"(?:(?:and\s+)?(?:verify|check|confirm)\s+(?:that\s+)?|(?:and\s+)?that\s+)?(?:the\s+)?"
_TITLE_PATTERNS = (
    (re.compile(rf"\b{_TITLE_PREFIX}(?:page\s+|document\s+)?title\s+(?:is|equals|should\s+be|must\s+be)\s+(?:exactly\s+)?{_QUOTED}", re.IGNORECASE), "exact"),
    (re.compile(rf"\b{_TITLE_PREFIX}(?:page\s+|document\s+)?title\s+(?:contains|includes)\s+{_QUOTED}", re.IGNORECASE), "contains"),
)
_NAVIGATION_PATTERNS = (
    (re.compile(rf"\b(?:page|article)\s+titled\s+{_QUOTED}", re.IGNORECASE), "page.title", "contains"),
    (re.compile(rf"\b(?:guide\s+)?section\s+(?:titled\s+)?{_QUOTED}", re.IGNORECASE), "element.text", "exact"),
)
_BOUNDARY = r"(?=\s+\b(?:and|but|or|then|stop|capture|report)\b|[.!?,;\n]|$)"
_PLAIN_VALUE = r"""(?P<plain>[^.!?,;\n"'“”‘’]+?)"""
_PLAIN_PATTERNS = (
    (re.compile(r"\b(?:the\s+)?document\s+title\s+(?:is\s+)?not\s+empty\b", re.IGNORECASE), "page.title.non_empty", "non_empty"),
    (re.compile(r"\bat\s+least\s+one\s+visible\s+heading\s+(?:is\s+)?(?:present|exists?)\b", re.IGNORECASE), "element.count", "heading"),
    (re.compile(r"\bat\s+least\s+one\s+visible\s+(?:main\s+)?navigation\s+link\s+(?:is\s+)?(?:present|exists?)\b", re.IGNORECASE), "element.count", "navigation_link"),
    (re.compile(r"\b(?:the\s+)?(?:main\s+)?navigation\s+links?\s+have\s+valid,?\s+non-empty\s+destinations\b", re.IGNORECASE), "element.count", "navigation_href"),
    (re.compile(rf"\b(?:the\s+)?(?:visible\s+)?(?:link|button|heading)\s+(?:named\s+)?{_QUOTED}\s+(?:is\s+)?visible\b", re.IGNORECASE), "element.visible", "visible"),
    (re.compile(rf"\b(?:the\s+)?link\s+(?:named\s+)?{_QUOTED}\s+has\s+(?:a\s+)?non-empty\s+href\b", re.IGNORECASE), "element.attribute", "non_empty_href"),
    (re.compile(r"\b(?:the\s+)?(?:introductory\s+)?(?:documentation\s+)?content\s+(?:(?:is|appears|becomes)\s+(?:successfully\s+)?(?:displayed|visible|shown)|(?:must|should)\s+be\s+(?:visible|displayed|shown))\b", re.IGNORECASE), "page.content", "present"),
    (re.compile(r"\b(?:the\s+)?"+_QUOTED+r"\s+click\s+action\s+(?:must|should)\s+be\s+successfully\s+executed\b", re.IGNORECASE), "action.executed", "present"),
    (re.compile(rf"\b(?:verify\s+that\s+)?click(?:ing)?\s+(?:on\s+)?(?:the\s+)?{_QUOTED}(?:\s+(?P<target_kind>link|button)(?:\s+or\s+(?:link|button))?)?(?:\s+navigates?\b[^.;\n]*)?", re.IGNORECASE), "action.executed", "present"),
    # Unquoted title assertions are supported only when a clause boundary makes
    # the expected value unambiguous.
    (re.compile(r"\b(?:page\s+|document\s+)?title\s+(?:is|equals|should\s+be|must\s+be)\s+" + _PLAIN_VALUE + _BOUNDARY, re.IGNORECASE), "page.title", "exact"),
    (re.compile(r"\b(?:page\s+|document\s+)?title\s+(?:contains|includes)\s+" + _PLAIN_VALUE + _BOUNDARY, re.IGNORECASE), "page.title", "contains"),
    (re.compile(r"\b(?:(?:and\s+)?that\s+the\s+)?(?:main\s+)?(?:page\s+)?heading\s+is\s+exactly\s+" + _QUOTED, re.IGNORECASE), "element.text", "exact"),
    (re.compile(r"\b(?:verify that\s+)?(?:the\s+)?(?:browser\s+)?(?:navigate|navigates|navigated|lands)\s+(?:to|at|on)\s+(?P<plain>https?://[^\s\"'<>]+)", re.IGNORECASE), "page.url", "exact"),
    (re.compile(r"\b(?:the\s+)?(?:browser\s+)?(?:navigate|navigates|navigated|lands)\s+to\s+the\s+path\s+" + _QUOTED, re.IGNORECASE), "page.url", "path"),
    (re.compile(r"\b(?:the\s+)?(?:browser\s+)?(?:url\s+)?path\s+(?:must|should)\s+be\s+(?:exactly|equal\s+to)\s+" + _QUOTED, re.IGNORECASE), "page.url", "path"),
    (re.compile(r"\b(?:(?:and\s+)?that\s+the\s+)?(?:main\s+)?(?:page\s+)?heading\s+(?:is|contains|includes)\s+" + _PLAIN_VALUE + _BOUNDARY, re.IGNORECASE), "element.text", "contains"),
    (re.compile(r"\b(?:page|article)\s+titled\s+" + _PLAIN_VALUE + _BOUNDARY, re.IGNORECASE), "page.title", "contains"),
    (re.compile(r"\b(?:guide\s+)?section\s+(?:titled\s+)?" + _PLAIN_VALUE + _BOUNDARY, re.IGNORECASE), "element.text", "exact"),
)


@dataclass(frozen=True)
class ExtractedRequirement:
    verifier_id: str
    verifier_version: str
    parameters: dict[str, Any]
    expected: Any
    start: int
    end: int


def _normalize(value: str) -> str:
    return " ".join(unicodedata.normalize("NFC", value).split()).strip()


def extract_requirements(goal: str) -> list[ExtractedRequirement]:
    """Extract positive, explicit page-title and section-heading checks."""
    found: list[ExtractedRequirement] = []
    occupied: list[tuple[int, int]] = []
    patterns = [(p, "page.title", mode) for p, mode in _TITLE_PATTERNS]
    patterns.extend(_NAVIGATION_PATTERNS)
    patterns.extend(_PLAIN_PATTERNS)

    for pattern, verifier_id, mode in patterns:
        for match in pattern.finditer(goal):
            start, end = match.span()
            prefix = re.split(r"[.!?;,\n]|\b(?:and|but|or)\b", goal[:start], flags=re.IGNORECASE)[-1]
            assertion = goal[start:end]
            suffix = goal[end:]
            # Quoted labels are data, not instructions: "Not Found" is a
            # legitimate expected title. Keep actual surrounding negation gated.
            negation_text = re.sub(_QUOTED, "", prefix + " " + assertion)
            negated = re.search(r"\b(?:not|never|without|avoid|don't|do\s+not)\b", negation_text, re.IGNORECASE)
            positive_non_empty_title = (
                verifier_id == "page.title.non_empty"
                and mode == "non_empty"
                and re.search(r"\bnot\s+empty\b", assertion, re.IGNORECASE)
            )
            if negated and not positive_non_empty_title:
                continue
            if re.match(r"\s+or\b", suffix, re.IGNORECASE):
                continue
            if any(start < b and end > a for a, b in occupied):
                continue
            groups = match.groupdict()
            raw = groups.get("dq") or groups.get("sq") or groups.get("tq") or groups.get("plain") or ""
            expected = True if verifier_id in {"page.content", "action.executed", "element.visible", "element.attribute"} or (verifier_id == "page.title.non_empty" and mode == "non_empty") else (1 if verifier_id == "element.count" else _normalize(raw))
            if verifier_id == "page.url":
                expected = expected.rstrip(".,;!?")
            if not expected or (groups.get("plain") is not None and len(expected) > 100):
                continue
            verifier_version = "2" if verifier_id == "element.text" else "1"
            parameters = {"match": mode}
            if verifier_id == "page.content":
                parameters = {"min_chars": 80, "min_lines": 2}
            if verifier_id == "page.title.non_empty" and mode == "non_empty":
                parameters = {"match": "non_empty"}
            if verifier_id == "element.count":
                parameters = {"role": "heading" if mode == "heading" else "link", "operator": "at_least"}
                if mode in {"navigation_link", "navigation_href"}:
                    parameters["navigation_only"] = True
                if mode == "navigation_href":
                    parameters["require_attribute"] = "href"
            if verifier_id in {"element.visible", "element.attribute"}:
                raw_name = _normalize(raw)
                role_match = re.search(r"\b(link|button|heading)\b", goal[start:end], re.IGNORECASE)
                parameters = {"role": role_match.group(1).lower() if role_match else "link", "accessible_name": raw_name}
                if verifier_id == "element.attribute":
                    parameters.update({"attribute": "href", "match": "non_empty"})
            if verifier_id == "action.executed":
                parameters = {"action": "click", "target_label": _normalize(raw), "target_roles": ["link", "button"]}
            if verifier_id == "element.text":
                parameters.update({"role": "heading", "accessible_name": expected})
            found.append(ExtractedRequirement(verifier_id, verifier_version, parameters, expected, start, end))
            occupied.append((start, end))

    return sorted(found, key=lambda item: item.start)
