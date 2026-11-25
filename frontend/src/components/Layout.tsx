import type { ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { useSession } from "../lib/session.js";
import { Spinner } from "./ui.js";

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-md px-3 py-1.5 text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
    isActive ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
  }`;

export function Layout({ children }: { children: ReactNode }) {
  const { user, loading, notice, signOut } = useSession();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-10 focus:rounded-md focus:bg-slate-900 focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <Link to="/" className="text-xl font-semibold tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
            SaySo
          </Link>
          <nav aria-label="Main" className="flex flex-wrap items-center gap-2">
            <NavLink to="/courses" className={navLinkClass}>
              Courses
            </NavLink>
            {!loading && user && (
              <>
                <NavLink to="/dashboard" className={navLinkClass}>
                  My progress
                </NavLink>
                <NavLink to="/review" className={navLinkClass}>
                  Review
                </NavLink>
                <NavLink to="/onboarding" className={navLinkClass}>
                  My language
                </NavLink>
                {user.role === "admin" && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}
              </>
            )}
          </nav>
          <div className="flex items-center gap-2 text-sm">
            {loading && <Spinner label="Checking your session" />}
            {!loading && user && (
              <>
                <span className="text-slate-600">
                  Signed in as <span className="font-medium text-slate-900">{user.firstName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOut().then(() => navigate("/"));
                  }}
                  className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  Sign out
                </button>
              </>
            )}
            {!loading && !user && (
              <>
                <Link
                  to="/login"
                  className="rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
        {notice && (
          <p role="status" className="bg-amber-50 px-4 py-2 text-center text-xs text-amber-900">
            {notice}
          </p>
        )}
      </header>

      <main id="main" className="mx-auto w-full max-w-5xl flex-1 px-4 py-8">
        {children}
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500">
          <span>SaySo · structured lessons, vocabulary, grammar and quizzes.</span>
          <Link to="/status" className="underline hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900">
            Connection status
          </Link>
        </div>
      </footer>
    </div>
  );
}
