import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  testId?: string;
}

export default function EmptyState({ icon: Icon, title, description, action, testId }: EmptyStateProps) {
  return (
    <div
      className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-12 text-center"
      data-testid={testId ?? "empty-state"}
    >
      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-sm">
        <Icon className="h-5 w-5 text-slate-400" />
      </span>
      <p className="mt-1 font-heading text-sm font-semibold text-slate-800">{title}</p>
      <p className="max-w-sm text-sm text-muted-foreground">{description}</p>
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
