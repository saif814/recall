export const CONTENT_TYPES = ["website", "article", "video", "repository", "note", "selection"] as const;
export type ContentType = (typeof CONTENT_TYPES)[number];

export const LIMITS = {
  titleMax: 300,
  descriptionMax: 2000,
  selectedTextMax: 20_000,
  noteBodyMax: 50_000,
  extractedTextMax: 50_000,
  tagMax: 40,
  tagsPerResource: 20,
  urlMax: 2048,
  passwordMin: 8,
  // bcrypt only uses the first 72 bytes of a password.
  passwordMax: 72,
  searchQueryMax: 200,
} as const;

export const SORT_OPTIONS = ["newest", "oldest", "title"] as const;
export type SortOption = (typeof SORT_OPTIONS)[number];

export const SEARCH_MODES = ["auto", "keyword", "semantic"] as const;
export type SearchMode = (typeof SEARCH_MODES)[number];
