"""
Animasyon şemaları: istemciye giden kısa bilgi (`AnimationRef`) ve panelin gördüğü ayrıntı.
"""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

AnimationFormat = Literal["lottie", "svga", "webp"]
AnimationDisplay = Literal["fullscreen", "banner"]


class AnimationRef(BaseModel):
    """Hediye / giriş efektiyle birlikte istemciye giden bilgi: neyi, nasıl, ne kadar oynatacak."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    format: AnimationFormat
    url: str
    sound_url: str | None
    display: AnimationDisplay
    duration_ms: int


class AnimationAdminOut(AnimationRef):
    name: str
    width: int
    height: int
    size_bytes: int
    is_active: bool
    created_at: datetime
    updated_at: datetime
    # Kaç hediye / giriş efekti bu animasyonu kullanıyor (silmeden önce panel uyarır)
    used_by_gifts: int = 0
    used_by_items: int = 0


class AnimationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=60)
    display: AnimationDisplay | None = None
    is_active: bool | None = None
