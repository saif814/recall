// Minimal API client for the extension. `fetchImpl` is injectable for tests.

export class ApiError extends Error {
  constructor(kind, message, status = 0, details) {
    super(message);
    this.name = "ApiError";
    /** "network" | "unauthorized" | "duplicate" | "validation" | "rate_limited" | "server" */
    this.kind = kind;
    this.status = status;
    this.details = details;
  }
}

export function createApiClient({ baseUrl, getToken, fetchImpl = (...args) => fetch(...args), timeoutMs = 20000 }) {
  async function request(method, path, body, { auth = true } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (auth) {
      const token = await getToken();
      if (!token) throw new ApiError("unauthorized", "Please sign in first", 401);
      headers.Authorization = `Bearer ${token}`;
    }
    let res;
    try {
      res = await fetchImpl(`${baseUrl}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
      throw new ApiError("network", timedOut ? "The Recall server took too long to respond" : `Cannot reach the Recall server at ${baseUrl}`);
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      /* empty or non-JSON body */
    }
    if (res.ok) return data;

    const message = data?.error?.message ?? `Request failed (${res.status})`;
    if (res.status === 401) throw new ApiError("unauthorized", auth ? "Your session expired. Please sign in again." : message, 401);
    if (res.status === 409 && data?.error?.code === "DUPLICATE_RESOURCE") throw new ApiError("duplicate", "Already saved in Recall", 409, data.error.details);
    if (res.status === 400) throw new ApiError("validation", data?.error?.details?.[0]?.message ?? message, 400, data?.error?.details);
    if (res.status === 429) throw new ApiError("rate_limited", message, 429);
    throw new ApiError("server", message, res.status);
  }

  return {
    login: (email, password) => request("POST", "/auth/login", { email, password }, { auth: false }),
    me: () => request("GET", "/auth/me"),
    saveResource: (payload) => request("POST", "/resources", payload),
  };
}
