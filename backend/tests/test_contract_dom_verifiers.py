import json

import pytest

from app.agent.contracts import ContractScope, VerifierCheck
from app.agent.contract_compiler import compile_goal_draft
from app.agent.verifiers import evaluate_verifier, is_registered_verifier


def check(verifier_id, version, params, expected):
    return VerifierCheck(
        verifier_id=verifier_id,
        verifier_version=version,
        parameters_json=json.dumps(params),
        expected_json=json.dumps(expected),
    )


def test_new_dom_verifiers_are_version_pinned():
    for verifier_id in ("element.visible", "element.count", "element.attribute"):
        assert is_registered_verifier(verifier_id, "1")
        assert not is_registered_verifier(verifier_id, "2")


def test_page_title_non_empty_mode():
    assert evaluate_verifier(
        check("page.title.non_empty", "1", {}, True),
        {"title": "Playwright"},
    ).verdict == "supported"
    assert evaluate_verifier(
        check("page.title", "1", {"match": "non_empty"}, True),
        {"title": "   "},
    ).verdict == "contradicted"


def test_element_visibility_requires_unique_observed_target():
    snapshot = {
        "elements": [{
            "semantic_role": "link",
            "accessible_name": "Getting started",
            "visible": True,
        }]
    }
    assert evaluate_verifier(
        check("element.visible", "1", {"role": "link", "accessible_name": "Getting started"}, True),
        snapshot,
    ).verdict == "supported"
    assert evaluate_verifier(
        check("element.visible", "1", {"role": "link", "accessible_name": "Missing"}, True),
        snapshot,
    ).reason_code == "target_not_found"


def test_element_count_and_href_filter_use_observed_inventory():
    snapshot = {
        "elements": [
            {"semantic_role": "link", "accessible_name": "Docs", "href": "https://example.test/docs", "in_navigation": True},
            {"semantic_role": "link", "accessible_name": "Broken", "href": ""},
        ],
        "structures": [{"kind": "heading", "text": "Welcome"}],
    }
    assert evaluate_verifier(
        check("element.count", "1", {"role": "heading", "operator": "at_least"}, 1),
        snapshot,
    ).verdict == "supported"
    assert evaluate_verifier(
        check("element.count", "1", {"role": "link", "operator": "at_least", "require_attribute": "href"}, 1),
        snapshot,
    ).verdict == "supported"


def test_element_attribute_href_is_checked_on_unique_semantic_target():
    snapshot = {
        "elements": [{
            "semantic_role": "link",
            "accessible_name": "Docs",
            "href": "https://example.test/docs",
        }]
    }
    assert evaluate_verifier(
        check("element.attribute", "1", {
            "role": "link", "accessible_name": "Docs", "attribute": "href", "match": "non_empty"
        }, True),
        snapshot,
    ).verdict == "supported"


@pytest.mark.asyncio
async def test_playwright_discovery_goal_compiles_core_page_checks():
    goal = (
        "Open https://playwright.dev/. Verify that the page loads successfully, "
        "the document title is not empty, at least one visible heading is present, "
        "at least one visible main navigation link is present, and main navigation "
        "links have valid, non-empty destinations. "
        "Capture the discovered page title, headings, navigation link text, and destinations as application knowledge."
    )
    draft = await compile_goal_draft(
        goal=goal,
        scope=ContractScope(
            target_origin="https://playwright.dev",
            start_url="https://playwright.dev/",
        ),
    )
    supported = [item for item in draft.requirements if item.support == "supported"]
    assert {item.check.verifier_id for item in supported} >= {
        "page.url", "page.title.non_empty", "element.count"
    }
    assert not any("not checked" in item.display_text.lower() for item in supported)
    assert any(item.check.parameters_json.find('"require_attribute":"href"') >= 0 for item in supported)
    assert all(item.check.parameters_json.find('"navigation_only":true') >= 0 for item in supported if item.check.verifier_id == "element.count" and item.check.parameters_json.find('"role":"link"') >= 0)


