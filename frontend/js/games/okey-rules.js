// 101 Okey: ekranda canlı gösterim için kural yardımcıları (per geçerli mi, kaç puan, işlenir mi).
// ASIL DENETİM SUNUCUDADIR (backend app/games/okey101.py); bunlar yalnızca oyuncuya önceden bilgi verir.
// Taş numarası: renk * 26 + (sayı - 1) * 2 + kopya; 104 ve 105 sahte okey (sunucuyla aynı formül).
// DOM kullanmaz: node --test ile sınanır (frontend/tests/okey-rules.test.js).

export const ROWS = 2;
export const COLS = 15;
export const SLOTS = ROWS * COLS;
export const OPEN_MIN = 101;
export const PAIRS_MIN = 5;

export const realFace = (id) => [Math.floor(id / 26), Math.floor((id % 26) / 2) + 1];
export const isFake = (id) => id >= 104;
export const faceOf = (id, okey) => (isFake(id) ? [okey[0], okey[1]] : realFace(id));
export const isJoker = (id, okey) => !isFake(id) && realFace(id)[0] === okey[0] && realFace(id)[1] === okey[1];
export const sortKey = (id, okey) => {
  const [c, n] = faceOf(id, okey);
  return isJoker(id, okey) ? 1000 : c * 20 + n;
};

// Grup geçerli bir seri ya da takım mı? { kind: 'set' | 'run', value } ya da null
export function analyze(tiles, okey) {
  const size = tiles.length;
  if (size < 3 || new Set(tiles).size !== size) return null;
  const reals = tiles.filter((t) => !isJoker(t, okey)).map((t) => faceOf(t, okey));
  if (!reals.length) return null;
  const options = [];
  const numbers = new Set(reals.map((r) => r[1]));
  const colors = reals.map((r) => r[0]);
  if (size <= 4 && numbers.size === 1 && new Set(colors).size === colors.length) {
    options.push({ kind: 'set', value: reals[0][1] * size });
  }
  if (size <= 13 && new Set(colors).size === 1 && numbers.size === reals.length) {
    const lo = Math.min(...numbers);
    const hi = Math.max(...numbers);
    const start = Math.min(lo, 13 - size + 1);       // boşta kalan okeyler önce yukarı uzar
    if (hi - lo + 1 <= size && start >= 1 && start + size - 1 >= hi) {
      let value = 0;
      for (let n = start; n < start + size; n++) value += n;
      options.push({ kind: 'run', value });
    }
  }
  if (!options.length) return null;
  return options.sort((a, b) => b.value - a.value || (a.kind === 'set' ? -1 : 1))[0];
}

export function isPair(tiles, okey) {
  if (tiles.length !== 2 || tiles[0] === tiles[1]) return false;
  const [a, b] = tiles;
  if (isJoker(a, okey) || isJoker(b, okey)) return true;
  const fa = faceOf(a, okey);
  const fb = faceOf(b, okey);
  return fa[0] === fb[0] && fa[1] === fb[1];
}

// Taş yerdeki bu pere işlenebilir mi?
export function canAttach(meld, id, okey) {
  if (meld.kind === 'pair') return false;
  const joker = isJoker(id, okey);
  if (meld.kind === 'set') {
    if (meld.tiles.length >= 4) return false;
    if (joker) return true;
    const [c, n] = faceOf(id, okey);
    return n === meld.number && !meld.reps.some((r) => r[0] === c);
  }
  const start = meld.start;
  const end = start + meld.tiles.length - 1;
  if (joker) return end < 13 || start > 1;
  const [c, n] = faceOf(id, okey);
  return c === meld.color && (n === end + 1 || n === start - 1);
}

