import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LogoMark } from "../components/icons";
import { ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { errorMessage } from "../lib/format";

function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: React.ReactNode; footer: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 flex items-center justify-center gap-2 font-serif text-2xl">
          <LogoMark className="h-6 w-6 text-fg" />
          Recall
        </Link>
        <div className="rounded-xl border border-line bg-surface p-6">
          <h1 className="font-serif text-2xl">{title}</h1>
          <p className="mt-1 text-sm text-muted">{subtitle}</p>
          <div className="mt-6">{children}</div>
        </div>
        <p className="mt-5 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  );
}

function useAuthForm(mode: "login" | "register") {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await (mode === "login" ? login : register)(email.trim(), password);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith("/app") ? from : "/app", { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.code === "VALIDATION_ERROR") {
        const first = (err.details as Array<{ path: string; message: string }> | undefined)?.[0];
        setError(first ? `${first.path === "password" ? "Password" : "Email"}: ${first.message}` : err.message);
      } else setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }
  return { email, setEmail, password, setPassword, error, busy, submit };
}

export function Login() {
  const f = useAuthForm("login");
  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to your library."
      footer={
        <>
          New here?{" "}
          <Link className="text-fg underline underline-offset-2" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={f.submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input id="email" className="input" type="email" autoComplete="email" required autoFocus value={f.email} onChange={(e) => f.setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input id="password" className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => f.setPassword(e.target.value)} />
        </div>
        {f.error && (
          <p role="alert" className="text-sm text-danger">
            {f.error}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={f.busy}>
          {f.busy ? "Logging in…" : "Log in"}
        </button>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const f = useAuthForm("register");
  return (
    <AuthShell
      title="Create your library"
      subtitle="Free and private. No credit card."
      footer={
        <>
          Already have an account?{" "}
          <Link className="text-fg underline underline-offset-2" to="/login">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={f.submit} className="space-y-4">
        <div>
          <label className="label" htmlFor="email">
            Email
          </label>
          <input id="email" className="input" type="email" autoComplete="email" required autoFocus value={f.email} onChange={(e) => f.setEmail(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="password">
            Password
          </label>
          <input id="password" className="input" type="password" autoComplete="new-password" required minLength={8} maxLength={72} value={f.password} onChange={(e) => f.setPassword(e.target.value)} />
          <p className="mt-1 text-xs text-faint">At least 8 characters.</p>
        </div>
        {f.error && (
          <p role="alert" className="text-sm text-danger">
            {f.error}
          </p>
        )}
        <button className="btn btn-primary w-full" disabled={f.busy}>
          {f.busy ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
