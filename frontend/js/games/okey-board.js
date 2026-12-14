// 101 Okey masa motoru (PixiJS = WebGL ile çizen 2D oyun motoru; tavla tahtasıyla aynı yöntem).
// Masa, ıstaka, deste, gösterge, atılan taş yığınları ve yerdeki perler <canvas> üzerinde çizilir; taşlar
// "sprite"tır ve yerleri değişince KAYARAK gider (desteden ıstakaya uçar, ıstakadan yığına düşer...).
// Oyuncu kartları ve tuşlar HTML'dir (okey.js); yerlerini bu dosyadaki ölçülerden (`okeyLayout`) alırlar.
//
// Kural yok: neyin yapılabileceğini görünüm (okey.js) söyler (`flags`), sunucu ayrıca denetler.
// Motor yalnızca (1) çizer, (2) parmağı dinler, (3) isteği geri çağırmalarla (callbacks) dışarı verir.
import { COLS, ROWS, isJoker, faceOf } from './okey-rules.js';
import { RES, paintIslek, paintRack, paintShadow, paintStar, paintTable, paintTileBack, paintTileFace } from './okey-textures.js';
import { playChecker } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

const DRAG_PX = 6;              // bu kadar kaymadan sürükleme sayılmaz (dokunma olabilir)
const HOLD_MS = 380;            // ters taşı çevirmek için basılı tutma süresi
const PILE_SCALE = 0.86;
const ease = (t) => 1 - (1 - t) ** 3;
const CELLS = 16;                 // seri panosunda yarı başına sütun: 13 sayı + 4'lü takımın taşması
const LANES = 3;                  // çift panosundaki şerit sayısı
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ── Ölçüler (HTML katmanı da bunları kullanır) ────────────────────────────
// Düzen gerçek 101 salonlarındaki gibi:
//   üstte ince şerit (menü, ortada karşıdaki oyuncu); iki kenarda dikey oyuncu şeritleri;
//   onların yanında atılan taş yuvaları (her oyuncunun attığı kendi sağında);
//   ortada büyük SERİ panosu (seriler/takımlar alt alta) + bilgi sütunu (gösterge, deste) + dar ÇİFT panosu;
//   altta tam genişlikte iki katlı ıstaka; köşelerde dikey Seri Diz / Çift Diz tuşları.
export function okeyLayout(W, H) {
  const tb = Math.round(clamp(H * 0.11, 32, 56));             // üst şerit
  const strip = Math.round(clamp(W * 0.036, 26, 46));         // kenardaki dikey oyuncu şeritleri
  const btnW = Math.round(clamp(W * 0.068, 48, 100));         // Seri / Çift diz tuşları (alt köşeler, dikey)
  const btnH = Math.round(clamp(H * 0.27, 76, 190));
  const fitW = (W - 2 * btnW - 20) / (COLS + (COLS - 1) * 0.04 + 0.5);
  const tw = clamp(Math.min(fitW, (H * 0.122) / 1.3), 18, 70);
  const th = tw * 1.3;
  const gap = tw * 0.04;
  const pad = tw * 0.25;
  const rackW = COLS * tw + (COLS - 1) * gap + pad * 2;
  const rowTop = [tw * 0.2, tw * 0.2 + th + tw * 0.22];
  const rackH = rowTop[1] + th + tw * 0.24;
  const rack = { x: (W - rackW) / 2, y: H - rackH - 2, w: rackW, h: rackH };
  const shelves = rowTop.map((y) => y + th - tw * 0.04);
  const bar = Math.round(clamp(H * 0.08, 26, 42));           // ıstakanın üstündeki şerit (ben, Aç tuşu)
  const top = tb + 4;
  const bottom = rack.y - bar;
  const boardH = Math.max(60, bottom - top);
  const pileW = tw * PILE_SCALE;
  const pileX = strip + 10 + pileW / 2;                       // sol yuvaların merkezi
  const x0 = pileX + pileW / 2 + 14;
  const A = W - 2 * x0;
  const infoW = Math.round(clamp(A * 0.1, 58, 124));
  const ciftW = Math.round(clamp(A * 0.17, 84, 230));
  const between = 8;
  const seri = { x: x0, y: top, w: A - infoW - ciftW - between * 2, h: boardH };
  const info = { x: seri.x + seri.w + between, y: top, w: infoW, h: boardH };
  const cift = { x: info.x + infoW + between, y: top, w: ciftW, h: boardH };
  // SERİ panosu iki yarı: önce soldaki dolar, sonra sağdaki. Her yarı 16 sütun (13 sayı + 4'lü takımın taşması);
  // ızgaranın bir hücresi yerdeki bir taşın boyudur, böylece taşlar çizgilerin tam içine oturur.
  const half = (seri.w - 12) / 2;
  const cell = Math.min((half - 8) / CELLS, tw * 0.86);
  const rowH = th * (cell / tw) + 2;
  const seriGrid = { x0: seri.x + 6, y0: seri.y + 6, half, cell, rowH, rows: Math.max(1, Math.floor((seri.h - 12) / rowH)) };
  const pileTop = top + th * PILE_SCALE * 0.5 + 2;
  const pileBottom = bottom - th * PILE_SCALE * 0.5 - 2;
  const midY = (top + bottom) / 2;
  return {
    W, H, tb, strip, btnW, btnH, bar, tw, th, gap, pad, rack, rowTop, shelves, seri, seriGrid, info, cift,
    board: { x: x0, y: top, w: A, h: boardH },
    seats: {                                                    // oyuncu kartlarının merkezi (göreli koltuk)
      0: { x: W / 2, y: rack.y - bar / 2 },
      1: { x: W - strip / 2, y: midY },
      2: { x: W / 2, y: tb / 2 },
      3: { x: strip / 2, y: midY },
    },
    piles: {                                                    // atılan taş yuvaları (her oyuncunun sağında)
      0: { x: W - pileX, y: pileBottom },                      // benimki: sağ alt (buraya atarım)
      1: { x: W - pileX, y: pileTop },                         // sağdakinin: sağ üst
      2: { x: pileX, y: pileTop },                             // karşıdakinin: sol üst
      3: { x: pileX, y: pileBottom },                          // soldakinin: sol alt (buradan alırım)
    },
    indicator: { x: info.x + info.w / 2, y: top + boardH * 0.55 },
    deck: { x: info.x + info.w / 2, y: top + boardH * 0.83 },
  };
}

