// Tavla tahtası motoru (PixiJS = tarayıcıda WebGL ile çizen 2D oyun motoru; mobil oyunların çoğu
// aynı yöntemle çizer). Sayfanın HTML'i her durumda yeniden kurulsa da bu tahta HEP AYNI kalır:
// pullar birer "sprite"tır (ekran kartında duran resim), yerleri değişince kayarak gider, ekran
// saniyede ~60 kez çizilir. Böylece sürükleme ve hamleler akıcıdır.
//
// Kural yok: hangi hamlenin geçerli olduğunu sunucunun gönderdiği `state.reach` söyler. Tahta yalnızca
// (1) durumu çizer, (2) parmağı dinler, (3) "şuradan şuraya" isteğini `onMove` ile dışarı verir.
//
// Konumlar (sunucu dilinde): hane 0-23, 'bar' (kırılan), 'off' (toplanan). Ekranda herkes kendi evini
// sağ altta görür: sıra 1 için hane i, 23 - i olarak çizilir.
import {
  RES, paintBoard, paintChecker, paintDie, paintHalfShade, paintShadow, paintSlice,
} from './backgammon-textures.js';
import { playBearOff, playChecker, playDice, playHit } from './sound.js';

const PIXI_URL = 'https://cdn.jsdelivr.net/npm/pixi.js@8.9.2/dist/pixi.min.mjs';
let pixiLoading = null;
const loadPixi = () => (pixiLoading ||= import(PIXI_URL));

const DRAG_PX = 5;                    // bu kadar kaymadan sürükleme sayılmaz (dokunma olabilir)
const ASPECT = 1.06;                  // dik ekranda tahtanın yüksekliği / genişliği
export const LANDSCAPE_ASPECT = 1.5;  // yatay ekranda genişlik / yükseklik

// ── Ölçüler ───────────────────────────────────────────────────────────────
export function layout(width, height = width * ASPECT) {
  const W = Math.round(width);
  const H = Math.round(height);
  const f = Math.round(W * 0.032);               // çerçeve kalınlığı
  const tw = W * 0.08;                           // toplama kanalı genişliği
  const sep = f * 0.7;
  const bw = W * 0.075;                          // orta bar
  const fw = (W - 2 * f - bw - sep - tw) / 2;    // bir yarı alan
  const FH = H - 2 * f;
  const left = { x: f, y: f, w: fw, h: FH };
  const bar = { x: f + fw, y: f, w: bw, h: FH };
  const right = { x: f + fw + bw, y: f, w: fw, h: FH };
  const trayH = (FH - f) / 2;
  const trayX = right.x + fw + sep;
  const pw = fw / 6;
  const pl = FH * 0.42;
  const d = Math.min(pw * 0.92, FH * 0.088);
  return {
    W, H, f, pw, pl, d, left, right, bar,
    trayTop: { x: trayX, y: f, w: tw, h: trayH },
    trayBottom: { x: trayX, y: H - f - trayH, w: tw, h: trayH },
    die: Math.min(pw * 1.25, FH * 0.1),
  };
}

// HTML katmanı (zar at tuşu) için: benim yarımın ortası, yüzde olarak
export function laneCenter(landscape = false) {
  const L = landscape ? layout(540, 540 / LANDSCAPE_ASPECT) : layout(360);
  return { x: ((L.right.x + L.right.w / 2) / L.W) * 100, y: 50 };
}

// ── Yardımcılar ───────────────────────────────────────────────────────────
const keyOf = (where) => (typeof where === 'number' ? `p${where}` : where);
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export async function createBoard(callbacks) {
  const PIXI = await loadPixi();
  const board = new Board(PIXI, callbacks);
  await board.init();
  return board;
}

class Board {
  constructor(PIXI, callbacks) {
    this.P = PIXI;
    this.cb = callbacks;          // { onMove(from, to), onInvalid(text), getAssist() }
    this.match = null;
    this.tweens = [];
    this.checkers = [[], []];
    this.selected = null;         // dokunarak seçilen kaynak
    this.drag = null;
    this.diceShown = new Map();   // hangi zar atışı çizildi (yeniden atış animasyonu oynamasın)
    this.seen = null;             // en son çizilen hamleler (yeni gelenleri canlandırmak için)
    this.pending = null;          // bırakılmış, sunucu cevabı bekleyen pul
    this.time = 0;
  }

