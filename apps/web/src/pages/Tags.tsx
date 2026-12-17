import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ConfirmDialog, Modal } from "../components/Modal";
import { EmptyState, ErrorState, LoadingList } from "../components/States";
import { EditIcon, TrashIcon } from "../components/icons";
import { errorMessage } from "../lib/format";
import { useDeleteTag, useRenameTag, useTags } from "../lib/queries";
import { useToast } from "../lib/toast";

export default function Tags() {
  const { data, isLoading, error, refetch } = useTags();
  const rename = useRenameTag();
  const remove = useDeleteTag();
  const toast = useToast();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [formError, setFormError] = useState("");

  async function submitRename(e: FormEvent) {
    e.preventDefault();
    if (!renaming) return;
    setFormError("");
    try {
      await rename.mutateAsync({ tag: renaming, name: newName });
      toast.show(`Renamed “${renaming}”`);
      setRenaming(null);
    } catch (err) {
      setFormError(errorMessage(err));
    }
  }

  return (
    <div>
      <h1 className="font-serif text-3xl">Tags &amp; collections</h1>
      <p className="mt-2 max-w-xl text-sm text-muted">Tags are your collections: open one to see everything filed under it. Renaming a tag to an existing name merges the two.</p>

      <div className="mt-6">
        {isLoading ? (
          <LoadingList rows={3} />
        ) : error ? (
          <ErrorState error={error} onRetry={() => void refetch()} />
        ) : !data || data.length === 0 ? (
          <EmptyState title="No tags yet">Add tags when you save something, or from a memory’s edit screen.</EmptyState>
        ) : (
          <ul className="divide-y divide-line rounded-lg border border-line bg-surface">
            {data.map((t) => (
              <li key={t.tag} className="flex items-center gap-3 px-4 py-3" data-testid="tag-row">
                <Link to={`/app/memories?tag=${encodeURIComponent(t.tag)}`} className="flex-1 hover:underline hover:underline-offset-2">
                  <span className="font-medium">{t.tag}</span>
                  <span className="ml-2 text-xs text-faint">
                    {t.count} {t.count === 1 ? "memory" : "memories"}
                  </span>
                </Link>
                <button
                  className="btn btn-ghost btn-sm"
                  aria-label={`Rename tag ${t.tag}`}
                  onClick={() => {
                    setRenaming(t.tag);
                    setNewName(t.tag);
                    setFormError("");
                  }}
                >
                  <EditIcon className="h-4 w-4" />
                </button>
                <button className="btn btn-ghost btn-sm" aria-label={`Delete tag ${t.tag}`} onClick={() => setDeleting(t.tag)}>
                  <TrashIcon className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {renaming && (
        <Modal title={`Rename “${renaming}”`} onClose={() => setRenaming(null)}>
          <form onSubmit={submitRename} className="space-y-4">
            <div>
              <label className="label" htmlFor="new-tag-name">
                New name
              </label>
              <input id="new-tag-name" className="input" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus required maxLength={60} />
            </div>
            {formError && (
              <p role="alert" className="text-sm text-danger">
                {formError}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setRenaming(null)}>
                Cancel
              </button>
              <button className="btn btn-primary" disabled={rename.isPending}>
                Rename
              </button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this tag?"
          message={`“${deleting}” will be removed from every memory that uses it. The memories themselves are kept.`}
          busy={remove.isPending}
          onCancel={() => setDeleting(null)}
          onConfirm={() =>
            remove.mutate(deleting, {
              onSuccess: () => {
                toast.show("Tag deleted");
                setDeleting(null);
              },
              onError: (e) => {
                toast.show(errorMessage(e), { kind: "error" });
                setDeleting(null);
              },
            })
          }
        />
      )}
    </div>
  );
}
