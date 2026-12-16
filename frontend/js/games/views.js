// Oyun tahtalarının çizimi (yalnızca HTML üretir; kurallar sunucuda). Hızlı oyun ekranı kullanır.
// Yeni oyun = kendi dosyasında bir görünüm nesnesi + buraya GAME_VIEWS kaydı.
import { backgammonView } from './backgammon.js';
import { okeyView } from './okey.js';
import { ludoView } from './ludo.js';
import { batakView } from './batak.js';
import { wordView } from './wordconnect.js';
import { billiardsView } from './billiards.js';
import { connect4View } from './connect4.js';
import { soccerView } from './soccer.js';

export const GAME_VIEWS = {
  connect4: connect4View,
  backgammon: backgammonView,
  okey101: okeyView,
  ludo: ludoView,
  batak: batakView,
  wordconnect: wordView,
  billiards: billiardsView,
  soccer: soccerView,
};
