import { useMemo } from "react";
import { escapeRegExp } from "../lib/format";

/** Wraps occurrences of the query terms in <mark>. Renders plain text nodes only (no HTML injection). */
export function Highlight({ text, query }: { text: string; query: string }) {
  const parts = useMemo(() => {
    const terms = Array.from(new Set(query.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((t) => t.length >= 3)));
    if (!terms.length) return [text];
    const re = new RegExp(`(${terms.map(escapeRegExp).join("|")})`, "gi");
    return text.split(re);
  }, [text, query]);
  return (
    <>
      {parts.map((part, i) => (i % 2 === 1 ? <mark key={i}>{part}</mark> : <span key={i}>{part}</span>))}
    </>
  );
}
