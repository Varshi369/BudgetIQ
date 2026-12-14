import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUpRight, CheckCircle2, Eye, ShieldAlert } from "lucide-react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { RISK_META, formatINR, formatPct } from "@/lib/format";
import { canRunAnalysis } from "@/lib/roles";
import type { AlertStatus, Member, RiskAlert, RiskLevel } from "@/lib/types";
import RiskBadge from "@/components/RiskBadge";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const LEVELS: (RiskLevel | "all")[] = ["all", "low", "moderate", "high", "critical"];

const STATUS_STYLES: Record<AlertStatus, string> = {
  open: "border-slate-200 bg-slate-50 text-slate-600",
  acknowledged: "border-blue-200 bg-blue-50 text-blue-700",
  resolved: "border-emerald-200 bg-emerald-50 text-emerald-700",
};

export default function Risks() {
  const queryClient = useQueryClient();
  const [level, setLevel] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState("overrun_desc");

  const params = new URLSearchParams();
  if (level !== "all") params.set("level", level);
  if (statusFilter !== "all") params.set("status", statusFilter);
  params.set("sort", sort);
  const query = params.toString();

  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });

  const { data: alerts, isLoading } = useQuery({
    queryKey: ["risks", query],
    queryFn: () => apiGet<RiskAlert[]>(`/risks?${query}`),
  });
  const canUpdateRisk = canRunAnalysis(member?.role);

  const statusMutation = useMutation({
    mutationFn: ({ projectId, status }: { projectId: string; status: AlertStatus }) =>
      apiPost(`/risks/${projectId}/status`, { status }),
    onSuccess: () => {
      toast.success("Alert status updated");
      queryClient.invalidateQueries({ queryKey: ["risks"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Risk Analysis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Alerts derived from live project forecasts using MVP thresholds: ≤0% within budget, ≤5% low, ≤15% moderate,
          ≤25% high, &gt;25% critical.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <div className="grid gap-2">
            <Label>Risk level</Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger data-testid="risk-level-filter">
                <SelectValue>{level === "all" ? "All levels" : RISK_META[level as RiskLevel].label}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {LEVELS.map((l) => (
                  <SelectItem key={l} value={l}>
                    {l === "all" ? "All levels" : RISK_META[l as RiskLevel].label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Status</Label>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger data-testid="risk-status-filter">
                <SelectValue>{statusFilter === "all" ? "All statuses" : statusFilter}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="open">Open</SelectItem>
                <SelectItem value="acknowledged">Acknowledged</SelectItem>
                <SelectItem value="resolved">Resolved</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Sort by predicted overrun</Label>
            <Select value={sort} onValueChange={setSort}>
              <SelectTrigger data-testid="risk-sort-select">
                <SelectValue>{sort === "overrun_desc" ? "Highest first" : "Lowest first"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="overrun_desc">Highest first</SelectItem>
                <SelectItem value="overrun_asc">Lowest first</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <p className="py-10 text-center text-sm text-muted-foreground" data-testid="risks-loading">Analyzing risks…</p>
      ) : (alerts ?? []).length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No risk alerts"
          description="No project currently matches the selected filters. Alerts appear automatically when forecasts cross risk thresholds."
        />
      ) : (
        <div className="flex flex-col gap-4">
          {(alerts ?? []).map((a) => (
            <Card key={a.project_id} className="border-l-4" data-testid={`risk-alert-card-${a.project_id}`}>
              <CardContent className="flex flex-col gap-3 pt-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link to={`/projects/${a.project_id}`} className="font-heading text-base font-semibold text-slate-900 hover:text-blue-600">
                      {a.project_name}
                    </Link>
                    <RiskBadge level={a.risk_level} testId={`risk-alert-level-${a.project_id}`} />
                    {a.is_demo ? (
                      <Badge variant="outline" className="border-amber-200 bg-amber-50 text-[10px] text-amber-700">
                        DEMO
                      </Badge>
                    ) : null}
                    <Badge variant="outline" className={`text-[10px] capitalize ${STATUS_STYLES[a.status]}`} data-testid={`risk-alert-status-${a.project_id}`}>
                      {a.status}
                    </Badge>
                  </div>
                  <div className="flex gap-2">
                    {canUpdateRisk && a.status === "open" ? (
                      <Button variant="outline" size="sm" onClick={() => statusMutation.mutate({ projectId: a.project_id, status: "acknowledged" })} data-testid={`risk-ack-${a.project_id}`}>
                        Acknowledge
                      </Button>
                    ) : null}
                    {canUpdateRisk && a.status !== "resolved" ? (
                      <Button variant="outline" size="sm" onClick={() => statusMutation.mutate({ projectId: a.project_id, status: "resolved" })} data-testid={`risk-resolve-${a.project_id}`}>
                        <CheckCircle2 className="h-4 w-4" /> Mark resolved
                      </Button>
                    ) : canUpdateRisk ? (
                      <Button variant="outline" size="sm" onClick={() => statusMutation.mutate({ projectId: a.project_id, status: "open" })} data-testid={`risk-reopen-${a.project_id}`}>
                        Reopen
                      </Button>
                    ) : null}
                    <Button render={<Link to={`/projects/${a.project_id}`} />} size="sm" variant="ghost" data-testid={`risk-view-${a.project_id}`}>
                      <Eye className="h-4 w-4" /> View project
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Predicted overrun</p>
                    <p className="font-mono text-sm font-semibold tabular-nums text-red-600">{formatPct(a.overrun_pct)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Allocated budget</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{formatINR(a.budget)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Actual expenditure</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{formatINR(a.actual_cost)}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Predicted final</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">{a.predicted_final_cost === null ? "—" : formatINR(a.predicted_final_cost)}</p>
                  </div>
                </div>

                <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
                  <p className="text-slate-700">
                    <span className="font-semibold">Why flagged: </span>
                    {a.explanation}
                  </p>
                  <p className="text-slate-700">
                    <span className="font-semibold">Recommended action: </span>
                    {a.recommended_action}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldAlert className="h-3.5 w-3.5" />
        Thresholds are configurable MVP classification bands, not universal industry standards.
        <ArrowUpRight className="h-3.5 w-3.5" />
      </p>
    </div>
  );
}

function Label({ children }: { children: string }) {
  return <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">{children}</span>;
}
