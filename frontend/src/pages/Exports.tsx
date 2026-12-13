import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { apiDownload, apiGet } from "@/lib/api";
import type { ProjectRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const EXPORTS: { key: string; file: string; title: string; description: string; testId: string }[] = [
  {
    key: "expenses",
    file: "budgetiq-expenses.csv",
    title: "Expense report (CSV)",
    description: "Every recorded expense with project, category, amount and date — filtered by the controls above.",
    testId: "export-expenses-btn",
  },
  {
    key: "projects",
    file: "budgetiq-project-summaries.csv",
    title: "Project financial summaries (CSV)",
    description: "Per-project budget, actual spend, EV, CPI, predicted final cost, variance, overrun and risk.",
    testId: "export-projects-btn",
  },
  {
    key: "predictions",
    file: "budgetiq-predictions.csv",
    title: "Cost prediction report (CSV)",
    description: "All saved prediction snapshots with the metrics captured at prediction time.",
    testId: "export-predictions-btn",
  },
  {
    key: "risks",
    file: "budgetiq-risk-assessment.csv",
    title: "Risk assessment report (CSV)",
    description: "Current risk classification per project with explanation and recommended action.",
    testId: "export-risks-btn",
  },
];

export default function Exports() {
  const [projectId, setProjectId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busyKey, setBusyKey] = useState("");

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const params = new URLSearchParams();
  if (projectId !== "all") params.set("project_id", projectId);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();

  const download = async (key: string, file: string) => {
    setBusyKey(key);
    try {
      await apiDownload(`/reports/${key}.csv?${query}`, file);
    } finally {
      setBusyKey("");
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Export Data</h1>
        <p className="mt-1 text-sm text-muted-foreground">Download CSV reports built from live database records.</p>
      </div>

      <Card>
        <CardContent className="grid gap-3 pt-6 md:grid-cols-3">
          <div className="grid gap-2">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger data-testid="export-project-filter">
                <SelectValue>{projectId === "all" ? "All projects" : projects?.find((p) => p.id === projectId)?.name}</SelectValue>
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
          </div>
          <div className="grid gap-2">
            <Label>From date</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="export-from-input" />
          </div>
          <div className="grid gap-2">
            <Label>To date</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="export-to-input" />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {EXPORTS.map((exp) => (
          <Card key={exp.key}>
            <CardHeader>
              <CardTitle>{exp.title}</CardTitle>
              <CardDescription>{exp.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                onClick={() => download(exp.key, exp.file)}
                disabled={busyKey === exp.key}
                data-testid={exp.testId}
              >
                <Download className="h-4 w-4" />
                {busyKey === exp.key ? "Preparing…" : "Download CSV"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      <p className="text-xs text-muted-foreground">
        Date filters apply to the expense export; other exports always cover all records you are authorized to see.
      </p>
    </div>
  );
}