@pytest.mark.asyncio
async def test_full_playwright_knowledge_explorer_goal_has_no_unmapped_clauses():
    goal = (
        "Open https://playwright.dev/ and verify the following:\n\n"
        "1. The page loads successfully.\n"
        "2. The document title is not empty.\n"
        "3. At least one visible heading exists.\n"
        "4. At least one visible main navigation link exists.\n"
        "5. Main navigation links have valid, non-empty destinations.\n\n"
        "Application knowledge capture:\n"
        "- Capture the discovered page title.\n"
        "- Capture visible heading text.\n"
        "- Capture main navigation link text and their destination URLs.\n"
        "- Persist these discoveries as application knowledge for the current application.\n\n"
        "Report each verification result separately. Do not silently skip unsupported requirements. "
        "If any requirement cannot be verified deterministically, explain why."
    )
    draft = await compile_goal_draft(
        goal=goal,
        scope=ContractScope(
            target_origin="https://playwright.dev",
            start_url="https://playwright.dev/",
        ),
    )

    unsupported = [item.source_text for item in draft.requirements if item.support != "supported"]
    assert not unsupported, f"Unmapped contract text: {unsupported!r}"
    assert len(draft.requirements) == 5
    assert {item.check.verifier_id for item in draft.requirements} == {
        "page.url", "page.title.non_empty", "element.count"
    }
    element_counts = [
        json.loads(item.check.parameters_json)
        for item in draft.requirements
        if item.check.verifier_id == "element.count"
    ]
    assert any(params.get("role") == "heading" for params in element_counts)
    assert any(params.get("role") == "link" and params.get("navigation_only") is True for params in element_counts)
    assert any(params.get("role") == "link" and params.get("require_attribute") == "href" for params in element_counts)


@pytest.mark.asyncio
async def test_named_link_visibility_and_href_clauses_compile():
    goal = (
        "Verify that the link named 'Getting started' is visible and the link named "
        "'Getting started' has a non-empty href."
    )
    draft = await compile_goal_draft(
        goal=goal,
        scope=ContractScope(target_origin="https://playwright.dev"),
    )
    supported = [item for item in draft.requirements if item.support == "supported"]
    assert {item.check.verifier_id for item in supported} == {
        "element.visible", "element.attribute"
    }
    assert all(item.check.parameters_json.find('"accessible_name":"Getting started"') >= 0 for item in supported)


def test_browser_dom_parser_preserves_navigation_membership():
    from app.browser.dom import parse_elements

    parsed = parse_elements([{
        "role": "link",
        "text": "Docs",
        "href": "https://example.test/docs",
        "inNavigation": True,
        "semanticRole": "link",
        "accessibleName": "Docs",
    }])
    assert parsed[0].in_navigation is True


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "knowledge_directive",
    [
        "Capture the discovered page title, headings, navigation link text,\n"
        "and destinations as application knowledge.",
        "Record the observed page title, headings, navigation link labels,\n"
        "and destinations in application knowledge.",
        "Application knowledge should include the page title, headings,\n"
        "navigation link labels and destinations.",
    ],
)
async def test_multiline_application_knowledge_directives_do_not_become_unsupported_checks(
    knowledge_directive,
):
    goal_prefixes = (
        (
            "Open https://playwright.dev/. Verify that the page loads successfully, "
            "the document title is not empty, at least one visible heading is present, "
            "at least one visible main navigation link is present, and the main navigation "
            "links have valid, non-empty destinations. "
        ),
        (
            "Open https://playwright.dev/.\n"
            "Verify that:\n"
            "1. The page loads successfully.\n"
            "2. The document title is not empty.\n"
            "3. At least one visible heading is present.\n"
            "4. At least one visible main navigation link is present.\n"
            "5. The main navigation links have valid, non-empty destinations.\n"
        ),
    )
    for prefix in goal_prefixes:
        goal = prefix + knowledge_directive
        draft = await compile_goal_draft(
            goal=goal,
            scope=ContractScope(
                target_origin="https://playwright.dev",
                start_url="https://playwright.dev/",
            ),
        )

        unsupported = [item.source_text for item in draft.requirements if item.support != "supported"]
        assert not unsupported, f"Unmapped contract text: {unsupported!r}"
        assert len(draft.requirements) == 5
        assert all(item.support == "supported" for item in draft.requirements)
        assert {item.check.verifier_id for item in draft.requirements} == {
            "page.url",
            "page.title.non_empty",
            "element.count",
        }
        assert all(item.kind != "unmapped" for item in draft.requirements)


@pytest.mark.asyncio
async def test_knowledge_provenance_reporting_is_not_misclassified_as_browser_assertion():
    goal = (
        "Open https://playwright.dev/. "
        "The link named 'Getting started' is visible. "
        "Report whether application knowledge was available. "
        
        "Do not claim application knowledge was used without direct evidence."
    )
    draft = await compile_goal_draft(
        goal=goal,
        scope=ContractScope(
            target_origin="https://playwright.dev",
            start_url="https://playwright.dev/",
        ),
    )

    unsupported = [item.source_text for item in draft.requirements if item.support != "supported"]
    assert not unsupported, f"Unmapped contract text: {unsupported!r}"
    assert len(draft.requirements) == 1
    assert draft.requirements[0].check.verifier_id == "element.visible"
