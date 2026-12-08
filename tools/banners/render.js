'use strict';
/* Writes every banner of tools/banners/banners.js to marketing/banners/<id>.png at its full size.
 * node tools/banners/render.js [--only <id>] [--out dir]
 * Chromium through Playwright (preinstalled in Claude Code cloud sessions; not a package dependency). The title's
 * lettering (Silkscreen) loads from Google Fonts. */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const args = {};
for (let i = 2; i < process.argv.length; i++) { const k = process.argv[i].replace(/^--/, ''); const v = process.argv[i + 1]; if (v && !v.startsWith('--')) { args[k] = v; i++; } else args[k] = true; }
const out = path.resolve(args.out || path.join(__dirname, '../../marketing/banners'));
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.join(__dirname, 'index.html') + (args.only ? '?only=' + args.only : ''));
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  const shots = await page.evaluate(() => [...document.querySelectorAll('canvas')].map(c => ({ id: c.id, url: c.toDataURL('image/png') })));
  for (const s of shots) {
    fs.writeFileSync(path.join(out, s.id + '.png'), Buffer.from(s.url.split(',')[1], 'base64'));
    console.log('wrote', path.relative(process.cwd(), path.join(out, s.id + '.png')));
  }
  await browser.close();
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
})();
