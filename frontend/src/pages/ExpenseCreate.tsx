import { Link, useNavigate } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Receipt } from "lucide-react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";
import { canCreateExpense } from "@/lib/roles";
import type { Expense, Member } from "@/lib/types";
import EmptyState from "@/components/EmptyState";
import ExpenseForm, { type ExpenseFormValues } from "@/components/ExpenseForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ExpenseCreate() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: member } = useQuery({
    queryKey: ["me"],
    queryFn: () => apiGet<Member>("/users/me"),
    staleTime: 60_000,
    retry: false,
  });
  const mutation = useMutation({
    mutationFn: (values: ExpenseFormValues) => apiPost<Expense>("/expenses", values),
    onSuccess: () => {
      toast.success("Expense recorded — dashboard and forecasts updated");
      queryClient.invalidateQueries({ queryKey: ["expenses"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["project"] });
      navigate("/expenses");
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  if (member && !canCreateExpense(member.role)) {
    return (
      <EmptyState
        icon={Receipt}
        title="Expense logging restricted"
        description="Your current role has read-only access to expenses. Contact an admin to request Team Member or Project Manager permissions."
        action={
          <Button render={<Link to="/expenses" />} variant="outline" size="sm">
            Back to expenses
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/expenses" />} data-testid="back-to-expenses-btn">
          <ArrowLeft className="h-4 w-4" /> Back to expenses
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Record an expense</CardTitle>
          <CardDescription>
            Choose the project, categorize the cost and enter the amount in INR. Totals, forecasts and risk
            classification update automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExpenseForm
            initial={{
              project_id: "",
              description: "",
              category: "Developer Salaries",
              amount: 0,
              expense_date: "",
              notes: "",
            }}
            submitting={mutation.isPending}
            submitLabel="Record expense"
            testIdPrefix="create-expense"
            onSubmit={(values) => mutation.mutate(values)}
          />
        </CardContent>
      </Card>
    </div>
  );
}
