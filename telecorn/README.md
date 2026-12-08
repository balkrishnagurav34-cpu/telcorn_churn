# TelecomIQ – Customer Churn Dashboard

```
telecorn/
├── backend/    FastAPI app (main.py) + model/stats logic (ml.py)
├── dataset/    telecom_customer_churn.csv
├── frontend/   index.html, script.js, scene3d.js, fx.js, theme.js + CSS
└── Python/     telecom_analysis.ipynb, churn_prediction_model.pkl
```

## Run
Python 3.10+ recommended. Use a virtual environment (`python -m venv .venv`).

```bash
cd telecorn
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload
```
Open http://127.0.0.1:8000 for the dashboard, http://127.0.0.1:8000/docs for interactive API docs.

## API
| Method | Path           | What it does |
|--------|----------------|--------------|
| GET    | /api/health    | Server + model status |
| GET    | /api/options   | Allowed values for Gender / City / Plan / Payment_Mode |
| GET    | /api/stats     | Totals, churn %, plan retention table, churn by city / payment / support calls |
| POST   | /api/predict   | Churn probability, risk level and top 3 factors for one customer |

Example:
```bash
curl -X POST http://127.0.0.1:8000/api/predict -H "Content-Type: application/json" -d '{
  "Age":30,"Gender":"Male","City":"Pune","Plan":"Basic","Monthly_Bill":999,
  "Tenure_Months":6,"Complaints":2,"Payment_Mode":"UPI",
  "Internet_Usage_GB":120,"Customer_Support_Calls":3}'
```
