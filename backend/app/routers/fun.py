"""
Oda canlılığı uçları:
  /rooms/{id}/unlock            — şifreli odanın şifresini çöz
  /rooms/{id}/red-packets       — kırmızı zarf bırak / süren zarflar / kap (bkz. services/red_packet_service.py)
  /wheel                        — şans çarkı (bkz. services/wheel_service.py)
"""
from fastapi import APIRouter, Response, status

from app.core.deps import CurrentUserId, DbSession
from app.routers.economy import IdempotencyKey
from app.schemas.fun import RedPacketClaimResult, RedPacketCreate, RedPacketOut, WheelOut, WheelSpinResult
from app.schemas.room import RoomUnlockRequest
from app.services import gift_service, red_packet_service, room_service, wheel_service

router = APIRouter(tags=["fun"])


@router.post("/rooms/{room_id}/unlock", status_code=status.HTTP_204_NO_CONTENT)
async def unlock_room(room_id: int, data: RoomUnlockRequest, user_id: CurrentUserId, db: DbSession):
    """Şifreli odaya girmeden önce. 10 dakikada en fazla 5 yanlış deneme."""
    await room_service.unlock_room(db, user_id, room_id, data.password)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/rooms/{room_id}/red-packets", response_model=RedPacketOut, status_code=status.HTTP_201_CREATED)
async def send_red_packet(room_id: int, data: RedPacketCreate, user_id: CurrentUserId, db: DbSession,
                          idempotency_key: IdempotencyKey = None):
    """Odaya coin zarfı bırakır; coin hemen düşer. Kapılmayan kısım süre dolunca geri döner."""
    return await red_packet_service.send(db, user_id, room_id, data, idempotency_key)


@router.get("/rooms/{room_id}/red-packets", response_model=list[RedPacketOut])
async def list_red_packets(room_id: int, _user_id: CurrentUserId, db: DbSession):
    return await red_packet_service.list_active(db, room_id)


@router.post("/rooms/{room_id}/red-packets/{packet_id}/claim", response_model=RedPacketClaimResult)
async def claim_red_packet(room_id: int, packet_id: int, user_id: CurrentUserId, db: DbSession):
    return await red_packet_service.claim(db, user_id, room_id, packet_id)


@router.get("/wheel", response_model=WheelOut)
async def wheel_info(_user_id: CurrentUserId):
    return wheel_service.info()


@router.post("/wheel/spin", response_model=WheelSpinResult)
async def spin_wheel(user_id: CurrentUserId, db: DbSession, idempotency_key: IdempotencyKey = None):
    """Çarkı çevirir (ücret coin). Sonucu sunucu çeker."""
    return await wheel_service.spin(db, user_id, idempotency_key)


@router.get("/users/{target_id}/gift-wall")
async def gift_wall(target_id: int, _user_id: CurrentUserId, db: DbSession):
    """Profildeki hediye duvarı: aldığı hediyeler, tür başına adet."""
    return await gift_service.gift_wall(db, target_id)
