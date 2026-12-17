import { useState } from "react";
import { Link } from "react-router-dom";
import type { ResourceListItem, SearchResult } from "@recall/shared";
import { timeAgo } from "../lib/format";
import { Highlight } from "./Highlight";
import { TrashIcon } from "./icons";
import { TYPE_META } from "./typeMeta";

const MATCH_LABEL: Record<string, string> = {
  exact: "Exact title",
  tag: "Tag",
  domain: "Domain",
  keyword: "Keyword",
  partial: "Partial",
  semantic: "Semantic",
};

export function ResourceCard({
  item,
  query = "",
  onDelete,
}: {
  item: ResourceListItem | SearchResult;
  query?: string;
  onDelete?: (item: ResourceListItem) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const meta = TYPE_META[item.contentType];
  const search = "matchTypes" in item ? item : null;
  const snippet = search?.excerpt || item.description;

  return (
    <article className="group relative flex gap-4 rounded-lg border border-line bg-surface p-4 transition-colors hover:border-linestrong" data-testid="resource-card">
      <Link to={`/app/r/${item.id}`} className="hidden h-16 w-24 shrink-0 overflow-hidden rounded-md border border-line bg-raised sm:grid sm:place-items-center" tabIndex={-1} aria-hidden="true">
        {item.thumbnail && !imageFailed ? (
          <img src={item.thumbnail} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} className="h-full w-full object-cover" />
        ) : (
          <meta.Icon className="h-6 w-6 text-faint" />
        )}
      </Link>

      <div className="min-w-0 flex-1">
        <h3 className="font-serif text-[1.15rem] leading-snug">
          <Link to={`/app/r/${item.id}`} className="after:absolute after:inset-0 hover:underline hover:underline-offset-2">
            {query ? <Highlight text={item.title} query={query} /> : item.title}
          </Link>
        </h3>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-faint">
          <span className="inline-flex items-center gap-1 text-muted">
            <meta.Icon className="h-3.5 w-3.5" />
            {meta.label}
          </span>
          {item.domain && <span>{item.domain}</span>}
          <span title={new Date(item.createdAt).toLocaleString()}>Saved {timeAgo(item.createdAt)}</span>
          {search && (
            <span className="text-muted" data-testid="match-info">
              {search.matchTypes.map((m) => MATCH_LABEL[m] ?? m).join(" + ")} · score {search.score}
            </span>
          )}
        </p>
        {snippet && (
          <p className="mt-2 line-clamp-2 text-sm text-muted">
            {query ? <Highlight text={snippet} query={query} /> : snippet}
          </p>
        )}
        {item.tags.length > 0 && (
          <div className="relative z-10 mt-2.5 flex flex-wrap gap-1.5">
            {item.tags.map((tag) => (
              <Link key={tag} to={`/app/memories?tag=${encodeURIComponent(tag)}`} className="chip hover:border-linestrong hover:text-fg">
                {tag}
              </Link>
            ))}
          </div>
        )}
      </div>

      {onDelete && (
        <button
          className="btn btn-ghost btn-sm relative z-10 self-start opacity-0 focus:opacity-100 group-hover:opacity-100"
          aria-label={`Delete ${item.title}`}
          onClick={() => onDelete(item)}
        >
          <TrashIcon className="h-4 w-4" />
        </button>
      )}
    </article>
  );
}
