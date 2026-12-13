// Bilardo masası: vuruş oynatma, kılavuz çizgisi, dönüş matrisi, ekran ölçüleri
import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window ??= { devicePixelRatio: 2 };      // doku dosyası ekran yoğunluğunu okur
const { billiardsLayout, rollMatrix, sampleShot, traceShot } = await import('../js/games/billiards-board.js');

const row = (x, y) => [x, y, ...Array(30).fill(-1)];

test('sampleShot: iki kare arası doldurulur, cebe düşen top kaybolur', () => {
  const shot = { frames: [row(0, 100), row(100, 100), row(-1, -1)], times: [0, 50, 60] };
  assert.deepEqual(sampleShot(shot, 25).balls[0], [50, 100]);
  assert.deepEqual(sampleShot(shot, 55).balls[0], [100, 100]);
  const end = sampleShot(shot, 500);
  assert.equal(end.balls[0], null);
  assert.equal(end.done, true);
});

test('traceShot: ilk çarpılan topu ve gideceği yönü bulur', () => {
  const balls = Array(16).fill(null);
  balls[0] = [500, 600];
  balls[3] = [1000, 600];
  balls[4] = [1500, 600];
  const hit = traceShot(balls, 0);
  assert.equal(hit.ball, 3);
  assert.ok(Math.abs(hit.object[0] - 1) < 1e-9);
  assert.equal(traceShot(balls, Math.PI).ball, null);
});

test('rollMatrix: sağa çeyrek tur yuvarlanınca üstteki nokta sağa gelir, matris bozulmaz', () => {
  const m = rollMatrix([1, 0, 0, 0, 1, 0, 0, 0, 1], 1, 0, Math.PI / 2);
  assert.ok(Math.abs(m[6] - 1) < 1e-9 && Math.abs(m[8]) < 1e-9);      // yerel z → ekranda +x
  assert.ok(Math.abs(Math.hypot(m[0], m[1], m[2]) - 1) < 1e-9);
});

test('billiardsLayout: masa, cetvel ve sohbet çubuğu küçük telefonda da üst üste binmez', () => {
  for (const [w, h] of [[320, 568], [360, 640], [390, 844], [430, 932]]) {
    const L = billiardsLayout(w, h);
    assert.ok(L.outer.y >= L.top && L.ruler.y >= L.outer.y + L.outer.h);
    assert.ok(L.ruler.y + L.ruler.h <= h - L.bar, `${w}x${h}`);
    assert.ok(L.col >= 50);
  }
});
