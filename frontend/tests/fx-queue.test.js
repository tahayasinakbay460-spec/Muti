// Animasyon sırası: öncelik, kendi hediyen öne geçer, sıra sınırında en düşük öncelikli atılır.
// Çalıştırmak için (kök klasörde): node --test "frontend/tests/*.test.js"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFxQueue, FX_PRIORITY } from '../js/fx/queue.js';

const drain = (queue) => {
  const out = [];
  while (queue.size) out.push(queue.shift().id);
  return out;
};

test('büyük hediye girişten, giriş orta hediyeden önce; aynı öncelikte gelen sırayla', () => {
  const queue = createFxQueue();
  queue.push({ id: 'orta1', priority: FX_PRIORITY.medium });
  queue.push({ id: 'giris', priority: FX_PRIORITY.entry });
  queue.push({ id: 'buyuk1', priority: FX_PRIORITY.big });
  queue.push({ id: 'buyuk2', priority: FX_PRIORITY.big });
  queue.push({ id: 'orta2', priority: FX_PRIORITY.medium });
  assert.deepEqual(drain(queue), ['buyuk1', 'buyuk2', 'giris', 'orta1', 'orta2']);
});

test('kendi gönderdiğin hediye kendi önceliğindekilerin önüne geçer', () => {
  const queue = createFxQueue();
  queue.push({ id: 'baskasi', priority: FX_PRIORITY.big });
  queue.push({ id: 'benim', priority: FX_PRIORITY.big, mine: true });
  queue.push({ id: 'giris', priority: FX_PRIORITY.entry, mine: true });
  assert.deepEqual(drain(queue), ['benim', 'baskasi', 'giris']);
});

test('sıra dolunca en düşük öncelikli en eski atılır, kendi hediyen atılmaz', () => {
  const queue = createFxQueue({ maxSize: 3 });
  queue.push({ id: 'benim-orta', priority: FX_PRIORITY.medium, mine: true });
  queue.push({ id: 'orta-eski', priority: FX_PRIORITY.medium });
  queue.push({ id: 'buyuk', priority: FX_PRIORITY.big });
  queue.push({ id: 'orta-yeni', priority: FX_PRIORITY.medium });
  assert.deepEqual(drain(queue), ['buyuk', 'benim-orta', 'orta-yeni']);
});

test('yoğun odada sıra hiçbir zaman sınırı aşmaz', () => {
  const queue = createFxQueue({ maxSize: 20 });
  for (let i = 0; i < 500; i += 1) queue.push({ id: i, priority: (i % 3) + 1 });
  assert.equal(queue.size, 20);
  // Kalanların hepsi en yüksek öncelikli olanlar
  assert.ok(queue.peekAll().every((item) => item.priority === FX_PRIORITY.big));
});
