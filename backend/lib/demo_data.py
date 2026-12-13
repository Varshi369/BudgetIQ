"""Demonstration dataset builder — clearly labeled DEMO, isolated via
is_demo=True + owner_id "demo" so demo records can never be confused with real
user data. seed_demo() is idempotent; clear_demo() removes ONLY is_demo
documents — real projects, expenses, predictions, scenarios, user accounts and
administrator credentials are never touched.

Risk bands are engineered to demonstrate one project per classification:
  CloudServe Migration Platform   ≈ −8%  → Within Budget
  FinPay Gateway V2               ≈ +3%  → Low Risk
  MediTrack HMS Modernization     ≈ +10% → Moderate Risk
  AtlasEdge Logistics Suite       ≈ +20% → High Risk
  VisionAI Analytics Core         ≈ +40% → Critical Risk
"""

import math
from datetime import datetime, timedelta, timezone

from lib.db import db
from lib.forecast import compute_forecast, simulate_scenario_cost
from models.models import Expense, Prediction, Project, Scenario

OWNER_STAMP = {"owner_id": "demo", "owner_name": "BudgetIQ Demo (sample data)", "is_demo": True}

# (category, description, share-of-total) — shares sum to 1.0 per project.
SPECS: list[dict] = [
    dict(
        name="CloudServe Migration Platform",
        description="Re-platforming of a retail ERP suite to a managed cloud estate, including data migration and cutover rehearsal.",
        client_name="Nimbus Retail Ltd",
        budget=2_500_000, completion=80, status="active",
        start_days_ago=200, duration_days=300, target_actual=1_840_000, target_overrun=-8.0,
        devs=4, monthly=55_000, duration_months=10,
        rows=[
            ("Developer Salaries", "Core engineering squad — sprint payroll", 0.40),
            ("Developer Salaries", "Contract frontend developers — phase 1", 0.08),
            ("Software and Licenses", "IDE, CI/CD and monitoring licences", 0.12),
            ("Infrastructure and Hosting", "Staging and production cloud environments", 0.16),
            ("Testing and QA", "Automated regression and load testing", 0.09),
            ("Consultancy", "Cloud architecture review retainer", 0.07),
            ("Training", "Cloud certification upskilling", 0.04),
            ("Hardware", "Developer workstations refresh", 0.02),
            ("Miscellaneous", "Sundry team and compliance costs", 0.02),
        ],
    ),
    dict(
        name="FinPay Gateway V2",
        description="Next-generation UPI and card payment gateway with recurring-mandate support and merchant dashboards.",
        client_name="FinPay Technologies",
        budget=1_800_000, completion=65, status="active",
        start_days_ago=160, duration_days=240, target_actual=1_205_100, target_overrun=3.0,
        devs=3, monthly=62_000, duration_months=8,
        rows=[
            ("Developer Salaries", "Mobile team payroll", 0.46),
            ("Developer Salaries", "Backend contractors — payment rails", 0.10),
            ("Software and Licenses", "Payment gateway SDK and security licences", 0.14),
            ("Infrastructure and Hosting", "UAT and production clusters", 0.12),
            ("Testing and QA", "Device farm and penetration testing", 0.08),
            ("Consultancy", "PCI-DSS compliance advisory", 0.05),
            ("Training", "Secure coding workshop", 0.02),
            ("Marketing", "Pilot launch campaign", 0.02),
            ("Miscellaneous", "Sundry costs", 0.01),
        ],
    ),
    dict(
        name="MediTrack HMS Modernization",
        description="Modernization of a hospital management system: EMR integration, billing and clinical workflow revamp.",
        client_name="Sunrise Healthcare Group",
        budget=4_000_000, completion=45, status="active",
        start_days_ago=240, duration_days=390, target_actual=1_980_000, target_overrun=10.0,
        devs=5, monthly=52_000, duration_months=13,
        rows=[
            ("Developer Salaries", "EMR integration team payroll", 0.38),
            ("Developer Salaries", "QA automation contractors", 0.10),
            ("Software and Licenses", "HL7/FHIR middleware licences", 0.14),
            ("Infrastructure and Hosting", "Compliance-grade hosting environments", 0.15),
            ("Testing and QA", "Clinical workflow test cycles", 0.09),
            ("Consultancy", "Healthcare compliance consultancy", 0.07),
            ("Training", "Hospital staff onboarding sessions", 0.03),
            ("Hardware", "Clinic test devices", 0.02),
            ("Miscellaneous", "Sundry costs", 0.02),
        ],
    ),
    dict(
        name="AtlasEdge Logistics Suite",
        description="Fleet tracking, route optimization and warehouse management suite for a national logistics operator.",
        client_name="AtlasEdge Logistics Pvt Ltd",
        budget=6_000_000, completion=30, status="on_hold",
        start_days_ago=270, duration_days=360, target_actual=2_160_000, target_overrun=20.0,
        devs=8, monthly=55_000, duration_months=12,
        rows=[
            ("Developer Salaries", "Logistics platform squad payroll", 0.42),
            ("Developer Salaries", "Route-optimization specialists", 0.10),
            ("Software and Licenses", "Mapping and telematics licences", 0.12),
            ("Infrastructure and Hosting", "Fleet telemetry pipeline hosting", 0.14),
            ("Testing and QA", "Field trial support", 0.08),
            ("Consultancy", "Supply-chain domain experts", 0.06),
            ("Training", "Driver app rollout training", 0.02),
            ("Marketing", "Warehouse go-live campaign", 0.03),
            ("Miscellaneous", "Sundry costs", 0.03),
        ],
    ),
    dict(
        name="VisionAI Analytics Core",
        description="Computer-vision quality inspection core with model training pipeline and factory-floor dashboards.",
        client_name="VisionAI Labs",
        budget=1_500_000, completion=25, status="active",
        start_days_ago=120, duration_days=180, target_actual=525_000, target_overrun=40.0,
        devs=4, monthly=58_000, duration_months=6,
        rows=[
            ("Developer Salaries", "ML engineering payroll", 0.40),
            ("Developer Salaries", "Data pipeline contractors", 0.12),
            ("Software and Licenses", "GPU compute and tooling licences", 0.16),
            ("Infrastructure and Hosting", "Model training clusters", 0.16),
            ("Testing and QA", "Model evaluation cycles", 0.06),
            ("Consultancy", "Data science advisory", 0.05),
            ("Training", "MLOps bootcamp", 0.02),
            ("Miscellaneous", "Sundry costs", 0.03),
        ],
    ),
]


