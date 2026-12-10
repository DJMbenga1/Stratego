'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const C = require('../js/content.js');
const E = require('../js/engine.js');

test('narrative coverage preserves event choices, masters and six floors', () => {
  // Four of an expedition's own joined on 8 Dec 2026 (the Dig's and the Kennel's, docs/EXPEDITION_AUDIT.md), and three
  // more the same day (the Grand Army's, the Burglars' and the Works', accessions: docs/ACCESSIONS.md 4).
  assert.equal(C.EVENTS.filter(e => !e.rare).length, 23); assert.equal(C.EVENTS.filter(e => e.rare).length, 2);
  assert.equal(Object.keys(C.BOSSES).length, 12);
  assert.equal(C.ACTS.length, 6);
  for (const e of C.EVENTS) {
    assert.ok(e.text && e.options.length >= 2, e.id);
    assert.ok(e.options.every(o => o.label && o.hint && typeof o.apply === 'function'), e.id);
  }
  for (const b of Object.values(C.BOSSES)) assert.ok(b.lore && b.text && typeof b.army === 'function', b.name);
  for (const a of C.ACTS) assert.ok(a.intro && a.boards.length === 3, a.name);
});

test('glossary includes current names, aliases, rites and mutations', () => {
  const words = new Map(C.glossaryEntries());
  assert.ok(words.get('Forward!').includes('move'));
  // The Mercy Ledger merged into the Book of Cowards (the relic audit's part 5b): its old name reads the Book's text.
  assert.equal(words.get('Mercy Ledger'), C.RELICS.book_of_cowards.text);
  assert.equal(words.get(C.RELICS.book_of_cowards.name), C.RELICS.book_of_cowards.text);
  assert.equal(words.get(C.RITES.trueName.name), C.RITES.trueName.text);
  assert.equal(words.get(C.MUTATIONS.gills.name), C.MUTATIONS.gills.text);
  assert.ok([...words.values()].every(x => typeof x === 'string' && x.length > 0));
});

test('moving trap keyword does not claim immobility', () => {
  C.setParty('watch');
  assert.ok(!C.unitKeywords('player', 'mine', undefined, ['dropGrate']).some(k => k.name === 'Immobile'));
  for (const t of E.TYPES) assert.ok(C.unitKeywords('player', t).every(k => !k.text.startsWith('Moves one square:')));
  C.setParty('grandarmy');
});

test('glossary markup is escaped, matches whole names and preserves punctuation', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const start = ui.indexOf('  function glossaryText('), end = ui.indexOf('  function inspectKeyword(', start);
  assert.ok(start >= 0 && end > start);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const render = new Function('C', 'esc', ui.slice(start, end) + '\nreturn glossaryText;')(C, esc);
  const html = render('Use Forward! and Mercy Ledger. <test>');
  assert.match(html, /data-ability-name="Forward!"/);
  assert.match(html, /data-ability-name="Mercy Ledger"/);
  assert.match(html, /&lt;test&gt;/);
  assert.equal(render('Forward!', 'Forward!'), 'Forward!');
  assert.equal(render('Drowned'), 'Drowned');
});

test('keyword colors distinguish curses, trade-offs and ordinary abilities without modifying stacking', () => {
  assert.equal(C.quirkTone('marked'), 'negative');
  assert.equal(C.quirkTone('relapsing'), 'negative');
  assert.equal(C.quirkTone('gills'), 'mixed');
  assert.equal(C.quirkTone('barnacled'), 'mixed');
  assert.equal(C.quirkTone('fleet'), 'positive');
  assert.equal(C.quirkTone('steady'), 'positive');
  assert.equal(C.keywordTone('Disarm', 'Clears traps safely.'), 'neutral');
  assert.equal(C.keywordTone('Vulnerable', 'But a rank 1 that attacks it first destroys it.'), 'negative');
  assert.equal(C.keywordTone('Ties', 'Loses tied fights against equal ranks.'), 'negative');
  assert.equal(C.keywordTone('Formation', 'Wins tied fights when beside an ally. Loses tied fights to an enemy beside an ally.'), 'mixed');
  assert.ok(C.QUIRKS.marked.curse);
  assert.ok(!C.QUIRKS.relapsing.curse);
});

test('human unit lore describes actual callings, distinct from the horrors', () => {
  assert.equal(C.unitLore('player', 'seer', null, 'grandarmy'), 'An amateur photographer commissioned to document the expedition.');
  assert.match(C.unitLore('player', 'captain', null, 'grandarmy'), /eagle/i);
  for (const id of Object.keys(C.STARTS).filter(id => id !== 'library')) {
    for (const type of E.TYPES) assert.ok(C.unitLore('player', type, null, id), id + ':' + type);
  }
  assert.match(C.unitLore('enemy', 'sapper'), /dog once/);
});

test('map rule keywords are readable and keep full inspectable rules on all six floors', () => {
  const ui = fs.readFileSync(path.join(__dirname, '..', 'js', 'ui.js'), 'utf8');
  const css = fs.readFileSync(path.join(__dirname, '..', 'css', 'style.css'), 'utf8');
  const Run = require('../js/run.js');
  const start = ui.indexOf('  function mapRuleLabel('), end = ui.indexOf('  function renderMap()', start);
  const inspect = new Function('C', 'abilityWord', 'spr', ui.slice(start, end) + '\nreturn {mapRuleLabel,mapRuleChip,mapFloorRules};')(C, (label, detail, cls) => JSON.stringify({label, detail, cls}), () => '');
  assert.equal(inspect.mapRuleLabel('It wins every tied fight: when ranks are equal, only your piece falls.'), 'Wins ties');
  assert.equal(inspect.mapRuleLabel('Its pieces win tied fights when another of its pieces stands beside them.'), 'Formation');
  assert.equal(inspect.mapRuleLabel('Every 3rd turn, one destroyed horror comes back, face down, in its rows.'), 'Resurrection · 3rd turn');
  assert.equal(inspect.mapRuleLabel('Ordeal: sealed until the fight begins.'), 'Sealed ordeal');
  const novel = 'An unfamiliar rule that needs a complete and readable explanation without being arbitrarily cut short.';
  assert.equal(inspect.mapRuleLabel(novel), novel.slice(0,-1));
  for (let seed=1; seed<=12; seed++) {
    const r = Run.newRun({seed,start:'grandarmy'});
    for (let act=1; act<=6; act++) {
      for (const line of Run.masterRules(r,act)) {
        const label=inspect.mapRuleLabel(line);
        assert.ok(label && !label.endsWith('…'), line);
        const html=inspect.mapRuleChip(label,line);
        assert.ok(html.includes(JSON.stringify({label,detail:line,cls:'map-rule-key'})), line);
      }
      const html=inspect.mapFloorRules(act);
      assert.equal((html.match(/class="map-rule-chip"/g)||[]).length,C.FLOOR_RULES[act].length);
      for(const line of C.FLOOR_RULES[act]) assert.ok(html.includes(JSON.stringify(line)),line);
    }
  }
  assert.doesNotMatch(ui, /class="rules map-rule-chips"/);
  assert.match(css, /\.master-rules \.map-rule-chip::before\s*\{\s*content: none; display: none;/);
});
