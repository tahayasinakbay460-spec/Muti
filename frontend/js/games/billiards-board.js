// Bilardo masa motoru (PixiJS = WebGL; tavla, okey, ludo ile aynı yöntem). Dik ekran.
//
// FİZİK BURADA YOK: vuruşu sunucu hesaplar, topların yolunu kareler + zamanları (`state.shot.frames/times`)
// olarak gönderir; motor iki karenin arasını doldurarak oynatır, olay listesindeki anlarda sesleri çalar.
// Böylece iki oyuncunun ekranında toplar aynı yere gider.
//
// KOORDİNAT: Sunucunun masası yatıktır (x: 0-2540, y: 0-1270, mm). Ekranda çeyrek tur döndürülür: sunucunun
// x ekseni yukarı, y ekseni sağa bakar; açılış çizgisi altta, üçgen üstte durur. Açılar bu yüzden 90° farklı.
//
// OYNAMA: masaya dokun → isteka oraya döner; sürükle → nişan parmakla döner; alttaki cetvel ince ayar
// (`nudge`); sağdaki isteka kutusu güç (`setPower`, bırakınca `shoot`). Bu tuşları billiards.js çizer.
import { BALL_COLORS, RES, createBallMeshes, paintBallShadow, paintCue, paintTable } from './billiards-textures.js';
import { billiardSounds } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

export const TABLE = { w: 2540, h: 1270, r: 37 };
const HOLES = [[-14, -14], [1270, -44], [2554, -14], [-14, 1284], [1270, 1314], [2554, 1284]];
const LOCAL_STRIKE_MS = 55;          // bırakınca isteka beyaza bu sürede ilerler (sunucu cevabını beklemeden)
const LEAD = { turn: 300, pull: 240, strike: 60 };      // rakibin vuruşu: isteka döner, geri çekilir, vurur (ms)
const DROP_MS = 260;                 // cebe düşme
const AIM_DRAG = 0.9;                // masada sürükleyerek nişan: parmağın döndüğü açının bu kadarı
const AIM_SEND_MS = 90;              // nişanım rakibe en sık bu aralıkla gider
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (t) => t * t * (3 - 2 * t);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const copy = (balls) => balls.map((b) => (b ? [...b] : null));

// ── Ölçüler ────────────────────────────────────────────────────────────────
// Üst satır (geri, durum, ayarlar) → iki yanda oyuncu sütunları, ortada masa → cetvel → alttaki sohbet çubuğu
export function billiardsLayout(W, H) {
  const top = 54;
  const bar = 66;
  const ruler = 36;
  const col = Math.max(52, Math.min(78, W * 0.138));
  const availW = W - col * 2;
  const availH = H - top - bar - ruler - 18;
  const pw = Math.max(120, Math.min(availW / 1.19, availH / 2.19));
  const rail = pw * 0.095;
  const ow = pw + rail * 2;
  const oh = pw * 2 + rail * 2;
  const oy = top + Math.max(0, availH - oh) * 0.3;
  const ox = (W - ow) / 2;
  const k = pw / TABLE.h;
  return {
    W, H, top, bar, rail, k, ball: TABLE.r * 2 * k, col: ox,
    T: { x: ox + rail, y: oy + rail, w: pw, h: pw * 2 },
    outer: { x: ox, y: oy, w: ow, h: oh },
    ruler: { x: ox + rail, y: oy + oh + 10, w: pw, h: ruler },
    pull: pw * 0.34,                 // tam güçte istekanın geri çekildiği mesafe (px)
    cue: { length: pw * 1.35, thick: Math.max(7, TABLE.r * 2 * k * 0.8) },
  };
}

export async function createBilliardsBoard(callbacks) {
  const PIXI = await loadPixi();
  const board = new BilliardsBoard(PIXI, callbacks);
  await board.init();
  return board;
}

