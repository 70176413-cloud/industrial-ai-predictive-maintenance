from typing import Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response

from model_service import Filters, NotReady, service
from schemas import FailureInput, TorqueInput

app = FastAPI(title="Industrial AI API", version="1.0.0")


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://industrial-ai-predictive-maintenanc.vercel.app",
        "https://industrial-ai-predictive-maintenanc-five.vercel.app",
    ],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(NotReady)
async def _not_ready(_: Request, exc: NotReady):
    return JSONResponse(status_code=503, content={"detail": str(exc), "notebook_error": service.error})


@app.exception_handler(ValueError)
async def _value_error(_: Request, exc: ValueError):
    return JSONResponse(status_code=422, content={"detail": str(exc)})


def filters(types: Optional[str] = None, failure: Optional[str] = None,
            air_min: Optional[float] = None, air_max: Optional[float] = None,
            process_min: Optional[float] = None, process_max: Optional[float] = None,
            rpm_min: Optional[float] = None, rpm_max: Optional[float] = None,
            torque_min: Optional[float] = None, torque_max: Optional[float] = None,
            wear_min: Optional[float] = None, wear_max: Optional[float] = None) -> Filters:
    return Filters(types, failure, air_min=air_min, air_max=air_max, process_min=process_min, process_max=process_max,
                   rpm_min=rpm_min, rpm_max=rpm_max, torque_min=torque_min, torque_max=torque_max,
                   wear_min=wear_min, wear_max=wear_max)


@app.get("/api/health")
def health(): return service.health()

@app.get("/api/overview")
def overview(f: Filters = Depends(filters)): return service.overview(f)

@app.get("/api/model-metrics")
def model_metrics(): return service.model_metrics()

@app.get("/api/classification-results")
def classification_results(): return service.classification_results()

@app.get("/api/regression-results")
def regression_results(): return service.regression_results()

@app.get("/api/clusters")
def clusters(): return service.clusters()

@app.get("/api/pca")
def pca(): return service.pca()

@app.get("/api/dataset")
def dataset(f: Filters = Depends(filters), search: Optional[str] = None, page: int = Query(1, ge=1),
            page_size: int = Query(25, ge=1, le=200), sort_by: Optional[str] = None, sort_dir: str = "asc"):
    return service.dataset(f, search, page, page_size, sort_by, sort_dir)

@app.get("/api/dataset/summary")
def dataset_summary(): return service.dataset_summary()

@app.get("/api/dataset/download")
def dataset_download(f: Filters = Depends(filters), search: Optional[str] = None):
    return Response(service.dataset_csv(f, search), media_type="text/csv",
                    headers={"Content-Disposition": "attachment; filename=filtered_dataset.csv"})

@app.get("/api/relationship")
def relationship(x: str, y: str, f: Filters = Depends(filters)): return service.relationship(x, y, f)

@app.post("/api/predict/failure")
def predict_failure(inp: FailureInput): return service.predict_failure(inp)

@app.post("/api/predict/failure-type")
def predict_failure_type(inp: FailureInput): return service.predict_failure_type(inp)

@app.post("/api/predict/torque")
def predict_torque(inp: TorqueInput): return service.predict_torque(inp)
