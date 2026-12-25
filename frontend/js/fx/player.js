// Hediye / giriş animasyonu oynatıcısı. Oda ve canlı yayın aynı oynatıcıyı kullanır.
//
// Animasyon dosyaları panelden yüklenir (Lottie = JSON, SVGA = ikili). Hediyede ya da giriş efektinde
// `animation` alanı varsa o dosya oynar; yoksa ya da dosya açılamazsa ekranın kendi CSS animasyonu
// (`css` fonksiyonu) oynar. Ekran hiçbir zaman boş kalmaz.
//
// Oynatıcı kütüphaneleri yalnızca ilk animasyonda indirilir (sayfa açılışını yavaşlatmasın):
//  - lottie_light: "ifade" (expression = JavaScript) çalıştırmayan küçük sürüm. Sunucu da ifadeli
//    dosyayı reddeder; ikisi birlikte güvenli.
//  - svgaplayerweb: SVGA 2.x oynatıcısı.
//  - WebP (3D sahneden üretilmiş hareketli resim) kütüphane istemez, tarayıcı kendisi oynatır.
import { API_BASE_URL } from '../config.js';
import { createFxQueue, FX_PRIORITY } from './queue.js';

export { FX_PRIORITY };

const LIBS = {
  lottie: { src: 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie_light.min.js', global: 'lottie' },
  svga: { src: 'https://cdn.jsdelivr.net/npm/svgaplayerweb@2.3.2/build/svga.min.js', global: 'SVGA' },
};
const API_ORIGIN = new URL(API_BASE_URL).origin;
// Dosya süresinden bu kadar sonra hâlâ bitmediyse zorla kapatılır (oynatıcı takılırsa sıra durmasın)
const SAFETY_MS = 1500;
// WebP dosyası bu sürede inmezse beklenmez, CSS animasyonu oynar (yavaş bağlantı sırayı tutmasın)
const WEBP_TIMEOUT_MS = 6000;

// ── Kullanıcı ayarları (Ayarlar ekranı) ───────────────────────────────────────
const SETTINGS_KEY = 'muti_fx_settings';
export function getFxSettings() {
  try {
    return { enabled: true, sound: true, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') };
  } catch {
    return { enabled: true, sound: true };
  }
}
export function setFxSettings(changes) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...getFxSettings(), ...changes }));
  } catch { /* gizli sekme: ayar bu oturumda geçerli değil, sorun değil */ }
}
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ── Kütüphane ve dosya önbelleği (sayfa boyunca, bütün ekranlar ortak) ─────────
const libPromises = {};
function loadLib(format) {
  const lib = LIBS[format];
  if (!lib) return Promise.reject(new Error(`unknown format ${format}`));
  if (window[lib.global]) return Promise.resolve(window[lib.global]);
  libPromises[format] ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = lib.src;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = () => (window[lib.global] ? resolve(window[lib.global]) : reject(new Error('lib missing')));
    script.onerror = () => { delete libPromises[format]; reject(new Error(`lib ${format} failed`)); };
    document.head.append(script);
  });
  return libPromises[format];
}

export const fileUrl = (url) => new URL(url, API_ORIGIN).href;

// Lottie JSON'ları bellekte tutulur (aynı hediye tekrar gelince yeniden inmez)
const lottieData = new Map();
function loadLottieData(url) {
  if (!lottieData.has(url)) {
    const promise = fetch(fileUrl(url)).then((r) => {
      if (!r.ok) throw new Error(`animation ${r.status}`);
      return r.json();
    });
    promise.catch(() => lottieData.delete(url));
    lottieData.set(url, promise);
  }
  return lottieData.get(url);
}

/** Boşta, verilen animasyonları önceden indirir (hediye paneli açılmadan önce). */
export function preloadAnimations(animations) {
  // WebP'ler büyük (yarım-iki MB): hepsini baştan indirmek mobil veriyi yakar. İlk oynatışta iner, sonra önbellekten gelir.
  const list = animations.filter((a) => a && a.format !== 'webp');
  if (!list.length || !getFxSettings().enabled) return;
  const run = () => {
    for (const animation of list) {
      if (animation.format === 'lottie') loadLottieData(animation.url).catch(() => {});
      // SVGA dosyasını tarayıcı önbelleğine al (sunucu bir yıllık önbellek veriyor)
      else fetch(fileUrl(animation.url)).catch(() => {});
    }
    loadLib(list[0].format).catch(() => {});
  };
  (globalThis.requestIdleCallback || ((fn) => setTimeout(fn, 1500)))(run);
}

