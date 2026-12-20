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
const ROOT = 'assets/sounds/';
const range = (name, count) => Array.from({ length: count }, (_, i) => `${name}_${String(i).padStart(3, '0')}.ogg`);
const list = (name, count) => Array.from({ length: count }, (_, i) => `${name}-${i + 1}.ogg`);
const inDir = (dir, names) => names.map((n) => `${dir}/${n}`);
// Oyun → ses türü → dosyalar. Her oyun yalnızca kendi seslerini indirir (`useSounds`). Kaynaklar:
//   backgammon/  Kenney "Casino Audio" + "Impact Sounds" (ahşap)
//   ludo/        Kenney "Casino Audio" (plastik fiş, zar) + "Impact Sounds" (yeme) + "Interface Sounds" (bitiş)
//   cards/       Kenney "Casino Audio" (karıştırma, dağıtma, kart koyma, el toplama)
//   ui/          Kenney "Interface Sounds" (kelime oyunu: harf seçme, doğru, yanlış)
//   billiards/   Kenney "Impact Sounds" (seramik vuruş = top çarpması, yumuşak = bant, ağır ahşap = cep)
//   connect4     ludo/ plastik fiş sesleri (pul düşmesi) + ui/ bitiş sesi; yeni dosya yok
//   soccer       ludo/ yumruk (topa vuruş), backgammon/ ahşap (pul-pul), billiards/ bant ve direk; yeni dosya yok
// Hepsi CC0; lisans metinleri klasörlerinde.
const GROUPS = {
  backgammon: {
    die: inDir('backgammon', ['die-throw-1.ogg', 'die-throw-2.ogg', 'die-throw-3.ogg', 'die-throw-4.ogg']),
    place: inDir('backgammon', range('impactWood_light', 5)),
    knock: inDir('backgammon', range('impactWood_medium', 5)),
    hit: inDir('backgammon', range('impactWood_heavy', 5)),
  },
  ludo: {
    die: inDir('backgammon', ['die-throw-1.ogg', 'die-throw-2.ogg', 'die-throw-3.ogg', 'die-throw-4.ogg']),
    shake: inDir('ludo', ['dice-shake-1.ogg']),
    hop: inDir('ludo', list('chip-lay', 3)),
    capture: inDir('ludo', ['impactPunch_medium_000.ogg', 'impactPunch_medium_001.ogg']),
    home: inDir('ludo', ['confirmation_002.ogg']),
  },
  cards: {
    shuffle: inDir('cards', ['card-shuffle.ogg']),
    fan: inDir('cards', list('card-fan', 2)),
    card: inDir('cards', list('card-place', 4)),
    slide: inDir('cards', list('card-slide', 4)),
    collect: inDir('cards', list('card-shove', 4)),
  },
  ui: {
    letter: inDir('ui', ['select_001.ogg', 'select_002.ogg', 'select_003.ogg']),
    good: inDir('ui', ['confirmation_001.ogg', 'confirmation_003.ogg']),
    bonus: inDir('ui', ['confirmation_004.ogg']),
    bad: inDir('ui', ['error_004.ogg', 'error_006.ogg']),
    rival: inDir('ui', ['maximize_006.ogg']),
    shuffle: inDir('ui', ['pluck_001.ogg', 'pluck_002.ogg']),
  },
  connect4: {
    drop: inDir('ludo', list('chip-lay', 3)),
    win: inDir('ui', ['confirmation_004.ogg']),
  },
  billiards: {
    clack: inDir('billiards', range('impactPlate_light', 5)),
    cushion: inDir('billiards', range('impactSoft_medium', 3)),
    pocket: inDir('billiards', ['impactWood_heavy_001.ogg', 'impactWood_heavy_003.ogg']),
    cue: inDir('billiards', ['impactWood_light_002.ogg', 'impactWood_light_004.ogg']),
  },
};
GROUPS.soccer = {
  kick: GROUPS.ludo.capture,
  clack: GROUPS.backgammon.place,
  wall: GROUPS.billiards.cushion,
  post: GROUPS.billiards.clack,
};
const wanted = new Set(['backgammon']);     // tavla eskiden beri unlock() ile yükler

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

