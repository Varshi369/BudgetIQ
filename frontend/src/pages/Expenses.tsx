import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pencil, Plus, Receipt, Search, Trash2 } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { EXPENSE_CATEGORIES, formatDate, formatINR } from "@/lib/format";
import { canCreateExpense, canMutateExpense } from "@/lib/roles";
import type { Expense, Member, ProjectRow } from "@/lib/types";
import ExpenseForm, { expenseToForm, type ExpenseFormValues } from "@/components/ExpenseForm";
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

type SortKey = "date_desc" | "date_asc" | "amount_desc" | "amount_asc";

export default function Expenses() {
  const queryClient = useQueryClient();
  const [projectId, setProjectId] = useState("all");
  const [category, setCategory] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("date_desc");
  const [editExpense, setEditExpense] = useState<Expense | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const params = new URLSearchParams();
  if (projectId !== "all") params.set("project_id", projectId);
  if (category !== "all") params.set("category", category);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (search.trim()) params.set("search", search.trim());
  params.set("sort", sort);
  const query = params.toString();

  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });

  const { data: expenses, isLoading } = useQuery({
    queryKey: ["expenses", query],
    queryFn: () => apiGet<Expense[]>(`/expenses?${query}`),
  });
  const canAddExpense = canCreateExpense(member?.role);
  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const total = (expenses ?? []).reduce((sum, e) => sum + e.amount, 0);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["expenses"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["project"] });
  };

  const updateMutation = useMutation({
    mutationFn: ({ id, values }: { id: string; values: ExpenseFormValues }) =>
      apiPatch<Expense>(`/expenses/${id}`, values),
    onSuccess: () => {
      toast.success("Expense updated — totals recalculated");
      invalidate();
      setEditExpense(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/expenses/${id}`),
    onSuccess: () => {
      toast.success("Expense deleted — totals recalculated");
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">All Expenses</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Track, filter and manage every recorded project expense.
          </p>
        </div>
        {canAddExpense ? (
          <Button render={<Link to="/expenses/new" />} data-testid="add-expense-btn">
            <Plus className="h-4 w-4" /> Add Expense
          </Button>
        ) : null}
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-2 xl:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search description or notes…"
              className="pl-9"
              data-testid="expense-search-input"
            />
          </div>
          <Select value={projectId} onValueChange={setProjectId}>
            <SelectTrigger data-testid="expense-project-filter">
              <SelectValue>
                {projectId === "all"
                  ? "All projects"
                  : projects?.find((p) => p.id === projectId)?.name ?? "Project"}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All projects</SelectItem>
              {(projects ?? []).map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger data-testid="expense-category-filter">
              <SelectValue>{category === "all" ? "All categories" : category}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              {EXPENSE_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="grid grid-cols-2 gap-2 md:col-span-2">
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" data-testid="expense-from-input" />
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" data-testid="expense-to-input" />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground" data-testid="expense-summary">
              {expenses?.length ?? 0} expense{expenses?.length === 1 ? "" : "s"} · total{" "}
              <span className="font-mono font-semibold tabular-nums text-slate-900">{formatINR(total)}</span>
            </p>
            <Select value={sort} onValueChange={(v: string) => setSort(v as SortKey)}>
              <SelectTrigger size="sm" className="w-48" data-testid="expense-sort-select">
                <SelectValue>
                  {sort === "date_desc"
                    ? "Newest first"
                    : sort === "date_asc"
                      ? "Oldest first"
                      : sort === "amount_desc"
                        ? "Highest amount"
                        : "Lowest amount"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="date_desc">Newest first</SelectItem>
                <SelectItem value="date_asc">Oldest first</SelectItem>
                <SelectItem value="amount_desc">Highest amount</SelectItem>
                <SelectItem value="amount_asc">Lowest amount</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground" data-testid="expenses-loading">
              Loading expenses…
            </p>
          ) : (expenses ?? []).length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No expenses found"
              description="Nothing matches the current filters — or record your first expense."
              action={
                canAddExpense ? (
                  <Button render={<Link to="/expenses/new" />} size="sm">
                    <Plus className="h-4 w-4" /> Add Expense
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table data-testid="expenses-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Recorded by</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(expenses ?? []).map((e) => (
                  <TableRow key={e.id} data-testid={`expense-row-${e.id}`}>
                    <TableCell>{formatDate(e.expense_date)}</TableCell>
                    <TableCell>
                      {e.description}
                      {e.notes ? <p className="text-xs text-muted-foreground">{e.notes}</p> : null}
                    </TableCell>
                    <TableCell>
                      <Link to={`/projects/${e.project_id}`} className="text-blue-600 hover:underline">
                        {e.project_name}
                      </Link>
                      {e.is_demo ? (
                        <Badge variant="outline" className="ml-2 border-amber-200 bg-amber-50 text-[10px] text-amber-700">
                          DEMO
                        </Badge>
                      ) : null}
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
                            onClick={() => setEditExpense(e)}
                            data-testid={`expense-edit-${e.id}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                            onClick={() => setDeleteTarget(e)}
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

      <Dialog open={editExpense !== null} onOpenChange={(open) => !open && setEditExpense(null)}>
        <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl" data-testid="edit-expense-dialog">
          <DialogHeader>
            <DialogTitle>Edit expense</DialogTitle>
          </DialogHeader>
          {editExpense ? (
            <ExpenseForm
              initial={expenseToForm(editExpense)}
              submitting={updateMutation.isPending}
              submitLabel="Save changes"
              testIdPrefix="edit-expense"
              onSubmit={(values) => updateMutation.mutate({ id: editExpense.id, values })}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete this expense?"
        description={`"${deleteTarget?.description}" (${formatINR(deleteTarget?.amount ?? 0)}) will be removed and project totals, forecasts and risk indicators will be recalculated.`}
        confirmLabel="Delete expense"
        destructive
        testId="delete-expense-dialog"
        onConfirm={async () => {
          if (deleteTarget) await deleteMutation.mutateAsync(deleteTarget.id);
        }}
      />
    </div>
  );
}
