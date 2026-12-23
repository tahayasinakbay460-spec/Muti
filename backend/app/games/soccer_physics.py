"""
Parmak Futbolu fiziği (saf Python, sunucuda). Bir vuruşu baştan sona hesaplar, cisimlerin kare kare yerini döner.

NEDEN SUNUCUDA? Bilardodaki gibi: iki ekranda pulların ve topun AYNI yere gitmesi gerekir, hileci istemci
"gol oldu" diyemesin. Sunucu hesaplar, kareleri iki ekrana gönderir; ekranlar yalnızca oynatır.

SAHA: dik, 1000 × 1580 birim (telefon ekranını boydan boya doldursun diye uzun) (yaklaşık mm). Sol üst köşe (0, 0), x sağa, y aşağı. Kaleler üst ve alt kenarın
ortasında, ağız genişliği GOAL_W. Alt kale 0. oyuncunun (o yukarı hücum eder), üst kale 1. oyuncunun.

CİSİMLER: 0-4 birinci oyuncunun pulları, 5-9 ikincininki, 10 top. Pullar ağır ve büyük, top hafif ve küçük:
pul topa çarpınca top hızlı fırlar. Yavaşlamanın büyük kısmı SABİT sürtünmedir (gerçek masadaki gibi): cisim hızını
korur, sonra net durur; az bir kısmı hıza bağlıdır (hava direnci gibi). Dönüş/falso yok: masa üstünde kayan pul gibi.

GOL: topun TAMAMI çizgiyi geçince (merkezi çizginin RB kadar ötesinde). Top orada donmaz: ağa girip NET_SECONDS
boyunca ağda söner, diğer pullar da bu sırada kaymaya devam eder. Pullar kaleye giremez: onlar için
kale ağzı da duvardır. Kale direkleri küçük sabit dairelerdir, hem topa hem pullara çarpar.
"""
import math

W, H = 1000.0, 1580.0
RP = 68.0                  # pul yarıçapı (2026-12-17: büyütüldü, parmakla rahat tutulsun)
RB = 40.0                  # top yarıçapı
MP, MB = 2.2, 1.0          # kütleler
GOAL_W = 520.0             # kale ağzı (2026-12-20: 380 küçük geliyordu)
GOAL_DEPTH = 100.0         # ağın derinliği: top içine tamamen sığar
NET_SECONDS = 0.6          # golden sonra topun ağda sönmesi için oynatılan süre
GOAL_L, GOAL_R = (W - GOAL_W) / 2, (W + GOAL_W) / 2
POST_R = 9.0
POSTS = [(GOAL_L, 0.0), (GOAL_R, 0.0), (GOAL_L, H), (GOAL_R, H)]
FPS = 30
MAX_SECONDS = 10.0
MIN_SPEED, MAX_SPEED = 450.0, 3900.0     # vuruş gücü 0 → 1
POWER_CURVE = 1.15         # güç eğrisi: gidilen yol zaten hızın karesiyle artar, eğri hafif yeter

# Yavaşlama: sabit kısım (sürtünme) + hıza orantılı kısım. Sabit kısım baskın olmalı: hıza orantılı kısım baskınken
# cisimler suda gibi başta aniden yavaşlıyor, sonda uzun uzun sürünüyordu (2026-12-20, "gerçekçi değil").
FRICTION = 900.0           # pul: sabit yavaşlama (birim/sn²)
DRAG = 0.45                # pul: hıza orantılı yavaşlama (1/sn)
BALL_FRICTION = 480.0      # top yuvarlanır: daha uzun gider
BALL_DRAG = 0.5
STOP = 10.0                # bunun altındaki hız = durdu
E_DISC = 0.8               # pul-pul çarpışması (bilye gibi sekmesin)
E_BALL = 0.95              # pul-top çarpışması (top canlı fırlasın)
E_WALL = 0.6               # pul kenara çarpınca
E_WALL_BALL = 0.72         # top kenara çarpınca
BALL = 10


