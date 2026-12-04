// 101 Okey ekran kuralları sunucudakiyle aynı sonucu veriyor mu? (backend tests/test_okey101.py ile aynı örnekler)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, isPair, canAttach, openPlan, placeInRack, arrange, SLOTS } from '../js/games/okey-rules.js';

const OKEY = [2, 7];                       // mavi 7
const [R, Y, B, K] = [0, 1, 2, 3];
const t = (c, n, copy = 0) => c * 26 + (n - 1) * 2 + copy;
const JOKER = t(B, 7);
const FAKE = [104, 105];

test('seri, takım, okey ve sahte okey', () => {
  assert.equal(analyze([t(R, 1), t(R, 2), t(R, 3)], OKEY).value, 6);
  assert.equal(analyze([t(R, 12), t(R, 13), t(R, 1)], OKEY), null);
  assert.equal(analyze([t(R, 9), JOKER, t(R, 11)], OKEY).value, 30);
  assert.equal(analyze([t(R, 12), t(R, 13), JOKER], OKEY).value, 36);
  assert.equal(analyze([t(B, 5), t(B, 6), FAKE[0]], OKEY).value, 18);
  assert.equal(analyze([t(R, 7), t(Y, 7), FAKE[0], t(B, 7, 1)], OKEY).value, 28);
  assert.equal(analyze([t(K, 13), JOKER, t(B, 7, 1)], OKEY).value, 39);
  assert.equal(analyze([t(R, 9), t(Y, 9), t(B, 9), t(K, 9), JOKER], OKEY), null);
  assert.ok(isPair([FAKE[0], FAKE[1]], OKEY) && isPair([t(R, 4), JOKER], OKEY));
  assert.ok(!isPair([t(R, 4), t(Y, 4)], OKEY));
});

test('işleme', () => {
  const run = { kind: 'run', tiles: [1, 2, 3], reps: [], color: R, start: 3 };
  assert.ok(canAttach(run, t(R, 6), OKEY) && canAttach(run, t(R, 2), OKEY) && !canAttach(run, t(R, 7), OKEY));
  const group = { kind: 'set', tiles: [1, 2, 3], reps: [[R, 8], [Y, 8], [K, 8]], number: 8 };
  assert.ok(canAttach(group, t(B, 8), OKEY) && !canAttach(group, t(R, 8, 1), OKEY));
});

test('ıstakadaki gruplardan açma planı ve katlamalı eşik', () => {
  const rack = Array(SLOTS).fill(null);
  [t(K, 11), t(K, 12), t(K, 13), null, t(R, 10), t(Y, 10), t(B, 10), t(K, 10), null, t(Y, 11), t(Y, 12), t(Y, 13), null, t(R, 1)]
    .forEach((id, i) => { rack[i] = id; });
  const plan = openPlan(rack, { okey: OKEY, opened: null, handSize: 11 });
  assert.equal(plan.perTotal, 112);
  assert.equal(plan.plan.mode, 'per');
  assert.ok(plan.plan.keepsOne);
  assert.equal(openPlan(rack, { okey: OKEY, opened: null, handSize: 11, need: { per: 113, pair: 5 } }).plan, null);
});

test('ıstakada araya sokma ve dizme', () => {
  const rack = Array(SLOTS).fill(null);
  rack[0] = 10; rack[1] = 11; rack[2] = 12;
  const next = placeInRack(rack, 50, 1);
  assert.deepEqual(next.slice(0, 4), [10, 50, 11, 12]);
  const arranged = arrange(next, [[11, 12]], OKEY);
  assert.deepEqual(arranged.slice(0, 2), [11, 12]);
  assert.equal(arranged.filter((x) => x !== null).length, 4);
});

test('per bütün halinde taşınır, aradakiler itilir', async () => {
  const { placeGroupInRack } = await import('../js/games/okey-rules.js');
  const rack = Array(SLOTS).fill(null);
  [10, 11, 12].forEach((id, i) => { rack[i] = id; });       // 0,1,2: per
  rack[5] = 50;
  rack[6] = 51;
  // Perin en sağdakini 6. yuvaya bırak: per 4-5-6'ya, 50 ve 51 sağa itilir
  const moved = placeGroupInRack(rack, [10, 11, 12], 6);
  assert.deepEqual(moved.slice(0, 9), [null, null, null, null, 10, 11, 12, 50, 51]);
  // Alt sıraya taşı; sıranın başına taşmaz
  const down = placeGroupInRack(rack, [10, 11, 12], 15);
  assert.deepEqual(down.slice(15, 18), [10, 11, 12]);
  assert.equal(down.filter((id) => id !== null).length, 5);
  // Sırada yer yoksa değişmez
  const full = Array(SLOTS).fill(null).map((_, i) => (i < 15 ? 100 + i : null));
  full[15] = 1; full[16] = 2;
  assert.deepEqual(placeGroupInRack(full, [1, 2], 5), full);
});

test('ıstakada seri sırayla durmalı (7-8-9 ya da 9-8-7)', async () => {
  const { analyzeInRack, orderGroup, rackGroups } = await import('../js/games/okey-rules.js');
  assert.equal(analyzeInRack([t(R, 7), t(R, 8), t(R, 9)], OKEY).value, 24);
  assert.equal(analyzeInRack([t(R, 9), t(R, 8), t(R, 7)], OKEY).value, 24);
  assert.equal(analyzeInRack([t(R, 7), t(R, 9), t(R, 8)], OKEY), null);
  assert.equal(analyzeInRack([t(R, 9), JOKER, t(R, 11)], OKEY).value, 30);       // okey ortada 10
  assert.equal(analyzeInRack([JOKER, t(R, 9), t(R, 11)], OKEY), null);            // okey başta: 8-9-11 olmaz
  assert.equal(analyzeInRack([t(R, 4), t(Y, 4), t(B, 4)], OKEY).kind, 'set');     // takımda sıra önemsiz
  assert.equal(analyzeInRack([t(R, 13), t(R, 12), JOKER], OKEY).value, 36);      // 13-12-11
  assert.deepEqual(orderGroup([t(R, 9), t(R, 7), JOKER], OKEY), [t(R, 7), JOKER, t(R, 9)]);
  const rack = Array(SLOTS).fill(null);
  [t(R, 7), t(R, 9), t(R, 8)].forEach((id, i) => { rack[i] = id; });
  assert.equal(rackGroups(rack, OKEY)[0].kind, null);
});
