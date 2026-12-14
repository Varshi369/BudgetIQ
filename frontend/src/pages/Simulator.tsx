import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { RotateCcw, Save, SlidersHorizontal, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPost, errorMessage } from "@/lib/api";
import { calcScenario, type ScenarioCalc } from "@/lib/evm";
import { formatINR } from "@/lib/format";
import { canDeleteScenario, canRunAnalysis } from "@/lib/roles";
import type { Member, ProjectDetail, ProjectRow, Scenario } from "@/lib/types";
import RiskBadge from "@/components/RiskBadge";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

interface SimInputs {
  developer_count: number;
  monthly_cost: number;
  duration_months: number;
  infrastructure_cost: number;
  software_cost: number;
  contingency_pct: number;
  completion_pct: number;
}

const DEFAULTS: SimInputs = {
  developer_count: 5,
  monthly_cost: 60000,
  duration_months: 12,
  infrastructure_cost: 80000,
  software_cost: 100000,
  contingency_pct: 10,
  completion_pct: 0,
};

function SliderRow({
  label,
  min,
  max,
  step,
  value,
  onChange,
  display,
  testId,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
  display: (v: number) => string;
  testId: string;
}) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <Label>{label}</Label>
        <span className="font-mono text-xs font-semibold tabular-nums text-slate-700">{display(value)}</span>
      </div>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-blue-600"
          data-testid={`${testId}-slider`}
        />
        <Input
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-28 shrink-0"
          data-testid={`${testId}-input`}
        />
      </div>
    </div>
  );
}

