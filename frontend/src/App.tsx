import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Show } from "@clerk/react";
import { Toaster } from "@/components/ui/sonner";
import ClerkAuthProvider from "@/components/auth/ClerkAuthProvider";
import AppLayout from "@/components/AppLayout";
import Dashboard from "@/pages/Dashboard";
import Projects from "@/pages/Projects";
import ProjectCreate from "@/pages/ProjectCreate";
import ProjectDetail from "@/pages/ProjectDetail";
import Expenses from "@/pages/Expenses";
import ExpenseCreate from "@/pages/ExpenseCreate";
import Analytics from "@/pages/Analytics";
import PredictionHistory from "@/pages/PredictionHistory";
import Simulator from "@/pages/Simulator";
import Risks from "@/pages/Risks";
import Reports from "@/pages/Reports";
import Exports from "@/pages/Exports";
import Settings from "@/pages/Settings";
import UserManagement from "@/pages/UserManagement";
import AccountSecurity from "@/pages/AccountSecurity";
import Legal from "@/pages/Legal";
import SignInPage from "@/pages/SignIn";
import SignUpPage from "@/pages/SignUp";

// Protected shell: unauthenticated visitors are sent to /sign-in.
function ProtectedShell() {
  return (
    <Show when="signed-in" fallback={<Navigate to="/sign-in" replace />}>
      <AppLayout />
    </Show>
  );
}

// Auth pages bounce signed-in users back to the dashboard.
function AuthGate({ children }: { children: ReactNode }) {
  return (
    <Show when="signed-out" fallback={<Navigate to="/" replace />}>
      {children}
    </Show>
  );
}

export default function App() {
  return (
    <ClerkAuthProvider>
      <Routes>
        <Route
          path="/sign-in/*"
          element={
            <AuthGate>
              <SignInPage />
            </AuthGate>
          }
        />
        <Route
          path="/sign-up/*"
          element={
            <AuthGate>
              <SignUpPage />
            </AuthGate>
          }
        />

        {/* Public legal pages */}
        <Route path="/legal/terms" element={<Legal doc="terms" />} />
        <Route path="/legal/privacy" element={<Legal doc="privacy" />} />
        <Route path="/legal/security" element={<Legal doc="security" />} />

        {/* Application — requires sign-in */}
        <Route element={<ProtectedShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/new" element={<ProjectCreate />} />
          <Route path="/projects/:id" element={<ProjectDetail />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/expenses/new" element={<ExpenseCreate />} />
          <Route path="/analytics" element={<Analytics />} />
          <Route path="/predictions" element={<PredictionHistory />} />
          <Route path="/simulator" element={<Simulator />} />
          <Route path="/risks" element={<Risks />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/exports" element={<Exports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/settings/users" element={<UserManagement />} />
          <Route path="/settings/security" element={<AccountSecurity />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster richColors position="bottom-right" />
    </ClerkAuthProvider>
  );
}
