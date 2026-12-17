from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "SIGED — Sistema Ejecutivo de Gestión de Desempeño"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"

    # En producción (Render + Neon Tech) se inyecta DATABASE_URL por variable de entorno.
    # En desarrollo local sin PostgreSQL usa SQLite automáticamente como respaldo.
    DATABASE_URL: str = "sqlite:///./siged_local.db"

    SECRET_KEY: str = "siged-dev-secret-key-change-in-production-9f8e7d6c5b4a"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 720

    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000"
    AUTO_SEED: bool = True

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        origins = [origin.strip().rstrip("/") for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        if self.FRONTEND_URL:
            fe = self.FRONTEND_URL.strip().rstrip("/")
            if fe and fe not in origins:
                origins.append(fe)
        return origins or ["*"]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
