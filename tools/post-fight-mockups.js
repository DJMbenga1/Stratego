'use strict';
/* Post-fight screen mock-ups (owner, 9 Dec 2026: the end card "feels like a prototype"; options asked for).
 * Plays a Floor II fight to a won end in the real game (Chromium through Playwright), then lays each option over it
 * with the game's own skin (--sk-* frames, sprites, rank badges), so the options are seen in the game's look:
 *   A  The Despatch: the same card rebuilt from the kit (a feat title, the purse on two plates, a roll call of figures)
 *   B  The Reckoning: the purse counted line by line, each source on its own row (Bmid: half-way through the count)
 *   C  On the field: no card; a title over the lit board, the purse and the button in the action row under it
 *   D  The Trophy: the fight as an enamel card, its decisive soldier in the art window
 * Mock-ups only: the game is unchanged. node tools/post-fight-mockups.js [outdir] [option] */
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const R = path.resolve(__dirname, '..');
const Engine = require(R + '/js/engine.js');
const Run = require(R + '/js/run.js');
function setup(seed, win) {
  const run = Run.newRun({ seed, start: 'grandarmy' });
  run.act = 2; run.newFloor = false;
  for (const t of ['seer', 'runner', 'captain', 'sapper']) Run.addUnit(run, t);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id);
  Run.lockLineup(run); Run.beginFight(run);
  if (run.fight.game.turn === 'enemy') Run.enemyMove(run);
  const g = run.fight.game;
  const target = g.pieces.find(p => p.owner === (win ? 'enemy' : 'player') && p.type === 'banner');
  const side = win ? 'player' : 'enemy';
  const att = g.pieces.find(p => p.owner === side && p.alive && ['captain','runner','sapper','seer','martyr','assassin'].includes(p.type));
  for (const [dr,dc] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    const r = target.r+dr, c = target.c+dc;
    if (r<0||c<0||r>=g.rows||c>=g.cols) continue;
    const occ = g.pieces.find(p => p.alive && p.r===r && p.c===c);
    if (occ && occ.owner === target.owner) { occ.alive = false; }
    else if (occ) continue;
    att.r = r; att.c = c; break;
  }
  let k = 0; for (const p of g.pieces) if (p.owner==='enemy' && p.alive && p.type!=='banner' && p!==att && k<4) { p.alive=false; k++; }
  g.turnCount = 14;
  return { run, att, target };
}
const out = process.argv[2] || 'shots';
fs.mkdirSync(out, { recursive: true });
const only = process.argv[3] || '';

