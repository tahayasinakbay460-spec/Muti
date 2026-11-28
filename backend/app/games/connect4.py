"""
Dört Bağla: 6 satır × 7 sütun. Taş, seçilen sütunun en altındaki boş hücreye düşer. Yatay, dikey ya da
çapraz dört taş yan yana gelen kazanır; tahta dolarsa berabere.

Tahtada 0 = boş, 1 = birinci oyuncu (sıra 0), 2 = ikinci oyuncu (sıra 1).
"""
import random

from app.games.base import CONTINUE, GameEngine, InvalidMove, Outcome

ROWS, COLUMNS = 6, 7
# Bot ortadaki sütunları sever (ortadan daha çok dörtlü geçer)
CENTER_ORDER = (3, 2, 4, 1, 5, 0, 6)


def drop_row(board: list[list[int]], column: int) -> int | None:
    """Sütuna atılan taşın düşeceği satır; sütun doluysa None."""
    return next((r for r in range(ROWS - 1, -1, -1) if board[r][column] == 0), None)


def winning_line(board: list[list[int]], row: int, column: int) -> list[list[int]] | None:
    """(row, column)'daki taş dörtlü tamamladıysa o hücreler; yoksa None. Dört yöne bakılır."""
    piece = board[row][column]
    for d_row, d_col in ((0, 1), (1, 0), (1, 1), (1, -1)):
        cells = [[row, column]]
        for sign in (1, -1):
            r, c = row + d_row * sign, column + d_col * sign
            while 0 <= r < ROWS and 0 <= c < COLUMNS and board[r][c] == piece:
                cells.append([r, c])
                r, c = r + d_row * sign, c + d_col * sign
        if len(cells) >= 4:
            return cells
    return None


class Connect4(GameEngine):
    name = "connect4"
    title = "Dört Bağla"
    players = 2
    move_seconds = 30

    def new_state(self, rng: random.Random) -> dict:
        # İlk hamleyi kimin yapacağını yazı-tura belirler
        return {"board": [[0] * COLUMNS for _ in range(ROWS)], "turn": rng.randrange(2), "last": None, "line": None}

    def to_move(self, state: dict) -> list[int]:
        return [state["turn"]]

    def apply(self, state: dict, seat: int, move, rng: random.Random | None = None) -> Outcome:
        if seat != state["turn"]:
            raise InvalidMove("not_your_turn", "Sıra sende değil.")
        if not isinstance(move, int) or isinstance(move, bool) or not 0 <= move < COLUMNS:
            raise InvalidMove("invalid_move", "Geçersiz sütun.")
        board = state["board"]
        row = drop_row(board, move)
        if row is None:
            raise InvalidMove("column_full", "Bu sütun dolu.")
        board[row][move] = seat + 1
        state["last"] = [row, move]
        line = winning_line(board, row, move)
        if line:
            state["line"] = line
            return Outcome(True, seat, "win")
        if all(board[0][c] != 0 for c in range(COLUMNS)):
            return Outcome(True, None, "draw")
        state["turn"] = 1 - seat
        return CONTINUE

    # ── Bot ──────────────────────────────────────────────────────────────────
    def bot_move(self, state: dict, seat: int, rng: random.Random) -> int:
        board = state["board"]
        legal = [c for c in range(COLUMNS) if drop_row(board, c) is not None]

        def wins(column: int, piece: int) -> bool:
            row = drop_row(board, column)
            board[row][column] = piece
            result = winning_line(board, row, column) is not None
            board[row][column] = 0
            return result

        me, rival = seat + 1, 2 - seat
        # 1) Kazanabiliyorsa kazan  2) Rakip bir sonraki hamlede kazanacaksa engelle
        for piece in (me, rival):
            for column in legal:
                if wins(column, piece):
                    return column

        # 3) Rakibe kazanç bırakmayan hamleler (taşın üstüne rakip oynayıp kazanamasın)
        def safe(column: int) -> bool:
            row = drop_row(board, column)
            board[row][column] = me
            above_ok = row == 0 or not wins(column, rival)
            board[row][column] = 0
            return above_ok

        candidates = [c for c in legal if safe(c)] or legal
        # 4) Ortayı sever ama her zaman aynı oynamasın (insan gibi biraz rastgele)
        if rng.random() < 0.25:
            return rng.choice(candidates)
        return next(c for c in CENTER_ORDER if c in candidates)
