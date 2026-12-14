import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { apiGet, apiPatch, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { ROLE_META, roleBadgeClass, roleDescription, roleLabel } from "@/lib/roles";
import type { Member, UserRole, UsersResponse } from "@/lib/types";
import EmptyState from "@/components/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function UserManagement() {
  const queryClient = useQueryClient();

  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    retry: false,
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["users"],
    queryFn: () => apiGet<UsersResponse>("/users"),
    enabled: member?.role === "admin",
    retry: false,
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }: { userId: string; role: string }) =>
      apiPatch(`/users/${userId}/role`, { role }),
    onSuccess: () => {
      toast.success("Role updated");
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (member && member.role !== "admin") {
    return (
      <EmptyState
        icon={Users}
        title="Admins only"
        description="User management is restricted to administrator accounts."
        testId="users-forbidden-state"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">User Management</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Assign portfolio roles across your team. Role changes take effect on the user's next request.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Team members</CardTitle>
          <CardDescription>People who have signed in to this environment</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading || !member ? (
            <p className="py-10 text-center text-sm text-muted-foreground" data-testid="users-loading">Loading users…</p>
          ) : isError || !data ? (
            <p className="py-10 text-center text-sm text-destructive" data-testid="users-error">
              Could not load users. You may not have permission.
            </p>
          ) : (
            <Table data-testid="users-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Signed up</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.users.map((u) => (
                  <TableRow key={u.user_id} data-testid={`user-row-${u.user_id}`}>
                    <TableCell className="font-medium">{u.name || "—"}</TableCell>
                    <TableCell>{u.email || "—"}</TableCell>
                    <TableCell>
                      <Select
                        value={u.role}
                        onValueChange={(role: string) => roleMutation.mutate({ userId: u.user_id, role })}
                        disabled={u.user_id === member.user_id && u.role === "admin"}
                      >
                        <SelectTrigger size="sm" className="w-48" data-testid={`user-role-select-${u.user_id}`}>
                          <SelectValue>{roleLabel(u.role)}</SelectValue>
                        </SelectTrigger>
                        <SelectContent>
                          {data.roles.map((r) => (
                            <SelectItem key={r} value={r}>
                              {roleLabel(r)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        {formatDate(u.created_at)}
                        {u.user_id === member.user_id ? (
                          <Badge variant="secondary" className="text-[10px]">You</Badge>
                        ) : null}
                      </span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Role permissions</CardTitle>
          <CardDescription>Server-enforced access levels for each team role</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {(data?.roles ?? (Object.keys(ROLE_META) as UserRole[])).map((r) => (
            <div key={r} className="rounded-lg border border-slate-200 p-3">
              <Badge variant="outline" className={roleBadgeClass(r)}>
                {roleLabel(r)}
              </Badge>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{roleDescription(r)}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
