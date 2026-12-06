// Bilardo masa motoru (PixiJS = WebGL; tavla, okey, ludo ile aynı yöntem).
//
// FİZİK BURADA YOK: vuruşu sunucu hesaplar ve topların saniyede 30 karelik yolunu gönderir
// (`state.shot.frames`); motor bu kareleri ara değerleyerek (iki kare arasını doldurarak) oynatır,
// olay listesindeki anlarda sesleri çalar. Böylece iki oyuncunun ekranında toplar aynı yere gider.
//
// OYNAMA:
//   - Nişan: masaya kısa dokun → isteka o yöne döner; masada sürükle → nişan parmakla birlikte YAVAŞ döner
//     (ince ayar). Kılavuz çizgisi ilk çarpacağı topu (hayalet top) ve topların gideceği yönü gösterir.
//     Hedef kendi topun değilse hayalet top kırmızı.
//   - Vuruş: istekayı (ya da beyazı) tutup geriye çek, bırakınca vurur; çekme miktarı = güç (isteka parmağı
//     izler). Geri getirip bırakırsan vuruş iptal.
//   - Top elde: beyazı tutup istediğin yere sürükle (açılışta yalnızca sol çizginin gerisine).
import { BALL_COLORS, RES, paintBall, paintBallShadow, paintCue, paintTable } from './billiards-textures.js';
import { billiardSounds } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

export const TABLE = { w: 2540, h: 1270, r: 28.5 };
const FPS = 30;
const STRIKE_MS = 160;
const LOCAL_STRIKE_MS = 90;          // bırakınca isteka beyaza bu sürede ilerler (sunucu cevabını beklemeden)
const AIM_FINE = 0.4;                // sürükleyerek nişan: parmağın döndüğü açının bu kadarı (ince ayar)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Ölçüler ────────────────────────────────────────────────────────────────
// Yatay ekran: üstte oyuncu şeridi (masayla arasında boşluk: üst cepler net görünsün), sağda sokulan
// toplar rayı, ortada masa. Güç çubuğu yok: güç istekayı geri çekerek verilir.
export function billiardsLayout(W, H) {
  const top = Math.max(46, Math.min(58, H * 0.14));
  const gap = 10;
  const left = 14;
  const right = 44;
  const availW = W - left - right - 6;
  const availH = H - top - gap - 8;
  const pw = Math.max(200, Math.min(availW / 1.085, availH / 0.585));
  const rail = pw * 0.0425;
  const ph = pw / 2;
  const ox = left + (availW - pw * 1.085) / 2;
  const oy = top + gap + (availH - pw * 0.585) / 2;
  const T = { x: ox + rail, y: oy + rail, w: pw, h: ph };
  const k = pw / TABLE.w;
  return {
    W, H, top, T, rail, k, ball: TABLE.r * 2 * k,
    pull: pw * 0.24,                 // tam güç için istekanın geri çekileceği mesafe (px)
    rack: { x: ox + pw * 1.085 + 8, y: oy + 4, w: 30, h: ph + rail * 2 - 8 },
  };
}

export async function createBilliardsBoard(callbacks) {
  const PIXI = await loadPixi();
  const board = new BilliardsBoard(PIXI, callbacks);
  await board.init();
  return board;
}

// Beyazdan `angle` yönünde giden top ilk neye çarpar? (kılavuz çizgisi için; sunucu fiziğine yakın)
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