// Beyazdan `angle` yönünde giden top ilk neye çarpar? (kılavuz çizgisi; sunucu fiziğiyle aynı geometri)
export function traceShot(balls, angle) {
  const c = balls[0];
  if (!c) return null;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const R = TABLE.r;
  let best = { t: Infinity, ball: null };
  balls.forEach((b, i) => {
    if (!i || !b) return;
    const fx = c[0] - b[0];
    const fy = c[1] - b[1];
    const bq = fx * dx + fy * dy;
    const cq = fx * fx + fy * fy - 4 * R * R;
    const disc = bq * bq - cq;
    if (disc < 0) return;
    const t = -bq - Math.sqrt(disc);
    if (t > 0 && t < best.t) best = { t, ball: i };
  });
  // Bant
  const walls = [];
  if (dx > 0) walls.push((TABLE.w - R - c[0]) / dx);
  if (dx < 0) walls.push((R - c[0]) / dx);
  if (dy > 0) walls.push((TABLE.h - R - c[1]) / dy);
  if (dy < 0) walls.push((R - c[1]) / dy);
  const wall = Math.min(...walls.filter((t) => t >= 0));
  if (best.ball === null || wall < best.t) {
    const x = c[0] + dx * wall;
    const y = c[1] + dy * wall;
    const vertical = Math.abs(x - R) < 0.5 || Math.abs(x - (TABLE.w - R)) < 0.5;
    return { ghost: [x, y], ball: null, bounce: vertical ? [-dx, dy] : [dx, -dy] };
  }
  const gx = c[0] + dx * best.t;
  const gy = c[1] + dy * best.t;
  const b = balls[best.ball];
  let nx = b[0] - gx;
  let ny = b[1] - gy;
  const nl = Math.hypot(nx, ny) || 1;
  nx /= nl;
  ny /= nl;
  const dot = dx * nx + dy * ny;
  return { ghost: [gx, gy], ball: best.ball, object: [nx, ny, dot], cue: [dx - dot * nx, dy - dot * ny, 1 - dot] };
}

export function freeSpot(balls, x, y, kitchen, headX) {
  const R = TABLE.r;
  if (x < R || x > TABLE.w - R || y < R || y > TABLE.h - R) return false;
  if (kitchen && x > headX) return false;
  return balls.every((b, i) => !i || !b || (b[0] - x) ** 2 + (b[1] - y) ** 2 >= (2 * R + 1) ** 2);
}

// `ms` anında toplar nerede? `i` = son bilinen kare (ileri doğru aranır). Cebe düşen topun yeri null.
export function sampleShot(shot, ms, i = 0) {
  const { frames, times } = shot;
  while (i < frames.length - 1 && times[i + 1] <= ms) i += 1;
  const a = frames[i];
  const b = frames[i + 1] || a;
  const span = (times[i + 1] ?? times[i]) - times[i];
  const f = span > 0 ? clamp((ms - times[i]) / span, 0, 1) : 0;
  const balls = [];
  for (let n = 0; n < 16; n++) {
    const ax = a[n * 2];
    const ay = a[n * 2 + 1];
    if (ax === -1 && ay === -1) balls.push(null);
    else if (b[n * 2] === -1 && b[n * 2 + 1] === -1) balls.push([ax, ay]);
    else balls.push([ax + (b[n * 2] - ax) * f, ay + (b[n * 2 + 1] - ay) * f]);
  }
  return { i, balls, done: i >= frames.length - 1 };
}

// Dönüş matrisini (sütun sıralı 3×3) ekranda (dx, dy) yönünde `angle` kadar yuvarlar
export function rollMatrix(m, dx, dy, angle) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return m;
  const x = dx / d;
  const y = dy / d;
  const c = Math.cos(angle) - 1;
  const s = Math.sin(angle);
  for (let col = 0; col < 3; col++) {
    const a = m[col * 3];
    const b = m[col * 3 + 1];
    const z = m[col * 3 + 2];
    const along = a * x + b * y;
    const add = c * along + s * z;
    m[col * 3] = a + x * add;
    m[col * 3 + 1] = b + y * add;
    m[col * 3 + 2] = z + c * z - s * along;
  }
  return m;
}

// Numarası bize bakan, hafif rastgele eğik duruş
function facing() {
  const m = new Float32Array([0, 0, 1, 1, 0, 0, 0, 1, 0]);     // topun numara ekseni (x) → bize doğru (z)
  const a = Math.random() * Math.PI * 2;
  return rollMatrix(m, Math.cos(a), Math.sin(a), Math.random() * 0.55);
}

