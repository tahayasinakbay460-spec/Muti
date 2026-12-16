"""
Oda WebSocket'i: bir kullanıcı odadayken sunucuyla arasındaki canlı hat.

Adres:  ws://sunucu/ws/rooms/{room_id}?token=<access_token>

HTTP ile farkı: HTTP'de istemci sorar, sunucu cevaplar ve hat kapanır. WebSocket'te
hat açık kalır; sunucu istediği an istemciye mesaj itebilir. Sohbet, hediye
animasyonu ve oyun hamleleri bu yüzden buradan akar.

Bu dosyadaki akış:
  1. Bağlanan kişinin token'ını doğrula, odayı kontrol et.
  2. Kişiyi odanın yayın listesine ekle, herkese "X katıldı" de.
  3. Kişiden mesaj geldikçe işle (sohbet, zar).
  4. Bağlantı kopunca listeden çıkar. Kişi kendisi çıktıysa koltuğunu hemen boşalt, ağ
     koptuysa kısa bir süre bekle: telefon Wi-Fi'dan mobil veriye geçerken koltuk gitmesin.

TEMEL KURAL — SUNUCU OTORİTEDİR: İstemciden gelen veriye güvenilmez. Mesajı kimin
yazdığını token'dan biz biliriz, zarı biz atarız, hediyeyi yalnızca gerçekten
parası düşülmüşse biz yayınlarız.
"""
import asyncio
import json
import logging
import secrets
import time
from collections import deque
from datetime import datetime, timezone

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from pydantic import ValidationError

from app.core.database import SessionLocal
from app.core.errors import AppError
from app.core.logs import request_id_var, user_id_var
from app.core.security import decode_access_token
from app.models import Room, User
from app.realtime import events
from app.realtime.draw import draw_games
from app.realtime.duels import duels
from app.realtime.hub import room_hub
from app.realtime.state import room_state
from app.services import (
    activity_service, engagement_service, live_service, message_service, room_service, user_service,
)
from app.voice import voice_provider

logger = logging.getLogger(__name__)

router = APIRouter()

# Tek bir mesajın en büyük boyutu (karakter). Daha büyüğü işlenmeden reddedilir.
# Sesli görüşme teklifleri (SDP) birkaç bin karakter tuttuğu için sınır buna göre.
MAX_MESSAGE_SIZE = 16000

# Bağlantısı kopan kişinin koltuğu bu süre tutulur. İstemci yaklaşık 15 saniye yeniden bağlanmayı
# dener (bkz. js/realtime.js); bekleme süresi ondan uzun olmalı, yoksa dönen kişi koltuğunu kaybeder.
SEAT_GRACE_SECONDS = 20
# Tarayıcı bu kodla kapatıyorsa kişi odadan kendisi çıkmıştır. Ağ kopmasında bu kod gelmez.
CLOSE_NORMAL = 1000

# Süresi işleyen ayrılmalar: (oda id, kullanıcı id) → bekleyen görev.
# DEMO KISAYOLU: bu sürecin belleğinde durur; birden fazla sunucuda Redis'te süreli anahtar olacak.
_pending_departures: dict[tuple[int, int], asyncio.Task] = {}


class RateLimiter:
    """
    Hız sınırı: `period` saniye içinde en fazla `limit` işlem.
    Biri odayı mesaj yağmuruna tutmasın (spam) diye her bağlantıya bir tane verilir.
    """

    def __init__(self, limit: int, period: float) -> None:
        self.limit = limit
        self.period = period
        self._moments: deque[float] = deque()   # son işlemlerin zamanları

    def allow(self) -> bool:
        now = time.monotonic()
        # Süresi geçmiş kayıtları baştan at.
        while self._moments and now - self._moments[0] > self.period:
            self._moments.popleft()
        if len(self._moments) >= self.limit:
            return False
        self._moments.append(now)
        return True


async def _send_error(websocket: WebSocket, code: str, detail: str) -> None:
    """Hatayı yalnızca hatayı yapan kişiye bildirir (odaya yayınlanmaz)."""
    await websocket.send_text(json.dumps({"event": events.ERROR, "payload": {"code": code, "detail": detail}}))


