"""Reports: JSON summary for the print-friendly view + five CSV exports.
All figures come from live database records, scoped to the caller."""

import csv
import io
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Response

from lib.auth import current_member, project_scope
from lib.db import db
from lib.forecast import classify_risk, compute_forecast, simulate_scenario_cost
from routers.projects import actual_costs_by_project, enrich_project

router = APIRouter(prefix="/reports", tags=["reports"])


def _csv(filename: str, rows: list[list]) -> Response:
    buf = io.StringIO()
    csv.writer(buf).writerows(rows)
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def _month_key(day: str) -> str:
    return str(day)[:7]


@router.get("/summary")
async def report_summary(
    member: dict = Depends(current_member),
    project_id: str | None = Query(None),
    from_: str | None = Query(None, alias="from"),
    to: str | None = Query(None),
):
    scope = project_scope(member)
    proj_query = {**scope}
    if project_id:
        proj_query["id"] = project_id
    projects = await db.projects.find(proj_query, {"_id": 0}).sort("created_at", -1).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    enriched = [enrich_project(p, actuals) for p in projects]

    exp_query: dict = {**scope}
    if project_id:
        exp_query["project_id"] = project_id
    date_range: dict = {}
    if from_:
        date_range["$gte"] = from_
    if to:
        date_range["$lte"] = to
    if date_range:
        exp_query["expense_date"] = date_range

    by_category: dict[str, float] = {}
    by_month: dict[str, float] = {}
    async for e in db.expenses.find(exp_query, {"category": 1, "amount": 1, "expense_date": 1, "_id": 0}):
        amount = float(e.get("amount") or 0)
        by_category[e.get("category", "Miscellaneous")] = by_category.get(e.get("category", "Miscellaneous"), 0) + amount
        month = _month_key(e.get("expense_date", ""))
        if month:
            by_month[month] = by_month.get(month, 0) + amount

    live = [p for p in enriched if p.get("status") != "archived"]
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "filters": {"project_id": project_id, "from": from_, "to": to},
        "totals": {
            "budget": round(sum(float(p["budget"]) for p in live), 2),
            "actual": round(sum(p["actual_cost"] for p in live), 2),
            "predicted": round(sum(p["predicted_final_cost"] if p["predicted_final_cost"] is not None
                                   else p["actual_cost"] for p in live), 2),
            "projects_count": len(live),
            "at_risk": sum(1 for p in live if p["risk_level"] in ("moderate", "high", "critical")),
        },
        "by_category": [{"category": c, "amount": round(a, 2)} for c, a in sorted(by_category.items(), key=lambda kv: -kv[1])],
        "by_month": [{"month": m, "amount": round(a, 2)} for m, a in sorted(by_month.items())],
        "projects": enriched,
    }


@router.get("/expenses.csv")
async def expenses_csv(
    member: dict = Depends(current_member),
    project_id: str | None = Query(None),
    from_: str | None = Query(None, alias="from"),
    to: str | None = Query(None),
    category: str | None = Query(None),
):
    query: dict = project_scope(member)
    if project_id:
        query["project_id"] = project_id
    if category:
        query["category"] = category
    date_range: dict = {}
    if from_:
        date_range["$gte"] = from_
    if to:
        date_range["$lte"] = to
    if date_range:
        query["expense_date"] = date_range
    expenses = await db.expenses.find(query, {"_id": 0}).sort("expense_date", -1).to_list(5000)
    names: dict[str, str] = {}
    ids = list({e["project_id"] for e in expenses})
    if ids:
        async for p in db.projects.find({"id": {"$in": ids}}, {"id": 1, "name": 1, "_id": 0}):
            names[p["id"]] = p.get("name", "")
    rows = [["Expense Date", "Project", "Category", "Description", "Amount (INR)", "Notes", "Recorded By"]]
    for e in expenses:
        rows.append([
            e.get("expense_date", ""), names.get(e["project_id"], ""), e.get("category", ""),
            e.get("description", ""), f"{float(e.get('amount') or 0):.2f}",
            (e.get("notes") or "").replace("\n", " "), e.get("created_by_name", ""),
        ])
    return _csv("budgetiq-expenses.csv", rows)


