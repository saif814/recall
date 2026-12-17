import * as cheerio from "cheerio";

/** Removes ASCII control characters (except tab/newline/CR) that have no business in stored text. */
export function stripControl(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

export function collapseWhitespace(input: string): string {
  return input.replace(/\s+/g, " ").trim();
}

export function truncate(input: string, max: number): string {
  return input.length > max ? input.slice(0, max) : input;
}

/**
 * Converts untrusted markup to plain text: parses it with a real HTML parser (nothing is executed),
 * drops script-like elements and returns the decoded text content.
 */
export function stripHtml(input: string): string {
  const $ = cheerio.load(input, null, false);
  $("script, style, noscript, template, iframe, object, embed").remove();
  return collapseWhitespace(stripControl($.root().text()));
}

/** Plain-text cleanup for single-line user fields (titles, descriptions). */
export function cleanLine(input: string, max: number): string {
  return truncate(stripHtml(input), max);
}

/** Cleanup for multi-line user text (notes, selections): keeps content, removes control chars. */
export function cleanBlock(input: string, max: number): string {
  return truncate(stripControl(input).replace(/\r\n/g, "\n").trim(), max);
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