// Yerdeki perlerin yeri. Seriler ve takımlar SERİ panosunda: her per kendi satırında (alt alta) ve taşlar
// SAYI SÜTUNLARINA hizalı (7-8-9'un 7'si, 5-6-7-8'in 7'sinin tam altında durur; gerçek salonlardaki
// merdiven görüntüsü). Pano dolunca ikinci, üçüncü sütuna geçilir ve taşlar küçülür.
// Çiftler dar ÇİFT panosunda: üç şerit, her şeritte çiftler alt alta.

export function meldPlacement(L, melds) {
  const out = [];
  const pad = 6;
  const runs = melds.filter((m) => m.kind !== 'pair');
  const S = L.seri;
  const pairs = melds.filter((m) => m.kind === 'pair');
  // Önce sol yarı yukarıdan aşağı dolar, sonra sağ yarı. Sığmazsa satırlar sıklaşır, taşlar küçülür.
  {
    const G = L.seriGrid;
    let { cell, rowH, rows } = G;
    if (runs.length > rows * 2) {
      rows = Math.ceil(runs.length / 2);
      rowH = (S.h - pad * 2) / rows;
      cell = Math.min(cell, ((rowH - 2) / L.th) * L.tw);
    }
    const scale = cell / L.tw;
    runs.forEach((meld, i) => {
      const c = Math.floor(i / rows);
      const r = i % rows;
      const first = meld.kind === 'run' ? meld.start : meld.number;
      const startCol = clamp((first || 1) - 1, 0, CELLS - meld.tiles.length);
      out.push({ meld, x: G.x0 + c * G.half + startCol * cell, y: G.y0 + r * rowH,
        w: meld.tiles.length * cell, h: L.th * scale, tw: cell, scale });
    });
  }
  const C = L.cift;
  const laneW = (C.w - pad * 2) / LANES;
  let scale = Math.min((laneW - 6) / 2 / L.tw, 0.7);
  let rowH = L.th * scale + 3;
  let perLane = Math.max(1, Math.floor((C.h - pad * 2) / rowH));
  if (pairs.length > perLane * LANES) {
    perLane = Math.ceil(pairs.length / LANES);
    rowH = (C.h - pad * 2) / perLane;
    scale = Math.min(scale, (rowH - 2) / L.th);
  }
  const cell = L.tw * scale;
  pairs.forEach((meld, i) => {
    const lane = Math.floor(i / perLane);
    const r = i % perLane;
    out.push({ meld, x: C.x + pad + lane * laneW + (laneW - 2 * cell) / 2, y: C.y + pad + r * rowH,
      w: 2 * cell, h: L.th * scale, tw: cell, scale });
  });
  return out;
}

export function slotCenter(L, slot) {
  const row = Math.floor(slot / COLS);
  const col = slot % COLS;
  return {
    x: L.rack.x + L.pad + col * (L.tw + L.gap) + L.tw / 2,
    y: L.rack.y + L.rowTop[row] + L.th / 2,
  };
}

export async function createOkeyBoard(callbacks) {
  const PIXI = await loadPixi();
  const board = new OkeyBoard(PIXI, callbacks);
  await board.init();
  return board;
}

