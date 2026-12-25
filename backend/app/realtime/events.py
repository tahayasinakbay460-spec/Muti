"""
WebSocket olay (event) adları ve istemciden gelen verilerin şemaları.

Adlar `alan:eylem` biçimindedir ve frontend'deki js/realtime.js ile birebir aynıdır.
Adları kodun içine elle yazmak yerine buradaki sabitleri kullanırız; böylece yazım
hatası olursa program daha çalışmadan fark edilir.
"""
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator

# ── Sunucudan istemciye giden olaylar ─────────────────────────────────────────
CHAT_MESSAGE = "chat:message"                  # { id, user, text, created_at }
CHAT_HISTORY = "chat:history"                  # { messages: [...] }  (yalnızca odaya yeni girene)
CHAT_MESSAGE_DELETED = "chat:message_deleted"  # { message_id }
GIFT_SENT = "gift:sent"                        # { sender, receiver, gift, quantity, lucky_win, lucky_multiplier }
GAME_DICE_ROLLED = "game:dice_rolled"          # { user, values: [zar1, zar2] }
ROOM_USER_JOINED = "room:user_joined"          # { user }
ROOM_LISTENER_COUNT = "room:listener_count"    # { listener_count }
ROOM_SEATS_UPDATED = "room:seats_updated"      # { seats: [...] }  (kopup dönene yalnızca ona da gider)
ROOM_USER_LEFT = "room:user_left"              # { user_id }  (kişinin odada hiç bağlantısı kalmadı)
ROOM_ROLES_UPDATED = "room:roles_updated"      # { admin_ids: [...], vip_ids: [...] }
ROOM_USER_KICKED = "room:user_kicked"          # { user }  (atılan kişinin bağlantısı ardından kapanır)
ROOM_CHAT_MUTED = "room:chat_muted"            # { user, seconds }  (seconds 0 → susturma kaldırıldı)
ROOM_SEAT_INVITE = "room:seat_invite"          # { by, expires_in }  (yalnızca davet edilene)
ROOM_UPDATED = "room:updated"                  # { title, category, cover_url, announcement, free_seating }
ROOM_CLOSED = "room:closed"                    # {}  (ardından herkesin bağlantısı kapanır)
ROOM_CHEST_UPDATED = "room:chest_updated"      # { chest }  (hazine sandığı doldu/açıldı/kapandı)
ROOM_CHEST_CLAIMED = "room:chest_claimed"      # { user, coins, coins_left }
ROOM_PK_UPDATED = "room:pk_updated"            # { pk }  (başladı / puan değişti / bitti)
ROOM_MEDIA_UPDATED = "room:media_updated"      # { media | null }  (birlikte izleme)
ROOM_KARAOKE_UPDATED = "room:karaoke_updated"  # { karaoke: { singer, queue } }
LIVE_GUEST_INVITE = "live:guest_invite"        # { room_id, from }  (kişiye özel: yayına konuk daveti)
ROOM_RED_PACKET = "room:red_packet"            # { packet }  (odaya kırmızı zarf bırakıldı)
ROOM_RED_PACKET_CLAIMED = "room:red_packet_claimed"  # { packet_id, user, coins, remaining_count }
ROOM_MUSIC_UPDATED = "room:music_updated"      # { music | null }  (oda/yayın müziği)
ROOM_CAMERA_UPDATED = "room:camera_updated"    # { camera: { user_id, started_at } | null, reason }  (kameralı yayın)
GAME_DUEL_UPDATED = "game:duel_updated"        # { table }  (iki kişilik masa durumu)
GAME_DUEL_CLOSED = "game:duel_closed"          # { table_id }
ERROR = "error"                                # { code, detail }  (yalnızca hatayı yapan kişiye)

