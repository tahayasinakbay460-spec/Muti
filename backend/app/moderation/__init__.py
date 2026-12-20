"""
Fotoğraf denetimi (çıplaklık / erotik içerik). Hangi sağlayıcının çalışacağını .env
`IMAGE_MODERATION` söyler; services/media_service.py yalnızca buradaki `image_moderator`ı tanır.

Yeni sağlayıcı (ör. ücretli bir bulut hizmeti) = base.ImageModerator'dan yeni bir sınıf + aşağıya bir satır.
"""
from app.core.config import settings
from app.moderation.base import ImageModerator, UnreadableImageError
from app.moderation.local import LocalImageModerator

__all__ = ["ImageModerator", "UnreadableImageError", "image_moderator"]

image_moderator: ImageModerator | None = LocalImageModerator() if settings.image_moderation == "local" else None
