"""Oda/yayın müziği şemaları (bkz. services/music_service.py)."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class MusicTrackOut(BaseModel):
    id: int
    title: str
    duration_seconds: int
    url: str            # herkese açık adres (adı tahmin edilemez)


class RoomMusicSetRequest(BaseModel):
    # Çalınacak şarkılar sırasıyla (hepsi kişinin kendi yüklediği şarkılar olmalı)
    track_ids: list[int] = Field(min_length=1, max_length=30)


class RoomMusicControlRequest(BaseModel):
    action: Literal["play", "pause", "next", "previous", "seek"]
    position: float | None = Field(default=None, ge=0, le=60 * 60)   # saniye (seek için)


class RoomMusicOut(BaseModel):
    track: MusicTrackOut      # şu an çalan
    index: int                # listedeki sırası (0'dan)
    playlist: list[MusicTrackOut]
    # Çalıyorsa: şarkının 0. saniyesinin denk geldiği an. İstemci şu anki saniyeyi
    # "şimdi - started_at" diye hesaplar; herkes aynı saniyeyi duyar (birlikte izleme ile aynı).
    started_at: datetime | None
    paused: bool
    position: float           # durdurulduysa kaldığı saniye
    set_by: dict
    server_time: datetime     # istemci saat farkını düzeltsin diye sunucunun saati
