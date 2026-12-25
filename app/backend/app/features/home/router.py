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

    if not isinstance(payload, dict) or not isinstance(payload.get("services"), list):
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
            "category": service.get("category", "Other"),
            "icon": service.get("icon", "server"),
            "url": service.get("url") or None,
            "docs_url": service.get("docs_url") or None,
            "monitor_id": str(service["monitor_id"]) if service.get("monitor_id") else None,
        }
        for service in catalog["services"]
        if isinstance(service, dict) and service.get("visible", True) is True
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
