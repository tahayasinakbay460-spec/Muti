// Oyun sesleri (zar, pul). Gerçek kayıtlar, Kenney'nin iki paketinden (CC0 = herkese açık, ticari kullanım
// serbest; lisanslar `assets/sounds/backgammon/LICENSE-*.txt`):
//   - "Impact Sounds": ahşaba ahşap vurma (pul koyma, kırma, toplama) → tavla tahtası hissi
//   - "Casino Audio": tek zarın masaya düşüşü (iki zar = iki kayıt, aralarında küçük gecikme)
// Dosyalar ilk ses gerektiğinde bir kez indirilir ve çözülür (decode); sonra bellekten anında çalınır.
//
// YEDEK: Tarayıcı .ogg dosyasını çözemezse (eski iPhone'lar) ya da dosya gelmezse ses kodla üretilir:
// rastgele gürültünün bir frekans bandı süzülür, birkaç milisaniyede söner ("tık"), altına alçak bir
// "tok" eklenir. Oyun hiçbir durumda sessiz kalıp bozulmaz.
//
// Tarayıcılar sesi ancak kullanıcı bir yere dokunduktan sonra açar; ilk dokunuşta `unlock()` çağrılır.

const KEY = 'muti_game_sound';
const BASE = 'assets/sounds/backgammon/';
const range = (name, count) => Array.from({ length: count }, (_, i) => `${name}_${String(i).padStart(3, '0')}.ogg`);
const FILES = {
  die: ['die-throw-1.ogg', 'die-throw-2.ogg', 'die-throw-3.ogg', 'die-throw-4.ogg'],
  place: range('impactWood_light', 5),
  knock: range('impactWood_medium', 5),
  hit: range('impactWood_heavy', 5),
};

let ctx = null;
let noise = null;
let enabled = read();
const buffers = {};                 // tür → çözülmüş kayıtlar
let loading = null;

function read() {
  try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; }
}

export function soundOn() {
  return enabled;
}

export function toggleSound() {
  enabled = !enabled;
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch { /* bu oturumluk */ }
  if (enabled) unlock();
  return enabled;
}

export function unlock() {
  if (!enabled) return;
  try {
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      ctx = new Ctx();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    load();
  } catch { /* ses yoksa oyun sessiz devam eder */ }
}

function load() {
  if (loading) return loading;
  loading = Promise.all(Object.entries(FILES).map(async ([kind, names]) => {
    const decoded = await Promise.all(names.map(async (name) => {
      try {
        const response = await fetch(BASE + name);
        if (!response.ok) return null;
        return await ctx.decodeAudioData(await response.arrayBuffer());
      } catch {
        return null;              // çözülemedi: bu tür için kodla üretilen ses kullanılır
      }
    }));
    buffers[kind] = decoded.filter(Boolean);
  }));
  return loading;
}

const ready = () => enabled && ctx && ctx.state === 'running';

// Kayıttan çal: her seferinde rastgele biri, hızı ve şiddeti az farklı (hep aynı ses yapay duyulur)
function sample(kind, delay, volume = 1, rate = 1) {
  const list = buffers[kind];
  if (!list?.length) return false;
  const src = ctx.createBufferSource();
  src.buffer = list[Math.floor(Math.random() * list.length)];
  src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
  const amp = ctx.createGain();
  amp.gain.value = volume * (0.85 + Math.random() * 0.15);
  src.connect(amp).connect(ctx.destination);
  src.start(ctx.currentTime + delay);
  return true;
}

// ── Yedek: kodla üretilen sesler ───────────────────────────────────────────
function click(at, { freq = 2000, q = 1.2, gain = 0.5, length = 0.035, thump = 0 } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = freq * (0.9 + Math.random() * 0.2);
  band.Q.value = q;
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(gain, at);
  amp.gain.exponentialRampToValueAtTime(0.001, at + length);
  src.connect(band).connect(amp).connect(ctx.destination);
  src.start(at, Math.random() * 0.5, length + 0.02);
  if (thump) {
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(thump * (0.95 + Math.random() * 0.1), at);
    osc.frequency.exponentialRampToValueAtTime(thump * 0.6, at + 0.08);
    const body = ctx.createGain();
    body.gain.setValueAtTime(gain * 0.9, at);
    body.gain.exponentialRampToValueAtTime(0.001, at + 0.09);
    osc.connect(body).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.1);
  }
}

// Pul hanesine kondu
export function playChecker(delay = 0) {
  if (!ready() || sample('place', delay, 0.9)) return;
  const at = ctx.currentTime + delay;
  click(at, { freq: 1500, q: 1.4, gain: 0.55, length: 0.04, thump: 150 });
  click(at + 0.012, { freq: 3200, q: 2, gain: 0.12, length: 0.02 });
}

// Rakip pulu kırıldı: iki pul çarpışır
export function playHit(delay = 0) {
  // Sert ahşap çarpması + kırılan pulun hafif sekmesi
  if (ready() && sample('hit', delay, 1)) {
    sample('place', delay + 0.09, 0.45, 1.15);
    return;
  }
  if (!ready()) return;
  const at = ctx.currentTime + delay;
  click(at, { freq: 2400, q: 1.6, gain: 0.7, length: 0.05, thump: 190 });
  click(at + 0.05, { freq: 1900, q: 1.4, gain: 0.35, length: 0.04, thump: 140 });
}

// Pul toplandı
export function playBearOff(delay = 0) {
  // Kanala düşen pul: biraz daha tok ve kalın
  if (!ready() || sample('knock', delay, 0.8, 0.85)) return;
  click(ctx.currentTime + delay, { freq: 900, q: 1, gain: 0.45, length: 0.06, thump: 110 });
}

// Zar atıldı
export function playDice(count = 2) {
  // Her zar ayrı düşer; araya tahtada yuvarlanmanın küçük tıkırtıları girer
  if (ready() && buffers.die?.length) {
    for (let i = 0; i < Math.min(count, 2); i++) sample('die', i * (0.05 + Math.random() * 0.07), 0.95);
    for (let k = 0; k < 3; k++) sample('place', 0.12 + k * (0.07 + Math.random() * 0.05), 0.18 - k * 0.04, 1.8 + Math.random() * 0.4);
    return;
  }
  if (!ready()) return;
  let at = ctx.currentTime + 0.02;
  let gap = 0.075;
  for (let i = 0; i < 7 + count; i++) {
    click(at, { freq: 2600 + Math.random() * 1600, q: 2.5, gain: 0.25 + Math.random() * 0.25, length: 0.025, thump: i % 3 ? 0 : 230 });
    at += gap * (0.6 + Math.random() * 0.8);
    gap *= 0.86;
  }
  click(at + 0.06, { freq: 2200, q: 2, gain: 0.35, length: 0.03, thump: 200 });
}

// Sıra sana geldi: kısa, yumuşak iki notalı zil (kodla üretilir)
export function playTurn() {
  if (!ready()) return;
  const at = ctx.currentTime + 0.01;
  [[880, 0], [1318.5, 0.11]].forEach(([freq, offset]) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at + offset);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, at + offset);
    amp.gain.exponentialRampToValueAtTime(0.22, at + offset + 0.02);
    amp.gain.exponentialRampToValueAtTime(0.001, at + offset + 0.35);
    osc.connect(amp).connect(ctx.destination);
    osc.start(at + offset);
    osc.stop(at + offset + 0.4);
  });
}

// Süre azalıyor: saat tıkırtısı
export function playTick() {
  if (!ready()) return;
  click(ctx.currentTime, { freq: 3600, q: 3, gain: 0.18, length: 0.018 });
}
