/* None of Us May Wake: the Battle Laboratory (docs/COMBAT_LAB.md). Developer only.
 *
 * A lab fight is an ordinary run object with run.lab set: any expedition (open or not), any floor, any kind of fight,
 * encounter, master, temperament, board, army and Terror, with the experimental rule switches (js/experiments.js) and
 * the interface switches (js/ui.js). It never touches progression: the interface never saves a lab run, never records
 * its end (unlocks, Terrors, records), and the laboratory's own settings and telemetry use keys of their own
 * (Lab.KEYS). Nothing here is loaded by the horrors' worker: the worker needs only the rules (js/experiments.js).
 *
 * Everything here is pure (no clock, no storage): the interface passes the time in, and stores what it is given. */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const dep = (file, key) => (isNode ? require('./' + file + '.js') : root.FD[key]);
  const api = factory(dep('engine', 'Engine'), dep('content', 'Content'), dep('run', 'Run'), dep('deduce', 'Deduce'));
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Lab: api });
})(typeof self !== 'undefined' ? self : this, function (Engine, C, Run, Deduce) {
  'use strict';
  const { INFO } = Engine;
  const VERSION = 1;
  const KEYS = { config: 'nouwm.lab.config', saved: 'nouwm.lab.saved', log: 'nouwm.lab.log' };
  const LOG_MAX = 200;

  /* ---------- Switches ---------- */
  // Rule switches: set as exp_<id> mods on both sides alike (forward deployment and intentions: the horrors only).
  const RULE_SWITCHES = [
    { id: 'coord', name: 'Coordinated turns', text: 'Each turn: a maneuver and a tactical action, by two different soldiers, in either order. End turn (F) skips the rest.' },
    { id: 'exploit', name: 'Exploitation', text: 'Once a turn, after beating a horror that was already revealed, another soldier may step one square without attacking (D declines).' },
    { id: 'probe', name: 'Probe', text: 'Once a fight, free (P): a soldier beside a hidden horror learns whether its rank is above, equal to or below its own.' },
    { id: 'support', name: 'Supported attacks', text: 'An attack on a soldier already beside another of your movers fights one rank higher. Never against traps or the Volume.' },
    { id: 'swap', name: 'Tactical swap', text: 'Two adjacent movers of yours trade squares in public, as the turn\'s action (M).' },
    { id: 'forward', name: 'Forward deployment', text: 'The horrors may place up to three movers in their first neutral row, out of reach of your first move.' },
    { id: 'pressure', name: 'Anti-stall pressure', text: 'Rounds without progress narrow, then show, both Volumes: a warning at 4, a group at 6, a smaller one at 9, both shown at 12.' },
    { id: 'manuscript', name: 'The Forbidden Manuscript', text: 'A marked square in the middle: the first soldier to end a move there is shown, and another of its side moves at once.' },
    { id: 'shelves', name: 'The Shifting Shelves', text: 'Two marked passages open and close every four rounds, said a round ahead.' },
    { id: 'intent', name: 'Horror intentions', text: 'The horrors keep a plan over several turns instead of deciding afresh each turn.' },
  ];
  // Interface switches: the screen only (js/ui.js reads Lab.uiOn). On by default in the laboratory.
  const UI_SWITCHES = [
    { id: 'keepSel', name: 'Keep the selection', text: 'The selected soldier stays selected after it moves and after the horrors\' turn.' },
    { id: 'routes', name: 'Routed movement', text: 'Pick a far empty square: the soldier walks there one legal move a turn, and stops on anything new.' },
    { id: 'context', name: 'Contextual abilities', text: 'The selected soldier\'s abilities beside it, with their costs and uses.' },
    { id: 'targets', name: 'Target marks', text: 'The attackable horrors of the selected soldier marked favourable, uncertain, dangerous or known.' },
    { id: 'callouts', name: 'Deduction callouts', text: 'A short line beside a horror when what it can be narrows.' },
    { id: 'pace', name: 'Significance timing', text: 'Quiet moves are quick; first reveals, upsets and masters falling take longer.' },
    { id: 'combo', name: 'Highlights and combos', text: 'Rule activations light up; several in one turn count up a combo.' },
  ];
  const RULE_IDS = RULE_SWITCHES.map(x => x.id);
  const UI_IDS = UI_SWITCHES.map(x => x.id);
  const STAGES = ['opening', 'moderate', 'full', 'custom'];
  const KINDS = ['fight', 'elite', 'boss'];
  const LAB_BOARDS = Engine.LAB_BOARDS || ['lab6x6', 'lab5x8', 'lab6x8'];

  /* ---------- Armies ----------
   * The same builds the playbot's battlefield uses (tools/playbot/battlefield.js): what each expedition tends to recruit
   * and the relics that suit it. Moderate: three recruits and one relic. Full: the field filled, every relic, both
   * doublers, the signature ability twice. */
  const BUILDS = {
    grandarmy: { recruits: ['captain', 'colonel', 'major', 'sapper', 'seer', 'runner'], relics: ['professional_army', 'forced_march'] },
    dig: { recruits: ['sapper', 'sapper', 'sapper', 'runner', 'seer', 'major'], relics: ['engineers_union', 'engineers_kit', 'deep_recon'], ability: ['sapper', 'wary'] },
    burglars: { recruits: ['assassin', 'assassin', 'runner', 'runner', 'sapper', 'seer'], relics: ['soft_shoes', 'false_colors', 'scout_report'], ability: ['assassin', 'shade'] },
    order: { recruits: ['martyr', 'martyr', 'runner', 'seer', 'sapper', 'captain'], relics: ['conscription', 'captured_orders'], rites: ['quietMind', 'lateHour'] },
    kennel: { recruits: ['runner', 'runner', 'runner', 'runner', 'assassin', 'assassin', 'seer'], relics: ['conscription', 'human_wave'], ability: ['runner', 'fleet'] },
    asylum: { recruits: ['seer', 'seer', 'assassin', 'captain', 'sapper', 'runner'], relics: ['scout_report', 'deep_recon', 'last_dispatch'], ability: ['seer', 'wary'] },
    works: { recruits: ['colonel', 'colonel', 'colonel', 'sapper', 'captain', 'runner'], relics: ['engineers_kit', 'engineers_union', 'breakthrough'], ability: ['sapper', 'wary'] },
    watch: { recruits: ['mine', 'mine', 'mine', 'sapper', 'captain', 'runner'], relics: ['iron_foundry', 'surveyors_pegs', 'tripwire'], ability: ['mine', 'warden'] },
  };
  const STARTS = Object.keys(BUILDS).filter(id => C.STARTS[id]);

  /* ---------- Configuration ---------- */
  function defaults() {
    const ui = {};
    for (const id of UI_IDS) ui[id] = true;
    const exp = {};
    for (const id of RULE_IDS) exp[id] = false;
    return {
      v: VERSION, start: 'grandarmy', act: 1, kind: 'fight', encounter: null, boss: null, temper: null, board: null,
      army: 'opening', custom: { units: [], relics: [], abilities: [] }, sanity: null, terror: 0, seed: 0,
      exp, ui, label: '',
    };
  }
  const int = (x, lo, hi, d) => { const n = Number(x); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : d; };
  const list = x => (Array.isArray(x) ? x : []);
  /* A clean configuration from anything (a saved one, the form's): unknown ids dropped, numbers clamped. */
  function normalize(cfg) {
    const d = defaults(), c = Object.assign({}, d, cfg || {});
    const out = { v: VERSION };
    out.start = STARTS.indexOf(c.start) >= 0 ? c.start : d.start;
    out.act = int(c.act, 1, 6, 1);
    out.kind = KINDS.indexOf(c.kind) >= 0 ? c.kind : 'fight';
    const o = options({ start: out.start, act: out.act, kind: out.kind });
    out.encounter = out.kind !== 'boss' && o.encounters.indexOf(c.encounter) >= 0 ? c.encounter : null;
    out.boss = out.kind === 'boss' && o.bosses.indexOf(c.boss) >= 0 ? c.boss : null;
    out.temper = C.TEMPERS[c.temper] ? c.temper : null;
    out.board = o.boards.indexOf(c.board) >= 0 ? c.board : null;
    out.army = STAGES.indexOf(c.army) >= 0 ? c.army : 'opening';
    const cu = c.custom || {};
    out.custom = {
      units: list(cu.units).filter(t => INFO[t] && t !== 'banner'),
      relics: list(cu.relics).filter(id => C.RELICS[id]),
      abilities: list(cu.abilities).filter(a => Array.isArray(a) && INFO[a[0]] && C.QUIRKS[a[1]]).map(a => [a[0], a[1], int(a[2], 1, 9, 1)]),
    };
    out.sanity = c.sanity == null || c.sanity === '' ? null : int(c.sanity, 0, 99, null);
    out.terror = int(c.terror, 0, 5, 0);
    out.seed = int(c.seed, 0, 4294967295, 0);
    out.exp = {};
    for (const id of RULE_IDS) out.exp[id] = !!(c.exp && c.exp[id]);
    out.ui = {};
    for (const id of UI_IDS) out.ui[id] = c.ui && id in c.ui ? !!c.ui[id] : true;
    out.label = typeof c.label === 'string' ? c.label.slice(0, 60) : '';
    return out;
  }
  /* The choices the form offers for a start, floor and kind. */
  function options(c) {
    const act = int(c && c.act, 1, 6, 1), kind = KINDS.indexOf(c && c.kind) >= 0 ? c.kind : 'fight';
    const pool = (kind === 'elite' ? C.ELITES : C.ENCOUNTERS).filter(e => e.act === act);
    const A = C.ACTS[act - 1];
    const floorBoards = A.boards || [A.board];
    const others = Object.keys(Engine.BOARDS).filter(b => /^d\d[abc]$/.test(b) && floorBoards.indexOf(b) < 0);
    return {
      starts: STARTS.map(id => ({ id, name: C.STARTS[id].name })),
      encounters: kind === 'boss' ? [] : pool.map(e => e.name),
      bosses: (C.BOSS_POOL[act] || []).slice(),
      tempers: Object.keys(C.TEMPERS),
      boards: floorBoards.concat(others, LAB_BOARDS.filter(b => Engine.BOARDS[b])),
      floorBoards,
      relics: Object.keys(C.RELICS),
      abilities: Object.keys(C.QUIRKS).filter(q => !C.QUIRKS[q].curse),
    };
  }
  /* The rule switches as createGame's cfg.exp: only those on. */
  function expOf(cfg) {
    const out = {};
    for (const id of RULE_IDS) if (cfg && cfg.exp && cfg.exp[id]) out[id] = 1;
    return out;
  }
  const uiOn = (run, id) => !!(run && run.lab && run.lab.ui && run.lab.ui[id]);
  const isLab = run => !!(run && run.lab);
  // A seed when the configuration leaves it to chance: from the caller's entropy (the interface passes its clock).
  const seedFrom = (cfg, entropy) => (cfg.seed >>> 0) || (Engine.hashOf('lab', entropy == null ? 1 : entropy) >>> 0) || 1;

  /* ---------- The lab run ----------
   * A run set up to the lineup step of the configured fight. seed: the fight's seed (seedFrom). Throws on nothing:
   * a choice that no longer exists falls back as normalize does. */
  function buildRun(cfg0, seed) {
    const cfg = normalize(cfg0);
    seed = (seed >>> 0) || seedFrom(cfg, 1);
    const run = Run.newRun({ seed, start: cfg.start, terror: cfg.terror });
    run.lab = {
      v: VERSION, cfg, seed, exp: expOf(cfg), ui: Object.assign({}, cfg.ui),
      board: cfg.board, encounter: cfg.encounter,
    };
    run.act = cfg.act;
    if (cfg.temper) run.aiTemperForce = cfg.temper;
    const B = BUILDS[cfg.start] || BUILDS.grandarmy;
    if (cfg.army === 'moderate') {
      for (const t of B.recruits.slice(0, 3)) Run.addUnit(run, t);
      Run.giveRelic(run, B.relics[0]);
    } else if (cfg.army === 'full') {
      const count = cfg.start === 'kennel' ? 13 : Math.max(0, 14 - run.army.length);
      for (let n = 0; n < count; n++) Run.addUnit(run, B.recruits[n % B.recruits.length]);
      for (const id of B.relics) Run.giveRelic(run, id);
      Run.giveRelic(run, 'twin_glass');
      Run.giveRelic(run, 'copying_press');
      if (B.ability) for (const u of run.army.filter(u => u.type === B.ability[0])) u.quirks.push(B.ability[1], B.ability[1]);
      if (B.rites) run.ritebook.push(...B.rites);
    } else if (cfg.army === 'custom') {
      for (const t of cfg.custom.units) Run.addUnit(run, t);
      for (const id of cfg.custom.relics) Run.giveRelic(run, id);
      for (const [type, q, n] of cfg.custom.abilities) {
        const u = run.army.find(x => x.type === type);
        if (u) for (let k = 0; k < n; k++) u.quirks.push(q);
      }
    }
    if (cfg.sanity != null) { run.sanity = cfg.sanity; run.maxSanity = Math.max(run.maxSanity, cfg.sanity); }
    if (cfg.kind === 'boss' && cfg.boss) {
      run.bosses[cfg.act] = cfg.boss;
      run.ordeals = Run.dealOrdeals(run);
    }
    Run.setupFight(run, { id: 'lab', kind: cfg.kind });
    fitHost(run);
    run.lab.board = run.fight.board;
    run.lab.encounter = run.fight.name;
    return run;
  }
  /* A master's host is built for a floor's 7 by 7 board; on a smaller laboratory board it gives up its most common kinds,
   * one piece at a time, keeping one of every kind and its Volume, until it fits (the floors' own fights already fit). */
  function fitHost(run) {
    const f = run.fight, army = f.host && f.host.army;
    if (!army) return;
    const B = Engine.BOARDS[f.board], room = Run.capacity(Object.assign({ id: f.board }, B), 'enemy');
    const keep = (f.boss && C.BOSSES[f.boss] && C.BOSSES[f.boss].keep) || [];
    while (Engine.armySize(army) > room) {
      const types = Object.keys(army).filter(t => t !== 'banner' && army[t] > (keep.indexOf(t) >= 0 ? 1 : 0));
      if (!types.length) break;
      types.sort((a, b) => army[b] - army[a] || INFO[a].rank - INFO[b].rank);
      const t = types.find(x => army[x] > 1) || types[0];
      if (--army[t] === 0) delete army[t];
    }
  }
  /* The same fight again: the same configuration and seed. */
  const restart = run => buildRun(run.lab.cfg, run.lab.seed);

  /* ---------- Telemetry ----------
   * One record per lab fight. The interface reports the time spent in each state (Lab.tState), the clicks
   * (Lab.tClick) and every event (Lab.tEvent); the record also keeps what is needed to replay the fight (the player's
   * placement and inputs). Time is split three ways: the horrors' computation ('ai'), presentation ('present': scenes,
   * slides, pauses), and the player's decision time ('decide': the board open and waiting for the player); 'deploy' is
   * the placement step and 'idle' anything else (menus, a modal open). Input is locked during 'ai' and 'present'. */
  const STATES = ['deploy', 'decide', 'ai', 'present', 'idle'];
  const CLICKS = ['select', 'move', 'attack', 'action', 'inspect', 'cancel', 'deploy', 'other'];
  function summaryOf(cfg) {
    return { start: cfg.start, act: cfg.act, kind: cfg.kind, encounter: cfg.encounter, boss: cfg.boss, temper: cfg.temper, board: cfg.board,
      army: cfg.army, terror: cfg.terror, exp: RULE_IDS.filter(id => cfg.exp[id]), ui: UI_IDS.filter(id => cfg.ui[id]), label: cfg.label };
  }
  function newTelemetry(run, at, now) {
    const cfg = run.lab.cfg;
    const ms = {};
    for (const k of STATES) ms[k] = 0;
    const clicks = {};
    for (const k of CLICKS) clicks[k] = 0;
    return {
      v: VERSION, at: at || null, seed: run.lab.seed, cfg: summaryOf(cfg), board: run.fight.board, encounter: run.fight.name, boss: run.fight.boss,
      ms, clicks, t0: now || 0, state: 'deploy', since: now || 0, battleAt: null, firstInputAt: null, firstAttackAt: null, lastAttackAt: null, endAt: null,
      rounds: 0, turns: { player: 0, enemy: 0 },
      moves: { player: { quiet: 0, attacks: 0, extra: 0, actions: 0 }, enemy: { quiet: 0, attacks: 0, extra: 0, actions: 0 } },
      perTurn: { player: [], enemy: [] }, cur: { player: 0, enemy: 0 },
      reveals: { player: 0, enemy: 0 }, deductions: 0, repeats: 0, seenPos: {}, known: {},
      fired: {}, actions: {}, sequences: 0, combos: 0,
      sanity: { before: run.sanity, after: null }, casualties: { player: 0, enemy: 0 },
      result: null, ratings: null,
      replay: { v: VERSION, cfg, seed: run.lab.seed, layout: null, inputs: [] },
    };
  }
  /* The state changes: the time since the last change is added to the state it was in. */
  function tState(T, state, now) {
    if (!T || T.endAt != null) return;
    if (STATES.indexOf(state) < 0) state = 'idle';
    const dt = Math.max(0, (now || 0) - T.since);
    T.ms[T.state] = (T.ms[T.state] || 0) + dt;
    T.state = state; T.since = now || 0;
  }
  function tClick(T, kind, now) {
    if (!T || T.endAt != null) return;
    T.clicks[CLICKS.indexOf(kind) >= 0 ? kind : 'other']++;
    if (T.firstInputAt == null && T.battleAt != null && kind !== 'inspect' && kind !== 'deploy') T.firstInputAt = now || 0;
  }
  const posKey = g => g.pieces.filter(p => p.alive).map(p => p.id + ':' + p.r + ',' + p.c + (p.revealed ? '!' : '')).sort().join(' ');
  // The horrors the player's own view names with certainty (a single candidate, not shown): deduced, never read off the game.
  function identifiedNow(g) {
    if (!Deduce || !Deduce.ofView) return [];
    const v = Engine.viewFor(g, 'player');
    let b;
    try { b = Deduce.ofView(v); } catch (e) { return []; }
    const out = [];
    for (const p of v.pieces) if (p.owner === 'enemy' && p.alive && !p.revealed && b && b.pieces && b.pieces[p.id] && b.pieces[p.id].cands && b.pieces[p.id].cands.length === 1) out.push(p.id);
    return out;
  }
  /* The battle begins: the player's placement is kept for the replay. */
  function tBegin(T, g, now) {
    tState(T, 'decide', now);
    T.battleAt = now || 0;
    T.replay.layout = g.pieces.filter(p => p.owner === 'player').map(p => ({ id: p.id, type: p.type, r: p.r, c: p.c, unit: p.unit || null, mask: p.mask || null }));
    T.replay.eyesTurned = !!(g.mods && g.mods.player && g.mods.player.eyesTurned);
    if (g.turn === 'player') turnStart(T, g);
  }
  function turnStart(T, g) {
    const k = posKey(g);
    if (T.seenPos[k]) T.repeats++;
    T.seenPos[k] = (T.seenPos[k] || 0) + 1;
  }
  /* An event of either side (a move or an action): what the replay needs and what the counts read. input: the
   * player's own input as it was given ({ move } or { action, target }), kept for the replay. */
  function tEvent(T, g, ev, now, input) {
    if (!T || !ev || T.endAt != null) return;
    const side = ev.side === 'enemy' ? 'enemy' : 'player';
    if (side === 'player' && input) T.replay.inputs.push(input);
    const M = T.moves[side];
    if (ev.action) { M.actions++; T.actions[ev.action] = (T.actions[ev.action] || 0) + 1; }
    else if (ev.attack) M.attacks++;
    else if (!ev.pass) M.quiet++;
    if (ev.extraMove) M.extra++;
    T.cur[side]++;
    if (ev.attack) {
      if (T.firstAttackAt == null) T.firstAttackAt = now || 0;
      T.lastAttackAt = now || 0;
    }
    for (const id of ev.reveals || []) {
      const p = g.pieces.find(x => x.id === id);
      if (p) T.reveals[p.owner === 'enemy' ? 'enemy' : 'player']++;
    }
    let n = 0;
    for (const f of ev.fired || []) {
      if (!f || !f.rule) continue;
      const k = f.rule + '|' + (f.side || side);
      T.fired[k] = (T.fired[k] || 0) + 1;
      if ((f.side || side) === side) n++;
    }
    if (n >= 2) T.combos++;
    // New certainties of the player's (deduced, not shown).
    for (const id of identifiedNow(g)) if (!T.known[id]) { T.known[id] = 1; T.deductions++; }
    // A turn handed over.
    if (g.turn !== side || g.phase !== 'battle') {
      T.turns[side]++;
      T.perTurn[side].push(T.cur[side]);
      if (side === 'player' && T.cur[side] >= 2) T.sequences++;
      T.cur[side] = 0;
      if (g.phase === 'battle' && g.turn === 'player') turnStart(T, g);
    }
    T.rounds = g.turnCount || 0;
  }
  function tEnd(T, g, run, now) {
    if (!T || T.endAt != null) return T;
    tState(T, 'idle', now);
    T.endAt = now || 0;
    T.result = { winner: g.winner || null, reason: g.reason || null };
    T.rounds = g.turnCount || 0;
    for (const side of ['player', 'enemy']) T.casualties[side] = g.pieces.filter(p => p.owner === side && !p.alive).length;
    T.sanity.after = run ? run.sanity : null;
    const at = x => (x == null || T.battleAt == null ? null : Math.max(0, x - T.battleAt));
    T.timing = {
      battle: at(T.endAt), toFirstInput: at(T.firstInputAt), toFirstAttack: at(T.firstAttackAt),
      afterLastEngagement: T.lastAttackAt == null ? null : Math.max(0, T.endAt - T.lastAttackAt),
      locked: (T.ms.ai || 0) + (T.ms.present || 0),
    };
    T.replay.hash = stateHash(g);
    delete T.seenPos;
    return T;
  }
  const RATINGS = ['enjoyment', 'pacing', 'agency', 'satisfaction', 'variety', 'replay'];
  function tRate(T, r) {
    const out = {};
    for (const k of RATINGS) if (r && r[k] != null && r[k] !== '') out[k] = int(r[k], 1, 5, null);
    T.ratings = Object.keys(out).length ? out : null;
    if (r && typeof r.note === 'string' && r.note.trim()) T.note = r.note.trim().slice(0, 500);
    return T;
  }
  /* The record kept in the log (the replay's inputs stay; the bookkeeping goes). */
  function logEntry(T) {
    const e = JSON.parse(JSON.stringify(T));
    for (const k of ['state', 'since', 'cur', 'known', 'seenPos', 't0']) delete e[k];
    return e;
  }
  function appendLog(logArr, T) {
    const out = list(logArr).slice();
    out.push(logEntry(T));
    if (out.length > LOG_MAX) out.splice(0, out.length - LOG_MAX);
    return out;
  }
  /* Means over a set of log entries (the laboratory's summary table, tools/lab/compare.js). */
  function summarize(entries) {
    const E = list(entries).filter(Boolean), n = E.length;
    const mean = f => { const xs = E.map(f).filter(x => typeof x === 'number' && Number.isFinite(x)); return xs.length ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(2) : null; };
    const out = {
      n, wins: E.filter(e => e.result && e.result.winner === 'player').length,
      rounds: mean(e => e.rounds), playerTurns: mean(e => e.turns && e.turns.player),
      attacks: mean(e => e.moves && e.moves.player.attacks), quiet: mean(e => e.moves && e.moves.player.quiet),
      actions: mean(e => e.moves && e.moves.player.actions), extra: mean(e => e.moves && e.moves.player.extra),
      enemyAttacks: mean(e => e.moves && e.moves.enemy.attacks),
      reveals: mean(e => e.reveals && e.reveals.enemy), deductions: mean(e => e.deductions), repeats: mean(e => e.repeats),
      sequences: mean(e => e.sequences), combos: mean(e => e.combos),
      lost: mean(e => e.casualties && e.casualties.player), slain: mean(e => e.casualties && e.casualties.enemy),
      battleMs: mean(e => e.timing && e.timing.battle), aiMs: mean(e => e.ms && e.ms.ai), presentMs: mean(e => e.ms && e.ms.present),
      decideMs: mean(e => e.ms && e.ms.decide), deployMs: mean(e => e.ms && e.ms.deploy),
      toFirstAttackMs: mean(e => e.timing && e.timing.toFirstAttack), afterLastMs: mean(e => e.timing && e.timing.afterLastEngagement),
      sanityLost: mean(e => e.sanity && e.sanity.after != null ? e.sanity.before - e.sanity.after : null),
    };
    for (const k of RATINGS) out['r_' + k] = mean(e => e.ratings && e.ratings[k]);
    const reasons = {};
    for (const e of E) if (e.result && e.result.reason) reasons[e.result.reason] = (reasons[e.result.reason] || 0) + 1;
    out.reasons = reasons;
    return out;
  }

  /* ---------- Replay ----------
   * A fight is its configuration, its seed, the player's placement and the player's inputs: the horrors decide from
   * their own view on their own stream (Run.aiSeed), so the same inputs give the same fight. replay() plays a record
   * headless (the horrors' search with no clock guard, as the worker runs it) and says whether it ended where the
   * record did. */
  function stateHash(g) {
    return Engine.hashOf(g.phase, g.turn, g.turnCount, g.winner || '', g.reason || '', posKey(g),
      g.pieces.filter(p => !p.alive).map(p => p.id).sort().join(','));
  }
  /* Places the recorded layout (unless it already stands so) and returns the recorded ids mapped to the pieces now on
   * those squares: placing deals ids afresh, so the inputs are translated through the map. */
  function place(run, layout) {
    const g = run.fight.game;
    const mine = () => g.pieces.filter(p => p.owner === 'player');
    const same = layout.length === mine().length && layout.every(it => mine().some(p => p.r === it.r && p.c === it.c && p.type === it.type && (p.unit || null) === (it.unit || null)));
    if (!same) Engine.placeArmy(g, 'player', layout.map(it => ({ type: it.type, r: it.r, c: it.c, unit: it.unit, quirks: (run.army.find(u => u.uid === it.unit) || { quirks: [] }).quirks.slice() })));
    const ids = {};
    for (const it of layout) {
      const p = mine().find(x => x.r === it.r && x.c === it.c);
      if (!p) continue;
      if (it.mask) p.mask = it.mask;
      if (it.id) ids[it.id] = p.id;
    }
    return ids;
  }
  // An input with the recorded ids of the player's pieces read as the ids they have now.
  function translate(x, ids) {
    if (typeof x === 'string') return Object.prototype.hasOwnProperty.call(ids, x) ? ids[x] : x;
    if (Array.isArray(x)) return x.map(y => translate(y, ids));
    if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) o[k] = translate(x[k], ids); return o; }
    return x;
  }
  function replay(record, opts) {
    opts = opts || {};
    const run = buildRun(record.cfg, record.seed);
    if (opts.searchScale != null) run.aiSearchScale = opts.searchScale;
    if (!Run.lockLineup(run)) return { ok: false, why: 'lineup refused: ' + Run.lockWhy(run) };
    const g = run.fight.game;
    const ids = record.layout ? place(run, record.layout) : {};
    if (g.mods && g.mods.player && 'eyesTurned' in g.mods.player && record.eyesTurned != null) g.mods.player.eyesTurned = record.eyesTurned;
    Run.beginFight(run);
    const inputs = list(record.inputs);
    let i = 0, plies = 0;
    while (g.phase === 'battle' && plies++ < (opts.maxPlies || 2000)) {
      if (g.turn === 'enemy') { if (!Run.enemyMove(run)) return { ok: false, why: 'the horrors had no move', at: i, run }; continue; }
      const x0 = inputs[i++];
      if (!x0) break;
      const x = translate(x0, ids);
      let ev = null;
      try { ev = x.action ? Run.useAction(run, x.action, x.target) : Run.playerMove(run, x.move); } catch (e) { ev = null; }
      if (!ev) return { ok: false, why: 'input ' + (i - 1) + ' refused', at: i - 1, run };
    }
    const hash = stateHash(g);
    return { ok: record.hash == null || record.hash === hash, hash, used: i, of: inputs.length, phase: g.phase, winner: g.winner || null, reason: g.reason || null, run };
  }

  return {
    VERSION, KEYS, LOG_MAX, RULE_SWITCHES, UI_SWITCHES, RULE_IDS, UI_IDS, STAGES, KINDS, BUILDS, STARTS, LAB_BOARDS,
    STATES, CLICKS, RATINGS,
    defaults, normalize, options, expOf, uiOn, isLab, seedFrom, buildRun, restart,
    newTelemetry, tState, tClick, tBegin, tEvent, tEnd, tRate, logEntry, appendLog, summarize, stateHash, replay,
  };
});
