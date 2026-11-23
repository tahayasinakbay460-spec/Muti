"""
Sunucudaki zamanlanmış işler: dakikada bir çalışır.
  - Biten etkinliklerin ödüllerini dağıtır (kimse etkinliğe bakmasa da zamanında).
  - Pazartesi geçen haftanın sıralama ödüllerini verir.
  - Süresi dolan kırmızı zarfların kapılmayan coinini gönderene geri verir.
Her iş "bir kez" garantilidir (veritabanında işaret / benzersizlik), iki sunucu aynı anda çalıştırsa da
ödül iki kez verilmez.
DEMO KISAYOLU: Tek süreçte bir asyncio görevi. Çok sunucuda ayrı bir zamanlayıcı (cron / worker) olur.
"""
import asyncio
import logging

from app.core.database import SessionLocal
from app.services import event_service, leaderboard_service, red_packet_service

logger = logging.getLogger(__name__)
INTERVAL_SECONDS = 60


async def run_once() -> None:
    async with SessionLocal() as db:
        await event_service.finalize_due(db)
    async with SessionLocal() as db:
        await leaderboard_service.award_last_week(db)
    async with SessionLocal() as db:
        await red_packet_service.refund_expired(db)


async def run_forever() -> None:
    while True:
        try:
            await run_once()
        except asyncio.CancelledError:
            raise
        except Exception:   # bir hata işi durdurmasın; bir dakika sonra yeniden denenir
            logger.exception("Background job failed")
        await asyncio.sleep(INTERVAL_SECONDS)
