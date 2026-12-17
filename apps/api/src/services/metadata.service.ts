import * as cheerio from "cheerio";
import { LIMITS, type ContentType, type ExtractionStatus } from "@recall/shared";
import { FetchError, SsrfError, fetchHtml } from "../utils/ssrf";
import { cleanLine, collapseWhitespace, stripControl, truncate } from "../utils/text";

export interface ExtractedMetadata {
  title: string;
  description: string;
  thumbnail: string | null;
  extractedText: string;
  contentType?: ContentType;
}

export interface ExtractionResult {
  status: Exclude<ExtractionStatus, "skipped">;
  message?: string;
  metadata?: ExtractedMetadata;
}

const REMOVE_SELECTORS = [
  "script", "style", "noscript", "template", "iframe", "object", "embed", "svg", "canvas",
  "nav", "footer", "header", "aside", "form", "button", "select", "input", "textarea", "video", "audio",
  "[aria-hidden='true']", "[hidden]",
].join(",");

/**
 * Pure HTML -> metadata function. Uses cheerio (a parser, not a browser): scripts are never executed
 * and all output is plain text, so nothing from the page can reach the UI as markup.
 */
export function parseMetadata(html: string, pageUrl: string): ExtractedMetadata {
  const $ = cheerio.load(html);
  const meta = (selector: string) => $(selector).first().attr("content")?.trim() || "";

  const rawTitle = meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]') || $("title").first().text();
  const rawDescription =
    meta('meta[property="og:description"]') || meta('meta[name="twitter:description"]') || meta('meta[name="description"]');

  let thumbnail: string | null = null;
  const image = meta('meta[property="og:image"]') || meta('meta[name="twitter:image"]') || meta('meta[property="og:image:url"]');
  if (image) {
    try {
      const resolved = new URL(image, pageUrl);
      if ((resolved.protocol === "http:" || resolved.protocol === "https:") && resolved.toString().length <= LIMITS.urlMax) {
        thumbnail = resolved.toString();
      }
    } catch {
      /* ignore malformed image URLs */
    }
  }

  const hadArticleTag = $("article").length > 0;
  $(REMOVE_SELECTORS).remove();
  // Without this, adjacent block elements ("<h1>A</h1><p>B</p>") would be glued together as "AB".
  $("br").replaceWith(" ");
  $("p, div, li, h1, h2, h3, h4, h5, h6, tr, td, th, section, article, blockquote, pre, dt, dd, figcaption").append(" ");
  const root = ["main", "article", "[role='main']", "body"].map((s) => $(s).first()).find((el) => el.length > 0);
  const text = truncate(collapseWhitespace(stripControl(root ? root.text() : "")), LIMITS.extractedTextMax);

  const ogType = meta('meta[property="og:type"]').toLowerCase();
  const isArticle = ogType.includes("article") || (hadArticleTag && text.length > 1500);

  return {
    title: cleanLine(rawTitle, LIMITS.titleMax),
    description: cleanLine(rawDescription, LIMITS.descriptionMax),
    thumbnail,
    extractedText: text,
    contentType: isArticle ? "article" : undefined,
  };
}

/** Fetches and parses a page. Never throws: failures are reported through `status`. */
export async function extractMetadata(url: string): Promise<ExtractionResult> {
  try {
    const page = await fetchHtml(url);
    return { status: "ok", metadata: parseMetadata(page.html, page.finalUrl) };
  } catch (err) {
    if (err instanceof SsrfError) return { status: "blocked", message: "This address cannot be fetched for security reasons. The link was saved without page details." };
    if (err instanceof FetchError) return { status: "failed", message: `${err.message}. The link was saved without page details.` };
    return { status: "failed", message: "Could not read the page. The link was saved without page details." };
  }
}
