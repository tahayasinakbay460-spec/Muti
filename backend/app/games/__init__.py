"""
Oyun motorları (yalnızca kurallar). Bkz. base.py. Hızlı eşleşmede oynanabilen oyunlar burada kayıtlıdır.
"""
from app.games.backgammon import Backgammon
from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome
from app.games.connect4 import Connect4
from app.games.okey101 import Okey101
from app.games.rps import RockPaperScissors

ENGINES: dict[str, GameEngine] = {engine.name: engine for engine in (Connect4(), RockPaperScissors(), Backgammon(), Okey101())}

__all__ = ["CONTINUE", "ENGINES", "GameEngine", "InvalidMove", "Outcome"]
