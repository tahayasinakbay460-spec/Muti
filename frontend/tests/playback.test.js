// Tarayıcının durdurduğu ses/görüntüyü yeniden başlatma (voice/playback.js), sahte öğelerle.
// Çalıştırmak için (kök klasörde): node --test "frontend/tests/*.test.js"
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';

// Sahte document: dokunuş ve "sayfa yeniden görünür oldu" olaylarını elle tetikleriz
const doc = new EventTarget();
doc.visibilityState = 'visible';
globalThis.document = doc;
const { guardMedia, onAutoplayBlocked, runOnNextTap } = await import('../js/voice/playback.js');

class FakeMedia extends EventTarget {
  constructor() {
    super();
    Object.assign(this, { isConnected: true, paused: false, ended: false, blocked: false, plays: 0 });
    this.trackState = 'live';
    this.srcObject = { getTracks: () => [{ readyState: this.trackState }] };
  }
  play() {
    this.plays += 1;
    if (this.blocked) return Promise.reject(new Error('NotAllowedError'));
    this.paused = false;
    return Promise.resolve();
  }
  // Tarayıcı durdurdu
  stop() {
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
  }
}

const tap = () => doc.dispatchEvent(new Event('pointerdown'));

test('tarayıcı durdurunca kendiliğinden yeniden başlar', async () => {
  const media = new FakeMedia();
  guardMedia(media);
  media.stop();
  await wait(5);
  assert.equal(media.plays, 1);
  assert.equal(media.paused, false);
});

test('ekrandan kalkan ya da yayını biten öğe yeniden başlatılmaz', async () => {
  const removed = new FakeMedia();
  guardMedia(removed);
  removed.isConnected = false;
  removed.stop();
  const ended = new FakeMedia();
  guardMedia(ended);
  ended.trackState = 'ended';
  ended.stop();
  await wait(5);
  assert.equal(removed.plays, 0);
  assert.equal(ended.plays, 0);
});

test('tarayıcı izin vermezse ilk dokunuşta başlar', async () => {
  const media = new FakeMedia();
  guardMedia(media);
  media.blocked = true;
  media.stop();
  await wait(5);
  assert.equal(media.paused, true);
  media.blocked = false;
  tap();
  await wait(5);
  assert.equal(media.paused, false);
});

test('ısrarla durdurulursa sonsuz döngüye girmez, dokunuşu bekler', async () => {
  const media = new FakeMedia();
  guardMedia(media);
  for (let i = 0; i < 6; i += 1) {
    media.stop();
    await wait(2);
  }
  assert.equal(media.plays, 3);   // en fazla 3 kendiliğinden deneme
  assert.equal(media.paused, true);
  tap();
  await wait(5);
  assert.equal(media.paused, false);
});

test('uygulamaya geri dönünce duranlar başlar', async () => {
  const media = new FakeMedia();
  guardMedia(media);
  media.blocked = true;
  media.stop();
  await wait(5);
  media.blocked = false;
  doc.dispatchEvent(new Event('visibilitychange'));
  await wait(5);
  assert.equal(media.paused, false);
});

test('birden çok iş tek dokunuşta çalışır', () => {
  let count = 0;
  runOnNextTap(() => { count += 1; });
  runOnNextTap(() => { count += 1; });
  tap();
  tap();   // ikinci dokunuş tekrar çalıştırmaz
  assert.equal(count, 2);
});

test('Agora autoplay haberi: oda ve arama birbirinin dinleyicisini silmez', () => {
  const AgoraRTC = {};
  const calls = [];
  const stopRoom = onAutoplayBlocked(AgoraRTC, () => calls.push('room'));
  const stopCall = onAutoplayBlocked(AgoraRTC, () => calls.push('call'));
  AgoraRTC.onAutoplayFailed();
  assert.deepEqual(calls, ['room', 'call']);
  stopCall();
  AgoraRTC.onAutoplayFailed();
  assert.deepEqual(calls, ['room', 'call', 'room']);
  stopRoom();
});
