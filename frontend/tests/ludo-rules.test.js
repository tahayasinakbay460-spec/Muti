// Ludo tahtası geometrisi: yol 52 farklı kare, çıkış kareleri ve ev yolları sunucunun kurallarıyla uyumlu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PATH, LANES, TRACK, FINISH, cellOf, hops, startSquare, SAFE_SQUARES, quarterTurns, cornerOf } from '../js/games/ludo-rules.js';

const key = ([r, c]) => `${r}:${c}`;

test('ortak yol 52 farklı kare ve her adım komşu kareye gider', () => {
  assert.equal(PATH.length, TRACK);
  assert.equal(new Set(PATH.map(key)).size, TRACK);
  for (let i = 0; i < TRACK; i++) {
    const [r1, c1] = PATH[i];
    const [r2, c2] = PATH[(i + 1) % TRACK];
    // Köşe dönüşlerinde (kolun ucunda) çapraz geçiş olur: en fazla 1 satır + 1 sütun
    assert.ok(Math.abs(r1 - r2) <= 1 && Math.abs(c1 - c2) <= 1, `adım ${i}`);
  }
});

test('çıkış kareleri resimdeki yerlerde: yeşil alt kol, sarı sol kol, mavi üst kol, kırmızı sağ kol', () => {
  assert.deepEqual(PATH[startSquare(0)], [13, 6]);
  assert.deepEqual(PATH[startSquare(1)], [6, 1]);
  assert.deepEqual(PATH[startSquare(2)], [1, 8]);
  assert.deepEqual(PATH[startSquare(3)], [8, 13]);
  assert.equal(SAFE_SQUARES.size, 8);
});

test('her rengin son yol karesi kendi ev yolunun girişine komşu', () => {
  for (let c = 0; c < 4; c++) {
    const [r, col] = PATH[(c * 13 + 50) % TRACK];
    const [lr, lc] = LANES[c][0];
    assert.ok(Math.abs(r - lr) + Math.abs(col - lc) === 1, `renk ${c}`);
  }
});

test('taşın yolu kare kare; evden çıkış tek adım', () => {
  assert.equal(hops(0, -1, 0).length, 1);
  assert.equal(hops(0, 48, 53).length, 5);
  assert.deepEqual(hops(1, 10, 11)[0], cellOf(1, 11));
  assert.notDeepEqual(cellOf(0, FINISH), cellOf(1, FINISH));
});

test('tahta benim rengim sol altta olacak şekilde döner', () => {
  assert.equal(quarterTurns(0), 0);
  assert.equal(quarterTurns(2), 2);
  assert.equal(cornerOf(2, 2), 0);
  assert.equal(cornerOf(0, 2), 2);
});
