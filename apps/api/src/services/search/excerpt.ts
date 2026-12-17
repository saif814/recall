import { collapseWhitespace } from "../../utils/text";
import { tokenVariants } from "./tokenize";

function window(text: string, index: number, maxLen: number): string {
  let start = Math.max(0, index - 60);
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space !== -1 && space - start < 20) start = space + 1;
  }
  let end = Math.min(text.length, start + maxLen);
  if (end < text.length) {
    const lastSpace = text.lastIndexOf(" ", end);
    if (lastSpace > start + maxLen * 0.6) end = lastSpace;
  }
  const snippet = collapseWhitespace(text.slice(start, end));
  return `${start > 0 ? "… " : ""}${snippet}${end < text.length ? " …" : ""}`;
}

/**
 * Picks the most relevant snippet: the first source that contains one of the query tokens (centered on
 * the earliest hit), otherwise the beginning of the first non-empty source.
 */
export function buildExcerpt(sources: Array<string | undefined | null>, tokens: string[], maxLen = 240): string {
  const texts = sources.filter((s): s is string => typeof s === "string" && s.trim().length > 0);
  if (texts.length === 0) return "";
  const needles = tokens.flatMap(tokenVariants).map((t) => t.toLowerCase());
  for (const text of texts) {
    const lower = text.toLowerCase();
    let best = -1;
    for (const needle of needles) {
      const i = lower.indexOf(needle);
      if (i >= 0 && (best === -1 || i < best)) best = i;
    }
    if (best >= 0) return window(text, best, maxLen);
  }
  return window(texts[0]!, 0, maxLen);
}
