import type { RiskLevel, Scenario } from "@/lib/types";

// Client-side mirror of lib/forecast.py — used ONLY for the simulator's live
// preview; anything saved is recomputed server-side (routers/scenarios.py).

export function classifyRisk(overrunPct: number | null): RiskLevel {
  if (overrunPct === null || Number.isNaN(overrunPct)) return "insufficient_data";
  if (overrunPct <= 0) return "within_budget";
  if (overrunPct <= 5) return "low";
  if (overrunPct <= 15) return "moderate";
  if (overrunPct <= 25) return "high";
  return "critical";
}

export interface ScenarioInputs {
  developer_count: number;
  monthly_cost: number;
  duration_months: number;
  infrastructure_cost: number;
  software_cost: number;
  contingency_pct: number;
}

export interface ScenarioCalc {
  developer_cost: number;
  additional_cost: number;
  contingency_cost: number;
  total: number;
  difference: number;
  budget_used_pct: number;
  risk: RiskLevel;
  overrun_pct: number;
}

export function calcScenario(inputs: ScenarioInputs, allocatedBudget: number): ScenarioCalc {
  const developer_cost =
    inputs.developer_count * inputs.monthly_cost * inputs.duration_months;
  const additional_cost = inputs.infrastructure_cost + inputs.software_cost;
  const contingency_cost =
    ((developer_cost + additional_cost) * inputs.contingency_pct) / 100;
  const total = developer_cost + additional_cost + contingency_cost;
  const difference = total - allocatedBudget;
  const overrun_pct = allocatedBudget > 0 ? (difference / allocatedBudget) * 100 : 0;
  return {
    developer_cost,
    additional_cost,
    contingency_cost,
    total,
    difference,
    budget_used_pct: allocatedBudget > 0 ? (total / allocatedBudget) * 100 : 0,
    risk: classifyRisk(overrun_pct),
    overrun_pct,
  };
}

export function scenarioFromSaved(s: Scenario): ScenarioInputs {
  return {
    developer_count: s.developer_count,
    monthly_cost: s.monthly_cost,
    duration_months: s.duration_months,
    infrastructure_cost: s.infrastructure_cost,
    software_cost: s.software_cost,
    contingency_pct: s.contingency_pct,
  };
}