  async init() {
    const { Application, Container, Graphics, Sprite } = this.P;
    this.app = new Application();
    // Çözünürlük en fazla 2x (bilardodaki gibi): 3x ekranda tam ekran WebGL kare atlatıyordu, fark gözle seçilmiyor
    await this.app.init({ width: 360, height: 380, backgroundAlpha: 0, antialias: true, preference: 'webgl', resolution: Math.min(RES, 2), autoDensity: true });
    this.canvas = this.app.canvas;
    this.canvas.classList.add('bg-canvas');
    const stage = this.app.stage;
    stage.eventMode = 'static';
    stage.sortableChildren = true;
    this.boardSprite = new Sprite();
    this.highlights = new Graphics();
    this.landing = new Graphics();
    this.pieces = new Container();
    this.pieces.sortableChildren = true;
    this.slices = new Container();
    this.diceLayer = new Container();
    this.diceLayer.sortableChildren = true;
    this.boardSprite.zIndex = 0;
    this.slices.zIndex = 1;
    this.highlights.zIndex = 2;
    this.pieces.zIndex = 3;
    this.landing.zIndex = 4;
    this.diceLayer.zIndex = 5;
    stage.addChild(this.boardSprite, this.slices, this.highlights, this.pieces, this.landing, this.diceLayer);
    stage.on('pointerdown', (e) => this.down(e));
    stage.on('globalpointermove', (e) => this.move(e));
    stage.on('pointerup', (e) => this.up(e));
    stage.on('pointerupoutside', (e) => this.up(e));
    this.app.ticker.add((ticker) => this.tick(ticker.deltaMS));
    await document.fonts?.load?.('40px "Lilita One"').catch(() => {});      // tahtadaki yazı için
    this.resize(360);
    // Ekran CSS ile 90° çevrildiğinde (yatay kip, iPhone) parmağın yeri de çevrilerek hesaplanır:
    // PixiJS tuvalin döndüğünü bilmez, ekrandaki noktayı tahtanın kendi eksenine biz çeviririz.
    const events = this.app.renderer.events;
    const original = events.mapPositionToPoint.bind(events);
    events.mapPositionToPoint = (point, x, y) => {
      if (!this.rotated) return original(point, x, y);
      const rect = this.canvas.getBoundingClientRect();
      // Saat yönünde 90°: tahtanın x ekseni ekranda aşağı, y ekseni sola bakar
      point.set(((y - rect.top) / rect.height) * this.L.W, ((rect.right - x) / rect.width) * this.L.H);
    };
  }

  setRotated(rotated) {
    this.rotated = rotated;
  }

  // ── Yerleştirme ───────────────────────────────────────────────────────
  mount(host) {
    if (this.canvas.parentElement !== host) host.prepend(this.canvas);
    this.host = host;
    if (!this.observer) {
      this.observer = new ResizeObserver(() => this.fit());
    }
    this.observer.disconnect();
    this.observer.observe(host);
    this.fit();
  }

  // Kutunun boyu değiştiyse (dönme, yatay kip) tahta yeniden ölçülür
  fit() {
    const width = this.host?.clientWidth;
    const height = this.host?.clientHeight;
    if (!width || !height) return;
    if (Math.abs(width - this.L.W) > 1 || Math.abs(height - this.L.H) > 1) {
      this.resize(width, height);
      if (this.match) this.snap();
    }
  }

  resize(width, height) {
    const { Texture, Sprite, Text, Container } = this.P;
    this.L = layout(width, height);
    const L = this.L;
    this.app.renderer.resize(L.W, L.H);
    this.app.stage.hitArea = this.app.screen;
    const old = this.textures;
    const make = (canvas) => Texture.from(canvas);
    const big = L.d * 1.3;                         // pul kalkınca büyür: keskin kalsın diye geniş çizilir
    this.textures = {
      board: make(paintBoard(L)),
      light: make(paintChecker('light', big)),
      dark: make(paintChecker('dark', big)),
      shadow: make(paintShadow(big)),
      sliceLight: make(paintSlice('light', L.trayBottom.w * 0.8, Math.max(3, (L.trayBottom.h - 8) / 15.5))),
      sliceDark: make(paintSlice('dark', L.trayBottom.w * 0.8, Math.max(3, (L.trayBottom.h - 8) / 15.5))),
      dice: [1, 2, 3, 4, 5, 6].map((v) => make(paintDie(v, L.die * 1.3))),
      half: make(paintHalfShade(L.die * 1.3)),
      dieShadow: make(paintShadow(L.die * 1.3)),
    };
    this.boardSprite.texture = this.textures.board;
    this.boardSprite.setSize(L.W, L.H);

    // Pullar: her oyuncuya 15 sprite, bir kez kurulur
    if (!this.checkers[0].length) {
      for (const seat of [0, 1]) {
        for (let i = 0; i < 15; i++) {
          const node = new Container();
          const shadow = new Sprite(this.textures.shadow);
          const body = new Sprite();
          const label = new Text({ text: '', style: { fontFamily: 'Arial', fontWeight: '900', fontSize: 12, fill: 0x0a3446 } });
          shadow.anchor.set(0.5);
          body.anchor.set(0.5);
          label.anchor.set(0.5);
          label.visible = false;
          node.addChild(shadow, body, label);
          node.visible = false;
          this.pieces.addChild(node);
          this.checkers[seat].push({ seat, node, body, shadow, label, loc: null, lift: 0 });
        }
      }
    }
    for (const seat of [0, 1]) {
      for (const c of this.checkers[seat]) {
        c.shadow.texture = this.textures.shadow;
        c.shadow.setSize(L.d * 1.5, L.d * 1.5);
        c.label.style.fontSize = Math.max(9, L.d * 0.42);
        c.label.resolution = RES;
      }
    }
    // Zarlar: dört yuva (iki yan × iki zar)
    if (!this.dice) {
      this.dice = Array.from({ length: 4 }, () => {
        const node = new Container();
        const shadow = new Sprite();
        const face = new Sprite();
        const half = new Sprite();
        shadow.anchor.set(0.5);
        face.anchor.set(0.5);
        half.anchor.set(0.5);
        node.addChild(shadow, face, half);
        node.visible = false;
        this.diceLayer.addChild(node);
        return { node, shadow, face, half, spec: null, throwing: null };
      });
    }
    for (const die of this.dice) {
      die.shadow.texture = this.textures.dieShadow;
      die.shadow.setSize(L.die * 1.6, L.die * 1.6);
      die.half.texture = this.textures.half;
      die.half.setSize(L.die, L.die);
      if (die.spec) this.paintDieFace(die, die.spec.value);
    }
    if (old) {
      // Eski dokular ekran kartından silinir (bellek dolmasın)
      for (const t of Object.values(old)) (Array.isArray(t) ? t : [t]).forEach((x) => x.destroy(true));
    }
  }

