import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { ResourceDetail } from "@recall/shared";
import { ConfirmDialog } from "../components/Modal";
import { ErrorState, Spinner } from "../components/States";
import { TagInput } from "../components/TagInput";
import { EditIcon, ExternalIcon, TrashIcon } from "../components/icons";
import { TYPE_META } from "../components/typeMeta";
import { ApiError } from "../lib/api";
import { errorMessage, fullDate } from "../lib/format";
import { useDeleteResource, useResource, useUpdateResource } from "../lib/queries";
import { useToast } from "../lib/toast";

export default function ResourceDetailPage() {
  const { id } = useParams();
  const { data, isLoading, error, refetch } = useResource(id);

  if (isLoading) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner className="h-6 w-6" />
      </div>
    );
  }
  if (error instanceof ApiError && error.status === 404) {
    return (
      <div className="py-16 text-center">
        <h1 className="font-serif text-3xl">Memory not found</h1>
        <p className="mt-2 text-muted">It may have been deleted, or it isn’t in your library.</p>
        <Link to="/app/memories" className="btn mt-6">
          Back to memories
        </Link>
      </div>
    );
  }
  if (error || !data) return <ErrorState error={error} onRetry={() => void refetch()} />;
  return <Detail resource={data} />;
}

function Detail({ resource }: { resource: ResourceDetail }) {
  const navigate = useNavigate();
  const toast = useToast();
  const update = useUpdateResource(resource.id);
  const del = useDeleteResource();
  const meta = TYPE_META[resource.contentType];

  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(resource.title);
  const [description, setDescription] = useState(resource.description);
  const [body, setBody] = useState(resource.extractedText);
  const [tags, setTags] = useState(resource.tags);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showAllText, setShowAllText] = useState(false);
  const [error, setError] = useState("");

  const isNote = resource.contentType === "note";
  const dirty = title !== resource.title || description !== resource.description || tags.join("|") !== resource.tags.join("|") || (isNote && body !== resource.extractedText);

  async function save(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const res = await update.mutateAsync({ title, description, tags, ...(isNote ? { noteBody: body } : {}) });
      setTitle(res.resource.title);
      setDescription(res.resource.description);
      setTags(res.resource.tags);
      setEditing(false);
      toast.show("Changes saved");
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  function cancel() {
    setTitle(resource.title);
    setDescription(resource.description);
    setBody(resource.extractedText);
    setTags(resource.tags);
    setEditing(false);
    setError("");
  }

  const text = resource.extractedText;
  const preview = showAllText ? text : text.slice(0, 1800);

  return (
    <article>
      <Link to="/app/memories" className="text-sm text-muted hover:text-fg">
        ← All memories
      </Link>

      <header className="mt-4">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-faint">
          <span className="inline-flex items-center gap-1 text-muted">
            <meta.Icon className="h-3.5 w-3.5" />
            {meta.label}
          </span>
          {resource.domain && <span>{resource.domain}</span>}
          <span>Saved {fullDate(resource.createdAt)}</span>
          {resource.updatedAt !== resource.createdAt && <span>Edited {fullDate(resource.updatedAt)}</span>}
        </p>
        {!editing && <h1 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">{resource.title}</h1>}
      </header>

      {resource.thumbnail && !editing && (
        <img src={resource.thumbnail} alt="" referrerPolicy="no-referrer" loading="lazy" onError={(e) => ((e.currentTarget.style.display = "none"))} className="mt-5 max-h-64 w-full rounded-lg border border-line object-cover" />
      )}

      {editing ? (
        <form onSubmit={save} className="mt-4 space-y-4">
          <div>
            <label className="label" htmlFor="edit-title">
              Title
            </label>
            <input id="edit-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} required />
          </div>
          <div>
            <label className="label" htmlFor="edit-description">
              Description
            </label>
            <textarea id="edit-description" className="input min-h-[5rem]" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} />
          </div>
          {isNote && (
            <div>
              <label className="label" htmlFor="edit-body">
                Note
              </label>
              <textarea id="edit-body" className="input min-h-[10rem]" value={body} onChange={(e) => setBody(e.target.value)} maxLength={50_000} />
            </div>
          )}
          <TagInput value={tags} onChange={setTags} />
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={!dirty || update.isPending}>
              {update.isPending ? "Saving…" : "Save changes"}
            </button>
            <button type="button" className="btn" onClick={cancel}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          {resource.description && <p className="mt-4 max-w-2xl text-muted">{resource.description}</p>}

          <div className="mt-5 flex flex-wrap items-center gap-1.5" aria-label="Tags">
            {resource.tags.length === 0 && <span className="text-sm text-faint">No tags</span>}
            {resource.tags.map((t) => (
              <Link key={t} to={`/app/memories?tag=${encodeURIComponent(t)}`} className="chip hover:border-linestrong hover:text-fg" data-testid="tag-chip">
                {t}
              </Link>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            {resource.url && (
              <a href={resource.url} target="_blank" rel="noopener noreferrer nofollow" className="btn btn-primary">
                Open original <ExternalIcon className="h-4 w-4" />
              </a>
            )}
            <button className="btn" onClick={() => setEditing(true)}>
              <EditIcon className="h-4 w-4" />
              Edit
            </button>
            <button className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              <TrashIcon className="h-4 w-4" />
              Delete
            </button>
          </div>
        </>
      )}

      {resource.selectedText && (
        <section className="mt-10" aria-labelledby="sel-h">
          <h2 id="sel-h" className="mb-3 font-serif text-xl">
            Highlight
          </h2>
          <blockquote className="whitespace-pre-wrap rounded-r-md border-l-2 border-mark/70 bg-surface py-3 pl-4 pr-3 font-serif text-lg leading-relaxed">{resource.selectedText}</blockquote>
        </section>
      )}

      {text && !(isNote && editing) && (
        <section className="mt-10" aria-labelledby="text-h">
          <h2 id="text-h" className="mb-3 font-serif text-xl">
            {isNote ? "Note" : "Saved text"}
          </h2>
          <div className="whitespace-pre-wrap rounded-lg border border-line bg-surface p-4 text-sm leading-relaxed text-muted">{preview}{!showAllText && text.length > 1800 ? "…" : ""}</div>
          {text.length > 1800 && (
            <button className="btn btn-ghost btn-sm mt-2" onClick={() => setShowAllText((v) => !v)}>
              {showAllText ? "Show less" : `Show all (${text.length.toLocaleString()} characters)`}
            </button>
          )}
        </section>
      )}

      {confirmDelete && (
        <ConfirmDialog
          title="Delete this memory?"
          message={`“${resource.title}” will be permanently removed from your library.`}
          busy={del.isPending}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={() =>
            del.mutate(resource.id, {
              onSuccess: () => {
                toast.show("Deleted");
                navigate("/app/memories", { replace: true });
              },
              onError: (e) => {
                toast.show(errorMessage(e), { kind: "error" });
                setConfirmDelete(false);
              },
            })
          }
        />
      )}
    </article>
  );
}
