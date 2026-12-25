"""
Uygulama geneli yönetim paneli: /api/v1/admin/...

Her uç iki şey ister (bkz. core/deps.py Staff):
  - Panel oturumu: `POST /admin/session` ile şifre girilerek alınan `X-Staff-Token`.
  - Rolün o işleme yetkisi (bkz. core/permissions.py). `recent_auth=True` olan kritik işlemlerde
    şifrenin son birkaç dakikada girilmiş olması da gerekir.
"""
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.core.deps import CurrentStaff, CurrentUser, DbSession, Staff, require_recent_auth
from app.core.errors import ForbiddenError
from app.core.ratelimit import limit_auth_attempts
from app.core.uploads import read_limited_body
from app.schemas.admin import (
    AdminConversationOut, AdminMessageOut, AdminReportOut, AdminRoomOut, AdminStats, AdminTransactionOut, AdminUserOut,
    AgencyCreateRequest, AgencyOut, AgencySettlementOut, AgencySettleRequest, BalanceAdjustRequest, BalanceAdjustResult, BanRequest, BroadcastRequest,
    BroadcastResult, CatalogEntryEffectOut, CatalogEntryEffectUpdate, CatalogGiftOut, CatalogGiftUpdate, CatalogPackageOut, CatalogPackageUpdate, FinanceSummary, TopupSummary,
    GrantVipRequest, ReportResolveRequest, StaffActionOut, StaffMemberOut, StaffRoleUpdate, StaffSessionOut,
    StaffSessionRequest,
)
from app.schemas.animation import AnimationAdminOut, AnimationDisplay, AnimationUpdate
from app.schemas.dealer import (
    DealerAdminDetail, DealerAdminOut, DealerCreateRequest, DealerStockRequest, DealerUpdateRequest,
)
from app.schemas.economy import RevenueRates
from app.schemas.engagement import AdminEventOut, EventWrite
from app.schemas.settings import AppearanceSettings, MessageSettings, PerkOption, VipSettings, VipSettingsOut
from app.schemas.host import HostApplicationAdminOut, HostReviewRequest, HostRevokeRequest
from app.routers.economy import IdempotencyKey
from app.services import (
    admin_service, agency_service, animation_service, dealer_service, event_service, host_service, revenue_service, settings_service,
    staff_service, vip_service,
)

router = APIRouter(prefix="/admin", tags=["admin"])


# ── Panel oturumu ─────────────────────────────────────────────────────────────

@router.post("/session", response_model=StaffSessionOut, dependencies=[Depends(limit_auth_attempts)])
async def start_session(data: StaffSessionRequest, user: CurrentUser):
    """Şifreyi yeniden doğrular, panel token'ı verir. Kritik işlemden önce de çağrılır."""
    return await staff_service.start_session(user, data.password)


@router.get("/session", response_model=StaffSessionOut)
async def get_session(staff: CurrentStaff):
    """Açık panel oturumunun rolü ve yetkileri (sayfa yenilenince menüyü çizmek için)."""
    return staff_service.session_out(staff.user, staff.auth_time)


# ── Özet ve şikâyetler ────────────────────────────────────────────────────────

@router.get("/stats", response_model=AdminStats)
async def get_stats(_staff: Staff("dashboard.view"), db: DbSession):
    return await admin_service.get_stats(db)


@router.get("/reports", response_model=list[AdminReportOut])
async def list_reports(
    _staff: Staff("reports.manage"), db: DbSession,
    status_filter: Annotated[Literal["open", "closed"], Query(alias="status")] = "open",
):
    return await admin_service.list_reports(db, status_filter)