  // Ekrandaki sıra → sunucu hanesi, ve tersi
  toServer(display) { return this.me === 0 ? display : 23 - display; }
  toDisplay(index) { return this.me === 0 ? index : 23 - index; }

  // Bir konumdaki i. pulun ekrandaki yeri (n = o konumdaki pul sayısı)
  slot(seat, where, i, n) {
    const L = this.L;
    const r = L.d / 2;
    if (where === 'bar') {
      const mine = seat === this.me;
      const room = L.H / 2 - L.f - r * 1.8 - r;
      const step = n > 1 ? Math.min(L.d * 0.92, room / (n - 1)) : 0;
      const y = mine ? L.H / 2 + r * 1.8 + i * step : L.H / 2 - r * 1.8 - i * step;
      return { x: L.bar.x + L.bar.w / 2, y };
    }
    if (where === 'off') {
      const t = seat === this.me ? L.trayBottom : L.trayTop;
      const h = Math.max(3, (t.h - 8) / 15.5);
      const y = seat === this.me ? t.y + t.h - 4 - (i + 0.5) * h : t.y + 4 + (i + 0.5) * h;
      return { x: t.x + t.w / 2, y };
    }
    const d = this.toDisplay(where);
    const top = d >= 12;
    const field = d >= 18 || d <= 5 ? L.right : L.left;
    const col = top ? (d >= 18 ? d - 18 : d - 12) : (d <= 5 ? 5 - d : 11 - d);
    const x = field.x + col * L.pw + L.pw / 2;
    const step = n > 5 ? Math.min(L.d, (L.pl * 1.08 - L.d) / (n - 1)) : L.d;
    const y = top ? field.y + r + 1 + i * step : field.y + field.h - r - 1 - i * step;
    return { x, y };
  }

