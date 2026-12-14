import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Show, UserButton, useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import {
  BarChart3,
  Download,
  FileText,
  FolderKanban,
  History,
  LayoutDashboard,
  Lock,
  Menu,
  Plus,
  Receipt,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  Users,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { canCreateExpense, canCreateProject, roleBadgeClass, roleLabel } from "@/lib/roles";
import type { Member } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  canShow?: (role?: string) => boolean;
  end?: boolean;
}

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "",
    items: [{ to: "/", label: "Dashboard", icon: LayoutDashboard, end: true }],
  },
  {
    label: "Project Management",
    items: [
      { to: "/projects", label: "All Projects", icon: FolderKanban, end: true },
      { to: "/projects/new", label: "Create Project", icon: Plus, canShow: canCreateProject },
    ],
  },
  {
    label: "Expense Management",
    items: [
      { to: "/expenses", label: "All Expenses", icon: Receipt, end: true },
      { to: "/expenses/new", label: "Add Expense", icon: Plus, canShow: canCreateExpense },
    ],
  },
  {
    label: "Predictive Analytics",
    items: [
      { to: "/analytics", label: "Cost Forecast", icon: TrendingUp },
      { to: "/predictions", label: "Prediction History", icon: History },
    ],
  },
  {
    label: "Budget Intelligence",
    items: [
      { to: "/simulator", label: "Budget Simulator", icon: SlidersHorizontal },
      { to: "/risks", label: "Risk Analysis", icon: ShieldAlert },
    ],
  },
  {
    label: "Reports",
    items: [
      { to: "/reports", label: "Financial Reports", icon: BarChart3 },
      { to: "/exports", label: "Export Data", icon: Download },
    ],
  },
  {
    label: "Settings",
    items: [
      { to: "/settings", label: "My Profile", icon: Settings },
      { to: "/settings/users", label: "User Management", icon: Users, adminOnly: true },
      { to: "/settings/security", label: "Security", icon: Lock },
    ],
  },
  {
    label: "Legal",
    items: [
      { to: "/legal/terms", label: "Terms of Service", icon: FileText },
      { to: "/legal/privacy", label: "Privacy Policy", icon: Scale },
      { to: "/legal/security", label: "Security Information", icon: ShieldCheck },
    ],
  },
];

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });
  return (
    <nav className="flex flex-col gap-4 px-3 pb-6" data-testid="sidebar-nav">
      {NAV_GROUPS.map((group) => {
        const items = group.items.filter(
          (item) =>
            (!item.adminOnly || member?.role === "admin") &&
            (!item.canShow || !member || item.canShow(member.role)),
        );
        if (items.length === 0) return null;
        return (
          <div key={group.label || "main"}>
            {group.label ? (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {group.label}
              </p>
            ) : null}
            <div className="flex flex-col gap-0.5">
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  data-testid={`nav-${item.to === "/" ? "dashboard" : item.to.replace(/\//g, "-").slice(1)}`}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors duration-150 ${
                      isActive
                        ? "bg-[#1F2937] font-medium text-blue-400"
                        : "text-slate-300 hover:bg-[#1E293B] hover:text-slate-100"
                    }`
                  }
                >
                  <item.icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-6 py-5">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-heading text-base font-bold text-white">
        IQ
      </div>
      <div>
        <p className="font-heading text-base font-bold tracking-tight text-white">BudgetIQ</p>
        <p className="text-[11px] text-slate-400">Predictive Budget Analytics</p>
      </div>
    </div>
  );
}

export default function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-svh bg-background">
      {/* Desktop sidebar — dark navy, persistent */}
      <aside
        className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col overflow-y-auto bg-sidebar text-sidebar-foreground lg:flex print:hidden"
        data-testid="sidebar-desktop"
      >
        <Brand />
        <div className="flex-1">
          <NavLinks />
        </div>
        <p className="px-6 pb-5 text-[11px] leading-relaxed text-slate-500">
          Forecasts are simplified EVM estimates, not guarantees of future expenditure.
        </p>
      </aside>

      <div className="flex min-h-svh flex-col lg:pl-64 print:pl-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-white px-4 md:px-6 print:hidden">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="lg:hidden"
                  data-testid="mobile-menu-button"
                  aria-label="Open navigation"
                />
              }
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 overflow-y-auto bg-sidebar p-0 text-sidebar-foreground">
              <SheetTitle className="sr-only">Navigation</SheetTitle>
              <Brand />
              <NavLinks onNavigate={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <div className="ml-auto flex items-center gap-3">
            <MemberBadge />
            <span data-testid="user-menu-button">
              <UserButton />
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function MemberBadge() {
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });
  if (!member) return null;
  return (
    <Badge
      variant="outline"
      data-testid="member-role-badge"
      className={roleBadgeClass(member.role)}
    >
      {roleLabel(member.role)}
    </Badge>
  );
}
