import { Link } from "react-router-dom";
import { EmptyState } from "../components/ui.js";

export default function NotFound() {
  return (
    <EmptyState
      titleAs="h1"
      title="We could not find that page"
      action={
        <Link
          to="/"
          className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
        >
          Back to the home page
        </Link>
      }
    >
      The address may be mistyped or the page may have moved. The home page links to everything we teach.
    </EmptyState>
  );
}
