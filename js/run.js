/* None of Us May Wake: the run. Map, nodes, the persistent army, sanity, silver, relics,
 * rewards, shops, camps, events, and the fight controller that wraps the engine
 * (ambushes, sanity costs, kill credit, the enemy's beliefs at the end).
 * Plain JSON state, so a run can be saved and resumed.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const dep = (file, key) => isNode ? require('./' + file + '.js') : root.FD[key];
  const api = factory(dep('engine', 'Engine'), dep('deduce', 'Deduce'), dep('ai', 'AI'), dep('content', 'Content'), dep('search', 'Search'));
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Run: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, Deduce, AI, C, Search) {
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
  const shuffled = (run, arr) => shuffleWith(arr, rngOf(run));
  const range = (run, [a, b]) => a + Math.floor(rand(run) * (b - a + 1));
  // A relic with a flag of its own (the revised catalog) plays only while the run holds that flag.
  // Your tactics' rules (docs/ENGINE_REWORK.md section 4) are side mods as a relic's are: run.tactics, a copy each.
  const effects = run => C.relicEffects(run.relics, run.mode === 'run' ? startOf(run) : null, (run && run.flags) || {}, run && run.tactics, run && run.drill);
  // The expedition as this descent plays it: its own record, or its variant laid over it (run.variant, docs/ACCESSIONS.md 4).
  const startOf = run => C.startOf(run && run.startId, !!(run && run.variant));

  /* ---------- Run creation ---------- */
  // The save's shape (docs/ROGUELIKE.md 3.10): 4 since the rule registry (s.uses, s.extra, run.fight.report and
  // run.fight.fired); 5 since the cap of 13 (run.lineup, run.fight.host and its lineup step, u.trackSteps, u.fights);
  // 6 since stacking (docs/STACKING.md 3.5: the Witch Bottle's run.bottlesBought and run.bottleWear, and the memos of
  // the Masonry Lens, the Coal-Hole Cover and the Missing Courier’s Dispatch in their counted shapes).
  // 7 since the masters' ordeals (docs/ORDEALS.md 4.2: run.ordeals, run.ordealSeed, run.fight.ordeals, and on a game
  // s.ordeals, s.ordealBag, s.ruled and s.ruledWhy, every one optional and filled by Engine.ensureRuleState).
  // A save of version 4 to 7 is carried over by sanitize (MIN_VERSION, the migrate chain); an older one is not resumed (OLD_SAVE says why).
  // 8 since the sanity pass (docs/SANITY.md 15: run.innNights and run.floorRouted; on a fight under way f.field, f.falls,
  // f.down, f.tollPaid, f.fallOrder, f.stared, f.wakePaid and f.mind, each optional).
  const VERSION = 14, MIN_VERSION = 4;
  const OLD_SAVE = 'That descent was saved by an older version of the game and cannot be resumed.';
  const canResume = saved => !!(saved && saved.mode === 'run' && saved.screen !== 'over' && (saved.version || 1) >= MIN_VERSION);
  /* A save, made safe to load: relic and ability ids this build does not know are dropped (from the relics, the
   * army, a fight's pieces, the offers waiting on a screen and the last fight's summary), so no screen looks up
   * a missing record. Returns the run. */
  function sanitize(run) {
    if (!run || typeof run !== 'object') return run;
    if (run.mode === 'run' && (run.version || 1) >= MIN_VERSION && (run.version || 1) < VERSION) migrate(run);
    // The action economy's flags (js/grants.js): unknown ones are dropped, and the revised texts follow the run.
    setFlags(run, run.flags);
    const okRelic = id => !!C.RELICS[id], okQuirk = q => !!C.QUIRKS[q];
    const quirks = list => (Array.isArray(list) ? list.filter(okQuirk) : []);
    // A card's choices: a Teach card loses an ability this build does not know, and a card left with no choice goes.
    const offer = o => {
      asTactic(o);
      if (o && o.quirks) o.quirks = quirks(o.quirks);
      if (o && Array.isArray(o.choices)) o.choices = o.choices.filter(c => c && (c.q == null || okQuirk(c.q)));
      return o;
    };
    const live = o => o && (!Array.isArray(o.choices) || o.choices.length) && (o.kind !== 'relic' || okRelic(o.id) || o.evolution && o.choices?.every(c => okRelic(c.id))) &&
      (o.kind !== 'tactic' || !!C.TACTICS[o.id]) && (o.kind !== 'tactics' || (o.ids = (o.ids || []).filter(id => C.TACTICS[id])).length > 0);
    /* Tactics (docs/ENGINE_REWORK.md section 9.1): a combo relic that became a tactic moves from the relics to the
     * tactics, a copy each, and a card that offered it offers the tactic. */
    run.tactics = Array.isArray(run.tactics) ? run.tactics.filter(id => C.TACTICS[id]) : [];
    // Drill's steps (phase 6): a tactic's own, kept as numbers.
    if (run.drill && typeof run.drill === 'object') {
      const kept = {};
      for (const [id, d] of Object.entries(run.drill)) if (C.TACTICS[id] && d && (d.sharp || d.wide)) kept[id] = { sharp: d.sharp ? 1 : 0, wide: Math.max(0, Math.floor(+d.wide || 0)) };
      run.drill = kept;
    } else delete run.drill;
    if (Array.isArray(run.relics)) for (const id of run.relics) if (!C.RELICS[id] && (C.TACTICS[id] || C.MERGED_RELICS[id])) run.tactics.push(C.MERGED_RELICS[id] || id);
    // A descent saved before the starting tactics (docs/ENGINE_REWORK.md section 11) is given its expedition's, once.
    if (run.mode === 'run' && !run.startKit) { for (const id of startOf(run).tactics || []) if (C.TACTICS[id] && run.tactics.indexOf(id) < 0) run.tactics.push(id); run.startKit = 1; }
    const asTactic = o => {
      // A relic the audit merged into another (C.RELIC_MERGES, docs/RELIC_AUDIT.md): the card offers the one it went into.
      if (o && o.kind === 'relic' && o.id && !C.RELICS[o.id] && C.RELIC_MERGES[o.id]) o.id = C.RELIC_MERGES[o.id];
      if (Array.isArray(o && o.choices)) for (const c of o.choices) if (c && c.id && !C.RELICS[c.id] && C.RELIC_MERGES[c.id]) c.id = C.RELIC_MERGES[c.id];
      if (o && o.kind === 'relic' && o.id && !C.RELICS[o.id] && C.MERGED_RELICS[o.id]) o.id = C.MERGED_RELICS[o.id];
      if (o && o.kind === 'relic' && o.id && !C.RELICS[o.id] && C.TACTICS[o.id]) o.kind = 'tactic';
      return o;
    };
    if (Array.isArray(run.relics)) {
      // A relic the audit merged into another (docs/RELIC_AUDIT.md) is held as the one it went into, a copy each.
      run.relics = run.relics.map(id => !C.RELICS[id] && C.RELIC_MERGES[id] ? C.RELIC_MERGES[id] : id);
      // A retired relic (the Service Revolver, the Salt Line, the audit's: Content.RETIRED_RELICS) is paid back at its price.
      for (const id of run.relics) if (C.RETIRED_RELICS[id] && !C.RELICS[id]) run.silver = (run.silver || 0) + C.RETIRED_RELICS[id].price;
      run.relics = run.relics.filter(okRelic);
    }
    let trapIndex = 0;
    const kits = new Map();
    for (const u of run.army || []) {
      u.quirks = quirks(u.quirks);
      // The Last Covenant's lent mutations: only those the soldier still holds.
      if (u.lent != null) { u.lent = Array.isArray(u.lent) ? u.lent.filter(q => u.quirks.includes(q)) : []; if (!u.lent.length) delete u.lent; }
      if (run.startId === 'watch' && u.type === 'mine' && !u.admitted) {
        const base = C.watchTrap(u);
        const kit = base || C.WATCH_TRAPS[trapIndex % C.WATCH_TRAPS.length];
        if (!base) u.quirks.push(kit);
        kits.set(u.uid, kit);
        trapIndex++;
      }
    }
    const g = run.fight && run.fight.game;
    // Upgrade arranged pieces before their first turn. A battle in progress keeps the rules it started with.
    if (g) for (const p of g.pieces || []) {
      p.quirks = quirks(p.quirks);
      if (g.phase === 'deploy' && p.owner === 'player' && kits.has(p.unit) && !C.watchTrap(p)) p.quirks.push(kits.get(p.unit));
    }
    if (Array.isArray(g?.reserveRoster)) g.reserveRoster = g.reserveRoster
      .filter(p => p && INFO[p.type]?.mover && run.army.some(u => u.uid === p.unit))
      .map(p => ({ ...p, quirks: quirks(p.quirks) }));
    if (g?.memo?.player?.wire && run.startId === 'watch') {
      const ids = [g.memo.player.wire].concat(Array.isArray(g.memo.player.wireSegs) ? g.memo.player.wireSegs : []).flatMap(w => [w.a, w.b]);
      for (const id of ids) {
        const p = Engine.byId(g, id);
        if (p?.alive && p.owner === 'player' && p.type === 'mine' && !p.revealed) Engine.reveal(g, p, 'act');
      }
    }
    // A waiting screen's cards; the Dig's find keeps the reward screen that follows it (pend.then).
    const clean = pend => {
      if (!pend || typeof pend !== 'object') return;
      if (Array.isArray(pend.options)) pend.options = pend.options.map(offer).filter(live);
      if (Array.isArray(pend.spoils)) pend.spoils = pend.spoils.map(offer).filter(live);
      if (Array.isArray(pend.offers)) pend.offers = pend.offers.map(offer);
      if (pend.teach) { offer(pend.teach); if (!live(pend.teach)) pend.teach = null; }
      if (pend.study && typeof pend.study === 'object') for (const k of Object.keys(pend.study)) pend.study[k] = quirks(pend.study[k]);
      if (Array.isArray(pend.units)) pend.units = pend.units.map(offer);
      if (Array.isArray(pend.find)) pend.find = pend.find.filter(okRelic);
      // The trader's shelves: an unknown relic leaves one, and what was sold keeps pointing at the same goods.
      for (const [list, key] of [['relics', 'relic'], ['provisions', 'provision']]) {
        if (!Array.isArray(pend[list])) continue;
        const keep = [], sold = Array.isArray(pend.sold) ? pend.sold : [], kept = [];
        pend[list].forEach((o, i) => { if (o && okRelic(o.id)) { if (sold.indexOf(key + i) >= 0) kept.push(key + keep.length); keep.push(o); } });
        pend[list] = keep;
        pend.sold = sold.filter(k => !new RegExp('^' + key + '\\d+$').test(k)).concat(kept);
      }
      clean(pend.then);
    };
    clean(run.pending);
    if (run.screen === 'shop' && run.pending && !Array.isArray(run.pending.services)) {
      const p = run.pending;
      for (const [key, kind] of [['units', 'unit'], ['relics', 'relic'], ['provisions', 'provision']]) {
        p[key] = (p[key] || []).filter((_, i) => !(p.sold || []).includes(kind + i));
      }
      const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'shop stock', run.act, run.pos));
      run.pending = pickShopStock(run, p, rng);
    }
    if (run.screen === 'find' && !(run.pending && Array.isArray(run.pending.find) && run.pending.find.length)) {
      const then = run.pending && run.pending.then;
      run.pending = then || null; run.screen = then ? 'reward' : 'map';
    }
    if (run.mode === 'run') {
      run.ritebook = Array.isArray(run.ritebook) ? run.ritebook.filter(id => Object.hasOwn(C.RITES, id)) : [];
      run.witnesses = Array.isArray(run.witnesses) ? run.witnesses.filter(uid => typeof uid === 'string') : [];
      if (run.fight && Array.isArray(run.fight.witnessAttacks)) {
        run.fight.witnessAttacks = run.fight.witnessAttacks.filter(uid => run.witnesses.includes(uid));
      }
      run.pacts = Array.isArray(run.pacts) ? run.pacts.filter(id => Object.hasOwn(C.PACTS, id)) : [];
      anatomyOf(run);
      // The gifts waiting on the map, each kind by its shape (docs/OCCULT_OVERHAUL.md sections 5 to 7).
      const boonOk = b => {
        if (!b || typeof b !== 'object') return false;
        if (b.kind === 'inherit') return typeof b.uid === 'string';
        if (b.kind === 'recruit') return Array.isArray(b.offers);
        if (b.kind === 'covenant') return Array.isArray(b.draft) && typeof b.floor === 'number';
        // The Annotated Floor-Plan's room changed on its floor; the Garrison Diary's lesson for one soldier.
        if (b.kind === 'plan') return Number.isInteger(b.floor);
        if (b.kind === 'lesson') return typeof b.uid === 'string' && Array.isArray(b.draft) && b.draft.every(q => typeof q === 'string');
        return ['notes', 'rite', 'relic'].includes(b.kind) && Array.isArray(b.draft);
      };
      run.boons = Array.isArray(run.boons) ? run.boons.filter(boonOk) : [];
      run.lore = Object.fromEntries(Object.entries(C.LORE).flatMap(([id, item]) =>
        run.lore?.[id] > 0 ? [[id, Math.min(item.max || Engine.MANY, Engine.copies(run.lore, id))]] : []));
      run.bargains = Object.fromEntries(Object.keys(C.BOSS_POOL).flatMap(act => Array.isArray(run.bargains?.[act])
        ? [[act, run.bargains[act].filter(id => Object.hasOwn(C.BARGAINS, id))]] : []));
      if (run.screen === 'reading' && (!run.pending || !Array.isArray(run.pending.shelves))) openReading(run);
      // A save from before the rooms had three shelves keeps three, and the tactic shelf beside them.
      if (run.screen === 'reading' && run.pending.shelves.filter((card, i) => (run.pending.types || [])[i] !== 'tactic').length > 3) {
        const p = run.pending;
        const open = p.shelves.map((card, i) => card && !p.sold[i] ? i : -1).filter(i => i >= 0);
        const keep = open.filter(i => p.types[i] !== 'tactic').slice(0, 3).concat(open.filter(i => p.types[i] === 'tactic'));
        run.pending = { types: keep.map(i => p.types[i]), shelves: keep.map(i => p.shelves[i]), sold: [], rerolls: 0 };
      }
      drawState(run);
      run.raresOffered = run.raresOffered.filter(okRelic);
      run.legendsOffered = run.legendsOffered.filter(id => typeof id === 'string');
    }
    if (run.result && Array.isArray(run.result.quirks)) run.result.quirks = run.result.quirks.filter(q => q && okQuirk(q.quirk));
    if (run.mode === 'run') {
      // The lineup and the bench name only pieces still on the roster; a fight's lineup step keeps a host to show.
      const on = uid => typeof uid === 'string' && (run.army || []).some(u => u.uid === uid);
      if (run.lineup != null) run.lineup = Array.isArray(run.lineup) ? run.lineup.filter(on) : null;
      const f = run.fight;
      if (f && typeof f === 'object') {
        if (Array.isArray(f.bench)) f.bench = f.bench.filter(on);
        if (f.host?.base) freezeLegacyHost(run);
        if (f.stage === 'lineup') {
          f.lineup = Array.isArray(f.lineup) ? f.lineup.filter(on) : defaultFielded(run);
          const h = f.host;
          const okHost = h && typeof h === 'object' && (h.copy ? !!C.BOSSES[h.copy] : h.army?.banner === 1);
          if (!okHost || !Engine.BOARDS[f.board]) { run.fight = null; run.screen = 'map'; run.pos = run.prevPos || null; }
          else syncBench(run);
        }
      }
    }
    // Old Habits' record of the last setups: a list of lists of { r, c, k }, or nothing.
    if (run.lastSetups != null && !Array.isArray(run.lastSetups)) delete run.lastSetups;
    // The ordeals: an id this build does not know is dropped, from the descent's deal and from a fight's.
    if (run.mode === 'run') {
      if (run.ordeals && typeof run.ordeals === 'object') {
        for (const act of Object.keys(run.ordeals)) {
          const d = run.ordeals[act];
          if (!d || typeof d !== 'object') { run.ordeals[act] = null; continue; }
          if (d.id != null && !C.ORDEALS[d.id]) d.id = null;
          if (d.second != null && !C.ORDEALS[d.second]) d.second = null;
        }
      }
      const f = run.fight;
      if (f && typeof f === 'object' && Array.isArray(f.ordeals)) f.ordeals = f.ordeals.filter(o => o && C.ORDEALS[o.id]);
      if (f && f.game && Array.isArray(f.game.ordeals)) f.game.ordeals = f.game.ordeals.filter(o => o && C.ORDEALS[o.id]);
      if (run.terror == null) run.terror = Math.max(0, Math.min(5, run.depth | 0));
      run.terror = Math.max(0, Math.min(5, run.terror | 0));
      delete run.depth;
      delete run.terrorSet;
      delete run.reserves;
    }
    sanitizeMemo(run);
    const fight = run.fight;
    const game = fight?.game;
    for (const state of [fight, game]) {
      if (!state) continue;
      if (state.wake) {
        state.wake.when = { kind: 'armyHalf' };
        if (state.wake.notBefore) state.wake.quiet = true;
        delete state.wake.notBefore;
      }
      if (fight.soldHour && !state.twists?.some(t => t.kind === 'pursuit') && !state.twistLoss?.pursuit) {
        (state.twists ||= []).push({ kind: 'pursuit' });
      }
    }
    if (game) {
      sanitizePlan(game);
      if (game.tide && game.tideDelay == null) game.tideDelay = pactCount(run, 'borrowedHours');
      if (game.phase === 'battle' && !game.openingArmy) {
        game.openingArmy = { player: Engine.openingCount(game, 'player'), enemy: Engine.openingCount(game, 'enemy') };
        for (const side of ['player', 'enemy']) {
          const pending = game.memo?.[side]?.committal;
          if (pending && pending.loss == null) pending.loss = Engine.armyLoss(game, Engine.opponent(side)) + 1;
        }
        for (const piece of game.pieces) {
          if (piece.heldTill > (game.moves?.[piece.owner] || 0)) piece.heldLoss = Engine.armyLoss(game, piece.owner) + 1;
        }
      }
    }
    return run;
  }
  /* The horrors' memory (docs/AI.md 6): kept only in its own shape, else dropped (made again on first use). */
  function sanitizeMemo(run) {
    if (!run || run.aiMemo === undefined) return run;
    const m = run.aiMemo;
    const sq = x => x && typeof x === 'object' && Number.isInteger(x.r) && Number.isInteger(x.c) && x.r >= 0 && x.c >= 0 && x.r < 16 && x.c < 16;
    if (!m || typeof m !== 'object' || m.v !== 1 || !Array.isArray(m.vols) || !Array.isArray(m.lull)) { delete run.aiMemo; return run; }
    m.vols = m.vols.filter(v => sq(v) && typeof v.tpl === 'string' && C.HORROR_LAYOUTS[v.tpl]).slice(-4);
    m.lull = m.lull.filter(sq).slice(-6);
    if (m.tempers !== undefined) { if (Array.isArray(m.tempers)) m.tempers = m.tempers.filter(t => typeof t === 'string' && C.TEMPERS[t]).slice(-2); else delete m.tempers; }
    return run;
  }
  /* The horrors' plan (g.aiPlan): only their own living pieces' roles; a malformed plan is dropped, and a fight with
   * none plays with no roles (weaker, but legal). */
  function sanitizePlan(g) {
    if (!g || g.aiPlan === undefined) return g;
    const pl = g.aiPlan, ROLES = ['sentinel', 'decoy', 'reserve'];
    const own = id => Array.isArray(g.pieces) && g.pieces.some(p => p.id === id && p.owner === 'enemy');
    if (!pl || typeof pl !== 'object' || typeof pl.roles !== 'object' || !pl.roles || Array.isArray(pl.roles)) { delete g.aiPlan; return g; }
    const roles = {};
    for (const id of Object.keys(pl.roles)) if (own(id) && ROLES.indexOf(pl.roles[id]) >= 0) roles[id] = pl.roles[id];
    const hist = {};
    if (pl.hist && typeof pl.hist === 'object' && !Array.isArray(pl.hist)) for (const k of Object.keys(pl.hist).slice(-HIST_MAX)) if (/^\d+$/.test(k) && Number.isInteger(pl.hist[k]) && pl.hist[k] > 0) hist[k] = pl.hist[k];
    g.aiPlan = { tpl: typeof pl.tpl === 'string' && C.HORROR_LAYOUTS[pl.tpl] ? pl.tpl : null, volume: own(pl.volume) ? pl.volume : null, roles,
      nests: Array.isArray(pl.nests) ? pl.nests.filter(n => n && Number.isInteger(n.r) && Number.isInteger(n.c)).map(n => ({ r: n.r, c: n.c })) : [] };
    if (Object.keys(hist).length) g.aiPlan.hist = hist;
    // The temperament (P8): its name, a mirror master's mark, a hungry host's lane, a cunning host's bait (its own piece),
    // the phases already told and the rules of yours it answered.
    if (typeof pl.temper === 'string' && C.TEMPERS[pl.temper]) g.aiPlan.temper = pl.temper;
    if (pl.mirror === true) g.aiPlan.mirror = true;
    if (Number.isInteger(pl.lane) && pl.lane >= 0 && pl.lane < 16) g.aiPlan.lane = pl.lane;
    if (own(pl.bait)) g.aiPlan.bait = pl.bait;
    // The types the roles and the bait were given for (planHolds): only their own pieces, only types that exist.
    if (pl.kinds && typeof pl.kinds === 'object' && !Array.isArray(pl.kinds)) {
      const k = {};
      for (const id of Object.keys(pl.kinds)) if (own(id) && typeof pl.kinds[id] === 'string' && INFO[pl.kinds[id]]) k[id] = pl.kinds[id];
      g.aiPlan.kinds = k;
    }
    if (pl.told && typeof pl.told === 'object') { const t = {}; for (const k of Object.keys(C.TEMPER_PHASE)) if (pl.told[k]) t[k] = 1; if (Object.keys(t).length) g.aiPlan.told = t; }
    if (Array.isArray(pl.answered)) { const a = pl.answered.filter(x => typeof x === 'string' && C.ANSWER_LINES[x]); if (a.length) g.aiPlan.answered = a; }
    // Combat rules (swap): the turns they swapped on (their own public turn count), so a reload weighs a swap the same.
    if (Array.isArray(pl.swaps)) { const a = pl.swaps.filter(k => Number.isInteger(k) && k >= 0).slice(-SWAPS_MAX); if (a.length) g.aiPlan.swaps = a; }
    // Combat rules (intent): the horrors' intention, over pieces of the fight. [AI agent, save round trip] A piece of it
    // may have changed sides while it is stored: kept as it was, so the decision after a reload is the same.
    if (pl.intent && AI.sanitizeIntent) {
      const known = id => Array.isArray(g.pieces) && g.pieces.some(p => p.id === id);
      const it = AI.sanitizeIntent(pl.intent, own, known); if (it) g.aiPlan.intent = it;
    }
    // The clue's schedule (AI.clueDue): the slot last read and the last clue said, so a reload says the same clues.
    if (pl.clued && AI.clueKept) { const c = AI.clueKept(pl.clued); if (c) g.aiPlan.clued = c; }
    return g;
  }
  /* The migrate chain: each step carries a save up one version, guarded by the version it reads, so a save of
   * version 5 never has its lineup read again off a board mid-fight. */
  function migrate(run) {
    const v = run.version || 1;
    if (v < 5) migrate5(run);
    if (v < 6) migrate6(run);
    if (v < 7) migrate7(run);
    if (v < 8) migrate8(run);
    if (v < 9) {
      run.ritebook = [];
      run.rngState0 = run.rngState;
      stockReadingRooms(run, run.map);
    }
    if (v < 10) {
      run.lore = {};
      run.bargains = {};
      run.pacts = [];
    }
    if (v < 11) {
      run.haunts = 0;
      if (run.startId === 'order' && Array.isArray(run.ritebook)) run.ritebook = [...new Set(run.ritebook)];
    }
    if (v < 12) run.witnesses = [];
    if (v < 13) migrate13(run);
    run.version = VERSION;
  }
  /* A save from before the Terrors (docs/TERRORS.md 6): its depth number becomes its Terror, and its sanity stays
   * as saved. The new rules apply from the next fight. Keyed by the field, so it is safe to run twice. */
  function migrate13(run) {
    if (run.terror == null) {
      run.terror = Math.max(0, Math.min(5, run.depth | 0));
      run.migratedTerror = true;
    }
    delete run.depth;
  }
  /* A save of version 7 (before the sanity pass): no nights at the inn are counted, the floor is taken as steady, and a
   * fight already placed counts its toll from now on: its field is the lineup, the pieces lying fallen are counted
   * toward the rout and the roll call but not charged, and its game has no stare (that fight's mods were set before). */
  function migrate8(run) {
    if (!(run.innNights >= 0)) run.innNights = 0;
    if (typeof run.floorRouted !== 'boolean') run.floorRouted = false;
    const f = run.fight, g = f && f.game;
    if (!f || typeof f !== 'object' || !g || !Array.isArray(g.pieces) || f.field > 0) return;
    const mine = g.pieces.filter(p => p && p.owner === 'player' && p.unit && p.unit !== 'tome');
    const down = mine.filter(p => !p.alive).map(p => p.id);
    Object.assign(f, { field: Array.isArray(f.lineup) && f.lineup.length ? f.lineup.length : mine.length, falls: down.length, down, tollPaid: 0, fallOrder: [], stared: 0, wakePaid: 0 });
  }
  /* A save of version 6 (before the ordeals): the descent is dealt its ordeals now, on a stream of its own made from
   * what the save keeps of the descent (its masters and expedition; its first seed is not kept), so the map and the
   * rooms are as they were. A fight already under way keeps none (its game has none, and its twists stay). */
  function migrate7(run) {
    if (run.ordeals && typeof run.ordeals === 'object') return;
    if (!(run.ordealSeed > 0)) run.ordealSeed = Engine.hashOf(JSON.stringify(run.bosses || {}), run.startId || '', 'ordeals') || 1;
    run.ordeals = dealOrdeals(run);
    const f = run.fight;
    if (f && typeof f === 'object' && f.kind === 'boss' && !Array.isArray(f.ordeals)) f.ordeals = [];
  }
  /* A save of version 4 (before the cap of 13): its fight, if any, is already placed, so the lineup is read off the
   * board; nothing was raised by a track that the save can tell, and a piece with a kill has fought. */
  function migrate5(run) {
    for (const u of run.army || []) {
      if (!(u.fights >= 0)) u.fights = u.kills > 0 ? 1 : 0;
      if (!(u.trackSteps >= 0)) u.trackSteps = 0;
    }
    const g = run.fight && run.fight.game;
    if (g && Array.isArray(g.pieces)) run.lineup = g.pieces.filter(p => p.owner === 'player' && p.unit && p.unit !== 'tome').map(p => p.unit);
  }
  /* A save of version 5 (before stacking, docs/STACKING.md 3.5): the Witch Bottle's price counts every bottle had,
   * broken or still held; and a fight saved mid-battle has its memos put in their counted shapes (an Eye closed has
   * seen once, a ready trap is a list of one, a runner's word has one sight left). Old boolean mods read as 1. */
  function migrate6(run) {
    const held = Array.isArray(run.relics) ? run.relics.filter(id => id === 'witch_bottle').length : 0;
    run.bottlesBought = (run.bottleBroken ? 1 : 0) + held;
    run.bottleWear = 0;
    delete run.bottleBroken;
    const g = run.fight && run.fight.game;
    for (const side of ['player', 'enemy']) {
      const m = g && g.memo && g.memo[side];
      if (!m || typeof m !== 'object') continue;
      if (m.turnedEye && Array.isArray(m.turnedEye.closed)) m.turnedEye = { seen: Engine.eyeSeen(m.turnedEye) };
      const pit = m.coveredPit;
      if (pit && !Array.isArray(pit.ids) && pit.id != null) m.coveredPit = { ids: [pit.id], on: pit.on };
      const word = d => { if (d && Array.isArray(d.list)) for (const x of d.list) if (x && !(x.left >= 1)) x.left = 1; };
      if (m.lastDispatch) { word(m.lastDispatch); word(m.lastDispatch.later); }
    }
  }
  function newRun(opts) {
    opts = opts || {};
    const startId = C.STARTS[opts.start] ? (opts.start === 'library' ? 'grandarmy' : opts.start) : 'grandarmy';
    // A variant (docs/ACCESSIONS.md 4) sets out only where its accession is open to this descent.
    const unlocks = opts.unlocks === 'all' ? 'all' : Object.assign({}, opts.unlocks && typeof opts.unlocks === 'object' ? opts.unlocks : {});
    const variant = !!(opts.variant && C.STARTS[startId].variant && unlockOpen({ unlocks }, C.STARTS[startId].variant));
    const start = C.startOf(startId, variant);
    C.setParty(startId);
    const seed0 = (opts.seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1;
    const rawTerror = opts.terror != null ? opts.terror : opts.depth;
    const run = {
      version: VERSION, mode: 'run', startId, startName: start.name,
      terror: Math.max(0, Math.min(5, rawTerror | 0)),
      rngState: seed0, rngState0: seed0, ritebook: [], witnesses: [], lore: {}, bargains: {}, pacts: [], haunts: 0,
      act: 1, map: null, pos: null,
      army: [], nextUid: 1, relics: start.relics.slice(), tactics: (start.tactics || []).slice(), startKit: 1,
      silver: start.silver, sanity: start.sanity, maxSanity: start.sanity,
      ...(start.trapParts ? { trapParts: start.trapParts } : {}),
      screen: 'map', pending: null, fight: null, result: null, over: null, newFloor: true,
      seenEvents: [], innNights: 0, floorRouted: false, pity: { rare: 0 }, raresOffered: [], legendsOffered: [],
      // The very first descent keeps the classic lineup in its first fight (docs/AI.md 10, decision 4).
      firstDescent: !!opts.first,
      stats: { fights: 0, wins: 0, losses: 0, ambushes: 0, kills: 0, fallen: 0, horrors: 0, nodes: 0 },
      // The accessions open to this descent (docs/ACCESSIONS.md): 'all', or { key: 1 } copied from the meta, so a seed
      // stays a pure function of its options; none by default. And the deeds it does (Run.deed), for the register.
      unlocks, deeds: {},
      ...(variant ? { variant: true } : {}),
    };
    for (const t of start.units) addUnit(run, t);
    run.startingArmySize = run.army.length;
    anatomyOf(run);
    // The bot's "one Terror alone", and a reserve switched on for a measurement, set before Floor I's map is drawn (a
    // Terror may shape it). A player's save drops both.
    if (opts.bot && Array.isArray(opts.terrorSet)) run.terrorSet = opts.terrorSet.map(n => n | 0);
    if (opts.bot && Array.isArray(opts.reserves)) run.reserves = opts.reserves.filter(id => C.TERROR_RESERVES[id]);
    run.map = generateMap(run);
    // Dealt once for the descent: which master keeps each floor.
    run.bosses = {};
    for (const act of Object.keys(C.BOSS_POOL)) { const pool = C.BOSS_POOL[act]; run.bosses[act] = pool[Math.floor(rand(run) * pool.length)]; }
    // The masters' ordeals (docs/ORDEALS.md 2.2), on a stream of their own, so the map's and the fights' dice never move.
    run.ordealSeed = Engine.hashOf(seed0, 'ordeals') || 1;
    run.ordeals = dealOrdeals(run);
    // The combat rules a test or a bot plays instead of the game's (combatOf): {} for the classic rules.
    if (opts.combat && typeof opts.combat === 'object') run.combat = Object.assign({}, opts.combat);
    // The rules' flags (docs/ACTION_ECONOMY.md, js/grants.js): every flag is a base rule, played by default; a test may
    // name one off ('-id') or play the classic rules ('classic').
    setFlags(run, opts.flags);
    // Lean Nights (a reserve) is paid as the descent sets out, never on a loaded save.
    if (hasReserve(run, 'lean')) { run.maxSanity -= C.TERROR.sanity; run.sanity = Math.max(0, run.sanity - C.TERROR.sanity); }
    return run;
  }
  function terror(run) { return run ? (run.terror != null ? run.terror | 0 : (run.depth | 0)) : 0; }
  /* The rules' flags (js/grants.js, Engine.XFLAGS): run.flags is { id: 1 } for each flag the descent plays, read by
   * fightGame into the player's mods (xf_<id>). Every flag is a base rule (Engine.standardFlags, the owner, 7 Dec 2026)
   * and plays in every descent unless named off: { id: 0 } in an object or '-id' in a list, kept as 0 so a save
   * remembers it. 'classic' in a list names every flag off but those the list names (the classic rules, for a test or
   * a fixture that compares with them); 'all' switches on every flag. An unknown id is dropped. */
  function setFlags(run, flags) {
    if (!run) return {};
    const out = {}, off = {};
    const obj = flags && typeof flags === 'object' && !Array.isArray(flags);
    const list = Array.isArray(flags) ? flags : obj ? Object.keys(flags).filter(k => flags[k]) : [];
    const classic = list.indexOf('classic') >= 0;
    if (obj) for (const k of Object.keys(flags)) if (!flags[k] && Engine.XFLAGS[k]) off[k] = 1;
    if (!classic) for (const id of Engine.standardFlags()) out[id] = 1;
    for (const id of list) {
      if (id === 'all') { for (const k of Object.keys(Engine.XFLAGS)) out[k] = 1; continue; }
      // A group of flags (group:catalog, the revised relic catalog), with the grant system they lean on.
      if (typeof id === 'string' && id.indexOf('group:') === 0) {
        const g = id.slice(6);
        for (const k of Object.keys(Engine.XFLAGS)) if (Engine.XFLAGS[k].group === g) out[k] = 1;
        if (Engine.XFLAGS.grants) out.grants = 1;
        continue;
      }
      if (typeof id === 'string' && id[0] === '-' && Engine.XFLAGS[id.slice(1)]) { off[id.slice(1)] = 1; continue; }
      if (Engine.XFLAGS[id]) out[id] = 1;
    }
    for (const id of Object.keys(off)) out[id] = 0;
    if (classic) for (const k of Object.keys(Engine.XFLAGS)) if (!(k in out)) out[k] = 0;
    if (Object.keys(out).length) run.flags = out; else delete run.flags;
    // The revised relics read their flagged text while this run is in play (js/content.js applyRevisions).
    if (C.applyRevisions) C.applyRevisions(run.flags);
    return out;
  }
  const flagsOfRun = run => Object.keys((run && run.flags) || {}).filter(k => run.flags[k] && Engine.XFLAGS[k]);
  // Whether a flag may play in this descent's fights: an expedition's own rule (group faction, with a party) only
  // for that expedition (run.startId: the Library is the Grand Army's).
  const factionFlagOpen = (run, id) => { const F = Engine.XFLAGS[id]; return !(F && F.group === 'faction' && F.party && F.party !== run.startId); };
  // Does the descent play any flag but the first three made standard (which bank no action: js/grants.js)?
  const experimentalOf = run => flagsOfRun(run).some(k => !Engine.XFLAGS[k].standard);
  function hasTerror(run, n) {
    if (!run) return false;
    if (Array.isArray(run.terrorSet)) return run.terrorSet.indexOf(n) >= 0;
    return terror(run) >= n;
  }
  function hasReserve(run, id) {
    const R = C.TERROR_RESERVES && C.TERROR_RESERVES[id];
    if (!R) return false;
    if (run && Array.isArray(run.reserves) && run.reserves.indexOf(id) >= 0) return true;
    return !!R.on;
  }
  /* What an expedition may set out at, and what a finished descent opens. Pure: meta is not written. */
  function terrorRow(meta, id) {
    const key = id === 'library' ? 'grandarmy' : id;
    const t = meta && meta.terrors && meta.terrors[key];
    if (t) return { won: t.won | 0, pick: t.pick | 0, carried: t.carried | 0 };
    return { won: -1, pick: 0, carried: (meta && meta.carriedAll) | 0 };
  }
  function terrorOpen(meta, id) {
    const t = terrorRow(meta, id);
    return Math.min(5, Math.max((t.won | 0) + 1, t.carried | 0));
  }
  /* The end card's Terror line (docs/UNLOCKS_AUDIT.md T1): a Terror is named only when the descent opened one. before,
   * after: the meta as the descent ended and once it was written. */
  function terrorEndLine(before, after, run, won) {
    const t = terror(run), b = terrorOpen(before, run.startId), a = terrorOpen(after, run.startId);
    if (won && t >= 5) return `${run.startName} has come back up from every Terror.`;
    if (a > b) return `Terror ${a} opens for ${run.startName.replace(/^The /, 'the ')}.`;
    return run.migratedTerror ? `This descent began before the Terrors; it counts as Terror ${t}.` : '';
  }
  /* ---------- The accessions register (docs/ACCESSIONS.md) ---------- */
  // A deed done in this descent: run.deeds[key] counts it (n more), or keeps the most (max).
  function deed(run, key, n = 1) {
    if (!run || run.mode !== 'run') return;
    run.deeds = run.deeds || {};
    run.deeds[key] = Math.min(Engine.MANY, (run.deeds[key] || 0) + n);
  }
  function deedMax(run, key, v) {
    if (!run || run.mode !== 'run') return;
    run.deeds = run.deeds || {};
    if (v > (run.deeds[key] || 0)) run.deeds[key] = v;
  }
  const deedsOf = run => Object.assign({}, (run && run.deeds) || {});
  /* The deeds a fight's events do (docs/ACCESSIONS.md 3), kept on the fight as they happen (f.deeds) and written to the
   * descent's as they are done (a feat at once; what asks for a won fight, as it is won: endDeeds). */
  const fightDeedsOf = f => f.deeds || (f.deeds = { probed: [], swaps: 0, earned: {} });
  const deedRank = t => (INFO[t] && INFO[t].mover ? INFO[t].rank : 0);
  // ev: the event (a move or an action); alive: the horrors standing before it; tk: your turn's count before it; id: the
  // action used (null for a move).
  function noteDeeds(run, ev, alive, tk, id) {
    if (!run || run.mode !== 'run' || !run.fight || !run.fight.game || !ev) return;
    const f = run.fight, g = f.game, d = fightDeedsOf(f), a = ev.attack;
    if (a) {
      const A = deedRank(ev.type), D = deedRank(a.defType);
      // A Heroic Defence: one of yours of lower printed rank holds against a horror that attacked it.
      if (ev.side === 'enemy' && a.result === 'defender' && A && D && D < A) deed(run, 'heroic');
      if (ev.side === 'player' && a.result === 'attacker' && A === 1 && D === 7) d.oneSeven = true;
      if (ev.side === 'enemy' && a.result === 'defender' && A === 1 && a.defType === 'mine') d.trapOne = true;
    }
    if (ev.side === 'player' && alive) {
      const fell = g.pieces.filter(p => p.owner === 'enemy' && !p.alive && p.type !== 'banner' && alive.has(p.id));
      if (fell.length >= 2) deed(run, 'stroke');
    }
    if (ev.side === 'player' && (f.ambushes || 0) >= 3) deed(run, 'ambushThree');
    for (const e of ev.fired || []) {
      if (e.side !== 'player') continue;
      // A horror felt out without an attack: a Probe, the Parley Flag's or a Recon's comparison, the Spirit Trumpet's
      // reveal (the Probe left the base rules, the owner, 9 Dec 2026, so the Sounding Cane's deed reads all of them).
      const felt = e.data && (e.data.kind === 'probe' || e.data.kind === 'parley' || e.data.kind === 'recon') && e.ids && e.ids[1] != null ? e.ids[1]
        : e.rule === 'spiritTrumpet' && e.data && e.data.kind === 'trumpet' && e.ids && e.ids[0] != null ? e.ids[0] : null;
      if (felt != null) d.probed.push(felt);
      if (e.rule === 'swap' && e.data && e.data.kind === 'swap') d.swaps++;
      if (e.rule === 'manuscript' && e.data && e.data.kind === 'manuscript') d.manuscript = true;
    }
    // Earned actions in one turn: a move made under a grant, and a kept action taken without a move.
    const sig = startOf(run).signature;
    if (id && sig && sig.id === id) d.sig = true;
    let earned = ev.side === 'player' && ev.extraMove ? 1 : 0;
    if (id && Engine.GRANT_SOURCES && Engine.GRANT_SOURCES[id] && Engine.GRANT_SOURCES[id].banked) {
      const x = g.extra && g.extra.player;
      // A drawn kept action that arms a move is counted with that move.
      if (!(id === 'drawBanked' && x && (x.armed || x.primed))) earned++;
    }
    if (earned && tk != null) d.earned[tk] = (d.earned[tk] || 0) + earned;
  }
  // The deeds a fight's end does (run mode): the manuscript read, won or lost; the rest ask for a won fight.
  function endDeeds(run, f, g, won) {
    const d = fightDeedsOf(f);
    if (d.manuscript) deed(run, 'manuscript');
    // The skins' deeds (docs/SKINS.md), won or lost: the fallen raised, the rites read.
    const raised = g.pieces.filter(p => p.owner === 'player' && p.raisedBy).length;
    if (raised) deed(run, 'raised', raised);
    if ((f.ritesUsed || []).length) deed(run, 'ritesRead', f.ritesUsed.length);
    if (!won) return;
    const mine = g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && (!p.alive || p.r >= 0));
    if (g.reason === 'breach' || g.reason === 'rout') deed(run, 'winBy:' + g.reason);
    if (g.reason === 'breach' && ((g.moves && g.moves.player) || 0) <= 10) deed(run, 'breachTen');
    if (d.oneSeven) deed(run, 'oneStruckSeven');
    if (d.trapOne) deed(run, 'trapTookOne');
    if (d.probed.some(id => { const q = Engine.byId(g, id); return q && !q.alive; })) deed(run, 'probedFell');
    if (mine.filter(p => p.alive && !p.revealed && !p.everRevealed).length >= 5) deed(run, 'unseenFive');
    const movers = mine.filter(p => INFO[p.type] && INFO[p.type].mover);
    if (movers.length && movers.every(p => !p.alive || p.revealed || p.everRevealed)) deed(run, 'allShown');
    if (mine.filter(p => !p.alive).length >= 5) deed(run, 'fiveFellWon');
    const ords = (f.ordeals || []).map(o => o && o.id);
    if (ords.indexOf('familyLikeness') >= 0) deed(run, 'familyWin');
    if ((f.houseTook || 0) >= 8) deed(run, 'houseEight');
    const sh = g.memo && g.memo.enemy && g.memo.enemy.shelves;
    if (sh && (sh.changes || 0) >= 2) deed(run, 'shelvesTwice');
    if (d.swaps >= 3) deed(run, 'swapsThree');
    if (Object.values(d.earned).some(n => n >= 3)) deed(run, 'earnedTurn');
    if (f.kind === 'elite') {
      deed(run, 'eliteWon');
      deed(run, 'eliteOn:' + run.act);
      deedMax(run, 'eliteFloors', Object.keys(run.deeds || {}).filter(k => k.indexOf('eliteOn:') === 0).length);
    }
    // The skins' deeds of a won fight: the finds dug out, the horrors your traps took.
    if (f.dug) deed(run, 'dug', f.dug);
    const trapped = g.pieces.filter(p => p.owner === 'enemy' && !p.alive && p.type !== 'banner' && (k => k && k.owner === 'player' && k.type === 'mine')(Engine.byId(g, p.killerId))).length;
    deedMax(run, 'trapKills', trapped);
    if (f.kind === 'boss') {
      deed(run, 'slay:' + f.boss);
      const fell = mine.filter(p => !p.alive).length;
      if (fell === 0) deed(run, 'cleanMaster');
      if (fell >= 5) deed(run, 'fiveFellMaster');
      if (mine.filter(p => p.alive && !p.revealed && !p.everRevealed).length >= 5) deed(run, 'unseenMaster');
      if (g.mods && g.mods.player && g.mods.player.shaken) deed(run, 'shakenMaster');
      if (g.awake) deed(run, 'wokeSlain');
      if (ords.indexOf('lookingGlass') >= 0 || ords.indexOf('turningGlass') >= 0) deed(run, 'masterGlass');
      if (d.sig) deed(run, 'signatureMaster');
    }
  }
  // The seals the meta holds (each expedition's best won Terror, and the best of all), as deeds.
  function sealDeeds(meta) {
    const d = {};
    for (const [id, t] of Object.entries((meta && meta.terrors) || {})) {
      const won = t && t.won != null ? t.won | 0 : -1;
      if (won < 0) continue;
      d['seal:' + id] = Math.max(d['seal:' + id] == null ? -1 : d['seal:' + id], won);
      d['seal:any'] = Math.max(d['seal:any'] == null ? -1 : d['seal:any'], won);
    }
    return d;
  }
  // Whether a descent may deal an accession's record: it is open to the descent.
  const accessionOpen = (run, key) => unlockOpen(run, { unlock: key });
  function metaAfterEnd(meta, ev) {
    const next = JSON.parse(JSON.stringify(meta || {}));
    next.terrors = next.terrors || {};
    next.unlocked = next.unlocked || {};
    next.accessions = next.accessions || {};
    const id = ev.startId === 'library' ? 'grandarmy' : ev.startId;
    if (!next.terrors[id]) next.terrors[id] = { won: -1, pick: 0, carried: next.carriedAll | 0 };
    if (ev.won) {
      next.terrors[id].won = Math.max(next.terrors[id].won | 0, ev.terror | 0);
      next.wins = (next.wins || 0) + 1;
      next.unlocked.win = true;
    }
    // The masters slain over every descent (the Pale Congregation's deed, docs/SKINS.md).
    next.slain = next.slain || {};
    for (const k of Object.keys(ev.deeds || {})) if (k.indexOf('slay:') === 0 && C.BOSSES[k.slice(5)]) next.slain[k.slice(5)] = 1;
    // The register (docs/ACCESSIONS.md), won or lost: what this descent's deeds and the meta's seals open, with the
    // expedition it was made with and what every descent has done (the skins' deeds).
    const ever = { ['party:' + id]: 1, mastersEver: Object.keys(next.slain).length, winsEver: next.wins || 0 };
    const opened = C.accessionsDone ? C.accessionsDone(Object.assign({}, ev.deeds || {}, sealDeeds(next), ever), next.accessions) : [];
    for (const k of opened) next.accessions[k] = 1;
    next.lastAccessioned = opened;
    return next;
  }
  function bossOf(run, act) { return (run.bosses && run.bosses[act]) || C.BOSS_BY_ACT[act]; }
  /* ---------- The masters' ordeals (docs/ORDEALS.md 2.2 and 2.6) ----------
   * run.ordeals[act] = { id, second } | null: for each floor, one built ordeal of its dealt master's deck, uniform, never
   * one dealt to an earlier floor of the descent (the Looking-Glass is in two decks); null where the deck holds no built
   * one (that master keeps its old asleep twist). The second (a Terrors hook, docs/TERRORS.md 14: Terror 5) is dealt
   * after every first, so the firsts never move: from the deck, else the floor's pool, never of the first's group (two
   * rank bends, two gates), never an excluded pair, never one dealt before. One draw a floor whatever the deck holds, so
   * one master's deck never moves another's draw. */
  const builtOrdeal = id => !!(C.ORDEALS[id] && C.ORDEALS[id].built);
  /* Whether two ordeals may stand together (docs/ORDEALS.md 2.6): never two of a group (two rank bends, two gates),
   * never an excluded pair. brand: the Brand's dealt ranks on this floor (its rank, and its harsh form's second), for
   * the pairs that name them ('brand:sapper' the Brand on your 3s, 'brand:mine' on your traps, with 'wall', a walled
   * master: its Volume would stand behind a wall nothing of yours could clear). */
  const BRAND_TAG = r => (r === 'mine' ? 'mine' : r === 3 ? 'sapper' : null);
  function ordealPairOk(a, b, bossId, brand) {
    const A = C.ORDEALS[a], B = C.ORDEALS[b];
    if (!A || !B || a === b) return false;
    for (const g of A.groups) if (B.groups.indexOf(g) >= 0) return false;
    const tag = id => [id].concat(id === 'brand' ? (brand || []).map(BRAND_TAG).filter(Boolean).map(x => 'brand:' + x) : []);
    const wall = C.BOSSES[bossId] && C.BOSSES[bossId].wall;
    for (const [x, y] of C.ORDEAL_EXCLUDE) {
      const has = k => k === 'wall' ? !!wall : tag(a).concat(tag(b)).indexOf(k) >= 0;
      if (has(x) && has(y)) return false;
    }
    return true;
  }
  // The Brand's ranks on a floor, both its own and its harsh form's (the second draw may meet either).
  const brandRanks = (run, act) => { const b = brandParams(run, act, true); return [b.rank, b.also]; };
  /* The ordeals a second may be drawn from, with the first (docs/ORDEALS.md 2.6): the master's deck, else its floor's
   * pool; those that may stand with the first. used: ids dealt already this descent (left out of the draw). */
  function secondCands(run, act, bossId, first, used) {
    const b = C.BOSSES[bossId], br = brandRanks(run, act);
    const ok = id => builtOrdeal(id) && (used || []).indexOf(id) < 0 && ordealPairOk(first, id, bossId, br);
    const cands = ((b && b.deck) || []).filter(ok);
    if (cands.length) return cands;
    return (C.BOSS_POOL[act] || []).reduce((l, m) => l.concat((C.BOSSES[m] && C.BOSSES[m].deck) || []), []).filter((id, i, l) => l.indexOf(id) === i && ok(id));
  }
  function dealOrdeals(run) {
    const rng = Engine.makeRng((run.ordealSeed >>> 0) || 1), out = {}, used = [];
    const acts = Object.keys(C.BOSS_POOL).sort((a, b) => a - b);
    for (const act of acts) {
      const b = C.BOSSES[bossOf(run, act)], x = rng();
      const deck = ((b && b.deck) || []).filter(id => builtOrdeal(id) && used.indexOf(id) < 0);
      if (!deck.length) { out[act] = { id: null, second: null, boss: bossOf(run, act) }; continue; }
      const id = deck[Math.floor(x * deck.length)];
      used.push(id);
      out[act] = { id, second: null, boss: bossOf(run, act) };
    }
    for (const act of acts) {
      const y = rng(), d = out[act];
      if (!d.id) continue;
      const cands = secondCands(run, act, bossOf(run, act), d.id, used);
      if (cands.length) { d.second = cands[Math.floor(y * cands.length)]; used.push(d.second); }
    }
    return out;
  }
  /* The ordeals' reserves (docs/TERRORS.md 15; C.ORDEAL_TERRORS names them). */
  const terrorAt = (run, id) => hasReserve(run, id);
  /* A floor's ordeals as this descent meets them: [{ id, params, side, sealed, deck }]. The one function the Terrors
   * hooks change (docs/ORDEALS.md 4.2): opts.harsh (the harsh forms), opts.second (the second ordeal), opts.sealed (shown
   * only once the battle begins). Depth 3 brings an ordeal that counts turns a turn sooner. */
  /* The deal for one floor whose master is not the one dealt for (a test or the bot that sets a floor's master by
   * hand): one built ordeal of this master's deck, on a stream of the floor and the master, never one dealt to
   * another floor. Pure: the run keeps its deal. */
  function dealFor(run, act, bossId) {
    const b = C.BOSSES[bossId], used = Object.keys(run.ordeals || {}).filter(a => String(a) !== String(act) && run.ordeals[a] && run.ordeals[a].id).map(a => run.ordeals[a].id);
    const deck = ((b && b.deck) || []).filter(id => builtOrdeal(id) && used.indexOf(id) < 0);
    if (!deck.length) return null;
    const rng = Engine.makeRng(Engine.hashOf(run.ordealSeed || 1, act, bossId) || 1);
    return { id: deck[Math.floor(rng() * deck.length)], second: null, boss: bossId };
  }
  const BRAND_RANKS = [7, 6, 5, 4, 3, 2, 1, 'mine'];
  function brandParams(run, act, harsh) {
    const rng = Engine.makeRng(Engine.hashOf(run.ordealSeed || 1, act, 'brand') || 1);
    const rank = BRAND_RANKS[Math.floor(rng() * BRAND_RANKS.length)];
    if (!harsh) return { rank };
    const rest = BRAND_RANKS.filter(r => r !== rank);
    return { rank, also: rest[Math.floor(rng() * rest.length)] };
  }
  /* Old Habits (docs/ORDEALS.md 3.5): the squares the player's pieces stood on as each of its last fights began
   * (run.lastSetups, newest first, at most three): [{ r, c, k }], k 'r<rank>' for a mover, else its kind. */
  const habitKey = t => (INFO[t] && INFO[t].mover ? 'r' + INFO[t].rank : t);
  function recordSetup(run, g) {
    if (!run || run.mode !== 'run' || !g) return;
    const now = g.pieces.filter(p => p.owner === 'player' && p.alive).map(p => ({ r: p.r, c: p.c, k: habitKey(p.type), cols: g.cols, rows: g.rows }));
    run.lastSetups = [now].concat(Array.isArray(run.lastSetups) ? run.lastSetups : []).slice(0, 3);
  }
  function oldSetupFor(run, ords, board) {
    const o = (ords || []).find(x => x && x.id === 'oldHabits');
    if (!o || !Array.isArray(run.lastSetups)) return [];
    const k = (o.params && o.params.fights) || 1;
    return run.lastSetups.slice(0, k).filter(Array.isArray).flat()
      .filter(x => x && (x.cols || 8) === board.cols && (x.rows || 8) === board.rows
        && Engine.inBounds(board, x.r, x.c));
  }
  /* They Remember (Terror 3): a fight's ordeals with Old Habits among them, remembering C.TERROR.remember[kind] of your
   * last setups (at least what an Old Habits already there remembers). It eases no host (terror: true). */
  function rememberOrdeal(ordeals, kind) {
    const fights = C.TERROR.remember[kind] || 1, out = (ordeals || []).slice(), i = out.findIndex(o => o && o.id === 'oldHabits');
    if (i >= 0) { out[i] = Object.assign({}, out[i], { params: { fights: Math.max(fights, (out[i].params && out[i].params.fights) || 1) } }); return out; }
    return out.concat([{ id: 'oldHabits', params: { fights }, side: 'player', sealed: false, deck: ['oldHabits'], terror: true }]);
  }
  function ordealsFor(run, act, opts) {
    let d = run && run.ordeals && run.ordeals[act];
    const bossId = bossOf(run, act);
    // A floor dealt for another master (its master set by hand: a test, the bot) is dealt again for this one.
    if (d && d.boss && d.boss !== bossId) d = dealFor(run, act, bossId);
    if (!d || !d.id || !C.ORDEALS[d.id]) return [];
    opts = Object.assign({ sealed: terrorAt(run, C.ORDEAL_TERRORS.seal), second: terrorAt(run, C.ORDEAL_TERRORS.second), harsh: false }, opts || {});
    // The Vault Keeps Both (Terror 5): both of Floor VI's masters take their ordeals' harsh forms.
    if (hasTerror(run, 5) && +act === C.ACTS.length) opts.harsh = true;
    // What a sealed ordeal shows instead: the ordeals it may be, never one met on an earlier floor (the deal never deals
    // one twice). The first, its master's deck; the second, every ordeal it could have been drawn from beside any first
    // the list names (its deck, or its floor's pool), so the list never gives the first away and the true one is always
    // named (docs/UNLOCKS_AUDIT.md T4, T16).
    const met = Object.keys(run.ordeals || {}).filter(a => +a < +act && run.ordeals[a])
      .reduce((l, a) => l.concat([run.ordeals[a].id].concat(opts.second ? [run.ordeals[a].second] : [])), []).filter(Boolean);
    const deck = ((C.BOSSES[bossId] || {}).deck || []).filter(id => builtOrdeal(id) && (met.indexOf(id) < 0 || id === d.id));
    const seconds = () => deck.reduce((l, f) => l.concat(secondCands(run, act, bossId, f, met)), []).filter((id, i, l) => l.indexOf(id) === i);
    const ids = [d.id].concat(opts.second && d.second && C.ORDEALS[d.second] ? [d.second] : []);
    return ids.map((id, k) => {
      const O = C.ORDEALS[id];
      const steps = lightSteps(run, act);
      const harsh = opts.harsh || hasReserve(run, 'harsh') || bargainCount(run, 'harshForm', act) > 0;
      let params = harsh && O.harsh ? O.harsh : O.params || null;
      if (steps && O.sooner) for (let i = 0; i < steps; i++) params = O.sooner(params);
      // The Brand's rank is dealt with the descent (docs/ORDEALS.md 2.2), on a stream of its own, and printed from the
      // floor's first room; its harsh form brands a second rank too.
      if (id === 'brand') params = brandParams(run, act, harsh);
      const may = k ? seconds() : deck;
      return { id, params: params ? JSON.parse(JSON.stringify(params)) : null, side: O.side || 'player', sealed: !!opts.sealed, deck: may.indexOf(id) >= 0 ? may.slice() : may.concat([id]) };
    });
  }
  /* The ordeals' reserves dealt (docs/TERRORS.md 15; C.ORDEAL_TERRORS): a floor's ordeals with the reserves named in
   * ids on (Sealed Ordeals, 'sealed', hides them until the battle begins, after the lineup is locked; Two Ordeals,
   * 'two', brings the second), whatever the descent switches on. The never-stack pairs are kept by the deal. */
  function ordealsAtTerror(run, act, ids) {
    ids = ids || [];
    return ordealsFor(run, act, { sealed: ids.indexOf(C.ORDEAL_TERRORS.seal) >= 0, second: ids.indexOf(C.ORDEAL_TERRORS.second) >= 0 });
  }
  /* The ordeals a fight shows the player now: none while sealed (until the battle begins). */
  function ordealsShown(run) {
    const f = run && run.fight;
    return ((f && f.ordeals) || []).filter(o => !o.sealed);
  }
  /* A floor's master as this descent meets it: its twists, ordeals and wake. Depth 3 brings every twist,
   * asleep and awake, a turn sooner, and the Climber's limit 5 turns sooner. */
  const bargainsAt = (run, act = run.act) => run.bargains?.[act] || [];
  const pactCount = (run, id) => Engine.copies(C.relicCounts(run.pacts || []), id);
  const loreCount = (run, id) => Engine.copies(run.lore || {}, id);
  const bargainCount = (run, id, act) => Engine.copies(C.relicCounts(bargainsAt(run, act)), id);
  // Light Sleepers, the reserve, is one step. Let it sleep light, the bargain, adds a step a copy.
  function lightSteps(run, act) {
    return (hasReserve(run, 'lightSleepers') ? 1 : 0) + bargainCount(run, 'lightSleep', act);
  }
  function bargainLines(run, act) {
    const counts = C.relicCounts(bargainsAt(run, act));
    return Object.entries(counts).filter(([id]) => C.BARGAINS[id]).map(([id, n]) => {
      const item = C.BARGAINS[id];
      return n > 1 ? item.stack.line(n) : `${item.name}. ${item.text}`;
    });
  }
  function masterPlan(run, act) {
    const id = bossOf(run, act), b = C.BOSSES[id];
    const steps = lightSteps(run, act);
    const sooner = list => (list || []).map(t => t.every && steps ? Object.assign({}, t, { every: Math.max(2, t.every - steps) }) : Object.assign({}, t));
    // They Remember (Terror 3): Old Habits stands beside the master's own ordeals, printed in its box.
    const ordeals = hasTerror(run, 3) ? rememberOrdeal(ordealsFor(run, act), 'boss') : ordealsFor(run, act);
    const twists = sooner(b.twists);
    if (bargainCount(run, 'sellHour', act)) twists.push({ kind: 'pursuit' });
    const wake = b.wake ? {
      ...b.wake, twists: sooner(b.wake.twists), asleep: twists.slice(), quiet: !!bargainCount(run, 'buySleep', act),
    } : null;
    return { id, boss: b, twists, wake, ordeals };
  }

  function masterRules(run, act) {
    const m = masterPlan(run, act);
    const out = C.twistRules(m.boss, m.twists, m.maxTurns, C.bossDoctrine(m.id, run.startId), C.wakeOf(null, m.boss, m), run.relics, m.ordeals);
    // A run-level ordeal says what it would do now (docs/ORDEALS.md 2.3): Turncoats, from the lineup you would field.
    const f = run.fight, here = f && f.kind === 'boss' && run.act === +act && Array.isArray(f.lineup) ? f.lineup : null;
    const tc = (m.ordeals || []).some(o => o.id === 'turncoats' && !o.sealed) ? turncoatsNow(run, here || defaultFielded(run), m.ordeals) : null;
    if (tc) {
      const i = out.findIndex(l => /^Ordeal: Turncoats/.test(l));
      out.splice(i + 1, 0, tc.length ? `Would turn now: ${C.turnedWords(tc.map(u => u.type))}.` : 'Would turn now: nothing (your bench is empty).');
    }
    // The wake's price and the sleeping kill (docs/SANITY.md 6.4), in a descent: printed on the master's box.
    const wakeCost = m.wake && run.mode === 'run' ? [`Its waking costs you ${C.SANITY.wake[Math.max(0, Math.min(C.SANITY.wake.length, +act || 1) - 1)]} sanity; destroyed before it wakes, it gives back ${C.SANITY.bossSleep}, not ${C.SANITY.bossWin}.`] : [];
    const known = hasReserve(run, 'knownFaces') ? ['It starts the fight knowing two of your pieces.'] : [];
    return out.concat(bargainLines(run, act), wakeCost, known);
  }
  function terrorsHeld(run) { return (C.TERRORS || []).filter(t => hasTerror(run, t.n)); }

  /* ---------- API for events and the UI ---------- */
  // Track actual, clamped changes during this fight (including Arrange), without changing any resource rules.
  function trackFightResource(run, key, change) {
    const a = run.fight?.resources?.[key];
    if (!a || run.mode !== 'run' || !Number.isFinite(change)) return;
    if (change > 0) a.gained += change;
    else a.lost -= change;
  }
  /* ---------- Sanity accounts (docs/SANITY.md section 23) ----------
   * One purse and one door: every change of sanity goes through sanity() (or sanityParts, several classes in one
   * change), which records it by class and source, as asked and as it actually came to, on the fight
   * (run.fight.sanityAccounts, with each entry's event) and on the descent (run.sanityAccounts). Accounting only: no
   * rule reads it, the horrors never see it (it is the run's, never the game's), and with it nothing about a fight or
   * its dice changes. The classes:
   *   spend        voluntary expenditure (Steel, Raise, the Reading Room's mutations and Changed, rerolls, Retrain...)
   *   loss         involuntary loss no other class names (events, the Lantern, a bargain's collected face...)
   *   toll         the ordinary casualty toll (the expedition's reading of the printed table)
   *   rout         the rout's surcharge
   *   listener     the Listeners' surcharge
   *   sight        a revelation cost (a horror seen for what it is, a turned Eye's sight)
   *   house        environmental pressure (the stare, an Eye's sight of your piece, Haunts)
   *   master       master pressure (a wake)
   *   mutation     a mutation's or tide-mark's drawback (grief on a fall, Lidless fielded)
   *   ritePurchase, riteReading, pact (signing and upkeep)
   *   limit        sanity clamped away when the limit is cut (lore); the cut itself is kept apart (max.cut)
   *   refund       a stake or price given back (the Witness Page)
   *   recovery     every gain no other class names (the roll call, a victory, a master, rest, the inn...)
   *   due          the Order's deferred tide's due
   * asked is the change requested (signed), got the change made (signed): a five-point price met with two points left
   * is asked -5, got -2; a gain halved by the Well is asked +4, got +2. */
  const SANITY_KINDS = ['spend', 'loss', 'toll', 'rout', 'listener', 'sight', 'house', 'master', 'mutation', 'ritePurchase', 'riteReading', 'pact', 'limit', 'refund', 'recovery', 'due'];
  const VOLUNTARY = ['spend', 'ritePurchase', 'riteReading', 'pact'];
  // The source of the event screen being applied (eventChoose), for the changes its choices make untagged.
  let SANITY_SRC = null;
  const blankAccounts = () => ({ kinds: {}, srcs: {}, max: { cut: 0, raised: 0 } });
  function accountOne(a, kind, src, asked, got) {
    const k = a.kinds[kind] ||= { n: 0, asked: 0, got: 0 };
    k.n++; k.asked += asked; k.got += got;
    if (src) a.srcs[src] = (a.srcs[src] || 0) + got;
  }
  function account(run, kind, src, asked, got) {
    if (!run || run.mode !== 'run' || (!asked && !got)) return;
    if (SANITY_KINDS.indexOf(kind) < 0) kind = got < 0 || asked < 0 ? 'loss' : 'recovery';
    accountOne(run.sanityAccounts ||= blankAccounts(), kind, src, asked, got);
    const f = run.fight;
    if (f && f.game) {
      const a = f.sanityAccounts ||= Object.assign(blankAccounts(), { log: [] });
      accountOne(a, kind, src, asked, got);
      // The event it belongs to: the fight's run-side event count (act, an action, a rite, a raise, the start, the end).
      (a.log ||= []).push([kind, src || null, asked, got, f.evN || 0]);
    }
  }
  // The limit moved (lore cuts it, a floor raises it): kept apart from sanity spent.
  function accountMax(run, d, src) {
    if (!run || run.mode !== 'run' || !d) return;
    const a = run.sanityAccounts ||= blankAccounts();
    if (d < 0) a.max.cut -= d; else a.max.raised += d;
    if (src) a.srcs['max:' + src] = (a.srcs['max:' + src] || 0) + d;
  }
  // A new run-side event in the fight (its accounts' entries carry its number).
  const nextEvent = run => { if (run.fight) run.fight.evN = (run.fight.evN || 0) + 1; };
  /* Voluntary spending, gross and net of refunds, over the descent (or a fight's accounts): for the engines that read
   * net spending, and the reports. A fully refunded stake nets to nothing. */
  function sanitySpent(a) {
    a = a && a.kinds ? a : blankAccounts();
    const gross = VOLUNTARY.reduce((n, k) => n - Math.min(0, (a.kinds[k] && a.kinds[k].got) || 0), 0);
    const back = (a.kinds.refund && a.kinds.refund.got) || 0;
    return { gross, refunded: back, net: Math.max(0, gross - back) };
  }
  function sanity(run, d, kind, src) { return sanityParts(run, [{ kind, src, n: d }]); }
  /* Several classes paid (or gained) as one change, all of one sign: the purse moves once (so the Laughing Saint, the
   * Three-Hand Confession and the Well see one change, as before), and what was actually paid is shared out in order. */
  function sanityParts(run, parts) {
    const before = run.sanity;
    let d = 0;
    for (const p of parts) d += p.n || 0;
    const asked = d;
    // The Hathorne Hill Well (the revised catalog, batch G): every recovery is halved, rounded down.
    if (d > 0 && run.mode === 'run' && Array.isArray(run.relics) && effects(run).run.wellOfMadness) d = Math.floor(d / 2);
    run.sanity = Math.max(0, Math.min(run.maxSanity, run.sanity + d));
    const got = run.sanity - before, after = run.sanity;
    // What was paid of one's own will (VOLUNTARY: a spend, a rite read): the Doctrine of the Open Vein reads it.
    let willed = 0;
    if (parts.length === 1) { account(run, parts[0].kind, parts[0].src || SANITY_SRC, parts[0].n || 0, got); if (got < 0 && VOLUNTARY.includes(parts[0].kind)) willed = -got; }
    else {
      let left = Math.abs(got);
      for (const p of parts) {
        const share = Math.min(left, Math.abs(p.n || 0));
        left -= share;
        account(run, p.kind, p.src || SANITY_SRC, p.n || 0, Math.sign(got || asked) * share);
        if (got < 0 && VOLUNTARY.includes(p.kind)) willed += share;
      }
    }
    // The house's take in a fight (the Hearth-Stone, the register's deed): what of a change the house class paid.
    if (run.mode === 'run' && run.fight && run.fight.game && got < 0) {
      const house = parts.reduce((n, p) => n + (p.kind === 'house' ? Math.abs(p.n || 0) : 0), 0);
      if (house) run.fight.houseTook = (run.fight.houseTook || 0) + Math.min(house, -got);
    }
    if (run.mode === 'run' && run.fight && run.fight.game && run.fight.game.phase === 'battle') {
      // The Last Thought (lore): while Shaken as it is paid, the first payment of your own will each fight (a copy each)
      // returns 2 of it, never the last 1.
      const f = run.fight, thought = willed > 1 && before > 0 && before < run.maxSanity * C.SANITY.shaken ? loreCount(run, 'lastThought') : 0;
      if (thought && (f.lastThought || 0) < thought) {
        const back = Math.min(2, willed - 1);
        f.lastThought = (f.lastThought || 0) + 1;
        willed -= back;
        sanity(run, back, 'refund', 'lastThought');
      }
      if (willed >= 5) openVein(run, willed);
      // The Mourning Ring (an accession): a change that takes 4 or more owes a look at a hidden horror, a copy each,
      // paid as the event closes (mourn).
      if (-got >= 4 && Array.isArray(run.relics) && effects(run).run.mourningRing) f.griefOwed = (f.griefOwed || 0) + effects(run).run.mourningRing;
      whisper(run);
    }
    if (d < 0 && before > 0 && run.sanity === 0 && run.mode === 'run' && Array.isArray(run.army) && Array.isArray(run.relics)) laughingSaint(run);
    if (d < 0 && run.mode === 'run' && Array.isArray(run.army) && Array.isArray(run.relics)) madmansTestament(run, before);
    trackFightResource(run, 'sanity', after - before);   // the Last Thought's refund tracks itself
    const g = run.fight && run.fight.game;
    if (g) g.sanity = { n: run.sanity, max: run.maxSanity };
    return run.sanity;
  }
  /* src (optional): where the change came from, for the end card's reckoning. In a fight (and as it ends) every change
   * is kept on the fight's silver log as [src, got], the way the sanity accounts keep theirs; nothing reads it but the
   * end card. */
  function silver(run, d, src) {
    const before = run.silver;
    run.silver = Math.max(0, run.silver + d);
    const got = run.silver - before;
    if (got && run.mode === 'run' && run.fight && run.fight.game) (run.fight.silverLog ||= []).push([src || null, got]);
    trackFightResource(run, 'silver', got);
    deedMax(run, 'silverHeld', run.silver);
    const g = run.fight && run.fight.game;
    if (g) g.silver = run.silver;
    return run.silver;
  }
  /* A new piece joins the roster and takes an open, eligible field slot; otherwise it waits on the bench.
   * Existing field choices are never displaced. Only the field is capped, not the owned roster. */
  function addUnit(run, type) {
    if (run.mode === 'run' && recruitBlocked(run)) return null;
    // The Rat Pit (a variant): a piece above its ceiling that joins by any other way joins as the ceiling's own kind.
    if (run.mode === 'run' && !rankFits(run, type)) type = CEILING_KIND[effects(run).run.rankCeiling] || 'major';
    const u = { uid: 'u' + run.nextUid++, type, name: C.unitName(type, rngOf(run)), kills: 0, quirks: [], joinedAct: run.act, fights: 0, trackSteps: 0 };
    if (run.startId === 'watch' && type === 'mine') {
      const n = run.army.filter(v => v.type === 'mine').length;
      u.quirks.push(C.WATCH_TRAPS[n % C.WATCH_TRAPS.length]);
    }
    run.army.push(u);
    if (run.anatomy) fleshRemembers(run, u);
    if (run.mode === 'run' && run.screen !== 'fight' && Array.isArray(run.lineup)) {
      const current = unitsOf(run, run.lineup), cap = fieldCap(run), wave = waveOf(run);
      if (current.length < cap && (!wave || waveOk(u, wave) || current.filter(v => !waveOk(v, wave)).length < cap - wave.places)) {
        const vacant = run.lineup.findIndex(uid => !run.army.some(v => v.uid === uid));
        if (vacant >= 0) run.lineup[vacant] = u.uid;
        else run.lineup.push(u.uid);
      }
    }
    return u;
  }
  function removeUnit(run, uid) { run.army = run.army.filter(u => u.uid !== uid); }
  /* The Laughing Saint (batch H2): once in the descent a copy, a loss that takes your sanity to zero takes instead the
   * soldier you offered it (run.saintOffering: named by you at a rest site, never chosen for you), for good, and leaves 5
   * sanity. Only a soldier in reserve (not fielded in the fight under way), never your last mover. Spending that would
   * end at zero is refused by its own price (a rite, Steel), so what reaches zero here is a loss you did not choose. */
  const SAINT_SANITY = 5;
  function saintWhy(run, uid) {
    if (!(effects(run).run.laughingSaint > (run.saintUsed || 0))) return 'The Laughing Saint has taken its due.';
    const u = run.army.find(x => x.uid === uid);
    if (!u || !INFO[u.type].mover) return 'Only a piece that moves.';
    if (run.army.filter(x => INFO[x.type].mover).length <= 1) return 'Your last piece that moves stays.';
    const g = run.fight && run.fight.game;
    if (g && g.phase !== 'over' && g.pieces.some(p => p.owner === 'player' && p.unit === uid && p.alive)) return 'It is fighting.';
    return null;
  }
  function offerToSaint(run, uid) {
    if (uid != null && saintWhy(run, uid)) return false;
    run.saintOffering = uid || null;
    return true;
  }
  function laughingSaint(run) {
    const uid = run.saintOffering;
    if (!uid || saintWhy(run, uid)) return;
    const u = run.army.find(x => x.uid === uid);
    removeUnit(run, uid);
    if (Array.isArray(run.lineup)) run.lineup = run.lineup.filter(x => x !== uid);
    if (run.fight && Array.isArray(run.fight.lineup)) run.fight.lineup = run.fight.lineup.filter(x => x !== uid);
    run.saintUsed = (run.saintUsed || 0) + 1;
    run.saintOffering = null;
    const was = run.sanity;
    run.sanity = Math.min(run.maxSanity, SAINT_SANITY);
    account(run, 'recovery', 'laughingSaint', SAINT_SANITY, run.sanity - was);
    const g = run.fight && run.fight.game;
    if (g) g.sanity = { n: run.sanity, max: run.maxSanity };
    catalogNote(run, 'laughing_saint', `The Laughing Saint takes your ${C.label('player', u.type)}, and leaves you ${run.sanity} sanity.`);
  }
  /* Dismiss (docs/ROGUELIKE.md 4.4): a free choice at a rest site, at the trader, and on the screens that offer
   * pieces (a reward, a recruit room, the stair). Nothing forces it: the roster has no limit. It pays
   * C.DISMISS_SILVER for a piece that has fought a fight, nothing for one that has not, and never sends away the last
   * piece that moves. A dismissed lineup piece frees its place. */
  const DISMISS_SCREENS = ['camp', 'shop', 'reward', 'recruit', 'stair'];
  const DISMISS_WHERE = 'Only at a rest site, at the trader, or on a screen that offers pieces.';
  function dismissWhy(run, uid) {
    const u = run.army.find(x => x.uid === uid);
    if (!u) return 'Not in the expedition.';
    if (run.fight || run.screen === 'fight' || run.screen === 'over') return 'Not during a fight.';
    if (DISMISS_SCREENS.indexOf(run.screen) < 0) return DISMISS_WHERE;
    // A reward card that names a piece (a promotion, a refit) keeps that piece until the screen is left.
    const cards = run.pending ? (run.pending.options || []).concat(run.pending.spoils || []).concat(run.screen === 'stair' && run.pending.teach && run.pending.taken.indexOf('teach') < 0 ? [run.pending.teach] : []) : [];
    if ((run.screen === 'reward' || run.screen === 'stair') && cards.some(o => namedBy(o).indexOf(uid) >= 0)) return 'A card here names it: take or leave the card first.';
    if (INFO[u.type].mover && run.army.filter(x => INFO[x.type].mover).length <= 1) return 'Your last piece that moves stays.';
    return null;
  }
  const dismissPay = u => (u && u.fights > 0 ? C.DISMISS_SILVER : 0);
  function dismiss(run, uid) {
    if (dismissWhy(run, uid)) return null;
    const u = run.army.find(x => x.uid === uid), pay = dismissPay(u);
    removeUnit(run, uid);
    if (pay) silver(run, pay);
    return `Your ${C.label('player', u.type)} goes back up the stair${pay ? ` with ${pay} silver for the road` : ''}.`;
  }
  /* Every relic taken is one more copy (docs/STACKING.md 3.1): nothing refuses one already held. A Standing Order
   * replaces every copy of a different order you hold (docs/ROGUELIKE.md 6), and a copy of the one you hold adds to it:
   * only ever from a card you chose. A Witch Bottle had is counted for the next one's price (run.bottlesBought). */
  function giveRelic(run, id) {
    if (!C.RELICS[id] && C.RELIC_MERGES[id]) id = C.RELIC_MERGES[id];
    if (!C.RELICS[id] && (C.TACTICS[id] || C.MERGED_RELICS[id])) return giveTactic(run, C.MERGED_RELICS[id] || id);
    // A retired relic (docs/RELIC_AUDIT.md) is given as its price in silver.
    if (!C.RELICS[id] && C.RETIRED_RELICS[id]) { silver(run, C.RETIRED_RELICS[id].price); return null; }
    const R = C.RELICS[id];
    if (R && R.order) run.relics = run.relics.filter(h => h === id || !(C.RELICS[h] && C.RELICS[h].order));
    run.relics.push(id);
    if (id === 'witch_bottle') run.bottlesBought = (run.bottlesBought || 0) + 1;
    // The catalog's batch G2: every copy that comes into your hands (a relic's copy too) pays the Paper-Crowned Strongbox’s 300
    // silver once, and the Regimental History’s Last Page’s ban on recruits starts and never lifts, even once the page is gone.
    if (id === 'kings_ransom' && flagOn(run, 'kingsRansom')) silver(run, 300);
    if (id === 'last_page' && flagOn(run, 'lastPage')) run.lastPage = true;
    return id;
  }
  const flagOn = (run, flag) => !!(run.flags && run.flags[flag]);
  // The Regimental History’s Last Page: no soldier joins the roster again (a recruit, the trader's, an event's, a litter, the Reading Room's).
  const recruitBlocked = run => !!(run.lastPage && flagOn(run, 'lastPage'));
  const LAST_PAGE_WHY = 'The Regimental History’s Last Page: no piece joins you again.';
  /* A relic taken (the catalog's batch G2, docs/RELIC_CATALOG.md): one you chose or bought, from a reward, the trader, a
   * find or an event. A copy a relic makes (giveRelic alone) is never taken, so nothing here feeds on its own output.
   * Returns the lines to show. */
  const MACHINE_SKIP = new Set(C.MULTIPLIERS.concat(['unfinished_machine', 'philosophers_error', 'kings_ransom']));
  const machineCopies = (run, id) => {
    const R = C.RELICS[id];
    return !!R && !MACHINE_SKIP.has(id) && R.rarity !== 'start' && R.rarity !== 'provision' && !R.curse && !R.evolution && !R.order &&
      relicOpen(run, R) && !relicAddsNothing(run, id);
  };
  function acquireRelic(run, id) {
    const R = C.RELICS[id];
    // A relic that became a tactic (docs/ENGINE_REWORK.md section 4): an event or a draft that names it gives the tactic.
    if (!R) { giveRelic(run, id); return []; }
    const had = relicCount(run, id) > 0;
    giveRelic(run, id);
    if (id === 'anatomists_notes') anatomistsNotes(run);   // what the descent has taken already counts
    const fx = effects(run).run, notes = [];
    if (R.rarity === 'rare') {
      // The Cracked Alembic: a common relic with each rare taken (a copy each), itself never taken.
      for (let i = 0; i < (fx.philosophersError || 0); i++) {
        const c = relicDraw(run, 'event', { rarity: 'common' });
        if (!c || C.RELICS[c].rarity !== 'common') break;
        giveRelic(run, c);
        notes.push(`The Cracked Alembic: ${C.RELICS[c].name} comes with it.`);
      }
      // The Patron’s Engraved Card: 3 of the most sanity for each rare taken, never under the limit's floor.
      if (fx.monstrousPatron) {
        const before = run.maxSanity;
        run.maxSanity = Math.max(Math.min(before, C.SANITY.limitFloor), before - 3);
        accountMax(run, run.maxSanity - before, 'monstrousPatron');
        if (run.sanity > run.maxSanity) { const was = run.sanity; run.sanity = run.maxSanity; account(run, 'limit', 'monstrousPatron', 0, run.sanity - was); }
        if (run.maxSanity < before) notes.push(`The Patron’s Engraved Card: your most sanity falls to ${run.maxSanity}.`);
      }
    }
    // The Broken Press: a copy of a relic already held teaches a soldier an ability (one a copy of the Press).
    if (had && fx.brokenPress) for (let i = 0; i < fx.brokenPress; i++) {
      const u = randomUnit(run, v => !isLevy(v) && !teachWhy(run, v)), q = u ? teachRandom(run, u) : null;
      if (q) notes.push(`The Broken Press: your ${C.label('player', u.type)} learns ${C.QUIRKS[q].name}.`);
    }
    // The Half-Drawn Mechanism: every third different relic taken while it is held copies a relic you hold.
    if (fx.unfinishedMachine && id !== 'unfinished_machine') {
      const M = run.machine ||= { seen: [], n: 0 };
      if (M.seen.indexOf(id) < 0) {
        M.seen.push(id); M.n++;
        while (M.n >= 3) {
          M.n -= 3;
          for (let i = 0; i < fx.unfinishedMachine; i++) {
            const pool = [...new Set(run.relics)].filter(x => machineCopies(run, x));
            if (!pool.length) break;
            const x = pool[Math.floor(rand(run) * pool.length)];
            giveRelic(run, x);
            notes.push(`The Half-Drawn Mechanism: another ${C.RELICS[x].name}.`);
          }
        }
      }
    }
    return notes;
  }
  // A relic taken where nothing shows its lines at once (an event, a dug find): they wait for the next end card.
  function acquireQuietly(run, id) {
    for (const t of acquireRelic(run, id)) catalogNote(run, id, t);
    return id;
  }
  // Takes out one copy of a relic (never every copy). Returns whether one was held.
  function takeRelic(run, id) {
    const i = run.relics.lastIndexOf(id);
    if (i < 0) return false;
    run.relics.splice(i, 1);
    return true;
  }
  // Copies held and effective counts (docs/STACKING.md 6): offers read the held, the rules the effective (after the Twin Glass).
  const relicCounts = run => C.relicCounts(run.relics);
  const relicCount = (run, id) => C.relicCount(run.relics, id);
  const effCount = (run, id) => C.effCount(run.relics, id, run.flags);
  const relicMult = run => C.relicMult(run.relics);
  /* Whether the party doctrine already gives every rule of a relic (each of its keys set by the party's own mods or
   * run): it then counts as one copy held, for the offer fade (docs/STACKING.md 3.3). Returns 1 or 0. */
  function doctrineGives(run, R) {
    const P = startOf(run);   // a variant gives its own rules
    if (!P || !R) return 0;
    const rules = Object.entries(R.mods || {}).map(e => ['mods', e[0]]).concat(Object.entries(R.run || {}).map(e => ['run', e[0]]));
    return rules.length > 0 && rules.every(([k, key]) => P[k] && P[k][key] != null && P[k][key] !== false && P[k][key] !== 0) ? 1 : 0;
  }
  // Whether a relic may be offered to this run (docs/ROGUELIKE.md 5 and 6): it may wait for a floor (floorMin),
  // belong to one expedition (party), wait for VARIETY's Nerve (nerve), or for its rule's flag (flag, a base rule on in
  // every descent unless a test names it off). Holding it never keeps it back.
  // A relic of the revised catalog is dealt only while its flag is on, and one with `needs` only to an army that can
  // use it (needsMet).
  /* The accessions register (docs/UNLOCKS_AUDIT.md 4): a record carrying `unlock: key` is dealt only in a descent that
   * set out with that key open (run.unlocks: an object of keys, or 'all'). With nothing open, every descent is what it was. */
  const unlockOpen = (run, rec) => !rec || !rec.unlock || !!run && (run.unlocks === 'all' || !!(run.unlocks && run.unlocks[rec.unlock]));
  // A table's ids a descent may be dealt (an accession sealed is in no pool).
  const openIds = (run, table) => Object.keys(table).filter(id => unlockOpen(run, table[id]));
  const relicOpen = (run, R) => unlockOpen(run, R) && !R.evolution && (!R.floorMin || (run.act || 1) >= R.floorMin) && (!R.party || R.party === run.startId) && (!R.nerve || C.NERVE) &&
    (!R.flag || !!(run.flags && run.flags[R.flag])) && (!R.needs || needsMet(run, R.needs));
  /* Whether the army can use a relic that needs something (docs/RELIC_CATALOG.md section 3): traps (a trap in the
   * roster), wire (the Watch's wire), raise (a way for the fallen to rise again in a fight: the Order, the Works'
   * Overhaul, the Draft Wheel, the Rally Drum, a Recruiter), rank1 (a rank 1 in the roster) or withdraw (a way to
   * draw back from a losing attack: a seer, or Steel, offered in every descent) or reserve (a relic that calls reserves up). */
  function needsMet(run, need) {
    const army = run.army || [], fx = effects(run), m = fx.mods;
    if (need === 'traps') return army.some(u => u.type === 'mine');
    if (need === 'wire') return !!m.layLine && m.drawWire !== false;
    if (need === 'rank1') return army.some(u => INFO[u.type] && INFO[u.type].mover && INFO[u.type].rank === 1);
    if (need === 'raise') return run.startId === 'order' || run.startId === 'works' || !!(m.conscription || m.martyrsTestament) || army.some(u => (u.quirks || []).indexOf('recruiter') >= 0);
    // raising: an expedition that raises its fallen (never the Hollow Choir, whose dead rise of themselves).
    if (need === 'raising') return (effects(run).run.raise || 0) > 0;
    if (need === 'withdraw') return run.mode === 'run' || army.some(u => u.type === 'seer');
    // reserve: a relic that calls a reserve up after a loss (js/rules.js reservePayoff).
    if (need === 'reserve') return !!(m.emergencyCommission || m.secondLine || m.reserveBattalion || m.finalMuster);
    // rites: a rite to read in battle (the Tide-Book, or one bought in the Reading Room).
    if (need === 'rites') return run.startId === 'order' || (run.ritebook || []).length > 0 || !!m.rite;
    // readable: movement the horrors can read (never the Asylum, whose doctrine already hides it).
    if (need === 'readable') return !m.unreadable;
    // rankRelic: a rank relic of the catalog held (the Reliquary of Flesh lays one on a soldier).
    if (need === 'rankRelic') return (Engine.RELIQUARY_KEYS || []).some(k => m[k]);
    // low: a rank 1 or 2 mover in the roster.
    if (need === 'low') return army.some(u => INFO[u.type] && INFO[u.type].mover && INFO[u.type].rank <= 2);
    // mutations: a soldier who carries a mutation (the flesh relics of the occult overhaul, docs/OCCULT_OVERHAUL.md section 5).
    if (need === 'mutations') return army.some(u => (u.quirks || []).some(q => C.MUTATIONS[q]));
    return true;
  }
  // Copies of a relic held for the offer fade: those in run.relics, and one for a doctrine that gives it already.
  const heldCopies = (run, id) => relicCount(run, id) + doctrineGives(run, C.RELICS[id]);
  // Whether another copy of a relic would change nothing: its effective count is at its stack.max (docs/STACKING.md 4.4).
  function relicAddsNothing(run, id) {
    const max = C.stackMax(C.RELICS[id]);
    return max != null && effCount(run, id) + doctrineGives(run, C.RELICS[id]) >= max;
  }
  /* An offer's weight for a relic (docs/STACKING.md 4.2): its base (1, or its affinity on a card drawn with
   * affinity), times STACK_FADE for each copy held, times LEGEND_TAKEN for a legendary while you hold a different
   * one, and 0 when another copy would change nothing. */
  function relicWeight(run, id, base) {
    if (relicAddsNothing(run, id)) return 0;
    let w = (base == null ? 1 : base) * Math.pow(C.STACK_FADE, heldCopies(run, id));
    if (C.RELICS[id].rarity === 'legendary' && !relicCount(run, id) && heldLegend(run)) w *= C.LEGEND_TAKEN;
    return w;
  }
  // The relics a draw may deal: any you may be offered, held or not, but never the start relic or a provision (the
  // trader's shelf alone sells those).
  function relicPool(run, rarity) {
    // The Dig's artefacts come only from its buried finds (artefactFor).
    // A cursed relic (the Hand of Glory) is never dealt: it comes only from its bargain.
    return Object.keys(C.RELICS).filter(id => C.RELICS[id].rarity !== 'start' && C.RELICS[id].rarity !== 'provision' && !C.RELICS[id].artefact && !C.RELICS[id].curse &&
      relicOpen(run, C.RELICS[id]) && (!rarity || C.RELICS[id].rarity === rarity));
  }
  // An event's relic: one common (relicDraw's 'event' pool, never a Standing Order), or 40 silver when none is left.
  function giveRandomRelic(run, rarity) {
    const id = relicDraw(run, 'event', { rarity: rarity || 'common' });
    if (!id) { silver(run, 40); return null; }
    return acquireQuietly(run, id);
  }
  function relicName(id) { return id ? C.RELICS[id].name : '40 silver'; }
  function randomUnit(run, pred) {
    const list = run.army.filter(pred || (() => true));
    return list.length ? list[Math.floor(rand(run) * list.length)] : null;
  }
  // A piece drawn by weight (weightOf(u), 0 leaves it out), or null.
  function weightedUnit(run, weightOf) {
    const w = {};
    run.army.forEach((u, i) => { const x = weightOf(u); if (x > 0) w[i] = x; });
    return Object.keys(w).length ? run.army[+pickWeighted(run, w)] : null;
  }
  /* Abilities. A random one that fits the piece, common ones more often; minTier keeps only rarer ones. There is no
   * limit on how many a piece holds (no caps: the owner's decision of 1 December 2026). */
  const TIER_WEIGHT = { 1: 6, 2: 3, 3: 1 };
  const copiesIn = (have, q) => { let n = 0; for (const x of have || []) if (x === q) n++; return n; };
  /* What an offer leaves out because another copy would add nothing (docs/STACKING.md 4.4): an ability at its
   * stack.max for the piece (Light-footed at 6, Giant-killer at 8 less the piece's rank, Marked at 3), counted after
   * the Copying Press (mult, your abilityMult; never a curse), and Light-footed on a Fleet piece (Fleet already runs
   * any distance). The engine runs both, so a piece may still hold both; it is only never offered the second. */
  function addsNothing(have, q, type, mult) {
    return (q === 'quick' && (have || []).indexOf('fleet') >= 0) || atMax(have, q, type, mult);
  }
  // Whether a piece holds an ability at its stack.max already (the one thing gainWhy refuses beside the fit).
  function atMax(have, q, type, mult) {
    const Q = C.QUIRKS[q], max = C.stackMax(Q, type);
    if (max == null) return false;
    const n = copiesIn(have, q) * (Q && Q.curse ? 1 : mult > 1 ? mult : 1);
    return n >= max;
  }
  /* Why a piece cannot take ability q (from Teach, a refit, a gift), or null: one that is not offered to its role (the
   * ability's own fit: Ironclad to 3s to 6s, Creeping and Barbed to traps), or one another copy of which would change
   * nothing. A piece may learn an ability it holds already: each copy adds to it (docs/STACKING.md 4.3). Every way an
   * ability is given asks this; no count limits it. `mult`: the run's abilityMult (the Copying Press), 1 if left out. */
  function gainWhy(type, have, q, mult) {
    const Q = C.QUIRKS[q];
    if (!Q) return 'No such ability.';
    if (!Q.fits(type)) return `${Q.name} does not fit ${articleOf(C.name('player', type)).toLowerCase()} ${C.name('player', type)}.`;
    if (atMax(have, q, type, mult)) return `${Q.name} can carry it no further.`;
    return null;
  }
  // The run's abilityMult (the Copying Press), which the adds-nothing test reads.
  const abilityMultOf = run => (run && Array.isArray(run.relics) ? C.abilityMult(run.relics) : 1);
  /* maxTier keeps only commoner ones (Teach: tiers 1 and 2); `not` lists abilities already on offer beside it. Each
   * copy the piece already holds lowers an ability's weight by STACK_FADE (another piece's copies never do); one that
   * would add nothing is never rolled. */
  function rollAbility(run, type, have, minTier, maxTier, not, preferRelated = false) {
    const w = {}, mult = abilityMultOf(run);
    const tags = preferRelated ? new Set(have.flatMap(q => C.QUIRKS[q]?.tags || [])) : null;
    for (const q of earnable(run)) {
      const Q = C.QUIRKS[q];
      if ((not || []).indexOf(q) >= 0 || !Q.fits(type) || (Q.tier || 1) < (minTier || 1) || (maxTier && (Q.tier || 1) > maxTier)) continue;
      if (addsNothing(have, q, type, mult)) continue;
      const related = tags && Q.tags?.some(tag => tags.has(tag));
      w[q] = TIER_WEIGHT[Q.tier || 1] * Math.pow(C.STACK_FADE, copiesIn(have, q)) * (related ? 1.5 : 1);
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
    // Runts (the Kennel): every 1 or 2 that joins brings an ability.
    const runt = isRun(run) && run.mode === 'run' && effects(run).run.runts && INFO[type] && INFO[type].mover && INFO[type].rank <= 2;
    const q = (minTier || runt || rand(run) < chance) ? rollAbility(run, type, [], minTier) : null;
    const quirks = q ? [q] : [];
    if (run.startId === 'watch' && type === 'mine') quirks.push(C.WATCH_TRAPS[Math.floor(rand(run) * C.WATCH_TRAPS.length)]);
    return { kind: 'unit', type, quirks };
  }
  function recruitUnit(run, type, chance) {
    const u = addUnit(run, type);
    if (!u) return null;
    const o = newcomer(run, type, chance == null ? 0.3 : chance);
    u.quirks = o.quirks.slice();
    return crowned(run, u);
  }
  function quirkName(q) { return C.QUIRKS[q].name; }
  function articleOf(word) { return /^[aeiou]/i.test(word) ? 'An' : 'A'; }
  /* Why a piece cannot go up a rank, or null. Its abilities never block it (no caps: the owner's decision of
   * 1 December 2026): the promoted piece keeps every ability the engine can run on its new role, and one it cannot
   * run is turned into another of the same tier (keepAbilities). With the run, a promotion you choose may take up a
   * calling (C.CALLINGS: a runner to a 3, a 1 to either 2, within its own kind); without it, only the line of rank
   * (C.PROMOTE), as a track goes. `to` asks about one result. */
  const isRun = run => !!(run && typeof run === 'object' && Array.isArray(run.army));
  function promoteWhy(u, run, to) {
    if (!u) return 'Not in the expedition.';
    const list = callingsOf(u, run);
    if (to != null) return list.indexOf(to) >= 0 ? rankWhy(u, to) : `It cannot become ${articleOf(C.name('player', to)).toLowerCase()} ${C.name('player', to)}.`;
    if (!list.length) {
      if (isRun(run) && C.CALLINGS[u.type]) return `${articleOf(kindWord(run, u.type))} ${kindWord(run, u.type)} stays one: no calling of its kind is above it.`;
      return 'Already the highest rank.';
    }
    let why = null;
    for (const t of list) { const w = rankWhy(u, t); if (!w) return null; why = why || w; }
    return why;
  }
  // Why a piece cannot become type `to` (a promotion, or a jump such as the Order Book's), or null. Its abilities
  // never block it: becomes() keeps or turns them.
  function rankWhy(u, to) {
    if (!u || !INFO[to]) return 'Not in the expedition.';
    return null;
  }
  /* What a piece keeps when it becomes type `to` (a promotion, a retraining, the Order Book's jump): every ability the
   * engine can run on its new role (C.abilityRuns), whether or not it would be offered to that role; one it cannot
   * run is turned into another of the same tier that fits the new role (rolled, as a kill's is), or lost when none is
   * left. Returns the changes, [{ from, to }] (to null when lost), for the screen to tell. */
  function keepAbilities(run, u, to) {
    const old = (u.quirks || []).slice(), keep = old.filter(q => C.abilityRuns(q, to)), changed = [];
    // Each copy is turned on its own, and the copies already kept or turned fade its roll (docs/STACKING.md 4.3).
    for (const q of old) {
      if (C.abilityRuns(q, to)) continue;
      const Q = C.QUIRKS[q], t = (Q && Q.tier) || 1;
      const n = Q && !Q.curse ? rollAbility(run, to, keep, t, t) : null;
      if (n) keep.push(n);
      changed.push({ from: q, to: n || null });
    }
    u.quirks = keep;
    return changed;
  }
  function becomes(run, u, to) {
    // The Rat Pit's ceiling (a variant): no rise past it, whatever offers one (null: nothing changed).
    if (INFO[to].rank > INFO[u.type].rank && !rankFits(run, to)) return null;
    if (INFO[to].rank > INFO[u.type].rank) {
      if (run.stats) run.stats.promotions = (run.stats.promotions || 0) + 1;
      const discount = effects(run).run.quartermaster || 0;
      if (discount) run.recruitDiscount = Math.min(Engine.MANY, (run.recruitDiscount || 0) + 5 * discount);
    }
    const from = u.type, changed = keepAbilities(run, u, to);
    u.type = to;
    u.name = C.unitName(to);   // a piece is called by its role
    return { from, to, unit: u, changed };
  }
  // The line a screen adds for abilities a change of role turned or lost ('' when none).
  const changedText = r => (r && r.changed && r.changed.length ? ' ' + r.changed.map(c => c.to
    ? `${C.QUIRKS[c.from].name} does not work for its new role: it becomes ${C.QUIRKS[c.to].name}.`
    : `${C.QUIRKS[c.from].name} does not work for its new role, and is lost.`).join(' ') : '');
  function canPromote(u, run) { return !promoteWhy(u, run); }
  /* What a piece may become by a promotion you choose: the next rank on the line, or its callings. */
  function callingsOf(u, run) {
    if (!u) return [];
    const fit = t => !isRun(run) || rankFits(run, t);
    if (C.PROMOTE[u.type]) return [C.PROMOTE[u.type]].filter(fit);
    if (!isRun(run)) return [];
    return (C.CALLINGS[u.type] || []).filter(t => kindOf(run, t) === kindOf(run, u.type) && fit(t));
  }
  /* The Rat Pit (a variant, docs/ACCESSIONS.md 4): no piece above its ceiling (run.rankCeiling) is offered, promoted or
   * fitted past it; a trap and the Volume have no rank to hold back. */
  const rankFits = (run, t) => {
    const cap = run && run.mode === 'run' && Array.isArray(run.relics) ? effects(run).run.rankCeiling : 0;
    return !cap || !INFO[t] || !INFO[t].mover || INFO[t].rank <= cap;
  };
  const CEILING_KIND = { 4: 'major', 3: 'sapper', 2: 'runner', 5: 'colonel', 6: 'captain' };
  // What a promotion you choose may make of a piece now: the next rank or its callings (nothing holds one back).
  const promoteTargets = (u, run) => callingsOf(u, run).filter(t => !rankWhy(u, t));
  // Person, animal or machine: what a rank is in this expedition (STARTS[party].animals, .machines).
  function kindOf(run, t) {
    const P = C.STARTS[run && run.startId] || {};
    return (P.animals || []).indexOf(t) >= 0 ? 'animal' : (P.machines || []).indexOf(t) >= 0 ? 'machine' : 'person';
  }
  const kindWord = (run, t) => kindOf(run, t);
  /* One rank up. A track's promotion (the Grand Army's field promotions, the Works' rank refit) is counted in
   * u.trackSteps, so the horrors weigh the piece as it was before the track (docs/ROGUELIKE.md 4.1), and follows
   * the line of rank alone; a promotion you choose (Train, Training, a Drill card) weighs in full and may take up a
   * calling: `to` names it (the first open one when left out). */
  function promote(run, uid, byTrack, to) {
    const u = run.army.find(x => x.uid === uid);
    if (!u) return null;
    if (byTrack) { if (!canPromote(u)) return null; to = C.PROMOTE[u.type]; }
    else {
      if (to == null) to = promoteTargets(u, run)[0];
      if (to == null || promoteWhy(u, run, to)) return null;
    }
    const r = becomes(run, u, to);
    if (!r) return null;
    if (byTrack) u.trackSteps = (u.trackSteps || 0) + 1;
    return r;
  }
  /* Retrain (docs/VARIETY.md 13): sideways within a rank, a runner to a seer and back, a 1 to the other 1, within
   * the piece's own kind. It keeps every ability its new role can run, as a promotion does. Why not, or null. */
  function retrainWhy(run, u) {
    if (u?.admitted) return 'An admitted horror keeps its calling.';
    if (!u) return GONE;
    const to = C.RETRAIN[u.type];
    if (!to) return 'Only a 2 or a 1 retrains: runner and seer, or the two 1s.';
    if (kindOf(run, to) !== kindOf(run, u.type)) return `${articleOf(kindWord(run, u.type))} ${kindWord(run, u.type)} stays one: the other ${INFO[to].rank} is not.`;
    return null;
  }
  function retrain(run, uid) {
    const u = run.army.find(x => x.uid === uid);
    if (!u || retrainWhy(run, u)) return null;
    return becomes(run, u, C.RETRAIN[u.type]);
  }
  /* Teach (docs/ROGUELIKE.md 4.4): one of two abilities, of tiers 1 to 2 only, for a piece you name. Tier 3 comes
   * only from a master's gift and from kills. gainWhy decides what is offered; no count limits it. */
  const TEACH_MAX = Math.max.apply(null, C.TEACH_TIERS), TEACH_MIN = Math.min.apply(null, C.TEACH_TIERS);
  const learnable = (run, u, minTier, maxTier) => earnable(run).filter(q => { const t = C.QUIRKS[q].tier || 1; return t >= (minTier || TEACH_MIN) && t <= (maxTier || TEACH_MAX) && !gainWhy(u.type, u.quirks, q, abilityMultOf(run)) && !addsNothing(u.quirks, q, u.type, abilityMultOf(run)); });
  function teachWhy(run, u, minTier) {
    if (!u) return GONE;
    if (!learnable(run, u, minTier).length) return 'There is nothing left it can learn.';
    return null;
  }
  // Two different abilities (one, when only one is left) the piece could learn, rolled as a newcomer's are.
  function teachChoices(run, u, minTier) {
    const out = [];
    for (let i = 0; i < 2; i++) {
      const q = rollAbility(run, u.type, u.quirks, minTier || TEACH_MIN, TEACH_MAX, out);
      if (q) out.push(q);
    }
    return out;
  }
  function teach(run, uid, q, advanced = false) {
    const u = run.army.find(x => x.uid === uid);
    if (!u || !C.QUIRKS[q] || (C.QUIRKS[q].tier || 1) > (advanced ? 3 : TEACH_MAX) || gainWhy(u.type, u.quirks, q, abilityMultOf(run))) return null;
    u.quirks.push(q);
    return `Your ${C.label('player', u.type)} learns ${C.QUIRKS[q].name}.`;
  }
  // A Teach card: a piece that can learn two abilities (one, if none can learn two), and its two choices.
  function teachOffer(run, minTier) {
    const can = run.army.filter(u => !teachWhy(run, u, minTier));
    if (!can.length) return null;
    const two = can.filter(u => learnable(run, u, minTier).length >= 2);
    const u = drillPiece(run, two.length ? two : can);
    const qs = teachChoices(run, u, minTier);
    return qs.length ? { kind: 'teach', uid: u.uid, choices: qs.map(q => ({ q })) } : null;
  }
  function specialistTitle(u) {
    const S = u.specialist && C.SPECIALISTS[u.specialist];
    if (!S) return null;
    const abKey = (u.quirks || []).find(q => S.quirks.indexOf(q) >= 0);
    const abName = abKey ? C.QUIRKS[abKey].name : '';
    const rank = INFO[u.type] && INFO[u.type].mover ? INFO[u.type].rank : '';
    return `${S.label}${rank ? ` (${rank})` : ''}${abName ? ` · ${abName}` : ''}`;
  }
  const roleName = u => specialistTitle(u) || C.QUIRKS[C.watchTrap(u)]?.name || C.name(u.admitted ? 'enemy' : 'player', u.type), roleOf = t => C.name('player', t);
  const articleCap = w => /^[AEIOU]/.test(w) ? 'An' : 'A';
  const haunt = run => { run.haunts = (run.haunts || 0) + 1; };
  function mutatedRecruit(run, type) {
    const u = addUnit(run, type);
    if (!u) return null;
    const options = openIds(run, C.MUTATIONS).filter(id => C.mutationFits(id, u.type, run.startId, u.quirks));
    if (options.length) u.quirks.push(options[Math.floor(rand(run) * options.length)]);
    return crowned(run, u);
  }
  /* The Regimental Reunion (the Grand Army's room): the newest soldier that can learn an ordinary ability another piece of
   * the army knows, that ability, and its teacher (the piece that knows the most). Null when none can. */
  function reunion(run) {
    const e = new Set(earnable(run));
    const movers = run.army.filter(u => INFO[u.type] && INFO[u.type].mover);
    for (let i = movers.length - 1; i >= 0; i--) {
      const u = movers[i];
      const teachers = run.army.filter(v => v !== u).sort((a, b) => (b.quirks || []).length - (a.quirks || []).length);
      for (const v of teachers) {
        const q = (v.quirks || []).find(q => e.has(q) && !gainWhy(u.type, u.quirks, q, abilityMultOf(run)) && !addsNothing(u.quirks, q, u.type, abilityMultOf(run)));
        if (q) return { u, q, from: v };
      }
    }
    return null;
  }
  function springRites(run, tag = 'spring tide') {
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, tag, run.act, run.pos));
    const choices = openIds(run, C.RITES).filter(id => !run.ritebook.includes(id) && C.riteOffered(run.flags, id) && (C.RITES[id].floorMin || 1) <= run.act);
    const picks = [];
    while (picks.length < 2 && choices.length) picks.push(choices.splice(Math.floor(rng() * choices.length), 1)[0]);
    return picks;
  }
  const R = { roleName, roleOf, sanity, silver, haunt, mutatedRecruit, springRites, caseRites: run => springRites(run, 'locked case'), reunion, rankFits, addUnit: (run, type) => recruitUnit(run, type, 0.3), removeUnit, giveRelic: acquireQuietly, giveRandomRelic, relicName, randomUnit, weightedUnit, giveQuirk, quirkName, rankWhy, becomes, changedText, rand, takeRelic,
    queueFind: (run, title) => queueFind(run, title) };
  /* A find an event pays (the Dig's): the find's two relic cards (findDraw), waiting until the room is left (showQueued);
   * 40 silver when none is left. Returns whether a card waits. */
  function queueFind(run, title) {
    const found = findDraw(run);
    if (!found.length) { silver(run, 40); return false; }
    (run.catalogQueue ||= []).push({ title: title || 'A find', options: found.map(id => ({ kind: 'relic', id, lane: 'relic' })), pass: true });
    return true;
  }

  /* The abilities a descent may offer: the general ones and its own expedition's (an `only` ability names its party).
   * run.startId is the expedition; nothing ever set run.start, so until 8 Dec 2026 no expedition's own ability was
   * offered (docs/UNLOCKS_AUDIT.md B1). A locked accession is never offered (docs/UNLOCKS_AUDIT.md 4). */
  const earnable = run => C.earnableFor(run && run.flags, run && run.startId).filter(q => unlockOpen(run, C.QUIRKS[q]));
  /* ---------- Map ---------- */
  // Each floor: three rows of rooms, then the floor's master.
  const ROW_KINDS = [
    { fight: 1 },
    { fight: 35, event: 25, recruit: 15, elite: 15, shop: 10 },
    { camp: 40, shop: 30, fight: 20, event: 10 },
  ];
  /* Crowded Halls (a reserve, once Terror 1): turn one more room into an elite, or add one on row 2 when nothing can be
   * spared (docs/TERRORS.md 2). Never the opening row, the master, a floor's only camp, shop or event, a Reading Room,
   * the Quartermaster or a dig site. The rooms are linked already: an added one is linked both ways. */
  function crowdHalls(run, rows) {
    const content = rows.slice(0, -1);
    const ofKind = kind => content.flat().filter(n => n.kind === kind);
    const sole = kind => { const all = ofKind(kind); return all.length === 1 ? all[0].id : null; };
    const spared = new Set([sole('camp'), sole('shop'), sole('event')].filter(Boolean));
    const opening = new Set((content[0] || []).map(n => n.id));
    const take = pred => {
      const cands = content.flat().filter(n => pred(n) && !spared.has(n.id) && !opening.has(n.id) && !n.digsite && n.kind !== 'elite' && n.kind !== 'boss');
      return cands.length ? cands[Math.floor(rand(run) * cands.length)] : null;
    };
    const spot = take(n => n.row === 2 && n.kind === 'fight')
      || take(n => n.row === 1 && n.kind === 'fight')
      || take(n => (n.kind === 'recruit' || n.kind === 'event') && (n.row === 1 || n.row === 2))
      || take(n => (n.kind === 'shop' || n.kind === 'camp') && (n.row === 1 || n.row === 2));
    if (spot) { spot.kind = 'elite'; return; }
    const row = rows[Math.min(2, content.length - 1)];
    const xs = row.map(n => n.x).sort((a, b) => a - b);
    const pts = [0].concat(xs, [1]);
    let gap = -1, x = 0.5;
    for (let i = 0; i < pts.length - 1; i++) if (pts[i + 1] - pts[i] > gap) { gap = pts[i + 1] - pts[i]; x = (pts[i] + pts[i + 1]) / 2; }
    const near = (list, at) => list.slice().sort((a, b) => Math.abs(a.x - at) - Math.abs(b.x - at))[0];
    const node = { id: `${run.act}-2-e`, row: row[0].row, x, kind: 'elite', links: [] };
    const below = rows[node.row + 1], above = rows[node.row - 1];
    if (below && below.length) node.links.push(near(below, x).id);
    if (above && above.length) near(above, x).links.push(node.id);
    row.push(node);
  }
  function generateMap(run) {
    const nRows = (C.FLOOR_ROWS && C.FLOOR_ROWS[run.act - 1]) || ROW_KINDS.length;
    const weightsFor = r => r === 0 ? ROW_KINDS[0] : r === nRows - 1 ? ROW_KINDS[2] : ROW_KINDS[1];
    const rows = [];
    for (let r = 0; r < nRows; r++) {
      const n = r === 0 ? 3 : 3 + (rand(run) < 0.5 ? 1 : 0);
      const weights = weightsFor(r);
      const row = [];
      for (let i = 0; i < n; i++) {
        let kind = pickWeighted(run, weights);
        if (r >= 1 && row.length && row.every(x => x.kind === kind) && kind !== 'fight') kind = 'fight';
        row.push({ id: `${run.act}-${r}-${i}`, row: r, x: (i + 0.5) / n + (rand(run) - 0.5) * 0.08, kind, links: [] });
      }
      rows.push(row);
    }
    rows.push([{ id: `${run.act}-boss`, row: nRows, x: 0.5, kind: 'boss', links: [] }]);
    // Every floor offers an elite fight in its middle row.
    const mid = rows[1];
    if (!mid.some(n => n.kind === 'elite')) {
      const fights = mid.filter(n => n.kind === 'fight');
      const spot = (fights.length >= 2 ? fights.pop() : mid.find(n => n.kind === 'shop' || n.kind === 'recruit')) || fights.pop() || mid[0];
      spot.kind = 'elite';
    }
    // Make sure each floor has a rest site and a trader before its master.
    const last = rows[nRows - 1];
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
    const map = { act: run.act, rows, trail: [] };
    stockReadingRooms(run, map);
    const seed = run.rngState0 ?? run.rngState;
    const visitFloor = 2 + Engine.hashOf(seed, 'quartermaster floor') % 4;
    if (map.act === visitFloor) {
      const stops = rows.slice(1, -1).flatMap(row => row.filter(n => n.kind === 'fight' &&
        rows[n.row - 1].every(parent => !parent.links.includes(n.id) || parent.links.length > 1)));
      if (stops.length) {
        const stop = stops[Engine.hashOf(seed, 'quartermaster stop', map.act) % stops.length];
        stop.kind = 'quartermaster';
      }
    }
    if (effects(run).run.digSite) markDigSite(map, seed);
    // Crowded Halls (a reserve): one more elite, once every other room is placed, so it never takes the Reading Room's,
    // the Quartermaster's or the dig site's (docs/UNLOCKS_AUDIT.md T15).
    if (hasReserve(run, 'crowded')) crowdHalls(run, rows);
    return map;
  }
  /* The Dig's dig site (docs/EXPEDITION_AUDIT.md): one fight on each floor, chosen on its own stream (the run's other
   * draws keep their order), is a dig site: DIG_SITE.shelves more squares of the middle rows are shelving (the board
   * never cut in two) and DIG_SITE.finds finds are buried in place of the doctrine's own. */
  const DIG_SITE = { shelves: 5, finds: 4 };
  function markDigSite(map, seed) {
    const fights = map.rows.slice(0, -1).flat().filter(n => n.kind === 'fight');
    if (!fights.length) return null;
    const n = fights[Engine.hashOf(seed, 'dig site', map.act) % fights.length];
    n.digsite = true;
    return n;
  }
  // The dig site's shelving, as the fight's game is made: on the fight's own seed, never on an Eye, the board one region.
  function digSiteShelves(g, seed) {
    const rng = Engine.makeRng(Engine.hashOf(seed, 'dig site shelves'));
    const sq = [];
    for (let r = g.deployRows; r < g.rows - g.deployRows; r++) for (let c = 0; c < g.cols; c++)
      if (!Engine.isLake(g, r, c) && !(g.eyes || []).some(([er, ec]) => er === r && ec === c)) sq.push([r, c]);
    for (let i = sq.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [sq[i], sq[j]] = [sq[j], sq[i]]; }
    const out = [];
    for (const [r, c] of sq) {
      if (out.length >= DIG_SITE.shelves) break;
      const grid = g.lakeGrid.slice();
      grid[r * g.cols + c] = 1;
      if (!Engine.oneRegion(g, grid)) continue;
      g.lakeGrid[r * g.cols + c] = 1;
      out.push([r, c]);
    }
    return out;
  }
  // Deal rooms on their own stream. Keep each required stop and leave routes around the grille.
  function stockReadingRooms(run, map) {
    if (!map || !Array.isArray(map.rows)) return;
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'reading rooms', map.act));
    const rows = map.rows.slice(1, -1);
    const candidates = rows.flatMap(row => row.filter((n, i) => !n.visited && n.id !== run.pos &&
      ['fight', 'recruit'].includes(n.kind) && ![row[i - 1], row[i + 1]].some(q => q && q.kind === 'shop')));
    if (!candidates.length) {
      // A densely stocked floor can leave no room to convert. Add a side room with an incoming route.
      const available = rows.filter(r => r.length && !r.some(n => n.visited || n.id === run.pos));
      const row = available.find(r => r[0].kind !== 'shop' || r.at(-1).kind !== 'shop') || available[0];
      if (!row) return;
      if (row[0].kind === 'shop' && row.at(-1).kind === 'shop') {
        const j = row.findIndex(n => n.kind !== 'shop');
        if (j > 0) {
          [row[0].x, row[j].x] = [row[j].x, row[0].x];
          [row[0], row[j]] = [row[j], row[0]];
        }
      }
      const i = row[0].row, left = row[0].kind !== 'shop';
      const x = left ? row[0].x / 2 : (row.at(-1).x + 1) / 2;
      const nearest = nodes => nodes.reduce((a, b) => Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b);
      const node = { id: `${map.act}-reading`, row: i, x, kind: 'reading', links: [nearest(map.rows[i + 1]).id] };
      if (left) row.unshift(node); else row.push(node);
      nearest(map.rows[i - 1]).links.push(node.id);
      return;
    }
    const first = candidates.splice(Math.floor(rng() * candidates.length), 1)[0];
    first.kind = 'reading';
    for (const n of candidates) {
      const odds = n.row === 1 ? 12.5 / 112.5 : 5 / 105;
      if (rng() < odds) { n.kind = 'reading'; break; }
    }
  }

  function ordealTrades(run, slot) {
    const act = run.act, boss = bossOf(run, act), deal = run.ordeals?.[act];
    if (!deal) return [];
    const hasSecond = terrorAt(run, C.ORDEAL_TERRORS.second);
    const other = slot === 'second' ? deal.id : hasSecond ? deal.second : null;
    const used = new Set((run.tradedOrdeals || []).concat(Object.values(run.ordeals).flatMap(o => o ? (hasSecond ? [o.id, o.second] : [o.id]) : [])));
    return (C.BOSSES[boss].deck || []).filter(id => builtOrdeal(id) && !used.has(id) &&
      (!other || ordealPairOk(id, other, boss, brandRanks(run, act))));
  }

  function bargainChoices(run) {
    return (terrorAt(run, C.ORDEAL_TERRORS.second) && run.ordeals[run.act]?.second ? ['id', 'second'] : ['id'])
      .filter(slot => ordealTrades(run, slot).length);
  }

  // Another copy of Let it sleep light would still move a printed number.
  function lightOpen(run) {
    const act = run.act, b = C.BOSSES[bossOf(run, act)];
    if (!b) return false;
    const now = lightSteps(run, act);
    const everyOpen = list => (list || []).some(t => t.every && t.every - now > 2);
    if (everyOpen(b.twists) || everyOpen(b.wake && b.wake.twists)) return true;
    const deal = run.ordeals && run.ordeals[act];
    for (const id of deal ? [deal.id, deal.second].filter(Boolean) : []) {
      const O = C.ORDEALS[id];
      if (!O || !O.sooner) continue;
      let p = O.params;
      for (let i = 0; i < now; i++) p = O.sooner(p);
      if (JSON.stringify(O.sooner(p)) !== JSON.stringify(p)) return true;
    }
    return false;
  }
  function bargainAvailable(run, id) {
    switch (id) {
      case 'tradeOrdeal': return bargainChoices(run).length > 0;
      case 'buySleep': return !!C.BOSSES[bossOf(run, run.act)].wake && !bargainCount(run, id);
      case 'sellFace': return bargainCount(run, id) < run.army.filter(u => !u.quirks.includes('lidless')).length;
      case 'sellHour': return !bargainCount(run, id);
      case 'lightSleep': return lightOpen(run);
      case 'nameFaces': return bargainCount(run, 'sellFace') + 2 * bargainCount(run, 'nameFaces') + 2 <= run.army.filter(u => !u.quirks.includes('lidless')).length;
      // Not where the floor's ordeals are harsh already (the Vault Keeps Both on Floor VI, the Harsh reserve): the
      // bargain would pay its sanity for nothing.
      case 'harshForm': return !bargainCount(run, id) && !(hasTerror(run, 5) && run.act === C.ACTS.length) && !hasReserve(run, 'harsh');
      case 'dreadToll': return true;
      // The Hand of Glory's bargain (an accession): once, while it is not held.
      case 'boundThing': return !relicCount(run, 'hand_of_glory');
      default: return false;
    }
  }

  /* The occult overhaul's Milestone 2 (docs/OCCULT_OVERHAUL.md): a mutation shelf is a draft of two mutations (three
   * while Lucid) that some soldier of the roster can take, bench and reserve included; you choose the mutation, then
   * the soldier. A Changed shelf is a draft of two recruits (three while Lucid), each a role of flesh with mutations and
   * learned abilities, more of both as the descent deepens, priced by what it is (C.changedPrice). Every draft is drawn
   * from the room's own seed and kept on the shelf: opening the room again redraws nothing. */
  const mutationRecipients = (run, id) => run.army.filter(u => C.mutationFits(id, u.type, run.startId, u.quirks));
  // The Flesh Catalogue takes 2 a copy off a mutation's price, never under C.MUTATION.least (nor raising a cheaper one).
  const mutationPrice = (run, id) => {
    const base = C.MUTATIONS[id].price + (run.act >= 4 ? C.MUTATION.deep : 0), off = run.mode === 'run' ? effects(run).run.mutationDiscount || 0 : 0;
    return off ? Math.max(Math.min(base, C.MUTATION.least), base - off) : base;
  };
  const changedCost = (run, rec) => C.changedPrice(rec) + (run.act >= 4 ? C.MUTATION.deep : 0);
  // The roles the Changed come from, by how often: never a trap or the Volume, never one of the Works' machines.
  const CHANGED_ROLES = { assassin: 3, runner: 3, seer: 3, martyr: 2, sapper: 3, major: 3, colonel: 2, captain: 1.5, warlord: 0.5 };
  function changedRecruit(run, rng, lucid, avoid) {
    const machines = (C.STARTS[run.startId] && C.STARTS[run.startId].machines) || [];
    const pickW = w => { const keys = Object.keys(w); let t = rng() * keys.reduce((n, k) => n + w[k], 0); return keys.find(k => (t -= w[k]) < 0) || keys[keys.length - 1]; };
    const roles = {};
    // Never a rank the expedition may not hold (the Rat Pit's ceiling, rankFits).
    for (const [t, w] of Object.entries(CHANGED_ROLES)) if (!machines.includes(t) && INFO[t] && INFO[t].mover && !(avoid || []).includes(t) && rankFits(run, t)) roles[t] = w;
    const type = pickW(roles), deep = Math.max(0, run.act - 1);
    // A second mutation grows likelier floor by floor (and is not unheard of on the first); a third only on the deep
    // floors. A second learned ability likewise, and more often while Lucid.
    const muts = 1 + (rng() < 0.08 + 0.12 * deep ? 1 : 0) + (run.act >= 4 && rng() < 0.15 * (run.act - 3) ? 1 : 0);
    const abs = 1 + (rng() < 0.06 + 0.1 * deep + (lucid ? 0.2 : 0) ? 1 : 0);
    const quirks = [];
    for (let i = 0; i < abs; i++) {
      const w = {};
      for (const q of earnable(run)) {
        const Q = C.QUIRKS[q];
        if (Q && !Q.curse && (Q.tier || 1) >= 2 && Q.fits(type) && !quirks.includes(q)) w[q] = (Q.tier || 1) === 3 ? 2 : 1;
      }
      if (Object.keys(w).length) quirks.push(pickW(w));
    }
    // An Unnatural Lineage (lore): one mutation more a copy, unpriced (rec.lineage, read by C.changedPrice).
    const lineage = run.mode === 'run' ? loreCount(run, 'unnaturalLineage') * (C.LORE.unnaturalLineage.lineage || 1) : 0;
    let more = 0;
    for (let i = 0; i < muts + lineage; i++) {
      const ids = openIds(run, C.MUTATIONS).filter(id => C.mutationFits(id, type, run.startId, quirks));
      if (!ids.length) break;
      quirks.push(ids[Math.floor(rng() * ids.length)]);
      if (i >= muts) more++;
    }
    return more ? { type, quirks, lineage: more } : { type, quirks };
  }

  function readingDraw(run, shelf, nonce, previous, avoid) {
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'reading', run.act, run.pos, shelf, nonce));
    const lucid = mindOf(run) === 'lucid';
    const legion = pactCount(run, 'namelessLegion');
    if (shelf === 'extra') shelf = rng() < 1 - 0.5 / (1 + legion) ? 'changed' : 'mutation';
    if (shelf === 'changed') {
      if (recruitBlocked(run)) return null;
      const draft = [];
      for (let i = 0; i < (lucid ? 3 : 2) + legion; i++) draft.push(changedRecruit(run, rng, lucid, draft.map(r => r.type)));
      return { kind: 'changed', draft };
    }
    if (shelf === 'mutation') {
      const ids = openIds(run, C.MUTATIONS).filter(id => mutationRecipients(run, id).length);
      const fresh = previous && previous.draft ? ids.filter(id => !previous.draft.includes(id)) : ids;
      const pool = fresh.length >= 2 ? fresh : ids, draft = [];
      while (draft.length < Math.min(pool.length, lucid ? 3 : 2)) draft.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      return draft.length ? { kind: 'mutation', draft } : null;
    }
    if (shelf === 'pact' && run.act < 2) return null;
    // The tactic shelf: drawn with affinity (tacticDraw's own dice), another than the one it replaces where it can.
    if (shelf === 'tactic') {
      const id = tacticDraw(run, { affinity: true, rng, not: previous && previous.id ? [previous.id] : [] }) || (previous && previous.id) || null;
      return id ? { kind: 'tactic', id } : null;
    }
    const sources = { rite: C.RITES, lore: C.LORE, bargain: C.BARGAINS, sell: C.BARGAINS, pact: C.PACTS };
    if (!sources[shelf]) return null;
    let entries = openIds(run, sources[shelf]).filter(id => {
      if (shelf === 'rite' && run.startId === 'order' && run.ritebook.includes(id) && !orderForm(run, id)) return false;
      // A developed rite from Floor II, a forbidden one from Floor III (C.RITES[id].floorMin).
      if (shelf === 'rite' && (!C.riteOffered(run.flags, id) || (C.RITES[id].floorMin || 1) > run.act)) return false;
      // An expedition's own page (its gilt badges' lore) is shelved only for it.
      if (shelf === 'lore') return run.maxSanity - C.LORE[id].limit >= C.SANITY.limitFloor && loreCount(run, id) < (C.LORE[id].max || Infinity) && (!C.LORE[id].needs || needsMet(run, C.LORE[id].needs)) && (!C.LORE[id].party || C.LORE[id].party === run.startId);
      if (shelf === 'bargain' || shelf === 'sell') return (shelf !== 'sell' || C.BARGAINS[id].price < 0) && bargainAvailable(run, id);
      // A pact offered only where it could pay (the Hollow Throne: mutations; the Hourglass: rites; the Circle: traps).
      if (shelf === 'pact') return !C.PACTS[id].needs || needsMet(run, C.PACTS[id].needs);
      return true;
    });
    if (avoid) entries = entries.filter(id => id !== avoid.id);
    if (entries.length > 1 && previous) entries = entries.filter(id => id !== previous.id);
    if (!entries.length) return null;
    const counts = shelf === 'lore' ? run.lore || {} : C.relicCounts(shelf === 'rite' ? run.ritebook : shelf === 'pact' ? run.pacts || [] : bargainsAt(run));
    const weights = entries.map(id => Math.pow(C.STACK_FADE, Engine.copies(counts, id)));
    let ticket = rng() * weights.reduce((sum, weight) => sum + weight, 0);
    const i = weights.findIndex(weight => (ticket -= weight) < 0);
    const id = entries[i < 0 ? 0 : i];
    const form = shelf === 'rite' ? shelfForm(run, id, nonce) : 0;
    return Object.assign({ kind: shelf === 'sell' ? 'bargain' : shelf, id }, form ? { form } : {});
  }
  /* A rite on a shelf may come in a developed form (docs/OCCULT_OVERHAUL.md section 6): Inscribed from Floor II,
   * Forbidden from Floor III, more often with the Bound Testament (its own seed: the shelf's draw is unchanged). The
   * Order's Tide-Book is offered a rite it holds only to inscribe it one form higher. */
  const FORM_FLOOR = { 1: 2, 2: 3 };
  function orderForm(run, id) {
    const next = storedForm(run, id) + 1;
    return next <= (C.RITES[id].forms || 0) && run.act >= FORM_FLOOR[next] ? next : 0;
  }
  function shelfForm(run, id, slot) {
    if (run.startId === 'order' && run.ritebook.includes(id)) return orderForm(run, id);
    const forms = C.RITES[id].forms || 0, bound = loreCount(run, 'boundTestament');
    if (!forms) return 0;
    const x = (Engine.hashOf(run.rngState0 ?? run.rngState, 'rite form', run.act, run.pos, slot, id) % 1000) / 1000;
    if (forms >= 2 && run.act >= FORM_FLOOR[2] && x < 0.06 + 0.1 * bound) return 2;
    if (run.act >= FORM_FLOOR[1] && x < 0.2 + 0.2 * bound) return 1;
    return 0;
  }

  /* A Reading Room's leaning (C.READING_ROOMS), seeded by the room: half are plain (null). */
  function readingRoom(run, node) {
    if (!node || node.kind !== 'reading') return null;
    const h = Engine.hashOf(run.rngState0 ?? run.rngState, 'reading room', run.act, node.id), keys = Object.keys(C.READING_ROOMS);
    return h % 2 ? keys[Math.floor(h / 2) % keys.length] : null;
  }
  /* The shelves (docs/OCCULT_OVERHAUL.md, Milestone 2): a plain room stocks a rite, a mutation draft or the Changed, and
   * a wildcard; a room with a leaning stocks its own two and a wildcard. Shaken, the first shelf is a bargain that pays,
   * then the room's first and a bargain; Broken, the bargain that pays and the room's first: a progression shelf stays
   * in every state, bought at its ordinary price once a bargain has paid for it. A shelf that cannot be stocked falls
   * back to its kin (FALLBACK). */
  const WILD = ['lore', 'bargain', 'pact', 'mutation', 'changed', 'rite'];
  const FALLBACK = { pact: ['bargain', 'lore'], lore: ['rite'], changed: ['mutation'], mutation: ['changed', 'rite'], rite: ['mutation'], bargain: ['lore'] };
  function openReading(run) {
    if (run.mode !== 'run') return;
    const mind = mindOf(run), room = readingRoom(run, nodeById(run, run.pos));
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'reading shelves', run.act, run.pos));
    // The Nameless Legion (a pact): the Changed more often, a copy each.
    const legion = pactCount(run, 'namelessLegion');
    const core = room ? C.READING_ROOMS[room].shelves.slice() : ['rite', rng() < 0.5 / (1 + legion) ? 'mutation' : 'changed'];
    const order = mind === 'broken' ? ['sell', core[0]] : mind === 'shaken' ? ['sell', core[0], 'bargain'] : core.concat('wild');
    // One tactic on the shelf (docs/ENGINE_REWORK.md section 8), closed with the room's other shelves when Shaken or Broken.
    if (mind !== 'broken' && mind !== 'shaken' && tacticRewards(run)) order.push('tactic');
    const chosen = [], shelves = [];
    for (const [i, type] of order.entries()) {
      // The wildcard leans to a kind the room has not stocked yet.
      const wild = type === 'wild' ? shuffleWith(WILD.slice(), rng) : null;
      const tries = wild ? wild.filter(k => !chosen.includes(k)).concat(wild.filter(k => chosen.includes(k))) : [type].concat(FALLBACK[type] || []);
      for (const t of tries) {
        const card = readingDraw(run, t, i, shelves.find(o => o.kind === (t === 'sell' ? 'bargain' : t)) || null);
        if (!card) continue;
        chosen.push(t); shelves.push(card);
        break;
      }
    }
    run.pending = { types: chosen, shelves, sold: [], rerolls: 0, room };
    run.screen = 'reading';
  }

  const readingItem = (card, pick) => card.kind === 'mutation' && card.draft ? C.MUTATIONS[(pick && pick.id) || card.draft[0]] : ({
    mutation: C.MUTATIONS, changed: { changed: C.CHANGED }, rite: C.RITES, lore: C.LORE, bargain: C.BARGAINS, pact: C.PACTS, tactic: C.TACTICS,
  })[card.kind]?.[card.id || card.kind];
  function readingPriceLine(run, i, pick) {
    const card = run.pending.shelves[i], cost = readingPrice(run, i, pick);
    if (card.kind === 'lore') return `${cost} off the limit`;
    if (card.kind === 'pact') return `${cost} sanity per floor`;
    return cost < 0 ? `Gain ${-cost} sanity` : `${cost} sanity`;
  }
  // A draft's price is the one picked (a mutation { id }, a Changed recruit by its place), else its cheapest.
  function readingPrice(run, i, pick) {
    const card = run.screen === 'reading' && run.pending.shelves[i];
    if (!card) return null;
    const deep = run.act >= 4;
    if (card.kind === 'mutation' && card.draft) {
      const ids = pick != null ? [pick.id || pick].filter(id => card.draft.includes(id)) : card.draft;
      return ids.length ? Math.min(...ids.map(id => mutationPrice(run, id))) : null;
    }
    if (card.kind === 'changed' && card.draft) {
      const recs = pick != null ? [card.draft[pick]].filter(Boolean) : card.draft;
      return recs.length ? Math.min(...recs.map(rec => changedCost(run, rec))) : null;
    }
    if (card.kind === 'lore') return C.LORE[card.id].limit;
    if (card.kind === 'bargain') return C.BARGAINS[card.id].price;
    if (card.kind === 'pact') return C.PACTS[card.id].upkeep;
    if (card.kind === 'tactic') return C.TACTIC_PRICE.sanity[C.TACTICS[card.id].rarity] + (deep ? C.TACTIC_PRICE.deep : 0);
    if (card.kind === 'rite') return C.RITES[card.id].buy + (deep ? C.READING.deep : 0) + (card.form ? C.RITE_FORM_PRICE[card.form] : 0);
    return (card.kind === 'changed' ? C.CHANGED.price : C.MUTATION.price) + (deep ? C.MUTATION.deep : 0);
  }

  function readingWhy(run, i, pick) {
    if (run.screen !== 'reading' || !run.pending.shelves[i] || run.pending.sold[i]) return 'This shelf is empty.';
    const card = run.pending.shelves[i];
    if (card.kind === 'mutation' && card.draft) {
      if (!card.draft.some(id => mutationRecipients(run, id).length)) return 'No piece of yours can take these now.';
      if (pick != null) {
        const id = pick.id || pick;
        if (!card.draft.includes(id)) return 'Not on this shelf.';
        if (!mutationRecipients(run, id).length) return 'No piece of yours can take it now.';
        if (pick.uid != null && !mutationRecipients(run, id).some(u => u.uid === pick.uid)) return 'That piece cannot take it.';
      }
    } else if (card.kind === 'mutation' && !run.army.some(u => u.uid === card.uid && C.MUTATIONS[card.id].fits(u.type) && !u.quirks.includes(card.id))) return 'This role can no longer take the mutation.';
    if (card.kind === 'rite' && run.startId === 'order' && run.ritebook.includes(card.id) && !(card.form > storedForm(run, card.id))) return 'Already in the Tide-Book.';
    if (card.kind === 'lore') {
      if (loreCount(run, card.id) >= (C.LORE[card.id].max || Infinity)) return 'You have read all this page teaches.';
      return run.maxSanity - readingPrice(run, i) < C.SANITY.limitFloor ? `Keep a limit of at least ${C.SANITY.limitFloor}.` : null;
    }
    if (card.kind === 'bargain' && !bargainAvailable(run, card.id)) return 'The bargain is closed.';
    if (card.kind === 'changed' && recruitBlocked(run)) return LAST_PAGE_WHY;
    if (card.kind === 'changed' && card.draft && pick != null && !card.draft[pick]) return 'Not on this shelf.';
    const price = readingPrice(run, i, pick);
    if (price >= 0 && run.sanity <= price) return 'Keep at least one sanity.';
    return null;
  }

  function readingRerollWhy(run) {
    if (run.screen !== 'reading' || !run.pending.shelves.some((card, i) => card && !run.pending.sold[i])) return 'The shelves are empty.';
    return run.sanity <= C.READING.reroll ? 'Keep at least one sanity.' : null;
  }
  function askReading(run) {
    if (readingRerollWhy(run)) return false;
    const p = run.pending, nonce = (p.rerolls || 0) + 1;
    const next = p.shelves.slice();
    for (const [i, card] of p.shelves.entries()) {
      if (!card || p.sold[i]) continue;
      const avoid = p.types[i] === 'rite' ? next.find((other, j) => j !== i && other?.kind === 'rite' && !p.sold[j]) : null;
      next[i] = readingDraw(run, p.types[i], i + nonce * p.types.length, card, avoid) || card;
    }
    p.rerolls = nonce;
    if (JSON.stringify(next) === JSON.stringify(p.shelves)) return false;
    p.shelves = next;
    sanity(run, -C.READING.reroll, 'spend', 'reading:reroll');
    return true;
  }

  function witnessChoices(run, i) {
    if (readingWhy(run, i) || run.pending.types?.indexOf('rite') !== i ||
        run.pending.shelves[i].kind !== 'rite' || run.sanity <= C.WITNESS_PAGE.stake) return [];
    return run.army.filter(u => INFO[u.type].mover);
  }

  /* slot: the witness a rite is pledged on; for a mutation draft { id, uid }, the mutation and the soldier; for a Changed
   * draft, the recruit's place on the shelf. A draft is bought once, its one pick at its own price. */
  function buyReading(run, i, slot) {
    const card0 = run.screen === 'reading' && run.pending.shelves[i];
    const drafted = !!(card0 && card0.draft);
    if (drafted && (slot == null || (card0.kind === 'mutation' && (!slot.id || slot.uid == null)))) return null;
    if (readingWhy(run, i, drafted ? slot : undefined)) return null;
    const card = run.pending.shelves[i];
    const pledge = card.kind === 'rite' && slot != null;
    if (pledge && !witnessChoices(run, i).some(u => u.uid === slot)) return null;
    const price = pledge ? C.WITNESS_PAGE.stake : readingPrice(run, i, drafted ? slot : undefined);
    if (card.kind === 'bargain' && card.id === 'tradeOrdeal') {
      const choices = bargainChoices(run);
      if (choices.length === 1) [slot] = choices;
      if (!choices.includes(slot)) return null;
      const next = ordealTrades(run, slot), current = run.ordeals[run.act];
      const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'ordeals', 'bargain', run.act, bargainCount(run, card.id)));
      (run.tradedOrdeals ||= []).push(current[slot]);
      current[slot] = next[Math.floor(rng() * next.length)];
      if (slot === 'id' && !terrorAt(run, C.ORDEAL_TERRORS.second)) current.second = null;
    }
    if (card.kind === 'lore') {
      run.maxSanity -= price;
      accountMax(run, -price, 'lore:' + card.id);
      sanity(run, 0, 'limit', 'lore:' + card.id);
    } else {
      // Its class: a rite bought, a pact signed (its first upkeep), a bargain that pays you (a recovery), or a
      // voluntary price (a mutation, the Changed, a bargain that costs, the Witness Page's stake).
      const kind = pledge ? 'spend' : card.kind === 'rite' ? 'ritePurchase' : card.kind === 'pact' ? 'pact' : price < 0 ? 'recovery' : 'spend';
      sanity(run, -price, kind, pledge ? 'witness' : 'reading:' + (card.id || (card.kind === 'mutation' && drafted ? slot.id : card.kind)));
      wellSpend(run, price);
      // The Well reads net spending: a stake it counted is taken back from it if it is refunded.
      if (pledge && run.mode === 'run' && effects(run).run.wellOfMadness && price > 0) run.wellStaked = (run.wellStaked || 0) + price;
    }
    run.pending.sold[i] = true;
    if (card.kind === 'tactic') giveTactic(run, card.id);
    else if (card.kind === 'mutation') gainMutation(run, run.army.find(u => u.uid === (drafted ? slot.uid : card.uid)), drafted ? slot.id : card.id);
    else if (card.kind === 'changed') {
      const rec = drafted ? card.draft[slot] : card, u = recruitUnit(run, rec.type, 0);
      if (u) u.quirks.push(...rec.quirks.filter(q => !(C.MUTATIONS[q] && u.quirks.includes(q))));
      if (u) run.stats.changed = (run.stats.changed || 0) + 1;
      if (drafted) card.bought = slot;
      anatomyScan(run);
    }
    else if (card.kind === 'lore') (run.lore ||= {})[card.id] = loreCount(run, card.id) + 1;
    else if (card.kind === 'pact') (run.pacts ||= []).push(card.id);
    else if (card.kind === 'bargain') {
      ((run.bargains ||= {})[run.act] ||= []).push(card.id); deed(run, 'bargains');
      // A bargain that hands you a thing (the bound thing: the Hand of Glory, cursed).
      if (C.BARGAINS[card.id] && C.BARGAINS[card.id].relic) giveRelic(run, C.BARGAINS[card.id].relic);
    }
    else {
      // A rite, in its form: the Order inscribes the Tide-Book (once a rite, its form kept); another expedition keeps the
      // improved copy beside the rest (run.riteForms).
      if (!(run.startId === 'order' && run.ritebook.includes(card.id))) run.ritebook.push(card.id);
      if (card.form && run.startId === 'order') (run.riteTier ||= {})[card.id] = Math.max(card.form, storedForm(run, card.id));
      else if (card.form) (run.riteForms ||= []).push(card.id + ':' + card.form);
      if (pledge) run.witnesses.push(slot);
    }
    return readingItem(card, drafted ? slot : null).name;
  }

  function cutMutation(run, uid, id) {
    const unit = run.army.find(u => u.uid === uid);
    if (run.screen !== 'camp' || run.sanity <= C.MUTATION.cut || !C.MUTATIONS[id] || !unit || !unit.quirks.includes(id)) return false;
    unit.quirks = unit.quirks.filter(q => q !== id);
    if (unit.lent) unit.lent = unit.lent.filter(q => q !== id);
    sanity(run, -C.MUTATION.cut, 'spend', 'cut:' + id);
    return true;
  }

  function allNodes(run) { return run.map.rows.flat(); }
  function nodeById(run, id) { return allNodes(run).find(n => n.id === id) || null; }
  // Older saves kept visited rooms without ordering them. Follow their links backward from the current room.
  function mapTrail(run) {
    const at = nodeById(run, run.pos);
    if (!at) return [];
    if (Array.isArray(run.map.trail) && run.map.trail.at(-1) === at.id) return run.map.trail;
    const trail = [];
    let node = at;
    while (node) {
      trail.unshift(node.id);
      const linksHere = n => n.visited && n.links.includes(node.id);
      const previous = node === at && nodeById(run, run.prevPos);
      node = previous && linksHere(previous) ? previous : run.map.rows[node.row - 1]?.find(linksHere);
    }
    return trail;
  }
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
    run.map.trail = mapTrail(run).concat(id);
    run.prevPos = run.pos;   // where the Witch Bottle sends you back to
    run.pos = id;
    node.visited = true;
    run.stats.nodes++;
    if (run.haunts) sanity(run, -run.haunts * C.SANITY.haunt, 'house', 'haunt');
    run.result = null;
    if (node.kind === 'fight' || node.kind === 'elite' || node.kind === 'boss') return setupFight(run, node);
    if (node.kind === 'reading') return openReading(run);
    if (node.kind === 'shop') return openShop(run);
    if (node.kind === 'camp') { deed(run, 'rested'); run.screen = 'camp'; run.pending = { used: false }; return; }
    if (node.kind === 'recruit') {
      const room = recruitRoom(run, node);
      run.screen = 'recruit'; run.pending = { room, offers: recruitRoomOffers(run, room) }; return;
    }
    if (node.kind === 'quartermaster') {
      deed(run, 'quartermaster');
      const room = recruitRoom(run, node);
      const recruit = recruitRoomOffers(run, room)[0];
      const training = fieldPromotion(run);
      const relic = relicDraw(run, 'find', { affinity: true });
      // The Quartermaster's Chit (an accession): one more relic card a copy, never one already shown.
      const more = [], shown = relic ? [relic] : [];
      for (let i = 0; i < Math.min(Engine.MANY, effects(run).run.chit || 0); i++) {
        const id = relicDraw(run, 'find', { affinity: true, not: shown.slice() });
        if (!id || shown.includes(id)) break;
        shown.push(id); more.push({ kind: 'relic', id, lane: 'relic' });
      }
      run.screen = 'reward';
      run.pending = { quartermaster: true, mixedReward: true, room, options: [
        recruit, training, relic && { kind: 'relic', id: relic, lane: 'relic' },
      ].filter(Boolean).concat(more) };
      return;
    }
    if (node.kind === 'event') return openEvent(run);
  }

  /* ---------- Fights ---------- */
  // The floor's board for a fight: one of its layouts, dealt by the run's dice. All of a floor's layouts share a size.
  function boardOf(act, run) {
    const A = C.ACTS[act - 1], ids = A.boards || [A.board];
    const id = run ? ids[Math.floor(rand(run) * ids.length)] : ids[0];
    return Object.assign({ id }, Engine.BOARDS[id]);
  }
  function capacity(board, side = 'enemy') {
    if (typeof board === 'number') board = boardOf(board);
    return board.cols * board.deployRows - board.lakes.filter(([r]) => side === 'enemy'
      ? r < board.deployRows : r >= board.rows - board.deployRows).length;
  }
  const encounterBoard = run => Engine.BOARDS[run.fight?.board] || boardOf(run.act);
  const frontFiles = board => Array.from({ length: board.cols }, (_, c) => c)
    .filter(c => !board.lakes.some(([r, col]) => r === board.rows - board.deployRows && col === c));

  /* ---------- Strength weights for telemetry and old saves ---------- */
  const UNPROMOTE = {};
  for (const [from, to] of Object.entries(C.PROMOTE)) UNPROMOTE[to] = from;
  // A piece a track raised (the Grand Army's field promotions, the Works' rank refit) weighs as its rank before the
  // track: u.trackSteps counts those ranks, and the type is lowered that many steps along C.PROMOTE.
  function weighedType(u) {
    let t = u.type;
    for (let i = 0; i < (u.trackSteps || 0) && UNPROMOTE[t]; i++) t = UNPROMOTE[t];
    return t;
  }
  /* The weight of each rank (every kind of a rank weighs the same on Engine.STRENGTH), for a lineup priced at the
   * rank its pieces fight at (docs/ORDEALS.md 2.5: an ordeal marked pricesAs, the Looking-Glass). */
  const RANK_STRENGTH = {};
  for (const t of Engine.TYPES) if (INFO[t].mover) RANK_STRENGTH[INFO[t].rank] = Engine.STRENGTH[t] || 0;
  // A rank's weight past 7 (no upper limit): the 7's and one more a rank.
  const rankStrength = r => RANK_STRENGTH[r] != null ? RANK_STRENGTH[r] : r > Engine.TOP_RANK ? RANK_STRENGTH[Engine.TOP_RANK] + (r - Engine.TOP_RANK) : RANK_STRENGTH[1];
  // The kind a lineup piece is priced as under a fight's ordeals: its own, or the one of the rank it fights at.
  // u (optional): the unit, whose abilities the Heavy Coat weighs; army (optional): the lineup's kinds, whose highest
  // rank the Pretender crowns (docs/ORDEALS.md 3.6, 3.16, 3.17: priced at the rank they fight at).
  function pricedRank(type, ords, u, army) {
    const pr = (ords || []).filter(o => C.ORDEALS[o.id] && C.ORDEALS[o.id].pricesAs);
    if (!pr.length || !INFO[type] || !INFO[type].mover) return null;
    const mods = {};
    for (const o of pr) mods['ord_' + o.id] = o.params || true;
    const s = { mods: { player: mods, enemy: {} }, turnCount: 1, phase: 'battle', pieces: [], armies: { player: Object.assign({ [type]: 1 }, army || {}), enemy: {} } };
    return Engine.rankOf(s, { owner: 'player', r: 0, c: 0, type, quirks: (u && u.quirks) || [] }, type);
  }
  function isLevy(u) {
    if (!u) return false;
    if (u.levy || u.specialist === 'levy') return true;
    const qs = u.quirks || [];
    return u.type === 'runner' && qs.length === 1 && qs[0] === 'marked';
  }
  function unitStrength(u, ords, army) {
    if (!u || u.type === 'banner') return 0;
    if (isLevy(u)) return 0;
    const fr = ords ? pricedRank(weighedType(u), ords, u, army) : null;
    const base = u.type === 'mine' ? C.TRAP_STRENGTH : fr != null ? rankStrength(fr) : (Engine.STRENGTH[weighedType(u)] || 0);
    const rare = (u.quirks || []).filter(q => C.QUIRKS[q] && C.QUIRKS[q].tier === 3).length;
    return base + rare * C.STRENGTH_RARE;
  }
  const typeStrength = t => Engine.STRENGTH[t] || 0;   // the horrors' movers weigh on the same table
  function armyStrength(army) {
    let n = 0;
    for (const [t, k] of Object.entries(army)) if (INFO[t] && INFO[t].mover) n += typeStrength(t) * k;
    return n;
  }
  // The Lowell Mill Bell (docs/ROGUELIKE.md 32): two places past the expedition's own line. They admit ranks 1 to n+1, never a trap.
  // The two places stay two however many copies are held (docs/STACKING.md). The old "at most two 6s and 7s" is not a rule.
  function waveOf(run) {
    const n = run && run.mode === 'run' ? effCount(run, 'human_wave') : 0;
    if (!n) return null;
    return { places: 2, rank: Math.min(7, n + 1) };
  }
  function waveOk(u, w) {
    const I = u && INFO[u.type];
    return !!(w && I && I.mover && u.type !== 'mine' && I.rank >= 1 && I.rank <= w.rank);
  }
  // Each expedition fields its own number (docs/EXPEDITIONS.md: the Kennel up to 20, the Works 10); C.CAP otherwise.
  const fieldCap = (run, board = run && Engine.BOARDS[run.fight?.board]) => {
    const base = run && run.mode === 'run'
      ? (run.startId === 'watch' && board?.cols === 8 && !run.variant ? 14 : startOf(run)?.cap || C.CAP)
        + pactCount(run, 'longTable') : C.CAP;
    const w = waveOf(run);
    return base + (w ? w.places : 0) + musterPlaces(run);
  };
  // The Two Extra Mess Tins (batch H): two more places a copy. The horrors' budget and the Dormitory Key read the field
  // without them (fieldCap less musterPlaces): places the relic adds and you leave empty weaken nothing.
  const musterPlaces = run => run && run.mode === 'run' ? 2 * (effects(run).run.forbiddenMuster || 0) : 0;
  // The Volume takes one square. Any committed pieces beyond this room reinforce after losses.
  const boardRoom = (act, board = boardOf(act || 1)) => capacity(board, 'player') - 1;
  function deploymentUnits(run, units) {
    const room = boardRoom(run.act, encounterBoard(run));
    const wave = waveOf(run);
    const priority = u => u.quirks.includes('manyJointed') ? 0 : u.transferred ? 1 : waveOk(u, wave) ? 3 : 2;
    const ordered = units.slice().sort((a, b) => priority(a) - priority(b));
    return { initial: ordered.slice(0, room), waiting: ordered.slice(room) };
  }
  // The strength a master's ordeals take off its host (docs/ORDEALS.md 2.5: ease, hidden).
  // A sealed ordeal (a Terrors reserve) eases the host by the least of the ordeals it may be, so the column cannot tell
  // them apart (docs/UNLOCKS_AUDIT.md T3).
  const easeOf = id => (C.ORDEALS[id] && C.ORDEALS[id].ease) || 0;
  const ordealEase = ords => (ords || []).reduce((a, o) => a + (!o || o.terror ? 0 : o.sealed && Array.isArray(o.deck) && o.deck.length
    ? Math.min(...o.deck.map(easeOf)) : easeOf(o.id)), 0);
  const unitsOf = (run, uids) => uids.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
  // The pre-preset budget, used only to freeze the preview in an older save.
  function budgetParts(run, k, act, S) {
    const swell = hasReserve(run, 'swell');
    const ratio = (C.SCALE_S[k][act - 1] || 0) * (swell ? C.TERROR.scale : 1);
    const over = (C.OVER_S[k][act - 1] || 0) + (swell ? C.TERROR.over : 0);
    return { scaled: Math.round(S * ratio), over: S + over };
  }
  function budget(run, k, act, S, n) {
    const p = budgetParts(run, k, act, S);
    return Math.min(p.scaled, p.over) - C.EMPTY_S * Math.max(0, fieldCap(run) - musterPlaces(run) - n);
  }
  // A kept assassin answers a fielded 7, two answer three or more.
  const keptFor = sevens => sevens >= 3 ? 2 : sevens >= 1 ? 1 : 0;

  /* ---------- Fielding (4.3) ---------- */
  const FIELD_ORDER = ['warlord', 'captain', 'colonel', 'major', 'sapper', 'seer', 'runner', 'assassin', 'martyr', 'mine'];
  const relapses = (run, u) => !!(u.admitted && run.sanity < run.maxSanity / 2);
  const requiredToField = u => u.quirks.includes('manyJointed') || !!u.transferred;
  const byField = (a, b) => FIELD_ORDER.indexOf(a.type) - FIELD_ORDER.indexOf(b.type);
  /* The lineup offered at a fight: the last one you locked (run.lineup, the pieces still on the roster), at its size.
   * A place is filled only when one has fallen free (the first fight, or a lineup piece dismissed or lost), strongest
   * first by FIELD_ORDER; and when it fills one and the army owns a trap but the lineup holds none, the first trap
   * goes in. New recruits are appended when an eligible place is open. A lineup you locked
   * without a trap is kept as you left it. */
  function defaultFielded(run, cap = fieldCap(run)) {
    const locked = Array.isArray(run.lineup) ? run.lineup : null;
    const kept = eligibleLineup(run, locked || [], cap);
    const size = Math.min(cap, locked ? Math.max(locked.length, 1) : cap);
    const out = kept.slice();
    if (out.length < size) {
      const bench = run.army.filter(u => out.indexOf(u.uid) < 0 && !benched(run, u)).sort(byField);
      const hasTrap = out.some(uid => run.army.find(u => u.uid === uid).type === 'mine');
      const trap = bench.find(u => u.type === 'mine');
      if (!hasTrap && trap && eligibleLineup(run, out.concat(trap.uid), cap).includes(trap.uid)) { out.push(trap.uid); bench.splice(bench.indexOf(trap), 1); }
      const w = waveOf(run), base = w ? cap - w.places : size;
      while (out.length < size && bench.length) {
        const heavy = w && unitsOf(run, out).filter(u => !waveOk(u, w)).length;
        const i = w && heavy >= base ? bench.findIndex(u => waveOk(u, w)) : 0;
        if (i < 0) break;
        out.push(bench.splice(i, 1)[0].uid);
      }
    }
    return out;
  }
  function eligibleLineup(run, uids, cap) {
    const wave = waveOf(run), out = [];
    let heavy = 0;
    for (const u of unitsOf(run, [...new Set(uids)])) {
      if (out.length === cap) break;
      if (benched(run, u)) continue;
      if (wave && !waveOk(u, wave)) {
        if (heavy >= cap - wave.places) continue;
        heavy++;
      }
      out.push(u.uid);
    }
    return out;
  }
  function composition(units) {
    const army = { banner: 1 };
    for (const u of units) army[u.type] = (army[u.type] || 0) + 1;
    return army;
  }

  /* ---------- Saved hosts from before preset encounters ---------- */
  function applyStep(army, step) {
    if (step.add) army[step.add] = (army[step.add] || 0) + 1;
    else { army[step.from]--; if (!army[step.from]) delete army[step.from]; army[step.to] = (army[step.to] || 0) + 1; }
    return army;
  }
  /* The host's build read backwards: the army after each prefix of the steps, longest first. */
  function shrinkSteps(host) {
    const out = [], cur = Object.assign({}, host.base);
    const all = [Object.assign({}, cur)];
    for (const st of host.steps) all.push(Object.assign({}, applyStep(cur, st)));
    for (let i = all.length - 1; i >= 0; i--) out.push(all[i]);
    return out;
  }
  // What a lineup weighs to the horrors: Underfoot (the Kennel) counts its 1s and 2s at a share of their weight.
  function fieldWeight(run, units, ords) {
    const under = isRun(run) && run.mode === 'run' ? effects(run).run.underfoot : 0;
    const army = composition(units);
    return units.reduce((a, u) => a + unitStrength(u, ords, army) * (under && INFO[u.type].mover && INFO[u.type].rank <= 2 ? under : 1), 0);
  }
  /* Turncoats (docs/ORDEALS.md 3.20): the n strongest pieces of the bench a lineup leaves, ranked by strength with
   * abilities aside (a trap at its own weight), then by rank, then the newest first; never the Volume. ords: the
   * fight's ordeals (the floor's, from the map). */
  const uidNum = u => parseInt(String(u.uid).replace(/\D/g, ''), 10) || 0;
  const plainStrength = u => (u.type === 'mine' ? C.TRAP_STRENGTH : Engine.STRENGTH[weighedType(u)] || 0);
  function turncoatsNow(run, uids, ords) {
    const o = (ords || (run.fight && run.fight.ordeals) || []).find(x => x && x.id === 'turncoats');
    if (!o || !run || !Array.isArray(run.army)) return [];
    const n = Math.max(0, (o.params && o.params.n) || 3), lineup = uids || [];
    // Never one who sits out (the Tithe's, the Vault's fallen): it is not on the floor to be turned.
    return run.army.filter(u => lineup.indexOf(u.uid) < 0 && u.type !== 'banner' && !sitsOut(run, u))
      .sort((a, b) => plainStrength(b) - plainStrength(a) || ((INFO[b.type].rank || 0) - (INFO[a.type].rank || 0)) || uidNum(b) - uidNum(a))
      .slice(0, n);
  }
  // The weakest first, where a turncoat needs a place in a full host (the assassins, the answer to your 7s, late).
  const WEAK_ORDER = ['runner', 'martyr', 'seer', 'sapper', 'assassin', 'major', 'colonel', 'captain', 'warlord'];
  function withTurncoats(run, army, uids, ords) {
    const tc = turncoatsNow(run, uids, ords);
    if (!tc.length || !army) return army;
    const a = Object.assign({}, army), added = {}, cap = capacity(encounterBoard(run));
    const keep = C.BOSSES[run.fight.boss]?.keep || [];
    for (const u of tc) {
      if (Engine.armySize(a) >= cap) {
        const counters = ['runner', 'sapper', 'assassin'];
        const ts = Object.keys(a).filter(t => INFO[t]?.mover && !keep.includes(t)
          && a[t] - (added[t] || 0) > (counters.includes(t) ? 1 : 0))
          .sort((x, y) => typeStrength(x) - typeStrength(y) || WEAK_ORDER.indexOf(x) - WEAK_ORDER.indexOf(y));
        if (!ts.length) continue;
        a[ts[0]]--; if (!a[ts[0]]) delete a[ts[0]];
      }
      a[u.type] = (a[u.type] || 0) + 1;
      added[u.type] = (added[u.type] || 0) + 1;
    }
    return a;
  }
  /* shown: the column the player (or the bot) is shown in the lineup. A sealed Turncoats takes its pieces as the lineup
   * is locked, but the column shows none of them until the battle begins (docs/UNLOCKS_AUDIT.md T3). */
  function hostFor(run, uids, shown) {
    const f = run.fight;
    if (!f || !f.host) return null;
    const army = hostBefore(run, uids);
    if (!army) return null;
    const ords = shown ? (f.ordeals || []).filter(o => !(o && o.sealed)) : f.ordeals;
    const host = withTurncoats(run, army, uids || f.lineup || [], ords);
    for (const type of f.relapsed || []) host[type] = (host[type] || 0) + 1;
    return host;
  }
  function hostBefore(run, uids) {
    const f = run.fight;
    if (!f.host.copy) return Object.assign({}, f.host.army);
    const units = unitsOf(run, uids || f.lineup || []);
    return copyArmy(f.host.copy, composition(units), ordealEase(f.ordeals), run);
  }
  // A saved fight keeps the composition that its saved lineup was about to face.
  // The explicit Turncoats and relapse additions are still applied by hostFor.
  function freezeLegacyHost(run) {
    const f = run.fight, host = f.host;
    if (!host?.base || !Array.isArray(host.steps) || !C.SCALE_S[host.kind]) return;
    const units = unitsOf(run, f.lineup || defaultFielded(run));
    const S = fieldWeight(run, units, f.ordeals);
    const H = budget(run, host.kind, host.act, S, units.length) - ordealEase(f.ordeals);
    const army = shrinkSteps(host).find(a => armyStrength(a) <= H) || Object.assign({}, host.base);
    const need = keptFor(units.filter(u => u.type === 'warlord').length);
    const room = capacity(encounterBoard(run)) - Engine.armySize(army);
    const add = Math.min(room, Math.max(0, need - (army.assassin || 0)));
    if (add > 0) army.assassin = (army.assassin || 0) + add;
    f.host = { seed: host.seed, kind: host.kind, act: host.act, army };
  }
  // Playbot telemetry. Fielded strength is descriptive and never feeds composition.
  function hostBudget(run, uids) {
    const f = run.fight;
    if (!f?.host) return null;
    const units = unitsOf(run, uids || f.lineup || []);
    return { S: fieldWeight(run, units), H: null, met: armyStrength(hostFor(run, uids, true)),
      bound: f.host.copy ? 'copy' : 'preset' };
  }
  /* The Floor VI masters copy the committed lineup. On the new boards the excess
   * reinforces, so the signature escorts and the copied roster both survive. */
  const LIGHT = ['martyr', 'runner', 'seer', 'assassin'];
  function copyArmy(bossId, fielded, ease, run) {
    const a = C.BOSSES[bossId].army(Object.assign({}, fielded)), board = encounterBoard(run);
    // An ordeal's ease takes the copy's "one more" or "two more" first, one a point, then nothing (docs/ORDEALS.md 2.5).
    for (let e = ease || 0, i = 0; e > 0 && i < 2; i++) for (const t of ['major', 'captain']) if (e > 0 && (a[t] || 0) > (fielded[t] || 0)) { a[t]--; if (!a[t]) delete a[t]; e--; }
    while (board.cols === 8 && Engine.armySize(a) > capacity(board)) {
      const t = ['runner', 'martyr', 'seer', 'sapper', 'major', 'colonel', 'captain'].find(x => (a[x] || 0) > 0) || ['mine', 'assassin', 'warlord'].find(x => (a[x] || 0) > (x === 'mine' ? 1 : 0));
      if (!t) break;
      a[t]--; if (!a[t]) delete a[t];
    }
    // The Host Swells (a reserve): a Floor VI copy does not use the budget, so its weakest mover that can rise one rank
    // along C.PROMOTE does (never the assassin, which is no rank below a 3; docs/UNLOCKS_AUDIT.md T5).
    if (run && hasReserve(run, 'swell')) {
      const from = FIELD_ORDER.slice().reverse().find(t => (a[t] || 0) > 0 && t !== 'assassin' && C.PROMOTE[t] && INFO[C.PROMOTE[t]] && INFO[t] && INFO[C.PROMOTE[t]].rank === INFO[t].rank + 1);
      const to = from && C.PROMOTE[from];
      if (from && to) { a[from]--; if (!a[from]) delete a[from]; a[to] = (a[to] || 0) + 1; }
    }
    return a;
  }

  /* ---------- A fight: lineup and arrangement ----------
   * setupFight deals the board and the encounter. lockLineup resolves any adaptive host rules, places the horrors on
   * a board with none of your pieces, then lays yours out. The UI does this on entry and can reopen an editable setup. */
  /* ---------- The combat rules (docs/COMBAT.md) ----------
   * Every fight plays them: two actions a turn, supported attacks, the tactical swap, anti-stall pressure, and on the
   * horrors' side forward ranks and intentions. Exploitation and the Probe are no longer base rules (the owner, 9 Dec
   * 2026): Exploitation is an ability, the Probe's reveal the Spirit Trumpet (a legendary relic), the Probe's comparison
   * the Sounding Cane's; the horrors play them back from the Terrors (The Press, They Remember: terrorCombat). An ordinary or elite fight may also have one
   * battlefield condition (the Forbidden Manuscript or the Shifting Shelves), dealt from the encounter's own hash, so no
   * die of the run's is drawn for it; a master's fight has its ordeals instead. run.combat (tests and the playtest bots
   * only): an object naming exactly the rules the fights play instead, {} for the classic rules. */
  const COMBAT_RULES = ['coord', 'support', 'swap', 'forwardDeploy', 'pressure', 'intent'];
  const CONDITIONS = ['manuscript', 'shelves'];
  function conditionOf(kind, seed) {
    if (kind === 'boss') return null;
    const k = Engine.hashOf(seed, 'condition') % 3;
    return k === 0 ? null : CONDITIONS[k - 1];
  }
  /* Combat rules (the objectives, js/combat.js): an ordinary or elite fight may also carry one objective, a second way to
   * win: the Breach (hold their back row through a whole turn of theirs) or the Rout (an army that falls to a third of
   * its movers breaks). None in about two fights of three, else either evenly; never a master's. Dealt like the
   * condition, from the encounter's own hash under a label of its own, so no die of the run's is drawn for it. */
  const OBJECTIVES = ['breach', 'rout'];
  function objectiveOf(kind, seed) {
    if (kind === 'boss') return null;
    const k = Engine.hashOf(seed, 'objective') % 6;
    return k < 4 ? null : OBJECTIVES[k - 4];
  }
  /* Exploitation and the Probe left the base rules (the owner, 9 Dec 2026: "As for whether or not horrors should
   * continue to use them, my vote is no. Though it would be interesting to maybe have them added as a part of the
   * terror system to make the AI harder"). The horrors play them again, as the rules they were (js/combat.js), from
   * the Terrors: The Press (1) gives them Exploitation, They Remember (3) the Probe, once a fight. Set on their side
   * only, so you never hold them by it. A test or bot that names its rules (run.combat) plays exactly those. */
  function terrorCombat(run) {
    const out = {};
    if (!run || run.mode !== 'run' || (run.combat && typeof run.combat === 'object')) return out;
    if (hasTerror(run, 1)) out.exploit = 1;
    if (hasTerror(run, 3)) out.probe = 1;
    return out;
  }
  function combatOf(run, f) {
    const out = {};
    if (run && run.combat && typeof run.combat === 'object') {
      for (const k of Object.keys(run.combat)) if (run.combat[k]) out[k] = typeof run.combat[k] === 'number' ? run.combat[k] : 1;
      return out;
    }
    for (const id of COMBAT_RULES) out[id] = 1;
    if (f && CONDITIONS.indexOf(f.condition) >= 0) out[f.condition] = 1;
    if (f && OBJECTIVES.indexOf(f.objective) >= 0) out[f.objective] = 1;   // Combat rules (the objectives)
    return out;
  }
  function setupFight(run, node) {
    const act = run.act, board = boardOf(act, run), cap = capacity(board);
    let enc, twists = [], wall = false, bossId = null, maxTurns = board.maxTurns, host, wake = null, ordeals = [];
    const k = node.kind === 'boss' ? 'boss' : node.kind === 'elite' ? 'elite' : 'fight';
    const encounterSeed = Engine.hashOf(run.rngState0 ?? run.rngState, 'encounter', act, node.id, k);
    if (node.kind === 'boss') {
      bossId = bossOf(run, act);
      const b = C.BOSSES[bossId];
      const plan = masterPlan(run, act);
      enc = { name: b.name, text: C.bossText(b, plan.ordeals) };
      twists = plan.twists; wall = !!b.wall; maxTurns = plan.maxTurns || maxTurns; wake = plan.wake; ordeals = plan.ordeals;
    } else {
      const pool = (node.kind === 'elite' ? C.ELITES : C.ENCOUNTERS).filter(e => e.act === act);
      const patrol = pool.find(e => e.patrol);
      const ordinary = pool.filter(e => !e.patrol);
      enc = patrol && Engine.hashOf(encounterSeed, 'specialist patrol') % 4 === 0
        ? patrol : ordinary[Math.floor(Engine.makeRng(encounterSeed)() * ordinary.length)];
    }
    // They Remember (Terror 3): Old Habits stands in every elite and master fight, beside a master's own ordeals; a
    // master remembers your last three setups (its harsh form). One the master brings already takes the longer memory.
    if (hasTerror(run, 3) && k === 'elite') ordeals = rememberOrdeal(ordeals, k);
    const soldHour = k === 'boss' && bargainCount(run, 'sellHour') > 0;
    const hostSeed = Engine.hashOf(encounterSeed, 'host');
    if (bossId && act === 6) host = { copy: bossId, kind: k, act, seed: hostSeed };
    else {
      const swell = hasReserve(run, 'swell');
      const army = bossId ? C.BOSSES[bossId].army({}) :
        C.enemyArmy(act, k, enc, Engine.makeRng(hostSeed), cap, swell);
      if (bossId) {
        const keep = C.BOSSES[bossId].keep || [];
        // Ordeal relief weakens escorts while preserving the master's signature and trap counters.
        for (let ease = ordealEase(ordeals); ease > 0; ease--) {
          const from = ['captain', 'colonel', 'major'].find(type => army[type] && !keep.includes(type));
          if (!from) break;
          if (--army[from] === 0) delete army[from];
          const demotions = { captain: 'colonel', colonel: 'major', major: keep.includes('runner') ? 'sapper' : 'runner' };
          let to = demotions[from];
          while (keep.includes(to) && demotions[to]) to = demotions[to];
          army[to] = (army[to] || 0) + 1;
        }
        if (swell) C.swellArmy(army, cap, keep.flatMap(type => Array(army[type] || 0).fill(type)));
      }
      host = { seed: hostSeed, kind: k, act, army };
    }
    const capLine = fieldCap(run, board);
    const previous = defaultFielded(run, capLine);
    const available = run.army.filter(u => !benched(run, u));
    const byPreference = [...unitsOf(run, previous), ...available.filter(u => !previous.includes(u.uid))];
    const front = Math.min(capLine, frontFiles(board).length);
    const jointed = byPreference.filter(u => u.quirks.includes('manyJointed')).slice(0, front);
    const transfers = byPreference.filter(u => u.transferred && !u.quirks.includes('manyJointed'));
    const priorRegulars = unitsOf(run, previous).filter(u => !u.quirks.includes('manyJointed'));
    const regulars = byPreference.filter(u => !u.quirks.includes('manyJointed'));
    const chosen = eligibleLineup(run, jointed.concat(transfers, priorRegulars, regulars).map(u => u.uid), capLine)
      .slice(0, Math.max(previous.length, jointed.length + transfers.length));
    // Preserve the saved field order, including the Kennel's queue.
    const selected = new Set(chosen);
    const lineup = previous.filter(uid => selected.has(uid)).concat(chosen.filter(uid => !previous.includes(uid)));
    run.fight = {
      stage: 'lineup', kind: node.kind, nodeId: node.id, boss: bossId, name: enc.name, text: enc.text,
      grief: !!(bossId && C.BOSSES[bossId].grief),
      board: board.id, maxTurns, twists, wake, wall, ordeals, soldHour, seed: (rand(run) * 4294967295) >>> 0,
      ...(node.kind === 'fight' && node.digsite && effects(run).run.digSite ? { digsite: true } : {}),
      condition: conditionOf(k, encounterSeed),
      // Combat rules (the objectives): the Breach, the Rout or none; the Trespass Warrant (an accession) makes none the Breach.
      objective: objectiveOf(k, encounterSeed) || (k !== 'boss' && run.mode === 'run' && Array.isArray(run.relics) && effects(run).run.trespass ? 'breach' : null),
      host, lineup, game: null, relapsed: run.army.filter(u => relapses(run, u)).map(u => u.type), bench: run.army.filter(u => lineup.indexOf(u.uid) < 0).map(u => u.uid),
      ambushes: 0, sanityLost: 0, silverGained: 0, startNotes: [],
      resources: { silver: { before: run.silver, gained: 0, lost: 0 }, sanity: { before: run.sanity, gained: 0, lost: 0 } },
    };
    run.screen = 'fight';
  }
  const inLineup = run => !!(run && run.mode === 'run' && run.fight && run.fight.stage === 'lineup');
  function syncBench(run) {
    const f = run.fight;
    f.bench = run.army.filter(u => f.lineup.indexOf(u.uid) < 0).map(u => u.uid);
  }
  function setReserveLead(run, uid) {
    if (!inLineup(run) && run.fight?.game?.phase !== 'deploy') return false;
    const unit = run.army.find(u => u.uid === uid);
    if (uid && (!unit || !run.fight.bench.includes(uid) || !INFO[unit.type]?.mover || benched(run, unit))) return false;
    run.reserveLead = uid || null;
    const roster = run.fight.game?.reserveRoster;
    if (roster) roster.sort((a, b) => Number(b.unit === run.reserveLead) - Number(a.unit === run.reserveLead)
      || run.army.findIndex(u => u.uid === a.unit) - run.army.findIndex(u => u.uid === b.unit));
    return true;
  }
  /* Why a bench piece cannot join the lineup now, or null. */
  function benchAddWhy(run, uid) {
    if (!inLineup(run)) return 'The lineup is locked.';
    const f = run.fight;
    const unit = run.army.find(u => u.uid === uid);
    if (!unit || f.lineup.indexOf(uid) >= 0) return 'Not on the bench.';
    if (relapses(run, unit)) return 'Relapsed to the host.';
    if (sitsOut(run, unit)) return run.vault && run.vault.second && (run.vault.fallen || []).indexOf(uid) >= 0 ? 'It fell to the first master.' : 'It sits out this floor (the Tithe).';
    if (f.lineup.length >= fieldCap(run)) return `${f.lineup.length} of ${fieldCap(run)}: take one out first`;
    const w = waveOf(run);
    if (w && !waveOk(unit, w)) {
      const heavy = unitsOf(run, f.lineup).filter(u => !waveOk(u, w)).length;
      if (heavy >= fieldCap(run) - w.places) return `The Lowell Mill Bell: the extra places take ranks 1 to ${w.rank}, never a trap`;
    }
    return null;
  }
  function benchAdd(run, uid) {
    if (benchAddWhy(run, uid)) return false;
    run.fight.lineup.push(uid); syncBench(run);
    return true;
  }
  function benchRemove(run, uid) {
    if (!inLineup(run) || run.fight.lineup.indexOf(uid) < 0) return false;
    const piece = run.army.find(u => u.uid === uid);
    if (piece && requiredToField(piece) && !run.army.some(u => requiredToField(u) && !benched(run, u) && !run.fight.lineup.includes(u.uid))) return false;
    run.fight.lineup = run.fight.lineup.filter(x => x !== uid); syncBench(run);
    return true;
  }
  /* One lineup piece out, one bench piece in, in its place in the lineup. */
  function benchSwap(run, outUid, inUid) {
    if (!inLineup(run)) return false;
    const f = run.fight, i = f.lineup.indexOf(outUid);
    if (i < 0 || f.lineup.indexOf(inUid) >= 0 || !run.army.some(u => u.uid === inUid && !benched(run, u))) return false;
    f.lineup[i] = inUid; syncBench(run);
    return true;
  }
  function switchLineup(run) {
    if (!inLineup(run)) return 'The lineup is locked.';
    const f = run.fight, current = f.lineup;
    const alternate = run.alternateLineup;
    if (!Array.isArray(alternate)) return 'Save an alternate lineup first.';
    const owned = new Set(run.army.map(u => u.uid));
    f.lineup = eligibleLineup(run, alternate.filter(uid => owned.has(uid)), fieldCap(run));
    const why = lockWhy(run);
    if (why) { f.lineup = current; return why; }
    run.alternateLineup = current.slice();
    syncBench(run);
    return null;
  }
  function saveAlternate(run) {
    const why = lockWhy(run);
    if (!why) run.alternateLineup = run.fight.lineup.slice();
    return why;
  }
  /* Why the lineup cannot be locked as it stands, or null. */
  function lockWhy(run) {
    if (!inLineup(run)) return 'The lineup is locked.';
    const units = unitsOf(run, run.fight.lineup);
    const cap = fieldCap(run);
    const jointed = units.filter(u => u.quirks.includes('manyJointed'));
    const total = run.army.filter(u => u.quirks.includes('manyJointed') && !benched(run, u)).length;
    const front = Math.min(cap, frontFiles(encounterBoard(run)).length);
    if (jointed.length !== Math.min(front, total)) return 'Many-jointed pieces must fill the front row before they can wait on the bench.';
    // The Long Arm never fields on the back row: with the Many-jointed, no more than the front row holds.
    if (jointed.length + units.filter(u => u.quirks.includes('longArm') && !u.quirks.includes('manyJointed')).length > front) return `The front row holds ${front}: Many-jointed and Long Arm pieces cannot all stand on it.`;
    if (units.some(u => relapses(run, u))) return 'An admitted horror has relapsed to the host.';
    if (units.some(u => sitsOut(run, u))) return 'A piece who sits out this fight is in the lineup.';
    if (units.length > cap) return `${units.length} of ${cap}: take one out first`;
    const w = waveOf(run);
    if (w && units.filter(u => !waveOk(u, w)).length > cap - w.places) return `The Lowell Mill Bell: the extra places take ranks 1 to ${w.rank}, never a trap`;
    const other = run.army.filter(u => u.transferred && !u.quirks.includes('manyJointed') && !benched(run, u));
    const possible = eligibleLineup(run, jointed.concat(other).map(u => u.uid), cap).length - jointed.length;
    if (units.filter(u => u.transferred && !u.quirks.includes('manyJointed')).length < possible) return 'Field the patients who took Transference.';
    if (!units.some(u => INFO[u.type].mover)) return 'Field at least one piece that moves.';
    return null;
  }
  function armyProgress(run) {
    return {
      starting: run.startingArmySize,
      owned: run.army.length,
      fielded: run.fight?.lineup?.length ?? defaultFielded(run).length,
      capacity: fieldCap(run),
      specialists: run.army.filter(u => u.specialist).length,
      abilities: run.army.reduce((sum, u) => sum + u.quirks.filter(q => !C.QUIRKS[q]?.curse && !C.WATCH_TRAPS.includes(q)).length, 0),
      relics: run.relics.length,
      promotions: run.stats?.promotions,
    };
  }
  /* The fight's game for a lineup and the host it meets, with no piece on it yet. */
  function fightGame(run, units, enemyArmy) {
    units = units.slice().sort((a, b) => Number(b.quirks.includes('manyJointed')) - Number(a.quirks.includes('manyJointed')));
    const fielded = units.map(u => u.uid);
    const f = run.fight, fx = effects(run);
    // Run-level rules that change a fight set an engine mod, so both views and the rules text see them (3.8):
    // the Order's raises (sanity paid by the run) and the Asylum's Case files (a fightStart rule in js/rules.js).
    const pmods = Object.assign({}, fx.mods);
    // The action economy (docs/ACTION_ECONOMY.md): each flag the descent plays is a public mod of the player's side,
    // but an expedition's own rule (a faction flag naming its party) only in a descent of that expedition, as its
    // doctrine is: with every flag a base rule, the Burglars' Clean Getaway or the Asylum's Clinical Insight would
    // otherwise play for every army. An ability's flag (and the Spare Spool's) stays on: holding it is the gate.
    for (const id of flagsOfRun(run)) if (factionFlagOpen(run, id)) pmods[Engine.flagKey(id)] = 1;
    // The Unblinking keeps its Recon in the bank: the J key is the player's while one is fielded (js/occult.js).
    if (units.some(u => u.quirks.includes('unblinking'))) pmods.keptLooks = 1;
    // The Regulars’ Manual: the pool exists only when the locked lineup is 10 or fewer besides the Lullaby.
    const pa = Engine.copies(pmods, 'professionalArmy');
    delete pmods.professionalArmy;
    if (pa && units.length <= 10) pmods.armyWithdraw = 3 * pa;
    const raises = ownRaises(run, fx);
    // The Debt of Blood (a pact): one raising more a copy, after the expedition's own (raiseCost: its own price).
    const debt = run.mode === 'run' ? pactCount(run, 'debtOfBlood') : 0;
    if (raises + debt) pmods.raise = raises + debt;
    if (fx.run.caseFiles) {
      pmods.caseFiles = Math.min(3, run.mastersSlain || 0);
      if (run.extraCaseFiles) pmods.extraCaseFiles = run.extraCaseFiles;
      if (pmods.extraCaseFiles) pmods.caseFiles = Math.max(1, pmods.caseFiles);
      if (pmods.extraCaseFiles && !(run.mastersSlain > 0)) pmods.extraCaseFiles--;
      // Dr. Fenwick's Casebook (the Asylum's page): one more case file a copy, as each fight begins.
      const casebook = loreCount(run, 'fenwickCasebook');
      if (casebook) pmods.extraCaseFiles = Math.min(Engine.MANY, (pmods.extraCaseFiles || 0) + casebook);
    }
    if (run.startId === 'asylum' && mindOf(run) === 'lucid') pmods.composure = true;
    if (pmods.memory) {
      // The Grand Army's memory: the tenth time its veterans destroy a kind (Engine.MEMORY_AT; the second, before 8 Dec 2026).
      const known = Object.keys(run.remembered || {}).filter(t => run.remembered[t] >= Engine.MEMORY_AT);
      if (known.length) pmods.knownRanks = known;
      // The count so far, so a mark made in the fight says how near its kind is ("4 of 10").
      if (run.remembered && Object.keys(run.remembered).length) pmods.memoryCounts = Object.assign({}, run.remembered);
    }
    if (run.startId === 'burglars') pmods.buyoff = (run.silver || 0) >= buyoffTwice(run) ? 2 : (run.silver || 0) >= buyoff(run) ? 1 : 0;
    if (pmods.pack) {
      const dogs = (run.army || []).filter(u => pmods.pack.indexOf(u.type) >= 0).length;
      pmods.stackMax = dogs >= 16 ? 5 : dogs >= 12 ? 3 : 0;
    }
    // Nerve (docs/VARIETY.md item 3): Steel once a fight (the run pays its sanity: steelWhy, useAction), never with
    // the Bull's-eye Lantern, which already draws back every losing attack for less; and under a quarter of the
    // limit, one of your pieces starts the fight shown (the shaken rule).
    // Steel is the Grand Army's signature now (docs/EXPEDITIONS.md), never with the Bull's-eye Lantern.
    if (pmods.lanternBack || run.mode !== 'run') delete pmods.steel;
    // States of mind (docs/SANITY.md 4), decided as the fight is set up: Broken (zero) shows C.SANITY.brokenShown of your
    // pieces at the start (the fear rule) instead of Shaken's one. The stare is the run's: the Eyes and a shown Cyclops
    // cost sanity only in a descent.
    if (run.mode === 'run') {
      if (mindOf(run) === 'broken') pmods.broken = C.SANITY.brokenShown;
      else if (shaken(run)) pmods.shaken = true;
      pmods.stare = 1;
      if (loreCount(run, 'secondCatalogue')) pmods.secondCatalogue = loreCount(run, 'secondCatalogue');
      if (loreCount(run, 'geometryTeeth')) pmods.geometryTeeth = loreCount(run, 'geometryTeeth');
      if (f.soldHour) pmods.soldHour = true;
      if (f.kind === 'boss' && bargainCount(run, 'sellFace')) pmods.sellFace = bargainCount(run, 'sellFace');
      if (f.kind === 'boss' && bargainCount(run, 'nameFaces')) pmods.nameFaces = bargainCount(run, 'nameFaces');
      // The Unfinished Breviary (batch G): each prayer kept is one more reading, which leaves the rite in the book.
      // The Borrowed Hourglass (a pact): one reading more a copy.
      if (run.ritebook && run.ritebook.length) { pmods.rite = (run.startId === 'order' ? 2 : 1) + Engine.copies(pmods, 'extraRite') + (run.prayers || 0) + pactCount(run, 'borrowedHourglass'); f.prayers = run.prayers || 0; }
      // The Hollow Throne (a pact; js/minds.js): mutated officers a rank higher a copy.
      if (pactCount(run, 'hollowThrone')) pmods.hollowThrone = pactCount(run, 'hollowThrone');
      // The accessions (js/accessions.js): the Marshal Below (a pact) and the Book of Exchanges (lore), a copy each.
      if (pactCount(run, 'marshalBelow')) pmods.marshalBelow = pactCount(run, 'marshalBelow');
      if (loreCount(run, 'bookExchanges')) pmods.bookExchanges = loreCount(run, 'bookExchanges');
    }
    // The Twice-Told Tale (an accession): the signature it tells again is the expedition's.
    if (pmods.twiceTold) { const sig = startOf(run).signature; if (sig) pmods.twiceSig = sig.id; else delete pmods.twiceTold; }
    const { initial, waiting } = deploymentUnits(run, units);
    if (waiting.length) pmods.kennel = waiting.map(u => ({ type: u.type, unit: u.uid, quirks: u.quirks.slice(), admitted: u.admitted, ...(u.kills ? { career: u.kills } : {}) }));
    units = initial;
    // Lock composition bonuses to pieces that actually start on the board. The relic stack
    // already includes the Twin Glass, and the existing action and placement rules enforce their own limits.
    if (run.army.some(u => u.quirks.includes('standardBearer'))) pmods.hasStandardBearer = true;
    // The Grand Army's Regimental Colours (js/expansions.js): the defence rule looks for a bearer only when one is held.
    if (run.army.some(u => u.quirks.includes('regimentalColours'))) pmods.hasColours = true;
    if (run.army.some(u => u.quirks.includes('wakeStep') || u.quirks.includes('livingMine'))) pmods.specialistStep = true;
    if (pmods.steam && run.army.some(u => u.quirks.includes('flywheel'))) pmods.hasFlywheel = true;
    if (pmods.peoplesArmy) {
      const infantry = units.filter(u => INFO[u.type].mover && Engine.ranksNamed(pmods, INFO[u.type].rank, 1, 2, 'peoplesArmy')).length;
      pmods.peoplesSteps = Math.min(Engine.MANY, pmods.peoplesArmy * Math.floor(infantry / 3));
    }
    if (pmods.officersCommission) {
      const officers = units.filter(u => INFO[u.type].mover && Engine.ranksNamed(pmods, INFO[u.type].rank, 6, 6, 'officersCommission')).length;
      pmods.commissionOrders = Math.min(Engine.MANY, pmods.officersCommission * officers);
      pmods.forward = Math.min(Engine.MANY, Engine.copies(pmods, 'forward') + pmods.commissionOrders);
    }
    if (pmods.blackCompany) {
      const assassins = units.filter(u => u.type === 'assassin').length;
      pmods.companyMasks = Math.min(Engine.MANY, pmods.blackCompany * assassins);
      pmods.masks = Math.min(Engine.MANY, Engine.copies(pmods, 'masks') + pmods.companyMasks);
    }
    if (pmods.engineersUnion) {
      const sappers = units.filter(u => u.type === 'sapper').length;
      pmods.unionFortify = Math.min(Engine.MANY, pmods.engineersUnion * sappers);
      pmods.fortify = Math.min(Engine.MANY, Engine.copies(pmods, 'fortify') + pmods.unionFortify);
    }
    if (pmods.ironFoundry) {
      const traps = units.filter(u => u.type === 'mine').length;
      const base = Math.min(traps, Engine.copies(pmods, 'forwardTraps'));
      // One forward for every two traps a copy (the relic audit, docs/RELIC_AUDIT.md).
      pmods.foundryTraps = Math.min(traps - base, pmods.ironFoundry * Math.floor(traps / 2));
      pmods.forwardTraps = base + pmods.foundryTraps;
    }
    // The Masonry Lens (roguelike pass 6): switched on by default, off against a master that feels grief (the Mourner and
    // the Mare learn a piece from each sight's sanity); the placement step's switch (E) changes it.
    // The Hand Mirror held twice turns them as well (docs/STACKING.md 7.7).
    if (Engine.turnsEyes(pmods)) pmods.eyesTurned = !f.grief;
    const board = Object.assign({ id: f.board }, Engine.BOARDS[f.board]);
    if (pmods.train && board.cols === 7) pmods.trainBends = true;
    const enemy = Object.assign({}, enemyArmy), emods = f.boss ? C.bossDoctrine(f.boss, run.startId) : {};
    // The Vigil's Frost (a rite): its gate is held on the horrors' side, and holds only once the rite is read. The
    // Unpicker's Needle and the Mare's Bridle (accessions, js/accessions.js) gate the horrors' moves the same way.
    if ((run.ritebook || []).includes('vigilsFrost')) emods.frostGate = 1;
    if (pmods.unpickersNeedle) emods.needleGate = pmods.unpickersNeedle;
    if (pmods.maresBridle) emods.bridleGate = 1;
    const cap = capacity(board), waitingEnemy = [];
    const sendBack = type => {
      if (--enemy[type] === 0) delete enemy[type];
      waitingEnemy.push({ type });
    };
    for (const type of (f.relapsed || []).slice().reverse()) {
      if (Engine.armySize(enemy) <= cap) break;
      sendBack(type);
    }
    waitingEnemy.reverse();
    if (f.host.copy && board.cols === 7) {
      const order = ['runner', 'martyr', 'seer', 'major', 'colonel', 'captain', 'warlord', 'mine', 'sapper', 'assassin'];
      // Keep each role represented, plus the mirror's two traps and the captain
      // that wakes the Mare. The reserve enters in the same deterministic order.
      while (Engine.armySize(enemy) > cap) {
        const type = order.find(t => (enemy[t] || 0) > (t === 'mine' ? 2 : 1));
        sendBack(type);
      }
    }
    if (waitingEnemy.length) emods.kennel = waitingEnemy;
    // The Unquiet Host (Terror 4, js/terrors.js): how many fallen horrors rise again this fight.
    if (run.mode === 'run' && hasTerror(run, 4)) emods.terror_unquiet = C.TERROR.unquiet[Math.max(0, Math.min(C.TERROR.unquiet.length, run.act) - 1)];
    // The Press and They Remember (Terrors 1 and 3): Exploitation and the Probe, the horrors' alone (terrorCombat).
    Object.assign(emods, terrorCombat(run));
    const g = Engine.createGame(Object.assign({}, board, {
      armies: { player: composition(units), enemy }, maxTurns: f.maxTurns,
      mods: { player: pmods, enemy: emods }, twists: f.twists, wake: f.wake || null, seed: f.seed,
      // The master's ordeals (docs/ORDEALS.md): the game runs them whether or not the screen may show them yet.
      ordeals: (f.ordeals || []).filter(o => o && C.ORDEALS[o.id]).map(o => ({ id: o.id, params: o.params || null, side: o.side || 'player' })),
      // Old Habits' remembered squares: in the game, in no view (the horrors are never given your old layout).
      oldSetup: f.kind === 'boss' || f.kind === 'elite' ? oldSetupFor(run, f.ordeals, board) : [],
      tide: f.kind === 'boss' ? 0 : board.tide, tideDelay: pactCount(run, 'borrowedHours'),   // ordinary deep-floor fights only
      sanity: run.mode === 'run' ? { n: run.sanity, max: run.maxSanity } : null,
      silver: run.silver || 0,
      // The combat rules (docs/COMBAT.md, js/combat.js): every fight's, with its battlefield condition if it has one.
      combat: combatOf(run, f),
    }));
    if (f.digsite) f.siteShelves = digSiteShelves(g, f.seed);
    // Turncoats (docs/ORDEALS.md 3.20): which of yours the host holds (lockLineup names their pieces); in no view.
    if ((f.ordeals || []).some(o => o && o.id === 'turncoats')) {
      g.turned = { list: turncoatsNow(run, fielded, f.ordeals).map(u => ({ uid: u.uid, type: u.type })), ids: {} };
    }
    // The roster's soldiers out of the fight: for a reserve relic, and for the Summoning (a rite held, js/rites.js).
    if (pmods.reserveBattalion || pmods.secondLine || pmods.emergencyCommission || pmods.finalMuster || (run.ritebook || []).includes('summoning')) {
      const unavailable = new Set(fielded.concat((g.turned?.list || []).map(u => u.uid)));
      g.reserveRoster = run.army.filter(u => !unavailable.has(u.uid) && INFO[u.type].mover && !benched(run, u))
        .sort((a, b) => Number(b.uid === run.reserveLead) - Number(a.uid === run.reserveLead))
        .map(u => ({ unit: u.uid, type: u.type, quirks: u.quirks.slice(), admitted: u.admitted }));
    }
    return g;
  }
  /* The lineup step's picture of the fight: the board, both sides' rules, and the army this lineup would meet, with
   * no piece placed. It draws nothing from the run, so looking changes nothing. */
  function previewGame(run) {
    if (!inLineup(run)) return null;
    return fightGame(run, unitsOf(run, run.fight.lineup), hostFor(run, run.fight.lineup, true));
  }
  const canEditLineup = run => !!(run?.fight?.setupRecord && run.fight.game?.phase === 'deploy' && !inLineup(run));
  function editLineup(run) {
    if (!canEditLineup(run)) return false;
    run.fight.stage = 'lineup';
    return true;
  }
  /* The Excavation (a variant, docs/ACCESSIONS.md 4): until the fight begins, its ground is chosen from the floor's
   * layouts (all share a size). It changes in the lineup: on the arranged board the lineup is reopened (editLineup) and
   * locked again, so the horrors are placed afresh on the new ground and never see the choice made. */
  function groundChoices(run) {
    const f = run && run.fight;
    if (!f || !(inLineup(run) || canEditLineup(run)) || !effects(run).mods.groundPick) return [];
    const A = C.ACTS[(run.act || 1) - 1];
    return ((A && (A.boards || [A.board])) || []).filter(id => Engine.BOARDS[id]);
  }
  function chooseGround(run, id) {
    const ids = groundChoices(run);
    if (ids.length < 2 || !inLineup(run)) return false;
    const next = id != null ? id : ids[(ids.indexOf(run.fight.board) + 1) % ids.length];
    if (ids.indexOf(next) < 0) return false;
    run.fight.board = next;
    run.fight.game = null;   // an arrangement made on the old ground is set aside
    return true;
  }
  // The Colour Party's order of the day: one of the five, on the fight's own seed (the map's dice never move).
  const dealtOrder = f => Engine.ORDERS[Math.floor(Engine.makeRng(Engine.hashOf(f.seed || 1, 'order'))() * Engine.ORDERS.length)];
  function lockLineup(run, deferSetupMemory = false) {
    if (lockWhy(run)) return false;
    const f = run.fight;
    f.lineup = f.lineup.filter(uid => run.army.some(u => u.uid === uid));
    // Keep the arranged board and all its choices if the lineup editor changed nothing.
    if (f.game && run.lineup?.length === f.lineup.length && f.lineup.every((uid, i) => uid === run.lineup[i])) {
      delete f.stage;
      syncBench(run);
      return true;
    }
    const units = unitsOf(run, f.lineup);
    const g = fightGame(run, units, hostFor(run, f.lineup));
    // The horrors are placed first, on a board that holds none of your pieces, so they can never read your layout.
    // The Pilot’s Sounding Lead counts traps by row, so the horrors spread theirs; the Masonry Lens may turn the Eyes on them, so
    // none of their officers starts beside one (docs/ROGUELIKE.md 7). Both read only your rules, which are public.
    const pm = g.mods.player;
    // The setups draw on the fight's own seed (docs/AI.md 3.2), never the run's stream: a fight saved before it had one
    // takes one now, once.
    if (!(f.seed > 0)) f.seed = ((rand(run) * 4294967295) >>> 0) || 1;
    // The horrors' skill (docs/AI.md 2.2), kept on the fight so that a save keeps it.
    f.skill = aiSkill(run, f);
    // Their temperament (docs/AI.md 3.9): drawn once a fight on its own seed, a master's its own.
    const tp = aiTemper(run, f);
    // The Speaker’s Gavel (batch H): its three motions, on the fight's seed; the first stands until you choose.
    if (pm.parliamentFools) (g.memo.player ||= {}).parliament = { offers: parliamentOffers(run, units, f.seed) };
    // The Pawnbroker’s Ticket (batch H2): the reserve it may take, the roster's movers not fielded (yours alone).
    if (pm.cursedExchange) {
      const fielded = new Set(f.lineup);
      (g.memo.player ||= {}).exchange = { roster: run.army.filter(u => !fielded.has(u.uid) && INFO[u.type].mover).map(u => ({ unit: u.uid, type: u.type })), given: [] };
    }
    const setupRng = Engine.makeRng(Engine.hashOf(f.seed, 'setup'));
    // The Volume library (docs/AI.md 3.5): a named layout, its weights by the floor and skill, the horrors' memory of
    // their last fights (run.aiMemo) and your public army; the plan (their roles) is kept on the game (g.aiPlan), never
    // in a view. The bot's --horrors legacy keeps the old layout.
    const view = Engine.viewFor(g, 'enemy');
    const setup = AI.chooseHorrorSetup(view, 'enemy', setupRng, { wall: f.wall, spreadTraps: !!pm.survey, avoid: Engine.turnsEyes(pm) ? AI.eyeAvoid(view, 'enemy') : null,
      classic: !!run.aiLegacy, layouts: C.HORROR_LAYOUTS, floor: run.act || 1, skill: f.skill, memo: setupMemo(run), opp: view.armies.player, oppMods: view.mods.player,
      temper: tp ? tp.temper : null });
    Engine.placeArmy(g, 'enemy', setup.layout);
    forbiddenIndex(run, g, f);
    markTurncoats(run, g);
    g.aiPlan = AI.planOf(Engine.viewFor(g, 'enemy'), 'enemy', setup);
    if (!g.aiPlan) delete g.aiPlan;
    else if (tp) { g.aiPlan.temper = tp.temper; if (tp.mirror) g.aiPlan.mirror = true; }
    f.setupRecord = {
      temper: g.aiPlan?.temper,
      volume: setup.plan ? { floor: run.act || 1, board: f.board, tpl: setup.tpl, r: setup.plan.vol.r, c: setup.plan.vol.c } : null,
    };
    if (!deferSetupMemory) commitSetupMemory(run);
    const placed = deploymentUnits(run, units).initial;
    Engine.placeArmy(g, 'player', withUnits(playerSetup(run, g, Engine.makeRng(Engine.hashOf(f.seed, 'deploy'))), placed, g));
    // The Grand Army's order of the day: the last one given, until it is changed at placement (O).
    // The Colour Party (a variant): dealt on the fight's own seed, never chosen.
    if (g.mods.player.orders && g.mods.player.ordersDealt) g.orders = Object.assign({}, g.orders, { player: dealtOrder(f) });
    else if (g.mods.player.orders) Engine.deployAction(g, 'player', 'orders', Engine.ORDERS.indexOf(run.lastOrder) >= 0 ? run.lastOrder : 'hold');
    if (f.game) carryDeployment(f.game, g);
    f.game = g;
    delete f.stage;
    // The sanity pass (docs/SANITY.md 5): the field the rout is counted on (the lineup: the Kennel's reserve included,
    // the Volume not), the falls so far, the ids lying fallen now (a raised piece leaves the list, and pays again if it
    // falls again), and the mind the fight was set up in.
    if (run.mode === 'run') Object.assign(f, { field: f.lineup.length, falls: 0, down: [], tollPaid: 0, fallOrder: [], stared: 0, wakePaid: 0, mind: mindOf(run) });
    run.lineup = f.lineup.slice();
    syncBench(run);
    return true;
  }

  /* The Library’s Shelf-List (the revised catalog, batch D): before you arrange, three of the horrors' movers a copy are shown,
   * drawn on the fight's own seed (a lineup locked again shows the same). Their sightings are paid as the fight begins
   * (beginFight); the horrors' own reading of three of yours is the rule's, at the deploy event (js/catalog-relics.js). */
  function forbiddenIndex(run, g, f) {
    const k = run.mode === 'run' ? effects(run).mods.forbiddenIndex || 0 : 0;
    delete f.indexShown;
    if (!k) return;
    const rng = Engine.makeRng(Engine.hashOf(f.seed, 'forbiddenIndex'));
    const pool = g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed && INFO[p.type] && INFO[p.type].mover).sort((a, b) => (a.id < b.id ? -1 : 1));
    const ids = [];
    while (ids.length < 3 * k && pool.length) {
      const p = pool.splice(Math.floor(rng() * pool.length), 1)[0];
      Object.assign(p, { revealed: true, everRevealed: true, seen: 'rule' });
      ids.push(p.id);
    }
    if (ids.length) f.indexShown = ids;
  }
  function carryDeployment(previous, game) {
    game.lakeGrid = previous.lakeGrid.slice();
    if (previous.memo.player.lay) game.memo.player.lay = { ...previous.memo.player.lay };
    if (Engine.turnsEyes(game.mods.player)) Engine.deployAction(game, 'player', 'eyes', !!previous.mods.player.eyesTurned);
    // The Runner’s Field Notes marks a square in the hidden front row. Reapply each surviving choice to that square.
    for (const id of Engine.scoutPicks(previous, 'player')) {
      const old = Engine.byId(previous, id);
      const piece = old && Engine.pieceAt(game, old.r, old.c);
      if (piece) Engine.deployAction(game, 'player', 'scout', piece.id);
    }
  }

  // An editable arrangement is a preview of this fight. Count only the setup that goes into play.
  function commitSetupMemory(run) {
    const f = run.fight, record = f.setupRecord;
    if (!record) return;
    if (record.temper) rememberTemper(run, record.temper);
    if (record.volume) remember(run, record.volume);
    delete f.setupRecord;
  }

  /* Turncoats: each turned piece of yours is one of the horrors' pieces of its kind, the last by id not yet named (they
   * are alike in every way the fight can see); in the harsh form it keeps its abilities. */
  function markTurncoats(run, g) {
    if (!g.turned || !Array.isArray(g.turned.list)) return;
    const O = (run.fight.ordeals || []).find(o => o && o.id === 'turncoats'), keep = !!(O && O.params && O.params.abilities);
    for (const x of g.turned.list) {
      const p = g.pieces.filter(q => q.owner === 'enemy' && q.type === x.type && !g.turned.ids[q.id]).pop();
      if (!p) continue;
      g.turned.ids[p.id] = x.uid;
      const u = keep && run.army.find(v => v.uid === x.uid);
      if (u) p.quirks = (u.quirks || []).slice();
    }
  }
  /* Your default lineup and Shuffle (docs/AI.md 10, decision 4): drawn from the same library as the horrors', so a
   * player who never rearranges is not an easy mark, except in the very first fight of your first descent, which keeps
   * the classic layout (the Volume on the back row, traps beside it). */
  function playerSetup(run, g, rng) {
    // The bot's --horrors legacy keeps the classic layout on both sides, so an A/B measures the build before the library.
    const classic = !!run.aiLegacy || (run.mode === 'run' && !!run.firstDescent && !(run.stats && run.stats.fights));
    return avoidHabits(g, AI.chooseHorrorSetup(g, 'player', rng, { classic, layouts: C.HORROR_LAYOUTS, floor: run.act || 1, skill: 1 }).layout);
  }
  /* Under Old Habits the auto-placed setup avoids the remembered squares (docs/ORDEALS.md 3.5): a piece on a square where
   * its rank stood last fight trades squares with one for which neither square is remembered, where one is found. */
  function avoidHabits(g, layout) {
    const old = (g && g.oldSetup) || [];
    if (!old.length || !Array.isArray(layout)) return layout;
    const hit = (t, r, c) => old.some(e => e.r === r && e.c === c && e.k === habitKey(t));
    for (const a of layout) {
      if (!hit(a.type, a.r, a.c)) continue;
      const b = layout.find(x => x !== a && !hit(a.type, x.r, x.c) && !hit(x.type, a.r, a.c));
      if (b) { const t = a.type; a.type = b.type; b.type = t; }
    }
    return layout;
  }
  /* The horrors' memory within a descent (docs/AI.md 3.5): their last four Volumes (layout and square) and the last six
   * squares where your Volume was seen by them. Saved on the run; sanitize drops a malformed one. */
  const MEMO_VOLS = 4, MEMO_LULL = 6;
  function memoOf(run) {
    if (!run.aiMemo || run.aiMemo.v !== 1) run.aiMemo = { v: 1, vols: [], lull: [] };
    return run.aiMemo;
  }
  function rememberTemper(run, t) {
    if (run.mode !== 'run') return;
    const m = memoOf(run);
    m.tempers = (Array.isArray(m.tempers) ? m.tempers : []).concat([t]).slice(-2);
  }
  /* The horrors' temperament this fight (docs/AI.md 3.9): { temper, mirror }. A master keeps its own (C.BOSSES[id].temper;
   * the Sleeper and the Mare mirror your expedition's doctrine, which is public); an ordinary fight or an elite draws one
   * on the fight's own seed by the floor's weights (C.TEMPERS), those the skill allows, the last two of the descent less
   * often and, against an expedition whose moves tell nothing (the Asylum), a searching one more often. Kept on the fight
   * once drawn, so Fight rules in the lineup and the fight itself say the same. None for the bot's --horrors legacy. */
  function aiTemper(run, f) {
    f = f || run.fight;
    if (!f || run.aiLegacy) return null;
    // Once their army is placed the temperament is the one their plan plays (g.aiPlan.temper, which scoreMoves reads),
    // or none: a fight placed by an older build, or ended (Fight rules over the end card), is never drawn again.
    if (f.game && Array.isArray(f.game.pieces)) {
      const pl = f.game.aiPlan;
      return pl && typeof pl.temper === 'string' && C.TEMPERS[pl.temper] ? { temper: pl.temper, mirror: !!pl.mirror } : null;
    }
    if (run.aiTemperForce && C.TEMPERS[run.aiTemperForce]) return { temper: run.aiTemperForce, mirror: false };
    if (typeof f.temper === 'string' && C.TEMPERS[f.temper]) return { temper: f.temper, mirror: !!f.mirror };
    const B = f.kind === 'boss' && f.boss ? C.BOSSES[f.boss] : null;
    let temper = null, mirror = false;
    if (B && B.temper === 'mirror') { temper = C.TEMPER_MIRROR[run.startId] || 'patient'; mirror = true; }
    else if (B && C.TEMPERS[B.temper]) temper = B.temper;
    else {
      const skill = aiSkill(run, f), act = run.mode === 'run' ? Math.max(1, Math.min(6, run.act || 1)) : 3;
      const last = (run.aiMemo && Array.isArray(run.aiMemo.tempers)) ? run.aiMemo.tempers : [];
      const unread = run.mode === 'run' && !!effects(run).mods.unreadable;
      const ids = Object.keys(C.TEMPERS).filter(t => skill >= (C.TEMPERS[t].minSkill || 0));
      const ws = ids.map(t => C.TEMPERS[t].w[act - 1] * (last.indexOf(t) >= 0 ? C.TEMPER_MEMO : 1) * (unread && t === 'searching' ? AI.ANSWERS.unreadable.searching : 1));
      const rng = Engine.makeRng(Engine.hashOf(f.seed > 0 ? f.seed : 1, 'temper'));
      let total = 0;
      for (const w of ws) total += w;
      let roll = rng() * total;
      temper = ids[ids.length - 1];
      for (let i = 0; i < ids.length; i++) { roll -= ws[i]; if (roll <= 0 && ws[i] > 0) { temper = ids[i]; break; } }
    }
    if (!(f.seed > 0) && !B) return { temper, mirror };   // not kept until the fight has its seed
    f.temper = temper;
    if (mirror) f.mirror = true;
    return { temper, mirror };
  }
  function remember(run, vol) {
    if (run.mode !== 'run') return;
    const m = memoOf(run);
    m.vols.push(vol);
    if (m.vols.length > MEMO_VOLS) m.vols.splice(0, m.vols.length - MEMO_VOLS);
  }
  /* Where your Volume stood, if the horrors' own view showed it by the fight's end (a fight, a rule, the tide, or it was
   * taken): read from their view alone. */
  function rememberLull(run, g, board) {
    if (run.mode !== 'run' || !g) return;
    const v = Engine.viewFor(g, 'enemy');
    const b = v.pieces.find(p => p.owner === 'player' && p.type === 'banner' && (p.revealed || !p.alive));
    if (!b) return;
    const m = memoOf(run);
    m.lull.push({ board, r: b.r, c: b.c });
    if (m.lull.length > MEMO_LULL) m.lull.splice(0, m.lull.length - MEMO_LULL);
  }

  function withUnits(layout, units, g) {
    const front = Engine.frontRow(g, 'player');
    const left = units.slice();
    const placed = layout.map(it => {
      if (it.type === 'banner') return Object.assign({}, it, { unit: 'tome', quirks: [] });
      const i = left.findIndex(u => u.type === it.type);
      const u = left.splice(i, 1)[0];
      return Object.assign({}, it, { unit: u.uid, quirks: u.quirks.slice(), admitted: u.admitted });
    });
    // Many-jointed must field on the front row; the Long Arm never on the back row (with two rows set up, the front).
    const frontOnly = x => x.quirks.includes('manyJointed') || x.quirks.includes('longArm');
    for (const p of placed.filter(x => front != null && x.r !== front && frontOnly(x))) {
      const swap = placed.find(x => x.r === front && !frontOnly(x));
      if (!swap) {
        const c = Array.from({ length: g.cols }, (_, col) => col).find(col => Engine.inZone(g, 'player', front, col) && !placed.some(x => x.r === front && x.c === col));
        if (c != null) { p.r = front; p.c = c; }
      } else {
        [p.r, swap.r] = [swap.r, p.r];
        [p.c, swap.c] = [swap.c, p.c];
      }
    }
    return placed;
  }

  function reshuffle(run) {
    const g = run.fight.game;
    if (g.phase !== 'deploy') return;
    const pieces = g.pieces.filter(p => p.owner === 'player');
    const units = pieces.filter(p => p.type !== 'banner').map(p => run.army.find(u => u.uid === p.unit)).filter(Boolean);
    const masks = pieces.filter(p => p.mask).map(p => ({ unit: p.unit, mask: p.mask }));
    // Each shuffle its own draw from the fight's seed (docs/AI.md 3.2).
    const f = run.fight;
    f.shuffles = (f.shuffles || 0) + 1;
    const rng = f.seed > 0 ? Engine.makeRng(Engine.hashOf(f.seed, 'shuffle', f.shuffles)) : rngOf(run);
    Engine.placeArmy(g, 'player', withUnits(playerSetup(run, g, rng), units, g));
    for (const m of masks) { const p = g.pieces.find(x => x.owner === 'player' && x.unit === m.unit); if (p) p.mask = m.mask; }
  }

  function beginFight(run) {
    if (inLineup(run) && !lockLineup(run)) return null;   // a lineup still open is locked as it stands
    const f = run.fight, g = f.game;
    commitSetupMemory(run);
    if (mindOf(run) === 'steady') deed(run, 'steadyStart');
    // The Plumb-Line (an accession): Steady as the fight begins, the first falls of yours (a copy each) cost no sanity.
    if (run.mode === 'run' && mindOf(run) === 'steady' && effects(run).run.plumbLine) f.plumb = Math.min(Engine.MANY, effects(run).run.plumbLine);
    // A sealed ordeal (a Terrors hook) opens as the battle begins, after the lineup is locked.
    for (const o of f.ordeals || []) if (o && o.sealed) o.sealed = false;
    // Everything found out as the fight begins reports into one event: Marked, the Leaf and the Asylum's Case
    // files fire on fightStart (js/rules.js); depth 5's masters and the Eyes look right after.
    const sev = { fired: [], reveals: [], notes: [] };
    nextEvent(run);
    // The Library’s Shelf-List’s horrors, shown before you arranged: paid for as the fight begins.
    if (f.indexShown) { sev.reveals.push(...f.indexShown); sev.fired.push({ rule: 'forbiddenIndex', side: 'player', ids: f.indexShown.slice(), data: { kind: 'indexShown', n: f.indexShown.length }, seen: 'all' }); delete f.indexShown; }
    if (g.orders && g.orders.player) run.lastOrder = g.orders.player;
    // The Dig's buried finds: hidden in the walls as the fight begins (the walls laid at placement included).
    // The Archaeologist’s Monograph (the revised catalog, batch I2): the finds once more a copy (twice them with one).
    // A dig site buries DIG_SITE.finds in place of the doctrine's own.
    // An event's finds (the Old Trench, run.extraFinds) join the next fight's, and are spent by it.
    if (effects(run).run.buried && run.mode === 'run') {
      // The Site Notebook (the Dig's page): one more find a copy.
      const base = (f.digsite ? DIG_SITE.finds : effects(run).run.buried) + (run.extraFinds || 0) + loreCount(run, 'siteNotebook');
      f.buried = buryFinds(run, g, Math.min(Engine.MANY, base * (1 + (effects(run).run.archaeologistsFolly || 0))));
      if (run.extraFinds) delete run.extraFinds;
    }
    if (effects(run).mods.layLine) {
      g.memo.player = g.memo.player || {};
      g.memo.player.trapBag = run.trapParts || 0;
    }
    // The horrors' earned actions (the flag horrorGrants, js/expansions.js): an elite's or master's strongest horrors.
    if (run.flags && run.flags.horrorGrants && Engine.horrorGrants) Engine.horrorGrants(g, f.kind);
    // The Press (Terror 1, js/terrors.js): their strongest fights with Relentless, an elite's or master's two strongest.
    if (run.mode === 'run' && hasTerror(run, 1) && Engine.terrorPress) Engine.terrorPress(g, f.kind);
    // The Borrowed Regiment (a pact) and the Dark Assembly (a relic, under half your sanity as the fight begins): the
    // Changed for this fight only, on your rows where there is room (never past the Barracks Door).
    if (run.mode === 'run') hostOfTheFight(run, g, sev);
    if (run.mode === 'run') watchCache(run, g, sev);
    lendAbilities(run, g, sev);
    // A piece's kills before this fight (its unit's), so a veteran is known in the fight (Engine.veteran: the Grand
    // Army's memory and morale). Private to its side, as kills are.
    for (const p of g.pieces) {
      const u = p.owner === 'player' && p.unit && p.unit !== 'tome' ? run.army.find(x => x.uid === p.unit) : null;
      if (u && u.kills) p.career = u.kills;
    }
    veilSteps(run, g, sev);
    f.startNotes = Engine.startBattle(g, sev);
    if (run.mode === 'run') mindsAtStart(run, g, sev);
    if (run.startId === 'asylum') run.extraCaseFiles = 0;
    if (f.ritesAtDeploy) g.uses.player.rite = Math.max(0, (g.uses.player.rite || 0) - f.ritesAtDeploy);
    // Old Habits' record: where each of your pieces stood as this fight left deployment (read by the next master's).
    recordSetup(run, g);
    const res = Engine.withEvent(g, sev, () => {
      if (hasReserve(run, 'knownFaces') && (f.kind === 'boss' || f.kind === 'elite')) {
        const eligible = p => p.type !== 'banner' && !p.mask;
        for (let i = 0; i < 2; i++) { const id = Engine.callOne(g, 'player', 'start', eligible); if (id) f.startNotes.push({ kind: 'known', id }); }
        Engine.checkMaskContradictions(g, f.startNotes);
      }
      const shortOf = rule => sev.fired.filter(e => e.rule === rule).reduce((n, e) => n + ((e.data && e.data.short) || 0), 0);
      const lidless = g.pieces.filter(p => p.alive && p.owner === 'player' && Engine.abilityHeld(g, p, 'lidless')).length * C.MUTATION.lidless;
      const faces = shortOf('sellFace') * -C.BARGAINS.sellFace.price + shortOf('nameFaces') * C.BARGAINS.nameFaces.short;
      const cost = lidless + faces;
      sanityParts(run, [{ kind: 'mutation', src: 'lidless', n: -lidless }, { kind: 'loss', src: 'bargain:faces', n: -faces }]);
      f.sanityLost += cost;
      const r = { notes: f.startNotes, sanityLoss: (f.ritePaidAtDeploy || 0) + cost, reveals: [], fired: sev.fired };
      r.eyeSeen = Engine.eyesLook(g);
      return r;
    });
    applyRevealCosts(run, sev.reveals, res);
    // res.reveals holds the horrors (their sanity); the playtest bot's telemetry reads every piece found out.
    res.allReveals = sev.reveals.slice(); res.revealCause = Object.assign({}, sev.revealCause);
    if (res.eyeSeen.length && run.mode === 'run') {
      const cost = res.eyeSeen.length * C.SANITY.eye;
      sanity(run, -cost, 'house', 'eye'); res.sanityLoss += cost; f.sanityLost += cost;
    }
    houseDrains(run, res, res);
    grieve(run, res);
    mourn(run, res);
    catalogStart(run, g, sev);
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
      // The occult's kept actions drawn over the descent (a mutation's, a rite's, a lore page's, a pact's, an occult relic's).
      if (e.rule === 'drawBanked' && e.side === 'player' && e.data && occultGrant(e.data.src) && run.stats) run.stats.occultDraws = (run.stats.occultDraws || 0) + 1;
    }
  }
  const OCCULT_RELIC_GRANTS = ['orderedMind', 'whisperingDark', 'perfectSpecimen', 'blackCommunion'];
  const occultGrant = src => !!src && (OCCULT_RELIC_GRANTS.includes(src) || ['mutation', 'rite', 'lore', 'pact'].includes((Engine.GRANT_SOURCES[src] || {}).origin));
  /* The occult over the descent (docs/OCCULT_OVERHAUL.md section 8), for the Army tab: only what the run counts exactly,
   * each line left out at zero. No score. */
  function occultStats(run) {
    if (!run || run.mode !== 'run') return [];
    const army = run.army || [], st = run.stats || {}, a = run.sanityAccounts || { srcs: {} }, srcs = a.srcs || {};
    const muts = u => (u.quirks || []).filter(q => C.MUTATIONS[q]);
    const held = army.reduce((n, u) => n + muts(u).length, 0), kinds = new Set(army.flatMap(muts));
    const sum = (test, sign) => Object.keys(srcs).filter(test).reduce((n, k) => n + (sign * srcs[k] > 0 ? sign * srcs[k] : 0), 0);
    const A = anatomyOf(run);
    const pacts = C.relicCounts(run.pacts || []);
    const upkeep = Object.entries(pacts).reduce((n, [id, k]) => n + (C.PACTS[id] ? C.PACTS[id].upkeep * k : 0), 0);
    const out = [
      ['Pieces with a mutation', army.filter(u => muts(u).length).length],
      ['Mutations held', held ? `${held} (${kinds.size} different)` : 0],
      ['Mutations taken this descent', A ? A.taken.length : 0],
      ['The Changed recruited', st.changed || 0],
      [run.startId === 'order' ? 'Rites in the Tide-Book' : 'Rites held', (run.ritebook || []).length],
      ['Rites read', st.readings || 0],
      ['Limit given to lore', sum(k => k.indexOf('max:lore:') === 0, -1)],
      ['Pacts kept', Object.values(pacts).reduce((n, k) => n + k, 0) ? `${(run.pacts || []).length} (${upkeep} sanity at each stair)` : 0],
      ['Sanity paid in Reading Rooms', sum(k => k.indexOf('reading:') === 0, -1)],
      ['Sanity paid in upkeep', sum(k => k.indexOf('pact:') === 0, -1)],
      ['Kept actions of the occult drawn', st.occultDraws || 0],
    ];
    return out.filter(([, v]) => v);
  }
  /* Sanity for every horror seen for what it is: ids are the event's reveals (Engine.reveal reports every piece
   * newly found out), of which the horrors' count. */
  function applyRevealCosts(run, ids, res, free) {
    const g = run.fight.game;
    const seen = ids.map(id => Engine.byId(g, id)).filter(p => p && p.owner === 'enemy');
    for (const p of seen) if (res.reveals.indexOf(p.id) < 0) res.reveals.push(p.id);
    if (run.mode !== 'run') return;
    const fx = effects(run);
    for (const p of seen) {
      run.stats.horrors++;
      // An ordinary sighting is paid once a fight for each horror and the kind it is seen as (docs/SANITY.md 23). A
      // horror hidden again and seen again is not paid twice; a master's shuffle that deals it another kind is a new
      // sight. The prices of a sight on purpose (a turned Eye, the Dispatch) are apart.
      if (run.fight) {
        const key = p.id + ':' + p.type, seenOnce = run.fight.sighted ||= [];
        if (seenOnce.indexOf(key) >= 0) { run.fight.sightRepeats = (run.fight.sightRepeats || 0) + 1; continue; }
        seenOnce.push(key);
      }
      const base = C.revealCost(p.type, run.act || 1);
      const dread = base > 0 ? (hasReserve(run, 'dread') ? 1 : 0) + (run.fight && run.fight.kind === 'boss' ? bargainCount(run, 'dreadToll') : 0) : 0;
      let cost = fx.run.noRevealSanity || free ? 0 : Math.max(0, base + dread - (base ? fx.run.revealDiscount || 0 : 0));
      if (fx.run.sightHalf) cost = Math.floor(cost / 2);   // the Asylum: they have seen worse
      // The Asylum's Clinical Detachment (a flagged ability, js/expansions.js): the first sightings of a fight that cost
      // anything are free, one for each copy among your soldiers standing.
      if (cost) {
        const calm = g.pieces.filter(q => q.owner === 'player' && q.alive && q.quirks && q.quirks.includes('clinicalDetachment')).reduce((n, q) => n + Engine.quirkN(g, q, 'clinicalDetachment'), 0);
        if (calm > (run.fight.detached || 0)) { run.fight.detached = (run.fight.detached || 0) + 1; res.detached = (res.detached || 0) + 1; cost = 0; }
      }
      if (cost) { sanity(run, -cost, 'sight', 'sight'); res.sanityLoss += cost; run.fight.sanityLost += cost; }
    }
  }

  /* Why an armed Steel went unused (the report's line, ui.js): 'won' (the attack won and did not need it), 'trade' (a
   * trade still trades), 'other' (another rule drew the attack back first: ev.steelBy names it), or 'turn' (no attack
   * came, and it lapsed with the turn: a move, or a turn-using action such as Prod). */
  function steelSpent(ev) {
    const a = ev.attack;
    if (!a) return 'turn';
    if (a.result === 'both') return 'trade';
    if (a.result === 'withdrew') {
      const by = (ev.fired || []).find(e => e.side === ev.side && e.data && e.data.kind === 'withdraw');
      ev.steelBy = by ? by.rule : null;
      return 'other';
    }
    return 'won';
  }
  /* A master's shuffle (a twist, or a waking's burst) deals their hidden types out again among the same ids and squares,
   * and clears what each had done: the plan's roles and bait on those pieces no longer name what they were given for,
   * so they are dropped (the horrors' own plan, of their own pieces: nothing hidden is read). */
  function planShuffled(g, ev) {
    if (!g || !ev || !ev.shuffled || !g.aiPlan) return;
    const pl = g.aiPlan;
    const hid = new Set(g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed).map(p => p.id));
    if (pl.roles) for (const id of Object.keys(pl.roles)) if (hid.has(id)) delete pl.roles[id];
    if (pl.bait != null && hid.has(pl.bait)) delete pl.bait;
    if (pl.kinds) for (const id of Object.keys(pl.kinds)) if (hid.has(id)) delete pl.kinds[id];
  }
  /* Wraps Engine.applyMove with ambush detection, sanity costs and silver. */
  /* The revised catalog's payouts (js/catalog-relics.js): an entry of the player's carrying data.silver or data.sanity is
   * paid here, and rewritten to what was paid (sanity stops at its limit). */
  function catalogPay(run, ev) {
    if (run.mode !== 'run') return;
    for (const e of ev.fired || []) {
      const F = e.side === 'player' && e.data ? Engine.XFLAGS[e.rule] : null;
      if (!F || F.group !== 'catalog' || e.data.paid) continue;
      e.data.paid = true;
      if (e.data.silver > 0) { const before = run.silver; silver(run, e.data.silver); e.data.silver = run.silver - before; }
      if (e.data.sanity > 0) { const before = run.sanity; sanity(run, e.data.sanity, 'recovery', e.rule); e.data.sanity = run.sanity - before; }
      // A toll (the Overdue Notice): sanity lost, as a sighting's price is.
      if (e.data.toll > 0) { const before = run.sanity; sanity(run, -e.data.toll, 'loss', e.rule); e.data.toll = before - run.sanity; if (run.fight) run.fight.sanityLost = (run.fight.sanityLost || 0) + e.data.toll; ev.sanityLoss = (ev.sanityLoss || 0) + e.data.toll; }
    }
  }
  /* As a fight starts (beginFight): the Drummer Boys’ Sticks’ sanity, 2 for each rank 1 fielded, at most 6 a copy. */
  function catalogStart(run, g, sev) {
    if (run.mode !== 'run') return;
    const pm = (g.mods && g.mods.player) || {};
    // The Asylum Circlet reads the purse the fight holds (g.sanity, the player's view only).
    if (pm.crownOfDelirium) g.sanity = { n: run.sanity, max: run.maxSanity };
    // The Dormitory Key: the places you could have filled (the expedition's field, within the board's room) less the
    // pieces fielded, counted once as the fight starts (memo, public: both sides see the field).
    if (pm.emptyBarracks) {
      const room = Math.min(fieldCap(run) - musterPlaces(run), boardRoom(run.act, encounterBoard(run)));
      const fielded = g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').length;
      const slots = Math.max(0, room - fielded);
      g.memo.player.emptyBarracks = slots;
      const ranks = Engine.copies(pm, 'emptyBarracks') * Math.min(3, Math.floor(slots / 2));
      if (ranks) sev.fired.push({ rule: 'emptyBarracks', side: 'player', ids: [], data: { slots, ranks }, seen: 'all' });
    }
    // Colours of the Old Regiment: a veteran (five kills or more, as it prints) is marked on its piece.
    if (pm.coloursOldRegiment) for (const p of g.pieces) {
      const u = p.owner === 'player' && p.unit ? run.army.find(x => x.uid === p.unit) : null;
      if (u && (u.kills || 0) >= VETERAN_MARK) p.combatMark = Object.assign({}, p.combatMark, { veteran: 1 });
    }
    // The Clawed Case File: the former horrors of yours (admitted), by unit, written as the fight starts (memo, yours).
    if (pm.reversalDiagnosis) g.memo.player.reversal = { former: run.army.filter(u => u.admitted).map(u => u.uid), kills: {} };
    musterToll(run, g, sev);
    const k = effects(run).run.forgottenRegiment || 0;
    if (!k) return;
    const ones = g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type] && INFO[p.type].mover && INFO[p.type].rank === 1).length;
    const want = Math.min(2 * k * ones, 6 * k);
    if (!want) return;
    const before = run.sanity;
    sanity(run, want, 'recovery', 'forgottenRegiment');
    sev.fired.push({ rule: 'forgottenRegiment', side: 'player', ids: [], data: { sanity: run.sanity - before, ones, paid: true }, seen: 'owner' });
  }
  /* The Two Extra Mess Tins: each soldier fielded past the usual line (the field without the Mess Tins’ places: those on the
   * board and those waiting to come out) costs 4 sanity as the fight starts, a voluntary price (the Well counts it). */
  const MUSTER_TOLL = 4;
  function musterToll(run, g, sev) {
    if (!musterPlaces(run)) return;
    const f = run.fight, pm = g.mods.player || {};
    const fielded = g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner').length + (pm.kennel || []).length;
    const extra = Math.max(0, fielded - (fieldCap(run) - musterPlaces(run)));
    if (!extra) return;
    const before = run.sanity;
    sanity(run, -MUSTER_TOLL * extra, 'spend', 'forbiddenMuster');
    const toll = before - run.sanity;
    f.sanityLost = (f.sanityLost || 0) + toll;
    wellSpend(run, toll);
    sev.fired.push({ rule: 'forbiddenMuster', side: 'player', ids: [], data: { toll, n: extra, paid: true }, seen: 'owner' });
  }
  /* Temporary abilities (batch H), lent to the movers fielded as the fight starts (before Engine.startBattle, so a
   * counted ability's uses are filled): each piece's quirks list is replaced, never written into (the counts are cached
   * by the list), and its unit's are never touched, so nothing lent outlasts the fight or counts as learned. What each
   * piece was lent is kept in memo.lent (yours alone), for its card.
   * The Misfits’ Tintype: no two movers share a printed rank, and each takes an ability a copy (tiers 1 and 2). The
   * Barracks Door: each mover takes one a copy. The Speaker’s Gavel: its motion, a copy for every three rank 1 and
   * 2 movers a copy, to each such mover it fits. */
  function lendAbilities(run, g, sev) {
    if (run.mode !== 'run') return;
    const fx = effects(run), pm = g.mods.player || {};
    const movers = g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type] && INFO[p.type].mover);
    if (!movers.length) return;
    const lent = {};
    const lend = (p, q) => { p.quirks = (p.quirks || []).concat([q]); (lent[p.id] ||= []).push(q); };
    const roll = (p, k) => { let got = 0; for (let i = 0; i < k; i++) { const q = rollAbility(run, p.type, p.quirks || [], 1, 2); if (!q) break; lend(p, q); got++; } return got; };
    const misfits = fx.run.assemblyMisfits || 0, ranks = movers.map(p => INFO[p.type].rank);
    if (misfits && new Set(ranks).size === ranks.length) {
      const ids = movers.filter(p => roll(p, misfits)).map(p => p.id);
      if (ids.length) sev.fired.push({ rule: 'assemblyMisfits', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
    }
    const door = pm.doorThatCloses || 0;
    if (door) {
      const ids = movers.filter(p => roll(p, door)).map(p => p.id);
      sev.fired.push({ rule: 'doorThatCloses', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
    }
    // The Picked Slips (an evolution of the Draft Wheel): the abilities each 1 and 2 fielded would hold if the Draft Wheel stood
    // it up, a copy each, drawn now as a lesson is (memo.chosenMuster, yours alone; js/rules.js conscription lends them).
    const chosen = pm.chosenMuster ? Engine.copies(pm, 'chosenMuster') : 0;
    if (chosen && pm.conscription) {
      const plan = {};
      for (const p of g.pieces.filter(q => q.owner === 'player' && INFO[q.type] && INFO[q.type].mover && INFO[q.type].rank <= 2 && !q.temp)) {
        const qs = [];
        for (let i = 0; i < chosen; i++) { const q = rollAbility(run, p.type, (p.quirks || []).concat(qs), 1, 2); if (!q) break; qs.push(q); }
        if (qs.length) plan[p.id] = qs;
      }
      if (Object.keys(plan).length) (g.memo.player ||= {}).chosenMuster = plan;
    }
    const parl = pm.parliamentFools || 0, motion = g.memo.player && g.memo.player.parliament;
    const q = motion && (motion.pick || motion.offers[0]);
    if (parl && q && C.QUIRKS[q]) {
      const low = movers.filter(p => INFO[p.type].rank <= 2), times = Math.min(Engine.MANY, parl * Math.floor(low.length / 3));
      const ids = times ? low.filter(p => C.QUIRKS[q].fits(p.type)).map(p => p.id) : [];
      for (const id of ids) { const p = Engine.byId(g, id); for (let i = 0; i < times; i++) lend(p, q); }
      if (ids.length) sev.fired.push({ rule: 'parliamentFools', side: 'player', ids, data: { q, n: times }, seen: 'owner' });
    }
    // The Struck-Through Roll (batch H2): each champion holds, for the fight, one ability it can hold from every mover of the
    // roster left in reserve (not fielded), drawn from that soldier's own.
    const champs = pm.companyOfOne && Engine.championsOf ? Engine.championsOf(g, 'player') : [];
    if (champs.length) {
      const fielded = new Set(g.pieces.filter(p => p.owner === 'player' && p.unit).map(p => p.unit).concat((pm.kennel || []).map(k => k.unit)));
      const reserve = run.army.filter(u => !fielded.has(u.uid) && INFO[u.type].mover);
      const ids = [];
      for (const id of champs) {
        const p = Engine.byId(g, id);
        if (!p || !p.alive) continue;
        let got = 0;
        for (const u of reserve) {
          const can = [...new Set((u.quirks || []).filter(q => C.QUIRKS[q] && !C.QUIRKS[q].curse && C.QUIRKS[q].fits(p.type)))];
          if (!can.length) continue;
          lend(p, can[Math.floor(rand(run) * can.length)]);
          got++;
        }
        if (got) ids.push(id);
      }
      if (ids.length) sev.fired.push({ rule: 'companyOfOne', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
    }
    if (Object.keys(lent).length) (g.memo.player ||= {}).lent = lent;
    // The Officers’ Pier Glass (batch H2): a copy of each chosen soldier (its rank and abilities, never its unit: it learns
    // nothing and is gone after the fight) stands on an empty square of your rows, the back row first, if there is one.
    const mirrored = pm.mirrorBattalion && Engine.mirrorChosen ? Engine.mirrorChosen(g, 'player') : [];
    if (mirrored.length) {
      const rng = Engine.makeRng(Engine.hashOf(run.fight.seed || 1, 'mirror')), ids = [];
      mirrored.forEach((id, i) => {
        const p = Engine.byId(g, id);
        if (!p || !p.alive) return;
        const cid = Engine.enterPiece(g, 'player', { type: p.type, quirks: (p.quirks || []).slice(), temp: true, id: 'pm' + i }, { rng });
        if (cid) { const q = Engine.byId(g, cid); q.alive = true; ids.push(cid); }
      });
      if (ids.length) sev.fired.push({ rule: 'mirrorBattalion', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
    }
  }
  // The Speaker’s Gavel’s three motions: common abilities a rank 1 or 2 of the lineup could take, on the fight's seed.
  function parliamentOffers(run, units, seed) {
    const types = [...new Set(units.filter(u => INFO[u.type] && INFO[u.type].mover && INFO[u.type].rank <= 2).map(u => u.type))];
    const pool = earnable(run).filter(q => (C.QUIRKS[q].tier || 1) === 1 && types.some(t => C.QUIRKS[q].fits(t))).sort();
    const rng = Engine.makeRng(Engine.hashOf(seed, 'parliament')), out = [];
    while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
  }
  /* The Gibbering Idol: the first rite a copy read in each fight while under a quarter of your sanity is paid back (its
   * price is never paid, so the Well never counts it). Returns the sanity paid back. */
  function idolRefund(run, s0, cost) {
    const k = run.mode === 'run' ? effects(run).run.gibberingIdol || 0 : 0, f = run.fight;
    if (!k || !cost || !f || (f.idols || 0) >= k || s0 >= run.maxSanity / 4) return 0;
    f.idols = (f.idols || 0) + 1;
    return cost;
  }
  /* The Almshouse Crown: the first rank 1 recruited on each floor learns one more ability a copy. Called for a recruit
   * once its abilities are set (an offer, an event, the Asylum's admission, a mutated recruit), never for the start. */
  function crowned(run, u) {
    const k = run && run.mode === 'run' && u ? effects(run).run.beggarsCrown || 0 : 0;
    if (!k || !INFO[u.type] || !INFO[u.type].mover || INFO[u.type].rank !== 1 || run.crownFloor === (run.act || 1)) return u;
    run.crownFloor = run.act || 1;
    for (let i = 0; i < k; i++) {
      const q = rollAbility(run, u.type, u.quirks, 1, 3);
      if (!q) break;
      u.quirks.push(q);
    }
    return u;
  }
  /* After a fight, what the catalog's soldiers learned (docs/RELIC_CATALOG.md batch B): the Coward's Medal (three fights
   * with a draw-back from a losing attack), the Orphanage Banner (a won fight in which a rank 1 won by its rank) and
   * the Old Collar (a Kennel dog of rank 1 or 2 standing at the end of three won fights). Each soldier's counts are kept
   * on it (u.dev), so a milestone needs fights of its own. */
  /* ---------- The revised catalog, batch G: what a fight leaves the army (docs/RELIC_CATALOG.md) ----------
   * Permanent soldiers only: a unit of the roster, never a raised copy, a horror turned or a levy. A soldier "fallen" is
   * one down as the fight ends (run.fight.down, in the order they fell); "standing" one alive at its end; "participating"
   * one fielded in it. Cards built here wait in run.catalogQueue and follow the fight's reward (nextQueuedCard). */
  const ordinaryOf = (run, u) => { const e = new Set(earnable(run)); return [...new Set((u.quirks || []).filter(q => e.has(q)))]; };
  function catalogNote(run, id, text, summary) {
    // A rule a merged relic brought (docs/RELIC_AUDIT.md) is told under the relic that holds it now.
    const x = { relic: C.RELICS[id] || !C.RELIC_MERGES[id] ? id : C.RELIC_MERGES[id], text };
    if (summary) (summary.catalog ||= []).push(x); else (run.catalogNotes ||= []).push(x);
  }
  // One random ability (common to rare) for a soldier, named on the end card, or in the next one's notes.
  // One random ability (common to rare) learned, or null.
  function teachRandom(run, u) {
    const q = u ? rollAbility(run, u.type, u.quirks, 1, 3) : null;
    if (q) u.quirks.push(q);
    return q;
  }
  function learnRandom(run, u, id, summary) {
    const q = teachRandom(run, u);
    if (!q) return null;
    if (summary) summary.quirks.push({ name: roleName(u), type: u.type, quirk: q, by: C.RELICS[id].flag });
    else catalogNote(run, id, `${C.RELICS[id].name}: your ${C.label('player', u.type)} learns ${C.QUIRKS[q].name}.`);
    return q;
  }
  // A mutation taken (a Reading Room card, a mutation card): the Spliced Portrait and the Unfinished Breviary read it.
  function gainMutation(run, u, id, summary, free) {
    if (!u || !C.mutationFits(id, u.type, run.startId, u.quirks)) return false;
    anatomyOf(run);
    u.quirks.push(id);
    // A mutation given free by the Anatomist's Notes never counts toward the Notes' next one.
    if (free && run.anatomy) run.anatomy.skip.push(u.uid + ':' + id);
    anatomyScan(run);
    const fx = effects(run).run;
    for (let i = 0; i < (fx.shatteredSelf || 0); i++) learnRandom(run, u, 'shattered_self', summary);
    if (fx.unfinishedPrayer) {
      const m = run.prayerFloor && run.prayerFloor.floor === run.act ? run.prayerFloor : { floor: run.act, n: 0 };
      if (!m.n) { run.prayers = (run.prayers || 0) + fx.unfinishedPrayer; catalogNote(run, 'unfinished_prayer', `The Unfinished Breviary: ${fx.unfinishedPrayer === 1 ? 'one more reading' : fx.unfinishedPrayer + ' more readings'} of a rite kept.`, summary); }
      run.prayerFloor = { floor: run.act, n: m.n + 1 };
    }
    return true;
  }
  /* ---------- The flesh given (docs/OCCULT_OVERHAUL.md section 5) ----------
   * run.anatomy: the soldier-and-mutation pairs the descent has taken (taken: each counted once, however often it is
   * lost and taken again), the pairs that never count (skip: the army it set out with, the Notes' own gifts), the Notes'
   * gifts given (given, and by floor), and the Flesh Remembers' recruits by floor. run.boons: what waits to be chosen
   * on the map (a Notes draft, a recruit that may take a mutation). */
  function anatomyOf(run) {
    if (!run || run.mode !== 'run') return null;
    if (!run.anatomy || typeof run.anatomy !== 'object') {
      run.anatomy = { taken: [], skip: [], given: 0, floor: {}, remembered: {} };
      for (const u of run.army || []) for (const q of u.quirks || []) if (C.MUTATIONS[q]) run.anatomy.skip.push(u.uid + ':' + q);
    }
    return run.anatomy;
  }
  function anatomyScan(run) {
    const A = anatomyOf(run);
    if (!A) return;
    for (const u of run.army) for (const q of u.quirks || []) {
      if (u.lent && u.lent.includes(q)) continue;   // the Last Covenant's, lent for a floor: never an acquisition
      const key = u.uid + ':' + q;
      if (C.MUTATIONS[q] && A.taken.indexOf(key) < 0 && A.skip.indexOf(key) < 0) A.taken.push(key);
    }
    anatomistsNotes(run);
  }
  // The Anatomist's Notes: a draft for every three taken, up to one a floor a copy (the rest wait for the next floor).
  function anatomistsNotes(run) {
    const A = anatomyOf(run), k = A ? effects(run).run.anatomistsNotes || 0 : 0;
    if (!k) return;
    let owed = Math.floor(A.taken.length / 3) - A.given;
    while (owed > 0 && (A.floor[run.act] || 0) < k) {
      const draft = notesDraft(run, A.given);
      if (!draft.length) break;
      A.given++; owed--;
      A.floor[run.act] = (A.floor[run.act] || 0) + 1;
      (run.boons ||= []).push({ kind: 'notes', draft });
    }
  }
  function notesDraft(run, n, key) {
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, key || 'notes', run.act, n));
    const ids = openIds(run, C.MUTATIONS).filter(id => mutationRecipients(run, id).length), out = [];
    while (ids.length && out.length < 3) out.push(ids.splice(Math.floor(rng() * ids.length), 1)[0]);
    return out;
  }
  // The Flesh Remembers: the first soldier recruited each floor (a copy each) may take a mutation another holds.
  function fleshRemembers(run, u) {
    const A = run.anatomy, k = A && run.mode === 'run' ? effects(run).run.fleshRemembers || 0 : 0;
    if (!k || !u || (A.remembered[run.act] || 0) >= k) return;
    A.remembered[run.act] = (A.remembered[run.act] || 0) + 1;
    (run.boons ||= []).push({ kind: 'inherit', uid: u.uid });
  }
  const boonsOf = run => (run && run.boons) || [];
  /* The Annotated Floor-Plan: the fights and elites of this floor's first two rows still ahead (never the dig site,
   * never a room already changed): their ids. */
  function planRooms(run) {
    const rows = run.map && run.map.rows, cur = run.pos ? nodeById(run, run.pos) : null;
    if (!rows) return [];
    return rows.slice(0, 2).flat().filter(n => (n.kind === 'fight' || n.kind === 'elite') && !n.visited && !n.digSite && !n.planned && (!cur || n.row > cur.row)).map(n => n.id);
  }
  /* What a boon offers: a Notes draft, each mutation with the soldiers it fits; or, for a recruit, the mutations its
   * fellows hold that it could take. */
  function boonChoices(run, i) {
    const b = boonsOf(run)[i];
    if (!b) return null;
    if (b.kind === 'notes') return { kind: 'notes', src: b.src || 'anatomistsNotes', draft: b.draft.filter(id => C.MUTATIONS[id] && mutationRecipients(run, id).length) };
    // A rite draft (the Endless Verse, the Heretic's Gospel): each rite, and the form it would be taken in.
    if (b.kind === 'rite') return { kind: 'rite', src: b.src, draft: b.draft.filter(id => C.RITES[id] && (run.startId !== 'order' || !run.ritebook.includes(id) || storedForm(run, id) < (C.RITES[id].forms || 0))),
      form: id => (run.startId === 'order' && run.ritebook.includes(id) ? storedForm(run, id) + 1 : 0) };
    // The Endless Muster's recruits, the Unseen Patron's relics, the Last Covenant's mutations (lent for the floor).
    if (b.kind === 'recruit') return { kind: 'recruit', src: b.src, offers: b.offers.slice() };
    if (b.kind === 'relic') return { kind: 'relic', src: b.src, draft: b.draft.filter(id => C.RELICS[id]) };
    if (b.kind === 'covenant') return { kind: 'covenant', src: b.src, floor: b.floor, draft: b.floor === run.act ? b.draft.filter(id => C.MUTATIONS[id] && mutationRecipients(run, id).length) : [] };
    // The Garrison Diary's lesson: its soldier, and the two abilities it may learn (those it still can).
    if (b.kind === 'lesson') { const u = run.army.find(x => x.uid === b.uid); return { kind: 'lesson', src: b.src, uid: b.uid, draft: u ? b.draft.filter(q => C.QUIRKS[q] && !gainWhy(u.type, u.quirks, q, abilityMultOf(run))) : [] }; }
    // The Annotated Floor-Plan: the rooms of this floor's first two rows that may still change (only on its floor).
    if (b.kind === 'plan') return { kind: 'plan', src: b.src, floor: b.floor, draft: b.floor === run.act ? planRooms(run) : [] };
    const u = run.army.find(x => x.uid === b.uid);
    const ids = [];
    if (u) for (const v of run.army) if (v !== u) for (const q of v.quirks || []) if (C.MUTATIONS[q] && !(v.lent && v.lent.includes(q)) && ids.indexOf(q) < 0 && C.mutationFits(q, u.type, run.startId, u.quirks)) ids.push(q);
    return { kind: 'inherit', uid: b.uid, ids };
  }
  // Take a boon: pick { id, uid } for a Notes draft, { id } for a recruit's inheritance. The boon goes once taken.
  function claimBoon(run, i, pick) {
    const ch = boonChoices(run, i);
    if (!ch || !pick) return null;
    let u, id = pick.id;
    if (ch.kind === 'rite') {
      if (ch.draft.indexOf(id) < 0 || !giveRite(run, id)) return null;
      run.boons.splice(i, 1);
      return { id };
    }
    if (ch.kind === 'recruit') {
      const o = ch.offers[pick.i];
      const before = run.army.length;
      if (!o || !takeOffer(run, o) || run.army.length <= before) return null;
      run.boons.splice(i, 1);
      return { id: o.type, uid: run.army[run.army.length - 1].uid };
    }
    if (ch.kind === 'relic') {
      if (ch.draft.indexOf(id) < 0 || !giveRelic(run, id)) return null;
      run.boons.splice(i, 1);
      return { id };
    }
    if (ch.kind === 'lesson') {
      if (ch.draft.indexOf(id) < 0 || !teach(run, ch.uid, id)) return null;
      run.boons.splice(i, 1);
      return { id, uid: ch.uid };
    }
    if (ch.kind === 'plan') {
      const node = ch.draft.indexOf(id) >= 0 && nodeById(run, id);
      if (!node) return null;
      node.kind = node.kind === 'elite' ? 'fight' : 'elite';
      node.planned = true;
      run.boons.splice(i, 1);
      return { id, room: node.kind };
    }
    if (ch.kind === 'covenant') {
      u = run.army.find(x => x.uid === pick.uid);
      if (ch.draft.indexOf(id) < 0 || !u || !mutationRecipients(run, id).includes(u)) return null;
      u.quirks.push(id);
      (u.lent ||= []).push(id);
      run.boons.splice(i, 1);
      return { id, uid: u.uid };
    }
    if (ch.kind === 'notes') {
      if (ch.draft.indexOf(id) < 0) return null;
      u = run.army.find(x => x.uid === pick.uid);
      // The Notes' own gift never counts toward the next; the Flesh Covenant's and a Dig find's do.
      if (!gainMutation(run, u, id, null, ch.src === 'anatomistsNotes')) return null;
    } else {
      if (ch.ids.indexOf(id) < 0) return null;
      u = run.army.find(x => x.uid === ch.uid);
      if (!gainMutation(run, u, id)) return null;
    }
    run.boons.splice(i, 1);
    return { id, uid: u.uid };
  }
  function declineBoon(run, i) { if (boonsOf(run)[i]) run.boons.splice(i, 1); }

  // Sanity spent of your own will (an action's price, a rite, the Reading Room): the Hathorne Hill Well counts it.
  function wellSpend(run, n) {
    if (n > 0 && run.mode === 'run' && effects(run).run.wellOfMadness) run.wellSpent = (run.wellSpent || 0) + n;
  }
  // The Three-Hand Confession: the first time in a descent sanity falls under three quarters, a half and a quarter of the
  // limit, a soldier learns an ability (one a copy each).
  const MADMAN = [75, 50, 25];
  function madmansTestament(run, before) {
    const cross = MADMAN.filter(t => before * 100 >= t * run.maxSanity && run.sanity * 100 < t * run.maxSanity);
    if (!cross.length) return;
    const k = effects(run).run.madmansTestament || 0;
    if (!k) return;
    const done = run.madman ||= {};
    for (const t of cross) {
      if (done[t]) continue;
      done[t] = true;
      for (let i = 0; i < k; i++) learnRandom(run, randomUnit(run, u => !isLevy(u) && !teachWhy(run, u)), 'madmans_testament');
    }
  }
  // A card built now, shown after the fight's reward (title: the relic's name).
  // pass: passing takes nothing (a lesson, a mutation); otherwise, as the Subscribers’ Book’s relic cards, it takes silver.
  function queueCard(run, id, options, pass) {
    if (options.length) (run.catalogQueue ||= []).push({ title: C.RELICS[id].name, options, pass: pass !== false });
  }
  function nextQueuedCard(run, pend) {
    const q = run.catalogQueue;
    if (!q || !q.length) { if (q) delete run.catalogQueue; return false; }
    const c = q.shift();
    run.pending = { options: c.options, boss: pend && pend.boss, elite: pend && pend.elite, catalogTitle: c.title, passOnly: !!c.pass };
    return true;
  }
  // A free lesson: two soldiers, two abilities each (as the Clerk's Carbon's, without the fee).
  function developCard(run) {
    const can = run.army.filter(u => !isLevy(u) && !teachWhy(run, u));
    const first = can.length ? drillPiece(run, can) : null, rest = can.filter(u => u !== first), second = rest.length ? drillPiece(run, rest) : null;
    const choices = [first, second].filter(Boolean).flatMap(u => teachChoices(run, u).map(q => ({ uid: u.uid, q })));
    return choices.length ? [{ kind: 'teach', lane: 'drill', targeted: true, choices }] : [];
  }
  // A mutation for one of these soldiers (up to three choices, each a soldier and a mutation that fits it).
  function mutationCard(run, units) {
    const pairs = units.flatMap(u => openIds(run, C.MUTATIONS).filter(id => C.MUTATIONS[id].fits(u.type) && !u.quirks.includes(id)).map(q => ({ uid: u.uid, q })));
    const choices = [];
    while (choices.length < 3 && pairs.length) choices.push(pairs.splice(Math.floor(rand(run) * pairs.length), 1)[0]);
    return choices.length ? [{ kind: 'teach', lane: 'drill', targeted: true, mutation: true, advanced: true, choices }] : [];
  }
  // An inherited lesson: an ability a fallen soldier held, for a soldier that can learn it (up to three).
  function lessonCard(run, q, pool) {
    const mult = abilityMultOf(run), can = (pool || run.army).filter(u => !isLevy(u) && !gainWhy(u.type, u.quirks, q, mult));
    const choices = [];
    while (choices.length < 3 && can.length) choices.push({ uid: can.splice(Math.floor(rand(run) * can.length), 1)[0].uid, q });
    return choices.length ? [{ kind: 'teach', lane: 'drill', targeted: true, advanced: true, lesson: true, choices }] : [];
  }
  /* The Burglars' crew as a fight is won (batch I3). The Stolen Signet: each assassination the fight wrote down
   * (memo.stolenInheritance: the assassin and the horror's abilities, public once its fight showed it) offers the
   * assassin, for good, one of those abilities it can learn (an ordinary one, common to rare, never a curse), a card each.
   * The Turncoats’ Ledger: each horror you bribed that stands as the fight ends may join the roster, keeping the abilities
   * it can hold, for LOYALTY_PRICE silver (10 less a copy past the first, never under 10); a card each, passed for
   * nothing, and none under the Regimental History’s Last Page. Bribery itself stays a fight's loan: nothing joins unless you pay. */
  const LOYALTY_PRICE = 40;
  const loyaltyPrice = run => Math.max(10, LOYALTY_PRICE - 10 * Math.max(0, (effects(run).run.priceOfLoyalty || 1) - 1));
  function crewAfterFight(run, g, summary) {
    const fx = effects(run).run, pm = (g.mods && g.mods.player) || {}, memo = (g.memo && g.memo.player) || {};
    if (!pm.stolenInheritance && !fx.priceOfLoyalty) return;
    const earn = new Set(earnable(run)), mult = abilityMultOf(run);
    const ordinary = q => earn.has(q) && C.QUIRKS[q] && !C.QUIRKS[q].curse && (C.QUIRKS[q].tier || 1) <= 3;
    if (pm.stolenInheritance) for (const x of memo.stolenInheritance || []) {
      const u = run.army.find(v => v.uid === x.unit && !isLevy(v));
      const qs = u ? [...new Set(x.quirks || [])].filter(q => ordinary(q) && !gainWhy(u.type, u.quirks, q, mult)) : [];
      if (!qs.length) continue;
      queueCard(run, 'stolen_inheritance', lessonsCard(qs.map(q => ({ uid: u.uid, q }))));
      catalogNote(run, 'stolen_inheritance', `The Stolen Signet: your ${C.label('player', u.type)} may take ${qs.length === 1 ? C.QUIRKS[qs[0]].name : 'one of ' + qs.length + ' abilities'} from the horror it killed.`, summary);
    }
    if (fx.priceOfLoyalty && !recruitBlocked(run)) {
      const price = loyaltyPrice(run);
      for (const p of g.pieces.filter(q => q.owner === 'player' && q.borrowed && q.wasOwner && q.wasOwner !== 'player' && q.alive && INFO[q.type] && q.type !== 'banner')) {
        const kept = [];
        for (const q of [...new Set(p.quirks || [])]) if (ordinary(q) && C.QUIRKS[q].fits(p.type) && !gainWhy(p.type, kept, q, mult)) kept.push(q);
        queueCard(run, 'price_of_loyalty', [{ kind: 'unit', lane: 'recruit', type: p.type, quirks: kept, loyalty: price }]);
        catalogNote(run, 'price_of_loyalty', `The Turncoats’ Ledger: the ${C.label('player', p.type)} you bought would stay, for ${price} silver.`, summary);
      }
    }
  }
  /* The Foundry Plan (batch I6): after a won fight, a card of three patterns (a copy each), each a machine of the
   * Works with its fittings, for the parts it names; taken as a recruit is (unitWhy: the Regimental History’s Last Page, the Recruiting Sergeant’s
   * Handbill), passed for nothing. The three are drawn from FACTORY on the run's stream, only while it is held. */
  const FACTORY = [
    { type: 'colonel', quirks: ['boiler', 'iron'], parts: 9 },
    { type: 'captain', quirks: ['condenser', 'flywheel'], parts: 8 },
    { type: 'runner', quirks: ['quick', 'steady'], parts: 5 },
    { type: 'assassin', quirks: ['steady', 'quick'], parts: 5 },
    { type: 'seer', quirks: ['iron'], parts: 5 },
    { type: 'warlord', quirks: ['boilerAttachment'], parts: 12 },
  ];
  function factoryCard(run) {
    const mult = abilityMultOf(run), machines = (C.STARTS[run.startId] && C.STARTS[run.startId].machines) || [];
    const pool = FACTORY.filter(f => machines.indexOf(f.type) >= 0), out = [];
    while (out.length < 3 && pool.length) {
      const f = pool.splice(Math.floor(rand(run) * pool.length), 1)[0], quirks = [];
      for (const q of f.quirks) if (C.QUIRKS[q] && !gainWhy(f.type, quirks, q, mult)) quirks.push(q);
      out.push({ kind: 'unit', lane: 'recruit', type: f.type, quirks, parts: f.parts, factory: true });
    }
    return out;
  }
  function worksAfterFight(run, summary) {
    const k = effects(run).run.factoryBelow || 0;
    if (!k || recruitBlocked(run)) return;
    for (let i = 0; i < k; i++) queueCard(run, 'factory_below', factoryCard(run));
    catalogNote(run, 'factory_below', `The Foundry Plan: ${k === 1 ? 'a machine may be built' : k + ' machines may be built'}, for parts.`, summary);
  }
  function catalogDevelop(run, g, won, summary) {
    const fx = effects(run).run, f = run.fight;
    if (run.catalogNotes && run.catalogNotes.length) { (summary.catalog ||= []).push(...run.catalogNotes); run.catalogNotes = []; }
    if (!won || !f) return;
    crewAfterFight(run, g, summary);
    worksAfterFight(run, summary);
    const unitOf = p => (p && p.unit && p.unit !== 'tome' ? run.army.find(u => u.uid === p.unit && !isLevy(u)) || null : null);
    const fielded = g.pieces.filter(p => p.owner === 'player' && unitOf(p));
    const fallen = (f.down || []).map(id => Engine.byId(g, id)).filter(p => p && !p.alive && unitOf(p)).map(unitOf);
    const standing = fielded.filter(p => p.alive).map(unitOf);
    const fell = [...new Set(f.fellUnits || [])].filter(uid => run.army.some(u => u.uid === uid && !isLevy(u)));
    const pick = list => (list.length ? list[Math.floor(rand(run) * list.length)] : null);
    const floorUse = (key, k) => { const m = run[key] && run[key].floor === run.act ? run[key] : (run[key] = { floor: run.act, n: 0 }); return m.n < k ? m : null; };
    // The Mass Grave Register: the first soldiers down as a won fight ends leave a lesson of theirs, one a floor a copy.
    if (fx.namelessDead) for (const u of fallen) {
      const m = floorUse('nameless', fx.namelessDead), q = m && pick(ordinaryOf(run, u));
      if (!m) break;
      if (!q) continue;
      m.n++;
      queueCard(run, 'nameless_dead', lessonCard(run, q));
      catalogNote(run, 'nameless_dead', `The Mass Grave Register: your fallen ${C.label('player', u.type)} leaves a lesson, ${C.QUIRKS[q].name}.`, summary);
    }
    // The Will on the Casualty List: two soldiers or more fell in the fight; a standing one learns an ability, one a copy.
    if (fx.lastTestament && fell.length >= 2) for (let i = 0; i < fx.lastTestament; i++) learnRandom(run, pick(standing), 'last_testament', summary);
    // The Probate Stamps: the first soldier down as the fight ends pays 3 silver a rank and 2 an ability, at most 24 a copy.
    if (fx.inheritanceTax && fallen.length) {
      const u = fallen[0], one = Math.min(24, 3 * ((INFO[u.type] && INFO[u.type].rank) || 0) + 2 * ordinaryOf(run, u).length), pay = one * fx.inheritanceTax;
      if (pay) { silver(run, pay, 'inheritance_tax'); catalogNote(run, 'inheritance_tax', `The Probate Stamps: +${pay} silver for your fallen ${C.label('player', u.type)}.`, summary); }
    }
    // The Cracked Mirror: a win under half the limit offers a mutation to a standing soldier, once a floor a copy.
    if (fx.crackedMirror && run.sanity * 2 < run.maxSanity) {
      const m = floorUse('mirror', fx.crackedMirror), card = m ? mutationCard(run, standing) : [];
      if (card.length) { m.n++; queueCard(run, 'cracked_mirror', card); }
    }
    // The Duelling Pistol Case: two ties or more in the fight; one of the soldiers that tied, if it stands, learns two
    // abilities (another standing soldier if none does), a copy each.
    const duel = g.memo && g.memo.player && g.memo.player.unfinishedDuel;
    if (fx.unfinishedDuel && duel && duel.n >= 2) for (let i = 0; i < fx.unfinishedDuel; i++) {
      const tied = (duel.ids || []).map(id => Engine.byId(g, id)).filter(p => p && p.alive && unitOf(p)).map(unitOf);
      const u = pick(tied.length ? tied : standing);
      learnRandom(run, u, 'unfinished_duel', summary); learnRandom(run, u, 'unfinished_duel', summary);
    }
    // The Flour-Sack Flag: nothing of yours fielded above rank 3 (reserves that came on count): a free lesson, a copy each.
    if (fx.humbleStandard && fielded.every(p => !INFO[p.type].mover || INFO[p.type].rank <= 3))
      for (let i = 0; i < fx.humbleStandard; i++) queueCard(run, 'humble_standard', developCard(run));
    // The Silver Pyx: one mover of yours left standing: it learns two abilities, a copy each.
    const movers = g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type] && INFO[p.type].mover);
    if (fx.lastCommunion && movers.length === 1 && unitOf(movers[0]))
      for (let i = 0; i < 2 * fx.lastCommunion; i++) learnRandom(run, unitOf(movers[0]), 'last_communion', summary);
    // The Sexton’s Burial Book: every five soldiers fallen over the descent (each once a fight) adds a relic reward,
    // at most one a floor a copy; what is over carries.
    if (fx.ledgerDeparted) {
      const L = run.ledger = Object.assign({ n: 0, floor: run.act, given: 0 }, run.ledger);
      if (L.floor !== run.act) { L.floor = run.act; L.given = 0; }
      L.n += fell.length;
      while (L.n >= 5 && L.given < fx.ledgerDeparted) {
        L.n -= 5; L.given++;
        const a = relicDraw(run, 'lane', {}), b = relicDraw(run, 'lane', { not: [a] });
        queueCard(run, 'ledger_departed', [a, b].filter(Boolean).map(id => ({ kind: 'relic', id, lane: 'relic' })), false);
      }
    }
    // The Recruiting Sergeant’s Handbill: one more recruitment after the reward, a copy each (none under the Regimental History’s Last Page).
    if (fx.devilsCommission && !recruitBlocked(run)) for (let i = 0; i < fx.devilsCommission; i++) queueCard(run, 'devils_commission', recruitDraft(run, 'fight'));
    // The Hathorne Hill Well: every 10 sanity spent of your own will offers a mutation, one a fight a copy; the rest carries.
    if (fx.wellOfMadness && (run.wellSpent || 0) >= 10) {
      const n = Math.min(fx.wellOfMadness, Math.floor(run.wellSpent / 10));
      for (let i = 0; i < n; i++) { const card = mutationCard(run, standing); if (!card.length) break; run.wellSpent -= 10; queueCard(run, 'well_of_madness', card); }
    }
    // The Victory Banquet Menu: a standing soldier learns an ability, a copy each.
    if (fx.feastOfVictory) for (let i = 0; i < fx.feastOfVictory; i++) learnRandom(run, pick(standing), 'feast_of_victory', summary);
    // The Oilcloth Will (the relic audit's rework): every soldier of yours that fell in a won fight teaches one of its
    // abilities, a copy each (drawn of those a standing soldier can take), to the standing soldier that has learned
    // least from it so far. The fallen keeps its own.
    if (fx.blackTestament) {
      const heirs = standing.slice(), mult = abilityMultOf(run), got = new Map();
      for (const u of fallen) {
        const qs = ordinaryOf(run, u).filter(q => heirs.some(v => v !== u && !gainWhy(v.type, v.quirks, q, mult)));
        for (let i = 0; i < fx.blackTestament && qs.length; i++) {
          const q = qs.splice(Math.floor(rand(run) * qs.length), 1)[0];
          const can = heirs.filter(v => v !== u && !gainWhy(v.type, v.quirks, q, mult)).sort((a, b) => (got.get(a) || 0) - (got.get(b) || 0));
          if (!can.length) continue;
          const v = can[0];
          v.quirks.push(q);
          got.set(v, (got.get(v) || 0) + 1);
          summary.quirks.push({ name: roleName(v), type: v.type, quirk: q, by: 'blackTestament' });
        }
      }
    }
    // The Broken Colour-Staff (the Grand Army, batch I1): the first veteran (five kills or more) down as a won fight ends,
    // each floor a copy, leaves two of its abilities (two drawn of those a standing soldier could take), a card for each
    // offering up to three soldiers that fought and stand, yours to choose. The veteran keeps its own.
    if (fx.brokenStandard) for (const u of fallen) {
      if ((u.kills || 0) < VETERAN_MARK) continue;
      const m = floorUse('standard', fx.brokenStandard);
      if (!m) break;
      const heirs = standing.filter(v => v !== u), mult = abilityMultOf(run);
      const qs = ordinaryOf(run, u).filter(q => heirs.some(v => !gainWhy(v.type, v.quirks, q, mult)));
      if (!qs.length) continue;
      m.n++;
      const two = [];
      while (two.length < 2 && qs.length) two.push(qs.splice(Math.floor(rand(run) * qs.length), 1)[0]);
      for (const q of two) queueCard(run, 'broken_standard', lessonCard(run, q, heirs));
      catalogNote(run, 'broken_standard', `The Broken Colour-Staff: your fallen ${C.label('player', u.type)} leaves ${two.map(q => C.QUIRKS[q].name).join(' and ')}.`, summary);
    }
    // The Kennel's pack (batch I1): a dog is one of C.STARTS.kennel.animals, a permanent soldier of the roster.
    const animals = run.startId === 'kennel' ? C.STARTS.kennel.animals || [] : [];
    const isDog = u => !!u && animals.indexOf(u.type) >= 0;
    // The Alpha’s Studded Collar: the first time each floor (a copy each) that the highest-ranked dog fielded is down as a won
    // fight ends (with several at that rank, the first of them down), each other dog that fought and stands learns one
    // of its abilities it can take, drawn. The alpha keeps its own.
    if (fx.alphasDeath && animals.length) {
      const dogs = fielded.map(unitOf).filter(isDog), top = Math.max(0, ...dogs.map(u => INFO[u.type].rank));
      const alpha = fallen.find(u => isDog(u) && INFO[u.type].rank === top);
      const heirs = standing.filter(v => isDog(v) && v !== alpha), mult = abilityMultOf(run);
      const qs = alpha ? ordinaryOf(run, alpha) : [];
      const can = heirs.map(v => [v, qs.filter(q => !gainWhy(v.type, v.quirks, q, mult))]).filter(x => x[1].length);
      const m = can.length ? floorUse('alpha', fx.alphasDeath) : null;
      if (m) {
        m.n++;
        for (const [v, list] of can) {
          const q = list[Math.floor(rand(run) * list.length)];
          v.quirks.push(q);
          summary.quirks.push({ name: roleName(v), type: v.type, quirk: q, by: 'alphasDeath' });
        }
      }
    }
    // The Whelping Basket: three dogs or more standing as a won fight ends, and a Terrier joins the roster, a copy each
    // (a recruit as a litter's: none under the Regimental History’s Last Page).
    if (fx.endlessLitter && animals.length && standing.filter(isDog).length >= 3) {
      let made = 0;
      for (let i = 0; i < fx.endlessLitter; i++) if (recruitUnit(run, 'runner', ABILITY_CHANCE.stair)) made++;
      if (made) catalogNote(run, 'endless_litter', `The Whelping Basket: ${made === 1 ? 'a Terrier joins' : made + ' Terriers join'} the pack.`, summary);
    }
  }
  /* The Seawater Gospel (batch I4): a soldier whose first rising gave it a mutation for the fight, that then won a
   * clash and stands at the end of a won fight, keeps the mutation (gainMutation: the relics that read a mutation taken
   * count it now, and only now), the first `copies` of them in the fight, in the order they rose. */
  function returnedAfterFight(run, g, won, summary) {
    const k = Engine.copies(effects(run).mods, 'gospelReturned'), memo = (g.memo && g.memo.player && g.memo.player.returned) || {};
    if (!won || !k) return;
    let kept = 0;
    for (const [id, r] of Object.entries(memo)) {
      if (kept >= k) break;
      const p = Engine.byId(g, id), u = p && p.alive && r.q && r.won && p.unit ? run.army.find(x => x.uid === p.unit) : null;
      if (!u || !gainMutation(run, u, r.q, summary)) continue;
      kept++;
      summary.quirks.push({ name: roleName(u), type: u.type, quirk: r.q, by: 'gospelReturned' });
    }
  }
  function catalogAfterFight(run, g, won, summary) {
    const fx = effects(run), m = fx.mods, memo = (g.memo && g.memo.player) || {};
    if (!m.cowardsMedal && !m.childrensCrusade && !fx.run.oldCollar && !m.anatomistsLens && !m.reversalDiagnosis && !m.bookOfPardons) return;
    const unitOf = id => { const p = Engine.byId(g, id); return p && p.unit && p.unit !== 'tome' ? run.army.find(u => u.uid === p.unit) : null; };
    const teach = (u, n, why) => {
      for (let i = 0; i < n; i++) {
        const q = rollAbility(run, u.type, u.quirks, 1, 3);
        if (!q) break;
        u.quirks.push(q);
        summary.quirks.push({ name: roleName(u), type: u.type, quirk: q, by: why });
      }
    };
    if (m.cowardsMedal) for (const id of Object.keys(memo.cowardsMedal || {})) {
      const u = unitOf(id);
      if (!u) continue;
      u.dev = Object.assign({}, u.dev, { medal: ((u.dev && u.dev.medal) || 0) + 1 });
      if (u.dev.medal >= 3) { u.dev.medal = 0; teach(u, Engine.copies(m, 'cowardsMedal'), 'cowardsMedal'); }
    }
    if (won && m.childrensCrusade) for (const id of Object.keys(memo.childrensCrusade || {})) {
      const u = unitOf(id);
      if (u) teach(u, Engine.copies(m, 'childrensCrusade'), 'childrensCrusade');
    }
    // The Book of Pardons (an evolution of the Mercy Ledger): a soldier that drew back in two fights (each fight's first
    // draw-back written down, memo.bookOfPardons) learns an ability a copy, and the count begins again.
    if (m.bookOfPardons) for (const id of Object.keys(memo.bookOfPardons || {})) {
      const u = unitOf(id);
      if (!u) continue;
      u.dev = Object.assign({}, u.dev, { pardons: ((u.dev && u.dev.pardons) || 0) + 1 });
      if (u.dev.pardons >= 2) { u.dev.pardons = 0; teach(u, Engine.copies(m, 'bookOfPardons'), 'bookOfPardons'); }
    }
    // The Anatomist's Lens: a soldier that destroyed a horror it knew, in three fights (won or lost), learns an ability.
    if (m.anatomistsLens) for (const id of Object.keys(memo.anatomistsLens || {})) {
      const u = unitOf(id);
      if (!u) continue;
      u.dev = Object.assign({}, u.dev, { lens: ((u.dev && u.dev.lens) || 0) + 1 });
      if (u.dev.lens >= 3) { u.dev.lens = 0; teach(u, Engine.copies(m, 'anatomistsLens'), 'anatomistsLens'); }
    }
    // The Clawed Case File (batch I5): a former horror of yours (admitted) learns an ability a copy at every third
    // kill it makes, counted across fights on its own record (u.dev.reversal), won or lost.
    if (m.reversalDiagnosis) for (const id of Object.keys((memo.reversal && memo.reversal.kills) || {}).sort()) {
      const u = unitOf(id);
      if (!u || !u.admitted) continue;
      const total = ((u.dev && u.dev.reversal) || 0) + memo.reversal.kills[id];
      u.dev = Object.assign({}, u.dev, { reversal: total % 3 });
      for (let i = 0; i < Math.floor(total / 3); i++) teach(u, Engine.copies(m, 'reversalDiagnosis'), 'reversalDiagnosis');
    }
    if (won && fx.run.oldCollar && run.startId === 'kennel') for (const p of g.pieces) {
      if (p.owner !== 'player' || !p.alive || !INFO[p.type] || !INFO[p.type].mover || INFO[p.type].rank > 2) continue;
      const u = unitOf(p.id);
      if (!u) continue;
      u.dev = Object.assign({}, u.dev, { collar: ((u.dev && u.dev.collar) || 0) + 1 });
      if (u.dev.collar >= 3) { u.dev.collar = 0; teach(u, fx.run.oldCollar, 'oldCollar'); }
    }
  }
  /* The mutations' prices (js/occult.js): the Second Arm's attack and the Unblinking's kept Recon are paid in sanity
   * when taken, never when declined. The fight offers them only while the price can be paid without spending the last
   * of it (Engine.occultPurse, read through the real game alone: a view or a search copy sees no purse). */
  const PURSES = new WeakMap();
  const occultPrice = src => (C.MUTATIONS[src] && C.MUTATIONS[src].cost) || 0;
  Engine.occultPurse = (s, side, src) => {
    const run = PURSES.get(s);
    return !run || side !== 'player' || run.mode !== 'run' || run.sanity > occultPrice(src);
  };
  function purse(run) { if (run.fight && run.fight.game) PURSES.set(run.fight.game, run); }
  function occultPrices(run, ev) {
    if (run.mode !== 'run' || !ev || ev.side !== 'player') return 0;
    // Go again (js/combat.js): the Second Arm's price is paid as its pair's first action is taken (ev.againTaken).
    const srcs = (ev.againTaken === 'secondArm' || ev.extraMove === 'secondArm' ? ['secondArm'] : [])
      .concat((ev.fired || []).filter(e => e.side === 'player' && e.data && e.data.kind === 'recon' && e.data.src === 'unblinking').map(() => 'unblinking'))
      .concat((ev.fired || []).filter(e => e.side === 'player' && e.data && e.data.kind === 'draw' && e.data.src === 'theDeathless').map(() => 'theDeathless'));
    let paid = 0;
    for (const src of srcs) {
      const cost = Math.min(occultPrice(src), Math.max(0, run.sanity - 1));
      if (cost) { sanity(run, -cost, 'spend', src); paid += cost; }
    }
    if (paid) { wellSpend(run, paid); run.fight.sanityLost = (run.fight.sanityLost || 0) + paid; ev.occultSanity = paid; }
    return paid;
  }
  function act(run, move, estimate) {
    const g = run.fight.game, s0 = run.sanity;
    purse(run);
    nextEvent(run);
    const deadBefore = new Set(g.pieces.filter(p => p.owner === 'player' && !p.alive).map(p => p.id));
    const aliveFoes = new Set(g.pieces.filter(p => p.owner === 'enemy' && p.alive).map(p => p.id)), tk = (g.moves && g.moves.player) || 0;
    const steeled = Engine.steeled(g, 'player');
    // Authorize only the affordable sights. The horrors' view and search never receive the purse or this allowance.
    const playerEyeSights = run.mode === 'run' ? Math.max(0, Math.floor((s0 - 1) / C.SANITY.turnedEye)) : Infinity;
    const uid = run.witnesses?.length ? Engine.byId(g, move.pieceId)?.unit : null;
    const ev = Engine.applyMove(g, move, playerEyeSights);
    if (ev.side === 'player' && ev.attack && uid && run.witnesses.includes(uid)) {
      const attacked = run.fight.witnessAttacks ||= [];
      if (!attacked.includes(uid)) attacked.push(uid);
    }
    planShuffled(g, ev);
    if (ev.side === 'player' && ev.attack && ev.attack.result === 'withdrew' && run.mode === 'run') casualtyBook(run.fight).prevented++;
    // Steel is spent by this turn's first attack whatever it gave, and lapses with the turn: the report says which.
    if (steeled && !Engine.steeled(g, 'player') && !(ev.attack && ev.attack.bySteel)) ev.steelSpent = steelSpent(ev);
    ev.sanityLoss = 0; ev.ambush = null; ev.estimate = estimate;
    const res = { reveals: [], sanityLoss: occultPrices(run, ev) };
    applyRevealCosts(run, ev.reveals, res);
    if (ev.eyeSeen && ev.eyeSeen.length && run.mode === 'run') {
      const cost = ev.eyeSeen.length * C.SANITY.eye;
      sanity(run, -cost, 'house', 'eye'); res.sanityLoss += cost; run.fight.sanityLost += cost;
    }
    // The Masonry Lens’ price (roguelike pass 6): each sight of a turned Eye costs sanity, whatever the Leaf or Smelling
    // Salts say (they waive only the sighting's ordinary price, above). Felt by the grief masters, as every loss is.
    const sights = (ev.fired || []).filter(e => e.rule === 'turnedEye' && e.side === 'player').length;
    if (sights && run.mode === 'run') {
      const cost = sights * C.SANITY.turnedEye;
      sanity(run, -cost, 'sight', 'turnedEye'); res.sanityLoss += cost; ev.eyeSanity = cost;
      run.fight.sights = (run.fight.sights || 0) + sights; run.fight.sightPaid = (run.fight.sightPaid || 0) + cost;
    }
    // The Bull's-eye Lantern's price (the no-caps pass): each draw-back after the first in a fight costs sanity.
    const lamp = (ev.fired || []).filter(e => e.rule === 'lanternBack' && e.side === 'player' && e.data && e.data.paid).length;
    if (lamp && run.mode === 'run') {
      const cost = lamp * C.LANTERN_SANITY;
      sanity(run, -cost, 'loss', 'lantern'); res.sanityLoss += cost; run.fight.sanityLost += cost; ev.lanternSanity = cost;
    }
    fleshLedger(run, ev, res);
    ev.sanityLoss = res.sanityLoss;
    // Pale Hunger feeds once on each horror, however often it is hidden and found again (fed).
    const fed = (run.fight.fed ||= []);
    if (run.mode === 'run' && ev.side === 'player' && ev.attack && !ev.attack.defWasRevealed && fed.indexOf(ev.attack.defenderId) < 0 &&
        (ev.attack.result === 'attacker' || ev.attack.result === 'both') && Engine.abilityHeld(g, Engine.byId(g, ev.pieceId), 'paleHunger')) {
      fed.push(ev.attack.defenderId);
      sanity(run, C.MUTATION.hunger, 'recovery', 'paleHunger');
      ev.fired.push({ rule: 'paleHunger', side: 'player', data: { feed: true }, ids: [ev.pieceId], seen: 'all' });
    }
    catalogPay(run, ev);
    treat(run, ev);
    commit(run, ev);
    // A tunnel under a buried find uncovers it (the square passed under).
    if (ev.side === 'player' && ev.tunnel) digAt(run, ev, (ev.from[0] + ev.to[0]) / 2, (ev.from[1] + ev.to[1]) / 2);
    houseDrains(run, ev, ev, s0);
    grieve(run, ev);
    mourn(run, ev);
    if (run.mode === 'run' && ev.side === 'player' && ev.attack) {
      for (const entry of ev.fired.filter(e => e.rule === 'tidePsalter' && e.side === 'player')) {
        const before = run.sanity;
        sanity(run, entry.data.amount, 'recovery', 'tidePsalter');
        entry.data.amount = run.sanity - before;
      }
      const f = run.fight, fx = effects(run).run;
      const reward = (rule, amount) => {
        if (amount > 0) ev.fired.push({ rule, side: 'player', ids: [ev.pieceId], data: { amount }, seen: 'owner' });
      };
      if (ev.attack.result === 'withdrew' && !f.firstDrawBack) {
        f.firstDrawBack = true;
        if (fx.retreatHeal) {
          const before = run.sanity;
          sanity(run, fx.retreatHeal, 'recovery', 'retreatHeal');
          reward('retreatHeal', run.sanity - before);
        }
      }
      const attacker = Engine.byId(g, ev.pieceId);
      if (ev.attack.result === 'attacker' && attacker?.alive && !g.turned?.ids?.[ev.attack.defenderId]) {
        const duel = INFO[ev.type].rank < INFO[ev.attack.defType].rank ? fx.duelPurse || 0 : 0;
        const scavenged = ev.attack.defType === 'mine' ? 3 * Engine.quirkN(g, attacker, 'scavenger') : 0;
        // Crane’s Gold-Stitched Purse (an evolution of the Purse's, part E2): the Purse's bounty again a copy.
        const gilded = Math.min(Engine.MANY, duel * (fx.gildedDuel || 0));
        reward('duelPurse', duel);
        reward('gildedDuel', gilded);
        reward('scavenger', scavenged);
        if (duel) silver(run, duel, 'duelPurse');
        if (gilded) silver(run, gilded, 'gildedDuel');
        if (scavenged) silver(run, scavenged, 'scavenger');
        // Crane’s Blank Coin (part E2): a soldier of the army (never a copy, a borrowed piece, a levy or the Tome) counts the
        // victories the Purse paid for (u.dev.duels, across fights); at every third it learns an ability a copy. A levy
        // (a soldier for the floor) is no permanent soldier.
        if (duel && fx.mastersDuel && !attacker.temp && !attacker.borrowed && attacker.unit && attacker.unit !== 'tome') {
          const unit = run.army.find(u => u.uid === attacker.unit && !isLevy(u));
          if (unit) {
            unit.dev = Object.assign({}, unit.dev, { duels: ((unit.dev && unit.dev.duels) || 0) + 1 });
            if (unit.dev.duels >= 3) {
              unit.dev.duels = 0;
              for (let n = 0; n < fx.mastersDuel; n++) {
                const q = rollAbility(run, unit.type, unit.quirks, 1, 3, null, true);
                if (!q) break;
                unit.quirks.push(q);
                ev.fired.push({ rule: 'mastersDuel', side: 'player', ids: [attacker.id], data: { q }, seen: 'owner' });
              }
            }
          }
        }
        const targetRank = INFO[ev.attack.defType].rank;
        if (fx.officersWager && targetRank > INFO[ev.type].rank && catalogThreshold(run, 'wager', 1, 3)) {
          const unit = run.army.find(u => u.uid === attacker.unit);
          if (unit) for (let n = 0; n < fx.officersWager; n++) {
            const q = rollAbility(run, unit.type, unit.quirks, 1, 3, null, true);
            if (!q) break;
            unit.quirks.push(q);
            ev.fired.push({ rule: 'officersWager', side: 'player', ids: [attacker.id], data: { q }, seen: 'owner' });
          }
        }
        if (fx.salvagersPact && ev.attack.defType === 'mine') {
          oweCatalog(run, 'engineer', fx.salvagersPact * catalogThreshold(run, 'salvager', 1, 6));
        }
        if (ev.type === 'assassin' && targetRank > 1) {
          if (fx.clerksCarbon && ev.attack.defWasRevealed && !ev.attack.defMask) {
            const old = run.clerksCarbon?.floor === run.act ? run.clerksCarbon.used : 0;
            if (old + (f.clerkClaims || 0) < fx.clerksCarbon) {
              f.clerkClaims = (f.clerkClaims || 0) + 1;
              reward('clerksCarbon', 1);
            }
          }
          if (fx.executionersContract) oweCatalog(run, 'assassin', fx.executionersContract * catalogThreshold(run, 'assassin', 1, 5));
          if (fx.gildedBlade) {
            run.bladeKills = (run.bladeKills || 0) + 1;
            const bounty = Math.min(Engine.MANY, run.bladeKills * 3 * fx.gildedBlade);
            silver(run, bounty, 'gildedBlade');
            reward('gildedBlade', bounty);
          }
        }
      }
    }
    tally(run, ev.fired);
    // The Medal for Gallantry (an accession): each Heroic Defence it marked restores 2 sanity a copy.
    if (run.mode === 'run') for (const e of ev.fired || []) {
      if (e.rule !== 'gallantryMedal' || e.side !== 'player') continue;
      const n = 2 * Math.max(1, (e.data && e.data.k) || 1);
      sanity(run, n, 'recovery', 'gallantryMedal'); ev.medalSanity = (ev.medalSanity || 0) + n;
    }
    if (ev.attack && estimate != null) {
      const r = ev.attack.result;
      const surprise = (ev.side === 'player' && (r === 'attacker' || r === 'capture') && estimate < 0.4) ||
                       (ev.side === 'enemy' && r === 'defender' && estimate > 0.6);
      if (surprise) {
        const fx = effects(run);
        ev.ambush = { silver: C.SILVER.ambush + (fx.run.ambushSilver || 0), sanity: fx.run.ambushSanity || 0, estimate };
        run.fight.ambushes++;
        if (run.mode === 'run') {
          silver(run, ev.ambush.silver, 'ambush'); sanity(run, ev.ambush.sanity, 'recovery', 'ambush');
          run.fight.silverGained += ev.ambush.silver; run.stats.ambushes++;
        }
      }
    }
    if (run.mode === 'run') {
      const fx = effects(run);
      const died = g.pieces.filter(p => p.owner === 'player' && !p.alive && !deadBefore.has(p.id) && p.type !== 'banner');
      if (died.length && fx.run.silverPerDeath) { silver(run, died.length * fx.run.silverPerDeath, 'silverPerDeath'); ev.deathSilver = died.length * fx.run.silverPerDeath; }
    }
    noteDeeds(run, ev, aliveFoes, tk, null);
    return ev;
  }

  /* The Order: spend sanity to raise your strongest fallen piece, face down, on your back row. Free of the turn. */
  // The expedition's own raisings a fight (the Order's, and one a step of its Rites track).
  const ownRaises = (run, fx = effects(run)) => (fx.run.raise || 0) + (fx.run.rites ? run.rites || 0 : 0);
  // The Debt of Blood's raisings (a pact) come after the expedition's own and cost C.PACTS.debtOfBlood.raise each.
  function raiseCost(run) {
    const g = run.fight && run.fight.game;
    if (run.mode === 'run' && g && g.mods && pactCount(run, 'debtOfBlood') && (g.mods.player.raise || 0) - raisesLeft(run) >= ownRaises(run)) return C.PACTS.debtOfBlood.raise;
    // The Tide Tables (the Order's page): 2 sanity less a copy, never under 1.
    return Math.max(1, (effects(run).run.raiseCost || 6) - 2 * loreCount(run, 'tideTables'));
  }
  /* The Bell Tower’s Fee Box (an evolution of the Funeral Bell's, docs/RELIC_CATALOG.md part E2): the first raising a copy
   * in each fight paid for (Raise's sanity, an Overhaul's parts) gives back half its price as now set, rounded down; the
   * caller pays only the rest. A price too small to halve spends no use. Counted on the fight (run.fight.tolls). */
  function tollBack(run, cost) {
    const fx = run.mode === 'run' ? effects(run) : null, f = run.fight;
    const k = fx ? fx.run.tollReturning || 0 : 0;
    if (!k || !f || !fx.mods.funeralBell || (f.tolls || 0) >= k || Math.floor((cost || 0) / 2) < 1) return 0;
    f.tolls = (f.tolls || 0) + 1;
    return Math.floor(cost / 2);
  }
  function raisesLeft(run) { const g = run.fight && run.fight.game; return (g && g.uses && g.uses.player.raise) || 0; }
  // The fallen the Raise could stand up, strongest first (the default is the first).
  function raiseChoices(run) {
    const f = run.fight, g = f && f.game;
    if (!g || run.sanity <= raiseCost(run) || !Engine.canAction(g, 'player', 'raise')) return [];
    const ok = Engine.ACTIONS.raise.targets(Engine.viewFor(g, 'player'), 'player');
    const fallen = g.pieces.filter(p => ok.indexOf(p.id) >= 0);
    fallen.sort((a, b) => (INFO[b.type].rank || 0.5) - (INFO[a.type].rank || 0.5));
    return fallen;
  }
  // The one the Raise stands up: the strongest, or (under the raiseChoice flag, the third addendum) the one chosen.
  function raiseTarget(run, pick) {
    const list = raiseChoices(run), g = run.fight && run.fight.game;
    const chosen = pick && g && Engine.flagOn(g, 'player', 'raiseChoice') ? list.find(p => p.id === pick) : null;
    return chosen || list[0] || null;
  }
  function raise(run, pick) {
    const p = raiseTarget(run, pick);
    if (!p) return null;
    // Its price as it is asked (the Debt of Blood's raisings, after the expedition's own, are priced by how many are left).
    const cost = raiseCost(run);
    nextEvent(run);
    const ev = Engine.useAction(run.fight.game, 'player', 'raise', p.id);
    planShuffled(run.fight.game, ev);
    if (!ev || !p.alive) return null;
    const back = tollBack(run, cost), paid = cost - back;
    const s0 = run.sanity;
    // Only what is paid is lost (the Bell Tower’s Fee Box’s half never counts as lost, so nothing reads it twice).
    sanity(run, -paid, 'spend', 'raise'); run.fight.sanityLost += paid;
    if (back) ev.fired.push({ rule: 'tollReturning', side: 'player', ids: [p.id], data: { kind: 'sanity', back, cost, paid: true }, seen: 'owner' });
    const res = { raised: p.id, sanityLoss: paid, fired: ev.fired };
    houseDrains(run, ev, res, s0);
    grieve(run, res);
    mourn(run, res);
    tally(run, res.fired);
    return res;
  }

  /* Nerve (docs/VARIETY.md item 3). Steel: once a fight, for C.SANITY.steel by floor, this turn's attack that would
   * lose draws back instead (the steel rule and action, js/rules.js). It needs more sanity than it costs, so at zero
   * there is none. Shaken: sanity under C.SANITY.shaken of the limit as a fight is set up. */
  // Fix bayonets (an order of the day): Steel costs nothing this fight.
  function steelCost(run) { const g = run.fight && run.fight.game; return g && g.orders && g.orders.player === 'bayonets' ? 0 : C.steelCost(run.act || 1); }
  const shaken = run => run.mode === 'run' && run.sanity < run.maxSanity * C.SANITY.shaken;
  function steelWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !(g.mods.player.steel)) return 'No Steel in this fight.';
    if (Engine.steeled(g, 'player')) return 'Steeled: this turn’s attack draws back if it would lose.';
    if (g.mods.player.orderOfNoRetreat) return 'The Nailed General Order: nothing of yours draws back.';
    if (!(Engine.usesLeft(g, 'player', 'steel') > 0)) return 'Steel is spent this fight.';
    // The Twice-Told Tale's use of Steel (the Grand Army's signature) costs its own price as well.
    const due = steelCost(run) + (taleDue(run, 'steel') ? TWICE_TOLD : 0);
    if (run.mode === 'run' && run.sanity <= due) return `It takes more than ${due} sanity.`;
    if (!Engine.canAction(g, 'player', 'steel')) return 'Only on your turn.';
    return null;
  }

  /* Committal's word (the committalConsent flag): authorising pays C.SANITY.committal, and like Steel it needs more
   * sanity than it costs, so it never takes the last. */
  function authoriseWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !Engine.actionHeld(g, 'player', 'authorise')) return 'No committal waits.';
    if (run.mode === 'run' && run.sanity <= C.SANITY.committal) return `It takes more than ${C.SANITY.committal} sanity.`;
    if (!Engine.canAction(g, 'player', 'authorise')) return 'No committal waits on your turn.';
    return null;
  }

  /* The Missing Courier’s Dispatch (roguelike pass 6): each reveal costs C.SANITY.dispatch, paid as Steel's is (the Leaf and Smelling
   * Salts waive only the sighting's ordinary price). It needs more sanity than it costs, so it never takes the last. */
  function dispatchCost() { return C.SANITY.dispatch; }
  /* The Many-Pupilled Glass Eye (the revised catalog, batch D): 10 sanity a use, refused when the purse cannot pay it. */
  const omniscientPrice = run => Math.max(2, 12 - 2 * Math.max(1, effects(run).mods.omniscientEye || 0));
  function omniscientWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.omniscientEye) return 'No Many-Pupilled Glass Eye in this fight.';
    if (!Engine.canAction(g, 'player', 'omniscientEye')) return 'No hidden horror mover is left to see.';
    if (run.mode === 'run' && run.sanity <= omniscientPrice(run)) return `It takes more than ${omniscientPrice(run)} sanity.`;
    return null;
  }
  /* The Night-Ward Speaking Tube (the revised catalog, batch F): 6 sanity a use, refused when the purse cannot pay it. */
  const OTHER_VOICE = 6;
  function otherVoiceWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.otherVoice) return 'No Night-Ward Speaking Tube in this fight.';
    if (!Engine.canAction(g, 'player', 'otherVoice')) return 'Not now.';
    if (run.mode === 'run' && run.sanity <= OTHER_VOICE) return `It takes more than ${OTHER_VOICE} sanity.`;
    return null;
  }
  /* Overhaul (the Works' signature): its parts are the run's, paid when it is used. */
  function overhaulCost(run) { return effects(run).run.overhaulCost || 3; }
  function overhaulWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.overhaul) return 'No Overhaul in this fight.';
    if (!(Engine.usesLeft(g, 'player', 'overhaul') > 0)) return 'Overhaul is spent this fight.';
    if (run.mode === 'run' && (run.parts || 0) < overhaulCost(run)) return `It takes ${overhaulCost(run)} parts.`;
    if (!Engine.canAction(g, 'player', 'overhaul')) return 'No fallen machine to rebuild, or no room on your rows.';
    return null;
  }
  const BUYOFF = 40, BUYOFF_TWICE = 100;
  // The Long Firm (a variant): a horror bought costs half.
  const buyoff = run => (run && run.mode === 'run' && effects(run).run.longFirm ? BUYOFF / 2 : BUYOFF);
  const buyoffTwice = run => (run && run.mode === 'run' && effects(run).run.longFirm ? BUYOFF_TWICE / 2 : BUYOFF_TWICE);
  function seizeBase(run) {
    if (!run || run.mode !== 'run') return 0;
    if (run.sanity * 4 < run.maxSanity) return 0;
    return C.SANITY.seize;
  }
  function seizeCost(run) { return thesisPrice(run, seizeBase(run)); }
  /* The Doctor's Thesis (batch I5): the credit its identifications wrote (memo.doctorsThesis, yours alone) comes off the
   * next manipulation the run charges (the Seize, Committal, the Night Nurse’s Report), never under nothing. What it took
   * is spent from the credit; the sanity it saved is never counted as spent (the Hathorne Hill Well reads the price paid). */
  function thesisCredit(run) {
    const g = run && run.mode === 'run' && run.fight && run.fight.game, t = g && g.memo && g.memo.player && g.memo.player.doctorsThesis;
    return t && g.mods.player.doctorsThesis ? t.credit || 0 : 0;
  }
  function thesisPrice(run, base) { return Math.max(0, base - thesisCredit(run)); }
  function thesisTake(run, cut, ev) {
    if (!(cut > 0)) return;
    const mm = run.fight.game.memo.player;
    mm.doctorsThesis = Object.assign({}, mm.doctorsThesis, { credit: Math.max(0, (mm.doctorsThesis.credit || 0) - cut) });
    (ev.fired = ev.fired || []).push({ rule: 'doctorsThesis', side: 'player', ids: [], data: { kind: 'spent', cut, paid: true }, seen: 'owner' });
  }
  /* The Night Nurse’s Report (batch I5): 6 sanity a use, refused when the purse cannot pay it and keep some. */
  const DELUSION = 6;
  function delusionPrice(run) { return run && run.mode === 'run' ? thesisPrice(run, DELUSION) : 0; }
  function delusionWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.collectiveDelusion) return 'No Night Nurse’s Report in this fight.';
    if (!(Engine.usesLeft(g, 'player', 'collectiveDelusion') > 0)) return 'Spent in this fight.';
    if (!Engine.mindLow(g)) return 'Only under half your sanity.';
    if (run.mode === 'run' && run.sanity <= delusionPrice(run)) return `It takes more than ${delusionPrice(run)} sanity.`;
    if (!Engine.canAction(g, 'player', 'collectiveDelusion')) return 'No revealed horror has two of your pieces beside it.';
    return null;
  }
  function seizeWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.seize) return 'No seizing in this fight.';
    if (!(Engine.usesLeft(g, 'player', 'seize') > 0)) return 'Already used this fight.';
    if (run.mode === 'run' && run.sanity < seizeCost(run)) return `It takes ${seizeCost(run)} sanity.`;
    if (!Engine.canAction(g, 'player', 'seize')) return 'Only under half sanity, on your turn, with a horror that can move.';
    return null;
  }
  function buyoffWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !(g.mods.player.buyoff > 0)) return 'Nothing is for sale in this fight.';
    if (!(Engine.usesLeft(g, 'player', 'buyoff') > 0)) return 'Already bought this fight.';
    if (run.mode === 'run' && (run.silver || 0) < buyoff(run)) return `It takes ${buyoff(run)} silver.`;
    if (!Engine.canAction(g, 'player', 'buyoff')) return 'No hidden horror left to buy.';
    return null;
  }
  /* The Dig's artefacts (js/fieldwork.js): the sanity each use costs, paid as it is used (spent). A use that would leave
   * no sanity is refused. */
  // The accessions' priced actions (docs/ACCESSIONS.md) are paid the same way: the Shelf-Mark, the Lamp, the Glass.
  const ARTEFACT_PRICE = { smokedMirror: 6, curseTablet: 3, shelfMark: 5, watchLamp: 4, followersGlass: 3 };
  /* The Twice-Told Tale (an accession): a use of the signature it gave (memo.told, the fight's) and not yet paid
   * (f.taleUsed) is the next one used, for TWICE_TOLD sanity. */
  const TWICE_TOLD = 4;
  function taleDue(run, id) {
    const f = run.fight, g = f && f.game, m = g && g.mods.player;
    if (!m || !m.twiceTold || m.twiceSig !== id) return false;
    return ((g.memo.player && g.memo.player.told) || 0) > (f.taleUsed || 0);
  }
  const taleWhy = run => (run.mode === 'run' && run.sanity <= TWICE_TOLD ? `It takes more than ${TWICE_TOLD} sanity.` : null);
  const ARTEFACT_NOT_NOW = { smokedMirror: 'Already looked this fight.', curseTablet: 'No horror to curse.', shelfMark: 'No unmoved hidden pieces to shuffle.',
    watchLamp: 'Nothing hidden to light.', followersGlass: 'No hidden horror moved last.' };
  function artefactWhy(run, id) {
    const g = run.fight && run.fight.game, R = C.RULE_NAMES[id] || id;
    if (!g || g.phase !== 'battle' || !g.mods.player[id]) return `No ${R} in this fight.`;
    if (!Engine.canAction(g, 'player', id)) return id !== 'smokedMirror' && g.uses && g.uses.player && !g.uses.player[id] ? 'Used up this fight.' : ARTEFACT_NOT_NOW[id] || 'Not now.';
    if (run.mode === 'run' && run.sanity <= ARTEFACT_PRICE[id]) return `It takes more than ${ARTEFACT_PRICE[id]} sanity.`;
    return null;
  }
  function dispatchWhy(run) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'battle' || !g.mods.player.lastDispatch) return 'No dispatch from the Runner’s Field Notes in this fight.';
    if (!Engine.canAction(g, 'player', 'dispatch')) return 'No runner’s word to act on this turn.';
    if (run.mode === 'run' && run.sanity <= dispatchCost()) return `It takes more than ${dispatchCost()} sanity.`;
    return null;
  }
  /* An action of the player's (Engine.ACTIONS: Forward!, Sleight, Prod, Steel), counted for the end card. A horror it
   * shows (a prodded trap) costs the sighting's sanity, as every sighting does. Returns the event, or null when it
   * is not allowed. (Raise goes through Run.raise, which pays its sanity.) A turn-using action (Prod) passes the
   * turn: the horrors move next. */
  /* ---------- Rites as a progression (docs/OCCULT_OVERHAUL.md section 6) ----------
   * A rite's form (0 ordinary, 1 Inscribed, 2 Forbidden; C.RITE_FORMS): the Order's Tide-Book keeps the form it was
   * inscribed in (run.riteTier); another expedition holds each improved copy as 'id:form' (run.riteForms) and reads its
   * best copy first. The Final Chapter lifts one reading a fight (a copy) one form, where the rite has one. */
  const RITE_RISERS = ['emptyGrave', 'unholyMuster'];
  function storedForm(run, id) {
    if (run.startId === 'order') return (run.riteTier && run.riteTier[id]) || 0;
    return (run.riteForms || []).reduce((n, k) => { const [a, b] = k.split(':'); return a === id ? Math.max(n, +b || 0) : n; }, 0);
  }
  const chapterDue = run => { const n = loreCount(run, 'finalChapter'), f = run.fight; return n > 0 && !!f && (f.ritesRead || 0) >= 2 && (f.chapterRead || 0) < n; };
  function riteForm(run, id) {
    const rite = C.RITES[id];
    if (!rite) return 0;
    const form = storedForm(run, id);
    return chapterDue(run) && form < (rite.forms || 0) ? form + 1 : form;
  }
  // The forms the fight's rite action reads (memo.riteForms, private to the player's side): only the rites held.
  function riteSync(run) {
    const g = run.fight && run.fight.game;
    if (!g || !g.memo || !g.memo.player) return;
    const forms = {};
    for (const id of new Set(run.ritebook || [])) { const f = riteForm(run, id); if (f) forms[id] = f; }
    if (Object.keys(forms).length) g.memo.player.riteForms = forms;
    else delete g.memo.player.riteForms;
  }
  function riteCost(run, id) {
    const lucid = mindOf(run) === 'lucid' && !(run.fight && run.fight.ritesRead);
    // The First Language: 1 less a copy, never under 1.
    const tongue = loreCount(run, 'firstLanguage');
    const cost = Math.max(tongue ? 1 : -Infinity, C.RITES[id].read - (lucid ? 1 : 0) - tongue);
    // The Salt-Stained Altar (batch I4): a soldier given up in the fight halves the next rite, rounded in your favour.
    return altarDue(run) > 0 ? Math.floor(cost / 2) : cost;
  }
  // The halvings the Salt-Stained Altar has banked in this fight (memo.saltAltar.n, written by the rule) and not yet spent.
  function altarDue(run) {
    const f = run.fight, g = f && f.game, m = g && g.memo && g.memo.player && g.memo.player.saltAltar;
    return m && g.phase === 'battle' ? Math.max(0, (m.n || 0) - (f.altarUsed || 0)) : 0;
  }

  function riteTargets(run, id) {
    const f = run.fight, g = f && f.game, rite = C.RITES[id];
    riteSync(run);
    if (run.startId === 'order' && f && (f.ritesUsed || []).includes(id)) return [];
    if (!g || !rite || !run.ritebook || !run.ritebook.includes(id) || run.sanity <= riteCost(run, id)) return [];
    if (rite.kind === 'deploy') {
      if (g.phase !== 'deploy' || !(g.mods.player.rite > (f.ritesRead || 0))) return [];
      // The Thinned Veil: read again at placement, one soldier more each time.
      if (id === 'thinnedVeil') return [{ id }];
      const room = Array.from({ length: g.cols }, (_, c) => c).filter(c => Engine.inZone(g, 'enemy', Engine.backRow(g, 'enemy'), c)).length;
      return !g.mods.player.clearedAisle && (g.armies.enemy.mine || 0) < room ? [{ id }] : [];
    }
    if (!Engine.canAction(g, 'player', 'rite')) return [];
    return Engine.ACTIONS.rite.targets(Engine.viewFor(g, 'player'), 'player', id);
  }

  /* The Order's flood counts the sanity its rites cost this fight as still held (owner, 8 Dec 2026; Engine.floodHigh):
   * the fight keeps what its readings took from the purse (g.tideCredit), less what was given back of a price later
   * (the Final Chapter's refund, the Witness Below's stake). Only the flood reads it, and only the Order has a flood. */
  function tideCredit(run, d) {
    const g = run.fight && run.fight.game;
    if (!g || !d) return;
    const n = Math.max(0, (g.tideCredit || 0) + d);
    if (n) g.tideCredit = n; else delete g.tideCredit;
  }
  function readRite(run, target) {
    const id = target && target.id;
    if (!riteTargets(run, id).some(t => JSON.stringify(t) === JSON.stringify(target))) return null;
    const f = run.fight, g = f.game, s0 = run.sanity, cost = riteCost(run, id), altar = altarDue(run) > 0;
    const form = riteForm(run, id), kept = storedForm(run, id), chapter = chapterDue(run);
    nextEvent(run);
    const ev = id === 'clearedAisle' ? clearAisle(run, form) : id === 'thinnedVeil' ? thinVeil(run) : Engine.useAction(g, 'player', 'rite', target);
    if (!ev) return null;
    if (form) ev.riteForm = form;
    if (altar) {
      f.altarUsed = (f.altarUsed || 0) + 1;
      (ev.fired ||= []).push({ rule: 'saltAltar', side: 'player', ids: [], data: { kind: 'halved', cost }, seen: 'owner' });
    }
    const idol = idolRefund(run, s0, cost), paid = cost - idol;
    if (idol) (ev.fired ||= []).push({ rule: 'gibberingIdol', side: 'player', ids: [], data: { kind: 'refund', back: idol, paid: true }, seen: 'owner' });
    const held = run.sanity;
    sanity(run, -paid, 'riteReading', 'rite:' + id);
    // What the purse actually gave (never below 0; the Last Thought's 2 back already out of it).
    tideCredit(run, Math.max(0, held - run.sanity));
    if (run.startId === 'order') (f.ritesUsed ||= []).push(id);
    // A prayer kept (the Unfinished Breviary) is read first: the rite stays in the book.
    if (f.prayers > 0) { f.prayers--; run.prayers = Math.max(0, (run.prayers || 0) - 1); }
    else if (run.startId !== 'order') {
      run.ritebook.splice(run.ritebook.indexOf(id), 1);
      // The copy read is the best one held: its form goes with it.
      if (kept) run.riteForms.splice(run.riteForms.indexOf(id + ':' + kept), 1);
    }
    f.ritesRead = (f.ritesRead || 0) + 1;
    f.sanityLost += paid;
    ev.riteSanity = paid;
    riteAfter(run, ev, id, paid, chapter, form > kept);
    if (g.phase === 'deploy') { f.ritePaidAtDeploy = (f.ritePaidAtDeploy || 0) + paid; f.ritesAtDeploy = (f.ritesAtDeploy || 0) + 1; wellSpend(run, paid); }
    else actionCosts(run, ev, s0);
    return ev;
  }

  /* After a reading (docs/OCCULT_OVERHAUL.md section 6): the Final Chapter (a form, or 2 sanity back for a rite with
   * none), the Witness Below's stake (what was paid, kept to return), the Hollow Scripture's rank, the Doctrine of the
   * Open Vein, and the Endless Verse's count. */
  function riteAfter(run, ev, id, paid, chapter, lifted) {
    const f = run.fight, g = f.game;
    if (run.stats) run.stats.readings = (run.stats.readings || 0) + 1;
    if (chapter) {
      f.chapterRead = (f.chapterRead || 0) + 1;
      if (!lifted) { sanity(run, 2, 'recovery', 'finalChapter'); ev.chapterBack = 2; tideCredit(run, -2); }
      (ev.fired ||= []).push({ rule: 'finalChapter', side: 'player', ids: [], data: { kind: lifted ? 'form' : 'refund' }, seen: 'owner' });
    }
    if (id === 'witnessBelow') f.witnessPaid = paid;
    const verse = loreCount(run, 'hollowScripture');
    if (verse && g.memo && g.memo.player) g.memo.player.scripture = (g.memo.player.scripture || 0) + verse;
    if (loreCount(run, 'endlessVerse')) {
      run.verses = (run.verses || 0) + 1;
      verseDrafts(run);
    }
  }
  // The Doctrine of the Open Vein: once a fight a copy, a payment of your own will (a spend or a rite read: Raise, Steel,
  // a seizing, a reading) of 5 or more at once in battle keeps a move without attacking or a Recon for a mutated soldier
  // of yours on the board (one group: drawing one takes the rest). Read by sanityParts, whatever the payment.
  function openVein(run, paid) {
    const f = run.fight, g = f && f.game, n = loreCount(run, 'openVein');
    if (!n || !g || g.phase !== 'battle' || paid < 5 || (f.veinOpened || 0) >= n) return;
    const list = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0 && INFO[p.type].mover && Engine.mutationsOf(p) > 0);
    if (!list.length) return;
    f.veinOpened = (f.veinOpened || 0) + 1;
    const k = 'vein' + f.veinOpened;
    g.memo.player.bank = (g.memo.player.bank || []).concat(list.map(p => ({ src: 'openVein', type: 'move', noAttack: true, by: p.id, group: k })),
      list.map(p => ({ src: 'openVein', type: 'recon', by: p.id, group: k })));
  }
  // The rite drafts (the Endless Verse, the Heretic's Gospel): three rites offered on the map, one taken free. The Order
  // is offered rites its Tide-Book lacks, and a rite it holds to inscribe one form higher.
  function riteDraft(run, key, n) {
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'rite draft', key, run.act, n));
    const ids = openIds(run, C.RITES).filter(id => C.riteOffered(run.flags, id) && (C.RITES[id].floorMin || 1) <= run.act &&
      (run.startId !== 'order' || !run.ritebook.includes(id) || storedForm(run, id) < (C.RITES[id].forms || 0))), out = [];
    while (ids.length && out.length < 3) out.push(ids.splice(Math.floor(rng() * ids.length), 1)[0]);
    return out;
  }
  /* The Dig's occult finds (docs/OCCULT_OVERHAUL.md section 8): each find kept as a fight is won holds, one time in four
   * on its own seed, a rite draft or a mutation draft as well as its relic (a mutation only where a soldier could take
   * one, else a rite), waiting on the map. The excavation's relics are unchanged. */
  function digOccult(run, f) {
    let n = 0;
    for (let i = 0; i < (f.dug || 0); i++) {
      const rng = Engine.makeRng(Engine.hashOf(f.seed, 'dig occult', i));
      if (rng() >= C.DIG_FIND.odds) continue;
      const k = run.digFound = (run.digFound || 0) + 1;
      const order = rng() < 0.5 ? ['rite', 'notes'] : ['notes', 'rite'];
      for (const kind of order) {
        const draft = kind === 'rite' ? riteDraft(run, 'dig', k) : notesDraft(run, k, 'dig').filter(id => mutationRecipients(run, id).length);
        if (!draft.length) continue;
        (run.boons ||= []).push({ kind, draft, src: 'digFind' });
        n++;
        break;
      }
    }
    return n;
  }
  /* ---------- The pacts and the minds (docs/OCCULT_OVERHAUL.md section 7) ---------- */
  // The Changed of a fight only: a 1, 2 or 3 of the Changed roles with one mutation (never one charged as it is fielded).
  function hostSoldier(run, rng) {
    const machines = (C.STARTS[run.startId] && C.STARTS[run.startId].machines) || [];
    const types = Object.keys(CHANGED_ROLES).filter(t => INFO[t] && INFO[t].mover && (INFO[t].rank || 0) <= 3 && !machines.includes(t));
    const type = types[Math.floor(rng() * types.length)] || 'runner';
    const ids = openIds(run, C.MUTATIONS).filter(id => id !== 'lidless' && C.mutationFits(id, type, run.startId, []));
    return { type, quirks: ids.length ? [ids[Math.floor(rng() * ids.length)]] : [] };
  }
  function hostOfTheFight(run, g, sev) {
    const f = run.fight, fx = effects(run).run;
    const n = pactCount(run, 'borrowedRegiment') + (run.sanity * 2 < run.maxSanity ? fx.darkAssembly || 0 : 0);
    if (!n || g.mods.player.doorThatCloses) return;
    const rng = Engine.makeRng(Engine.hashOf(f.seed, 'host of the fight'));
    const ids = [];
    for (let i = 0; i < n; i++) {
      const id = Engine.enterPiece(g, 'player', Object.assign({ temp: true, id: 'phost' + i }, hostSoldier(run, rng)), { rng });
      if (!id) break;
      ids.push(id);
    }
    if (ids.length) sev.fired.push({ rule: 'hostOfTheFight', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
  }
  /* The Watch's cache (its track; docs/EXPEDITION_AUDIT.md): for each CACHE salvage held as the battle begins (the
   * salvage is kept), a hidden Bell Snare of this fight only enters on your setup rows, back row first, where a square
   * is free (never past the Barracks Door). It counts in your army, as every piece that enters does. */
  function watchCache(run, g, sev) {
    const per = effects(run).run.cache || 0;
    if (!per || g.mods.player.doorThatCloses) return;
    const n = Math.min(Engine.MANY, Math.floor((run.trapParts || 0) / per));
    if (!n) return;
    const rng = Engine.makeRng(Engine.hashOf(run.fight.seed, 'watch cache'));
    const ids = [];
    for (let i = 0; i < n; i++) {
      const id = Engine.enterPiece(g, 'player', { id: 'pcache' + i, type: 'mine', quirks: ['bellSnare'], temp: true }, { rng });
      if (!id) break;
      ids.push(id);
    }
    if (ids.length) sev.fired.push({ rule: 'cache', side: 'player', ids, data: { n: ids.length }, seen: 'owner' });
    run.fight.cached = ids.length;
  }
  // As the battle begins: the Clear Flame (Lucid: a Recon for your 2s, a copy each), the Circle Below (your trap
  // nearest the horrors keeps a free step a copy), the Whispering Dark (under half already).
  function mindsAtStart(run, g, sev) {
    const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0), bank = [];
    const flame = mindOf(run) === 'lucid' ? loreCount(run, 'clearFlame') : 0;
    const twos = mine.filter(p => INFO[p.type].mover && INFO[p.type].rank === 2);
    if (flame && twos.length) {
      // One counted group: each of the flame's copies is one choice of a 2 (js/revisions.js drop).
      bank.push(...twos.map(p => Object.assign({ src: 'clearFlame', type: 'recon', by: p.id, group: 'flame' }, flame > 1 ? { n: flame } : {})));
      sev.fired.push({ rule: 'clearFlame', side: 'player', ids: twos.map(p => p.id), data: { n: flame }, seen: 'owner' });
    }
    const circle = pactCount(run, 'circleBelow');
    const trap = circle ? mine.filter(p => p.type === 'mine').sort((a, b) => a.r - b.r || Math.abs(a.c - (g.cols - 1) / 2) - Math.abs(b.c - (g.cols - 1) / 2) || a.c - b.c)[0] : null;
    if (trap) {
      bank.push({ src: 'circleBelow', type: 'step', free: true, by: trap.id, n: circle });
      sev.fired.push({ rule: 'circleBelow', side: 'player', ids: [trap.id], data: { n: circle }, seen: 'owner' });
    }
    if (bank.length) g.memo.player.bank = (g.memo.player.bank || []).concat(bank);
    whisper(run, sev);
  }
  // The Whispering Dark (a relic): the first time in a fight your sanity is under half (as the battle begins or after any
  // change), your mutated soldiers keep a move without attacking, a copy each (one choice for all). Once a fight.
  function whisper(run, sev) {
    const f = run.fight, g = f && f.game;
    if (!g || g.phase !== 'battle' || f.whispered || !(run.sanity * 2 < run.maxSanity)) return;
    const n = effects(run).run.whisperingDark || 0;
    if (!n) return;
    f.whispered = true;
    const list = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0 && INFO[p.type].mover && Engine.mutationsOf(p) > 0);
    if (!list.length) return;
    // One counted group: each copy is one choice among the mutated soldiers (js/revisions.js drop).
    g.memo.player.bank = (g.memo.player.bank || []).concat(list.map(p => Object.assign({ src: 'whisperingDark', type: 'move', noAttack: true, by: p.id, group: 'whisper' }, n > 1 ? { n } : {})));
    if (sev) sev.fired.push({ rule: 'whisperingDark', side: 'player', ids: list.map(p => p.id), data: { n }, seen: 'owner' });
  }
  // The gifts a master leaves, waiting on the map, a copy each: the Heretic's Gospel (a rite), the Endless Muster (a
  // recruit), the Flesh Covenant (a mutation), the Unseen Patron (a relic). Never after the last master.
  function masterBoons(run) {
    if (run.mode !== 'run' || run.act >= C.ACTS.length) return;
    const boons = run.boons ||= [];
    for (let i = 0; i < loreCount(run, 'hereticsGospel'); i++) { const draft = riteDraft(run, 'gospel', i); if (draft.length) boons.push({ kind: 'rite', draft, src: 'hereticsGospel' }); }
    for (let i = 0; i < pactCount(run, 'endlessMuster'); i++) { const offers = unitOffers(run, 3, ABILITY_CHANCE.reward); if (offers.length) boons.push({ kind: 'recruit', offers, src: 'endlessMuster' }); }
    for (let i = 0; i < pactCount(run, 'fleshCovenant'); i++) { const draft = notesDraft(run, i, 'covenant'); if (draft.length) boons.push({ kind: 'notes', draft, src: 'fleshCovenant' }); }
    for (let i = 0; i < pactCount(run, 'unseenPatron'); i++) {
      const draft = [];
      for (let k = 0; k < 3; k++) { const id = relicDraw(run, 'lane', { not: draft }); if (id) draft.push(id); }
      if (draft.length) boons.push({ kind: 'relic', draft, src: 'unseenPatron' });
    }
  }
  // The gifts of a new floor, for the pacts kept at the stair: the Choir Below (a rite), the Last Covenant (a mutation
  // lent for the floor).
  function floorBoons(run) {
    const boons = run.boons ||= [];
    for (let i = 0; i < pactCount(run, 'choirBelow'); i++) { const draft = riteDraft(run, 'choir', i); if (draft.length) boons.push({ kind: 'rite', draft, src: 'choirBelow' }); }
    for (let i = 0; i < pactCount(run, 'lastCovenant'); i++) { const draft = notesDraft(run, i, 'lastCovenant'); if (draft.length) boons.push({ kind: 'covenant', draft, src: 'lastCovenant', floor: run.act }); }
  }
  // A new floor: what the Last Covenant lent is taken back, and its unclaimed drafts lapse.
  function covenantEnds(run) {
    for (const u of run.army || []) if (u.lent) { u.quirks = u.quirks.filter(q => !u.lent.includes(q)); delete u.lent; }
    // A covenant's draft and the Floor-Plan's room are a floor's own: both lapse at its stair.
    if (run.boons) run.boons = run.boons.filter(b => (b.kind !== 'covenant' && b.kind !== 'plan') || b.floor >= run.act);
  }
  // The Endless Verse: every third reading of the descent, a draft; one a floor a copy (the rest wait).
  function verseDrafts(run) {
    const n = loreCount(run, 'endlessVerse');
    if (!n || run.mode !== 'run') return;
    const given = (run.verseGiven ||= { n: 0, floor: {} });
    while (Math.floor((run.verses || 0) / 3) > given.n && (given.floor[run.act] || 0) < n) {
      const draft = riteDraft(run, 'verse', given.n);
      if (!draft.length) break;
      given.n++;
      given.floor[run.act] = (given.floor[run.act] || 0) + 1;
      (run.boons ||= []).push({ kind: 'rite', draft, src: 'endlessVerse' });
    }
  }
  // Take a rite free (a draft's pick): into the book, or, for the Order, one form higher in the Tide-Book.
  function giveRite(run, id) {
    if (run.startId === 'order' && run.ritebook.includes(id)) {
      const next = storedForm(run, id) + 1;
      if (next > (C.RITES[id].forms || 0)) return false;
      (run.riteTier ||= {})[id] = next;
      return true;
    }
    run.ritebook.push(id);
    return true;
  }

  /* The Thinned Veil (an ordinary deploy rite; docs/ACCESSIONS.md): as the fight begins, the soldiers of your front row
   * nearest its centre (two, and one more each reading again) step out onto the middle row ahead, where it is open: never
   * a runner, a trap or the Volume (Engine.veilStep). The step is taken as the fight begins, on the placement you leave. */
  function thinVeil(run) {
    const f = run.fight;
    f.veil = (f.veil || 0) + (f.veil ? 1 : 2);
    return { side: 'player', action: 'rite', fired: [{ rule: 'thinnedVeil', side: 'player', ids: [], data: { kind: 'read', n: f.veil }, seen: 'owner' }], reveals: [], notes: [] };
  }
  function veilSteps(run, g, sev) {
    const f = run.fight;
    if (!f.veil) return;
    const ids = Engine.veilStep(g, 'player', f.veil);
    // Everyone sees them step out: each is a mover, and a disguise as something that cannot move (a trap's face, the
    // Volume's) cannot hold through the step, as on any move (unless disguises hold).
    for (const id of ids) {
      const p = Engine.byId(g, id);
      if (!p) continue;
      p.moved = true;
      if (p.mask && !g.mods.player.masksHold && !(INFO[p.mask] && INFO[p.mask].mover)) {
        p.mask = null;
        sev.notes.push({ kind: 'maskBroken', id: p.id, why: 'move' });
      }
    }
    sev.fired.push({ rule: 'thinnedVeil', side: 'player', ids, data: { kind: 'stepped', n: ids.length }, seen: 'all' });
  }

  function clearAisle(run, form) {
    const f = run.fight, g = f.game, pm = g.mods.player, plan = g.aiPlan;
    commitSetupMemory(run);   // this rite pays now and its effect belongs to this arranged host
    const rng = Engine.makeRng(Engine.hashOf(f.seed, 'cleared aisle'));
    const view = Engine.viewFor(g, 'enemy');
    const setup = AI.chooseHorrorSetup(view, 'enemy', rng, {
      classic: !!run.aiLegacy, layouts: C.HORROR_LAYOUTS, floor: run.act, skill: f.skill,
      opp: view.armies.player, oppMods: view.mods.player, temper: plan && plan.temper, memo: setupMemo(run),
      wall: f.wall, spreadTraps: !!pm.survey, avoid: Engine.turnsEyes(pm) ? AI.eyeAvoid(view, 'enemy') : null,
      clearFront: true,
    });
    Engine.placeArmy(g, 'enemy', setup.layout);
    if (g.turned) g.turned.ids = {};
    markTurncoats(run, g);
    g.aiPlan = AI.planOf(Engine.viewFor(g, 'enemy'), 'enemy', setup);
    if (g.aiPlan && plan) {
      g.aiPlan.temper = plan.temper;
      if (plan.mirror) g.aiPlan.mirror = true;
    }
    pm.clearedAisle = true;
    g.deployChoices.player = g.deployChoices.player.filter(choice => choice.id !== 'scout');
    // Its forms: a sapper of yours (the one nearest the horrors) keeps a free step for your first turn; Forbidden, an
    // attack for later in the fight as well.
    const sapper = form ? g.pieces.filter(p => p.owner === 'player' && p.alive && p.type === 'sapper' && p.r >= 0)
      .sort((a, b) => a.r - b.r || a.c - b.c)[0] : null;
    if (sapper) {
      g.memo.player.bank = (g.memo.player.bank || []).concat([{ src: 'clearedAisle', type: 'step', free: true, by: sapper.id, until: 0 }],
        form >= 2 ? [{ src: 'clearedAisle', type: 'strike', attackOnly: true, optional: true, standDown: true, by: sapper.id }] : []);
    }
    return { side: 'player', action: 'rite', fired: [{ rule: 'clearedAisle', side: 'player', ids: sapper ? [sapper.id] : [], data: form ? { form } : {}, seen: 'all' }], reveals: [], notes: [] };
  }

  function catalogThreshold(run, key, added, threshold) {
    const tally = run.catalogTally ||= {};
    const count = (tally[key] || 0) + added;
    tally[key] = count % threshold;
    return Math.floor(count / threshold);
  }
  function oweCatalog(run, key, amount) {
    if (!amount) return;
    const owed = run.catalogOwed ||= {};
    owed[key] = Math.min(Engine.MANY, (owed[key] || 0) + amount);
  }

  function useAction(run, id, target) {
    if (id === 'rite') return readRite(run, target);
    const g = run.fight && run.fight.game;
    if (!g) return null;
    // Steel's price is the run's: refused when the sanity is not there, paid when it is used (the Mourner feels it).
    if (id === 'steel' && steelWhy(run)) return null;
    if (id === 'dispatch' && dispatchWhy(run)) return null;
    if (id === 'overhaul' && overhaulWhy(run)) return null;
    if (id === 'seize' && seizeWhy(run)) return null;
    if (id === 'buyoff' && buyoffWhy(run)) return null;
    if (id === 'authorise' && authoriseWhy(run)) return null;
    if (id === 'omniscientEye' && omniscientWhy(run)) return null;
    if (ARTEFACT_PRICE[id] && artefactWhy(run, id)) return null;
    if (id === 'otherVoice' && otherVoiceWhy(run)) return null;
    if (id === 'collectiveDelusion' && delusionWhy(run)) return null;
    const tale = taleDue(run, id);
    if (tale && taleWhy(run)) return null;
    // The prices are read before the action: credit the Thesis writes from what the action shows is for the next one.
    const seize0 = id === 'seize' ? [seizeBase(run), seizeCost(run)] : null;
    const delusion0 = id === 'collectiveDelusion' ? delusionPrice(run) : 0;
    const steeled = Engine.steeled(g, 'player'), s0 = run.sanity;
    const aliveFoes = new Set(g.pieces.filter(p => p.owner === 'enemy' && p.alive).map(p => p.id)), tk = (g.moves && g.moves.player) || 0;
    purse(run);
    nextEvent(run);
    const ev = Engine.useAction(g, 'player', id, target === undefined ? null : target);
    if (!ev) return null;
    ev.occultSanity = 0; occultPrices(run, ev);
    // A turn-using action (Prod) ends the turn, and an armed Steel lapses with it: the report says so.
    if (steeled && !Engine.steeled(g, 'player')) ev.steelSpent = 'turn';
    if (id === 'steel' && run.mode === 'run') {
      const cost = steelCost(run);
      if (cost) { sanity(run, -cost, 'spend', 'steel'); }
      ev.steelSanity = cost;
      run.fight.steels = (run.fight.steels || 0) + 1; run.fight.steelPaid = (run.fight.steelPaid || 0) + cost;
    }
    if (id === 'overhaul' && run.mode === 'run') {
      const cost = overhaulCost(run), back = tollBack(run, cost);
      run.parts = (run.parts || 0) - (cost - back); ev.partsSpent = cost - back;
      if (back) ev.fired.push({ rule: 'tollReturning', side: 'player', ids: typeof target === 'string' ? [target] : [], data: { kind: 'parts', back, cost, paid: true }, seen: 'owner' });
    }
    if (id === 'dispatch' && run.mode === 'run') {
      const cost = dispatchCost();
      sanity(run, -cost, 'spend', 'dispatch'); ev.dispatchSanity = cost;
      run.fight.dispatches = (run.fight.dispatches || 0) + 1; run.fight.sightPaid = (run.fight.sightPaid || 0) + cost;
    }
    if (id === 'seize' && run.mode === 'run') {
      const cost = seize0[1];
      thesisTake(run, seize0[0] - cost, ev);
      if (cost) sanity(run, -cost, 'spend', 'seize');
      ev.seizeSanity = cost;
    }
    if (id === 'collectiveDelusion' && run.mode === 'run') {
      thesisTake(run, DELUSION - delusion0, ev);
      if (delusion0) sanity(run, -delusion0, 'spend', 'collectiveDelusion');
      ev.delusionSanity = delusion0; run.fight.sanityLost = (run.fight.sanityLost || 0) + delusion0;
    }
    if (id === 'buyoff' && run.mode === 'run') { silver(run, -buyoff(run), 'buyoff'); ev.silverSpent = buyoff(run); }
    // The Crooked Purse (batch I3) reads what each bribe cost, by the bought piece (memo.bribes, yours alone).
    if (id === 'buyoff' && run.mode === 'run' && g.mods.player.crookedPurse) {
      const b = (ev.fired || []).find(e => e.rule === 'buyoff' && e.side === 'player' && e.ids && e.ids.length);
      if (b) { const mm = g.memo.player ||= {}; mm.bribes = Object.assign({}, mm.bribes, { [b.ids[0]]: buyoff(run) }); }
    }
    // The Many-Pupilled Glass Eye: its price replaces every sighting's (docs/RELIC_CATALOG.md batch D).
    if (ARTEFACT_PRICE[id] && run.mode === 'run') { const cost = ARTEFACT_PRICE[id]; sanity(run, -cost, 'spend', id); ev.artefactSanity = cost; run.fight.sanityLost = (run.fight.sanityLost || 0) + cost; }
    if (id === 'omniscientEye' && run.mode === 'run') { const cost = omniscientPrice(run); sanity(run, -cost, 'spend', 'omniscientEye'); ev.omniscientSanity = cost; ev.freeSights = true; run.fight.sanityLost = (run.fight.sanityLost || 0) + cost; }
    if (id === 'cursedExchange' && run.mode === 'run') {
      const given = (g.memo.player.exchange && g.memo.player.exchange.given) || [], uid = given[given.length - 1], u = run.army.find(x => x.uid === uid);
      if (u && run.army.filter(x => INFO[x.type].mover).length > 1) {
        removeUnit(run, uid);
        if (Array.isArray(run.lineup)) run.lineup = run.lineup.filter(x => x !== uid);
        ev.exchangeGiven = u.type;
      }
    }
    if (id === 'otherVoice' && run.mode === 'run') { sanity(run, -OTHER_VOICE, 'spend', 'otherVoice'); ev.voiceSanity = OTHER_VOICE; run.fight.sanityLost = (run.fight.sanityLost || 0) + OTHER_VOICE; }
    // The Twice-Told Tale: a use it gave is paid as it is used (counted with the action's other prices).
    if (tale) {
      run.fight.taleUsed = (run.fight.taleUsed || 0) + 1;
      if (run.mode === 'run') { sanity(run, -TWICE_TOLD, 'spend', 'twiceTold'); wellSpend(run, TWICE_TOLD); ev.taleSanity = TWICE_TOLD; ev.occultSanity = (ev.occultSanity || 0) + TWICE_TOLD; run.fight.sanityLost = (run.fight.sanityLost || 0) + TWICE_TOLD; }
    }
    actionCosts(run, ev, s0);
    noteDeeds(run, ev, aliveFoes, tk, id);
    return ev;
  }
  function actionCosts(run, ev, s0) {
    planShuffled(run.fight && run.fight.game, ev);
    // Seize's price is a loss of sanity like Steel's (the expedition corrections' flag: the grief masters feel it, and the
    // report shows it); without the flag it is paid as before, unreported.
    const g = run.fight && run.fight.game, seize = g && Engine.flagOn(g, 'player', 'expeditionFixes') ? ev.seizeSanity || 0 : 0;
    const res = { reveals: [], sanityLoss: (ev.steelSanity || 0) + (ev.dispatchSanity || 0) + (ev.riteSanity || 0) + (ev.omniscientSanity || 0) + (ev.voiceSanity || 0) + (ev.delusionSanity || 0) + (ev.occultSanity || 0) + seize };
    wellSpend(run, (ev.steelSanity || 0) + (ev.dispatchSanity || 0) + (ev.riteSanity || 0) + (ev.omniscientSanity || 0) + (ev.voiceSanity || 0) + (ev.delusionSanity || 0) + (ev.seizeSanity || 0));
    applyRevealCosts(run, ev.reveals, res, ev.freeSights);
    fleshLedger(run, ev, res);
    ev.sanityLoss = res.sanityLoss;
    catalogPay(run, ev);
    treat(run, ev);
    commit(run, ev);
    for (const e of ev.fired || []) if (e.rule === 'demolish' && e.side === 'player' && e.data && e.data.at) digAt(run, ev, e.data.at[0], e.data.at[1]);
    // The Pencilled Plan (batch I2): a shelf moved carries its buried find with it, still unknown to anyone.
    for (const e of ev.fired || []) if (e.rule === 'movingEarth' && e.side === 'player' && e.data && e.data.kind === 'moved' && run.fight && run.fight.buried) {
      const x = run.fight.buried.find(b => b[0] === e.data.from[0] && b[1] === e.data.from[1]);
      if (x) { x[0] = e.data.to[0]; x[1] = e.data.to[1]; }
    }
    houseDrains(run, ev, ev, s0);
    grieve(run, ev);
    mourn(run, ev);
    tally(run, ev.fired);
  }
  /* The Dig's buried finds (docs/EXPEDITIONS.md): n squares of shelving or water in the middle rows (never an Eye)
   * hide a find each, unknown to anyone; a square dug out (Pick and shovel) or tunnelled under uncovers its find,
   * kept if the fight is won. The count is shown; the squares are not. */
  function buryFinds(run, g, n) {
    const sq = [];
    for (let r = g.deployRows; r < g.rows - g.deployRows; r++) for (let c = 0; c < g.cols; c++)
      if (Engine.isLake(g, r, c) && !(g.eyes || []).some(([er, ec]) => er === r && ec === c)) sq.push([r, c]);
    const out = [];
    while (out.length < n && sq.length) out.push(sq.splice(Math.floor(rand(run) * sq.length), 1)[0]);
    return out;
  }
  function digAt(run, ev, r, c) {
    const f = run.fight;
    if (!f || !f.buried) return;
    const i = f.buried.findIndex(x => x[0] === r && x[1] === c);
    if (i < 0) return;
    f.buried.splice(i, 1);
    f.dug = (f.dug || 0) + 1;
    ev.dug = (ev.dug || 0) + 1;
    // The Surveyor's Journal (batch I2): 3 sanity a copy for each find uncovered, as it is uncovered (won or not).
    const k = effects(run).run.surveyorsJournal || 0;
    if (k && run.mode === 'run') {
      const before = run.sanity;
      sanity(run, Math.min(Engine.MANY, 3 * k), 'recovery', 'surveyorsJournal');
      (ev.fired = ev.fired || []).push({ rule: 'surveyorsJournal', side: 'player', ids: [], data: { sanity: run.sanity - before, paid: true }, seen: 'owner' });
    }
  }
  /* The Dig's artefacts (docs/EXPEDITION_AUDIT.md): a find kept as a fight is won is an artefact ARTEFACT_ODDS of the time,
   * on its own seed (so the run's other draws keep their order), chosen among those another copy would change (by the
   * offer's weights: a copy held fades it, one at its stack's max is never dealt); otherwise, or with none left, the
   * uncommon relic it always was. Returns the relic id given, or null. */
  const ARTEFACT_ODDS = 1 / 3;
  function artefactFor(run, f, i) {
    const rng = Engine.makeRng(Engine.hashOf(f.seed, 'artefact', i, run.act || 1));
    if (rng() >= ARTEFACT_ODDS) return null;
    const w = {};
    for (const id of Object.keys(C.RELICS)) if (C.RELICS[id].artefact && relicOpen(run, C.RELICS[id])) { const x = relicWeight(run, id); if (x > 0) w[id] = x; }
    const ids = Object.keys(w);
    if (!ids.length) return null;
    let t = rng() * ids.reduce((a, id) => a + w[id], 0), id = ids[ids.length - 1];
    for (const x of ids) { t -= w[x]; if (t < 0) { id = x; break; } }
    return acquireQuietly(run, id);
  }
  /* The Archaeologist’s Monograph (batch I2): each find kept as a fight is won costs FOLLY_PRICE sanity, counted as spent (the
   * Hathorne Hill Well). A find whose price would leave no sanity is left in the spoil, never taken: the descent is never
   * lost to a find. */
  const FOLLY_PRICE = 3;
  /* Committal's price (the Asylum): C.SANITY.committal for each horror that turns: at once, or (the committalConsent
   * flag) when you authorise it. An offer, a lapse or a refusal costs nothing. */
  /* The mutations' sanity in a fight, after each move or action (js/occult.js): the Unseen Mouth's meal returns its 3;
   * a Borrowed Skin that has come off (the soldier shown, its face gone or changed, or fallen) costs its 2. */
  function fleshLedger(run, ev, res) {
    if (run.mode !== 'run' || !run.fight || !run.fight.game) return;
    const g = run.fight.game;
    riteLedger(run, ev);
    for (const e of ev.fired || []) if (e.rule === 'unseenMouth' && e.side === 'player' && e.data && e.data.kind === 'mouth') {
      const before = run.sanity;
      sanity(run, C.MUTATIONS.unseenMouth.mouth, 'recovery', 'unseenMouth');
      e.data.amount = run.sanity - before;
    }
    const skin = g.memo && g.memo.player && g.memo.player.wornSkin;
    if (!skin) return;
    for (const id of Object.keys(skin)) {
      const p = Engine.byId(g, id);
      if (p && p.alive && !p.revealed && p.mask === skin[id]) continue;
      const rest = Object.assign({}, g.memo.player.wornSkin);
      delete rest[id];
      g.memo.player.wornSkin = rest;
      const cost = Math.min(C.MUTATIONS.borrowedSkin.skin, Math.max(0, run.sanity));
      if (!cost) continue;
      sanity(run, -cost, 'mutation', 'borrowedSkin');
      res.sanityLoss = (res.sanityLoss || 0) + cost; run.fight.sanityLost += cost;
      (ev.fired ||= []).push({ rule: 'borrowedSkin', side: 'player', ids: [id], data: { kind: 'torn', cost }, seen: 'owner' });
    }
  }
  /* The rites' and their lore's sanity in a fight (docs/OCCULT_OVERHAUL.md section 6): the Witness Below's right guess
   * returns what was paid for it and 2 more; the Book of the Unchanged returns 2 a copy, once a fight, when a soldier with
   * no mutation destroys a horror. */
  function riteLedger(run, ev) {
    const f = run.fight;
    for (const e of ev.fired || []) if (e.rule === 'witnessBelow' && e.side === 'player' && e.data && e.data.kind === 'witness' && !e.data.paid) {
      e.data.paid = true;
      if (!e.data.right) continue;
      const back = (f.witnessPaid || 0) + 2;
      sanity(run, back, 'recovery', 'witnessBelow');
      tideCredit(run, -(f.witnessPaid || 0));
      e.data.back = back;
    }
    const unchanged = loreCount(run, 'bookUnchanged');
    const a = ev.attack, p = a && ev.side === 'player' && Engine.byId(f.game, ev.pieceId || (ev.move && ev.move.pieceId));
    if (unchanged && a && !f.unchangedPaid && (a.result === 'attacker' || a.result === 'capture') && p && p.owner === 'player' && !p.temp && INFO[p.type].mover && !Engine.mutationsOf(p)) {
      f.unchangedPaid = true;
      sanity(run, 2 * unchanged, 'recovery', 'bookUnchanged');
      (ev.fired ||= []).push({ rule: 'bookUnchanged', side: 'player', ids: [p.id], data: { back: 2 * unchanged }, seen: 'owner' });
    }
  }
  function commit(run, ev) {
    if (run.mode !== 'run') return;
    const n = (ev.fired || []).filter(e => (e.rule === 'committal' || e.rule === 'authorise') && e.side === 'player' && (!e.data || !e.data.kind || e.data.kind === 'committal')).length;
    if (!n) return;
    // The Doctor's Thesis takes its credit off the price (batch I5).
    const base = n * C.SANITY.committal, cost = thesisPrice(run, base);
    thesisTake(run, base - cost, ev);
    if (!cost) return;
    sanity(run, -cost, 'spend', 'committal'); ev.sanityLoss = (ev.sanityLoss || 0) + cost; run.fight.sanityLost += cost;
  }
  /* Treatment (the Asylum's track): each horror destroyed while held returns C.SANITY.treatment. */
  function treat(run, ev) {
    if (run.mode !== 'run') return;
    const n = (ev.fired || []).filter(e => e.rule === 'treatment' && e.side === 'player').length;
    if (!n) return;
    const gain = n * C.SANITY.treatment;
    sanity(run, gain, 'recovery', 'treatment'); ev.treated = gain;
  }

  /* ---------- The sanity pass (docs/SANITY.md): the mind, the toll and the house's drains ---------- */
  /* The state of mind (docs/SANITY.md 4): 'lucid' at or above C.SANITY.lucid of the limit and at least lucidMin,
   * 'shaken' under C.SANITY.shaken of it, 'broken' at zero, 'steady' between. Only in a descent ('steady' elsewhere). */
  function mindOf(run) {
    if (!run || run.mode !== 'run') return 'steady';
    const n = run.sanity, m = run.maxSanity;
    if (!(n > 0)) return 'broken';
    if (n < m * C.SANITY.shaken) return 'shaken';
    if (n >= m * C.SANITY.lucid && n >= C.SANITY.lucidMin) return 'lucid';
    return 'steady';
  }
  /* The Listeners of theirs standing (their living seers, hidden or shown: the army column prints the count). */
  const listenersOf = g => g.pieces.filter(p => p.owner === 'enemy' && p.alive && p.type === 'seer').length;
  /* What one of your pieces costs when it falls now, before the rout (the Listeners included): for the cards. Split
   * (tollParts) into the ordinary toll (the expedition's reading, less the Unshaken) and the supernatural drawback on
   * top of it (a mutation's grief, once a piece however many it carries; the Returned's extra), for the accounts. */
  function tollParts(run, type, quirks, admitted, repeat) {
    const base = admitted ? C.SANITY.toll[type] || 0 : C.tollOf(run.startId, type);
    const g = run.fight?.game;
    const relief = quirks.includes('unshaken') ? Engine.quirkN(g || { mods: { player: effects(run).mods } },
      { owner: 'player', type, quirks }, 'unshaken') : 0;
    // The Returned (a flagged tide-mark, js/expansions.js): its fall costs 1 sanity more for each copy.
    const returned = quirks.includes('theReturned') ? Engine.quirkN(g || { mods: { player: Object.assign({ [Engine.flagKey('theReturned')]: flagsOfRun(run).indexOf('theReturned') >= 0 ? 1 : 0 }, effects(run).mods) } }, { owner: 'player', type, quirks }, 'theReturned') : 0;
    // A mutation's grief: one for any mutated soldier, however many it carries, and each mutation's own on top (Second
    // Heart's only on the fall it returns from: its first in the fight, repeat false).
    const own = quirks.reduce((n, q) => n + (C.MUTATIONS[q] && C.MUTATIONS[q].grief && !(C.MUTATIONS[q].griefOnce && repeat) ? C.MUTATIONS[q].grief : 0), 0);
    // The Mindless Host takes 1 a copy off the standard grief (never a mutation's own, nor the ordinary toll).
    const host = run && run.mode === 'run' ? effects(run).run.mindlessHost || 0 : 0;
    return { base: Math.max(0, base - relief), mutation: returned + own + (quirks.some(q => C.MUTATIONS[q]) ? Math.max(0, C.MUTATION.grief - host) : 0) };
  }
  function unitToll(run, type, quirks, admitted) { const t = tollParts(run, type, quirks, admitted); return t.base + t.mutation; }
  function tollNow(run, type, quirks = [], admitted) {
    if (!run || run.mode !== 'run') return 0;
    const g = run.fight && run.fight.game;
    // The Quiet Mind waives the ordinary toll, never a mutation's grief (docs/OCCULT_OVERHAUL.md, Milestone 4).
    const tp = tollParts(run, type, quirks, admitted);
    const toll = g && g.memo && g.memo.player.quietMind ? tp.mutation : tp.base + tp.mutation;
    return toll + (type !== 'mine' && g && g.pieces ? C.listenerCharge(listenersOf(g)) : 0);
  }
  /* The turn cycle an event belongs to: your turn and the horrors' reply to it share one number (the count of your
   * turns begun; an earned action never moves it). Broken's fear reads it (once a cycle). */
  const cycleOf = g => ((g.moves && g.moves.player) || 0) - (g.turn === 'enemy' ? 1 : 0);
  /* The casualties a fight counts toward the rout, the roll call and Haunts: each soldier once, however often it falls
   * and rises again (docs/SANITY.md 23). */
  const casualtiesOf = f => (f.distinctFallen || f.fellUnits || []).length;
  /* The fight's casualty accounts (docs/SANITY.md section 23; reports only, no rule reads them): falls, the distinct
   * soldiers fallen, repeated falls, the fallen stood up again (restored), the vessels given up (sacrificed),
   * attacks drawn back from a loss (prevented); the soldiers down at the end and the temporary pieces are counted
   * as the fight ends (endFight). */
  const casualtyBook = f => f.casualtyBook ||= { falls: 0, distinct: 0, repeats: 0, restored: 0, sacrificed: 0, prevented: 0 };
  /* The house's drains on one event (a move, an action, the fight's start), charged into res.sanityLoss so the grief
   * masters feel them as one loss, and the fear of a Broken mind (s0: the sanity before the event).
   * - The toll (docs/SANITY.md 5): each piece of yours newly fallen (on either side's move; an ordeal's fall too; never
   *   the Hymn's vessel) costs its toll by printed kind (C.tollOf: the expedition's reading), plus the rout past a
   *   quarter and past half of the field and C.SANITY.listener for each Listener of theirs standing (never on a trap).
   *   The Order owes it at the fight's end instead (the tide's due: fallOrder). Paid even from the last point.
   *   The rout counts soldiers, not falls (docs/SANITY.md 23): a soldier's repeated fall pays its toll, its Listeners
   *   and the surcharge already reached, and moves no line; the Listeners add at most C.SANITY.listenerCap a fall.
   * - The stare (6.1, 6.2): each open Eye, and each shown Cyclops, the stare rule says stared as your turn ended.
   * - A master's wake (6.4): C.SANITY.wake by floor, when the wake rule fires.
   * The parts are paid as one change of sanity and recorded by class (sanityParts). */
  function houseDrains(run, ev, res, s0) {
    const f = run.fight, g = f && f.game;
    if (!g || run.mode !== 'run' || !(f.field > 0)) return;
    if (s0 == null) s0 = run.sanity;
    const fx = effects(run), act = Math.max(1, Math.min(C.SANITY.wake.length, run.act || 1));
    const book = casualtyBook(f);
    f.down = Array.isArray(f.down) ? f.down : [];
    const newlyDown = [];
    for (const p of g.pieces) {
      if (p.owner !== 'player' || !p.unit || p.unit === 'tome') continue;
      const i = f.down.indexOf(p.id);
      if (p.alive && i >= 0) { f.down.splice(i, 1); book.restored++; }
      else if (!p.alive && i < 0) { f.down.push(p.id); newlyDown.push(p); }
    }
    // Engine events include every fall in order, even when the fallen piece immediately rose again.
    const all = ev.casualties || newlyDown;
    const fresh = all.filter(p => p.fallCause !== 'hymn');
    book.sacrificed += all.length - fresh.length;
    // A piece that fell in this event and already stands again was restored at once (it never entered f.down).
    if (ev.casualties) book.restored += fresh.filter(p => { const q = Engine.byId(g, p.id); return q && q.alive; }).length;
    let lost = 0;
    const paid = { toll: 0, mutation: 0, rout: 0, listener: 0, house: 0, master: 0 };
    const listeners = fresh.length ? listenersOf(g) : 0;
    if (!f.distinctFallen) f.distinctFallen = (f.fellUnits || []).slice();
    for (const p of fresh) {
      f.falls = (f.falls || 0) + 1;
      book.falls++;
      // The soldiers of the roster that fell in this fight, each once (the revised catalog's Will on the Casualty List and Ledger).
      const fp = Engine.byId(g, p.id);
      if (fp && fp.unit && fp.unit !== 'tome' && !(f.fellUnits ||= []).includes(fp.unit)) f.fellUnits.push(fp.unit);
      // A casualty is a soldier: the first fall of each in the fight is a qualifying casualty, the rest repeats.
      const who = (fp && fp.unit) || p.id, seenBefore = (f.casualtyKeys ||= []).includes(who);
      if (seenBefore) book.repeats++; else { f.casualtyKeys.push(who); book.distinct++; }
      if (!f.distinctFallen.includes(who)) f.distinctFallen.push(who);
      // The Vessel (a flagged tide-mark, js/expansions.js): its first fall in a fight returns 2 sanity a copy.
      if (p.quirks && p.quirks.includes('theVessel') && !(f.vessels || []).includes(p.id)) {
        f.vessels = (f.vessels || []).concat([p.id]);
        const back = 2 * Engine.quirkN(g, p, 'theVessel');
        if (back) { sanity(run, back, 'recovery', 'theVessel'); ev.vessel = (ev.vessel || 0) + back; }
      }
      const tp0 = tollParts(run, p.type, p.quirks, p.admitted, seenBefore);
      const tp = g.memo.player.quietMind ? { base: 0, mutation: tp0.mutation } : Object.assign({}, tp0);
      let rout = p.type === 'mine' ? 0 : C.routOf(f.distinctFallen.length, f.field);
      let listen = p.type === 'mine' ? 0 : C.listenerCharge(listeners);
      // The rites' reliefs (docs/OCCULT_OVERHAUL.md section 6): the Quiet Mind's forms (the rout or the Listeners 1
      // less once a fight; one mutation's grief forgiven once a fight) and the Book of Returning (a soldier a rite stood
      // up costs 2 less a copy on its next fall, its toll and grief first; never the rout or the Listeners).
      const qt = g.memo.player.quietMind ? g.memo.player.quietTier || 0 : 0;
      if (qt >= 2 && !f.quietGrief && tp.mutation > 0) { f.quietGrief = true; tp.mutation = 0; }
      if (qt >= 1 && !f.quietEased && rout + listen > 0) { f.quietEased = true; if (rout > 0) rout--; else listen--; }
      const ret = loreCount(run, 'bookOfReturning');
      if (ret && RITE_RISERS.includes((fp || p).raisedBy) && !(f.returnedEased || []).includes(p.id)) {
        f.returnedEased = (f.returnedEased || []).concat([p.id]);
        let off = 2 * ret;
        const b = Math.min(off, tp.base); tp.base -= b; off -= b;
        tp.mutation -= Math.min(off, tp.mutation);
      }
      // The Plumb-Line (an accession): a fall it holds costs nothing, its toll, its grief and its surcharges.
      if (f.plumb > 0 && p.type !== 'mine') { f.plumb--; f.plumbHeld = (f.plumbHeld || 0) + 1; tp.base = 0; tp.mutation = 0; rout = 0; listen = 0; (ev.plumb = ev.plumb || []).push(p.id); }
      const toll = tp.base + tp.mutation, extra = rout + listen;
      if (fx.run.tideDue) { (f.fallOrder = f.fallOrder || []).push({ id: p.id, type: p.type, toll, extra }); continue; }
      const n = toll + extra;
      if (!n) continue;
      lost += n; f.tollPaid = (f.tollPaid || 0) + n;
      paid.toll += tp.base; paid.mutation += tp.mutation; paid.rout += rout; paid.listener += listen;
      (ev.toll = ev.toll || []).push({ id: p.id, n });
    }
    const stares = (ev.fired || []).filter(e => e.rule === 'stare' && e.side === 'player');
    if (stares.length) { const n = stares.length * C.SANITY.stare; lost += n; paid.house += n; f.stared = (f.stared || 0) + n; ev.stare = n; }
    if ((ev.fired || []).some(e => e.rule === 'wake' && e.data && e.data.kind === 'woke') && f.kind === 'boss') {
      const n = C.SANITY.wake[act - 1]; lost += n; paid.master += n; f.wakePaid = (f.wakePaid || 0) + n; ev.wakeSanity = n;
    }
    if (lost) {
      sanityParts(run, [{ kind: 'toll', src: 'toll', n: -paid.toll }, { kind: 'mutation', src: 'grief', n: -paid.mutation },
        { kind: 'rout', src: 'rout', n: -paid.rout }, { kind: 'listener', src: 'listener', n: -paid.listener },
        { kind: 'house', src: 'stare', n: -paid.house }, { kind: 'master', src: 'wake', n: -paid.master }]);
      res.sanityLoss = (res.sanityLoss || 0) + lost; if (res !== ev) ev.sanityLoss = (ev.sanityLoss || 0) + lost;
    }
    // Broken (docs/SANITY.md 4): a loss of sanity in a fight with none left shows one more of your hidden pieces, to
    // both sides (a rule firing, the fight's own dice). Any gain lifts it at once. It shows at most one a turn cycle, so
    // a turn of many actions is not shown many times (docs/SANITY.md 23).
    if (s0 <= 0 && res.sanityLoss > 0 && g.phase === 'battle') {
      const k = cycleOf(g);
      if (f.fearCycle === k) f.fearHeld = (f.fearHeld || 0) + 1;
      else {
        const fev = Engine.callRule(g, 'fear', 'player');
        if (fev && fev.fired.length) {
          f.fearCycle = k;
          f.fearShown = (f.fearShown || 0) + fev.reveals.length;
          res.fired = res.fired === ev.fired ? res.fired.concat([]) : (res.fired || []);
          for (const e of fev.fired) { ev.fired.push(e); if (res !== ev) res.fired.push(e); }
          const into = res.allReveals || res.reveals || (res.reveals = []);
          for (const id of fev.reveals) { if (into.indexOf(id) < 0) into.push(id); if (res !== ev && ev.reveals && ev.reveals.indexOf(id) < 0) ev.reveals.push(id); }
          if (fev.revealCause) { res.revealCause = Object.assign(res.revealCause || {}, fev.revealCause); if (res !== ev) ev.revealCause = Object.assign(ev.revealCause || {}, fev.revealCause); }
          if (fev.notes && fev.notes.length) ev.notes = (ev.notes || []).concat(fev.notes);
          ev.fear = fev.reveals.slice();
        }
      }
    }
  }
  /* The Order's tide's due (docs/SANITY.md 10.1), owed as the fight ends: each piece of yours still down owes its toll
   * once (a raised piece standing owes none); each fallen Offering (the martyr) owes none and pays off the dearest other
   * toll; every fall's surcharge (the rout, the Listeners) is owed and nothing pays it off. Returns { due, paid }. */
  function tideLedger(run, g) {
    const f = run.fight, list = Array.isArray(f.fallOrder) ? f.fallOrder : [];
    const downNow = new Set(g.pieces.filter(p => p.owner === 'player' && !p.alive && p.fallCause !== 'hymn').map(p => p.id));
    let extra = 0;
    const last = {};
    for (const x of list) { extra += x.extra || 0; last[x.id] = x; }
    const owed = Object.values(last).filter(x => downNow.has(x.id));
    const offerings = owed.filter(x => x.type === 'martyr').length;
    const tolls = owed.filter(x => x.type !== 'martyr' && x.toll > 0).sort((a, b) => b.toll - a.toll);
    const paid = Math.min(offerings, tolls.length);
    const due = tolls.slice(paid).reduce((a, x) => a + x.toll, 0) + extra;
    return { due, paid, covered: tolls.slice(0, paid).map(x => x.id) };
  }
  function tideDue(run, g) {
    const { due, paid } = tideLedger(run, g);
    return { due, paid };
  }

  /* The Mourning Ring (an accession): what a heavy loss owes, paid as the event closes: a hidden horror drawn at random
   * is shown, for each look owed, on the fight's own dice. */
  function mourn(run, res) {
    const f = run.fight, g = f && f.game;
    if (!g || g.phase !== 'battle' || !(f.griefOwed > 0)) return;
    const owed = f.griefOwed;
    f.griefOwed = 0;
    const gev = Engine.withEvent(g, {}, e => {
      for (let i = 0; i < owed; i++) {
        const id = Engine.callOne(g, 'enemy', 'rule');
        if (!id) break;
        e.fired.push({ rule: 'mourningRing', side: 'player', ids: [id], data: { kind: 'grief' }, seen: 'all' });
      }
      Engine.checkMaskContradictions(g, []);
      return e;
    });
    if (gev.fired.length) res.fired = (res.fired || []).concat(gev.fired);
    if (gev.reveals.length) {
      const into = res.allReveals || (res.reveals = res.reveals || []);
      for (const id of gev.reveals) if (into.indexOf(id) < 0) into.push(id);
      res.revealCause = Object.assign(res.revealCause || {}, gev.revealCause);
    }
  }

  /* The Mourner feels every loss of sanity, and learns what one of your hidden pieces is. */
  function grieve(run, res) {
    const threshold = loreCount(run, 'grammarGrief') ? C.LORE.grammarGrief.threshold : 1;
    if (!run.fight || !run.fight.grief || !(res.sanityLoss >= threshold)) return;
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

  /* The horrors' own stream for one decision (docs/AI.md 3.2): from the fight's seed, the turn, their moves so far and
   * the actions taken this turn, so their play never draws on the run's stream (rewards and maps do not depend on how
   * they played) and a reload gives the same move. */
  function aiSeed(run) {
    const f = run.fight, g = f.game;
    if (!(f.seed > 0)) f.seed = ((rand(run) * 4294967295) >>> 0) || 1;
    const key = (g.moves && g.moves.enemy) || 0, was = f.aiTraded && f.aiTraded.on === key ? f.aiTraded.srcs.length : 0;
    // Combat rules (coord): the turn's two decisions draw apart, by the baseline actions and moves made so far this
    // turn. Only while the horrors hold the rule, so the classic streams are as they were.
    if (g.mods && g.mods.enemy && g.mods.enemy.coord && Engine.coordActs) {
      const acts = Engine.coordActs(g, 'enemy').length, moved = ((g.movedThisTurn && g.movedThisTurn.enemy) || []).length;
      if (acts || moved) return Engine.hashOf(f.seed, g.turnCount || 0, key, 'ai', was, 'coord', acts, moved);
    }
    return Engine.hashOf(f.seed, g.turnCount || 0, key, 'ai', was);
  }
  const aiRng = run => Engine.makeRng(aiSeed(run));
  /* The horrors' skill for this fight (docs/AI.md 2.2): the floor, the kind of fight and the Terror hook. */
  function aiSkill(run, f) {
    f = f || run.fight;
    if (!f) return C.AI_QUICK;
    if (run.aiSkillForce != null) return run.aiSkillForce;   // the bot's --skill (tools/playbot)
    if (f.skill != null && f.skill >= 0) return f.skill;
    if (run.mode !== 'run') return C.AI_QUICK;
    return C.aiSkillOf(run.act || 1, f.kind === 'boss' ? 'boss' : f.kind === 'elite' ? 'elite' : 'fight', aiTerrorBonus(run, f));
  }
  /* The Terror hook (docs/AI.md 2.2): a Terror rule in force may carry aiSkill (every fight) or aiSkillMasters (a
   * master's fight). None does yet: the Terrors are a later pass, and the hook only buys thought, never facts. */
  function aiTerrorBonus(run, f) {
    const list = (C.TERRORS || []).filter(t => hasTerror(run, t.n));
    let n = 0;
    for (const t of list) n += (t.aiSkill || 0) + (f && f.kind === 'boss' ? t.aiSkillMasters || 0 : 0);
    return n;
  }
  /* The profile the horrors play this fight with (docs/AI.md 2): their skill's row of C.AI_SKILL. */
  function aiProfile(run, f) {
    f = f || run.fight;
    if (run.aiLegacy) return null;   // the bot's --horrors legacy: the reference scorer
    const skill = aiSkill(run, f);
    return C.aiProfileOf(skill, f && f.kind);
  }

  /* The horrors' turn in two steps (docs/AI.md 3.11-3.12): enemyThink starts the decision as a job (an action, or a
   * move with the search behind it when their skill and the position call for it), enemyCommit plays what it chose.
   * The browser runs the same decision in a worker or in slices; enemyMove does both at once (Node,
   * the tests and the bots, with no clock guard). Everything the job reads is the horrors' own view, their plan and the
   * Lullaby squares their views showed; its stream is theirs (aiRng), so a reload thinks the same thought again.
   * opts: { rng, guardMs (default: the skill's own; Infinity from enemyMove), now (a clock, for tests) }. */
  function enemyInput(run, ownRng) {
    const g = run.fight.game;
    const key = (g.moves && g.moves.enemy) || 0;
    const was = run.fight.aiTraded?.on === key ? run.fight.aiTraded.srcs : [];
    return { view: Engine.viewFor(g, 'enemy'), key, was, seed: ownRng ? null : aiSeed(run), profile: aiProfile(run),
      stamp: aiStamp(g), plan: g.aiPlan || null, memo: aiMemoLull(run), scale: run.aiSearchScale ?? 1 };
  }
  function enemyThink(run, opts) {
    return thinkFromView(enemyInput(run, opts?.rng), opts);
  }
  function thinkFromView(input, opts = {}) {
    const { view, key, was, seed, profile, stamp, plan, memo, scale } = input;
    const rng = opts.rng || Engine.makeRng(seed);
    // A worthwhile action can consume the turn or precede a move. A trade source is used at most once a turn.
    // Combat rules (docs/COMBAT.md): expPlan and expMemo are read only by the combat rules' choosers (js/ai.js).
    const a = AI.chooseAction(view, { rng, traded: was, profile, expPlan: plan, expMemo: memo });
    if (a) return { done: true, stamp, action: a, key, was, profile, rng, step: () => true };
    const J = Search.job(view, profile, { rng, plan, memo, guardMs: opts.guardMs, now: opts.now, scale });
    const T = { done: J.done, stamp, profile, job: J, step(ms) { const d = J.step(ms); T.done = d; return d; } };
    return T;
  }
  // The worker takes the same public view and seed as the sliced job. Send only its decision back.
  function enemyDecision(input) {
    const rng = Engine.makeRng(input.seed);
    let draws = 0;
    const T = thinkFromView(input, { rng: () => { draws++; return rng(); } });
    while (!T.done) T.step(Infinity);
    return T.action ? { action: T.action, draws } : { result: T.job.result() };
  }
  function enemyThought(input, decision) {
    const { stamp, profile, key, was, seed } = input;
    if (!decision.action) return { done: true, stamp, profile, result: decision.result };
    const rng = Engine.makeRng(seed);
    for (let i = 0; i < decision.draws; i++) rng();
    return { done: true, stamp, profile, action: decision.action, key, was, rng };
  }
  /* Where the fight stands for a horror decision: a thought made for another position is never played. */
  const aiStamp = g => [g.turnCount || 0, (g.moves && g.moves.enemy) || 0, (g.moves && g.moves.player) || 0, g.turn, g.phase,
    ((g.movedThisTurn && g.movedThisTurn.enemy) || []).length, ((g.extra && g.extra.enemy && g.extra.enemy.src) || '')].join('|');
  function enemyCommit(run, T) {
    const g = run.fight && run.fight.game;
    if (!g || !T || !T.done || g.phase !== 'battle' || g.turn !== 'enemy' || aiStamp(g) !== T.stamp) return null;
    const profile = T.profile;
    // Combat rules (intent): the horrors' intention, kept on their own plan, never in a view: the one
    // they decided by, measured again once the move is made.
    const intentOn = !!(profile && g.aiPlan && g.mods.enemy && g.mods.enemy.intent && AI.intentOf);
    const intentView = intentOn ? Engine.viewFor(g, 'enemy') : null;
    const intentUsed = intentOn ? AI.intentOf(intentView, g.aiPlan) : null;
    // [AI agent, intention clue] The player's one vague, public clue (AI.publicClue: the kind of intention their
    // temperament forms, and a press's target's side alone; words in C.INTENT_CLUES), on a public schedule (AI.clueDue):
    // at their first decision at or after every third turn of theirs, said when it differs from the last clue said
    // (g.aiPlan.clued). Never read from the intention in force, whose start and end turn on their hidden kinds.
    const intentNext = ev => {
      if (!ev || !intentOn || !g.aiPlan) return;
      const it = AI.nextIntent(Engine.viewFor(g, 'enemy'), g.aiPlan, intentUsed);
      if (it) g.aiPlan.intent = it; else delete g.aiPlan.intent;
      const due = AI.clueDue && AI.clueDue(intentView, g.aiPlan);
      if (due) { g.aiPlan.clued = due.clued; if (due.clue) ev.clue = due.clue; }
    };
    if (T.action) {
      const a = T.action;
      const s0 = run.sanity;
      const ev = Engine.useAction(g, 'enemy', a.id, a.target);
      if (ev && a.id === 'trade' && a.target) run.fight.aiTraded = { on: T.key, srcs: T.was.concat([a.target.src]) };
      // Combat rules (swap): the turns they swapped on, kept on their own plan (a run of swaps must be worth more each
      // time: AI.chooseSwap); their own swaps are public, and the record is plain numbers.
      if (ev && a.id === 'swap' && g.aiPlan) rememberSwap(g, T.key);
      if (ev) { actionCosts(run, ev, s0); intentNext(ev); return ev; }
      // An action the engine refused: the horrors move instead, on the same stream (as before the split).
      return enemyMove(run, T.rng, { noAction: true });
    }
    const R = T.result || T.job.result();
    const view = Engine.viewFor(g, 'enemy');
    const move = R.move;
    const estimate = move.attack ? AI.estimate(view, move.pieceId, move.attack) : null;
    const ev = act(run, move, estimate);
    intentNext(ev);   // Combat rules (intent)
    // The positions they have made (docs/AI.md 3.8, the endgame's repetition): kept on their own plan, never in a view.
    if (ev && profile && g.aiPlan) {
      rememberPosition(g);
      // The phase lines (docs/AI.md 3.9): said once a fight, when the horrors first turn to hunting or holding.
      const ph = R.why && R.why.phase;
      if (C.TEMPER_PHASE[ph] && !(g.aiPlan.told && g.aiPlan.told[ph])) { g.aiPlan.told = Object.assign({}, g.aiPlan.told, { [ph]: 1 }); ev.phaseLine = C.TEMPER_PHASE[ph]; }
      // The rules of yours the planner answered this fight (public rules, read from their own view), for the end card:
      // only those whose answer could change a score here (AI.answersActing), so the card says only what they did.
      if (profile.layers.indexOf('answers') >= 0) {
        const held = AI.answersActing(view, 'player').filter(x => (g.aiPlan.answered || []).indexOf(x) < 0);
        if (held.length) g.aiPlan.answered = (g.aiPlan.answered || []).concat(held);
      }
    }
    // What the horrors weighed, for telemetry (tools/playbot/telemetry.js): never shown on the fight screen.
    if (ev) ev.ai = Object.assign({ skill: profile ? profile.skill : null, searched: R.searched, cut: R.cut, worlds: R.worlds,
      playouts: R.playouts, cands: R.cands, ms: R.ms, oneply: R.searched ? !!R.oneply : null, temper: (g.aiPlan && g.aiPlan.temper) || null }, R.why);
    return ev;
  }
  function enemyMove(run, rng, opts) {
    opts = opts || {};
    if (opts.noAction) {
      // Only after a refused action: the move alone, on the same stream the action was weighed on.
      const g = run.fight.game, profile = aiProfile(run);
      const J = Search.job(Engine.viewFor(g, 'enemy'), profile, { rng: rng || aiRng(run), plan: g.aiPlan || null, memo: aiMemoLull(run), guardMs: Infinity,
        scale: run.aiSearchScale != null ? run.aiSearchScale : 1 });
      J.run();
      return enemyCommit(run, { done: true, stamp: aiStamp(g), profile, job: J });
    }
    const T = enemyThink(run, { rng, guardMs: opts.guardMs != null ? opts.guardMs : Infinity });
    while (!T.done) T.step(Infinity);
    return enemyCommit(run, T);
  }

  /* The Lullaby squares the horrors remember this descent (docs/AI.md 3.8, memory): only what their own views showed. */
  function sameGeometry(run, record) {
    const source = Engine.BOARDS[record.board] || Engine.BOARDS.f1a;
    const board = encounterBoard(run);
    return source.cols === board.cols && source.rows === board.rows && Engine.inBounds(board, record.r, record.c);
  }
  function setupMemo(run) {
    return run.aiMemo && { vols: run.aiMemo.vols.filter(record => sameGeometry(run, record)) };
  }
  function aiMemoLull(run) {
    return run?.mode === 'run' && Array.isArray(run.aiMemo?.lull)
      ? run.aiMemo.lull.filter(record => sameGeometry(run, record)) : null;
  }
  const HIST_MAX = 120, SWAPS_MAX = 12;
  function rememberSwap(g, key) {
    const k = Number.isInteger(key) ? key : (g.moves && g.moves.enemy) || 0;
    g.aiPlan.swaps = (Array.isArray(g.aiPlan.swaps) ? g.aiPlan.swaps : []).concat([k]).slice(-SWAPS_MAX);
  }
  function rememberPosition(g) {
    const k = AI.positionKey(Engine.viewFor(g, 'enemy'));
    const h = g.aiPlan.hist = g.aiPlan.hist && typeof g.aiPlan.hist === 'object' ? g.aiPlan.hist : {};
    h[k] = (h[k] || 0) + 1;
    const keys = Object.keys(h);
    if (keys.length > HIST_MAX) for (const x of keys.slice(0, keys.length - HIST_MAX)) delete h[x];
  }

  /* What the enemy believed about each of your pieces at the end. */
  function enemyBeliefs(g, profile, memo) {
    const view = Engine.viewFor(g, 'enemy');
    // Their weighted guess (docs/AI.md 3.3) when the fight had a profile, the plain marks otherwise.
    const b = profile ? AI.weighBeliefs(view, AI.beliefs(view), profile, memo) : AI.beliefs(view);
    return g.pieces.filter(p => p.owner === 'player').map(p => {
      const seen = view.pieces.find(x => x.id === p.id);
      let top = null, prob = 0;
      // A face from the start that their marks doubt (a disguise may wear it: AI.faceDoubt) reads from the marks.
      if (seen.revealed && seen.type && !(b.pieces[p.id] && b.pieces[p.id].doubted)) { top = seen.type; prob = 1; }
      else if (b.pieces[p.id]) for (const [t, pr] of Object.entries(b.pieces[p.id].probs)) if (pr > prob) { top = t; prob = pr; }
      return { id: p.id, unit: p.unit, type: p.type, alive: p.alive, believed: top, prob, masked: !!p.mask, fooled: !!top && top !== p.type && prob >= 0.5 };
    });
  }

  /* The fight's firings for the end card, most first: [{ rule, side, n }]. */
  function firedList(f) {
    return Object.entries((f && f.fired) || {}).map(([k, n]) => { const [rule, side] = k.split('|'); return { rule, side, n }; })
      .sort((a, b) => b.n - a.n || (a.side === 'player' ? -1 : 1));
  }
  /* The Grand Army's Veterans (owner, 8 Dec 2026: they came far too often, a reward every 5 or 6 kills): the 5th kill a
   * common ability, the 15th an uncommon, the 25th a rare, and between them the field promotions of every 10th kill
   * (C.STARTS.grandarmy.run.fieldPromote), so a soldier earns a veteran's reward every 5th kill. Before: the 2nd, 5th
   * and 8th, and a rank every 3rd. */
  const VETERAN_AT = [[5, 1], [15, 2], [25, 3]];
  // The Colonel's Epaulettes: each milestone this many kills earlier a copy.
  const EPAULETTE_KILLS = 2;
  // A "veteran" to the batch I1 relics and Colours of the Old Regiment: five kills or more, as each prints it, the
  // Grand Army's first milestone and Engine.VETERAN (owner, 8 Dec 2026: every veteran feature follows the new cadence;
  // two kills before).
  const VETERAN_MARK = 5;
  /* The Grand Army's Veterans: the 5th kill a common ability, the 15th an uncommon, the 25th a rare (u.kills, after the
   * fight's kills are counted; `before`, the kills it came in with). The Colonel's Epaulettes (batch I1) bring each two
   * kills earlier a copy, never before the 1st; once a soldier has fought under them its milestones passed are kept on it
   * (u.dev.vet), so none comes twice, with or without the relic after. The Colonel's Will: each ability a milestone
   * teaches is learned too by another soldier that can take it, a copy each (the one holding fewest abilities, then the
   * roster's order); that lesson is no milestone, so it teaches no one else. With neither relic, nothing changes. */
  function veteranMilestones(run, u, before, summary) {
    const fx = effects(run).run, k = fx.colonelsEpaulettes || 0;
    const kept = u.dev && Number.isInteger(u.dev.vet);
    const teach = tier => {
      const q = rollAbility(run, u.type, u.quirks, tier, tier);
      if (!q) return;
      u.quirks.push(q);
      summary.quirks.push({ name: roleName(u), type: u.type, quirk: q });
      if (fx.colonelsWill) colonelsWill(run, u, q, fx.colonelsWill, summary);
    };
    if (!k && !kept) {
      for (const [at, tier] of VETERAN_AT) if (before < at && u.kills >= at) teach(tier);
      return;
    }
    let done = kept ? u.dev.vet : VETERAN_AT.filter(([at]) => before >= at).length;
    for (let i = done; i < VETERAN_AT.length; i++) {
      if (u.kills < Math.max(1, VETERAN_AT[i][0] - EPAULETTE_KILLS * k)) break;
      teach(VETERAN_AT[i][1]);
      done = i + 1;
    }
    u.dev = Object.assign({}, u.dev, { vet: done });
  }
  function colonelsWill(run, from, q, times, summary) {
    const mult = abilityMultOf(run), got = new Set([from]);
    for (let i = 0; i < times; i++) {
      const v = run.army.filter(x => !got.has(x) && !isLevy(x) && INFO[x.type] && !gainWhy(x.type, x.quirks, q, mult))
        .sort((a, b) => a.quirks.length - b.quirks.length)[0];
      if (!v) break;
      got.add(v);
      v.quirks.push(q);
      summary.quirks.push({ name: roleName(v), type: v.type, quirk: q, by: 'colonelsWill' });
    }
  }
  function endFight(run) {
    const f = run.fight, g = f.game;
    const won = g.winner === 'player';
    nextEvent(run);
    const summary = { won, draw: g.winner === 'draw', reason: g.reason, kind: f.kind, boss: f.boss, name: f.name,
      fallen: [], wounded: [], quirks: [], silver: 0, sanity: 0, ambushes: f.ambushes, sanityLost: f.sanityLost, steels: f.steels || 0, steelPaid: f.steelPaid || 0, dispatches: f.dispatches || 0, sights: f.sights || 0, sightPaid: f.sightPaid || 0, shaken: !!(f.game && f.game.mods && f.game.mods.player.shaken),
      beliefs: enemyBeliefs(g, run.fight ? aiProfile(run) : null, aiMemoLull(run)), turns: g.turnCount, fired: firedList(f),
      woke: !!g.awake, turnWoke: g.awake ? g.wokeTurn || null : null };
    // How they played (the end card's line): their layout, once the fight is over.
    if (g.aiPlan && C.HORROR_LAYOUTS[g.aiPlan.tpl]) summary.layout = g.aiPlan.tpl;
    // Their temperament and the rules of yours they answered (P8), once the fight is over.
    if (g.aiPlan && C.TEMPERS[g.aiPlan.temper]) { summary.temper = g.aiPlan.temper; if (g.aiPlan.mirror) summary.mirror = true; }
    if (g.aiPlan && Array.isArray(g.aiPlan.answered) && g.aiPlan.answered.length) summary.answered = g.aiPlan.answered.slice();
    if (run.mode !== 'run') { run.screen = 'fight'; run.result = summary; return summary; }

    rememberLull(run, g, f.board);
    endDeeds(run, f, g, won);
    // The Vault Keeps Both (Terror 5): who fell to a master, for the second master's lineup.
    if (f.kind === 'boss') run.lastFell = [...new Set(f.fellUnits || [])];
    run.stats.fights++;
    if (won) run.stats.wins++; else run.stats.losses++;
    if (won && f.clerkClaims > 0) {
      const old = run.clerksCarbon?.floor === run.act ? run.clerksCarbon.used : 0;
      run.clerksCarbon = { floor: run.act, used: old + f.clerkClaims };
      oweCatalog(run, 'clerk', f.clerkClaims);
    }
    // Your rules' firings over the descent, for the score screen.
    for (const x of summary.fired) if (x.side === 'player') { run.stats.fired = run.stats.fired || {}; run.stats.fired[x.rule] = (run.stats.fired[x.rule] || 0) + x.n; }
    const fx = effects(run);
    // The state of mind as the fight ends, before anything it pays (the Physician's Lantern reads it).
    const mindAtEnd = mindOf(run), lucidAtEnd = mindAtEnd === 'lucid';
    // Portable traps spend salvage even when a Witch Bottle lets the Watch retreat from a loss.
    if (fx.run.salvage && Number.isSafeInteger(g.memo.player?.trapBag)) {
      const spent = (run.trapParts || 0) - g.memo.player.trapBag;
      if (spent > 0) {
        run.trapParts -= spent;
        summary.salvageSpent = spent;
      }
    }
    // Turncoats: destroying one of your own turned pieces earns no kill (docs/ORDEALS.md 3.20).
    // Each piece counts those kills apart as it makes them (Engine's turnKills), so a trade cannot carry one off.
    const turned = (g.turned && g.turned.ids) || {};
    if (fx.run.veterans && g.memo && g.memo.player && g.memo.player.memory) {
      run.remembered = run.remembered || {};
      for (const t in g.memo.player.memory) run.remembered[t] = (run.remembered[t] || 0) + g.memo.player.memory[t];
    }
    for (const p of g.pieces.filter(x => x.owner === 'player' && x.unit && x.unit !== 'tome')) {
      const u = run.army.find(x => x.uid === p.unit);
      if (!u) continue;
      const before = u.kills, kills = Math.max(0, (p.kills || 0) - (p.turnKills || 0));
      // No quarter (an order of the day): kills count double toward the Grand Army's Veterans.
      u.kills += kills * (g.orders && g.orders.player === 'noQuarter' ? 2 : 1);
      u.fights = (u.fights || 0) + 1;
      run.stats.kills += kills;
      if (!p.alive) {
        // As in Stratego, a fight is a fight: whoever fell in it stands up again after it.
        summary.wounded.push({ name: roleName(u), type: u.type, by: p.killedBy });
      }
      // Kills no longer teach abilities (pass 5.5, the owner's word of 2 December 2026), except to the Grand Army's
      // Veterans (docs/EXPEDITIONS.md): the 5th kill a common ability, the 15th an uncommon, the 25th a rare.
      if (fx.run.veterans) veteranMilestones(run, u, before, summary);
      // The Grand Army's field promotions: every tenth horror destroyed, one rank, up to 6.
      // The Regimental History (the Grand Army's page): two horrors sooner a copy (one, when promotions came every third),
      // never sooner than every one.
      const every = fx.run.fieldPromote && Math.max(1, fx.run.fieldPromote - 2 * loreCount(run, 'regimentalHistory'));
      // The flagged Veterans' choice (js/expansions.js veteranChoice): each promotion earned waits for the player's
      // choice after the reward (promote, or keep the rank and learn an ability), and every one crossed counts.
      if (every && run.flags && run.flags.veteranChoice) {
        const earned = Math.floor(u.kills / every) - Math.floor(before / every);
        for (let k = 0; k < earned; k++) (run.veteranOwed = run.veteranOwed || []).push(u.uid);
        if (earned > 0) (summary.veteranChoice = summary.veteranChoice || []).push({ name: roleName(u), type: u.type, n: earned });
      } else if (every && Math.floor(u.kills / every) > Math.floor(before / every) && canPromote(u) && C.PROMOTE[u.type] !== 'warlord') {
        const r = promote(run, u.uid, true); if (r) (summary.promoted = summary.promoted || []).push({ name: roleOf(r.from), from: r.from, to: r.to, changed: r.changed });
      }
    }
    catalogAfterFight(run, g, won, summary);
    returnedAfterFight(run, g, won, summary);
    catalogDevelop(run, g, won, summary);
    let found = [];
    if (won) {
      const capture = g.lastMove;
      if (fx.run.capturePromote && capture?.side === 'player' && capture.attack?.result === 'capture') {
        const attacker = Engine.byId(g, capture.pieceId);
        if (attacker?.owner === 'player' && attacker.alive) {
          for (let i = 0; i < fx.run.capturePromote; i++) {
            const p = promote(run, attacker.unit, false);
            if (!p) break;
            (summary.promoted ||= []).push({ name: roleOf(p.from), from: p.from, to: p.to, changed: p.changed });
          }
        }
      }
      if (fx.run.namelessArmy && g.pieces.filter(p => p.owner === 'player' && p.alive && INFO[p.type].mover && !p.revealed && !p.everRevealed).length >= 3) {
        const deception = [...new Set(run.relics)].filter(id => id !== 'nameless_army' && C.RELICS[id]?.tags?.includes('deceive') && !C.RELICS[id].evolution);
        for (let i = 0; i < fx.run.namelessArmy && deception.length; i++) giveRelic(run, deception[Math.floor(rand(run) * deception.length)]);
      }
      if (f.kind === 'boss' && run.haunts) run.haunts--;
      // A master beaten: its gifts wait on the map (the Gospel, the Muster, the Covenant, the Patron).
      if (f.kind === 'boss') masterBoons(run);
      if (run.startId === 'asylum') summary.admissions = g.pieces.filter(p =>
        p.owner === 'player' && p.committed && p.alive && INFO[p.type].mover).map(p => Object.assign({ id: p.id, type: p.type }, p.formerQuirks && p.formerQuirks.length ? { quirks: p.formerQuirks.slice() } : {}));
      const gain0 = f.kind === 'boss' ? C.SILVER.boss : range(run, f.kind === 'elite' ? C.SILVER.elite : C.SILVER.win);
      const gain = fx.run.kingsRansom ? 0 : gain0;
      const base = Math.round(gain * (fx.run.silverMult || 1)), perWin = Math.round((gain + (fx.run.silverPerWin || 0)) * (fx.run.silverMult || 1)) - base;
      const shelf = pactCount(run, 'hungryShelf') * C.PACTS.hungryShelf.silver;
      const total = base + perWin + shelf;
      // The flagged revisions (js/revisions.js): the Game Book pays for a decisive win, the Casualty Return forgives one grave.
      const falls = Object.values(g.falls.player).reduce((n, x) => n + (Number(x) || 0), 0);
      const flawless = Engine.perfectExpeditionPays(!!(run.flags && run.flags.perfectExpedition), falls) * (fx.run.perfectExpedition || 0);
      const hunt = Engine.grandHuntPays(!!(run.flags && run.flags.grandHunt), g.reason) ? 18 * (fx.run.grandHunt || 0) : 0;
      const credit = run.victoryCredit || 0;
      // The Edge of Madness (a relic): a win ended under a quarter of your sanity, 8 more a copy.
      const edge = mindAtEnd === 'shaken' || mindAtEnd === 'broken' ? 8 * (fx.run.edgeOfMadness || 0) : 0;
      if (edge) summary.edge = edge;
      // The Sealed Muster-Roll (an accession): silver for each of your pieces (never the Volume) the horrors never saw.
      const unseen = fx.run.musterRoll ? g.pieces.filter(p => p.owner === 'player' && p.type !== 'banner' && !p.temp && !p.borrowed && !p.revealed && !p.everRevealed).length : 0;
      if (unseen) summary.muster = unseen * fx.run.musterRoll;
      // The Fence's Daybook (the Burglars' page): 10 silver more a copy.
      const daybook = 10 * loreCount(run, 'fencesDaybook');
      if (daybook) summary.daybook = daybook;
      summary.silver = total + flawless + hunt + credit + edge + daybook + (summary.muster || 0) + (g.memo.player?.haleReward || 0) + (g.memo.player?.cutpurse || 0);
      // Paid as one purse, part by part, so the end card's reckoning can name each (its sum is summary.silver).
      for (const [src, n] of [['win', base], ['silverPerWin', perWin], ['pact:hungryShelf', shelf], ['perfectExpedition', flawless], ['grandHunt', hunt],
        ['victoryCredit', credit], ['edgeOfMadness', edge], ['lore:fencesDaybook', daybook], ['musterRoll', summary.muster || 0],
        ['investigatorsReward', g.memo.player?.haleReward || 0], ['cutpurse', g.memo.player?.cutpurse || 0]]) if (n) silver(run, n, src);
      // A master's fall gives back C.SANITY.bossWin, or bossSleep when it is destroyed before its wake fired (docs/SANITY.md
      // 6.4); a master with no wake gives bossWin. The roll call (5.2) and Laudanum, which pays only on a roll call, below.
      let heal = f.kind === 'boss' ? (f.wake && !g.awake ? C.SANITY.bossSleep : C.SANITY.bossWin) : 0;
      if (f.kind === 'boss') summary.master = heal;
      // The parts of the heal, for the accounts (sanityParts below): one change of sanity, as before.
      const heals = [{ kind: 'recovery', src: 'master', n: heal }];
      // The Dig's finds: a pick of two relics, shown before the reward screen (or 40 silver when none is left).
      // Not after the Floor VI master: the descent is won there and no find screen follows.
      const last = f.kind === 'boss' && run.act >= C.ACTS.length;
      // Buried finds dug out this fight (the Dig): an uncommon relic each, kept now that the fight is won.
      if (f.dug) {
        summary.dug = [];
        const folly = effects(run).run.archaeologistsFolly || 0;
        for (let i = 0; i < f.dug; i++) {
          if (folly) {
            if (run.sanity <= FOLLY_PRICE) { summary.follyLeft = (summary.follyLeft || 0) + 1; continue; }
            sanity(run, -FOLLY_PRICE, 'spend', 'archaeologistsFolly'); wellSpend(run, FOLLY_PRICE); summary.follyPaid = (summary.follyPaid || 0) + FOLLY_PRICE;
          }
          const id = artefactFor(run, f, i) || giveRandomRelic(run, 'uncommon'); summary.dug.push(relicName(id));
        }
        // The occult finds: never after the last master (the descent is over there).
        if (!last) summary.dugOccult = digOccult(run, f);
      }
      // The Asylum's Specimen Notes (js/expansions.js): a won fight returns 1 sanity for each copy, for each of your
      // mutated soldiers still standing.
      {
        const mine = g.pieces.filter(p => p.owner === 'player' && p.unit);
        const notes = mine.reduce((n, p) => n + Engine.quirkN(g, p, 'specimenNotes'), 0);
        const mutated = notes ? mine.filter(p => p.alive && (p.quirks || []).some(q => C.MUTATIONS[q])).length : 0;
        if (notes && mutated) { sanity(run, notes * mutated, 'recovery', 'specimenNotes'); summary.specimens = notes * mutated; }
      }
      // The Dig's Excavator (js/expansions.js): each find dug up returns a sanity for each copy among the fielded.
      if (f.dug) {
        const ex = g.pieces.filter(p => p.owner === 'player' && p.unit).reduce((n, p) => n + Engine.quirkN(g, p, 'excavator'), 0);
        if (ex) { sanity(run, ex * f.dug, 'recovery', 'excavator'); summary.excavated = ex * f.dug; }
      }
      if (fx.run.finds && !last && ((fx.run.findsSure && f.kind !== 'fight') || rand(run) < fx.run.finds)) {
        found = findDraw(run);
        if (found.length) summary.find = found.length > 1 ? 'two relics turned up in the spoil; keep one' : 'a relic turned up in the spoil';
        else { silver(run, 40, 'spoil'); summary.find = '40 silver in the spoil'; }
      }
      if (f.kind === 'boss') run.mastersSlain = (run.mastersSlain || 0) + 1;
      // The Grammar of Waking (lore, an accession): a master slain after it woke raises the limit by 2 a copy.
      if (f.kind === 'boss' && g.awake && loreCount(run, 'grammarWaking')) {
        const rise = 2 * loreCount(run, 'grammarWaking');
        run.maxSanity += rise; accountMax(run, rise, 'grammarWaking'); summary.waking = rise;
      }
      // Rites (the Order): an elite teaches one, a master two (docs/EXPEDITIONS.md); one before them, a master one.
      const rites = !fx.run.rites ? 0 : f.kind === 'boss' ? (fx.run.riteMaster || 1) : f.kind === 'elite' ? (fx.run.riteElite || 0) : 0;
      if (rites) { run.rites = (run.rites || 0) + rites; summary.rite = rites; }
      // The Garrison Diary (an accession): each elite won leaves a lesson on the map, a copy each.
      if (f.kind === 'elite' && fx.run.garrisonDiary) for (let i = 0; i < Math.min(Engine.MANY, fx.run.garrisonDiary); i++) {
        const o = teachOffer(run);
        if (!o) break;
        (run.boons ||= []).push({ kind: 'lesson', src: 'garrison_diary', uid: o.uid, draft: o.choices.map(x => x.q) });
        summary.lessons = (summary.lessons || 0) + 1;
      }
      // Parts (the Works): one a horror destroyed, two an officer of rank 5 or higher.
      if (fx.run.parts) { const n = g.pieces.filter(p => p.owner === 'enemy' && !p.alive && p.type !== 'banner' && !turned[p.id]).reduce((a, p) => a + (INFO[p.type].rank >= 5 ? 2 : 1), 0); run.parts = (run.parts || 0) + n; summary.parts = n; }
      // The Salvage Arm (a flagged fitting, js/expansions.js): parts for each trap its engines cleared.
      const arm = (g.memo && g.memo.player && g.memo.player.salvageArm) || 0;
      if (arm && fx.run.parts) { run.parts = (run.parts || 0) + arm; summary.parts = (summary.parts || 0) + arm; }
      // The Salvager's Patent (batch I6): the parts its restored machines' first kills earned in the fight.
      const patent = (g.memo && g.memo.player && g.memo.player.salvagersPatent && g.memo.player.salvagersPatent.parts) || 0;
      if (patent && fx.run.parts) { run.parts = (run.parts || 0) + patent; summary.parts = (summary.parts || 0) + patent; catalogNote(run, 'salvagers_patent', `The Salvager’s Patent: +${patent} parts.`, summary); }
      // The Pattern Book (the Works' page): a part more a copy.
      const pattern = fx.run.parts ? loreCount(run, 'patternBook') : 0;
      if (pattern) { run.parts = (run.parts || 0) + pattern; summary.parts = (summary.parts || 0) + pattern; }
      if (fx.run.salvage) {
        // A trap the fight made for itself (p.temp: the Fever Ward Bell’s snares) was never salvage, and pays none.
        const n = g.pieces.filter(p => p.owner === 'player' && !p.alive && p.type === 'mine' && !p.temp &&
          Engine.byId(g, p.killerId)?.owner === 'enemy' && !turned[p.killerId]).length;
        // The Night Roster (the Watch's page): a salvage more a copy.
        const roster = loreCount(run, 'nightRoster');
        if (n + roster) { run.trapParts = (run.trapParts || 0) + n + roster; summary.salvage = n + roster; }
      }
      // The roll call (docs/SANITY.md 5.2, 23): a won fight with none of yours fallen, or no more than a quarter of the
      // field (never under C.SANITY.rollFew), counted in soldiers, each once. Not after the Floor VI master (the descent
      // is won there). Laudanum pays its copies only when it does.
      if (f.field > 0 && !last) {
        const few = C.routLines(f.field).few, n = casualtiesOf(f);
        const call = n === 0 ? C.SANITY.rollCall.clean : n <= few ? C.SANITY.rollCall.few : 0;
        if (call) { summary.rollCall = call + (fx.run.sanityPerWin || 0) + loreCount(run, 'rollNames') * C.LORE.rollNames.roll; heal += summary.rollCall; heals.push({ kind: 'recovery', src: 'rollCall', n: summary.rollCall }); }
        // The Physician's Lantern (a relic): Lucid as the fight ended and the roll call pays, 2 more a copy.
        if (call && lucidAtEnd && fx.run.physiciansLantern) { summary.lantern = 2 * fx.run.physiciansLantern; heal += summary.lantern; heals.push({ kind: 'recovery', src: 'physiciansLantern', n: summary.lantern }); }
        // Every won fight returns C.SANITY.victory, apart from the roll call (no roll-call multiplier reads it: not
        // Laudanum, not the Roll of Names). Never after the last master; never on a loss the Witch Bottle survives.
        { summary.victory = C.SANITY.victory; heal += summary.victory; heals.push({ kind: 'recovery', src: 'victory', n: summary.victory }); }
      }
      // The Hearth-Stone (an accession): half of what the house took in the fight back, all of it at two copies.
      if (fx.run.hearthStone && f.houseTook > 0) {
        const back = fx.run.hearthStone >= 2 ? f.houseTook : Math.floor(f.houseTook / 2);
        if (back) { summary.hearth = back; heal += back; heals.push({ kind: 'recovery', src: 'hearthStone', n: back }); }
      }
      if (run.startId === 'order') {
        summary.evensong = g.pieces.filter(p => p.owner === 'player' && p.alive && p.raisedBy === 'raise').length * C.EVENSONG;
        heal += summary.evensong;
        heals.push({ kind: 'recovery', src: 'evensong', n: summary.evensong });
      }
      if (heal) { sanityParts(run, heals); summary.sanity += heal; }
    } else {
      // A lost fight ends the descent, unless a Witch Bottle breaks in its place: one bottle a loss (docs/STACKING.md
      // 8.2). Under the Twin Glass a bottle counts F times: it cracks F - 1 times (run.bottleWear) before it breaks.
      if (fx.run.secondChance && relicCount(run, 'witch_bottle') > 0) {
        const wear = (run.bottleWear || 0) + 1;
        if (wear < relicMult(run)) { run.bottleWear = wear; summary.bottleCracked = true; }
        else { run.bottleWear = 0; takeRelic(run, 'witch_bottle'); }
        summary.secondChance = true;
      }
    }
    // The sanity pass's accounts for the end card (docs/SANITY.md 14): the toll paid, the stare, the wake; the Order's
    // tide's due, owed now (a won fight or a retreat; the grief masters learn nothing from it); and a rout (more than
    // half the field fallen) costs the floor its steady ceiling (afterReward).
    if (f.field > 0) {
      summary.toll = f.tollPaid || 0; summary.stared = f.stared || 0; summary.wakePaid = f.wakePaid || 0; summary.falls = f.falls || 0; summary.field = f.field;
      if (fx.run.tideDue && (won || summary.secondChance)) {
        const d = tideDue(run, g);
        if (d.due) { sanity(run, -d.due, 'due', 'tide'); summary.sanity -= d.due; }
        summary.due = d.due; summary.duePaid = d.paid;
      }
      // A rout: more than half the field fallen, counted in soldiers, or a small army nearly destroyed (C.routedBy).
      if (C.routedBy(casualtiesOf(f), f.field)) {
        run.floorRouted = true; summary.routed = true;
        if (won) { haunt(run); summary.haunted = true; }
      }
    }
    if (run.witnesses?.length) {
      const standing = new Set(g.pieces.filter(p => p.owner === 'player' && p.alive).map(p => p.unit));
      const fulfilled = won ? run.witnesses.filter(uid => f.witnessAttacks?.includes(uid) && standing.has(uid)).length : 0;
      const before = run.sanity;
      if (fulfilled) sanity(run, fulfilled * C.WITNESS_PAGE.stake, 'refund', 'witness');
      // The Well reads net spending: a refunded stake it counted is taken back; a forfeited one stays.
      if (run.wellStaked) {
        const back = Math.min(run.wellStaked, fulfilled * C.WITNESS_PAGE.stake);
        if (back) run.wellSpent = Math.max(0, (run.wellSpent || 0) - back);
        run.wellStaked = 0;
      }
      summary.witness = { fulfilled, forfeited: run.witnesses.length - fulfilled, refund: run.sanity - before };
      summary.sanity += summary.witness.refund;
      run.witnesses = [];
    }
    // The fight's sanity accounts and casualty counts (docs/SANITY.md section 23): reports only.
    {
      const book = Object.assign({}, casualtyBook(f));
      book.counted = casualtiesOf(f);
      book.final = g.pieces.filter(p => p.owner === 'player' && !p.alive && p.unit && p.unit !== 'tome' && p.fallCause !== 'hymn').length;
      book.temporary = g.pieces.filter(p => p.owner === 'player' && p.temp).length;
      book.sightRepeats = f.sightRepeats || 0;
      book.fearShown = f.fearShown || 0; book.fearHeld = f.fearHeld || 0;
      summary.casualties = book;
      if (f.sanityAccounts) summary.accounts = { kinds: f.sanityAccounts.kinds, srcs: f.sanityAccounts.srcs };
      // The end card's reckoning: each change of silver and of sanity in the fight and as it ended, in order.
      summary.silverLog = (f.silverLog || []).slice();
      summary.sanityLog = ((f.sanityAccounts && f.sanityAccounts.log) || []).filter(x => x[2] || x[3]).map(x => [x[0], x[1], x[2], x[3]]);
      summary.mind = f.mind || null;
    }
    if (f.resources) {
      summary.resources = {};
      for (const key of ['silver', 'sanity']) {
        const a = f.resources[key];
        if (a && [a.before, a.gained, a.lost, run[key]].every(Number.isFinite)) {
          // Reconcile actual balances if another mechanic wrote directly rather than using the helpers.
          const after = run[key], residual = after - a.before - a.gained + a.lost;
          summary.resources[key] = { before: a.before, after, gained: a.gained + Math.max(0, residual), lost: a.lost + Math.max(0, -residual) };
        }
      }
    }
    run.result = summary;
    run.fight = null;
    // The skins' deeds (docs/SKINS.md): what the descent holds once the fight has paid.
    if (summary.parts) deed(run, 'partsEarned', summary.parts);
    deedMax(run, 'killsOne', run.army.reduce((m, u) => Math.max(m, u.kills || 0), 0));
    deedMax(run, 'killsDescent', run.stats.kills || 0);
    deedMax(run, 'armyMax', run.army.length);
    deedMax(run, 'salvageHeld', run.trapParts || 0);

    const movers = run.army.filter(u => INFO[u.type].mover).length;
    if (!won && !summary.secondChance) return endRun(run, false, 'defeat', summary);
    if (movers === 0) return endRun(run, false, 'army', summary);
    // The Floor VI master gives no screen: the descent is won (docs/ROGUELIKE.md 6). Under the Vault Keeps Both (Terror
    // 5) the first of the Vault's masters gives none either: the second takes the field at once, no rest between.
    if (won && f.kind === 'boss' && run.act >= C.ACTS.length) {
      if (hasTerror(run, 5) && !run.vault && vaultSecond(run)) { run.result = summary; summary.vault = run.vault.second; return summary; }
      return endRun(run, true, 'victory', summary);
    }
    if (won) {
      // The rewards (docs/ENGINE_REWORK.md 7.2): an ordinary win is one screen, a relic, a piece or two tactics, take
      // one; an elite or a master gives all of it, a rarity up: the army's development, then its relic choice, and two
      // tactics at once (pending.gifted, shown on the first screen).
      const ordinary = f.kind === 'fight' && tacticRewards(run);
      run.screen = 'reward';
      if (ordinary) run.pending = { options: ordinaryOptions(run), boss: false, elite: false, victorySpoils: true, ordinary: true };
      else run.pending = { options: battleRewardOptions(run, f.kind), mixedReward: true, boss: f.kind === 'boss', elite: f.kind === 'elite' };
      // The revised reward economy: the elite's or master's relic choice, its own screen after this one.
      const spoils = economySpoils(run, f.kind);
      if (spoils.length) run.pending.spoils = spoils;
      if (!ordinary && tacticRewards(run) && (f.kind === 'elite' || f.kind === 'boss')) {
        const gift = tacticPair(run, f.kind === 'boss' ? 2 : 1);
        for (const id of gift ? gift.ids : []) giveTactic(run, id);
        if (gift) run.pending.gifted = gift.ids.slice();
      }
      if (found.length) { run.pending = { find: found, then: run.pending }; run.screen = 'find'; }
    }
    else {
      run.screen = 'map';
      // Saved by the bottle: fall back one step from whatever beat you.
      run.map.trail = mapTrail(run).slice(0, -1);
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
  const ABILITY_CHANCE = { reward: 0.35, shop: 0.45, stair: 0.3 };
  function unitOffers(run, n, chance, weights) {
    const out = [];
    const w = Object.assign({}, weights || C.RECRUIT_WEIGHTS[run.act]);
    // The Rat Pit: nothing above its ceiling (the heavy slot then offers its highest kind).
    if (isRun(run) && run.mode === 'run' && effects(run).run.rankCeiling) {
      for (const t in w) if (!rankFits(run, t)) w[t] = 0;
      if (!Object.values(w).some(x => x > 0)) w[CEILING_KIND[effects(run).run.rankCeiling] || 'major'] = 1;
    }
    // The Works hires heavy: 4s and up twice as often, 1s and 2s half as often.
    if (isRun(run) && run.mode === 'run' && effects(run).run.heavy) for (const t in w) if (INFO[t] && INFO[t].mover) w[t] *= INFO[t].rank >= 4 ? 2 : INFO[t].rank <= 2 ? 0.5 : 1;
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
  /* The trader's three relics (docs/ROGUELIKE.md 6): two commons and one uncommon or rare (C.TRADER_RARE), never a
   * legendary; the third is drawn with affinity. An empty tier falls through as every draw does. */
  function relicOffers(run) {
    const out = [];
    const act = Math.max(1, Math.min(C.TRADER_RARE.length, run.act || 1)) - 1;
    const add = (rarity, affinity, complement) => { const id = relicDraw(run, 'trader', { rarity, affinity, complement, not: out.map(o => o.id) }); if (id) out.push({ kind: 'relic', id }); };
    /* The revised reward economy (the flag rewardEconomy): the trader is the Antiquary, its shelf five relics (six from
     * Floor IV, C.ECONOMY.antiquary) each drawn by the ordinary table, the first with affinity and the second
     * complementing what you hold (under complementDraw); every one stands on the shelf (openShop). */
    if (flagOn(run, 'rewardEconomy')) {
      const n = C.ECONOMY.antiquary[Math.max(1, Math.min(C.ECONOMY.antiquary.length, run.act || 1)) - 1];
      for (let i = 0; i < n; i++) add(null, i === 0, i === 1);
      return out;
    }
    // Under complementDraw the second common complements what you hold (another dimension of power).
    add('common'); add('common', false, true);
    add(rand(run) < C.TRADER_RARE[act] ? 'rare' : 'uncommon', true);
    return out;
  }
  // The Works refits a piece with 3 parts: a rank higher, armour (Steady: wins ties) or gears (Light-footed: moves two).
  function refitOffers(run) {
    if (!effects(run).run.parts || (run.parts || 0) < 3) return [];
    const out = [], pick = list => list[Math.floor(rand(run) * list.length)];
    const up = run.army.filter(u => canPromote(u) && C.PROMOTE[u.type] !== 'warlord');
    if (up.length) out.push({ kind: 'refit', what: 'rank', uid: pick(up).uid });
    // Armour and gears are abilities (Steady, Light-footed): only a piece that can take one is offered it.
    const armour = run.army.filter(u => INFO[u.type].mover && !gainWhy(u.type, u.quirks, 'steady', abilityMultOf(run)));
    if (armour.length) out.push({ kind: 'refit', what: 'armour', uid: pick(armour).uid });
    const gears = run.army.filter(u => INFO[u.type].mover && !INFO[u.type].far && !gainWhy(u.type, u.quirks, 'quick', abilityMultOf(run)) && !addsNothing(u.quirks, 'quick', u.type, abilityMultOf(run)));
    if (gears.length) out.push({ kind: 'refit', what: 'gears', uid: pick(gears).uid });
    return out;
  }
  /* ---------- Reward choices (docs/ROGUELIKE.md 6, roguelike pass 4) ---------- */
  /* What the draw remembers over a descent (docs/ROGUELIKE.md 6, Cadence and pity): run.pity.rare counts reward relic
   * cards below rare since the last rare or better; run.raresOffered the rares dealt since the rotation last began
   * again; run.legendsOffered every legendary dealt this descent (for Floor III's pity); run.legendsRound the
   * legendaries dealt since their rotation last began again (they rotate as the rares do, docs/STACKING.md 4.2). Made
   * on first use, so older saves load. */
  function drawState(run) {
    if (!run.pity || typeof run.pity !== 'object') run.pity = { rare: 0 };
    if (!(run.pity.rare >= 0)) run.pity.rare = 0;
    if (!Array.isArray(run.raresOffered)) run.raresOffered = [];
    if (!Array.isArray(run.legendsOffered)) run.legendsOffered = [];
    if (!Array.isArray(run.legendsRound)) run.legendsRound = run.legendsOffered.slice();
    return run;
  }
  const heldLegend = run => run.relics.some(id => C.RELICS[id] && C.RELICS[id].rarity === 'legendary');
  /* The tags of what you hold, for affinity: your relics' and your pieces' abilities', less the doctrine's own
   * (STARTS[party].tags). */
  function heldTags(run) {
    const skip = (C.STARTS[run.startId] && C.STARTS[run.startId].tags) || [], out = new Set();
    for (const id of run.relics) for (const t of (C.RELICS[id] && C.RELICS[id].tags) || []) out.add(t);
    // A tactic leans the draws only while its rule is on (under the classic rules a starting tactic is inert).
    for (const id of run.tactics || []) { const T = C.TACTICS[id]; if (T && (!T.flag || flagOn(run, T.flag))) for (const t of T.tags || []) out.add(t); }
    for (const u of run.army || []) for (const q of u.quirks || []) for (const t of (C.QUIRKS[q] && C.QUIRKS[q].tags) || []) out.add(t);
    for (const t of skip) out.delete(t);
    return out;
  }
  // A relic's weight on a card drawn with affinity: 1 + C.AFFINITY.per for each tag it shares with heldTags, capped.
  function affinity(run, id, held = heldTags(run), field = composition(unitsOf(run, defaultFielded(run)))) {
    const n = ((C.RELICS[id] && C.RELICS[id].tags) || []).filter(t => held.has(t)).length;
    const formation = (C.RELICS[id]?.links?.with || []).some(link => link.startsWith('u:') && field[link.slice(2)] >= 2);
    return Math.min(C.AFFINITY.max, 1 + C.AFFINITY.per * n + (formation ? 0.2 : 0));
  }
  // A relic's weight on a complement card: the most affinity gives when it shares no tag with what you hold.
  function complementOf(id, held) {
    const tags = (C.RELICS[id] && C.RELICS[id].tags) || [];
    return tags.length && !tags.some(t => held.has(t)) ? C.AFFINITY.max : 1;
  }
  /* The one draw every relic card comes from (docs/ROGUELIKE.md 6). `source` names the pool:
   *   'lane', 'elite', 'master1', 'master3': the reward screens, by C.RELIC_ODDS; they count toward rare pity (at
   *     C.PITY_RARE cards below rare, the next is rare) and may deal a legendary;
   *   'trader': the trader's relics (relicOffers), never legendary;
   *   'find': the Dig's finds, the Relic lane's odds with no legendary and no Standing Order;
   *   'event': an event's relic, a common unless asked, never a Standing Order.
   * opts: rarity (asked for, else drawn from the odds), not (relics already on the screen; at most one legendary
   * goes on a screen), affinity (weight by the tags you hold), keepShare (with a rarity asked for: keep it with the
   * chance its share gives, else fall to the next rarity down; the master's legendary card). A rarity with nothing
   * left falls to the next one down, then up. Rares and legendaries rotate: one dealt is not dealt again until every
   * other you may hold has been.
   * Stacking (docs/STACKING.md 4.2): a relic you hold may be offered again. Each relic weighs relicWeight (its base
   * times STACK_FADE a copy held, LEGEND_TAKEN for a legendary while you hold another, 0 when a copy would change
   * nothing), and each rarity's odds are weighed by its share, the sum of its relics' weights over the sum of their
   * bases: every copy held cuts that relic's own chance by a fifth, in a pool of one or of fourteen. With nothing held
   * every weight and share is 1, and the draw is the one it always was. Returns a relic id, or null when nothing is
   * left. */
  // The sources the revised reward economy deals by its own tables (the elite's and master's choices, the Antiquary).
  const ECONOMY_SOURCES = ['elite', 'master1', 'master3', 'trader'];
  function relicDraw(run, source, opts) {
    opts = opts || {};
    drawState(run);
    const act = Math.max(1, Math.min(C.ACTS.length, run.act || 1)) - 1;
    const not = opts.not || [];
    const reward = C.REWARD_SOURCES.indexOf(source) >= 0;
    const legOnScreen = not.some(id => C.RELICS[id] && C.RELICS[id].rarity === 'legendary');
    /* The revised reward economy (the flag rewardEconomy, docs/REWARD_ECONOMY.md): the economy's own draws (an elite's
     * and a master's choice, the Antiquary's shelf, the curio: opts.table names the table) take their odds from
     * C.ECONOMY_ODDS, and every draw under the flag keeps that floor's hard limits: a rarity the table holds at 0 is
     * never dealt by odds, by pity or by a fallback, only where a rule names it (opts.rarity). With the flag off
     * `limit` is null, every rarity is allowed, and the draw is the one it always was. */
    const eco = flagOn(run, 'rewardEconomy');
    const ecoTable = eco ? opts.table || (source === 'master1' || source === 'master3' ? 'master' : 'ordinary') : null;
    const ecoOdds = eco && (!!opts.table || ECONOMY_SOURCES.indexOf(source) >= 0);
    const limit = eco ? C.ECONOMY_ODDS[ecoTable][act] : null;
    const allowed = r => !limit || limit[C.RARITIES.indexOf(r)] > 0;
    const named = r => !!opts.rarity && r === opts.rarity;
    const noLegend = (ecoOdds ? false : !reward) || legOnScreen || !(allowed('legendary') || named('legendary'));
    const noOrders = source === 'find' || source === 'event';
    // The complement draw (the flag complementDraw, the second addendum's reward mix): a relic none of whose tags you
    // hold weighs as much as affinity can make one; a relic of the dimensions you hold weighs 1.
    const comp = opts.complement && run.flags && run.flags.complementDraw ? heldTags(run) : null;
    const held = opts.affinity ? heldTags(run) : null;
    const field = held ? composition(unitsOf(run, defaultFielded(run))) : null;
    // An action relic once weighed double (C.ACTION_WEIGHT, retired with phase 4 of docs/ENGINE_REWORK.md: the actions
    // are tactics now, dealt on their own card, and the few relics that act are the exceptions).
    const base = id => (comp ? complementOf(id, comp) : held ? affinity(run, id, held, field) : 1);
    const open = r => relicPool(run, r).filter(id => not.indexOf(id) < 0 && !(noOrders && C.RELICS[id].order) && !(r === 'legendary' && noLegend));
    // A rarity's share: what its open relics weigh now over what they would weigh with nothing held (1 when it is empty).
    const share = r => {
      const pool = open(r);
      let w = 0, b = 0;
      for (const id of pool) { b += base(id); w += relicWeight(run, id, base(id)); }
      return b > 0 ? w / b : 1;
    };
    let want = opts.rarity;
    const rank = r => C.RARITIES.indexOf(r);
    if (!want) {
      const odds = ecoOdds ? limit : (C.RELIC_ODDS[source === 'find' ? 'lane' : source] || C.RELIC_ODDS.lane)[act], w = {};
      C.RARITIES.forEach((r, i) => { w[r] = allowed(r) ? odds[i] * share(r) : 0; });
      if (noLegend) w.legendary = 0;
      // Under the economy nothing the floor allows may weigh anything (every one faded): its lowest allowed rarity.
      want = eco && !C.RARITIES.some(r => w[r] > 0) ? C.RARITIES.find(allowed) : pickWeighted(run, w);
    } else if (opts.keepShare) {
      // The master's legendary card: a legendary you hold is kept as often as its share says, else a rare comes.
      const sh = share(want);
      if (sh < 1 && rand(run) >= sh) want = C.RARITIES[Math.max(0, rank(want) - 1)];
    }
    // Rare pity: under the economy only where the floor allows a rare, and counted only by draws that could deal one.
    if (reward && allowed('rare') && run.pity.rare >= C.PITY_RARE && rank(want) < rank('rare')) want = 'rare';
    const i = rank(want);
    let order = [want].concat(C.RARITIES.slice(0, Math.max(0, i)).reverse(), C.RARITIES.slice(i + 1)).filter(r => !(noLegend && r === 'legendary'));
    // An empty rarity falls down first, then up, only ever to a rarity the floor allows (or the one a rule named).
    if (eco) order = order.filter(r => r && (allowed(r) || named(r)));
    for (const r of order) {
      let pool = open(r).filter(id => relicWeight(run, id, base(id)) > 0);
      if (!pool.length) continue;
      if (r === 'rare' || r === 'legendary') {
        const list = r === 'rare' ? 'raresOffered' : 'legendsRound';
        const fresh = pool.filter(id => run[list].indexOf(id) < 0);
        if (fresh.length) pool = fresh;
        else run[list] = run[list].filter(id => pool.indexOf(id) < 0);   // every one offered: the rotation begins again
      }
      const w = {};
      let plain = !held && !comp;
      for (const x of pool) { w[x] = relicWeight(run, x, base(x)); if (w[x] !== 1) plain = false; }
      // Every weight 1 (nothing held, no affinity): the uniform pick it always was.
      const id = plain ? pool[Math.floor(rand(run) * pool.length)] : pickWeighted(run, w);
      if (r === 'rare') run.raresOffered.push(id);
      if (r === 'legendary') { run.legendsRound.push(id); run.legendsOffered.push(id); }
      if (reward && allowed('rare')) run.pity.rare = rank(r) >= rank('rare') ? 0 : run.pity.rare + 1;
      return id;
    }
    return null;
  }
  /* The Dig's find (docs/ROGUELIKE.md 6): two relic cards from the Relic lane's table for the floor, with no
   * legendary and no Standing Order and nothing counted toward pity; the first drawn with affinity. */
  function findDraw(run) {
    const a = relicDraw(run, 'find', { affinity: true });
    const b = a ? relicDraw(run, 'find', { not: [a], complement: true }) : null;
    return [a, b].filter(Boolean);
  }
  /* ---------- Tactics (docs/ENGINE_REWORK.md section 4) ----------
   * run.tactics: the tactics you hold, a copy repeated (each copy gives its own action). Dealt by tacticDraw on dice of
   * their own (a hash of the descent's seed, the room and a count of tactic draws), so every other draw of a descent is
   * the same whichever tactics come. They come two to a card (tacticPair) on an ordinary win's screen, and two at once
   * after an elite or a master (section 7). */
  const tacticCount = (run, id) => C.relicCount(run.tactics || [], id);
  // A tactic you may be dealt: open in the Register, its flag on, what it needs in the army; an expedition's own
  // (T.party) only to that expedition.
  const tacticOpen = (run, T) => unlockOpen(run, T) && (!T.flag || flagOn(run, T.flag)) && (!T.needs || needsMet(run, T.needs)) &&
    (!T.party || T.party === run.startId) && (!T.floorMin || (run.act || 1) >= T.floorMin);
  function giveTactic(run, id) {
    if (!C.TACTICS[id]) return null;
    (run.tactics ||= []).push(id);
    return id;
  }
  /* One tactic card. opts: up (rarity rows up: an elite's and a master's card, "a rarity up"), affinity (weight by the
   * tags you hold), not (tactics already on the screen), rarity (asked for). A rarity with nothing open falls down,
   * then up. Each copy held weighs STACK_FADE (docs/STACKING.md 4.2). Returns a tactic id, or null. */
  function tacticDraw(run, opts) {
    opts = opts || {};
    const not = opts.not || [];
    const act = Math.max(1, Math.min(C.ACTS.length, run.act || 1)) - 1;
    const odds = C.TACTIC_ODDS[Math.min(C.TACTIC_ODDS.length - 1, act + (opts.up || 0))];
    // A shelf that must draw the same card when its room reopens passes dice of its own (opts.rng: the Reading Room's).
    const rng = opts.rng || Engine.makeRng(Engine.hashOf(run.rngState0 ?? run.rngState, 'tactics', run.act, run.pos, run.tacticDraws = (run.tacticDraws || 0) + 1));
    const held = opts.affinity ? heldTags(run) : null;
    const weight = id => {
      const T = C.TACTICS[id], n = held ? (T.tags || []).filter(t => held.has(t)).length : 0;
      return Math.min(C.AFFINITY.max, 1 + C.AFFINITY.per * n) * Math.pow(C.STACK_FADE, tacticCount(run, id));
    };
    const RAR = C.TACTIC_RARITIES;
    const pool = r => Object.keys(C.TACTICS).filter(id => C.TACTICS[id].rarity === r && not.indexOf(id) < 0 && tacticOpen(run, C.TACTICS[id]));
    const pick = (w) => {
      const entries = Object.entries(w).filter(([, v]) => v > 0);
      if (!entries.length) return null;
      let roll = rng() * entries.reduce((a, [, v]) => a + v, 0);
      for (const [k, v] of entries) { roll -= v; if (roll <= 0) return k; }
      return entries[entries.length - 1][0];
    };
    const want = opts.rarity || pick(Object.fromEntries(RAR.map((r, i) => [r, odds[i]])));
    const i = Math.max(0, RAR.indexOf(want));
    for (const r of [RAR[i]].concat(RAR.slice(0, i).reverse(), RAR.slice(i + 1))) {
      const ids = pool(r);
      if (!ids.length) continue;
      return pick(Object.fromEntries(ids.map(id => [id, weight(id)])));
    }
    return null;
  }
  /* Two tactics on one card (docs/ENGINE_REWORK.md 7.2: tactics are simple, so they come two to a card), the first
   * drawn with affinity, the second another; `up` rarity rows up (an elite's 1, a master's 2). One alone when only one
   * is open; null when none is. */
  function tacticPair(run, up) {
    const a = tacticDraw(run, { affinity: true, up: up || 0 });
    if (!a) return null;
    const b = tacticDraw(run, { up: up || 0, not: [a] });
    return { kind: 'tactics', ids: b ? [a, b] : [a], lane: 'tactic' };
  }
  // The reward screens of the engine rework: a descent's, under the revised reward economy.
  const tacticRewards = run => flagOn(run, 'rewardEconomy') && run.mode === 'run';
  const takeSilver = run => {
    if (run.pending?.draft || run.pending?.mixedReward || run.pending?.passOnly) return 0;
    const amount = C.TAKE_SILVER[Math.max(1, Math.min(C.TAKE_SILVER.length, run.act || 1)) - 1];
    return run.pending?.victorySpoils ? Math.floor(amount / 2) : amount;
  };
  function pickSpecialist(run, minTier, excluded = []) {
    let keys = Object.keys(C.SPECIALISTS).filter(id => !C.SPECIALISTS[id].exceptional && !excluded.includes(id));
    if (minTier >= 2) keys = keys.filter(k => C.SPECIALISTS[k].quirks.some(q => (C.QUIRKS[q].tier || 1) >= 2));
    return keys[Math.floor(rand(run) * keys.length)];
  }
  function specialistOffer(run, id, role) {
    const minTier = run.act >= 3 ? 2 : 1;
    id = id || pickSpecialist(run, minTier);
    const S = C.SPECIALISTS[id];
    // The Rat Pit: a specialist of a kind above its ceiling comes as one of its kinds that fits, else as its ceiling's kind.
    const kinds = (S.types || [S.type]).filter(t => rankFits(run, t));
    const type = role || (kinds.length ? (S.type && kinds.includes(S.type) ? S.type : kinds[Math.floor(rand(run) * kinds.length)]) : S.type || S.types[Math.floor(rand(run) * S.types.length)]);
    const o = { kind: 'unit', type, quirks: S.quirks.slice(), specialist: id, slot: 'specialist' };
    if (run.startId === 'watch' && type === 'mine') o.quirks.push('dropGrate');
    if (S.strength0) o.levy = true;
    return o;
  }
  // The first draft seat supplies tactical utility. The remaining seats can offer other roles or specialists.
  // Quality shifts with depth and source. Rank still comes from the existing expedition recruit weights.
  function recruitRoom(run, node) {
    if (node?.kind !== 'recruit' && node?.kind !== 'quartermaster') return null;
    const keys = Object.keys(C.RECRUIT_ROOMS);
    return keys[Engine.hashOf(run.rngState0 ?? run.rngState, 'recruit room', run.act, node.id) % keys.length];
  }
  function recruitDraft(run, source, room) {
    const theme = C.RECRUIT_ROOMS[room];
    const relatedRoles = new Set(run.relics.flatMap(id => (C.RELICS[id]?.links?.with || [])
      .filter(link => link.startsWith('u:')).map(link => link.slice(2))));
    const weightsByRole = C.RECRUIT_WEIGHTS[run.act];
    const depth = Math.max(0, run.act - 1);
    const bonus = { fight: 0, elite: 2, boss: 4, room: 1 }[source];
    const quality = depth + bonus, used = new Set();
    return Array.from({ length: 3 }, (_, i) => {
      const weights = {
        common: Math.max(8, 77 - quality * 9),
        uncommon: 20 + quality * 3,
        rare: 2 + quality * 5,
        legendary: 1 + quality,
      };
      const featured = i === 1 && (source === 'elite' || source === 'boss');
      if (featured) {
        weights.common = 0;
        if (source === 'boss') weights.uncommon = 0;
      }
      const rarity = pickWeighted(run, weights);
      const accepts = type => !used.has(type) && rankFits(run, type) && (theme && i === 0 ? theme.roles.includes(type) :
        i !== 0 || ['runner', 'seer', 'sapper', 'assassin'].includes(type));
      const specialists = Object.keys(C.SPECIALISTS).filter(id => {
        const spec = C.SPECIALISTS[id];
        return !spec.strength0 && (!spec.exceptional || rarity === 'legendary' && (run.act >= 3 || source === 'boss')) &&
          (spec.types || [spec.type]).some(accepts);
      });
      let card;
      if ((rarity === 'legendary' || (source === 'room' && i === 2)) && specialists.length) {
        const id = specialists[Math.floor(rand(run) * specialists.length)];
        const spec = C.SPECIALISTS[id];
        const types = (spec.types || [spec.type]).filter(accepts);
        card = specialistOffer(run, id, types[Math.floor(rand(run) * types.length)]);
      } else {
        const pool = Object.fromEntries(Object.entries(weightsByRole).filter(([type]) =>
          accepts(type) && (i !== 1 || INFO[type].mover) &&
          (!featured || C.EARNABLE.some(q => (C.QUIRKS[q].tier || 1) >= (rarity === 'uncommon' ? 2 : 3) && C.QUIRKS[q].fits(type))))
          .map(([type, weight]) => [type, weight * (i === 2 && relatedRoles.has(type) ? 1.5 : 1)]));
        card = unitOffers(run, 1, 0, pool)[0];
      }
      const ability = (min, max) => rollAbility(run, card.type, card.quirks, min, max, null, true);
      if (i === 0 && theme?.abilities && !card.quirks.some(q => theme.abilities.includes(q))) {
        const fit = theme.abilities.filter(q => C.QUIRKS[q].fits(card.type));
        if (fit.length) card.quirks.push(fit[Math.floor(rand(run) * fit.length)]);
      }
      const common = () => ability(1, 1);
      const add = q => { if (q) card.quirks.push(q); };
      if (rarity === 'common') {
        if (!card.quirks.length && rand(run) < 0.32) add(common());
      } else if (rarity === 'uncommon') {
        const q = ability(2, 2);
        if (q) add(q);
        else { add(common()); add(common()); }
      } else {
        add(ability(3, 3));
        if (quality >= 4 || !card.quirks.length) add(ability(1, 2));
        if (quality >= 5) add(common());
      }
      used.add(card.type);
      const tiers = card.quirks.map(q => C.QUIRKS[q].tier || 0).filter(Boolean);
      card.rarity = rarity === 'legendary' && card.specialist ? 'legendary' :
        tiers.includes(3) || tiers.length >= 3 ? 'rare' :
        tiers.includes(2) || tiers.length >= 2 ? 'uncommon' : 'common';
      card.lane = 'recruit';
      return longFirmPrice(run, card);
    });
  }
  // The Long Firm (a variant): every recruit card is bought, at the trader's price (one already priced keeps its own).
  function longFirmPrice(run, card) {
    if (card && card.kind === 'unit' && effects(run).run.longFirm && !card.loyalty && !card.parts && !card.sanity)
      card.loyalty = priceOf(run, Math.round(C.UNIT_PRICE[card.type] * abilityPrice(card)));
    return card;
  }
  function recruitRoomOffers(run, room) { return recruitDraft(run, 'room', room); }
  /* The Drill lane: shape a piece you have. Teach (one of two abilities, tiers 1-2), Promote (with the calling
   * choice), Retrain sideways; for the Works with 3 parts, its refits. Null when nothing can be shaped. */
  // The piece a Drill card names: one of your last lineup C.DRILL_FIELDED times as often as one on the bench.
  function drillPiece(run, list) {
    const fielded = run.lineup || [], w = {};
    list.forEach((u, i) => { w[i] = fielded.indexOf(u.uid) >= 0 ? C.DRILL_FIELDED : 1; });
    return list[+pickWeighted(run, w)];
  }
  // The Schoolroom Slate’s choice on a card that offers a promotion: two abilities instead.
  const schoolOffers = (run, u) => (effects(run).run.schoolUnpromoted && !teachWhy(run, u) ? [{ uid: u.uid, school: true }] : []);
  function drillOffer(run) {
    const w = {};
    const up = run.army.filter(u => promoteTargets(u, run).length);
    const re = run.army.filter(u => !retrainWhy(run, u));
    if (run.army.some(u => !teachWhy(run, u))) w.teach = C.DRILL_WEIGHTS.teach;
    if (up.length) w.promote = C.DRILL_WEIGHTS.promote;
    if (re.length) w.retrain = C.DRILL_WEIGHTS.retrain;
    if (!Object.keys(w).length) return null;
    const k = pickWeighted(run, w);
    if (k === 'teach') return teachOffer(run);
    if (k === 'promote') { const u = drillPiece(run, up); return { kind: 'promote', uid: u.uid, choices: promoteTargets(u, run).map(to => ({ to })).concat(schoolOffers(run, u)) }; }
    const u = drillPiece(run, re);
    return { kind: 'retrain', uid: u.uid, to: C.RETRAIN[u.type] };
  }
  /* The Changed among the spoils (the occult overhaul's Milestone 2, under the revised reward economy): from Floor II,
   * an elite's recruits hold one of the Changed two times in five, a master's three in five (the draft's first, the one
   * the screen shows beside its featured recruit and its training), taken
   * for its sanity price (C.changedPrice; keep at least one). Drawn from its own seed, never the run's stream. */
  const CHANGED_SPOIL = { elite: 0.4, boss: 0.6 };
  function changedSpoil(run, kind, draft) {
    if (!flagOn(run, 'rewardEconomy') || run.mode !== 'run' || run.act < 2 || !CHANGED_SPOIL[kind] || recruitBlocked(run) || draft.length < 3) return draft;
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'changed spoil', run.act, run.pos, kind));
    if (rng() >= CHANGED_SPOIL[kind]) return draft;
    // A different role from the draft's other two recruits, so the three stay three choices.
    const rec = changedRecruit(run, rng, mindOf(run) === 'lucid', draft.slice(1, 3).map(o => o.type));
    draft[0] = { kind: 'unit', type: rec.type, quirks: rec.quirks, changed: true, sanity: changedCost(run, rec), rarity: 'rare', lane: 'recruit' };
    return draft;
  }
  function rewardOptions(run, kind) {
    const draft = changedSpoil(run, kind, recruitDraft(run, kind));
    const drill = drillOffer(run);
    if (drill) {
      const advanced = kind !== 'fight' && run.act >= 3 && rand(run) < 0.3;
      const candidates = advanced || drill.kind === 'teach' ? run.army.filter(u => !teachWhy(run, u)) : [];
      const choices = [];
      if (candidates.length) {
        const first = candidates.find(u => u.uid === drill.uid) || drillPiece(run, candidates);
        const rest = candidates.filter(u => u !== first);
        const second = rest.length ? drillPiece(run, rest) : null;
        for (const u of [first, second].filter(Boolean)) {
          const qs = teachChoices(run, u);
          if (advanced) {
            const rare = rollAbility(run, u.type, u.quirks, 3, 3);
            if (rare) qs.push(rare);
          }
          choices.push(...qs.map(q => ({ uid: u.uid, q })));
        }
      }
      draft.push(choices.length ? { kind: 'teach', targeted: true, advanced, choices, lane: 'drill' } : { ...drill, lane: 'drill' });
    }
    return draft;
  }
  /* The branches of a base relic a card may offer (Content.EVOLUTIONS): a flagged branch only while its flag is on, a
   * faction's only to its expedition, and none before its floor. */
  function evolutionBranches(run, base) {
    return (C.EVOLUTIONS[base] || []).filter(id => {
      const R = C.RELICS[id];
      return !!R && R.evolution === base && (!R.flag || flagOn(run, R.flag)) && (!R.party || R.party === run.startId) && (!R.floorMin || (run.act || 1) >= R.floorMin);
    });
  }
  // The bases held that may still evolve: held, no branch of theirs held yet, and a branch open.
  const evolvable = run => Object.keys(C.EVOLUTIONS).filter(b => relicCount(run, b) && !run.relics.some(id => C.RELICS[id]?.evolution === b) && evolutionBranches(run, b).length);
  /* A master's evolution card, when one is due (no legendary pity owed): from Floor III, one master in three by the
   * descent's seed, while a base relic is held with no evolution yet (Content.EVOLUTIONS: the Quarrymen’s Dynamite’s two branches, and
   * the flagged branches of the revised catalog). With several bases that may evolve, one is chosen by another hash of the
   * seed, the floor and the room. Drawn by hashes, never the run's stream, so every other draw is as it was; with only
   * the Quarrymen’s Dynamite held (or every flag off) the card is the Quarrymen’s Dynamite’s, exactly as before. Its branches exclude each other:
   * taking one closes the base (takeOffer). */
  function evolutionCard(run, pity) {
    if (pity || run.act < 3) return null;
    const bases = evolvable(run);
    if (!bases.length || Engine.hashOf(run.rngState0, 'Dynamite evolution', run.act, run.pos) % 3 !== 0) return null;
    const base = bases.length === 1 ? bases[0] : bases[Engine.hashOf(run.rngState0, 'evolution base', run.act, run.pos) % bases.length];
    return { kind: 'relic', lane: 'relic', evolution: true, choices: evolutionBranches(run, base).map(id => ({ id })) };
  }
  function victorySpoils(run, kind) {
    if (kind === 'boss') {
      drawState(run);
      const pity = run.act === C.LEGEND_PITY_FLOOR && !run.legendsOffered.length;
      const evo = evolutionCard(run, pity);
      if (evo) return [evo];
      const legendary = rand(run) < C.MASTER_LEGENDARY[run.act - 1] || pity;
      const id = relicDraw(run, 'master3', { rarity: legendary ? 'legendary' : 'rare', keepShare: legendary, affinity: true });
      return id ? [{ kind: 'relic', id, lane: 'relic' }] : [];
    }
    const id = relicDraw(run, kind === 'elite' ? 'elite' : 'lane', { affinity: true });
    return id ? [{ kind: 'relic', id, lane: 'relic' }] : [];
  }
  /* The piece card of an ordinary win (docs/ENGINE_REWORK.md 7.4): a recruit while your roster is smaller than your
   * field, training once it fills it (the early field promotion, the Works' refits, or the drill's card), each the
   * other when it cannot be had. Drawn from the army's development (rewardOptions), as a piece screen's cards are. */
  function pieceCard(run) {
    const options = rewardOptions(run, 'fight');
    const recruits = options.filter(o => o.kind === 'unit');
    const recruit = recruits.length ? recruits[run.stats.wins <= 2 ? 0 : Math.floor(rand(run) * recruits.length)] : null;
    const refits = refitOffers(run);
    const promotion = run.act <= 2 && run.stats.wins <= 2 ? fieldPromotion(run) : null;
    const training = promotion || (refits.length ? { kind: 'refit', lane: 'drill', choices: refits.map(({ uid, what }) => ({ uid, what })) } : options.find(o => o.lane === 'drill'));
    const room = run.army.length < fieldCap(run) && !recruitBlocked(run);
    return (room ? recruit || training : training || recruit) || null;
  }
  /* An ordinary win's screen (the owner, 9 Dec 2026; docs/ENGINE_REWORK.md 7.2): a relic by the ordinary table (a
   * reward's draw, with affinity, so rare pity counts it), a piece (pieceCard) and two tactics (tacticPair); take one,
   * or half the silver. The Patron’s Engraved Card adds its rare relics, a card a copy, from Floor III. */
  function ordinaryOptions(run) {
    drawState(run);
    const out = [];
    const id = relicDraw(run, 'lane', { table: 'ordinary', affinity: true });
    if (id) out.push({ kind: 'relic', id, lane: 'relic' });
    const piece = pieceCard(run);
    if (piece) out.push(piece);
    const pair = tacticPair(run, 0);
    if (pair) out.push(pair);
    const patron = run.act >= 3 ? effects(run).run.monstrousPatron || 0 : 0;
    for (let i = 0; i < patron; i++) {
      const pid = relicDraw(run, 'lane', { rarity: 'rare', not: out.filter(o => o.kind === 'relic').map(o => o.id) });
      if (pid && C.RELICS[pid].rarity === 'rare') out.push({ kind: 'relic', id: pid, lane: 'relic', patron: true });
    }
    return out;
  }
  /* The set-out choice (the owner, 9 Dec 2026; docs/ENGINE_REWORK.md 7.1): as a descent begins, before Floor I's first
   * room, one of a rare piece, a rare tactic and a rare relic, never a legendary, each drawn with the expedition's
   * affinity and only from cards the Register has opened. It comes on top of the expedition's army, relic and tactic.
   * Drawn on dice of its own (the run's stream is put back after the draw and after the taking), so the map's and the
   * fights' dice are the same whichever card is taken. A single fight has none, and neither have the classic rules. */
  const SETOUT_SEED = run => (Engine.hashOf(run.rngState0, 'set out') >>> 0) || 1;
  function aside(run, fn) {
    const keep = run.rngState;
    run.rngState = (Engine.hashOf(SETOUT_SEED(run), run.setOutRolls = (run.setOutRolls || 0) + 1) >>> 0) || 1;
    try { return fn(); } finally { run.rngState = keep; }
  }
  // The rare piece: a recruit of the expedition's that moves, carrying a rare ability (the recruit draft's rare grade).
  function setOutPiece(run) {
    if (recruitBlocked(run)) return null;
    const w = {};
    for (const [t, v] of Object.entries(C.RECRUIT_WEIGHTS[1] || {})) if (INFO[t] && INFO[t].mover && rankFits(run, t)) w[t] = v;
    if (!Object.keys(w).length) return null;
    const card = unitOffers(run, 1, 0, w)[0];
    const q = rollAbility(run, card.type, card.quirks, 3, 3);
    if (!q) return null;
    card.quirks.push(q);
    return longFirmPrice(run, Object.assign(card, { rarity: 'rare', lane: 'recruit' }));
  }
  function setOutOptions(run) {
    return aside(run, () => {
      const out = [];
      const piece = setOutPiece(run);
      if (piece) out.push(piece);
      const tid = tacticDraw(run, { rarity: 'rare', affinity: true });
      if (tid) out.push({ kind: 'tactic', id: tid, lane: 'tactic' });
      const rid = relicDraw(run, 'setout', { rarity: 'rare', affinity: true });
      if (rid && C.RELICS[rid].rarity !== 'legendary') out.push({ kind: 'relic', id: rid, lane: 'relic' });
      return out;
    });
  }
  // Deal the set-out choice to a descent that has not had it (js/ui.js startRun; the playbot's descents). True when it waits.
  function setOut(run) {
    if (!run || run.mode !== 'run' || !tacticRewards(run) || run.setOut || run.stats?.fights) return false;
    run.setOut = 1;
    const options = setOutOptions(run);
    if (!options.length) return false;
    run.screen = 'reward';
    run.pending = { options, setOut: true, passOnly: true };
    return true;
  }
  /* The revised reward economy (the flag rewardEconomy, docs/REWARD_ECONOMY.md): the relic choice after a victory's
   * reward, shown as its own screen (pending.spoils: take one card, or half the silver). An ordinary fight deals none
   * here (its screen is its own, ordinaryOptions); an elite three relics by the elite's table; a master three
   * cards by the master's table, the first relic drawn with affinity and, on Floor III while no legendary has been
   * offered, a legendary (legendary pity). A master's evolution card, when one is due, takes the first of the three
   * places and is never held back by pity. The economy's limits hold for every relic card (relicDraw). */
  function economySpoils(run, kind) {
    if (!flagOn(run, 'rewardEconomy') || (kind !== 'elite' && kind !== 'boss')) return [];
    drawState(run);
    const out = [], ids = () => out.filter(o => o.id).map(o => o.id);
    if (kind === 'boss') {
      const pity = run.act === C.LEGEND_PITY_FLOOR && !run.legendsOffered.length;
      const evo = evolutionCard(run, false);
      if (evo) out.push(evo);
      for (let first = true; out.length < C.ECONOMY.masterChoice; first = false) {
        const id = relicDraw(run, 'master3', first && pity ? { rarity: 'legendary', keepShare: true, affinity: true, not: ids() } : { affinity: first, not: ids() });
        if (!id) break;
        out.push({ kind: 'relic', id, lane: 'relic' });
      }
      return out;
    }
    // The Hunter's Covenant (a pact): one more relic in an elite's spoils, a copy each.
    const more = Math.min(Engine.MANY, pactCount(run, 'huntersCovenant'));
    for (let i = 0; i < C.ECONOMY.eliteChoice + more; i++) {
      const id = relicDraw(run, 'elite', { table: 'elite', affinity: i === 0, complement: i === 1, not: ids() });
      if (id) out.push({ kind: 'relic', id, lane: 'relic' });
    }
    return out;
  }
  function fieldPromotion(run) {
    const trained = run.army.filter(u => INFO[u.type].mover && !teachWhy(run, u));
    const fielded = new Set(run.lineup || []);
    const eligible = trained.filter(u => fielded.has(u.uid));
    const pool = eligible.length ? eligible : trained;
    const chosen = pool.length ? drillPiece(run, pool) : null;
    const other = trained.filter(u => u !== chosen);
    const picks = [chosen, other.length ? drillPiece(run, other) : null].filter(Boolean);
    const choices = picks.flatMap(u => teachChoices(run, u).map(q => ({ uid: u.uid, q })));
    return choices.length ? { kind: 'teach', fieldPromotion: true, targeted: true, choices, lane: 'drill' } : null;
  }
  function battleRewardOptions(run, kind) {
    const options = rewardOptions(run, kind);
    const recruits = options.filter(o => o.kind === 'unit');
    // Early drafts cover basic roles. Later ordinary fights can also offer a more specialized recruit.
    const recruit = kind === 'fight'
      ? recruits[run.stats.wins <= 2 ? 0 : Math.floor(rand(run) * recruits.length)]
      : recruits[1];
    // Under the revised reward economy a victory's screen is the army's development alone; the elite's and the
    // master's relics come after it (economySpoils).
    const [relic] = flagOn(run, 'rewardEconomy') ? [] : victorySpoils(run, kind);
    const refits = refitOffers(run);
    const promotion = kind === 'fight' && run.act <= 2 && run.stats.wins <= 2 ? fieldPromotion(run) : null;
    const upgrade = promotion || (refits.length ? {
      kind: 'refit', lane: 'drill', choices: refits.map(({ uid, what }) => ({ uid, what })),
    } : options.find(o => o.lane === 'drill'));
    const cards = [recruit, relic, upgrade].filter(Boolean);
    for (const candidate of recruits) {
      if (cards.length === 3) break;
      if (candidate !== recruit) cards.push(candidate);
    }
    // The Patron’s Engraved Card: from Floor III, one more card a copy, a rare relic (never another rarity in its place).
    const patron = run.act >= 3 ? effects(run).run.monstrousPatron || 0 : 0;
    for (let i = 0; i < patron; i++) {
      const id = relicDraw(run, 'lane', { rarity: 'rare', not: cards.filter(c => c.kind === 'relic' && c.id).map(c => c.id) });
      if (id && C.RELICS[id].rarity === 'rare') cards.push({ kind: 'relic', id, lane: 'relic', patron: true });
    }
    return cards;
  }
  // The one offer a card's choice makes: a card with choices (Teach's abilities, a promotion's callings, the
  // Works' refits) is taken by one of them.
  // Why a recruit cannot join: the Regimental History’s Last Page, or the Recruiting Sergeant’s Handbill’s price with no sanity to spare.
  const DEVILS_PRICE = 3;
  function unitWhy(run, o) {
    if (recruitBlocked(run)) return LAST_PAGE_WHY;
    if (o && o.loyalty && (run.silver || 0) < o.loyalty) return `It takes ${o.loyalty} silver.`;
    if (o && o.parts && (run.parts || 0) < o.parts) return `It takes ${o.parts} parts.`;
    if (o && o.sanity && run.sanity <= o.sanity) return `It takes ${o.sanity} sanity; keep at least one.`;
    if (effects(run).run.devilsCommission && run.sanity <= DEVILS_PRICE) return `The Recruiting Sergeant’s Handbill asks ${DEVILS_PRICE} sanity; keep at least one.`;
    return null;
  }
  // The Blank Commission: the line of rank read downwards (a 3 to a seer, a 4 to a 3 ... a 7 to a 6).
  const COMMISSION = Object.fromEntries(Object.entries(C.PROMOTE).map(([lo, hi]) => [hi, lo]));
  // The Schoolroom Slate: a promotion taken as two abilities at the soldier's own rank (two a copy).
  function schoolTeach(run, uid) {
    const u = run.army.find(x => x.uid === uid), k = effects(run).run.schoolUnpromoted || 0;
    if (!u || !k || teachWhy(run, u)) return null;
    const got = [];
    for (let i = 0; i < 2 * k; i++) { const q = teachRandom(run, u); if (q) got.push(C.QUIRKS[q].name); }
    return got.length ? `Your ${C.label('player', u.type)} keeps its rank and learns ${got.join(', ')}.` : null;
  }
  // A card of abilities to choose from (each a soldier and an ability), passed for nothing.
  const lessonsCard = choices => [{ kind: 'teach', lane: 'drill', targeted: true, advanced: true, lesson: true, choices }];
  const learnableBy = (run, u, q) => !isLevy(u) && (C.QUIRKS[q].tier || 1) <= 3 && !gainWhy(u.type, u.quirks, q, abilityMultOf(run));
  // The Twice-Written Muster Book: a recruit may inherit an ability a soldier of yours holds (up to three to choose from), a card a copy.
  function bookOfNames(run, u) {
    const k = effects(run).run.bookOfNames || 0;
    for (let i = 0; i < k; i++) {
      const qs = [...new Set(run.army.filter(v => v !== u && !isLevy(v)).flatMap(v => ordinaryOf(run, v)))].filter(q => learnableBy(run, u, q));
      const choices = [];
      while (choices.length < 3 && qs.length) choices.push({ uid: u.uid, q: qs.splice(Math.floor(rand(run) * qs.length), 1)[0] });
      if (choices.length) queueCard(run, 'book_of_names', lessonsCard(choices));
    }
  }
  // The Sitter’s Sketch: a recruitment passed; an ability an offered soldier holds, for a soldier of yours (two
  // soldiers an ability, up to six choices), a card a copy.
  function unfinishedPortrait(run, offers) {
    const k = effects(run).run.unfinishedPortrait || 0;
    const units = (offers || []).filter(o => o && o.kind === 'unit');
    if (!k || !units.length) return;
    const e = new Set(earnable(run));
    const qs = [...new Set(units.flatMap(o => o.quirks || []))].filter(q => e.has(q) && C.QUIRKS[q] && (C.QUIRKS[q].tier || 1) <= 3);
    for (let i = 0; i < k; i++) {
      const choices = [];
      for (const q of qs) {
        const can = run.army.filter(v => learnableBy(run, v, q));
        for (let j = 0; j < 2 && can.length; j++) choices.push({ uid: can.splice(Math.floor(rand(run) * can.length), 1)[0].uid, q });
      }
      if (choices.length) queueCard(run, 'unfinished_portrait', lessonsCard(choices.slice(0, 6)));
    }
  }
  /* The Beetle Drawer: the relics a relic reward may be taken as instead, one more copy of a relic you hold of its
   * rarity that may still be dealt to you (the most held first, up to four). */
  function collectList(run, id) {
    const R = C.RELICS[id];
    if (!R || R.evolution || !effects(run).run.obsessiveCollector) return [];
    const held = relicCounts(run);
    return Object.keys(held).filter(x => x !== id && C.RELICS[x] && C.RELICS[x].rarity === R.rarity && !C.RELICS[x].order && relicOpen(run, C.RELICS[x]) && !relicAddsNothing(run, x))
      .sort((a, b) => held[b] - held[a]).slice(0, 4);
  }
  // Any queued card (the catalog's) is shown now, from a screen that has just closed.
  function showQueued(run) {
    if (run.catalogQueue && run.catalogQueue.length && nextQueuedCard(run, null)) run.screen = 'reward';
  }
  function choiceOf(o, sub) {
    if (!o || !Array.isArray(o.choices)) return o;
    const c = o.choices[sub | 0];
    if (!c) return null;
    const out = Object.assign({}, o, c);
    delete out.choices;
    return out;
  }
  // The pieces a card names (a promotion, a teaching, a retraining, a refit).
  const namedBy = o => (o ? [o.uid].concat((o.choices || []).map(c => c.uid)).filter(Boolean) : []);

  function takeOffer(run, o) {
    if (!o) return null;
    if (o.school) return schoolTeach(run, o.uid);
    if (o.kind === 'unit') {
      if (unitWhy(run, o)) return null;
      const fx = effects(run).run;
      // The Blank Commission: one rank lower on the line of rank (never a specialist or a levy, never below a 2).
      const down = fx.unwrittenCommission && !o.specialist && !o.levy ? COMMISSION[o.type] : null;
      const u = addUnit(run, down || o.type);
      if (!u) return null;
      // The Turncoats’ Ledger: a horror you bribed stays, for its silver (unitWhy has checked the purse).
      if (o.loyalty) silver(run, -o.loyalty);
      // The Foundry Plan: a machine built from its pattern, for its parts (unitWhy has checked them).
      if (o.parts) run.parts = (run.parts || 0) - o.parts;
      // One of the Changed among the spoils, for its sanity (unitWhy has checked the purse).
      if (o.sanity) { sanity(run, -o.sanity, 'spend', 'changed'); wellSpend(run, o.sanity); }
      if (o.changed && run.stats) run.stats.changed = (run.stats.changed || 0) + 1;
      const kit = C.watchTrap(u);
      u.quirks = (o.quirks || []).slice();
      if (kit && !C.watchTrap(u)) u.quirks.push(kit);
      if (o.specialist) u.specialist = o.specialist;
      if (o.rarity) u.recruitRarity = o.rarity;
      if (o.levy) u.levy = true;
      if (down) {
        keepAbilities(run, u, down);
        for (let i = 0; i < fx.unwrittenCommission; i++) { const q = rollAbility(run, u.type, u.quirks, 3, 3) || rollAbility(run, u.type, u.quirks, 2, 2); if (q) u.quirks.push(q); }
      }
      crowned(run, u);
      // The Recruiting Sergeant’s Handbill: every soldier recruited costs 3 sanity (spent of your own will).
      if (fx.devilsCommission) { sanity(run, -DEVILS_PRICE, 'spend', 'devilsCommission'); wellSpend(run, DEVILS_PRICE); }
      bookOfNames(run, u);
      anatomyScan(run);
      const name = u.specialist || C.watchTrap(u) ? roleName(u) : C.label('player', u.type);
      const upgrades = u.quirks.filter(q => !C.WATCH_TRAPS.includes(q));
      return `${articleCap(name)}${upgrades.length && !u.specialist ? ` (${upgrades.map(quirkName).join(', ')})` : ''} joins the expedition${down ? `, one rank lower than offered` : ''}.${fx.devilsCommission ? ` The Recruiting Sergeant’s Handbill takes ${DEVILS_PRICE} sanity.` : ''}`;
    }
    if (o.kind === 'tactic') return giveTactic(run, o.id) ? `You take ${C.TACTICS[o.id].name}.` : null;
    if (o.kind === 'tactics') { const ids = (o.ids || []).filter(id => giveTactic(run, id)); return ids.length ? `You take ${ids.map(id => C.TACTICS[id].name).join(' and ')}.` : null; }
    if (o.kind === 'relic') {
      // The Unpriced Auction Catalogue: a relic won at auction is never sold (run.auctioned, copies by relic).
      if (o.auction) (run.auctioned ||= {})[o.id] = ((run.auctioned && run.auctioned[o.id]) || 0) + 1;
      return [`You take ${C.RELICS[o.id].name}.`].concat(acquireRelic(run, o.id)).join(' ');
    }
    if (o.kind === 'promote') { const p = promote(run, o.uid, false, o.to); return p ? `Your ${C.label('player', p.from)} is now a ${C.label('player', p.to)}.${changedText(p)}` : null; }
    if (o.kind === 'teach' && o.promote) { const p = promote(run, o.uid, true); return p ? `Your ${C.label('player', p.from)} is now a ${C.label('player', p.to)}.${changedText(p)}` : null; }
    if (o.kind === 'teach' && o.mutation) {
      const u = run.army.find(x => x.uid === o.uid);
      return gainMutation(run, u, o.q) ? `Your ${C.label('player', u.type)} takes ${C.QUIRKS[o.q].name}.` : null;
    }
    if (o.kind === 'teach') {
      const cost = o.clerkCost || 0;
      if (run.silver < cost) return null;
      const text = teach(run, o.uid, o.q, o.targeted && o.advanced);
      if (text && cost) silver(run, -cost);
      return text;
    }
    if (o.kind === 'retrain') { const p = retrain(run, o.uid); return p ? `Your ${C.label('player', p.from)} retrains as a ${C.label('player', p.to)}.${changedText(p)}` : null; }
    if (o.kind === 'refit') {
      if (refitWhy(run, o)) return null;
      const u = run.army.find(x => x.uid === o.uid);
      run.parts -= 3;
      if (o.what === 'rank') { const p = promote(run, u.uid, true); return `Refitted: your ${C.label('player', p.from)} is now a ${C.label('player', p.to)}.${changedText(p)}`; }
      u.quirks.push(o.what === 'armour' ? 'steady' : 'quick');
      return `Refitted: your ${C.label('player', u.type)} has ${o.what === 'armour' ? 'armour (wins tied fights)' : 'gears (moves two squares)'}.`;
    }
    return '';
  }

  // Why a refit cannot be made now (no parts, the piece gone, or it cannot take what the refit gives), or null.
  function refitWhy(run, o) {
    const u = run.army.find(x => x.uid === o.uid);
    if (!u) return GONE;
    if ((run.parts || 0) < 3) return 'Needs 3 parts';
    if (o.what === 'rank') return promoteWhy(u);
    return gainWhy(u.type, u.quirks, o.what === 'armour' ? 'steady' : 'quick', abilityMultOf(run));
  }
  const GONE = 'That piece is no longer with you';
  /* Why an offer cannot be taken now, or null: a promotion, a teaching, a retraining or a refit whose piece is gone
   * or cannot take it (a piece can always be taken: the roster has no limit). A card with choices asks of one (`sub`), or, left
   * out, of all of them (null when any can be taken). The screen waits, and nothing is spent. */
  function offerWhy(run, o, sub) {
    if (!o) return null;
    if (Array.isArray(o.choices)) {
      if (sub != null) return o.choices[sub | 0] ? offerWhy(run, choiceOf(o, sub)) : 'No such choice';
      let why = null;
      for (let i = 0; i < o.choices.length; i++) { const w = offerWhy(run, choiceOf(o, i)); if (!w) return null; why = why || w; }
      return why || 'Nothing to choose';
    }
    const u = o.uid != null ? run.army.find(x => x.uid === o.uid) : null;
    if (o.school) return !u ? GONE : teachWhy(run, u);
    if (o.kind === 'unit') return unitWhy(run, o);
    if (o.kind === 'relic') {
      const base = C.RELICS[o.id]?.evolution;
      if (base && (!relicCount(run, base) || run.relics.some(id => C.RELICS[id]?.evolution === base))) {
        return 'The original relic must be held with no evolution yet.';
      }
    }
    if (o.kind === 'promote') return u ? promoteWhy(u, run, o.to != null ? o.to : undefined) : GONE;
    if (o.kind === 'teach' && o.promote) return !u ? GONE : promoteWhy(u);
    if (o.kind === 'teach' && o.clerkCost && run.silver < o.clerkCost) return 'Needs ' + o.clerkCost + ' silver';
    if (o.kind === 'teach' && o.mutation) return !u ? GONE : !C.MUTATIONS[o.q] || !C.MUTATIONS[o.q].fits(u.type) ? 'It does not fit this role.' : u.quirks.includes(o.q) ? 'It has this mutation already.' : null;
    if (o.kind === 'teach') return !u ? GONE : (C.QUIRKS[o.q] && (C.QUIRKS[o.q].tier || 1) > (o.targeted && o.advanced ? 3 : TEACH_MAX)) ? 'Teach gives common and uncommon abilities only' : gainWhy(u.type, u.quirks, o.q, abilityMultOf(run));
    if (o.kind === 'retrain') return retrainWhy(run, u);
    if (o.kind === 'refit') return refitWhy(run, o);
    return null;
  }
  /* Take a card (idx, and sub for one of its choices), or decline the screen for silver (idx null: Take silver,
   * C.TAKE_SILVER by floor). A card that cannot be taken leaves the screen waiting. */
  function chooseReward(run, idx, sub) {
    const pend = run.pending;
    if (run.screen !== 'reward' || !Array.isArray(pend?.options)) return null;
    let text;
    if (idx == null) {
      unfinishedPortrait(run, pend.options);
      if (pend.mixedReward) text = 'You leave the reward.';
      else if (pend.draft) text = 'You pass on recruitment and training.';
      else if (pend.passOnly) text = 'You pass.';
      else { const n = takeSilver(run); silver(run, n); text = `You take ${n} silver and move on.`; }
    } else {
      const card = pend.options[idx];
      if (!card || offerWhy(run, card, sub)) return null;
      // A relic card's choice past the first (the Beetle Drawer): another copy of a relic held, instead.
      const collect = card.kind === 'relic' && !card.choices && sub ? collectList(run, card.id)[sub - 1] : null;
      if (card.kind === 'relic' && !card.choices && sub && !collect) return null;
      const take = () => takeOffer(run, collect ? { kind: 'relic', id: collect, lane: 'relic' } : choiceOf(card, sub));
      text = pend.setOut ? aside(run, take) : take();
      if (!text) return null;
    }
    // A draft's spoils, and under the revised reward economy an elite's or a master's relic choice: their own screen.
    if ((pend.draft || pend.mixedReward) && pend.spoils?.length) {
      run.pending = { options: pend.spoils, boss: pend.boss, elite: pend.elite, victorySpoils: true };
    } else if (pend.quartermaster || (!nextCatalogReward(run, pend) && !nextVeteranChoice(run, pend))) afterReward(run);
    return text;
  }
  /* The Veterans' choice (flag veteranChoice): one screen for each promotion owed, after the reward. The card offers
   * the promotion (up to 6, as field promotions go) and two abilities the soldier may learn at its rank; Pass keeps
   * the rank and learns nothing. */
  function nextVeteranChoice(run, pend) {
    const owed = run.veteranOwed;
    while (owed && owed.length) {
      const uid = owed.shift();
      const u = run.army.find(x => x.uid === uid);
      if (!u) continue;
      const choices = [];
      if (canPromote(u) && C.PROMOTE[u.type] !== 'warlord') choices.push({ uid, promote: true }, ...schoolOffers(run, u));
      for (const q of teachChoices(run, u)) choices.push({ uid, q });
      if (!choices.length) continue;
      run.pending = { options: [{ kind: 'teach', lane: 'drill', targeted: true, veteran: true, choices }], boss: pend && pend.boss, elite: pend && pend.elite,
        catalogTitle: 'A Veteran’s Choice', veteranChoice: true, draft: true };
      return true;
    }
    if (owed) delete run.veteranOwed;
    return false;
  }
  function nextCatalogReward(run, pend) {
    const owed = run.catalogOwed;
    const kind = owed && ['assassin', 'specialist', 'engineer', 'relic', 'market', 'clerk'].find(key => owed[key] > 0);
    if (!kind) return nextQueuedCard(run, pend);
    owed[kind]--;
    let options, title;
    if (kind === 'clerk') {
      title = 'The Clerk’s Carbon';
      const candidates = run.army.filter(u => !teachWhy(run, u));
      const first = candidates.length ? drillPiece(run, candidates) : null;
      const rest = candidates.filter(u => u !== first);
      const second = rest.length ? drillPiece(run, rest) : null;
      const choices = [first, second].filter(Boolean).flatMap(u => teachChoices(run, u).map(q => ({ uid: u.uid, q })));
      if (!choices.length) { owed.clerk = 0; return false; }
      options = [{ kind: 'teach', lane: 'drill', targeted: true, clerkCost: Math.ceil(C.TEACH_PRICE / 2), choices }];
    } else if (kind === 'assassin') {
      options = recruitDraft(run, 'room', 'smugglers');
      if (!options.some(o => o.type === 'assassin')) options[0] = longFirmPrice(run, { ...newcomer(run, 'assassin', ABILITY_CHANCE.reward), kind: 'unit', lane: 'recruit' });
      title = 'The County Hangman’s Contract';
    } else if (kind === 'specialist') {
      options = [];
      for (let i = 0; i < 3; i++) {
        const id = pickSpecialist(run, run.act >= 3 ? 2 : 1, options.map(card => card.specialist));
        if (!id) break;
        options.push(longFirmPrice(run, { ...specialistOffer(run, id), lane: 'recruit' }));
      }
      title = 'The Shipping Office Articles';
    } else {
      options = [];
      const engineering = kind === 'engineer';
      title = engineering ? 'The Harbor-Master’s Grant' : kind === 'market' ? 'The Key to Tallow Court' : 'The Subscribers’ Book';
      for (let i = 0; i < 2; i++) {
        const not = options.map(o => o.id);
        let id;
        if (engineering) {
          const pool = Object.keys(C.RELICS).filter(id => {
            const r = C.RELICS[id];
            return r.tags?.includes('engineer') && ['common', 'uncommon', 'rare'].includes(r.rarity) && !r.artefact &&
              relicOpen(run, r) && relicWeight(run, id) > 0 && !not.includes(id);
          });
          id = pool[Math.floor(rand(run) * pool.length)];
        } else id = relicDraw(run, 'lane', { not, ...(kind === 'market' ? { rarity: 'rare' } : {}) });
        if (id) options.push({ kind: 'relic', id, lane: 'relic' });
      }
    }
    run.pending = { options, boss: pend.boss, elite: pend.elite, catalogTitle: title,
      draft: kind === 'assassin' || kind === 'specialist' || kind === 'clerk', clerkTraining: kind === 'clerk' };
    return true;
  }
  /* ---------- The Terrors at the stair and in the Vault (docs/TERRORS.md 15) ---------- */
  /* Whether a soldier may not be fielded now, though it is no relapse: the Tithe has it sit out this floor, or it fell
   * to Floor VI's first master and the second is fought (the Vault Keeps Both). */
  const sitsOut = (run, u) => !!u && (u.sitsOut === run.act || !!(run.vault && run.vault.second && (run.vault.fallen || []).indexOf(u.uid) >= 0));
  // Not on the field this fight, either way (a relapse joins the host; one sitting out does not).
  const benched = (run, u) => relapses(run, u) || sitsOut(run, u);
  /* The Tithe (Terror 2): what the house may take at this stair. [{ kind, n?, choices? }]: a relic (any held but a
   * curse or an evolution), sanity (while you hold more than it costs), silver (while you hold it), or a soldier (a
   * mover, while you keep another). */
  function titheOptions(run) {
    const T = C.TERROR.tithe, out = [];
    const relics = run.relics.filter((id, i, l) => l.indexOf(id) === i && C.RELICS[id] && !C.RELICS[id].curse && !C.RELICS[id].evolution);
    if (relics.length) out.push({ kind: 'relic', choices: relics });
    if (run.sanity > T.sanity) out.push({ kind: 'sanity', n: T.sanity });
    if (run.silver >= T.silver) out.push({ kind: 'silver', n: T.silver });
    const soldiers = run.army.filter(u => INFO[u.type] && INFO[u.type].mover && !relapses(run, u));
    if (soldiers.length > 1) out.push({ kind: 'soldier', choices: soldiers.map(u => u.uid) });
    return out;
  }
  // Why a tithe cannot be paid (kind, and the relic's id or the soldier's uid), or null.
  function titheWhy(run, kind, sub) {
    if (run.screen !== 'tithe' || !run.pending || !run.pending.tithe) return 'Not at the stair.';
    const o = titheOptions(run).find(x => x.kind === kind);
    if (!o) return 'The house will not take that.';
    if (o.choices && o.choices.indexOf(sub) < 0) return kind === 'relic' ? 'Choose a relic you hold.' : 'Choose a piece.';
    return null;
  }
  function payTithe(run, kind, sub) {
    if (titheWhy(run, kind, sub)) return null;
    const T = C.TERROR.tithe;
    let text;
    if (kind === 'relic') { takeRelic(run, sub); text = `The house takes ${relicName(sub)}.`; }
    else if (kind === 'sanity') { sanity(run, -T.sanity, 'house', 'tithe'); text = `The house takes ${T.sanity} sanity.`; }
    else if (kind === 'silver') { silver(run, -T.silver); text = `The house takes ${T.silver} silver.`; }
    else {
      const u = run.army.find(x => x.uid === sub);
      u.sitsOut = run.act;
      text = `Your ${u.name || u.type} sits out this floor.`;
    }
    run.tithes = (run.tithes || []).concat([{ act: run.act, kind, sub: sub || null }]);
    run.pending = null;
    afterStair(run);
    return text;
  }
  // The bot's tithe (and a default): the silver, else the sanity, else the weakest soldier, else the least relic.
  function titheDefault(run) {
    const o = titheOptions(run), has = k => o.find(x => x.kind === k);
    if (has('silver')) return ['silver'];
    if (has('sanity')) return ['sanity'];
    if (has('soldier')) return ['soldier', has('soldier').choices.map(uid => run.army.find(u => u.uid === uid)).sort((a, b) => unitStrength(a) - unitStrength(b))[0].uid];
    if (has('relic')) return ['relic', has('relic').choices.slice().sort((a, b) => (C.RARITIES || []).indexOf(C.RELICS[a].rarity) - (C.RARITIES || []).indexOf(C.RELICS[b].rarity))[0]];
    return null;
  }
  // After the stair's tithe: the pacts are paid, then the map.
  function afterStair(run) {
    if (run.pacts && run.pacts.length) {
      run.pending = { pacts: run.pacts.slice(), broken: [] };
      run.screen = 'pact-stair';
      return;
    }
    run.screen = 'map';
  }
  /* The Vault Keeps Both (Terror 5): Floor VI's other master wakes as its first falls. The pieces that fell to the first
   * sit out the second (run.vault.fallen); its ordeals are dealt for it (dealFor) in their harsh forms (ordealsFor). */
  function vaultSecond(run) {
    const first = bossOf(run, run.act), other = (C.BOSS_POOL[run.act] || []).find(id => id !== first);
    if (!other || run.vault) return false;
    // Who fell to the first sits out the second; if that would leave nothing that moves to field, none sits out (the
    // rule never leaves a won descent with no one to send).
    let fallen = (run.lastFell || []).slice();
    if (!run.army.some(u => INFO[u.type] && INFO[u.type].mover && u.sitsOut !== run.act && fallen.indexOf(u.uid) < 0)) fallen = [];
    run.vault = { first, second: other, fallen };
    run.bosses[run.act] = other;
    const node = run.map.rows.flat().find(n => n.kind === 'boss');
    run.result = null;
    setupFight(run, node);
    return true;
  }
  function afterReward(run) {
    const wasBoss = run.pending && run.pending.boss;
    run.pending = null;
    if (wasBoss) {
      if (run.act >= C.ACTS.length && hasTerror(run, 5) && !run.vault && vaultSecond(run)) return;
      if (run.act >= C.ACTS.length) return endRun(run, true, 'victory');
      run.act++;
      covenantEnds(run);
      if (run.act >= 4 && (run.haunts || 0) >= 3) deed(run, 'hauntsDeep');
      // The Bell-Rope (an accession): a Haunt leaves you on each new floor, a copy each.
      if (run.haunts && effects(run).run.bellRope) run.haunts = Math.max(0, run.haunts - effects(run).run.bellRope);
      run.pos = null;
      run.map = generateMap(run);
      // The Annotated Floor-Plan (an accession): one room of the new floor's first two rows to change, a copy each.
      for (let i = 0; i < Math.min(Engine.MANY, effects(run).run.floorPlan || 0) && planRooms(run).length; i++) (run.boons ||= []).push({ kind: 'plan', src: 'annotated_floorplan', floor: run.act });
      // Nerve (docs/VARIETY.md item 3): a new floor raises the limit and restores nothing; rest sites, the inn, a
      // fallen master and some relics give sanity back.
      // The steady ceiling (docs/SANITY.md 5.2): the limit rises more after a floor with no rout. Nothing is restored.
      const rise = run.floorRouted ? C.SANITY.maxPerFloor : C.SANITY.maxSteady;
      run.maxSanity += rise;
      accountMax(run, rise, 'stair');
      // The sanity rebalance (a flag, C.applySanity): from Floor stairRestore down, the stair restores what it adds.
      if (C.SANITY.stairRestore && run.act >= C.SANITY.stairRestore) sanity(run, rise, 'recovery', 'stair');
      run.floorRouted = false;
      run.newFloor = true;
      run.reinforced = [];
      anatomistsNotes(run);   // a Notes draft owed and held back by last floor's limit
      // The pack follows (the Kennel): a litter comes down after every master, a Terrier for every three dogs.
      const every = effects(run).run.follows;
      if (every) {
        const animals = C.STARTS[run.startId].animals || [];
        // The Rat-Pit (an event) makes the next litter larger.
        // The Stud Book (the Kennel's page): one Terrier more a copy.
        const n = Math.min(Engine.MANY, Math.max(1, Math.floor(run.army.filter(u => animals.indexOf(u.type) >= 0).length / every)) + (run.litterBonus || 0) + loreCount(run, 'studBook'));
        delete run.litterBonus;
        for (let i = 0; i < n; i++) { const u = recruitUnit(run, 'runner', ABILITY_CHANCE.stair); if (u) run.reinforced.push(u.uid); }
      }
      // No free pieces come down the stair any more (pass 5.5): pieces come from rewards, recruits and the trader.
      // openStair stays only so that a save made on the stair screen can finish it.
      // The Tithe (Terror 2): the house takes its tithe before the pacts are paid.
      if (hasTerror(run, 2) && titheOptions(run).length) {
        run.pending = { tithe: true };
        run.screen = 'tithe';
        return;
      }
      return afterStair(run);
    }
    run.screen = 'map';
  }
  /* The stair (docs/ROGUELIKE.md 6): word goes up, and more of the town comes down after you. Take 2 of 4 (3 of 5
   * from Floor V); any one of those picks may go to the Teach card instead, shaping a piece rather than adding one.
   * Chosen pieces wait on the bench (run.reinforced). */
  function openStair(run) {
    const picks = run.act >= 5 ? 3 : 2;
    const offers = unitOffers(run, picks + 2, ABILITY_CHANCE.stair).map(o => longFirmPrice(run, Object.assign(o, { lane: 'recruit' })));
    const t = teachOffer(run);
    run.pending = { stair: true, offers, teach: t ? Object.assign(t, { lane: 'drill' }) : null, picks, taken: [] };
    run.screen = 'stair';
  }
  const stairLeft = run => (run.pending && run.pending.stair) ? run.pending.picks - run.pending.taken.length : 0;
  // Why a stair card cannot be taken (idx: an offer's index, or 'teach'), or null.
  function stairWhy(run, idx, sub) {
    const p = run.pending;
    if (!p || !p.stair) return 'Not at the stair';
    if (p.taken.length >= p.picks) return 'No picks left';
    if (p.taken.indexOf(idx) >= 0) return 'Already taken';
    const o = idx === 'teach' ? p.teach : p.offers[idx];
    if (!o) return 'No such card';
    return offerWhy(run, o, sub);
  }
  function stairPick(run, idx, sub) {
    if (stairWhy(run, idx, sub)) return null;
    const p = run.pending, o = idx === 'teach' ? p.teach : p.offers[idx];
    const before = run.army.length;
    const text = takeOffer(run, choiceOf(o, sub));
    if (!text) return null;
    if (run.army.length > before) (run.reinforced = run.reinforced || []).push(run.army[run.army.length - 1].uid);
    p.taken.push(idx);
    if (p.taken.length >= p.picks) stairDone(run);
    return text;
  }
  function stairDone(run) { run.pending = null; run.screen = 'map'; }

  function breakPact(run, i) {
    if (run.screen !== 'pact-stair' || !run.pending.pacts[i] || run.pending.broken.includes(i)) return false;
    run.pending.broken.push(i);
    return true;
  }

  function settlePacts(run) {
    if (run.screen !== 'pact-stair') return false;
    const kept = [], p = run.pending;
    for (const [i, id] of p.pacts.entries()) {
      const item = C.PACTS[id];
      if (!item) continue;
      if (!p.broken.includes(i) && run.sanity > item.upkeep) {
        sanity(run, -item.upkeep, 'pact', 'pact:' + id);
        kept.push(id);
      } else {
        const strongest = run.army.filter(u => INFO[u.type].mover).sort((a, b) => INFO[b.type].rank - INFO[a.type].rank)[0];
        if (strongest) strongest.quirks.push('marked');
      }
    }
    run.pacts = kept;
    floorBoons(run);
    stairDone(run);
    return true;
  }
  function recruitPick(run, idx) {
    const offers = run.pending?.offers;
    if (run.screen !== 'recruit' || !Array.isArray(offers)) return null;
    if (idx != null && (!offers[idx] || offerWhy(run, offers[idx]))) return null;
    if (idx == null) unfinishedPortrait(run, offers);
    const text = idx == null ? 'You go on alone.' : takeOffer(run, offers[idx]);
    if (!text) return null;
    run.pending = null; run.screen = 'map';
    showQueued(run);
    return text;
  }

  /* The Dig's find (findDraw): keep one of the relics (idx), or leave them (null); then the fight's reward screen. */
  function takeFind(run, idx) {
    const p = run.pending;
    if (run.screen !== 'find' || !p || !Array.isArray(p.find)) return null;
    const id = idx == null ? null : p.find[idx];
    if (idx != null && !id) return null;
    const notes = id ? acquireRelic(run, id) : [];
    run.pending = p.then || null;
    run.screen = p.then ? 'reward' : 'map';
    return id ? [`You keep ${C.RELICS[id].name}.`].concat(notes).join(' ') : 'You leave them in the spoil.';
  }
  /* The trader (docs/ROGUELIKE.md 6): a light piece, a middle one, a heavy one, a trap and a specialist (a piece
   * with an ability for certain, uncommon or rarer from Floor III); three relics (relicOffers); and the Provisions
   * shelf, C.PROVISION_SHELF of the provisions that may be sold here. */
  function shopOffers(run) {
    const price = o => Object.assign(o, { price: priceOf(run, Math.round(C.UNIT_PRICE[o.type] * abilityPrice(o))) });
    const units = SHOP_SLOTS.map(sl => unitOffers(run, 1, ABILITY_CHANCE.shop, sl.types)[0]).map(price);
    units.push(price(Object.assign(specialistOffer(run), { slot: 'specialist' })));
    const relics = relicOffers(run).map(o => Object.assign(o, { price: priceOf(run, C.RELICS[o.id].price) }));
    const provisions = provisionShelf(run).map(id => ({ kind: 'relic', id, provision: true, price: provisionPrice(run, id) }));
    // The fence (the Burglars): one stolen relic, rare or better, under the counter, at a fifth over its price.
    if (effects(run).run.fence) {
      const id = relicDraw(run, 'trader', { rarity: 'rare', not: relics.map(o => o.id) });
      if (id) relics.push({ kind: 'relic', id, stolen: true, price: priceOf(run, Math.round(C.RELICS[id].price * 1.2)) });
    }
    return { units, relics, provisions };
  }
  function shuffleWith(items, rng) {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }
  function pickShopStock(run, offers, rng) {
    const services = Object.keys(SERVICES).filter(k => serviceAvailable(run, k));
    const groups = Object.entries({ units: offers.units, relics: offers.relics, provisions: offers.provisions, services }).map(([key, items]) => ({
      key, items: shuffleWith(items, rng),
    })).filter(g => g.items.length);
    const stock = { units: [], relics: [], provisions: [], services: [], sold: [] };
    const count = rng() < 0.5 ? 3 : 4;
    const first = shuffleWith(groups, rng);
    const fence = first.findIndex(g => g.key === 'relics' && g.items.some(o => o.stolen));
    if (fence >= 0) {
      const [group] = first.splice(fence, 1);
      const stolen = group.items.findIndex(o => o.stolen);
      group.items.push(...group.items.splice(stolen, 1));
      first.unshift(group);
    }
    for (const group of first.slice(0, 3)) stock[group.key].push(group.items.pop());
    for (let size = Math.min(3, groups.length); size < count; size++) {
      const remaining = groups.filter(g => g.items.length);
      if (!remaining.length) break;
      const group = remaining[Math.floor(rng() * remaining.length)];
      stock[group.key].push(group.items.pop());
    }
    return stock;
  }
  function openShop(run) {
    const credit = effects(run).run.lettersOfCredit || 0;
    if (credit) run.victoryCredit = Math.min(Engine.MANY, (run.victoryCredit || 0) + 2 * credit);
    const seen = (run.raresOffered || []).slice();
    const offers = shopOffers(run);
    // The Antiquary (the revised reward economy): every relic drawn stands on the shelf, the fence's last; the other
    // shelves are stocked as the trader's are.
    if (flagOn(run, 'rewardEconomy')) {
      run.pending = pickShopStock(run, Object.assign({}, offers, { relics: [] }), rngOf(run));
      run.pending.relics = offers.relics;
      run.pending.antiquary = true;
      // One tactic beside the relics (docs/ENGINE_REWORK.md section 8), for silver, the Burglars' discount applied.
      const tid = tacticRewards(run) ? tacticDraw(run, { affinity: true }) : null;
      if (tid) run.pending.tactics = [{ kind: 'tactic', id: tid, lane: 'tactic', price: priceOf(run, C.TACTIC_PRICE.silver[C.TACTICS[tid].rarity]) }];
    } else run.pending = pickShopStock(run, offers, rngOf(run));
    // Only curios that reach the trader's display count toward the rare rotation.
    const shown = new Set(run.pending.relics.map(o => o.id));
    const discarded = new Set(offers.relics.filter(o => !shown.has(o.id)).map(o => o.id));
    run.raresOffered = run.pending.relics.some(o => C.RELICS[o.id].rarity === 'rare')
      ? run.raresOffered.filter(id => !discarded.has(id) || seen.includes(id))
      : seen;
    run.screen = 'shop';
  }
  function serviceAvailable(run, what) {
    if (what === 'rest') return !pactCount(run, 'hungryShelf');
    if (what === 'cleanse') return run.army.some(u => u.quirks.includes('marked'));
    if (what === 'promote') return run.army.some(u => canPromote(u, run));
    return run.army.some(u => !teachWhy(run, u));
  }
  function shopHasService(run, what) {
    return !run.pending?.services || run.pending.services.includes(what);
  }
  // The provisions this visit's shelf may show: those open by floor, held or not (docs/STACKING.md 4.2), save one
  // whose next copy would change nothing.
  function provisionPool(run) {
    return Object.keys(C.PROVISIONS).filter(id => C.RELICS[id] && (run.act || 1) >= (C.PROVISIONS[id].floorMin || 1) && relicWeight(run, id) > 0);
  }
  /* The shelf: C.PROVISION_SHELF provisions drawn by weight without replacement (each copy held fades one by
   * STACK_FADE), so it never shows one twice. With nothing held, the shuffle it always was. */
  function provisionShelf(run) {
    const pool = provisionPool(run);
    if (pool.every(id => relicWeight(run, id) === 1)) return shuffled(run, pool).slice(0, C.PROVISION_SHELF);
    const out = [];
    while (out.length < C.PROVISION_SHELF) {
      const w = {};
      for (const id of pool) if (out.indexOf(id) < 0) w[id] = relicWeight(run, id);
      if (!Object.keys(w).length) break;
      out.push(pickWeighted(run, w));
    }
    return out;
  }
  /* A provision's price on this floor, less the run's discount. The Witch Bottle's grows by half again for every
   * bottle had this descent (run.bottlesBought): 110, 165, 250, 370..., rounded to 5 (docs/STACKING.md 8.2). */
  function provisionPrice(run, id) {
    const pr = C.PROVISIONS[id].price, act = Math.max(1, run.act || 1) - 1;
    let p = Array.isArray(pr) ? pr[Math.min(pr.length - 1, act)] : pr;
    if (id === 'witch_bottle' && run.bottlesBought > 0) p = Math.round(p * Math.pow(C.BOTTLE_RISE, run.bottlesBought) / 5) * 5;
    return priceOf(run, p);
  }
  function priceOf(run, base) { return Math.round(base * (1 - (effects(run).run.discount || 0))); }
  /* A trader's service's price: the inn's rises by half again for every night bought this descent (C.innPrice, docs/
   * SANITY.md 3.4), and the discount comes after the rise. */
  function servicePrice(run, what) {
    const sv = SERVICES[what];
    if (!sv || (what === 'rest' && pactCount(run, 'hungryShelf'))) return Infinity;
    return priceOf(run, what === 'rest' ? C.innPrice(run.innNights || 0) : sv.price);
  }
  const SERVICES = {
    rest: { name: 'A night at the inn', text: `Recover ${C.INN.restore} sanity. Each night costs half as much again.`, price: C.INN.price },
    promote: { name: 'Training', text: 'Promote one piece a rank.', price: C.PROMOTE_PRICE },
    teach: { name: 'A tutor', text: 'Teach one piece one of two abilities (common or uncommon).', price: C.TEACH_PRICE },
    cleanse: { name: 'Cleansing rite', text: 'Remove one Mark from a piece.', price: 25 },
  };
  /* The two abilities a piece is offered to learn here (camp Study, the trader's tutor): rolled once a visit for
   * each piece and kept on the screen, so asking again shows the same two. They are rolled for the piece's role
   * (p.studyType): a piece retrained at camp or promoted by the trader is offered two that fit what it is now. One
   * lesson a piece a visit (p.taught): the tutor's "one of two" is one. */
  function studyWhy(run, u) {
    const p = run.pending;
    if (u && p && (p.taught || []).indexOf(u.uid) >= 0) return 'It has had its lesson this visit.';
    return teachWhy(run, u);
  }
  function studyChoices(run, uid) {
    const p = run.pending, u = run.army.find(x => x.uid === uid);
    if (!p || !u || studyWhy(run, u)) return [];
    p.study = p.study || {};
    p.studyType = p.studyType || {};
    if (!p.study[uid] || (p.studyType[uid] && p.studyType[uid] !== u.type)) { p.study[uid] = teachChoices(run, u); p.studyType[uid] = u.type; }
    return p.study[uid].filter(q => !gainWhy(u.type, u.quirks, q, abilityMultOf(run)));
  }
  const recruitPrice = (run, o) => Math.max(1, o.price - (run.recruitDiscount || 0));
  /* The Two-Handed Bill of Sale (the Burglars, batch I3): a relic bought at the trader takes a quarter off the next recruit
   * bought there, and a recruit bought a quarter off the next relic (a quarter a copy: all of it at four). Something bought
   * at a discount gives none, so the two never feed each other, and a discount waiting is not raised by a second purchase.
   * run.contract: the discounts waiting, { unit, relic }. */
  function contractCut(run, what) {
    const k = effects(run).run.crookedContract || 0;
    return k && (what === 'unit' || what === 'relic') && run.contract && run.contract[what] ? Math.min(1, 0.25 * k) : 0;
  }
  // A card's price on the trader's shelf: a recruit's less the Quartermaster’s Requisitions’ discount, then the Two-Handed Bill of Sale’s.
  function shelfPrice(run, what, o) {
    const base = what === 'unit' ? recruitPrice(run, o) : o.price, cut = contractCut(run, what);
    return cut && Number.isFinite(base) ? Math.max(0, Math.round(base * (1 - cut))) : base;
  }
  function contractBought(run, what, cut) {
    if (!effects(run).run.crookedContract || (what !== 'unit' && what !== 'relic')) return;
    const c = run.contract = Object.assign({ unit: false, relic: false }, run.contract);
    if (cut) c[what] = false;
    else c[what === 'unit' ? 'relic' : 'unit'] = true;
  }
  function traderSpend(run, price) {
    const copies = effects(run).run.benefactor || 0;
    if (copies) oweCatalog(run, 'relic', copies * catalogThreshold(run, 'benefactor', price, 100));
    silver(run, -price);
  }
  /* The Treasurer’s Scales’ price in sanity for a card on the trader's shelves (1 for every 5 silver a copy, rounded up),
   * or null: not held, or a provision that saves or gives back sanity. */
  const savesSanity = id => { const R = C.RELICS[id]; return !!R && Object.keys(Object.assign({}, R.run, R.mods)).some(k => /sanity|reveal/i.test(k)); };
  function treasuryPrice(run, what, o) {
    const k = effects(run).run.unholyTreasury || 0;
    if (!k || !o || (what !== 'unit' && what !== 'relic' && what !== 'provision') || (o.kind === 'relic' && savesSanity(o.id))) return null;
    const price = shelfPrice(run, what, o);
    return Number.isFinite(price) ? Math.max(1, Math.ceil(price / (5 * k))) : null;
  }
  // pay: 'sanity' pays a card's price with the Treasurer’s Scales (no first-relic sanity back, and the relic cannot be sold).
  function buy(run, what, arg, choice, pay) {
    const p = run.pending;
    let price, text;
    if (what === 'unit' || what === 'relic' || what === 'provision' || what === 'tactic') {
      const o = (what === 'unit' ? p.units : what === 'relic' ? p.relics : what === 'tactic' ? p.tactics || [] : p.provisions || [])[arg];
      if (!o || p.sold.indexOf(what + arg) >= 0 || offerWhy(run, o)) return null;
      price = shelfPrice(run, what, o);
      const cut = contractCut(run, what);
      const cost = pay === 'sanity' ? treasuryPrice(run, what, o) : null;
      if (pay === 'sanity' ? cost == null || run.sanity <= cost : run.silver < price) return null;
      const heal = cost == null && what === 'relic' && !p.sold.some(id => id.startsWith('relic')) ? effects(run).run.relicPurchaseHeal || 0 : 0;
      if (cost != null) {
        sanity(run, -cost, 'spend', 'treasury:' + (o.id || what)); wellSpend(run, cost);
        if (o.kind === 'relic') (run.sanityBought ||= {})[o.id] = (run.sanityBought[o.id] || 0) + 1;
      } else traderSpend(run, price);
      p.sold.push(what + arg);
      contractBought(run, what, cut);
      if (what === 'unit') {
        run.recruitDiscount = 0;
        const charter = effects(run).run.mercenaryCharter || 0;
        if (charter) oweCatalog(run, 'specialist', charter * catalogThreshold(run, 'mercenary', 1, 3));
      }
      const offer = takeOffer(run, o);
      if (!heal) return offer;
      const before = run.sanity;
      sanity(run, heal, 'recovery', 'relicPurchaseHeal');
      const gained = run.sanity - before;
      return gained ? `${offer} The Counterseal restores ${gained} sanity.` : offer;
    }
    const s = SERVICES[what];
    if (!s || !shopHasService(run, what) || run.silver < servicePrice(run, what)) return null;
    price = servicePrice(run, what);
    if (what === 'rest') { sanity(run, innRestore(run), 'recovery', 'inn'); run.haunts = 0; run.innNights = (run.innNights || 0) + 1; text = 'You sleep without dreaming. Mostly.'; }
    if (what === 'promote') { const r = promote(run, arg, false, choice); if (!r) return null; if (p.study) delete p.study[arg]; text = `Your ${C.label('player', r.from)} is now a ${C.label('player', r.to)}.${changedText(r)}`; }
    if (what === 'teach') { if (studyChoices(run, arg).indexOf(choice) < 0) return null; text = teach(run, arg, choice); if (!text) return null; (p.taught = p.taught || []).push(arg); }
    // Cleanse takes away one Mark, at its price per Mark (docs/STACKING.md 4.3).
    if (what === 'cleanse') {
      const u = run.army.find(x => x.uid === arg), i = u ? u.quirks.lastIndexOf('marked') : -1;
      if (i < 0) return null;
      u.quirks.splice(i, 1);
      text = u.quirks.indexOf('marked') < 0 ? `Your ${C.label('player', u.type)} is no longer watched.` : `One Mark is lifted from your ${C.label('player', u.type)}; the house still watches it.`;
    }
    traderSpend(run, price);
    return text;
  }
  /* The fence (the Burglars): at the trader, a relic you hold sells for half its price. */
  function sellPrice(id) { const R = C.RELICS[id]; const pr = R && R.price; return Math.max(5, Math.round((Array.isArray(pr) ? pr[0] : pr || 20) / 2)); }
  function sellWhy(run, id) {
    if (C.RELICS[id]?.evolution) return 'An evolution stays with the descent.';
    if (!effects(run).run.fence) return 'Only the Burglars fence relics.';
    if (run.screen !== 'shop') return 'Only at the trader.';
    if (run.relics.indexOf(id) < 0) return 'Not held.';
    if (C.RELICS[id] && C.RELICS[id].curse) return 'No one will buy it.';
    if (id === 'kings_ransom' && flagOn(run, 'kingsRansom')) return 'The ransom is paid; it cannot be sold back.';
    if ((run.sanityBought && run.sanityBought[id] || 0) >= relicCount(run, id)) return 'Bought with sanity: the trader will not take it back.';
    if ((run.auctioned && run.auctioned[id] || 0) >= relicCount(run, id)) return 'Won at auction: the trader will not take it back.';
    return null;
  }
  /* The Unpriced Auction Catalogue (the Burglars, batch I3): a relic sold to the fence offers a card of two relics one rarity lower
   * (a card a copy; none for a common), drawn as an event's relic is (never a Standing Order, never a legendary, nothing
   * counted toward pity). A relic taken from it is marked (run.auctioned) and never sold, so it never feeds another. */
  const AUCTION_LOWER = { uncommon: 'common', rare: 'uncommon', legendary: 'rare' };
  function blackAuction(run, id, k) {
    const want = AUCTION_LOWER[C.RELICS[id] && C.RELICS[id].rarity];
    if (!want) return;
    for (let i = 0; i < k; i++) {
      const opts = [];
      for (let j = 0; j < 2; j++) {
        const not = opts.map(o => o.id).concat([id]);
        // Only a rarity with a relic left: the draw never falls to another rarity here.
        if (!relicPool(run, want).some(x => not.indexOf(x) < 0 && !C.RELICS[x].order && relicWeight(run, x) > 0)) break;
        const r = relicDraw(run, 'event', { rarity: want, not });
        if (r && C.RELICS[r].rarity === want) opts.push({ kind: 'relic', id: r, lane: 'relic', auction: true });
      }
      queueCard(run, 'black_auction', opts);
    }
  }
  function sell(run, id) {
    if (sellWhy(run, id)) return null;
    const i = run.relics.indexOf(id);
    const market = effects(run).run.blackMarket || 0;
    run.relics.splice(i, 1);
    if (market) oweCatalog(run, 'market', market * catalogThreshold(run, 'market', 1, 3));
    const auction = effects(run).run.blackAuction || 0;
    if (auction) blackAuction(run, id, auction);
    const n = sellPrice(id);
    silver(run, n);
    return `The trader takes ${C.RELICS[id] ? C.RELICS[id].name : 'it'} for ${n} silver.`;
  }
  function leave(run) { run.pending = null; run.screen = 'map'; showQueued(run); }

  const innRestore = run => gloryHalf(run, C.INN.restore - (hasReserve(run, 'lean') ? C.TERROR.inn : 0));
  // The Hand of Glory (a cursed accession): a night's rest restores half, rounded down.
  const gloryHalf = (run, n) => (Array.isArray(run.relics) && effects(run).run.gloryCurse ? Math.floor(n / 2) : n);
  function restAmount(run) { return gloryHalf(run, C.SANITY.rest - (hasReserve(run, 'lean') ? C.TERROR.rest : 0)); }
  /* The Tooth-Lidded Box: at a rest site, a relic you hold (never the start relic, a curse or the Paper-Crowned Strongbox) is eaten and
   * a soldier you choose learns three abilities; once a night a copy, and the night stays yours. */
  function eatWhy(run, id, uid) {
    const k = effects(run).run.relicEater || 0;
    if (!k) return 'No Tooth-Lidded Box.';
    if (run.screen !== 'camp' || !run.pending) return 'Only at a rest site.';
    if ((run.pending.eaten || 0) >= k) return 'It has eaten tonight.';
    if (id != null) {
      const R = C.RELICS[id];
      if (!relicCount(run, id)) return 'Not held.';
      if (!R || R.rarity === 'start' || R.curse || id === 'kings_ransom') return 'It will not eat that.';
    }
    if (uid != null) {
      const u = run.army.find(x => x.uid === uid);
      if (!u || isLevy(u)) return GONE;
      return teachWhy(run, u);
    }
    return null;
  }
  const eatable = run => [...new Set(run.relics)].filter(id => !eatWhy(run, id, null));
  function campEat(run, id, uid) {
    if (eatWhy(run, id, uid)) return null;
    const u = run.army.find(x => x.uid === uid);
    takeRelic(run, id);
    run.pending.eaten = (run.pending.eaten || 0) + 1;
    const got = [];
    for (let i = 0; i < 3; i++) { const q = teachRandom(run, u); if (q) got.push(C.QUIRKS[q].name); }
    return `The Tooth-Lidded Box takes ${C.RELICS[id].name}. Your ${C.label('player', u.type)} learns ${got.join(', ') || 'nothing more'}.`;
  }
  function canWhelp(run) { return !recruitBlocked(run) && !!effects(run).run.litters && run.army.filter(u => (C.STARTS[run.startId].animals || []).indexOf(u.type) >= 0).length >= 2; }
  function campWhelp(run) {
    if (!canWhelp(run)) return null;
    const u = recruitUnit(run, 'runner', ABILITY_CHANCE.stair); leave(run);
    return `Two of the dogs have whelped in the straw. A new ${C.label('player', u.type)}${u.quirks.length ? ` (${quirkName(u.quirks[0])})` : ''} joins the pack.`;
  }
  /* The Binding (the Order's track; docs/EXPEDITIONS.md): at a rest site, once a visit and free of the night, two
   * pieces become one. The one that stays takes the higher rank's role, rises one rank if they shared a rank, keeps
   * every ability of both (those its role cannot run turn, as a promotion's do), and the tide marks it with one new
   * common ability. The other is gone for good. Never a trap. */
  function bindWhy(run, keepUid, vesselUid) {
    if (!effects(run).run.binding) return 'Only the Order binds.';
    if (run.screen !== 'camp') return 'Only at a rest site.';
    if (run.pending && run.pending.bound) return 'One binding a night.';
    const k = run.army.find(u => u.uid === keepUid), v = vesselUid != null ? run.army.find(u => u.uid === vesselUid) : null;
    if (!k || (vesselUid != null && !v)) return GONE;
    if (k.type === 'mine' || (v && v.type === 'mine')) return 'A trap cannot be bound.';
    if (v && k === v) return 'Choose two different pieces.';
    if (v && run.army.filter(u => INFO[u.type].mover && u !== v).length < 1) return 'Something must be left to move.';
    return null;
  }
  function bindResult(run, k, v) {
    const rk = INFO[k.type].rank, rv = INFO[v.type].rank;
    let to = rv > rk ? v.type : k.type;
    if (rk === rv) to = C.PROMOTE[k.type] || (C.CALLINGS[k.type] || []).find(t => kindOf(run, t) === kindOf(run, k.type)) || (C.CALLINGS[k.type] || [])[0] || k.type;
    return to;
  }
  function bind(run, keepUid, vesselUid) {
    if (vesselUid == null || bindWhy(run, keepUid, vesselUid)) return null;
    const k = run.army.find(u => u.uid === keepUid), v = run.army.find(u => u.uid === vesselUid);
    const from = k.type, to = bindResult(run, k, v);
    // Every copy of every ability of both (docs/STACKING.md 4.3: a piece may hold an ability any number of times). A
    // mutation is one copy and keeps its exclusions (C.mutationFits): one the piece holds already, or that it cannot take,
    // goes with the vessel; one lent for the floor (the Last Covenant, u.lent) stays lent, so binding never keeps it.
    for (const q of v.quirks || []) {
      if (C.MUTATIONS[q]) {
        if (!C.mutationFits(q, to, run.startId, k.quirks)) continue;
        if ((v.lent || []).includes(q)) (k.lent ||= []).push(q);
      }
      k.quirks.push(q);
    }
    k.kills += v.kills || 0;
    const r = to !== k.type ? becomes(run, k, to) : { from, to, unit: k, changed: keepAbilities(run, k, k.type) };
    // The tide's mark: one of the Order's own (C.TIDE_MARKS), each with its price; a common one if it holds them all.
    // A mark it holds already may come again, a fifth less often for each copy (docs/STACKING.md 4.3); one whose next
    // copy would add nothing is not drawn.
    const marks = {};
    for (const q of C.tideMarksFor(run.flags)) if (C.QUIRKS[q].fits(k.type) && !addsNothing(k.quirks, q, k.type, abilityMultOf(run))) marks[q] = Math.pow(C.STACK_FADE, copiesIn(k.quirks, q));
    const mark = Object.keys(marks).length ? pickWeighted(run, marks) : rollAbility(run, k.type, k.quirks, 1, 1);
    if (mark) k.quirks.push(mark);
    removeUnit(run, v.uid);
    if (Array.isArray(run.lineup)) run.lineup = run.lineup.filter(x => x !== v.uid);
    run.pending = Object.assign({}, run.pending, { bound: true });
    return `Bound: your ${C.label('player', v.type)} is gone into your ${C.label('player', from)}${to !== from ? `, now a ${C.label('player', to)}` : ''}.${mark ? ` The tide marks it: ${quirkName(mark)}.` : ''}${changedText(r)}`;
  }
  /* Mentioned in dispatches (the Grand Army's track; docs/EXPEDITION_AUDIT.md): at a rest site, once a night and free of
   * it, a piece with MENTION_KILLS kills or more that has not been mentioned before is mentioned in dispatches
   * (u.mentioned, for good), and another piece of yours learns one of its abilities: a copy, so the veteran keeps it.
   * Never a curse, a mutation, a lent ability or one of a specialist's own, and never one the pupil's role cannot hold
   * or would gain nothing from (gainWhy, addsNothing). Ten kills (owner, 8 Dec 2026, with the veterans' new cadence:
   * five before). */
  const MENTION_KILLS = 10;
  function mentionAbilities(run, vet) {
    if (!vet) return [];
    const out = [];
    for (const q of vet.quirks || []) {
      const Q = C.QUIRKS[q];
      if (!Q || Q.curse || C.MUTATIONS[q] || Q.only === 'specialist' || Q.only === 'mutation' || (Q.only && Q.only !== run.startId) || (vet.lent || []).includes(q) || out.includes(q)) continue;
      out.push(q);
    }
    return out;
  }
  function mentionWhy(run, vetUid, q, pupilUid) {
    if (!effects(run).run.mentions) return 'Only the Grand Army sends dispatches.';
    if (run.screen !== 'camp') return 'Only at a rest site.';
    if (run.pending && run.pending.mentioned) return 'One mention a night.';
    const v = run.army.find(u => u.uid === vetUid);
    if (!v) return GONE;
    if (v.mentioned) return 'Mentioned in dispatches already.';
    if ((v.kills || 0) < MENTION_KILLS) return `It takes ${MENTION_KILLS} kills.`;
    const qs = mentionAbilities(run, v);
    if (!qs.length) return 'It has no ability to teach.';
    if (q == null) return null;
    if (qs.indexOf(q) < 0) return 'It cannot teach that.';
    if (pupilUid == null) return null;
    const u = run.army.find(x => x.uid === pupilUid);
    if (!u) return GONE;
    if (u === v) return 'Choose another piece to learn it.';
    return gainWhy(u.type, u.quirks, q, abilityMultOf(run)) || (addsNothing(u.quirks, q, u.type, abilityMultOf(run)) ? `${C.QUIRKS[q].name} would add nothing.` : null);
  }
  function mention(run, vetUid, q, pupilUid) {
    if (q == null || pupilUid == null || mentionWhy(run, vetUid, q, pupilUid)) return null;
    const v = run.army.find(u => u.uid === vetUid), u = run.army.find(x => x.uid === pupilUid);
    v.mentioned = true;
    u.quirks.push(q);
    run.pending = Object.assign({}, run.pending, { mentioned: true });
    return `Your ${C.label('player', v.type)} is mentioned in dispatches. Your ${C.label('player', u.type)} learns ${C.QUIRKS[q].name} from it.`;
  }
  /* The Workshop (the Works' track): at a rest site, free of the night and as often as the parts allow, a fitting for
   * any piece that moves: a rank, armour (Steady), gears (Light-footed) or plating (Ironclad). */
  const FITTINGS = { rank: { cost: 4, name: 'Rank', text: 'a rank higher, up to 7' }, armour: { cost: 3, name: 'Armour', q: 'steady', text: 'wins tied fights' },
    gears: { cost: 3, name: 'Gears', q: 'quick', text: 'moves two squares' }, plating: { cost: 6, name: 'Plating', q: 'iron', text: 'Ironclad: only a higher rank destroys it' },
    boiler: { cost: 5, name: 'Boiler', q: 'boiler', text: 'an engine: no 1 or martyr takes it, it rests and builds steam' },
    condenser: { cost: 4, name: 'Condenser', q: 'condenser', text: C.QUIRKS.condenser.text },
    transmission: { cost: 4, name: 'Transmission', q: 'steamTransmission', text: C.QUIRKS.steamTransmission.text },
    flywheel: { cost: 5, name: 'Flywheel', q: 'flywheel', text: C.QUIRKS.flywheel.text },
    boilerAttachment: { cost: 5, name: 'Boiler Attachment', q: 'boilerAttachment', text: C.QUIRKS.boilerAttachment.text },
    // Possession (docs/EXPEDITION_AUDIT.md, the Works' answer to the occult): a machine takes a mutation no machine
    // could, chosen by the dark (the run's stream) among those it may hold, for its parts and POSSESSION_SANITY.
    possession: { cost: 3, sanity: 6, name: 'Possession', text: 'and 6 sanity: something from below gets into the works, and a machine takes a mutation, chosen by the dark' },
  };
  const POSSESSION_SANITY = 6;
  // The mutations a machine of this kind may be possessed by: those it would fit if it were flesh.
  const possessions = (run, u) => openIds(run, C.MUTATIONS).filter(id => C.mutationFits(id, u.type, null, u.quirks));
  // The flagged fittings (the third addendum, section 7; js/expansions.js): each at the Workshop while its flag is on.
  const FLAGGED_FITTINGS = { pressureChamber: 4, reinforcedPiston: 4, counterweight: 3, emergencyValve: 4, auxiliaryDrive: 4, salvageArm: 3, synchronizedGears: 4 };
  function fittingsFor(run) {
    const out = Object.assign({}, FITTINGS);
    for (const [q, cost] of Object.entries(FLAGGED_FITTINGS)) if (run && run.flags && run.flags[q]) out[q] = { cost, name: C.QUIRKS[q].name, q, text: C.QUIRKS[q].text };
    return out;
  }
  function fitWhy(run, uid, what) {
    const F = Object.hasOwn(FITTINGS, what) ? FITTINGS[what] : Object.hasOwn(FLAGGED_FITTINGS, what) ? fittingsFor(run)[what] : null;
    if (!F) return 'No such fitting.';
    if (!effects(run).run.workshop) return 'Only the Works fits its pieces.';
    if (run.screen !== 'camp') return 'Only at a rest site.';
    const u = run.army.find(x => x.uid === uid);
    if (!u) return GONE;
    if (!INFO[u.type].mover) return 'Only a piece that moves.';
    const cost = fitPrice(run, what);
    if ((run.parts || 0) < cost) return `Needs ${cost} parts`;
    // The Works' rank fitting goes up to 7: a 6 becomes its Walking Engine.
    if (what === 'rank') return C.PROMOTE[u.type] ? null : 'It can rise no higher this way.';
    if (what === 'possession') {
      if (!(C.STARTS[run.startId].machines || []).includes(u.type)) return 'Only a machine; flesh is taken other ways.';
      if (run.sanity <= POSSESSION_SANITY) return `It takes more than ${POSSESSION_SANITY} sanity.`;
      return possessions(run, u).length ? null : 'Nothing more can get into it.';
    }
    const engine = Engine.isEngine(startOf(run).mods, u.type, u.quirks);
    if (what === 'boiler') return engine ? 'It is an engine already.' : null;
    if ((['condenser', 'transmission', 'flywheel', 'boilerAttachment'].includes(what) || Object.hasOwn(FLAGGED_FITTINGS, what)) && !engine) return 'Fit a Boiler first.';
    return gainWhy(u.type, u.quirks, F.q, abilityMultOf(run));
  }
  /* The Interchangeable Gear (batch I6): at a rest site, each fitting bought at its full parts makes the next one
   * bought there (a copy each) cost half, rounded up, at least 1; one bought at half makes none cheaper. What waits is
   * the rest site's (run.gear: { at, n }) and lapses as you leave it. */
  const gearAt = run => `${run.act || 0}:${run.pos || ''}`;
  const gearWaiting = run => (run.gear && run.gear.at === gearAt(run) ? run.gear.n || 0 : 0);
  function fitPrice(run, what) {
    const F = fittingsFor(run)[what];
    if (!F) return 0;
    return gearWaiting(run) > 0 ? Math.max(1, Math.ceil(F.cost / 2)) : F.cost;
  }
  /* Drill (docs/ENGINE_REWORK.md section 8, phase 6): at a rest site, once a visit and free of the night (the night
   * stays yours, as the Binding's and the Workshop's), one tactic you hold takes a step of C.drillSteps: sharpened, its
   * maneuvers are tactical actions; widened, each rank it names reaches one further each side; a tactic that can take
   * neither takes a copy of itself. Every expedition drills. run.drill keeps the steps for the descent. */
  function drillWhy(run, id, step) {
    if (run.screen !== 'camp') return 'Only at a rest site.';
    if (run.pending && run.pending.drilled) return 'One drill a night.';
    if (id == null) return (run.tactics || []).length ? null : 'No tactic to drill.';
    if (!tacticCount(run, id)) return 'Not held.';
    if (step != null && C.drillSteps(id, (run.drill || {})[id]).indexOf(step) < 0) return 'Not a step it can take.';
    return null;
  }
  function drill(run, id, step) {
    if (step == null || drillWhy(run, id, step)) return null;
    const T = C.TACTICS[id];
    if (step === 'copy') run.tactics.push(id);
    else {
      const d = ((run.drill ||= {})[id] ||= { sharp: 0, wide: 0 });
      if (step === 'sharp') d.sharp = 1; else d.wide = (d.wide || 0) + 1;
    }
    run.pending = Object.assign({}, run.pending, { drilled: true });
    const line = C.drillLine(id, run.drill && run.drill[id]);
    return step === 'copy' ? `Drilled: ${T.name}, a copy more (x${tacticCount(run, id)}).` : `${T.name}, d${line.slice(1)}`;
  }
  function fit(run, uid, what) {
    if (fitWhy(run, uid, what)) return null;
    const u = run.army.find(x => x.uid === uid), F = fittingsFor(run)[what];
    const waiting = gearWaiting(run), cost = fitPrice(run, what), k = effects(run).run.interchangeableGear || 0;
    run.parts -= cost;
    if (waiting > 0) run.gear = { at: gearAt(run), n: waiting - 1 };
    else if (k) run.gear = { at: gearAt(run), n: k };
    if (what === 'rank') { const from = u.type, p = becomes(run, u, C.PROMOTE[u.type]); u.trackSteps = (u.trackSteps || 0) + 1; if (INFO[u.type] && INFO[u.type].rank >= 7) deed(run, 'walkingEngine'); return `Fitted: your ${C.label('player', from)} is now a ${C.label('player', p.to)}.${changedText(p)}`; }
    if (what === 'possession') {
      const ids = possessions(run, u), q = ids[Math.floor(rand(run) * ids.length)];
      sanity(run, -POSSESSION_SANITY, 'spend', 'possession');
      u.quirks.push(q);
      return `Something from below gets into the works. Your ${C.label('player', u.type)} has ${C.MUTATIONS[q].name}: ${C.MUTATIONS[q].text}`;
    }
    u.quirks.push(F.q);
    return `Fitted: your ${C.label('player', u.type)} has ${F.name.toLowerCase()} (${F.text}).`;
  }
  const TRAP_FITTINGS = {
    barbed: { cost: 2, name: C.QUIRKS.barbed.name, text: C.QUIRKS.barbed.text },
    creeping: { cost: 2, name: C.QUIRKS.creeping.name, text: C.QUIRKS.creeping.text },
  };
  // The flagged refits (the third addendum, section 8; js/expansions.js): each at the Trapworks while its flag is on.
  const FLAGGED_REFITS = { reinforcedSpring: 3, ratchet: 2, falseHousing: 2, signalBell: 2, trapCounterweight: 2, extendedSpool: 3, foldingMechanism: 2 };
  function trapFittingsFor(run) {
    const out = Object.assign({}, TRAP_FITTINGS);
    for (const [q, cost] of Object.entries(FLAGGED_REFITS)) if (run && run.flags && run.flags[q]) out[q] = { cost, name: C.QUIRKS[q].name, text: C.QUIRKS[q].text };
    return out;
  }
  function trapFitWhy(run, uid, what) {
    if (!Object.hasOwn(TRAP_FITTINGS, what) && !(Object.hasOwn(FLAGGED_REFITS, what) && run.flags && run.flags[what])) return 'No such fitting.';
    const F = trapFittingsFor(run)[what];
    if (!effects(run).run.trapworks) return 'Only the Watch refits traps.';
    if (run.screen !== 'camp') return 'Only at a rest site.';
    const u = run.army.find(x => x.uid === uid);
    if (!u) return GONE;
    if (u.type !== 'mine') return 'Only a trap on your roster.';
    if ((run.trapParts || 0) < F.cost) return `Needs ${F.cost} salvage parts`;
    return gainWhy(u.type, u.quirks, what, abilityMultOf(run));
  }
  function trapFit(run, uid, what) {
    if (trapFitWhy(run, uid, what)) return null;
    const u = run.army.find(x => x.uid === uid), F = trapFittingsFor(run)[what];
    run.trapParts -= F.cost;
    u.quirks.push(what);
    return `Your ${roleName(u)} gains ${F.name}.`;
  }
  /* Scrap (the Works): break up a piece for parts at rest. Never the last piece that moves. */
  const SCRAP_PARTS = 2;
  function scrapWhy(run, uid) {
    if (!effects(run).run.workshop) return 'Only the Works scraps its pieces.';
    if (run.screen !== 'camp') return 'Only at a rest site.';
    const u = run.army.find(x => x.uid === uid);
    if (!u) return GONE;
    if (INFO[u.type].mover && run.army.filter(x => INFO[x.type].mover).length <= 1) return 'Your last piece that moves.';
    return null;
  }
  function scrap(run, uid) {
    if (scrapWhy(run, uid)) return null;
    const u = run.army.find(x => x.uid === uid);
    removeUnit(run, uid);
    if (Array.isArray(run.lineup)) run.lineup = run.lineup.filter(x => x !== uid);
    run.parts = (run.parts || 0) + SCRAP_PARTS;
    return `Your ${C.label('player', u.type)} goes into the furnace: ${SCRAP_PARTS} parts.`;
  }
  /* The night's choice made (Rest, Train, Study): the rest site is left, unless the Night-Sexton's Bargain (a pact)
   * keeps the night for another choice, a copy each. */
  const nightsAt = run => 1 + pactCount(run, 'nightSexton');
  function nightSpent(run) {
    const spent = ((run.pending && run.pending.nights) || 0) + 1;
    if (run.mode === 'run' && run.pending && spent < nightsAt(run)) { run.pending.nights = spent; return; }
    leave(run);
  }
  function campRest(run) { const n = effects(run).run.feastOfVictory ? 0 : restAmount(run); sanity(run, n, 'recovery', 'rest'); run.haunts = 0; nightSpent(run); return `You rest by the fire. (+${n} sanity)`; }
  // Train: a promotion you choose, with its calling (`to`; the first open one when left out). The night's choice.
  function campTrain(run, uid, to) { const r = promote(run, uid, false, to); if (!r) return null; nightSpent(run); return `Your ${C.label('player', r.from)} is now a ${C.label('player', r.to)}.${changedText(r)}`; }
  // Study: teach a piece one of its two abilities (studyChoices). The night's choice.
  function campStudy(run, uid, q) {
    if (run.screen !== 'camp' || studyChoices(run, uid).indexOf(q) < 0) return null;
    const t = teach(run, uid, q);
    if (t) nightSpent(run);
    return t;
  }
  /* Retrain at a rest site (docs/VARIETY.md 13): sideways, for C.SANITY.retrain sanity, once a visit, beside the
   * night's choice (as Dismiss is). Why not, or null. */
  function campRetrainWhy(run, uid) {
    if (run.screen !== 'camp' || !run.pending) return 'Only at a rest site.';
    if (run.pending.retrained) return 'One piece retrains a night.';
    if (run.sanity < C.SANITY.retrain) return `It takes ${C.SANITY.retrain} sanity.`;
    return retrainWhy(run, run.army.find(x => x.uid === uid));
  }
  function campRetrain(run, uid) {
    if (campRetrainWhy(run, uid)) return null;
    const r = retrain(run, uid);
    if (!r) return null;
    sanity(run, -C.SANITY.retrain, 'spend', 'retrain');
    run.pending.retrained = uid;
    if (run.pending.study) delete run.pending.study[uid];   // its new role is offered abilities that fit it
    return `Your ${C.label('player', r.from)} retrains as a ${C.label('player', r.to)}. (-${C.SANITY.retrain} sanity)${changedText(r)}`;
  }

  function admissionPrice(type) {
    return C.ADMIT[INFO[type].rank - 1];
  }
  /* Admission keeps an ability (the admissionAbility flag, the third addendum): for C.ADMIT_ABILITY sanity more, the
   * admitted horror keeps one ability: one it held as it was committed (shown: it stood face up), or else one your
   * study of its kind finds (drawn, the same every time for that horror). */
  function admissionAbility(run, entry) {
    if (!entry || !(run.flags && run.flags.admissionAbility)) return null;
    const pool = earnable(run).filter(q => C.QUIRKS[q] && !C.QUIRKS[q].curse && C.QUIRKS[q].fits(entry.type));
    const held = (entry.quirks || []).filter(q => pool.indexOf(q) >= 0);
    if (held.length) return held[0];
    if (!pool.length) return null;
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, 'admit', run.act, run.pos, entry.id));
    return pool[Math.floor(rng() * pool.length)];
  }
  function admit(run, id, keep) {
    if (run.screen !== 'reward' || run.startId !== 'asylum' || recruitBlocked(run)) return null;
    const list = run.result?.admissions || [], i = list.findIndex(p => p.id === id);
    const q = keep ? admissionAbility(run, list[i]) : null;
    const price = i < 0 ? 0 : admissionPrice(list[i].type) + (q ? C.ADMIT_ABILITY : 0);
    if (i < 0 || (keep && !q) || run.sanity <= price) return null;
    const [{ type }] = list.splice(i, 1), unit = addUnit(run, type);
    // The Admission Ledger (batch I5): the price is given back as it is paid (never counted as spent or lost), and 2
    // sanity more a copy, recovered.
    const ledger = effects(run).run.admissionLedger || 0;
    if (!ledger) sanity(run, -price, 'spend', 'admission');
    else {
      const before = run.sanity;
      sanity(run, Math.min(Engine.MANY, 2 * ledger), 'recovery', 'admissionLedger');
      catalogNote(run, 'admission_ledger', `The Admission Ledger: the ${C.label('player', type)}’s admission gives back its ${price} sanity, and ${run.sanity - before} more.`);
    }
    unit.admitted = type;
    deed(run, 'admitted');
    unit.quirks.push('relapsing');
    if (q) unit.quirks.push(q);
    crowned(run, unit);
    return roleName(unit);
  }

  function nightChoices(run, uid, kind) {
    const u = run.army.find(x => x.uid === uid);
    if (run.screen !== 'camp' || !u || !INFO[u.type].mover || run.pending[kind]) return [];
    const transfer = kind === 'transference';
    if (transfer && (run.startId !== 'asylum' || u.admitted || !C.STARTS.asylum.run.toll.free.includes(u.type))) return [];
    if (!transfer && (run.startId !== 'order' || run.sanity <= C.IMMERSE)) return [];
    const list = transfer ? openIds(run, C.MUTATIONS).filter(q => !u.quirks.includes(q))
      : C.tideMarksFor(run.flags).filter(q => !addsNothing(u.quirks, q, u.type, abilityMultOf(run)));
    const rng = Engine.makeRng(Engine.hashOf(run.rngState0, kind, run.act, run.pos, uid));
    const out = [];
    while (out.length < 2 && list.length) out.push(list.splice(Math.floor(rng() * list.length), 1)[0]);
    return out;
  }
  function campChange(run, uid, kind, q) {
    if (!nightChoices(run, uid, kind).includes(q)) return false;
    const u = run.army.find(x => x.uid === uid);
    u.quirks.push(q);
    run.pending[kind] = true;
    if (kind === 'transference') {
      u.transferred = true;
      sanity(run, C.TRANSFER, 'recovery', 'transference');
    } else sanity(run, -C.IMMERSE, 'spend', 'immersion');
    return true;
  }

  /* ---------- Events ---------- */
  // At most one rare room per descent, and no rare room in the ordinary repeat pool.
  function eventPool(run) {
    const eligible = e => unlockOpen(run, e) && (!e.when || e.when(run, R));
    const seen = run.seenEvents || [];
    const rareSeen = C.EVENTS.some(e => e.rare && seen.includes(e.id));
    const rare = C.EVENTS.filter(e => e.rare && eligible(e));
    // The Wanderer's Oath (a pact): a rare room as likely again a copy, and the rare rooms may come again.
    const oath = Math.min(Engine.MANY, pactCount(run, 'wanderersOath'));
    if ((!rareSeen || oath) && rare.length &&
        Engine.hashOf(run.rngState0 || run.rngState || 1, 'rare room', run.act, run.pos, seen.length) % 100 < 3 * (1 + oath)) return rare;
    const ordinary = C.EVENTS.filter(e => !e.rare && eligible(e));
    const fresh = ordinary.filter(e => !seen.includes(e.id));
    return fresh.length ? fresh : ordinary;
  }
  function openEvent(run) {
    const pool = eventPool(run);
    const e = pool[Math.floor(rand(run) * pool.length)];
    run.seenEvents.push(e.id);
    if (e.rare) deed(run, 'rareRoom');
    run.pending = { id: e.id, outcome: null };
    run.screen = 'event';
    curio(run);
  }
  /* The revised reward economy's curio: from Floor II, one unknown encounter in six (by a hash of the descent's seed,
   * the floor, the room and the rooms seen, never the run's stream) leaves a choice of two relics at the master's odds,
   * never a Standing Order; it waits until the room is left (showQueued), and passing it takes nothing. */
  function curio(run) {
    const E = C.ECONOMY;
    if (!flagOn(run, 'rewardEconomy') || (run.act || 1) < E.curioFrom) return;
    if (Engine.hashOf(run.rngState0 || run.rngState || 1, 'curio', run.act, run.pos, run.seenEvents.length) % E.curioEvery !== 0) return;
    const out = [];
    for (let i = 0; i < E.curioChoice; i++) {
      const id = relicDraw(run, 'event', { table: 'master', affinity: i === 0, not: out.map(o => o.id) });
      if (id) out.push({ kind: 'relic', id, lane: 'relic' });
    }
    if (out.length) (run.catalogQueue ||= []).push({ title: E.curioTitle, options: out, pass: true, curio: true });
  }
  function eventOf(run) { return C.EVENTS.find(e => e.id === run.pending.id); }
  function eventChoices(run) {
    const e = eventOf(run);
    return e.options.filter(o => !o.show || o.show(run, R));
  }
  function eventOptions(run) {
    return eventChoices(run).map(o => ({ label: o.label, hint: typeof o.hint === 'function' ? o.hint(run) : o.hint, ok: eventOk(run, o) }));
  }
  const eventOk = (run, o) => (!o.when || o.when(run, R)) && !(o.recruits && recruitBlocked(run));
  function eventChoose(run, idx) {
    const o = eventChoices(run)[idx];
    if (!o || !eventOk(run, o) || run.pending.outcome) return null;
    const heal = run.lastUnknownFloor === run.act ? 0 : effects(run).run.eventWick || 0;
    // The event's own changes of sanity are recorded under its name (sanity accounts).
    SANITY_SRC = 'event:' + run.pending.id;
    try { run.pending.outcome = o.apply(run, R) || ''; } finally { SANITY_SRC = null; }
    run.lastUnknownFloor = run.act;
    if (heal) {
      const before = run.sanity;
      sanity(run, heal, 'recovery', 'eventWick');
      if (run.sanity > before) run.pending.outcome += ` The Lamplighter’s Spare Wick restores ${run.sanity - before} sanity.`;
    }
    return run.pending.outcome;
  }
  function eventDone(run) {
    leave(run);
  }

  /* ---------- Quick fight (no run) ---------- */
  function quickFight(presetId, seed) {
    const run = { version: 1, mode: 'quick', presetId, rngState: (seed >>> 0) || ((Math.random() * 4294967295) >>> 0) || 1, relics: [], screen: 'fight' };
    // The preset's game, as createGame(presetId) makes it, with the combat rules every fight plays.
    const P = Engine.PRESETS[presetId] || Engine.PRESETS.skirmish;
    const g = Engine.createGame(Object.assign({}, P, { presetId: P.id, armies: { player: P.army, enemy: P.army }, combat: combatOf(run, null) }));
    const fseed = ((rand(run) * 4294967295) >>> 0) || 1;
    const f = { kind: 'fight', name: Engine.PRESETS[presetId].name, text: '', bench: [], ambushes: 0, sanityLost: 0, silverGained: 0, startNotes: [], seed: fseed, skill: C.AI_QUICK };
    const tp = aiTemper(run, f);
    const view = Engine.viewFor(g, 'enemy');
    const setup = AI.chooseHorrorSetup(view, 'enemy', Engine.makeRng(Engine.hashOf(fseed, 'setup')), { layouts: C.HORROR_LAYOUTS, floor: 1, skill: C.AI_QUICK, opp: view.armies.player,
      temper: tp ? tp.temper : null });
    Engine.placeArmy(g, 'enemy', setup.layout);
    markTurncoats(run, g);
    g.aiPlan = AI.planOf(Engine.viewFor(g, 'enemy'), 'enemy', setup);
    if (!g.aiPlan) delete g.aiPlan;
    else if (tp) g.aiPlan.temper = tp.temper;
    Engine.placeArmy(g, 'player', playerSetup(run, g, Engine.makeRng(Engine.hashOf(fseed, 'deploy'))));
    run.fight = Object.assign(f, { game: g });
    return run;
  }

  return {
    setFlags, flagsOfRun, factionFlagOpen, experimentalOf,
    takeOffer, acquireRelic, recruitBlocked, collectList, treasuryPrice, eatWhy, eatable, campEat, schoolTeach, unitWhy,
    admissionPrice, admit, nightChoices, tideLedger, campChange, innRestore, relapses, roleName, bargainChoices, bargainAvailable, bargainLines, breakPact, settlePacts, pactCount, loreCount, cutMutation, openReading, readingRerollWhy, readingItem, readingPriceLine, readingPrice, readingWhy, askReading, buyReading, witnessChoices, riteCost, riteTargets, riteForm, storedForm, riteDraft, giveRite,
    VERSION, MIN_VERSION, OLD_SAVE, startOf, groundChoices, chooseGround, buyoffPrice: buyoff, rankFits, canResume, sitsOut, benched, noteDeeds, endDeeds, openIds, planRooms, taleDue, taleWhy, TWICE_TOLD, thinVeil, afterReward, titheOptions, titheWhy, payTithe, titheDefault, vaultSecond, rememberOrdeal, sanitize, useAction, steelCost, steelWhy, authoriseWhy, seizeCost, seizeBase, seizeWhy, thesisCredit, delusionWhy, delusionPrice, DELUSION, buyoffWhy, dispatchCost, dispatchWhy, shaken, relicPool, relicOpen, needsMet, catalogAfterFight, returnedAfterFight, catalogDevelop, veteranMilestones, gainMutation, catalogStart, catalogPay, crowned, omniscientWhy, omniscientPrice, ARTEFACT_PRICE, artefactWhy, artefactFor, ARTEFACT_ODDS, DIG_SITE, markDigSite, digSiteShelves, watchCache, otherVoiceWhy, OTHER_VOICE, effects, newRun, terror, hasTerror, hasReserve, terrorRow, terrorOpen, terrorEndLine, metaAfterEnd, deed, deedMax, deedsOf, sealDeeds, unlockOpen, accessionOpen, terrorsHeld, rand, sanity, silver, addUnit, removeUnit, giveRelic, giveTactic, tacticDraw, tacticOpen, tacticCount, giveRandomRelic, relicName, giveQuirk, quirkName, rewardOptions, battleRewardOptions, victorySpoils, economySpoils, ordinaryOptions, pieceCard, tacticPair, setOut, setOutOptions, evolutionCard, evolutionBranches, armyProgress, recruitRoom, switchLineup, saveAlternate, openShop, shopOffers, shopHasService, rollAbility, newcomer, recruitUnit, pickSpecialist, specialistOffer, recruitRoomOffers, isLevy, SHOP_SLOTS, ABILITY_CHANCE,
    canPromote, promoteWhy, promote, effects, capacity, availableNodes, nodeById, allNodes, mapTrail, enterNode,
    CAP: C.CAP, DISMISS_WHERE, dismiss, dismissWhy, dismissPay, offerWhy, gainWhy, rankWhy, keepAbilities, becomes, changedText,
    setupFight, defaultFielded, hostFor, hostBudget, budget, budgetParts, copyArmy, generateMap, shrinkSteps, unitStrength, benchAdd, benchAddWhy, benchRemove, lockLineup, lockWhy, tollParts, readingRoom, readingDraw, mutationRecipients, mutationPrice, changedCost, boonsOf, boonChoices, claimBoon, declineBoon, anatomyScan, inLineup, canEditLineup, editLineup, previewGame,
    bossOf, masterPlan, masterRules, turncoatsNow, dealOrdeals, ordealsFor, ordealsAtTerror, secondCands, ordealsShown, ordealEase, ordealPairOk, pricedRank, restAmount, raise, raiseTarget, raiseChoices, raiseCost, admissionAbility, raisesLeft, covenantEnds, masterBoons, floorBoons, digOccult, occultStats, canWhelp, campWhelp, priceOf, refitOffers, benchSwap, reshuffle, beginFight, playerMove, enemyMove, enemyThink, enemyInput, enemyDecision, enemyThought, enemyCommit, enemyBeliefs, endFight, aiProfile, aiSkill, aiTemper, aiRng, aiMemoLull,
    chooseReward, recruitPick, buy, SERVICES, servicePrice, mindOf, tollNow, tideDue, houseDrains, sanityParts, sanitySpent, casualtiesOf, SANITY_KINDS, leave, campRest, campTrain,
    relicDraw, findDraw, takeFind, heldTags, affinity, drawState, provisionPool, provisionShelf, provisionPrice, doctrineGives,
    takeRelic, relicCounts, relicCount, effCount, relicMult, relicWeight, relicAddsNothing, heldCopies, addsNothing, migrate, takeSilver, choiceOf, callingsOf, promoteTargets, kindOf, retrainWhy, retrain, teachWhy, teachChoices, teach, teachOffer, drillOffer,
    openStair, stairWhy, stairPick, stairDone, stairLeft, studyChoices, studyWhy, campStudy, campRetrain, campRetrainWhy,
    eventPool, openEvent, eventOf, eventOptions, eventChoose, eventDone, quickFight, playerSetup, sanitizePlan, sanitizeMemo, COMBAT_RULES, CONDITIONS, combatOf, terrorCombat, conditionOf, OBJECTIVES, objectiveOf,
    setReserveLead, recruitPrice, fitPrice, FACTORY, shelfPrice, contractCut, loyaltyPrice, saintWhy, offerToSaint, fieldCap, waveOf, waveOk, boardRoom, fieldWeight, overhaulCost, overhaulWhy, sell, sellWhy, sellPrice, scrap, scrapWhy, SCRAP_PARTS, bindWhy, bindResult, bind, drillWhy, drill, MENTION_KILLS, mentionAbilities, mentionWhy, mention, FITTINGS, fittingsFor, fitWhy, fit, POSSESSION_SANITY, TRAP_FITTINGS, trapFittingsFor, trapFitWhy, trapFit, VETERAN_AT, VETERAN_MARK, EPAULETTE_KILLS,
  };
});