class BilliardsBoard {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;
    this.model = null;
    this.matchId = null;
    this.shown = null;              // ekranda görünen top yerleri (mm)
    this.seenShot = null;
    this.queue = [];
    this.play = null;               // oynatılan vuruş
    this.drops = [];                // cebe düşmekte olan toplar
    this.angle = 0;
    this.power = 0;
    this.spin = [0, 0];
    this.press = null;
    this.cuePlace = null;           // top eldeyken beyazın konduğu yer (mm)
    this.placeOk = true;
    this.myTurn = false;
    this.strike = null;             // bıraktım, sunucu vuruşu henüz göndermedi
    this.aimFor = null;
    this.rival = { angle: 0, to: 0, power: 0, toPower: 0, cue: null, live: false };
    this.sentAim = { at: 0, key: '' };
    this.shake = 0;
    this.time = 0;
  }

  async init() {
    const { Application, Container, Graphics, Sprite } = this.P;
    this.app = new Application();
    // Çözünürlük en fazla 2x: iPhone'da 3x tam ekran WebGL kare atlatıyordu; fark gözle seçilmiyor
    await this.app.init({ width: 390, height: 700, backgroundAlpha: 0, antialias: true, preference: 'webgl', resolution: Math.min(RES, 2), autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('bi-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    this.world = new Container();
    this.tableSprite = new Sprite();
    this.halos = new Graphics();
    this.guide = new Graphics();
    this.shadows = new Container();
    this.ballLayer = new Container();
    this.marks = new Graphics();
    this.cueShadow = new Sprite();
    this.cueShadow.anchor.set(1, 0.5);
    this.cueShadow.tint = 0x00161d;
    this.cueSprite = new Sprite();
    this.cueSprite.anchor.set(1, 0.5);
    this.world.addChild(this.tableSprite, this.halos, this.shadows, this.ballLayer, this.guide, this.marks, this.cueShadow, this.cueSprite);
    stage.addChild(this.world);
    stage.on('pointerdown', (e) => this.down(e));
    stage.on('globalpointermove', (e) => this.move(e));
    stage.on('pointerup', (e) => this.up(e));
    stage.on('pointerupoutside', () => { this.press = null; });
    this.app.ticker.add((ticker) => this.tick(ticker.deltaMS));
    await document.fonts?.load?.('40px "Lilita One"').catch(() => {});      // çuhadaki yazı için
    this.balls = createBallMeshes(this.P);
    this.balls.forEach((b) => { b.spin = facing(); b.uniforms.uSpin = b.spin; this.ballLayer.addChild(b.mesh); });
    this.ballShadows = this.balls.map(() => {
      const sh = new Sprite();
      sh.anchor.set(0.5);
      this.shadows.addChild(sh);
      return sh;
    });
    this.resize(390, 700);
  }

  mount(host) {
    if (this.canvas.parentElement !== host) host.prepend(this.canvas);
    this.host = host;
    if (!this.observer) this.observer = new ResizeObserver(() => this.fit());
    this.observer.disconnect();
    this.observer.observe(host);
    this.fit();
  }

  fit() {
    const w = this.host?.clientWidth;
    const h = this.host?.clientHeight;
    if (!w || !h) return;
    if (Math.abs(w - this.L.W) > 1 || Math.abs(h - this.L.H) > 1) {
      this.resize(w, h);
      this.cb.onLayout?.(this.L);
    }
  }

  resize(W, H) {
    const { Texture } = this.P;
    this.L = billiardsLayout(W, H);
    const L = this.L;
    this.app.renderer.resize(W, H);
    this.app.stage.hitArea = this.app.screen;
    const old = this.tex;
    this.tex = {
      table: Texture.from(paintTable(W, H, L.T, L.rail, L.k, TABLE.w / 4)),
      shadow: Texture.from(paintBallShadow(L.ball * 1.5)),
      cue: Texture.from(paintCue(L.cue.length, L.cue.thick)),
    };
    this.tableSprite.texture = this.tex.table;
    this.tableSprite.setSize(W, H);
    this.ballShadows.forEach((s) => { s.texture = this.tex.shadow; s.setSize(L.ball * 1.5, L.ball * 1.5); });
    [this.cueSprite, this.cueShadow].forEach((s) => { s.texture = this.tex.cue; s.setSize(L.cue.length, L.cue.thick); });
    this.cueShadow.alpha = 0.35;
    if (old) Object.values(old).forEach((t) => t.destroy(true));
    this.place();
  }

  // Sunucu (mm) → ekran. Masa çeyrek tur döner: x yukarı, y sağa.
  at(p) { return [this.L.T.x + p[1] * this.L.k, this.L.T.y + (TABLE.w - p[0]) * this.L.k]; }

  toTable(p) { return [TABLE.w - (p.y - this.L.T.y) / this.L.k, (p.x - this.L.T.x) / this.L.k]; }

  // ── Durum ────────────────────────────────────────────────────────────────
  update(match, { myTurn }) {
    const first = !this.model || this.matchId !== match.match_id;
    this.model = match;
    this.matchId = match.match_id;
    this.myTurn = myTurn;
    const s = match.state;
    const shot = s.shot;
    if (first) {
      this.queue = [];
      this.play = null;
      this.strike = null;
      this.drops = [];
      this.aimFor = null;
      this.seenShot = shot?.no ?? 0;
      this.shown = copy(s.balls);
      this.balls.forEach((b) => b.spin.set(facing()));
    } else if (shot && shot.no > this.seenShot) {
      this.seenShot = shot.no;
      this.queue.push({ shot, balls: copy(s.balls) });
    } else if (!this.play && !this.queue.length) {
      this.shown = copy(s.balls);
    }
    if (!this.play && this.queue.length) this.next();
    this.startTurn();
    this.place();
  }

  // Yeni sıra (toplar durduktan sonra): nişanı en yakın uygun topa çevir, beyazın yerini hazırla
  startTurn() {
    if (this.busy() || !this.model || this.model.status !== 'playing') return;
    const s = this.model.state;
    const key = `${this.matchId}:${s.turn_no}`;
    if (this.aimFor === key) return;
    this.aimFor = key;
    this.power = 0;
    this.spin = [0, 0];
    this.press = null;
    this.cuePlace = null;
    this.rival = { ...this.rival, power: 0, toPower: 0, cue: null, live: false };
    this.cb.onTurn?.();
    if (s.ball_in_hand) {
      const start = s.balls[0] || [s.kitchen ? TABLE.w * 0.2 : TABLE.w * 0.25, TABLE.h / 2];
      let spot = start;
      for (let i = 0; i < 60 && !freeSpot(s.balls, spot[0], spot[1], s.kitchen, s.head_x); i++) {
        spot = [start[0], start[1] + (i % 2 ? 1 : -1) * 18 * i];
      }
      this.cuePlace = spot;
      this.placeOk = freeSpot(s.balls, spot[0], spot[1], s.kitchen, s.head_x);
    }
    const angle = this.bestAngle();
    if (angle === null) return;
    if (this.myTurn) this.angle = angle;
    else this.rival.to = angle;
  }

  bestAngle() {
    const s = this.model.state;
    const balls = this.view();
    const cue = balls[0];
    if (!cue) return null;
    if (s.phase === 'break') return Math.atan2(TABLE.h / 2 - cue[1], TABLE.w * 0.75 - cue[0]);
    const targets = (s.targets || []).filter((b) => balls[b]);
    if (!targets.length) return 0;
    const far = (b) => Math.hypot(balls[b][0] - cue[0], balls[b][1] - cue[1]);
    const near = targets.reduce((a, b) => (far(a) < far(b) ? a : b));
    return Math.atan2(balls[near][1] - cue[1], balls[near][0] - cue[0]);
  }

  // Ekranda görünen toplar (top eldeyken beyaz konduğu yerde)
  view() {
    const balls = copy(this.shown);
    if (!this.busy() && this.model?.status === 'playing' && this.model.state.ball_in_hand && !this.strikeCue) {
      const spot = this.myTurn ? this.cuePlace : this.rival.cue || this.cuePlace;
      if (spot) balls[0] = [...spot];
    }
    if (this.strikeCue && !this.play) balls[0] = [...this.strikeCue];
    return balls;
  }

  canAim() {
    return this.myTurn && !this.busy() && !this.strike && this.model?.status === 'playing' && Boolean(this.view()[0]);
  }

  // Rakibin nişanı (gerçek oyuncu): isteka ekranda onun parmağını izler
  showAim({ angle, power, cue }) {
    if (this.myTurn) return;
    this.rival.to = angle;
    this.rival.toPower = power || 0;
    this.rival.cue = cue || null;
    this.rival.live = true;
  }

  // ── Vuruş oynatma ───────────────────────────────────────────────────────
  next() {
    const item = this.queue.shift();
    if (!item) return;
    const { shot } = item;
    if (!shot.times) shot.times = shot.frames.map((_, i) => (i * 1000) / 30);
    // Kendi vuruşumda isteka zaten ileri gitti (yerel vuruş): beklemeden topları oynat
    const mine = Boolean(this.strike);
    const turn = this.rival.live ? 90 : LEAD.turn;
    const lead = mine ? 0 : turn + LEAD.pull + LEAD.strike;
    this.play = {
      item, t: -lead, i: 0, eventIdx: 0, struck: mine, turn,
      from: mine ? this.angle : this.rival.angle, angle: shot.angle ?? this.angle,
      fromPower: this.rival.power, power: shot.power ?? 0.5,
    };
    this.strike = null;
    this.strikeCue = null;
    this.shown = copy(shot.start);
    this.cb.onStart?.(shot);
  }

  finish() {
    const { item } = this.play;
    this.rival.angle = this.play.angle;
    this.rival.power = 0;
    this.play = null;
    this.shown = copy(item.balls);
    if (this.queue.length) this.next();
    this.cb.onSettled?.(item.shot);
    this.startTurn();
  }

  stepPlayback(dt) {
    const p = this.play;
    p.t += dt;
    if (p.t < 0) return;
    const { shot } = p.item;
    if (!p.struck) {
      p.struck = true;
      billiardSounds.cue(clamp(p.power, 0.3, 1));
    }
    const before = this.shown;
    const { i, balls, done } = sampleShot(shot, p.t, p.i);
    p.i = i;
    for (let n = 0; n < 16; n++) {
      const a = before[n];
      const b = balls[n];
      if (a && b) {
        // Ekranda sağ = sunucunun y'si, yukarı = x'i
        const dx = b[1] - a[1];
        const dy = a[0] - b[0];
        const moved = Math.hypot(dx, dy);
        if (moved > 0.01) rollMatrix(this.balls[n].spin, dx, dy, moved / TABLE.r);
      } else if (a && !b) {
        const hole = HOLES.reduce((x, y) => (Math.hypot(x[0] - a[0], x[1] - a[1]) < Math.hypot(y[0] - a[0], y[1] - a[1]) ? x : y));
        this.drops.push({ n, from: a, hole, t: 0 });
        this.cb.onPot?.(n);
      }
    }
    this.shown = balls;
    this.playEvents(i);
    if (done) this.finish();
  }

  playEvents(frame) {
    const p = this.play;
    const { events } = p.item.shot;
    let hits = 0;
    while (p.eventIdx < events.length && events[p.eventIdx][0] <= frame) {
      const [, kind, , strength] = events[p.eventIdx];
      p.eventIdx += 1;
      if (kind === 'hit' && strength > 0.75) this.shake = 1;
      if (hits > 3 && kind !== 'pocket') continue;      // aynı anda çok çarpışma (açılış): sesler üst üste binmesin
      hits += 1;
      if (kind === 'hit') billiardSounds.clack(clamp(strength, 0.05, 1));
      else if (kind === 'rail') billiardSounds.cushion(clamp(strength, 0.05, 1));
      else if (kind === 'pocket') billiardSounds.pocket();
    }
  }

  // ── Çizim ────────────────────────────────────────────────────────────────
  place() {
    if (!this.shown || !this.L) return;
    const balls = this.view();
    const { ball } = this.L;
    balls.forEach((b, n) => {
      const { mesh, uniforms, spin } = this.balls[n];
      const sh = this.ballShadows[n];
      mesh.visible = sh.visible = Boolean(b);
      if (!b) return;
      const [x, y] = this.at(b);
      mesh.position.set(x, y);
      mesh.scale.set(ball);
      mesh.alpha = 1;
      uniforms.uFade = 1;
      uniforms.uSpin = spin;
      sh.position.set(x + ball * 0.13, y + ball * 0.2);
    });
    // Cebe düşen top: deliğin ortasına kayar, küçülür ve kararır
    this.drops.forEach(({ n, from, hole, t }) => {
      if (balls[n]) return;
      const f = clamp(t / DROP_MS, 0, 1);
      const { mesh, uniforms } = this.balls[n];
      const [x, y] = this.at([from[0] + (hole[0] - from[0]) * smooth(f), from[1] + (hole[1] - from[1]) * smooth(f)]);
      mesh.visible = true;
      mesh.position.set(x, y);
      mesh.scale.set(ball * (1 - 0.4 * f));
      uniforms.uFade = 1 - f * f;
    });
  }

  // İstekanın şu anki açısı, gücü (0-1) ve vuruş ilerlemesi
  cuePose() {
    const { L } = this;
    const rest = L.ball * 0.62;
    if (this.strike) {
      const f = clamp(this.strike.t / LOCAL_STRIKE_MS, 0, 1);
      return { angle: this.angle, back: rest * 0.8 + this.strike.power * L.pull * (1 - f * f), alpha: 1 };
    }
    if (this.play) {
      const p = this.play;
      if (p.t >= 0) {                                         // vurduktan sonra kısa süre görünüp solar
        const f = p.t / 220;
        return f < 1 ? { angle: p.angle, back: rest * 0.8, alpha: 1 - f } : null;
      }
      const left = -p.t;
      if (left > LEAD.pull + LEAD.strike) {
        const f = smooth(clamp(1 - (left - LEAD.pull - LEAD.strike) / p.turn, 0, 1));
        return { angle: p.from + wrap(p.angle - p.from) * f, back: rest + p.fromPower * L.pull, alpha: 1 };
      }
      if (left > LEAD.strike) {
        const f = smooth(clamp(1 - (left - LEAD.strike) / LEAD.pull, 0, 1));
        return { angle: p.angle, back: rest + (p.fromPower + (p.power - p.fromPower) * f) * L.pull, alpha: 1 };
      }
      const f = left / LEAD.strike;
      return { angle: p.angle, back: rest * 0.8 + p.power * L.pull * f, alpha: 1 };
    }
    if (this.model?.status !== 'playing') return null;
    if (this.myTurn) return { angle: this.angle, back: rest + this.power * L.pull, alpha: 1 };
    // Bot düşünürken isteka hafifçe gezinir; gerçek rakipte onun nişanı
    const wander = this.rival.live ? 0 : Math.sin(this.time / 900) * 0.1 + Math.sin(this.time / 370) * 0.03;
    return { angle: this.rival.angle + wander, back: rest + this.rival.power * L.pull, alpha: 0.92 };
  }

  draw() {
    const { guide: g, marks, halos, L } = this;
    g.clear();
    marks.clear();
    halos.clear();
    const balls = this.view();
    const cue = this.play && this.play.t >= 0 ? this.play.item.shot.start[0] : balls[0];
    const pose = cue ? this.cuePose() : null;
    this.cueSprite.visible = this.cueShadow.visible = Boolean(pose);
    const aiming = this.canAim();
    let mark = '';
    if (pose) {
      const [cx, cy] = this.at(cue);
      const a = pose.angle - Math.PI / 2;                     // ekrandaki açı
      const bx = -Math.cos(a) * pose.back;
      const by = -Math.sin(a) * pose.back;
      this.cueSprite.position.set(cx + bx, cy + by);
      this.cueSprite.rotation = this.cueShadow.rotation = a;
      this.cueShadow.position.set(cx + bx + L.ball * 0.3, cy + by + L.ball * 0.5);
      this.cueSprite.alpha = pose.alpha;
      this.cueShadow.alpha = pose.alpha * 0.3;
      if (aiming) mark = `${cx.toFixed(1)},${cy.toFixed(1)},${a.toFixed(4)}`;
      if (!this.play && !this.strike) this.drawGuide(balls, pose.angle, cx, cy, aiming);
    }
    // Tarayıcı testi beyazın ve istekanın yerini buradan okur (yalnızca değişince yazılır)
    if (this.canvas.dataset.cue !== mark) this.canvas.dataset.cue = mark;
  }

  drawGuide(balls, angle, cx, cy, aiming) {
    const { guide: g, marks, halos, L } = this;
    const s = this.model.state;
    const alpha = aiming ? 1 : 0.55;
    const pulse = 0.5 + Math.sin(this.time / 240) * 0.3;
    if (aiming && s.groups[this.model.me]) {
      // Vurabileceğim toplar hafifçe parlar: hangi grup benim, bir bakışta belli olsun
      s.targets.forEach((n) => {
        if (!balls[n]) return;
        const [x, y] = this.at(balls[n]);
        halos.circle(x, y, L.ball * 0.68).fill({ color: 0xeaffff, alpha: 0.13 + pulse * 0.16 });
      });
    }
    if (aiming && s.ball_in_hand) {
      marks.circle(cx, cy, L.ball * 1.15).stroke({ width: 2, color: this.placeOk ? 0x7dffcf : 0xff5a5a, alpha: pulse + 0.2 });
      for (let i = 0; i < 4; i++) {                           // dört yön oku: "beni sürükle"
        const a = (i * Math.PI) / 2;
        const [ux, uy] = [Math.cos(a), Math.sin(a)];
        const r = L.ball * 1.55;
        const w = L.ball * 0.26;
        marks.poly([cx + ux * (r + w), cy + uy * (r + w), cx + ux * r - uy * w, cy + uy * r + ux * w, cx + ux * r + uy * w, cy + uy * r - ux * w])
          .fill({ color: 0xffffff, alpha: pulse + 0.2 });
      }
      if (s.kitchen) {
        const h = s.head_x * L.k;
        halos.rect(L.T.x, L.T.y + L.T.h - h, L.T.w, h).fill({ color: 0xffffff, alpha: 0.07 });
      }
    }
    const trace = traceShot(balls, angle);
    if (!trace) return;
    const [gx, gy] = this.at(trace.ghost);
    const legal = trace.ball === null || (s.targets || []).includes(trace.ball);
    const color = legal ? 0xffffff : 0xff5a5a;
    const r = L.ball / 2;
    // Koyu kenarlı beyaz çizgi: açık çuhada da net görünür
    const line = (x0, y0, x1, y1, c = 0xffffff, a = 1) => {
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 4, color: 0x03222b, alpha: 0.5 * alpha * a, cap: 'round' });
      g.moveTo(x0, y0).lineTo(x1, y1).stroke({ width: 2, color: c, alpha: alpha * a, cap: 'round' });
    };
    const dist = Math.hypot(gx - cx, gy - cy) || 1;
    const ux = (gx - cx) / dist;
    const uy = (gy - cy) / dist;
    if (dist > r * 2) line(cx + ux * r, cy + uy * r, gx - ux * r, gy - uy * r);
    g.circle(gx, gy, r).stroke({ width: 4, color: 0x03222b, alpha: 0.45 * alpha });
    g.circle(gx, gy, r).stroke({ width: 2, color, alpha });
    if (!legal) {                                             // yanlış top: hayalet topun içinde çarpı
      const q = r * 0.42;
      g.moveTo(gx - q, gy - q).lineTo(gx + q, gy + q).moveTo(gx + q, gy - q).lineTo(gx - q, gy + q).stroke({ width: 2, color, alpha });
    }
    if (trace.ball !== null) {
      const [bx, by] = this.at(balls[trace.ball]);
      const [nx, ny, dot] = trace.object;
      const len = L.T.w * 0.34 * Math.max(0.2, dot);
      line(bx, by, bx + ny * len, by - nx * len, color);
      const [tx, ty, side] = trace.cue;
      const tl = Math.hypot(tx, ty);
      if (tl > 0.05) {
        const cl = L.T.w * 0.2 * Math.sqrt(Math.max(0.05, side));
        line(gx + (ty / tl) * r, gy - (tx / tl) * r, gx + (ty / tl) * (r + cl), gy - (tx / tl) * (r + cl), 0xffffff, 0.75);
      }
    } else {
      const [dx, dy] = trace.bounce;
      line(gx + dy * r, gy - dx * r, gx + dy * (r + L.T.w * 0.14), gy - dx * (r + L.T.w * 0.14), 0xffffff, 0.7);
    }
  }

  tick(dt) {
    if (!this.L || !this.model) return;
    const step = Math.min(dt, 60);                            // sekme arkadan dönünce dev adım atmasın
    this.time += step;
    if (this.strike) this.strike.t += step;
    this.drops.forEach((d) => { d.t += step; });
    if (this.drops.length) this.drops = this.drops.filter((d) => d.t < DROP_MS);
    if (this.play) this.stepPlayback(dt);
    const ease = 1 - Math.exp(-step / (this.rival.live ? 70 : 260));
    this.rival.angle += wrap(this.rival.to - this.rival.angle) * ease;
    this.rival.power += (this.rival.toPower - this.rival.power) * ease;
    if (this.shake > 0.02) {
      this.shake *= Math.exp(-step / 70);
      this.world.position.set(Math.sin(this.time / 9) * 2.4 * this.shake, Math.cos(this.time / 7) * 2.4 * this.shake);
    } else if (this.shake) {
      this.shake = 0;
      this.world.position.set(0, 0);
    }
    this.place();
    this.draw();
    this.shareAim();
  }

  shareAim() {
    if (!this.cb.onAim || !this.canAim() || this.time - this.sentAim.at < AIM_SEND_MS) return;
    const aim = {
      angle: Number(wrap(this.angle).toFixed(4)), power: Number(this.power.toFixed(2)),
      cue: this.model.state.ball_in_hand && this.cuePlace ? this.cuePlace.map((v) => Math.round(v)) : null,
    };
    const key = `${this.aimFor}|${JSON.stringify(aim)}`;
    if (key === this.sentAim.key) return;
    this.sentAim = { at: this.time, key };
    this.cb.onAim(aim);
  }

  // ── Dokunma ──────────────────────────────────────────────────────────────
  down(e) {
    const p = e.global;
    this.cb.onTouch?.();
    if (!this.canAim() || this.power) return;
    const { L } = this;
    const [cx, cy] = this.at(this.view()[0]);
    if (this.model.state.ball_in_hand && Math.hypot(cx - p.x, cy - p.y) < Math.max(28, L.ball * 1.9)) {
      this.press = { kind: 'place', dx: cx - p.x, dy: cy - p.y };
      return;
    }
    if (p.y > L.top) this.press = { kind: 'aim', x: p.x, y: p.y, moved: false, last: this.pointerAngle(p) };
  }

  move(e) {
    const { press } = this;
    if (!press || !this.canAim()) return;
    const p = e.global;
    if (press.kind === 'aim') {
      if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) < 6) return;
      press.moved = true;
      const now = this.pointerAngle(p);
      if (now !== null && press.last !== null) this.angle += wrap(now - press.last) * AIM_DRAG;
      press.last = now;
      return;
    }
    const s = this.model.state;
    const [x, y] = this.toTable({ x: p.x + press.dx, y: p.y + press.dy });
    const R = TABLE.r;
    this.cuePlace = [clamp(x, R, s.kitchen ? s.head_x : TABLE.w - R), clamp(y, R, TABLE.h - R)];
    this.placeOk = freeSpot(s.balls, this.cuePlace[0], this.cuePlace[1], s.kitchen, s.head_x);
    if (s.phase === 'break') this.angle = this.bestAngle();
  }

  up(e) {
    const { press } = this;
    this.press = null;
    if (press?.kind !== 'aim' || press.moved || !this.canAim()) return;
    const angle = this.pointerAngle(e.global);               // kısa dokunuş: isteka oraya döner
    if (angle !== null) this.angle = angle;
  }

  // Beyazdan parmağa olan açı, masa ekseninde (beyaza çok yakınsa yok)
  pointerAngle(p) {
    const cue = this.view()[0];
    if (!cue) return null;
    const [cx, cy] = this.at(cue);
    return Math.hypot(p.x - cx, p.y - cy) < 8 ? null : Math.atan2(p.y - cy, p.x - cx) + Math.PI / 2;
  }

  // ── billiards.js'in tuşları ──────────────────────────────────────────────
  nudge(delta) { if (this.canAim()) this.angle += delta; }

  setPower(power) { this.power = this.canAim() ? clamp(power, 0, 1) : 0; }

  setSpin(spin) { this.spin = spin; }

  shoot() {
    const { power } = this;
    this.power = 0;
    if (!this.canAim() || power < 0.02) return false;
    const s = this.model.state;
    if (s.ball_in_hand && !this.placeOk) {
      this.cb.onBlocked?.('Beyazı başka bir topun üstüne koyamazsın.');
      return false;
    }
    this.strikeCue = this.view()[0];
    // Sunucunun cevabını beklemeden isteka beyaza vurur; toplar cevap gelince yola çıkar
    this.strike = { t: 0, power };
    this.cb.onShoot?.({
      angle: Number(wrap(this.angle).toFixed(5)),
      power: Number(power.toFixed(3)),
      spin: this.spin,
      cue: s.ball_in_hand ? this.cuePlace.map((v) => Number(v.toFixed(1))) : undefined,
    });
    billiardSounds.cue(clamp(power, 0.3, 1));
    return true;
  }

  // Sunucu vuruşu reddetti: sıra hâlâ bende
  revert() {
    this.strike = null;
    this.strikeCue = null;
    if (!this.model) return;
    this.myTurn = this.model.status === 'playing' && this.model.to_move.includes(this.model.me);
  }

  busy() { return Boolean(this.play || this.queue.length); }

  destroy() {
    this.observer?.disconnect();
    this.app.destroy(true, { children: true, texture: true });
  }
}

export { BALL_COLORS };
