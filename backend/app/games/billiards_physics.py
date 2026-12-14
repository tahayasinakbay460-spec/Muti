"""
Bilardo fiziği (saf Python, sunucuda). Bir vuruşu baştan sona hesaplar ve topların kare kare yerini döner.

NEDEN SUNUCUDA? İki oyuncunun ekranında topların AYNI yere gitmesi gerekir. Her tarayıcı kendisi
hesaplasaydı küçük yuvarlama farkları birkaç bant sonra bambaşka bir sonuca dönerdi; üstelik hileci
istemci "top cebe girdi" diyebilirdi. Sunucu hesaplar, kare listesini iki ekrana da gönderir; ekranlar
yalnızca oynatır.

BİRİMLER: milimetre ve saniye. Oyun alanı 2540 × 1270 mm (9 ft masa). Top yarıçapı gerçekte 28.5 mm;
telefonda rahat görülsün diye 37 mm (cepler de aynı oranda büyük). Koordinat: sol üst köşe (0, 0), x sağa, y aşağı.

TEMPO: Hızlar ve sürtünmeler gerçeğin yaklaşık 1,4 / 2 katıdır. Gerçek masa küçük ekranda ağır çekim gibi
görünüyordu; ikisi birlikte artınca toplar aynı yolu gider ama daha çabuk. Son sürünme de kısa kesilir (`STOP`).

MODEL (2026-12-13'te yenilendi; gerçek topun davranışı):
- KAYMA → YUVARLANMA: İstekayla tam ortadan vurulan top önce çuhada kayar, sürtünme onu döndürür, dönüşü
  hızına yetişince yuvarlanmaya başlar. `roll` = topun dönüşünün karşılık geldiği hız. `roll` ile hız aynıysa
  top yuvarlanıyordur; farklıysa aradaki fark sürtünmeyle kapanır. Takip (üstten vuruş) ve geri çekme (alttan
  vuruş) için ayrı kural yoktur: top çarpınca hızını verir ama dönüşü kalır, dönüş onu ileri ya da geri taşır.
- Top-top: eşit kütleli, neredeyse esnek çarpışma; toplar tam değdikleri ana geri sarılır (yoksa kesme
  atışlarda açı kayar, kılavuz çizgisi yalan söylerdi).
- Bant: hız bir kısmını kaybederek yansır; yan falso (`side`) bantta açıyı değiştirir.
- Cep: bantlar cep ağzında biter ve içeri doğru kıvrılır (çene). Top çeneye çarpıp dışarıda kalabilir.
- KARELER: saniyede 30 kare + her çarpışma anında bir kare daha (`times` = karelerin zamanı, ms). Ara kareler
  olmasaydı hızlı top ekranda banda değmeden dönüyor gibi görünürdü.
"""
import math

W, H = 2540.0, 1270.0
R = 37.0
FPS = 30
MAX_SECONDS = 16.0
MIN_SPEED, MAX_SPEED = 420.0, 12500.0     # vuruş gücü 0 → 1 (mm/sn)

SLIDE = 4600.0         # kayma sürtünmesi (mm/sn²)
ROLL = 300.0           # yuvarlanırken sabit yavaşlama (mm/sn²)
DRAG = 0.42            # yuvarlanırken hızla orantılı yavaşlama (1/sn)
SIDE_DECAY = 1700.0     # yan falsonun çuhada sönmesi (mm/sn²)
STOP = 22.0             # bunun altındaki hız = durdu
E_BALL = 0.95          # top-top esneklik
E_RAIL = 0.80          # bant esneklik
RAIL_GRIP = 0.16       # bandın sürtünmesi (yan falsoyu yola çeviren)
TIP = 1.1              # istekanın topa ne kadar falso verebildiği (1.0 = tam yuvarlanma hızı)

CORNER_JAW = 118.0     # köşe cebinin ağzı: bant köşeden bu kadar önce biter
SIDE_JAW = 84.0        # orta cebin ağzının yarısı
CORNER_HOLE = (14.0, 78.0)      # deliğin merkezi köşeden bu kadar dışarıda, yakalama yarıçapı
SIDE_HOLE = (44.0, 62.0)
HOLES = [(-CORNER_HOLE[0], -CORNER_HOLE[0]), (W / 2, -SIDE_HOLE[0]), (W + CORNER_HOLE[0], -CORNER_HOLE[0]),
         (-CORNER_HOLE[0], H + CORNER_HOLE[0]), (W / 2, H + SIDE_HOLE[0]), (W + CORNER_HOLE[0], H + CORNER_HOLE[0])]
HOLE_R2 = [(SIDE_HOLE[1] if i in (1, 4) else CORNER_HOLE[1]) ** 2 for i in range(6)]
POCKETS = [(0.0, 0.0), (W / 2, 0.0), (W, 0.0), (0.0, H), (W / 2, H), (W, H)]  # bot nişanı için


