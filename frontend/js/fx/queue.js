// Animasyon sırası (DOM'suz, test edilebilir saf mantık).
//
// Kurallar:
//  - Öncelik: büyük hediye (3) > giriş efekti (2) > orta hediye (1). Aynı öncelikte gelen sırayla.
//  - Kişinin KENDİ gönderdiği hediye kendi önceliğindeki herkesin önüne geçer (gönderdiğini hemen görsün).
//  - Sıra `maxSize`'ı aşarsa en düşük öncelikli, en yeni olmayan (en eski) öğe atılır: yoğun odada
//    animasyonlar dakikalarca birikip sohbetten kopmasın.
export const FX_PRIORITY = { big: 3, entry: 2, medium: 1 };

export function createFxQueue({ maxSize = 20 } = {}) {
  const items = [];
  let counter = 0;

  function push(item) {
    const entry = { ...item, priority: item.priority ?? 1, seq: (counter += 1), mine: Boolean(item.mine) };
    items.push(entry);
    items.sort(compare);
    while (items.length > maxSize) dropOne();
    return entry;
  }

  function compare(a, b) {
    if (a.priority !== b.priority) return b.priority - a.priority;
    if (a.mine !== b.mine) return a.mine ? -1 : 1;
    return a.seq - b.seq;
  }

  // En düşük öncelikli gruptaki, kendi hediyesi olmayan en eski öğe
  function dropOne() {
    let victim = -1;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.mine) continue;
      if (victim === -1 || item.priority < items[victim].priority
        || (item.priority === items[victim].priority && item.seq < items[victim].seq)) victim = i;
    }
    items.splice(victim === -1 ? items.length - 1 : victim, 1);
  }

  return {
    push,
    shift: () => items.shift(),
    clear: () => { items.length = 0; },
    get size() { return items.length; },
    peekAll: () => items.slice(),
  };
}