@router.post("/reports/{report_id}/resolve", status_code=status.HTTP_204_NO_CONTENT)
async def resolve_report(report_id: int, data: ReportResolveRequest, staff: Staff("reports.manage"), db: DbSession):
    """Aynı hedef hakkındaki bütün açık şikâyetler aynı kararla kapanır."""
    # Şikâyetten ban/oda kapatma, doğrudan yapılanla aynı yetkiyi ister.
    needed = {"ban_user": "users.ban", "close_room": "rooms.manage"}.get(data.action)
    if needed and not staff.can(needed):
        raise ForbiddenError("Rolünün bu karara yetkisi yok.", code="permission_denied")
    if data.action == "ban_user":
        require_recent_auth(staff)
    await admin_service.resolve_report(db, staff.user.id, report_id, data.action, data.note)


# ── Kullanıcılar ──────────────────────────────────────────────────────────────

@router.get("/users", response_model=list[AdminUserOut])
async def search_users(
    _staff: Staff("users.view"), db: DbSession, query: Annotated[str, Query(max_length=60)] = "",
    sort: Literal["newest", "richest", "reported"] = "newest",
):
    """Ad, kullanıcı adı, e-posta ya da ID ile arar; banlı kullanıcılar da listelenir."""
    return await admin_service.search_users(db, query, sort)


@router.get("/users/{user_id}", response_model=AdminUserOut)
async def get_user(user_id: int, _staff: Staff("users.view"), db: DbSession):
    return await admin_service.get_user_detail(db, user_id)


@router.post("/users/{user_id}/ban", response_model=AdminUserOut)
async def ban_user(user_id: int, data: BanRequest, staff: Staff("users.ban", recent_auth=True), db: DbSession):
    """Anında etkili: oturumlar kapanır, açık bağlantılar kesilir."""
    return await admin_service.ban_user(db, staff.user.id, user_id, data.reason)


@router.delete("/users/{user_id}/ban", response_model=AdminUserOut)
async def unban_user(user_id: int, staff: Staff("users.ban", recent_auth=True), db: DbSession):
    return await admin_service.unban_user(db, staff.user.id, user_id)


@router.post("/users/{user_id}/balance", response_model=BalanceAdjustResult)
async def adjust_balance(
    user_id: int, data: BalanceAdjustRequest, staff: Staff("users.balance", recent_auth=True), db: DbSession,
):
    """Bakiye düzeltmesi (+ ekler, - düşer). Para defterine `admin_adjustment` olarak yazılır."""
    return await admin_service.adjust_balance(db, staff.user.id, user_id, data.currency, data.amount, data.reason)


@router.post("/users/{user_id}/vip", response_model=AdminUserOut)
async def grant_vip(user_id: int, data: GrantVipRequest, staff: Staff("users.vip", recent_auth=True), db: DbSession):
    """Ücretsiz VIP verir (üyelik eşyalarıyla); para hareketi yok."""
    return await admin_service.grant_vip(db, staff.user.id, user_id, data.level, data.days)


# ── Ayarlar: VIP ve ücretli mesaj ─────────────────────────────────────────────

def _vip_settings_out() -> VipSettingsOut:
    return VipSettingsOut(settings=settings_service.vip(),
                          perk_options=[PerkOption(id=perk, label=label) for perk, label in vip_service.PERK_LABELS.items()])


@router.get("/settings/vip", response_model=VipSettingsOut)
async def get_vip_settings(_staff: Staff("vip.manage")):
    return _vip_settings_out()


@router.put("/settings/vip", response_model=VipSettingsOut)
async def update_vip_settings(data: VipSettings, staff: Staff("vip.manage", recent_auth=True), db: DbSession):
    """Hemen geçerli olur. Var olan üyelerin kazandığı seviye düşmez; puan eşiği yalnızca sonraki yükselişleri etkiler."""
    await settings_service.save(db, staff.user.id, "vip", data)
    return _vip_settings_out()


@router.get("/settings/messages", response_model=MessageSettings)
async def get_message_settings(_staff: Staff("messages.pricing")):
    return settings_service.messages()


