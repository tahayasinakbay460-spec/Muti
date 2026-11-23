// Müzik saniye hesabı ve paylaşma linki.
// Çalıştırmak için (kök klasörde): node --test "frontend/tests/*.test.js"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockOffset, musicPosition, needsResync } from '../js/music-sync.js';
import { shareUrl, findAppLink } from '../js/share-link.js';

const track = { duration_seconds: 200 };
const at = (iso) => new Date(iso).getTime();

test('çalan şarkının saniyesi: sunucu saatine göre', () => {
  const music = { track, paused: false, started_at: '2026-11-23T10:00:00Z', position: 0 };
  assert.equal(musicPosition(music, 0, at('2026-11-23T10:00:30Z')), 30);
  // Cihaz saati 5 sn ileride: yine 30. saniye
  const offset = clockOffset('2026-11-23T10:00:30Z', at('2026-11-23T10:00:35Z'));
  assert.equal(offset, 5000);
  assert.equal(musicPosition(music, offset, at('2026-11-23T10:00:35Z')), 30);
});

test('duraklatılmışsa kaldığı yer; sınırların dışına çıkmaz', () => {
  assert.equal(musicPosition({ track, paused: true, started_at: null, position: 42 }, 0), 42);
  const music = { track, paused: false, started_at: '2026-11-23T10:00:00Z', position: 0 };
  assert.equal(musicPosition(music, 0, at('2026-11-23T11:00:00Z')), 200);
  assert.equal(musicPosition(music, 0, at('2026-11-23T09:59:00Z')), 0);
});

test('küçük kaymada sarılmaz, büyükte sarılır', () => {
  assert.equal(needsResync(10, 11), false);
  assert.equal(needsResync(10, 12), true);
});

test('paylaşma linki ve mesajdaki linki tanıma', () => {
  assert.equal(shareUrl('https://mutishow.tech', 'live', 12), 'https://mutishow.tech/#/live/12');
  assert.equal(shareUrl('http://127.0.0.1:5500', 'voice', 3), 'http://127.0.0.1:5500/#/room/3');
  assert.deepEqual(findAppLink('Gel bak 🔴 https://mutishow.tech/#/live/12'), { kind: 'live', id: 12 });
  assert.deepEqual(findAppLink('#/room/7 odası'), { kind: 'room', id: 7 });
  assert.equal(findAppLink('#/profile/7'), null);
  assert.equal(findAppLink(null), null);
});
