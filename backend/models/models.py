"""Pydantic v2 contracts — every model here is mirrored BY HAND in
frontend/src/lib/types.ts. Change them in the same edit, never later.

Dates are stored and returned as ISO strings (model_dump(mode="json") before
insert), so no naive-datetime or ObjectId serialization pitfalls exist.
"""

import uuid
from datetime import date, datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


def _uuid() -> str:
    return str(uuid.uuid4())


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


ProjectStatus = Literal["planning", "active", "on_hold", "completed", "archived"]

ExpenseCategory = Literal[
    "Developer Salaries", "Software and Licenses", "Infrastructure and Hosting",
    "Hardware", "Testing and QA", "Consultancy", "Training", "Marketing",
    "Miscellaneous",
]


# ---------- Projects ----------

class ProjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str = Field(default="", max_length=2000)
    client_name: str = Field(default="", max_length=120)
    budget: float = Field(gt=0)
    start_date: date
    end_date: date
    completion: float = Field(default=0, ge=0, le=100)
    status: ProjectStatus = "planning"


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=2000)
    client_name: str | None = Field(default=None, max_length=120)
    budget: float | None = Field(default=None, gt=0)
    start_date: date | None = None
    end_date: date | None = None
    completion: float | None = Field(default=None, ge=0, le=100)
    status: ProjectStatus | None = None


class Project(BaseModel):
    id: str = Field(default_factory=_uuid)
    name: str
    description: str = ""
    client_name: str = ""
    budget: float
    start_date: date
    end_date: date
    completion: float = 0
    status: ProjectStatus = "planning"
    owner_id: str
    owner_name: str = ""
    is_demo: bool = False
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = ""


# ---------- Expenses ----------

class ExpenseCreate(BaseModel):
    project_id: str
    description: str = Field(min_length=1, max_length=300)
    category: ExpenseCategory
    amount: float = Field(gt=0)
    expense_date: date
    notes: str = Field(default="", max_length=1000)


class ExpenseUpdate(BaseModel):
    project_id: str | None = None
    description: str | None = Field(default=None, min_length=1, max_length=300)
    category: ExpenseCategory | None = None
    amount: float | None = Field(default=None, gt=0)
    expense_date: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


class Expense(BaseModel):
    id: str = Field(default_factory=_uuid)
    project_id: str
    description: str
    category: ExpenseCategory
    amount: float
    expense_date: date
    notes: str = ""
    created_by: str
    created_by_name: str = ""
    owner_id: str = ""
    is_demo: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


# ---------- Predictions ----------

class Prediction(BaseModel):
    id: str = Field(default_factory=_uuid)
    project_id: str
    actual_cost: float
    earned_value: float
    cpi: float | None = None
    predicted_final_cost: float
    overrun_pct: float | None = None
    risk_level: str
    created_by: str = ""
    created_by_name: str = ""
    owner_id: str = ""
    is_demo: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


# ---------- Scenarios ----------

class ScenarioCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    developer_count: int = Field(ge=0, le=500)
    monthly_cost: float = Field(ge=0)
    duration_months: int = Field(ge=0, le=120)
    infrastructure_cost: float = Field(ge=0)
    software_cost: float = Field(ge=0)
    contingency_pct: float = Field(ge=0, le=100)
    completion_pct: float = Field(default=0, ge=0, le=100)


class Scenario(BaseModel):
    id: str = Field(default_factory=_uuid)
    project_id: str
    name: str
    developer_count: int
    monthly_cost: float
    duration_months: int
    infrastructure_cost: float
    software_cost: float
    contingency_pct: float
    completion_pct: float = 0
    simulated_total: float
    created_by: str = ""
    created_by_name: str = ""
    owner_id: str = ""
    is_demo: bool = False
    created_at: str = Field(default_factory=utc_now_iso)


# ---------- Misc ----------

class RiskStatusUpdate(BaseModel):
    status: Literal["open", "acknowledged", "resolved"]


class RoleUpdate(BaseModel):
    role: str


class PreferencesUpdate(BaseModel):
    currency: str = "INR"
