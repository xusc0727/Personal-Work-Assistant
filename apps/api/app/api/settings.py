from fastapi import APIRouter

from app.schemas.common import ok
from app.schemas.settings import AiSettingsUpdate
from app.services.settings import get_ai_settings, update_ai_settings

router = APIRouter(prefix="/api/settings", tags=["settings"])


@router.get("/ai")
def read_ai_settings():
    return ok(get_ai_settings().model_dump(by_alias=True))


@router.patch("/ai")
def patch_ai_settings(payload: AiSettingsUpdate):
    return ok(update_ai_settings(payload).model_dump(by_alias=True))
