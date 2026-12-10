'use strict';
/* The stacking pass, doublers stage (docs/STACKING.md stages 7 to 9): the Twin Glass and the Copying Press, their
 * factors and the table of 7.11, the report's lines, the screen's count plaque, and the bot's worth of copies. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Engine = require('../js/engine.js');
const C = require('../js/content.js');
const Run = require('../js/run.js');
const P = require('../tools/playbot/players.js');

const G = C.GLASS, PR = C.PRESS;
const many = (id, n) => Array(n).fill(id);

/* ---------- The records ---------- */
test('doublers: two rare relics at 140 silver, kind mult, with icons ported from Wrenhaven, How to play lines and tips', () => {
  const art = fs.readFileSync(path.join(__dirname, '../js/art-wrenhaven.js'), 'utf8');
  const port = fs.readFileSync(path.join(__dirname, '../tools/port-wrenhaven.js'), 'utf8');
  for (const [id, icon, rule, mod] of [[G, 'r_twinglass', 'twinGlass', 'twinGlass'], [PR, 'r_press', 'copyingPress', 'copyingPress']]) {
    const R = C.RELICS[id];
    assert.ok(R, id);
    assert.equal(R.rarity, 'rare'); assert.equal(R.price, 140); assert.equal(R.icon, icon);
    assert.equal(R.stack.kind, 'mult'); assert.deepEqual(R.mods, { [mod]: 1 });
    assert.ok(art.includes(`"${icon}"`) && port.includes(`${icon}:`), 'icon ported: ' + icon);
    assert.ok(R.howto && R.text && R.works && R.against);
    assert.ok(C.RULE_TIPS[rule] && C.RULE_NAMES[rule] && C.FIRED[rule] && C.RULE_ICON[rule] === icon, rule);
    assert.equal(C.ruleIcon(rule, 'player', [id]), icon);
    for (const n of [1, 2, 3, 5, 20, Engine.MANY]) { const l = R.stack.line(n); assert.ok(l && /^[\x20-\x7e’]+$/.test(l), l); }
  }
  // Each doubler's art is unique in the game.
  const sp = {};
  const ctx = { self: {} }; ctx.self.self = ctx.self;
  require('vm').runInNewContext(art, { self: ctx.self });
  const D = ctx.self.FD.SpriteData;
  const key = k => JSON.stringify(D[k].rows) + JSON.stringify(D[k].pal);
  for (const k of Object.keys(D)) (sp[key(k)] = sp[key(k)] || []).push(k);
  for (const icon of ['r_twinglass', 'r_press']) assert.deepEqual(sp[key(icon)], [icon]);
});

/* ---------- The factors ---------- */
test('doublers: the Glass gives 2 and 4 and never counts itself; the Press gives 2 and 4', () => {
  assert.equal(C.relicMult([G]), 2); assert.equal(C.relicMult(many(G, 2)), 4); assert.equal(C.relicMult(many(G, 3)), 8);
  assert.equal(C.effCount(many(G, 2), G), 2, 'a Glass is never doubled, by itself or another');
  assert.equal(C.effCount(many(G, 2).concat(['lantern']), 'lantern'), 4);
  assert.equal(C.abilityMult([PR]), 2); assert.equal(C.abilityMult(many(PR, 2)), 4);
  assert.equal(C.relicEffects([G, 'lantern']).mods.lanternBack, 2);
  assert.equal(C.relicEffects([G]).mods.twinGlass, 1);
});

test('doublers: the Glass doubles the start relic, provisions and the Press; never the doctrine or a curse', () => {
  // The Quarterly Draft under one Glass pays 24 a win, two Drafts 48.
  assert.equal(C.relicEffects(['funds', G]).run.silverPerWin, 24);
  assert.equal(C.relicEffects(['funds', 'funds', G]).run.silverPerWin, 48);
  // The Plaster Mask under a Glass: two free disguises (and its price stays one switch).
  const e = C.relicEffects(['pallid_mask', G]);
  assert.equal(e.mods.masks, 2); assert.equal(e.mods.maskDebt, true);
  // The Burglars (The Plaster Mask, the Spare Plaster Mask with three since the relic audit, a doctrine of one more):
  // 1 + 1 + 3 = 5 today, 1 + (1 + 3) x 2 = 9 under a Glass.
  const start = C.STARTS.burglars.relics;
  assert.equal(C.relicEffects(start, 'burglars').mods.masks, 5);
  assert.equal(C.relicEffects(start.concat([G]), 'burglars').mods.masks, 9);
  // The Glass counts the Press: one of each counts abilities four times.
  assert.equal(C.relicEffects([G, PR]).mods.abilityMult, 4);
  // The Marked curse is never copied.
  const p = { id: 'p0', owner: 'player', type: 'major', alive: true, quirks: ['marked', 'steady'] };
  const s = { mods: { player: Object.assign({}, Engine.MOD_DEFAULTS, { abilityMult: 4 }) } };
  assert.equal(Engine.quirkN(s, p, 'marked'), 1);
  assert.equal(Engine.quirkN(s, p, 'steady'), 4);
});