export default function Simulator() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState(searchParams.get("project") ?? "");
  const [inputs, setInputs] = useState<SimInputs>(DEFAULTS);
  const [scenarioName, setScenarioName] = useState("");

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

  const { data: detail } = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => apiGet<ProjectDetail>(`/projects/${projectId}`),
    enabled: projectId !== "",
  });

  const { data: scenarios } = useQuery({
    queryKey: ["scenarios", projectId],
    queryFn: () => apiGet<Scenario[]>(`/projects/${projectId}/scenarios`),
    enabled: projectId !== "",
  });

  // When the selected project changes, seed the completion slider from the live project.
  useEffect(() => {
    if (detail?.project) {
      setInputs((v) => ({ ...v, completion_pct: detail.project.completion }));
    }
  }, [detail?.project?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const budget = detail?.project.budget ?? 0;
  const calc: ScenarioCalc | null = useMemo(
    () => (projectId && budget > 0 ? calcScenario(inputs, budget) : null),
    [inputs, budget, projectId],
  );

  const set = (key: keyof SimInputs, value: number) => setInputs((v) => ({ ...v, [key]: value }));

  const saveMutation = useMutation({
    mutationFn: () => apiPost<Scenario>(`/projects/${projectId}/scenarios`, { ...inputs, name: scenarioName.trim() || `Scenario ${new Date().toLocaleString("en-IN")}` }),
    onSuccess: () => {
      toast.success("Scenario saved");
      setScenarioName("");
      queryClient.invalidateQueries({ queryKey: ["scenarios", projectId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/scenarios/${id}`),
    onSuccess: () => {
      toast.success("Scenario deleted");
      queryClient.invalidateQueries({ queryKey: ["scenarios", projectId] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const scenarioChart = (scenarios ?? []).map((s) => ({
    name: s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name,
    "Simulated total": s.simulated_total,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Budget Simulator</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          What-if resource planning — drag the sliders and watch the simulated cost recalculate live. Saved scenarios are
          simulation plans, distinct from the actual-expenditure forecast.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 md:max-w-md">
          <div className="grid gap-2">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger data-testid="simulator-project-select">
                <SelectValue>
                  {projectId ? projects?.find((p) => p.id === projectId)?.name ?? "Project" : "Select a project to simulate"}
                </SelectValue>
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
          icon={SlidersHorizontal}
          title="No project selected"
          description="Choose a project above to start simulating alternative budget scenarios."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Simulation inputs</CardTitle>
              <CardDescription>Developer Cost = developers × monthly cost × months; contingency applies to the subtotal</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <SliderRow label="Number of developers" min={1} max={50} step={1} value={inputs.developer_count} onChange={(v) => set("developer_count", v)} display={(v) => `${v}`} testId="sim-developers" />
              <SliderRow label="Average monthly developer cost (INR)" min={10000} max={300000} step={1000} value={inputs.monthly_cost} onChange={(v) => set("monthly_cost", v)} display={(v) => formatINR(v)} testId="sim-monthly-cost" />
              <SliderRow label="Estimated duration (months)" min={1} max={36} step={1} value={inputs.duration_months} onChange={(v) => set("duration_months", v)} display={(v) => `${v} mo`} testId="sim-duration" />
              <SliderRow label="Current completion (%)" min={0} max={100} step={1} value={inputs.completion_pct} onChange={(v) => set("completion_pct", v)} display={(v) => `${v}%`} testId="sim-completion" />
              <SliderRow label="Additional infrastructure costs (INR)" min={0} max={1000000} step={5000} value={inputs.infrastructure_cost} onChange={(v) => set("infrastructure_cost", v)} display={(v) => formatINR(v)} testId="sim-infrastructure" />
              <SliderRow label="Additional software costs (INR)" min={0} max={1000000} step={5000} value={inputs.software_cost} onChange={(v) => set("software_cost", v)} display={(v) => formatINR(v)} testId="sim-software" />
              <SliderRow label="Contingency (%)" min={0} max={50} step={1} value={inputs.contingency_pct} onChange={(v) => set("contingency_pct", v)} display={(v) => `${v}%`} testId="sim-contingency" />

              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setInputs(DEFAULTS)} data-testid="simulator-reset-btn">
                  <RotateCcw className="h-4 w-4" /> Reset
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex flex-col gap-6 lg:col-span-5">
            <Card data-testid="simulator-result-card">
              <CardHeader>
                <CardTitle>Live result</CardTitle>
                <CardDescription>Recalculated on every change</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Current allocated budget</span>
                  <span className="font-mono text-sm font-semibold tabular-nums" data-testid="simulator-budget">{formatINR(budget)}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Simulated project cost</span>
                  <span className="font-mono text-lg font-bold tabular-nums" data-testid="simulator-total">{calc ? formatINR(calc.total) : "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Difference from budget</span>
                  <span className={`font-mono text-sm font-semibold tabular-nums ${calc && calc.difference > 0 ? "text-red-600" : "text-emerald-600"}`} data-testid="simulator-difference">
                    {calc ? `${calc.difference > 0 ? "+" : ""}${formatINR(calc.difference)}` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground">Share of budget consumed</span>
                  <span className="font-mono text-sm font-semibold tabular-nums" data-testid="simulator-budget-share">
                    {calc ? `${calc.budget_used_pct.toFixed(1)}%` : "—"}
                  </span>
                </div>
                {calc ? (
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Simulated risk classification</span>
                    <RiskBadge level={calc.risk} testId="simulator-risk-badge" />
                  </div>
                ) : null}

                <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Breakdown</p>
                  <ul className="mt-1.5 flex flex-col gap-1 font-mono text-xs tabular-nums text-slate-700">
                    <li className="flex justify-between"><span>Developer cost</span><span>{calc ? formatINR(calc.developer_cost) : "—"}</span></li>
                    <li className="flex justify-between"><span>Additional costs</span><span>{calc ? formatINR(calc.additional_cost) : "—"}</span></li>
                    <li className="flex justify-between"><span>Contingency</span><span>{calc ? formatINR(calc.contingency_cost) : "—"}</span></li>
                  </ul>
                </div>

                {canRunAnalysis(member?.role) ? (
                  <div className="mt-2 grid gap-2">
                    <Label htmlFor="scenario-name">Scenario name</Label>
                    <div className="flex gap-2">
                      <Input
                        id="scenario-name"
                        value={scenarioName}
                        onChange={(e) => setScenarioName(e.target.value)}
                        placeholder="e.g. Lean Q3 plan"
                        data-testid="scenario-name-input"
                      />
                      <Button onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending || !calc} data-testid="scenario-save-btn">
                        <Save className="h-4 w-4" />
                        {saveMutation.isPending ? "Saving…" : "Save"}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>

          <Card className="lg:col-span-12">
            <CardHeader>
              <CardTitle>Saved scenarios for this project</CardTitle>
              <CardDescription>Compare alternative plans against the allocated budget — save at least three to compare</CardDescription>
            </CardHeader>
            <CardContent>
              {(scenarios ?? []).length === 0 ? (
                <EmptyState
                  icon={SlidersHorizontal}
                  title="No scenarios saved yet"
                  description="Adjust the sliders and save your first scenario to start comparing plans."
                />
              ) : (
                <>
                  <div className="h-64" data-testid="simulator-comparison-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scenarioChart} margin={{ top: 4, right: 4, left: 8, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
                        <Bar dataKey="Simulated total" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                        <ReferenceLine y={budget} stroke="#2563EB" strokeDasharray="6 4" label={{ value: "Allocated budget", fill: "#2563EB", fontSize: 11, position: "insideTopRight" }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <Table className="mt-4" data-testid="simulator-scenarios-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Scenario</TableHead>
                        <TableHead className="text-right">Developers</TableHead>
                        <TableHead className="text-right">Monthly cost</TableHead>
                        <TableHead className="text-right">Duration</TableHead>
                        <TableHead className="text-right">Infra + software</TableHead>
                        <TableHead className="text-right">Contingency</TableHead>
                        <TableHead className="text-right">Simulated total</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(scenarios ?? []).map((s) => (
                        <TableRow key={s.id} data-testid={`simulator-scenario-row-${s.id}`}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{s.developer_count}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(s.monthly_cost)}</TableCell>
                          <TableCell className="text-right">{s.duration_months} mo</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(s.infrastructure_cost + s.software_cost)}</TableCell>
                          <TableCell className="text-right">{s.contingency_pct}%</TableCell>
                          <TableCell className="text-right font-mono font-semibold tabular-nums">{formatINR(s.simulated_total)}</TableCell>
                          <TableCell className="text-right">
                            {canDeleteScenario(member, s, detail?.project) ? (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => deleteMutation.mutate(s.id)}
                                data-testid={`simulator-scenario-delete-${s.id}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <span className="text-xs text-muted-foreground">View only</span>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