// Bir oyunun seslerini iste (ekran açılınca çağrılır). Ses açıksa ilk dokunuşta indirilir.
export function useSounds(group) {
  wanted.add(group);
  if (ctx) load();
}

const groupOf = {};                 // "ludo:die" → çözülmüş kayıtlar
const loaded = new Set();

function load() {
  const jobs = [];
  for (const group of wanted) {
    if (loaded.has(group) || !GROUPS[group]) continue;
    loaded.add(group);
    jobs.push(...Object.entries(GROUPS[group]).map(async ([kind, names]) => {
      const decoded = await Promise.all(names.map(async (name) => {
        try {
          const response = await fetch(ROOT + name);
          if (!response.ok) return null;
          return await ctx.decodeAudioData(await response.arrayBuffer());
        } catch {
          return null;              // çözülemedi: bu tür için kodla üretilen ses kullanılır
        }
      }));
      groupOf[`${group}:${kind}`] = decoded.filter(Boolean);
      if (group === 'backgammon') buffers[kind] = groupOf[`${group}:${kind}`];
    }));
  }
  loading = Promise.all(jobs);
  return loading;
}

const ready = () => enabled && ctx && ctx.state === 'running';

// Kayıttan çal: her seferinde rastgele biri, hızı ve şiddeti az farklı (hep aynı ses yapay duyulur)
function sample(kind, delay, volume = 1, rate = 1) {
  const list = kind.includes(':') ? groupOf[kind] : buffers[kind];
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

// ── Diğer oyunlar ──────────────────────────────────────────────────────────
// Kısa bir ton (kodla): yedek sesler ve küçük işaretler için
function tone(freq, { at = 0, length = 0.18, gain = 0.18, type = 'sine', slide = 1 } = {}) {
  if (!ready()) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t);
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.001, t + length);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

// Genel: türün kaydı varsa onu çal, yoksa verilen yedeği
export function playSound(kind, { delay = 0, volume = 1, rate = 1, fallback } = {}) {
  if (!ready()) return;
  if (sample(kind, delay, volume, rate)) return;
  fallback?.(delay);
}

// Ludo
export const ludoSounds = {
  dice: () => {
    if (!ready()) return;
    sample('ludo:shake', 0, 0.6);
    if (!sample('ludo:die', 0.18, 0.9)) playDice(1);
  },
  hop: (delay = 0, step = 0) => playSound('ludo:hop', { delay, volume: 0.55, rate: 1 + Math.min(step, 6) * 0.03,
    fallback: (d) => click(ctx.currentTime + d, { freq: 2200, q: 2, gain: 0.3, length: 0.03, thump: 260 }) }),
  capture: (delay = 0) => playSound('ludo:capture', { delay, volume: 0.9, fallback: (d) => tone(300, { at: d, slide: 0.4, gain: 0.3 }) }),
  home: (delay = 0) => playSound('ludo:home', { delay, volume: 0.8,
    fallback: (d) => { tone(784, { at: d }); tone(1046, { at: d + 0.1 }); tone(1318, { at: d + 0.2 }); } }),
};

// Kart oyunları (Batak)
export const cardSounds = {
  shuffle: () => playSound('cards:shuffle', { volume: 0.8, fallback: () => playDice(2) }),
  deal: (delay = 0) => playSound('cards:slide', { delay, volume: 0.5, rate: 1.1,
    fallback: (d) => click(ctx.currentTime + d, { freq: 4200, q: 0.8, gain: 0.15, length: 0.05 }) }),
  card: (delay = 0) => playSound('cards:card', { delay, volume: 0.9,
    fallback: (d) => click(ctx.currentTime + d, { freq: 3000, q: 0.9, gain: 0.3, length: 0.05 }) }),
  collect: (delay = 0) => playSound('cards:collect', { delay, volume: 0.7,
    fallback: (d) => click(ctx.currentTime + d, { freq: 1800, q: 0.7, gain: 0.25, length: 0.08 }) }),
  fan: () => playSound('cards:fan', { volume: 0.7 }),
};

