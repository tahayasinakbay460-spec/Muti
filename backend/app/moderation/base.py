"""Fotoğraf denetimi sözleşmesi: her sağlayıcı aynı tek soruyu cevaplar."""
from abc import ABC, abstractmethod


class UnreadableImageError(Exception):
    """Dosya fotoğraf olarak açılamadı (bozuk, ya da açılınca aşırı büyüyor)."""


class ImageModerator(ABC):
    @abstractmethod
    async def score(self, data: bytes) -> float:
        """Fotoğrafın uygunsuz (çıplak/erotik) olma olasılığı, 0 ile 1 arası."""

    async def warm_up(self) -> None:
        """Sunucu açılırken bir kez çağrılır: model bozuksa ilk kullanıcıda değil açılışta fark edilsin."""
