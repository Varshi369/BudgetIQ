"""Project CRUD with backend-enforced visibility and management rules."""

import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import can_create_project, can_manage_project, current_member, log_action, project_scope
from lib.db import db
from lib.forecast import compute_forecast
from models.models import Project, ProjectCreate, ProjectUpdate

router = APIRouter(prefix="/projects", tags=["projects"])


async def actual_costs_by_project(project_ids: list[str]) -> dict[str, float]:
    """Total recorded expenses per project id."""
    if not project_ids:
        return {}
    totals: dict[str, float] = {}
    async for doc in db.expenses.find(
        {"project_id": {"$in": project_ids}}, {"project_id": 1, "amount": 1, "_id": 0}
    ):
        totals[doc["project_id"]] = totals.get(doc["project_id"], 0.0) + float(doc.get("amount") or 0)
    return totals


def enrich_project(project: dict, actuals: dict[str, float] | None = None) -> dict:
    """Flatten live EVM metrics onto a project document."""
    if actuals is None:
        actual = 0.0
    else:
        actual = actuals.get(project["id"], 0.0)
    fc = compute_forecast(project.get("budget", 0), actual, project.get("completion", 0))
    return {
        **project,
        "actual_cost": round(actual, 2),
        "predicted_final_cost": fc["predicted_final_cost"],
        "overrun_pct": fc["overrun_pct"],
        "cost_variance": fc["cost_variance"],
        "risk_level": fc["risk_level"],
    }


@router.get("")
async def list_projects(
    member: dict = Depends(current_member),
    status: str | None = Query(None),
    risk: str | None = Query(None),
    search: str | None = Query(None),
):
    query: dict = project_scope(member)
    if status:
        query["status"] = status
    if search and search.strip():
        rx = {"$regex": re.escape(search.strip()), "$options": "i"}
        query["$and"] = [{"$or": [{"name": rx}, {"client_name": rx}, {"description": rx}]}]

    projects = await db.projects.find(query, {"_id": 0}).sort("created_at", -1).to_list(500)
    actuals = await actual_costs_by_project([p["id"] for p in projects])
    enriched = [enrich_project(p, actuals) for p in projects]
    if risk:
        enriched = [p for p in enriched if p["risk_level"] == risk]
    return enriched


@router.post("", response_model=Project)
async def create_project(body: ProjectCreate, member: dict = Depends(current_member)):
    if not can_create_project(member):
        raise HTTPException(status_code=403, detail="Not allowed")
    if body.end_date < body.start_date:
        raise HTTPException(status_code=422, detail="Expected completion date must be on or after the start date.")
    doc = Project(
        **body.model_dump(),
        owner_id=member["user_id"],
        owner_name=member.get("name") or member.get("email") or "User",
        is_demo=False,
    )
    await db.projects.insert_one(doc.model_dump(mode="json"))
    await log_action(member, "project_created", "project", doc.id, doc.name)
    return doc


async def _load_project(project_id: str, member: dict) -> dict:
    project = await db.projects.find_one({**project_scope(member), "id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


async def _load_manageable(project_id: str, member: dict) -> dict:
    project = await _load_project(project_id, member)
    if not can_manage_project(member, project):
        raise HTTPException(status_code=403, detail="Not allowed")
    return project


@router.get("/{project_id}")
async def get_project(project_id: str, member: dict = Depends(current_member)):
    project = await _load_project(project_id, member)
    expenses = await db.expenses.find({"project_id": project_id}, {"_id": 0}).sort("expense_date", -1).to_list(1000)
    actual = sum(float(e.get("amount") or 0) for e in expenses)
    forecast = compute_forecast(project.get("budget", 0), actual, project.get("completion", 0))
    predictions = await db.predictions.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    scenarios = await db.scenarios.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(100)
    return {
        "project": project,
        "actual_cost": round(actual, 2),
        "forecast": forecast,
        "expenses": expenses,
        "predictions": predictions,
        "scenarios": scenarios,
    }


@router.patch("/{project_id}", response_model=Project)
async def update_project(project_id: str, body: ProjectUpdate, member: dict = Depends(current_member)):
    project = await _load_manageable(project_id, member)
    updates = body.model_dump(exclude_unset=True, mode="json")
    merged = {**project, **updates}
    if float(merged["budget"]) <= 0:
        raise HTTPException(status_code=422, detail="Allocated budget must be greater than zero.")
    if not (0 <= float(merged["completion"]) <= 100):
        raise HTTPException(status_code=422, detail="Completion must be between 0 and 100.")
    if merged["end_date"] < merged["start_date"]:
        raise HTTPException(status_code=422, detail="Expected completion date must be on or after the start date.")
    updates["updated_at"] = datetime.now(timezone.utc).isoformat()
    await db.projects.update_one({"id": project_id}, {"$set": updates})
    changed = ", ".join(sorted(k for k in updates if k != "updated_at")) or "no fields"
    await log_action(member, "project_updated", "project", project_id, changed)
    updated = await db.projects.find_one({"id": project_id}, {"_id": 0})
    return Project(**updated)


@router.delete("/{project_id}")
async def delete_project(project_id: str, member: dict = Depends(current_member)):
    project = await _load_manageable(project_id, member)
    name = project.get("name", "")
    # Cascade only this project's records; archived projects are the safe path for history.
    await db.expenses.delete_many({"project_id": project_id})
    await db.predictions.delete_many({"project_id": project_id})
    await db.scenarios.delete_many({"project_id": project_id})
    await db.risk_alerts.delete_many({"project_id": project_id})
    await db.projects.delete_one({"id": project_id})
    await log_action(member, "project_deleted", "project", project_id, name)
    return {"deleted": project_id}
