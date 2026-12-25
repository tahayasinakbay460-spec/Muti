"""
Bağlılık sistemleri uçları:
  /api/v1/rewards/checkin   — günlük giriş ödülü
  /api/v1/tasks             — günlük görevler
  /api/v1/couples           — CP (çift)
  /api/v1/leaderboards      — sıralamalar (zengin, çekici, oda, aile × gün, hafta, ay)
  /api/v1/events            — süreli etkinlikler
"""

from fastapi import APIRouter

from app.core.deps import CurrentUserId, DbSession
from app.schemas.engagement import (
    WeeklyWinner,
    CheckInResult, CheckInStatus, CoupleOut, CoupleStatus, EventClaimResult, EventDetail, EventOut, Leaderboard,
    LeaderboardKind, LeaderboardPeriod, TaskClaimResult, TaskOut,
)
from app.services import (
    couple_service, engagement_service, event_service, leaderboard_service,
)

router = APIRouter(tags=["engagement"])


# ── Günlük giriş ve görevler ──────────────────────────────────────────────────

@router.get("/rewards/checkin", response_model=CheckInStatus)
async def get_checkin(user_id: CurrentUserId, db: DbSession):
    return await engagement_service.checkin_status(db, user_id)


@router.post("/rewards/checkin", response_model=CheckInResult)
async def claim_checkin(user_id: CurrentUserId, db: DbSession):
    """Günde bir kez. Art arda gelinen gün arttıkça ödül büyür (7 günlük döngü)."""
    return await engagement_service.claim_checkin(db, user_id)


@router.get("/tasks", response_model=list[TaskOut])
async def list_tasks(user_id: CurrentUserId, db: DbSession):
    return await engagement_service.list_tasks(db, user_id)


@router.post("/tasks/{task_id}/claim", response_model=TaskClaimResult)
async def claim_task(task_id: str, user_id: CurrentUserId, db: DbSession):
    return await engagement_service.claim_task(db, user_id, task_id)


# ── CP (çift) ─────────────────────────────────────────────────────────────────
@router.get("/users/{target_id}/couple", response_model=CoupleOut | None)
async def get_user_couple(target_id: int, viewer_id: CurrentUserId, db: DbSession):
    """Başkasının profilindeki CP kartı (yoksa null). Bekleyen teklifler burada görünmez."""
    return await couple_service.public_couple(db, target_id, viewer_id)


@router.get("/couples/me", response_model=CoupleStatus)
async def get_couple_status(user_id: CurrentUserId, db: DbSession):
    return await couple_service.get_status(db, user_id)


@router.delete("/couples/me", response_model=CoupleStatus)
async def break_up(user_id: CurrentUserId, db: DbSession):
    return await couple_service.break_up(db, user_id)


@router.post("/couples/{target_id}", response_model=CoupleStatus)
async def propose(target_id: int, user_id: CurrentUserId, db: DbSession):
    """CP teklif eder (yüzük bedeli düşer; reddedilirse iade edilir)."""
    return await couple_service.propose(db, user_id, target_id)


@router.post("/couples/{partner_id}/accept", response_model=CoupleStatus)
async def accept_proposal(partner_id: int, user_id: CurrentUserId, db: DbSession):
    return await couple_service.accept(db, user_id, partner_id)


@router.delete("/couples/{partner_id}/request", response_model=CoupleStatus)
async def decline_or_withdraw(partner_id: int, user_id: CurrentUserId, db: DbSession):
    """Gelen teklifi reddeder ya da gönderdiğin teklifi geri çeker."""
    return await couple_service.decline(db, user_id, partner_id)


# ── Sıralamalar ve etkinlikler ────────────────────────────────────────────────

@router.get("/leaderboards/winners", response_model=list[WeeklyWinner])
async def weekly_winners(user_id: CurrentUserId, db: DbSession):
    """Geçen haftaların Zengin / Çekici ilk 3'ü (her pazartesi coin + ödül çerçevesi alırlar)."""
    return await leaderboard_service.recent_winners(db, user_id)


@router.get("/leaderboards", response_model=Leaderboard)
async def get_leaderboard(
    user_id: CurrentUserId, db: DbSession, kind: LeaderboardKind = "rich", period: LeaderboardPeriod = "week",
):
    return await leaderboard_service.get_leaderboard(db, user_id, kind, period)


@router.get("/events", response_model=list[EventOut])
async def list_events(_user_id: CurrentUserId, db: DbSession):
    return await event_service.list_events(db)


@router.post("/events/{event_id}/claim", response_model=EventClaimResult)
async def claim_event_steps(event_id: int, user_id: CurrentUserId, db: DbSession):
    """Ulaştığım basamakların ödüllerini alır."""
    return await event_service.claim(db, user_id, event_id)


@router.get("/events/{event_id}", response_model=EventDetail)
async def get_event(event_id: int, user_id: CurrentUserId, db: DbSession):
    return await event_service.get_event(db, user_id, event_id)
