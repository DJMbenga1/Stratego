/* None of Us May Wake: the run. Map, nodes, the persistent army, sanity, silver, relics,
 * rewards, shops, camps, events, and the fight controller that wraps the engine
 * (ambushes, sanity costs, kill credit, the enemy's beliefs at the end).
 * Plain JSON state, so a run can be saved and resumed.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const dep = (file, key) => isNode ? require('./' + file + '.js') : root.FD[key];
  const api = factory(dep('engine', 'Engine'), dep('deduce', 'Deduce'), dep('ai', 'AI'), dep('content', 'Content'));
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Run: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, Deduce, AI, C) {
  'use strict';
  const { INFO } = Engine;

  /* ---------- RNG and small helpers ---------- */
  function rand(run) {
    run.rngState = (Math.imul(run.rngState, 1103515245) + 12345) >>> 0;
    return (run.rngState >>> 8) / 16777216;
  }
  const rngOf = run => () => rand(run);
  function pickWeighted(run, weights) {
    const entries = Object.entries(weights).filter(([, w]) => w > 0);
    let roll = rand(run) * entries.reduce((a, [, w]) => a + w, 0);
    for (const [k, w] of entries) { roll -= w; if (roll <= 0) return k; }
    return entries[entries.length - 1][0];
  }
  function shuffled(run, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand(run) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const range = (run, [a, b]) => a + Math.floor(rand(run) * (b - a + 1));
  const effects = run => C.relicEffects(run.relics, run.mode === 'run' ? run.startId : null);

  /* ---------- Run creation ---------- */
  // The save's shape (docs/ROGUELIKE.md 3.10): 4 since the rule registry (s.uses, s.extra, run.fight.report and
  // run.fight.fired). An older save is not resumed.
  const VERSION = 4;
  /* A save, made safe to load: relic and ability ids this build does not know are dropped (from the relics, the
   * army, a fight's pieces, the offers waiting on a screen and the last fight's summary), so no screen looks up
   * a missing record. Returns the run. */
  function sanitize(run) {
    if (!run || typeof run !== 'object') return run;
    const okRelic = id => !!C.RELICS[id], okQuirk = q => !!C.QUIRKS[q];
    const quirks = list => (Array.isArray(list) ? list.filter(okQuirk) : []);
    const offer = o => { if (o && o.quirks) o.quirks = quirks(o.quirks); return o; };
    if (Array.isArray(run.relics)) {
      // A retired relic (the Service Revolver, the Salt Line: Content.RETIRED_RELICS) is paid back at its price.
      for (const id of run.relics) if (C.RETIRED_RELICS[id] && !C.RELICS[id]) run.silver = (run.silver || 0) + C.RETIRED_RELICS[id].price;
      run.relics = run.relics.filter(okRelic);
    }
    for (const u of run.army || []) u.quirks = quirks(u.quirks);
    const g = run.fight && run.fight.game;
    if (g) for (const p of g.pieces || []) p.quirks = quirks(p.quirks);
    const pend = run.pending;
    if (pend && typeof pend === 'object') {
      if (Array.isArray(pend.options)) pend.options = pend.options.filter(o => o && (o.kind !== 'relic' || okRelic(o.id))).map(offer);
      if (Array.isArray(pend.offers)) pend.offers = pend.offers.map(offer);
      if (Array.isArray(pend.units)) pend.units = pend.units.map(offer);
      if (Array.isArray(pend.relics)) {
        // The trader's shelf: an unknown relic leaves it, and what was sold keeps pointing at the same goods.
        const keep = [], sold = Array.isArray(pend.sold) ? pend.sold : [], relicSold = [];
        pend.relics.forEach((o, i) => { if (o && okRelic(o.id)) { if (sold.indexOf('relic' + i) >= 0) relicSold.push('relic' + keep.length); keep.push(o); } });
        pend.relics = keep;
        pend.sold = sold.filter(k => k.indexOf('relic') !== 0).concat(relicSold);
      }
    }
    if (run.result && Array.isArray(run.result.quirks)) run.result.quirks = run.result.quirks.filter(q => q && okQuirk(q.quirk));
    return run;
  }
  function newRun(opts) {
    opts = opts || {};
    const startId = C.STARTS[opts.start] ? (opts.start === 'library' ? 'grandarmy' : opts.start) : 'grandarmy';
    const start = C.STARTS[startId];
    C.setParty(startId);
    const run = {
      version: VERSION, mode: 'run', startId, startName: start.name,
      depth: Math.max(0, Math.min(C.DEPTHS.length, opts.depth | 0)),
      rngState: (opts.seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1,
      act: 1, map: null, pos: null,
      army: [], nextUid: 1, relics: start.relics.slice(),
      silver: start.silver, sanity: start.sanity, maxSanity: start.sanity,
      screen: 'map', pending: null, fight: null, result: null, over: null, newFloor: true,
      seenEvents: [],
      stats: { fights: 0, wins: 0, losses: 0, ambushes: 0, kills: 0, fallen: 0, horrors: 0, nodes: 0 },
    };
    for (const t of start.units) addUnit(run, t);
    run.map = generateMap(run);
    // Dealt once for the descent: which master keeps each floor.
    run.bosses = {};
    for (const act of Object.keys(C.BOSS_POOL)) { const pool = C.BOSS_POOL[act]; run.bosses[act] = pool[Math.floor(rand(run) * pool.length)]; }
    if (run.depth >= 4) { run.maxSanity -= 6; run.sanity -= 6; }
    return run;
  }
  function bossOf(run, act) { return (run.bosses && run.bosses[act]) || C.BOSS_BY_ACT[act]; }
  function masterRules(run, act) {
    const b = C.BOSSES[bossOf(run, act)];
    let twists = b.twists || [], maxTurns = b.maxTurns || 0;
    if (run.depth >= 3) { twists = twists.map(t => t.every ? Object.assign({}, t, { every: Math.max(2, t.every - 1) }) : t); if (maxTurns) maxTurns -= 5; }
    return C.twistRules(b, twists, maxTurns, C.bossDoctrine(bossOf(run, act), run.startId)).concat(run.depth >= 5 ? ['It starts the fight knowing two of your pieces.'] : []);
  }

  /* ---------- API for events and the UI ---------- */
  function sanity(run, d) { run.sanity = Math.max(0, Math.min(run.maxSanity, run.sanity + d)); return run.sanity; }
  function silver(run, d) { run.silver = Math.max(0, run.silver + d); return run.silver; }
  function addUnit(run, type) {
    const u = { uid: 'u' + run.nextUid++, type, name: C.unitName(type, rngOf(run)), kills: 0, quirks: [], joinedAct: run.act };
    run.army.push(u);
    return u;
  }
  function removeUnit(run, uid) { run.army = run.army.filter(u => u.uid !== uid); }
  function giveRelic(run, id) { if (run.relics.indexOf(id) < 0) run.relics.push(id); return id; }
  // A relic may wait for a floor (floorMin) or belong to one expedition's doctrine (party): docs/ROGUELIKE.md 5.
  const relicOpen = (run, R) => (!R.floorMin || (run.act || 1) >= R.floorMin) && (!R.party || R.party === run.startId);
  function relicPool(run, rarity) {
    return Object.keys(C.RELICS).filter(id => run.relics.indexOf(id) < 0 && C.RELICS[id].rarity !== 'start' && !(id === 'witch_bottle' && run.bottleBroken) &&
      relicOpen(run, C.RELICS[id]) && (!rarity || C.RELICS[id].rarity === rarity));
  }
  function giveRandomRelic(run, rarity) {
    let pool = relicPool(run, rarity);
    if (!pool.length) pool = relicPool(run);
    if (!pool.length) { silver(run, 40); return null; }
    return giveRelic(run, pool[Math.floor(rand(run) * pool.length)]);
  }
  function relicName(id) { return id ? C.RELICS[id].name : '40 silver'; }
  function randomUnit(run, pred) {
    const list = run.army.filter(pred || (() => true));
    return list.length ? list[Math.floor(rand(run) * list.length)] : null;
  }
  /* Abilities. A random one that fits the piece, common ones more often; minTier keeps only rarer ones. */
  const TIER_WEIGHT = { 1: 6, 2: 3, 3: 1 };
  function rollAbility(run, type, have, minTier) {
    const w = {};
    for (const q of C.EARNABLE) {
      const Q = C.QUIRKS[q];
      if ((have || []).indexOf(q) >= 0 || !Q.fits(type) || (Q.tier || 1) < (minTier || 1)) continue;
      if (q === 'quick' && (have || []).indexOf('fleet') >= 0) continue;
      if (q === 'fleet' && (have || []).indexOf('quick') >= 0) continue;
      w[q] = TIER_WEIGHT[Q.tier || 1];
    }
    return Object.keys(w).length ? pickWeighted(run, w) : null;
  }
  function giveQuirk(run, unit, minTier) {
    const q = rollAbility(run, unit.type, unit.quirks, minTier);
    if (q) unit.quirks.push(q);
    return q;
  }
  // A new piece of the town: it may come with an ability (chance), or always with one at least of minTier.
  function newcomer(run, type, chance, minTier) {
    const q = (minTier || rand(run) < chance) ? rollAbility(run, type, [], minTier) : null;
    return { kind: 'unit', type, quirks: q ? [q] : [] };
  }
  function recruitUnit(run, type, chance) {
    const u = addUnit(run, type), o = newcomer(run, type, chance == null ? 0.3 : chance);
    u.quirks = o.quirks.slice();
    return u;
  }
  function quirkName(q) { return C.QUIRKS[q].name; }
  function articleOf(word) { return /^[AEIOU]/.test(word) ? 'An' : 'A'; }
  function canPromote(u) { return !!C.PROMOTE[u.type]; }
  function promote(run, uid) {
    const u = run.army.find(x => x.uid === uid);
    if (!u || !canPromote(u)) return null;
    const from = u.type;
    u.type = C.PROMOTE[u.type];
    const P = C.STARTS[run.startId] || {}, kind = t => (P.animals || []).indexOf(t) >= 0 ? 'animal' : (P.machines || []).indexOf(t) >= 0 ? 'machine' : 'person';
    u.name = C.unitName(u.type);   // a piece is called by its role
    return { from, to: u.type, unit: u };
  }
  const roleName = u => C.name('player', u.type), roleOf = t => C.name('player', t);
  const articleCap = w => /^[AEIOU]/.test(w) ? 'An' : 'A';
  const R = { roleName, roleOf, sanity, silver, addUnit: (run, type) => recruitUnit(run, type, 0.3), removeUnit, giveRelic, giveRandomRelic, relicName, randomUnit, giveQuirk, quirkName, rand };

  /* ---------- Map ---------- */
  // Each floor: three rows of rooms, then the floor's master.
  const ROW_KINDS = [
    { fight: 1 },
    { fight: 35, event: 25, recruit: 15, elite: 15, shop: 10 },
    { camp: 40, shop: 30, fight: 20, event: 10 },
  ];
  function generateMap(run) {
    const rows = [];
    for (let r = 0; r < ROW_KINDS.length; r++) {
      const n = r === 0 ? 3 : 3 + (rand(run) < 0.5 ? 1 : 0);
      const row = [];
      for (let i = 0; i < n; i++) {
        let kind = pickWeighted(run, ROW_KINDS[r]);
        if (r >= 1 && row.length && row.every(x => x.kind === kind) && kind !== 'fight') kind = 'fight';
        row.push({ id: `${run.act}-${r}-${i}`, row: r, x: (i + 0.5) / n + (rand(run) - 0.5) * 0.08, kind, links: [] });
      }
      rows.push(row);
    }
    rows.push([{ id: `${run.act}-boss`, row: ROW_KINDS.length, x: 0.5, kind: 'boss', links: [] }]);
    // Every floor offers an elite fight in its middle row.
    const mid = rows[1];
    if (!mid.some(n => n.kind === 'elite')) {
      const fights = mid.filter(n => n.kind === 'fight');
      const spot = (fights.length >= 2 ? fights.pop() : mid.find(n => n.kind === 'shop' || n.kind === 'recruit')) || fights.pop() || mid[0];
      spot.kind = 'elite';
    }
    // Make sure each floor has a rest site and a trader before its master.
    const last = rows[ROW_KINDS.length - 1];
    if (!last.some(n => n.kind === 'camp')) last[0].kind = 'camp';
    if (!rows.slice(1).some(row => row.some(n => n.kind === 'shop'))) {
      const spot = last.filter(n => n.kind !== 'camp').pop() || mid.filter(n => n.kind !== 'elite').pop();
      spot.kind = 'shop';
    }
    // And one event somewhere on the floor.
    if (!rows.slice(1).some(row => row.some(n => n.kind === 'event'))) {
      const pool = rows.slice(1).flat().filter(n => n.kind === 'fight' || n.kind === 'recruit');
      if (pool.length) pool[Math.floor(rand(run) * pool.length)].kind = 'event';
    }
    // Link each node to the nearest one or two nodes in the next row; every node gets an incoming link.
    for (let r = 0; r < rows.length - 1; r++) {
      const next = rows[r + 1];
      for (const n of rows[r]) {
        const byDist = next.slice().sort((a, b) => Math.abs(a.x - n.x) - Math.abs(b.x - n.x));
        n.links.push(byDist[0].id);
        if (byDist[1] && Math.abs(byDist[1].x - n.x) < 0.42 && rand(run) < 0.6) n.links.push(byDist[1].id);
      }
      for (const m of next) {
        if (!rows[r].some(n => n.links.indexOf(m.id) >= 0)) {
          const near = rows[r].slice().sort((a, b) => Math.abs(a.x - m.x) - Math.abs(b.x - m.x))[0];
          near.links.push(m.id);
        }
      }
    }
    return { act: run.act, rows };
  }
  function allNodes(run) { return run.map.rows.flat(); }
  function nodeById(run, id) { return allNodes(run).find(n => n.id === id) || null; }
  function availableNodes(run) {
    if (run.screen !== 'map') return [];
    if (!run.pos) return run.map.rows[0].map(n => n.id);
    const cur = nodeById(run, run.pos);
    return cur ? cur.links.slice() : [];
  }

  function enterNode(run, id) {
    if (availableNodes(run).indexOf(id) < 0) throw new Error('Node not reachable');
    run.newFloor = false;
    const node = nodeById(run, id);
    run.prevPos = run.pos;   // where the Witch Bottle sends you back to
    run.pos = id;
    node.visited = true;
    run.stats.nodes++;
    run.result = null;
    if (node.kind === 'fight' || node.kind === 'elite' || node.kind === 'boss') return setupFight(run, node);
    if (node.kind === 'shop') return openShop(run);
    if (node.kind === 'camp') { run.screen = 'camp'; run.pending = { used: false }; return; }
    if (node.kind === 'recruit') { run.screen = 'recruit'; run.pending = { offers: unitOffers(run, 3, ABILITY_CHANCE.recruit) }; return; }
    if (node.kind === 'event') return openEvent(run);
  }

  /* ---------- Fights ---------- */
  // The floor's board for a fight: one of its layouts, dealt by the run's dice. All of a floor's layouts share a size.
  function boardOf(act, run) {
    const A = C.ACTS[act - 1], ids = A.boards || [A.board];
    const id = run ? ids[Math.floor(rand(run) * ids.length)] : ids[0];
    return Object.assign({ id }, Engine.BOARDS[id]);
  }
  function capacity(act) {
    const b = boardOf(act);
    return b.cols * b.deployRows - b.lakes.filter(([r]) => r < b.deployRows).length;
  }
  const FIELD_ORDER = ['warlord', 'captain', 'colonel', 'major', 'sapper', 'seer', 'runner', 'assassin', 'martyr', 'mine'];
  // Tripwire reads only a trap that stands on the board: while it is held, the default lineup keeps one trap fielded
  // (in place of the last piece the order would field), so the relic is not left dead by a full board (pass 2).
  const keepsTrap = run => (run.relics || []).some(id => C.RELICS[id] && C.RELICS[id].mods && C.RELICS[id].mods.tripwire);
  function defaultFielded(run) {
    const cap = capacity(run.act) - 1;
    const sorted = run.army.slice().sort((a, b) => FIELD_ORDER.indexOf(a.type) - FIELD_ORDER.indexOf(b.type));
    const out = sorted.slice(0, cap);
    const trap = sorted.find(u => u.type === 'mine');
    if (keepsTrap(run) && trap && cap > 0 && out.indexOf(trap) < 0) out[out.length - 1] = trap;
    return out.map(u => u.uid);
  }
  function composition(units) {
    const army = { banner: 1 };
    for (const u of units) army[u.type] = (army[u.type] || 0) + 1;
    return army;
  }

  function setupFight(run, node) {
    const act = run.act, board = boardOf(act, run), cap = capacity(act);
    const fielded = defaultFielded(run);
    const units = fielded.map(uid => run.army.find(u => u.uid === uid));
    const playerArmy = composition(units);
    let enc, enemyArmy, twists = [], wall = false, bossId = null, maxTurns = board.maxTurns;
    if (node.kind === 'boss') {
      bossId = bossOf(run, act);
      const b = C.BOSSES[bossId];
      enc = { name: b.name, text: b.text };
      enemyArmy = b.army(playerArmy);
      while (Engine.armySize(enemyArmy) > cap) {
        const t = ['runner', 'martyr', 'seer', 'assassin', 'sapper', 'major', 'colonel', 'captain', 'mine', 'warlord'].find(x => (enemyArmy[x] || 0) > (x === 'mine' || x === 'warlord' ? 1 : 0));
        if (!t) break;
        enemyArmy[t]--;
      }
      twists = b.twists || []; wall = !!b.wall; maxTurns = b.maxTurns || maxTurns;
      if (run.depth >= 3) {
        twists = twists.map(t => t.every ? Object.assign({}, t, { every: Math.max(2, t.every - 1) }) : t);
        if (b.maxTurns) maxTurns -= 5;
      }
    } else {
      const pool = (node.kind === 'elite' ? C.ELITES : C.ENCOUNTERS).filter(e => e.act === act);
      enc = pool[Math.floor(rand(run) * pool.length)];
      enemyArmy = C.enemyArmy(act, node.kind, enc, rngOf(run), cap);
    }
    // The horrors keep pace with the party (C.SCALE), but never bring more than a mover or two beyond yours (C.OVER).
    const myMovers = units.filter(u => INFO[u.type].mover).length;
    const k = node.kind === 'boss' ? 'boss' : node.kind === 'elite' ? 'elite' : 'fight';
    const ratio = C.SCALE[k][act - 1];
    const deeper = run.depth >= 1 ? 1 : 0;
    if (ratio || deeper) growArmy(run, enemyArmy, Math.max(Math.round(myMovers * ratio), ratio ? 0 : moversOf(enemyArmy)) + deeper, act, cap);
    const limit = myMovers + C.OVER[k][act - 1] + deeper;
    const order = ['runner', 'martyr', 'assassin', 'seer', 'sapper', 'major', 'colonel', 'captain'];
    let theirs = Object.entries(enemyArmy).filter(([t]) => INFO[t].mover).reduce((a, [, n]) => a + n, 0);
    while (theirs > Math.max(limit, 3)) {
      const t = order.find(x => (enemyArmy[x] || 0) > 0 && !(x === 'sapper' && enemyArmy.sapper === 1 && (playerArmy.mine || 0) > 0));
      if (!t) break;
      enemyArmy[t]--; theirs--;
    }
    const fx = effects(run);
    // Run-level rules that change a fight set an engine mod, so both views and the rules text see them (3.8):
    // the Order's raises (sanity paid by the run) and the Asylum's Case files (a fightStart rule in js/rules.js).
    const pmods = Object.assign({}, fx.mods);
    const raises = (fx.run.raise || 0) + (fx.run.rites ? run.rites || 0 : 0);
    if (raises) pmods.raise = raises;
    if (run.mode === 'run' && fx.run.caseFiles) pmods.caseFiles = Math.min(3, run.mastersSlain || 0);
    const g = Engine.createGame(Object.assign({}, board, {
      armies: { player: playerArmy, enemy: enemyArmy }, maxTurns,
      mods: { player: pmods, enemy: bossId ? C.bossDoctrine(bossId, run.startId) : {} }, twists, seed: (rand(run) * 4294967295) >>> 0,
      tide: node.kind === 'boss' ? 0 : board.tide,   // the masters keep their own time
    }));
    Engine.placeArmy(g, 'enemy', AI.chooseSetup(g, 'enemy', rngOf(run), { wall }));
    Engine.placeArmy(g, 'player', withUnits(AI.chooseSetup(g, 'player', rngOf(run)), units));
    run.fight = {
      kind: node.kind, nodeId: node.id, boss: bossId, name: enc.name, text: enc.text,
      grief: !!(bossId && C.BOSSES[bossId].grief),
      game: g, bench: run.army.filter(u => fielded.indexOf(u.uid) < 0).map(u => u.uid),
      ambushes: 0, sanityLost: 0, silverGained: 0, startNotes: [],
    };
    run.screen = 'fight';
  }

  function moversOf(army) { return Object.entries(army).filter(([t]) => INFO[t].mover).reduce((a, [, n]) => a + n, 0); }
  /* Add horror movers, by the floor's own mix, until the army has `want` of them or the board is full. */
  function growArmy(run, army, want, act, cap) {
    const w = C.MOVER_WEIGHTS[act];
    let movers = Object.entries(army).filter(([t]) => INFO[t].mover).reduce((a, [, n]) => a + n, 0);
    let guard = 0;
    while (movers < want && Engine.armySize(army) < cap && guard++ < 200) {
      const t = pickWeighted(run, w);
      if (t === 'warlord' && (army.warlord || 0) >= 2) continue;
      army[t] = (army[t] || 0) + 1; movers++;
    }
    return army;
  }

  function withUnits(layout, units) {
    const left = units.slice();
    return layout.map(it => {
      if (it.type === 'banner') return Object.assign({}, it, { unit: 'tome', quirks: [] });
      const i = left.findIndex(u => u.type === it.type);
      const u = left.splice(i, 1)[0];
      return Object.assign({}, it, { unit: u.uid, quirks: u.quirks.slice() });
    });
  }

  /* Swap a bench unit onto the board in place of a fielded piece (deploy only). */
  function benchSwap(run, pieceId, uid) {
    const f = run.fight, g = f.game;
    if (g.phase !== 'deploy') return false;
    const p = Engine.byId(g, pieceId), u = run.army.find(x => x.uid === uid);
    if (!p || p.owner !== 'player' || p.type === 'banner' || !u || f.bench.indexOf(uid) < 0) return false;
    g.armies.player[p.type]--;
    if (!g.armies.player[p.type]) delete g.armies.player[p.type];
    g.armies.player[u.type] = (g.armies.player[u.type] || 0) + 1;
    f.bench = f.bench.filter(x => x !== uid).concat([p.unit]);
    p.type = u.type; p.unit = u.uid; p.quirks = u.quirks.slice(); p.mask = null;
    // A mask that no longer names a type in the army is dropped.
    for (const q of g.pieces) if (q.owner === 'player' && q.mask && !(g.armies.player[q.mask] > 0)) q.mask = null;
    return true;
  }

  function reshuffle(run) {
    const g = run.fight.game;
    if (g.phase !== 'deploy') return;
    const pieces = g.pieces.filter(p => p.owner === 'player');
    const units = pieces.filter(p => p.type !== 'banner').map(p => run.army.find(u => u.uid === p.unit)).filter(Boolean);
    const masks = pieces.filter(p => p.mask).map(p => ({ unit: p.unit, mask: p.mask }));
    Engine.placeArmy(g, 'player', withUnits(AI.chooseSetup(g, 'player', rngOf(run)), units));
    for (const m of masks) { const p = g.pieces.find(x => x.owner === 'player' && x.unit === m.unit); if (p) p.mask = m.mask; }
  }

  function beginFight(run) {
    const f = run.fight, g = f.game;
    // Everything found out as the fight begins reports into one event: Marked, the Leaf and the Asylum's Case
    // files fire on fightStart (js/rules.js); depth 5's masters and the Eyes look right after.
    const sev = { fired: [], reveals: [], notes: [] };
    f.startNotes = Engine.startBattle(g, sev);
    const res = Engine.withEvent(g, sev, () => {
      if (run.depth >= 5 && f.kind === 'boss') {
        for (let i = 0; i < 2; i++) { const id = Engine.callOne(g, 'player', 'start'); if (id) f.startNotes.push({ kind: 'known', id }); }
        Engine.checkMaskContradictions(g, f.startNotes);
      }
      const r = { notes: f.startNotes, sanityLoss: 0, reveals: [], fired: sev.fired };
      r.eyeSeen = Engine.eyesLook(g);
      return r;
    });
    applyRevealCosts(run, sev.reveals, res);
    // res.reveals holds the horrors (their sanity); the playtest bot's telemetry reads every piece found out.
    res.allReveals = sev.reveals.slice(); res.revealCause = Object.assign({}, sev.revealCause);
    if (res.eyeSeen.length && run.mode === 'run') {
      const cost = res.eyeSeen.length * C.SANITY.eye;
      sanity(run, -cost); res.sanityLoss += cost; f.sanityLost += cost;
    }
    grieve(run, res);
    tally(run, res.fired);
    return res;
  }

  /* Every rule firing the player saw this fight, counted for the end card: run.fight.fired['rule|side'] = n. */
  function tally(run, fired) {
    const f = run.fight;
    if (!f || !fired || !fired.length) return;
    f.fired = f.fired || {};
    for (const e of Engine.firedFor({ fired }, 'player')) {
      if (e.data && (e.data.tooDeep || e.data.refused)) continue;
      const k = e.rule + '|' + e.side;
      f.fired[k] = (f.fired[k] || 0) + 1;
    }
  }
  /* Sanity for every horror seen for what it is: ids are the event's reveals (Engine.reveal reports every piece
   * newly found out), of which the horrors' count. */
  function applyRevealCosts(run, ids, res) {
    const g = run.fight.game;
    const seen = ids.map(id => Engine.byId(g, id)).filter(p => p && p.owner === 'enemy');
    for (const p of seen) if (res.reveals.indexOf(p.id) < 0) res.reveals.push(p.id);
    if (run.mode !== 'run') return;
    const fx = effects(run);
    for (const p of seen) {
      run.stats.horrors++;
      const base = C.revealCost(p.type, run.act || 1);
      const cost = fx.run.noRevealSanity ? 0 : Math.max(0, base + (run.depth >= 4 ? 1 : 0) - (base ? fx.run.revealDiscount || 0 : 0));
      if (cost) { sanity(run, -cost); res.sanityLoss += cost; run.fight.sanityLost += cost; }
    }
  }

  /* Wraps Engine.applyMove with ambush detection, sanity costs and silver. */
  function act(run, move, estimate) {
    const g = run.fight.game;
    const deadBefore = new Set(g.pieces.filter(p => p.owner === 'player' && !p.alive).map(p => p.id));
    const ev = Engine.applyMove(g, move);
    ev.sanityLoss = 0; ev.ambush = null; ev.estimate = estimate;
    const res = { reveals: [], sanityLoss: 0 };
    applyRevealCosts(run, ev.reveals, res);
    if (ev.eyeSeen && ev.eyeSeen.length && run.mode === 'run') {
      const cost = ev.eyeSeen.length * C.SANITY.eye;
      sanity(run, -cost); res.sanityLoss += cost; run.fight.sanityLost += cost;
    }
    ev.sanityLoss = res.sanityLoss;
    grieve(run, ev);
    tally(run, ev.fired);
    if (ev.attack && estimate != null) {
      const r = ev.attack.result;
      const surprise = (ev.side === 'player' && (r === 'attacker' || r === 'capture') && estimate < 0.4) ||
                       (ev.side === 'enemy' && r === 'defender' && estimate > 0.6);
      if (surprise) {
        const fx = effects(run);
        ev.ambush = { silver: C.SILVER.ambush + (fx.run.ambushSilver || 0), sanity: fx.run.ambushSanity || 0, estimate };
        run.fight.ambushes++;
        if (run.mode === 'run') {
          silver(run, ev.ambush.silver); sanity(run, ev.ambush.sanity);
          run.fight.silverGained += ev.ambush.silver; run.stats.ambushes++;
        }
      }
    }
    if (run.mode === 'run') {
      const fx = effects(run);
      const died = g.pieces.filter(p => p.owner === 'player' && !p.alive && !deadBefore.has(p.id) && p.type !== 'banner');
      if (died.length && fx.run.silverPerDeath) { silver(run, died.length * fx.run.silverPerDeath); ev.deathSilver = died.length * fx.run.silverPerDeath; }
    }
    return ev;
  }

  /* The Order: spend sanity to raise your strongest fallen piece, face down, on your back row. Free of the turn. */
  function raiseCost(run) { return effects(run).run.raiseCost || 6; }
  function raisesLeft(run) { const g = run.fight && run.fight.game; return (g && g.uses && g.uses.player.raise) || 0; }
  function raiseTarget(run) {
    const f = run.fight, g = f && f.game;
    if (!g || run.sanity <= raiseCost(run) || !Engine.canAction(g, 'player', 'raise')) return null;
    const ok = Engine.ACTIONS.raise.targets(Engine.viewFor(g, 'player'), 'player');
    const fallen = g.pieces.filter(p => ok.indexOf(p.id) >= 0);
    fallen.sort((a, b) => (INFO[b.type].rank || 0.5) - (INFO[a.type].rank || 0.5));
    return fallen[0] || null;
  }
  function raise(run) {
    const p = raiseTarget(run);
    if (!p) return null;
    const ev = Engine.useAction(run.fight.game, 'player', 'raise', p.id);
    if (!ev || !p.alive) return null;
    const cost = raiseCost(run);
    sanity(run, -cost); run.fight.sanityLost += cost;
    const res = { raised: p.id, sanityLoss: cost, fired: ev.fired };
    grieve(run, res);
    tally(run, res.fired);
    return res;
  }

  /* An action of the player's (Engine.ACTIONS: Forward!, Sleight, Prod), counted for the end card. A horror it
   * shows (a prodded trap) costs the sighting's sanity, as every sighting does. Returns the event, or null when it
   * is not allowed. (Raise goes through Run.raise, which pays its sanity.) A turn-using action (Prod) passes the
   * turn: the horrors move next. */
  function useAction(run, id, target) {
    const g = run.fight && run.fight.game;
    if (!g) return null;
    const ev = Engine.useAction(g, 'player', id, target === undefined ? null : target);
    if (!ev) return null;
    actionCosts(run, ev);
    return ev;
  }
  function actionCosts(run, ev) {
    const res = { reveals: [], sanityLoss: 0 };
    applyRevealCosts(run, ev.reveals, res);
    ev.sanityLoss = res.sanityLoss;
    grieve(run, ev);
    tally(run, ev.fired);
  }

  /* The Mourner feels every loss of sanity, and learns what one of your hidden pieces is. */
  function grieve(run, res) {
    if (!run.fight || !run.fight.grief || !(res.sanityLoss > 0)) return;
    const g = run.fight.game;
    if (g.phase === 'over') return;
    const gev = Engine.withEvent(g, {}, e => {
      res.grief = Engine.callOne(g, 'player');
      if (res.grief) Engine.checkMaskContradictions(g, []);
      return e;
    });
    if (gev.fired.length) res.fired = (res.fired || []).concat(gev.fired);
    // What grief found out joins the event's reveals and their causes, as every other reveal does (a fight's
    // start keeps every piece in res.allReveals, a move in ev.reveals), so the telemetry counts it.
    if (gev.reveals.length) {
      const into = res.allReveals || (res.reveals = res.reveals || []);
      for (const id of gev.reveals) if (into.indexOf(id) < 0) into.push(id);
      res.revealCause = Object.assign(res.revealCause || {}, gev.revealCause);
    }
  }

  function playerMove(run, move) {
    const g = run.fight.game;
    const estimate = move.attack ? AI.estimate(Engine.viewFor(g, 'enemy'), move.pieceId, move.attack) : null;
    return act(run, move, estimate);
  }

  function enemyMove(run, rng) {
    const g = run.fight.game;
    const view = Engine.viewFor(g, 'enemy');
    // A turn-using action, when the horrors hold one and it is worth more than a move (AI.chooseAction).
    const a = AI.chooseAction(view);
    if (a) {
      const ev = Engine.useAction(g, 'enemy', a.id, a.target);
      if (ev) { actionCosts(run, ev); return ev; }
    }
    const move = AI.chooseMove(view, { rng: rng || rngOf(run) });
    const estimate = move.attack ? AI.estimate(view, move.pieceId, move.attack) : null;
    return act(run, move, estimate);
  }

  /* What the enemy believed about each of your pieces at the end. */
  function enemyBeliefs(g) {
    const view = Engine.viewFor(g, 'enemy');
    const b = AI.beliefs(view);
    return g.pieces.filter(p => p.owner === 'player').map(p => {
      const seen = view.pieces.find(x => x.id === p.id);
      let top = null, prob = 0;
      if (seen.revealed && seen.type) { top = seen.type; prob = 1; }
      else if (b.pieces[p.id]) for (const [t, pr] of Object.entries(b.pieces[p.id].probs)) if (pr > prob) { top = t; prob = pr; }
      return { id: p.id, unit: p.unit, type: p.type, alive: p.alive, believed: top, prob, masked: !!p.mask, fooled: !!top && top !== p.type && prob >= 0.5 };
    });
  }

  /* The fight's firings for the end card, most first: [{ rule, side, n }]. */
  function firedList(f) {
    return Object.entries((f && f.fired) || {}).map(([k, n]) => { const [rule, side] = k.split('|'); return { rule, side, n }; })
      .sort((a, b) => b.n - a.n || (a.side === 'player' ? -1 : 1));
  }
  function endFight(run) {
    const f = run.fight, g = f.game;
    const won = g.winner === 'player';
    const summary = { won, draw: g.winner === 'draw', reason: g.reason, kind: f.kind, boss: f.boss, name: f.name,
      fallen: [], wounded: [], quirks: [], silver: 0, sanity: 0, ambushes: f.ambushes, sanityLost: f.sanityLost,
      beliefs: enemyBeliefs(g), turns: g.turnCount, fired: firedList(f) };
    if (run.mode !== 'run') { run.screen = 'fight'; run.result = summary; return summary; }

    run.stats.fights++;
    if (won) run.stats.wins++; else run.stats.losses++;
    const fx = effects(run);
    for (const p of g.pieces.filter(x => x.owner === 'player' && x.unit && x.unit !== 'tome')) {
      const u = run.army.find(x => x.uid === p.unit);
      if (!u) continue;
      const before = u.kills;
      u.kills += p.kills;
      run.stats.kills += p.kills;
      if (!p.alive) {
        // As in Stratego, a fight is a fight: whoever fell in it stands up again after it.
        summary.wounded.push({ name: roleName(u), type: u.type, by: p.killedBy });
      }
      for (const at of [2, 5]) if (before < at && u.kills >= at) { const q = giveQuirk(run, u, at === 5 ? 2 : 1); if (q) summary.quirks.push({ name: roleName(u), type: u.type, quirk: q }); }
      // The Grand Army's field promotions: every third horror destroyed, one rank, up to 6.
      const every = fx.run.fieldPromote;
      if (every && Math.floor(u.kills / every) > Math.floor(before / every) && canPromote(u) && C.PROMOTE[u.type] !== 'warlord') {
        const r = promote(run, u.uid); if (r) (summary.promoted = summary.promoted || []).push({ name: roleOf(r.from), from: r.from, to: r.to });
      }
    }
    if (won) {
      const gain = f.kind === 'boss' ? C.SILVER.boss : range(run, f.kind === 'elite' ? C.SILVER.elite : C.SILVER.win);
      const total = Math.round((gain + (fx.run.silverPerWin || 0)) * (fx.run.silverMult || 1));
      silver(run, total); summary.silver = total;
      const heal = (fx.run.sanityPerWin || 0) + (f.kind === 'boss' ? C.SANITY.bossWin : 0);
      if (fx.run.finds && rand(run) < fx.run.finds) { const id = giveRandomRelic(run); summary.find = relicName(id); }
      if (f.kind === 'boss') run.mastersSlain = (run.mastersSlain || 0) + 1;
      if (fx.run.rites && f.kind === 'boss') { run.rites = (run.rites || 0) + 1; summary.rite = true; }
      if (fx.run.parts) { const n = g.pieces.filter(p => p.owner === 'enemy' && !p.alive && p.type !== 'banner').length; run.parts = (run.parts || 0) + n; summary.parts = n; }
      if (heal) { sanity(run, heal); summary.sanity += heal; }
    } else {
      // A lost fight ends the descent, unless the Witch Bottle breaks in its place.
      if (fx.run.secondChance && !run.bottleBroken) {
        run.bottleBroken = true;
        run.relics = run.relics.filter(id => id !== 'witch_bottle');
        summary.secondChance = true;
      }
    }
    run.result = summary;
    run.fight = null;

    const movers = run.army.filter(u => INFO[u.type].mover).length;
    if (!won && !summary.secondChance) return endRun(run, false, 'defeat', summary);
    if (movers === 0) return endRun(run, false, 'army', summary);
    if (won) { run.screen = 'reward'; run.pending = { options: rewardOptions(run, f.kind), boss: f.kind === 'boss' }; }
    else {
      run.screen = 'map';
      // Saved by the bottle: fall back one step from whatever beat you.
      run.pos = run.prevPos || null;
      summary.retreat = true;
    }
    return summary;
  }

  function endRun(run, won, reason, summary) {
    run.screen = 'over';
    run.over = { won, reason, act: run.act };
    return summary;
  }

  /* ---------- Rewards, recruits, shop, camp ---------- */
  // Chance that a new piece comes with an ability, by where it comes from.
  const ABILITY_CHANCE = { reward: 0.35, recruit: 0.6, shop: 0.45, stair: 0.3 };
  function unitOffers(run, n, chance, weights) {
    const out = [];
    const w = Object.assign({}, weights || C.RECRUIT_WEIGHTS[run.act]);
    for (let i = 0; i < n; i++) {
      const t = pickWeighted(run, w);
      out.push(newcomer(run, t, chance == null ? ABILITY_CHANCE.reward : chance));
      w[t] *= 0.35;
    }
    return out;
  }
  /* The trader's hands for hire: one of each kind of army, so a build can be aimed for. */
  const SHOP_SLOTS = [
    { name: 'light', types: { runner: 3, seer: 2, assassin: 2, martyr: 2 } },
    { name: 'middle', types: { sapper: 3, major: 3, colonel: 1 } },
    { name: 'heavy', types: { colonel: 3, captain: 2, warlord: 0.6 } },
    { name: 'trap', types: { mine: 1 } },
  ];
  function abilityPrice(o) { return o.quirks.reduce((a, q) => a + 0.3 * (C.QUIRKS[q].tier || 1), 1); }
  function relicOffers(run, n, rarePref) {
    let pool = shuffled(run, relicPool(run));
    if (rarePref) pool.sort((a, b) => (C.RELICS[b].rarity === 'rare') - (C.RELICS[a].rarity === 'rare'));
    return pool.slice(0, n).map(id => ({ kind: 'relic', id }));
  }
  // The Works refits a piece with 3 parts: a rank higher, armour (Steady: wins ties) or gears (Light-footed: moves two).
  function refitOffers(run) {
    if (!effects(run).run.parts || (run.parts || 0) < 3) return [];
    const out = [], pick = list => list[Math.floor(rand(run) * list.length)];
    const up = run.army.filter(u => canPromote(u) && C.PROMOTE[u.type] !== 'warlord');
    if (up.length) out.push({ kind: 'refit', what: 'rank', uid: pick(up).uid });
    const armour = run.army.filter(u => INFO[u.type].mover && u.quirks.indexOf('steady') < 0);
    if (armour.length) out.push({ kind: 'refit', what: 'armour', uid: pick(armour).uid });
    const gears = run.army.filter(u => INFO[u.type].mover && !INFO[u.type].far && u.quirks.indexOf('quick') < 0);
    if (gears.length) out.push({ kind: 'refit', what: 'gears', uid: pick(gears).uid });
    return out;
  }
  function rewardOptions(run, kind) {
    const refits = refitOffers(run);
    // Elites and masters also offer a piece with an ability for certain: uncommon or better, rare from a master.
    // (only kinds of piece that can carry an ability that rare)
    const gifted = minTier => {
      const w = {}; for (const [t, x] of Object.entries(C.RECRUIT_WEIGHTS[run.act])) if (C.EARNABLE.some(q => (C.QUIRKS[q].tier || 1) >= minTier && C.QUIRKS[q].fits(t))) w[t] = x;
      return newcomer(run, pickWeighted(run, w), 1, minTier);
    };
    if (kind === 'elite') return relicOffers(run, 2, false).concat([gifted(2)], refits);
    if (kind === 'boss') return relicOffers(run, 2, true).concat([gifted(3)], refits);
    const opts = unitOffers(run, 2).concat(refits);
    const promotable = run.army.filter(canPromote);
    if (rand(run) < 0.45 && relicPool(run).length) opts.push(relicOffers(run, 1)[0]);
    else if (promotable.length) { const u = promotable[Math.floor(rand(run) * promotable.length)]; opts.push({ kind: 'promote', uid: u.uid }); }
    else opts.push(unitOffers(run, 1)[0]);
    return opts;
  }

  function takeOffer(run, o) {
    if (o.kind === 'unit') {
      const u = addUnit(run, o.type); u.quirks = (o.quirks || []).slice();
      return `${articleCap(u.name)} ${C.label('player', u.type)}${u.quirks.length ? ` (${u.quirks.map(quirkName).join(', ')})` : ''} joins the expedition.`;
    }
    if (o.kind === 'relic') { giveRelic(run, o.id); return `You take ${C.RELICS[o.id].name}.`; }
    if (o.kind === 'promote') { const p = promote(run, o.uid); return p ? `Your ${C.label('player', p.from)} is now a ${C.label('player', p.to)}.` : ''; }
    if (o.kind === 'refit') {
      const u = run.army.find(x => x.uid === o.uid);
      if (!u || (run.parts || 0) < 3) return '';
      run.parts -= 3;
      if (o.what === 'rank') { const p = promote(run, u.uid); return p ? `Refitted: your ${C.label('player', p.from)} is now a ${C.label('player', p.to)}.` : ''; }
      const q = o.what === 'armour' ? 'steady' : 'quick';
      if (u.quirks.indexOf(q) < 0) u.quirks.push(q);
      return `Refitted: your ${C.label('player', u.type)} has ${o.what === 'armour' ? 'armour (wins tied fights)' : 'gears (moves two squares)'}.`;
    }
    return '';
  }

  function chooseReward(run, idx) {
    const pend = run.pending;
    const text = idx == null ? 'You move on.' : takeOffer(run, pend.options[idx]);
    afterReward(run);
    return text;
  }
  function afterReward(run) {
    const wasBoss = run.pending && run.pending.boss;
    run.pending = null;
    if (wasBoss) {
      if (run.act >= C.ACTS.length) return endRun(run, true, 'victory');
      run.act++;
      run.pos = null;
      run.map = generateMap(run);
      run.maxSanity += 4;
      sanity(run, 8);
      run.newFloor = true;
      // Word goes up the stair, and more of the town comes down after you.
      run.reinforced = [];
      const n = run.act >= 5 ? 3 : 2;
      for (const o of unitOffers(run, n, ABILITY_CHANCE.stair)) { const u = addUnit(run, o.type); u.quirks = o.quirks.slice(); run.reinforced.push(u.uid); }
    }
    run.screen = 'map';
  }

  function recruitPick(run, idx) {
    const text = idx == null ? 'You go on alone.' : takeOffer(run, run.pending.offers[idx]);
    run.pending = null; run.screen = 'map';
    return text;
  }

  function openShop(run) {
    const units = SHOP_SLOTS.map(sl => unitOffers(run, 1, ABILITY_CHANCE.shop, sl.types)[0]).map(o => Object.assign(o, { price: priceOf(run, Math.round(C.UNIT_PRICE[o.type] * abilityPrice(o))) }));
    const relics = relicOffers(run, 3).map(o => Object.assign(o, { price: priceOf(run, C.RELICS[o.id].price) }));
    run.pending = { units, relics, sold: [] };
    run.screen = 'shop';
  }
  function priceOf(run, base) { return Math.round(base * (1 - (effects(run).run.discount || 0))); }
  const SERVICES = {
    rest: { name: 'A night at the inn', text: 'Recover 12 sanity.', price: 30 },
    promote: { name: 'Training', text: 'Promote one piece a rank.', price: C.PROMOTE_PRICE },
    cleanse: { name: 'Cleansing rite', text: 'Remove the Marked curse from a piece.', price: 25 },
  };
  function buy(run, what, arg) {
    const p = run.pending;
    let price, text;
    if (what === 'unit' || what === 'relic') {
      const o = (what === 'unit' ? p.units : p.relics)[arg];
      if (!o || p.sold.indexOf(what + arg) >= 0) return null;
      price = o.price;
      if (run.silver < price) return null;
      silver(run, -price); p.sold.push(what + arg);
      return takeOffer(run, o);
    }
    const s = SERVICES[what];
    if (!s || run.silver < priceOf(run, s.price)) return null;
    price = priceOf(run, s.price);
    if (what === 'rest') { sanity(run, 12); text = 'You sleep without dreaming. Mostly.'; }
    if (what === 'promote') { const r = promote(run, arg); if (!r) return null; text = `Your ${C.label('player', r.from)} is now a ${C.label('player', r.to)}.`; }
    if (what === 'cleanse') { const u = run.army.find(x => x.uid === arg); if (!u || u.quirks.indexOf('marked') < 0) return null; u.quirks = u.quirks.filter(q => q !== 'marked'); text = `Your ${C.label('player', u.type)} is no longer watched.`; }
    silver(run, -price);
    return text;
  }
  function leave(run) { run.pending = null; run.screen = 'map'; }

  function restAmount(run) { return C.SANITY.rest - (run.depth >= 2 ? 5 : 0); }
  function canWhelp(run) { return !!effects(run).run.litters && run.army.filter(u => (C.STARTS[run.startId].animals || []).indexOf(u.type) >= 0).length >= 2; }
  function campWhelp(run) {
    if (!canWhelp(run)) return null;
    const u = recruitUnit(run, 'runner', ABILITY_CHANCE.stair); leave(run);
    return `Two of the dogs have whelped in the straw. A new ${C.label('player', u.type)}${u.quirks.length ? ` (${quirkName(u.quirks[0])})` : ''} joins the pack.`;
  }
  function campRest(run) { const n = restAmount(run); sanity(run, n); leave(run); return `You rest by the fire. (+${n} sanity)`; }
  function campTrain(run, uid) { const r = promote(run, uid); if (!r) return null; leave(run); return `Your ${C.label('player', r.from)} is now a ${C.label('player', r.to)}.`; }

  /* ---------- Events ---------- */
  function openEvent(run) {
    let pool = C.EVENTS.filter(e => run.seenEvents.indexOf(e.id) < 0 && (!e.when || e.when(run, R)));
    if (!pool.length) pool = C.EVENTS.filter(e => !e.when || e.when(run, R));
    const e = pool[Math.floor(rand(run) * pool.length)];
    run.seenEvents.push(e.id);
    run.pending = { id: e.id, outcome: null };
    run.screen = 'event';
  }
  function eventOf(run) { return C.EVENTS.find(e => e.id === run.pending.id); }
  function eventOptions(run) {
    const e = eventOf(run);
    return e.options.map(o => ({ label: o.label, hint: typeof o.hint === 'function' ? o.hint(run) : o.hint, ok: !o.when || o.when(run, R) }));
  }
  function eventChoose(run, idx) {
    const e = eventOf(run), o = e.options[idx];
    if (!o || (o.when && !o.when(run, R)) || run.pending.outcome) return null;
    run.pending.outcome = o.apply(run, R) || '';
    return run.pending.outcome;
  }
  function eventDone(run) {
    leave(run);
  }

  /* ---------- Quick fight (no run) ---------- */
  function quickFight(presetId, seed) {
    const run = { version: 1, mode: 'quick', presetId, rngState: (seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1, relics: [], screen: 'fight' };
    const g = Engine.createGame(presetId);
    Engine.placeArmy(g, 'enemy', AI.chooseSetup(g, 'enemy', rngOf(run)));
    Engine.placeArmy(g, 'player', AI.chooseSetup(g, 'player', rngOf(run)));
    run.fight = { kind: 'fight', name: Engine.PRESETS[presetId].name, text: '', game: g, bench: [], ambushes: 0, sanityLost: 0, silverGained: 0, startNotes: [] };
    return run;
  }

  return {
    VERSION, sanitize, useAction, relicPool, newRun, rand, sanity, silver, addUnit, removeUnit, giveRelic, giveRandomRelic, relicName, giveQuirk, quirkName, rewardOptions, openShop, rollAbility, newcomer, recruitUnit, SHOP_SLOTS, ABILITY_CHANCE,
    canPromote, promote, effects, capacity, availableNodes, nodeById, allNodes, enterNode,
    bossOf, masterRules, restAmount, raise, raiseTarget, raiseCost, raisesLeft, canWhelp, campWhelp, priceOf, refitOffers, benchSwap, reshuffle, beginFight, playerMove, enemyMove, enemyBeliefs, endFight,
    chooseReward, recruitPick, buy, SERVICES, leave, campRest, campTrain,
    eventOf, eventOptions, eventChoose, eventDone, quickFight,
  };
});