const CSS = String.raw`
.mk * { box-sizing: border-box; }
.mk .spr { image-rendering: pixelated; }
.mk-frame { border-style: solid; }
.mk-rk { position: absolute; right: -8px; bottom: -8px; width: 22px; height: 26px; image-rendering: pixelated;
  background: var(--sk-rks-grandarmy) calc(var(--n) * -22px) 0 / 220px 26px no-repeat; }
.mk-rk.big { width: 34px; height: 38px; right: -12px; bottom: -12px; background: var(--sk-rk-grandarmy) calc(var(--n) * -34px) 0 / 340px 38px no-repeat; }
.mk-tag { display: inline-flex; align-items: center; gap: 4px; padding: 0 5px; font: 400 11px/14px var(--title); text-transform: uppercase; letter-spacing: .04em;
  border-style: solid; border-width: var(--sk-tag-bone-bw); border-image: var(--sk-tag-bone); color: #f4ecd6; white-space: nowrap; }
.mk-tag.good { border-image: var(--sk-tag-good); color: #f4ffe8; }
.mk-tag.bad { border-image: var(--sk-tag-bad); color: #fff1ee; }
.mk-tag.eld { border-image: var(--sk-tag-eld); color: #fff4fd; }
.mk-tag.warn, .mk-tag.brass { border-image: var(--sk-tag-brass); color: #fff0bf; }
.mk-grat { display: inline-flex; align-items: center; gap: 4px; padding: 0 6px; font: 400 12px/16px var(--px); color: #23160a; white-space: nowrap;
  border-style: solid; border-width: var(--sk-grat-card-bw); border-image: var(--sk-grat-card); }
.mk-grat.rare { border-width: var(--sk-grat-card-brass-bw); border-image: var(--sk-grat-card-brass); }
.mk-orn { width: 46px; height: 18px; background: var(--sk-ornament) 0 0 / 46px 18px no-repeat; image-rendering: pixelated; }
.mk-h { font: 700 12px/1 var(--title); letter-spacing: .1em; text-transform: uppercase; color: var(--muted); margin: 0; display: flex; align-items: center; gap: 8px; }
.mk-h::after { content: ''; flex: 1; height: 2px; background: #3a3844; }
.mk-well { position: relative; width: 44px; height: 44px; display: grid; place-items: end center; padding-bottom: 2px;
  border-style: solid; border-width: var(--sk-art-win-bw); border-image: var(--sk-art-win); background: var(--sk-art-bg) 0 0 / 100% 100% no-repeat; }
.mk-well .spr { width: 32px; height: 32px; }
.mk-well.down .spr { opacity: .35; filter: grayscale(1); }
.mk-sold { display: grid; justify-items: center; gap: 4px; min-width: 52px; }
.mk-sold small { font: 400 11px/12px var(--px); color: var(--muted); white-space: nowrap; }
.mk kbd.hk { margin-left: 6px; }

/* ---------- A: The Despatch ---------- */
.endcard.mkA-host { display: grid; place-items: center; }
.mkA { width: min(100%, 540px); display: flex; flex-direction: column; gap: 12px; padding: 14px 18px 16px !important; background: #1f1e25; }
.mkA-head { display: grid; justify-items: center; gap: 6px; }
.mkA-title { display: grid; justify-items: center; gap: 2px; padding: 8px 34px 8px; border-style: solid; border-width: var(--sk-feat-you-bw); border-image: var(--sk-feat-you); }
.mkA-title b { font: 700 34px/1 var(--title); text-transform: uppercase; letter-spacing: .06em; color: var(--amber-l); text-shadow: 0 3px 0 #2a1a08, 3px 0 0 var(--void), -3px 0 0 var(--void), 0 -3px 0 var(--void); }
.mkA-why { margin: 0; text-align: center; font-size: 14px; color: var(--ink); }
.mkA-why span { color: var(--dim); }
.mkA-purse { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.mkA-coin { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 2px 8px; padding: 6px 10px;
  border-style: solid; border-width: var(--sk-tag-brass-bw); border-image: var(--sk-tag-iron); }
.mkA-coin .spr { width: 32px; height: 32px; grid-row: span 2; }
.mkA-coin .k { font: 700 11px/1 var(--title); letter-spacing: .1em; color: var(--muted); }
.mkA-coin .v { grid-row: span 2; font: 700 26px/1 var(--title); color: var(--amber-l); }
.mkA-coin.san .v { color: var(--glow); }
.mkA-coin .n { font: 400 13px/1 var(--px); color: var(--ink); }
.mkA-roll { display: flex; flex-wrap: wrap; gap: 10px 6px; justify-content: center; }
.mkA-acc { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
.mkA-finds { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.mkA-finds li { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.mkA-finds .spr { width: 24px; height: 24px; }
.mkA-finds b { color: var(--amber-l); font-weight: 400; }
.mkA-foot { display: grid; grid-template-columns: 1.5fr 1fr; gap: 8px; padding-top: 4px; }

/* ---------- B: The Reckoning ---------- */
.endcard.mkB-host { display: grid; place-items: center; }
.mkB { width: min(100%, 520px); display: flex; flex-direction: column; gap: 10px; padding: 12px 18px 16px !important; background: #1f1e25; }
.mkB-plq { align-self: center; padding: 6px 28px; font: 700 30px/1 var(--title); letter-spacing: .08em; text-transform: uppercase; color: #1f1e25;
  border-style: solid; border-width: var(--sk-turn-you-bw); border-image: var(--sk-turn-you); }
.mkB-sub { text-align: center; font: 400 13px/1.2 var(--px); color: var(--muted); margin: -2px 0 2px; }
.mkB-sub b { color: var(--ink); font-weight: 400; }
.mkB-rows { display: grid; gap: 2px; }
.mkB-row { display: grid; grid-template-columns: 24px auto 1fr auto; align-items: center; gap: 8px; font-size: 14px; padding: 3px 6px; background: #24232b; }
.mkB-row:nth-child(even) { background: #1c1b21; }
.mkB-row .spr { width: 24px; height: 24px; }
.mkB-row .dots { height: 2px; align-self: center; margin-top: 6px; background: repeating-linear-gradient(90deg, #5a5664 0 2px, transparent 2px 6px); }
.mkB-row .val { font: 700 16px/1 var(--title); color: var(--amber-l); min-width: 46px; text-align: right; }
.mkB-row.san .val { color: var(--glow); }
.mkB-row.neg .val { color: var(--blood); }
.mkB-row.new { animation: none; outline: 2px solid var(--amber); outline-offset: -2px; }
.mkB-row.hid { visibility: hidden; }
.mkB-tot { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 4px; }
.mkB-sum { display: flex; align-items: center; gap: 8px; padding: 6px 10px; border-style: solid; border-width: var(--sk-panel-bw); border-image: var(--sk-panel); }
.mkB-sum.san { border-image: var(--sk-panel-foe); }
.mkB-sum .spr { width: 32px; height: 32px; }
.mkB-sum .k { font: 700 11px/1 var(--title); letter-spacing: .1em; color: var(--muted); display: block; margin-bottom: 4px; }
.mkB-sum .n { font: 700 22px/1 var(--title); color: var(--ink); }
.mkB-sum .n small { font: 400 13px/1 var(--px); color: var(--dim); }
.mkB-roll { display: flex; gap: 6px; justify-content: center; flex-wrap: wrap; }
.mkB-foot { display: grid; grid-template-columns: 1.5fr 1fr; gap: 8px; }
.mkB-skip { text-align: center; font: 400 11px/1 var(--px); color: var(--dim); }

/* ---------- C: On the field ---------- */
.mkC-hide { display: none !important; }
.housing .mkC-plq { position: absolute; z-index: 12; left: 50%; top: 12%; transform: translateX(-50%); display: grid; justify-items: center; gap: 4px; padding: 8px 36px 10px;
  border-style: solid; border-width: var(--sk-feat-you-bw); border-image: var(--sk-feat-you); white-space: nowrap; }
.housing .mkC-plq b { font: 700 34px/1 var(--title); text-transform: uppercase; letter-spacing: .06em; color: var(--amber-l); text-shadow: 0 3px 0 #2a1a08, 3px 0 0 var(--void), -3px 0 0 var(--void), 0 -3px 0 var(--void); }
.housing .mkC-plq span { font: 400 14px/1 var(--px); color: #f0d98c; }
.mkC-bar { display: flex; align-items: center; gap: 10px; width: 100%; }
.mkC-purse { display: flex; gap: 6px; }
.mkC-purse .mk-tag { font-size: 14px; line-height: 26px; padding: 0 10px 0 6px; gap: 6px; }
.mkC-purse .spr { width: 24px; height: 24px; }
.mkC-acc { display: flex; flex-wrap: nowrap; gap: 4px; overflow: hidden; }
.mkC-bar .btn { margin-left: auto; flex: none; min-width: 200px; }
.mkC-hudpop { position: absolute; z-index: 30; }
.housing .mkC-on { position: absolute; z-index: 11; transform: translate(-50%, -60%); }
.mkC-rtag { margin-left: auto; }

/* ---------- D: The Trophy ---------- */
.endcard.mkD-host { display: grid; place-items: center; }
.mkD-wrap { display: grid; justify-items: center; gap: 10px; }
.mkD { width: 340px; display: flex; flex-direction: column; gap: 8px; align-items: stretch; text-align: center; padding: 10px 14px 14px;
  border-style: solid; border-width: var(--sk-paper-bw); border-image: var(--sk-card-plain-rare); color: var(--pink); background: none; }
.mkD-ribbon { display: flex; justify-content: space-between; align-items: center; }
.mkD-art { position: relative; height: 150px; display: flex; align-items: flex-end; justify-content: center; gap: 0; padding-bottom: 14px;
  border-style: solid; border-width: var(--sk-art-win-bw); border-image: var(--sk-art-win); background: var(--sk-art-bg) 0 0 / 100% 100% no-repeat; }
.mkD-art .hero { position: relative; }
.mkD-art .hero .spr { width: 96px; height: 96px; }
.mkD-art .foe { position: absolute; bottom: 14px; opacity: .45; }
.mkD-art .foe .spr { width: 48px; height: 48px; }
.mkD-art .foe.l { left: 26px; } .mkD-art .foe.r { right: 26px; }
.mkD h3 { margin: 0; font: 700 20px/1.1 var(--title); text-transform: uppercase; color: var(--amber-l); letter-spacing: .04em; }
.mkD .who { margin: -4px 0 0; font-size: 13px; color: var(--muted); }
.mkD-purse { display: flex; gap: 6px; justify-content: center; }
.mkD-purse .mk-tag { font-size: 13px; line-height: 20px; padding: 0 8px; }
.mkD-purse .spr { width: 16px; height: 16px; }
.mkD-roll { display: flex; justify-content: center; gap: 2px; }
.mkD-roll .mk-well { width: 34px; height: 34px; }
.mkD-roll .mk-well .spr { width: 24px; height: 24px; }
.mkD-acc { display: grid; gap: 3px; text-align: left; font-size: 13px; color: #e2c8a4; }
.mkD-acc div { display: flex; gap: 6px; align-items: center; }
.mkD-acc div::before { content: ''; width: 10px; height: 10px; background: var(--sk-grat-pip) 0 0 / 10px 10px no-repeat; image-rendering: pixelated; }
.mkD-foot { display: flex; gap: 8px; }
.mkD-foot .btn { min-width: 180px; }

/* phone */
@media (max-width: 600px) {
  .mkA, .mkB { padding: 10px 10px 12px !important; gap: 8px; }
  .mkA-title b { font-size: 26px; } .mkA-coin .v { font-size: 20px; } .mkA-purse { gap: 6px; } .mkA-coin { padding: 4px 6px; gap: 2px 6px; }
  .mkA-roll .mk-sold:nth-child(n+6) { display: none; }
}
`;

