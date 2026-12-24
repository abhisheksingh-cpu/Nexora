# Provider recovery and Stop task patch

Apply over Nexora-finished-patch.zip baseline. Stop the server, back up your project, extract this patch into the project root, then run run-nexora-windows.ps1 -Rebuild. Restarting loads the backend changes; rebuilding updates both Stop controls.

Changes:
- Primary provider now makes up to three attempts, with 3-second and 6-second exponential waits plus jitter. The existing overall deadline still bounds requests. Permanent failures do not retry. Persistent outages still terminate without a pass.
- Provider failures show concise incomplete-task messages instead of raw exception payloads. Quota exhaustion is distinguished from transient unavailability.
- Action reasoning accepts up to 1,500 characters rather than 300, avoiding unnecessary re-requests for moderately long explanations. Other action validation remains unchanged.
- Stop task appears in both the header and fixed composer during active runs, including approvals. Cancellation is not disabled by unrelated submission/approval requests. Duplicate clicks during cancellation are prevented. Reject remains separate.

Validation: 43 backend regression tests passed; 19 frontend tests passed; production build passed. Local browser checks at 1366x650 and 390x740 confirmed the composer Stop control is enabled and sends one cancellation request, using mocked active-run streaming and cancellation responses. Live Gemini overload recovery and native Windows were not executed here. No guarantee of provider availability or zero defects.

Acceptance: start a task, click composer Stop during an active run, and confirm the run settles stopped with evidence preserved. Retry a task during temporary provider overload and inspect the backend retry logs. After persistent failure, expect an incomplete-task message, never PASSED.
