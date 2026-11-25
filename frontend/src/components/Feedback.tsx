import type { ReactNode } from "react";
import { EmptyState, LoadingBlock, ProblemBlock } from "./ui.js";

/** Compatibility names over the primitives in `ui.tsx`, so there is one implementation of each state. */
export function Loading({ label }: { label: string }) {
  return <LoadingBlock label={label} />;
}

export function Failure({ title, message, onRetry, retryLabel = "Try again" }: { title: string; message: string; onRetry?: () => void; retryLabel?: string }) {
  return <ProblemBlock title={title} message={message} onRetry={onRetry} retryLabel={retryLabel} />;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState title={title} action={action}>
      {children}
    </EmptyState>
  );
}
