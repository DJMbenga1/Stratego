#!/usr/bin/env node
/* Sound Lab meter: renders every floor track (each level) and every proposed sound (each variant) offline in Chromium,
 * and the game's own sounds (js/audio.js) for reference, and prints loudness (LUFS, BS.1770), peak and length.
 *
 *   node tools/sound-lab/measure.js                 # everything
 *   node tools/sound-lab/measure.js --only clash    # tracks or sounds whose id or group starts with "clash"
 *   node tools/sound-lab/measure.js --game          # the game's sounds only
 *   node tools/sound-lab/measure.js --secs 30       # seconds of each track (default 40)
 *   node tools/sound-lab/measure.js --round 2        # only what round 2 made again
 *
 * Targets: music at −35 to −28 LUFS integrated (the menu loop plays at about −31 in the game; the Map level near −33
 * so effects read over it), each level no quieter than the one below and at most 3 LU louder; effects at a momentary
 * peak (loudest 100 ms) between −46 and −20 LUFS (the game's sounds today run −50 to −25: a tick near −42, a move near
 * −35, the boom −25), peaks under −6 dBFS, and no longer than they say. Each line also gives what a phone speaker keeps
 * (ph: the loudness above 250 Hz) and the highs (hi: above 2 kHz); music must keep all but 6 LU on a phone, its highs
 * 20 LU under the whole and rising no faster than it level to level, an effect all but 9 LU on a phone. A line that
 * misses one ends with a mark. */
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const only = opt('--only'), secs = +(opt('--secs') || 40), gameOnly = args.includes('--game'), jsonOut = opt('--json'), round = +(opt('--round') || 0);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(path.join(__dirname, 'index.html')).href);
  const out = { tracks: [], sounds: [], game: [] };
  const fmt = (x, w) => (Number.isFinite(x) ? x.toFixed(1) : '-inf').padStart(w || 6);

  if (!gameOnly) {
    const tracks = await page.evaluate(() => Lab.tracks.map(t => ({ id: t.id, floor: t.floor, round: t.round })));
    for (const t of tracks) {
      if (only && !t.id.startsWith(only)) continue;
      if (round && t.round !== round) continue;
      const row = { id: t.id, levels: [] };
      for (let level = 0; level < 3; level++) {
        const m = await page.evaluate(async ([id, level, secs]) => Lab.measure(await Lab.render(Lab.tracks.find(x => x.id === id), secs, { level })), [t.id, level, secs]);
        row.levels.push(m);
      }
      out.tracks.push(row);
      const marks = [];
      row.levels.forEach((m, i) => {
        if (m.bad) marks.push(`L${i} NaN`);
        if (m.peakDb > -3) marks.push(`L${i} peak`);
        if (!(m.lufs >= -35 && m.lufs <= -28)) marks.push(`L${i} loudness`);
        if (i && m.lufs < row.levels[i - 1].lufs - 0.5) marks.push(`L${i} quieter than L${i - 1}`);
        if (i && m.lufs > row.levels[i - 1].lufs + 3) marks.push(`L${i} jumps`);
        // Owner, 8 Dec 2026: Floor VI could not be heard (its sound was all below a small speaker), Floor III's master
        // whined, Floor I's harpsichord tired the ear. Calibrated on those: a phone keeps all but 6 LU, the highs stay
        // 20 LU under the whole and rise no faster than it.
        if (m.phone < m.lufs - 6) marks.push(`L${i} thin on a phone`);
        if (m.bright > m.lufs - 20) marks.push(`L${i} bright`);
        // Highs under the −70 gate read −inf: count them as −70, so a dark map does not make every level above it whine.
        const hb = x => (Number.isFinite(x) ? Math.max(x, -70) : -70);
        if (i && hb(m.bright) - hb(row.levels[0].bright) > m.lufs - row.levels[0].lufs + 3 && hb(m.bright) > m.lufs - 30) marks.push(`L${i} whine`);
      });
      console.log(`${t.id.padEnd(22)} ${row.levels.map(m => `${fmt(m.lufs)} LUFS ${fmt(m.peakDb)} dBFS ph ${fmt(m.phone)} hi ${fmt(m.bright)}`).join(' | ')}${marks.length ? '   <- ' + marks.join(', ') : ''}`);
    }
    const sounds = await page.evaluate(() => Lab.sounds.map(s => ({ id: s.id, group: s.group, len: s.len || 1, round: s.round, variants: Object.keys(s.variants) })));
    for (const s of sounds) {
      if (only && !s.id.startsWith(only) && !s.group.startsWith(only)) continue;
      if (round && s.round !== round) continue;
      for (const v of s.variants) {
        const m = await page.evaluate(async ([id, v, len]) => Lab.measure(await Lab.render(Lab.sounds.find(x => x.id === id), len + 1.5, { variant: v })), [s.id, v, s.len]);
        const marks = [];
        if (m.bad) marks.push('NaN');
        if (m.peakDb > -6) marks.push('peak');
        if (!(m.momentary >= -46 && m.momentary <= -20)) marks.push('loudness');
        if (m.sounding > s.len + 0.35) marks.push(`rings ${m.sounding.toFixed(2)}s, says ${s.len}`);
        if (m.phoneM < m.momentary - 9) marks.push('thin on a phone');
        out.sounds.push(Object.assign({ id: s.id, v, group: s.group }, m));
        console.log(`${(s.group + ' ' + s.id + ' ' + v).padEnd(44)} ${fmt(m.momentary)} LUFS(m) ${fmt(m.peakDb)} dBFS ph ${fmt(m.phoneM)} hi ${fmt(m.brightM)} ${m.sounding.toFixed(2).padStart(5)}s${marks.length ? '   <- ' + marks.join(', ') : ''}`);
      }
    }
  }
  if (gameOnly || (!only && !round && !gameOnly)) {
    const src = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'audio.js'), 'utf8');
    const names = await page.evaluate(() => FD.Audio.names());
    for (const name of names) {
      const m = await page.evaluate(async ([src, name]) => {
        let made = null;
        const holder = { AudioContext: function () { made = new OfflineAudioContext(2, 48000 * 3, 48000); return made; } };
        new Function('self', src)(holder);
        holder.FD.Audio.play(name, { n: 3 });
        return Lab.measure(await made.startRendering());
      }, [src, name]);
      out.game.push(Object.assign({ name }, m));
      console.log(`game ${name.padEnd(38)} ${fmt(m.momentary)} LUFS(m) ${fmt(m.peakDb)} dBFS ${m.sounding.toFixed(2).padStart(5)}s`);
    }
  }
  if (errors.length) { console.log('\nPage errors:'); for (const e of errors) console.log('  ' + e); }
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(out, null, 1));
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})();
