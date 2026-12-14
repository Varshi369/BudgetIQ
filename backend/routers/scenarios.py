"""Budget simulator scenarios — what-if plans persisted per project."""

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import can_delete_scenario, can_run_analysis, current_member, log_action, project_scope
from lib.db import db
from lib.forecast import simulate_scenario_cost
from models.models import Scenario, ScenarioCreate

router = APIRouter(tags=["scenarios"])


async def _load_project(project_id: str, member: dict) -> dict:
    project = await db.projects.find_one({**project_scope(member), "id": project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.get("/projects/{project_id}/scenarios")
async def list_scenarios(project_id: str, member: dict = Depends(current_member)):
    await _load_project(project_id, member)
    return await db.scenarios.find({"project_id": project_id}, {"_id": 0}).sort("created_at", -1).to_list(100)


@router.post("/projects/{project_id}/scenarios", response_model=Scenario)
async def create_scenario(project_id: str, body: ScenarioCreate, member: dict = Depends(current_member)):
    if not can_run_analysis(member):
        raise HTTPException(status_code=403, detail="Not allowed")
    project = await _load_project(project_id, member)
    total = simulate_scenario_cost(
        body.developer_count, body.monthly_cost, body.duration_months,
        body.infrastructure_cost, body.software_cost, body.contingency_pct,
    )
    doc = Scenario(
        **body.model_dump(),
        project_id=project_id,
        simulated_total=round(total, 2),
        created_by=member["user_id"],
        created_by_name=member.get("name") or member.get("email") or "User",
        is_demo=project.get("is_demo", False),
    )
    await db.scenarios.insert_one(doc.model_dump(mode="json"))
    await log_action(member, "scenario_saved", "project", project_id, body.name)
    return doc


@router.delete("/scenarios/{scenario_id}")
async def delete_scenario(scenario_id: str, member: dict = Depends(current_member)):
    scenario = await db.scenarios.find_one({**project_scope(member), "id": scenario_id}, {"_id": 0})
    if not scenario:
        raise HTTPException(status_code=404, detail="Scenario not found")
    project = await db.projects.find_one({"id": scenario["project_id"]}, {"_id": 0}) or {}
    if not can_delete_scenario(member, project, scenario):
        raise HTTPException(status_code=403, detail="Not allowed")
    await db.scenarios.delete_one({"id": scenario_id})
    await log_action(member, "scenario_deleted", "scenario", scenario_id, scenario.get("name", ""))
    return {"deleted": scenario_id}
