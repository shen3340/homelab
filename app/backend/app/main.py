from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.middleware.errors import http_error_handler, unhandled_error_handler, validation_error_handler
from app.core.middleware.tailscale import TailscaleAccessMiddleware
from app.features.home.router import router as home_router
from app.features.home.schemas import HealthResponse, StatusResponse
from app.features.home.status import get_public_statuses
from app.features.private.router import router as private_router

DIST_DIR = Path(__file__).resolve().parents[1] / "dist"
docs_enabled = settings.app_env.lower() == "development"

app = FastAPI(
    title="shen3340.com",
    version="0.1.0",
    docs_url="/api/docs" if docs_enabled else None,
    redoc_url="/api/redoc" if docs_enabled else None,
    openapi_url="/api/openapi.json" if docs_enabled else None,
)
app.add_middleware(TailscaleAccessMiddleware)
app.add_exception_handler(HTTPException, http_error_handler)
app.add_exception_handler(RequestValidationError, validation_error_handler)
app.add_exception_handler(Exception, unhandled_error_handler)
app.include_router(home_router)
app.include_router(private_router)


@app.get("/api/health", tags=["health"], response_model=HealthResponse)
def health() -> dict[str, dict[str, str]]:
    return {"data": {"status": "healthy"}}


@app.get("/api/status", tags=["public"], response_model=StatusResponse)
async def public_status() -> dict[str, dict]:
    if not settings.uptime_kuma_url.strip() or not settings.uptime_kuma_status_page.strip():
        return {"data": {"available": False, "monitors": {}}}
    try:
        return {"data": {"available": True, "monitors": await get_public_statuses()}}
    except Exception:
        return {"data": {"available": False, "monitors": {}}}


if (DIST_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")


@app.get("/{catchall:path}", include_in_schema=False)
def serve_frontend(catchall: str):
    if catchall == "api" or catchall.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")
    target = (DIST_DIR / catchall).resolve()
    try:
        target.relative_to(DIST_DIR.resolve())
    except ValueError:
        raise HTTPException(status_code=404, detail="Not Found") from None
    if target.is_file():
        return FileResponse(target)
    index = DIST_DIR / "index.html"
    if index.is_file():
        return FileResponse(index)
    raise HTTPException(status_code=503, detail="Frontend build is unavailable")
