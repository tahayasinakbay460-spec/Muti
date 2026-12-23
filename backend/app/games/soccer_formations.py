"""
Parmak Futbolu dizilişleri: hazır düzenler ve oyuncunun kendi kurduğu düzenin denetimi.

KOORDİNAT: oyuncunun KENDİ gözünden. `x` soldan sağa (0-1000), `y` kendi kale çizgisinden ileriye doğru uzaklık.
Böylece aynı diziliş iki oyuncu için de aynı görünür; sahaya koyarken `place` doğru yarıya çevirir.

HAZIR DÜZENLER NASIL SEÇİLDİ? (2026-12-23) Adaylar birbirine karşı simüle edildi, kaleyi en iyi kapatanlar kaldı.
Ortadaki ikili (375 / 625, y 300) topun kaleye doğrudan yolunu, yan pullar bant yolunu keser. Santradan direkt golü
diziliş tek başına önleyemez; onu "santrada kaleler kapalı" kuralı önler (bkz. `soccer.py`).

`frontend/js/games/soccer-formation.js` aynı listeyi ve kuralları taşır (test ikisini karşılaştırır).
"""
import math

from app.games.base import InvalidMove
from app.games.soccer_physics import H, RP, W

PRESETS: dict[str, list[tuple[int, int]]] = {
    "box": [(500, 110), (375, 300), (625, 300), (270, 600), (730, 600)],
    "wings": [(500, 110), (375, 300), (625, 300), (150, 520), (850, 520)],
    "attack": [(500, 110), (375, 300), (625, 300), (250, 680), (750, 680)],
    "diagonal": [(500, 110), (375, 300), (625, 300), (250, 560), (700, 640)],
    "chain": [(500, 100), (200, 300), (400, 300), (600, 300), (800, 300)],
    "twin": [(400, 110), (600, 110), (500, 330), (280, 600), (720, 600)],
    "hammer": [(500, 110), (375, 300), (625, 300), (375, 560), (625, 560)],
}

MIN_GAP = 138               # iki pulun merkezleri arası en az (iç içe geçmesinler)
BALL_GAP = 210              # santradaki topa en az uzaklık
BOX_W, BOX_H = 780, 270     # ceza sahası (ekrandaki çizgiyle aynı)
MAX_IN_BOX = 2              # kalenin önüne duvar örülmesin: ceza sahasında en fazla iki pul


def clean_formation(raw) -> list[list[int]]:
    """İstemciden gelen beş yeri denetler (istemciye güvenilmez). Kurala aykırıysa InvalidMove."""
    if not isinstance(raw, list) or len(raw) != 5:
        raise InvalidMove("bad_formation", "Dizilişte 5 pul olmalı.")
    spots = []
    for spot in raw:
        if not isinstance(spot, list) or len(spot) != 2 or any(
            isinstance(v, bool) or not isinstance(v, int | float) or not math.isfinite(v) for v in spot
        ):
            raise InvalidMove("bad_formation", "Geçersiz diziliş.")
        x, y = round(spot[0]), round(spot[1])
        if not (RP <= x <= W - RP and RP <= y <= H / 2 - RP):
            raise InvalidMove("bad_formation", "Pullar kendi yarı sahanda olmalı.")
        if math.dist((x, y), (W / 2, H / 2)) < BALL_GAP:
            raise InvalidMove("bad_formation", "Pullar topa bu kadar yakın başlayamaz.")
        if any(math.dist((x, y), other) < MIN_GAP for other in spots):
            raise InvalidMove("bad_formation", "Pullar üst üste gelemez.")
        spots.append([x, y])
    if sum(abs(x - W / 2) < BOX_W / 2 and y < BOX_H for x, y in spots) > MAX_IN_BOX:
        raise InvalidMove("bad_formation", "Ceza sahasında en fazla 2 pul durabilir.")
    return spots


def place(formation: list, seat: int) -> list[list[float]]:
    """Dizilişi sahaya koyar: 0. oyuncu alt yarıda, 1. oyuncu üstte (180° çevrilmiş)."""
    return [[x, H - y] if seat == 0 else [W - x, y] for x, y in formation]
