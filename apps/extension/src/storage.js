// Thin wrapper over chrome.storage.local. The token is stored per-profile, never hardcoded.
const KEYS = ["apiUrl", "token", "email"];
export const DEFAULT_API_URL = "http://localhost:4000";

export async function loadSettings() {
  const stored = await chrome.storage.local.get(KEYS);
  return { apiUrl: stored.apiUrl || DEFAULT_API_URL, token: stored.token || "", email: stored.email || "" };
}

export async function saveSettings(patch) {
  await chrome.storage.local.set(patch);
}

export async function clearSession() {
  await chrome.storage.local.remove(["token", "email"]);
}
