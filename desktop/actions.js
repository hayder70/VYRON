const ar = new URLSearchParams(location.hash.slice(1)).get('lang') === 'ar';
const say = (en, arabic) => (ar ? arabic : en);
const $ = (s) => document.querySelector(s);
const button = (name) => $(`[data-choice="${name}"]`);
const label = (name, title, text) => {
  button(name).querySelector('b').textContent = title;
  button(name).querySelector('small').textContent = text;
};
document.documentElement.dir = ar ? 'rtl' : 'ltr';
$('#title').textContent = say('What would you like to do with this image?', 'ماذا تريد أن تفعل بهذه الصورة؟');
$('#preview').textContent = say('Loading…', 'جارٍ التحميل…');
label('workspace', say('Add to desktop workspace', 'أضفها على سطح المكتب'), say('A floating picture, held in memory. Not saved; gone when VYRON exits.', 'صورة عائمة محفوظة في الذاكرة فقط، تختفي عند الخروج.'));
label('edit', say('Edit image first', 'عدّلها أولاً'), say('Crop, turn, adjust, then decide. Nothing is saved yet.', 'قص وتدوير وضبط، ثم تقرر. لا شيء يُحفظ الآن.'));
label('close', say('Cancel', 'إلغاء'), say('Nothing is changed or saved.', 'لا يتغير ولا يُحفظ شيء.'));

let size = {};
let picture = '';

/* WEBP, AVIF and GIF cannot be a Windows wallpaper: a JPEG copy is made beside the original. */
function asJpeg() {
  if (/^data:image\/(jpeg|png);/.test(picture)) return undefined;
  const canvas = document.createElement('canvas');
  canvas.width = size.w;
  canvas.height = size.h;
  canvas.getContext('2d').drawImage(image, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.95);
}
const image = new Image();

window.vyronDesktop.capture('get').then((got) => {
  if (!got) return;
  if (!got.data) {
    $('#preview').textContent = say('This picture cannot be reached.', 'تعذّر الوصول إلى هذه الصورة.');
    return;
  }
  picture = got.data;
  $('#preview').textContent = '';
  $('#preview').style.backgroundImage = `url("${got.data}")`;
  $('#note').textContent = got.site ? say(`From ${got.site}`, `من ${got.site}`) : '';
  label('wallpaper', say('Set as wallpaper', 'اجعلها خلفية'), got.windows
    ? say('Downloads it to Pictures\\VYRON and sets it behind Windows and VYRON.', 'تُنزَّل إلى Pictures\\VYRON وتصبح خلفية ويندوز وVYRON.')
    : say('Downloads it to Pictures/VYRON and sets it behind VYRON.', 'تُنزَّل إلى Pictures/VYRON وتصبح خلفية VYRON.'));
  if (got.windows) {
    $('#position').hidden = false;
    $('#position span').textContent = say('Position', 'طريقة العرض');
    for (const [value, en, arabic] of [['fill', 'Fill', 'ملء'], ['fit', 'Fit', 'احتواء'], ['stretch', 'Stretch', 'تمديد'], ['center', 'Center', 'توسيط'], ['tile', 'Tile', 'تجانب'], ['span', 'Span (all screens)', 'امتداد على الشاشات']]) $('select').add(new Option(say(en, arabic), value));
  }
  image.onload = () => {
    size = { w: image.naturalWidth, h: image.naturalHeight };
    // A moment before the choices work, so a second click meant for the website cannot pick one.
    setTimeout(() => {
      for (const b of document.querySelectorAll('button.choice')) b.disabled = false;
      button('workspace').focus();
    }, 600);
  };
  image.src = got.data;
});

async function choose(name) {
  if (name === 'close') return window.vyronDesktop.capture('close');
  if (name === 'undo') {
    const ok = await window.vyronDesktop.capture('undo');
    $('#note').textContent = ok ? say('The earlier wallpaper is back.', 'عادت الخلفية السابقة.') : say('It could not be put back.', 'تعذّرت إعادتها.');
    button('wallpaper').hidden = true;
    return;
  }
  if (name === 'wallpaper') $('#note').textContent = say('Downloading and applying…', 'جارٍ التنزيل والتطبيق…');
  const done = await window.vyronDesktop.capture(name, name === 'wallpaper' ? { style: $('select').value, shown: asJpeg() } : size);
  if (name === 'workspace' && done && !done.ok) $('#note').textContent = say('Close one of the floating pictures first.', 'أغلق إحدى الصور العائمة أولاً.');
  if (name !== 'wallpaper' || !done) return;
  $('#note').textContent = done.ok
    ? say('Done. The original is in your Pictures folder, inside VYRON.', 'تم. الصورة الأصلية في مجلد الصور داخل VYRON.')
    : say('The wallpaper could not be set.', 'تعذّر تعيين الخلفية.');
  if (done.ok && done.windows) {
    const b = button('wallpaper');
    b.dataset.choice = 'undo';
    b.querySelector('b').textContent = say('Undo', 'تراجع');
    b.querySelector('small').textContent = say('Put the earlier Windows wallpaper back.', 'أعد خلفية ويندوز السابقة.');
    b.focus();
  }
}

for (const b of document.querySelectorAll('button.choice')) b.addEventListener('click', () => choose(b.dataset.choice));
addEventListener('keydown', (event) => {
  if (event.key === 'Escape') return void choose('close');
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  if (document.activeElement?.tagName === 'SELECT') return;
  event.preventDefault();
  const rows = [...document.querySelectorAll('button.choice:not(:disabled):not([hidden])')];
  const at = rows.indexOf(document.activeElement);
  rows[(at + (event.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length]?.focus();
});
