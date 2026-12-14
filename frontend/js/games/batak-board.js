// Batak masa motoru (PixiJS; okey/tavla/ludo ile aynı yöntem). Turkuaz masa, elimdeki kartlar (iki sıra yelpaze),
// rakiplerin kart arkaları, ortadaki el (atılan dört kart). Kartlar kayarak gider: dağıtımda ortadan ele,
// atılınca elden ya da rakibin yerinden ortaya, el bitince eli alanın tarafına toplanır.
// Kural yok: hangi kartın atılabileceğini sunucu söyler (`legal`); motor çizer ve dokunuşu bildirir.
import { RES, loadDeck, paintCardBack, paintCardFace, paintCardShadow, paintTable, rankOf, suitOf } from './batak-textures.js';
import { cardSounds } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

const PLAY_MS = 280;
const SHOW_TRICK_MS = 850;      // tamamlanan el ortada bu kadar görünür
const COLLECT_MS = 380;
const DEAL_MS = 420;
const SUIT_ORDER = [0, 1, 3, 2];  // elde renkler: maça, kupa, sinek, karo (siyah-kırmızı sırayla)
const ease = (t) => 1 - (1 - t) ** 3;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export const sortHand = (hand) => [...hand].sort((a, b) => SUIT_ORDER.indexOf(suitOf(a)) - SUIT_ORDER.indexOf(suitOf(b)) || rankOf(a) - rankOf(b));

// ── Ölçüler ────────────────────────────────────────────────────────────────
// Yukarıdan aşağı: üst satır → karşıdaki oyuncu (üst çerçevede) → masa → ben (alt çerçevede) → elim → sohbet çubuğu
export function batakLayout(W, H) {
  const top = 52;
  const bar = 58;
  const cw = Math.round(clamp(Math.min((W - 20) / 4.6, H * 0.105), 52, 100));
  const ch = Math.round(cw * 1.45);
  const rowB = H - bar - 12 - ch / 2;         // öndeki (alt) sıra
  const rowA = rowB - ch * 0.52;              // arkadaki (üst) sıra
  const handTop = rowA - ch / 2;
  const av = H < 720 ? 48 : 56;               // oyuncu fotoğrafı
  const rail = 24;                            // çerçeve kalınlığı; oyuncular bunun üstünde oturur
  // Seçilen kart ch*0.28 yukarı kalkar: benim fotoğrafım ondan da yukarıda durur, yoksa karta dokunuş bana gider
  const meY = handTop - ch * 0.28 - av / 2 - 8;
  const table = { x: 12 + rail, y: top + rail + 14, w: W - (12 + rail) * 2, rail };
  table.h = meY - rail / 2 - table.y;
  table.r = Math.min(table.w / 2, table.h / 2, 78);
  const mid = table.y + table.h * 0.46;
  // Kısa ekranda yandakiler biraz yukarı çıkar: ihale paneli (en fazla ~118 px) isimlerini kapatmasın
  const sideY = Math.min(mid, meY - av - 14 - 118 - 46);
  const cx = W / 2;
  const seats = [
    { x: cx, y: meY },
    { x: W - 37, y: sideY },
    { x: cx, y: top + av / 2 },
    { x: 37, y: sideY },
  ];
  const tw = Math.round(cw * 0.9);
  const th = Math.round(tw * 1.45);
  const trick = [
    { x: cx, y: mid + th * 0.36 + 8 },
    { x: cx + tw * 0.66, y: mid + 8 },
    { x: cx, y: mid - th * 0.36 + 8 },
    { x: cx - tw * 0.66, y: mid + 8 },
  ];
  // Rakiplerin kart arkaları: fotoğrafın arkasından masaya doğru açılan küçük yelpaze (0 = yukarı bakar)
  const bw = Math.round(av * 0.56);
  const backs = [
    null,
    { x: seats[1].x - av * 0.34, y: sideY, rot: -Math.PI / 2 },
    { x: cx, y: seats[2].y + av * 0.34, rot: Math.PI },
    { x: seats[3].x + av * 0.34, y: sideY, rot: Math.PI / 2 },
  ];
  return { W, H, top, bar, av, cw, ch, rowA, rowB, handTop, table, mid, tw, th, cx, seats, trick, backs, bw };
}

