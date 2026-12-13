import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { apiDownload, apiGet } from "@/lib/api";
import { formatDate, formatDateTime, formatINR, formatPct } from "@/lib/format";
import type { Expense, Prediction, ProjectRow, ReportSummary, RiskAlert } from "@/lib/types";
import RiskBadge from "@/components/RiskBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

type ReportType = "overall" | "projects" | "expenses" | "predictions" | "risks";

const REPORT_LABELS: Record<ReportType, string> = {
  overall: "Overall Financial Summary",
  projects: "Project Budget Report",
  expenses: "Expense Report",
  predictions: "Cost Prediction Report",
  risks: "Risk Assessment Report",
};

export default function Reports() {
  const [type, setType] = useState<ReportType>("overall");
  const [projectId, setProjectId] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [downloading, setDownloading] = useState(false);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const summaryParams = new URLSearchParams();
  if (projectId !== "all") summaryParams.set("project_id", projectId);
  if (from) summaryParams.set("from", from);
  if (to) summaryParams.set("to", to);
  const query = summaryParams.toString();

  const { data: summary } = useQuery({
    queryKey: ["report", "summary", query],
    queryFn: () => apiGet<ReportSummary>(`/reports/summary?${query}`),
    enabled: type === "overall",
  });

  const { data: expenses } = useQuery({
    queryKey: ["expenses", `report-${query}`],
    queryFn: () => apiGet<Expense[]>(`/expenses?${query}`),
    enabled: type === "expenses",
  });

  const { data: predictions } = useQuery({
    queryKey: ["predictions", query],
    queryFn: () => apiGet<Prediction[]>(`/predictions?${query}`),
    enabled: type === "predictions",
  });

  const { data: risks } = useQuery({
    queryKey: ["risks", "report"],
    queryFn: () => apiGet<RiskAlert[]>("/risks"),
    enabled: type === "risks",
  });

  const csvPath: Record<ReportType, string> = {
    overall: "projects",
    projects: "projects",
    expenses: "expenses",
    predictions: "predictions",
    risks: "risks",
  };

  const downloadCsv = async () => {
    setDownloading(true);
    try {
      await apiDownload(`/reports/${csvPath[type]}.csv?${query}`, `budgetiq-${csvPath[type]}.csv`);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">Financial Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Printable reports built from live database records — use your browser's “Save as PDF” in the print dialog.
          </p>
        </div>
        <div className="flex gap-2 no-print">
          <Button variant="outline" onClick={downloadCsv} disabled={downloading} data-testid="report-download-csv-btn">
            Download CSV
          </Button>
          <Button onClick={() => window.print()} data-testid="report-print-btn">
            <Printer className="h-4 w-4" /> Print / Save as PDF
          </Button>
        </div>
      </div>

      <Card className="no-print">
        <CardContent className="grid gap-3 pt-6 md:grid-cols-4">
          <div className="grid gap-2">
            <Label>Report</Label>
            <Select value={type} onValueChange={(v: string) => setType(v as ReportType)}>
              <SelectTrigger data-testid="report-type-select">
                <SelectValue>{REPORT_LABELS[type]}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(REPORT_LABELS) as [ReportType, string][]).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-2">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger data-testid="report-project-filter">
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
            <Label>From</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} data-testid="report-from-input" />
          </div>
          <div className="grid gap-2">
            <Label>To</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} data-testid="report-to-input" />
          </div>
        </CardContent>
      </Card>

      {/* Print-friendly report body */}
      <Card className="print-area" data-testid="report-preview">
        <CardContent className="pt-6">
          <div className="mb-6 border-b border-slate-200 pb-4">
            <h2 className="font-heading text-xl font-bold tracking-tight">{REPORT_LABELS[type]}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              BudgetIQ · Generated on {formatDateTime(new Date().toISOString())} · All amounts in INR
              {projectId !== "all" ? ` · Project: ${projects?.find((p) => p.id === projectId)?.name ?? ""}` : ""}
              {from || to ? ` · Period: ${from || "start"} → ${to || "today"}` : ""}
            </p>
          </div>

          {type === "overall" && summary ? (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
                <SummaryTile label="Allocated budget" value={formatINR(summary.totals.budget)} />
                <SummaryTile label="Actual expenditure" value={formatINR(summary.totals.actual)} />
                <SummaryTile label="Predicted final" value={formatINR(summary.totals.predicted)} />
                <SummaryTile label="Projects" value={String(summary.totals.projects_count)} />
                <SummaryTile label="At financial risk" value={String(summary.totals.at_risk)} />
              </div>

              <div>
                <h3 className="mb-2 font-heading text-sm font-semibold">Spend by category</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.by_category.map((c) => (
                      <TableRow key={c.category}>
                        <TableCell>{c.category}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatINR(c.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div>
                <h3 className="mb-2 font-heading text-sm font-semibold">Project financial summary</h3>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Project</TableHead>
                      <TableHead className="text-right">Budget</TableHead>
                      <TableHead className="text-right">Actual</TableHead>
                      <TableHead className="text-right">Predicted</TableHead>
                      <TableHead className="text-right">Overrun</TableHead>
                      <TableHead>Risk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.projects.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{p.name}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatINR(p.budget)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {p.predicted_final_cost === null ? "—" : formatINR(p.predicted_final_cost)}
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">{formatPct(p.overrun_pct)}</TableCell>
                        <TableCell>
                          <RiskBadge level={p.risk_level} testId={`report-risk-${p.id}`} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          ) : null}

          {type === "expenses" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(expenses ?? []).map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{formatDate(e.expense_date)}</TableCell>
                    <TableCell>{e.description}</TableCell>
                    <TableCell>{e.project_name}</TableCell>
                    <TableCell>{e.category}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(e.amount)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {type === "predictions" ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Saved at</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Actual cost</TableHead>
                  <TableHead className="text-right">CPI</TableHead>
                  <TableHead className="text-right">Predicted final</TableHead>
                  <TableHead className="text-right">Overrun</TableHead>
                  <TableHead>Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(predictions ?? []).map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{formatDateTime(p.created_at)}</TableCell>
                    <TableCell>{p.project_name}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.cpi === null ? "—" : p.cpi.toFixed(4)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.predicted_final_cost)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatPct(p.overrun_pct)}</TableCell>
                    <TableCell>
                      <RiskBadge level={p.risk_level} testId={`report-prediction-risk-${p.id}`} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}

          {type === "risks" ? (
            <div className="flex flex-col gap-4">
              {(risks ?? []).map((a) => (
                <div key={a.project_id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium">{a.project_name}</p>
                    <RiskBadge level={a.risk_level} testId={`report-risk-level-${a.project_id}`} />
                  </div>
                  <p className="mt-1 font-mono text-xs tabular-nums text-slate-600">
                    Overrun {formatPct(a.overrun_pct)} · Budget {formatINR(a.budget)} · Actual {formatINR(a.actual_cost)}
                  </p>
                  <p className="mt-1 text-sm text-slate-700">{a.explanation}</p>
                </div>
              ))}
            </div>
          ) : null}

          {type === "projects" && summary ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Budget</TableHead>
                  <TableHead className="text-right">Actual</TableHead>
                  <TableHead className="text-right">EV</TableHead>
                  <TableHead className="text-right">CPI</TableHead>
                  <TableHead className="text-right">EAC</TableHead>
                  <TableHead>Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.projects.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{p.name}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.budget)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {p.predicted_final_cost === null ? "—" : formatINR(Math.round(p.completion / 100 * p.budget))}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {p.completion > 0 && p.actual_cost > 0 ? (((p.completion / 100) * p.budget) / p.actual_cost).toFixed(4) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {p.predicted_final_cost === null ? "—" : formatINR(p.predicted_final_cost)}
                    </TableCell>
                    <TableCell>
                      <RiskBadge level={p.risk_level} testId={`report-projects-risk-${p.id}`} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : null}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground no-print">
        CSV exports are available on the Export Data page. Reports always reflect current database records.
      </p>
    </div>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 font-mono text-base font-semibold tabular-nums">{value}</p>
    </div>
  );
}
