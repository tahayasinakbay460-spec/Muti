// Arka plandaki oda / canlı yayın kuralları.
// Çalıştırmak için (kök klasörde): node --test "frontend/tests/*.test.js"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shouldCloseSession, sessionTile, SESSION_FALLBACK } from '../js/session-rules.js';

const room5 = { kind: 'room', id: '5' };
const live7 = { kind: 'live', id: '7' };

test('açık oturum yoksa kapatılacak bir şey yok', () => {
  assert.equal(shouldCloseSession(null, { isPublic: true }), false);
});

test('sıradan sayfaya geçince oturum arka planda kalır', () => {
  assert.equal(shouldCloseSession(room5, {}), false);
  assert.equal(shouldCloseSession(live7, {}), false);
});

test('aynı oda / yayına dönünce kapanmaz', () => {
  assert.equal(shouldCloseSession(room5, { kind: 'room', id: '5' }), false);
  assert.equal(shouldCloseSession(live7, { kind: 'live', id: '7' }), false);
});

test('başka oda ya da yayına girince eskisi kapanır (aynı anda tek ses)', () => {
  assert.equal(shouldCloseSession(room5, { kind: 'room', id: '6' }), true);
  assert.equal(shouldCloseSession(room5, { kind: 'live', id: '5' }), true);
  assert.equal(shouldCloseSession(live7, { kind: 'room', id: '7' }), true);
  assert.equal(shouldCloseSession(live7, { kind: 'live', id: '8' }), true);
});

test('giriş ekranına (çıkış) gidince kapanır', () => {
  assert.equal(shouldCloseSession(live7, { isPublic: true }), true);
});

test('kısayol içeriği: oda kapağı, yayıncı fotoğrafı', () => {
  const room = { title: 'Sohbet', cover_url: 'c.jpg', host: { display_name: 'Ada', avatar_url: 'a.jpg' } };
  assert.deepEqual(sessionTile('room', '5', room), {
    href: '#/room/5', image: 'c.jpg', badge: 'ODA', label: 'Sohbet odasına dön', closeLabel: 'Odadan çık',
  });
  const live = sessionTile('live', '7', room);
  assert.equal(live.href, '#/live/7');
  assert.equal(live.image, 'a.jpg');
  assert.equal(live.badge, 'CANLI');
  assert.equal(live.label, 'Ada yayınına dön');
  // Yayıncının fotoğrafı yoksa oda kapağı
  assert.equal(sessionTile('live', '7', { title: 'T', cover_url: 'c.jpg' }).image, 'c.jpg');
});

test('çıkışta dönülecek sayfa', () => {
  assert.equal(SESSION_FALLBACK.room, '#/rooms');
  assert.equal(SESSION_FALLBACK.live, '#/rooms?tab=live');
});
