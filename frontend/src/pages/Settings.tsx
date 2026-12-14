import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useUser } from "@clerk/react";
import { Database, History, ShieldCheck, UserRound } from "lucide-react";
import { apiDelete, apiGet, apiPatch, apiPost, errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { roleBadgeClass, roleLabel } from "@/lib/roles";
import type { ActivityLog, Member } from "@/lib/types";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export default function Settings() {
  const queryClient = useQueryClient();
  const { user } = useUser();
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    retry: false,
  });

  const { data: demoStatus } = useQuery({
    queryKey: ["demo"],
    queryFn: () => apiGet<{ demo_exists: boolean; projects: number }>("/demo"),
    enabled: member?.role === "admin",
    retry: false,
  });

  const { data: activity } = useQuery({
    queryKey: ["activity"],
    queryFn: () => apiGet<ActivityLog[]>("/users/me/activity"),
  });

  const [currency, setCurrency] = useState(member?.preferences?.currency ?? "INR");
  const [confirmAction, setConfirmAction] = useState<"reset" | "remove" | null>(null);

  const prefsMutation = useMutation({
    mutationFn: (c: string) => apiPatch("/users/me/preferences", { currency: c }),
    onSuccess: () => {
      toast.success("Preferences saved");
      queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const demoMutation = useMutation({
    mutationFn: async (action: "seed" | "reset" | "remove") => {
      if (action === "seed") return apiPost("/demo/seed");
      if (action === "reset") return apiPost("/demo/seed?reset=true");
      return apiDelete("/demo");
    },
    onSuccess: (_res, action) => {
      toast.success(action === "remove" ? "Demonstration data removed" : "Demonstration data ready");
      queryClient.invalidateQueries();
      setConfirmAction(null);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const isAdmin = member?.role === "admin";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">My Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">Account, preferences and application data.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRound className="h-4 w-4" /> Profile
            </CardTitle>
            <CardDescription>Managed by your BudgetIQ sign-in</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Name</span>
              <span className="font-medium" data-testid="profile-name">{user?.fullName ?? member?.name ?? "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Email</span>
              <span className="font-medium" data-testid="profile-email">{user?.primaryEmailAddress?.emailAddress ?? member?.email ?? "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Role</span>
              <Badge variant="outline" className={roleBadgeClass(member?.role)} data-testid="profile-role">
                {roleLabel(member?.role)}
              </Badge>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Password, email and multi-factor settings are managed under <strong>Settings → Security</strong>.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Application preferences</CardTitle>
            <CardDescription>Display defaults for your account</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-2 md:max-w-xs">
              <Label>Currency display</Label>
              <Select value={currency} onValueChange={(v: string) => { setCurrency(v); prefsMutation.mutate(v); }}>
                <SelectTrigger data-testid="currency-select">
                  <SelectValue>{currency}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INR">INR (₹) — Indian Rupee</SelectItem>
                  <SelectItem value="USD">USD ($)</SelectItem>
                  <SelectItem value="EUR">EUR (€)</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">INR is the default; all financial figures use Indian digit grouping (₹10,00,000).</p>
            </div>
          </CardContent>
        </Card>

        {isAdmin ? (
          <Card data-testid="demo-panel">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4" /> Demonstration data
              </CardTitle>
              <CardDescription>
                {demoStatus?.demo_exists
                  ? `${demoStatus.projects} demo project(s) are loaded. Demo records are clearly labeled and never mixed with real data.`
                  : "No demonstration data is currently loaded."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => demoMutation.mutate("seed")}
                disabled={demoMutation.isPending || demoStatus?.demo_exists}
                data-testid="demo-seed-btn"
              >
                Seed demo data
              </Button>
              <Button variant="outline" size="sm" onClick={() => setConfirmAction("reset")} disabled={demoMutation.isPending || !demoStatus?.demo_exists} data-testid="demo-reset-btn">
                Reset demo data
              </Button>
              <Button variant="outline" size="sm" className="text-red-600 hover:bg-red-50 hover:text-red-700" onClick={() => setConfirmAction("remove")} disabled={demoMutation.isPending || !demoStatus?.demo_exists} data-testid="demo-remove-btn">
                Remove demo data
              </Button>
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4" /> Recent activity
            </CardTitle>
            <CardDescription>Your last 20 recorded actions</CardDescription>
          </CardHeader>
          <CardContent>
            {(activity ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity recorded yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-slate-100 text-sm">
                {(activity ?? []).map((log) => (
                  <li key={log.id} className="flex items-center justify-between gap-3 py-2" data-testid="activity-item">
                    <span className="capitalize text-slate-700">{log.action.replace(/_/g, " ")}{log.detail ? ` — ${log.detail}` : ""}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatDateTime(log.created_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck className="h-3.5 w-3.5" /> Account security is handled by your sign-in provider — see Security
        Information under Legal for details.
      </p>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => !open && setConfirmAction(null)}
        title={confirmAction === "reset" ? "Reset demonstration data?" : "Remove demonstration data?"}
        description={
          confirmAction === "reset"
            ? "All demo records will be replaced with a fresh demonstration dataset. Real projects, expenses and user accounts are never touched."
            : "All demo records will be deleted. Real projects, expenses, predictions, scenarios, user accounts and administrator credentials are never touched."
        }
        confirmLabel={confirmAction === "reset" ? "Reset demo data" : "Remove demo data"}
        destructive={confirmAction === "remove"}
        testId="demo-confirm-dialog"
        onConfirm={async () => {
          await demoMutation.mutateAsync(confirmAction === "reset" ? "reset" : "remove");
        }}
      />
    </div>
  );
}
