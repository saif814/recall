import { ApiError, createApiClient } from "./src/api.js";
import { PayloadError, buildPayload } from "./src/payload.js";
import { loadSettings } from "./src/storage.js";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "recall-save-page", title: "Save page to Recall", contexts: ["page"] });
  chrome.contextMenus.create({ id: "recall-save-selection", title: "Save selection to Recall", contexts: ["selection"] });
});

async function flash(text, color) {
  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });
  setTimeout(() => chrome.action.setBadgeText({ text: "" }), 2500);
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    const settings = await loadSettings();
    if (!settings.token) {
      await flash("?", "#9097a2"); // open the popup to sign in
      return;
    }
    const mode = info.menuItemId === "recall-save-selection" ? "selection" : "page";
    const payload = buildPayload({ url: tab?.url ?? info.pageUrl, title: tab?.title ?? "", selectedText: info.selectionText ?? "", tags: [], mode });
    await createApiClient({ baseUrl: settings.apiUrl, getToken: () => settings.token }).saveResource(payload);
    await flash("✓", "#5fb98a");
  } catch (err) {
    if (err instanceof ApiError && err.kind === "duplicate") await flash("=", "#9097a2");
    else if (err instanceof ApiError || err instanceof PayloadError) await flash("!", "#e5625e");
    else await flash("!", "#e5625e");
  }
});