def radius(i: int) -> float:
    return RB if i == BALL else RP


def mass(i: int) -> float:
    return MB if i == BALL else MP


def shot_speed(power: float) -> float:
    """Çekiş gücünü (0-1) başlangıç hızına çevirir."""
    return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * max(0.0, min(1.0, power)) ** POWER_CURVE


def simulate(bodies: list, piece: int, speed: float, angle: float, record: bool = True,
             max_seconds: float = MAX_SECONDS, closed: bool = False) -> dict:
    """
    `bodies`: 11 öğe [x, y]. `piece`: vurulan pul (0-9). Dönüş: son yerler, kareler + zamanları (ms),
    olaylar (ses için), gol (None | "top" = üst kaleye | "bottom" = alt kaleye), saniye.
    `closed`: kaleler kapalı (santra vuruşu), top kale ağzından da duvar gibi seker.
    """
    n = len(bodies)
    px = [b[0] for b in bodies]
    py = [b[1] for b in bodies]
    vx, vy = [0.0] * n, [0.0] * n
    vx[piece], vy[piece] = math.cos(angle) * speed, math.sin(angle) * speed
    frames: list[list[float]] = []
    times: list[int] = []
    events: list[list] = []
    goal = None
    goal_until = 0.0
    touched = False             # top bu vuruşta hareket etti mi
    t = 0.0
    next_frame = 0.0

    def snapshot(force: bool = False):
        stamp = round(t * 1000)
        if times and stamp - times[-1] < 2 and not force:
            return
        row = []
        for i in range(n):
            row.extend((round(px[i], 1), round(py[i], 1)))
        frames.append(row)
        times.append(stamp)

    def event(kind: str, body: int, strength: float):
        if record:
            snapshot()
            events.append([len(frames) - 1, kind, body, round(min(1.0, strength), 2)])

    def wall(i: int, nx: float, ny: float):
        vn = vx[i] * nx + vy[i] * ny
        if vn >= 0:
            return
        e = E_WALL_BALL if i == BALL else E_WALL
        vx[i] -= (1 + e) * vn * nx
        vy[i] -= (1 + e) * vn * ny
        if -vn > 60:
            event("wall", i, -vn / 2200)

    while t < max_seconds and (goal is None or t < goal_until):
        moving = [i for i in range(n) if vx[i] or vy[i]]
        if not moving:
            break
        if record and t >= next_frame:
            snapshot()
            next_frame += 1 / FPS
        vmax = max(math.hypot(vx[i], vy[i]) for i in moving) or 1.0
        dt = min(1 / 200, RB * 0.4 / vmax)
        t += dt
        for i in moving:
            s = math.hypot(vx[i], vy[i])
            fr, dr = (BALL_FRICTION, BALL_DRAG) if i == BALL else (FRICTION, DRAG)
            if i == BALL and goal:
                fr, dr = 900.0, 7.0                    # ağ topu tutar
            ns = s - (fr + dr * s) * dt
            if ns <= STOP:
                vx[i] = vy[i] = 0.0
                continue
            k = ns / s
            px[i] += vx[i] * (1 + k) / 2 * dt
            py[i] += vy[i] * (1 + k) / 2 * dt
            vx[i] *= k
            vy[i] *= k
        # Cisim-cisim çarpışması (en az biri hareket ediyorsa)
        done = set()
        for i in moving:
            done.add(i)
            for j in range(n):
                if j in done:
                    continue
                reach = radius(i) + radius(j)
                ex = px[j] - px[i]
                if ex > reach or ex < -reach:
                    continue
                ey = py[j] - py[i]
                d2 = ex * ex + ey * ey
                if d2 >= reach * reach or d2 == 0:
                    continue
                d = math.sqrt(d2)
                nx, ny = ex / d, ey / d
                mi, mj = mass(i), mass(j)
                # İç içe girmesinler: kütleyle ters orantılı ayır
                overlap = reach - d + 0.01
                px[i] -= nx * overlap * mj / (mi + mj)
                py[i] -= ny * overlap * mj / (mi + mj)
                px[j] += nx * overlap * mi / (mi + mj)
                py[j] += ny * overlap * mi / (mi + mj)
                rel = (vx[i] - vx[j]) * nx + (vy[i] - vy[j]) * ny
                if rel <= 0:
                    continue
                e = E_BALL if BALL in (i, j) else E_DISC
                imp = (1 + e) * rel / (1 / mi + 1 / mj)
                vx[i] -= imp / mi * nx
                vy[i] -= imp / mi * ny
                vx[j] += imp / mj * nx
                vy[j] += imp / mj * ny
                if BALL in (i, j):
                    touched = True
                if rel > 40:
                    event("kick" if BALL in (i, j) else "clack", j if i != BALL else i, rel / 2800)
        # Kenarlar, direkler, gol
        for i in range(n):
            x, y = px[i], py[i]
            r = radius(i)
            if i == BALL and goal:
                # Ağın içinde: yanlar ve arka ağ topu yumuşakça durdurur, top sahaya geri dönmez
                px[i] = min(max(x, GOAL_L + r), GOAL_R - r)
                if px[i] != x:
                    vx[i] *= -0.2
                depth = GOAL_DEPTH - r
                py[i] = min(max(y, -depth), -r) if goal == "top" else max(min(y, H + depth), H + r)
                if py[i] != y:
                    vy[i] = 0.0
                continue
            if r < x < W - r and r < y < H - r:
                continue                               # sahanın ortasında: bakacak bir şey yok
            for qx, qy in POSTS:
                ex, ey = x - qx, y - qy
                d = math.hypot(ex, ey)
                if 0 < d < r + POST_R:
                    nx, ny = ex / d, ey / d
                    px[i] = x = qx + nx * (r + POST_R)
                    py[i] = y = qy + ny * (r + POST_R)
                    vn = vx[i] * nx + vy[i] * ny
                    if vn < 0:
                        vx[i] -= (1 + E_WALL_BALL) * vn * nx
                        vy[i] -= (1 + E_WALL_BALL) * vn * ny
                        if -vn > 60:
                            event("post", i, -vn / 2200)
            if x < r:
                px[i] = r
                wall(i, 1.0, 0.0)
            elif x > W - r:
                px[i] = W - r
                wall(i, -1.0, 0.0)
            if i == BALL and (py[i] < 0 or py[i] > H):
                # Çizginin ötesinde (kalenin içinde): yan ağlar topu ağızdan dışarı kaçırmaz
                if px[i] < GOAL_L + r:
                    px[i] = GOAL_L + r
                    wall(i, 1.0, 0.0)
                elif px[i] > GOAL_R - r:
                    px[i] = GOAL_R - r
                    wall(i, -1.0, 0.0)
            in_mouth = i == BALL and not closed and GOAL_L < px[i] < GOAL_R
            if in_mouth:
                # Top kale ağzında: çizgiyi tamamen geçerse gol; kalenin içinde yan ağlar duvardır
                if py[i] < -r:
                    goal = "top"
                elif py[i] > H + r:
                    goal = "bottom"
                if goal:
                    event("goal", i, math.hypot(vx[i], vy[i]) / 2500)
                    # Bot denemesinde (kayıtsız) ağdaki sönme hesaplanmaz
                    goal_until = t + NET_SECONDS if record else t
                continue
            if py[i] < r:
                py[i] = r
                wall(i, 0.0, 1.0)
            elif py[i] > H - r:
                py[i] = H - r
                wall(i, 0.0, -1.0)
    if record:
        snapshot(force=True)
    final = [[round(px[i], 1), round(py[i], 1)] for i in range(n)]
    return {"bodies": final, "frames": frames, "times": times, "events": events, "goal": goal,
            "touched": touched, "seconds": round(t, 2)}
