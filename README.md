# INDUSTRIAL AI — Machine Failure Prediction & Predictive Maintenance

An interactive web application built on **your own Jupyter notebook** (`notebook/mlproject_final(1).ipynb`).
React + TypeScript (frontend) talks to a FastAPI + scikit-learn backend. The backend serves the **exact models your notebook trains** — nothing is re-implemented or invented.

Built by Faizan ul Rasool, Rabiya Kashif and Azka Asif.

---

## How to run it (Windows) — 3 steps

1. Install **Python 3.10+** from <https://www.python.org/downloads/> (tick **"Add python.exe to PATH"**) and **Node.js LTS** from <https://nodejs.org/>.
2. Double-click **`start.bat`**.
3. Wait. Your browser opens at <http://127.0.0.1:5173>. Click **Enter Dashboard**.

The **first run takes a few minutes** (it installs packages and runs your notebook once). Later runs start in seconds.
To stop the app, close the two black server windows.

`start.bat` does this for you: checks Python/Node → creates `backend\.venv` → installs packages → **executes your notebook and exports the trained models** → installs frontend packages → starts the API (port 8000) and the website (port 5173) → opens the browser.

### Mac / Linux (manual)
```
cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
python notebook_runner.py            # runs the notebook, exports models
uvicorn main:app --port 8000         # terminal 1
cd ../frontend && npm install && npm run dev   # terminal 2  -> http://127.0.0.1:5173
```

## How the notebook is connected to the app

`backend/notebook_runner.py`
1. Makes a **copy** of the notebook (your original file is never changed) and appends an export cell (`backend/export_cell.py`).
2. Executes the copy with `nbclient` on `notebook/ai4i2020.csv` (if the CSV is missing the notebook downloads it from UCI, as it does today).
3. Saves into `backend/artifacts/`: `models.joblib` (all fitted models + scaler + PCA + K-Means), `metrics.json` (every table/metric/prediction), `dataset.csv`.
4. Skips all of this next time unless the notebook, dataset or scikit-learn version changed.

If a notebook cell fails, the runner stops, saves the cell number and error to `backend/artifacts/error.json`, and the website shows that error — it never falls back to fake data.

**Proof the models are real:** when the API starts it reloads every model, re-predicts the notebook's test rows and compares the result with the notebook's own confusion matrices / predictions. The sidebar shows "12 notebook models loaded & verified" only if all match. Run `python backend/selftest.py` for a full check.

## Pages
| Page | What it does |
|---|---|
| Landing | Animated intro, team credits |
| Executive Overview | Metric cards, interactive filters (type, failure, air temp, torque, tool wear), distributions, correlation heatmap, scatter, model comparison, feature importance, cluster profiles |
| Failure Prediction | Live `forest_model` prediction (or pick any other notebook classifier), estimated score gauge, risk band, input summary |
| Failure Type | Live `multi_model` prediction, class scores, class distribution, confusion matrix, report, macro F1 |
| Torque Estimation | Live `poly_model` prediction, actual-vs-predicted scatter, R²/RMSE/MAE |
| Model Lab | Sortable tables for all 7 classifiers + 4 regressors, CV mean ± std, train–test gap, radar, “which is best and why” |
| Classification | Pick a model: confusion matrix, report heatmap, ROC, precision–recall, comparisons, importance |
| Regression | Pick a model: actual vs predicted, residuals, histogram, error by torque range, polynomial relationship, Lasso/Ridge coefficients |
| PCA | Explained variance, 2-D scatter, loadings, PCA vs original performance |
| K-Means Clusters | Select a cluster, scatter with any axes, sizes, failure rates, profiles, centroids, elbow |
| Feature Explorer | Any two features: scatter, Pearson/Spearman, trend line, histograms, binned trend |
| Dataset Explorer | Search, filter, sort, paginate, column docs, missing values, **download filtered CSV** |

Every chart has PNG + CSV download, tooltips, legend toggling, zoom/pan buttons on scatter plots, and a **“What does this graph tell us?”** section with a **Key Insight** computed from the data.

## API
`GET /api/health` · `/api/overview` · `/api/model-metrics` · `/api/classification-results` · `/api/regression-results` · `/api/clusters` · `/api/pca` · `/api/dataset` · `/api/dataset/summary` · `/api/dataset/download` · `/api/relationship`
`POST /api/predict/failure` · `/api/predict/failure-type` · `/api/predict/torque`
Interactive docs: <http://127.0.0.1:8000/docs>

## Things you should know (read before your presentation)

* **7 failure classes, not 8.** Your notebook's target logic produces *No Failure, Unknown Failure, Tool Wear, Heat Dissipation, Power Failure, Overstrain, Multiple Failures*. "Random Failure" never occurs, because in this dataset every RNF-flagged row has `Machine failure = 0`. The app preserves your logic and says so on the Failure Type page.
* **Best models** are chosen exactly as your notebook does (cross-validation): Random Forest (CV F1 0.695, test F1 0.712) and Polynomial Regression (CV R² 0.845, test R² 0.833). The notebook has no stored outputs, so these come from running it.
* **Derived charts.** The notebook does not compute ROC/PR curves, residuals, error-by-range, the full 7-component PCA variance, correlation, or centroids in original units. The app computes these *from your fitted models and your saved test split* and labels them **"Derived from notebook models"**. No model was retrained or changed.
* **Score ≠ probability.** Random Forest / Logistic scores come from class-weighted models and are labelled "estimated model score, not calibrated". The green/amber/red bands (20% / 50%) are presentation guides added by the app.
* **Display samples.** Scatter plots for clusters/PCA show all failures plus 1,500 random normal records (disclosed on the chart) so the browser stays fast. Statistics are always computed on all records.
* The data are **synthetic** (UCI AI4I 2020); results do not prove real-factory performance.

## Folder structure
```
industrial-ai/
├── frontend/   React + TypeScript + Vite + Tailwind + Recharts (src/pages, components, charts, services, hooks)
├── backend/    main.py (API) · model_service.py · notebook_runner.py · export_cell.py · schemas.py · selftest.py · artifacts/
├── notebook/   mlproject_final(1).ipynb (original, untouched) + ai4i2020.csv
├── docs/screenshots/
├── start.bat · README.md · .gitignore
```

## Troubleshooting
* **"Backend unreachable" in the sidebar** – the backend window closed or crashed; run `start.bat` again.
* **Notebook error shown on a page** – open `backend\artifacts\error.json` for the failing cell number and message.
* **Changed the notebook?** Just run `start.bat` again — it re-runs the notebook and re-exports automatically. Force it with `python backend\notebook_runner.py --force`.
* **Port already in use** – close old server windows (ports 8000 and 5173).
