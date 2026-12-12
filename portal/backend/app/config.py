import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    environment: str
    config_path: str


def get_settings() -> Settings:
    return Settings(
        environment=os.getenv("PORTAL_ENV", "development"),
        config_path=os.getenv("PORTAL_CONFIG_PATH", "config"),
    )


settings = get_settings()
