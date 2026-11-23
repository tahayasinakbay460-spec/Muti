// Oda / canlı yayın paylaşma linki. DOM'a dokunmaz; Node ile test edilir.

// Paylaşılan link: uygulamanın adresi + ekranın yolu (ör. https://mutishow.tech/#/live/12)
export function shareUrl(appUrl, kind, id) {
  return `${appUrl}/#/${kind === 'live' ? 'live' : 'room'}/${id}`;
}

// Mesaj metninde uygulama içi bir oda/yayın linki var mı? Varsa { kind, id }.
// Yalnızca yol kısmına bakılır (#/live/12): link hangi adresten kopyalanmış olursa olsun açılır.
const APP_LINK = /#\/(live|room)\/(\d+)\b/;

export function findAppLink(text) {
  const match = APP_LINK.exec(text || '');
  return match ? { kind: match[1], id: Number(match[2]) } : null;
}
