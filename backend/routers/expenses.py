"""Expense CRUD with project-derived visibility and live recalculation.

Every create/edit/delete lands here, so totals, budgets, forecasts and risk
indicators recomputed downstream always reflect the current expense ledger.
"""

import re

from fastapi import APIRouter, Depends, HTTPException, Query

from lib.auth import can_create_expense, can_mutate_expense, current_member, log_action, project_scope
from lib.db import db
from models.models import Expense, ExpenseCreate, ExpenseUpdate

router = APIRouter(prefix="/expenses", tags=["expenses"])

SORTS = {
    "date_desc": [("expense_date", -1), ("created_at", -1)],
    "date_asc": [("expense_date", 1)],
    "amount_desc": [("amount", -1)],
    "amount_asc": [("amount", 1)],
}


async def _project_names(project_ids: list[str]) -> dict[str, str]:
    if not project_ids:
        return {}
    names: dict[str, str] = {}
    async for p in db.projects.find({"id": {"$in": project_ids}}, {"id": 1, "name": 1, "_id": 0}):
        names[p["id"]] = p.get("name", "Unknown project")
    return names


@router.get("")
async def list_expenses(
    member: dict = Depends(current_member),
    project_id: str | None = Query(None),
    category: str | None = Query(None),
    from_: str | None = Query(None, alias="from"),
    to: str | None = Query(None),
    search: str | None = Query(None),
    sort: str = Query("date_desc"),
):
    query: dict = project_scope(member)  # expenses carry the project's owner_id/is_demo stamps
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
    if search and search.strip():
        rx = {"$regex": re.escape(search.strip()), "$options": "i"}
        query["$and"] = [{"$or": [{"description": rx}, {"notes": rx}]}]

    expenses = await db.expenses.find(query, {"_id": 0}).sort(SORTS.get(sort, SORTS["date_desc"])).to_list(2000)
    names = await _project_names(list({e["project_id"] for e in expenses}))
    return [{"project_name": names.get(e["project_id"], "Unknown project"), **e} for e in expenses]


@router.post("", response_model=Expense)
async def create_expense(body: ExpenseCreate, member: dict = Depends(current_member)):
    project = await db.projects.find_one({**project_scope(member), "id": body.project_id}, {"_id": 0})
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    if not can_create_expense(member, project):
        raise HTTPException(status_code=403, detail="Not allowed")
    doc = Expense(
        **body.model_dump(),
        created_by=member["user_id"],
        created_by_name=member.get("name") or member.get("email") or "User",
        owner_id=project.get("owner_id", ""),
        is_demo=project.get("is_demo", False),
    )
    await db.expenses.insert_one(doc.model_dump(mode="json"))
    await log_action(member, "expense_created", "expense", doc.id, f"{doc.description} on {project.get('name', '')}")
    return doc


async def _load_expense(expense_id: str, member: dict) -> tuple[dict, dict]:
    expense = await db.expenses.find_one({**project_scope(member), "id": expense_id}, {"_id": 0})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    project = await db.projects.find_one({"id": expense["project_id"]}, {"_id": 0}) or {}
    if not can_mutate_expense(member, project, expense):
        raise HTTPException(status_code=403, detail="Not allowed")
    return expense, project


@router.patch("/{expense_id}", response_model=Expense)
async def update_expense(expense_id: str, body: ExpenseUpdate, member: dict = Depends(current_member)):
    expense, _ = await _load_expense(expense_id, member)
    updates = body.model_dump(exclude_unset=True, mode="json")
    if "project_id" in updates and updates["project_id"] != expense["project_id"]:
        new_project = await db.projects.find_one({**project_scope(member), "id": updates["project_id"]}, {"_id": 0})
        if not new_project:
            raise HTTPException(status_code=404, detail="Project not found")
        updates["owner_id"] = new_project.get("owner_id", "")
        updates["is_demo"] = new_project.get("is_demo", False)
    await db.expenses.update_one({"id": expense_id}, {"$set": updates})
    await log_action(member, "expense_updated", "expense", expense_id, ", ".join(sorted(updates)) or "no fields")
    updated = await db.expenses.find_one({"id": expense_id}, {"_id": 0})
    return Expense(**updated)


@router.delete("/{expense_id}")
async def delete_expense(expense_id: str, member: dict = Depends(current_member)):
    expense, _ = await _load_expense(expense_id, member)
    await db.expenses.delete_one({"id": expense_id})
    await log_action(member, "expense_deleted", "expense", expense_id, expense.get("description", ""))
    return {"deleted": expense_id}
