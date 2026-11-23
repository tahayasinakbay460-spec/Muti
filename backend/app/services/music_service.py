"""
Oda ve canlı yayın müziği.

NASIL ÇALIŞIR?
  1. Kullanıcı telefonundan şarkı yükler (`POST /music`). Dosya diskte, kaydı `music_tracks`'te.
  2. Oda sahibi ya da oda yöneticisi kendi şarkılarından bir liste seçip çalmaya başlar
     (`PUT /rooms/{id}/music`). Ses yayına (mikrofona) KARIŞTIRILMAZ: sunucu yalnızca "hangi şarkı,
     hangi saniyede, çalıyor mu" bilgisini tutar ve odaya duyurur (`room:music_updated`). Her cihaz
     şarkıyı kendisi indirip aynı saniyeden çalar. Böylece:
       - her dinleyici müziği yalnızca kendi için kapatabilir ("arka plan sesi"),
       - müzik mikrofonun kalitesine takılmaz, mesh'te de Agora'da da aynı çalışır.
  3. Şarkı bitince sunucu sıradakine geçer (liste başa sarar). Bunun için şarkı süresi kadar bekleyen
     bir zamanlayıcı kurulur; her değişiklikte `version` artar, eski zamanlayıcı kendiliğinden geçersiz olur.

GÜVENLİK
  - Tür: yalnızca MP3, M4A (AAC), OGG. `Content-Type`'a değil dosyanın ilk baytlarına bakılır.
  - Boyut, saatlik yükleme ve kişi başı şarkı sayısı sınırlı (diski doldurmaya karşı).
  - Odada yalnızca çalan kişinin KENDİ yüklediği şarkılar çalınabilir.
  - Misafir hesap yükleyemez.

DEMO KISAYOLU: Odada çalan müziğin durumu sürecin belleğinde (PK / birlikte izleme ile aynı not):
birden fazla sunucuda Redis'te tutulmalı, "sıradaki şarkı" zamanlayıcısını tek sunucu çalıştırmalı.
Telif: şarkıyı kullanıcı yükler; şikâyetle kaldırma panel işi olarak yol haritasında.
"""
import asyncio
import re
from dataclasses import dataclass, field
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import utcnow
from app.core.errors import AppError, ForbiddenError, NotFoundError
from app.core.logs import audit
from app.models import MusicTrack, User
from app.realtime import events
from app.realtime.hub import room_hub
from app.schemas.music import MusicTrackOut, RoomMusicOut
from app.services import room_service, user_service
from app.services.media_storage import media_storage

PUBLIC_PREFIX = "/api/v1/music/files/"
PUBLIC_NAME = re.compile(r"^[0-9a-f]{32}\.(mp3|m4a|ogg)$")
CONTENT_TYPES = {"mp3": "audio/mpeg", "m4a": "audio/mp4", "ogg": "audio/ogg"}
MAX_DURATION_SECONDS = 30 * 60      # 30 dakikadan uzun "şarkı" kabul edilmez


def sniff_audio(data: bytes) -> str | None:
    """Dosyanın ilk baytlarından gerçek türü bulur (mp3 / m4a / ogg), tanınmazsa None."""
    if data[:3] == b"ID3" or (len(data) > 1 and data[0] == 0xFF and data[1] & 0xE0 == 0xE0):
        return "mp3"     # ID3 etiketiyle ya da doğrudan ses çerçevesiyle başlar
    if data[4:8] == b"ftyp":
        return "m4a"     # MP4 kabı (AAC ses)
    if data[:4] == b"OggS":
        return "ogg"
    return None


def track_out(track: MusicTrack) -> MusicTrackOut:
    return MusicTrackOut(
        id=track.id, title=track.title, duration_seconds=track.duration_seconds,
        url=PUBLIC_PREFIX + track.key.removeprefix("music/"),
    )


def clean_title(title: str) -> str:
    """Dosya adından okunur bir başlık: uzantı ve fazla boşluk atılır, en fazla 80 karakter."""
    title = re.sub(r"\.(mp3|m4a|ogg|aac)$", "", title.strip(), flags=re.IGNORECASE)
    title = re.sub(r"\s+", " ", title.replace("_", " ")).strip()
    return title[:80] or "Şarkı"


# ── Şarkılarım ────────────────────────────────────────────────────────────────