// ── Tek bir animasyonu oynatma ────────────────────────────────────────────────
// Döner: { done: Promise (bitince), stop() }
async function render(animation, box) {
  if (animation.format === 'lottie') {
    const [lottie, data] = await Promise.all([loadLib('lottie'), loadLottieData(animation.url)]);
    // lottie dosyayı oynatırken değiştirir; aynı veriyi tekrar kullanabilmek için kopya verilir
    const anim = lottie.loadAnimation({
      container: box, renderer: 'svg', loop: false, autoplay: true,
      animationData: structuredClone(data), rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
    });
    const done = new Promise((resolve) => anim.addEventListener('complete', resolve));
    return { done, stop: () => anim.destroy() };
  }
  if (animation.format === 'svga') {
    const SVGA = await loadLib('svga');
    const video = await new Promise((resolve, reject) => new SVGA.Parser().load(fileUrl(animation.url), resolve, reject));
    const player = new SVGA.Player(box);
    player.loops = 1;
    player.clearsAfterStop = true;
    const done = new Promise((resolve) => player.onFinished(resolve));
    player.setVideoItem(video);
    player.startAnimation();
    return { done, stop: () => { player.stopAnimation(); player.clear(); } };
  }
  if (animation.format === 'webp') {
    const response = await fetch(fileUrl(animation.url), { signal: AbortSignal.timeout(WEBP_TIMEOUT_MS) });
    if (!response.ok) throw new Error(`animation ${response.status}`);
    // Her oynatışta yeni adres: aynı adresle tarayıcı animasyonu kaldığı kareden sürdürür
    const src = URL.createObjectURL(await response.blob());
    const image = new Image();
    image.alt = '';
    image.src = src;
    const stop = () => { image.remove(); URL.revokeObjectURL(src); };
    try {
      await image.decode();
    } catch (error) {
      stop();
      throw error;
    }
    box.append(image);
    return { done: wait(animation.duration_ms), stop };
  }
  throw new Error(`unknown format ${animation.format}`);
}

function playSound(url) {
  if (!url || !getFxSettings().sound) return null;
  const audio = new Audio(fileUrl(url));
  audio.volume = 0.8;
  // Tarayıcı kullanıcı dokunmadan ses çalmaya izin vermeyebilir: sessiz devam
  audio.play().catch(() => {});
  return audio;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Bir ekrana (oda, canlı yayın) bağlı oynatıcı.
 * stage: animasyonların çizileceği, ekranı kaplayan kutu.
 * enqueue({ priority, mine, animation, caption, css }):
 *   animation: sunucudan gelen { format, url, sound_url, display, duration_ms } ya da null
 *   caption:   animasyonun üstündeki yazı (HTML, güvenli hale getirilmiş olmalı)
 *   css(stage): dosya yoksa/açılamazsa çizilen CSS animasyonu; süresini (ms) döner
 */
export function createFxPlayer(stage, { maxQueue = 20 } = {}) {
  const queue = createFxQueue({ maxSize: maxQueue });
  let playing = false;
  let current = null;
  let destroyed = false;

  async function playOne(item) {
    const { animation } = item;
    if (animation && getFxSettings().enabled && !reducedMotion()) {
      const layer = document.createElement('div');
      layer.className = `fx-layer fx-${animation.display === 'banner' ? 'banner' : 'fullscreen'}`;
      layer.innerHTML = `<div class="fx-box"></div>${item.caption ? `<div class="fx-caption">${item.caption}</div>` : ''}`;
      stage.append(layer);
      let handle = null;
      let audio = null;
      try {
        handle = await render(animation, layer.querySelector('.fx-box'));
        current = handle;
        audio = playSound(animation.sound_url);
        await Promise.race([handle.done, wait((animation.duration_ms || 3000) + SAFETY_MS)]);
        return;
      } catch (error) {
        console.warn('[fx] animasyon oynatılamadı, CSS ile devam', error);
      } finally {
        handle?.stop();
        audio?.pause();
        layer.remove();
        current = null;
      }
    }
    // Dosya yok / ayarlardan kapalı / açılamadı → ekranın CSS animasyonu
    if (item.css && !reducedMotion()) {
      const ms = item.css(stage);
      if (ms) await wait(ms);
    }
  }

  async function next() {
    if (playing || destroyed) return;
    const item = queue.shift();
    if (!item) return;
    playing = true;
    try {
      // Sekme arka plandaysa oynatmaya değmez (kimse görmüyor; sıra da birikmesin)
      if (!document.hidden) await playOne(item);
    } finally {
      playing = false;
      next();
    }
  }

  return {
    enqueue(item) {
      if (destroyed) return;
      queue.push(item);
      next();
    },
    get size() { return queue.size; },
    destroy() {
      destroyed = true;
      queue.clear();
      current?.stop();
    },
  };
}

/**
 * Panel önizlemesi: animasyonu kutuda sürekli döndürür. `file` (henüz yüklenmemiş File) ya da `url`.
 * Dönüş: durdurma fonksiyonu.
 */
export async function mountPreview(box, { format, url, file }) {
  box.innerHTML = '';
  if (format === 'lottie') {
    const lottie = await loadLib('lottie');
    const data = file ? JSON.parse(await file.text()) : structuredClone(await loadLottieData(url));
    const anim = lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: true, animationData: data });
    return () => anim.destroy();
  }
  if (format === 'webp') {
    const image = new Image();
    image.alt = '';
    image.src = file ? URL.createObjectURL(file) : fileUrl(url);
    box.append(image);
    return () => { image.remove(); if (file) URL.revokeObjectURL(image.src); };
  }
  const SVGA = await loadLib('svga');
  // Oynatıcı yerel dosyayı (File) güvenilir açamıyor; "data:svga/2.0;base64,..." adresi veriliyor
  const source = file ? `data:svga/2.0;base64,${await toBase64(file)}` : fileUrl(url);
  const video = await new Promise((resolve, reject) => new SVGA.Parser().load(source, resolve, reject));
  const player = new SVGA.Player(box);
  player.loops = 0;
  player.setVideoItem(video);
  player.startAnimation();
  return () => { player.stopAnimation(); player.clear(); };
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
