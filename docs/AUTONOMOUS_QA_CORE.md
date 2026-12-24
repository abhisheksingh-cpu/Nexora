# Autonomous QA Core

## Product model

Nexora accepts a user objective and lets the agent determine the browser strategy. The agent is not expected to follow a developer-authored click sequence. It observes the current application, plans the next safe action, executes it, evaluates the new state, and replans when the evidence changes.

The user objective remains authoritative. Dynamic planning changes the route to the objective, not the acceptance criteria.

## Planning contract

Each planner response includes a semantic task plan and a browser action.

- Existing objective IDs must remain present for the life of the run.
- Existing user objective acceptance criteria are immutable.
- The agent may revise an objective's intent and target when new observations make a different strategy more appropriate.
- The agent may append bounded, explicitly marked `discovered` objectives to capture useful coverage found during exploration.
- New objectives cannot be introduced as user requirements.
- Numeric browser element references never enter the semantic plan; they are valid only for the current observation.
- The action parser still validates action shape, current element references, action budgets, and browser safety before execution.

The plan is advisory execution state. It is not a source of truth for a passing verdict.

## Execution loop

1. Observe the live page and capture DOM, text, structure, URL, title, and screenshot evidence.
2. Load previously learned application context as advisory information; revalidate it against the current page.
3. Ask the configured model to revise the semantic plan and select the next action.
4. Validate the action against the current observation and deterministic policy boundaries.
5. Execute one page-changing action and observe the resulting page before selecting another target.
6. On failure, discard the stale action plan, classify the failure, and replan from a fresh observation.
7. Persist the current plan and execution checkpoint where the selected engine supports it.
8. Finish only after an independent verifier supports the requested outcome; otherwise return an inconclusive or failed result with the missing evidence.

## Deterministic guarantees

Autonomy does not remove system guarantees. The following remain deterministic:

- User-provided acceptance criteria cannot be weakened by the model.
- Browser actions must use current, observed targets.
- Navigation remains subject to allowed-domain and SSRF checks.
- Configured consequential actions remain behind human approval.
- Credential placeholders are substituted by the runtime and secret values are not placed in prompts, events, or checkpoints.
- Step, timeout, retry, and resource limits remain enforced.
- An LLM completion statement is never sufficient evidence for a passing result.

## Engine parity

Both the legacy loop and LangGraph engine consume the same semantic-plan evolution rules. The LangGraph state and loop checkpoint persist the latest accepted plan, and both emit `semantic_plan_revised` events when the agent adapts its strategy or adds discovered objectives.

## Scope

This change makes planning adaptive; it does not claim that every website can be explored or tested without limits. Authentication, CAPTCHAs, bot protections, inaccessible controls, irreversible actions, and ambiguous expected behavior still require explicit inputs, approval, or an inconclusive result.