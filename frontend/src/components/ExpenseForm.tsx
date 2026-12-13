import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiGet } from "@/lib/api";
import { EXPENSE_CATEGORIES } from "@/lib/format";
import type { ExpenseCategory, Expense, ProjectRow } from "@/lib/types";

export interface ExpenseFormValues {
  project_id: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  notes: string;
}

export function expenseToForm(e?: Expense | null): ExpenseFormValues {
  return {
    project_id: e?.project_id ?? "",
    description: e?.description ?? "",
    category: e?.category ?? "Developer Salaries",
    amount: e ? e.amount : 0,
    expense_date: e?.expense_date ?? "",
    notes: e?.notes ?? "",
  };
}

interface ExpenseFormProps {
  initial: ExpenseFormValues;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: ExpenseFormValues) => void;
  testIdPrefix: string;
}

export default function ExpenseForm({ initial, submitting, submitLabel, onSubmit, testIdPrefix }: ExpenseFormProps) {
  const [values, setValues] = useState<ExpenseFormValues>(initial);
  const [error, setError] = useState("");

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const set = <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = () => {
    if (!values.project_id) return setError("Choose the project this expense belongs to.");
    if (!values.description.trim()) return setError("Expense description is required.");
    if (!values.amount || values.amount <= 0)
      return setError("Amount must be a positive number — negative or zero expenses are not allowed.");
    if (!values.expense_date) return setError("Expense date is required.");
    setError("");
    onSubmit(values);
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      data-testid={`${testIdPrefix}-form`}
    >
      <div className="grid gap-2">
        <Label>Project *</Label>
        <Select value={values.project_id} onValueChange={(v: string) => set("project_id", v)}>
          <SelectTrigger data-testid={`${testIdPrefix}-project-select`}>
            <SelectValue>
              {projects?.find((p) => p.id === values.project_id)?.name ?? "Choose a project"}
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

      <div className="grid gap-2">
        <Label htmlFor={`${testIdPrefix}-description`}>Description *</Label>
        <Input
          id={`${testIdPrefix}-description`}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="e.g. Sprint 12 developer payroll"
          data-testid={`${testIdPrefix}-description-input`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label>Category *</Label>
          <Select
            value={values.category}
            onValueChange={(v: string) => set("category", v as ExpenseCategory)}
          >
            <SelectTrigger data-testid={`${testIdPrefix}-category-select`}>
              <SelectValue>{values.category}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {EXPENSE_CATEGORIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-amount`}>Amount (INR) *</Label>
          <Input
            id={`${testIdPrefix}-amount`}
            type="number"
            min={1}
            step={1}
            value={values.amount === 0 ? "" : values.amount}
            onChange={(e) => set("amount", e.target.value === "" ? 0 : Number(e.target.value))}
            placeholder="e.g. 45000"
            data-testid={`${testIdPrefix}-amount-input`}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${testIdPrefix}-date`}>Expense date *</Label>
        <Input
          id={`${testIdPrefix}-date`}
          type="date"
          value={values.expense_date}
          onChange={(e) => set("expense_date", e.target.value)}
          data-testid={`${testIdPrefix}-date-input`}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${testIdPrefix}-notes`}>Notes (optional)</Label>
        <Textarea
          id={`${testIdPrefix}-notes`}
          value={values.notes}
          onChange={(e) => set("notes", e.target.value)}
          rows={2}
          data-testid={`${testIdPrefix}-notes-input`}
        />
      </div>

      {error ? (
        <p className="text-sm text-destructive" data-testid={`${testIdPrefix}-error`}>
          {error}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={submitting} data-testid={`${testIdPrefix}-submit-button`}>
          {submitting ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
