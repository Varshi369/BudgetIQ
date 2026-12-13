import type { RiskLevel } from "@/lib/types";

// INR formatting with Indian digit grouping: ₹10,00,000 (spec §3).
export function formatINR(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (compact) {
    const abs = Math.abs(value);
    if (abs >= 1e7) return `₹${(value / 1e7).toFixed(2)} Cr`;
    if (abs >= 1e5) return `₹${(value / 1e5).toFixed(2)} L`;
    if (abs >= 1e3) return `₹${(value / 1e3).toFixed(1)} K`;
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatPct(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export const RISK_META: Record<RiskLevel, { label: string; badge: string; color: string }> = {
  within_budget: {
    label: "Within Budget",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    color: "#10B981",
  },
  low: {
    label: "Low Risk",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    color: "#3B82F6",
  },
  moderate: {
    label: "Moderate Risk",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    color: "#F59E0B",
  },
  high: {
    label: "High Risk",
    badge: "bg-orange-50 text-orange-800 border-orange-200",
    color: "#F97316",
  },
  critical: {
    label: "Critical Risk",
    badge: "bg-red-50 text-red-700 border-red-200",
    color: "#EF4444",
  },
  insufficient_data: {
    label: "No Forecast",
    badge: "bg-slate-100 text-slate-600 border-slate-200",
    color: "#94A3B8",
  },
};

export const STATUS_LABELS: Record<string, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On Hold",
  completed: "Completed",
  archived: "Archived",
};

export const CHART_COLORS = {
  allocated: "#2563EB",
  actual: "#F59E0B",
  predicted: "#10B981",
  negative: "#EF4444",
};
export { EXPENSE_CATEGORIES } from "@/lib/types";

