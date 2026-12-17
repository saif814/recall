import type { ContentType } from "./constants";

export interface UserDTO {
  id: string;
  email: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: UserDTO;
}

export type EmbeddingStatus = "none" | "pending" | "ready" | "failed";

/** Shape returned by list endpoints. Never contains the full extracted text. */
export interface ResourceListItem {
  id: string;
  title: string;
  url: string | null;
  domain: string | null;
  description: string;
  contentType: ContentType;
  tags: string[];
  thumbnail: string | null;
  embeddingStatus: EmbeddingStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceDetail extends ResourceListItem {
  extractedText: string;
  selectedText: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}

export type ExtractionStatus = "ok" | "skipped" | "failed" | "blocked";

export interface CreateResourceResponse {
  resource: ResourceDetail;
  extraction: { status: ExtractionStatus; message?: string };
}

export interface ResourceStats {
  total: number;
  byType: Record<string, number>;
}

export interface TagCount {
  tag: string;
  count: number;
}

export type MatchType = "exact" | "tag" | "domain" | "keyword" | "partial" | "semantic";

export interface SearchResult extends ResourceListItem {
  excerpt: string;
  matchType: MatchType;
  matchTypes: MatchType[];
  score: number;
}

export interface SearchResponse {
  query: string;
  results: SearchResult[];
  total: number;
  page: number;
  limit: number;
  semantic: { requested: boolean; used: boolean; reason?: string };
}

export interface SearchStatus {
  semanticEnabled: boolean;
  ollamaReachable: boolean;
  modelAvailable: boolean;
  model: string;
  reason?: string;
  embedded: number;
  total: number;
}

export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}
