import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Archive,
  ArrowLeft,
  FolderKanban,
  History,
  Pencil,
  Plus,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiDelete, apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { formatDate, formatDateTime, formatINR, formatPct } from "@/lib/format";
import {
  canCreateExpense,
  canDeleteScenario,
  canManageProject,
  canMutateExpense,
  canRunAnalysis,
} from "@/lib/roles";
import type { Member, ProjectDetail as ProjectDetailData } from "@/lib/types";
import ExpenseForm, { expenseToForm, type ExpenseFormValues } from "@/components/ExpenseForm";
import ProjectForm, { projectToForm } from "@/components/ProjectForm";
import RiskBadge from "@/components/RiskBadge";
import ConfirmDialog from "@/components/ConfirmDialog";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

export default function ProjectDetail() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    retry: false,
  });
  const { data, isLoading, isError } = useQuery({
    queryKey: ["project", id],
    queryFn: () => apiGet<ProjectDetailData>(`/projects/${id}`),
  });

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [expenseDialogOpen, setExpenseDialogOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<{ id: string; values: ExpenseFormValues } | null>(null);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["project", id] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["predictions"] });
    queryClient.invalidateQueries({ queryKey: ["scenarios"] });
  };

  const updateMutation = useMutation({
    mutationFn: (values: ReturnType<typeof projectToForm>) => apiPatch(`/projects/${id}`, values),
    onSuccess: () => {
      toast.success("Project updated");
      invalidate();
      setEditOpen(false);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const expenseMutation = useMutation({
    mutationFn: ({ values, expenseId }: { values: ExpenseFormValues; expenseId?: string }) =>
      expenseId
        ? apiPatch(`/expenses/${expenseId}`, values)
        : apiPost("/expenses", { ...values, project_id: id }),
    onSuccess: (_res, vars) => {
      toast.success(vars.expenseId ? "Expense updated" : "Expense recorded");
      invalidate();
      setExpenseDialogOpen(false);
      setEditingExpense(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (expenseId: string) => apiDelete(`/expenses/${expenseId}`),
    onSuccess: () => {
      toast.success("Expense deleted — project totals recalculated");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const savePredictionMutation = useMutation({
    mutationFn: () => apiPost(`/projects/${id}/predictions`),
    onSuccess: () => {
      toast.success("Prediction snapshot saved to history");
      invalidate();
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteProjectMutation = useMutation({
    mutationFn: () => apiDelete(`/projects/${id}`),
    onSuccess: () => {
      toast.success("Project deleted");
      invalidate();
      navigate("/projects");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (isLoading) {
    return <p className="py-16 text-center text-sm text-muted-foreground" data-testid="project-detail-loading">Loading project…</p>;
  }

  if (isError || !data) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Project not available"
        description="This project does not exist or you are not authorized to view it."
        action={
          <Button render={<Link to="/projects" />} variant="outline" size="sm">
            Back to projects
          </Button>
        }
      />
    );
  }

  const { project, forecast, expenses, predictions, scenarios } = data;
  const remaining = project.budget - data.actual_cost;
  const canManage = canManageProject(member, project);
  const canAddExpense = canCreateExpense(member?.role);
  const canAnalyze = canRunAnalysis(member?.role);
  const predictionChart = [...predictions]
    .reverse()
    .map((p) => ({
      date: formatDateTime(p.created_at).split(",")[0],
      Actual: p.actual_cost,
      Predicted: p.predicted_final_cost,
    }));
  const scenarioChart = scenarios.map((s) => ({
    name: s.name.length > 16 ? `${s.name.slice(0, 15)}…` : s.name,
    "Simulated cost": s.simulated_total,
  }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/projects" />} data-testid="detail-back-btn">
          <ArrowLeft className="h-4 w-4" /> Back to projects
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-heading text-2xl font-bold tracking-tight">{project.name}</h1>
            {project.is_demo ? (
              <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-700" data-testid="demo-badge">
                DEMO DATA
              </Badge>
            ) : null}
            <Badge variant="secondary" className="capitalize">
              {project.status.replace("_", " ")}
            </Badge>
            <RiskBadge level={forecast.risk_level} testId="detail-risk-badge" />
          </div>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            {project.client_name ? `${project.client_name} · ` : ""}Managed by {project.owner_name || "Unknown"} ·{" "}
            {formatDate(project.start_date)} → {formatDate(project.end_date)}
          </p>
          {project.description ? <p className="mt-2 max-w-3xl text-sm text-slate-600">{project.description}</p> : null}
        </div>
        {canManage ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)} data-testid="detail-edit-btn">
              <Pencil className="h-4 w-4" /> Edit
            </Button>
            <Button variant="outline" size="sm" onClick={() => setArchiveOpen(true)} data-testid="detail-archive-btn">
              <Archive className="h-4 w-4" /> {project.status === "archived" ? "Restore" : "Archive"}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setDeleteOpen(true)}
              data-testid="detail-delete-btn"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          </div>
        ) : null}
      </div>

      {/* Budget summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Allocated budget</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums" data-testid="detail-budget-value">{formatINR(project.budget)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Actual expenditure</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums" data-testid="detail-actual-value">{formatINR(data.actual_cost)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{expenses.length} expense record{expenses.length === 1 ? "" : "s"}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Remaining budget</p>
            <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${remaining < 0 ? "text-red-600" : "text-emerald-600"}`} data-testid="detail-remaining-value">
              {formatINR(remaining)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Completion</p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{project.completion}%</p>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div className="h-full rounded-full bg-blue-600" style={{ width: `${project.completion}%` }} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Forecast card */}
      <Card data-testid="forecast-card">
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Predictive Cost Forecast (EVM)</CardTitle>
            <CardDescription>{forecast.explanation}</CardDescription>
          </div>
          {canAnalyze ? (
            <Button
              size="sm"
              onClick={() => savePredictionMutation.mutate()}
              disabled={forecast.predicted_final_cost === null || savePredictionMutation.isPending}
              data-testid="save-prediction-btn"
            >
              <History className="h-4 w-4" />
              {savePredictionMutation.isPending ? "Saving…" : "Save prediction to history"}
            </Button>
          ) : null}
        </CardHeader>
        <CardContent>
          {forecast.predicted_final_cost === null ? (
            <p className="rounded-lg bg-slate-50 p-4 text-sm text-muted-foreground" data-testid="forecast-unavailable">
              {forecast.status === "complete"
                ? forecast.explanation
                : "Insufficient progress data: record expenses and set completion above 0% to generate a forecast."}
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
              <Metric label="Earned Value" value={formatINR(forecast.earned_value)} testId="metric-ev" />
              <Metric label="CPI" value={forecast.cpi === null ? "—" : forecast.cpi.toFixed(4)} hint={forecast.cpi !== null && forecast.cpi >= 1 ? "Efficient" : "Over budget pace"} testId="metric-cpi" />
              <Metric label="Predicted Final" value={formatINR(forecast.predicted_final_cost)} highlight testId="metric-eac" />
              <Metric
                label="Predicted Overrun"
                value={formatPct(forecast.overrun_pct)}
                tone={(forecast.overrun_pct ?? 0) > 0 ? "bad" : "good"}
                testId="metric-overrun"
              />
              <Metric
                label="Cost Variance"
                value={formatINR(forecast.cost_variance)}
                tone={(forecast.cost_variance ?? 0) >= 0 ? "good" : "bad"}
                testId="metric-variance"
              />
              <Metric label="Remaining Predicted" value={formatINR(forecast.remaining_predicted)} testId="metric-remaining-forecast" />
            </div>
          )}
          {forecast.recommended_action && forecast.predicted_final_cost !== null ? (
            <p className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900" data-testid="forecast-recommendation">
              <span className="font-semibold">Recommended action: </span>
              {forecast.recommended_action}
            </p>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">
            Simplified EVM model: EV = budget × completion; CPI = EV ÷ actual cost; EAC = budget ÷ CPI (= actual ÷
            completion). This is an estimate based on current cost efficiency and recorded completion — not a guarantee
            of future expenditure and not a machine-learning model.
          </p>
        </CardContent>
      </Card>

      {/* Tabs: expenses / predictions / scenarios */}
      <Tabs defaultValue="expenses">
        <TabsList>
          <TabsTrigger value="expenses" data-testid="tab-expenses">Expenses ({expenses.length})</TabsTrigger>
          <TabsTrigger value="predictions" data-testid="tab-predictions">Predictions ({predictions.length})</TabsTrigger>
          <TabsTrigger value="scenarios" data-testid="tab-scenarios">Scenarios ({scenarios.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="expenses" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Expense history</CardTitle>
                <CardDescription>Every entry updates totals, forecasts and risk automatically</CardDescription>
              </div>
              {canAddExpense ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseDialogOpen(true);
                  }}
                  data-testid="detail-add-expense-btn"
                >
                  <Plus className="h-4 w-4" /> Add expense
                </Button>
              ) : null}
            </CardHeader>
            <CardContent>
              {expenses.length === 0 ? (
                <EmptyState icon={Plus} title="No expenses recorded" description="Add the first expense to start forecasting." />
              ) : (
                <Table data-testid="detail-expenses-table">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Recorded by</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {expenses.map((e) => (
                      <TableRow key={e.id} data-testid={`expense-row-${e.id}`}>
                        <TableCell>{formatDate(e.expense_date)}</TableCell>
                        <TableCell>
                          {e.description}
                          {e.notes ? <p className="text-xs text-muted-foreground">{e.notes}</p> : null}
                        </TableCell>
                        <TableCell>{e.category}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatINR(e.amount)}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{e.created_by_name || "—"}</TableCell>
                        <TableCell className="text-right">
                          {canMutateExpense(member, e) ? (
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => {
                                  setEditingExpense({ id: e.id, values: expenseToForm(e) });
                                  setExpenseDialogOpen(true);
                                }}
                                data-testid={`expense-edit-${e.id}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={() => deleteExpenseMutation.mutate(e.id)}
                                data-testid={`expense-delete-${e.id}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">View only</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="predictions" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Prediction history</CardTitle>
              <CardDescription>Saved forecast snapshots — compare how the estimate evolved</CardDescription>
            </CardHeader>
            <CardContent>
              {predictions.length === 0 ? (
                <EmptyState
                  icon={History}
                  title="No predictions saved yet"
                  description="Use “Save prediction to history” above to snapshot the current forecast."
                />
              ) : (
                <>
                  <div className="h-72" data-testid="prediction-history-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={predictionChart} margin={{ top: 4, right: 4, left: 8, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="Actual" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                        <Bar dataKey="Predicted" fill="#10B981" radius={[3, 3, 0, 0]} />
                        <ReferenceLine y={project.budget} stroke="#2563EB" strokeDasharray="6 4" label={{ value: "Allocated budget", fill: "#2563EB", fontSize: 11, position: "insideTopRight" }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <Table className="mt-4" data-testid="prediction-history-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Saved at</TableHead>
                        <TableHead className="text-right">Actual cost</TableHead>
                        <TableHead className="text-right">Earned value</TableHead>
                        <TableHead className="text-right">CPI</TableHead>
                        <TableHead className="text-right">Predicted final</TableHead>
                        <TableHead className="text-right">Overrun</TableHead>
                        <TableHead>Risk</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {predictions.map((p) => (
                        <TableRow key={p.id} data-testid={`prediction-row-${p.id}`}>
                          <TableCell>{formatDateTime(p.created_at)}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(p.earned_value)}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{p.cpi === null ? "—" : p.cpi.toFixed(4)}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(p.predicted_final_cost)}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatPct(p.overrun_pct)}</TableCell>
                          <TableCell>
                            <RiskBadge level={p.risk_level} testId={`prediction-risk-${p.id}`} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="scenarios" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Saved budget scenarios</CardTitle>
                <CardDescription>What-if resource plans — what-if estimates, separate from the live forecast</CardDescription>
              </div>
              <Button render={<Link to={`/simulator?project=${id}`} />} size="sm" data-testid="open-simulator-btn">
                <SlidersHorizontal className="h-4 w-4" /> Open simulator
              </Button>
            </CardHeader>
            <CardContent>
              {scenarios.length === 0 ? (
                <EmptyState
                  icon={SlidersHorizontal}
                  title="No scenarios saved"
                  description="Open the budget simulator to model alternative resource plans and save them here."
                />
              ) : (
                <>
                  <div className="h-72" data-testid="scenario-comparison-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={scenarioChart} margin={{ top: 4, right: 4, left: 8, bottom: 24 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#64748B" }} />
                        <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                        <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
                        <Bar dataKey="Simulated cost" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                        <ReferenceLine y={project.budget} stroke="#2563EB" strokeDasharray="6 4" label={{ value: "Allocated budget", fill: "#2563EB", fontSize: 11, position: "insideTopRight" }} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <Table className="mt-4" data-testid="scenario-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Scenario</TableHead>
                        <TableHead className="text-right">Developers</TableHead>
                        <TableHead className="text-right">Monthly cost</TableHead>
                        <TableHead className="text-right">Duration</TableHead>
                        <TableHead className="text-right">Contingency</TableHead>
                        <TableHead className="text-right">Simulated total</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {scenarios.map((s) => (
                        <TableRow key={s.id} data-testid={`scenario-row-${s.id}`}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{s.developer_count}</TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{formatINR(s.monthly_cost)}</TableCell>
                          <TableCell className="text-right">{s.duration_months} mo</TableCell>
                          <TableCell className="text-right">{s.contingency_pct}%</TableCell>
                          <TableCell className="text-right font-mono font-semibold tabular-nums">{formatINR(s.simulated_total)}</TableCell>
                          <TableCell className="text-right">
                            {canDeleteScenario(member, s, project) ? (
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                className="text-red-600 hover:bg-red-50 hover:text-red-700"
                                onClick={async () => {
                                  await apiDelete(`/scenarios/${s.id}`);
                                  toast.success("Scenario deleted");
                                  invalidate();
                                }}
                                data-testid={`scenario-delete-${s.id}`}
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
        </TabsContent>
      </Tabs>

      {/* Edit project dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl" data-testid="detail-edit-dialog">
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
          </DialogHeader>
          <ProjectForm
            initial={projectToForm(project)}
            submitting={updateMutation.isPending}
            submitLabel="Save changes"
            testIdPrefix="edit-project"
            onSubmit={(values) => updateMutation.mutate(values)}
          />
        </DialogContent>
      </Dialog>

      {/* Add/edit expense dialog */}
      <Dialog open={expenseDialogOpen} onOpenChange={setExpenseDialogOpen}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl" data-testid="expense-dialog">
          <DialogHeader>
            <DialogTitle>{editingExpense ? "Edit expense" : "Add expense"}</DialogTitle>
          </DialogHeader>
          <ExpenseForm
            key={editingExpense?.id ?? "new"}
            initial={editingExpense?.values ?? expenseToForm(null)}
            submitting={expenseMutation.isPending}
            submitLabel={editingExpense ? "Save changes" : "Record expense"}
            testIdPrefix="expense"
            onSubmit={(values) =>
              editingExpense
                ? expenseMutation.mutate({ values, expenseId: editingExpense.id })
                : expenseMutation.mutate({ values: { ...values, project_id: id } })
            }
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={project.status === "archived" ? "Restore project" : "Archive project"}
        description={
          project.status === "archived"
            ? "The project will become active again and rejoin portfolio metrics."
            : "Archiving excludes this project from dashboard totals but preserves all financial records."
        }
        confirmLabel={project.status === "archived" ? "Restore" : "Archive"}
        testId="detail-archive-dialog"
        onConfirm={async () => {
          await apiPatch(`/projects/${id}`, { status: project.status === "archived" ? "active" : "archived" });
          toast.success(project.status === "archived" ? "Project restored" : "Project archived");
          invalidate();
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete project permanently?"
        description="This permanently deletes the project along with its expenses, predictions and scenarios. Consider archiving instead to preserve financial history."
        confirmLabel="Delete permanently"
        destructive
        testId="detail-delete-dialog"
        onConfirm={async () => {
          await deleteProjectMutation.mutateAsync();
        }}
      />
    </div>
  );
}

function Metric({
  label,
  value,
  hint,
  tone,
  highlight,
  testId,
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: "good" | "bad";
  highlight?: boolean;
  testId: string;
}) {
  return (
    <div className={`rounded-lg border p-3 ${highlight ? "border-blue-200 bg-blue-50" : "border-slate-200"}`} data-testid={testId}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p
        className={`mt-1 font-mono text-base font-semibold tabular-nums ${
          tone === "bad" ? "text-red-600" : tone === "good" ? "text-emerald-600" : "text-slate-900"
        }`}
      >
        {value}
      </p>
      {hint ? <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
