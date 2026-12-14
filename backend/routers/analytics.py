"""Dashboard aggregation, financial risk alerts, and prediction history."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import can_run_analysis, current_member, log_action, project_scope
from lib.db import db
from lib.forecast import RISK_ACTIONS, RISK_EXPLANATIONS
from models.models import Prediction, RiskStatusUpdate
from routers.projects import actual_costs_by_project, enrich_project

router = APIRouter(tags=["analytics"])

AT_RISK_LEVELS = ("moderate", "high", "critical")


def _last_months(n: int) -> list[str]:
    today = datetime.now(timezone.utc).date()
    out = []
    for k in range(n - 1, -1, -1):
        y, m = today.year, today.month - k
        while m <= 0:
            m += 12
            y -= 1
        out.append(f"{y:04d}-{m:02d}")
    return out


async def _alert_statuses(project_ids: list[str]) -> dict[str, dict]:
    statuses: dict[str, dict] = {}
    async for doc in db.risk_alerts.find({"project_id": {"$in": project_ids}}, {"_id": 0}):
        statuses[doc["project_id"]] = doc
    return statuses


def build_alerts(enriched: list[dict], statuses: dict[str, dict]) -> list[dict]:
    """Risk alerts derived ONLY from live project calculations — never arbitrary."""
    alerts = []
    for p in enriched:
        level = p.get("risk_level")
        if level not in ("low", "moderate", "high", "critical"):
            continue
        state = statuses.get(p["id"], {})
        alerts.append({
            "project_id": p["id"],
            "project_name": p.get("name", ""),
            "risk_level": level,
            "overrun_pct": p.get("overrun_pct"),
            "actual_cost": p.get("actual_cost", 0),
            "budget": p.get("budget", 0),
            "predicted_final_cost": p.get("predicted_final_cost"),
            "explanation": RISK_EXPLANATIONS[level],
            "recommended_action": RISK_ACTIONS[level],
            "status": state.get("status", "open"),
            "is_demo": p.get("is_demo", False),
        })
    alerts.sort(key=lambda a: (a.get("overrun_pct") or 0), reverse=True)
    return alerts


@router.get("/dashboard")
async def dashboard(member: dict = Depends(current_member)):
    scope = project_scope(member)
    projects = await db.projects.find(scope, {"_id": 0}).sort("created_at", -1).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    enriched = [enrich_project(p, actuals) for p in projects]

    live = [p for p in enriched if p.get("status") != "archived"]
    total_budget = round(sum(float(p["budget"]) for p in live), 2)
    total_actual = round(sum(p["actual_cost"] for p in live), 2)
    # Lower bound: where no forecast is possible yet, at least the money already spent is committed.
    total_predicted = round(sum(p["predicted_final_cost"] if p["predicted_final_cost"] is not None
                                else p["actual_cost"] for p in live), 2)
    health = {level: 0 for level in ("within_budget", "low", "moderate", "high", "critical", "insufficient_data")}
    for p in live:
        health[p["risk_level"]] = health.get(p["risk_level"], 0) + 1

    months = _last_months(6)
    trend = {m: 0.0 for m in months}
    exp_query = {**scope, "expense_date": {"$gte": f"{months[0]}-01"}}
    async for doc in db.expenses.find(exp_query, {"expense_date": 1, "amount": 1, "_id": 0}):
        month = str(doc.get("expense_date", ""))[:7]
        if month in trend:
            trend[month] += float(doc.get("amount") or 0)
    cumulative = 0.0
    monthly_trend = []
    for m in months:
        cumulative += round(trend[m], 2)
        monthly_trend.append({"month": m, "amount": round(trend[m], 2), "cumulative": round(cumulative, 2)})

    names = {p["id"]: p.get("name", "Unknown project") for p in enriched}
    recent = await db.expenses.find(scope, {"_id": 0}).sort(
        [("expense_date", -1), ("created_at", -1)]).to_list(8)
    statuses = await _alert_statuses([p["id"] for p in enriched])

    return {
        "kpis": {
            "total_budget": total_budget,
            "total_actual": total_actual,
            "total_predicted": total_predicted,
            "active_projects": sum(1 for p in live if p.get("status") == "active"),
            "budget_variance": round(total_budget - total_predicted, 2),
            "at_risk_projects": sum(1 for p in live if p["risk_level"] in AT_RISK_LEVELS),
        },
        "monthly_trend": monthly_trend,
        "health": health,
        "recent_expenses": [{"project_name": names.get(e["project_id"], "Unknown project"), **e} for e in recent],
        "risk_alerts": build_alerts(enriched, statuses)[:6],
        "projects": enriched,
    }


@router.get("/risks")
async def list_risks(
    member: dict = Depends(current_member),
    level: str | None = Query(None),
    status: str | None = Query(None),
    sort: str = Query("overrun_desc"),
):
    scope = project_scope(member)
    projects = await db.projects.find(scope, {"_id": 0}).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    enriched = [enrich_project(p, actuals) for p in projects]
    statuses = await _alert_statuses([p["id"] for p in enriched])
    alerts = build_alerts(enriched, statuses)
    if level:
        alerts = [a for a in alerts if a["risk_level"] == level]
    if status:
        alerts = [a for a in alerts if a["status"] == status]
    if sort == "overrun_asc":
        alerts.sort(key=lambda a: (a.get("overrun_pct") or 0))
    return alerts


@router.post("/risks/{project_id}/status")
async def set_risk_status(project_id: str, body: RiskStatusUpdate, member: dict = Depends(current_member)):
    if not can_run_analysis(member):
        raise HTTPException(status_code=403, detail="Not allowed")
    project = await db.projects.find_one({**project_scope(member), "id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    await db.risk_alerts.update_one(
        {"project_id": project_id},
        {"$set": {
            "status": body.status, "updated_by": member["user_id"],
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "is_demo": project.get("is_demo", False),
        }},
        upsert=True,
    )
    await log_action(member, f"risk_alert_{body.status}", "project", project_id, project.get("name", ""))
    return {"project_id": project_id, "status": body.status}


@router.get("/predictions")
async def list_predictions(
    member: dict = Depends(current_member),
    project_id: str | None = Query(None),
):
    query: dict = project_scope(member)  # predictions carry owner/is_demo stamps
    if project_id:
        query["project_id"] = project_id
    predictions = await db.predictions.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    names: dict[str, str] = {}
    ids = list({p["project_id"] for p in predictions})
    if ids:
        async for proj in db.projects.find({"id": {"$in": ids}}, {"id": 1, "name": 1, "_id": 0}):
            names[proj["id"]] = proj.get("name", "Unknown project")
    return [{"project_name": names.get(p["project_id"], "Unknown project"), **p} for p in predictions]


@router.post("/projects/{project_id}/predictions", response_model=Prediction)
async def save_prediction(project_id: str, member: dict = Depends(current_member)):
    """Snapshot the CURRENT server-computed forecast into history. The client
    never supplies the numbers — they are recomputed here from live data."""
    if not can_run_analysis(member):
        raise HTTPException(status_code=403, detail="Not allowed")
    project = await db.projects.find_one({**project_scope(member), "id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    expenses = await db.expenses.find({"project_id": project_id}, {"amount": 1, "_id": 0}).to_list(5000)
    actual = sum(float(e.get("amount") or 0) for e in expenses)
    fc_result = _compute(project.get("budget", 0), actual, project.get("completion", 0))
    if fc_result["predicted_final_cost"] is None:
        raise HTTPException(
            status_code=422,
            detail="Insufficient data to save a prediction: record expenses and set completion above 0% first.",
        )
    doc = Prediction(
        project_id=project_id,
        actual_cost=fc_result["actual_cost"],
        earned_value=fc_result["earned_value"],
        cpi=fc_result["cpi"],
        predicted_final_cost=fc_result["predicted_final_cost"],
        overrun_pct=fc_result["overrun_pct"],
        risk_level=fc_result["risk_level"],
        created_by=member["user_id"],
        created_by_name=member.get("name") or member.get("email") or "User",
        is_demo=project.get("is_demo", False),
    )
    await db.predictions.insert_one(doc.model_dump(mode="json"))
    await log_action(member, "prediction_saved", "project", project_id, project.get("name", ""))
    return doc


def _compute(budget, actual, completion):
    from lib.forecast import compute_forecast

    return compute_forecast(budget, actual, completion)
