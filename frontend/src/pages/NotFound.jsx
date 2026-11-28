import { FileQuestion } from "lucide-react";
import EmptyState from "../components/EmptyState";

/**
 * Simple fallback page rendered for unrecognized application routes.
 */
export default function NotFound() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-8 shadow-xs">
      <EmptyState
        icon={FileQuestion}
        title="404 — Page Not Found"
        description="The requested route does not exist in the student dashboard. Return to the dashboard or select a section from the sidebar."
        actionLabel="Return to Dashboard"
        actionTo="/"
      />
    </div>
  );
}

