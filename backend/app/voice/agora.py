"""
Agora ses sağlayıcısı (ücretli bulut hizmeti, SFU).

Agora, sesi dünya genelindeki kendi sunucuları üzerinden dağıtır: konuşmacı sesini bir kez
gönderir, Agora odadaki herkese ulaştırır. Mesh'in iki sorununu birden çözer:
  - Kalabalık oda: konuşmacının interneti dinleyici sayısından etkilenmez.
  - Sıkı ağlar (şirket, bazı mobil operatörler): Agora'nın kendi aktarıcıları vardır,
    ayrıca TURN sunucusu kurmamız gerekmez.
Ücreti dakika başınadır (ayda 10.000 dakika ücretsiz); fiyat için Agora'nın sitesine bakılır.

NASIL ÇALIŞIR?
  1. join_info: kişiye bizim imzaladığımız bir token veririz (AccessToken2, "007" ile başlar).
     Token'da "hangi kanal (oda), hangi kullanıcı, konuşabilir mi" yazar; Agora buna uyar.
     İmza App Certificate ile atılır. Certificate yalnızca sunucuda durur, tarayıcıya gitmez.
  2. Koltuğa oturan kişi konuşma izinli yeni bir token ister (bkz. js/voice/agora.js).
     Koltuktan inen kişinin elindeki token süresi dolana kadar geçerli kalır. Bu yüzden
     mesh'teki gibi dinleyiciler de koltukta olmayanın sesini kendi taraflarında çalmaz.
  3. Atılan kişi ve kapatılan oda Agora'nın REST API'siyle sesten de çıkarılır. Bunun için
     Agora konsolundaki "Customer ID / Customer Secret" gerekir; girilmemişse bu adım atlanır
     (kişi odadan yine atılır, yalnızca ses bağlantısı token süresi dolana kadar açık kalabilir).

Token biçimi Agora'nın resmî kodundan (github.com/AgoraIO/Tools, DynamicKey/python3)
sadeleştirilerek yazıldı: yalnızca ses (RTC) için gereken kısım.
"""
import base64
import hmac
import logging
import secrets
import struct
import time
import zlib
from hashlib import sha256

import httpx

from app.core.config import settings
from app.voice.base import VoiceJoinInfo, VoiceProvider

logger = logging.getLogger(__name__)

TOKEN_TTL_SECONDS = 60 * 60          # bitmeden önce istemci kendisi yeniler
API_URL = "https://api.agora.io/dev/v1/kicking-rule"
API_TIMEOUT_SECONDS = 5
KICK_MINUTES = 60                    # atılan kişi elindeki token ile bu süre sese giremez

# Token içindeki sabit numaralar (Agora'nın belirlediği değerler)
_SERVICE_RTC = 1
_PRIVILEGE_JOIN = 1
_PRIVILEGE_PUBLISH_AUDIO = 2
_PRIVILEGE_PUBLISH_VIDEO = 3


def agora_channel_name(room_id: int) -> str:
    return f"room-{room_id}"


def agora_live_channel_name(room_id: int) -> str:
    """Kameralı yayının görüntü kanalı (ses kanalı room-<id> ile karışmasın)."""
    return f"live-{room_id}"


def agora_call_channel_name(call_id: int) -> str:
    return f"call-{call_id}"


# Agora token'ı ikili (binary) bir paket: sayılar küçük uçlu (little-endian), metinler
# önce 2 baytlık uzunluk sonra içerik olarak yazılır.
def _uint16(value: int) -> bytes:
    return struct.pack("<H", value)


def _uint32(value: int) -> bytes:
    return struct.pack("<I", value)


def _string(value: bytes) -> bytes:
    return _uint16(len(value)) + value


def build_rtc_token(
    app_id: str, app_certificate: str, channel: str, uid: int, can_publish: bool,
    ttl: int = TOKEN_TTL_SECONDS, issued_at: int | None = None, salt: int | None = None,
    can_publish_video: bool = False,
) -> str:
    """
    Agora AccessToken2 üretir. `issued_at` ve `salt` yalnızca testte sabitlenir.
    Süreler "üretildiği andan itibaren kaç saniye" olarak yazılır.
    """
    issued_at = issued_at or int(time.time())
    salt = salt or secrets.randbelow(99_999_999) + 1    # her token'da farklı rastgele sayı

    privileges = {_PRIVILEGE_JOIN: ttl}
    if can_publish:
        privileges[_PRIVILEGE_PUBLISH_AUDIO] = ttl
    if can_publish_video:
        # Görüntülü arama ve kameralı yayın: kamera yayını izni (sesli oda kanalında hiç verilmez).
        privileges[_PRIVILEGE_PUBLISH_VIDEO] = ttl
    # Not: kameralı yayında yalnızca yayıncıya verilir; izleyicinin token'ı ile görüntü gönderilemez.
    service = _uint16(_SERVICE_RTC) + _uint16(len(privileges))
    for key in sorted(privileges):
        service += _uint16(key) + _uint32(privileges[key])
    service += _string(channel.encode()) + _string(str(uid).encode())

    signing_info = (
        _string(app_id.encode()) + _uint32(issued_at) + _uint32(ttl) + _uint32(salt)
        + _uint16(1) + service       # 1 = içinde tek hizmet (RTC) var
    )
    # İmza anahtarı: certificate, üretim zamanı ve tuz ile iki kez HMAC'lenir
    key = hmac.new(_uint32(issued_at), app_certificate.encode(), sha256).digest()
    key = hmac.new(_uint32(salt), key, sha256).digest()
    signature = hmac.new(key, signing_info, sha256).digest()
    return "007" + base64.b64encode(zlib.compress(_string(signature) + signing_info)).decode()