class BilliardsBoard {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;
    this.model = null;
    this.shown = null;              // ekranda görünen top yerleri (mm)
    this.seenShot = null;
    this.queue = [];
    this.play = null;               // oynatılan vuruş { shot, t, eventIdx, strike }
    this.angle = 0;
    this.power = 0;
    this.press = null;
    this.spin = [0, 0];
    this.cuePlace = null;           // top eldeyken beyazın konduğu yer (mm)
    this.placeOk = true;
    this.myTurn = false;
    this.strike = null;             // bıraktım, sunucu vuruşu henüz göndermedi: isteka beyaza ilerliyor
    this.aimFor = null;
    this.rotated = false;
    this.time = 0;
  }

  async init() {
    const { Application, Container, Graphics, Sprite } = this.P;
    this.app = new Application();
    // Çözünürlük en fazla 2x: iPhone'da 3x tam ekran WebGL kare atlatıyordu (akıcılık); fark gözle seçilmiyor
    await this.app.init({ width: 640, height: 320, backgroundAlpha: 0, antialias: true, resolution: Math.min(RES, 2), autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('bi-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    this.tableSprite = new Sprite();
    this.guide = new Graphics();
    this.shadows = new Container();
    this.ballLayer = new Container();
    this.marks = new Graphics();
    this.cueSprite = new Sprite();
    this.cueSprite.anchor.set(1, 0.5);
    this.powerGfx = new Graphics();
    this.rackLayer = new Container();
    stage.addChild(this.tableSprite, this.guide, this.shadows, this.ballLayer, this.marks, this.cueSprite, this.powerGfx, this.rackLayer);
    stage.on('pointerdown', (e) => this.down(e));
    stage.on('globalpointermove', (e) => this.move(e));
    stage.on('pointerup', (e) => this.up(e));
    stage.on('pointerupoutside', (e) => this.up(e));
    this.app.ticker.add((ticker) => this.tick(ticker.deltaMS));
    // Ekran CSS ile 90° çevrildiğinde (iPhone yatay kip) parmağın yerini masanın kendi eksenine çeviririz
    const events = this.app.renderer.events;
    const original = events.mapPositionToPoint.bind(events);
    events.mapPositionToPoint = (point, x, y) => {
      if (!this.rotated) return original(point, x, y);
      const rect = this.canvas.getBoundingClientRect();
      point.set(((y - rect.top) / rect.height) * this.L.W, ((rect.right - x) / rect.width) * this.L.H);
    };
    this.balls = [];
    this.ballShadows = [];
    for (let i = 0; i < 16; i++) {
      const s = new Sprite();
      s.anchor.set(0.5);
      this.balls.push(s);
      this.ballLayer.addChild(s);
      const sh = new Sprite();
      sh.anchor.set(0.5);
      this.ballShadows.push(sh);
      this.shadows.addChild(sh);
    }
    this.rackBalls = [];
    for (let i = 0; i < 15; i++) {
      const s = new Sprite();
      s.anchor.set(0.5);
      s.visible = false;
      this.rackBalls.push(s);
      this.rackLayer.addChild(s);
    }
    this.resize(640, 320);
  }

  setRotated(rotated) { this.rotated = rotated; }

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
    const size = Math.max(8, Math.round(L.ball));
    this.tex = {
      table: Texture.from(paintTable(W, H, L.T, L.rail, L.k, this.model?.state.head_x || TABLE.w / 4)),
      balls: Array.from({ length: 16 }, (_, n) => Texture.from(paintBall(size, n))),
      shadow: Texture.from(paintBallShadow(size * 1.3)),
      cue: Texture.from(paintCue(L.T.w * 0.62, Math.max(6, L.ball * 0.42))),
    };
    this.tableSprite.texture = this.tex.table;
    this.tableSprite.setSize(W, H);
    this.balls.forEach((s, n) => { s.texture = this.tex.balls[n]; s.setSize(L.ball, L.ball); });
    this.ballShadows.forEach((s) => { s.texture = this.tex.shadow; s.setSize(L.ball * 1.3, L.ball * 1.3); });
    this.rackBalls.forEach((s) => s.setSize(L.rack.w * 0.78, L.rack.w * 0.78));
    this.cueSprite.texture = this.tex.cue;
    this.cueSprite.setSize(L.T.w * 0.62, Math.max(6, L.ball * 0.42));
    if (old) Object.values(old).flat().forEach((t) => t.destroy(true));
    this.drawRack();
    this.place();
  }

  // mm → ekran
  sx(x) { return this.L.T.x + x * this.L.k; }
  sy(y) { return this.L.T.y + y * this.L.k; }

  // ── Durum ────────────────────────────────────────────────────────────────
  update(match, { myTurn }) {
    const first = !this.model;
    this.model = match;
    this.myTurn = myTurn;
    const s = match.state;
    const shot = s.shot;
    if (first) {
      this.seenShot = shot?.no ?? 0;
      this.shown = s.balls.map((b) => (b ? [...b] : null));
      if (this.L) this.resize(this.L.W, this.L.H);       // başlangıç çizgisi masaya çizilsin
    } else if (shot && shot.no > this.seenShot) {
      this.seenShot = shot.no;
      this.queue.push({ shot, balls: s.balls.map((b) => (b ? [...b] : null)), potted: [...s.potted] });
    } else if (!this.play && !this.queue.length) {
      this.shown = s.balls.map((b) => (b ? [...b] : null));
    }
    // Sıra bana yeni geldi: nişanı en yakın hedef topa çevir, beyazın yerini hazırla
    const turnKey = `${s.turn_no}:${myTurn}`;
    if (myTurn && this.aimFor !== turnKey) {
      this.aimFor = turnKey;
      this.power = 0;
      this.spin = [0, 0];
      this.cb.onSpin?.(this.spin);
      this.cuePlace = null;
      this.prepareTurn();
    }
    if (!this.play && this.queue.length) this.next();
    this.place();
    this.drawRack();
  }

  // Ekranda görünen toplar (top eldeyken beyaz benim koyduğum yerde)
  view() {
    const balls = this.shown.map((b) => (b ? [...b] : null));
    if (this.myTurn && this.model?.state.ball_in_hand && this.cuePlace) balls[0] = [...this.cuePlace];
    return balls;
  }

  prepareTurn() {
    const s = this.model.state;
    if (s.ball_in_hand) {
      const start = s.balls[0] || [s.kitchen ? TABLE.w * 0.2 : TABLE.w * 0.25, TABLE.h / 2];
      let spot = start;
      for (let i = 0; i < 40 && !freeSpot(s.balls, spot[0], spot[1], s.kitchen, s.head_x); i++) {
        spot = [start[0] - (i % 2 ? 1 : -1) * 20 * i, start[1]];
      }
      this.cuePlace = spot;
      this.placeOk = freeSpot(s.balls, spot[0], spot[1], s.kitchen, s.head_x);
    }
    const balls = this.view();
    const cue = balls[0];
    if (!cue) return;
    const targets = (s.targets || []).filter((b) => balls[b]);
    if (s.phase === 'break') {
      this.angle = Math.atan2(TABLE.h / 2 - cue[1], TABLE.w * 0.75 - cue[0]);
    } else if (targets.length) {
      const near = targets.reduce((a, b) => (Math.hypot(balls[a][0] - cue[0], balls[a][1] - cue[1]) < Math.hypot(balls[b][0] - cue[0], balls[b][1] - cue[1]) ? a : b));
      this.angle = Math.atan2(balls[near][1] - cue[1], balls[near][0] - cue[0]);
    }
  }

  canAim() {
    return this.myTurn && !this.play && !this.queue.length && this.model?.status === 'playing' && Boolean(this.view()[0]);
  }

  // ── Vuruş oynatma ───────────────────────────────────────────────────────
  next() {
    const item = this.queue.shift();
    if (!item) return;
    const { shot } = item;
    this.shown = shot.start.map((b) => (b ? [...b] : null));
    const f = shot.frames;
    let angle = this.angle;
    if (f.length > 1 && f[1][0] >= 0) angle = Math.atan2(f[1][1] - f[0][1], f[1][0] - f[0][0]);
    // Kendi vuruşumda isteka zaten ileri gitti (yerel vuruş): beklemeden topları oynat
    const mine = Boolean(this.strike);
    this.strike = null;
    this.play = { item, t: mine ? 0 : -STRIKE_MS / 1000, eventIdx: 0, angle, struck: mine };
    this.cb.onStart?.(shot);
  }

  finish() {
    const { item } = this.play;
    this.play = null;
    this.shown = item.balls.map((b) => (b ? [...b] : null));
    this.balls.forEach((s) => { s.alpha = 1; });
    this.potted = item.potted;
    this.drawRack();
    this.cb.onSettled?.(item.shot);
    if (this.queue.length) this.next();
    else if (this.myTurn) this.prepareTurn();
  }

  stepPlayback(dt) {
    const p = this.play;
    p.t += dt / 1000;
    const f = p.item.shot.frames;
    if (p.t < 0) {
      // İsteka vuruşu: ileri doğru kısa hareket
      return;
    }
    if (!p.struck) {
      p.struck = true;
      billiardSounds.cue(0.6);
    }
    const pos = p.t * FPS;
    const i = Math.floor(pos);
    if (i >= f.length - 1) {
      this.playEvents(f.length + 1);
      this.finish();
      return;
    }
    const a = f[i];
    const b = f[i + 1];
    const frac = pos - i;
    for (let n = 0; n < 16; n++) {
      const ax = a[n * 2];
      const bx = b[n * 2];
      if (ax < 0) {
        this.shown[n] = null;
        continue;
      }
      if (bx < 0) {
        // Bu karede cebe düşüyor: son yerde küçülerek kaybolur
        this.shown[n] = [ax, a[n * 2 + 1]];
        continue;
      }
      this.shown[n] = [ax + (bx - ax) * frac, a[n * 2 + 1] + (b[n * 2 + 1] - a[n * 2 + 1]) * frac];
    }
    this.playEvents(i);
  }

  playEvents(frame) {
    const p = this.play;
    const events = p.item.shot.events;
    let hits = 0;
    while (p.eventIdx < events.length && events[p.eventIdx][0] <= frame) {
      const [, kind, , strength] = events[p.eventIdx];
      p.eventIdx += 1;
      if (hits > 3) continue;                     // aynı karede çok çarpışma (açılış): sesler üst üste binmesin
      hits += 1;
      if (kind === 'hit') billiardSounds.clack(clamp(strength, 0.1, 1));
      else if (kind === 'rail') billiardSounds.cushion(clamp(strength, 0.1, 1));
      else if (kind === 'pocket') billiardSounds.pocket();
    }
  }

  // ── Çizim ────────────────────────────────────────────────────────────────
  place() {
    if (!this.shown || !this.L) return;
    const balls = this.view();
    const L = this.L;
    balls.forEach((b, n) => {
      const s = this.balls[n];
      const sh = this.ballShadows[n];
      s.visible = Boolean(b);
      sh.visible = Boolean(b);
      if (!b) return;
      s.position.set(this.sx(b[0]), this.sy(b[1]));
      sh.position.set(this.sx(b[0]) + L.ball * 0.12, this.sy(b[1]) + L.ball * 0.16);
    });
    // Cebe düşmekte olan top: bu karede yok olacaksa hafifçe küçült
    if (this.play && this.play.t >= 0) {
      const f = this.play.item.shot.frames;
      const i = Math.floor(this.play.t * FPS);
      if (i + 1 < f.length) {
        for (let n = 0; n < 16; n++) {
          if (f[i][n * 2] >= 0 && f[i + 1][n * 2] < 0) {
            const frac = this.play.t * FPS - i;
            this.balls[n].setSize(L.ball * (1 - frac * 0.6), L.ball * (1 - frac * 0.6));
          } else if (this.balls[n].width !== L.ball) {
            this.balls[n].setSize(L.ball, L.ball);
          }
        }
      }
    } else {
      this.balls.forEach((s) => { if (s.width !== L.ball) s.setSize(L.ball, L.ball); });
    }
  }

  drawRack() {
    if (!this.L || !this.rackBalls) return;
    const L = this.L;
    const potted = this.potted || this.model?.state.potted || [];
    const size = L.rack.w * 0.78;
    this.rackBalls.forEach((s, i) => {
      const n = potted[i];
      s.visible = n !== undefined;
      if (n === undefined) return;
      s.texture = this.tex.balls[n];
      s.setSize(size, size);
      s.position.set(L.rack.x + L.rack.w / 2, L.rack.y + L.rack.h - size * 0.6 - i * (size + 1));
    });
  }

  drawGuide() {
    const g = this.guide;
    g.clear();
    this.marks.clear();
    const aiming = this.canAim();
    this.cueSprite.visible = aiming || Boolean(this.strike) || Boolean(this.play && this.play.t < 0);
    const balls = this.view();
    const cue = balls[0];
    if (!cue) return;
    const L = this.L;
    const cx = this.sx(cue[0]);
    const cy = this.sy(cue[1]);
    const angle = this.play ? this.play.angle : this.angle;
    // İsteka: beyazın arkasında; geri çekerken parmağı izler, vuruş anında ileri gider
    let back = L.ball * 0.7 + this.power * L.pull;
    if (this.strike) {
      const k = clamp(this.strike.t / LOCAL_STRIKE_MS, 0, 1);
      back = L.ball * 0.55 + (this.strike.from - L.ball * 0.55) * (1 - k * k);
    }
    if (this.play && this.play.t < 0) back = L.ball * 0.6 + (-this.play.t / (STRIKE_MS / 1000)) * L.T.w * 0.08;
    this.cueSprite.position.set(cx - Math.cos(angle) * back, cy - Math.sin(angle) * back);
    this.cueSprite.rotation = angle;
    // Tarayıcı testi beyazın ve istekanın yerini buradan okur (yalnızca değişince yazılır)
    const mark = aiming ? `${cx.toFixed(1)},${cy.toFixed(1)},${angle.toFixed(4)}` : '';
    if (this.canvas.dataset.cue !== mark) this.canvas.dataset.cue = mark;
    if (!aiming) return;
    const s = this.model.state;
    // Top elde: beyazın çevresinde el işareti (yerleştirilebilir mi: yeşil / kırmızı)
    if (s.ball_in_hand) {
      const pulse = 0.5 + Math.sin(this.time / 220) * 0.25;
      this.marks.circle(cx, cy, L.ball * 0.9).stroke({ width: 2, color: this.placeOk ? 0x34d399 : 0xef4444, alpha: pulse + 0.2 });
      if (s.kitchen) {
        const hx = this.sx(s.head_x);
        this.marks.rect(L.T.x, L.T.y, hx - L.T.x, L.T.h).fill({ color: 0xffffff, alpha: 0.05 });
      }
    }
    const trace = traceShot(balls, this.angle);
    if (!trace) return;
    const gx = this.sx(trace.ghost[0]);
    const gy = this.sy(trace.ghost[1]);
    const white = { width: 1.6, color: 0xffffff, alpha: 0.9 };
    g.moveTo(cx, cy).lineTo(gx, gy).stroke(white);
    const legal = trace.ball === null || (s.targets || []).includes(trace.ball);
    g.circle(gx, gy, L.ball / 2).stroke({ width: 1.6, color: legal ? 0xffffff : 0xef4444, alpha: 0.95 });
    if (trace.ball !== null) {
      const b = balls[trace.ball];
      const [nx, ny, dot] = trace.object;
      const len = L.T.w * 0.16 * Math.max(0.15, dot);
      g.moveTo(this.sx(b[0]), this.sy(b[1])).lineTo(this.sx(b[0]) + nx * len, this.sy(b[1]) + ny * len)
        .stroke({ width: 1.6, color: legal ? 0xffffff : 0xef4444, alpha: 0.8 });
      const [tx, ty, side] = trace.cue;
      const tl = Math.hypot(tx, ty) || 1;
      const clen = L.T.w * 0.09 * Math.max(0.1, side);
      g.moveTo(gx, gy).lineTo(gx + (tx / tl) * clen, gy + (ty / tl) * clen).stroke({ width: 1.2, color: 0xffffff, alpha: 0.45 });
    } else {
      const [bx, by] = trace.bounce;
      g.moveTo(gx, gy).lineTo(gx + bx * L.T.w * 0.08, gy + by * L.T.w * 0.08).stroke({ width: 1.2, color: 0xffffff, alpha: 0.45 });
    }
  }

  // Güç göstergesi: yalnızca istekayı çekerken, beyazın üstünde ince bir şerit (yeşil → sarı → kırmızı)
  drawPower() {
    const g = this.powerGfx;
    g.clear();
    if (this.press?.kind !== 'pull' || !this.power) return;
    const cue = this.view()[0];
    if (!cue) return;
    const L = this.L;
    const w = Math.max(54, L.ball * 4.2);
    const h = 6;
    const x = clamp(this.sx(cue[0]) - w / 2, 4, L.W - w - 4);
    const y = Math.max(L.top + 4, this.sy(cue[1]) - L.ball * 1.6 - h);
    const color = this.power < 0.4 ? 0x34d399 : this.power < 0.75 ? 0xfacc15 : 0xef4444;
    g.roundRect(x - 2, y - 2, w + 4, h + 4, 5).fill({ color: 0x000000, alpha: 0.55 });
    g.roundRect(x, y, Math.max(h, w * this.power), h, 3).fill({ color });
  }

  tick(dt) {
    if (!this.L) return;
    this.time += dt;
    if (this.strike) this.strike.t += dt;
    if (this.play) this.stepPlayback(dt);
    this.place();
    this.drawGuide();
    this.drawPower();
  }

  // ── Dokunma ──────────────────────────────────────────────────────────────
  toTable(p) {
    return [(p.x - this.L.T.x) / this.L.k, (p.y - this.L.T.y) / this.L.k];
  }

  // Parmak istekanın üstünde mi (ya da beyazın üstünde)? → geri çekip vurma
  onCue(p) {
    const cue = this.view()[0];
    if (!cue) return false;
    const L = this.L;
    const cx = this.sx(cue[0]);
    const cy = this.sy(cue[1]);
    const reach = Math.max(22, L.ball * 1.3);
    if (Math.hypot(p.x - cx, p.y - cy) < reach) return true;
    // İsteka beyazın arkasında, nişan yönünün tersine uzanır
    const bx = -Math.cos(this.angle);
    const by = -Math.sin(this.angle);
    const along = (p.x - cx) * bx + (p.y - cy) * by;
    const across = Math.abs((p.x - cx) * by - (p.y - cy) * bx);
    return along > 0 && along < L.T.w * 0.62 + L.ball && across < reach;
  }

  down(e) {
    const p = e.global;
    this.cb.onTouch?.();
    if (!this.canAim()) return;
    const L = this.L;
    const balls = this.view();
    const cue = balls[0];
    const s = this.model.state;
    if (s.ball_in_hand && cue && Math.hypot(this.sx(cue[0]) - p.x, this.sy(cue[1]) - p.y) < Math.max(26, L.ball * 1.6)) {
      this.press = { kind: 'place' };
      return;
    }
    if (this.onCue(p)) {
      this.press = { kind: 'pull', x: p.x, y: p.y };
      this.power = 0;
      return;
    }
    if (p.x >= L.T.x - L.rail && p.x <= L.T.x + L.T.w + L.rail && p.y >= L.T.y - L.rail) {
      this.press = { kind: 'aim', x: p.x, y: p.y, moved: false, angle: this.angle, from: this.pointerAngle(p) };
    }
  }

  move(e) {
    const press = this.press;
    if (!press) return;
    const p = e.global;
    if (press.kind === 'pull') {
      // Nişan yönünün tersine ne kadar çekildi
      const d = (p.x - press.x) * -Math.cos(this.angle) + (p.y - press.y) * -Math.sin(this.angle);
      this.power = clamp(d / this.L.pull, 0, 1);
    } else if (press.kind === 'aim') {
      if (!press.moved && Math.hypot(p.x - press.x, p.y - press.y) < 8) return;
      press.moved = true;
      const now = this.pointerAngle(p);
      if (now === null || press.from === null) return;
      let delta = now - press.from;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      this.angle = press.angle + delta * AIM_FINE;
    } else if (press.kind === 'place') {
      const s = this.model.state;
      const [x, y] = this.toTable(p);
      const R = TABLE.r;
      const nx = clamp(x, R, s.kitchen ? s.head_x : TABLE.w - R);
      const ny = clamp(y, R, TABLE.h - R);
      this.cuePlace = [nx, ny];
      this.placeOk = freeSpot(s.balls, nx, ny, s.kitchen, s.head_x);
    }
  }

  up(e) {
    const press = this.press;
    this.press = null;
    if (!press) return;
    if (press.kind === 'aim' && !press.moved) {
      this.aimAt(e.global);                    // kısa dokunuş: isteka oraya döner
      return;
    }
    if (press.kind === 'pull') {
      const power = this.power;
      if (power < 0.03) {
        this.power = 0;
        return;
      }
      const s = this.model.state;
      if (s.ball_in_hand && !this.placeOk) {
        this.power = 0;
        this.cb.onBlocked?.('Beyazı başka bir topun üstüne koyamazsın.');
        return;
      }
      this.cb.onShoot?.({
        angle: Number(this.angle.toFixed(5)),
        power: Number(power.toFixed(3)),
        spin: this.spin,
        cue: s.ball_in_hand ? this.cuePlace.map((v) => Number(v.toFixed(1))) : undefined,
      });
      // Sunucunun cevabını beklemeden isteka beyaza vurur; toplar cevap gelince yola çıkar
      this.strike = { t: 0, from: this.L.ball * 0.7 + power * this.L.pull };
      billiardSounds.cue(clamp(power, 0.3, 1));
      this.power = 0;
      this.myTurn = false;
    }
  }

  // Beyazdan parmağa olan açı (beyaza çok yakınsa yok)
  pointerAngle(p) {
    const cue = this.view()[0];
    if (!cue) return null;
    const dx = p.x - this.sx(cue[0]);
    const dy = p.y - this.sy(cue[1]);
    return Math.hypot(dx, dy) < 6 ? null : Math.atan2(dy, dx);
  }

  aimAt(p) {
    const cue = this.view()[0];
    if (!cue) return;
    const dx = p.x - this.sx(cue[0]);
    const dy = p.y - this.sy(cue[1]);
    if (Math.hypot(dx, dy) < 4) return;
    this.angle = Math.atan2(dy, dx);
  }

  // Sunucu vuruşu reddetti: sıra hâlâ bende
  revert() {
    if (!this.model) return;
    this.strike = null;
    this.myTurn = this.model.status === 'playing' && this.model.to_move.includes(this.model.me);
  }

  setSpin(spin) { this.spin = spin; }

  busy() { return Boolean(this.play || this.queue.length); }

  destroy() {
    this.observer?.disconnect();
    this.app.destroy(true, { children: true, texture: true });
  }
}

export { BALL_COLORS };
