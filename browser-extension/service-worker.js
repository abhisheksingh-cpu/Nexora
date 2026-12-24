chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type !== "TESTFLOW_OBSERVED_EVENT" || !sender.tab?.id) return;
  chrome.storage.local.get(["nexoraRecording", "nexoraEvents"], (state) => {
    if (!state.nexoraRecording) return;
    const events = Array.isArray(state.nexoraEvents) ? state.nexoraEvents : [];
    if (events.length >= 100) return;
    const event = message.event;
    if (!event || !["navigate", "click", "submit"].includes(event.kind)) return;
    try {
      const url = new URL(event.url);
      if (!["http:", "https:"].includes(url.protocol)) return;
      url.search = "";
      url.hash = "";
      events.push({
        kind: event.kind,
        url: url.toString(),
        label: String(event.label || "").slice(0, 160),
        role: String(event.role || "").slice(0, 40),
        timestamp: new Date().toISOString()
      });
      chrome.storage.local.set({ nexoraEvents: events });
    } catch { /* Ignore malformed page URLs. */ }
  });
});
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== "complete" || !tab.url?.startsWith("http")) return;
  const state = await chrome.storage.local.get(["nexoraRecording", "nexoraOrigin"]);
  if (!state.nexoraRecording) return;
  try {
    if (new URL(tab.url).origin !== state.nexoraOrigin) return;
    await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
  } catch { /* The tab may not be scriptable (for example, a browser-internal page). */ }
});
