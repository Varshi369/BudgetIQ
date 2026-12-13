import { Link } from "react-router-dom";
import { SignIn } from "@clerk/react";
import { ShieldCheck, TrendingUp } from "lucide-react";

export default function SignInPage() {
  return (
    <div className="flex min-h-svh bg-white">
      {/* Branding panel — desktop only */}
      <div className="hidden w-1/2 flex-col justify-between bg-[#0F172A] p-10 text-slate-100 lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 font-heading text-base font-bold text-white">
            IQ
          </div>
          <div>
            <p className="font-heading text-base font-bold tracking-tight">BudgetIQ</p>
            <p className="text-[11px] text-slate-400">Predictive Budget Analytics</p>
          </div>
        </div>
        <div className="flex flex-col gap-6">
          <h1 className="max-w-md font-heading text-3xl font-bold leading-tight tracking-tight">
            Know where every project's budget is heading — before it's too late.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            Earned-value forecasting, financial risk intelligence, live budget simulation and export-ready reports for
            software project portfolios.
          </p>
          <ul className="flex flex-col gap-2 text-sm text-slate-300">
            <li className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-400" /> EVM-based cost forecasts (EV, CPI, EAC)
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-400" /> Risk thresholds with clear, explainable math
            </li>
          </ul>
        </div>
        <p className="text-xs text-slate-500">Forecasts are simplified estimates, not guarantees.</p>
      </div>

      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="flex w-full max-w-md flex-col items-center gap-6">
          <SignIn routing="path" path="/sign-in" signUpUrl="/sign-up" withSignUp />
          <p className="text-xs text-muted-foreground">
            <Link to="/legal/terms" className="hover:text-blue-600">Terms</Link>
            {" · "}
            <Link to="/legal/privacy" className="hover:text-blue-600">Privacy</Link>
            {" · "}
            <Link to="/legal/security" className="hover:text-blue-600">Security</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
