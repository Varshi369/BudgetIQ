import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  FolderKanban,
  IndianRupee,
  Receipt,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { CHART_COLORS, RISK_META, formatDate, formatINR, formatPct } from "@/lib/format";
import type { DashboardData, RiskLevel } from "@/lib/types";
import KpiCard from "@/components/KpiCard";
import RiskBadge from "@/components/RiskBadge";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const tooltipStyle = {
  backgroundColor: "#0F172A",
  border: "none",
  borderRadius: 8,
  color: "#F8FAFC",
  fontSize: 12,
};

const PERIODS: Record<string, number> = { "3": 3, "6": 6, "12": 12 };

export default function Dashboard() {
  const [period, setPeriod] = useState("6");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboard"],
    queryFn: () => apiGet<DashboardData>("/dashboard"),
  });

  const kpis = data?.kpis;
  const trend = (data?.monthly_trend ?? []).slice(-PERIODS[period]);
  const lastTwo = data?.monthly_trend ?? [];
  const mom =
    lastTwo.length >= 2 && lastTwo[lastTwo.length - 2].amount > 0
      ? ((lastTwo[lastTwo.length - 1].amount - lastTwo[lastTwo.length - 2].amount) /
          lastTwo[lastTwo.length - 2].amount) *
        100
      : null;

  const compareData = (data?.projects ?? []).map((p) => ({
    name: p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name,
    Allocated: p.budget,
    Actual: p.actual_cost,
    Predicted: p.predicted_final_cost ?? p.actual_cost,
  }));

  const healthData = (Object.entries(data?.health ?? {}) as [RiskLevel, number][])
    .filter(([, count]) => count > 0)
    .map(([level, count]) => ({
      name: RISK_META[level].label,
      value: count,
      color: RISK_META[level].color,
    }));

  const alerts = data?.risk_alerts ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Financial Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Live portfolio metrics computed from your projects, expenses and forecasts.
          </p>
        </div>
      </div>

      {isError ? (
        <div
          className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
          data-testid="dashboard-error-banner"
        >
          Could not reach the BudgetIQ API just now — figures below may be incomplete. Retry by refreshing.
        </div>
      ) : null}

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KpiCard
          testId="kpi-total-budget"
          label="Allocated Budget"
          value={isLoading ? "…" : formatINR(kpis?.total_budget)}
          icon={Wallet}
          sub="Sum of project budgets (excl. archived)"
        />
        <KpiCard
          testId="kpi-total-actual"
          label="Actual Expenditure"
          value={isLoading ? "…" : formatINR(kpis?.total_actual)}
          icon={IndianRupee}
          tone={mom !== null && mom > 0 ? "warning" : "default"}
          sub={mom !== null ? `${mom > 0 ? "▲" : "▼"} ${Math.abs(mom).toFixed(1)}% vs last month` : "Recorded expenses to date"}
        />
        <KpiCard
          testId="kpi-total-predicted"
          label="Predicted Final"
          value={isLoading ? "…" : formatINR(kpis?.total_predicted)}
          icon={TrendingUp}
          sub="EVM estimate at completion"
        />
        <KpiCard
          testId="kpi-active-projects"
          label="Active Projects"
          value={isLoading ? "…" : String(kpis?.active_projects ?? 0)}
          icon={FolderKanban}
          sub="Status: Active"
        />
        <KpiCard
          testId="kpi-budget-variance"
          label="Budget Variance"
          value={isLoading ? "…" : formatINR(kpis?.budget_variance)}
          icon={TrendingDown}
          tone={(kpis?.budget_variance ?? 0) >= 0 ? "positive" : "negative"}
          sub={formatINR(kpis?.budget_variance ?? 0).startsWith("-") ? "Projected overrun" : "Projected saving"}
        />
        <KpiCard
          testId="kpi-at-risk"
          label="At Financial Risk"
          value={isLoading ? "…" : String(kpis?.at_risk_projects ?? 0)}
          icon={ShieldAlert}
          tone={(kpis?.at_risk_projects ?? 0) > 0 ? "negative" : "positive"}
          sub="Moderate risk or worse"
        />
      </div>

      {/* Budget comparison + health */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Budget vs Actual vs Predicted</CardTitle>
            <CardDescription>Per-project allocated budget, recorded spend and EVM forecast (INR)</CardDescription>
          </CardHeader>
          <CardContent>
            {compareData.length === 0 ? (
              <EmptyState
                icon={FolderKanban}
                title="No projects yet"
                description="Create your first project to see budget comparisons here."
                action={
                  <Link to="/projects/new" className="text-sm font-medium text-blue-600 hover:underline">
                    Create a project →
                  </Link>
                }
              />
            ) : (
              <div className="h-72" data-testid="budget-comparison-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compareData} margin={{ top: 4, right: 4, left: 8, bottom: 24 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} angle={-18} textAnchor="end" height={48} />
                    <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                    <Tooltip
                      contentStyle={tooltipStyle}
                      formatter={(value: number) => formatINR(value)}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="Allocated" fill={CHART_COLORS.allocated} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Actual" fill={CHART_COLORS.actual} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Predicted" fill={CHART_COLORS.predicted} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle>Project Health</CardTitle>
            <CardDescription>Risk classification from predicted overrun</CardDescription>
          </CardHeader>
          <CardContent>
            {healthData.length === 0 ? (
              <EmptyState icon={Activity} title="Nothing to classify yet" description="Risk levels appear once projects have expenses and progress." />
            ) : (
              <div className="h-72" data-testid="health-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={healthData} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85} paddingAngle={2}>
                      {healthData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(value: number, name: string) => [`${value} project${value === 1 ? "" : "s"}`, name]} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Monthly trend + risk alerts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="flex flex-row items-start justify-between">
            <div>
              <CardTitle>Monthly Expenditure Trend</CardTitle>
              <CardDescription>Recorded expenses per month with cumulative spend</CardDescription>
            </div>
            <Select value={period} onValueChange={setPeriod}>
              <SelectTrigger size="sm" className="w-36" data-testid="dashboard-period-select">
                <SelectValue>{`Last ${PERIODS[period]} months`}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="3">Last 3 months</SelectItem>
                <SelectItem value="6">Last 6 months</SelectItem>
                <SelectItem value="12">Last 12 months</SelectItem>
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent>
            <div className="h-72" data-testid="monthly-trend-chart">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={trend} margin={{ top: 4, right: 4, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="amount" name="Monthly spend" fill={CHART_COLORS.actual} radius={[3, 3, 0, 0]} />
                  <Line type="monotone" dataKey="cumulative" name="Cumulative" stroke={CHART_COLORS.allocated} strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Financial Risk Alerts</CardTitle>
              <CardDescription>Derived from live forecasts</CardDescription>
            </div>
            <Link to="/risks" className="text-xs font-medium text-blue-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {alerts.length === 0 ? (
              <EmptyState icon={ShieldAlert} title="No active alerts" description="No project is currently flagged at moderate risk or above." />
            ) : (
              alerts.slice(0, 5).map((a) => (
                <div key={a.project_id} className="rounded-lg border border-slate-200 p-3" data-testid="risk-alert-item">
                  <div className="flex items-center justify-between gap-2">
                    <Link to={`/projects/${a.project_id}`} className="truncate text-sm font-medium text-slate-900 hover:text-blue-600">
                      {a.project_name}
                    </Link>
                    <RiskBadge level={a.risk_level} testId={`alert-risk-${a.project_id}`} />
                  </div>
                  <p className="mt-1 font-mono text-xs tabular-nums text-slate-600">
                    Predicted overrun: <span className="font-semibold text-red-600">{formatPct(a.overrun_pct)}</span>
                  </p>
                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{a.explanation}</p>
                  {a.status !== "open" ? (
                    <Badge variant="secondary" className="mt-2 text-[10px] capitalize">
                      {a.status}
                    </Badge>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent expenses + project overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Expenses</CardTitle>
              <CardDescription>Latest recorded spend</CardDescription>
            </div>
            <Link to="/expenses" className="text-xs font-medium text-blue-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {(data?.recent_expenses ?? []).length === 0 ? (
              <EmptyState icon={Receipt} title="No expenses yet" description="Record an expense to see it appear here." />
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100">
                {data?.recent_expenses.map((e) => (
                  <li key={e.id} className="flex items-center justify-between gap-3 py-2.5" data-testid="recent-expense-item">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{e.description}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {e.project_name} · {e.category} · {formatDate(e.expense_date)}
                      </p>
                    </div>
                    <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">{formatINR(e.amount)}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Project Overview</CardTitle>
              <CardDescription>Budget health across the portfolio</CardDescription>
            </div>
            <Link to="/projects" className="text-xs font-medium text-blue-600 hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {(data?.projects ?? []).length === 0 ? (
              <EmptyState icon={FolderKanban} title="No projects yet" description="Create a project to populate this table." />
            ) : (
              <Table data-testid="project-overview-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Project</TableHead>
                    <TableHead className="text-right">Budget</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead>Completion</TableHead>
                    <TableHead className="text-right">Predicted</TableHead>
                    <TableHead>Risk</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(data?.projects ?? []).slice(0, 8).map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <Link to={`/projects/${p.id}`} className="font-medium text-slate-900 hover:text-blue-600" data-testid={`overview-project-${p.id}`}>
                          {p.name}
                          {p.is_demo ? (
                            <Badge variant="outline" className="ml-2 border-amber-200 bg-amber-50 text-[10px] text-amber-700">
                              DEMO
                            </Badge>
                          ) : null}
                        </Link>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatINR(p.budget, true)}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost, true)}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
                            <div className="h-full rounded-full bg-blue-600" style={{ width: `${p.completion}%` }} />
                          </div>
                          <span className="text-xs text-slate-500">{p.completion}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {p.predicted_final_cost === null ? "—" : formatINR(p.predicted_final_cost, true)}
                      </TableCell>
                      <TableCell>
                        <RiskBadge level={p.risk_level} testId={`overview-risk-${p.id}`} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="text-xs text-muted-foreground">
        Forecasts are simplified EVM estimates based on current cost efficiency and recorded completion — they are not
        guarantees of future expenditure, and no machine-learning model is used.
      </p>
    </div>
  );
}