@router.get("/projects.csv")
async def projects_csv(member: dict = Depends(current_member)):
    projects = await db.projects.find(project_scope(member), {"_id": 0}).sort("created_at", -1).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    rows = [[
        "Project", "Client", "Status", "Allocated Budget (INR)", "Actual Expenditure (INR)",
        "Earned Value (INR)", "CPI", "Predicted Final Cost (INR)", "Cost Variance (INR)",
        "Predicted Overrun (%)", "Completion (%)", "Risk Classification", "Project Manager",
    ]]
    for p in projects:
        actual = actuals.get(p["id"], 0.0)
        fc = compute_forecast(p.get("budget", 0), actual, p.get("completion", 0))
        rows.append([
            p.get("name", ""), p.get("client_name", ""), p.get("status", ""),
            f"{float(p.get('budget') or 0):.2f}", f"{actual:.2f}",
            f"{(fc['earned_value'] or 0):.2f}", fc["cpi"] if fc["cpi"] is not None else "N/A",
            f"{fc['predicted_final_cost']:.2f}" if fc["predicted_final_cost"] is not None else "N/A",
            f"{(fc['cost_variance'] or 0):.2f}",
            f"{fc['overrun_pct']:.2f}" if fc["overrun_pct"] is not None else "N/A",
            p.get("completion", 0), fc["risk_level"], p.get("owner_name", ""),
        ])
    return _csv("budgetiq-project-summaries.csv", rows)


@router.get("/predictions.csv")
async def predictions_csv(member: dict = Depends(current_member)):
    predictions = await db.predictions.find(project_scope(member), {"_id": 0}).sort("created_at", -1).to_list(2000)
    names: dict[str, str] = {}
    ids = list({p["project_id"] for p in predictions})
    if ids:
        async for p in db.projects.find({"id": {"$in": ids}}, {"id": 1, "name": 1, "_id": 0}):
            names[p["id"]] = p.get("name", "")
    rows = [["Generated At", "Project", "Actual Cost (INR)", "Earned Value (INR)", "CPI",
             "Predicted Final Cost (INR)", "Overrun (%)", "Risk Level"]]
    for p in predictions:
        rows.append([
            p.get("created_at", ""), names.get(p["project_id"], ""), f"{p.get('actual_cost', 0):.2f}",
            f"{p.get('earned_value', 0):.2f}", p.get("cpi") if p.get("cpi") is not None else "N/A",
            f"{p.get('predicted_final_cost', 0):.2f}",
            f"{p['overrun_pct']:.2f}" if p.get("overrun_pct") is not None else "N/A",
            p.get("risk_level", ""),
        ])
    return _csv("budgetiq-predictions.csv", rows)


@router.get("/risks.csv")
async def risks_csv(member: dict = Depends(current_member)):
    scope = project_scope(member)
    projects = await db.projects.find(scope, {"_id": 0}).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    rows = [["Project", "Risk Level", "Predicted Overrun (%)", "Allocated Budget (INR)",
             "Actual Expenditure (INR)", "Explanation", "Recommended Action"]]
    for p in projects:
        actual = actuals.get(p["id"], 0.0)
        fc = compute_forecast(p.get("budget", 0), actual, p.get("completion", 0))
        if fc["risk_level"] in ("insufficient_data",):
            continue
        rows.append([
            p.get("name", ""), fc["risk_level"],
            f"{fc['overrun_pct']:.2f}" if fc["overrun_pct"] is not None else "N/A",
            f"{float(p.get('budget') or 0):.2f}", f"{actual:.2f}",
            fc["explanation"], fc["recommended_action"],
        ])
    rows.sort(key=lambda r: r[2] if r[2] != "N/A" else "", reverse=True)
    return _csv("budgetiq-risk-assessment.csv", rows)
