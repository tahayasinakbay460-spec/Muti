"""
8 Top Bilardo (2 kişi). Fizik `billiards_physics.py` içinde; burası KURALLAR, bot ve görünüm.

TOPLAR: 0 beyaz, 1-7 düz (renkli), 8 siyah, 9-15 çizgili.

KURALLAR (8 top, uluslararası kuralların sade hâli):
- Açılış: açan oyuncu beyazı başlangıç çizgisinin gerisinde (masanın sol çeyreği) istediği yere koyar.
  Açılışta 8 girerse yerine konur (kayıp değil).
- Masa açık: henüz kimsenin grubu yok. Açılıştan sonra ilk kez kurala uygun top sokan, soktuğu topun
  grubunu (düz/çizgili) alır; rakip diğerini.
- Faul: beyaz cebe girer; hiçbir topa değmez; ilk değdiği top kendi grubundan değil (açık masada önce 8'e
  değmek); vuruştan sonra hiçbir top cebe girmez ve hiçbir top banda gitmez. Faulde sıra rakibe geçer ve
  rakip "top elde"dir: beyazı masada istediği yere koyar.
- Kendi grubundan top sokan tekrar vurur; sokamayan ya da faul yapan sırayı rakibe verir.
- Grubunu bitiren 8'i sokarsa kazanır. 8'i grup bitmeden sokan ya da 8'le birlikte faul yapan (ör. beyaz
  da girer) kaybeder.
- Cep söyleme (8'i hangi cebe soktuğunu önceden söyleme) yok: oyun hızlı kalsın.

SÜRE: Vuruş başına 30 sn (+ önceki vuruşun topları dururken geçen süre). Süre dolması fauldür: sıra geçer,
rakip top elde başlar; üst üste 3 kez süresi dolan hükmen kaybeder.

ŞANS: Topların dizilişi ve bot sapması `SECURE_RNG` (tahmin edilemez) ile.
"""
import math
import random

from app.games.base import GameEngine, InvalidMove, Outcome
from app.games.billiards_physics import MAX_SPEED, MIN_SPEED, POCKETS, H, R, W, simulate

SOLIDS = set(range(1, 8))
STRIPES = set(range(9, 16))
HEAD_X = W / 4                       # başlangıç çizgisi (açılışta beyaz bunun solunda)
FOOT = (W * 3 / 4, H / 2)            # üçgenin tepesi
AIM_SECONDS = 1.6                    # rakibin istekasının dönüp vurması ekranda bu kadar sürer
BOT_NOISE = {"easy": 2.4, "normal": 1.0, "hard": 0.35}     # bot nişan sapması (derece)


def group_of(ball: int) -> str | None:
    return "solid" if ball in SOLIDS else "stripe" if ball in STRIPES else None


def rack(rng: random.Random) -> list:
    """Üçgen diziliş: 8 ortada, arka iki köşede biri düz biri çizgili, gerisi karışık."""
    spots = []
    dx = 2 * R * math.cos(math.pi / 6) + 0.6
    for row in range(5):
        for j in range(row + 1):
            spots.append((FOOT[0] + row * dx, FOOT[1] + (j - row / 2) * (2 * R + 0.6)))
    # Sıra: 0 tepe ... 4 orta (8), 10 ve 14 arka köşeler
    order: list[int | None] = [None] * 15
    order[4] = 8
    corner = [rng.choice(sorted(SOLIDS)), rng.choice(sorted(STRIPES))]
    rng.shuffle(corner)
    order[10], order[14] = corner
    rest = [b for b in range(1, 16) if b not in (8, *corner)]
    rng.shuffle(rest)
    for k in range(15):
        if order[k] is None:
            order[k] = rest.pop()
    balls: list = [None] * 16
    for k, ball in enumerate(order):
        balls[ball] = [round(spots[k][0], 1), round(spots[k][1], 1)]
    balls[0] = [round(W * 0.2, 1), H / 2]
    return balls


def free_spot(balls: list, x: float, y: float, kitchen: bool) -> bool:
    if not (R <= x <= W - R and R <= y <= H - R):
        return False
    if kitchen and x > HEAD_X:
        return False
    return all(b is None or (b[0] - x) ** 2 + (b[1] - y) ** 2 >= (2 * R + 1) ** 2 for i, b in enumerate(balls) if i)


