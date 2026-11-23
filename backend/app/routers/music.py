"""
Müzik uçları (bkz. services/music_service.py):
  /music              — şarkı yükle, şarkılarım, sil, dosyayı ver
  /rooms/{id}/music   — odada/yayında çalan müzik (oda sahibi / yönetici yönetir)
"""
from typing import Annotated

from fastapi import APIRouter, Query, Request, Response, status
from fastapi.responses import FileResponse

from app.core.config import settings
from app.core.deps import CurrentUser, CurrentUserId, DbSession
from app.core.uploads import read_limited_body
from app.schemas.music import MusicTrackOut, RoomMusicControlRequest, RoomMusicOut, RoomMusicSetRequest
from app.services import music_service

router = APIRouter(tags=["music"])


@router.post("/music", response_model=MusicTrackOut, status_code=status.HTTP_201_CREATED)
async def upload_track(
    request: Request,
    user: CurrentUser,
    db: DbSession,
    title: Annotated[str, Query(min_length=1, max_length=200)],
    duration: Annotated[int, Query()],
):
    """
    Şarkı yükler. Gövde dosyanın kendisidir (form değil). `title` dosya adı, `duration` tarayıcının
    ölçtüğü süre (saniye).
    """
    data = await read_limited_body(request, settings.music_max_bytes, "Şarkı dosyası çok büyük.", "music_too_large")
    return await music_service.upload_track(db, user, title, duration, data)


@router.get("/music/mine", response_model=list[MusicTrackOut])
async def my_tracks(user_id: CurrentUserId, db: DbSession):
    return await music_service.list_my_tracks(db, user_id)


@router.delete("/music/{track_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_track(track_id: int, user_id: CurrentUserId, db: DbSession):
    await music_service.delete_track(db, user_id, track_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/music/files/{name}")
async def get_track_file(name: str, db: DbSession):
    """
    Şarkı dosyası. Token istemez: `<audio>` etiketi başlık gönderemez; adı rastgele ve tahmin edilemez.
    FileResponse "Range" isteğini destekler: tarayıcı şarkının ortasına atlayabilir (geç girenler için şart).
    """
    path, media_type = await music_service.public_file(db, name)
    return FileResponse(path, media_type=media_type, headers={
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
    })


@router.put("/rooms/{room_id}/music", response_model=RoomMusicOut)
async def set_room_music(room_id: int, data: RoomMusicSetRequest, user_id: CurrentUserId, db: DbSession):
    """Kendi şarkılarından bir listeyi odada çalmaya başlar (oda sahibi / yönetici)."""
    return await music_service.set_room_music(db, user_id, room_id, data.track_ids)


@router.post("/rooms/{room_id}/music/control", response_model=RoomMusicOut)
async def control_room_music(room_id: int, data: RoomMusicControlRequest, user_id: CurrentUserId, db: DbSession):
    return await music_service.control_room_music(db, user_id, room_id, data.action, data.position)


@router.delete("/rooms/{room_id}/music", status_code=status.HTTP_204_NO_CONTENT)
async def stop_room_music(room_id: int, user_id: CurrentUserId, db: DbSession):
    await music_service.stop_room_music(db, user_id, room_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
