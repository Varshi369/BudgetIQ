"""Demonstration dataset management (admin): seed, reset, remove.

Demo records are ALWAYS stamped `is_demo: True` with owner_id "demo" so they
can never be confused with real user data. clear_demo() removes ONLY is_demo
documents — real projects, expenses, predictions, scenarios, user accounts and
credentials are never touched.
"""

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from lib.auth import log_action, require_role
from lib.db import db
from lib.forecast import compute_forecast
from models.models import Expense, Prediction, Project, Scenario

router = APIRouter(prefix="/demo", tags=["demo"])


@router.get("")
async def demo_status(admin: dict = Depends(require_role("admin"))):
    count = await db.projects.count_documents({"is_demo": True})
    return {"demo_exists": count > 0, "projects": count}


@router.post("/seed")
async def seed_demo_route(reset: bool = False, admin: dict = Depends(require_role("admin"))):
    from lib.demo_data import seed_demo

    if reset:
        await clear_demo()
    result = await seed_demo()
    await log_action(admin, "demo_seeded", "system", "demo", str(result))
    return result


@router.delete("")
async def remove_demo(admin: dict = Depends(require_role("admin"))):
    removed = await clear_demo()
    await log_action(admin, "demo_removed", "system", "demo", str(removed))
    return removed
