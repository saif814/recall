import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useStats } from "../lib/queries";
import { AllIcon, LogoMark, LogoutIcon, MenuIcon, PlusIcon, SearchIcon, SettingsIcon, TagIcon, XIcon } from "./icons";
import { QuickCapture } from "./QuickCapture";
import { TYPE_META } from "./typeMeta";

const NAV_TYPES = ["article", "video", "repository", "note"] as const;

function SideLink({ to, icon, children, count, end = false }: { to: string; icon: ReactNode; children: ReactNode; count?: number; end?: boolean }) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${isActive ? "bg-raised text-fg" : "text-muted hover:bg-raised/60 hover:text-fg"}`}
    >
      <span className="h-4 w-4">{icon}</span>
      <span className="flex-1">{children}</span>
      {count !== undefined && count > 0 && <span className="text-xs text-faint">{count}</span>}
    </NavLink>
  );
}

export function AppLayout() {
  const { user, logout } = useAuth();
  const { data: stats } = useStats();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [capture, setCapture] = useState(false);
  const [q, setQ] = useState(params.get("q") ?? "");
  const onDashboard = location.pathname === "/app";

  useEffect(() => setOpen(false), [location.pathname, location.search]);
  useEffect(() => {
    if (location.pathname === "/app/search") setQ(params.get("q") ?? "");
  }, [location.pathname, params]);

  // "/" jumps to search, like most keyboard-first tools.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) && !el.isContentEditable) {
        const input = document.getElementById("recall-search") as HTMLInputElement | null;
        if (input) {
          e.preventDefault();
          input.focus();
        } else navigate("/app");
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navigate]);

  const by = stats?.byType ?? {};
  const sidebar = (
    <nav className="flex h-full flex-col" aria-label="Main">
      <Link to="/app" className="mb-6 flex items-center gap-2 px-2.5 pt-1 font-serif text-2xl">
        <LogoMark className="h-6 w-6 text-fg" />
        Recall
      </Link>
      <div className="space-y-0.5">
        <SideLink to="/app/memories" end icon={<AllIcon />} count={stats?.total}>
          All memories
        </SideLink>
        {NAV_TYPES.map((t) => {
          const Icon = TYPE_META[t].Icon;
          return (
            <NavLink
              key={t}
              to={`/app/memories?type=${t === "note" ? "note,selection" : t}`}
              className={() => {
                const active = location.pathname === "/app/memories" && (params.get("type") ?? "").split(",")[0] === t;
                return `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors ${active ? "bg-raised text-fg" : "text-muted hover:bg-raised/60 hover:text-fg"}`;
              }}
            >
              <Icon className="h-4 w-4" />
              <span className="flex-1">{TYPE_META[t].plural}</span>
              <span className="text-xs text-faint">{(by[t] ?? 0) + (t === "note" ? (by.selection ?? 0) : 0) || ""}</span>
            </NavLink>
          );
        })}
      </div>
      <div className="my-4 border-t border-line" />
      <div className="space-y-0.5">
        <SideLink to="/app/tags" icon={<TagIcon />}>
          Tags
        </SideLink>
        <SideLink to="/app/settings" icon={<SettingsIcon />}>
          Settings
        </SideLink>
      </div>
      <div className="mt-auto border-t border-line pt-4">
        <p className="truncate px-2.5 text-xs text-faint" title={user?.email}>
          {user?.email}
        </p>
        <button className="btn btn-ghost mt-1 w-full justify-start" onClick={() => void logout().then(() => navigate("/"))}>
          <LogoutIcon className="h-4 w-4" />
          Log out
        </button>
      </div>
    </nav>
  );

  return (
    <div className="min-h-screen bg-bg">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-line bg-surface p-4 lg:block">{sidebar}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-black/60 animate-fade" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-64 animate-pop border-r border-line bg-surface p-4">
            <button className="btn btn-ghost btn-sm absolute right-3 top-3" aria-label="Close navigation" onClick={() => setOpen(false)}>
              <XIcon className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-60">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur-sm sm:px-8">
          <button className="btn btn-ghost btn-sm lg:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}>
            <MenuIcon className="h-5 w-5" />
          </button>
          {!onDashboard ? (
            <form
              role="search"
              className="relative max-w-xl flex-1"
              onSubmit={(e) => {
                e.preventDefault();
                if (q.trim()) navigate(`/app/search?q=${encodeURIComponent(q.trim())}`);
              }}
            >
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint" />
              <input id="recall-search" aria-label="Search your memories" className="input pl-9" placeholder="Search your memories…  ( / )" value={q} onChange={(e) => setQ(e.target.value)} />
            </form>
          ) : (
            <div className="flex-1" />
          )}
          <button className="btn btn-primary" onClick={() => setCapture(true)}>
            <PlusIcon className="h-4 w-4" />
            <span className="hidden sm:inline">Save</span>
            <span className="sr-only sm:hidden">Save something</span>
          </button>
        </header>
        <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-8">
          <Outlet context={{ openCapture: () => setCapture(true) }} />
        </main>
      </div>

      {capture && <QuickCapture onClose={() => setCapture(false)} />}
    </div>
  );
}

export interface LayoutContext {
  openCapture: () => void;
}
