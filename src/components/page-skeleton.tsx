import type { ReactNode } from "react";

export function PageSkeleton({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <section>
      <p className="text-sm font-medium text-sky-700">FeedbackOps Copilot</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
        {title}
      </h1>
      {children ?? (
        <div className="mt-8 min-h-64 rounded-2xl border border-dashed border-slate-300 bg-white/70" />
      )}
    </section>
  );
}
