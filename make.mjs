#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { load } from './lib/data.mjs';
import { buildPage, stills, video } from './lib/render.mjs';

const HELP = `Turn a Flighty export into an animated map of your year.

  node make.mjs <export.csv> [options]

  --year 2026        which year to show (default: the latest in the file)
  --units mi         mi or km (default: mi)
  --seconds 30       target length; quiet years run shorter, very busy ones longer
  --name "Bob"       puts a name in the title: "Bob’s 2026 flights"
  --title "..."      your own opening and closing title (default: "<year> in flights")
  --match-km 50000   scale distances to match the total in your Flighty Passport
  --fps 60           frames per second
  --out output       folder for the results
  --page-only        make the web page and skip the video
  --stills 1,5,-1    save a sheet of frames at these seconds instead of a video`;
try {
  const { values: o, positionals: [file] } = parseArgs({ args: process.argv.slice(2).map(a => a.replace(/^-name(?==|$)/, '--name')), allowPositionals: true, options: { year: { type: 'string' }, units: { type: 'string', default: 'mi' }, seconds: { type: 'string', default: '30' }, title: { type: 'string' }, name: { type: 'string' }, 'match-km': { type: 'string' }, fps: { type: 'string', default: '60' }, out: { type: 'string', default: 'output' }, 'page-only': { type: 'boolean' }, stills: { type: 'string' }, help: { type: 'boolean', short: 'h' } } });
  if (o.help || !file) { console.log(HELP); process.exit(file || o.help ? 0 : 1); }
  if (!['mi', 'km'].includes(o.units)) throw new Error('--units must be mi or km.');
  for (const k of ['seconds', 'fps', 'match-km']) if (o[k] !== undefined && !(+o[k] > 0)) throw new Error(`--${k} must be a number above 0.`);
  if (!fs.existsSync(file)) throw new Error(`Can't find ${file}`);
  const { skipped, ...d } = await load(file, { year: o.year, matchKm: +o['match-km'] || undefined });
  console.log(`${d.year}: ${d.flights.length} flights, ${Object.keys(d.airports).length} airports, ${Object.keys(d.logos).length} airlines`);
  for (const s of skipped) console.log(`  skipped ${s}`);
  const name = o.name?.trim();
  fs.mkdirSync(o.out, { recursive: true }); const base = path.join(o.out, `flights-${d.year}`), page = `${base}.html`;
  buildPage({ ...d, units: o.units, seconds: +o.seconds, title: o.title || (name ? `${name}’${/s$/i.test(name) ? '' : 's'} ${d.year} flights` : `${d.year} in flights`) }, page); console.log(`Web page: ${page}`);
  if (o.stills) { const i = await stills(page, o.stills.split(',').map(Number), `${base}.jpg`); console.log(`Frames: ${base}.jpg (${i.total.toFixed(1)}s long, ${i.views.length} views)`); if (process.env.DEBUG) console.log(JSON.stringify(i)); }
  else if (!o['page-only']) { let last = -1; const t0 = Date.now(); await video(page, `${base}.mp4`, { fps: +o.fps, onProgress: p => { const k = Math.floor(p * 10); if (k > last) { last = k; console.log(`  ${k * 10}%`); } } }); console.log(`Video: ${base}.mp4 (${Math.round((Date.now() - t0) / 1000)}s to make)`); }
} catch (e) { console.error(`\n${e.message}`); process.exit(1); }
