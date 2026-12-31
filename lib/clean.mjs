// node lib/clean.mjs <FlightyExport.csv> <out.csv> [year]
// Copies an export without booking codes, seats, notes, tail numbers or internal IDs. Dates, routes, times and trip names stay in.
import fs from 'node:fs';
import { parseCSV, markTrips } from './data.mjs';
const [src, out, year] = process.argv.slice(2);
if (!src || !out) { console.log('Usage: node lib/clean.mjs <FlightyExport.csv> <out.csv> [year]'); process.exit(1); }
const keep = ['Date', 'Airline', 'Flight', 'From', 'To', 'Canceled', 'Diverted To', 'Gate Departure (Scheduled)', 'Gate Departure (Actual)', 'Gate Arrival (Scheduled)', 'Gate Arrival (Actual)', 'Aircraft Type Name'];
const rows = markTrips(parseCSV(fs.readFileSync(src, 'utf8')).rows);
const kept = rows.filter(r => !year || r.Date.startsWith(year)), q = v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
fs.writeFileSync(out, [keep.join(','), ...kept.flatMap((r, i) => [...(r.tripId && r.tripId !== kept[i - 1]?.tripId ? [q(r.trip || '-') + ','.repeat(keep.length - 1)] : []), keep.map(k => q(r[k] ?? '')).join(',')])].join('\n') + '\n');
console.log(`Saved ${kept.length} flights to ${out}`);
