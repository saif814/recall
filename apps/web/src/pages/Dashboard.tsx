import { useState, type FormEvent } from "react";
import { Link, useNavigate, useOutletContext } from "react-router-dom";
import type { ResourceListItem } from "@recall/shared";
import { ConfirmDialog } from "../components/Modal";
import { PlusIcon, SearchIcon } from "../components/icons";
import type { LayoutContext } from "../components/AppLayout";
import { ResourceCard } from "../components/ResourceCard";
import { EmptyState, ErrorState, LoadingList } from "../components/States";
import { useAuth } from "../lib/auth";
import { useDeleteResource, useResources, useStats } from "../lib/queries";
import { useToast } from "../lib/toast";
import { errorMessage } from "../lib/format";

export default function Dashboard() {
  const { openCapture } = useOutletContext<LayoutContext>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState<ResourceListItem | null>(null);
  const recent = useResources({ page: 1, limit: 6, sort: "newest" });
  const { data: stats } = useStats();
  const del = useDeleteResource();
  const toast = useToast();

  function submit(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) navigate(`/app/search?q=${encodeURIComponent(q.trim())}`);
  }

  const empty = recent.data && recent.data.total === 0;

  return (
    <div>
      <p className="text-sm text-faint">{user?.email}</p>
      <h1 className="mt-1 font-serif text-3xl sm:text-4xl">What are you trying to remember?</h1>

      <form onSubmit={submit} role="search" className="mt-6">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-faint" />
          <input
            id="recall-search"
            aria-label="Search your memories"
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Describe it: “that article about making MongoDB queries faster”"
            className="w-full rounded-xl border border-line bg-surface py-4 pl-12 pr-28 text-base placeholder:text-faint focus:border-linestrong focus:outline-none focus:ring-1 focus:ring-fg/30"
          />
          <button className="btn btn-primary absolute right-2.5 top-1/2 -translate-y-1/2">Search</button>
        </div>
        <p className="mt-2 text-xs text-faint">Searches titles, domains, tags and saved text. Press / anywhere to jump here.</p>
      </form>

      {stats && stats.total > 0 && (
        <div className="mt-6 flex flex-wrap gap-2">
          {[
            ["All", "/app/memories", stats.total],
            ["Articles", "/app/memories?type=article", stats.byType.article ?? 0],
            ["Videos", "/app/memories?type=video", stats.byType.video ?? 0],
            ["Repositories", "/app/memories?type=repository", stats.byType.repository ?? 0],
            ["Notes", "/app/memories?type=note,selection", (stats.byType.note ?? 0) + (stats.byType.selection ?? 0)],
          ].map(([label, href, count]) => (
            <Link key={String(label)} to={String(href)} className="chip px-2.5 py-1 text-sm hover:border-linestrong hover:text-fg">
              {label} <span className="text-faint">{count}</span>
            </Link>
          ))}
        </div>
      )}

      <section className="mt-10" aria-labelledby="recent-heading">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="recent-heading" className="font-serif text-xl">
            Recently saved
          </h2>
          {!empty && (
            <Link to="/app/memories" className="text-sm text-muted hover:text-fg">
              View all
            </Link>
          )}
        </div>
        {recent.isLoading ? (
          <LoadingList rows={3} />
        ) : recent.isError ? (
          <ErrorState error={recent.error} onRetry={() => void recent.refetch()} />
        ) : empty ? (
          <EmptyState
            title="Your library is empty"
            action={
              <button className="btn btn-primary" onClick={openCapture}>
                <PlusIcon className="h-4 w-4" />
                Save your first page
              </button>
            }
          >
            Paste a link or write a note. Anything you save here becomes searchable by what it says, not just what it’s called.
          </EmptyState>
        ) : (
          <div className="space-y-3">
            {recent.data!.items.map((item) => (
              <ResourceCard key={item.id} item={item} onDelete={setToDelete} />
            ))}
          </div>
        )}
      </section>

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