async def _publish_listener_count(room_id: int) -> None:
    counts = await room_state.listener_counts([room_id])
    await room_hub.publish(room_id, events.ROOM_LISTENER_COUNT, {"listener_count": counts[room_id]})


async def _relay_voice_signal(room_id: int, sender_id: int, signal: events.VoiceSignalIn) -> None:
    """
    Ses bağlantı mesajını karşı tarafa iletir. Yalnızca odadaki iki kişi arasında ve
    ikisinden en az biri koltuktaysa. Koltukta olmayan iki dinleyici arasında ses kanalı
    açılamaz; yoksa dinleyiciler koltuk kuralını atlayıp kendi aralarında konuşabilirdi.
    """
    if signal.to == sender_id or not await room_state.is_in_room(room_id, signal.to):
        return
    if (await room_state.seat_index_of(room_id, sender_id) is None
            and await room_state.seat_index_of(room_id, signal.to) is None):
        return
    await room_hub.send_to_user(room_id, signal.to, events.VOICE_SIGNAL, {
        "from": sender_id,
        "description": signal.description.model_dump() if signal.description else None,
        "candidate": signal.candidate.model_dump() if signal.candidate else None,
    })


async def _relay_live_signal(room_id: int, sender_id: int, signal: events.VoiceSignalIn) -> None:
    """
    Kameralı yayının görüntü bağlantı mesajı (mesh). Yalnızca yayıncı ile odadaki bir izleyici arasında:
    iki izleyici bu yoldan birbirine görüntü kanalı açamaz.
    """
    if signal.to == sender_id or not await room_state.is_in_room(room_id, signal.to):
        return
    if not (live_service.is_streamer(room_id, sender_id) or live_service.is_streamer(room_id, signal.to)):
        return
    await room_hub.send_to_user(room_id, signal.to, events.LIVE_SIGNAL, {
        "from": sender_id,
        "description": signal.description.model_dump() if signal.description else None,
        "candidate": signal.candidate.model_dump() if signal.candidate else None,
    })


async def _draw_event(room_id: int, user_id: int, user_payload: dict, event: str, payload: dict) -> None:
    """Çiz Tahmin Et olaylarını oyun yöneticisine yönlendirir (kurallar realtime/draw.py içinde)."""
    if event == events.DRAW_OPEN:
        await draw_games.open(room_id, user_payload)
    elif event == events.DRAW_JOIN:
        await draw_games.join(room_id, user_payload)
    elif event == events.DRAW_LEAVE:
        await draw_games.leave(room_id, user_id)
    elif event == events.DRAW_START:
        await draw_games.start(room_id, user_id)
    elif event == events.DRAW_PICK:
        await draw_games.pick(room_id, user_id, payload.get("index"))
    elif event == events.DRAW_STROKE:
        await draw_games.stroke(room_id, user_id, payload)
    elif event == events.DRAW_UNDO:
        await draw_games.undo(room_id, user_id)
    elif event == events.DRAW_CLEAR:
        await draw_games.clear(room_id, user_id)
    elif event == events.DRAW_GUESS:
        await draw_games.guess(room_id, user_payload, str(payload.get("text", "")))
    elif event == events.DRAW_SYNC:
        await draw_games.sync(room_id, user_id)
    else:
        raise AppError("Bilinmeyen olay.", code="unknown_event")


async def _complete_departure(room_id: int, user_id: int) -> None:
    """Kişi odadan gerçekten gitti: koltuğunu boşalt, odaya duyur, oyun ve karaoke sırasından çıkar."""
    if await room_state.leave_seat(room_id, user_id):
        async with SessionLocal() as db:
            room = await db.get(Room, room_id)
            if room is not None:
                await room_service.publish_seats(db, room)
    await room_hub.publish(room_id, events.ROOM_USER_LEFT, {"user_id": user_id})
    # Odadan tamamen çıkan oyuncu masasında hükmen kaybeder, karaoke sırasından düşer.
    await duels.leave(room_id, user_id)
    await draw_games.leave(room_id, user_id)
    await activity_service.leave_karaoke(user_id, room_id)
    # Yayıncı gittiyse kameralı yayın da biter.
    await live_service.on_departure(room_id, user_id)


