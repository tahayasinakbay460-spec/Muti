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

# ŞANS KAYNAĞI: Bütün oyunlarda zar, deste karıştırma, bulmaca seçimi yalnızca bundan çekilir.
# `SystemRandom` işletim sisteminin şifreleme kalitesindeki kaynağını (os.urandom) kullanır: tohumu (seed)
# yoktur, geçmiş sonuçlar izlense bile sıradaki tahmin edilemez. Sıradan `random.Random` (Mersenne Twister)
# 624 çıktısı izlenince tamamen çözülür; parası/ödülü olabilecek oyunlarda kullanılmaz (test bunu denetler).
SECURE_RNG = random.SystemRandom()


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
    reason: str | None = None        # "win" | "draw" | "forfeit" | "mars" (tavla)


CONTINUE = Outcome()


class GameEngine:
    name: str = ""            # kod adı ("connect4")
    title: str = ""           # ekranda görünen ad
    players: int = 2          # kaç kişilik
    move_seconds: int = 30    # hamle süresi; dolunca `on_timeout`

    shares_aim: bool = False  # sırası olanın nişanı rakibe canlı gösterilsin mi (bilardo, `play:aim`)

    # Masa kuralı seçenekleri: {ad: varsayılan}. Oyuncu sıraya girerken seçer; aynı seçeneği isteyenler eşleşir.
    options: dict = {}

    def clean_options(self, raw) -> dict:
        """İstemciden gelen seçenekleri süzer: yalnızca bilinen adlar ve doğru türde değerler kalır."""
        raw = raw if isinstance(raw, dict) else {}
        return {name: raw[name] if isinstance(raw.get(name), type(default)) else default
                for name, default in self.options.items()}

    def queue_key(self, options: dict) -> str:
        """Eşleşme sırasının adı: varsayılandan farklı seçenekler adına eklenir ("okey101:folding")."""
        extra = [name for name, value in sorted(options.items()) if value != self.options.get(name)]
        return ":".join([self.name, *extra])

    def seats(self, options: dict) -> int:
        """Masa kaç kişilik? Varsayılan sabit `players`; seçenekle değişen oyunda (Ludo 2/4) motor söyler."""
        return self.players

    def new_state(self, rng: random.Random) -> dict:
        raise NotImplementedError

    def setup(self, state: dict, seats: int) -> None:
        """Masa kurulduktan sonra (seçenekler duruma yazıldıktan sonra) son hazırlık. Varsayılan: yok."""

    def prepare(self, state: dict, seat: int, setup) -> None:
        """
        Oyuncunun maça getirdiği kişisel hazırlık (futbolda diziliş). `options`tan farkı: masanın kuralı değildir,
        eşleşmeyi etkilemez, her oyuncununki ayrıdır. İstemciden gelir, motor denetler. Varsayılan: yok sayılır.
        """

    def to_move(self, state: dict) -> list[int]:
        """Şu an hamle yapması beklenen oyuncuların sırası (aynı anda seçilen oyunlarda birden çok)."""
        raise NotImplementedError

    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        """
        Hamleyi uygular (state'i değiştirir). Kurala aykırıysa InvalidMove; durum değişmez.
        `rng`: şans gereken oyunlarda (zar) sunucunun rastgele sayı üreteci; istemci zara karışamaz.
        """
        raise NotImplementedError

    def on_timeout(self, state: dict) -> Outcome:
        """
        Süre doldu: varsayılan olarak sırası gelip oynamayan hükmen kaybeder. Motor oyunu bitirmeden
        durumu ilerletip CONTINUE da dönebilir; o zaman maç sürer ve yeni süre başlar.
        """
        late = self.to_move(state)
        if self.players == 2 and len(late) == 1:
            return Outcome(True, 1 - late[0], "forfeit")
        return Outcome(True, None, "forfeit")

    def abandoned(self, state: dict) -> list[int]:
        """Masayı bırakmış sayılan oyuncular (çok kişilik oyunda yerlerine bot geçer). Varsayılan: yok."""
        return []

    def view(self, state: dict, seat: int | None) -> dict:
        """Oyuncuya (seat) ya da izleyiciye (None) gösterilecek durum. Gizli bilgi burada saklanır."""
        return dict(state)

    def extra_seconds(self, state: dict) -> float:
        """Sıradakinin süresine eklenecek saniye (bilardoda önceki vuruşun topları dururken geçen süre)."""
        return 0.0

    def bot_pace(self, state: dict) -> float:
        """Botun düşünme süresinin çarpanı (1 = normal). Oyun, hamlenin türüne göre hızlandırabilir."""
        return 1.0

    def bot_move(self, state: dict, seat: int, rng: random.Random):
        raise NotImplementedError
