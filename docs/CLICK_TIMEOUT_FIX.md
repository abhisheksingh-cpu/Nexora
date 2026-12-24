# Click timeout recovery

The browser guard previously cancelled an in-flight click when its deadline expired.
That cancellation bypassed navigation reconciliation, so a loaded destination could
be reported as an unknown outcome.

The fix distinguishes an internal operation deadline from user or lease cancellation.
It tracks whether a side-effecting action was dispatched, captures a link's expected
destination where available, avoids Playwright's implicit click-navigation wait, and
performs a bounded read-only reconciliation after an internal deadline. A changed URL,
the expected destination (when known), and a ready document with visible text are
required before the click is recorded as successful.

A click is never repeated during reconciliation. User cancellation, ambiguous outcomes,
missing evidence, and failed durable journal writes remain fail-closed. This confirms
the click/navigation outcome only; the agent must still observe the page and verify the
natural-language goal independently.

Validation is recorded by the automated test suite and CI for this branch. A live
authenticated Wikipedia run was not performed. These changes do not deploy the
Render service; redeploy and repeat the authenticated goal after merging.
