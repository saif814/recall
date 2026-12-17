/** Reads the active tab's URL/title and any selected text (requires the activeTab permission). */
export async function getActivePage() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { url: "", title: "", selectedText: "" };
  let selectedText = "";
  try {
    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => String(window.getSelection?.() ?? ""),
    });
    selectedText = (result?.result ?? "").trim();
  } catch {
    // chrome:// pages, the Web Store and PDF viewers cannot be scripted. Saving the URL still works where allowed.
  }
  return { url: tab.url ?? "", title: tab.title ?? "", selectedText };
}
