const apiInput = document.getElementById("api");
const keyInput = document.getElementById("key");
const workflowInput = document.getElementById("workflow");
const startButton = document.getElementById("start");
const stopButton = document.getElementById("stop");
const statusBox = document.getElementById("status");

const show = (text) => { statusBox.textContent = text; };

async function load() {
  const saved = await chrome.storage.local.get([
    "nexoraApiUrl", "nexoraApiKey", "nexoraWorkflowName",
    "nexoraRecording", "nexoraEvents"
  ]);
  apiInput.value = saved.nexoraApiUrl || apiInput.value;
  keyInput.value = saved.nexoraApiKey || "";
  workflowInput.value = saved.nexoraWorkflowName || "";
  const active = Boolean(saved.nexoraRecording);
  startButton.disabled = active;
  stopButton.disabled = !active;
  show(active ? `Recording · ${(saved.nexoraEvents || []).length} events` : "Not recording.");
}
void load();

startButton.addEventListener("click", async () => {
  const api = apiInput.value.trim().replace(/\/$/, "");
  const key = keyInput.value.trim();
  const workflowName = workflowInput.value.trim();
  if (!api || !key || !workflowName) {
    show("Enter your API URL, workflow name, and workspace API key first.");
    return;
  }
  try {
    const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    if (!tab?.id || !tab.url?.startsWith("http")) {
      show("Open a normal website tab first.");
      return;
    }
    await chrome.storage.local.set({
      nexoraApiUrl: api,
      nexoraApiKey: key,
      nexoraWorkflowName: workflowName,
      nexoraRecording: true,
      nexoraOrigin: new URL(tab.url).origin,
      nexoraEvents: []
    });
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    await load();
  } catch (error) {
    show(`Could not start observation: ${error instanceof Error ? error.message : "unknown error"}`);
  }
});

stopButton.addEventListener("click", async () => {
  const state = await chrome.storage.local.get([
    "nexoraApiUrl", "nexoraApiKey", "nexoraWorkflowName",
    "nexoraOrigin", "nexoraEvents"
  ]);
  await chrome.storage.local.set({ nexoraRecording: false });
  const tab = (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (tab?.id) chrome.tabs.sendMessage(tab.id, { type: "TESTFLOW_STOP_OBSERVING" }).catch(() => {});
  const events = state.nexoraEvents || [];
  if (events.length < 2) {
    show("Not enough activity to save a workflow. Nothing was uploaded.");
    await load();
    return;
  }
  try {
    const response = await fetch(`${state.nexoraApiUrl}/api/workflows`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": state.nexoraApiKey },
      body: JSON.stringify({
        name: state.nexoraWorkflowName,
        origin: state.nexoraOrigin,
        events
      })
    });
    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`API ${response.status}: ${detail.slice(0, 220)}`);
    }
    await chrome.storage.local.set({ nexoraEvents: [], nexoraOrigin: "" });
    await load();
    show("Workflow saved to Nexora. Review it in your workspace.");
  } catch (error) {
    await load();
    show(`Could not save workflow: ${error instanceof Error ? error.message : "unknown error"}. Recording remains on this device.`);
  }
});
