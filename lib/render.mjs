import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { buildSync } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { ROOT } from './data.mjs';

export function buildPage(data, out) { // one self-contained web page
  const js = buildSync({ entryPoints: [path.join(ROOT, 'src/app.js')], bundle: true, write: false, format: 'iife', minify: true }).outputFiles[0].text.replace(/<\/script/g, '<\\/script');
  const font = f => fs.readFileSync(path.join(ROOT, 'fonts', f)).toString('base64');
  const css = [['400', 'D-DIN.woff2'], ['700', 'D-DIN-Bold.woff2']].map(([w, f]) => `@font-face{font-family:"D-DIN";font-weight:${w};src:url(data:font/woff2;base64,${font(f)})}`).join('') + fs.readFileSync(path.join(ROOT, 'src/style.css'), 'utf8');
  const safe = JSON.stringify(data).replace(/</g, '\\u003c');
  fs.writeFileSync(out, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${data.title.replace(/[&<>]/g, '')}</title><style>${css}</style><div id="stage"></div><script>window.DATA=${safe}</script><script>${js}</script></html>`);
}
export function findBrowser() {
  const pf = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean), list = [process.env.CHROME_PATH,
    ...pf.flatMap(p => [`${p}/Google/Chrome/Application/chrome.exe`, `${p}/Microsoft/Edge/Application/msedge.exe`]),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
  const deep = (d, n) => { try { return fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (n ? deep(path.join(d, e.name), n - 1) : []) : /^(chrome|chrome\.exe|headless_shell)$/.test(e.name) ? [path.join(d, e.name)] : []); } catch { return []; } };
  for (const d of [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', path.join(os.homedir(), '.cache/ms-playwright'), path.join(os.homedir(), '.cache/puppeteer'), path.join(ROOT, '.cache')].filter(Boolean)) list.push(...deep(d, 4));
  const hit = list.find(p => p && fs.existsSync(p));
  if (!hit) throw new Error('No Chrome, Edge or Chromium found. Install one with:  npx @puppeteer/browsers install chrome@stable --path .cache');
  return hit;
}
async function findFfmpeg() {
  if (spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0) return 'ffmpeg';
  try { const f = (await import('ffmpeg-static')).default; if (f && fs.existsSync(f)) return f; } catch { /* not installed */ }
  throw new Error('ffmpeg is missing. Run "npm install" again, or install ffmpeg yourself.');
}
const launch = exe => puppeteer.launch({ executablePath: exe, headless: true, protocolTimeout: 300000, args: ['--force-color-profile=srgb', '--hide-scrollbars', '--allow-file-access-from-files', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])] });
async function open(exe, page) {
  const b = await launch(exe), p = await b.newPage(); p.on('pageerror', e => console.error('Page error:', e.message));
  await p.setViewport({ width: 1080, height: 1920 }); await p.goto(pathToFileURL(path.resolve(page)) + '?cap'); await p.waitForFunction('window.READY', { timeout: 90000 }); return { b, p };
}
export async function stills(page, times, out) {
  const { b, p } = await open(findBrowser(), page), info = await p.evaluate('({total:TOTAL,...INFO})'), shots = [];
  for (const t of times) { await p.evaluate(t => seek(t), t < 0 ? info.total + t : t); shots.push(await p.screenshot({ type: 'jpeg', quality: 92, encoding: 'base64' })); }
  if (shots.length === 1) fs.writeFileSync(out, Buffer.from(shots[0], 'base64'));
  else { const n = Math.min(8, shots.length), w = 324, h = 576; await p.setViewport({ width: n * (w + 6), height: Math.ceil(shots.length / n) * (h + 6) }); await p.setContent(`<body style="margin:0;background:#fff;display:flex;flex-wrap:wrap;gap:6px">${shots.map(s => `<img width=${w} height=${h} src="data:image/jpeg;base64,${s}">`).join('')}`); await p.screenshot({ path: out, type: 'jpeg', quality: 90 }); }
  await b.close(); return info;
}
export async function video(page, out, { fps = 60, jobs = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2))), onProgress = () => {} } = {}) {
  const exe = findBrowser(), ff = await findFfmpeg(), tabs = await Promise.all(Array.from({ length: jobs }, () => open(exe, page))), N = Math.round(await tabs[0].p.evaluate('TOTAL') * fps), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flight-')); let done = 0;
  const run = (args, feed) => new Promise((ok, no) => { const c = spawn(ff, ['-y', '-loglevel', 'error', ...args], { stdio: ['pipe', 'inherit', 'inherit'] }); c.on('error', no); c.on('close', k => k ? no(new Error(`ffmpeg stopped with code ${k}`)) : ok()); if (feed) feed(c.stdin).catch(no); else c.stdin.end(); });
  try {
    await Promise.all(tabs.map(({ p }, j) => run(['-f', 'image2pipe', '-framerate', fps, '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', path.join(dir, `${j}.mp4`)].map(String), async pipe => {
      for (let f = Math.floor(N * j / jobs), z = Math.floor(N * (j + 1) / jobs); f < z; f++) { await p.evaluate(t => seek(t), f / fps); const im = await p.screenshot({ type: 'jpeg', quality: 97, optimizeForSpeed: true }); if (!pipe.write(im)) await new Promise(r => pipe.once('drain', r)); onProgress(++done / N); } pipe.end();
    })));
    fs.writeFileSync(path.join(dir, 'list.txt'), tabs.map((_, j) => `file '${j}.mp4'`).join('\n'));
    await run(['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', '-movflags', '+faststart', out]);
  } finally { await Promise.all(tabs.map(t => t.b.close())); fs.rmSync(dir, { recursive: true, force: true }); }
}
