"""TelecomIQ backend (FastAPI).

Run from the project root:
    pip install -r backend/requirements.txt
    uvicorn backend.main:app --reload
Then open http://127.0.0.1:8000  (dashboard)  or  http://127.0.0.1:8000/docs  (API docs)
"""
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import ml

state: dict = {}


@asynccontextmanager
async def lifespan(app: FastAPI):
    df = ml.load_data()
    state["model"] = ml.load_model()
    state["options"] = ml.category_options(df)
    state["stats"] = ml.compute_stats(df)  # dataset is static, compute once
    yield
    state.clear()


app = FastAPI(title="TelecomIQ API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # development convenience; restrict when deploying
    allow_methods=["*"],
    allow_headers=["*"],
)


class CustomerIn(BaseModel):
    Age: int = Field(..., ge=18, le=100)
    Gender: Literal["Male", "Female"]
    City: Literal["Aurangabad", "Kolhapur", "Mumbai", "Nagpur", "Nashik", "Pune", "Satara", "Thane"]
    Plan: Literal["Basic", "Standard", "Premium"]
    Monthly_Bill: float = Field(..., ge=0, le=100000)
    Tenure_Months: int = Field(..., ge=0, le=600)
    Complaints: int = Field(..., ge=0, le=100)
    Payment_Mode: Literal["Cash", "Credit Card", "Debit Card", "Net Banking", "UPI"]
    Internet_Usage_GB: float = Field(..., ge=0, le=100000)
    Customer_Support_Calls: int = Field(..., ge=0, le=100)

    model_config = {
        "json_schema_extra": {
            "example": {
                "Age": 30, "Gender": "Male", "City": "Pune", "Plan": "Basic",
                "Monthly_Bill": 999, "Tenure_Months": 6, "Complaints": 2,
                "Payment_Mode": "UPI", "Internet_Usage_GB": 120, "Customer_Support_Calls": 3,
            }
        }
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "model_loaded": "model" in state}


@app.get("/api/options")
def options():
    """Allowed values for the dropdowns (taken from the training data)."""
    return state["options"]


@app.get("/api/stats")
def stats():
    """Overview metrics, plan table and chart data, computed from the real CSV."""
    return state["stats"]


@app.post("/api/predict")
def predict(customer: CustomerIn):
    try:
        return ml.predict(state["model"], customer.model_dump())
    except Exception as exc:  # e.g. model/sklearn mismatch
        raise HTTPException(status_code=500, detail=f"Prediction failed: {exc}")


# Serve the dashboard from the same server (must be mounted last)
app.mount("/", StaticFiles(directory=ml.BASE_DIR / "frontend", html=True), name="frontend")