// Kelime oyunu
export const wordSounds = {
  letter: (index = 0) => playSound('ui:letter', { volume: 0.55, rate: 1 + index * 0.08,
    fallback: () => tone(523 * 2 ** (index / 12 * 2), { length: 0.12, gain: 0.15 }) }),
  good: () => playSound('ui:good', { volume: 0.8, fallback: () => { tone(659); tone(988, { at: 0.09 }); } }),
  bonus: () => playSound('ui:bonus', { volume: 0.8, fallback: () => { tone(880); tone(1175, { at: 0.08 }); tone(1568, { at: 0.16 }); } }),
  bad: () => playSound('ui:bad', { volume: 0.6, fallback: () => tone(220, { type: 'square', gain: 0.08, slide: 0.8 }) }),
  rival: () => playSound('ui:rival', { volume: 0.6, fallback: () => tone(440, { slide: 1.5 }) }),
  shuffle: () => playSound('ui:shuffle', { volume: 0.6, fallback: () => tone(600, { slide: 0.7, length: 0.1 }) }),
};

// Parmak Futbolu: topa vuruş tok ve derin, pul pula ahşap tıkırtısı, direk tiz, ağ yumuşak bir hışırtı
export const soccerSounds = {
  flick: (power = 1) => playSound('soccer:clack', { volume: 0.15 + power * 0.25, rate: 0.8,
    fallback: (d) => click(ctx.currentTime + d, { freq: 1400, q: 1, gain: 0.2, length: 0.03 }) }),
  kick: (power = 1) => playSound('soccer:kick', { volume: 0.25 + power * 0.75, rate: 1.25 - power * 0.25,
    fallback: (d) => click(ctx.currentTime + d, { freq: 500, q: 0.8, gain: 0.3 + power * 0.5, length: 0.07, thump: 120 }) }),
  clack: (power = 1) => playSound('soccer:clack', { volume: 0.2 + power * 0.8, rate: 1 + power * 0.15,
    fallback: (d) => click(ctx.currentTime + d, { freq: 1800, q: 1.4, gain: 0.2 + power * 0.4, length: 0.04, thump: 180 }) }),
  wall: (power = 1) => playSound('soccer:wall', { volume: 0.15 + power * 0.6,
    fallback: (d) => click(ctx.currentTime + d, { freq: 500, q: 0.8, gain: 0.15 + power * 0.3, length: 0.06, thump: 120 }) }),
  post: (power = 1) => playSound('soccer:post', { volume: 0.5 + power * 0.5, rate: 0.8,
    fallback: (d) => tone(900, { at: d, length: 0.25, gain: 0.2 }) }),
  net: (power = 1) => { if (ready()) click(ctx.currentTime, { freq: 2600, q: 0.4, gain: 0.15 + power * 0.2, length: 0.28 }); },
};

// Bilardo: şiddet 0..1 (hızlı çarpışma daha yüksek ve daha parlak)
export const billiardSounds = {
  clack: (power = 1, delay = 0) => playSound('billiards:clack', { delay, volume: 0.25 + power * 0.75, rate: 1.05 + power * 0.25,
    fallback: (d) => click(ctx.currentTime + d, { freq: 3800, q: 3, gain: 0.2 + power * 0.5, length: 0.03, thump: 900 }) }),
  cushion: (power = 1, delay = 0) => playSound('billiards:cushion', { delay, volume: 0.2 + power * 0.6,
    fallback: (d) => click(ctx.currentTime + d, { freq: 500, q: 0.8, gain: 0.15 + power * 0.3, length: 0.06, thump: 120 }) }),
  pocket: (delay = 0) => playSound('billiards:pocket', { delay, volume: 0.8, rate: 0.9,
    fallback: (d) => click(ctx.currentTime + d, { freq: 700, q: 0.7, gain: 0.45, length: 0.1, thump: 90 }) }),
  cue: (power = 1) => playSound('billiards:cue', { volume: 0.3 + power * 0.6, rate: 1.2,
    fallback: (d) => click(ctx.currentTime + d, { freq: 1800, q: 1.2, gain: 0.3 + power * 0.4, length: 0.04, thump: 200 }) }),
};
