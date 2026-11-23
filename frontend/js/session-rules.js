// Arka planda açık kalabilen ekranların (sesli oda, canlı yayın) kuralları.
// DOM'a dokunmaz; bu yüzden Node ile test edilebilir (frontend/tests/session-rules.test.js).

// Odadan / yayından "çık" denince dönülecek sayfa (geçmiş yoksa)
export const SESSION_FALLBACK = { room: '#/rooms', live: '#/rooms?tab=live' };

// Yeni sayfaya geçerken açık oturum (oda ya da yayın) kapanmalı mı?
// active: { kind, id } açık olan; next: { isPublic, kind, id } gidilen sayfa (kind yoksa sıradan sayfa).
// Kapanır: giriş ekranı (çıkış yapıldı) ya da başka bir oda/yayın — aynı anda tek ses kaynağı olsun.
// Kapanmaz: sıradan sayfa (oturum arka plana geçer) ya da aynı oda/yayına dönüş.
export function shouldCloseSession(active, next) {
  if (!active) return false;
  if (next.isPublic) return true;
  return Boolean(next.kind) && (next.kind !== active.kind || next.id !== active.id);
}

// Sağ alttaki kare kısayolun içeriği
export function sessionTile(kind, id, room) {
  if (kind === 'live') {
    const name = room.host?.display_name || room.title;
    return {
      href: `#/live/${id}`,
      image: room.host?.avatar_url || room.cover_url,
      badge: 'CANLI',
      label: `${name} yayınına dön`,
      closeLabel: 'Yayından çık',
    };
  }
  return {
    href: `#/room/${id}`,
    image: room.cover_url,
    badge: 'ODA',
    label: `${room.title} odasına dön`,
    closeLabel: 'Odadan çık',
  };
}