test('doublers: every row of the table in 7.11, and 30 of each saturate at MANY', () => {
  const rows = [[0, 0, 1, 1], [1, 0, 2, 1], [2, 0, 4, 1], [0, 1, 1, 2], [0, 2, 1, 4], [1, 1, 2, 4], [1, 2, 2, 16], [2, 1, 4, 16], [2, 2, 4, 256], [3, 3, 8, Engine.MANY]];
  for (const [g, pr, relic, ability] of rows) {
    const ids = many(G, g).concat(many(PR, pr), ['lantern']);
    const e = C.relicEffects(ids);
    assert.equal(e.mods.lanternBack, relic, `G${g} P${pr}: a relic held once`);
    assert.equal(e.mods.abilityMult, ability, `G${g} P${pr}: an ability learned once`);
  }
  const e = C.relicEffects(many(G, 30).concat(many(PR, 30), ['lantern']));
  assert.equal(e.mods.relicMult, Engine.MANY); assert.equal(e.mods.abilityMult, Engine.MANY);
  assert.equal(e.mods.lanternBack, Engine.MANY);
  for (const v of Object.values(e.mods)) if (typeof v === 'number') assert.ok(Number.isFinite(v));
  assert.doesNotThrow(() => JSON.parse(JSON.stringify(e)));
});

test('doublers: a different Standing Order replaces every copy, a Glass included in what stays', () => {
  C.RELICS.__ord_a = { name: 'A', icon: 'r_page', rarity: 'common', price: 1, tags: [], text: 'x', order: true, mods: {}, stack: { kind: 'add' } };
  C.RELICS.__ord_b = { name: 'B', icon: 'r_page', rarity: 'common', price: 1, tags: [], text: 'x', order: true, mods: {}, stack: { kind: 'add' } };
  try {
    const run = Run.newRun({ seed: 5, start: 'grandarmy' });
    Run.giveRelic(run, '__ord_a'); Run.giveRelic(run, '__ord_a'); Run.giveRelic(run, G);
    assert.equal(C.relicCount(run.relics, '__ord_a'), 2);
    assert.equal(C.effCount(run.relics, '__ord_a'), 4);
    Run.giveRelic(run, '__ord_b');
    assert.equal(C.relicCount(run.relics, '__ord_a'), 0);
    assert.equal(C.relicCount(run.relics, G), 1);
    assert.equal(C.effCount(run.relics, '__ord_b'), 2);
  } finally { delete C.RELICS.__ord_a; delete C.RELICS.__ord_b; }
});

/* ---------- In a fight ---------- */
function startWith(relics) {
  const run = Run.newRun({ seed: 11, start: 'grandarmy' });
  for (const id of relics) Run.giveRelic(run, id);
  run.map.rows[0][0].kind = 'fight';
  Run.enterNode(run, run.map.rows[0][0].id); Run.lockLineup(run);
  assert.ok(run.fight && run.fight.game, 'a fight');
  assert.ok(Run.beginFight(run));
  return run;
}
test('doublers: each says once, as a fight starts, the factor it gives this fight; none fires without one', () => {
  const plain = startWith([]);
  const none = Object.keys(plain.fight.fired || {}).filter(k => /^(twinGlass|copyingPress)\|/.test(k));
  assert.deepEqual(none, []);
  const run = startWith([G, G, PR]);
  assert.equal(run.fight.fired['twinGlass|player'], 1);
  assert.equal(run.fight.fired['copyingPress|player'], 1);
  const g = run.fight.game;
  assert.equal(g.mods.player.relicMult, 4); assert.equal(g.mods.player.abilityMult, 16);
  const glass = { rule: 'twinGlass', side: 'player', ids: [], data: { n: 4 } }, press = { rule: 'copyingPress', side: 'player', ids: [], data: { n: 16 } };
  assert.equal(C.firedText(glass, 'player', g), 'The Twin Glass: every relic you carry counts as four this fight.');
  assert.equal(C.firedText(press, 'player', g), 'The Copying Press: every ability on your pieces counts as 16.');
  assert.match(C.firedText(Object.assign({}, glass, { side: 'enemy' }), 'player', g), /^The horrors’ glass/);
  assert.match(C.firedText(Object.assign({}, press, { side: 'enemy' }), 'player', g), /^The horrors’ press/);
  // The doublers are public: the horrors' view carries both factors.
  const v = Engine.viewFor(g, 'enemy');
  assert.equal(v.mods.player.relicMult, 4); assert.equal(v.mods.player.abilityMult, 16);
});

