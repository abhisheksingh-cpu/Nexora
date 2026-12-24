# Security Policy

## Supported versions

Security fixes are made against the latest code on the `main` branch. Older snapshots may not receive security updates.

## Reporting a vulnerability

Please do not open a public issue for an unpatched vulnerability.

Use GitHub's **Report a vulnerability** action in the repository's Security tab to submit a private vulnerability report. Include:
- affected commit or release;
- impact and realistic attack scenario;
- minimal reproduction steps or proof of concept;
- any suggested mitigation.

Do not include real credentials, customer data, or other people's private information in the report unless strictly necessary. If GitHub private vulnerability reporting is unavailable, contact the repository maintainer privately through their verified GitHub profile.

## Response expectations

The maintainer will acknowledge reports as soon as reasonably possible, investigate severity and reproducibility, and coordinate a fix and disclosure timeline with the reporter. No fixed response-time SLA is currently promised.

## Scope

Relevant issues include authentication or authorization bypass, workspace data exposure, server-side request forgery, unsafe browser execution, secret disclosure, and vulnerabilities in the shipped application. Findings in third-party services should be reported to their respective maintainers.
