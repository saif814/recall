import { useNavigate } from "react-router-dom";
import { ErrorState, Spinner } from "../components/States";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/format";
import { useReindex, useSearchStatus } from "../lib/queries";
import { useToast } from "../lib/toast";

export default function Settings() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const status = useSearchStatus();
  const reindex = useReindex();
  const toast = useToast();
  const s = status.data;

  const ready = s?.semanticEnabled && s.ollamaReachable && s.modelAvailable;

  return (
    <div className="space-y-10">
      <h1 className="font-serif text-3xl">Settings</h1>

      <section aria-labelledby="account-h">
        <h2 id="account-h" className="font-serif text-xl">
          Account
        </h2>
        <div className="mt-3 flex items-center justify-between gap-4 rounded-lg border border-line bg-surface p-4">
          <div>
            <p className="text-sm text-muted">Signed in as</p>
            <p className="font-medium">{user?.email}</p>
          </div>
          <button className="btn" onClick={() => void logout().then(() => navigate("/"))}>
            Log out
          </button>
        </div>
      </section>

      <section aria-labelledby="search-h">
        <h2 id="search-h" className="font-serif text-xl">
          Semantic search
        </h2>
        <p className="mt-1 max-w-xl text-sm text-muted">
          Keyword search always works. Semantic search adds matching by meaning using embeddings from a local Ollama model, so nothing leaves your machine and no paid API is needed.
        </p>

        <div className="mt-3 rounded-lg border border-line bg-surface p-4">
          {status.isLoading ? (
            <Spinner />
          ) : status.isError ? (
            <ErrorState error={status.error} onRetry={() => void status.refetch()} />
          ) : s ? (
            <div className="space-y-4">
              <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
                <dt className="text-muted">Status</dt>
                <dd data-testid="semantic-status">{ready ? "Active" : s.semanticEnabled ? "Enabled, but unavailable" : "Off"}</dd>
                <dt className="text-muted">Model</dt>
                <dd>{s.model}</dd>
                <dt className="text-muted">Indexed</dt>
                <dd>
                  {s.embedded} of {s.total} memories
                </dd>
              </dl>
              {!ready && (
                <p className="rounded-md border border-line bg-bg p-3 text-sm text-muted">
                  {s.reason ?? "Unavailable."}
                  {!s.semanticEnabled && (
                    <>
                      {" "}
                      To turn it on: install Ollama, run <code className="font-mono text-fg">ollama pull {s.model}</code>, then set <code className="font-mono text-fg">EMBEDDINGS_ENABLED=true</code> in the API’s
                      <code className="font-mono text-fg"> .env</code> and restart it. See docs/SEMANTIC_SEARCH.md.
                    </>
                  )}
                </p>
              )}
              {ready && (
                <div className="flex items-center gap-3">
                  <button
                    className="btn"
                    disabled={reindex.isPending || s.embedded >= s.total}
                    onClick={() =>
                      reindex.mutate(undefined, {
                        onSuccess: (r) => toast.show(r.queued ? `Indexing ${r.queued} memories in the background.` : "Everything is already indexed.", { kind: "info" }),
                        onError: (e) => toast.show(errorMessage(e), { kind: "error" }),
                      })
                    }
                  >
                    {reindex.isPending ? "Queuing…" : "Index existing memories"}
                  </button>
                  <button className="btn btn-ghost" onClick={() => void status.refetch()}>
                    Refresh
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </section>

      <section aria-labelledby="ext-h">
        <h2 id="ext-h" className="font-serif text-xl">
          Browser extension
        </h2>
        <p className="mt-1 max-w-xl text-sm text-muted">
          Load the extension from <code className="font-mono text-fg">apps/extension</code> in Chrome (chrome://extensions → Developer mode → Load unpacked), then sign in with this account. See docs/EXTENSION.md.
        </p>
      </section>
    </div>
  );
}
