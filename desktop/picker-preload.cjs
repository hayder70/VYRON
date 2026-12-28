/* Runs beside a website, in a world of its own: the page cannot see or call any of this.
 * A real click on a large picture tells VYRON its address. Nothing else. */
const { ipcRenderer } = require('electron');

window.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.shiftKey) return;
    // Sites lay buttons over their pictures, so look at everything under the pointer.
    const picture = document
      .elementsFromPoint(event.clientX, event.clientY)
      .find((el) => el.tagName === 'IMG' && el.clientWidth >= 150 && el.clientHeight >= 120);
    const address = picture ? picture.currentSrc || picture.src : '';
    if (address && address.length < 20 * 1024 * 1024) ipcRenderer.send('vyron:picked', address);
  },
  true,
);
