"""
Bilardo fiziği (saf Python, sunucuda). Bir vuruşu baştan sona hesaplar ve topların kare kare yerini döner.

NEDEN SUNUCUDA? İki oyuncunun ekranında topların AYNI yere gitmesi gerekir. Her tarayıcı kendisi
hesaplasaydı küçük yuvarlama farkları birkaç bant sonra bambaşka bir sonuca dönerdi; üstelik hileci
istemci "top cebe girdi" diyebilirdi. Sunucu hesaplar, kare listesini (saniyede 30 kare) iki ekrana da
gönderir; ekranlar yalnızca oynatır.

BİRİMLER: milimetre ve saniye. Masa 9 ft (oyun alanı 2540 × 1270 mm), top yarıçapı 28.5 mm.
Koordinat: sol üst köşe (0, 0), x sağa, y aşağı.

MODEL (oyun için sadeleştirilmiş, gerçeğe yakın):
- Yuvarlanma sürtünmesi: hız her adımda sabit bir miktar + hızla orantılı bir miktar azalır.
- Top-top çarpışması: eşit kütleli neredeyse esnek çarpışma (çarpışma doğrultusundaki hız paylaşılır).
- Bant: hız bantta yansır ve bir kısmını kaybeder; yan falso (sağ/sol) banttan sonra açıyı değiştirir.
- Üst/alt falso (takip/geri çekme): beyaz ilk topa çarptığında beyaza vuruş yönünde ek hız verilir
  (takip ileri, geri çekme geri).
- Cep: topun merkezi cebin ağzındaki yakalama çemberine girerse düşer. Cep ağızlarında bant yoktur.
"""
import math

W, H = 2540.0, 1270.0
R = 28.5
FPS = 30
MAX_SECONDS = 16.0
MIN_SPEED, MAX_SPEED = 350.0, 7600.0     # vuruş gücü 0 → 1 (mm/sn)

DECEL = 210.0          # sabit yavaşlama (mm/sn²)
DRAG = 0.42            # hızla orantılı yavaşlama (1/sn)
STOP = 6.0             # bunun altındaki hız = durdu
E_BALL = 0.94          # top-top esneklik
E_RAIL = 0.78          # bant esneklik
FOLLOW = 0.55          # takip/geri çekme gücü
SIDE = 0.28            # yan falsonun banttaki etkisi

CORNER_JAW = 82.0      # köşe cebinin ağzı (bu bölgede bant yok)
SIDE_JAW = 58.0        # orta cebin ağzının yarısı
CORNER_CAPTURE = 70.0
SIDE_CAPTURE = 56.0
CORNERS = [(0.0, 0.0), (W, 0.0), (0.0, H), (W, H)]
SIDES = [(W / 2, -16.0), (W / 2, H + 16.0)]
POCKETS = [(0.0, 0.0), (W / 2, 0.0), (W, 0.0), (0.0, H), (W / 2, H), (W, H)]  # bot ve istemci için


def _in_corner_jaw(a: float, length: float) -> bool:
    return a < CORNER_JAW or a > length - CORNER_JAW


