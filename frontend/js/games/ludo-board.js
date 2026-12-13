// Ludo tahta motoru (PixiJS = WebGL; tavla ve okeyle aynı yöntem). Tahta, taşlar ve zar <canvas> üzerinde
// çizilir; taşlar kare kare ZIPLAYARAK gider, yenen taş evine uçar, oynanabilir taşlar parlar ve hoplar.
// Oyuncu kartları ve tuşlar HTML'dir (ludo.js); yerlerini buradaki ölçülerden (`ludoLayout`) alırlar.
//
// Kural yok: hangi taşın oynanabileceğini sunucu söyler (`legal`), motor yalnızca çizer ve dokunuşu bildirir.
// Tahta, benim rengim sol altta görünecek şekilde döndürülür (taşlar dik kalsın diye ters döndürülür).
//
// AKICILIK: Bütün hareketler tek yerde, her ekran karesinde (`tick`) ilerler. Eskiden her zıplama ayrı bir
// setTimeout bekliyordu; zamanlayıcı ile ekran kareleri denk gelmediği için taş her karede bir an duruyor,
// yürüyüş takılıyor gibi görünüyordu. Şimdi bütün yol tek harekettir, bitince `resolve` ile haber verir.
import { cellOf, hops, cornerOf, quarterTurns, COLOR_HEX, FINISH } from './ludo-rules.js';
import {
  RES, BOARD_PAD, PAWN_RATIO, DIE_FRAMES, loadDice, paintBackground, paintBoard, paintDieFrame, paintFlatDie,
  paintPawn, paintRing, paintShadow, paintSpark, paintTray,
} from './ludo-textures.js';
import { ludoSounds } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

const PAWN = 1.0;                // taş genişliği (kare boyuna göre)
const HOME_SCALE = 1.34;         // evdeki çukurlar kareden büyük: taş da büyük durur
const HOP_MS = 165;              // bir kare zıplama süresi
const ROLL_MS = 720;             // zar yuvarlanma süresi
const FLY_MS = 520;              // yenen taşın evine uçuşu
const smooth = (t) => t * t * (3 - 2 * t);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// ── Ölçüler ────────────────────────────────────────────────────────────────
// Dik ekran: üst satır (geri, ayarlar) → üstteki iki oyuncu → kare tahta → alttaki iki oyuncu → durum yazısı
// → alt çubuk (ses, mikrofon, sohbet). Zar, sırası gelen oyuncunun fotoğrafının yanındaki yuvada.
export function ludoLayout(W, H) {
  const top = 54;
  const bar = 66;
  const status = 30;
  const cardH = Math.min(88, Math.max(64, H * 0.1));
  const full = Math.max(200, Math.min(W - 10, H - top - bar - status - cardH * 2 - 12));
  const S = full / (1 + (BOARD_PAD * 2) / 15);
  const u = S / 15;
  const bx = (W - S) / 2;
  const free = H - top - bar - status - cardH * 2 - full - 12;
  const by = top + Math.max(0, free / 2) + cardH + 6 + BOARD_PAD * u;
  const edge = (W - full) / 2 + 2;
  const cardW = Math.min(100, W * 0.27);
  const tray = Math.round(Math.min(62, cardH * 0.78));
  const above = by - BOARD_PAD * u - 6 - cardH / 2;
  const below = by + S + BOARD_PAD * u + 6 + cardH / 2;
  // Köşe (benim gözümden): 0 sol alt, 1 sol üst, 2 sağ üst, 3 sağ alt
  const corners = [
    { x: edge, y: below, side: 'left', vertical: 'bottom' },
    { x: edge, y: above, side: 'left', vertical: 'top' },
    { x: W - edge, y: above, side: 'right', vertical: 'top' },
    { x: W - edge, y: below, side: 'right', vertical: 'bottom' },
  ];
  // Zar fotoğrafın hizasında durur (kartın altındaki isim satırı kadar yukarıda)
  const dice = corners.map((c) => ({ x: c.x + (c.side === 'left' ? 1 : -1) * (cardW + tray / 2 + 2), y: c.y - cardH / 2 + tray / 2 }));
  return { W, H, top, bar, S, bx, by, u, cardH, cardW, corners, dice, tray, die: Math.round(tray * 1.42), statusY: below + cardH / 2 + 4 };
}

export async function createLudoBoard(callbacks) {
  const [PIXI, dice] = await Promise.all([loadPixi(), loadDice()]);
  const board = new LudoBoard(PIXI, callbacks, dice);
  await board.init();
  return board;
}