def _jaws() -> list[tuple[float, float, float, float]]:
    """Cep ağızlarının içeri kıvrılan kenarları (doğru parçaları); bantların ucundan deliğe doğru gider."""
    c, depth = CORNER_JAW, 80.0
    lines = []
    for cx, sx in ((0.0, 1), (W, -1)):
        for cy, sy in ((0.0, 1), (H, -1)):
            lines.append((cx + sx * c, cy, cx + sx * (c - depth), cy - sy * depth))
            lines.append((cx, cy + sy * c, cx - sx * depth, cy + sy * (c - depth)))
    for cy, sy in ((0.0, 1), (H, -1)):
        for s in (1, -1):
            lines.append((W / 2 + s * SIDE_JAW, cy, W / 2 + s * (SIDE_JAW - 24), cy - sy * 72))
    return lines


JAWS = _jaws()


def _near_jaw(x: float, y: float) -> bool:
    """Top bir cep ağzının yakınında mı? (Değilse çenelerle uğraşmaya gerek yok.)"""
    if y < R or y > H - R:
        return x < CORNER_JAW + R or x > W - CORNER_JAW - R or abs(x - W / 2) < SIDE_JAW + R
    if x < R or x > W - R:
        return y < CORNER_JAW + R or y > H - CORNER_JAW - R
    return False