test('doublers: Rules in force lists each doubler once with its count, and the relics it doubles at their counted number', () => {
  const run = startWith([G, G, PR, 'lantern']);
  const r = C.rulesInForce({ g: run.fight.game, startId: run.startId, relics: run.relics, act: run.act });
  const names = r.yours.filter(x => x.kind === 'relic').map(x => x.name);
  assert.ok(names.indexOf('The Twin Glass x2') >= 0, names.join(', '));
  assert.ok(names.indexOf('The Copying Press x4') >= 0, names.join(', '));
  assert.ok(names.some(n => /^Bull’s-eye Lantern x4$/.test(n)), names.join(', '));
  assert.equal(names.filter(n => /Twin Glass/.test(n)).length, 1);
});

/* ---------- The screen ---------- */
test('doublers: the count plaque is a nine-slice in the skin, drawn in brass, and the bar for a count past 999', () => {
  const skin = fs.readFileSync(path.join(__dirname, '../js/skin.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '../css/style.css'), 'utf8');
  const ui = fs.readFileSync(path.join(__dirname, '../js/ui.js'), 'utf8');
  assert.match(skin, /A\['plq-count'\] = frame\(/); assert.match(skin, /A\['plq-count-eld'\] = frame\(/);
  assert.match(skin, /I\['count-over'\]/);
  assert.match(css, /\.cnt \{[^}]*var\(--sk-plq-count\)/);
  assert.match(css, /\.cnt\.eld \{[^}]*var\(--sk-plq-count-eld\)/);
  assert.match(css, /\.cnt\.over::after \{[^}]*var\(--sk-count-over\)/);
  // No unicode multiplication sign anywhere on the count.
  assert.ok(!/×/.test(ui.match(/const countPlq[^\n]*/)[0]));
  // How to play keeps to the basics (docs/GLOSSARY.md): copies stack; the doublers' own cards say they double.
  assert.match(ui, /Copies stack\./);
});

/* ---------- The bot ---------- */
test('doublers: the bot fades a duplicate (0.8 a copy for add, 0.6 for a ladder), and values nothing at its max', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const first = P.relicWorth('engineers_kit', run);
  Run.giveRelic(run, 'engineers_kit');
  assert.ok(Math.abs(P.relicWorth('engineers_kit', run) - first * 0.8) < 1e-9);
  const ladder = P.relicWorth('elder_sign', run);
  Run.giveRelic(run, 'elder_sign');
  assert.ok(Math.abs(P.relicWorth('elder_sign', run) - ladder * 0.6) < 1e-9);
  Run.giveRelic(run, 'elder_sign'); Run.giveRelic(run, 'elder_sign');   // St. Wren’s Candle Stubs’ max is 3
  assert.equal(P.relicWorth('elder_sign', run), 0);
  // A provision fades too.
  const st = P.relicWorth('funds', run); Run.giveRelic(run, 'funds');
  assert.ok(P.relicWorth('funds', run) < st);
});

test('doublers: the bot values a doubler by what it would double, more the more it holds', () => {
  const run = Run.newRun({ seed: 3, start: 'grandarmy' });
  const g0 = P.relicWorth(G, run);
  Run.giveRelic(run, 'lantern'); Run.giveRelic(run, 'engineers_kit'); Run.giveRelic(run, 'lantern');
  const g1 = P.relicWorth(G, run);
  assert.ok(g1 > g0, `${g1} > ${g0}`);
  Run.giveRelic(run, G);
  assert.ok(P.relicWorth(G, run) > g1, 'a second Glass doubles twice as much');
  const p0 = P.relicWorth(PR, run);
  run.army[0].quirks.push('steady', 'wary');
  run.lineup = [run.army[0].uid];
  assert.ok(P.relicWorth(PR, run) > p0);
  // A later copy of an ability on one piece is worth 0.8 of the copy before it.
  const u = run.army[1]; u.quirks = [];
  const a = P.shapeWorth(run, { kind: 'teach', uid: u.uid, q: 'wary' });
  u.quirks = ['wary'];
  const b = P.shapeWorth(run, { kind: 'teach', uid: u.uid, q: 'wary' });
  assert.ok(Math.abs((b - (run.lineup.indexOf(u.uid) >= 0 ? 0.5 : 0)) - (a - (run.lineup.indexOf(u.uid) >= 0 ? 0.5 : 0)) * 0.8) < 1e-9);
});
