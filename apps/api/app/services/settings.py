from pathlib import Path

from app.core.config import get_settings
from app.schemas.settings import AiSettingsOut, AiSettingsUpdate

ENV_FILE = Path(".env")


def _mask_key(value: str | None) -> str | None:
    if not value:
        return None
    if len(value) <= 8:
        return "****"
    return f"{value[:4]}...{value[-4:]}"


def get_ai_settings() -> AiSettingsOut:
    settings = get_settings()
    return AiSettingsOut(
        configured=bool(settings.openai_api_key),
        apiKeyMasked=_mask_key(settings.openai_api_key),
        baseUrl=settings.openai_base_url,
        model=settings.openai_model,
        mode="openai-compatible" if settings.openai_api_key else "local-fallback",
    )


def _read_env() -> dict[str, str]:
    values: dict[str, str] = {}
    if not ENV_FILE.exists():
        return values
    for line in ENV_FILE.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.lstrip().startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value
    return values


def _write_env(values: dict[str, str]) -> None:
    ordered_keys = [
        "APP_NAME",
        "APP_ENV",
        "DATABASE_URL",
        "CORS_ORIGINS",
        "OPENAI_API_KEY",
        "OPENAI_BASE_URL",
        "OPENAI_MODEL",
    ]
    lines: list[str] = []
    for key in ordered_keys:
        if key in values:
            lines.append(f"{key}={values[key]}")
    for key in sorted(set(values) - set(ordered_keys)):
        lines.append(f"{key}={values[key]}")
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def update_ai_settings(payload: AiSettingsUpdate) -> AiSettingsOut:
    current_settings = get_settings()
    values = _read_env()
    values.setdefault("APP_NAME", current_settings.app_name)
    values.setdefault("APP_ENV", current_settings.app_env)
    values.setdefault("DATABASE_URL", current_settings.database_url)
    values.setdefault("CORS_ORIGINS", current_settings.cors_origins)
    values.setdefault("OPENAI_API_KEY", current_settings.openai_api_key or "")
    values.setdefault("OPENAI_BASE_URL", current_settings.openai_base_url or "")
    values.setdefault("OPENAI_MODEL", current_settings.openai_model)

    if payload.api_key is not None:
        values["OPENAI_API_KEY"] = payload.api_key.strip()
    if payload.base_url is not None:
        values["OPENAI_BASE_URL"] = payload.base_url.strip()
    if payload.model is not None and payload.model.strip():
        values["OPENAI_MODEL"] = payload.model.strip()

    _write_env(values)
    get_settings.cache_clear()
    return get_ai_settings()