@router.put("/settings/messages", response_model=MessageSettings)
async def update_message_settings(data: MessageSettings, staff: Staff("messages.pricing", recent_auth=True), db: DbSession):
    """Yayıncıya mesaj ücreti (0 = ücretsiz) ve ilk kaç mesajın ücretsiz olduğu."""
    await settings_service.save(db, staff.user.id, "messages", data)
    return settings_service.messages()


@router.get("/settings/appearance", response_model=AppearanceSettings)
async def get_appearance(_staff: Staff("appearance.manage")):
    return settings_service.appearance()


@router.put("/settings/appearance", response_model=AppearanceSettings)
async def update_appearance(data: AppearanceSettings, staff: Staff("appearance.manage", recent_auth=True), db: DbSession):
    """Uygulamanın renk teması; kullanıcılar uygulamayı bir sonraki açışta görür."""
    await settings_service.save(db, staff.user.id, "appearance", data)
    return settings_service.appearance()


# ── Odalar ve mesajlar ────────────────────────────────────────────────────────

@router.get("/rooms", response_model=list[AdminRoomOut])
async def list_rooms(_staff: Staff("rooms.manage"), db: DbSession):
    return await admin_service.list_rooms(db)


@router.delete("/rooms/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
async def close_room(room_id: int, staff: Staff("rooms.manage"), db: DbSession):
    await admin_service.close_room(db, staff.user.id, room_id, reason="admin_panel")


@router.delete("/rooms/{room_id}/camera", status_code=status.HTTP_204_NO_CONTENT)
async def stop_room_camera(room_id: int, staff: Staff("rooms.manage"), db: DbSession):
    """Kameralı yayını anında kapatır; oda açık kalır, yayıncıya bildirim gider."""
    await admin_service.stop_camera(db, staff.user.id, room_id)


@router.get("/conversations", response_model=list[AdminConversationOut])
async def list_conversations(
    _staff: Staff("messages.read"), db: DbSession, user_id: int | None = None, before_id: int | None = None,
):
    """DEMO: personel bütün özel sohbetleri görebiliyor (bkz. admin_service notu)."""
    return await admin_service.list_conversations(db, user_id, before_id)


@router.get("/conversations/{conversation_id}/messages", response_model=list[AdminMessageOut])
async def get_conversation_messages(conversation_id: int, staff: Staff("messages.read"), db: DbSession):
    """Her görüntüleme denetim kaydına ve personel işlem kaydına yazılır."""
    return await admin_service.conversation_messages(db, staff.user.id, conversation_id)


@router.get("/rooms/{room_id}/messages", response_model=list[AdminMessageOut])
async def get_room_messages(room_id: int, staff: Staff("messages.read"), db: DbSession, before_id: int | None = None):
    """Oda sohbet geçmişi (odadan silinenler de, `deleted_at` dolu). Görüntüleme kayda yazılır."""
    return await admin_service.room_messages(db, staff.user.id, room_id, before_id)


# ── Finans ────────────────────────────────────────────────────────────────────

@router.get("/finance", response_model=FinanceSummary)
async def get_finance(_staff: Staff("finance.view"), db: DbSession, days: Annotated[int, Query(ge=1, le=90)] = 14):
    """Son günlerin coin satışı, hediye, VIP, mağaza ve yeni kullanıcı serileri; en iyiler."""
    return await admin_service.finance_summary(db, days)


@router.get("/finance/topups", response_model=TopupSummary)
async def get_topups(_staff: Staff("finance.view"), db: DbSession, days: Annotated[int, Query(ge=1, le=365)] = 30):
    """Kim, hangi ülkeden, ne kadar coin yükledi."""
    return await admin_service.topup_summary(db, days)


@router.get("/transactions", response_model=list[AdminTransactionOut])
async def list_transactions(
    _staff: Staff("finance.view"), db: DbSession, type: str | None = None, user_id: int | None = None,
    before_id: int | None = None, limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    return await admin_service.list_transactions(db, type, user_id, before_id, limit)


# ── Katalog, ajans, duyuru ────────────────────────────────────────────────────

@router.get("/catalog/gifts", response_model=list[CatalogGiftOut])
async def list_catalog_gifts(_staff: Staff("catalog.manage"), db: DbSession):
    return await admin_service.list_catalog_gifts(db)


@router.patch("/catalog/gifts/{gift_id}", response_model=CatalogGiftOut)
async def update_gift(gift_id: int, data: CatalogGiftUpdate, staff: Staff("catalog.manage", recent_auth=True), db: DbSession):
    return await admin_service.update_gift(db, staff.user.id, gift_id, data)


@router.get("/catalog/entry-effects", response_model=list[CatalogEntryEffectOut])
async def list_entry_effects(_staff: Staff("catalog.manage"), db: DbSession):
    return await admin_service.list_entry_effects(db)


@router.patch("/catalog/entry-effects/{item_id}", response_model=CatalogEntryEffectOut)
async def update_entry_effect(
    item_id: int, data: CatalogEntryEffectUpdate, staff: Staff("catalog.manage"), db: DbSession,
):
    return await admin_service.update_entry_effect(db, staff.user.id, item_id, data)


# ── Animasyonlar (Lottie / SVGA + isteğe bağlı mp3) ───────────────────────────
# Yüklemeler form değil: gövde dosyanın kendisidir (bkz. core/uploads.py). Biçim içerikten tanınır.

async def _animation_body(request: Request) -> bytes:
    return await read_limited_body(
        request, animation_service.MAX_FILE_BYTES, "Animasyon dosyası en fazla 3 MB olabilir.", "invalid_animation",
    )


@router.get("/animations", response_model=list[AnimationAdminOut])
async def list_animations(_staff: Staff("catalog.manage"), db: DbSession):
    return await animation_service.list_animations(db)


@router.post("/animations", response_model=AnimationAdminOut, status_code=status.HTTP_201_CREATED)
async def create_animation(
    request: Request, staff: Staff("catalog.manage"), db: DbSession,
    name: Annotated[str, Query(min_length=1, max_length=60)],
    display: Annotated[AnimationDisplay, Query()] = "fullscreen",
):
    return await animation_service.create(db, staff.user, name, display, await _animation_body(request))


@router.patch("/animations/{animation_id}", response_model=AnimationAdminOut)
async def update_animation(animation_id: int, data: AnimationUpdate, staff: Staff("catalog.manage"), db: DbSession):
    return await animation_service.update(db, staff.user, animation_id, data)


@router.put("/animations/{animation_id}/file", response_model=AnimationAdminOut)
async def replace_animation_file(animation_id: int, request: Request, staff: Staff("catalog.manage"), db: DbSession):
    return await animation_service.replace_file(db, staff.user, animation_id, await _animation_body(request))


@router.put("/animations/{animation_id}/sound", response_model=AnimationAdminOut)
async def set_animation_sound(animation_id: int, request: Request, staff: Staff("catalog.manage"), db: DbSession):
    data = await read_limited_body(
        request, animation_service.MAX_SOUND_BYTES, "Ses dosyası en fazla 600 KB olabilir.", "invalid_animation",
    )
    return await animation_service.set_sound(db, staff.user, animation_id, data)


@router.delete("/animations/{animation_id}/sound", response_model=AnimationAdminOut)
async def remove_animation_sound(animation_id: int, staff: Staff("catalog.manage"), db: DbSession):
    return await animation_service.set_sound(db, staff.user, animation_id, None)


@router.delete("/animations/{animation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_animation(animation_id: int, staff: Staff("catalog.manage", recent_auth=True), db: DbSession):
    await animation_service.delete(db, staff.user, animation_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/catalog/packages", response_model=list[CatalogPackageOut])
async def list_catalog_packages(_staff: Staff("catalog.manage"), db: DbSession):
    return await admin_service.list_catalog_packages(db)


@router.patch("/catalog/packages/{package_id}", response_model=CatalogPackageOut)
async def update_package(
    package_id: int, data: CatalogPackageUpdate, staff: Staff("catalog.manage", recent_auth=True), db: DbSession,
):
    return await admin_service.update_package(db, staff.user.id, package_id, data)


@router.get("/agencies", response_model=list[AgencyOut])
async def list_agencies(_staff: Staff("agencies.manage"), db: DbSession):
    return await agency_service.list_agencies(db)


@router.post("/agencies", response_model=AgencyOut, status_code=status.HTTP_201_CREATED)
async def create_agency(data: AgencyCreateRequest, staff: Staff("agencies.manage"), db: DbSession):
    return await admin_service.create_agency(db, staff.user.id, data.name, data.owner_id, data.commission_percent)


@router.post("/broadcast", response_model=BroadcastResult)
async def broadcast(data: BroadcastRequest, staff: Staff("broadcast.send", recent_auth=True), db: DbSession):
    """Bütün aktif kullanıcılara sistem bildirimi."""
    return await admin_service.broadcast(db, staff.user.id, data.text)


# ── Personel ──────────────────────────────────────────────────────────────────

@router.get("/staff", response_model=list[StaffMemberOut])
async def list_staff(_staff: Staff("staff.manage"), db: DbSession):
    return await staff_service.list_staff(db)


@router.put("/staff/{user_id}", response_model=StaffMemberOut | None)
async def set_staff_role(
    user_id: int, data: StaffRoleUpdate, staff: Staff("staff.manage", recent_auth=True), db: DbSession,
):
    """Rol verir ya da değiştirir; `role: null` panel erişimini kaldırır (yanıt null)."""
    return await staff_service.set_role(db, staff.user, user_id, data.role)


@router.get("/staff/actions", response_model=list[StaffActionOut])
async def list_staff_actions(
    _staff: Staff("staff.audit"), db: DbSession, actor_id: int | None = None, before_id: int | None = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 50,
):
    """Personel işlem kaydı: kim, ne zaman, kime, ne yaptı (yeniden eskiye)."""
    return await staff_service.list_actions(db, actor_id, before_id, limit)


# ── Yayıncı başvuruları ───────────────────────────────────────────────────────

@router.get("/host-applications", response_model=list[HostApplicationAdminOut])
async def list_host_applications(
    _staff: Staff("hosts.review"), db: DbSession,
    status_filter: Annotated[Literal["pending", "approved", "rejected"], Query(alias="status")] = "pending",
):
    return await host_service.list_applications(db, status_filter)


@router.post("/host-applications/{application_id}/review", response_model=HostApplicationAdminOut)
async def review_host_application(application_id: int, data: HostReviewRequest, staff: Staff("hosts.review"), db: DbSession):
    """Başvuruyu onaylar ya da reddeder (ret sebebi kişiye bildirilir)."""
    return await host_service.review(db, staff.user.id, application_id, data.approve, data.note)


@router.post("/hosts/{user_id}/revoke", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_host(user_id: int, data: HostRevokeRequest, staff: Staff("hosts.review"), db: DbSession):
    """Yayıncılığı geri alır; kişi ajansından da çıkar."""
    await host_service.revoke(db, staff.user.id, user_id, data.note)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ── Ajans ay sonu komisyonu ───────────────────────────────────────────────────

@router.get("/agency-settlements", response_model=list[AgencySettlementOut])
async def agency_settlements(
    _staff: Staff("agencies.settle"), db: DbSession,
    month: Annotated[str | None, Query(pattern=r"^\d{4}-(0[1-9]|1[0-2])$")] = None,
):
    """Seçilen ayda her ajansın komisyon durumu (varsayılan: geçen ay)."""
    return await agency_service.month_overview(db, month or agency_service.last_month())


@router.post("/agencies/{agency_id}/settle", response_model=AgencySettlementOut)
async def settle_agency(agency_id: int, data: AgencySettleRequest, staff: Staff("agencies.settle", recent_auth=True), db: DbSession):
    """Ajansın bitmiş bir ayını kapatır ve komisyonu ajans sahibine elmas olarak öder (her ay bir kez)."""
    return await agency_service.settle_month(db, staff.user.id, agency_id, data.month)


# ── Gelir oranları ve coin bayileri ───────────────────────────────────────────

@router.get("/economy/rates", response_model=RevenueRates)
async def revenue_rates(_staff: Staff("finance.view")):
    """Yayıncı / ajans payları ve coin fiyatı (.env'den; değiştirmek için sunucu ayarı + yeniden başlatma)."""
    return revenue_service.rates()


@router.get("/dealers", response_model=list[DealerAdminOut])
async def list_dealers(_staff: Staff("dealers.manage"), db: DbSession):
    return await dealer_service.list_dealers(db)


@router.post("/dealers", response_model=DealerAdminDetail, status_code=status.HTTP_201_CREATED)
async def create_dealer(data: DealerCreateRequest, staff: Staff("dealers.manage", recent_auth=True), db: DbSession):
    return await dealer_service.create_dealer(db, staff.user.id, data.user_id, data.daily_limit, data.note)


@router.get("/dealers/{user_id}", response_model=DealerAdminDetail)
async def get_dealer(user_id: int, _staff: Staff("dealers.manage"), db: DbSession):
    return await dealer_service.dealer_detail(db, user_id)


@router.patch("/dealers/{user_id}", response_model=DealerAdminDetail)
async def update_dealer(user_id: int, data: DealerUpdateRequest, staff: Staff("dealers.manage", recent_auth=True), db: DbSession):
    """Askıya alma (`status: suspended`) anında etkili: bayi bir sonraki satışta reddedilir."""
    return await dealer_service.update_dealer(db, staff.user.id, user_id, data.status, data.daily_limit, data.note)


@router.post("/dealers/{user_id}/stock", response_model=DealerAdminDetail)
async def load_dealer_stock(
    user_id: int, data: DealerStockRequest, staff: Staff("dealers.manage", recent_auth=True), db: DbSession,
    idempotency_key: IdempotencyKey = None,
):
    """Bayinin bize yaptığı ödemeyi (kuruş + dekont no) kaydeder ve stoğu yükler. Eksi = stoktan geri alma."""
    return await dealer_service.load_stock(
        db, staff.user.id, user_id, data.coins, data.paid_kurus, data.payment_ref, idempotency_key,
    )


# ── Etkinlikler (kampanyalar) ─────────────────────────────────────────────────

@router.get("/events", response_model=list[AdminEventOut])
async def list_events(_staff: Staff("events.manage"), db: DbSession):
    return await event_service.admin_list(db)


@router.post("/events", response_model=AdminEventOut, status_code=status.HTTP_201_CREATED)
async def create_event(data: EventWrite, staff: Staff("events.manage", recent_auth=True), db: DbSession):
    """Ödüllü etkinlik açar. Ödüller etkinlik bitince sunucunun dakikalık işiyle bir kez dağıtılır."""
    return await event_service.admin_create(db, staff.user.id, data)


@router.put("/events/{event_id}", response_model=AdminEventOut)
async def update_event(event_id: int, data: EventWrite, staff: Staff("events.manage", recent_auth=True), db: DbSession):
    return await event_service.admin_update(db, staff.user.id, event_id, data)


@router.delete("/events/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_event(event_id: int, staff: Staff("events.manage", recent_auth=True), db: DbSession):
    await event_service.admin_delete(db, staff.user.id, event_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/reward-items")
async def list_reward_items(_staff: Staff("events.manage"), db: DbSession):
    """Etkinlik ödülü olarak seçilebilecek eşyalar (satılanlar + yalnızca ödül olanlar)."""
    return await admin_service.list_reward_items(db)
