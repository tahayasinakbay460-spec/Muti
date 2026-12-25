// Panel → Animasyonlar: Lottie / SVGA dosyası yükle, önizle, ses ekle, hediyeye ve giriş efektine bağla.
// Asıl denetimi sunucu yapar (biçim, boyut, süre, içinde kod/dış adres var mı); burası kolaylık.
import { api } from '../api.js';
import { esc } from '../ui.js';
import { fileUrl, mountPreview } from '../fx/player.js';

const DISPLAY_LABELS = { fullscreen: 'Tam ekran', banner: 'Şerit (ortada küçük)' };
const formatOf = (file) => (/\.svga$/i.test(file.name) ? 'svga' : /\.webp$/i.test(file.name) ? 'webp' : 'lottie');
const kb = (bytes) => `${Math.max(1, Math.round(bytes / 1024))} KB`;
const seconds = (ms) => `${(ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} sn`;

export async function animationsPage(main, { toast, confirmTap }) {
  let stops = [];
  let animations = [];
  let pendingFile = null;

  const stopAll = () => { stops.forEach((stop) => stop()); stops = []; };

  async function preview(box, source) {
    try {
      stops.push(await mountPreview(box, source));
    } catch {
      box.innerHTML = '<small class="fx-preview-error">Önizlenemedi</small>';
    }
  }

  const options = (selected) => `<option value="">— CSS (animasyon yok)</option>${animations.map((a) => `
    <option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(a.name)}${a.is_active ? '' : ' (pasif)'}</option>`).join('')}`;

  function card(a) {
    return `
      <div class="card anim-card" data-anim="${a.id}">
        <div class="anim-preview" data-preview></div>
        <input class="input" data-field="name" value="${esc(a.name)}" maxlength="60" />
        <div class="anim-row">
          <select class="input" data-field="display">${Object.entries(DISPLAY_LABELS).map(([id, label]) => `<option value="${id}" ${a.display === id ? 'selected' : ''}>${label}</option>`).join('')}</select>
          <label class="anim-check"><input type="checkbox" data-field="is_active" ${a.is_active ? 'checked' : ''} /> Aktif</label>
        </div>
        <small class="anim-meta">${{ svga: 'SVGA', webp: 'WebP' }[a.format] || 'Lottie'} · ${seconds(a.duration_ms)} · ${a.width}×${a.height} · ${kb(a.size_bytes)}<br>
          ${a.used_by_gifts} hediye · ${a.used_by_items} giriş efekti</small>
        <div class="anim-sound">${a.sound_url
          ? `<audio controls preload="none" src="${esc(fileUrl(a.sound_url))}"></audio><button class="btn btn-sm" data-remove-sound>Sesi kaldır</button>`
          : '<label class="btn btn-sm">🔊 Ses ekle (mp3)<input type="file" accept=".mp3,audio/mpeg" data-sound hidden /></label>'}</div>
        <div class="anim-row">
          <button class="btn btn-sm" data-save>Kaydet</button>
          <label class="btn btn-sm">Dosyayı değiştir<input type="file" accept=".json,.svga,.webp" data-replace hidden /></label>
          <button class="btn btn-sm btn-danger" data-delete>Sil</button>
        </div>
      </div>`;
  }

  async function render() {
    stopAll();
    const [list, gifts, effects] = await Promise.all([api.adminAnimations(), api.adminGifts(), api.adminEntryEffects()]);
    animations = list;
    main.innerHTML = `
      <div class="card anim-upload">
        <h2>Yeni animasyon <small>Lottie (.json) ya da SVGA 2.x (.svga) ya da hareketli WebP (.webp) · en fazla 3 MB, 10 sn</small></h2>
        <form id="anim-form" class="anim-upload-grid">
          <div class="anim-preview" id="new-preview"><small>Dosya seçince burada oynar</small></div>
          <div class="anim-upload-fields">
            <label class="btn">📁 Dosya seç<input type="file" accept=".json,.svga,.webp" name="file" hidden /></label>
            <input class="input" name="name" placeholder="Ad (ör. Altın taç)" maxlength="60" required />
            <select class="input" name="display">${Object.entries(DISPLAY_LABELS).map(([id, label]) => `<option value="${id}">${label}</option>`).join('')}</select>
            <label class="field-label">Ses (isteğe bağlı, mp3, en fazla 600 KB)<input type="file" accept=".mp3,audio/mpeg" name="sound" /></label>
            <button class="btn btn-primary" type="submit">Yükle</button>
            <p class="anim-hint">Ücretsiz Lottie: lottiefiles.com (lisansı "Lottie Simple License" olanlar ticari kullanımda serbest).
              İçinde "expression" (kod) ya da dış dosyaya bağlı görsel olan animasyonlar kabul edilmez.</p>
          </div>
        </form>
      </div>

      <div class="anim-grid">${animations.map(card).join('') || '<div class="card"><small>Henüz animasyon yok.</small></div>'}</div>

      <div class="grid grid-2 anim-bindings">
        <div class="card table-wrap"><h2>Hediyeler <small>hangi animasyonu oynatsın</small></h2><table>
          <thead><tr><th>Hediye</th><th class="num">Fiyat</th><th>Animasyon</th></tr></thead>
          <tbody>${gifts.map((g) => `<tr><td>${g.emoji} <b>${esc(g.name)}</b></td><td class="num">${g.price}</td>
            <td><select class="input" data-bind-gift="${g.id}">${options(g.animation_id)}</select></td></tr>`).join('')}</tbody></table>
          <p class="anim-hint">Animasyonu olmayan hediye eskisi gibi CSS ile oynar (fiyatına göre küçük / orta / tam ekran).</p></div>
        <div class="card table-wrap"><h2>Giriş efektleri</h2><table>
          <thead><tr><th>Efekt</th><th>Animasyon</th></tr></thead>
          <tbody>${effects.map((e) => `<tr><td>${esc(e.emoji)} <b>${esc(e.name)}</b>${e.is_active ? '' : ' <span class="tag">ödül/VIP</span>'}</td>
            <td><select class="input" data-bind-effect="${e.id}">${options(e.animation_id)}</select></td></tr>`).join('')}</tbody></table></div>
      </div>`;
    main.querySelectorAll('[data-anim]').forEach((el) => {
      const a = animations.find((x) => x.id === Number(el.dataset.anim));
      preview(el.querySelector('[data-preview]'), { format: a.format, url: a.url });
    });
  }

  const busy = async (button, job) => {
    if (button) button.disabled = true;
    try {
      await job();
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      if (button) button.disabled = false;
    }
  };

  main.onchange = async (event) => {
    const input = event.target;
    // Yeni dosya seçildi: yüklemeden önce önizle
    if (input.name === 'file' && input.form?.id === 'anim-form') {
      pendingFile = input.files[0] || null;
      const box = main.querySelector('#new-preview');
      if (!pendingFile) return;
      const nameInput = input.form.elements.name;
      if (!nameInput.value) nameInput.value = pendingFile.name.replace(/\.(json|svga|webp)$/i, '').slice(0, 60);
      await preview(box, { format: formatOf(pendingFile), file: pendingFile });
      return;
    }
    const cardEl = input.closest('[data-anim]');
    if (cardEl && input.dataset.sound !== undefined && input.files[0]) {
      await busy(null, async () => {
        await api.adminSetAnimationSound(Number(cardEl.dataset.anim), input.files[0]);
        toast('Ses eklendi', 'success');
        await render();
      });
    } else if (cardEl && input.dataset.replace !== undefined && input.files[0]) {
      await busy(null, async () => {
        await api.adminReplaceAnimationFile(Number(cardEl.dataset.anim), input.files[0]);
        toast('Dosya değişti; odalarda yenisi oynar', 'success');
        await render();
      });
    } else if (input.dataset.bindGift) {
      await busy(null, async () => {
        await api.adminUpdateGift(Number(input.dataset.bindGift), { animation_id: input.value ? Number(input.value) : null });
        toast('Hediye animasyonu kaydedildi', 'success');
      });
    } else if (input.dataset.bindEffect) {
      await busy(null, async () => {
        await api.adminUpdateEntryEffect(Number(input.dataset.bindEffect), input.value ? Number(input.value) : null);
        toast('Giriş efekti kaydedildi', 'success');
      });
    }
  };

  main.onsubmit = async (event) => {
    if (event.target.id !== 'anim-form') return;
    event.preventDefault();
    const form = event.target;
    if (!pendingFile) return toast('Önce bir dosya seç', 'error');
    await busy(form.querySelector('[type="submit"]'), async () => {
      const created = await api.adminCreateAnimation(pendingFile, form.elements.name.value.trim(), form.elements.display.value);
      const sound = form.elements.sound.files[0];
      if (sound) await api.adminSetAnimationSound(created.id, sound);
      pendingFile = null;
      toast('Animasyon yüklendi; aşağıdan bir hediyeye bağla', 'success');
      await render();
    });
  };

  main.onclick = async (event) => {
    const cardEl = event.target.closest('[data-anim]');
    if (!cardEl) return;
    const id = Number(cardEl.dataset.anim);
    const button = event.target.closest('button');
    if (button?.dataset.save !== undefined) {
      await busy(button, async () => {
        await api.adminUpdateAnimation(id, {
          name: cardEl.querySelector('[data-field="name"]').value.trim(),
          display: cardEl.querySelector('[data-field="display"]').value,
          is_active: cardEl.querySelector('[data-field="is_active"]').checked,
        });
        toast('Kaydedildi', 'success');
        await render();
      });
    } else if (button?.dataset.removeSound !== undefined) {
      await busy(button, async () => { await api.adminRemoveAnimationSound(id); await render(); });
    } else if (button?.dataset.delete !== undefined) {
      if (!confirmTap(button)) return;
      await busy(button, async () => {
        await api.adminDeleteAnimation(id);
        toast('Silindi; bağlı hediyeler CSS animasyonuna döndü', 'success');
        await render();
      });
    }
  };

  await render();
  return stopAll;
}
