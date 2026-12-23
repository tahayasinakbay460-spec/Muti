"""
Parmak Futbolu (2 kişi). Fizik `soccer_physics.py` içinde; burası KURALLAR, bot ve görünüm.

OYUN: Her oyuncunun 5 pulu var. Sırası gelen kendi pullarından birini sapan gibi geri çeker (ok yönü + güç) ve bırakır;
pul topa ya da diğer pullara çarpar. Topu rakibin kalesine sokan gol atar.

KURALLAR:
- Sırayla tek vuruş; vuruş bitince (her şey durunca) sıra rakibe geçer.
- Herkes kendi dizilişini seçer (`soccer_formations.py`: hazır düzenler ya da kendi kurduğu). Maç içinde değiştirilen
  diziliş bir sonraki santrada geçerli olur; rakip o ana kadar görmez.
- Santra vuruşunda (maç başı ve her golden sonra) iki kale de KAPALIDIR, top çizgiden seker. Neden: santrada her şeyin yeri
  sabit olduğundan hangi diziliş olursa olsun ezberlenince her seferinde gol olan bir açı bulunuyor (2026-12-23 ölçümü).
- Gol olunca pullar ve top başlangıç yerine döner, golü yiyen başlar.
- GOALS_TO_WIN gole ulaşan kazanır. Kendi kalesine giren top rakibe gol yazar.
- Maç en fazla MAX_TURNS vuruş sürer; bitince çok gol atan kazanır, eşitse berabere.
- Süre: vuruş başına 20 sn (+ önceki vuruşun durma süresi). Dolarsa sıra geçer; üst üste 3 kez dolan hükmen kaybeder.

KOORDİNAT: 0. oyuncu alt yarıda, yukarıdaki kaleye hücum eder; 1. oyuncu üstte. Ekran 1. oyuncuya sahayı
çevirerek gösterir: herkes kendini altta görür.

ŞANS: Bot sapması `SECURE_RNG` ile (maç yöneticisi verir).
"""
import math
import random

from app.games.base import GameEngine, InvalidMove, Outcome
from app.games.soccer_formations import PRESETS, clean_formation, place
from app.games.soccer_physics import (
    BALL, GOAL_DEPTH, GOAL_L, GOAL_R, GOAL_W, H, RB, RP, W, shot_speed, simulate,
)

GOALS_TO_WIN = 3
MAX_TURNS = 40
AIM_SECONDS = 0.9                     # rakibin nişanı ekranda bu kadar gösterilir
BOT_NOISE = {"easy": 4.0, "normal": 1.8, "hard": 0.7}     # bot nişan sapması (derece)


def kickoff(formations: list) -> list:
    """Santra: iki takım kendi dizilişiyle kendi yarısında, top ortada."""
    return [*place(formations[0], 0), *place(formations[1], 1), [W / 2, H / 2]]