# Kişiye özel kanal (/ws/me)
MESSAGE_NEW = "message:new"                    # { conversation_id, sender, message }
MESSAGE_READ = "message:read"                  # { conversation_id, message_id, read_at }  (karşı taraf buraya kadar okudu)
MESSAGE_DELETED = "message:deleted"            # { conversation_id, message_id }  (geri alındı ya da benden silindi)
MESSAGE_PINNED = "message:pinned"              # { conversation_id, pinned: [mesaj] }  (sabitlenenlerin son hali)
NOTIFICATION_NEW = "notification:new"          # { id, type, text, actor, data, ... }  (bkz. notification_service)
COUPLE_UPDATED = "couple:updated"              # {}  (CP teklifi geldi / kabul edildi / ayrılık; istemci yeniden yükler)
PING = "ping"                                  # istemci → sunucu: "hâlâ buradayım" (çevrimiçi durumu)
# Birebir arama (bkz. services/call_service.py)
CALL_INCOMING = "call:incoming"                # { call }  (arananın ekranında çalar)
CALL_ACCEPTED = "call:accepted"                # { call, voice }  (arayana: karşı taraf açtı, bağlan)
CALL_CHARGED = "call:charged"                  # { call_id, billed_minutes, coins_spent, coin_balance, low_balance }
CALL_ENDED = "call:ended"                      # { call_id, status, reason, billed_minutes }
# Mesh'te iki tarayıcının bağlantı mesajları. İstemci → sunucu: { call_id, description?, candidate? }
# Sunucu → karşı taraf: { call_id, from, description?, candidate? }
CALL_SIGNAL = "call:signal"

# Hızlı oyun (kişiye özel /ws/me üzerinden; bkz. realtime/play.py)
PLAY_QUEUE = "play:queue"                      # istemci → { game, mode: human|bot, options?, setup? }: oyuncu ara / botla oyna
PLAY_CANCEL = "play:cancel"                    # istemci → {}: aramayı bırak
PLAY_MOVE = "play:move"                        # istemci → { move }: hamle (oyuna göre: sütun, seçim...)
PLAY_LEAVE = "play:leave"                      # istemci → {}: maçı bırak (hükmen yenilgi)
PLAY_RESUME = "play:resume"                    # istemci → {}: "neredeydim?" (uygulamaya dönünce)
PLAY_QUEUED = "play:queued"                    # sunucu → { game }: sıradasın (oyuncu aranıyor)
PLAY_STATE = "play:state"                      # sunucu → maçın tamamı (başladı / hamle / bitti)
PLAY_CANCELLED = "play:cancelled"              # sunucu → {}: arama bırakıldı
PLAY_IDLE = "play:idle"                        # sunucu → {}: ne sıradasın ne maçta
PLAY_ERROR = "play:error"                      # sunucu → { code, detail }: geçersiz hamle vb.
PLAY_VOICE_JOIN = "play:voice_join"            # istemci → {}: maçta sesli sohbete katıl (mikrofon)
PLAY_VOICE_LEAVE = "play:voice_leave"          # istemci → {}: sesli sohbetten çık
PLAY_VOICE = "play:voice"                      # sunucu → { joined, ready, info?, initiator }: sesli sohbet durumu
PLAY_VOICE_SIGNAL = "play:voice_signal"        # iki yönlü (yalnızca mesh): tarayıcılar arası bağlantı mesajı
PLAY_AIM = "play:aim"                          # iki yönlü: { angle, power, cue } sırası olanın nişanı (rakip canlı görür)
PLAY_CHAT = "play:chat"                        # istemci → { text } / sunucu → { match_id, message }: maç içi mesaj
PLAY_EVENTS = (PLAY_QUEUE, PLAY_CANCEL, PLAY_MOVE, PLAY_LEAVE, PLAY_RESUME, PLAY_VOICE_JOIN, PLAY_VOICE_LEAVE,
               PLAY_CHAT)

# ── WebSocket kapanış kodları ─────────────────────────────────────────────────
# 4000-4999 arası uygulamalara ayrılmıştır. İstemci koda bakıp ne yapacağına karar verir.
CLOSE_UNAUTHORIZED = 4401    # token yok/geçersiz → token yenile ya da giriş yap
CLOSE_BANNED = 4403          # odadan atıldı, yasak süresi dolmadı → odaya girme
CLOSE_ROOM_NOT_FOUND = 4404  # oda yok ya da kapatılmış (oda sahibi odayı kapatınca da bu kod)
CLOSE_PASSWORD_REQUIRED = 4423  # şifreli oda, şifre çözülmedi → önce POST /rooms/{id}/unlock
CLOSE_REPLACED = 4409       # aynı hesap başka cihazdan odaya girdi → yeniden bağlanma

# Sesli görüşme (yalnızca mesh sağlayıcıda; bkz. app/voice/mesh.py).
# İstemci → sunucu: { to, description?, candidate? }   Sunucu → alıcı: { from, description?, candidate? }
VOICE_SIGNAL = "voice:signal"
# Kameralı yayının görüntü bağlantısı (yalnızca mesh). Biçim voice:signal ile aynı; yalnızca yayıncı
# ile bir izleyici arasında taşınır (bkz. room_socket._relay_live_signal).
LIVE_SIGNAL = "live:signal"

