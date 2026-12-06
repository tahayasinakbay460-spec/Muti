// Ludo tahta motoru (PixiJS = WebGL; tavla ve okeyle aynı yöntem). Tahta, piyonlar ve zar <canvas> üzerinde
// çizilir; piyonlar kare kare ZIPLAYARAK gider, yenen piyon evine uçar, oynanabilir piyonlar parlar ve hoplar.
// Oyuncu kartları ve tuşlar HTML'dir (ludo.js); yerlerini buradaki ölçülerden (`ludoLayout`) alırlar.
//
// Kural yok: hangi taşın oynanabileceğini sunucu söyler (`legal`), motor yalnızca çizer ve dokunuşu bildirir.
// Tahta, benim rengim sol altta görünecek şekilde döndürülür (piyonlar dik kalsın diye ters döndürülür).
import { cellOf, hops, cornerOf, quarterTurns, FINISH } from './ludo-rules.js';
import { RES, paintBackground, paintBoard, paintDie, paintPawn, paintRing } from './ludo-textures.js';
import { ludoSounds } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

const PAWN = 1.12;               // piyon genişliği (kare boyuna göre)
const HOP_MS = 150;              // bir kare zıplama süresi
const ROLL_MS = 620;             // zar yuvarlanma süresi
const FLY_MS = 420;              // yenen piyonun evine uçuşu
const ease = (t) => 1 - (1 - t) ** 3;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// ── Ölçüler ────────────────────────────────────────────────────────────────
// Dik ekran: üstte menü şeridi, onun altında iki üst köşenin oyuncu kartları, ortada kare tahta,
// altında iki alt köşenin kartları, en altta durum yazısı. Zar, sırası gelen oyuncunun kartının yanında.
export function ludoLayout(W, H) {
  const top = 48;
  const cardH = Math.min(78, Math.max(60, H * 0.09));
  const status = 40;
  const S = Math.max(200, Math.min(W - 10, H - top - cardH * 2 - status - 14));
  const bx = (W - S) / 2;
  // Kartlar + tahta + durum yazısı bir blok: ekranda dikey ortalanır
  const block = cardH * 2 + S + status + 8;
  const by = top + Math.max(4, (H - top - block) / 2) + cardH + 4;
  const die = Math.round(Math.min(56, cardH * 0.74));
  const cardW = Math.min(150, W * 0.36);
  const above = by - cardH / 2 - 2;
  const below = by + S + cardH / 2 + 2;
  // Köşe (benim gözümden): 0 sol alt, 1 sol üst, 2 sağ üst, 3 sağ alt
  const corners = [
    { x: bx + 6, y: below, side: 'left', vertical: 'bottom' },
    { x: bx + 6, y: above, side: 'left', vertical: 'top' },
    { x: bx + S - 6, y: above, side: 'right', vertical: 'top' },
    { x: bx + S - 6, y: below, side: 'right', vertical: 'bottom' },
  ];
  const dice = corners.map((c) => ({
    x: c.side === 'left' ? c.x + cardW + die * 0.7 : c.x - cardW - die * 0.7,
    y: c.y,
  }));
  return { W, H, top, S, bx, by, u: S / 15, cardH, cardW, corners, dice, die, statusY: below + cardH / 2 + 6 };
}

export async function createLudoBoard(callbacks) {
  const PIXI = await loadPixi();
  const board = new LudoBoard(PIXI, callbacks);
  await board.init();
  return board;
}

class LudoBoard {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;
    this.pawns = new Map();        // "koltuk:taş" → { sprite, ring, x, y, anim }
    this.model = null;
    this.shown = null;             // ekranda görünen taş yerleri (animasyon bitince sunucuyla aynı)
    this.queue = [];               // sırayla oynatılacak durumlar
    this.busy = false;
    this.time = 0;
    this.diceAnim = null;
    this.myColor = 0;
    this.seenRoll = -1;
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
    this.rings = new Container();
    this.pieces = new Container();
    this.pieces.sortableChildren = true;
    this.boardLayer.addChild(this.boardSprite, this.rings, this.pieces);
    this.die = new Sprite();
    this.die.anchor.set(0.5);
    this.dieGlow = new Sprite();
    this.dieGlow.anchor.set(0.5);
    stage.addChild(this.bg, this.boardLayer, this.dieGlow, this.die);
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