class LudoBoard {
  constructor(PIXI, callbacks, diceImage) {
    this.P = PIXI;
    this.cb = callbacks;
    this.diceImage = diceImage;
    this.pawns = new Map();        // "koltuk:taş" → { sprite, shadow, ring, x, y, scale, tx, ty, tscale, anim }
    this.sparks = [];
    this.model = null;
    this.shown = null;             // ekranda görünen taş yerleri (animasyon bitince sunucuyla aynı)
    this.queue = [];               // sırayla oynatılacak durumlar
    this.busy = false;
    this.epoch = 0;                // yeni maçta artar: eski maçın yarım kalan animasyonu yenisini bozmasın
    this.time = 0;
    this.diceAnim = null;
    this.pendingUntil = 0;         // zara dokunuldu, sunucunun cevabı bekleniyor: zar elde sallanır
    this.shake = 0;
    this.myColor = 0;
    this.seenRoll = -1;
    this.lastDie = 6;
  }

  async init() {
    const { Application, Container, Sprite } = this.P;
    this.app = new Application();
    await this.app.init({ width: 360, height: 640, backgroundAlpha: 0, antialias: true, resolution: RES, autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('lu-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    this.bg = new Sprite();
    this.boardLayer = new Container();
    this.boardSprite = new Sprite();
    this.boardSprite.anchor.set(0.5);
    this.ground = new Container();           // gölgeler ve halkalar (taşların altında)
    this.pieces = new Container();
    this.pieces.sortableChildren = true;
    this.sparkLayer = new Container();
    this.boardLayer.addChild(this.boardSprite, this.ground, this.pieces, this.sparkLayer);
    this.tray = new Sprite();
    this.tray.anchor.set(0.5);
    this.die = new Sprite();
    this.die.anchor.set(0.5);
    this.dieGlow = new Sprite();
    this.dieGlow.anchor.set(0.5);
    stage.addChild(this.bg, this.boardLayer, this.dieGlow, this.tray, this.die);
    stage.on('pointerdown', (e) => this.down(e));
    this.app.ticker.add((ticker) => this.tick(ticker.deltaMS));
    this.resize(360, 640);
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
    if (Math.abs(w - this.L.W) > 1 || Math.abs(h - this.L.H) > 1) this.resize(w, h);
  }

  boardTexture() {
    return this.P.Texture.from(paintBoard(this.L.S, quarterTurns(this.myColor)));
  }

  resize(W, H) {
    const make = (c) => this.P.Texture.from(c);
    this.L = ludoLayout(W, H);
    const L = this.L;
    this.app.renderer.resize(W, H);
    this.app.stage.hitArea = this.app.screen;
    const old = this.tex;
    const pawn = L.u * PAWN * HOME_SCALE;        // en büyük göründüğü boyda çizilir
    const dieFrames = (value) => (this.diceImage
      ? Array.from({ length: DIE_FRAMES }, (_, f) => make(paintDieFrame(this.diceImage, L.die, value, f)))
      : [make(paintFlatDie(L.die, value))]);
    this.tex = {
      bg: make(paintBackground(W, H)),
      board: this.boardTexture(),
      pawns: [0, 1, 2, 3].map((c) => make(paintPawn(pawn, c))),
      ring: make(paintRing(L.u * 1.8)),
      shadow: make(paintShadow(L.u * 1.4)),
      spark: make(paintSpark(20)),
      trays: [make(paintTray(L.tray, -1)), make(paintTray(L.tray, 1))],
      dice: [1, 2, 3, 4, 5, 6].map(dieFrames),
      glow: make(paintRing(L.tray * 1.75)),
    };
    this.bg.texture = this.tex.bg;
    this.bg.setSize(W, H);
    this.boardSprite.texture = this.tex.board;
    this.boardSprite.setSize(L.S + BOARD_PAD * 2 * L.u);
    this.boardLayer.position.set(L.bx + L.S / 2, L.by + L.S / 2);
    this.pawns.forEach((p) => this.dress(p));
    this.sparks.forEach((s) => { s.sprite.texture = this.tex.spark; });
    this.die.texture = this.dieTexture(this.lastDie);
    this.dieGlow.texture = this.tex.glow;
    this.dieGlow.setSize(L.tray * 1.75);
    if (this.model) {
      this.layoutStatic(true);
      this.moveDie(this.dieCorner ?? 0);
    }
    if (old) Object.values(old).flat(2).forEach((t) => t.destroy(true));
    this.cb.onLayout?.(L);
  }

  destroy() {
    this.observer?.disconnect();
    this.app.destroy(true, { children: true, texture: true });
  }

  dieTexture(value, t = 1) {
    const frames = this.tex.dice[value - 1];
    return frames[Math.min(frames.length - 1, Math.floor(t * frames.length))];
  }

  // ── Durum ──────────────────────────────────────────────────────────────
  // model: { state, me, legal }
  update(model) {
    const first = !this.model;
    const newMatch = !first && model.state.roll_no < this.model.state.roll_no;      // "tekrar oyna": sayaç baştan
    const color = model.state.colors[model.me] ?? 0;
    this.model = model;
    if (first || color !== this.myColor) {
      this.myColor = color;
      this.boardLayer.rotation = (quarterTurns(color) * Math.PI) / 2;
      // Tahta resmi zaten dönmüş çizilir (kabartma hep ekranın altına baksın); katmanın dönüşü geri alınır
      this.boardSprite.rotation = -this.boardLayer.rotation;
      const old = this.tex.board;
      this.tex.board = this.boardTexture();
      this.boardSprite.texture = this.tex.board;
      this.boardSprite.setSize(this.L.S + BOARD_PAD * 2 * this.L.u);
      old.destroy(true);
    }
    if (first || newMatch || !this.shown) {
      this.epoch += 1;
      this.clearPawns();
      this.diceAnim?.resolve();
      this.queue = [];
      this.shown = model.state.pieces.map((p) => [...p]);
      this.seenRoll = model.state.roll_no;
      this.ensurePawns();
      this.layoutStatic(true);
      this.showDie(model.state);
      return;
    }
    this.queue.push(model.state);
    if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 2);   // çok geride kaldıysak atla
    this.run();
  }

  clearPawns() {
    this.pawns.forEach((p) => {
      p.anim?.resolve?.();
      [p.sprite, p.shadow, p.ring].forEach((s) => s.destroy());
    });
    this.pawns.clear();
  }

  // Taşın resimlerini şu anki ölçülere göre giydirir
  dress(p) {
    const { u } = this.L;
    p.sprite.texture = this.tex.pawns[p.color];
    p.shadow.texture = this.tex.shadow;
    p.ring.texture = this.tex.ring;
    p.ring.setSize(u * 1.8);
    p.sprite.rotation = -this.boardLayer.rotation;
  }

  ensurePawns() {
    const { Sprite } = this.P;
    const { state } = this.model;
    state.pieces.forEach((pieces, seat) => pieces.forEach((_, i) => {
      const key = `${seat}:${i}`;
      if (this.pawns.has(key)) return;
      const p = { seat, piece: i, color: state.colors[seat], sprite: new Sprite(), shadow: new Sprite(), ring: new Sprite(), x: 0, y: 0, scale: 1, tx: 0, ty: 0, tscale: 1, anim: null };
      p.sprite.anchor.set(0.5, 0.45);
      p.shadow.anchor.set(0.5);
      p.ring.anchor.set(0.5);
      p.ring.visible = false;
      this.ground.addChild(p.ring, p.shadow);
      this.pieces.addChild(p.sprite);
      this.pawns.set(key, p);
      this.dress(p);
    }));
  }

  // Izgara birimini tahta katmanının yerel piksel konumuna çevirir
  local([r, c]) {
    const { u } = this.L;
    return [(c - 7.5) * u, (r - 7.5) * u];
  }

  // Ekrandaki (sağa, aşağı) yönü tahtanın yerel yönüne çevirir: tahta dönük olsa da "yukarı" hep yukarıdır
  screenVector(dx, dy) {
    const a = -this.boardLayer.rotation;
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  }

  // Aynı karedeki taşlar küçülüp yan yana dizilir
  targets(pieces) {
    const { state } = this.model;
    const spots = new Map();
    const out = new Map();
    pieces.forEach((list, seat) => list.forEach((step, i) => {
      const cell = cellOf(state.colors[seat], step, i);
      const key = step < 0 ? `base:${seat}:${i}` : cell.map((v) => v.toFixed(2)).join(':');
      if (!spots.has(key)) spots.set(key, []);
      spots.get(key).push([`${seat}:${i}`, cell, step]);
    }));
    for (const group of spots.values()) {
      const n = group.length;
      group.forEach(([key, cell, step], k) => {
        const [x, y] = this.local(cell);
        if (n === 1) {
          out.set(key, { x, y, scale: step < 0 ? HOME_SCALE : 1 });
          return;
        }
        const angle = (k / n) * Math.PI * 2 + (n === 2 ? 0 : -Math.PI / 4);
        const [dx, dy] = this.screenVector(Math.cos(angle) * this.L.u * 0.22, Math.sin(angle) * this.L.u * 0.2);
        out.set(key, { x: x + dx, y: y + dy, scale: n === 2 ? 0.74 : 0.62 });
      });
    }
    return out;
  }

  // Taşların durması gereken yerler. `snap`: hemen oraya koy; değilse yumuşakça kayarlar (tick)
  layoutStatic(snap = false) {
    this.targets(this.shown).forEach((t, key) => {
      const p = this.pawns.get(key);
      if (!p) return;
      p.tx = t.x;
      p.ty = t.y;
      p.tscale = t.scale;
      if (snap) {
        p.anim?.resolve?.();
        Object.assign(p, { x: t.x, y: t.y, scale: t.scale, anim: null });
      }
    });
  }

  moveDie(corner) {
    const spot = this.L.dice[corner];
    const left = this.L.corners[corner].side === 'left';
    this.dieCorner = corner;
    this.die.position.set(spot.x, spot.y);
    this.dieGlow.position.set(spot.x, spot.y);
    this.tray.texture = this.tex.trays[left ? 0 : 1];
    this.tray.setSize(this.L.tray * 1.24, this.L.tray);
    this.tray.position.set(spot.x, spot.y);
  }

  showDie(state) {
    this.moveDie(cornerOf(state.colors[state.turn], this.myColor));
    if (state.dice) this.lastDie = state.dice;
    this.die.texture = this.dieTexture(this.lastDie);
    this.waitingRoll = !state.dice;                   // henüz atılmadı: önceki sayı soluk görünür
  }

  // Sırayla: zar → taşın yürüyüşü → yenen taşın uçuşu → sonraki durum
  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const state = this.queue.shift();
        const fast = this.queue.length > 1;
        const { epoch } = this;
        const last = state.last;
        const moved = last && last.piece !== null && last.piece !== undefined;
        if (last && state.roll_no !== this.seenRoll) {
          this.seenRoll = state.roll_no;
          await this.rollDie(last.seat, last.die, fast);
          if (moved) await this.play(last, fast);
          else if (last.burned || last.no_move) await wait(fast ? 80 : 420);
        } else if (moved && this.shown[last.seat]?.[last.piece] !== last.to) {
          await this.play(last, fast);              // zar daha önce gösterildi, şimdi taş oynandı
        }
        if (epoch !== this.epoch) continue;
        this.shown = state.pieces.map((p) => [...p]);
        this.ensurePawns();
        this.layoutStatic();
        this.showDie(state);
      }
    } finally {
      this.busy = false;
    }
    this.cb.onSettled?.();
  }

  async play(last, fast) {
    await this.walk(last, fast);
    if (last.captured?.length) await this.capture(last.captured, fast);
    if (last.to === FINISH) {
      ludoSounds.home();
      const p = this.pawns.get(`${last.seat}:${last.piece}`);
      if (p) this.burst(p.x, p.y, [COLOR_HEX[p.color], 0xffd457, 0xffffff], 34, 1.5);
      await wait(fast ? 40 : 260);
    }
  }

  async rollDie(seat, value, fast) {
    this.moveDie(cornerOf(this.model.state.colors[seat], this.myColor));
    this.lastDie = value;
    this.waitingRoll = false;
    this.pendingUntil = 0;
    if (!fast) {
      ludoSounds.dice();
      await new Promise((resolve) => { this.diceAnim = { start: this.time, value, resolve }; });
    }
    this.diceAnim = null;
    this.die.texture = this.dieTexture(value);
    if (!fast) await wait(90);                       // gelen sayı okunsun
  }

  async walk(last, fast) {
    const p = this.pawns.get(`${last.seat}:${last.piece}`);
    if (!p) return;
    const points = [[p.x, p.y], ...hops(p.color, last.from, last.to, last.piece).map((cell) => this.local(cell))];
    await new Promise((resolve) => {
      p.anim = { kind: 'walk', points, start: this.time, ms: fast ? 45 : last.from < 0 ? 300 : HOP_MS, from: p.scale, step: 0, quiet: fast, resolve };
    });
    if (this.shown[last.seat]) this.shown[last.seat][last.piece] = last.to;
  }

  async capture(victims, fast) {
    ludoSounds.capture();
    this.shake = fast ? 0 : 1;
    await Promise.all(victims.map(([seat, piece]) => {
      const p = this.pawns.get(`${seat}:${piece}`);
      if (!p) return null;
      if (this.shown[seat]) this.shown[seat][piece] = -1;
      if (!fast) this.burst(p.x, p.y, [COLOR_HEX[p.color], 0xffffff], 22, 1.2);
      return new Promise((resolve) => {
        p.anim = { kind: 'fly', points: [[p.x, p.y], this.local(cellOf(p.color, -1, piece))], start: this.time, ms: fast ? 60 : FLY_MS, from: p.scale, resolve };
      });
    }));
  }

  // ── Parçacıklar ─────────────────────────────────────────────────────────
  burst(x, y, colors, count, power = 1) {
    if (this.sparks.length > 120) return;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const speed = this.L.u * (0.0022 + Math.random() * 0.005) * power;
      const sprite = new this.P.Sprite(this.tex.spark);
      sprite.anchor.set(0.5);
      sprite.tint = colors[i % colors.length];
      this.sparkLayer.addChild(sprite);
      this.sparks.push({ sprite, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 380 + Math.random() * 320, size: this.L.u * (0.14 + Math.random() * 0.2) });
    }
  }

  tickSparks(dt) {
    const [gx, gy] = this.screenVector(0, this.L.u * 0.000012 * dt);     // yerçekimi ekranın altına
    this.sparks = this.sparks.filter((s) => {
      s.age += dt;
      if (s.age >= s.life) {
        s.sprite.destroy();
        return false;
      }
      s.vx += gx;
      s.vy += gy;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const left = 1 - s.age / s.life;
      s.sprite.position.set(s.x, s.y);
      s.sprite.setSize(s.size * (0.4 + left * 0.6));
      s.sprite.alpha = Math.min(1, left * 1.6);
      return true;
    });
  }

  // ── Her kare ───────────────────────────────────────────────────────────
  tick(dt) {
    this.time += dt;
    if (!this.model) return;
    const { u } = this.L;
    const legal = new Set(this.busy ? [] : (this.model.legal || []).map((i) => `${this.model.me}:${i}`));
    const follow = 1 - Math.exp(-dt / 55);            // hedefe yumuşak yaklaşma (kare hızından bağımsız)
    this.pawns.forEach((p, key) => {
      const pose = p.anim ? this.animate(p) : { lift: 0, squash: 1, spin: 0 };
      if (!p.anim) {
        p.x += (p.tx - p.x) * follow;
        p.y += (p.ty - p.y) * follow;
        p.scale += (p.tscale - p.scale) * follow;
      }
      const movable = legal.has(key);
      if (movable) {
        const beat = Math.abs(Math.sin(this.time / 260));
        pose.lift = beat * u * 0.3;
        pose.squash = 0.94 + beat * 0.08;
      }
      const [ox, oy] = this.screenVector(0, -pose.lift);
      const size = u * PAWN * p.scale * (1 + (pose.lift / u) * 0.1);       // yükselen taş göze yaklaşır
      p.sprite.position.set(p.x + ox, p.y + oy);
      p.sprite.width = size / pose.squash;
      p.sprite.height = size * PAWN_RATIO * pose.squash;
      p.sprite.rotation = -this.boardLayer.rotation + pose.spin;
      // Ekranda aşağıda duran önde çizilir (tahta dönük olsa da)
      const theta = this.boardLayer.rotation;
      p.sprite.zIndex = p.anim || movable ? 5000 : Math.round(p.x * Math.sin(theta) + p.y * Math.cos(theta));
      const high = Math.min(1, pose.lift / u);
      const [sx, sy] = this.screenVector(0, size * 0.16);
      p.shadow.position.set(p.x + sx, p.y + sy);
      p.shadow.setSize(size * (1.12 - high * 0.25));
      p.shadow.alpha = 1 - high * 0.45;
      p.ring.visible = movable;
      if (movable) {
        p.ring.position.set(p.x, p.y);
        p.ring.setSize(u * p.scale * (1.6 + 0.18 * Math.sin(this.time / 180)));
        p.ring.alpha = 0.7 + 0.3 * Math.sin(this.time / 180);
      }
    });
    this.tickSparks(dt);
    this.tickDie();
    // Yeme anında tahta hafifçe sarsılır
    this.shake = Math.max(0, this.shake - dt / 260);
    const jolt = Math.sin(this.time / 14) * this.shake * u * 0.16;
    this.boardLayer.position.set(this.L.bx + this.L.S / 2 + jolt, this.L.by + this.L.S / 2 + jolt * 0.5);
  }

  // Yürüyen ya da uçan taşın bu karedeki duruşu; hareket bittiyse `resolve` çağrılır
  animate(p) {
    const a = p.anim;
    const { u } = this.L;
    const count = a.points.length - 1;
    const progress = Math.min(count, (this.time - a.start) / a.ms);
    const index = Math.min(count - 1, Math.floor(progress));
    const t = progress - index;
    const [x1, y1] = a.points[index];
    const [x2, y2] = a.points[index + 1];
    const e = a.kind === 'fly' ? smooth(t) : t;
    p.x = x1 + (x2 - x1) * e;
    p.y = y1 + (y2 - y1) * e;
    const whole = progress / count;
    const arc = Math.sin(t * Math.PI);
    let pose;
    if (a.kind === 'fly') {
      p.scale = a.from + (HOME_SCALE - a.from) * whole;
      pose = { lift: arc * u * 2.4, squash: 1, spin: whole * Math.PI * 2 };
    } else {
      p.scale = a.from + (1 - a.from) * Math.min(1, progress);
      // Basarken hafif ezilir, havada uzar: taşın ağırlığı hissedilir
      pose = { lift: arc * u * (count === 1 ? 0.95 : 0.6), squash: 0.92 + arc * 0.14, spin: 0 };
      const landed = Math.floor(progress);
      if (landed > a.step) {
        a.step = landed;
        if (!a.quiet) {
          ludoSounds.hop(0, landed - 1);
          if (landed === count) this.burst(x2, y2, [0xffffff, COLOR_HEX[p.color]], 10, 0.7);
        }
      }
    }
    if (progress >= count) {
      [p.tx, p.ty] = a.points[count];                 // yeni yerleşim gelene kadar burada dur
      p.tscale = p.scale;
      p.anim = null;
      a.resolve();
    }
    return pose;
  }

  tickDie() {
    const spot = this.L.dice[this.dieCorner ?? 0];
    const size = this.L.die;
    const canRoll = Boolean(this.cb.canRoll?.()) && !this.busy;
    const pending = this.time < this.pendingUntil;
    let scale = 1;
    let y = spot.y;
    let x = spot.x;
    this.die.rotation = 0;
    this.die.alpha = this.waitingRoll && !canRoll && !pending ? 0.5 : 1;
    if (this.diceAnim) {
      const t = Math.min(1, (this.time - this.diceAnim.start) / ROLL_MS);
      this.die.texture = this.dieTexture(this.diceAnim.value, t);
      // Üç kez seker, her sekişte alçalır
      const bounce = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.3;
      scale = 1 + bounce * 0.75;
      y -= bounce * size * 0.7;
      x += Math.sin(t * Math.PI * 2) * (1 - t) * size * 0.35;
      if (t >= 1) this.diceAnim.resolve();
    } else if (pending) {
      this.die.rotation = Math.sin(this.time / 22) * 0.22;
      scale = 1.12;
    } else if (canRoll) {
      scale = 1 + 0.07 * Math.sin(this.time / 170);
    }
    this.die.position.set(x, y);
    this.die.setSize(size * scale);
    this.dieGlow.visible = canRoll && !pending;
    if (canRoll) this.dieGlow.alpha = 0.55 + 0.45 * Math.sin(this.time / 170);
  }

  // ── Dokunma ────────────────────────────────────────────────────────────
  roll() {
    if (this.cb.canRoll?.()) this.pendingUntil = this.time + 1500;       // dokunur dokunmaz tepki
    this.cb.onRoll?.();
  }

  down(e) {
    if (!this.model || this.busy) return;
    const pos = e.global;
    const spot = this.L.dice[this.dieCorner ?? 0];
    const reach = this.L.tray * 0.75;
    if (Math.abs(pos.x - spot.x) < reach && Math.abs(pos.y - spot.y) < reach) {
      this.roll();
      return;
    }
    const legal = this.model.legal || [];
    if (!legal.length) {
      if (this.cb.canRoll?.()) this.roll();            // zar atma sırasında tahtaya dokunmak da zar atar
      return;
    }
    const local = this.boardLayer.toLocal(pos);
    let best = null;
    let bestDist = this.L.u * 1.1;
    for (const i of legal) {
      const p = this.pawns.get(`${this.model.me}:${i}`);
      if (!p) continue;
      const d = Math.hypot(p.x - local.x, p.y - local.y);
      if (d < bestDist) {
        best = i;
        bestDist = d;
      }
    }
    if (best !== null) this.cb.onPiece?.(best);
  }
}
