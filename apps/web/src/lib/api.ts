import type {
  AuthResponse,
  CreateResourceRequest,
  CreateResourceResponse,
  Paginated,
  ResourceDetail,
  ResourceListItem,
  ResourceStats,
  SearchMode,
  SearchResponse,
  SearchStatus,
  SortOption,
  TagCount,
  UserDTO,
} from "@recall/shared";

const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:4000").replace(/\/+$/, "");
const TOKEN_KEY = "recall.token";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// The token lives in localStorage so a refresh keeps the session. Trade-off: it is readable by any script on
// this origin, which is why the app renders all stored content as text and ships a strict CSP-friendly bundle.
let token: string | null = null;
try {
  token = localStorage.getItem(TOKEN_KEY);
} catch {
  token = null;
}

export const getToken = () => token;
export function setToken(next: string | null) {
  token = next;
  try {
    if (next) localStorage.setItem(TOKEN_KEY, next);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable (private mode): keep the token in memory only */
  }
}

let onUnauthorized: (() => void) | null = null;
export function setUnauthorizedHandler(fn: (() => void) | null) {
  onUnauthorized = fn;
}

type Query = Record<string, string | number | undefined | null>;

async function request<T>(method: string, path: string, opts: { body?: unknown; query?: Query } = {}): Promise<T> {
  const url = new URL(`${API_URL}/api${path}`);
  for (const [key, value] of Object.entries(opts.query ?? {})) {
    if (value !== undefined && value !== null && value !== "") url.searchParams.set(key, String(value));
  }
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiError(0, "NETWORK", "Cannot reach the Recall server. Check that the API is running and try again.");
  }
  if (res.status === 204) return undefined as T;

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* non-JSON body */
  }
  if (!res.ok) {
    if (res.status === 401 && token) onUnauthorized?.();
    throw new ApiError(res.status, data?.error?.code ?? "ERROR", data?.error?.message ?? res.statusText ?? "Request failed", data?.error?.details);
  }
  return data as T;
}

export interface ListParams {
  page?: number;
  limit?: number;
  type?: string;
  tag?: string;
  q?: string;
  sort?: SortOption;
}
export interface SearchParams {
  q: string;
  page?: number;
  limit?: number;
  type?: string;
  tag?: string;
  mode?: SearchMode;
}

export const api = {
  register: (email: string, password: string) => request<AuthResponse>("POST", "/auth/register", { body: { email, password } }),
  login: (email: string, password: string) => request<AuthResponse>("POST", "/auth/login", { body: { email, password } }),
  me: () => request<{ user: UserDTO }>("GET", "/auth/me"),
  logout: () => request<void>("POST", "/auth/logout"),

  listResources: (params: ListParams) => request<Paginated<ResourceListItem>>("GET", "/resources", { query: { ...params } }),
  getResource: (id: string) => request<{ resource: ResourceDetail }>("GET", `/resources/${encodeURIComponent(id)}`),
  createResource: (body: CreateResourceRequest) => request<CreateResourceResponse>("POST", "/resources", { body }),
  updateResource: (id: string, body: { title?: string; description?: string; tags?: string[]; noteBody?: string }) =>
    request<{ resource: ResourceDetail }>("PATCH", `/resources/${encodeURIComponent(id)}`, { body }),
  deleteResource: (id: string) => request<void>("DELETE", `/resources/${encodeURIComponent(id)}`),
  stats: () => request<ResourceStats>("GET", "/resources/stats"),

  tags: () => request<{ tags: TagCount[] }>("GET", "/tags"),
  renameTag: (tag: string, name: string) => request<{ updated: number }>("PATCH", `/tags/${encodeURIComponent(tag)}`, { body: { name } }),
  deleteTag: (tag: string) => request<{ updated: number }>("DELETE", `/tags/${encodeURIComponent(tag)}`),

  search: (params: SearchParams) => request<SearchResponse>("GET", "/search", { query: { ...params } }),
  searchStatus: () => request<SearchStatus>("GET", "/search/status"),
  reindex: () => request<{ queued: number }>("POST", "/search/reindex"),
};
