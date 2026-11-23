// Ses/görüntünün kendiliğinden durmasına karşı koruma (arama, canlı yayın, oda).
//
// NEDEN: Telefon tarayıcıları çalan <video>/<audio> öğesini bizden habersiz durdurabilir:
//   - mikrofon/kamera açılınca (iOS ses oturumunu değiştirir, çalan medyayı duraklatır),
//   - uygulamadan çıkıp dönünce ya da ekran kilitlenip açılınca,
//   - "kullanıcı henüz dokunmadı" diye sesli oynatmaya izin vermeyince (autoplay kuralı).
// Durdurulan öğeyi tekrar başlatan kimse yoksa ekran siyah/donuk kalır; kullanıcı bir yere
// dokununca (tarayıcı bunu izin sayar) ancak geri gelir. Bu dosya durmayı fark edip hemen yeniden
// başlatır; tarayıcı izin vermezse bir sonraki dokunuşta (nereye olursa) başlatır.

const guarded = new Set();          // korunan medya öğeleri
const waitingForTap = new Set();    // dokunuş bekleyen yeniden başlatma işleri
let tapListening = false;

// Tarayıcı "dokunmadan olmaz" dedi: ilk dokunuşta bekleyenlerin hepsini çalıştır.
// Tek bir dinleyici; her durmada yeni dinleyici eklenmez.
export function runOnNextTap(job) {
  waitingForTap.add(job);
  if (tapListening || typeof document === 'undefined') return;
  tapListening = true;
  document.addEventListener('pointerdown', () => {
    tapListening = false;
    const jobs = [...waitingForTap];
    waitingForTap.clear();
    jobs.forEach((run) => run());
  }, { once: true, capture: true });
}

// Öğe hâlâ çalınması gereken bir şey mi? (ekrandan kalktıysa ya da yayın bittiyse bırak)
function shouldPlay(element) {
  if (!element.isConnected || element.ended) return false;
  const stream = element.srcObject;
  if (stream?.getTracks) return stream.getTracks().some((track) => track.readyState === 'live');
  return Boolean(stream || element.src);
}

function resume(element) {
  if (!shouldPlay(element) || !element.paused) return;
  Promise.resolve(element.play()).catch(() => runOnNextTap(() => resume(element)));
}

// Kısa sürede bu kadar çok durursa tarayıcı ısrarla durduruyor demektir: kendi kendine
// başlatmayı bırak, dokunuşu bekle (yoksa "durdur → başlat → durdur" sonsuz döner, pil biter)
const MAX_AUTO_RESUMES = 3;
const RESUME_WINDOW_MS = 5000;

// Tek bir öğeyi koru: durduğunda hemen yeniden başlat
export function guardMedia(element) {
  if (guarded.has(element)) return;
  guarded.add(element);
  let recent = [];
  // Sahibi (Agora, bizim kod) öğeyi kaldırırken de "pause" olur: bir tur bekle, hâlâ sayfadaysa başlat
  element.addEventListener('pause', () => setTimeout(() => {
    const now = Date.now();
    recent = recent.filter((at) => now - at < RESUME_WINDOW_MS);
    if (recent.length >= MAX_AUTO_RESUMES) {
      if (shouldPlay(element)) runOnNextTap(() => { recent = []; resume(element); });
      return;
    }
    recent.push(now);
    resume(element);
  }, 0));
}

// Bir kutunun içindeki bütün <video>/<audio> öğelerini koru. Agora öğeyi kendisi yaratıp kutuya
// koyduğu için sonradan eklenenler de izlenir. Dönen fonksiyon izlemeyi bırakır.
export function watchMedia(container) {
  const scan = () => {
    container.querySelectorAll('video, audio').forEach(guardMedia);
    // Sayfadan kalkmış öğeleri listeden düşür (bellek birikmesin)
    guarded.forEach((element) => { if (!element.isConnected) guarded.delete(element); });
  };
  scan();
  const observer = new MutationObserver(scan);
  observer.observe(container, { childList: true, subtree: true });
  return () => observer.disconnect();
}

// Uygulamaya geri dönülünce (sekme/uygulama yeniden görünür olunca) duranları başlat
export function resumeAll() {
  guarded.forEach((element) => {
    if (element.isConnected) resume(element);
    else guarded.delete(element);
  });
}

if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resumeAll();
  });
}

// Agora'nın "ses dokunmadan çalmadı" haberi tek bir yere bağlanabiliyor (AgoraRTC.onAutoplayFailed).
// Oda, arama ve yayın aynı kütüphaneyi kullandığı için her biri kendi fonksiyonunu oraya yazarsa
// sonuncusu öncekileri siler: arkadaki odanın sesi bir daha hiç açılmaz. Bu yüzden hepsi buraya kaydolur.
const autoplayHandlers = new Set();

export function onAutoplayBlocked(AgoraRTC, handler) {
  autoplayHandlers.add(handler);
  AgoraRTC.onAutoplayFailed = () => autoplayHandlers.forEach((run) => run());
  return () => autoplayHandlers.delete(handler);
}