  resize(W, H) {
    const { Texture } = this.P;
    this.L = ludoLayout(W, H);
    const L = this.L;
    this.app.renderer.resize(W, H);
    this.app.stage.hitArea = this.app.screen;
    const make = (c) => Texture.from(c);
    const old = this.tex;
    const pawnSize = Math.round(L.u * PAWN);
    this.tex = {
      bg: make(paintBackground(W, H)),
      board: make(paintBoard(L.S)),
      pawns: [0, 1, 2, 3].map((c) => make(paintPawn(pawnSize, c))),
      ring: make(paintRing(Math.round(L.u * 1.3))),
      dice: [1, 2, 3, 4, 5, 6].map((v) => make(paintDie(L.die, v))),
      glow: make(paintRing(Math.round(L.die * 2))),
    };
    if (old) Object.values(old).flat().forEach((t) => t.destroy(true));
    this.bg.texture = this.tex.bg;
    this.bg.setSize(W, H);
    this.boardSprite.texture = this.tex.board;
    this.boardSprite.setSize(L.S, L.S);
    this.boardLayer.position.set(L.bx + L.S / 2, L.by + L.S / 2);
    this.pawns.forEach((p, key) => {
      p.sprite.texture = this.tex.pawns[p.color];
      p.sprite.setSize(pawnSize, pawnSize * 1.25);
      p.ring.texture = this.tex.ring;
      p.ring.setSize(L.u * 1.3, L.u * 1.3);
      this.pawns.set(key, p);
    });
    this.die.setSize(L.die * 1.24, L.die * 1.24);
    this.dieGlow.texture = this.tex.glow;
    this.dieGlow.setSize(L.die * 2, L.die * 2);
    if (this.model) this.layoutStatic();
    this.cb.onLayout?.(L);
  }

  destroy() {
    this.observer?.disconnect();
    this.app.destroy(true, { children: true, texture: true });
  }

  // ── Durum ──────────────────────────────────────────────────────────────
  // model: { state, me, myColor, players }
  update(model) {
    const first = !this.model;
    this.model = model;
    this.myColor = model.state.colors[model.me] ?? 0;
    this.boardLayer.rotation = (quarterTurns(this.myColor) * Math.PI) / 2;
    this.pieces.children.forEach((s) => { s.rotation = -this.boardLayer.rotation; });
    if (first || !this.shown) {
      this.shown = model.state.pieces.map((p) => [...p]);
      this.seenRoll = model.state.roll_no;
      this.ensurePawns();
      this.layoutStatic();
      this.showDie(model.state);
      return;
    }
    this.queue.push(model.state);
    if (this.queue.length > 4) this.queue.splice(0, this.queue.length - 2);   // çok geride kaldıysak atla
    this.run();
  }

  ensurePawns() {
    const { Sprite } = this.P;
    const { state } = this.model;
    const pawnSize = Math.round(this.L.u * PAWN);
    state.pieces.forEach((pieces, seat) => pieces.forEach((_, i) => {
      const key = `${seat}:${i}`;
      if (this.pawns.has(key)) return;
      const color = state.colors[seat];
      const ring = new Sprite(this.tex.ring);
      ring.anchor.set(0.5);
      ring.setSize(this.L.u * 1.3, this.L.u * 1.3);
      ring.visible = false;
      this.rings.addChild(ring);
      const sprite = new Sprite(this.tex.pawns[color]);
      sprite.anchor.set(0.5, 0.74);
      sprite.setSize(pawnSize, pawnSize * 1.25);
      sprite.rotation = -this.boardLayer.rotation;
      this.pieces.addChild(sprite);
      this.pawns.set(key, { seat, piece: i, color, sprite, ring, x: 0, y: 0, scale: 1, anim: null });
    }));
  }

  // Izgara birimini tahta katmanının yerel piksel konumuna çevirir
  local([r, c]) {
    const u = this.L.u;
    return [(c - 7.5) * u, (r - 7.5) * u];
  }

  // Aynı karedeki piyonlar küçülüp yan yana dizilir
  targets(pieces) {
    const { state } = this.model;
    const spots = new Map();
    const out = new Map();
    pieces.forEach((list, seat) => list.forEach((step, i) => {
      const cell = cellOf(state.colors[seat], step, i);
      const key = step < 0 ? `base:${seat}:${i}` : cell.map((v) => v.toFixed(2)).join(':');
      if (!spots.has(key)) spots.set(key, []);
      spots.get(key).push([`${seat}:${i}`, cell]);
    }));
    for (const group of spots.values()) {
      const n = group.length;
      group.forEach(([key, cell], k) => {
        const [x, y] = this.local(cell);
        if (n === 1) { out.set(key, { x, y, scale: 1 }); return; }
        const angle = (k / n) * Math.PI * 2 - Math.PI / 4;
        const off = this.L.u * 0.2;
        // Kümedeki ofset tahtayla birlikte dönmesin: ekranda hep aynı yönde dursun
        const rot = -this.boardLayer.rotation;
        const dx = Math.cos(angle + rot) * off;
        const dy = Math.sin(angle + rot) * off;
        out.set(key, { x: x + dx, y: y + dy, scale: 0.72 });
      });
    }
    return out;
  }

