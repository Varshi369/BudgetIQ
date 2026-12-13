import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export type LegalDoc = "terms" | "privacy" | "security";

interface Section {
  heading: string;
  body: string[];
}

const CONTENT: Record<LegalDoc, { title: string; updated: string; intro: string; sections: Section[] }> = {
  terms: {
    title: "Terms of Service",
    updated: "MVP draft — placeholder pending legal review",
    intro:
      "These draft terms govern the use of BudgetIQ, a financial analytics tool for software project budget management. This is a minimum-viable-product draft: operator identity, governing jurisdiction and full legal review are still pending and are marked as placeholders.",
    sections: [
      {
        heading: "1. Operator information (placeholder)",
        body: [
          "The operator of this application has not yet been finalized. Legal entity name, registered address and contact details are placeholders to be completed by the application owner before production use.",
        ],
      },
      {
        heading: "2. What the service does",
        body: [
          "BudgetIQ lets you record projects, expenses, forecasts and budget scenarios and generates analytics from that data. Forecasts are simplified estimates based on recorded cost efficiency and completion — they are decision-support figures, not guarantees, and BudgetIQ is not a substitute for professional financial advice.",
        ],
      },
      {
        heading: "3. Accounts and acceptable use",
        body: [
          "You are responsible for the accuracy of the data you enter and for keeping your credentials safe. Do not attempt to access data belonging to other users, and do not use the service for unlawful purposes.",
        ],
      },
      {
        heading: "4. Availability and liability (placeholder)",
        body: [
          "The service is provided as-is during the MVP phase, without warranty of uninterrupted availability. Limitation-of-liability language is a placeholder pending legal review.",
        ],
      },
      {
        heading: "5. Data and termination",
        body: [
          "You can export your data as CSV at any time. Demonstration data is clearly labeled and can be removed by administrators without affecting real records.",
        ],
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "MVP draft — placeholder pending legal review",
    intro:
      "This draft policy describes what data BudgetIQ processes. It is a minimum-viable-product draft: no privacy certification or regulatory-compliance claim is made, and operator identity remains a placeholder.",
    sections: [
      {
        heading: "1. Data we process",
        body: [
          "Account data: your name and email address, managed by our sign-in provider (Clerk). Application data: the projects, expenses, predictions and scenarios you create, plus a short activity log of actions you perform.",
        ],
      },
      {
        heading: "2. What we do not do",
        body: [
          "We do not sell personal data, we do not run third-party advertising trackers, and passwords are never visible to the application — they are handled exclusively by the sign-in provider.",
        ],
      },
      {
        heading: "3. Storage and access",
        body: [
          "Application data is stored in the application database and is visible to you. Administrators can see all projects for portfolio oversight; other project managers can only see their own projects plus clearly labeled demonstration data.",
        ],
      },
      {
        heading: "4. Deletion (placeholder)",
        body: [
          "You can delete projects and expenses from within the app. Account deletion and data-erasure requests are a placeholder pending operator setup — contact details will be published here.",
        ],
      },
    ],
  },
  security: {
    title: "Security Information",
    updated: "MVP draft — informational, not a certification",
    intro:
      "This page describes the security measures implemented in the BudgetIQ MVP. It is informational only: no professional penetration test has been performed and no security or compliance certification is claimed.",
    sections: [
      {
        heading: "Authentication",
        body: [
          "Sign-in is provided by a managed authentication service (Clerk). Passwords are never stored or logged by BudgetIQ; sessions use short-lived signed tokens sent with each API request.",
        ],
      },
      {
        heading: "Authorization",
        body: [
          "Every backend endpoint re-checks who you are and what you may see: admins have portfolio-wide access, project managers are limited to their own projects (plus shared demo data). Requests for records you cannot see return 'not found' — the existence of other users' records is never revealed.",
        ],
      },
      {
        heading: "Input handling and data integrity",
        body: [
          "All input is validated server-side (amounts must be positive, completion between 0–100, dates ordered). Database queries are parameterized; user text is never executed. Destructive actions require confirmation in the UI and are checked on the backend.",
        ],
      },
      {
        heading: "Known limitations (honest scope)",
        body: [
          "This MVP has not been penetration-tested, does not claim SOC 2 / ISO / GDPR certification, and rate limiting and audit retention policies are not yet implemented. Operator contact details are placeholders.",
        ],
      },
    ],
  },
};

export default function Legal({ doc }: { doc: LegalDoc }) {
  const content = CONTENT[doc];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 py-8" data-testid={`legal-page-${doc}`}>
      <div>
        <Button variant="ghost" size="sm" render={<Link to="/" />} data-testid="legal-back-btn">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      </div>
      <div>
        <h1 className="font-heading text-2xl font-bold tracking-tight">{content.title}</h1>
        <p className="mt-1 text-xs font-medium uppercase tracking-wider text-amber-600">{content.updated}</p>
        <p className="mt-4 text-sm leading-relaxed text-slate-700">{content.intro}</p>
      </div>
      <div className="flex flex-col gap-6">
        {content.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-heading text-base font-semibold text-slate-900">{section.heading}</h2>
            {section.body.map((paragraph, i) => (
              <p key={i} className="mt-2 text-sm leading-relaxed text-slate-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
      <div className="flex gap-4 border-t border-slate-200 pt-4 text-xs text-muted-foreground">
        <Link to="/legal/terms" className="hover:text-blue-600">Terms of Service</Link>
        <Link to="/legal/privacy" className="hover:text-blue-600">Privacy Policy</Link>
        <Link to="/legal/security" className="hover:text-blue-600">Security Information</Link>
      </div>
    </div>
  );
}
