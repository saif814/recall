import { ApiError, createApiClient } from "./src/api.js";
import { PayloadError, buildPayload, normalizeBaseUrl, isHttpUrl } from "./src/payload.js";
import { getActivePage } from "./src/page.js";
import { clearSession, loadSettings, saveSettings } from "./src/storage.js";

const $ = (id) => document.getElementById(id);
let settings;
let page = { url: "", title: "", selectedText: "" };

function setStatus(text, kind = "info") {
  const el = $("status");
  el.textContent = text;
  el.className = kind;
}

function show(view) {
  $("view-login").hidden = view !== "login";
  $("view-save").hidden = view !== "save";
  $("open-settings").hidden = view !== "save";
}

function client() {
  return createApiClient({ baseUrl: settings.apiUrl, getToken: () => settings.token });
}

async function ensurePermission(origin) {
  // The manifest pre-authorizes localhost:4000. Any other server needs an explicit, user-approved permission.
  const pattern = `${origin}/*`;
  if (await chrome.permissions.contains({ origins: [pattern] })) return true;
  return chrome.permissions.request({ origins: [pattern] });
}

async function init() {
  settings = await loadSettings();
  $("api-url").value = settings.apiUrl;
  if (!settings.token) {
    show("login");
    return;
  }
  show("save");
  $("who").textContent = settings.email;
  page = await getActivePage();
  $("page-title").textContent = page.title || "(untitled)";
  $("page-url").textContent = page.url;
  if (page.selectedText) {
    $("selection-box").hidden = false;
    $("selection-text").textContent = page.selectedText.slice(0, 280) + (page.selectedText.length > 280 ? "…" : "");
    $("save-selection").disabled = false;
  }
  if (!isHttpUrl(page.url)) {
    $("save-page").disabled = true;
    setStatus("This page can’t be saved (only http/https pages).", "err");
  }
}

$("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("login-btn").disabled = true;
  setStatus("Signing in…");
  try {
    const apiUrl = normalizeBaseUrl($("api-url").value);
    if (!(await ensurePermission(apiUrl))) throw new PayloadError("Permission to contact that server was not granted");
    settings.apiUrl = apiUrl;
    const res = await createApiClient({ baseUrl: apiUrl, getToken: () => "" }).login($("email").value.trim(), $("password").value);
    settings.token = res.token;
    settings.email = res.user.email;
    await saveSettings({ apiUrl, token: res.token, email: res.user.email });
    $("password").value = "";
    setStatus("");
    await init();
  } catch (err) {
    setStatus(err instanceof ApiError || err instanceof PayloadError ? err.message : "Sign-in failed", "err");
  } finally {
    $("login-btn").disabled = false;
  }
});

async function save(mode) {
  const buttons = [$("save-page"), $("save-selection")];
  buttons.forEach((b) => (b.disabled = true));
  setStatus("Saving…");
  try {
    const payload = buildPayload({ url: page.url, title: page.title, selectedText: page.selectedText, tags: $("tags").value, mode });
    await client().saveResource(payload);
    setStatus(mode === "selection" ? "Selection saved to Recall ✓" : "Page saved to Recall ✓", "ok");
  } catch (err) {
    if (err instanceof ApiError && err.kind === "unauthorized") {
      await clearSession();
      settings.token = "";
      show("login");
      setStatus(err.message, "err");
      return;
    }
    if (err instanceof ApiError && err.kind === "duplicate") setStatus("Already saved in Recall.", "info");
    else setStatus(err instanceof ApiError || err instanceof PayloadError ? err.message : "Could not save", "err");
  } finally {
    $("save-page").disabled = !isHttpUrl(page.url);
    $("save-selection").disabled = !page.selectedText;
  }
}

$("save-page").addEventListener("click", () => void save("page"));
$("save-selection").addEventListener("click", () => void save("selection"));
$("logout").addEventListener("click", async () => {
  await clearSession();
  settings.token = "";
  setStatus("");
  show("login");
});
$("open-settings").addEventListener("click", () => {
  show("login");
  setStatus("Change the server or sign in again.");
});

void init();
