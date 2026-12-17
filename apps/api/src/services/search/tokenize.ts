const STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "for", "from", "has", "have", "how", "i", "in",
  "is", "it", "its", "me", "my", "of", "on", "or", "that", "the", "their", "there", "this", "to", "was",
  "were", "what", "when", "where", "which", "who", "why", "with", "about", "article", "saved", "find",
  "show", "some", "any", "into", "over", "than", "then", "them", "they", "you", "your", "one", "can",
  "could", "would", "should", "did", "does", "do", "making", "make", "made", "read", "looking", "remember",
]);

const MAX_TOKENS = 8;

/** Lowercases and strips punctuation so titles and queries can be compared loosely. */
export function normalizeForCompare(input: string): string {
  return input.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/**
 * Splits a natural-language query into the meaningful words used for partial/prefix matching.
 * Falls back to all words when the query consists only of stop words.
 */
export function tokenize(query: string): string[] {
  const words = (query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}.+#_-]*/gu) ?? [])
    .map((w) => w.replace(/[.\-_]+$/g, ""))
    .filter((w) => w.length >= 2);
  const unique = Array.from(new Set(words));
  const meaningful = unique.filter((w) => !STOPWORDS.has(w));
  return (meaningful.length > 0 ? meaningful : unique).slice(0, MAX_TOKENS);
}

/** Crude inflection variants so "queries" can highlight/match "query" in excerpts. */
export function tokenVariants(token: string): string[] {
  const out = new Set([token]);
  if (token.length >= 5) {
    if (token.endsWith("ies")) out.add(`${token.slice(0, -3)}y`);
    if (token.endsWith("es")) out.add(token.slice(0, -2));
    if (token.endsWith("s")) out.add(token.slice(0, -1));
    if (token.endsWith("ing")) out.add(token.slice(0, -3));
    if (token.endsWith("ed")) out.add(token.slice(0, -2));
  }
  return Array.from(out).filter((v) => v.length >= 3 || v === token);
}
