// Dönen dünya: coin yükleyen ülkeler (canvas 2D, kütüphane yok). Ülke rengi ve sütun, o ülkenin
// yüklediği coin'e göre büyür. Sürükleyince döner, üstüne gelince ülkenin toplamı görünür.
// Harita: assets/geo/world.json (Natural Earth, kamu malı).
const RAD = Math.PI / 180;
const SPIN = 0.09;          // saniyede radyan
let worldPromise = null;
const loadWorld = () => (worldPromise ||= fetch(new URL('../../assets/geo/world.json', import.meta.url)).then((r) => r.json()));

// Ortografik izdüşüm: dünyaya çok uzaktan bakıyormuş gibi. z > 0 = bize bakan yüz.
export function project(lon, lat, spin, tilt) {
  const a = lon * RAD + spin;
  const b = lat * RAD;
  const x = Math.cos(b) * Math.sin(a);
  const y0 = Math.sin(b);
  const z0 = Math.cos(b) * Math.cos(a);
  return [x, y0 * Math.cos(tilt) - z0 * Math.sin(tilt), y0 * Math.sin(tilt) + z0 * Math.cos(tilt)];
}

// rows: [{ country, coins }]; describe(row) → ipucu metni. Döner: { focus(kod), stop() }
export async function mountGlobe(canvas, tip, rows, describe) {
  const world = await loadWorld();
  const byCode = new Map(rows.filter((r) => world.points[r.country]).map((r) => [r.country, r]));
  const max = Math.max(1, ...[...byCode.values()].map((r) => r.coins));
  const weight = (r) => Math.sqrt(r.coins / max);      // karekök: küçük ülkeler de görünsün
  const context = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let spin = -35 * RAD;                                // Türkiye karşıda başlar
  let tilt = 28 * RAD;
  let target = null;
  let hovered = null;
  let drag = null;
  let frame = 0;
  let last = performance.now();
  let spots = [];

  function draw() {
    const ratio = Math.min(2, devicePixelRatio || 1);
    const size = canvas.clientWidth;
    if (canvas.width !== Math.round(size * ratio)) canvas.width = canvas.height = Math.round(size * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size, size);
    const c = size / 2;
    const r = size * 0.41;

    const glow = context.createRadialGradient(c, c, r * 0.95, c, c, r * 1.18);
    glow.addColorStop(0, 'rgba(80,190,255,.35)');
    glow.addColorStop(1, 'rgba(80,190,255,0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, size, size);
    const sea = context.createRadialGradient(c - r * 0.35, c - r * 0.4, r * 0.1, c, c, r);
    sea.addColorStop(0, '#1d4d7c');
    sea.addColorStop(1, '#081a33');
    context.fillStyle = sea;
    context.beginPath();
    context.arc(c, c, r, 0, 7);
    context.fill();

    context.lineWidth = 0.6;
    for (const shape of world.shapes) {
      const row = byCode.get(shape.c);
      context.fillStyle = row ? `hsl(43 95% ${32 + weight(row) * 30}%)` : '#2f5f74';
      context.strokeStyle = shape.c && shape.c === hovered ? '#fff' : 'rgba(8,26,51,.8)';
      for (const ring of shape.r) {
        context.beginPath();
        let visible = false;
        for (let i = 0; i < ring.length; i += 2) {
          let [x, y, z] = project(ring[i], ring[i + 1], spin, tilt);
          if (z > 0) visible = true;
          else {                                       // arkada kalan nokta ufuk çizgisine çekilir
            const d = Math.hypot(x, y) || 1;
            x /= d;
            y /= d;
          }
          if (i) context.lineTo(c + x * r, c - y * r);
          else context.moveTo(c + x * r, c - y * r);
        }
        if (visible) { context.closePath(); context.fill(); context.stroke(); }
      }
    }
    const shade = context.createRadialGradient(c - r * 0.4, c - r * 0.45, r * 0.3, c, c, r);
    shade.addColorStop(0, 'rgba(0,0,0,0)');
    shade.addColorStop(1, 'rgba(0,5,20,.55)');
    context.fillStyle = shade;
    context.beginPath();
    context.arc(c, c, r, 0, 7);
    context.fill();

    spots = [];
    for (const [code, row] of byCode) {
      const [x, y, z] = project(...world.points[code], spin, tilt);
      if (z < 0.05) continue;
      const tall = 1 + 0.05 + weight(row) * 0.2;       // yüzeyden dışarı doğru sütun
      const from = [c + x * r, c - y * r];
      const to = [c + x * r * tall, c - y * r * tall];
      context.strokeStyle = '#ffd98a';
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(...from);
      context.lineTo(...to);
      context.stroke();
      context.fillStyle = code === hovered ? '#fff' : '#ffc53d';
      context.beginPath();
      context.arc(...to, 3.5 + weight(row) * 4, 0, 7);
      context.fill();
      spots.push({ code, row, x: to[0], y: to[1] });
    }
    const spot = spots.find((s) => s.code === hovered);
    tip.hidden = !spot;
    if (spot) {
      tip.textContent = describe(spot.row);
      tip.style.left = `${spot.x}px`;
      tip.style.top = `${spot.y}px`;
    }
  }

  function tick(now) {
    const seconds = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (target) {
      const turn = Math.atan2(Math.sin(target[0] - spin), Math.cos(target[0] - spin));   // kısa yoldan dön
      spin += turn * Math.min(1, seconds * 4);
      tilt += (target[1] - tilt) * Math.min(1, seconds * 4);
    } else if (!drag && !hovered && !still) spin += SPIN * seconds;
    if (canvas.clientWidth) draw();
    frame = requestAnimationFrame(tick);
  }

  canvas.onpointerdown = (event) => { drag = [event.clientX, event.clientY]; target = null; canvas.setPointerCapture(event.pointerId); };
  canvas.onpointermove = (event) => {
    if (drag) {
      spin += (event.clientX - drag[0]) * 0.006;
      tilt = Math.max(-1.2, Math.min(1.2, tilt + (event.clientY - drag[1]) * 0.006));
      drag = [event.clientX, event.clientY];
      return;
    }
    const box = canvas.getBoundingClientRect();
    const near = spots.map((s) => [Math.hypot(s.x - event.clientX + box.left, s.y - event.clientY + box.top), s.code]).sort((a, b) => a[0] - b[0])[0];
    hovered = near && near[0] < 18 ? near[1] : null;
    if (!hovered) target = null;
  };
  canvas.onpointerup = canvas.onpointercancel = () => { drag = null; };
  canvas.onpointerleave = () => { hovered = null; target = null; };
  frame = requestAnimationFrame(tick);

  return {
    focus(code) {
      const point = world.points[code];
      if (!point) return;
      target = [-point[0] * RAD, point[1] * RAD];
      hovered = code;
    },
    stop: () => cancelAnimationFrame(frame),
  };
}