async function base(page) {
  await page.goto('file://' + R + '/index.html');
  const { run, att, target } = setup(7, true);
  await page.evaluate(r => localStorage.setItem('facedown.run', JSON.stringify(r)), run);
  await page.reload();
  await page.click('[data-act="continue"]');
  await page.waitForTimeout(800);
  await page.click(`.cell[data-r="${att.r}"][data-c="${att.c}"]`);
  await page.click(`.cell[data-r="${target.r}"][data-c="${target.c}"]`);
  await page.waitForSelector('.endcard', { timeout: 10000 });
  await page.waitForTimeout(2600);
  await page.evaluate(css => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const FD = window.FD, C = FD.Content, Eng = FD.Engine;
    const U = n => FD.Sprites.url(n);
    const img = (n, cls = '') => `<img class="spr ${cls}" src="${U(n)}" alt="">`;
    const byRank = {}; for (const t of Eng.TYPES) if (Eng.INFO[t].mover) (byRank[Eng.INFO[t].rank] = byRank[Eng.INFO[t].rank] || []).push(t);
    const T = r => byRank[r][0];
    const name = t => C.name('player', t);
    const fig = (t, cls = '') => `<span class="mk-well ${cls}">${img('pp_grandarmy_' + t)}<span class="mk-rk" style="--n:${Eng.INFO[t].rank}"></span></span>`;
    const quirk = Object.values(C.QUIRKS).find(q => q.name && !q.only && q.name.length < 16) || { name: 'Steady Aim' };
    window.MK = { img, fig, T, name, quirk: quirk.name, byRank };
  }, CSS);
}