# "Kim konuşuyor" göstergesi sunucudan gelmez: her istemci duyduğu sesin şiddetinden kendisi hesaplar.


# ── İstemciden sunucuya gelen olaylar (yukarıdakilerden farklı olanlar) ────────
GAME_DUEL_CREATE = "game:duel_create"          # { game: "connect4" }
GAME_DUEL_JOIN = "game:duel_join"              # { table_id }
GAME_DUEL_MOVE = "game:duel_move"              # { table_id, move }  (sütun 0-6)
GAME_DUEL_LEAVE = "game:duel_leave"            # { table_id }
# Çiz Tahmin Et (bkz. realtime/draw.py)
DRAW_OPEN = "draw:open"                        # {}  → salon aç
DRAW_JOIN = "draw:join"                        # {}
DRAW_LEAVE = "draw:leave"                      # {}
DRAW_START = "draw:start"                      # {}  (yalnızca açan)
DRAW_PICK = "draw:pick"                        # { index }  (çizen, üç kelimeden biri)
DRAW_STROKE = "draw:stroke"                    # { id, color, size, points: [[x, y], ...] }  (gelen ve giden aynı)
DRAW_UNDO = "draw:undo"                        # {} → herkese { id }
DRAW_CLEAR = "draw:clear"                      # {} → herkese {}
DRAW_GUESS = "draw:guess"                      # { text } → herkese { user, text?, correct, points? }
DRAW_SYNC = "draw:sync"                        # {} → yalnızca bana durum + çizim
# Sunucudan giden (yalnızca Çiz Tahmin Et)
DRAW_UPDATED = "draw:updated"                  # { game | null }
DRAW_CHOICES = "draw:choices"                  # { words }  (yalnızca çizene)
DRAW_WORD = "draw:word"                        # { word }   (çizene ve bilenlere)
DRAW_CANVAS = "draw:canvas"                    # { strokes } (yalnızca isteyene)
DRAW_CLOSE = "draw:close"                      # { text }   (yalnızca tahmin edene: "çok yaklaştın")


# ── İstemciden sunucuya gelen veriler ─────────────────────────────────────────

class ChatMessageIn(BaseModel):
    """
    İstemci sohbet mesajı gönderirken yalnızca `text` alanına bakarız.
    İstemci `user` alanı da gönderse yok sayılır: kimin yazdığını token'dan biz biliriz.
    Yoksa herkes başkasının adına mesaj yazabilirdi.
    """
    text: str = Field(min_length=1, max_length=300)

    @field_validator("text", mode="before")
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class SessionDescription(BaseModel):
    """WebRTC teklif/cevabı (SDP): "şu ses biçimlerini destekliyorum" yazısı."""
    type: Literal["offer", "answer"]
    sdp: str = Field(max_length=12000)


class IceCandidate(BaseModel):
    """WebRTC ağ adresi adayı: "bana şu adresten ulaşabilirsin"."""
    candidate: str = Field(max_length=500)
    sdpMid: str | None = Field(default=None, max_length=32)
    sdpMLineIndex: int | None = Field(default=None, ge=0, le=16)
    usernameFragment: str | None = Field(default=None, max_length=64)


class PlaySignalIn(BaseModel):
    """Maç sesli sohbetinde (mesh) karşı tarafa taşınacak bağlantı mesajı: teklif/cevap ya da ağ adayı."""
    description: SessionDescription | None = None
    candidate: IceCandidate | None = None


class PlayAimIn(BaseModel):
    """Bilardoda sırası olanın nişanı. Yalnızca gösterim içindir; vuruşu `play:move` yapar."""
    angle: float = Field(ge=-10, le=10, allow_inf_nan=False)
    power: float = Field(default=0, ge=0, le=1, allow_inf_nan=False)
    cue: tuple[Annotated[float, Field(ge=0, le=3000)], Annotated[float, Field(ge=0, le=3000)]] | None = None


class CallSignalIn(BaseModel):
    """Aramada karşı tarafa iletilecek bağlantı mesajı (mesh). Alıcıyı sunucu aramadan bulur."""
    call_id: int
    description: SessionDescription | None = None
    candidate: IceCandidate | None = None


class VoiceSignalIn(BaseModel):
    """
    Bir tarayıcının diğerine iletilmesini istediği bağlantı mesajı. Sunucu içeriğe
    karışmaz; yalnızca biçimini ve "bu iki kişi bağlanabilir mi" kuralını kontrol eder.
    """
    to: int
    description: SessionDescription | None = None
    candidate: IceCandidate | None = None