// Istakadaki dizilişe göre grup geçerli mi? Takımda sıra önemsiz; SERİDE taşlar sırayla durmalı
// (7-8-9 ya da 9-8-7; 7-9-8 seri sayılmaz). Okey bulunduğu yerdeki sayının yerine geçer.
// Değer de bu dizilişe göre hesaplanır (sunucu okeyi değeri en yüksek uca koyar; o yüzden burada
// gösterilen toplam sunucununkinden büyük olmaz).
export function analyzeInRack(tiles, okey) {
  const info = analyze(tiles, okey);
  if (!info || info.kind === 'set') return info;
  const size = tiles.length;
  const numbers = tiles.map((t) => (isJoker(t, okey) ? null : faceOf(t, okey)[1]));
  const runValue = (dir) => {
    let first = null;
    for (let i = 0; i < size; i++) {
      if (numbers[i] === null) continue;
      const f = numbers[i] - dir * i;
      if (first === null) first = f;
      else if (f !== first) return null;
    }
    const last = first + dir * (size - 1);
    if (Math.min(first, last) < 1 || Math.max(first, last) > 13) return null;
    return (size * (first + last)) / 2;
  };
  const values = [runValue(1), runValue(-1)].filter((v) => v !== null);
  return values.length ? { kind: 'run', value: Math.max(...values) } : null;
}

// Önerilen grubu ıstakaya koymadan önce sıraya diz: seride küçükten büyüğe (okey boşluğa), takımda renk sırası
export function orderGroup(ids, okey) {
  const info = analyze(ids, okey);
  if (!info || info.kind !== 'run') return [...ids];
  const reals = ids.filter((t) => !isJoker(t, okey));
  const jokers = ids.filter((t) => isJoker(t, okey));
  const nums = reals.map((t) => faceOf(t, okey)[1]);
  const size = ids.length;
  const start = Math.min(Math.min(...nums), 13 - size + 1);
  const byNumber = new Map(reals.map((t) => [faceOf(t, okey)[1], t]));
  const out = [];
  for (let n = start; n < start + size; n++) out.push(byNumber.has(n) ? byNumber.get(n) : jokers.pop());
  return out;
}

// Istakadaki gruplar: aynı sırada yan yana duran taşlar bir grup, araya boşluk girince yeni grup
export function rackGroups(rack, okey) {
  const groups = [];
  for (let r = 0; r < ROWS; r++) {
    let current = [];
    for (let c = 0; c <= COLS; c++) {
      const id = c < COLS ? rack[r * COLS + c] : null;
      if (id !== null && id !== undefined) current.push({ id, slot: r * COLS + c });
      else if (current.length) {
        groups.push(current);
        current = [];
      }
    }
  }
  return groups.map((g) => {
    const ids = g.map((x) => x.id);
    const slots = g.map((x) => x.slot);
    if (ids.length === 2 && isPair(ids, okey)) return { ids, slots, kind: 'pair', value: 0 };
    const info = analyzeInRack(ids, okey);
    return { ids, slots, kind: info ? info.kind : null, value: info ? info.value : 0 };
  });
}

// "Aç" tuşu ne indirir? Açmamışsa: per toplamı eşiği geçiyorsa perler, yoksa yeterli çift varsa çiftler.
// need = sunucunun söylediği eşik (katlamalı masada bir öncekinin bir fazlası).
export function openPlan(rack, { okey, opened, handSize, need = { per: OPEN_MIN, pair: PAIRS_MIN } }) {
  const groups = rackGroups(rack, okey);
  const pers = groups.filter((g) => g.kind === 'set' || g.kind === 'run');
  const pairs = groups.filter((g) => g.kind === 'pair');
  const perTotal = pers.reduce((sum, g) => sum + g.value, 0);
  let plan = null;
  if (opened === 'per' && pers.length) plan = { mode: 'per', groups: pers };
  else if (opened === 'pair' && pairs.length) plan = { mode: 'pair', groups: pairs };
  else if (!opened && perTotal >= need.per) plan = { mode: 'per', groups: pers };
  else if (!opened && pairs.length >= need.pair) plan = { mode: 'pair', groups: pairs };
  if (plan) {
    const used = plan.groups.reduce((sum, g) => sum + g.ids.length, 0);
    plan.keepsOne = handSize - used >= 1;
  }
  return { groups, pers, pairs, perTotal, plan };
}

