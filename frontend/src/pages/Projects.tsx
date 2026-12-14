import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, FolderKanban, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, errorMessage } from "@/lib/api";
import { RISK_META, STATUS_LABELS, formatINR } from "@/lib/format";
import { canCreateProject, canManageProject } from "@/lib/roles";
import type { Member, ProjectRow, RiskLevel } from "@/lib/types";
import ProjectForm, { type ProjectFormValues, projectToForm } from "@/components/ProjectForm";
import RiskBadge from "@/components/RiskBadge";
import ConfirmDialog from "@/components/ConfirmDialog";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const RISK_FILTERS: (RiskLevel | "all")[] = ["all", "within_budget", "low", "moderate", "high", "critical", "insufficient_data"];

export default function Projects() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [risk, setRisk] = useState("all");

  const [editProject, setEditProject] = useState<ProjectRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProjectRow | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<ProjectRow | null>(null);

  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  if (status !== "all") params.set("status", status);
  if (risk !== "all") params.set("risk", risk);
  const query = params.toString();

  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });

  const { data: projects, isLoading } = useQuery({
    queryKey: ["projects", query],
    queryFn: () => apiGet<ProjectRow[]>(`/projects${query ? `?${query}` : ""}`),
  });
  const canCreate = canCreateProject(member?.role);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: Partial<ProjectFormValues> }) =>
      apiPatch<ProjectRow>(`/projects/${id}`, values),
    onSuccess: () => {
      toast.success("Project updated");
      invalidate();
      setEditProject(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete<{ deleted: string }>(`/projects/${id}`),
    onSuccess: () => {
      toast.success("Project and its records deleted");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">All Projects</h1>
          <p className="mt-1 text-sm text-muted-foreground">Create, search and manage your software projects.</p>
        </div>
        {canCreate ? (
          <Button render={<Link to="/projects/new" />} data-testid="create-project-btn">
            <Plus className="h-4 w-4" /> New Project
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 md:flex-row md:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, client or description…"
              className="pl-9"
              data-testid="project-search-input"
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="md:w-44" data-testid="project-status-filter">
              <SelectValue>{status === "all" ? "All statuses" : STATUS_LABELS[status]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All statuses</SelectItem>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={risk} onValueChange={setRisk}>
            <SelectTrigger className="md:w-44" data-testid="project-risk-filter">
              <SelectValue>{risk === "all" ? "All risk levels" : RISK_META[risk as RiskLevel]?.label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {RISK_FILTERS.map((r) => (
                <SelectItem key={r} value={r}>
                  {r === "all" ? "All risk levels" : RISK_META[r as RiskLevel].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground" data-testid="projects-loading">
              Loading projects…
            </p>
          ) : (projects ?? []).length === 0 ? (
            <EmptyState
              icon={FolderKanban}
              title="No projects found"
              description={
                search || status !== "all" || risk !== "all"
                  ? "No projects match the current filters. Try clearing them."
                  : "Create your first project to start tracking budgets and forecasts."
              }
              action={
                canCreate ? (
                  <Button render={<Link to="/projects/new" />} data-testid="empty-create-project-btn">
                    <Plus className="h-4 w-4" /> Create Project
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table data-testid="projects-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Budget</TableHead>
                  <TableHead className="text-right">Actual</TableHead>
                  <TableHead>Completion</TableHead>
                  <TableHead className="text-right">Predicted final</TableHead>
                  <TableHead>Risk</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(projects ?? []).map((p) => (
                  <TableRow key={p.id} data-testid={`project-row-${p.id}`}>
                    <TableCell>
                      <Link to={`/projects/${p.id}`} className="font-medium text-slate-900 hover:text-blue-600" data-testid={`project-link-${p.id}`}>
                        {p.name}
                      </Link>
                      {p.is_demo ? (
                        <Badge variant="outline" className="ml-2 border-amber-200 bg-amber-50 text-[10px] text-amber-700">
                          DEMO
                        </Badge>
                      ) : null}
                      <p className="text-xs text-muted-foreground">{p.client_name || p.owner_name}</p>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.budget)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 w-14 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-600" style={{ width: `${p.completion}%` }} />
                        </div>
                        <span className="text-xs text-slate-500">{p.completion}%</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {p.predicted_final_cost === null ? "—" : formatINR(p.predicted_final_cost)}
                    </TableCell>
                    <TableCell>
                      <RiskBadge level={p.risk_level} testId={`project-risk-${p.id}`} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={p.status === "active" ? "default" : "secondary"} className="capitalize">
                        {STATUS_LABELS[p.status] ?? p.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      {canManageProject(member, p) ? (
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setEditProject(p)}
                            aria-label={`Edit ${p.name}`}
                            data-testid={`project-edit-${p.id}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setArchiveTarget(p)}
                            aria-label={p.status === "archived" ? `Restore ${p.name}` : `Archive ${p.name}`}
                            data-testid={`project-archive-${p.id}`}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Delete ${p.name}`}
                            data-testid={`project-delete-${p.id}`}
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

      {/* Edit dialog */}
      <Dialog open={editProject !== null} onOpenChange={(open) => !open && setEditProject(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl" data-testid="edit-project-dialog">
          <DialogHeader>
            <DialogTitle>Edit project</DialogTitle>
          </DialogHeader>
          {editProject ? (
            <ProjectForm
              initial={projectToForm(editProject)}
              submitting={updateMutation.isPending}
              submitLabel="Save changes"
              testIdPrefix="edit-project"
              onSubmit={(values) => updateMutation.mutate({ id: editProject.id, values })}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Archive / restore confirm */}
      <ConfirmDialog
        open={archiveTarget !== null}
        onOpenChange={(open) => !open && setArchiveTarget(null)}
        title={archiveTarget?.status === "archived" ? "Restore project" : "Archive project"}
        description={
          archiveTarget?.status === "archived"
            ? `"${archiveTarget?.name}" will become active again and rejoin portfolio metrics.`
            : `"${archiveTarget?.name}" will be excluded from dashboard totals. No financial records are deleted — restore it any time.`
        }
        confirmLabel={archiveTarget?.status === "archived" ? "Restore" : "Archive"}
        testId="archive-project-dialog"
        onConfirm={async () => {
          if (!archiveTarget) return;
          const nextStatus = archiveTarget.status === "archived" ? "active" : "archived";
          await apiPatch(`/projects/${archiveTarget.id}`, { status: nextStatus });
          toast.success(nextStatus === "archived" ? "Project archived" : "Project restored");
          invalidate();
          setArchiveTarget(null);
        }}
      />

      {/* Delete confirm */}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete project permanently?"
        description={`This permanently deletes "${deleteTarget?.name}" along with its expenses, predictions and scenarios. Consider archiving instead to preserve financial history.`}
        confirmLabel="Delete permanently"
        destructive
        testId="delete-project-dialog"
        onConfirm={async () => {
          if (!deleteTarget) return;
          await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
