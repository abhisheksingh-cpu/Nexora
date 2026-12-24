# Browser extension

The optional Manifest V3 extension in `browser-extension/` records a limited interaction trace and saves it to a Nexora workspace.

## Install
1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Select **Load unpacked** and choose this repository's `browser-extension` directory.
4. Open the extension popup on a site you are authorized to test.
5. Configure the Nexora API URL, workflow name, and workspace API key.
6. Start observation, perform the workflow, then stop and review before saving.

## Data handling
The extension records navigation, clicks, accessible labels, and selected form-submit metadata. It is designed to avoid capturing typed values and common credential/payment fields, but these checks cannot recognize every custom widget. Do not record sessions containing credentials, personal data, or payment information.

Observation is user-initiated and limited to the starting origin. Review a recorded workflow before launching a QA run. A trace is a hint, not a trusted test script.