const OPTIONS = {
  // A: The Despatch: the same card, rebuilt from the kit.
  A: () => {
    const { img, fig, T, name, quirk } = window.MK;
    const roll = [
      [7, 'down', '<span class="mk-tag bad">Down</span>'],
      [6, '', '<span class="mk-tag brass">2 kills</span>'],
      [4, '', '<small>1 kill</small>'],
      [3, 'down', '<span class="mk-tag bad">Down</span>'],
      [3, '', '<small>held</small>'],
      [2, '', '<small>1 kill</small>'],
      [1, '', '<span class="mk-tag good">Learned</span>'],
    ];
    const host = document.querySelector('.endcard'); host.className = 'endcard mkA-host';
    host.innerHTML = `<div class="box mk mkA" role="dialog">
      <div class="mkA-head"><div class="mkA-title"><b>Victory</b><span class="mk-orn"></span></div>
      <p class="mkA-why">You seized the Volume. <span>The Drying Hides · 14 turns</span></p></div>
      <div class="mkA-purse">
        <div class="mkA-coin">${img('i_silver')}<span class="k">SILVER</span><span class="v">+22</span><span class="n">46 → 68</span></div>
        <div class="mkA-coin san">${img('i_sanity')}<span class="k">SANITY</span><span class="v">+4</span><span class="n">34 → 38 / 40</span></div>
      </div>
      <h3 class="mk-h">The roll call</h3>
      <div class="mkA-roll">${roll.map(([r, c, t]) => `<div class="mk-sold">${fig(T(r), c)}${t}</div>`).join('')}</div>
      <div class="mkA-acc"><span class="mk-grat rare">An upset: your 4 over their 6</span><span class="mk-grat">First blood: yours, round 3</span><span class="mk-grat">Longest chain: 3</span></div>
      <ul class="mkA-finds"><li>${img('pp_grandarmy_' + T(1))}<span>Your ${name(T(1))} learned <b>${quirk}</b>.</span></li>
      <li>${img('i_star')}<span>Your two fallen soldiers stand again for the next fight.</span></li></ul>
      <div class="mkA-foot"><button class="btn">Choose reward <kbd class="hk">⏎</kbd></button><button class="btn ghost">Review board <kbd class="hk">B</kbd></button></div>
    </div>`;
  },
  // B: The Reckoning: the purse counted line by line (shown at its end; mid-way with ?mid).
  B: (mid) => {
    const { img, fig, T } = window.MK;
    const rows = [
      ['i_silver', 'Victory', '+16', ''],
      ['r_grand_hunt', 'The Cape Hunt’s Game Book: every mover destroyed', '+6', ''],
      ['i_sanity', 'A win gives back', '+3', 'san'],
      ['i_sanity', 'Roll call: two or fewer fell', '+2', 'san'],
      ['i_skull', 'Your ' + window.MK.name(T(7)) + ' fell', '−1', 'san neg'],
    ];
    const host = document.querySelector('.endcard'); host.className = 'endcard mkB-host';
    const shown = mid ? 3 : rows.length;
    host.innerHTML = `<div class="box mk mkB" role="dialog">
      <div class="mkB-plq">Victory</div>
      <div class="mkB-sub"><b>You seized the Volume.</b> The Drying Hides · 14 turns</div>
      <h3 class="mk-h">The reckoning</h3>
      <div class="mkB-rows">${rows.map((r, i) => `<div class="mkB-row ${r[3]} ${i === shown - 1 && mid ? 'new' : ''} ${i >= shown ? 'hid' : ''}">${img(r[0])}<span>${r[1]}</span><span class="dots"></span><span class="val">${r[2]}</span></div>`).join('')}</div>
      <div class="mkB-tot">
        <div class="mkB-sum">${img('i_silver')}<div><span class="k">SILVER</span><span class="n">${mid ? '68' : '68'} <small>was 46</small></span></div></div>
        <div class="mkB-sum san">${img('i_sanity')}<div><span class="k">SANITY</span><span class="n">${mid ? '37' : '38'}<small>/40 · was 34</small></span></div></div>
      </div>
      <h3 class="mk-h">Standing</h3>
      <div class="mkB-roll">${[7, 6, 4, 3, 3, 2, 2, 1].map((r, i) => window.MK.fig(T(r), i === 0 || i === 3 ? 'down' : '')).join('')}</div>
      <div class="mkB-foot"><button class="btn" ${mid ? 'disabled style="opacity:.45"' : ''}>Choose reward <kbd class="hk">⏎</kbd></button><button class="btn ghost">Review board <kbd class="hk">B</kbd></button></div>
      ${mid ? '<div class="mkB-skip">Any key or click: the whole reckoning at once</div>' : ''}
    </div>`;
  },
  // C: On the field: no card. The board stays lit; a title card over it; the purse in the action column.
  C: () => {
    const { img, T } = window.MK;
    document.querySelector('.endcard').classList.add('mkC-hide');
    const hs = document.querySelector('.housing');
    hs.insertAdjacentHTML('beforeend', `<div class="mk mkC-plq"><b>Victory</b><span class="mk-orn"></span><span>You seized the Volume · 14 turns</span></div>`);
    // grat words on the board where things happened
    const cellAt = (r, c) => document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`);
    const pieceCell = document.querySelector('.cell .piece.you')?.closest('.cell');
    const acts = document.querySelector('.fight-acts');
    acts.innerHTML = `<div class="mk mkC-bar">
      <div class="mkC-purse"><span class="mk-tag brass">${img('i_silver')}+22 silver</span><span class="mk-tag eld">${img('i_sanity')}+4 sanity</span></div>
      <div class="mkC-acc"><span class="mk-grat rare">An upset: 4 over 6</span><span class="mk-grat">First blood</span><span class="mk-grat">Chain 3</span></div>
      <button class="btn">Choose reward <kbd class="hk">⏎</kbd></button></div>`;
    // HUD pops
    const stats = [...document.querySelectorAll('.hud .stat')];
    for (const [el, txt, cls] of [[stats[0], '+4', 'eld'], [stats[1], '+22', 'brass']]) {
      if (!el) continue; el.style.position = 'relative';
      el.insertAdjacentHTML('beforeend', `<span class="mk-tag ${cls}" style="position:absolute;left:50%;top:100%;transform:translate(-50%,4px);z-index:40;font-size:13px;line-height:18px">${txt}</span>`);
    }
    // the army rail: what each soldier did, tagged on its row head
    const heads = [...document.querySelectorAll('.armycol.you .rg-head')];
    const tagFor = ['<span class="mk-tag bad mkC-rtag">Down</span>', '<span class="mk-tag brass mkC-rtag">2 kills</span>', '<span class="mk-tag mkC-rtag">1 kill</span>', '<span class="mk-tag bad mkC-rtag">1 down</span>', '', '', '<span class="mk-tag good mkC-rtag">Learned</span>'];
    heads.forEach((h, i) => { if (tagFor[i]) { h.style.display = 'flex'; h.insertAdjacentHTML('beforeend', tagFor[i]); } });
    // the board is not dimmed
    document.querySelectorAll('.housing').forEach(h => h.classList.remove('dim', 'lost'));
  },
  // D: The Trophy: the fight as one of the game's cards, its hero in the art window.
  D: () => {
    const { img, fig, T, name } = window.MK;
    const host = document.querySelector('.endcard'); host.className = 'endcard mkD-host';
    host.innerHTML = `<div class="mk mkD-wrap"><div class="mkD">
      <div class="mkD-ribbon"><span class="mk-tag good">Victory</span><span class="mk-tag brass">Decisive</span></div>
      <div class="mkD-art"><span class="foe l">${img('e_' + 'banner')}</span><span class="hero">${img('pp_grandarmy_' + T(6))}<span class="mk-rk big" style="--n:6"></span></span></div>
      <h3>The Drying Hides</h3>
      <p class="who">Your ${name(T(6))} seized the Volume on turn 14.</p>
      <div class="mkD-purse"><span class="mk-tag brass">${img('i_silver')}+22 silver</span><span class="mk-tag eld">${img('i_sanity')}+4 sanity</span></div>
      <div class="mkD-acc"><div>An upset: your 4 over their 6</div><div>First blood: yours, round 3</div><div>Longest chain: 3</div></div>
      <div class="mk-h">Who stood</div>
      <div class="mkD-roll">${[7, 6, 4, 3, 3, 2, 2, 1].map((r, i) => fig(T(r), i === 0 || i === 3 ? 'down' : '')).join('')}</div>
    </div>
    <div class="mkD-foot"><button class="btn">Choose reward <kbd class="hk">⏎</kbd></button><button class="btn ghost">Review board <kbd class="hk">B</kbd></button></div></div>`;
  },
};

(async () => {
  const browser = await chromium.launch();
  const shots = [['A', 1400, 900], ['B', 1400, 900], ['Bmid', 1400, 900], ['C', 1400, 900], ['D', 1400, 900], ['A', 390, 844, 'phone']];
  for (const [id, w, h, tag] of shots) {
    if (only && !id.startsWith(only)) continue;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
    page.on('pageerror', e => console.log('ERR', e.message));
    await base(page);
    const key = id[0], mid = id === 'Bmid';
    await page.evaluate(`(${OPTIONS[key].toString()})(${mid})`);
    await page.mouse.move(2, 2);
    await page.waitForTimeout(400);
    if (tag === 'phone') await page.evaluate(() => document.querySelector('.endcard')?.scrollIntoView({ block: 'start' }));
    await page.screenshot({ path: `${out}/option-${id}${tag ? '-' + tag : ''}.png` });
    await page.close();
  }
  await browser.close();
})();
