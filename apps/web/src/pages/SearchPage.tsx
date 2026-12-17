import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { SEARCH_MODES, type SearchMode } from "@recall/shared";
import { Pagination } from "../components/Pagination";
import { ResourceCard } from "../components/ResourceCard";
import { EmptyState, ErrorState, LoadingList } from "../components/States";
import { SearchIcon } from "../components/icons";
import { useSearch } from "../lib/queries";

const TYPES = [
  { label: "Everything", value: "" },
  { label: "Articles", value: "article" },
  { label: "Websites", value: "website" },
  { label: "Videos", value: "video" },
  { label: "Repositories", value: "repository" },
  { label: "Notes", value: "note,selection" },
];
const MODE_LABEL: Record<SearchMode, string> = { auto: "Smart (keyword + meaning)", keyword: "Keyword only", semantic: "Meaning first" };

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const type = params.get("type") ?? "";
  const tag = params.get("tag") ?? "";
  const modeParam = params.get("mode") as SearchMode | null;
  const mode: SearchMode = modeParam && SEARCH_MODES.includes(modeParam) ? modeParam : "auto";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  const result = useSearch({ q, type: type || undefined, tag: tag || undefined, mode, page, limit: 10 });

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (draft.trim()) update({ q: draft.trim() });
  }

  const data = result.data;

  return (
    <div>
      <form onSubmit={submit} role="search" className="relative">
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" />
        <input
          aria-label="Search query"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="w-full rounded-xl border border-line bg-surface py-3.5 pl-12 pr-4 text-base placeholder:text-faint focus:border-linestrong focus:outline-none focus:ring-1 focus:ring-fg/30"
          placeholder="Search your memories"
        />
      </form>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
          {TYPES.map((t) => (
            <button
              key={t.label}
              aria-pressed={type === t.value}
              onClick={() => update({ type: t.value || null })}
              className={`rounded-md border px-2.5 py-1 text-sm transition-colors ${type === t.value ? "border-linestrong bg-raised text-fg" : "border-line text-muted hover:text-fg"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <select aria-label="Search mode" className="input ml-auto w-auto py-1.5" value={mode} onChange={(e) => update({ mode: e.target.value === "auto" ? null : e.target.value })}>
          {SEARCH_MODES.map((m) => (
            <option key={m} value={m}>
              {MODE_LABEL[m]}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6" aria-live="polite">
        {!q ? (
          <EmptyState title="Search your library">Type a title, a domain, a tag, or describe what you remember about it.</EmptyState>
        ) : result.isLoading ? (
          <LoadingList />
        ) : result.isError ? (
          <ErrorState error={result.error} onRetry={() => void result.refetch()} />
        ) : data && data.results.length === 0 ? (
          <EmptyState title={`No results for “${q}”`}>
            Try fewer or different words, a tag name, or part of a domain.
            {data.semantic.reason && mode === "semantic" ? ` ${data.semantic.reason}` : ""}
          </EmptyState>
        ) : data ? (
          <>
            <p className="mb-3 text-xs text-faint" data-testid="search-summary">
              {data.total} {data.total === 1 ? "result" : "results"} ·{" "}
              {data.semantic.used ? "keyword + semantic matching" : "keyword matching"}
              {mode === "semantic" && !data.semantic.used && data.semantic.reason ? ` · ${data.semantic.reason}` : ""}
            </p>
            <div className="space-y-3">
              {data.results.map((r) => (
                <ResourceCard key={r.id} item={r} query={q} />
              ))}
            </div>
            <Pagination page={data.page} pages={Math.max(1, Math.ceil(data.total / data.limit))} onChange={(p) => update({ page: String(p) })} />
          </>
        ) : null}
      </div>
    </div>
  );
}
