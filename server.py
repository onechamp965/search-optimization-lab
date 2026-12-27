from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from api.content_analysis import app as analysis
from api.evidence_lab import app as evidence

root = Path(__file__).resolve().parent
app = FastAPI()
app.mount("/api/content_analysis", analysis)
app.mount("/api/evidence_lab", evidence)
app.mount("/apps", StaticFiles(directory=root / "apps", html=True))

@app.get("/")
def home():
    return RedirectResponse("/apps/search-experiments/index.html")
