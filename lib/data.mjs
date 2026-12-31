// Reads a Flighty export (CSV) and returns only what the animation needs.
// Booking codes, seats, notes and tail numbers are never read past this file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8'));

export function parseCSV(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  text = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const head = rows.shift() || [];
  return { head, rows: rows.filter(r => r.length > 1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) };
}

// A row with only its first cell filled in is a trip name; it covers the flights below it. A name of "-" means those flights have no trip name.
const isDate = s => /^\d{4}-\d\d-\d\d/.test(s);
export function markTrips(rows) {
  let trip = '', tripId = 0; const flights = [];
  for (const r of rows) {
    const [first, ...rest] = Object.values(r);
    if (isDate(r.Date)) flights.push({ ...r, trip, tripId });
    else if (first.trim() && rest.every(v => !v.trim())) { trip = first.trim() === '-' ? '' : first.trim(); tripId++; }
  }
  return flights;
}

const offsetMin = (ms, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(ms).map(x => [x.type, +x.value]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms) / 60000);
};
function toUTC(local, tz) {
  const wall = Date.parse((local.length === 16 ? local + ':00' : local) + 'Z');
  // British Columbia stopped changing its clocks in March 2026; older time zone data doesn't know
  if (tz === 'America/Vancouver' && local >= '2026-03-08T03:00') return wall + 7 * 3600000;
  let ms = wall; for (let i = 0; i < 2; i++) ms = wall - offsetMin(ms, tz) * 60000;
  return ms;
}
const R = Math.PI / 180;
export function distanceKm(a, b) {
  const h = Math.sin((b.lat - a.lat) * R / 2) ** 2 + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin((b.lon - a.lon) * R / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.sqrt(h));
}

async function logo(code) {
  const local = path.join(ROOT, 'logos', `${code}.png`);
  if (fs.existsSync(local)) return 'data:image/png;base64,' + fs.readFileSync(local).toString('base64');
  try { // only the two-letter airline code is sent
    const r = await fetch(`https://pics.avs.io/al_square/240/240/${code}.png`, { signal: AbortSignal.timeout(8000) });
    if (r.ok && (r.headers.get('content-type') || '').startsWith('image/png')) {
      const b = Buffer.from(await r.arrayBuffer()); fs.mkdirSync(path.dirname(local), { recursive: true }); fs.writeFileSync(local, b); return 'data:image/png;base64,' + b.toString('base64');
    }
  } catch { /* fall through to a lettered tile */ }
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240"><rect width="240" height="240" fill="#6a4fc0"/><text x="120" y="158" text-anchor="middle" font-family="Arial" font-weight="700" font-size="108" fill="#fff">${code}</text></svg>`);
}

export async function load(file, { year, matchKm } = {}) {
  const { head, rows: all } = parseCSV(fs.readFileSync(file, 'utf8')), rows = markTrips(all);
  for (const h of ['Date', 'Airline', 'Flight', 'From', 'To']) if (!head.includes(h)) throw new Error(`This doesn't look like a Flighty export: the "${h}" column is missing.`);
  const AP = json('airports.json'), AL = json('airlines.json'), airports = {}, flights = [], skipped = [];
  // order by the real moment of departure: local clocks can run backwards across the date line
  const key = r => { const d = r['Gate Departure (Actual)'] || r['Gate Departure (Scheduled)'], tz = AP[r.From]?.[3]; return d && tz ? toUTC(d, tz) : Date.parse(d || r.Date); };
  const today = new Date().toISOString().slice(0, 10);
  // booked trips can already be in the export, so default to the latest year with a flown flight
  const years = [...new Set(rows.filter(r => r.Canceled !== 'true' && r.Date <= today).map(r => r.Date.slice(0, 4)))].sort();
  year = String(year || years.at(-1) || today.slice(0, 4));
  for (const r of rows.filter(r => r.Date.startsWith(year)).sort((a, b) => key(a) - key(b))) {
    const to = r['Diverted To'] || r.To, name = `${r.Date} ${r.Airline} ${r.Flight}`;
    if (r.Canceled === 'true') { skipped.push(`${name}: canceled`); continue; }
    if (r.Date > today) { skipped.push(`${name}: hasn't happened yet`); continue; }
    if (!AP[r.From] || !AP[to] || r.From === to) { skipped.push(`${name}: can't place ${r.From} to ${to}`); continue; }
    for (const k of [r.From, to]) { const [lat, lon, city] = AP[k]; airports[k] ??= { lat, lon, city }; }
    const dep = r['Gate Departure (Actual)'] || r['Gate Departure (Scheduled)'], arr = r['Gate Arrival (Actual)'] || r['Gate Arrival (Scheduled)'];
    const min = dep && arr && AP[r.From][3] && AP[to][3] ? Math.round((toUTC(arr, AP[to][3]) - toUTC(dep, AP[r.From][3])) / 60000) : 0;
    const km = distanceKm(airports[r.From], airports[to]);
    // no usable times: estimate from distance so the total isn't short
    flights.push({ trip: r.trip, tripId: r.tripId, date: r.Date, al: AL[r.Airline] || r.Airline, num: r.Flight, frm: r.From, to, km, min: min > 0 && min < 1500 ? min : Math.round(40 + km / 13.5) });
  }
  if (!flights.length) throw new Error(`No flown flights found for ${year}. This export has flights in: ${years.join(', ') || 'no year yet'}.`);
  const sum = flights.reduce((a, f) => a + f.km, 0), k = matchKm ? matchKm / sum : 1;
  for (const f of flights) f.km = +(f.km * k).toFixed(2);
  const logos = {}; await Promise.all([...new Set(flights.map(f => f.al))].map(async c => { logos[c] = await logo(c); }));
  return { year, flights, airports, logos, skipped };
}
