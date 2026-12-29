const given = new URLSearchParams(location.hash.slice(1));
const locale = given.get('lang') === 'ar' ? 'ar' : 'en-US';
const timeZone = given.get('tz') || undefined;
const time = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone });
const date = new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric', timeZone });

document.getElementById('time').style.color = given.get('accent') || '';
document.querySelector('button').addEventListener('click', () => window.vyronDesktop.show());
addEventListener('hashchange', () => location.reload());

// Redraw once a minute, on the minute: nothing runs in between.
(function tick() {
  const now = new Date();
  document.getElementById('time').textContent = time.format(now);
  document.getElementById('date').textContent = date.format(now);
  setTimeout(tick, 60050 - (now.getTime() % 60000));
})();
