"""
Oyun motorları (yalnızca kurallar). Bkz. base.py. Hızlı eşleşmede oynanabilen oyunlar burada kayıtlıdır.
"""
from app.games.backgammon import Backgammon
from app.games.batak import Batak
from app.games.billiards import Billiards
from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome
from app.games.connect4 import Connect4
from app.games.ludo import Ludo
from app.games.okey101 import Okey101
from app.games.rps import RockPaperScissors
from app.games.wordconnect import WordConnect

ENGINES: dict[str, GameEngine] = {engine.name: engine for engine in (Connect4(), RockPaperScissors(), Backgammon(), Okey101(), Ludo(), Batak(), WordConnect(), Billiards())}

__all__ = ["CONTINUE", "ENGINES", "GameEngine", "InvalidMove", "Outcome"]
