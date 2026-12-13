import { Lock } from "lucide-react";
import { UserProfile } from "@clerk/react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function AccountSecurity() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">Security</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Change your password and manage account security — credentials are handled by the sign-in provider, never
          stored by BudgetIQ.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-4 w-4" /> Password & account
            </CardTitle>
            <CardDescription>Update your password, email and sign-out of other sessions</CardDescription>
          </CardHeader>
          <CardContent>
            <UserProfile routing="hash" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>How BudgetIQ protects your data</CardTitle>
            <CardDescription>MVP security posture — plain language</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm text-slate-700">
            <p>• Passwords and sessions are managed by a dedicated authentication provider; the app never stores raw credentials.</p>
            <p>• Every API request is authenticated and authorized on the backend — role and project ownership are enforced server-side, not just hidden in the UI.</p>
            <p>• All input is validated server-side (types, ranges, negative amounts, invalid dates) before anything reaches the database.</p>
            <p>• Database queries are scoped per user, so one account cannot read another account's private project data.</p>
            <p className="text-xs text-muted-foreground">
              This is an MVP posture: it has not undergone a professional penetration test and should not be described as
              production-grade or compliance-certified. See Legal → Security Information.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
