// Sohbet ekranının parmak hareketleri (Instagram gibi):
//   sola çek     → bütün mesajların saati sağdan görünür, bırakınca geri kapanır
//   basılı tut   → mesaj menüsü (bilgisayarda sağ tık)
// Dikey kaydırma tarayıcıya bırakılır (CSS touch-action: pan-y); biz yalnızca yatay harekete bakarız.
const MAX_REVEAL = 64;     // saatlerin sığdığı genişlik (px)
const START = 8;           // bundan az oynama hareket sayılmaz (parmak titremesi)
const HOLD_MS = 450;

export function attachThreadGestures(thread, onHold) {
  let start = null;        // { x, y, id, swiping }
  let holdTimer = null;
  let blockClick = false;  // çekme / basılı tutma bitince altındaki fotoğraf ya da link açılmasın

  const reveal = (px) => thread.style.setProperty('--reveal', px);
  const reset = () => {
    clearTimeout(holdTimer);
    thread.classList.remove('is-swiping');
    reveal(0);
    start = null;
  };

  const onDown = (event) => {
    blockClick = false;
    if (event.button) return;
    const row = event.target.closest('.msg-row');
    start = { x: event.clientX, y: event.clientY, swiping: false };
    if (!row) return;
    holdTimer = setTimeout(() => {
      reset();
      blockClick = true;
      navigator.vibrate?.(12);
      onHold(Number(row.dataset.id));
    }, HOLD_MS);
  };
  const onMove = (event) => {
    if (!start) return;
    const dx = start.x - event.clientX;
    const dy = Math.abs(event.clientY - start.y);
    if (!start.swiping) {
      if (Math.abs(dx) < START && dy < START) return;
      clearTimeout(holdTimer);
      if (dx < START || dy > dx) { if (dy >= START) start = null; return; }
      start.swiping = true;
      blockClick = true;
      thread.classList.add('is-swiping');
    }
    reveal(Math.max(0, Math.min(MAX_REVEAL, dx - START)));
  };
  const onMenu = (event) => {
    const row = event.target.closest('.msg-row');
    if (!row) return;
    event.preventDefault();
    if (event.pointerType === 'mouse') onHold(Number(row.dataset.id));   // dokunmatikte zaten zamanlayıcı açar
  };
  const onClick = (event) => {
    if (!blockClick) return;
    blockClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  thread.addEventListener('pointerdown', onDown);
  thread.addEventListener('contextmenu', onMenu);
  thread.addEventListener('click', onClick, true);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', reset);
  window.addEventListener('pointercancel', reset);
  return () => {
    clearTimeout(holdTimer);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', reset);
    window.removeEventListener('pointercancel', reset);
  };
}
