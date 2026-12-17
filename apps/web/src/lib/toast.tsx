import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { AlertIcon, CheckIcon, XIcon } from "../components/icons";

interface Toast {
  id: number;
  kind: "success" | "error" | "info";
  message: string;
  href?: string;
  linkLabel?: string;
}

interface ToastApi {
  show: (message: string, opts?: { kind?: Toast["kind"]; href?: string; linkLabel?: string }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const show = useCallback<ToastApi["show"]>(
    (message, opts = {}) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-3), { id, kind: opts.kind ?? "success", message, href: opts.href, linkLabel: opts.linkLabel }]);
      window.setTimeout(() => dismiss(id), 6000);
    },
    [dismiss],
  );
  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(92vw,380px)] flex-col gap-2" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="pointer-events-auto flex animate-pop items-start gap-3 rounded-lg border border-line bg-raised p-3 text-sm shadow-lg shadow-black/40">
            <span className={t.kind === "error" ? "mt-0.5 text-danger" : t.kind === "success" ? "mt-0.5 text-ok" : "mt-0.5 text-muted"}>
              {t.kind === "error" ? <AlertIcon className="h-4 w-4" /> : <CheckIcon className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="break-words">{t.message}</p>
              {t.href && (
                <Link to={t.href} onClick={() => dismiss(t.id)} className="mt-1 inline-block text-xs text-muted underline underline-offset-2 hover:text-fg">
                  {t.linkLabel ?? "View"}
                </Link>
              )}
            </div>
            <button aria-label="Dismiss notification" className="text-faint hover:text-fg" onClick={() => dismiss(t.id)}>
              <XIcon className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