class Soccer(GameEngine):
    name = "soccer"
    title = "Parmak Futbolu"
    players = 2
    move_seconds = 20
    shares_aim = True

    def new_state(self, rng: random.Random) -> dict:
        # Diziliş göndermeyen (bot) için hazır düzenlerden rastgele biri; oyuncununki `prepare` ile gelir
        formations = [[list(spot) for spot in rng.choice(list(PRESETS.values()))] for _ in range(2)]
        return {
            "formations": formations, "bodies": kickoff(formations), "kickoff": True, "turn": rng.randrange(2), "score": [0, 0], "shot": None, "shot_no": 0,
            "turn_no": 0, "idle": [0, 0], "result": None, "bot_level": "normal", "message": None,
            "timeout": None,
        }

    def prepare(self, state: dict, seat: int, setup) -> None:
        try:
            state["formations"][seat] = clean_formation(setup)
        except InvalidMove:
            return                          # bozuk diziliş maçı engellemesin: hazır düzenle başlar
        state["bodies"] = kickoff(state["formations"])

    def to_move(self, state: dict) -> list[int]:
        return [] if state["result"] else [state["turn"]]

    # ── Vuruş ────────────────────────────────────────────────────────────────
    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if state["result"]:
            raise InvalidMove("finished", "Oyun bitti.")
        if isinstance(move, dict) and "formation" in move:
            # Diziliş değişikliği vuruş değildir: sıra beklemez, sonraki santrada uygulanır
            state["formations"][seat] = clean_formation(move["formation"])
            return Outcome()
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if not isinstance(move, dict):
            raise InvalidMove("bad_move", "Geçersiz vuruş.")
        try:
            piece = int(move.get("piece"))
            angle = float(move.get("angle"))
            power = float(move.get("power"))
        except (TypeError, ValueError):
            raise InvalidMove("bad_move", "Geçersiz vuruş.") from None
        if isinstance(move.get("piece"), bool) or not 0 <= piece < 5 or not math.isfinite(angle) or not math.isfinite(power):
            raise InvalidMove("bad_move", "Geçersiz vuruş.")
        power = min(1.0, max(0.05, power))
        body = seat * 5 + piece
        start = [list(b) for b in state["bodies"]]
        opening = state["kickoff"]
        sim = simulate(start, body, shot_speed(power), angle, closed=opening)
        state["kickoff"] = False
        state["shot_no"] += 1
        state["turn_no"] += 1
        state["timeout"] = None
        state["message"] = None
        if not move.get("auto"):
            state["idle"][seat] = 0
        scorer = None
        if sim["goal"] == "top":
            scorer = 0                     # üst kale 1. oyuncunun: golü 0. oyuncu attı
        elif sim["goal"] == "bottom":
            scorer = 1
        own_goal = scorer is not None and scorer != seat
        state["shot"] = {"no": state["shot_no"], "seat": seat, "body": body, "start": start, "frames": sim["frames"],
                         "times": sim["times"], "events": sim["events"], "angle": round(angle, 5), "power": round(power, 3),
                         "goal": scorer, "own_goal": own_goal, "seconds": sim["seconds"], "auto": bool(move.get("auto")), "kickoff": opening}
        if scorer is not None:
            state["score"][scorer] += 1
            state["bodies"] = kickoff(state["formations"])
            state["kickoff"] = True
            state["turn"] = 1 - scorer             # golü yiyen başlar
            if state["score"][scorer] >= GOALS_TO_WIN:
                return self._finish(state, scorer, "goals")
        else:
            state["bodies"] = sim["bodies"]
            state["turn"] = 1 - seat
        if state["shot_no"] >= MAX_TURNS:
            a, b = state["score"]
            return self._finish(state, None if a == b else (0 if a > b else 1), "turns")
        return Outcome()

    def _finish(self, state: dict, winner: int | None, why: str) -> Outcome:
        state["result"] = {"winner": winner, "why": why}
        return Outcome(True, winner, "win" if winner is not None else "draw")

    def on_timeout(self, state: dict) -> Outcome:
        seat = state["turn"]
        state["idle"][seat] += 1
        if state["idle"][seat] >= 3:
            state["result"] = {"winner": 1 - seat, "why": "idle"}
            return Outcome(True, 1 - seat, "forfeit")
        state["turn"] = 1 - seat
        state["turn_no"] += 1
        state["message"] = "Süre doldu: sıra rakibe geçti."
        state["timeout"] = {"no": state["turn_no"], "seat": seat}
        return Outcome()

    def extra_seconds(self, state: dict) -> float:
        """Sıradakinin süresine önceki vuruşun dönme süresi (+ gol kutlaması) eklenir."""
        shot = state.get("shot")
        if not shot:
            return 0.0
        return shot["seconds"] + AIM_SECONDS + (2.2 if shot["goal"] is not None else 0.0)

    def bot_pace(self, state: dict) -> float:
        return (self.extra_seconds(state) + 0.9) / 1.25

    # ── Bot ─────────────────────────────────────────────────────────────────
    def bot_move(self, state: dict, seat: int, rng: random.Random) -> dict:
        bodies = state["bodies"]
        ball = bodies[BALL]
        noise = math.radians(BOT_NOISE.get(state.get("bot_level"), 1.8))
        attack_y = 0.0 if seat == 0 else H           # rakip kalesinin çizgisi
        own_y = H if seat == 0 else 0.0
        plans = []
        for k in range(5):
            px, py = bodies[seat * 5 + k]
            for gx in (W / 2, GOAL_L + 90, GOAL_R - 90):
                ux, uy = gx - ball[0], attack_y - ball[1]
                d = math.hypot(ux, uy) or 1.0
                ux, uy = ux / d, uy / d
                # Hayalet nokta: pulun topa çarpacağı andaki merkezi
                hx, hy = ball[0] - ux * (RP + RB), ball[1] - uy * (RP + RB)
                vx, vy = hx - px, hy - py
                dist = math.hypot(vx, vy) or 1.0
                cut = (vx * ux + vy * uy) / dist
                if cut < 0.35:
                    continue
                plans.append((cut * 1000 / (dist + d), k, math.atan2(vy, vx), 1.0))
        plans.sort(reverse=True)
        if not plans:
            # Topu kaleye çeviremiyorsa en yakın pulla topa doğrudan vur (en azından uzaklaştır)
            k = min(range(5), key=lambda i: math.dist(bodies[seat * 5 + i], ball))
            px, py = bodies[seat * 5 + k]
            plans = [(0, k, math.atan2(ball[1] - py, ball[0] - px), 0.8)]
        # Savunma seçeneği: topa en yakın pulu top ile kendi kalesinin arasına yavaşça çek (riskli vuruş yerine)
        guard = min(range(5), key=lambda i: math.dist(bodies[seat * 5 + i], ((ball[0] + W / 2) / 2, (ball[1] + own_y) / 2)))
        gx, gy = bodies[seat * 5 + guard]
        tx, ty = (ball[0] + W / 2) / 2, (ball[1] * 2 + own_y) / 3
        defend = (0, guard, math.atan2(ty - gy, tx - gx), min(0.5, 0.08 + math.dist((gx, gy), (tx, ty)) / 3000))
        best, best_score = None, -math.inf
        # Her hücum planını üç güçle dener (yavaş, orta, sert): hangisi topu en iyi yere götürüyorsa o
        tries = [(k, angle, p) for _, k, angle, _ in plans[:3] for p in (0.6, 0.8, 1.0)]
        spread = max(noise, math.radians(1.5))
        for k, angle, power in [*tries, defend[1:]]:
            # Elin titremesi hesaba katılır: tam isabet ile sağa ve sola sapan vuruşların EN KÖTÜSÜ plana puan olur
            # (yoksa bot ufak sapmayla kendi kalesine giden riskli vuruşları seçiyordu)
            score = math.inf
            for side in (-1.6, 0, 1.6):
                sim = simulate([list(b) for b in bodies], seat * 5 + k, shot_speed(power), angle + side * spread,
                               record=False, max_seconds=5, closed=state["kickoff"])
                bx, by = sim["bodies"][BALL]
                mine = (sim["goal"] == "top") == (seat == 0)
                value = (10000 if mine else -10000) if sim["goal"] else 0
                value += abs(by - own_y) - abs(by - attack_y) * 0.6 - abs(bx - W / 2) * 0.1
                score = min(score, value)
            if score > best_score:
                best, best_score = (k, angle, power), score
        k, angle, power = best
        return {"piece": k, "angle": angle + rng.gauss(0, noise), "power": min(1.0, max(0.2, power * rng.uniform(0.92, 1.08)))}

    def view(self, state: dict, seat: int | None) -> dict:
        view = dict(state)
        del view["formations"]              # rakibin yeni dizilişi santraya kadar gizli
        view["field"] = {"w": W, "h": H, "rp": RP, "rb": RB, "goal_w": GOAL_W, "goal_depth": GOAL_DEPTH}
        view["goals_to_win"] = GOALS_TO_WIN
        view["max_turns"] = MAX_TURNS
        return view
