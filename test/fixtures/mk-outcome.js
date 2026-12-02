/* Writes test/fixtures/outcome.json: Engine.outcome for every case in outcome-cases.js, taken once before the
 * stacking pass changed anything (docs/STACKING.md 12, item 5). Run it again only to take a new baseline on purpose. */
'use strict';
const fs = require('fs'), path = require('path');
const { run } = require('./outcome-cases.js');
const r = run(true);
fs.writeFileSync(path.join(__dirname, 'outcome.json'), JSON.stringify({ taken: 'before the stacking pass (2 Dec 2026)', count: r.count, packed: r.packed }) + '\n');
console.log('cases', r.count, 'chars', r.packed.length);
