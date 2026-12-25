from typing import Literal

from pydantic import BaseModel


class Service(BaseModel):
    id: str
    name: str
    description: str
    category: str
    access: Literal["public", "private"]
    logo_url: str | None
    url: str | None
    monitor_id: str | None


class SiteInfo(BaseModel):
    name: str
    tagline: str


class ServicesData(BaseModel):
    site: SiteInfo
    services: list[Service]


class ServicesResponse(BaseModel):
    data: ServicesData


class MonitorStatus(BaseModel):
    status: Literal["up", "down", "pending", "unknown"]
    response_time: float | None
    uptime_24h: float | None


class StatusData(BaseModel):
    available: bool
    monitors: dict[str, MonitorStatus]


class StatusResponse(BaseModel):
    data: StatusData


class HealthData(BaseModel):
    status: Literal["healthy"]


class HealthResponse(BaseModel):
    data: HealthData
