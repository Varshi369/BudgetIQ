"""Authorization: the role list (code) + each person's role (data), request-scoped
member resolution, and record visibility/management rules.

Clerk owns identity (clerk_auth.require_user); this module owns who-can-do-what.
Every protected route resolves its principal through `current_member` and scopes
its queries through `project_scope` — never ad-hoc per-endpoint checks.
"""

import os
import uuid
from datetime import datetime, timezone

import requests
from fastapi import Depends, HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from lib.db import db

# The role list is code, so every publish ships it. Highest first; keep `admin`.
ROLES = ["admin", "finance_lead", "manager", "analyst", "team_member", "viewer"]
DEFAULT_ROLE = "manager"
RETIRED_ROLES: dict[str, str] = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

PORTFOLIO_READ_ROLES = {"admin", "finance_lead", "analyst", "team_member", "viewer"}
PROJECT_CREATE_ROLES = {"admin", "finance_lead", "manager"}
EXPENSE_CREATE_ROLES = {"admin", "finance_lead", "manager", "team_member"}
ANALYSIS_WRITE_ROLES = {"admin", "finance_lead", "manager", "analyst"}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_api_headers() -> dict:
    return {
        "Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}",
        "User-Agent": "emergent-app",
    }


def clerk_fetch_user(user_id: str) -> dict:
    r = requests.get(f"https://api.clerk.com/v1/users/{user_id}", timeout=10, headers=_clerk_api_headers())
    r.raise_for_status()
    return r.json()


def _is_admin_email(clerk_user: dict) -> bool:
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    return any(
        e.get("email_address", "").lower() in admins and (e.get("verification") or {}).get("status") == "verified"
        for e in clerk_user.get("email_addresses", [])
    )


def _profile_from_clerk(clerk_user: dict) -> dict:
    emails = clerk_user.get("email_addresses", [])
    primary_id = clerk_user.get("primary_email_address_id")
    email = next((e["email_address"].lower() for e in emails if e.get("id") == primary_id), "")
    if not email and emails:
        email = emails[0].get("email_address", "")
    name = f"{clerk_user.get('first_name') or ''} {clerk_user.get('last_name') or ''}".strip()
    return {"email": email, "name": name or (email.split("@")[0] if email else "User")}


async def current_member(user: dict = Depends(require_user)) -> dict:
    """Resolve the signed-in person to their app member record (role read from the DB)."""
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        # First sign-in: one Clerk lookup decides role + profile. Let failures surface —
        # the role is saved once and the next request retries the lookup.
        clerk_user = await run_in_threadpool(clerk_fetch_user, uid)
        role = "admin" if _is_admin_email(clerk_user) else DEFAULT_ROLE
        profile = _profile_from_clerk(clerk_user)
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role}})
        try:
            member = await db.users.find_one_and_update(
                {"user_id": uid},
                {"$setOnInsert": {
                    "user_id": uid, "role": role, "env": ENV, "preferences": {"currency": "INR"},
                    "created_at": datetime.now(timezone.utc).isoformat(), **profile,
                }},
                upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER,
            )
        except DuplicateKeyError:
            member = await db.users.find_one({"user_id": uid}, {"_id": 0})
        if not member.get("email"):  # backfill profile for pre-existing roleless docs
            await db.users.update_one({"user_id": uid}, {"$set": profile})
            member = {**member, **profile}
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member.get("role"))}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Not allowed")
        return member
    return check


def project_scope(member: dict) -> dict:
    """Mongo predicate for records the member may see. Portfolio roles see everything;
    managers see their own projects plus the shared demo dataset."""
    if member["role"] in PORTFOLIO_READ_ROLES:
        return {}
    return {"$or": [{"owner_id": member["user_id"]}, {"is_demo": True}]}


def can_see_project(member: dict, project: dict) -> bool:
    if member["role"] in PORTFOLIO_READ_ROLES:
        return True
    return project.get("owner_id") == member["user_id"] or project.get("is_demo", False)


def can_create_project(member: dict) -> bool:
    return member["role"] in PROJECT_CREATE_ROLES


def can_manage_project(member: dict, project: dict) -> bool:
    """Edit/archive/delete: admin everywhere; finance_lead all non-demo; managers only own non-demo."""
    if project.get("is_demo"):
        return member["role"] == "admin"
    if member["role"] in ("admin", "finance_lead"):
        return True
    if member["role"] == "manager":
        return project.get("owner_id") == member["user_id"]
    return False


def can_create_expense(member: dict, project: dict) -> bool:
    if not can_see_project(member, project):
        return False
    return member["role"] in EXPENSE_CREATE_ROLES


def can_mutate_expense(member: dict, project: dict, expense: dict) -> bool:
    if not can_see_project(member, project):
        return False
    role = member["role"]
    if role == "admin":
        return True
    if role == "finance_lead":
        return not project.get("is_demo", False)
    if role == "manager":
        return project.get("owner_id") == member["user_id"] or expense.get("created_by") == member["user_id"]
    if role == "team_member":
        return expense.get("created_by") == member["user_id"]
    return False


def can_run_analysis(member: dict) -> bool:
    """Whether the member may save forecast snapshots, scenarios, or risk alert statuses."""
    return member["role"] in ANALYSIS_WRITE_ROLES


def can_delete_scenario(member: dict, project: dict, scenario: dict) -> bool:
    role = member["role"]
    if role == "admin":
        return True
    if role == "finance_lead":
        return not project.get("is_demo", False)
    if role in ("manager", "analyst"):
        return scenario.get("created_by") == member["user_id"] or project.get("owner_id") == member["user_id"]
    return False


async def log_action(member: dict, action: str, entity_type: str, entity_id: str, detail: str = "") -> None:
    """Audit trail — never logs passwords or tokens, only entity-level events."""
    await db.activity_logs.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": member.get("user_id", ""),
        "user_email": member.get("email", ""),
        "action": action,
        "entity_type": entity_type,
        "entity_id": entity_id,
        "detail": detail,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