def simulate(balls: list, speed: float, angle: float, spin: tuple[float, float] = (0.0, 0.0),
             record: bool = True, max_seconds: float = MAX_SECONDS) -> dict:
    """
    `balls`: 16 öğe, her biri [x, y] ya da None (masada yok); 0 = beyaz. `spin`: (sağ falso, üst falso), -1..1.
    Dönüş: son yerler, kareler + zamanları, olaylar (ses için), ilk değilen top, cebe girenler, bant bilgisi.
    """
    n = len(balls)
    px = [b[0] if b else 0.0 for b in balls]
    py = [b[1] if b else 0.0 for b in balls]
    on = [b is not None for b in balls]
    vx, vy = [0.0] * n, [0.0] * n
    rx, ry = [0.0] * n, [0.0] * n          # dönüşün karşılık geldiği hız (yuvarlanma)
    side = [0.0] * n                       # yan falso (topun kendi ekseninde dönüşü; saat yönü +)
    dx, dy = math.cos(angle), math.sin(angle)
    vx[0], vy[0] = dx * speed, dy * speed
    rx[0], ry[0] = vx[0] * spin[1] * TIP, vy[0] * spin[1] * TIP
    side[0] = -spin[0] * TIP * speed * 0.7
    first_hit = None
    pocketed: list[int] = []
    rail_after = False
    frames: list[list[float]] = []
    times: list[int] = []
    events: list[list] = []
    t = 0.0
    next_frame = 0.0

    def snapshot(force: bool = False):
        stamp = round(t * 1000)
        if times and stamp - times[-1] < 2 and not force:
            return
        row = []
        for i in range(n):
            # 0,1 mm: tam mm'ye yuvarlanınca yavaşlayan toplar ekranda titriyordu
            row.extend((round(px[i], 1), round(py[i], 1)) if on[i] else (-1, -1))
        frames.append(row)
        times.append(stamp)

    def event(kind: str, ball: int, strength: float):
        if record:
            snapshot()
            events.append([len(frames) - 1, kind, ball, round(min(1.0, strength), 2)])

    def bounce(i: int, nx: float, ny: float):
        """i topunu (nx, ny) yönüne bakan yüzeyden sektirir."""
        nonlocal rail_after
        vn = vx[i] * nx + vy[i] * ny
        if vn >= 0:
            return
        tx, ty = -ny, nx
        slip = vx[i] * tx + vy[i] * ty - side[i]
        grip = RAIL_GRIP * (1 + E_RAIL) * -vn
        change = max(-grip, min(grip, slip * 2 / 7))
        vt = vx[i] * tx + vy[i] * ty - change
        side[i] += change * 2.5
        rt = rx[i] * tx + ry[i] * ty
        out = -vn * E_RAIL
        vx[i], vy[i] = nx * out + tx * vt, ny * out + ty * vt
        # Bant topun ileri dönüşünü büyük ölçüde keser ve biraz tersine çevirir
        rx[i], ry[i] = nx * out * 0.6 + tx * rt, ny * out * 0.6 + ty * rt
        if first_hit is not None:
            rail_after = True
        if -vn > 40:
            event("rail", i, -vn / 4000)

    while t < max_seconds:
        moving = [i for i in range(n) if on[i] and (vx[i] or vy[i] or rx[i] or ry[i])]
        if not moving:
            break
        if record and t >= next_frame:
            snapshot()
            next_frame += 1 / FPS
        vmax = max(math.hypot(vx[i], vy[i]) for i in moving) or 1.0
        dt = min(1 / 200, R * 0.35 / vmax)
        t += dt
        for i in moving:
            sx, sy = vx[i] - rx[i], vy[i] - ry[i]
            slip = math.hypot(sx, sy)
            if slip * 2 / 7 > SLIDE * dt:                    # kayıyor: sürtünme hızı ve dönüşü birbirine yaklaştırır
                k = SLIDE * dt / slip
                ax, ay = sx * k, sy * k
                px[i] += (vx[i] - ax / 2) * dt
                py[i] += (vy[i] - ay / 2) * dt
                vx[i] -= ax
                vy[i] -= ay
                rx[i] += ax * 2.5
                ry[i] += ay * 2.5
            else:                                            # yuvarlanıyor
                ux, uy = vx[i] - sx * 2 / 7, vy[i] - sy * 2 / 7
                s = math.hypot(ux, uy)
                ns = s - (ROLL + DRAG * s) * dt
                if ns <= STOP:
                    vx[i] = vy[i] = rx[i] = ry[i] = side[i] = 0.0
                    continue
                k = ns / s
                px[i] += ux * (1 + k) / 2 * dt
                py[i] += uy * (1 + k) / 2 * dt
                vx[i] = rx[i] = ux * k
                vy[i] = ry[i] = uy * k
            if side[i]:
                side[i] = math.copysign(max(0.0, abs(side[i]) - SIDE_DECAY * dt), side[i])
        # Top-top çarpışması (en az biri hareket ediyorsa)
        done = set()
        for i in moving:
            done.add(i)
            for j in range(n):
                if not on[j] or j in done:
                    continue
                ex = px[j] - px[i]
                if ex > 2 * R or ex < -2 * R:
                    continue
                ey = py[j] - py[i]
                d2 = ex * ex + ey * ey
                if d2 >= 4 * R * R or d2 == 0:
                    continue
                wx, wy = vx[i] - vx[j], vy[i] - vy[j]
                # Değdikleri ana geri sar: |e + w·s| = 2R denkleminin küçük kökü
                back = 0.0
                a = wx * wx + wy * wy
                b = ex * wx + ey * wy
                if a > 1.0 and b > 0:
                    back = min(dt, (-b + math.sqrt(max(0.0, b * b + a * (4 * R * R - d2)))) / a)
                    px[i] -= vx[i] * back
                    py[i] -= vy[i] * back
                    px[j] -= vx[j] * back
                    py[j] -= vy[j] * back
                    ex, ey = px[j] - px[i], py[j] - py[i]
                d = math.hypot(ex, ey)
                nx, ny = ex / d, ey / d
                rel = wx * nx + wy * ny
                if d < 2 * R:
                    overlap = (2 * R - d) / 2 + 0.001
                    px[i] -= nx * overlap
                    py[i] -= ny * overlap
                    px[j] += nx * overlap
                    py[j] += ny * overlap
                if rel > 0:
                    if first_hit is None and 0 in (i, j):
                        first_hit = j if i == 0 else i
                    if rel > 25:
                        event("hit", j if i == 0 else i, rel / 4000)
                    imp = (1 + E_BALL) / 2 * rel
                    vx[i] -= imp * nx
                    vy[i] -= imp * ny
                    vx[j] += imp * nx
                    vy[j] += imp * ny
                px[i] += vx[i] * back
                py[i] += vy[i] * back
                px[j] += vx[j] * back
                py[j] += vy[j] * back
        # Bantlar ve cepler
        for i in range(n):
            if not on[i]:
                continue
            x, y = px[i], py[i]
            if R <= x <= W - R and R <= y <= H - R and not (
                    (x < CORNER_JAW or x > W - CORNER_JAW) and (y < CORNER_JAW or y > H - CORNER_JAW)):
                continue                                     # masanın ortasında: bakacak bir şey yok
            caught = any((x - hx) ** 2 + (y - hy) ** 2 < HOLE_R2[k] for k, (hx, hy) in enumerate(HOLES))
            if caught or x < -R or x > W + R or y < -R or y > H + R:
                event("pocket", i, math.hypot(vx[i], vy[i]) / 3000)
                on[i] = False
                vx[i] = vy[i] = rx[i] = ry[i] = 0.0
                pocketed.append(i)
                continue
            if _near_jaw(x, y):
                for ax, ay, bx, by in JAWS:
                    lx, ly = bx - ax, by - ay
                    k = max(0.0, min(1.0, ((x - ax) * lx + (y - ay) * ly) / (lx * lx + ly * ly)))
                    qx, qy = x - ax - lx * k, y - ay - ly * k
                    d = math.hypot(qx, qy)
                    if 0 < d < R:
                        nx, ny = qx / d, qy / d
                        px[i] = x = x + nx * (R - d)
                        py[i] = y = y + ny * (R - d)
                        bounce(i, nx, ny)
            if CORNER_JAW <= y <= H - CORNER_JAW:
                if x < R:
                    px[i] = R
                    bounce(i, 1.0, 0.0)
                elif x > W - R:
                    px[i] = W - R
                    bounce(i, -1.0, 0.0)
            if CORNER_JAW <= x <= W - CORNER_JAW and abs(x - W / 2) >= SIDE_JAW:
                if y < R:
                    py[i] = R
                    bounce(i, 0.0, 1.0)
                elif y > H - R:
                    py[i] = H - R
                    bounce(i, 0.0, -1.0)
    if record:
        snapshot(force=True)
    final = [[round(px[i], 1), round(py[i], 1)] if on[i] else None for i in range(n)]
    return {"balls": final, "frames": frames, "times": times, "events": events, "first_hit": first_hit,
            "pocketed": pocketed, "rail_after": rail_after, "seconds": round(t, 2)}
