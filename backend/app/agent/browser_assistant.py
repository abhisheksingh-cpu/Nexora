"""Browser-assistant policy: actions and observations are never QA passes."""
import re
from app.models.agent import Outcome


def resolve_assistant_url(goal: str) -> str:
    sites = {
        "youtube": "https://www.youtube.com/",
        "amazon": "https://www.amazon.com/",
        "amazon.in": "https://www.amazon.in/",
    }
    matches = [url for name, url in sites.items() if re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", goal, re.I)]
    if "amazon.in" in goal.lower():
        matches = [url for url in matches if url != sites["amazon"]]
    if len(set(matches)) != 1:
        raise ValueError("Enter an explicit Website URL, or name exactly one supported starting site: YouTube, Amazon, or Amazon.in.")
    return matches[0]


def assistant_goal(goal: str) -> str:
    return ("BROWSER ASSISTANT: inspect public pages, not a QA test. Use observed facts only. Respect approvals and site protection. No purchases, messages, publishing or deletion without explicit approval. Address all deliverables before finishing. Use numbered lists or tables for counted items, include requested attributes and recommendations. Mark missing details 'not shown' and disclose blocked or unfinished work. User request: " + goal.strip())


def assistant_outcome(outcome: Outcome, *, finished: bool) -> Outcome:
    if outcome.status in {"error", "cancelled"}:
        return outcome
    # This legacy run status deliberately remains non-passing. The assistant UI
    # uses the typed reason code instead of misrepresenting an AI report as QA.
    finished = finished and outcome.reason_code not in {"assistant_incomplete", "assistant_limited"}
    code = "assistant_inspection_finished" if finished else (outcome.reason_code if outcome.reason_code in {"assistant_incomplete", "assistant_limited"} else "assistant_stopped")
    summary = ("Browser inspection finished. " if finished else "Could not complete the requested task. " if code == "assistant_limited" else "Browser task stopped before finishing. ")
    summary += "This is an AI observation, not a verified QA verdict. Review the steps and screenshots.\n\nAI report (unverified):\n" + outcome.summary
    return outcome.model_copy(update={"status": "inconclusive", "reason_code": code, "summary": summary[:6000], "requirement_results": [], "bug": None})


_NUMBER_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10}


def assistant_report_limitation(summary: str) -> bool:
    """Recognize a disclosed obstacle, not proof that the obstacle exists."""
    return bool(re.search(
        r"\b(?:captcha|blocked|unable to|could not|couldn't|cannot|not enough|fewer than)\b"
        r"|\b(?:no|does not (?:contain|list|show)|doesn't (?:contain|list|show))\s+(?:matching\s+|qualifying\s+|wireless\s+)?(?:products?|keyboards?|results?|items?|prices?|ratings?)\b"
        r"|\b(?:products?|keyboards?|results?|items?)\s+(?:are\s+)?(?:not (?:listed|shown|available|found)|unavailable)\b",
        summary, re.I,
    ))


def assistant_report_gaps(goal: str, summary: str) -> list[str]:
    """Conservative report-format checks, never verification of website facts.

    Handles explicit counted lists and comparisons. Unrecognized requests are
    left to human review; a clean result does not certify task success.
    """
    request = goal.rsplit("User request: ", 1)[-1]
    number = r"(?:[1-9]|10|one|two|three|four|five|six|seven|eight|nine|ten)"
    counts = re.findall(r"\b(?:compare|list|report|first)\s+(?:the\s+first\s+)?(" + number + r")\b", request, re.I)
    required = max([_NUMBER_WORDS.get(n.lower(), int(n) if n.isdigit() else 0) for n in counts], default=0)
    text = summary.strip()
    # A disclosed block or unavailable results should be surfaced as incomplete,
    # rather than forcing repeated attempts to bypass a protection or invent data.
    disclosed = assistant_report_limitation(text)
    if disclosed:
        return ["The report discloses blocked or incomplete work; review the limitation instead of treating it as finished."]
    gaps = []
    if not text:
        gaps.append("No report was provided.")
    if required > 1:
        numbered = set(re.findall(r"(?m)^\s*(\d{1,2})[.)]\s+\S", text))
        bullets = re.findall(r"(?m)^\s*[-*•]\s+\S", text)
        headings = re.findall(r"(?m)^\s*#{1,4}\s+(?:Product|Item|Option)\s+\S", text, re.I)
        table = [line for line in text.splitlines() if line.strip().startswith("|") and line.count("|") >= 3 and not re.match(r"^[\s|:\-]+$", line)]
        rows = max(len(numbered), len(bullets), len(headings), max(0, len(table) - 1))
        if rows < required:
            gaps.append(f"The report needs {required} separately listed items; only {rows} structured items were found.")
    if re.search(r"\bcompar(?:e|ison)\b", request, re.I):
        fields = {
            "price": (r"\bprices?\b", r"[₹$€£]|\b(?:price|INR|USD|not shown)\b"),
            "rating": (r"\bratings?\b", r"\b(?:rating|stars?|not shown)\b"),
            "connection type": (r"\bconnection\s+types?\b", r"\b(?:connection|Bluetooth|USB|2\.4|wired|not shown)\b"),
        }
        for label, (wanted, present) in fields.items():
            if re.search(wanted, request, re.I) and not re.search(present, text, re.I):
                gaps.append(f"The requested {label} information is missing.")
    if re.search(r"\brecommend\b", request, re.I) and not re.search(r"\b(?:recommend|recommendation|choose|best choice|my pick|prefer)\b", text, re.I):
        gaps.append("The requested recommendation is missing.")
    if disclosed:
        gaps.append("The report discloses blocked or incomplete work; review the limitation instead of treating it as finished.")
    return gaps


def assistant_completion_feedback(gaps: list[str]) -> str:
    return ("Your proposed final report is incomplete: " + " ".join(gaps)
            + " Continue collecting the missing information using observed browser content, then return a numbered list or table. "
            "Do not invent facts or bypass protections. If blocked, report the limitation and collected details explicitly.")
