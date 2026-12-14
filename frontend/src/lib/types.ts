// Hand-written mirrors of the Pydantic models in backend/models/models.py —
// nothing infers across the HTTP boundary; keep the two in sync in the same edit.

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";

export type RiskLevel =
  | "within_budget"
  | "low"
  | "moderate"
  | "high"
  | "critical"
  | "insufficient_data";

export const EXPENSE_CATEGORIES = [
  "Developer Salaries",
  "Software and Licenses",
  "Infrastructure and Hosting",
  "Hardware",
  "Testing and QA",
  "Consultancy",
  "Training",
  "Marketing",
  "Miscellaneous",
] as const;

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export interface Forecast {
  budget: number;
  actual_cost: number;
  completion_pct: number;
  earned_value: number | null;
  cpi: number | null;
  predicted_final_cost: number | null;
  overrun_pct: number | null;
  cost_variance: number | null;
  remaining_predicted: number | null;
  risk_level: RiskLevel;
  status: string;
  explanation: string;
  recommended_action: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  client_name: string;
  budget: number;
  start_date: string;
  end_date: string;
  completion: number;
  status: ProjectStatus;
  owner_id: string;
  owner_name: string;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

// Project list rows carry live EVM metrics flattened by the backend.
export interface ProjectRow extends Project {
  actual_cost: number;
  predicted_final_cost: number | null;
  overrun_pct: number | null;
  cost_variance: number | null;
  risk_level: RiskLevel;
}

export interface Expense {
  id: string;
  project_id: string;
  description: string;
  category: ExpenseCategory;
  amount: number;
  expense_date: string;
  notes: string;
  created_by: string;
  created_by_name: string;
  owner_id: string;
  is_demo: boolean;
  created_at: string;
  project_name?: string;
}

export interface Prediction {
  id: string;
  project_id: string;
  actual_cost: number;
  earned_value: number;
  cpi: number | null;
  predicted_final_cost: number;
  overrun_pct: number | null;
  risk_level: RiskLevel;
  created_by: string;
  created_by_name: string;
  owner_id: string;
  is_demo: boolean;
  created_at: string;
  project_name?: string;
}

export interface Scenario {
  id: string;
  project_id: string;
  name: string;
  developer_count: number;
  monthly_cost: number;
  duration_months: number;
  infrastructure_cost: number;
  software_cost: number;
  contingency_pct: number;
  completion_pct: number;
  simulated_total: number;
  created_by: string;
  created_by_name: string;
  owner_id: string;
  is_demo: boolean;
  created_at: string;
}

export type AlertStatus = "open" | "acknowledged" | "resolved";

export interface RiskAlert {
  project_id: string;
  project_name: string;
  risk_level: RiskLevel;
  overrun_pct: number | null;
  actual_cost: number;
  budget: number;
  predicted_final_cost: number | null;
  explanation: string;
  recommended_action: string;
  status: AlertStatus;
  is_demo: boolean;
}

export interface DashboardData {
  kpis: {
    total_budget: number;
    total_actual: number;
    total_predicted: number;
    active_projects: number;
    budget_variance: number;
    at_risk_projects: number;
  };
  monthly_trend: { month: string; amount: number; cumulative: number }[];
  health: Record<RiskLevel, number>;
  recent_expenses: Expense[];
  risk_alerts: RiskAlert[];
  projects: ProjectRow[];
}

export interface ProjectDetail {
  project: Project;
  actual_cost: number;
  forecast: Forecast;
  expenses: Expense[];
  predictions: Prediction[];
  scenarios: Scenario[];
}

export type UserRole = "admin" | "finance_lead" | "manager" | "analyst" | "team_member" | "viewer";

export interface Member {
  user_id: string;
  email: string;
  name: string;
  role: UserRole;
  env?: string;
  preferences?: { currency: string };
  created_at?: string;
}

export interface UserRow {
  user_id: string;
  email: string;
  name: string;
  role: UserRole;
  env: string;
  created_at: string;
}

export interface UsersResponse {
  roles: string[];
  users: UserRow[];
}

export interface ActivityLog {
  id: string;
  user_id: string;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  detail: string;
  created_at: string;
}

export interface ReportSummary {
  generated_at: string;
  filters: { project_id: string | null; from: string | null; to: string | null };
  totals: {
    budget: number;
    actual: number;
    predicted: number;
    projects_count: number;
    at_risk: number;
  };
  by_category: { category: string; amount: number }[];
  by_month: { month: string; amount: number }[];
  projects: ProjectRow[];
}
