"""Runs a COPY of the notebook, appends the export cell, saves artifacts.
Usage:  python notebook_runner.py [--force]
The original notebook is never modified."""
import hashlib, json, os, shutil, sys, tempfile, traceback
from pathlib import Path

# Make console output safe on Windows (notebook model names contain non-ASCII characters)
for _s in (sys.stdout, sys.stderr):
    try: _s.reconfigure(encoding="utf-8", errors="replace")
    except Exception: pass

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
NOTEBOOK = ROOT / "notebook" / "mlproject_final(1).ipynb"
DATASET = ROOT / "notebook" / "ai4i2020.csv"
ARTIFACTS = BASE / "artifacts"
EXPORT_CELL = BASE / "export_cell.py"
MANIFEST = ARTIFACTS / "manifest.json"
ERROR = ARTIFACTS / "error.json"
NEEDED = ["models.joblib", "metrics.json", "dataset.csv"]


def fingerprint() -> str:
    h = hashlib.sha256()
    for p in (NOTEBOOK, DATASET, EXPORT_CELL):
        h.update(p.read_bytes() if p.exists() else b"missing")
    import sklearn
    h.update(sklearn.__version__.encode())
    return h.hexdigest()


def artifacts_current() -> bool:
    if not all((ARTIFACTS / n).exists() for n in NEEDED) or not MANIFEST.exists():
        return False
    try:
        return json.loads(MANIFEST.read_text(encoding="utf-8"))["fingerprint"] == fingerprint()
    except Exception:
        return False


def run(force: bool = False) -> bool:
    import nbformat
    from nbclient import NotebookClient
    from nbclient.exceptions import CellExecutionError

    if not force and artifacts_current():
        print("Artifacts are up to date - skipping notebook execution.")
        return True
    ARTIFACTS.mkdir(exist_ok=True)
    ERROR.unlink(missing_ok=True)
    if not NOTEBOOK.exists():
        return _fail(-1, "NotebookNotFound", f"Notebook file not found in the notebook/ folder.", "")
    if not DATASET.exists():
        print("ai4i2020.csv not in notebook/ - the notebook will try to download it from UCI.")

    if sys.platform == "win32":
        import asyncio
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    try:  # make sure a "python3" kernel that points at THIS environment exists
        from jupyter_client.kernelspec import KernelSpecManager, NoSuchKernel
        try:
            KernelSpecManager().get_kernel_spec("python3")
        except NoSuchKernel:
            from ipykernel.kernelspec import install
            install(user=True, kernel_name="python3")
    except Exception as e:
        print("Kernel check skipped:", e)

    nb = nbformat.read(NOTEBOOK, as_version=4)           # original is only read
    nb.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
    nb.cells.append(nbformat.v4.new_code_cell(EXPORT_CELL.read_text(encoding="utf-8")))
    export_index = len(nb.cells) - 1

    work = Path(tempfile.mkdtemp(prefix="industrial_ai_nb_"))
    if DATASET.exists():
        shutil.copy(DATASET, work / "ai4i2020.csv")
    os.environ["EXPORT_DIR"] = str(ARTIFACTS)
    os.environ["MPLBACKEND"] = "agg"
    client = NotebookClient(nb, timeout=900, kernel_name="python3", resources={"metadata": {"path": str(work)}})
    try:
        with client.setup_kernel():
            for i, cell in enumerate(nb.cells):
                if cell.cell_type != "code":
                    continue
                label = "export cell" if i == export_index else f"cell #{i}"
                print(f"  running {label} ...", flush=True)
                try:
                    client.execute_cell(cell, i)
                except CellExecutionError as e:
                    return _fail(i, e.ename, e.evalue, str(cell.source)[:300])
    except Exception as e:  # kernel problems etc.
        return _fail(-1, type(e).__name__, str(e)[:500], "")
    finally:
        shutil.rmtree(work, ignore_errors=True)

    MANIFEST.write_text(json.dumps({"fingerprint": fingerprint()}), encoding="utf-8")
    print("Notebook executed and artifacts exported.")
    return True


def _fail(idx, ename, evalue, src):
    info = {"cell_index": idx, "error": ename, "message": evalue, "cell_source_preview": src}
    ARTIFACTS.mkdir(exist_ok=True)
    ERROR.write_text(json.dumps(info, indent=2), encoding="utf-8")
    print(f"NOTEBOOK EXECUTION FAILED at cell {idx}: {ename}: {evalue}")
    return False


if __name__ == "__main__":
    sys.exit(0 if run(force="--force" in sys.argv) else 1)
