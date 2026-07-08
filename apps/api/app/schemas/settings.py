from pydantic import BaseModel, Field


class AiSettingsOut(BaseModel):
    configured: bool
    api_key_masked: str | None = Field(alias="apiKeyMasked")
    base_url: str | None = Field(alias="baseUrl")
    model: str
    mode: str

    model_config = {"populate_by_name": True}


class AiSettingsUpdate(BaseModel):
    api_key: str | None = Field(default=None, alias="apiKey")
    base_url: str | None = Field(default=None, alias="baseUrl")
    model: str | None = None

    model_config = {"populate_by_name": True}
