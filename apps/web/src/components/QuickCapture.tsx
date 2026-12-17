import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { CreateResourceRequest } from "@recall/shared";
import { ApiError } from "../lib/api";
import { errorMessage } from "../lib/format";
import { useCreateResource } from "../lib/queries";
import { useToast } from "../lib/toast";
import { Modal } from "./Modal";
import { TagInput } from "./TagInput";

type Mode = "page" | "highlight" | "note";
const TABS: Array<{ id: Mode; label: string }> = [
  { id: "page", label: "Web page" },
  { id: "highlight", label: "Highlight" },
  { id: "note", label: "Note" },
];

export function QuickCapture({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>("page");
  const [url, setUrl] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState("");
  const create = useCreateResource();
  const toast = useToast();
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const body: CreateResourceRequest = { tags };
    if (mode === "page") body.url = url.trim();
    if (mode === "highlight") {
      body.url = url.trim();
      body.selectedText = text;
      if (title.trim()) body.title = title.trim();
    }
    if (mode === "note") {
      body.title = title.trim() || undefined;
      body.noteBody = text;
    }
    try {
      const res = await create.mutateAsync(body);
      const href = `/app/r/${res.resource.id}`;
      if (res.extraction.status === "failed" || res.extraction.status === "blocked") {
        toast.show(res.extraction.message ?? "Saved without page details.", { kind: "info", href, linkLabel: "Open" });
      } else {
        toast.show(`Saved “${res.resource.title}”`, { href, linkLabel: "Open" });
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === "DUPLICATE_RESOURCE") {
        const id = (err.details as { id?: string } | undefined)?.id;
        toast.show("You already saved this page.", { kind: "info", href: id ? `/app/r/${id}` : undefined, linkLabel: "Open existing" });
        onClose();
        if (id) navigate(`/app/r/${id}`);
        return;
      }
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        const first = (err.details as Array<{ message: string }> | undefined)?.[0]?.message;
        setError(first ?? err.message);
        return;
      }
      setError(errorMessage(err));
    }
  }

  return (
    <Modal title="Save to Recall" onClose={onClose} wide>
      <div role="tablist" aria-label="What are you saving?" className="mb-4 flex gap-1 rounded-md border border-line bg-bg p-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => setMode(tab.id)}
            className={`flex-1 rounded px-3 py-1.5 text-sm transition-colors ${mode === tab.id ? "bg-raised text-fg" : "text-muted hover:text-fg"}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-4">
        {mode !== "note" && (
          <div>
            <label className="label" htmlFor="capture-url">
              Link
            </label>
            <input id="capture-url" className="input" type="url" required autoFocus placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />
          </div>
        )}
        {mode !== "page" && (
          <div>
            <label className="label" htmlFor="capture-title">
              Title {mode === "highlight" && <span className="text-faint">(optional, defaults to the page title)</span>}
            </label>
            <input id="capture-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={300} autoFocus={mode === "note"} required={false} />
          </div>
        )}
        {mode !== "page" && (
          <div>
            <label className="label" htmlFor="capture-text">
              {mode === "highlight" ? "Selected text" : "Note"}
            </label>
            <textarea id="capture-text" className="input min-h-[8rem] resize-y" required value={text} onChange={(e) => setText(e.target.value)} maxLength={mode === "note" ? 50_000 : 20_000} />
          </div>
        )}
        <TagInput value={tags} onChange={setTags} />
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-faint">{mode === "page" ? "Recall fetches the page to read its title, description and text." : "Saved exactly as written."}</p>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={create.isPending}>
              {create.isPending ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
