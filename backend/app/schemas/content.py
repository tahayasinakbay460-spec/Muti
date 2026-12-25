"""Uygulama geneli içerik şemaları."""
from pydantic import BaseModel

from app.schemas.settings import AppearanceSettings


class DemoLogin(BaseModel):
    username: str
    password: str


class AppInfo(BaseModel):
    # Doluysa giriş ekranı "Demo hesabı: ..." ipucunu gösterir (yalnızca demo/vitrin yayınında).
    demo_login: DemoLogin | None = None
    # Müşteri hizmetleri hesabı (ajans olmak isteyenler buraya yazar). Yoksa tuş gizlenir.
    support_user_id: int | None = None
    appearance: AppearanceSettings = AppearanceSettings()