async def upload_track(db: AsyncSession, user: User, title: str, duration: int, data: bytes) -> MusicTrackOut:
    if user.is_guest:
        raise ForbiddenError("Şarkı yüklemek için hesap oluştur.", code="guest_cannot_upload")
    if not data:
        raise AppError("Dosya boş.", code="empty_file")
    if len(data) > settings.music_max_bytes:
        raise AppError("Şarkı dosyası çok büyük.", code="music_too_large")
    if not 1 <= duration <= MAX_DURATION_SECONDS:
        raise AppError("Şarkı süresi geçersiz (en fazla 30 dakika).", code="invalid_duration")
    extension = sniff_audio(data)
    if extension is None:
        raise AppError("Yalnızca MP3, M4A ya da OGG şarkı yüklenebilir.", code="invalid_audio_file")
    owned = await db.scalar(select(func.count(MusicTrack.id)).where(MusicTrack.owner_id == user.id))
    if owned >= settings.music_tracks_per_user:
        raise AppError(
            f"En fazla {settings.music_tracks_per_user} şarkı yükleyebilirsin; önce birini sil.", code="too_many_tracks",
        )
    recent = await db.scalar(select(func.count(MusicTrack.id)).where(
        MusicTrack.owner_id == user.id, MusicTrack.created_at >= utcnow() - timedelta(hours=1)))
    if recent >= settings.music_uploads_per_hour:
        raise AppError("Çok fazla şarkı yükledin, biraz sonra tekrar dene.", code="too_many_uploads")

    key = await media_storage.save("music", extension, data)
    track = MusicTrack(key=key, owner_id=user.id, title=clean_title(title), duration_seconds=duration, size_bytes=len(data))
    db.add(track)
    try:
        await db.commit()
    except Exception:
        await db.rollback()
        await media_storage.delete(key)
        raise
    audit("music_uploaded", track_id=track.id, size_bytes=len(data))
    return track_out(track)


async def list_my_tracks(db: AsyncSession, user_id: int) -> list[MusicTrackOut]:
    rows = await db.scalars(
        select(MusicTrack).where(MusicTrack.owner_id == user_id).order_by(MusicTrack.id.desc()))
    return [track_out(row) for row in rows]


async def delete_track(db: AsyncSession, user_id: int, track_id: int) -> None:
    track = await db.get(MusicTrack, track_id)
    if track is None or track.owner_id != user_id:
        raise NotFoundError("Şarkı bulunamadı.")
    key = track.key
    await db.delete(track)
    await db.commit()
    await media_storage.delete(key)
    audit("music_deleted", track_id=track_id)
    # Bir odada çalıyorsa listeden çıkar (dosyası artık yok)
    for room_id, music in list(_music.items()):
        if any(t.id == track_id for t in music.playlist):
            await _remove_from_playlist(room_id, track_id)


async def public_file(db: AsyncSession, name: str) -> tuple[str, str]:
    """Şarkı dosyasının diskteki yolu ve türü (herkese açık; adı tahmin edilemez)."""
    if not PUBLIC_NAME.match(name):
        raise NotFoundError("Şarkı bulunamadı.")
    key = f"music/{name}"
    if await db.scalar(select(MusicTrack.id).where(MusicTrack.key == key)) is None:
        raise NotFoundError("Şarkı bulunamadı.")
    path = media_storage.local_path(key)
    if not path.is_file():
        raise NotFoundError("Şarkı bulunamadı.")
    return str(path), CONTENT_TYPES[name.rsplit(".", 1)[1]]


async def forget_user_tracks(db: AsyncSession, user_id: int) -> list[str]:
    """Hesap silinirken: şarkı kayıtlarını siler (commit çağıranda), diskten silinecek anahtarları döner."""
    rows = list(await db.scalars(select(MusicTrack).where(MusicTrack.owner_id == user_id)))
    for row in rows:
        await db.delete(row)
    return [row.key for row in rows]


# ── Odada çalan müzik ─────────────────────────────────────────────────────────

@dataclass
class RoomMusic:
    playlist: list[MusicTrackOut]
    set_by: dict
    index: int = 0
    started_at: object = None        # datetime | None (çalıyorsa)
    paused: bool = False
    position: float = 0.0
    version: int = 0                 # her değişiklikte artar; eski "sıradaki şarkı" zamanlayıcısı geçersiz olur
    timer: asyncio.Task | None = field(default=None, repr=False)


_music: dict[int, RoomMusic] = {}


def _current_position(music: RoomMusic) -> float:
    if music.paused or music.started_at is None:
        return music.position
    return (utcnow() - music.started_at).total_seconds()


def _out(music: RoomMusic) -> RoomMusicOut:
    return RoomMusicOut(
        track=music.playlist[music.index], index=music.index, playlist=list(music.playlist),
        started_at=music.started_at, paused=music.paused, position=music.position,
        set_by=music.set_by, server_time=utcnow(),
    )


def room_music_out(room_id: int) -> RoomMusicOut | None:
    music = _music.get(room_id)
    return _out(music) if music else None


async def _publish(room_id: int) -> None:
    music = _music.get(room_id)
    await room_hub.publish(room_id, events.ROOM_MUSIC_UPDATED, {
        "music": _out(music).model_dump(mode="json") if music else None,
    })


