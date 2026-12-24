from app.agent.verdict import display_action_reasoning


def test_done_does_not_publish_unverified_model_claim():
    result = display_action_reasoning('done', 'The simple text-based layout is easy to use.')
    assert 'easy to use' not in result
    assert 'Unsupported requirements remain unverified' in result


def test_bug_report_is_not_presented_as_confirmed():
    result = display_action_reasoning('report_bug', 'This is definitely broken.')
    assert 'definitely broken' not in result
    assert 'suspected' in result
    assert 'Independent verification' in result


def test_non_terminal_action_keeps_useful_explanation():
    assert display_action_reasoning('click', 'Open the cart.') == 'Open the cart.'
