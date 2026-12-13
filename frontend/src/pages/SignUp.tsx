import { SignUp } from "@clerk/react";

export default function SignUpPage() {
  return (
    <div className="flex min-h-svh bg-white">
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
            Model budgets like a portfolio analyst.
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-slate-400">
            Create an account to track expenditure, predict final project costs with earned-value mathematics, classify
            financial risk and simulate alternative budget scenarios — all in INR.
          </p>
        </div>
        <p className="text-xs text-slate-500">Demo datasets are clearly labeled and never mixed with your records.</p>
      </div>

      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-md flex justify-center">
          <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" />
        </div>
      </div>
    </div>
  );
}