export async function createBatakBoard(callbacks) {
  // Kart resimleri masayla birlikte yüklenir; yavaş ağda en fazla 4 sn beklenir, sonra kodla çizilen kartlarla açılır
  const [PIXI] = await Promise.all([loadPixi(), Promise.race([Promise.all([loadDeck(), document.fonts?.load('40px "Lilita One"').catch(() => {})]), wait(4000)])]);
  const board = new BatakBoard(PIXI, callbacks);
  await board.init();
  return board;
}

class BatakBoard {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;
    this.handCards = new Map();      // kart → { sprite, shadow, x, y, anim }
    this.trickCards = [];            // ortadaki kart sprite'ları
    this.model = null;
    this.shown = null;
    this.queue = [];
    this.busy = false;
    this.time = 0;
    this.selected = null;
  }

  async init() {
    const { Application, Container, Sprite } = this.P;
    this.app = new Application();
    await this.app.init({ width: 360, height: 640, backgroundAlpha: 0, antialias: true, resolution: RES, autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('bt-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    stage.sortableChildren = true;
    this.felt = new Sprite();
    this.backsLayer = new Container();
    this.trickLayer = new Container();
    this.trickLayer.sortableChildren = true;
    this.handLayer = new Container();
    this.handLayer.sortableChildren = true;
    this.felt.zIndex = 0;
    this.backsLayer.zIndex = 1;
    this.trickLayer.zIndex = 2;
    this.handLayer.zIndex = 3;
    stage.addChild(this.felt, this.backsLayer, this.trickLayer, this.handLayer);
    stage.on('pointerdown', (e) => this.down(e));
    stage.on('globalpointermove', (e) => this.move(e));
    stage.on('pointerup', (e) => this.up(e));
    stage.on('pointerupoutside', (e) => this.up(e));
    stage.on('pointercancel', () => this.release());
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
    this.L = batakLayout(W, H);
    const L = this.L;
    this.app.renderer.resize(W, H);
    this.app.stage.hitArea = this.app.screen;
    const old = this.tex;
    const make = (c) => Texture.from(c);
    this.tex = {
      felt: make(paintTable(W, H, L.table)),
      faces: {},                                   // ihtiyaç oldukça çizilir
      back: make(paintCardBack(L.cw, L.ch)),
      shadow: make(paintCardShadow(L.cw, L.ch)),
    };
    if (old) {
      old.felt.destroy(true);
      old.back.destroy(true);
      old.shadow.destroy(true);
      Object.values(old.faces).forEach((t) => t.destroy(true));
    }
    this.felt.texture = this.tex.felt;
    this.felt.setSize(W, H);
    this.handCards.forEach((h, card) => {
      h.sprite.texture = this.face(card);
      h.shadow.texture = this.tex.shadow;
    });
    this.trickCards.forEach((t) => { t.sprite.texture = this.face(t.card); });
    if (this.model) {
      this.layoutHand();
      this.layoutTrick();
      this.drawBacks();
    }
    this.cb.onLayout?.(L);
  }

  face(card) {
    if (!this.tex.faces[card]) this.tex.faces[card] = this.P.Texture.from(paintCardFace(this.L.cw, this.L.ch, card));
    return this.tex.faces[card];
  }

  destroy() {
    this.observer?.disconnect();
    this.app.destroy(true, { children: true, texture: true });
  }

  // ── Durum ──────────────────────────────────────────────────────────────
  update(model) {
    const first = !this.model;
    this.model = model;
    if (first || !this.shown) {
      this.shown = this.snapshot(model.state);
      this.syncHand(model.state.hand || [], false);
      this.setTrick(model.state.trick);
      this.drawBacks();
      return;
    }
    this.queue.push(model.state);
    if (this.queue.length > 5) this.queue.splice(0, this.queue.length - 2);
    this.run();
    this.layoutHand();
  }

  snapshot(s) {
    return { hand_no: s.hand_no, trick: [...s.trick], lastTrick: JSON.stringify(s.last_trick), counts: s.hand_counts };
  }

  rel(seat) {
    return (seat - this.model.me + 4) % 4;
  }

  async run() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.queue.length) {
        const s = this.queue.shift();
        const fast = this.queue.length > 1;
        const lastJson = JSON.stringify(s.last_trick);
        if (s.last_trick && lastJson !== this.shown.lastTrick) {
          // Bir el tamamlandı: eksik kartlar ortaya gelir, kısa bekleme, eli alana toplanır
          for (const t of s.last_trick.cards) {
            if (!this.trickCards.some((x) => x.card === t.card)) await this.playIn(t.seat, t.card, fast);
          }
          // Eli alan kart öne çıkar, diğerleri hafif kararır: kimin aldığı bir bakışta görülür
          this.trickCards.forEach((t) => { t.won = t.seat === s.last_trick.winner; t.lost = !t.won; });
          await wait(fast ? 120 : SHOW_TRICK_MS);
          await this.collect(s.last_trick.winner, fast);
          this.shown.lastTrick = lastJson;
        }
        if (s.hand_no !== this.shown.hand_no) {
          this.shown.hand_no = s.hand_no;
          this.clearTrick();
          await this.deal(s.hand || [], fast);
        }
        for (const t of s.trick) {
          if (!this.trickCards.some((x) => x.card === t.card)) await this.playIn(t.seat, t.card, fast);
        }
        this.shown.counts = s.hand_counts;
        this.syncHand(s.hand || [], false);
        this.drawBacks();
        this.cb.onSettled?.(s);
      }
    } finally {
      this.busy = false;
    }
  }

  // ── El kartları ────────────────────────────────────────────────────────
  makeHandCard(card) {
    const { Sprite } = this.P;
    const shadow = new Sprite(this.tex.shadow);
    shadow.anchor.set(0.5);
    const sprite = new Sprite(this.face(card));
    sprite.anchor.set(0.5);
    sprite.setSize(this.L.cw, this.L.ch);
    shadow.setSize(this.L.cw * 1.3, this.L.ch * 1.21);
    this.handLayer.addChild(shadow, sprite);
    const h = { card, sprite, shadow, x: this.L.cx, y: this.L.mid, anim: null, lift: 0 };
    this.handCards.set(card, h);
    return h;
  }

  syncHand(hand, animate) {
    const keep = new Set(hand);
    for (const [card, h] of this.handCards) {
      if (!keep.has(card)) {
        h.sprite.destroy();
        h.shadow.destroy();
        this.handCards.delete(card);
      }
    }
    hand.forEach((card) => { if (!this.handCards.has(card)) this.makeHandCard(card); });
    if (this.selected !== null && !keep.has(this.selected)) this.selected = null;
    this.layoutHand(animate);
  }

  // İki sıra: arkada (üstte) küçük yarı, önde (altta) büyük yarı
  handSpots(hand) {
    const L = this.L;
    const order = sortHand(hand);
    const back = Math.floor(order.length / 2);
    const rows = [order.slice(0, back), order.slice(back)];
    const out = new Map();
    rows.forEach((row, r) => {
      const k = row.length;
      const avail = L.W - 20 - L.cw * 1.12;       // yatık uç kartların köşesi de ekranda kalsın
      const step = k > 1 ? Math.min(L.cw * 0.8, avail / (k - 1)) : 0;
      const start = L.W / 2 - (step * (k - 1)) / 2;
      // Hafif yay: ortadaki kart en yukarıda, kenarlara doğru biraz aşağı iner ve dışa yatar (elde tutulan kart gibi)
      row.forEach((card, i) => {
        const u = k > 1 ? (i - (k - 1) / 2) / ((k - 1) / 2) : 0;   // -1 (sol uç) .. 1 (sağ uç)
        out.set(card, { x: start + step * i, y: (r ? L.rowB : L.rowA) + u * u * L.ch * 0.06, rot: u * 0.07, z: r * 100 + i });
      });
    });
    return out;
  }

  layoutHand(animate = true) {
    const hand = [...this.handCards.keys()];
    const spots = this.handSpots(hand);
    spots.forEach((spot, card) => {
      const h = this.handCards.get(card);
      if (!h) return;
      h.z = spot.z;
      h.rot = spot.rot;
      if (h.held) return;                        // parmakta ya da masaya bırakıldı, sunucunun cevabı bekleniyor
      if (animate && (Math.abs(h.x - spot.x) > 1 || Math.abs(h.y - spot.y) > 1)) {
        h.anim = { from: [h.x, h.y], to: [spot.x, spot.y], start: this.time, ms: 220 };
      } else if (!h.anim) {
        h.x = spot.x;
        h.y = spot.y;
      }
      h.target = [spot.x, spot.y];
    });
  }

  async deal(hand, fast) {
    if (!fast) cardSounds.shuffle();
    this.handCards.forEach((h) => { h.sprite.destroy(); h.shadow.destroy(); });
    this.handCards.clear();
    this.selected = null;
    const spots = this.handSpots(hand);
    const order = sortHand(hand);
    order.forEach((card, i) => {
      const h = this.makeHandCard(card);
      const spot = spots.get(card);
      h.z = spot.z;
      h.rot = spot.rot;
      h.target = [spot.x, spot.y];
      h.x = this.L.cx;
      h.y = this.L.mid;
      h.anim = { from: [this.L.cx, this.L.mid], to: [spot.x, spot.y], start: this.time + (fast ? 0 : 250 + i * 45), ms: fast ? 60 : DEAL_MS };
      if (!fast && i % 3 === 0) cardSounds.deal(0.25 + i * 0.045);
    });
    await wait(fast ? 80 : 250 + order.length * 45 + DEAL_MS);
  }

  // ── Ortadaki el ────────────────────────────────────────────────────────
  setTrick(trick) {
    this.clearTrick();
    trick.forEach((t) => this.addTrickSprite(t.seat, t.card, null));
  }

  clearTrick() {
    this.trickCards.forEach((t) => { t.sprite.destroy(); t.shadow.destroy(); });
    this.trickCards = [];
  }

  addTrickSprite(seat, card, from) {
    const { Sprite } = this.P;
    const rel = this.rel(seat);
    const spot = this.L.trick[rel];
    const shadow = new Sprite(this.tex.shadow);
    shadow.anchor.set(0.5);
    const sprite = new Sprite(this.face(card));
    sprite.anchor.set(0.5);
    const tilt = ((card * 37) % 11 - 5) * 0.012;     // her kart biraz farklı açıyla (elle atılmış gibi)
    const t = { seat, card, rel, sprite, shadow, x: spot.x, y: spot.y, tilt, scale: 0.92, z: this.trickCards.length };
    if (from) t.anim = { from: [from.x, from.y], to: [spot.x, spot.y], start: this.time, ms: PLAY_MS, fromScale: from.scale ?? 1 };
    sprite.zIndex = 10 + t.z * 2 + 1;
    shadow.zIndex = 10 + t.z * 2;
    this.trickLayer.addChild(shadow, sprite);
    this.trickCards.push(t);
    return t;
  }

  async playIn(seat, card, fast) {
    const rel = this.rel(seat);
    let from;
    const own = this.handCards.get(card);
    if (rel === 0 && own) {
      from = { x: own.x, y: own.y - own.lift, scale: 1 };
      own.sprite.destroy();
      own.shadow.destroy();
      this.handCards.delete(card);
      this.layoutHand();
    } else {
      const seatSpot = this.L.backs[rel] || this.L.seats[rel];
      from = { x: seatSpot.x, y: seatSpot.y, scale: 0.4 };
    }
    this.addTrickSprite(seat, card, fast ? null : from);
    if (!fast) cardSounds.card();
    await wait(fast ? 30 : PLAY_MS);
  }

  async collect(winner, fast) {
    const rel = this.rel(winner);
    const target = this.L.seats[rel];
    const to = rel === 0 ? { x: this.L.cx, y: this.L.rowA } : target;
    if (!fast) cardSounds.collect();
    this.trickCards.forEach((t) => {
      t.anim = { from: [t.x, t.y], to: [to.x, to.y], start: this.time, ms: fast ? 60 : COLLECT_MS, toScale: 0.35, fade: true };
    });
    await wait(fast ? 70 : COLLECT_MS + 30);
    this.clearTrick();
  }

  layoutTrick() {
    this.trickCards.forEach((t) => {
      const spot = this.L.trick[t.rel];
      t.x = spot.x;
      t.y = spot.y;
    });
  }

  // ── Rakiplerin kart arkaları ──────────────────────────────────────────
  drawBacks() {
    const { Sprite } = this.P;
    this.backsLayer.removeChildren().forEach((c) => c.destroy());
    const counts = this.shown?.counts || this.model.state.hand_counts;
    for (let rel = 1; rel < 4; rel++) {
      const seat = (this.model.me + rel) % 4;
      const n = Math.min(counts[seat] || 0, 7);   // 13 kartın hepsi değil: yelpaze dolu görünsün yeter
      const spot = this.L.backs[rel];
      const bw = this.L.bw;
      const spread = 0.17;
      for (let i = 0; i < n; i++) {
        const s = new Sprite(this.tex.back);
        s.anchor.set(0.5, 0.92);                  // kartın alt ucu etrafında döner: yelpaze
        s.setSize(bw, bw * 1.45);
        s.position.set(spot.x, spot.y);
        s.rotation = spot.rot + (i - (n - 1) / 2) * spread;
        this.backsLayer.addChild(s);
      }
    }
  }

  // ── Her kare ───────────────────────────────────────────────────────────
  tick(dt) {
    this.time += dt;
    if (!this.model) return;
    const legal = new Set(this.cb.legal?.() || []);
    const choosing = legal.size > 0 && !this.busy;
    this.handCards.forEach((h, card) => {
      let { x, y } = h;
      if (h.anim) {
        const t = clamp((this.time - h.anim.start) / h.anim.ms, 0, 1);
        const e = ease(t);
        x = h.anim.from[0] + (h.anim.to[0] - h.anim.from[0]) * e;
        y = h.anim.from[1] + (h.anim.to[1] - h.anim.from[1]) * e;
        if (t >= 1) {
          [h.x, h.y] = h.anim.to;
          h.anim = null;
        }
      }
      const ok = !choosing || legal.has(card);
      const wantLift = h.held ? 0 : choosing && ok ? (this.selected === card ? this.L.ch * 0.28 : this.L.ch * 0.08) : 0;
      h.lift += (wantLift - h.lift) * Math.min(1, dt / 70);
      h.sprite.position.set(x, y - h.lift);
      h.shadow.position.set(x + 2, y - h.lift + 4);
      h.sprite.rotation = h.held ? 0 : h.rot || 0;
      h.shadow.rotation = h.sprite.rotation;
      h.sprite.tint = ok ? 0xffffff : 0x7f99a8;
      h.sprite.zIndex = (h.z ?? 0) * 2 + 1 + (h.held || this.selected === card ? 500 : 0);
      h.shadow.zIndex = (h.z ?? 0) * 2 + (h.held || this.selected === card ? 500 : 0);
    });
    this.trickCards.forEach((t) => {
      let { x, y } = t;
      let scale = t.scale;
      let alpha = 1;
      if (t.anim) {
        const k = clamp((this.time - t.anim.start) / t.anim.ms, 0, 1);
        const e = ease(k);
        x = t.anim.from[0] + (t.anim.to[0] - t.anim.from[0]) * e;
        y = t.anim.from[1] + (t.anim.to[1] - t.anim.from[1]) * e;
        if (t.anim.fromScale !== undefined) scale = t.anim.fromScale + (t.scale - t.anim.fromScale) * e;
        if (t.anim.toScale !== undefined) scale = t.scale + (t.anim.toScale - t.scale) * e;
        if (t.anim.fade) alpha = 1 - k * 0.8;
        if (k >= 1 && !t.anim.fade) t.anim = null;
      }
      t.pop = (t.pop || 0) + ((t.won ? 1 : 0) - (t.pop || 0)) * Math.min(1, dt / 90);
      scale *= 1 + t.pop * 0.1;
      t.sprite.tint = t.lost ? 0x9fb4bf : 0xffffff;
      if (t.won) { t.sprite.zIndex = 99; t.shadow.zIndex = 98; }
      t.sprite.position.set(x, y);
      t.sprite.setSize(this.L.cw * scale, this.L.ch * scale);
      t.sprite.rotation = t.tilt;
      t.sprite.alpha = alpha;
      t.shadow.position.set(x + 2, y + 4);
      t.shadow.setSize(this.L.cw * 1.3 * scale, this.L.ch * 1.21 * scale);
      t.shadow.rotation = t.tilt;
      t.shadow.alpha = alpha * 0.8;
    });
  }

  // ── Dokunma ────────────────────────────────────────────────────────────
  hitCard(p) {
    let best = null;
    this.handCards.forEach((h, card) => {
      const hw = this.L.cw / 2;
      const hh = this.L.ch / 2;
      const y = h.y - h.lift;
      if (p.x >= h.x - hw && p.x <= h.x + hw && p.y >= y - hh && p.y <= y + hh) {
        if (!best || h.sprite.zIndex > best.sprite.zIndex) best = h;
      }
    });
    return best;
  }

  // Dokun: kart kalkar, ikinci dokunuş atar. Sürükle: masaya doğru bırakınca atılır, ele bırakınca geri döner.
  down(e) {
    if (!this.model || this.drag) return;
    const p = e.global;
    const hit = this.hitCard(p);
    if (!hit) {
      // Seçili kart varken ortaya dokunmak da atar
      const L = this.L;
      if (this.selected !== null && Math.abs(p.y - L.mid) < L.th && Math.abs(p.x - L.cx) < L.tw * 1.4) this.throwCard(this.selected);
      else this.selected = null;
      return;
    }
    const legal = new Set(this.cb.legal?.() || []);
    if (!legal.has(hit.card) || this.busy) {
      this.cb.onBlocked?.(hit.card);
      return;
    }
    this.drag = { h: hit, id: e.pointerId, x: p.x, y: p.y, dx: p.x - hit.x, dy: p.y - (hit.y - hit.lift), moved: false };
  }

  move(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    if (this.handCards.get(d.h.card) !== d.h) { this.drag = null; return; }   // el bu arada değişti
    const p = e.global;
    if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) < 9) return;
    d.moved = true;
    d.h.held = true;
    d.h.lift = 0;
    d.h.anim = null;
    d.h.x = p.x - d.dx;
    d.h.y = p.y - d.dy;
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (this.handCards.get(d.h.card) !== d.h) return;
    const { card } = d.h;
    if (d.moved) {
      const legal = new Set(this.cb.legal?.() || []);      // sürüklerken sıra / süre değişmiş olabilir
      if (d.h.y < this.L.handTop && legal.has(card)) this.throwCard(card);
      else this.release();
    } else if (this.selected === card) {
      this.throwCard(card);
    } else {
      this.selected = card;
      cardSounds.deal();
    }
  }

  throwCard(card) {
    this.selected = null;
    this.cb.onCard?.(card);
  }

  // Parmaktaki / bekleyen kart ele döner (sunucu kabul etmediyse de çağrılır)
  release() {
    this.drag = null;
    this.handCards.forEach((h) => { h.held = false; });
    if (this.model) this.layoutHand();
  }
}
