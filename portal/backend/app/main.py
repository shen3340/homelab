from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel


DIST_DIR = Path(__file__).resolve().parents[1] / "dist"


class HealthResponse(BaseModel):
    status: str


app = FastAPI(
    title="My Homelab Portal API",
    version="0.1.0",
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


@app.get("/api/health", response_model=HealthResponse, tags=["health"])
async def health() -> HealthResponse:
    return HealthResponse(status="healthy")


if DIST_DIR.is_dir():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")


@app.get("/{catchall:path}", include_in_schema=False)
async def serve_frontend(catchall: str):
    # Never let the SPA fallback turn unknown API requests into HTML responses.
    if catchall == "api" or catchall.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")

    requested_file = (DIST_DIR / catchall).resolve()
    try:
        requested_file.relative_to(DIST_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=404, detail="Not Found") from None

    if requested_file.is_file():
        return FileResponse(requested_file)

    index_file = DIST_DIR / "index.html"
    if index_file.is_file():
        return FileResponse(index_file)

    raise HTTPException(status_code=503, detail="Frontend build is unavailable")
