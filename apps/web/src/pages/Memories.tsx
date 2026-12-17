import { useState } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import { SORT_OPTIONS, type ResourceListItem, type SortOption } from "@recall/shared";
import type { LayoutContext } from "../components/AppLayout";
import { ConfirmDialog } from "../components/Modal";
import { Pagination } from "../components/Pagination";
import { ResourceCard } from "../components/ResourceCard";
import { EmptyState, ErrorState, LoadingList } from "../components/States";
import { PlusIcon, XIcon } from "../components/icons";
import { errorMessage } from "../lib/format";
import { useDeleteResource, useResources } from "../lib/queries";
import { useToast } from "../lib/toast";

const FILTERS: Array<{ label: string; value: string }> = [
  { label: "All", value: "" },
  { label: "Articles", value: "article" },
  { label: "Websites", value: "website" },
  { label: "Videos", value: "video" },
  { label: "Repositories", value: "repository" },
  { label: "Notes", value: "note,selection" },
];
const SORT_LABEL: Record<SortOption, string> = { newest: "Newest first", oldest: "Oldest first", title: "Title A–Z" };

export default function Memories() {
  const { openCapture } = useOutletContext<LayoutContext>();
  const [params, setParams] = useSearchParams();
  const [toDelete, setToDelete] = useState<ResourceListItem | null>(null);
  const del = useDeleteResource();
  const toast = useToast();

  const type = params.get("type") ?? "";
  const tag = params.get("tag") ?? "";
  const q = params.get("q") ?? "";
  const sortParam = params.get("sort") as SortOption | null;
  const sort: SortOption = sortParam && (SORT_OPTIONS as readonly string[]).includes(sortParam) ? sortParam : "newest";
  const page = Math.max(1, Number(params.get("page")) || 1);

  const list = useResources({ page, limit: 12, type: type || undefined, tag: tag || undefined, q: q || undefined, sort });

  function update(patch: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next);
  }

  const filtered = !!(type || tag || q);
  const typeLabel = FILTERS.find((f) => f.value === type)?.label;
  const heading = tag ? `#${tag}` : typeLabel && typeLabel !== "All" ? typeLabel : "All memories";

  return (
    <div>
      <h1 className="font-serif text-3xl">{heading}</h1>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
          {FILTERS.map((f) => (
            <button
              key={f.label}
              onClick={() => update({ type: f.value || null })}
              aria-pressed={type === f.value}
              className={`rounded-md border px-2.5 py-1 text-sm transition-colors ${type === f.value ? "border-linestrong bg-raised text-fg" : "border-line text-muted hover:text-fg"}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <input
            aria-label="Filter by title or domain"
            className="input w-44 py-1.5"
            placeholder="Filter title or domain"
            defaultValue={q}
            key={q}
            onKeyDown={(e) => e.key === "Enter" && update({ q: (e.target as HTMLInputElement).value.trim() || null })}
            onBlur={(e) => e.target.value.trim() !== q && update({ q: e.target.value.trim() || null })}
          />
          <select aria-label="Sort" className="input w-auto py-1.5" value={sort} onChange={(e) => update({ sort: e.target.value === "newest" ? null : e.target.value })}>
            {SORT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABEL[s]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {tag && (
        <button className="chip mt-3 hover:text-fg" onClick={() => update({ tag: null })}>
          Tag: {tag} <XIcon className="h-3 w-3" />
          <span className="sr-only">Clear tag filter</span>
        </button>
      )}

      <div className="mt-6">
        {list.isLoading ? (
          <LoadingList />
        ) : list.isError ? (
          <ErrorState error={list.error} onRetry={() => void list.refetch()} />
        ) : list.data!.items.length === 0 ? (
          filtered ? (
            <EmptyState title="No matches" action={<button className="btn" onClick={() => setParams(new URLSearchParams())}>Clear filters</button>}>
              Nothing in your library fits these filters.
            </EmptyState>
          ) : (
            <EmptyState
              title="Nothing saved yet"
              action={
                <button className="btn btn-primary" onClick={openCapture}>
                  <PlusIcon className="h-4 w-4" />
                  Save something
                </button>
              }
            >
              Your memories will appear here.
            </EmptyState>
          )
        ) : (
          <>
            <p className="mb-3 text-xs text-faint">{list.data!.total} {list.data!.total === 1 ? "memory" : "memories"}</p>
            <div className="space-y-3">
              {list.data!.items.map((item) => (
                <ResourceCard key={item.id} item={item} onDelete={setToDelete} />
              ))}
            </div>
            <Pagination page={list.data!.page} pages={list.data!.pages} onChange={(p) => update({ page: String(p) })} />
          </>
        )}
      </div>

      {toDelete && (
        <ConfirmDialog
          title="Delete this memory?"
          message={`“${toDelete.title}” will be permanently removed from your library.`}
          busy={del.isPending}
          onCancel={() => setToDelete(null)}
          onConfirm={() =>
            del.mutate(toDelete.id, {
              onSuccess: () => {
                toast.show("Deleted");
                setToDelete(null);
              },
              onError: (e) => {
                toast.show(errorMessage(e), { kind: "error" });
                setToDelete(null);
              },
            })
          }
        />
      )}
    </div>
  );
}
