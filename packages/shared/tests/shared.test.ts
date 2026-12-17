import { describe, expect, it } from "vitest";
import {
  createResourceSchema,
  listQuerySchema,
  normalizeTag,
  normalizeTags,
  registerSchema,
  searchQuerySchema,
  tagsSchema,
  updateResourceSchema,
} from "../src";

describe("tags", () => {
  it("normalizes case, spaces and leading hashes", () => {
    expect(normalizeTag("  #Web Dev ")).toBe("web-dev");
  });
  it("deduplicates and drops invalid tags", () => {
    expect(normalizeTags(["JS", "js", "bad tag!", "ok"])).toEqual(["js", "ok"]);
  });
  it("tagsSchema rejects invalid characters", () => {
    expect(tagsSchema.safeParse(["good", "no/slash"]).success).toBe(false);
    expect(tagsSchema.parse(["A", "a"])).toEqual(["a"]);
  });
});

describe("auth schemas", () => {
  it("lowercases email and enforces password length", () => {
    expect(registerSchema.parse({ email: "Foo@Example.COM", password: "longenough" }).email).toBe("foo@example.com");
    expect(registerSchema.safeParse({ email: "foo@example.com", password: "short" }).success).toBe(false);
    expect(registerSchema.safeParse({ email: "nope", password: "longenough" }).success).toBe(false);
  });
});

describe("createResourceSchema", () => {
  it("accepts a plain url", () => {
    expect(createResourceSchema.parse({ url: "https://example.com/a" }).extract).toBe(true);
  });
  it("rejects javascript: and file: urls", () => {
    expect(createResourceSchema.safeParse({ url: "javascript:alert(1)" }).success).toBe(false);
    expect(createResourceSchema.safeParse({ url: "file:///etc/passwd" }).success).toBe(false);
  });
  it("requires a title or body for notes", () => {
    expect(createResourceSchema.safeParse({}).success).toBe(false);
    expect(createResourceSchema.safeParse({ title: "My note" }).success).toBe(true);
  });
  it("requires a url for selected text", () => {
    expect(createResourceSchema.safeParse({ title: "x", selectedText: "abc" }).success).toBe(false);
  });
});

describe("query schemas", () => {
  it("parses csv types and applies defaults", () => {
    const q = listQuerySchema.parse({ type: "note,selection" });
    expect(q.type).toEqual(["note", "selection"]);
    expect(q.page).toBe(1);
    expect(q.limit).toBe(20);
    expect(q.sort).toBe("newest");
  });
  it("rejects unknown types", () => {
    expect(listQuerySchema.safeParse({ type: "bogus" }).success).toBe(false);
  });
  it("requires a search query", () => {
    expect(searchQuerySchema.safeParse({ q: "   " }).success).toBe(false);
    expect(searchQuerySchema.parse({ q: "mongo" }).mode).toBe("auto");
  });
  it("update requires at least one field", () => {
    expect(updateResourceSchema.safeParse({}).success).toBe(false);
    expect(updateResourceSchema.safeParse({ tags: ["a"] }).success).toBe(true);
  });
});