def _schedule_next(room_id: int, music: RoomMusic) -> None:
    """Çalan şarkı bitince sıradakine geç. Duraklatılmışsa zamanlayıcı kurulmaz."""
    music.version += 1
    if music.timer:
        music.timer.cancel()
        music.timer = None
    if music.paused:
        return
    remaining = music.playlist[music.index].duration_seconds - _current_position(music)
    version = music.version

    async def advance() -> None:
        await asyncio.sleep(max(remaining, 0) + 0.5)   # yarım saniye pay: herkesin cihazında bitsin
        current = _music.get(room_id)
        if current is music and music.version == version:
            _go_to(music, music.index + 1)
            _schedule_next(room_id, music)
            await _publish(room_id)

    music.timer = asyncio.create_task(advance())


def _go_to(music: RoomMusic, index: int) -> None:
    """Listede `index`'teki şarkıya geç ve baştan çal (liste başa/sona sarar)."""
    music.index = index % len(music.playlist)
    music.position = 0.0
    music.paused = False
    music.started_at = utcnow()


async def _require_moderator(db: AsyncSession, room_id: int, actor_id: int) -> None:
    room = await room_service.get_room_row(db, room_id)
    await room_service.require_moderator(db, room, actor_id)


async def set_room_music(db: AsyncSession, actor_id: int, room_id: int, track_ids: list[int]) -> RoomMusicOut:
    """Oda sahibi / yönetici kendi şarkılarından bir listeyi çalmaya başlar (çalan liste değişir)."""
    await _require_moderator(db, room_id, actor_id)
    rows = {row.id: row for row in await db.scalars(select(MusicTrack).where(MusicTrack.id.in_(track_ids)))}
    if any(rows.get(tid) is None or rows[tid].owner_id != actor_id for tid in track_ids):
        raise ForbiddenError("Yalnızca kendi yüklediğin şarkıları çalabilirsin.", code="not_your_track")
    # Aynı şarkı iki kez seçildiyse bir kez çalınsın
    playlist = [track_out(rows[tid]) for tid in dict.fromkeys(track_ids)]
    actor = (await user_service.present_user(db, await user_service.get_user(db, actor_id), viewer_id=None)).model_dump(mode="json")
    old = _music.get(room_id)
    if old and old.timer:
        old.timer.cancel()
    music = RoomMusic(playlist=playlist, set_by=actor)
    _go_to(music, 0)
    _music[room_id] = music
    _schedule_next(room_id, music)
    audit("room_music_set", room_id=room_id, track_count=len(playlist))
    await _publish(room_id)
    return _out(music)


async def control_room_music(db: AsyncSession, actor_id: int, room_id: int, action: str, position: float | None) -> RoomMusicOut:
    await _require_moderator(db, room_id, actor_id)
    music = _music.get(room_id)
    if music is None:
        raise NotFoundError("Odada çalan müzik yok.")
    if action == "pause":
        if not music.paused:
            music.position, music.paused = _current_position(music), True
    elif action == "play":
        # Zaten çalıyorsa hiçbir şey yapma (eski saniyeye geri sarmasın)
        if music.paused:
            music.paused = False
            music.started_at = utcnow() - timedelta(seconds=music.position)
    elif action == "next":
        _go_to(music, music.index + 1)
    elif action == "previous":
        _go_to(music, music.index - 1)
    else:   # seek
        target = min(position or 0.0, float(music.playlist[music.index].duration_seconds))
        music.position = target
        if not music.paused:
            music.started_at = utcnow() - timedelta(seconds=target)
    _schedule_next(room_id, music)
    await _publish(room_id)
    return _out(music)


async def stop_room_music(db: AsyncSession, actor_id: int, room_id: int) -> None:
    await _require_moderator(db, room_id, actor_id)
    music = _music.pop(room_id, None)
    if music is not None:
        if music.timer:
            music.timer.cancel()
        await _publish(room_id)


async def _remove_from_playlist(room_id: int, track_id: int) -> None:
    music = _music[room_id]
    playing_id = music.playlist[music.index].id
    music.playlist = [t for t in music.playlist if t.id != track_id]
    if not music.playlist:
        if music.timer:
            music.timer.cancel()
        _music.pop(room_id, None)
    elif playing_id == track_id:
        _go_to(music, min(music.index, len(music.playlist) - 1))
        _schedule_next(room_id, music)
    else:
        music.index = next(i for i, t in enumerate(music.playlist) if t.id == playing_id)
    await _publish(room_id)


async def end_room_music(room_id: int) -> None:
    """Yayın bitti: müzik de durur ve herkese duyurulur (yayın bitince arkada müzik çalmaya devam etmesin)."""
    if room_id in _music:
        drop_room(room_id)
        await _publish(room_id)


def drop_room(room_id: int) -> None:
    """Oda kapanınca müziği unut."""
    music = _music.pop(room_id, None)
    if music and music.timer:
        music.timer.cancel()
