'use strict';
/* Tactics (docs/ENGINE_REWORK.md section 4, phase 2): cards with a prerequisite and an extra action, kept in run.tactics
 * and shown after the relics. The sixteen combo relics that became tactics keep their rules (js/combos.js, under the
 * same flags); a save that holds one holds the tactic; until the reward screens of phase 3 a tactic card comes beside
 * the relic cards of a relic win, an elite's spoils and a master's. Tactics and relics look different everywhere (the
 * owner, 10 Dec 2026): checked in the browser where Playwright is installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { pathToFileURL } = require('node:url');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');

const IDS = Object.keys(C.TACTICS);
const BUILDS = ['engine', 'champion', 'swarm', 'fortress', 'assassin', 'occultist'];
// The action relics that became tactics in phase 4, and the grant a side mod's rule gives where its name differs.
const CONVERTED = ['second_muster', 'watchmans_chalk', 'spearhead', 'killing_field', 'officers_guard', 'red_catalogue', 'last_will',
  'perfect_reading', 'blood_on_bayonet', 'generals_whistle', 'the_opening', 'peoples_army', 'officers_commission', 'fourth_regiment',
  'vengeance', 'breakthrough', 'chain_of_command', 'travelling_snare', 'unbroken_line', 'locksmiths_hand', 'common_man',
  'generals_last_order', 'living_perimeter', 'moving_fortress', 'perfect_specimen', 'reapers_ledger'];
const GRANT_OF = { bloodOnBayonet: 'bayonet' };

test('every tactic: a prerequisite and an action in the grammar, a flag of its own, a grant from a tactic, a stack line', () => {
  assert.ok(IDS.length >= 16);
  for (const id of IDS) {
    const T = C.TACTICS[id];
    assert.equal(T.id, id);
    assert.ok(T.tactic && T.action, id);
    assert.ok(!C.RELICS[id], id + ' is no relic');
    assert.match(T.text, /^When [^:]+: /, id + ' prints "When ...: ..."');
    assert.match(T.text, /maneuver|tactical action|go again/i, id + ' gives an action');
    assert.ok(C.TACTIC_RARITIES.includes(T.rarity), id);
    assert.ok(BUILDS.includes(T.build), id);
    assert.ok(T.lore && T.icon && T.name, id);
    if (T.flag && Engine.XFLAGS[T.flag] && Engine.XFLAGS[T.flag].group === 'combo') {
      assert.equal(T.mods[T.flag], 1, id);
      assert.equal(Engine.XFLAGS[T.flag].tactic, id, id);
      assert.equal(Engine.GRANT_SOURCES[T.flag].origin, 'tactic', id);
      assert.ok(C.FIRED[T.flag], id + ' has a report line');
    } else {
      // A relic that became a tactic (phase 4, docs/ENGINE_REWORK.md section 4): its rules read its
      // side mod, a base rule or a catalog flag, and every action it grants comes from a tactic.
      assert.ok(CONVERTED.includes(id), id + ' is a combo tactic or a converted relic');
      const mods = Object.keys(T.mods);
      assert.ok(mods.length && mods.every(k => T.mods[k] === 1), id);
      if (T.flag) assert.equal(Engine.XFLAGS[T.flag].group, 'catalog', id);
      const grants = mods.map(k => GRANT_OF[k] || k).filter(k => Engine.GRANT_SOURCES[k]);
      for (const g of grants) assert.equal(Engine.GRANT_SOURCES[g].origin, 'tactic', id + ': ' + g);
      if (id !== 'officers_commission') assert.ok(grants.length, id + ' grants an action');
    }
    assert.ok(/x3: /.test(T.stack.line(3)) && T.stack.line(3).startsWith(T.name), id);
    // No tactic reads sanity, a state of mind or a rite (docs/ENGINE_REWORK.md section 10.4).
    assert.ok(!/sanity|lucid|shaken|broken|rite/i.test(T.text), id);
  }
  assert.equal(C.TACTIC_ODDS.length >= C.ACTS.length, true);
  for (const row of C.TACTIC_ODDS) assert.equal(row.length, C.TACTIC_RARITIES.length);
});

test('a tactic held is a side mod, a copy each; no doubler doubles it; none while its flag is off', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  assert.deepEqual(run.tactics, ['close_order'], 'the Grand Army sets out with its own (test/starting-tactics.test.js)');
  Run.giveTactic(run, 'relay_baton');
  assert.equal(Run.effects(run).mods.relayBaton, 1);
  Run.giveTactic(run, 'relay_baton');
  assert.equal(Run.effects(run).mods.relayBaton, 2);
  Run.giveRelic(run, C.GLASS);
  assert.equal(Run.effects(run).mods.relayBaton, 2, 'the Twin Glass doubles relics, not tactics');
  assert.equal(C.relicEffects([], null, { relayBaton: 0 }, ['relay_baton']).mods.relayBaton, undefined);
  assert.equal(Run.giveTactic(run, 'no_such_tactic'), null);
});

test('a save that held a combo relic holds the tactic, a copy each, and a card that offered it offers the tactic', () => {
  const run = Run.newRun({ seed: 4, start: 'grandarmy' });
  delete run.tactics;
  run.relics.push('relay_baton', 'relay_baton', 'sabre_knot', 'parade_mace');
  run.screen = 'reward';
  run.pending = { options: [{ kind: 'relic', id: 'domino_box', lane: 'relic' }, { kind: 'relic', id: 'butchers_bill', lane: 'relic' }] };
  const back = Run.sanitize(JSON.parse(JSON.stringify(run)));
  assert.deepEqual(back.tactics.slice().sort(), ['relay_baton', 'relay_baton', 'sabre_knot']);
  assert.ok(!back.relics.includes('relay_baton') && !back.relics.includes('sabre_knot'));
  assert.ok(back.relics.includes('parade_mace'), 'the Parade Mace stays a relic');
  assert.deepEqual(back.pending.options.map(o => o.kind), ['tactic', 'relic']);
  assert.equal(Run.effects(back).mods.relayBaton, 2);
  // Loading again changes nothing.
  const again = Run.sanitize(JSON.parse(JSON.stringify(back)));
  assert.deepEqual(again.tactics, back.tactics);
  assert.deepEqual(again.relics, back.relics);
});

test('the tactic draw: its own dice, the floor\'s odds, a rarity up for elites and masters, what the army needs', () => {
  const run = Run.newRun({ seed: 9, start: 'grandarmy' });
  const state = run.rngState;
  const id = Run.tacticDraw(run, { affinity: true });
  assert.ok(C.TACTICS[id]);
  assert.equal(run.rngState, state, 'the descent\'s own dice are untouched');
  // The same descent, room and count of draws deal the same tactic.
  const twin = Run.newRun({ seed: 9, start: 'grandarmy' });
  assert.equal(Run.tacticDraw(twin, { affinity: true }), id);
  // A rarity asked for is dealt; rares come more often a rarity up.
  assert.equal(C.TACTICS[Run.tacticDraw(run, { rarity: 'rare' })].rarity, 'rare');
  const rares = up => { const r = Run.newRun({ seed: 21, start: 'grandarmy' }); let n = 0; for (let i = 0; i < 300; i++) if (C.TACTICS[Run.tacticDraw(r, { up })].rarity === 'rare') n++; return n; };
  assert.ok(rares(2) > rares(0), 'a master\'s card is a rarity up');
  // Sound the Alarm needs a trap in the roster.
  const bare = Run.newRun({ seed: 9, start: 'grandarmy' });
  bare.army = bare.army.filter(u => u.type !== 'mine');
  assert.ok(!Run.tacticOpen(bare, C.TACTICS.snare_flag));
  for (let i = 0; i < 200; i++) assert.notEqual(Run.tacticDraw(bare, {}), 'snare_flag');
  // Not on the screen twice.
  for (let i = 0; i < 50; i++) assert.notEqual(Run.tacticDraw(run, { not: ['relay_baton'] }), 'relay_baton');
});

test('an ordinary win\'s two tactics come on one card, and taking it keeps both (docs/ENGINE_REWORK.md 7.2)', () => {
  const run = Run.newRun({ seed: 6, start: 'grandarmy' });
  const win = Run.ordinaryOptions(run);
  const pair = win.find(o => o.kind === 'tactics');
  assert.equal(win.filter(o => o.kind === 'tactics' || o.kind === 'tactic').length, 1);
  assert.equal(pair.ids.length, 2);
  // An elite's and a master's relic choice holds relics alone: their tactics come at once.
  for (const kind of ['elite', 'boss']) assert.ok(Run.economySpoils(run, kind).every(o => o.kind === 'relic'), kind);
  run.screen = 'reward';
  run.pending = { options: win, victorySpoils: true, ordinary: true };
  const text = Run.chooseReward(run, win.indexOf(pair));
  for (const id of pair.ids) assert.match(text, new RegExp(C.TACTICS[id].name));
  assert.deepEqual(run.tactics, ['close_order'].concat(pair.ids));
});

test('a tactic plays in a descent\'s fight: its rule acts under its flag', () => {
  const run = Run.newRun({ seed: 5, start: 'grandarmy' });
  Run.giveTactic(run, 'relay_baton');
  const node = run.map.rows[0][0];
  node.kind = 'fight';
  Run.enterNode(run, node.id);
  Run.lockLineup(run);
  assert.equal(run.fight.game.mods.player.relayBaton, 1);
});

test('the skin draws a tactic apart from a relic: a cream order card with its corner cut, a socket of its own', () => {
  const src = require('fs').readFileSync(path.join(__dirname, '../js/skin.js'), 'utf8');
  for (const r of ['common', 'uncommon', 'rare']) assert.ok(src.includes('card-tactic-${r}') || src.includes('`card-tactic-${r}`'), r);
  assert.ok(src.includes("A['tac-socket']"));
  const css = require('fs').readFileSync(path.join(__dirname, '../css/style.css'), 'utf8');
  assert.ok(css.includes('.relic-btn.tactic-btn') && css.includes('.card.ck-tactic'));
});

let chromium = null;
try { ({ chromium } = require('playwright')); } catch (e) { chromium = null; }
const GAME_URL = process.env.STRATEGO_TEST_URL || pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

test('in the browser a tactic never looks like a relic: its own frame in the bar and on the cards, dark ink on cream', async t => {
  let browser = null;
  if (chromium) { try { browser = await chromium.launch(); } catch (e) { browser = null; } }
  if (!browser) return t.skip('Playwright or Chromium not installed');
  try {
    const run = Run.newRun({ seed: 6, start: 'grandarmy' });
    Run.giveRelic(run, 'lantern');
    Run.giveTactic(run, 'relay_baton'); Run.giveTactic(run, 'relay_baton'); Run.giveTactic(run, 'sabre_knot');
    run.screen = 'reward';
    run.pending = { options: [{ kind: 'relic', id: 'lantern', lane: 'relic' }, { kind: 'tactic', id: 'metronome', lane: 'tactic' }] };
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(saved => {
      localStorage.setItem('facedown.run', JSON.stringify(saved));
      localStorage.setItem('facedown.settings', JSON.stringify({ v: 2, anim: 'off', sound: false }));
    }, run);
    await page.goto(GAME_URL);
    await page.locator('[data-act="continue"]').click();
    await page.waitForSelector('.card.ck-tactic');
    const look = await page.evaluate(() => {
      const css = el => el && getComputedStyle(el);
      const relicBtn = document.querySelector('.hud .relic-btn:not(.tactic-btn)'), tacBtn = document.querySelector('.hud .tactic-btn[data-id="relay_baton"]');
      const relicCard = document.querySelector('.card.ck-relic'), tacCard = document.querySelector('.card.ck-tactic');
      const lum = c => { const m = c.match(/\d+/g).map(Number); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
      return {
        tactics: document.querySelectorAll('.hud .tactic-btn').length, rule: !!document.querySelector('.hud .tac-rule'),
        btnFrames: [css(relicBtn).borderImageSource, css(tacBtn).borderImageSource],
        cardFrames: [css(relicCard).borderImageSource, css(tacCard).borderImageSource],
        ink: [lum(css(relicCard.querySelector('h3')).color), lum(css(tacCard.querySelector('h3')).color)],
        head: tacCard.querySelector('.card-head').textContent,
        count: tacBtn.querySelector('.cnt') && tacBtn.querySelector('.cnt').textContent,
      };
    });
    assert.equal(look.tactics, 3, 'one button a tactic, copies on one: Close Order (the starting tactic), Relay, Follow Me In');
    assert.equal(look.count, 'x2');
    assert.ok(look.rule, 'a rule divides tactics from relics');
    assert.notEqual(look.btnFrames[0], look.btnFrames[1]);
    assert.notEqual(look.cardFrames[0], look.cardFrames[1]);
    assert.ok(look.ink[1] < 80 && look.ink[0] > 150, `dark ink on a tactic, light on a relic: ${look.ink}`);
    assert.match(look.head, /Tactic/);
    // Its card says what it does when pointed at.
    await page.locator('.hud .tactic-btn[data-id="relay_baton"]').hover();
    await page.waitForSelector('#tooltip .tip-head .tile.tac');
    assert.match(await page.locator('#tooltip').textContent(), /Relay x2/);
    if (process.env.TACTICS_SHOT) await page.screenshot({ path: process.env.TACTICS_SHOT });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
});
