"""BudgetIQ forecast engine — transparent Earned Value Management arithmetic.

This is deliberately NOT a machine-learning model: every figure is a plain,
explainable calculation from the project's own budget, recorded expenses and
completion percentage (spec §8). Thresholds below are configurable MVP
classification bands, not industry standards.

    BAC = allocated budget            AC  = actual cost (recorded expenses)
    EV  = BAC × completion            CPI = EV / AC
    EAC = BAC / CPI (= AC / completion)   Cost variance = EV − AC
    Overrun % = ((EAC − BAC) / BAC) × 100
"""

RISK_LEVELS = ["within_budget", "low", "moderate", "high", "critical", "insufficient_data"]

RISK_EXPLANATIONS = {
    "within_budget": "The project is tracking within its allocated budget based on current cost efficiency.",
    "low": "Spending is tracking slightly above plan. The projected overrun is small but should be monitored.",
    "moderate": "Current cost efficiency indicates a possible budget overrun. Review expense allocation and upcoming development requirements.",
    "high": "Projected expenditure is significantly higher than the allocated budget. Reassess project resource allocation and control discretionary spending.",
    "critical": "Current spending performance indicates a substantial potential budget overrun. Immediate financial review is recommended.",
    "insufficient_data": "There is not enough recorded financial data to produce a reliable forecast yet.",
}

RISK_ACTIONS = {
    "within_budget": "Maintain current spending discipline and continue tracking expenses regularly.",
    "low": "Monitor upcoming expenses and keep discretionary costs in check.",
    "moderate": "Review expense allocation and upcoming development requirements.",
    "high": "Reassess project resource allocation and control discretionary spending.",
    "critical": "Immediate financial review is recommended: pause non-essential spending and re-baseline the budget.",
    "insufficient_data": "Record project expenses and update the completion percentage to enable forecasting.",
}


def classify_risk(overrun_pct: float | None) -> str:
    """MVP thresholds on predicted overrun percentage (see spec §9)."""
    if overrun_pct is None:
        return "insufficient_data"
    if overrun_pct <= 0:
        return "within_budget"
    if overrun_pct <= 5:
        return "low"
    if overrun_pct <= 15:
        return "moderate"
    if overrun_pct <= 25:
        return "high"
    return "critical"


def compute_forecast(budget, actual_cost, completion_pct) -> dict:
    """Display-ready EVM forecast. Never raises on edge cases; every
    division-by-zero / invalid-data branch is explicit."""
    forecast = {
        "budget": round(float(budget or 0), 2),
        "actual_cost": round(float(actual_cost or 0), 2),
        "completion_pct": float(completion_pct or 0),
        "earned_value": None,
        "cpi": None,
        "predicted_final_cost": None,
        "overrun_pct": None,
        "cost_variance": None,
        "remaining_predicted": None,
        "risk_level": "insufficient_data",
        "status": "ok",
        "explanation": RISK_EXPLANATIONS["insufficient_data"],
        "recommended_action": RISK_ACTIONS["insufficient_data"],
    }
    if budget is None or float(budget) <= 0:
        forecast["status"] = "invalid_budget"
        forecast["explanation"] = "Forecast rejected: the project must have an allocated budget greater than zero."
        return forecast

    bac = float(budget)
    ac = float(actual_cost or 0.0)
    comp = float(completion_pct or 0.0)
    ev = bac * comp / 100.0
    forecast["earned_value"] = round(ev, 2)
    forecast["cost_variance"] = round(ev - ac, 2)

    if comp <= 0:
        forecast["status"] = "insufficient_progress"
        forecast["explanation"] = (
            "Insufficient progress data: set a completion percentage above 0% to forecast the final cost."
        )
        return forecast

    if ac <= 0:
        forecast["status"] = "no_expenses"
        forecast["explanation"] = (
            "No expenses have been recorded yet, so cost efficiency (CPI) cannot be calculated and the "
            "forecast would be misleading."
        )
        return forecast

    cpi = ev / ac
    eac = ac / (comp / 100.0)  # identical to BAC / CPI by construction
    overrun = (eac - bac) / bac * 100.0

    forecast["cpi"] = round(cpi, 4)
    forecast["predicted_final_cost"] = round(eac, 2)
    forecast["overrun_pct"] = round(overrun, 2)
    forecast["remaining_predicted"] = round(eac - ac, 2)

    if comp >= 100:
        forecast["status"] = "complete"
        forecast["explanation"] = (
            f"Project is complete: the recorded actual expenditure of INR {round(ac):,} is the final observed "
            "cost, so no further extrapolation is applied."
        )
        forecast["risk_level"] = classify_risk(overrun)
        return forecast

    level = classify_risk(overrun)
    forecast["risk_level"] = level
    forecast["explanation"] = RISK_EXPLANATIONS[level]
    forecast["recommended_action"] = RISK_ACTIONS[level]
    return forecast


def simulate_scenario_cost(developer_count, monthly_cost, duration_months,
                           infrastructure_cost, software_cost, contingency_pct) -> float:
    """Budget simulator arithmetic (spec §10):
    Developer Cost = devs × monthly cost × months; Additional = infra + software;
    Contingency = (developer + additional) × contingency %; Total = sum."""
    developer_cost = float(developer_count) * float(monthly_cost) * float(duration_months)
    additional = float(infrastructure_cost) + float(software_cost)
    contingency = (developer_cost + additional) * float(contingency_pct) / 100.0
    return developer_cost + additional + contingency
