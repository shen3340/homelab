import asyncio
from time import monotonic
from typing import Any

import httpx

from app.core.config import settings

CACHE_TTL_SECONDS = 30
_cache: tuple[float, dict[str, dict[str, Any]]] | None = None
_cache_lock = asyncio.Lock()


async def get_public_statuses() -> dict[str, dict[str, Any]]:
    global _cache
    base_url = settings.uptime_kuma_url.rstrip("/")
    page = settings.uptime_kuma_status_page.strip()
    if not base_url or not page:
        return {}

    now = monotonic()
    if _cache is not None and now - _cache[0] < CACHE_TTL_SECONDS:
        return _cache[1]

    async with _cache_lock:
        now = monotonic()
        if _cache is not None and now - _cache[0] < CACHE_TTL_SECONDS:
            return _cache[1]

        timeout = httpx.Timeout(5.0, connect=3.0)
        async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
            page_response = await client.get(f"{base_url}/api/status-page/{page}")
            page_response.raise_for_status()
            page_data = page_response.json()
            heartbeat_response = await client.get(f"{base_url}/api/status-page/heartbeat/{page}")
            heartbeat_response.raise_for_status()
            heartbeat_data = heartbeat_response.json()

        monitor_ids = {}
        for group in page_data.get("publicGroupList", []):
            for monitor in group.get("monitorList", []):
                monitor_id = str(monitor.get("id", ""))
                if monitor_id:
                    monitor_ids[monitor_id] = monitor.get("name")

        heartbeat_list = heartbeat_data.get("heartbeatList", {})
        uptime_list = heartbeat_data.get("uptimeList", {})
        result: dict[str, dict[str, Any]] = {}
        for monitor_id in monitor_ids:
            heartbeats = heartbeat_list.get(monitor_id, [])
            latest = heartbeats[-1] if heartbeats else {}
            uptime_values = uptime_list.get(monitor_id, {})
            uptime = uptime_values.get("24", uptime_values.get("720"))
            result[monitor_id] = {
                "status": {1: "up", 0: "down", 2: "pending"}.get(latest.get("status"), "unknown"),
                "response_time": latest.get("ping"),
                "uptime_24h": round(uptime * 100, 2) if isinstance(uptime, (int, float)) else None,
            }

        _cache = (monotonic(), result)
        return result
