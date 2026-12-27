/*
 * The only places VYRON ever contacts, and only when the person asks:
 * Open-Meteo for "live weather". Websites in the Web section open in the person's own browser.
 */
const { net, shell } = require('electron');

const getJson = (url) =>
  new Promise((resolve, reject) => {
    const request = net.request({ url, redirect: 'error' });
    const timer = setTimeout(() => {
      request.abort();
      reject(new Error('timed out'));
    }, 10000);
    request.on('response', (response) => {
      const parts = [];
      let size = 0;
      response.on('data', (part) => {
        size += part.length;
        if (size > 200000) request.abort();
        else parts.push(part);
      });
      response.on('end', () => {
        clearTimeout(timer);
        try {
          if (response.statusCode !== 200) throw new Error(String(response.statusCode));
          resolve(JSON.parse(Buffer.concat(parts).toString('utf8')));
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on('error', reject);
    request.end();
  });

async function cities(name) {
  if (typeof name !== 'string' || name.length < 2 || name.length > 60) return [];
  const data = await getJson(`https://geocoding-api.open-meteo.com/v1/search?count=6&language=en&format=json&name=${encodeURIComponent(name)}`);
  return (data.results || []).map((r) => ({ name: String(r.name).slice(0, 80), country: String(r.country || '').slice(0, 80), lat: Number(r.latitude), lon: Number(r.longitude) }));
}

async function sky(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const { current } = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m,is_day`);
  return { temp: Number(current.temperature_2m), code: Number(current.weather_code), wind: Number(current.wind_speed_10m), isDay: current.is_day === 1 };
}

/* A website: only http and https ever leave for the browser. */
async function openWeb(text) {
  try {
    const url = new URL(String(text));
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'Not a web address.';
    await shell.openExternal(url.href);
    return '';
  } catch {
    return 'Could not open it.';
  }
}

module.exports = { cities, sky, openWeb };
