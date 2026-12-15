"""Quick end-to-end check of the backend. Run:  python selftest.py
Exercises every endpoint, the three prediction workflows, validation and the model-verification flags."""
import sys
from fastapi.testclient import TestClient
from main import app

c = TestClient(app)
fails = []
def check(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + (f"  [{extra}]" if extra else ""))
    if not cond: fails.append(name)

h = c.get("/api/health").json()
check("health: artifacts ready", h["artifacts_ready"])
check("health: all 12 notebook models verified against notebook results", h.get("all_verified") and h.get("n_models_loaded") == 12, str(h.get("n_models_loaded")))

row = {"machine_type": "L", "air_temperature": 298.1, "process_temperature": 308.6, "rotational_speed": 1551, "torque": 42.8, "tool_wear": 0}
hot = {"machine_type": "H", "air_temperature": 300, "process_temperature": 309, "rotational_speed": 1300, "torque": 65, "tool_wear": 220}
r = c.post("/api/predict/failure", json=row); check("predict/failure (Random Forest)", r.status_code == 200 and r.json()["model"] == "Random Forest" and r.json()["label"] in ("Failure", "No Failure"))
r = c.post("/api/predict/failure", json=hot).json(); check("predict/failure hot input -> Failure with score", r["label"] == "Failure" and r["score"] is not None, str(r["score"]))
for m in c.get("/api/classification-results").json()["models"]:
    r = c.post("/api/predict/failure", json={**row, "model": m}); check(f"predict/failure model={m}", r.status_code == 200)
check("predict/failure unknown model -> 422", c.post("/api/predict/failure", json={**row, "model": "Nope"}).status_code == 422)
r = c.post("/api/predict/failure-type", json=hot).json(); check("predict/failure-type", r["prediction"] in [s["class"] for s in r["scores"]] and abs(sum(s["score"] for s in r["scores"]) - 1) < 1e-6, r["prediction"])
r = c.post("/api/predict/torque", json={k: row[k] for k in ("air_temperature", "process_temperature", "rotational_speed", "tool_wear")}).json(); check("predict/torque", 0 < r["predicted_torque"] < 100, f"{r['predicted_torque']:.2f}")
bad = [({**row, "torque": -5}, "negative torque"), ({**row, "machine_type": "X"}, "bad type"), ({**row, "air_temperature": "abc"}, "text number"), ({"machine_type": "L"}, "missing fields"), ({**row, "rotational_speed": 0}, "zero rpm"), ({**row, "extra": 1}, "unknown field")]
for body, name in bad: check(f"validation rejects {name}", c.post("/api/predict/failure", json=body).status_code == 422)
check("torque endpoint rejects torque input field", c.post("/api/predict/torque", json={**row}).status_code == 422)
for ep in ["model-metrics", "classification-results", "regression-results", "clusters", "pca", "dataset/summary", "overview", "dataset"]:
    check(f"GET /api/{ep}", c.get(f"/api/{ep}").status_code == 200)
o = c.get("/api/overview").json()["filtered"]; check("overview totals (10,000 / 339)", o["total"] == 10000 and o["failures"] == 339, str(o))
o2 = c.get("/api/overview?types=H&failure=1").json()["filtered"]; check("overview filters change counts", 0 < o2["total"] < 339, str(o2["total"]))
for qs in ["failure=1", "failure=0", "types=L", "types=M,H&failure=1", "air_min=304&air_max=305&failure=1"]:
    rr = c.get("/api/overview?" + qs); check(f"overview valid JSON for filter {qs}", rr.status_code == 200, str(rr.status_code))
check("overview empty filter result handled", c.get("/api/overview?torque_min=76&torque_max=70").json()["filtered"]["total"] == 0)
check("dataset search + pagination", c.get("/api/dataset?search=L47&page=2&page_size=5").json()["rows"].__len__() == 5)
check("dataset CSV download", c.get("/api/dataset/download?failure=1").text.count("\n") == 340)
rel = c.get("/api/relationship", params={"x": "Rotational speed [rpm]", "y": "Torque [Nm]"}).json(); check("relationship stats", rel["pearson"] < -0.8, f"r={rel['pearson']:.3f}")
check("relationship rejects unknown feature", c.get("/api/relationship", params={"x": "foo", "y": "Torque [Nm]"}).status_code == 422)
m = c.get("/api/model-metrics").json(); check("best classifier comes from notebook rule", m["classification"]["best"]["model"] == max(m["classification"]["evaluation"], key=lambda e: e["cv_f1_mean"])["model"], m["classification"]["best"]["model"])
check("no internal paths leaked in health", "/home" not in str(h) and "\\Users" not in str(h))
print("\nALL CHECKS PASSED" if not fails else f"\n{len(fails)} FAILED: {fails}")
sys.exit(1 if fails else 0)
