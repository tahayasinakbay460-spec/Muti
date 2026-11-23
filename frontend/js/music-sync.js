// Oda müziğinin "şu an kaçıncı saniyede olmalı" hesabı. DOM'a dokunmaz; Node ile test edilir.
// Sunucu (backend services/music_service.py) yalnızca şunu söyler: hangi şarkı, 0. saniyesi hangi ana
// denk geliyor (started_at), duraklatıldı mı, duraklatıldıysa kaldığı saniye (position) ve kendi saati
// (server_time). Her cihaz şarkıyı kendisi çalar ve buna göre doğru saniyeye gider.

// Cihazın saati sunucununkinden ne kadar ileride (ms). Telefon saati birkaç saniye kayık olabilir;
// düzeltilmezse herkes şarkının farklı yerini duyar.
export function clockOffset(serverTimeIso, nowMs = Date.now()) {
  return nowMs - new Date(serverTimeIso).getTime();
}

// Şarkının şu an çalınması gereken saniyesi
export function musicPosition(music, offsetMs, nowMs = Date.now()) {
  if (music.paused || !music.started_at) return music.position;
  const seconds = (nowMs - offsetMs - new Date(music.started_at).getTime()) / 1000;
  return Math.max(0, Math.min(seconds, music.track.duration_seconds));
}

// Çalan yer ile olması gereken yer arasındaki fark bu kadarı geçerse sar (küçük farkta sarmak
// sesi kesik kesik yapar)
export const RESYNC_SECONDS = 1.5;
export const needsResync = (current, expected) => Math.abs(current - expected) > RESYNC_SECONDS;
