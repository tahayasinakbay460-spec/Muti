"""
Uygulamanın giriş noktası. Parçaları birbirine bağlar; iş mantığı burada yazılmaz.

Çalıştırmak için (backend klasöründe):
    python -m app.main
API dokümanı: http://127.0.0.1:8200/docs

KLASÖR HARİTASI — bir istek içeri girince şu yolu izler:

    routers/   → isteği karşılar, girdiyi doğrular, servisi çağırır
    services/  → iş kuralları ("bakiye yetiyor mu", "koltuk boş mu")
    models/    → veritabanı tabloları
    schemas/   → API'ye giren/çıkan JSON kalıpları
    realtime/  → WebSocket, canlı oda durumu, odaya yayın
    core/      → herkesin kullandığı altyapı (ayarlar, veritabanı, güvenlik, hatalar)
    demo/      → örnek veri ve sabit içerik (canlıya çıkmadan kaldırılacak)
"""
import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.errors import register_error_handlers
from app.core.logs import RequestLogMiddleware, setup_logging
from app import jobs, models  # noqa: F401  (tablolar SQLAlchemy'ye tanıtılsın diye import ediliyor)
from app.demo import seed
from app.moderation import image_moderator
from app.realtime import room_socket, user_socket
from app.realtime.state import room_state
from app.services import (
    admin_service, animation_service, auth_service, call_service, catalog_service, settings_service,
)
from app.routers import (
    activities, admin, agency, auth, calls, content, conversations, dealers, diagnostics, economy, engagement, hosts,
    fun, games, media, moments, music, rooms, social, store, users,
)


setup_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Sunucu açılırken bir kez çalışır; `yield` sonrası kapanırken çalışır."""
    if settings.is_production:
        # Canlıda yanlış ayarla açılmaktansa hiç açılmamak daha güvenlidir.
        if settings.demo_mode:
            raise RuntimeError("DEMO_MODE canlı ortamda açık olamaz.")
        if "*" in settings.cors_origins:
            raise RuntimeError("CORS_ORIGINS canlı ortamda '*' olamaz.")
        # Canlıda tablolar burada oluşturulmaz: sunucu açılmadan önce `alembic upgrade head`
        # çalışır (bkz. Dockerfile). Böylece şema değişince veriler silinmez.
    else:
        # DEMO KISAYOLU: Tabloları otomatik oluştur. Canlıda şema değişiklikleri
        # migration aracıyla (Alembic) kontrollü yapılacak.
        async with engine.begin() as connection:
            await connection.run_sync(Base.metadata.create_all)

    if settings.demo_mode or settings.showcase_data:
        async with SessionLocal() as db:
            # Vitrinde demo yönetici hesabı (parolası herkesçe bilinen) oluşturulmaz
            await seed.seed_database(db, with_admin=settings.demo_mode)
            # Anı/ziyaretçi örnekleri yalnızca yerel demoda: canlıdaki dolu veritabanına
            # sonradan örnek kayıt ve elmas eklenmesin.
            if settings.demo_mode:
                await seed.seed_social(db)
    if settings.demo_mode:
        await seed.seed_live_state(room_state)
    async with SessionLocal() as db:
        await catalog_service.ensure_starter_catalog(db)
        await catalog_service.ensure_extra_items(db)
        await animation_service.ensure_starter_animations(db)
        await animation_service.ensure_3d_animations(db)
        await db.commit()
        await auth_service.ensure_admin_account(db)
        await admin_service.load_bans(db)
        await settings_service.load(db)
    # Önceki çalışmadan açık kalmış aramalar (zamanlayıcıları bellekteydi, kayboldu).
    await call_service.close_stale_calls()

    if image_moderator is not None:
        await image_moderator.warm_up()

    logger.info(
        "Server started (environment=%s, demo_mode=%s, showcase_data=%s)",
        settings.environment, settings.demo_mode, settings.showcase_data,
    )
    jobs_task = asyncio.create_task(jobs.run_forever()) if settings.background_jobs else None
    yield
    logger.info("Server stopping")
    if jobs_task:
        jobs_task.cancel()
    room_socket.cancel_pending_departures()
    await engine.dispose()   # veritabanı bağlantılarını düzgünce kapat


app = FastAPI(title="MUTI API", version="1.0.0", lifespan=lifespan)

register_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=None if settings.is_production else settings.cors_lan_origin_regex,
    # Kimlik çerezle (cookie) değil Authorization başlığıyla taşındığı için False.
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
    # Tarayıcıdaki kod hata ekranında istek numarasını gösterebilsin; yönetim paneli de her
    # cevapta süresi uzatılmış panel token'ını okuyabilsin (bkz. core/security.py "Panel oturumu").
    expose_headers=["X-Request-ID", "X-Staff-Token"],
)
# Her isteği kaydeder (core/logs.py). CORS'tan sonra eklendiği için dışta kalır: CORS'un
# reddettiği istekler de kayda geçer.
app.add_middleware(RequestLogMiddleware)

# Bütün HTTP uçları /api/v1 altında. İleride uyumsuz bir değişiklik gerekirse /api/v2
# açılır; eski mobil uygulama sürümleri /api/v1 ile çalışmaya devam eder.
api_v1 = APIRouter(prefix="/api/v1")
for module in (
    auth, users, rooms, activities, economy, store, engagement, agency, admin, conversations, social, content,
    diagnostics, moments, calls, hosts, media, dealers, music, fun, games,
):
    api_v1.include_router(module.router)
app.include_router(api_v1)

# WebSocket: /ws/rooms/{room_id}
app.include_router(room_socket.router)
app.include_router(user_socket.router)


@app.get("/health", tags=["system"])
async def health() -> dict:
    """Sunucu ayakta mı? Yük dengeleyici (load balancer) bu adresi yoklar."""
    return {"status": "ok"}


class NoCacheStaticFiles(StaticFiles):
    """
    Web sayfası dosyalarını sunar; tarayıcıya "her açılışta yeni sürüm var mı diye sor" der.

    Neden? Build adımımız yok, dosya adları sürüm taşımıyor. Önbellek serbest kalırsa
    yeni bir yayından sonra tarayıcı eski ve yeni JS dosyalarını karıştırıp boş sayfa
    gösterebiliyor. "no-cache" dosyayı yine önbellekte tutar ama kullanmadan önce sunucuya
    sorar; dosya değişmediyse sunucu kısa bir "304 değişmedi" cevabı döner (hızlı).
    """

    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        response.headers["X-Content-Type-Options"] = "nosniff"
        return response


# En sonda bağlanır: /api ve /ws yolları önce eşleşsin, geri kalan her şey sayfa dosyasıdır.
if settings.frontend_dir:
    app.mount("/", NoCacheStaticFiles(directory=Path(settings.frontend_dir), html=True), name="frontend")


if __name__ == "__main__":
    # access_log=False: istek kayıtlarını uvicorn değil RequestLogMiddleware yazar (çift satır olmasın).
    uvicorn.run("app.main:app", host=settings.host, port=settings.port, access_log=False)