  layoutStatic() {
    const spots = this.targets(this.shown);
    spots.forEach((t, key) => {
      const p = this.pawns.get(key);
      if (!p) return;
      p.anim = null;
      Object.assign(p, t);
    });
  }

  showDie(state) {
    const corner = cornerOf(state.colors[state.turn], this.myColor);
    const spot = this.L.dice[corner];
    this.die.position.set(spot.x, spot.y);
    this.dieGlow.position.set(spot.x, spot.y);
    this.die.texture = this.tex.dice[(state.dice || this.lastDie || 6) - 1];
    this.die.alpha = state.dice ? 1 : 0.55;          // henüz atılmadı: önceki sayı soluk görünür
    this.die.rotation = 0;
    this.dieCorner = corner;
  }

  // Sırayla: zar → piyon yürüyüşü → yenen piyonun uçuşu → sonraki durum
  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const state = this.queue.shift();
        const fast = this.queue.length > 1;
        if (state.roll_no !== this.seenRoll && state.last) {
          this.seenRoll = state.roll_no;
          const last = state.last;
          await this.rollDie(last.seat, last.die, fast);
          if (last.piece !== null && last.piece !== undefined) {
            await this.walk(last, fast);
            if (last.captured?.length) await this.capture(last.captured, fast);
            if (last.to === FINISH) ludoSounds.home();
          } else if (last.burned || last.no_move) {
            await wait(fast ? 80 : 380);
          }
        } else if (state.last && state.last.piece !== null && state.last.piece !== undefined
          && this.shown[state.last.seat]?.[state.last.piece] !== state.last.to) {
          // Zar daha önce gösterildi, şimdi piyon oynandı
          await this.walk(state.last, fast);
          if (state.last.captured?.length) await this.capture(state.last.captured, fast);
          if (state.last.to === FINISH) ludoSounds.home();
        }
        this.shown = state.pieces.map((p) => [...p]);
        this.ensurePawns();
        this.layoutStatic();
        this.showDie(state);
        this.cb.onSettled?.();
      }
    } finally {
      this.busy = false;
    }
  }

  async rollDie(seat, value, fast) {
    const color = this.model.state.colors[seat];
    const corner = cornerOf(color, this.myColor);
    const spot = this.L.dice[corner];
    this.die.position.set(spot.x, spot.y);
    this.dieGlow.position.set(spot.x, spot.y);
    this.lastDie = value;
    if (fast) {
      this.die.texture = this.tex.dice[value - 1];
      return;
    }
    ludoSounds.dice();
    this.die.alpha = 1;
    this.diceAnim = { start: this.time, value, x: spot.x, y: spot.y };
    await wait(ROLL_MS);
    this.diceAnim = null;
    this.die.texture = this.tex.dice[value - 1];
    this.die.rotation = 0;
  }

  async walk(last, fast) {
    const key = `${last.seat}:${last.piece}`;
    const p = this.pawns.get(key);
    if (!p) return;
    const color = this.model.state.colors[last.seat];
    const path = hops(color, last.from, last.to, last.piece).map((cell) => this.local(cell));
    const hopMs = fast ? 40 : HOP_MS;
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i];
      p.anim = { from: [p.x, p.y], to: [x, y], start: this.time, ms: hopMs, hop: true };
      if (!fast) ludoSounds.hop(0, i);
      await wait(hopMs);
      p.x = x;
      p.y = y;
      p.scale = 1;
      p.anim = null;
    }
    if (this.shown[last.seat]) this.shown[last.seat][last.piece] = last.to;
  }

  async capture(victims, fast) {
    ludoSounds.capture();
    const flights = victims.map(([seat, piece]) => {
      const p = this.pawns.get(`${seat}:${piece}`);
      if (!p) return null;
      const home = this.local(cellOf(this.model.state.colors[seat], -1, piece));
      p.anim = { from: [p.x, p.y], to: home, start: this.time, ms: fast ? 60 : FLY_MS, fly: true };
      if (this.shown[seat]) this.shown[seat][piece] = -1;
      return p;
    }).filter(Boolean);
    await wait(fast ? 60 : FLY_MS);
    flights.forEach((p) => {
      [p.x, p.y] = p.anim.to;
      p.anim = null;
    });
  }

  // ── Her kare ───────────────────────────────────────────────────────────
  tick(dt) {
    this.time += dt;
    const model = this.model;
    if (!model) return;
    const legal = new Set(this.busy ? [] : (model.legal || []).map((i) => `${model.me}:${i}`));
    const bounce = Math.sin(this.time / 160);
    this.pawns.forEach((p, key) => {
      let { x, y } = p;
      let lift = 0;
      let squash = 1;
      if (p.anim) {
        const t = Math.min(1, (this.time - p.anim.start) / p.anim.ms);
        const e = p.anim.hop ? t : ease(t);
        x = p.anim.from[0] + (p.anim.to[0] - p.anim.from[0]) * e;
        y = p.anim.from[1] + (p.anim.to[1] - p.anim.from[1]) * e;
        if (p.anim.hop) lift = Math.sin(t * Math.PI) * this.L.u * 0.45;
        if (p.anim.fly) lift = Math.sin(t * Math.PI) * this.L.u * 1.6;
        squash = p.anim.hop ? 1 + Math.sin(t * Math.PI) * 0.08 : 1;
      }
      const movable = legal.has(key);
      if (movable) lift += (bounce + 1) * this.L.u * 0.09;
      // Kaldırma ekranda hep yukarı: tahta dönse de piyon ekranın üstüne doğru zıplar
      const rot = -this.boardLayer.rotation;
      const ox = Math.sin(rot) * lift;
      const oy = -Math.cos(rot) * lift;
      p.sprite.position.set(x + ox, y + oy);
      const w = this.L.u * PAWN * p.scale;
      p.sprite.width = w / squash;
      p.sprite.height = w * 1.25 * squash;
      // Ekranda aşağıda duran önde çizilir (tahta dönük olsa da)
      const theta = this.boardLayer.rotation;
      p.sprite.zIndex = p.anim ? 5000 : Math.round(x * Math.sin(theta) + y * Math.cos(theta));
      p.ring.visible = movable;
      if (movable) {
        p.ring.position.set(x, y);
        p.ring.alpha = 0.55 + 0.45 * Math.sin(this.time / 220);
      }
    });
    // Zar: yuvarlanırken rastgele yüzler + dönme + zıplama
    if (this.diceAnim) {
      const t = Math.min(1, (this.time - this.diceAnim.start) / ROLL_MS);
      const face = t < 0.85 ? 1 + Math.floor(Math.random() * 6) : this.diceAnim.value;
      if (Math.floor(this.time / 60) !== this.lastFaceTick) {
        this.lastFaceTick = Math.floor(this.time / 60);
        this.die.texture = this.tex.dice[face - 1];
      }
      this.die.rotation = (1 - ease(t)) * Math.PI * 4;
      const jump = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * this.L.die * 0.6;
      this.die.position.set(this.diceAnim.x, this.diceAnim.y - jump);
    }
    // Zar atma sırası bende: zar parlar ve hafifçe nabız atar
    const canRoll = this.cb.canRoll?.() && !this.busy;
    this.dieGlow.visible = canRoll;
    if (canRoll) {
      this.dieGlow.alpha = 0.5 + 0.5 * Math.sin(this.time / 200);
      const s = 1 + 0.06 * Math.sin(this.time / 200);
      this.die.setSize(this.L.die * 1.24 * s, this.L.die * 1.24 * s);
    } else if (!this.diceAnim) {
      this.die.setSize(this.L.die * 1.24, this.L.die * 1.24);
    }
  }

  // ── Dokunma ────────────────────────────────────────────────────────────
  down(e) {
    if (!this.model || this.busy) return;
    const pos = e.global;
    const dx = pos.x - this.die.x;
    const dy = pos.y - this.die.y;
    if (Math.abs(dx) < this.L.die * 0.9 && Math.abs(dy) < this.L.die * 0.9) {
      this.cb.onRoll?.();
      return;
    }
    const legal = this.model.legal || [];
    if (!legal.length) {
      if (this.cb.canRoll?.()) this.cb.onRoll?.();      // zar atma sırasında tahtaya dokunmak da zar atar
      return;
    }
    const local = this.boardLayer.toLocal(pos);
    let best = null;
    let bestDist = this.L.u * 0.9;
    for (const i of legal) {
      const p = this.pawns.get(`${this.model.me}:${i}`);
      if (!p) continue;
      const d = Math.hypot(p.x - local.x, p.y - local.y);
      if (d < bestDist) { best = i; bestDist = d; }
    }
    if (best !== null) this.cb.onPiece?.(best);
  }
}
