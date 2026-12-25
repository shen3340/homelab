import json
from typing import Any

from fastapi import APIRouter, HTTPException

from app.core.config import settings
from app.features.home.schemas import ServicesResponse

router = APIRouter(prefix="/api", tags=["public"])


def load_catalog() -> dict[str, Any]:
    try:
        with settings.app_config_path.open(encoding="utf-8") as file:
            payload = json.load(file)
    except FileNotFoundError:
        raise HTTPException(status_code=503, detail="Service catalog is unavailable") from None
    except json.JSONDecodeError:
        raise HTTPException(status_code=500, detail="Service catalog is invalid") from None

    services = payload.get("services") if isinstance(payload, dict) else None
    if not isinstance(services, dict) or any(
        not isinstance(services.get(access), dict) for access in ("public", "private")
    ):
        raise HTTPException(status_code=500, detail="Service catalog is invalid")
    return payload


@router.get("/services", response_model=ServicesResponse)
def get_services() -> dict[str, Any]:
    catalog = load_catalog()
    site = catalog.get("site", {})
    services = [
        {
            "id": service["id"],
            "name": service["name"],
            "description": service.get("description", ""),
            "category": category,
            "access": access,
            "logo_url": service.get("logo_url") or None,
            "url": service.get("url") or None,
            "monitor_id": str(service["monitor_id"]) if service.get("monitor_id") else None,
        }
        for access in ("public", "private")
        for category, entries in catalog["services"][access].items()
        if isinstance(entries, list)
        for service in entries
        if isinstance(service, dict)
    ]
    return {
        "data": {
            "site": {
                "name": site.get("name", "shen3340.com"),
                "tagline": site.get("tagline", "Personal projects and homelab"),
            },
            "services": services,
        }
    }
