// Futbol dizilişi: hazır düzenler kurala uyar, kural ihlalleri yakalanır (liste sunucuyla test_soccer.py'de karşılaştırılır)
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, clampSpot, formationProblem } from '../js/games/soccer-formation.js';

test('hazır düzenler geçerli', () => {
  for (const p of PRESETS) assert.equal(formationProblem(p.spots), null, p.id);
});

test('kural ihlalleri', () => {
  const base = [[500, 80], [100, 200], [900, 200], [300, 500]];
  assert.equal(formationProblem([...base, [700, 500]]), null);
  assert.match(formationProblem([...base, [310, 510]]), /üst üste/);
  assert.match(formationProblem([...base, [500, 700]]), /topa/);
  assert.match(formationProblem([...base, [700, 1200]]), /yarı saha/);
  assert.match(formationProblem([[300, 100], [500, 100], [700, 100], [300, 500], [700, 500]]), /Ceza/);
  assert.ok(formationProblem(null) && formationProblem(base) && formationProblem([...base, [NaN, 5]]));
});

test('sürüklenen pul yarı sahanın içinde kalır', () => {
  assert.deepEqual(clampSpot([-50, 2000]), [68, 722]);
});
