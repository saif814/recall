import { describe, expect, it } from "vitest";
import { buildExcerpt } from "../src/services/search/excerpt";
import { WEIGHTS, scoreSignals, semanticStrength, type Signals } from "../src/services/search/ranking";
import { normalizeForCompare, tokenVariants, tokenize } from "../src/services/search/tokenize";

const none: Signals = { exactTitle: false, titleFrac: 0, tagExactFrac: 0, tagPartialFrac: 0, domainMatch: false, textScore: null, cosine: null };

describe("tokenize", () => {
  it("drops stop words and punctuation", () => {
    expect(tokenize("That article about making MongoDB database queries faster!")).toEqual(["mongodb", "database", "queries", "faster"]);
  });
  it("keeps technical tokens like node.js and c++", () => {
    expect(tokenize("node.js c++")).toEqual(["node.js", "c++"]);
  });
  it("falls back to all words when only stop words are present", () => {
    expect(tokenize("how to")).toEqual(["how", "to"]);
  });
  it("normalizes for comparison", () => {
    expect(normalizeForCompare("  Hello,   World! ")).toBe("hello world");
  });
  it("produces simple inflection variants", () => {
    expect(tokenVariants("queries")).toEqual(expect.arrayContaining(["queries", "query"]));
  });
});

describe("ranking", () => {
  it("scores an exact title above any partial signal", () => {
    const exact = scoreSignals({ ...none, exactTitle: true, titleFrac: 1 }, 0.5);
    const partial = scoreSignals({ ...none, titleFrac: 1, tagExactFrac: 1, domainMatch: true, textScore: 1 }, 0.5);
    expect(exact.score).toBeGreaterThan(partial.score);
    expect(exact.matchTypes[0]).toBe("exact");
  });
  it("combines signals additively", () => {
    const s = scoreSignals({ ...none, titleFrac: 0.5, textScore: 0.5 }, 0.5);
    expect(s.score).toBeCloseTo(0.5 * WEIGHTS.title + 0.5 * WEIGHTS.text);
    expect(s.matchTypes).toEqual(["keyword", "partial"]);
  });
  it("ignores semantic similarity below the threshold", () => {
    expect(semanticStrength(0.49, 0.5)).toBe(0);
    expect(scoreSignals({ ...none, cosine: 0.3 }, 0.5)).toEqual({ score: 0, matchTypes: [] });
  });
  it("rewards higher cosine similarity", () => {
    const low = scoreSignals({ ...none, cosine: 0.55 }, 0.5);
    const high = scoreSignals({ ...none, cosine: 0.9 }, 0.5);
    expect(high.score).toBeGreaterThan(low.score);
    expect(high.matchTypes).toEqual(["semantic"]);
  });
  it("orders match types by priority", () => {
    const s = scoreSignals({ ...none, exactTitle: true, tagExactFrac: 1, domainMatch: true, textScore: 1, titleFrac: 1, cosine: 0.9 }, 0.5);
    expect(s.matchTypes).toEqual(["exact", "tag", "domain", "keyword", "partial", "semantic"]);
  });
});

describe("excerpt", () => {
  const long = `${"intro words ".repeat(40)}The compound index speeds up slow queries considerably. ${"tail words ".repeat(40)}`;
  it("centers the excerpt on the first matching token", () => {
    const out = buildExcerpt([long], ["compound"]);
    expect(out).toContain("compound index");
    expect(out.startsWith("…")).toBe(true);
    expect(out.length).toBeLessThan(300);
  });
  it("matches inflected forms", () => {
    expect(buildExcerpt(["Slow query plans"], ["queries"])).toContain("query");
  });
  it("falls back to the start of the first source", () => {
    expect(buildExcerpt(["First source text", "second"], ["zzz"])).toBe("First source text");
  });
  it("handles missing sources", () => {
    expect(buildExcerpt([undefined, "", null], ["x"])).toBe("");
  });
});
