import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, TrendingUp } from "lucide-react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { formatINR, formatPct } from "@/lib/format";
import { canRunAnalysis } from "@/lib/roles";
import type { Member, ProjectDetail, ProjectRow } from "@/lib/types";
import RiskBadge from "@/components/RiskBadge";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

function MetricTile({ label, value, hint, testId }: { label: string; value: string; hint?: string; testId: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3" data-testid={testId}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-base font-semibold tabular-nums text-slate-900">{value}</p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export default function Analytics() {
  const [projectId, setProjectId] = useState("");
  const queryClient = useQueryClient();

  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const { data, isLoading } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiGet<ProjectDetail>(`/projects/${projectId}`),
    enabled: projectId !== "",
  });

  const saveMutation = useMutation({
    mutationFn: () => apiPost(`/projects/${projectId}/predictions`),
    onSuccess: () => {
      toast.success("Prediction saved to history");
      queryClient.invalidateQueries({ queryKey: ["project", projectId] });
      queryClient.invalidateQueries({ queryKey: ["predictions"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const fc = data?.forecast;
  const canForecast = fc?.predicted_final_cost !== null && fc?.predicted_final_cost !== undefined;
  const comp = fc?.completion_pct ?? 0;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Cost Forecast</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Transparent Earned Value Management forecasting per project — every number is explainable arithmetic.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-2 md:max-w-md">
            <Label>Choose a project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger data-testid="forecast-project-select">
                <SelectValue>{projectId ? projects?.find((p) => p.id === projectId)?.name ?? "Project" : "Select a project to forecast"}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(projects ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {projectId === "" ? (
        <EmptyState
          icon={TrendingUp}
          title="No project selected"
          description="Pick a project above to compute its earned value, cost performance index and predicted final cost."
        />
      ) : isLoading ? (
        <p className="py-10 text-center text-sm text-muted-foreground" data-testid="forecast-loading">Computing forecast…</p>
      ) : fc ? (
        <>
          <Card data-testid="forecast-result-card">
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  {data?.project.name}
                  <RiskBadge level={fc.risk_level} testId="forecast-risk-badge" />
                </CardTitle>
                <CardDescription>{fc.explanation}</CardDescription>
              </div>
              {canRunAnalysis(member?.role) ? (
                <Button
                  onClick={() => saveMutation.mutate()}
                  disabled={!canForecast || saveMutation.isPending}
                  data-testid="forecast-save-prediction-btn"
                >
                  <History className="h-4 w-4" />
                  {saveMutation.isPending ? "Saving…" : "Save prediction"}
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
                <MetricTile label="Allocated budget" value={formatINR(fc.budget)} testId="forecast-budget" />
                <MetricTile label="Actual cost" value={formatINR(fc.actual_cost)} testId="forecast-actual" />
                <MetricTile label="Earned value" value={fc.earned_value === null ? "—" : formatINR(fc.earned_value)} testId="forecast-ev" />
                <MetricTile label="CPI" value={fc.cpi === null ? "—" : fc.cpi.toFixed(4)} hint={fc.cpi !== null ? (fc.cpi >= 1 ? "At or under budget pace" : "Over budget pace") : undefined} testId="forecast-cpi" />
                <MetricTile label="Predicted final (EAC)" value={canForecast ? formatINR(fc.predicted_final_cost) : "—"} testId="forecast-eac" />
                <MetricTile
                  label="Predicted overrun"
                  value={canForecast ? formatPct(fc.overrun_pct) : "—"}
                  hint={(fc.overrun_pct ?? 0) > 0 ? "Above allocated budget" : "Within allocated budget"}
                  testId="forecast-overrun"
                />
              </div>

              {canForecast ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4" data-testid="forecast-walkthrough">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">How this was calculated</p>
                  <ul className="mt-2 flex flex-col gap-1 font-mono text-xs tabular-nums text-slate-700">
                    <li>EV = BAC × completion = {formatINR(fc.budget)} × {comp}% = <strong>{formatINR(fc.earned_value)}</strong></li>
                    <li>CPI = EV ÷ AC = {formatINR(fc.earned_value)} ÷ {formatINR(fc.actual_cost)} = <strong>{fc.cpi?.toFixed(4)}</strong></li>
                    <li>EAC = AC ÷ completion = {formatINR(fc.actual_cost)} ÷ {comp}% = <strong>{formatINR(fc.predicted_final_cost)}</strong> (equivalently BAC ÷ CPI)</li>
                    <li>Overrun = (EAC − BAC) ÷ BAC × 100 = ({formatINR(fc.predicted_final_cost)} − {formatINR(fc.budget)}) ÷ {formatINR(fc.budget)} × 100 = <strong>{formatPct(fc.overrun_pct)}</strong></li>
                  </ul>
                </div>
              ) : (
                <p className="rounded-lg bg-slate-50 p-4 text-sm text-muted-foreground" data-testid="forecast-insufficient">
                  {fc.status === "complete"
                    ? fc.explanation
                    : "Insufficient data: record expenses and set completion above 0% to generate a forecast. Misleading forecasts are never shown."}
                </p>
              )}

              {fc.recommended_action && canForecast ? (
                <p className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
                  <span className="font-semibold">Recommended action: </span>
                  {fc.recommended_action}
                </p>
              ) : null}

              <p className="text-xs text-muted-foreground">
                This forecast is a simplified estimate based on current cost efficiency (CPI) and recorded project
                completion. It does not guarantee future expenditure and no machine-learning model is used.{" "}
                <Link to={`/projects/${projectId}`} className="text-blue-600 hover:underline">
                  Open project detail →
                </Link>
              </p>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
