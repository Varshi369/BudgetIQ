import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { History } from "lucide-react";
import { apiGet } from "@/lib/api";
import { formatDateTime, formatINR, formatPct } from "@/lib/format";
import type { Prediction, ProjectRow } from "@/lib/types";
import RiskBadge from "@/components/RiskBadge";
import EmptyState from "@/components/EmptyState";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

export default function PredictionHistory() {
  const [projectId, setProjectId] = useState("all");

  const params = new URLSearchParams();
  if (projectId !== "all") params.set("project_id", projectId);
  const query = params.toString();

  const { data: predictions, isLoading } = useQuery({
    queryKey: ["predictions", query],
    queryFn: () => apiGet<Prediction[]>(`/predictions${query ? `?${query}` : ""}`),
  });
  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: () => apiGet<ProjectRow[]>("/projects"),
  });

  const selected = projectId !== "all" ? projects?.find((p) => p.id === projectId) : undefined;
  const chartData = [...(predictions ?? [])]
    .reverse()
    .map((p) => ({
      date: formatDateTime(p.created_at),
      "Predicted final cost": p.predicted_final_cost,
      "Actual cost at the time": p.actual_cost,
    }));

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Prediction History</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Every saved forecast snapshot, with the actual cost recorded at prediction time.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6 md:max-w-md">
          <div className="grid gap-2">
            <Label>Filter by project</Label>
            <Select value={projectId} onValueChange={setProjectId}>
              <SelectTrigger data-testid="history-project-filter">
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
        </CardContent>
      </Card>

      {selected ? (
        <Card>
          <CardHeader>
            <CardTitle>Forecast evolution — {selected.name}</CardTitle>
            <CardDescription>Predicted final cost over time vs the allocated budget line</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72" data-testid="history-chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748B" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#64748B" }} tickFormatter={(v: number) => formatINR(v, true)} width={72} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(value: number) => formatINR(value)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="Predicted final cost" stroke="#10B981" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="Actual cost at the time" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3 }} />
                  <ReferenceLine y={selected.budget} stroke="#2563EB" strokeDasharray="6 4" label={{ value: "Allocated budget", fill: "#2563EB", fontSize: 11, position: "insideTopRight" }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <p className="py-10 text-center text-sm text-muted-foreground" data-testid="history-loading">Loading predictions…</p>
          ) : (predictions ?? []).length === 0 ? (
            <EmptyState
              icon={History}
              title="No predictions saved yet"
              description="Generate a forecast on the Cost Forecast page or from a project detail page and save it to build history."
            />
          ) : (
            <Table data-testid="history-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Saved at</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead className="text-right">Actual cost</TableHead>
                  <TableHead className="text-right">Earned value</TableHead>
                  <TableHead className="text-right">CPI</TableHead>
                  <TableHead className="text-right">Predicted final</TableHead>
                  <TableHead className="text-right">Overrun</TableHead>
                  <TableHead>Risk</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(predictions ?? []).map((p) => (
                  <TableRow key={p.id} data-testid={`history-row-${p.id}`}>
                    <TableCell>{formatDateTime(p.created_at)}</TableCell>
                    <TableCell>
                      <Link to={`/projects/${p.project_id}`} className="text-blue-600 hover:underline">
                        {p.project_name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.actual_cost)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.earned_value)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{p.cpi === null ? "—" : p.cpi.toFixed(4)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatINR(p.predicted_final_cost)}</TableCell>
                    <TableCell className="text-right font-mono tabular-nums">{formatPct(p.overrun_pct)}</TableCell>
                    <TableCell>
                      <RiskBadge level={p.risk_level} testId={`history-risk-${p.id}`} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
