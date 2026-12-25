from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    app_config_path: Path = Path(__file__).resolve().parents[3] / "config" / "services.json"
    tailscale_cidrs: str = "100.64.0.0/10,fd7a:115c:a1e0::/48"
    tailscale_trusted_proxy_cidrs: str = ""
    tailscale_client_ip_header: str = "x-forwarded-for"
    uptime_kuma_url: str = ""
    uptime_kuma_status_page: str = ""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
