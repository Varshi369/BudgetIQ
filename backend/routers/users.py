"""User management (admin) and own-profile endpoints."""

from fastapi import APIRouter, Depends, HTTPException

from lib.auth import IN_ENV, RANK, ROLES, current_member, effective_role, log_action, require_role
from lib.db import db
from models.models import PreferencesUpdate, RoleUpdate

router = APIRouter(prefix="/users", tags=["users"])


@router.get("")
async def list_users(admin: dict = Depends(require_role("admin"))):
    people = await db.users.find(IN_ENV, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return {
        "roles": [r for r in ROLES if RANK[r] <= RANK[admin["role"]]],
        "users": [{**p, "role": effective_role(p.get("role"))} for p in people],
    }


@router.patch("/{user_id}/role")
async def set_role(user_id: str, body: RoleUpdate, admin: dict = Depends(require_role("admin"))):
    if body.role not in ROLES or RANK[body.role] > RANK[admin["role"]]:
        raise HTTPException(status_code=403, detail="Not allowed")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if target is None:
        raise HTTPException(status_code=404, detail="Not found")
    if (effective_role(target.get("role")) == "admin" and body.role != "admin"
            and await db.users.count_documents({"role": "admin", **IN_ENV}) <= 1):
        raise HTTPException(status_code=409, detail="Keep at least one admin")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    await log_action(admin, "role_changed", "user", user_id, f"role set to {body.role}")
    return {"user_id": user_id, "role": body.role}


@router.get("/me")
async def read_me(member: dict = Depends(current_member)):
    return member


@router.patch("/me/preferences")
async def update_preferences(body: PreferencesUpdate, member: dict = Depends(current_member)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"preferences": body.model_dump()}})
    return {"preferences": body.model_dump()}


@router.get("/me/activity")
async def my_activity(member: dict = Depends(current_member)):
    return await db.activity_logs.find({"user_id": member["user_id"]}, {"_id": 0}).sort("created_at", -1).to_list(20)