  // Parmağın altındaki konum (bırakma / dokunma için; hanenin her yeri sayılır)
  locate(x, y) {
    const L = this.L;
    const inRect = (b, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
    if (x >= L.trayTop.x - L.f * 0.5) return 'off';
    if (inRect(L.bar)) return 'bar';
    for (const field of [L.left, L.right]) {
      if (x >= field.x - 2 && x <= field.x + field.w + 2) {
        const col = Math.max(0, Math.min(5, Math.floor((x - field.x) / L.pw)));
        const top = y < L.H / 2;
        const right = field === L.right;
        const d = top ? (right ? 18 + col : 12 + col) : (right ? 5 - col : 11 - col);
        return this.toServer(d);
      }
    }
    return null;
  }

  // Hanenin tahtadaki dikdörtgeni (üçgenin bulunduğu yarı sütun); 'off' = toplama tablası
  targetRect(to) {
    const L = this.L;
    if (to === 'off') {
      const t = L.trayBottom;
      return { x: t.x - L.pw * 0.3, y: L.H / 2, w: L.W - t.x + L.pw * 0.3, h: L.H / 2 };
    }
    const d = this.toDisplay(to);
    const top = d >= 12;
    const field = d >= 18 || d <= 5 ? L.right : L.left;
    const col = top ? (d >= 18 ? d - 18 : d - 12) : (d <= 5 ? 5 - d : 11 - d);
    return { x: field.x + col * L.pw, y: top ? field.y : field.y + field.h / 2, w: L.pw, h: field.h / 2 };
  }

  // Sürüklenen pul nereye bırakıldı? TOLERANSLI: önce pulun ve parmağın tam üstündeki hane denenir;
  // ikisi de geçerli değilse pula EN YAKIN geçerli hane seçilir (bir buçuk hane genişliği kadar uzaklığa
  // kadar). Böylece pulu hanenin kenarına, iki hanenin arasına ya da biraz aşağı/yukarı bırakmak da sayılır.
  dropTarget(source, finger, piece) {
    const targets = this.targetsOf(source);
    const exact = [piece, finger].map((p) => this.locate(p.x, p.y));
    const hit = exact.find((t) => t !== null && targets.some((to) => String(to) === String(t)));
    if (hit !== undefined) return hit;
    let best = null;
    let bestDist = this.L.pw * 1.5;
    for (const to of targets) {
      const r = this.targetRect(to);
      const dx = Math.max(r.x - piece.x, 0, piece.x - (r.x + r.w));
      const dy = Math.max(r.y - piece.y, 0, piece.y - (r.y + r.h));
      const dist = Math.hypot(dx, dy * 0.7);        // dikeyde daha hoşgörülü (haneler uzun)
      if (dist < bestDist) {
        best = to;
        bestDist = dist;
      }
    }
    return best ?? exact[1];
  }

  // ── Durum ─────────────────────────────────────────────────────────────
  update(match, { canMove }) {
    const first = !this.match || this.match.match_id !== match.match_id || this.me !== match.me;
    const previous = this.match;
    this.match = match;
    this.me = match.me;
    this.canMove = canMove;
    const s = match.state;
    if (this.selected !== null && !this.targetsOf(this.selected).length) this.selected = null;
    if (first) {
      this.seen = null;
      this.diceShown.clear();
      this.tweens = [];
      this.assign(true);
    } else {
      this.assign(false, this.hints(previous, match));
    }
    this.seen = { match: match.match_id, roll: s.roll_no, turn: s.turn, moves: [...(s.moves || [])] };
    // Başlangıç zarı eşit gelip sıfırlanınca yeni atış yeniden yuvarlansın
    if (first) this.openGen = [0, 0];
    for (const seat of [0, 1]) {
      if (s.phase === 'opening' && s.opening[seat] === null && this.openSeen?.[seat]) this.openGen[seat] += 1;
    }
    this.openSeen = s.phase === 'opening' ? [...s.opening] : [null, null];
    this.updateDice(first);
    this.drawHighlights();
  }

  // Bu duruma gelirken oynanan hamleler: hangi pulun nereden nereye gittiğini doğru eşleştirmek için
  hints(previous, match) {
    const s = match.state;
    const seen = this.seen;
    if (!seen || seen.match !== match.match_id) return { seat: s.turn, list: [] };
    let seat = s.turn;
    let list = [];
    if (seen.roll === s.roll_no && seen.turn === s.turn) {
      const now = s.moves || [];
      if (now.length > seen.moves.length) list = now.slice(seen.moves.length);
      else if (now.length < seen.moves.length) {
        // Geri alındı: geri alınan hamleler tersine oynanır
        list = seen.moves.slice(now.length).reverse().map((m) => ({ from: m.to, to: m.from, hit: false, undo: true }));
      }
    } else if (s.last && s.last.seat === seen.turn && seen.roll === s.roll_no - (s.phase === 'roll' ? 0 : 1)) {
      seat = s.last.seat;
      list = (s.last.moves || []).slice(seen.moves.length);
    } else if (s.last) {
      seat = s.last.seat;
      list = s.last.moves || [];
    }
    // Aynı pulun art arda hamleleri tek yolculuk olur (ara duraklardan geçerek)
    const legs = [];
    for (const m of list) {
      const prev = legs[legs.length - 1];
      if (prev && !m.undo && String(prev.to) === String(m.from)) {
        prev.via.push(prev.to);
        prev.to = m.to;
        prev.hit = prev.hit || m.hit;
      } else {
        legs.push({ from: m.from, to: m.to, hit: m.hit, via: [] });
      }
    }
    return { seat, list: legs };
  }

  // Her pulu yeni konumuna yerleştirir; yeri değişenler kayar
  assign(instant, hints = { seat: 0, list: [] }) {
    const s = this.match.state;
    const want = [new Map(), new Map()];
    s.points.forEach((v, i) => {
      if (v) want[v > 0 ? 0 : 1].set(`p${i}`, Math.abs(v));
    });
    for (const seat of [0, 1]) {
      if (s.bar[seat]) want[seat].set('bar', s.bar[seat]);
      if (s.off[seat]) want[seat].set('off', s.off[seat]);
    }
    let moverEnd = 0;
    const order = hints.seat === 1 ? [1, 0] : [0, 1];
    for (const seat of order) {
      const list = this.checkers[seat];
      const groups = new Map();
      list.forEach((c) => {
        if (!c.loc) return;
        if (!groups.has(c.loc)) groups.set(c.loc, []);
        groups.get(c.loc).push(c);
      });
      for (const g of groups.values()) g.sort((a, b) => a.index - b.index);
      const surplus = list.filter((c) => !c.loc);
      for (const [loc, g] of groups) {
        const extra = g.length - (want[seat].get(loc) || 0);
        for (let k = 0; k < extra; k++) {
          const c = g.pop();
          c.from = loc;
          surplus.push(c);
        }
      }
      const deficit = [];
      for (const [loc, n] of want[seat]) {
        const have = groups.get(loc)?.length || 0;
        for (let k = have; k < n; k++) deficit.push(loc);
      }
      const moved = [];
      // Önce hamle bilgisine göre eşleştir, kalanlar en yakın pulla
      if (!instant && hints.seat === seat) {
        for (const h of hints.list) {
          const si = surplus.findIndex((c) => c.from === keyOf(h.from));
          const di = deficit.indexOf(keyOf(h.to));
          if (si === -1 || di === -1) continue;
          const c = surplus.splice(si, 1)[0];
          deficit.splice(di, 1);
          moved.push({ c, to: keyOf(h.to), via: h.via.map(keyOf), hit: h.hit });
        }
      }
      for (const loc of deficit) {
        let best = 0;
        if (surplus.length > 1) {
          const target = this.locPoint(seat, loc);
          best = surplus.reduce((bi, c, i) => (dist(c.node.position, target) < dist(surplus[bi].node.position, target) ? i : bi), 0);
        }
        const c = surplus.splice(best, 1)[0];
        if (c) moved.push({ c, to: loc, via: [], hit: false });
      }
      for (const m of moved) {
        m.c.loc = m.to;
        if (!groups.has(m.to)) groups.set(m.to, []);
        groups.get(m.to).push(m.c);
      }
      // Sıra numaraları ve hedef yerleri
      const delay = seat === hints.seat ? 0 : moverEnd * 0.85;
      let stagger = 0;
      for (const [loc, g] of groups) {
        const where = loc === 'bar' || loc === 'off' ? loc : Number(loc.slice(1));
        g.forEach((c, i) => {
          c.index = i;
          c.where = where;
          c.count = g.length;
          const target = this.slot(seat, where, i, g.length);
          const move = moved.find((m) => m.c === c);
          this.dress(c, loc);
          if (instant || !c.node.visible) {
            c.node.visible = true;
            this.place(c, target);
          } else if (move && this.pending?.c === c && this.headingTo(c, target)) {
            // Pul, sunucunun cevabından önce zaten bu yuvaya gidiyor (bkz. play): hareket bölünmeden sürer
            if (seat === hints.seat) moverEnd = Math.max(moverEnd, this.remaining(c));
          } else if (move) {
            const path = [...move.via.map((v) => this.locPoint(seat, v, true)), target];
            const isDrop = this.pending && this.pending.c === c;
            const end = this.travel(c, path, delay + (isDrop ? 0 : stagger), {
              silent: isDrop,
              sound: loc === 'off' ? 'off' : move.hit ? 'hit' : seat === hints.seat ? 'place' : null,
            });
            if (!isDrop) stagger += 90;
            if (seat === hints.seat) moverEnd = Math.max(moverEnd, end);
          } else if (dist(c.node.position, target) > 0.5 && !this.isDragged(c)) {
            this.travel(c, [target], 0, { quick: true, silent: true });
          }
        });
      }
      // Kullanılmayan (henüz yerleşmemiş) pullar gizli kalır
      surplus.forEach((c) => { c.loc = null; c.node.visible = false; });
    }
    this.pending = null;
  }

  // Pul şu an bu noktaya mı gidiyor ya da zaten orada mı?
  headingTo(c, point) {
    const tw = this.tweens.find((t) => t.c === c);
    return dist(tw ? tw.legs[tw.legs.length - 1].b : c.node.position, point) < 1;
  }

  remaining(c) {
    const tw = this.tweens.find((t) => t.c === c);
    return tw ? tw.total - tw.t : 0;
  }

  // Hamlem: pul sunucunun cevabını beklemeden yuvasına kayar, istek de gider. Sunucu reddederse `revert` geri alır
  play(c, from, to, quick) {
    this.pending = { c };
    setTimeout(() => { if (this.pending?.c === c) { this.pending = null; this.snap(); } }, 1500);
    const n = this.checkers[c.seat].filter((o) => o !== c && o.loc === keyOf(to)).length;
    this.travel(c, [this.slot(c.seat, to, n, n + 1)], 0, { quick, sound: to === 'off' ? 'off' : this.isBlot(to) ? 'hit' : 'place' });
    this.drawHighlights();
    this.cb.onMove(from, to);
  }

  locPoint(seat, loc, passing = false) {
    const where = loc === 'bar' || loc === 'off' ? loc : Number(loc.slice(1));
    const n = this.checkers[seat].filter((c) => c.loc === loc).length;
    return this.slot(seat, where, passing ? n : Math.max(0, n - 1), Math.max(1, n + (passing ? 1 : 0)));
  }

  // Pulun görünümü: toplananlar dilim, diğerleri tam pul; 5'ten fazla yığında üstte sayı
  dress(c, loc) {
    const L = this.L;
    const light = c.seat === this.me;
    if (loc === 'off') {
      c.body.texture = light ? this.textures.sliceLight : this.textures.sliceDark;
      c.body.setSize(L.trayBottom.w * 0.8, Math.max(3, (L.trayBottom.h - 8) / 15.5));
      c.shadow.visible = false;
    } else {
      c.body.texture = light ? this.textures.light : this.textures.dark;
      c.body.setSize(L.d, L.d);
      c.shadow.visible = true;
    }
    const showCount = loc !== 'off' && c.count > 5 && c.index === c.count - 1;
    c.label.visible = showCount;
    if (showCount) {
      c.label.text = String(c.count);
      c.label.style.fill = light ? 0x0a3446 : 0x9ff5f3;
    }
    c.node.zIndex = 10 + c.index;
  }

  place(c, p) {
    c.node.position.set(p.x, p.y);
    this.setLift(c, 0);
  }

  // Kalkma: pul büyür, gölgesi uzaklaşır (havada gibi)
  setLift(c, lift) {
    c.lift = lift;
    c.node.scale.set(1 + lift * 0.16);
    c.shadow.position.set(this.L.d * (0.06 + lift * 0.22), this.L.d * (0.1 + lift * 0.3));
    c.shadow.alpha = 1 - lift * 0.35;
  }

  isDragged(c) {
    return this.drag?.c === c;
  }

  // Yol boyunca kaydırma; döner: bitiş zamanı (ms)
  travel(c, path, delay, { quick = false, silent = false, sound = 'place' } = {}) {
    this.tweens = this.tweens.filter((t) => t.c !== c);
    const points = [{ x: c.node.x, y: c.node.y }, ...path];
    const legs = [];
    let total = 0;
    for (let i = 1; i < points.length; i++) {
      const length = dist(points[i - 1], points[i]);
      const time = quick ? Math.min(160, 60 + length) : Math.min(380, 130 + length * 0.75);
      legs.push({ a: points[i - 1], b: points[i], time });
      total += time;
    }
    c.node.zIndex = 500;
    this.tweens.push({ c, legs, total: Math.max(1, total), t: -delay, quick, lift: c.lift, onDone: () => {
      this.setLift(c, 0);
      c.node.zIndex = 10 + c.index;
      if (!silent) {
        if (sound === 'off') playBearOff();
        else if (sound === 'hit') playHit();
        else if (sound === 'place') playChecker();
      }
    } });
    return delay + total;
  }

  snap() {
    for (const seat of [0, 1]) {
      for (const c of this.checkers[seat]) {
        if (!c.loc) continue;
        this.dress(c, c.loc);
        this.place(c, this.slot(seat, c.where, c.index, c.count));
      }
    }
    this.tweens = this.tweens.filter((t) => !t.c);
    this.updateDice(true);
    this.drawHighlights();
  }

  // ── Zarlar ────────────────────────────────────────────────────────────
  diceSpecs() {
    const s = this.match.state;
    const me = this.me;
    const specs = [];
    const lane = (seat, values, opts = {}) => values.forEach((value, i) => specs.push({
      seat, value, i, n: values.length, used: false, half: false, ...opts, ...(opts.each?.(i) || {}),
    }));
    if (s.phase === 'opening') {
      for (const seat of [0, 1]) {
        if (s.opening[seat]) lane(seat, [s.opening[seat]], { key: `o${this.openGen[seat]}-${seat}-${s.opening[seat]}` });
      }
      return specs;
    }
    if (s.phase === 'move') {
      const [a, b] = s.rolled;
      const key = `r${s.roll_no}`;
      if (a === b) {
        // Çift: iki zar, dört hamle; oynandıkça önce birincinin yarısı, sonra tamamı solar
        const played = 4 - s.dice.length;
        lane(s.turn, [a, b], { key, each: (i) => {
          const spent = Math.min(2, Math.max(0, played - i * 2));
          return { used: spent === 2, half: spent === 1 };
        } });
      } else {
        const left = [...s.dice];
        lane(s.turn, [a, b], { key, each: (i) => {
          const at = left.indexOf([a, b][i]);
          if (at !== -1) left.splice(at, 1);
          return { used: at === -1 };
        } });
      }
      return specs;
    }
    // Zar atma sırası: önceki atış tahtada soluk durur. Hamlesi olmayan atış (passed) önce yuvarlanır,
    // sonra solar. Benim zar atma sıramda benim yarımda "Zar at" tuşu durur.
    const myRoll = s.turn === me && this.canMove;
    if (s.last?.rolled?.length && !(myRoll && s.last.seat === me)) {
      lane(s.last.seat, s.last.rolled, { key: `r${s.roll_no}`, used: true, passed: Boolean(s.last.passed) });
    } else if (myRoll) return specs;
    else if (s.opening[0] && s.opening[1]) {
      for (const seat of [0, 1]) lane(seat, [s.opening[seat]], { key: `o-done-${seat}`, used: true });
    }
    return specs;
  }

  updateDice(instant) {
    const L = this.L;
    const specs = this.diceSpecs();
    this.dice.forEach((die, i) => {
      const spec = specs[i];
      if (!spec) {
        die.node.visible = false;
        die.spec = null;
        die.throwing = null;
        return;
      }
      const field = spec.seat === this.me ? L.right : L.left;
      const gap = L.die * 1.35;
      const x = field.x + field.w / 2 + (spec.i - (spec.n - 1) / 2) * gap;
      const y = L.H / 2;
      const fresh = !this.diceShown.has(`${spec.key}-${spec.i}`) && (!spec.used || spec.passed);
      this.diceShown.set(`${spec.key}-${spec.i}`, true);
      const angle = (((this.match.state.roll_no * 37 + spec.i * 53) % 31) - 15) * (Math.PI / 180);
      die.spec = spec;
      die.node.visible = true;
      die.target = { x, y, angle };
      this.paintDieFace(die, spec.value);
      die.half.visible = spec.half;
      // Kullanılmış zar soluk; yuvarlanırken tam görünür, durunca solar
      die.look = { tint: spec.used ? 0x9fb4bd : 0xffffff, alpha: spec.used ? 0.5 : 1 };
      const rolling = fresh && !instant;
      die.face.tint = rolling ? 0xffffff : die.look.tint;
      die.node.alpha = rolling ? 1 : die.look.alpha;
      if (fresh && !instant) {
        // Atış: yandan yuvarlanarak gelir, sekerek durur
        const side = spec.seat === this.me ? 1 : -1;
        die.throwing = { t: -spec.i * 70, time: 720, from: { x: x + side * L.W * 0.28, y: y - L.H * 0.06 + spec.i * 14 }, spin: side * (5 + spec.i) * Math.PI };
        if (spec.i === 0) playDice(spec.n);
      } else if (!die.throwing) {
        die.node.position.set(x, y);
        die.face.rotation = angle;
        die.half.rotation = angle;
        die.shadow.position.set(L.die * 0.1, L.die * 0.14);
        die.node.scale.set(1);
      }
    });
  }

  paintDieFace(die, value) {
    die.face.texture = this.textures.dice[value - 1];
    die.face.setSize(this.L.die, this.L.die);
  }

  // ── Vurgular (yardımlı kip) ───────────────────────────────────────────
  myTurn() {
    const s = this.match?.state;
    return Boolean(this.match && this.match.status === 'playing' && this.canMove && s.turn === this.me && s.phase === 'move');
  }

  targetsOf(source) {
    return (this.match?.state.reach || []).filter((r) => String(r.from) === String(source)).map((r) => r.to);
  }

  drawHighlights() {
    const g = this.highlights;
    const land = this.landing;
    g.clear();
    land.clear();
    if (!this.match || !this.myTurn() || !this.cb.getAssist()) return;
    const L = this.L;
    const s = this.match.state;
    const active = this.drag?.source ?? this.selected;
    const gold = 0xffcf4d;
    if (active === null || active === undefined) {
      // Oynanabilecek pullar: üstteki pulun çevresinde ince altın halka
      const sources = new Set((s.reach || []).map((r) => String(r.from)));
      for (const src of sources) {
        const top = this.topOf(src === 'bar' ? 'bar' : Number(src));
        if (!top) continue;
        // Pulun durduğu yuva (o an kayıyor olsa da halka varacağı yerde çizilir)
        const at = this.slot(this.me, top.where, top.index, top.count);
        land.circle(at.x, at.y, L.d / 2 + 1.5).stroke({ width: 2, color: gold, alpha: 0.85 });
      }
      return;
    }
    for (const to of this.targetsOf(active)) {
      const hover = this.drag?.over !== undefined && String(this.drag.over) === String(to);
      if (to === 'off') {
        const t = L.trayBottom;
        g.roundRect(t.x - 1, t.y - 1, t.w + 2, t.h + 2, 4).fill({ color: gold, alpha: hover ? 0.55 : 0.3 });
        continue;
      }
      const d = this.toDisplay(to);
      const top = d >= 12;
      const field = d >= 18 || d <= 5 ? L.right : L.left;
      const col = top ? (d >= 18 ? d - 18 : d - 12) : (d <= 5 ? 5 - d : 11 - d);
      const x = field.x + col * L.pw;
      const baseY = top ? field.y : field.y + field.h;
      const tipY = top ? field.y + L.pl : field.y + field.h - L.pl;
      g.poly([x + L.pw * 0.04, baseY, x + L.pw * 0.96, baseY, x + L.pw / 2, tipY]).fill({ color: gold, alpha: hover ? 0.75 : 0.45 });
      // Pulun ineceği yer: kesik halka
      const n = this.checkers[this.me].filter((c) => c.loc === `p${to}` && !this.isDragged(c)).length;
      const p = this.slot(this.me, to, n, n + 1);
      land.circle(p.x, p.y, L.d / 2 - 1).stroke({ width: 2, color: 0xffffff, alpha: hover ? 0.95 : 0.6 });
    }
  }

  topOf(where) {
    const loc = keyOf(where);
    const list = this.checkers[this.me].filter((c) => c.loc === loc && !this.isDragged(c) && this.pending?.c !== c);
    return list.sort((a, b) => b.index - a.index)[0] || null;
  }

  // ── Dokunma ve sürükleme ──────────────────────────────────────────────
  down(e) {
    if (!this.myTurn()) return;
    const p = e.global;
    const where = this.locate(p.x, p.y);
    if (where === null) return;
    this.press = { where, x: p.x, y: p.y, id: e.pointerId };
  }

  move(e) {
    const p = e.global;
    if (this.press && !this.drag && e.pointerId === this.press.id && Math.hypot(p.x - this.press.x, p.y - this.press.y) > DRAG_PX) {
      const top = this.press.where === 'off' ? null : this.topOf(this.press.where);
      if (top) {
        this.tweens = this.tweens.filter((t) => t.c !== top);
        this.drag = { c: top, source: this.press.where, over: undefined, lift: top.lift, grab: { x: top.node.x - p.x, y: top.node.y - p.y } };
        this.selected = null;
        top.node.zIndex = 1000;
        this.drawHighlights();
      }
      this.press = null;
    }
    if (!this.drag) return;
    const { c } = this.drag;
    this.drag.x = p.x;
    this.drag.y = p.y;
    this.followDrag();
    // Parlayan hane = bırakınca gideceği yer (toleranslı seçim, bkz. dropTarget)
    const over = this.dropTarget(this.drag.source, p, c.node.position);
    if (String(over) !== String(this.drag.over)) {
      this.drag.over = over;
      this.drawHighlights();
    }
  }

  // Pul tutulduğu noktadan takip eder, ilk ~110 ms içinde kalkıp parmağın biraz üstüne geçer (zıplamaz)
  followDrag() {
    const { c, x, y, lift, grab } = this.drag;
    const k = easeOut(lift);
    c.node.position.set(x + grab.x * (1 - k), y + grab.y * (1 - k) - this.L.d * 0.35 * k);
    this.setLift(c, k);
  }

  up(e) {
    const p = e.global;
    if (this.drag) {
      const { c, source } = this.drag;
      const target = this.dropTarget(source, p, { x: c.node.x, y: c.node.y });
      this.drag = null;
      const valid = this.myTurn() && target !== null && this.targetsOf(source).some((t) => String(t) === String(target));
      if (valid) {
        this.play(c, source, target, true);
      } else {
        this.travel(c, [this.slot(c.seat, c.where, c.index, c.count)], 0, { quick: true });
        if (target !== null && String(target) !== String(source)) this.cb.onInvalid(this.match.state.bar[this.me] && source !== 'bar');
      }
      this.drawHighlights();
      return;
    }
    if (!this.press) return;
    const where = this.press.where;
    this.press = null;
    this.tap(where);
  }

  isBlot(where) {
    const v = this.match.state.points[where];
    return typeof where === 'number' && Math.abs(v) === 1 && (v > 0 ? 0 : 1) !== this.me;
  }

  tap(where) {
    if (this.selected !== null && this.targetsOf(this.selected).some((t) => String(t) === String(where))) {
      const from = this.selected;
      const c = this.topOf(from);
      this.selected = null;
      this.play(c, from, where, false);
      return;
    }
    if (where !== 'off' && this.topOf(where)) {
      if (!this.targetsOf(where).length) {
        this.cb.onInvalid(this.match.state.bar[this.me] && where !== 'bar', true);
        this.selected = null;
      } else {
        this.selected = String(this.selected) === String(where) ? null : where;
      }
    } else {
      if (this.selected !== null && !this.cb.getAssist()) this.cb.onInvalid(false);
      this.selected = null;
    }
    // Seçili pul biraz kalkık durur
    for (const c of this.checkers[this.me]) {
      if (!this.isDragged(c) && !this.tweens.some((t) => t.c === c)) this.setLift(c, 0);
    }
    if (this.selected !== null) {
      const top = this.topOf(this.selected);
      if (top) this.setLift(top, 0.45);
    }
    this.drawHighlights();
  }

  // Sunucu hamleyi reddetti: her şey son bilinen duruma döner
  revert() {
    this.pending = null;
    this.drag = null;
    if (this.match) this.snap();
  }

  // ── Her kare ──────────────────────────────────────────────────────────
  tick(ms) {
    this.time += ms;
    // Vurgular hafifçe nabız gibi atar
    this.highlights.alpha = 0.75 + Math.sin(this.time / 220) * 0.25;
    if (this.drag && this.drag.lift < 1 && this.drag.x !== undefined) {
      this.drag.lift = Math.min(1, this.drag.lift + ms / 110);
      this.followDrag();
    }
    const done = [];
    for (const tw of this.tweens) {
      tw.t += ms;
      if (tw.t < 0) continue;
      const t = Math.min(tw.t, tw.total);
      let acc = 0;
      for (const leg of tw.legs) {
        if (t <= acc + leg.time || leg === tw.legs[tw.legs.length - 1]) {
          const k = (tw.quick ? easeOut : ease)(Math.min(1, (t - acc) / leg.time));
          tw.c.node.position.set(leg.a.x + (leg.b.x - leg.a.x) * k, leg.a.y + (leg.b.y - leg.a.y) * k);
          break;
        }
        acc += leg.time;
      }
      // Kısa oturma: havadaki pul yere iner; normal hamle: kalkar, gider, iner
      this.setLift(tw.c, tw.quick ? tw.lift * (1 - t / tw.total) : Math.max(tw.lift * (1 - t / tw.total), Math.sin(Math.PI * (t / tw.total)) * 0.8));
      if (tw.t >= tw.total) done.push(tw);
    }
    if (done.length) {
      this.tweens = this.tweens.filter((tw) => !done.includes(tw));
      done.forEach((tw) => tw.onDone());
    }
    // Zar atışı
    const L = this.L;
    for (const die of this.dice || []) {
      const th = die.throwing;
      if (!th) continue;
      th.t += ms;
      if (th.t < 0) {
        die.node.visible = false;
        continue;
      }
      die.node.visible = true;
      const p = Math.min(1, th.t / th.time);
      const k = easeOut(p);
      const { x, y, angle } = die.target;
      die.node.position.set(th.from.x + (x - th.from.x) * k, th.from.y + (y - th.from.y) * k);
      // Sekme: yükseklik giderek azalan zıplamalar
      const height = Math.abs(Math.sin(p * Math.PI * 2.6)) * (1 - p) ** 1.6;
      die.node.scale.set(1 + height * 0.35);
      die.shadow.position.set(L.die * (0.1 + height * 0.5), L.die * (0.14 + height * 0.7));
      const rot = angle + th.spin * (1 - k);
      die.face.rotation = rot;
      die.half.rotation = rot;
      // Yuvarlanırken yüzü değişir, durmadan önce gerçek sayıya oturur
      if (p < 0.72 && Math.floor(th.t / 65) !== th.lastFlip) {
        th.lastFlip = Math.floor(th.t / 65);
        this.paintDieFace(die, 1 + Math.floor(Math.random() * 6));
      } else if (p >= 0.72 && !th.settled) {
        th.settled = true;
        this.paintDieFace(die, die.spec.value);
      }
      if (p >= 1) {
        die.throwing = null;
        die.node.scale.set(1);
        die.face.tint = die.look.tint;
        die.node.alpha = die.look.alpha;
      }
    }
  }

  detach() {
    this.observer?.disconnect();
    this.canvas.remove();
    this.drag = null;
    this.press = null;
  }

  destroy() {
    this.detach();
    this.app.destroy(true, { children: true, texture: true });
  }
}
