import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { STATUS_LABELS } from "@/lib/format";
import type { Project, ProjectStatus } from "@/lib/types";

export interface ProjectFormValues {
  name: string;
  description: string;
  client_name: string;
  budget: number;
  start_date: string;
  end_date: string;
  completion: number;
  status: ProjectStatus;
}

export function projectToForm(p?: Project | null): ProjectFormValues {
  return {
    name: p?.name ?? "",
    description: p?.description ?? "",
    client_name: p?.client_name ?? "",
    budget: p ? p.budget : 0,
    start_date: p?.start_date ?? "",
    end_date: p?.end_date ?? "",
    completion: p ? p.completion : 0,
    status: p?.status ?? "planning",
  };
}

interface ProjectFormProps {
  initial: ProjectFormValues;
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: ProjectFormValues) => void;
  testIdPrefix: string;
}

const STATUSES: ProjectStatus[] = ["planning", "active", "on_hold", "completed", "archived"];

export default function ProjectForm({ initial, submitting, submitLabel, onSubmit, testIdPrefix }: ProjectFormProps) {
  const [values, setValues] = useState<ProjectFormValues>(initial);
  const [error, setError] = useState("");

  const set = <K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = () => {
    if (!values.name.trim()) return setError("Project name is required.");
    if (!values.budget || values.budget <= 0) return setError("Allocated budget must be greater than zero.");
    if (!values.start_date) return setError("Start date is required.");
    if (!values.end_date) return setError("Expected completion date is required.");
    if (values.end_date < values.start_date)
      return setError("Expected completion date must be on or after the start date.");
    if (values.completion < 0 || values.completion > 100)
      return setError("Completion percentage must be between 0 and 100.");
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
        <Label htmlFor={`${testIdPrefix}-name`}>Project name *</Label>
        <Input
          id={`${testIdPrefix}-name`}
          value={values.name}
          onChange={(e) => set("name", e.target.value)}
          placeholder="e.g. FinPay Gateway V2"
          data-testid={`${testIdPrefix}-name-input`}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${testIdPrefix}-description`}>Description</Label>
        <Textarea
          id={`${testIdPrefix}-description`}
          value={values.description}
          onChange={(e) => set("description", e.target.value)}
          placeholder="What does this project deliver?"
          rows={3}
          data-testid={`${testIdPrefix}-description-input`}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-client`}>Client / department (optional)</Label>
          <Input
            id={`${testIdPrefix}-client`}
            value={values.client_name}
            onChange={(e) => set("client_name", e.target.value)}
            placeholder="e.g. Nimbus Retail Ltd"
            data-testid={`${testIdPrefix}-client-input`}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-budget`}>Allocated budget (INR) *</Label>
          <Input
            id={`${testIdPrefix}-budget`}
            type="number"
            min={1}
            step={1000}
            value={values.budget === 0 ? "" : values.budget}
            onChange={(e) => set("budget", e.target.value === "" ? 0 : Number(e.target.value))}
            placeholder="e.g. 1000000"
            data-testid={`${testIdPrefix}-budget-input`}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-start`}>Start date *</Label>
          <Input
            id={`${testIdPrefix}-start`}
            type="date"
            value={values.start_date}
            onChange={(e) => set("start_date", e.target.value)}
            data-testid={`${testIdPrefix}-start-input`}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-end`}>Expected completion date *</Label>
          <Input
            id={`${testIdPrefix}-end`}
            type="date"
            value={values.end_date}
            onChange={(e) => set("end_date", e.target.value)}
            data-testid={`${testIdPrefix}-end-input`}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor={`${testIdPrefix}-completion`}>Completion percentage (0–100)</Label>
          <Input
            id={`${testIdPrefix}-completion`}
            type="number"
            min={0}
            max={100}
            value={values.completion}
            onChange={(e) => set("completion", e.target.value === "" ? 0 : Number(e.target.value))}
            data-testid={`${testIdPrefix}-completion-input`}
          />
        </div>
        <div className="grid gap-2">
          <Label>Status</Label>
          <Select value={values.status} onValueChange={(v: string) => set("status", v as ProjectStatus)}>
            <SelectTrigger data-testid={`${testIdPrefix}-status-select`}>
              <SelectValue>{STATUS_LABELS[values.status]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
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