def simulate(balls: list, speed: float, angle: float, spin: tuple[float, float] = (0.0, 0.0),
             record: bool = True, max_seconds: float = MAX_SECONDS) -> dict:
    """
    `balls`: 16 öğe, her biri [x, y] ya da None (masada yok); 0 = beyaz.
    Dönüş: son yerler, kareler, olaylar (ses için), ilk değilen top, cebe girenler, bant bilgisi.
    """
    n = len(balls)
    px = [b[0] if b else 0.0 for b in balls]
    py = [b[1] if b else 0.0 for b in balls]
    on = [b is not None for b in balls]
    vx = [0.0] * n
    vy = [0.0] * n
    vx[0] = math.cos(angle) * speed
    vy[0] = math.sin(angle) * speed
    side, follow = spin
    shot_dir = (math.cos(angle), math.sin(angle))
    first_hit = None
    pocketed: list[int] = []
    rail_after = False
    frames: list[list[int]] = []
    events: list[list] = []
    t = 0.0
    next_frame = 0.0

    def snapshot():
        row = []
        for i in range(n):
            row.extend((round(px[i]), round(py[i])) if on[i] else (-1, -1))
        frames.append(row)

    def event(kind: str, ball: int, strength: float):
        if record:
            events.append([len(frames), kind, ball, round(min(1.0, strength), 2)])

    while t < max_seconds:
        moving = [i for i in range(n) if on[i] and (vx[i] or vy[i])]
        if not moving:
            break
        vmax = max(math.hypot(vx[i], vy[i]) for i in moving)
        dt = min(1 / 240, R * 0.4 / vmax)
        for i in moving:
            px[i] += vx[i] * dt
            py[i] += vy[i] * dt
            s = math.hypot(vx[i], vy[i])
            ns = s - (DECEL + DRAG * s) * dt
            if ns <= STOP:
                vx[i] = vy[i] = 0.0
            else:
                k = ns / s
                vx[i] *= k
                vy[i] *= k
        # Top-top çarpışması (en az biri hareket ediyorsa)
        active = [i for i in range(n) if on[i]]
        moving_set = set(moving)
        for a_idx, i in enumerate(active):
            for j in active[a_idx + 1:]:
                if i not in moving_set and j not in moving_set:
                    continue
                dx = px[j] - px[i]
                if dx > 2 * R or dx < -2 * R:
                    continue
                dy = py[j] - py[i]
                d2 = dx * dx + dy * dy
                if d2 >= 4 * R * R or d2 == 0:
                    continue
                d = math.sqrt(d2)
                nx, ny = dx / d, dy / d
                rel = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny
                overlap = (2 * R - d) / 2
                px[i] -= nx * overlap
                py[i] -= ny * overlap
                px[j] += nx * overlap
                py[j] += ny * overlap
                if rel <= 0:
                    continue
                cue_speed = math.hypot(vx[0], vy[0]) if 0 in (i, j) else 0.0
                imp = (1 + E_BALL) / 2 * rel
                vx[i] -= imp * nx
                vy[i] -= imp * ny
                vx[j] += imp * nx
                vy[j] += imp * ny
                event("hit", j if i == 0 else i, rel / 4000)
                if first_hit is None and 0 in (i, j):
                    first_hit = j if i == 0 else i
                    if follow:
                        # Takip/geri çekme: beyaz, çarpmadan önceki hızının bir kısmı kadar vuruş yönünde gider
                        vx[0] += shot_dir[0] * follow * FOLLOW * cue_speed
                        vy[0] += shot_dir[1] * follow * FOLLOW * cue_speed
        # Bantlar ve cepler
        for i in range(n):
            if not on[i]:
                continue
            x, y = px[i], py[i]
            # Cep
            caught = any((x - cx) ** 2 + (y - cy) ** 2 < CORNER_CAPTURE ** 2 for cx, cy in CORNERS) or \
                any((x - cx) ** 2 + (y - cy) ** 2 < SIDE_CAPTURE ** 2 for cx, cy in SIDES)
            if caught or x < -R or x > W + R or y < -R or y > H + R:
                on[i] = False
                vx[i] = vy[i] = 0.0
                pocketed.append(i)
                event("pocket", i, 1.0)
                continue
            hit_rail = False
            if x < R and not _in_corner_jaw(y, H):
                px[i] = 2 * R - x
                vx[i] = -vx[i] * E_RAIL
                vy[i] += side * SIDE * abs(vx[i]) if i == 0 else 0.0
                hit_rail = True
            elif x > W - R and not _in_corner_jaw(y, H):
                px[i] = 2 * (W - R) - x
                vx[i] = -vx[i] * E_RAIL
                vy[i] -= side * SIDE * abs(vx[i]) if i == 0 else 0.0
                hit_rail = True
            if y < R and not _in_corner_jaw(x, W) and abs(x - W / 2) > SIDE_JAW:
                py[i] = 2 * R - y
                vy[i] = -vy[i] * E_RAIL
                vx[i] -= side * SIDE * abs(vy[i]) if i == 0 else 0.0
                hit_rail = True
            elif y > H - R and not _in_corner_jaw(x, W) and abs(x - W / 2) > SIDE_JAW:
                py[i] = 2 * (H - R) - y
                vy[i] = -vy[i] * E_RAIL
                vx[i] += side * SIDE * abs(vy[i]) if i == 0 else 0.0
                hit_rail = True
            if hit_rail:
                if first_hit is not None:
                    rail_after = True
                if i == 0:
                    side *= 0.5                    # falso her bantta azalır
                event("rail", i, math.hypot(vx[i], vy[i]) / 4000)
        t += dt
        if record and t >= next_frame:
            snapshot()
            next_frame += 1 / FPS
    if record:
        snapshot()
    final = [[round(px[i], 1), round(py[i], 1)] if on[i] else None for i in range(n)]
    return {"balls": final, "frames": frames, "events": events, "first_hit": first_hit,
            "pocketed": pocketed, "rail_after": rail_after, "seconds": round(t, 2)}
