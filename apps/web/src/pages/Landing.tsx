import { Link } from "react-router-dom";
import { LogoMark } from "../components/icons";
import { useAuth } from "../lib/auth";

export default function Landing() {
  const { user } = useAuth();
  return (
    <div className="min-h-screen bg-bg">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2 font-serif text-2xl">
          <LogoMark className="h-6 w-6 text-fg" />
          Recall
        </Link>
        <nav className="flex items-center gap-2" aria-label="Account">
          {user ? (
            <Link to="/app" className="btn btn-primary">
              Open Recall
            </Link>
          ) : (
            <>
              <Link to="/login" className="btn btn-ghost">
                Log in
              </Link>
              <Link to="/register" className="btn btn-primary">
                Create account
              </Link>
            </>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto max-w-5xl px-6 pb-16 pt-14 sm:pt-20">
          <h1 className="max-w-3xl font-serif text-4xl leading-[1.1] sm:text-6xl">You saved it once. Recall finds it when you can’t remember what it was called.</h1>
          <p className="mt-6 max-w-xl text-lg text-muted">
            Keep articles, videos, repositories, highlights and notes in one private library, then search it the way you actually remember things.
          </p>

          <div className="mt-10 max-w-2xl rounded-xl border border-line bg-surface p-4 shadow-xl shadow-black/30">
            <p className="mb-2 text-xs text-faint">Example search</p>
            <div className="flex items-center gap-2 rounded-md border border-line bg-bg px-3 py-2.5 text-[0.95rem]">
              <span>that article about making MongoDB database queries faster</span>
              <span className="h-5 w-px animate-caret bg-fg" />
            </div>
            <div className="mt-3 rounded-md border border-line p-3.5">
              <p className="font-serif text-lg">
                Optimizing <mark>MongoDB</mark> Query Performance
              </p>
              <p className="mt-1 text-xs text-faint">docs.example.com · saved 3 weeks ago · Keyword + semantic</p>
              <p className="mt-2 text-sm text-muted">
                … create compound indexes and run explain on slow <mark>queries</mark> to avoid collection scans …
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link to={user ? "/app" : "/register"} className="btn btn-primary px-5 py-2.5">
              {user ? "Open your library" : "Start your library"}
            </Link>
            <a href="#how" className="btn px-5 py-2.5">
              How it works
            </a>
          </div>
        </section>

        <section id="how" className="border-t border-line">
          <div className="mx-auto grid max-w-5xl gap-10 px-6 py-16 md:grid-cols-3">
            <div>
              <h2 className="font-serif text-xl">Capture from anywhere</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Paste a link, jot a note, or use the Chrome extension to save the current page or just the text you selected. Recall reads the page for you.</p>
            </div>
            <div>
              <h2 className="font-serif text-xl">Search by what you remember</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Titles, domains, tags and the full text are searchable, with ranking that rewards the strongest match. Optional local embeddings add search by meaning, with no paid AI service.
              </p>
            </div>
            <div>
              <h2 className="font-serif text-xl">Yours alone</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">Every query is scoped to your account. Passwords are hashed, pages are fetched with SSRF protection, and you can delete anything at any time.</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line py-8 text-center text-xs text-faint">Recall · a personal internet memory</footer>
    </div>
  );
}
