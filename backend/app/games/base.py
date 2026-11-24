"""
Oyun motoru sözleşmesi.

MOTOR NEDİR? Bir oyunun yalnızca KURALLARI: tahta nasıl başlar, hamle geçerli mi, kim kazandı, süre
dolunca ne olur, bot ne oynar. Ağ, WebSocket, veritabanı, zamanlayıcı yoktur; bunları maç yöneticisi
(`realtime/play.py`) yapar. Böylece kurallar tek başına test edilir ve aynı motor hem hızlı eşleşmede
hem (ileride) sesli oda masalarında kullanılır.

Yeni oyun eklemek = bu sınıftan türeyen yeni bir dosya + `games/__init__.py` içindeki ENGINES'e kayıt.

Durum (state) sade bir sözlüktür (dict): JSON'a çevrilebilir, ileride Redis'te saklanabilir.
"""
import random
from dataclasses import dataclass


class InvalidMove(Exception):
    """Kurala aykırı hamle. `code` istemciye gider (ör. "not_your_turn")."""

    def __init__(self, code: str, detail: str):
        super().__init__(detail)
        self.code = code
        self.detail = detail


@dataclass
class Outcome:
    """Hamleden sonra oyun bitti mi? Bittiyse kazanan (sıra numarası; berabere = None) ve sebep."""
    finished: bool = False
    winner: int | None = None
    reason: str | None = None        # "win" | "draw" | "forfeit"


CONTINUE = Outcome()


class GameEngine:
    name: str = ""            # kod adı ("connect4")
    title: str = ""           # ekranda görünen ad
    players: int = 2          # kaç kişilik
    move_seconds: int = 30    # hamle süresi; dolunca `on_timeout`

    def new_state(self, rng: random.Random) -> dict:
        raise NotImplementedError

    def to_move(self, state: dict) -> list[int]:
        """Şu an hamle yapması beklenen oyuncuların sırası (aynı anda seçilen oyunlarda birden çok)."""
        raise NotImplementedError

    def apply(self, state: dict, seat: int, move) -> Outcome:
        """Hamleyi uygular (state'i değiştirir). Kurala aykırıysa InvalidMove; durum değişmez."""
        raise NotImplementedError

    def on_timeout(self, state: dict) -> Outcome:
        """Süre doldu: varsayılan olarak sırası gelip oynamayan hükmen kaybeder."""
        late = self.to_move(state)
        if self.players == 2 and len(late) == 1:
            return Outcome(True, 1 - late[0], "forfeit")
        return Outcome(True, None, "forfeit")

    def view(self, state: dict, seat: int | None) -> dict:
        """Oyuncuya (seat) ya da izleyiciye (None) gösterilecek durum. Gizli bilgi burada saklanır."""
        return dict(state)

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        raise NotImplementedError