// Önerilen gruplarla ıstakayı yeniden diz: gruplar arasında bir boşluk; sıra taşarsa alt sıraya; kalanlar sona
export function arrange(rack, groups, okey) {
  const hand = rack.filter((id) => id !== null);
  const used = new Set(groups.flat());
  const rest = hand.filter((id) => !used.has(id)).sort((a, b) => sortKey(a, okey) - sortKey(b, okey));
  const next = Array(SLOTS).fill(null);
  let pos = 0;
  for (const raw of groups) {
    const group = orderGroup(raw, okey);
    const col = pos % COLS;
    if (col + group.length > COLS && col > 0) pos = (Math.floor(pos / COLS) + 1) * COLS;
    for (const id of group) if (pos < SLOTS) next[pos++] = id;
    if (pos % COLS !== 0) pos += 1;
  }
  for (const id of rest) {
    if (pos < SLOTS && next[pos] === null) next[pos++] = id;
    else next[next.indexOf(null)] = id;
  }
  for (const id of hand) if (!next.includes(id)) next[next.indexOf(null)] = id;
  return next;
}

// Taşı yuvaya koy: yuva doluysa o sırada ilk boşluğa doğru kaydırarak araya sokar (gerçek ıstakadaki gibi)
export function placeInRack(rack, id, slot) {
  const next = [...rack];
  const from = next.indexOf(id);
  if (from === slot) return next;
  if (from >= 0) next[from] = null;
  if (next[slot] === null) {
    next[slot] = id;
    return next;
  }
  const rowStart = Math.floor(slot / COLS) * COLS;
  const rowEnd = rowStart + COLS - 1;
  let free = -1;
  for (let i = slot; i <= rowEnd; i++) if (next[i] === null) { free = i; break; }
  if (free >= 0) {
    for (let i = free; i > slot; i--) next[i] = next[i - 1];
  } else {
    for (let i = slot; i >= rowStart; i--) if (next[i] === null) { free = i; break; }
    if (free < 0) {
      const anywhere = next.indexOf(null);
      if (anywhere < 0) return [...rack];
      next[anywhere] = id;
      return next;
    }
    for (let i = free; i < slot; i++) next[i] = next[i + 1];
  }
  next[slot] = id;
  return next;
}

// Bütün bir peri (yan yana duran grubu) ıstakada taşı. lastSlot = grubun en sağdaki taşının bırakıldığı yuva;
// diğerleri onun soluna dizilir. Hedefte başka taşlar varsa aynı sırada boş yerlere itilir (gerçek ıstakadaki
// gibi araya sokulur). Sırada yer yoksa ıstaka değişmez.
export function placeGroupInRack(rack, ids, lastSlot) {
  const n = ids.length;
  if (!n || n > COLS) return [...rack];
  const next = rack.map((id) => (ids.includes(id) ? null : id));
  const row = Math.floor(lastSlot / COLS);
  const rowStart = row * COLS;
  const rowEnd = rowStart + COLS - 1;
  const rowTiles = next.slice(rowStart, rowEnd + 1).filter((id) => id !== null).length;
  if (rowTiles + n > COLS) return [...rack];
  let start = clamp(lastSlot - n + 1, rowStart, rowEnd - n + 1);
  // Hedef aralıktaki taşlar: önce sağdaki, sonra soldaki boş yuvalara itilir
  const displaced = [];
  for (let i = start; i < start + n; i++) {
    if (next[i] !== null) displaced.push(next[i]);
    next[i] = -1;                    // geçici: grubun yeri
  }
  for (const id of displaced) {
    let free = -1;
    for (let i = start + n; i <= rowEnd; i++) if (next[i] === null) { free = i; break; }
    if (free < 0) for (let i = start - 1; i >= rowStart; i--) if (next[i] === null) { free = i; break; }
    next[free] = id;
  }
  ids.forEach((id, i) => { next[start + i] = id; });
  return next;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}
