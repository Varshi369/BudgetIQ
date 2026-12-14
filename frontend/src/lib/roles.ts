import type { Member, UserRole } from "@/lib/types";

export interface RoleMeta {
  label: string;
  description: string;
  badgeClass: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  admin: {
    label: "Admin",
    description: "Full access to all projects, expenses, analytics, demo data, and user management.",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-700",
  },
  finance_lead: {
    label: "Financial Leader",
    description: "View and manage all projects, expenses, forecasts, scenarios, and risk alerts across the portfolio.",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-700",
  },
  manager: {
    label: "Project Manager",
    description: "Create and manage their own projects, log expenses, and run forecasts and simulations.",
    badgeClass: "border-slate-200 bg-slate-50 text-slate-700",
  },
  analyst: {
    label: "Financial Analyst",
    description: "View all projects, save forecast snapshots, model budget scenarios, update risk alerts, and export reports.",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-700",
  },
  team_member: {
    label: "Team Member",
    description: "View portfolio projects and log, edit, or delete their own expenses.",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-700",
  },
  viewer: {
    label: "Viewer",
    description: "Read-only access to projects, expenses, forecasts, risk analysis, and financial reports.",
    badgeClass: "border-slate-200 bg-slate-100 text-slate-600",
  },
};

export function roleLabel(role?: string): string {
  if (role && role in ROLE_META) return ROLE_META[role as UserRole].label;
  return "Project Manager";
}

export function roleDescription(role?: string): string {
  if (role && role in ROLE_META) return ROLE_META[role as UserRole].description;
  return ROLE_META.manager.description;
}

export function roleBadgeClass(role?: string): string {
  if (role && role in ROLE_META) return ROLE_META[role as UserRole].badgeClass;
  return ROLE_META.manager.badgeClass;
}

export function canCreateProject(role?: string): boolean {
  return role === "admin" || role === "finance_lead" || role === "manager";
}

export function canManageProject(
  member: Member | undefined,
  project: { owner_id: string; is_demo: boolean },
): boolean {
  if (!member) return false;
  if (project.is_demo) return member.role === "admin";
  if (member.role === "admin" || member.role === "finance_lead") return true;
  if (member.role === "manager") return project.owner_id === member.user_id;
  return false;
}

export function canCreateExpense(role?: string): boolean {
  return role === "admin" || role === "finance_lead" || role === "manager" || role === "team_member";
}

export function canMutateExpense(
  member: Member | undefined,
  expense: { owner_id?: string; created_by?: string; is_demo?: boolean },
): boolean {
  if (!member) return false;
  if (member.role === "admin") return true;
  if (member.role === "finance_lead") return !expense.is_demo;
  if (member.role === "manager") {
    return expense.owner_id === member.user_id || expense.created_by === member.user_id;
  }
  if (member.role === "team_member") {
    return expense.created_by === member.user_id;
  }
  return false;
}

export function canRunAnalysis(role?: string): boolean {
  return role === "admin" || role === "finance_lead" || role === "manager" || role === "analyst";
}

export function canDeleteScenario(
  member: Member | undefined,
  scenario: { created_by?: string; is_demo?: boolean },
  project?: { owner_id: string; is_demo: boolean },
): boolean {
  if (!member) return false;
  if (member.role === "admin") return true;
  if (member.role === "finance_lead") return !(project?.is_demo ?? scenario.is_demo);
  if (member.role === "manager" || member.role === "analyst") {
    return scenario.created_by === member.user_id || project?.owner_id === member.user_id;
  }
  return false;
}
