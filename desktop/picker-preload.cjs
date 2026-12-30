/* Runs beside a website, in a world of its own: the page cannot see or call any of this.
 * It finds the picture under the mouse and, only after a real click, tells VYRON its address. */
const { ipcRenderer } = require('electron');

const arabic = process.argv.includes('--vyron-lang=ar');
let button = null;
let shown = null; // the picture the button stands for
let pointed = null; // the picture last right-clicked

const large = (r) => r.width >= 150 && r.height >= 120;

/* The largest version the page offers of a picture. */
function addressOf(img) {
  const offered = String(img.getAttribute('srcset') || '')
    .split(/,\s+/)
    .map((part) => part.trim().split(/\s+/))
    .filter(([url, size]) => url && size)
    .sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]))[0];
  try {
    return offered ? new URL(offered[0], document.baseURI).href : img.currentSrc || img.src;
  } catch {
    return img.currentSrc || img.src;
  }
}

/* Sites lay links and buttons over their pictures, and some pictures ignore the mouse altogether.
 * So: start at what is on top and widen until a picture under the pointer is inside it. */
function pictureAt(x, y) {
  const inside = [...document.images].filter((img) => {
    const r = img.getBoundingClientRect();
    return large(r) && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom && img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  });
  const under = document.elementsFromPoint(x, y).filter((el) => el !== button);
  // Only a link or cover about the size of the picture counts as the picture. A click on the dimmed
  // space around an opened picture is not a click on the pictures hidden behind it.
  const area = (r) => r.width * r.height;
  for (let node = under[0]; node; node = node.parentElement) {
    const found = inside.find((img) => (node === img || node.contains(img)) && (node === img || area(node.getBoundingClientRect()) <= area(img.getBoundingClientRect()) * 1.7));
    if (found) return { address: addressOf(found), rect: found.getBoundingClientRect() };
  }
  // A cover laid beside the picture, not around it: it is about the picture's size too.
  const top = under[0]?.getBoundingClientRect();
  const beside = top && inside.findLast((img) => area(top) <= area(img.getBoundingClientRect()) * 1.7);
  if (beside) return { address: addressOf(beside), rect: beside.getBoundingClientRect() };
  for (const el of under.slice(0, 3)) {
    const background = /^url\("(https:[^"]+)"\)/.exec(getComputedStyle(el).backgroundImage);
    if (background && large(el.getBoundingClientRect())) return { address: background[1], rect: el.getBoundingClientRect() };
  }
  return null;
}

function send(found) {
  if (!found?.address || found.address.length >= 20 * 1024 * 1024) return;
  const { x, y, width, height } = found.rect;
  ipcRenderer.send('vyron:picked', found.address, { x, y, width, height });
}

function showButton(found) {
  if (!found) {
    button?.remove();
    return;
  }
  if (!button) {
    button = document.createElement('div');
    button.setAttribute('data-vyron-button', '');
    button.textContent = arabic ? '⬇ استخدم الصورة' : '⬇ Use this picture';
    button.style.cssText = 'position:fixed;z-index:2147483647;padding:9px 16px;border-radius:999px;background:#ece0c8;color:#10121a;font:600 14px/1.2 "Segoe UI",sans-serif;box-shadow:0 4px 16px rgba(0,0,0,.45);cursor:pointer;user-select:none';
  }
  shown = found;
  button.style.left = `${Math.max(8, found.rect.left + 8)}px`;
  button.style.top = `${Math.max(8, found.rect.top + 8)}px`;
  if (!button.isConnected) document.documentElement.appendChild(button);
}

let waiting = false;
window.addEventListener(
  'mousemove',
  (event) => {
    if (waiting || !event.isTrusted || event.target === button) return;
    waiting = true;
    const { clientX, clientY } = event;
    requestAnimationFrame(() => {
      waiting = false;
      showButton(pictureAt(clientX, clientY));
    });
  },
  true,
);
window.addEventListener('scroll', () => button?.remove(), true);

// A press on our button belongs to us, not to the site underneath.
for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
  window.addEventListener(type, (event) => {
    if (button && event.target === button) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
}

window.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.shiftKey) return;
    if (button && event.target === button) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return send(shown);
    }
    if (event.target.closest?.('input, textarea, select, [contenteditable]')) return;
    send(pictureAt(event.clientX, event.clientY)); // VYRON asks what to do
  },
  true,
);

window.addEventListener('contextmenu', (event) => {
  if (event.isTrusted) pointed = pictureAt(event.clientX, event.clientY);
}, true);

/* From VYRON's menus: the right-clicked picture, or the largest one in view. */
ipcRenderer.on('vyron:take', (_event, which) => {
  if (which === 'pointed') return send(pointed);
  const seen = [...document.images]
    .map((img) => {
      const r = img.getBoundingClientRect();
      const width = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
      const height = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      return { img, area: large(r) && width > 0 && height > 0 && img.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) ? width * height : 0 };
    })
    .sort((a, b) => b.area - a.area)[0];
  if (seen?.area) send({ address: addressOf(seen.img), rect: seen.img.getBoundingClientRect() });
});
