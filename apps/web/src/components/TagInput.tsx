import { useId, useState, type KeyboardEvent } from "react";
import { isValidTag, normalizeTag } from "@recall/shared";
import { useTags } from "../lib/queries";
import { XIcon } from "./icons";

export function TagInput({ value, onChange, label = "Tags" }: { value: string[]; onChange: (tags: string[]) => void; label?: string }) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const listId = useId();
  const { data: known } = useTags();

  function commit(raw: string) {
    const tag = normalizeTag(raw.replace(/,$/, ""));
    if (!tag) return;
    if (!isValidTag(tag)) {
      setError("Tags may use letters, numbers and . _ + # - (max 40 characters)");
      return;
    }
    setError("");
    if (!value.includes(tag) && value.length < 20) onChange([...value, tag]);
    setDraft("");
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commit(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  }

  return (
    <div>
      <label className="label" htmlFor={`${listId}-input`}>
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-surface p-1.5 focus-within:border-linestrong">
        {value.map((tag) => (
          <span key={tag} className="chip bg-raised text-fg" data-testid="tag-chip">
            {tag}
            <button type="button" aria-label={`Remove tag ${tag}`} className="text-faint hover:text-fg" onClick={() => onChange(value.filter((t) => t !== tag))}>
              <XIcon className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          id={`${listId}-input`}
          list={`${listId}-list`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft && commit(draft)}
          placeholder={value.length ? "" : "Type a tag and press Enter"}
          className="min-w-[8rem] flex-1 bg-transparent px-1.5 py-1 text-sm placeholder:text-faint focus:outline-none"
        />
        <datalist id={`${listId}-list`}>
          {(known ?? []).filter((t) => !value.includes(t.tag)).slice(0, 30).map((t) => (
            <option key={t.tag} value={t.tag} />
          ))}
        </datalist>
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
