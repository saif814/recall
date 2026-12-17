import type { MatchType } from "@recall/shared";

/** All relevance signals that can be available for one candidate resource. */
export interface Signals {
  /** Title equals the query (ignoring case/punctuation). */
  exactTitle: boolean;
  /** Share (0..1) of query tokens that occur in the title. */
  titleFrac: number;
  /** Share (0..1) of query tokens that exactly equal a tag. */
  tagExactFrac: number;
  /** Share (0..1) of query tokens that are a substring of a tag (and not already exact). */
  tagPartialFrac: number;
  domainMatch: boolean;
  /** MongoDB $text score divided by the best $text score in this result set, or null if no text hit. */
  textScore: number | null;
  /** Cosine similarity between query and resource embedding, or null if not available. */
  cosine: number | null;
}

export const WEIGHTS = {
  exactTitle: 20,
  title: 4,
  tagExact: 4,
  tagPartial: 1.5,
  domain: 3,
  text: 5,
  semantic: 6,
} as const;

const PRIORITY: MatchType[] = ["exact", "tag", "domain", "keyword", "partial", "semantic"];

export function semanticStrength(cosine: number | null, minCosine: number): number {
  if (cosine === null || cosine < minCosine) return 0;
  const span = 1 - minCosine;
  const scaled = span <= 0 ? 1 : Math.min(1, Math.max(0, (cosine - minCosine) / span));
  // Anything above the threshold gets a floor so it is never ranked as "no signal".
  return 0.15 + 0.85 * scaled;
}

/**
 * Combines all available signals into a single relevance score (weighted sum) and reports which kinds of
 * match contributed. Keeping this a pure function makes the ranking behaviour easy to test and tune.
 */
export function scoreSignals(s: Signals, minCosine: number): { score: number; matchTypes: MatchType[] } {
  const semantic = semanticStrength(s.cosine, minCosine);
  const score =
    (s.exactTitle ? WEIGHTS.exactTitle : 0) +
    s.titleFrac * WEIGHTS.title +
    s.tagExactFrac * WEIGHTS.tagExact +
    s.tagPartialFrac * WEIGHTS.tagPartial +
    (s.domainMatch ? WEIGHTS.domain : 0) +
    (s.textScore ?? 0) * WEIGHTS.text +
    semantic * WEIGHTS.semantic;

  const found = new Set<MatchType>();
  if (s.exactTitle) found.add("exact");
  if (s.tagExactFrac > 0) found.add("tag");
  if (s.domainMatch) found.add("domain");
  if (s.textScore !== null && s.textScore > 0) found.add("keyword");
  if (s.titleFrac > 0 || s.tagPartialFrac > 0) found.add("partial");
  if (semantic > 0) found.add("semantic");

  return { score, matchTypes: PRIORITY.filter((t) => found.has(t)) };
}