async def seed_demo() -> dict:
    if await db.projects.count_documents({"is_demo": True}) > 0:
        return {"seeded": False, "reason": "Demo data already present"}
    now = datetime.now(timezone.utc)
    counts = {"projects": 0, "expenses": 0, "predictions": 0, "scenarios": 0}

    for spec in SPECS:
        start = now - timedelta(days=spec["start_days_ago"])
        end = start + timedelta(days=spec["duration_days"])
        project = Project(
            name=spec["name"], description=spec["description"], client_name=spec["client_name"],
            budget=spec["budget"], start_date=start.date(), end_date=end.date(),
            completion=spec["completion"], status=spec["status"],
            created_at=start.isoformat(), updated_at=now.isoformat(),
            **OWNER_STAMP,
        )
        await db.projects.insert_one(project.model_dump(mode="json"))
        counts["projects"] += 1
        pid = project.id

        # --- expenses: deterministic split hitting the target total exactly ---
        rows = spec["rows"]
        total_w = sum(w for _, _, w in rows)
        n = len(rows)
        span = max((now - start).days, n)
        acc = 0.0
        for i, (category, description, w) in enumerate(rows):
            if i < n - 1:
                amount = math.floor(spec["target_actual"] * w / total_w / 100) * 100
            else:
                amount = round(spec["target_actual"] - acc, 2)
            acc += amount
            when = start + timedelta(days=round(span * i / (n - 1)))
            expense = Expense(
                project_id=pid, description=description, category=category, amount=amount,
                expense_date=when.date(), notes="DEMO sample expense",
                created_by="demo", created_by_name="Demo dataset",
                created_at=when.isoformat(), **OWNER_STAMP,
            )
            await db.expenses.insert_one(expense.model_dump(mode="json"))
            counts["expenses"] += 1

        # --- prediction history: three snapshots with efficiency drifting to today's ---
        comp = spec["completion"]
        for k, (frac, drift, days_ago) in enumerate([(0.4, 0.85, 90), (0.7, 0.93, 45), (1.0, 1.0, 7)]):
            comp_k = max(round(comp * frac, 1), 1.0)
            o_k = round(spec["target_overrun"] * drift, 2)
            ac_k = round(comp_k / 100 * spec["budget"] * (1 + o_k / 100), 2)
            fc = compute_forecast(spec["budget"], ac_k, comp_k)
            prediction = Prediction(
                project_id=pid, actual_cost=fc["actual_cost"], earned_value=fc["earned_value"],
                cpi=fc["cpi"], predicted_final_cost=fc["predicted_final_cost"],
                overrun_pct=fc["overrun_pct"], risk_level=fc["risk_level"],
                created_by="demo", created_by_name="Demo dataset",
                created_at=(now - timedelta(days=days_ago)).isoformat(), **OWNER_STAMP,
            )
            await db.predictions.insert_one(prediction.model_dump(mode="json"))
            counts["predictions"] += 1

        # --- saved simulator scenarios: three comparison-ready plans ---
        base = dict(
            developer_count=spec["devs"], monthly_cost=spec["monthly"],
            duration_months=spec["duration_months"],
        )
        plans = [
            ("Optimistic — lean team", {**base, "developer_count": max(base["developer_count"] - 1, 1),
                                        "monthly_cost": round(base["monthly_cost"] * 0.95),
                                        "duration_months": max(base["duration_months"] - 1, 1),
                                        "infrastructure_cost": 50_000, "software_cost": 60_000,
                                        "contingency_pct": 5}),
            ("Baseline plan", {**base, "infrastructure_cost": 80_000, "software_cost": 100_000,
                               "contingency_pct": 10}),
            ("Aggressive — full scope", {**base, "developer_count": base["developer_count"] + 2,
                                         "infrastructure_cost": 150_000, "software_cost": 180_000,
                                         "contingency_pct": 15}),
        ]
        for scenario_name, params in plans:
            total = simulate_scenario_cost(
                params["developer_count"], params["monthly_cost"], params["duration_months"],
                params["infrastructure_cost"], params["software_cost"], params["contingency_pct"],
            )
            scenario = Scenario(
                name=scenario_name, project_id=pid, simulated_total=round(total, 2),
                completion_pct=spec["completion"],
                created_by="demo", created_by_name="Demo dataset",
                created_at=(now - timedelta(days=7)).isoformat(), **OWNER_STAMP,
                **{k: params[k] for k in ("developer_count", "monthly_cost", "duration_months",
                                          "infrastructure_cost", "software_cost", "contingency_pct")},
            )
            await db.scenarios.insert_one(scenario.model_dump(mode="json"))
            counts["scenarios"] += 1

    return {"seeded": True, **counts}


async def clear_demo() -> dict:
    """Remove ONLY demonstration records. Real user data is never touched."""
    demo_projects = await db.projects.find({"is_demo": True}, {"id": 1, "_id": 0}).to_list(500)
    ids = [p["id"] for p in demo_projects]
    removed = {
        "projects": (await db.projects.delete_many({"is_demo": True})).deleted_count,
        "expenses": (await db.expenses.delete_many({"is_demo": True})).deleted_count,
        "predictions": (await db.predictions.delete_many({"is_demo": True})).deleted_count,
        "scenarios": (await db.scenarios.delete_many({"is_demo": True})).deleted_count,
    }
    if ids:
        removed["risk_alerts"] = (await db.risk_alerts.delete_many({"project_id": {"$in": ids}})).deleted_count
    return {"removed": removed}