class AgoraVoiceProvider(VoiceProvider):
    name = "agora"
    supports_live_guests = True

    def __init__(
        self, app_id: str, app_certificate: str, customer_id: str = "", customer_secret: str = "",
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        if not (app_id and app_certificate):
            raise RuntimeError("VOICE_PROVIDER=agora için AGORA_APP_ID ve AGORA_APP_CERTIFICATE gerekli.")
        self.app_id = app_id
        self.app_certificate = app_certificate
        self.customer_id = customer_id
        self.customer_secret = customer_secret
        self._transport = transport      # testte sahte HTTP; normalde None (gerçek internet)

    async def join_info(self, room_id: int, user_id: int, display_name: str, can_publish: bool) -> VoiceJoinInfo:
        channel = agora_channel_name(room_id)
        token = build_rtc_token(self.app_id, self.app_certificate, channel, user_id, can_publish)
        return VoiceJoinInfo(
            provider=self.name, can_publish=can_publish, app_id=self.app_id, channel=channel, token=token,
        )

    async def call_join_info(self, call_id: int, user_id: int, display_name: str) -> VoiceJoinInfo:
        channel = agora_call_channel_name(call_id)
        token = build_rtc_token(self.app_id, self.app_certificate, channel, user_id, True, can_publish_video=True)
        return VoiceJoinInfo(provider=self.name, can_publish=True, app_id=self.app_id, channel=channel, token=token)

    async def match_join_info(self, match_id: str, user_id: int, display_name: str) -> VoiceJoinInfo:
        channel = f"match-{match_id}"
        token = build_rtc_token(self.app_id, self.app_certificate, channel, user_id, True)
        return VoiceJoinInfo(provider=self.name, can_publish=True, app_id=self.app_id, channel=channel, token=token)

    async def live_join_info(self, room_id: int, user_id: int, is_streamer: bool) -> VoiceJoinInfo:
        channel = agora_live_channel_name(room_id)
        # Yayıncı ses + görüntü gönderir, izleyici yalnızca alır (token'ında gönderme izni yok).
        token = build_rtc_token(self.app_id, self.app_certificate, channel, user_id, is_streamer, can_publish_video=is_streamer)
        return VoiceJoinInfo(
            provider=self.name, can_publish=is_streamer, app_id=self.app_id, channel=channel, token=token,
            video_profile=settings.live_video_profile,
        )

    async def stop_live(self, room_id: int, user_id: int) -> None:
        await self._kick(room_id, user_id, channel=agora_live_channel_name(room_id))

    async def _kick(self, room_id: int, user_id: int | None, channel: str | None = None) -> None:
        """
        Agora'nın "kanaldan çıkarma kuralı" API'si. user_id yoksa kanaldaki herkes çıkarılır.
        Agora'ya ulaşılamazsa oda işlemi bozulmasın diye hata yalnızca loglanır.
        """
        if not (self.customer_id and self.customer_secret):
            return
        body = {
            "appid": self.app_id, "cname": channel or agora_channel_name(room_id),
            "time": KICK_MINUTES, "privileges": ["join_channel"],
        }
        if user_id is not None:
            body["uid"] = user_id
        try:
            async with httpx.AsyncClient(timeout=API_TIMEOUT_SECONDS, transport=self._transport) as client:
                response = await client.post(API_URL, json=body, auth=(self.customer_id, self.customer_secret))
            if response.status_code != 200:
                logger.warning("Agora kick failed: %s %s", response.status_code, response.text[:200])
        except httpx.HTTPError as error:
            logger.warning("Agora unreachable: %s", error)

    async def remove_participant(self, room_id: int, user_id: int) -> None:
        await self._kick(room_id, user_id)

    async def close_room(self, room_id: int) -> None:
        await self._kick(room_id, None)
        await self._kick(room_id, None, channel=agora_live_channel_name(room_id))