class OkeyBoard {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;
    this.nodes = new Map();        // taş numarası → çizim düğümü
    this.temps = [];               // geçici (uçup kaybolan) taşlar
    this.model = null;
    this.prev = null;
    this.press = null;
    this.drag = null;
    this.time = 0;
    this.rotated = false;
    this.meldRects = [];
    this.labels = [];
    this.hiddenId = null;
  }

  async init() {
    const { Application, Container, Graphics, Sprite, Text } = this.P;
    this.app = new Application();
    // Çözünürlük en fazla 2x: 3x ekranda tam ekran WebGL kare atlatıyordu (taş kayarken takılma), fark gözle seçilmiyor
    await this.app.init({ width: 640, height: 360, backgroundAlpha: 0, antialias: true, preference: 'webgl', resolution: Math.min(RES, 2), autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('ok-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    stage.sortableChildren = true;
    this.tableSprite = new Sprite();
    this.rackSprite = new Sprite();
    this.deckLayer = new Container();
    this.marks = new Graphics();          // grup çizgileri (durum değişince çizilir)
    this.glow = new Graphics();           // nabız gibi atan parlamalar (her karede)
    this.tiles = new Container();
    this.tiles.sortableChildren = true;
    this.top = new Graphics();            // sürüklerken hedef vurgusu
    this.textLayer = new Container();
    this.tableSprite.zIndex = 0;
    this.deckLayer.zIndex = 1;
    this.rackSprite.zIndex = 2;
    this.marks.zIndex = 3;
    this.glow.zIndex = 3;
    this.tiles.zIndex = 4;
    this.textLayer.zIndex = 5;
    this.top.zIndex = 6;
    stage.addChild(this.tableSprite, this.deckLayer, this.rackSprite, this.marks, this.glow, this.tiles, this.textLayer, this.top);
    this.deckCount = new Text({ text: '', style: { fontFamily: 'Arial', fontWeight: '900', fontSize: 14, fill: 0xffffff,
      stroke: { color: 0x000000, width: 3 } } });
    this.deckCount.anchor.set(0.5);
    this.deckCount.resolution = RES;
    this.textLayer.addChild(this.deckCount);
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
    this.resize(640, 360);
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
      if (this.model) this.update(this.model, true);
    }
  }

  resize(W, H) {
    const { Texture, Sprite } = this.P;
    this.L = okeyLayout(W, H);
    const L = this.L;
    this.app.renderer.resize(W, H);
    this.app.stage.hitArea = this.app.screen;
    const old = this.tex;
    const make = (c) => Texture.from(c);
    const faces = {};
    for (let c = 0; c < 4; c++) for (let n = 1; n <= 13; n++) faces[`${c}-${n}`] = make(paintTileFace(L.tw, L.th, { color: c, number: n }));
    faces.fake = make(paintTileFace(L.tw, L.th, { fake: true }));
    this.tex = {
      faces, back: make(paintTileBack(L.tw, L.th)), shadow: make(paintShadow(L.tw, L.th)), star: make(paintStar(L.tw * 0.36)), islek: make(paintIslek(Math.round(L.tw * 0.4))),
      table: make(paintTable(W, H, L)), rack: make(paintRack(L.rack.w, L.rack.h, L.shelves)),
    };
    this.tableSprite.texture = this.tex.table;
    this.tableSprite.setSize(W, H);
    this.rackSprite.texture = this.tex.rack;
    this.rackSprite.position.set(L.rack.x, L.rack.y);
    this.rackSprite.setSize(L.rack.w, L.rack.h);
    // Deste: üst üste duran ters taşlar
    this.deckLayer.removeChildren().forEach((c) => c.destroy());
    for (let i = 0; i < 4; i++) {
      const back = new Sprite(this.tex.back);
      back.anchor.set(0.5);
      back.setSize(L.tw * PILE_SCALE, L.th * PILE_SCALE);
      back.position.set(L.deck.x - i * 1.2, L.deck.y - i * 2.2);
      this.deckLayer.addChild(back);
    }
    this.deckCount.style.fontSize = Math.max(11, L.tw * 0.34);
    this.deckCount.position.set(L.deck.x - 4, L.deck.y + L.th * 0.5 + 4);
    for (const node of this.nodes.values()) this.dress(node);
    if (old) Object.values({ ...old, ...old.faces }).forEach((t) => t?.destroy?.(true));
    this.cb.onLayout?.(L);
  }

  // ── Taş düğümü ────────────────────────────────────────────────────────
  makeNode(id) {
    const { Container, Sprite } = this.P;
    const node = new Container();
    const shadow = new Sprite(this.tex.shadow);
    const face = new Sprite();
    const star = new Sprite(this.tex.star);
    shadow.anchor.set(0.5);
    face.anchor.set(0.5);
    star.anchor.set(0.5);
    // İşlek işareti: taşın alt yuvarlağının üstüne biner (yalnızca ıstakadaki işlenebilir taşlarda görünür)
    const islek = new Sprite(this.tex.islek);
    islek.anchor.set(0.5);
    islek.visible = false;
    node.addChild(shadow, face, star, islek);
    this.tiles.addChild(node);
    const item = { id, node, shadow, face, star, islek, x: 0, y: 0, s: 1, faceUp: true, tween: null, flip: null, lift: 0 };
    this.dress(item);
    return item;
  }

  textureOf(item, up) {
    if (!up) return this.tex.back;
    const okey = this.model?.match.state.okey || [0, 0];
    // Okey taşı kullanıcı isteğiyle hep ters durur: arka yüzünden tanınır, önünü açmaya gerek yok
    if (item.id >= 0 && item.id < 104 && isJoker(item.id, okey)) return this.tex.back;
    if (item.id >= 104) return this.tex.faces.fake;
    const [c, n] = faceOf(item.id, okey);
    return this.tex.faces[`${c}-${n}`];
  }

  dress(item) {
    const L = this.L;
    item.face.texture = this.textureOf(item, item.faceUp);
    item.face.setSize(L.tw, L.th);
    item.shadow.texture = this.tex.shadow;
    item.shadow.setSize(L.tw * 1.7, L.th * 1.5);
    item.shadow.position.set(L.tw * 0.04, L.th * 0.06);
    item.islek.texture = this.tex.islek;
    item.islek.setSize(L.tw * 0.4, L.tw * 0.4);
    // Taş yüzündeki gri yuvarlağın yeri: yüz yüksekliğinin %76'sı (bkz. paintTileFace)
    item.islek.position.set(0, -L.th / 2 + L.th * 0.93 * 0.76);
    item.star.texture = this.tex.star;
    item.star.setSize(L.tw * 0.36, L.tw * 0.36);
    item.star.position.set(L.tw * 0.3, -L.th * 0.36);
    const okey = this.model?.match.state.okey;
    item.star.visible = false;
  }

  place(item, x, y, s, { animate = true, delay = 0, dur = 240 } = {}) {
    if (!animate) {
      item.tween = null;
      item.x = x; item.y = y; item.s = s;
      item.node.position.set(x, y);
      item.node.scale.set(s);
      return;
    }
    if (item.tween && item.tween.tx === x && item.tween.ty === y && item.tween.ts === s) return;
    if (!item.tween && Math.abs(item.node.x - x) < 0.5 && Math.abs(item.node.y - y) < 0.5 && Math.abs(item.node.scale.x - s) < 0.01) return;
    // Elden bırakılan taş: kısa ve kavissiz (parmaktan yuvaya kayar); diğerleri (desteden gelen vb.) kavisli uçar
    const settle = item.settle;
    item.settle = false;
    item.tween = { fx: item.node.x, fy: item.node.y, fs: item.node.scale.y, tx: x, ty: y, ts: s, t: -delay,
      dur: settle ? 170 : dur, arc: !settle };
  }

  setFace(item, up, animate) {
    if (item.faceUp === up && !item.flip) return;
    if (!animate) {
      item.faceUp = up;
      item.flip = null;
      this.dress(item);
      return;
    }
    item.flip = { t: 0, dur: 300, to: up };
  }

  // ── Durum ─────────────────────────────────────────────────────────────
  // model: { match, rack, faceDown:Set, selected, assist, groups, flags:{canDraw,canTake,canDiscard}, attachable(id) }
  update(model, relayout = false) {
    const prev = this.model;
    this.model = model;
    const L = this.L;
    const s = model.match.state;
    const me = model.match.me;
    const first = !prev || prev.match.match_id !== model.match.match_id;
    if (first) {
      for (const item of this.nodes.values()) item.node.destroy({ children: true });
      this.nodes.clear();
    }
    const last = s.last;
    const newLast = !first && last && JSON.stringify(last) !== JSON.stringify(prev?.match.state.last);
    const seatPos = (seat) => L.seats[(seat - me + 4) % 4];
    const want = new Map();       // id → { x, y, s, up, z }

    // Istaka
    model.rack.forEach((id, slot) => {
      if (id === null) return;
      const p = slotCenter(L, slot);
      const lift = model.selected === id ? -L.th * 0.2 : 0;
      want.set(id, { x: p.x, y: p.y + lift, s: 1, up: !model.faceDown.has(id), z: 10 + slot, where: 'rack' });
    });
    // Yığınlar: son üç taş hafif kaymış, en üstteki tam görünür
    s.discards.forEach((pile, seat) => {
      const pos = L.piles[(seat - me + 4) % 4];
      (pile.recent || []).slice(-3).forEach((id, i, arr) => {
        const depth = arr.length - 1 - i;
        want.set(id, { x: pos.x - depth * 2, y: pos.y - depth * 3, s: PILE_SCALE, up: true, z: 5 + i, where: 'pile' });
      });
    });
    // Gösterge
    want.set(s.indicator, { x: L.indicator.x, y: L.indicator.y, s: PILE_SCALE, up: true, z: 2, where: 'indicator', rot: -0.14 });
    // Yerdeki perler: seriler SERİ panosunda alt alta, çiftler ÇİFT panosunda
    this.meldRects = [];
    for (const r of meldPlacement(L, s.melds)) {
      this.meldRects.push({ id: r.meld.id, x: r.x, y: r.y, w: r.w, h: r.h, owner: r.meld.owner });
      r.meld.tiles.forEach((id, i) => {
        want.set(id, { x: r.x + (i + 0.5) * r.tw, y: r.y + r.h / 2, s: r.scale, up: true, z: 3, where: 'meld' });
      });
    }
    // Kaybolanlar: biri yığından aldıysa onun koltuğuna uçar, yoksa söner
    for (const [id, item] of this.nodes) {
      if (want.has(id) || this.isDragged(item)) continue;
      this.nodes.delete(id);
      const takenBy = newLast && last.action === 'take' && last.tile === id ? last.seat : null;
      const to = takenBy !== null && takenBy !== me ? seatPos(takenBy) : { x: item.node.x, y: item.node.y };
      this.temps.push({ item, t: 0, dur: 420, from: { x: item.node.x, y: item.node.y, s: item.node.scale.x }, to, fade: true });
    }
    // Yeni gelenler nereden gelsin?
    for (const [id, w] of want) {
      let item = this.nodes.get(id);
      if (!item) {
        item = this.makeNode(id);
        this.nodes.set(id, item);
        let origin = null;
        if (!first && newLast) {
          if (w.where === 'rack' && last.seat === me && last.action === 'draw') origin = { x: L.deck.x, y: L.deck.y, s: PILE_SCALE };
          else if (last.seat !== me && (w.where === 'pile' || w.where === 'meld')) origin = { ...seatPos(last.seat), s: 0.5 };
        }
        item.faceUp = origin && w.where === 'rack' ? false : w.up;
        this.dress(item);
        if (origin) {
          this.place(item, origin.x, origin.y, origin.s, { animate: false });
          this.place(item, w.x, w.y, w.s, { dur: 420 });
          if (w.where === 'rack') playChecker(0.38);
        } else {
          this.place(item, w.x, w.y, w.s, { animate: false });
          if (!first) item.node.alpha = 0;
        }
      } else if (!this.isDragged(item)) {
        this.place(item, w.x, w.y, w.s, { animate: !relayout });
        if (relayout) this.dress(item);
      }
      if (item.faceUp !== w.up && !(item.flip && item.flip.to === w.up)) this.setFace(item, w.up, !relayout);
      item.node.rotation = w.rot || 0;
      item.node.visible = id !== this.hiddenId;
      // Sürüklenen taş hep en üstte kalır (botun hamlesiyle gelen yeniden çizim onu alta itmesin)
      item.node.zIndex = this.isDragged(item) ? 1000 : w.z;
      item.shadow.visible = w.where !== 'meld';
      item.star.visible = false;
      // İşlek: ıstakadaki, yüzü açık, okey olmayan ve yerdeki bir pere işlenebilen taş
      item.islek.visible = w.where === 'rack' && item.faceUp && Boolean(model.islek?.has(id));
    }
    // Rakip desteden çekti: ters bir taş desteden onun koltuğuna uçar
    if (newLast && last.action === 'draw' && last.seat !== me) {
      const item = this.makeNode(-1);
      item.faceUp = false;
      this.dress(item);
      this.place(item, L.deck.x, L.deck.y, PILE_SCALE, { animate: false });
      const to = seatPos(last.seat);
      this.temps.push({ item, t: 0, dur: 480, from: { x: L.deck.x, y: L.deck.y, s: PILE_SCALE }, to: { ...to }, fade: true });
    }
    this.deckLayer.visible = s.deck_count > 0;
    this.deckLayer.children.forEach((c, i) => { c.visible = i < Math.min(4, s.deck_count); });
    this.deckCount.text = s.deck_count ? String(s.deck_count) : '';
    this.drawMarks();
  }

  // Grup çizgileri (yardımlı), deste / yığın parlamaları, işlenebilir perler
  drawMarks() {
    const g = this.marks;
    const L = this.L;
    const m = this.model;
    g.clear();
    this.labels.forEach((t) => t.destroy());
    this.labels = [];
    if (!m) return;
    // Istakadaki her geçerli grubun (seri, takım, çift) PUANI, yardımlı da yardımsız da HEP gösterilir
    // (101 Plus Okey'deki gibi): grubun altında renkli çizgi, üstünde ortalanmış puan rozeti.
    // Turkuaz = seri/takım, sarı = çift.
    for (const grp of m.groups) {
      if (!grp.kind) continue;                                    // geçerli per değilse puan yok
      if (this.drag && grp.ids.some((id) => this.isDragged(this.nodes.get(id)))) continue;   // sürüklenen perin rozeti boş yerde kalmasın
      const a = slotCenter(L, grp.slots[0]);                      // grubun ilk taşının ortası
      const b = slotCenter(L, grp.slots[grp.slots.length - 1]);   // son taşının ortası
      const color = grp.kind === 'pair' ? 0xffd166 : 0x6ff3ee;
      // Grubun altındaki çizgi: hangi taşların bir arada sayıldığını gösterir
      g.roundRect(a.x - L.tw / 2, a.y + L.th / 2 + 1, b.x - a.x + L.tw, Math.max(3, L.tw * 0.08), 2).fill({ color, alpha: 0.95 });
      // Puan artık grup başına değil, "Sen" kartının yanında toplam olarak gösteriliyor (okey.js .okx-totals)
    }
    this.drawGlow();
  }

  drawGlow() {
    const g = this.glow;
    const L = this.L;
    const m = this.model;
    g.clear();
    if (!m) return;
    const pulse = 0.55 + Math.sin(this.time / 240) * 0.3;
    const f = m.flags;
    if (f.canDraw) g.roundRect(L.deck.x - L.tw * 0.52, L.deck.y - L.th * 0.5, L.tw * 1.04, L.th * 0.98, 8).stroke({ width: 3, color: 0x6ff3ee, alpha: pulse });
    if (f.canTake) {
      const p = L.piles[3];
      g.roundRect(p.x - L.tw * 0.55, p.y - L.th * 0.5, L.tw * 1.1, L.th, 8).stroke({ width: 3, color: 0x6ff3ee, alpha: pulse });
    }
    const mine = L.piles[0];
    g.roundRect(mine.x - L.tw * 0.55, mine.y - L.th * 0.5, L.tw * 1.1, L.th, 8)
      .stroke({ width: f.canDiscard ? 3 : 1.5, color: f.canDiscard ? 0xfbbf24 : 0xffffff, alpha: f.canDiscard ? pulse : 0.18 });
    for (const seat of [1, 2, 3]) {
      const p = L.piles[seat];
      g.roundRect(p.x - L.tw * 0.5, p.y - L.th * 0.46, L.tw, L.th * 0.92, 8).stroke({ width: 1.5, color: 0xffffff, alpha: 0.14 });
    }
    // Seçili ya da sürüklenen taşın işlenebileceği perler (yardımlı kipte)
    const active = this.drag?.item?.id ?? m.selected;
    if (m.assist && active !== null && active !== undefined && active >= 0) {
      for (const r of this.meldRects) {
        if (m.attachable(active, r.id)) g.roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, 5).stroke({ width: 2.5, color: 0xfacc15, alpha: pulse + 0.2 });
      }
    }
  }

  // Ortalanmış puan rozeti: (cx, bottom) = rozetin alt kenarının ortası
  badge(text, cx, bottom, color) {
    const { Text, Graphics } = this.P;
    const t = new Text({ text, style: { fontFamily: 'Arial', fontWeight: '900', fontSize: Math.max(11, this.L.tw * 0.3), fill: 0x052e16 } });
    t.resolution = RES;
    t.anchor.set(0.5, 1);                    // yazının referans noktası: alt orta
    t.position.set(cx, bottom);
    const w = t.width + 10;                  // yazının iki yanında 5'er piksel boşluk
    const h = t.height + 2;
    const bg = new Graphics();
    bg.roundRect(cx - w / 2, bottom - h + 1, w, h, h / 2).fill({ color, alpha: 1 }).stroke({ color: 0x052e16, width: 1, alpha: 0.35 });
    this.textLayer.addChild(bg, t);
    this.labels.push(bg, t);
  }

  label(text, x, y, color, size = 0.3) {
    const { Text } = this.P;
    const t = new Text({ text, style: { fontFamily: 'Arial', fontWeight: '900', fontSize: Math.max(9, this.L.tw * size), fill: 0x052e16 } });
    t.resolution = RES;
    t.anchor.set(0, 1);
    t.position.set(x, y);
    const bg = new this.P.Graphics();
    bg.roundRect(x - 3, y - t.height - 1, t.width + 6, t.height + 2, 4).fill({ color, alpha: 0.95 });
    this.textLayer.addChild(bg, t);
    this.labels.push(bg, t);
  }

  isDragged(item) {
    return Boolean(this.drag) && (this.drag.item === item || (this.drag.followers || []).some((f) => f.item === item));
  }

  // ── Dokunma ───────────────────────────────────────────────────────────
  hit(x, y) {
    const L = this.L;
    const near = (p, wScale, hScale) => Math.abs(x - p.x) <= L.tw * wScale && Math.abs(y - p.y) <= L.th * hScale;
    // Istaka (rafın biraz üstü de sayılır: taş bırakmak hoşgörülü)
    if (x >= L.rack.x - L.tw * 0.5 && x <= L.rack.x + L.rack.w + L.tw * 0.5 && y >= L.rack.y - L.th * 0.45 && y <= L.H) {
      const col = clamp(Math.floor((x - L.rack.x - L.pad + L.gap / 2) / (L.tw + L.gap)), 0, COLS - 1);
      const row = y < L.rack.y + L.rowTop[1] - L.tw * 0.15 ? 0 : 1;
      return { kind: 'slot', slot: row * COLS + col };
    }
    if (near(L.deck, 0.8, 0.7)) return { kind: 'deck' };
    if (near(L.piles[3], 0.9, 0.75)) return { kind: 'left' };
    if (near(L.piles[0], 1.2, 1)) return { kind: 'discard' };
    for (const r of this.meldRects) {
      if (x >= r.x - 8 && x <= r.x + r.w + 8 && y >= r.y - 8 && y <= r.y + r.h + 8) return { kind: 'meld', meld: r.id };
    }
    // Perlerin dışında ama SERİ / ÇİFT panosunun içinde: yeni per/çift indirme ya da uygun pere işleme
    const inside = (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (inside(L.seri)) return { kind: 'board', board: 'seri' };
    if (inside(L.cift)) return { kind: 'board', board: 'cift' };
    return null;
  }

  // Parmak masanın (SERİ ya da ÇİFT panosu) üstünde mi? Öyleyse sürüklenen taş masadaki boyuna küçülür
  overTable(x, y) {
    const L = this.L;
    const inside = (b) => x >= b.x - 6 && x <= b.x + b.w + 6 && y >= b.y - 6 && y <= b.y + b.h + 6;
    return inside(L.seri) || inside(L.cift);
  }

  // Bırakılan yer: tam üstü değilse en yakın mantıklı hedef (yığına doğru atılan taş yığına sayılır)
  dropTarget(x, y, fromRack) {
    const hit = this.hit(x, y);
    if (hit && hit.kind !== 'deck' && hit.kind !== 'left') return hit;
    if (fromRack) {
      const p = this.L.piles[0];
      if (Math.hypot(x - p.x, y - p.y) < this.L.tw * 2.2) return { kind: 'discard' };
    }
    return null;
  }

  rackItemAt(slot) {
    const id = this.model?.rack[slot];
    return id === null || id === undefined ? null : this.nodes.get(id);
  }

  down(e) {
    if (!this.model) return;
    const p = e.global;
    const hit = this.hit(p.x, p.y);
    if (!hit) {
      this.press = null;
      return;
    }
    this.press = { hit, x: p.x, y: p.y, id: e.pointerId, at: performance.now() };
    if (hit.kind === 'slot') {
      const item = this.rackItemAt(hit.slot);
      if (item && !item.faceUp) {
        // Ters taş: basılı tutunca çevrilir
        const press = this.press;
        press.holdTimer = setTimeout(() => {
          if (this.press === press && !this.drag) {
            press.flipped = true;
            this.cb.onFlip(item.id);
          }
        }, HOLD_MS);
      }
    }
  }

  move(e) {
    const p = e.global;
    const press = this.press;
    if (press && !this.drag && e.pointerId === press.id && Math.hypot(p.x - press.x, p.y - press.y) > DRAG_PX) {
      clearTimeout(press.holdTimer);
      this.startDrag(press, p);
      this.press = null;
    }
    if (!this.drag) return;
    // Konumu ticker yazar (tick → followDrag): her karede bir kez, kalkma payıyla birlikte
    this.drag.px = p.x;
    this.drag.py = p.y;
    this.drag.onTable = this.drag.source === 'rack' && this.overTable(p.x, p.y);
    this.followDrag();
  }

  // Sürüklenen taş(lar)ı parmağa göre yerleştirir. Taş tutulduğu noktadan takip eder (merkeze zıplamaz);
  // ilk ~120 ms içinde yavaşça kalkar ve büyür, gölgesi uzaklaşır: elde tutuluyor hissi.
  followDrag() {
    const d = this.drag;
    if (!d || d.px === undefined) return;
    const k = ease(Math.min(1, (d.lift || 0)));
    // Masanın üstündeyken taş, masadaki taş boyuna yumuşakça küçülür (101 Plus'taki gibi); ıstakaya
    // dönünce yeniden büyür. sk: 0 = ıstaka boyu, 1 = masa boyu
    const sk = ease(Math.min(1, d.shrink || 0));
    const tableScale = this.L.seriGrid.cell / this.L.tw;
    const lift = this.L.th * 0.32 * k * (1 - sk);
    const s = (1 + 0.1 * k) * (1 - sk) + tableScale * sk;
    // Tutma payı da kalkarken sıfıra iner: taş sonunda parmağın biraz üstünde durur
    const gx = (d.grabX || 0) * (1 - k);
    const gy = (d.grabY || 0) * (1 - k);
    const put = (item, dx) => {
      item.tween = null;
      item.node.position.set(d.px + gx + dx * s, d.py + gy - lift);
      item.node.scale.set(s);
      item.node.rotation = d.tilt || 0;
      item.shadow.position.set(this.L.tw * (0.04 + 0.1 * k), this.L.th * (0.06 + 0.14 * k));
      item.shadow.alpha = 1 - 0.35 * k;
    };
    put(d.item, 0);
    for (const f of d.followers || []) put(f.item, f.dx);
  }

  startDrag(press, p) {
    const m = this.model;
    const hit = press.hit;
    if (hit.kind === 'slot') {
      const item = this.rackItemAt(hit.slot);
      if (!item) return;
      this.drag = { item, source: 'rack', followers: [] };
      // Geçerli bir perin (seri, takım, çift) en sağdaki taşı tutulduysa bütün per birlikte taşınır
      const group = (m.groups || []).find((g) => g.kind && g.ids.length >= 2 && g.ids[g.ids.length - 1] === item.id);
      if (group) {
        const lastX = slotCenter(this.L, group.slots[group.slots.length - 1]).x;
        this.drag.group = group.ids;
        this.drag.followers = group.ids.slice(0, -1).map((id, i) => ({
          item: this.nodes.get(id), dx: slotCenter(this.L, group.slots[i]).x - lastX,
        })).filter((f) => f.item);
        this.drag.followers.forEach((f) => { f.item.tween = null; f.item.node.zIndex = 999; });
      }
    } else if ((hit.kind === 'deck' && m.flags.canDraw) || (hit.kind === 'left' && m.flags.canTake)) {
      // Desteden / yandan sürükleyerek al: elde geçici bir taş tutulur, ıstakaya bırakılınca istek gider
      const fromDeck = hit.kind === 'deck';
      const top = fromDeck ? null : m.match.state.discards[(m.match.me + 3) % 4].top;
      const item = this.makeNode(fromDeck ? -2 : top);
      item.faceUp = !fromDeck;
      this.dress(item);
      const origin = fromDeck ? this.L.deck : this.L.piles[3];
      this.place(item, origin.x, origin.y, PILE_SCALE, { animate: false });
      if (!fromDeck) {
        // Sürüklerken yığındaki asıl taş gizlenir (iki tane görünmesin); bırakınca yeniden görünür
        this.hiddenId = top;
        const real = this.nodes.get(top);
        if (real) real.node.visible = false;
      }
      this.drag = { item, source: fromDeck ? 'deck' : 'left', temp: true };
    } else {
      return;
    }
    this.drag.item.node.zIndex = 1000;
    this.drag.item.star.visible = false;
    this.drag.lift = 0;
    this.drawMarks();             // sürüklenen perin çizgisi ve puanı eski yerinden kalksın
    this.drag.grabX = this.drag.item.node.x - press.x;
    this.drag.grabY = this.drag.item.node.y - press.y;
    if (m.selected !== null) this.cb.onSelect(null);
  }

  // Sürüklerken hedefe çerçeve çizilmez (kullanıcı isteği: akıcı, sade); yalnızca eski izi temizler
  drawHover() {
    this.top.clear();
  }

  up(e) {
    const p = e.global;
    if (this.press) clearTimeout(this.press.holdTimer);
    if (this.drag) {
      const drag = this.drag;
      this.drag = null;
      this.top.clear();
      const target = this.dropTarget(p.x, p.y, drag.source === 'rack');
      if (drag.temp) {
        // Desteden / yandan sürüklenen taş: ıstakaya bırakıldıysa al, değilse geri döner
        const back = drag.source === 'deck' ? this.L.deck : this.L.piles[3];
        const hidden = this.hiddenId;
        this.hiddenId = null;
        const real = hidden !== null && hidden !== undefined ? this.nodes.get(hidden) : null;
        if (target?.kind === 'slot') {
          playChecker();
          if (drag.source === 'deck') this.cb.onDraw(target.slot);
          else this.cb.onTake(target.slot);
          // Asıl taş hemen ıstakadaki yuvaya geçer (sunucunun cevabı gelince orada kalır)
          if (real) {
            real.node.visible = true;
            this.place(real, slotCenter(this.L, target.slot).x, slotCenter(this.L, target.slot).y, 1, { animate: false });
          }
          drag.item.node.destroy({ children: true });
        } else {
          this.temps.push({ item: drag.item, t: 0, dur: 260, from: { x: drag.item.node.x, y: drag.item.node.y, s: 1 }, to: { ...back }, fade: true });
          if (real) setTimeout(() => { real.node.visible = true; }, 260);
        }
        return;
      }
      const { item } = drag;
      for (const it of [item, ...(drag.followers || []).map((f) => f.item)]) {
        it.shadow.position.set(this.L.tw * 0.04, this.L.th * 0.06);
        it.shadow.alpha = 1;
        it.settle = true;               // ıstaka içinde kısa, kavissiz oturma
      }
      if (target?.kind === 'slot' && drag.group) {
        playChecker();
        this.cb.onRackMoveGroup(drag.group, target.slot);
      } else if (target?.kind === 'slot') {
        playChecker();
        this.cb.onRackMove(item.id, target.slot);
      } else if (target?.kind === 'discard') {
        this.cb.onDiscard(item.id);
      } else if (target?.kind === 'meld') {
        this.cb.onAttach(item.id, target.meld);
      } else if (target?.kind === 'board') {
        this.cb.onLayDown(drag.group || [item.id], target.board);
      }
      // Yerine (ya da yeni yerine) dönsün; sunucunun cevabı gelince doğru yere kayar
      if (this.model) this.update(this.model);
      return;
    }
    const press = this.press;
    this.press = null;
    if (!press || press.flipped) return;
    const hit = press.hit;
    const m = this.model;
    if (hit.kind === 'slot') {
      const item = this.rackItemAt(hit.slot);
      if (item) this.cb.onSelect(m.selected === item.id ? null : item.id);
      else if (m.selected !== null) this.cb.onRackMove(m.selected, hit.slot);
    } else if (hit.kind === 'deck') {
      this.cb.onDraw(null);
    } else if (hit.kind === 'left') {
      this.cb.onTake(null);
    } else if (hit.kind === 'discard' && m.selected !== null) {
      this.cb.onDiscard(m.selected);
    } else if (hit.kind === 'meld' && m.selected !== null) {
      this.cb.onAttach(m.selected, hit.meld);
    } else if (hit.kind === 'board' && m.selected !== null) {
      this.cb.onLayDown([m.selected], hit.board);
    }
  }

  // ── Her kare ──────────────────────────────────────────────────────────
  tick(ms) {
    this.time += ms;
    if (this.drag && this.drag.lift !== undefined) {
      const d = this.drag;
      let changed = false;
      // Eğim: parmağın yatay hızıyla orantılı, yumuşatılmış (tek taşta; per düz taşınır)
      if (d.px !== undefined && !(d.followers || []).length) {
        const speed = (d.px - (d.lastX ?? d.px)) / Math.max(1, ms);
        d.lastX = d.px;
        const tilt = (d.tilt || 0) + (clamp(speed * 0.12, -0.16, 0.16) - (d.tilt || 0)) * (1 - Math.exp(-ms / 70));
        if (Math.abs(tilt - (d.tilt || 0)) > 0.0005) { d.tilt = tilt; changed = true; }
      }
      if (d.lift < 1) { d.lift = Math.min(1, d.lift + ms / 120); changed = true; }
      // Küçülme payı hedefe doğru 140 ms'de ilerler (masaya girince 1, çıkınca 0)
      const want = d.onTable ? 1 : 0;
      const sh = d.shrink || 0;
      if (sh !== want) {
        d.shrink = want > sh ? Math.min(want, sh + ms / 140) : Math.max(want, sh - ms / 140);
        changed = true;
      }
      if (changed) this.followDrag();
    }
    for (const item of this.nodes.values()) {
      if (item.node.alpha < 1) item.node.alpha = Math.min(1, item.node.alpha + ms / 220);
      const tw = item.tween;
      if (tw) {
        tw.t += ms;
        if (tw.t >= 0) {
          const k = ease(Math.min(1, tw.t / tw.dur));
          // Uçarken hafif kavis (yukarı kalkıp iner); elle bırakılan taş ıstakaya kavissiz oturur
          const arc = tw.arc ? Math.sin(Math.PI * k) * Math.min(40, Math.hypot(tw.tx - tw.fx, tw.ty - tw.fy) * 0.12) : 0;
          item.node.position.set(tw.fx + (tw.tx - tw.fx) * k, tw.fy + (tw.ty - tw.fy) * k - arc);
          item.node.scale.set(tw.fs + (tw.ts - tw.fs) * k);
          if (k >= 1) item.tween = null;
        }
      }
      const fl = item.flip;
      if (fl) {
        fl.t += ms;
        const k = Math.min(1, fl.t / fl.dur);
        if (k >= 0.5 && item.faceUp !== fl.to) {
          item.faceUp = fl.to;
          item.face.texture = this.textureOf(item, item.faceUp);
          item.star.visible = false;
        }
        const sx = Math.abs(Math.cos(Math.PI * k));
        item.face.scale.x = Math.abs(item.face.scale.y) * Math.max(0.02, sx);
        item.star.alpha = sx;
        if (k >= 1) {
          item.flip = null;
          item.face.setSize(this.L.tw, this.L.th);
          item.star.alpha = 1;
        }
      }
    }
    this.temps = this.temps.filter((tmp) => {
      tmp.t += ms;
      const k = ease(Math.min(1, tmp.t / tmp.dur));
      const to = tmp.to;
      tmp.item.node.position.set(tmp.from.x + (to.x - tmp.from.x) * k, tmp.from.y + (to.y - tmp.from.y) * k);
      tmp.item.node.scale.set(tmp.from.s + ((to.s ?? 0.5) - tmp.from.s) * k);
      if (tmp.fade) tmp.item.node.alpha = 1 - k * 0.9;
      if (k >= 1) {
        tmp.item.node.destroy({ children: true });
        return false;
      }
      return true;
    });
    // Parlamalar nabız gibi atar
    if (this.model) this.drawGlow();
  }

  destroy() {
    this.observer?.disconnect();
    this.app?.destroy(true, { children: true, texture: true });
  }
}