def _clear(balls: list, a: tuple, b: tuple, skip: set) -> bool:
    """a → b doğrultusunda giden bir top yol üstünde başka topa çarpar mı? (koridor genişliği 2R)"""
    ax, ay = a
    bx, by = b
    lx, ly = bx - ax, by - ay
    length2 = lx * lx + ly * ly or 1.0
    for i, ball in enumerate(balls):
        if ball is None or i in skip:
            continue
        t = max(0.0, min(1.0, ((ball[0] - ax) * lx + (ball[1] - ay) * ly) / length2))
        cx, cy = ax + lx * t, ay + ly * t
        if (ball[0] - cx) ** 2 + (ball[1] - cy) ** 2 < (2 * R - 2) ** 2:
            return False
    return True


class Billiards(GameEngine):
    name = "billiards"
    title = "8 Top Bilardo"
    players = 2
    move_seconds = 30
    shares_aim = True

    def new_state(self, rng: random.Random) -> dict:
        return {
            "balls": rack(rng), "turn": 0, "groups": [None, None], "phase": "break",
            "ball_in_hand": True, "kitchen": True, "shot": None, "shot_no": 0, "turn_no": 0,
            "idle": [0, 0], "potted": [], "result": None, "bot_level": "normal", "message": None,
            "timeout": None,               # son süre aşımı: {no, seat} (ekran "Faul: süre doldu" yazsın)
        }

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [state["turn"]]

    # ── Yardımcılar ─────────────────────────────────────────────────────────
    @staticmethod
    def targets(state: dict, seat: int) -> set[int]:
        """Bu oyuncunun şu an vurması gereken toplar."""
        on_table = {i for i, b in enumerate(state["balls"]) if b is not None and i}
        group = state["groups"][seat]
        if group is None:
            return on_table - {8}
        mine = on_table & (SOLIDS if group == "solid" else STRIPES)
        return mine or {8}

    @staticmethod
    def _respot_eight(balls: list) -> None:
        x, y = FOOT
        while not free_spot(balls, x, y, False) and x < W - R:
            x += 2 * R + 1
        balls[8] = [round(x, 1), y]

    # ── Vuruş ────────────────────────────────────────────────────────────────
    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if state["result"]:
            raise InvalidMove("finished", "Oyun bitti.")
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if not isinstance(move, dict):
            raise InvalidMove("bad_move", "Geçersiz vuruş.")
        try:
            angle = float(move.get("angle"))
            power = float(move.get("power"))
            spin = move.get("spin") or [0, 0]
            sx, sy = float(spin[0]), float(spin[1])
        except (TypeError, ValueError, IndexError):
            raise InvalidMove("bad_move", "Geçersiz vuruş.") from None
        if not all(map(math.isfinite, (angle, power, sx, sy))):
            raise InvalidMove("bad_move", "Geçersiz vuruş.")
        power = min(1.0, max(0.02, power))
        mag = math.hypot(sx, sy)
        if mag > 1:
            sx, sy = sx / mag, sy / mag
        balls = [list(b) if b else None for b in state["balls"]]
        cue = move.get("cue")
        if state["ball_in_hand"] and cue is not None:
            try:
                cx, cy = float(cue[0]), float(cue[1])
            except (TypeError, ValueError, IndexError):
                raise InvalidMove("bad_cue", "Beyaz top yeri geçersiz.") from None
            if not free_spot(balls, cx, cy, state["kitchen"]):
                raise InvalidMove("bad_cue", "Beyazı buraya koyamazsın." + (" Açılışta sol çizginin gerisine koy." if state["kitchen"] else ""))
            balls[0] = [cx, cy]
        if balls[0] is None:
            raise InvalidMove("place_cue", "Önce beyaz topu masaya koy.")
        was_break = state["phase"] == "break"
        legal = self.targets(state, seat)
        cleared_before = state["groups"][seat] is not None and legal == {8}
        start_balls = [list(b) if b else None for b in balls]
        sim = simulate(balls, MIN_SPEED + power * (MAX_SPEED - MIN_SPEED), angle, (sx, sy))
        state["balls"] = sim["balls"]
        pocketed = sim["pocketed"]
        objects = [b for b in pocketed if b]
        foul = None
        if 0 in pocketed:
            foul = "Beyaz top cebe girdi"
        elif sim["first_hit"] is None:
            foul = "Hiçbir topa değmedin"
        elif not was_break and sim["first_hit"] not in legal:
            foul = "Önce 8'e değdin" if sim["first_hit"] == 8 else "Önce kendi grubundan bir topa değmelisin"
        elif not was_break and not objects and not sim["rail_after"]:
            foul = "Vuruştan sonra hiçbir top banda gitmedi"
        state["shot_no"] += 1
        state["timeout"] = None
        state["turn_no"] += 1
        state["idle"][seat] = 0 if not move.get("auto") else state["idle"][seat]
        state["potted"] = [*state["potted"], *objects]
        other = 1 - seat
        outcome = Outcome()
        if 8 in pocketed and was_break:
            self._respot_eight(state["balls"])
            state["potted"] = [b for b in state["potted"] if b != 8]
            objects = [b for b in objects if b != 8]
        elif 8 in pocketed:
            if foul or not cleared_before:
                why = foul or "8'i grubunu bitirmeden soktun"
                outcome = self._finish(state, other, f"{why}: 8 cebe girdi")
            else:
                outcome = self._finish(state, seat, "8'i soktu")
        # Grup belirleme: açık masada kurala uygun top sokan, soktuğu ilk topun grubunu alır
        if not outcome.finished and not foul and state["groups"][seat] is None and not was_break:
            first = next((b for b in objects if b != 8), None)
            if first is not None:
                mine = group_of(first)
                state["groups"][seat] = mine
                state["groups"][other] = "stripe" if mine == "solid" else "solid"
        group = state["groups"][seat]
        if group is None:
            scored = any(b != 8 for b in objects)
        else:
            scored = any(group_of(b) == group for b in objects)
        state["shot"] = {"no": state["shot_no"], "seat": seat, "start": start_balls, "frames": sim["frames"],
                         "times": sim["times"], "angle": round(angle, 5), "power": round(power, 3),
                         "events": sim["events"], "pocketed": pocketed, "foul": foul, "first_hit": sim["first_hit"],
                         "seconds": sim["seconds"], "auto": bool(move.get("auto"))}
        state["phase"] = "play"
        if outcome.finished:
            return outcome
        if foul:
            state["turn"] = other
            state["ball_in_hand"] = True
            state["kitchen"] = False
            if 0 in pocketed:
                state["balls"][0] = None
            state["message"] = f"Faul: {foul}. Rakip top elde."
        else:
            state["ball_in_hand"] = False
            state["kitchen"] = False
            state["message"] = None
            if not scored:
                state["turn"] = other
        return Outcome()

    def _finish(self, state: dict, winner: int, why: str) -> Outcome:
        state["result"] = {"winner": winner, "why": why}
        return Outcome(True, winner, "win")

    def on_timeout(self, state: dict) -> Outcome:
        seat = state["turn"]
        state["idle"][seat] += 1
        if state["idle"][seat] >= 3:
            return self._finish(state, 1 - seat, "Üst üste 3 kez süre doldu: hükmen bitti")
        state["turn"] = 1 - seat
        state["turn_no"] += 1
        state["ball_in_hand"] = True
        state["kitchen"] = state["phase"] == "break"
        state["message"] = "Süre doldu: rakip top elde."
        state["timeout"] = {"no": state["turn_no"], "seat": seat}
        return Outcome()

    def extra_seconds(self, state: dict) -> float:
        """Sıradaki oyuncunun süresine, önceki vuruşta topların dönmesi için geçen süre eklenir."""
        shot = state.get("shot")
        return (shot["seconds"] + AIM_SECONDS) if shot else 0.0

    def bot_pace(self, state: dict) -> float:
        # Maç yöneticisinin düşünme süresi (ortalama ~1.25 sn) × bu çarpan: toplar durana kadar bekle
        return (self.extra_seconds(state) + 1.5) / 1.25

    # ── Bot ─────────────────────────────────────────────────────────────────
    def bot_move(self, state: dict, seat: int, rng: random.Random) -> dict:
        balls = [list(b) if b else None for b in state["balls"]]
        noise = math.radians(BOT_NOISE.get(state.get("bot_level"), 1.0))
        move: dict = {"spin": [0, 0]}
        if state["phase"] == "break":
            y = H / 2 + rng.uniform(-90, 90)
            move["cue"] = [HEAD_X - 60, round(y, 1)]
            move["angle"] = math.atan2(FOOT[1] - y, FOOT[0] - (HEAD_X - 60)) + rng.gauss(0, noise * 0.3)
            move["power"] = 0.92 + rng.uniform(0, 0.08)
            return move
        targets = self.targets(state, seat)
        if state["ball_in_hand"]:
            spot = self._place_cue(state, balls, targets, rng)
            balls[0] = spot
            move["cue"] = spot
        plans = self._plans(balls, targets)
        chosen = None
        for score, angle, power, target in plans[:4]:
            sim = simulate(balls, MIN_SPEED + power * (MAX_SPEED - MIN_SPEED), angle, (0, 0), record=False, max_seconds=8)
            if target in sim["pocketed"] and 0 not in sim["pocketed"] and (target == 8 or 8 not in sim["pocketed"]):
                chosen = (angle, power)
                break
        if chosen is None and plans:
            chosen = (plans[0][1], plans[0][2])
        if chosen is None:
            # Cebe uygun atış yok: en yakın kendi topuna düz vur (en azından faul olmasın)
            cue = balls[0]
            near = min(targets, key=lambda b: math.dist(cue, balls[b]))
            chosen = (math.atan2(balls[near][1] - cue[1], balls[near][0] - cue[0]), 0.45)
        move["angle"] = chosen[0] + rng.gauss(0, noise)
        move["power"] = min(1.0, max(0.1, chosen[1] * rng.uniform(0.93, 1.07)))
        return move

    def _plans(self, balls: list, targets: set[int]) -> list[tuple]:
        """Her hedef top × cep için hayalet top nişanı: (puan, açı, güç, hedef), iyiden kötüye."""
        cue = balls[0]
        plans = []
        for target in targets:
            tx, ty = balls[target]
            for px, py in POCKETS:
                side_pocket = px == W / 2
                ux, uy = px - tx, py - ty
                dist_tp = math.hypot(ux, uy) or 1.0
                ux, uy = ux / dist_tp, uy / dist_tp
                if side_pocket and abs(uy) < 0.45:
                    continue                                   # orta cebe çok yatık gelen top girmez
                gx, gy = tx - ux * 2 * R, ty - uy * 2 * R      # hayalet top: beyazın çarpma anındaki yeri
                vx, vy = gx - cue[0], gy - cue[1]
                dist_cg = math.hypot(vx, vy) or 1.0
                cut = (vx * ux + vy * uy) / dist_cg
                if cut < 0.3:
                    continue
                if not _clear(balls, (cue[0], cue[1]), (gx, gy), {0, target}):
                    continue
                if not _clear(balls, (tx, ty), (px, py), {0, target}):
                    continue
                score = cut * cut * 1000 / (dist_cg + dist_tp * 1.4 + 250)
                power = min(0.85, max(0.22, 0.12 + (dist_cg + dist_tp * 1.6) / (3400 * max(cut, 0.4))))
                plans.append((score, math.atan2(vy, vx), power, target))
        plans.sort(reverse=True)
        return plans

    def _place_cue(self, state: dict, balls: list, targets: set[int], rng: random.Random) -> list:
        """Top elde: en kolay hedefin arkasına, cebe düz bakacak yere koy."""
        kitchen = state["kitchen"]
        best = None
        for target in targets:
            tx, ty = balls[target]
            for px, py in POCKETS:
                ux, uy = px - tx, py - ty
                d = math.hypot(ux, uy) or 1.0
                ux, uy = ux / d, uy / d
                for back in (260, 420, 600):
                    x, y = tx - ux * (2 * R + back), ty - uy * (2 * R + back)
                    trial = [*balls]
                    trial[0] = None
                    if not free_spot(trial, x, y, kitchen):
                        continue
                    if not _clear(balls, (x, y), (tx, ty), {0, target}) or not _clear(balls, (tx, ty), (px, py), {0, target}):
                        continue
                    score = 1000 / (back + d)
                    if best is None or score > best[0]:
                        best = (score, [round(x, 1), round(y, 1)])
        if best:
            return best[1]
        trial = [*balls]
        trial[0] = None
        for _ in range(300):
            x = rng.uniform(R, HEAD_X if kitchen else W - R)
            y = rng.uniform(R, H - R)
            if free_spot(trial, x, y, kitchen):
                return [round(x, 1), round(y, 1)]
        return [round(W * 0.2, 1), H / 2]

    def view(self, state: dict, seat: int | None) -> dict:
        view = dict(state)
        view["targets"] = sorted(self.targets(state, state["turn"])) if not state["result"] else []
        view["head_x"] = HEAD_X
        view["table"] = {"w": W, "h": H, "r": R}
        return view
