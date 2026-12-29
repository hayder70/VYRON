const $ = (s) => document.querySelector(s);
window.vyronDesktop.ref('get').then((got) => {
  if (!got) return;
  $('img').src = got.data;
  $('[data-op="source"]').hidden = !got.source;
  $('input').addEventListener('input', (event) => {
    const value = event.target.value / 100;
    // Windows makes the whole window see-through; elsewhere only the picture fades.
    if (got.windows) window.vyronDesktop.ref(value);
    else $('img').style.opacity = value;
  });
});
for (const b of document.querySelectorAll('button')) {
  b.addEventListener('click', async () => {
    const op = b.dataset.op;
    if (op === 'fill') return b.setAttribute('aria-pressed', $('img').classList.toggle('fill'));
    const result = await window.vyronDesktop.ref(op);
    if (op === 'pin') b.setAttribute('aria-pressed', result);
  });
}
addEventListener('keydown', (event) => event.key === 'Escape' && window.vyronDesktop.ref('close'));
