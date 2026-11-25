import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useSession } from "../lib/session.js";
import { EmptyState, LoadingBlock } from "./ui.js";

/**
 * The server refuses every admin write from a learner (403) and every anonymous call (401); this
 * guard only keeps a student from staring at a form that could never save. It is never the check.
 */
export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useSession();
  const { pathname } = useLocation();

  if (loading) return <LoadingBlock label="Checking your account…" />;

  if (!user) {
    return (
      <EmptyState
        titleAs="h1"
        title="Sign in to use the content tools"
        action={<Link className="text-sm font-medium underline" to={`/login?next=${encodeURIComponent(pathname)}`}>Sign in</Link>}
      >
        The admin tools change what every learner sees, so they need an admin account.
      </EmptyState>
    );
  }

  if (user.role !== "admin") {
    return (
      <EmptyState titleAs="h1" title="This area is for administrators" action={<Link className="text-sm font-medium underline" to="/courses">Back to the courses</Link>}>
        Your account ({user.email}) can learn but not publish. Ask an admin if that is wrong.
      </EmptyState>
    );
  }

  return <>{children}</>;
}
