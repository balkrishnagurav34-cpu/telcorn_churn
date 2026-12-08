"""Model loading, dataset statistics and prediction logic.

Kept free of FastAPI imports so it can be tested on its own:
    python backend/ml.py
"""
from __future__ import annotations

import warnings
from pathlib import Path

import joblib
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
MODEL_PATH = BASE_DIR / "Python" / "churn_prediction_model.pkl"
DATA_PATH = BASE_DIR / "dataset" / "telecom_customer_churn.csv"

# Exact column order the pipeline was trained with (see the notebook, cell 23)
FEATURES = [
    "Age", "Gender", "City", "Plan", "Monthly_Bill", "Tenure_Months",
    "Complaints", "Payment_Mode", "Internet_Usage_GB", "Customer_Support_Calls",
]

LABELS = {
    "Age": "Age",
    "Monthly_Bill": "Monthly bill",
    "Tenure_Months": "Tenure",
    "Complaints": "Complaints",
    "Internet_Usage_GB": "Internet usage",
    "Customer_Support_Calls": "Support calls",
}


def load_model():
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")  # sklearn version-mismatch warning
        return joblib.load(MODEL_PATH)  # notebook saved it with joblib


def load_data() -> pd.DataFrame:
    return pd.read_csv(DATA_PATH)


def category_options(df: pd.DataFrame) -> dict[str, list[str]]:
    return {c: sorted(df[c].unique().tolist()) for c in ["Gender", "City", "Plan", "Payment_Mode"]}


# --------------------------------------------------------------------------
# Dashboard statistics (same logic as the analysis notebook)
# --------------------------------------------------------------------------
def compute_stats(df: pd.DataFrame) -> dict:
    churned_mask = df["Churn"] == "Yes"
    total = len(df)
    churned = int(churned_mask.sum())
    retained = total - churned

    plans = []
    for plan, g in df.groupby("Plan"):
        kept = int((g["Churn"] == "No").sum())
        plans.append({
            "plan": plan,
            "total": len(g),
            "retained": kept,
            "retention_rate": round(kept / len(g) * 100, 2),
        })
    plans.sort(key=lambda p: p["retention_rate"], reverse=True)
    for i, p in enumerate(plans, 1):
        p["rank"] = i

    city = df[churned_mask].groupby("City").size().sort_values(ascending=False)

    payment = (df.groupby("Payment_Mode")["Churn"]
                 .apply(lambda s: (s == "Yes").mean() * 100)
                 .sort_values(ascending=False).round(2))

    calls = (df.groupby("Customer_Support_Calls")["Churn"]
               .apply(lambda s: (s == "Yes").mean() * 100).round(2))

    return {
        "total_customers": total,
        "churned_customers": churned,
        "retained_customers": retained,
        "churn_rate": round(churned / total * 100, 2),
        "retention_rate": round(retained / total * 100, 2),
        "top_plan": plans[0],
        "plans": plans,
        "city_churn": [{"city": c, "churned": int(n)} for c, n in city.items()],
        "payment_churn": [{"payment_mode": k, "churn_rate": float(v)} for k, v in payment.items()],
        "support_calls_churn": [{"calls": int(k), "churn_rate": float(v)} for k, v in calls.items()],
    }


# --------------------------------------------------------------------------
# Prediction
# --------------------------------------------------------------------------
def risk_level(prob: float) -> str:
    if prob >= 0.60:
        return "High"
    if prob >= 0.40:
        return "Medium"
    return "Low"


def _pretty(name: str) -> str:
    # 'num__Age' -> 'Age';  'cat__City_Pune' -> 'City: Pune'
    kind, _, rest = name.partition("__")
    if kind == "num":
        return LABELS.get(rest, rest)
    for col in ("Payment_Mode", "Gender", "City", "Plan"):
        if rest.startswith(col + "_"):
            return f"{col.replace('_', ' ')}: {rest[len(col) + 1:]}"
    return rest


def explain(model, row: pd.DataFrame, top_n: int = 3) -> list[dict]:
    """Top drivers for a logistic-regression pipeline: coefficient x scaled value."""
    clf = model.named_steps["classifier"]
    if not hasattr(clf, "coef_"):
        return []
    pre = model.named_steps["preprocessor"]
    x = pre.transform(row)
    x = x.toarray()[0] if hasattr(x, "toarray") else x[0]
    contrib = clf.coef_[0] * x  # positive -> pushes towards "Yes" (churn)
    names = pre.get_feature_names_out()
    order = sorted(range(len(contrib)), key=lambda i: abs(contrib[i]), reverse=True)
    out = []
    for i in order:
        if abs(contrib[i]) < 1e-9:
            continue
        out.append({
            "feature": _pretty(names[i]),
            "effect": "increases churn risk" if contrib[i] > 0 else "reduces churn risk",
            "impact": round(float(abs(contrib[i])), 3),
        })
        if len(out) == top_n:
            break
    return out


def predict(model, payload: dict) -> dict:
    row = pd.DataFrame([payload], columns=FEATURES)
    classes = list(model.classes_)
    prob = float(model.predict_proba(row)[0][classes.index("Yes")])
    return {
        "churn_prediction": "Yes" if prob >= 0.5 else "No",
        "churn_probability": round(prob * 100, 2),
        "retention_probability": round((1 - prob) * 100, 2),
        "risk_level": risk_level(prob),
        "drivers": explain(model, row),
    }


if __name__ == "__main__":
    import json
    df, model = load_data(), load_model()
    print(json.dumps(compute_stats(df), indent=1)[:900], "...\n")
    sample = {"Age": 30, "Gender": "Male", "City": "Pune", "Plan": "Basic", "Monthly_Bill": 999,
              "Tenure_Months": 6, "Complaints": 2, "Payment_Mode": "UPI",
              "Internet_Usage_GB": 120, "Customer_Support_Calls": 3}
    print(json.dumps(predict(model, sample), indent=1))