async def _depart_after_grace(room_id: int, user_id: int) -> None:
    await asyncio.sleep(SEAT_GRACE_SECONDS)
    # Buradan sonra iptal edilmesin: yarım kalırsa kişi koltukta asılı kalırdı.
    _pending_departures.pop((room_id, user_id), None)
    if await room_state.is_in_room(room_id, user_id):
        return
    try:
        await _complete_departure(room_id, user_id)
    except Exception:
        # Arka plan görevinin hatasını kimse beklemez; kaydetmezsek sessizce kaybolur.
        logger.exception("Room departure failed", extra={"fields": {"room_id": room_id}})


def _cancel_departure(room_id: int, user_id: int) -> bool:
    """Kişi geri döndü: bekleyen ayrılmayı iptal eder. Bekleyen varsa True döner."""
    task = _pending_departures.pop((room_id, user_id), None)
    if task is None:
        return False
    task.cancel()
    return True


def cancel_pending_departures() -> None:
    """Sunucu kapanırken çağrılır; bellekteki oda durumu zaten siliniyor."""
    for key in list(_pending_departures):
        _cancel_departure(*key)


@router.websocket("/ws/rooms/{room_id}")
async def room_socket(websocket: WebSocket, room_id: int, token: str = "", resume: bool = False) -> None:
    """`resume=true`: istemci kopan bağlantısını yeniliyor, koptuğu sırada olanları bilmiyor."""
    # Önce bağlantıyı kabul ediyoruz ki reddederken istemciye anlamlı bir kod gönderebilelim.
    await websocket.accept()

    # ── 1. Kimlik ve oda kontrolü ─────────────────────────────────────────────
    try:
        user_id = decode_access_token(token)
    except AppError:
        await websocket.close(code=events.CLOSE_UNAUTHORIZED)
        return

    # Veritabanı oturumunu yalnızca bu kısa kontrol için açıp hemen kapatıyoruz.
    # Bağlantı saatlerce açık kalabilir; o süre boyunca bir veritabanı bağlantısını
    # meşgul etseydik birkaç bin kullanıcıda havuz tükenirdi.
    async with SessionLocal() as db:
        user = await db.get(User, user_id)
        if user is None or not user.is_active:
            await websocket.close(code=events.CLOSE_UNAUTHORIZED)
            return
        room = await db.get(Room, room_id)
        if room is None or not room.is_active:
            await websocket.close(code=events.CLOSE_ROOM_NOT_FOUND)
            return
        if await room_state.is_banned(room.id, user_id):
            await websocket.close(code=events.CLOSE_BANNED)
            return
        # Şifreli oda: şifreyi REST ile çözmemiş olan giremez (sahip ve yöneticiler şifresiz)
        if not await room_service.can_enter(db, room, user_id):
            await websocket.close(code=events.CLOSE_PASSWORD_REQUIRED)
            return
        await room_state.ensure_room(room.id, room.seat_count)
        # Bu kişinin yayınlarda kullanılacak görünen bilgisi (bir kez hazırlanır).
        user_payload = (await user_service.present_user(db, user, viewer_id=None)).model_dump(mode="json")

    # ── 2. Odaya katıl ────────────────────────────────────────────────────────
    # Bu bağlantının bütün kayıtları aynı numarayı ve kullanıcıyı taşısın (bkz. core/logs.py).
    request_id_var.set(f"ws-{secrets.token_hex(6)}")
    user_id_var.set(user_id)
    logger.info("Room joined", extra={"fields": {"room_id": room_id}})
    is_returning = _cancel_departure(room_id, user_id)
    room_hub.add(room_id, websocket, user_id)
    is_first_connection = await room_state.add_listener(room_id, user_id)
    if is_first_connection and not is_returning:
        # "Son girdiğim odalar" listesi için. Kopup dönen (resume) yeniden kaydedilmez.
        try:
            await room_service.record_visit(user_id, room_id)
        except Exception:  # noqa: BLE001 — kayıt düşmezse odaya giriş bozulmasın
            logger.exception("Room visit could not be recorded")
    # Aynı hesapla tek cihaz odada kalır: ses sağlayıcısı da aynı kullanıcıyla iki bağlantı
    # tutmuyor, eski cihaz odada görünür ama sessiz kalırdı.
    await room_hub.disconnect_other_connections(room_id, user_id, websocket, events.CLOSE_REPLACED)
    chat_limiter = RateLimiter(limit=5, period=5)    # 5 saniyede en fazla 5 mesaj
    dice_limiter = RateLimiter(limit=1, period=1.5)  # 1.5 saniyede en fazla 1 zar
    # İki kişilik oyunlar: sıra tabanlı, insan saniyede bir hamleyi zor geçer; sınır yalnızca
    # otomatik gönderimi (bot, hile) keser.
    duel_limiter = RateLimiter(limit=20, period=10)
    # Çiz Tahmin Et: çizerken saniyede ~20 parça gider; tahmin ve tuşlar da aynı sınırı paylaşır.
    draw_limiter = RateLimiter(limit=300, period=10)
    # Ses bağlantısı kurulurken her karşı taraf için onlarca küçük mesaj gider; sınır geniş.
    voice_limiter = RateLimiter(limit=300, period=10)
    left_on_purpose = False

    try:
        # Yeni gelen kişi sohbetin ortasına düşmesin: son mesajları yalnızca ona gönder.
        await websocket.send_text(json.dumps(
            {"event": events.CHAT_HISTORY, "payload": {"messages": await room_state.recent_chat(room_id)}},
            ensure_ascii=False, default=str,
        ))
        # Koparken kaçırdığı koltuk yayınlarını telafi eder; yoksa ekranı eski listeyle kalırdı.
        if resume:
            async with SessionLocal() as db:
                room = await db.get(Room, room_id)
                if room is not None:
                    await websocket.send_text(json.dumps(
                        {"event": events.ROOM_SEATS_UPDATED, "payload": await room_service.seats_payload(db, room)},
                        ensure_ascii=False, default=str,
                    ))
        # Kısa kopmadan dönen kişi "yeni katıldı" sayılmaz: giriş efekti ve görev sayacı çalışmasın.
        if is_first_connection and not is_returning:
            await room_hub.publish(room_id, events.ROOM_USER_JOINED, {"user": user_payload})
            await engagement_service.record_now(user_id, engagement_service.METRIC_ROOM_JOIN)
        await _publish_listener_count(room_id)

        # ── 3. Mesajları dinle ────────────────────────────────────────────────
        while True:
            raw = await websocket.receive_text()
            await room_state.touch_presence(user_id)

            if len(raw) > MAX_MESSAGE_SIZE:
                await _send_error(websocket, "message_too_large", "Mesaj çok uzun.")
                continue
            try:
                message = json.loads(raw)
                event = message["event"]
                payload = message.get("payload") or {}
            except (ValueError, KeyError, TypeError, AttributeError):
                await _send_error(websocket, "invalid_message", "Mesaj biçimi hatalı.")
                continue

            if event == events.CHAT_MESSAGE:
                if not chat_limiter.allow():
                    await _send_error(websocket, "rate_limited", "Çok hızlı yazıyorsun, biraz yavaşla.")
                    continue
                try:
                    chat = events.ChatMessageIn.model_validate(payload)
                except ValidationError:
                    await _send_error(websocket, "invalid_message", "Mesaj boş veya çok uzun.")
                    continue
                muted = (await room_state.chat_mute_remaining(room_id, [user_id])).get(user_id)
                if muted:
                    minutes = max(1, round(muted / 60))
                    await _send_error(websocket, "chat_muted", f"Sohbette susturuldun ({minutes} dk).")
                    continue
                # `user` alanını istemciden değil, token'dan bildiğimiz kişiden dolduruyoruz.
                # `id`: mesajı sonradan silebilmek için; tahmin edilemez olsun diye rastgele.
                chat_message = {
                    "id": secrets.token_hex(8), "user": user_payload, "text": chat.text,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                }
                await room_state.append_chat(room_id, chat_message)
                await message_service.save_room_message(room_id, user_id, chat_message["id"], chat.text)
                await room_hub.publish(room_id, events.CHAT_MESSAGE, chat_message)

            elif event == events.GAME_DICE_ROLLED:
                if not dice_limiter.allow():
                    continue
                # Zarı SUNUCU atar. İstemcinin gönderdiği değerlere bakmıyoruz; yoksa
                # herkes kendine hep 6-6 gönderirdi. `secrets` tahmin edilemez sayı üretir.
                values = [secrets.randbelow(6) + 1, secrets.randbelow(6) + 1]
                await room_hub.publish(room_id, events.GAME_DICE_ROLLED, {"user": user_payload, "values": values})

            elif event in (events.GAME_DUEL_CREATE, events.GAME_DUEL_JOIN, events.GAME_DUEL_MOVE, events.GAME_DUEL_LEAVE):
                if not duel_limiter.allow():
                    # Sessizce atmıyoruz: hamlesi kaybolan oyuncu nedenini bilsin.
                    await _send_error(websocket, "rate_limited", "Çok hızlı oynuyorsun, biraz yavaşla.")
                    continue
                table_id = str(payload.get("table_id", ""))
                try:
                    if event == events.GAME_DUEL_CREATE:
                        await duels.create(room_id, user_payload, str(payload.get("game", "")))
                    elif event == events.GAME_DUEL_JOIN:
                        await duels.join(room_id, user_payload, table_id)
                    elif event == events.GAME_DUEL_MOVE:
                        await duels.move(room_id, user_id, table_id, payload.get("move"))
                    else:
                        await duels.leave(room_id, user_id, table_id)
                except AppError as error:
                    await _send_error(websocket, error.code, error.detail)

            elif event.startswith("draw:"):
                if not draw_limiter.allow():
                    await _send_error(websocket, "rate_limited", "Çok hızlı, biraz yavaşla.")
                    continue
                try:
                    await _draw_event(room_id, user_id, user_payload, event, payload)
                except AppError as error:
                    await _send_error(websocket, error.code, error.detail)

            elif event == events.VOICE_SIGNAL and voice_provider.relays_signals:
                if not voice_limiter.allow():
                    continue
                try:
                    signal = events.VoiceSignalIn.model_validate(payload)
                except ValidationError:
                    await _send_error(websocket, "invalid_signal", "Ses bağlantı mesajı hatalı.")
                    continue
                await _relay_voice_signal(room_id, user_id, signal)

            elif event == events.LIVE_SIGNAL and voice_provider.relays_signals:
                # Ses sinyaliyle aynı hız sınırını paylaşır (bir kişi sinyalle sunucuyu boğamasın).
                if not voice_limiter.allow():
                    continue
                try:
                    signal = events.VoiceSignalIn.model_validate(payload)
                except ValidationError:
                    await _send_error(websocket, "invalid_signal", "Görüntü bağlantı mesajı hatalı.")
                    continue
                await _relay_live_signal(room_id, user_id, signal)

            elif event == events.GIFT_SENT:
                # Bilerek yok sayılıyor. Hediye yayını yalnızca POST /gifts/send başarılı
                # olunca sunucu tarafından yapılır (bkz. gift_service.send_gift). İstemciden
                # geleni yayınlasaydık herkes para ödemeden sahte hediye animasyonu gösterebilirdi.
                continue

            else:
                await _send_error(websocket, "unknown_event", "Bilinmeyen olay.")

    except WebSocketDisconnect as disconnect:
        left_on_purpose = disconnect.code == CLOSE_NORMAL
    except RuntimeError:
        pass   # Bağlantıyı sunucu kapattı (ör. kişi odadan atıldı); okumaya devam edilemez.
    finally:
        # ── 4. Temizlik (ne olursa olsun çalışır) ─────────────────────────────
        room_hub.remove(room_id, websocket)
        fully_left = await room_state.remove_listener(room_id, user_id)
        # Kişinin odada başka açık bağlantısı kalmadıysa koltuğunu boşalt. Ağ koptuysa geri
        # dönme payı tanı; kendisi çıktıysa ya da sunucu kapattıysa beklemenin anlamı yok.
        if fully_left:
            if left_on_purpose or getattr(websocket.state, "closed_by_server", False):
                await _complete_departure(room_id, user_id)
            else:
                _pending_departures[(room_id, user_id)] = asyncio.create_task(_depart_after_grace(room_id, user_id))
        await _publish_listener_count(room_id)
        logger.info("Room left", extra={"fields": {"room_id": room_id}})
