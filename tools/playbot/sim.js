'use strict';
/* Plays whole descents (or single fights) with a playtest player, and records what happened. */
const Engine = require('../../js/engine.js');
const Deduce = require('../../js/deduce.js');
const AI = require('./ref-ai.js');
const TEL = require('./telemetry.js');
const C = require('../../js/content.js');
const Run = require('../../js/run.js');
const { makePlayer, playerBelief, pieceValue, entropy, styleOf, PLAYOUT } = require('./players.js');
const { INFO } = Engine;

function material(g, side) {
  let v = 0;
  for (const p of g.pieces) if (p.owner === side && p.alive) v += pieceValue(p.type, side, g);
  return v;
}

/* Fights one prepared fight to its end. run.fight must be in deploy. */
function playFight(run, player, rng) {
  // The bot's yardstick plays each fight as it would in a fresh process (ref-ai.js resetCaches), so a batch's results
  // never hang on which worker played which seed before.
  AI.resetCaches();
  // The lineup step (pass 3): the player may change who fields, then the lineup is locked and the horrors placed.
  if (Run.inLineup(run)) {
    if (player.lineup) player.lineup(run, rng);
    if (!Run.lockLineup(run)) throw new Error('lineup refused: ' + Run.lockWhy(run));
  }
  const f = run.fight, g = f.game;
  // A control for measuring wakes (docs/VARIETY.md item 2): cfg.noWake fights the master asleep all fight.
  if (player.cfg && player.cfg.noWake && g.wake) { g.wake = null; f.wake = null; }
  const t = {
    floor: run.act || 1, kind: f.kind, boss: f.boss, name: f.name,
    mine: Engine.armySize(g.armies.player), theirs: Engine.armySize(g.armies.enemy),
    attacks: [], enemyAttacks: 0, enemyAttackWins: 0, masks: 0, eyeSeen: 0, twists: { called: 0, mended: 0, grief: 0, shuffled: 0 },
    ambushes: 0, leads: [], decisions: [], deducedAtEnd: 0, revealedAtEnd: 0, hiddenAtStart: 0, turnsToFirstContact: null,
    party: run.startId,
    // Telemetry (pass 1): every rule firing, 'rule|side' -> n (both sides, whoever could see it); every piece
    // found out, 'owner|cause' -> n; every horror identified, cause -> n (see identify()).
    fired: {}, reveals: {}, identified: {}, timeout: false, shares: null,
    // Pass 2: a move or action the player chose that its own view did not offer (none is ever expected), and the
    // mean count of candidate kinds per hidden horror at the player's 15th turn (null if the fight ended before).
    illegal: 0, cands15: null,
  };
  const known = new Set();   // horrors the player has identified this fight (revealed, or one candidate left)
  t.masks = player.deploy(run, rng);
  fielding(t, run);
  // The combat rules' telemetry (docs/combat-results): read only, it draws no die and changes nothing in the fight.
  const K = t.cmb = cmbStart(run, g);
  const playoutErrors0 = PLAYOUT.errors;
  const s0 = cmbBefore(run);
  const start = Run.beginFight(run);
  cmbSanity(K, run, s0, start);
  cmbFired(K, g, start, 'enemy');
  cmbForward(K, g);
  t.eyeSeen += (start.eyeSeen || []).length;
  t.hiddenAtStart = g.pieces.filter(p => p.owner === 'enemy' && !p.revealed).length;
  record(t, g, start, known, 'start');
  // Which rules and actions each side holds as the fight begins (the denominator for a rule's firing rate).
  t.held = [];
  for (const side of ['player', 'enemy']) {
    for (const id of Engine.RULE_ORDER) if (Engine.ruleHeld(g, id, side)) t.held.push(id + '|' + side);
    for (const id of Object.keys(Engine.ACTIONS)) if (Engine.usesLeft(g, side, id) > 0 && t.held.indexOf(id + '|' + side) < 0) t.held.push(id + '|' + side);
  }
  // Which free actions this player's bot ever weighs (Forward! only in the smart bot's search), so the analysis
  // does not call a rule dead that the bot never tried.
  // Every bot trades (roguelike pass 5: the search for counted sources, the horrors' rule otherwise) when it holds a source.
  t.weighs = player.cfg && player.cfg.actions !== false ? (player.cfg.search ? ['forward', 'steel'] : []).concat(player.cfg.trade !== false && Engine.actionHeld(g, 'player', 'trade') ? ['trade'] : [])
    .concat(['survey', 'dispatch', 'fortify'].filter(id => player.cfg[id] !== false && Engine.actionHeld(g, 'player', id))) : [];
  // Roguelike pass 6: The Runner’s Field Notes’ picks made at placement, and whether the Masonry Lens was switched on.
  t.scoutPicks = Engine.scoutPicks ? Engine.scoutPicks(g, 'player').length : 0;
  if (g.mods.player.turnedEye) t.eyesTurned = !!g.mods.player.eyesTurned;
  TEL.start(t, g);
  // The expedition's own signature action (key G; the Grand Army's Steel, E): whether held, on how many of the player's
  // decisions it could be used (Engine.canAction on the true game: read only), and how often it was (t.sig.used, at the
  // end). The doctrine's own rules are counted at the end (t.doctrine). docs/combat-results/PER_RULE.md.
  const startDef = C.STARTS && C.STARTS[run.startId];
  const sigId = startDef && startDef.signature && startDef.signature.id;
  t.sig = sigId && Engine.ACTIONS[sigId] ? { id: sigId, held: !!Engine.actionHeld(g, 'player', sigId), open: 0, used: 0 } : null;
  // The bound on decisions (every player move or action and every horror decision is one ply): 400 under the classic
  // rules; twice that under coordinated turns (the combat rules), where each side's turn is two actions, so the bound
  // covers as many rounds as before.
  const cap = 400 * (['player', 'enemy'].some(side => g.mods && g.mods[side] && g.mods[side].coord) ? 2 : 1);
  let plies = 0;
  K.cap = cap;
  while (g.phase === 'battle' && plies++ < cap) {
    // The lead as the master woke (the first player turn after it), and where in the leads it woke, so that the
    // lead changes after waking can be counted.
    if (g.awake && t.wakeIdx == null) { t.wakeIdx = t.leads.length; t.leadAtWake = +(material(g, 'player') - material(g, 'enemy')).toFixed(1); }
    const sb = cmbBefore(run);
    cmbTurn(K, g);
    if (g.turn === 'player') {
      TEL.tick(t, g);
      // The signature open on this decision, and on this turn (a turn of two actions has two decisions).
      if (t.sig && t.sig.held && Engine.canAction && Engine.canAction(g, 'player', t.sig.id)) {
        t.sig.open++;
        if (t.sig.at !== g.turnCount) { t.sig.at = g.turnCount; t.sig.openTurns = (t.sig.openTurns || 0) + 1; }
      }
      if (g.memo && g.memo.player && g.memo.player.frost && (g.memo.player.frost.now || []).length) t.frozenTurns = (t.frozenTurns || 0) + 1;
      t.leads.push(material(g, 'player') - material(g, 'enemy'));
      if (t.cands15 == null && g.turnCount >= 15) t.cands15 = meanCands(g);
      // The action economy (docs/ACTION_ECONOMY.md, a base rule of every descent): the bot takes a kept action, a march
      // or Overdrive as soon as one is open (a plain policy, for the Battle Laboratory, tools/playbot/lab.js). Under the
      // classic rules (a run with flags 'classic') none is held.
      const ga = Run.experimentalOf(run) ? grantAct(run, g, player.cfg) : null;
      if (ga) {
        const ev = Run.useAction(run, ga.id, ga.target);
        if (ev) { t.grantActs = (t.grantActs || 0) + 1; t.actions = t.actions || {}; t.actions[ga.id] = (t.actions[ga.id] || 0) + 1; tally(t, ev); record(t, g, ev, known); continue; }
      }
      const w0 = now();
      const a = player.act(run, rng, t.decisions);
      K.botMs += now() - w0;
      if (a.action) {
        const ev = Run.useAction(run, a.action.id, a.action.target);
        if (!ev) t.illegal++;
        cmbEvent(K, g, ev, 'player', sb, run);
        // A trade (roguelike pass 5) by its source, and how many were real swaps rather than feints.
        if (ev && a.action.id === 'trade' && a.action.target) {
          t.trades = t.trades || {}; const src = a.action.target.src;
          t.trades[src] = (t.trades[src] || 0) + 1;
          if (a.action.target.swap !== false) t.tradeSwaps = (t.tradeSwaps || 0) + 1;
        }
        if (ev) { t.actions = t.actions || {}; t.actions[a.action.id] = (t.actions[a.action.id] || 0) + 1; tally(t, ev); record(t, g, ev, known); continue; }
      }
      const mv = a.move;
      if (!mv) break;
      const legal = Engine.legalMoves(Engine.viewFor(g, 'player'), 'player');
      if (!legal.some(m => m.pieceId === mv.pieceId && m.r === mv.r && m.c === mv.c)) { t.illegal++; break; }
      if (mv.attack) {
        const q = g.pieces.find(p => p.id === mv.attack), me = g.pieces.find(p => p.id === mv.pieceId);
        const b = playerBelief(g);
        const dist = Deduce.distOf(b, q);
        const o = Deduce.attackOdds(me.type, dist, Engine.fightOpts(Engine.viewFor(g, 'player'), me.id, q.id));
        t.attacks.push({ att: me.type, cands: Object.keys(dist).length, known: !!q.revealed, winp: o.win, losep: o.lose, turn: g.turnCount });
      }
      const followUp = cmbFollowUp(g, 'player');
      const turnNo = g.turnCount;
      { const me = g.pieces.find(p => p.id === mv.pieceId); if (me) { t.movedKinds = t.movedKinds || {}; t.movedKinds[me.type] = (t.movedKinds[me.type] || 0) + 1; } }
      const ev = Run.playerMove(run, mv);
      if (ev.attack) {
        const last = t.attacks[t.attacks.length - 1];
        last.result = ev.attack.result; last.def = ev.attack.defType;
        if (ev.attack.bySteel) t.steelSaved = (t.steelSaved || 0) + 1;   // a losing attack Steel drew back
        if (t.turnsToFirstContact == null) t.turnsToFirstContact = g.turnCount;
      }
      if (followUp) K.side.player.exploitTaken++;
      cmbEvent(K, g, ev, 'player', sb, run, turnNo);
      tally(t, ev);
      record(t, g, ev, known);
    } else {
      const pre = TEL.before(t, g);
      const followUp = cmbFollowUp(g, 'enemy');
      const turnNo = g.turnCount;
      // The horrors play on their own stream (docs/AI.md 3.2), as in the game; cfg.enemyRng: the bot's stream instead.
      // Their decision's time: wall clock, and this process's CPU time (one job a process in tools/playbot/compare.js).
      const w0 = now(), c0 = process.cpuUsage();
      const ev = Run.enemyMove(run, player.cfg && player.cfg.enemyRng ? rng : undefined);
      const c1 = process.cpuUsage(c0);
      K.hms.push(+(now() - w0).toFixed(1)); K.hcpu.push(+((c1.user + c1.system) / 1000).toFixed(1));
      if (followUp && ev && !ev.action) K.side.enemy.exploitTaken++;
      cmbEvent(K, g, ev, 'enemy', sb, run, turnNo);
      TEL.after(t, g, ev, pre);
      if (ev.attack) {
        t.enemyAttacks++;
        if (ev.attack.result === 'attacker' || ev.attack.result === 'capture') t.enemyAttackWins++;
        if (t.turnsToFirstContact == null) t.turnsToFirstContact = g.turnCount;
      }
      tally(t, ev);
      record(t, g, ev, known);
    }
  }
  const b = playerBelief(g);
  for (const p of g.pieces) if (p.owner === 'enemy' && p.alive) {
    if (p.revealed) t.revealedAtEnd++;
    else if (b.pieces[p.id] && b.pieces[p.id].cands.length === 1) t.deducedAtEnd++;
  }
  t.myDead = g.pieces.filter(p => p.owner === 'player' && !p.alive).map(p => p.type);
  // Who took each: 'victim<killer' by kind ('?' where no piece is named: a rule, a twist).
  t.myDeadBy = g.pieces.filter(p => p.owner === 'player' && !p.alive).map(p => p.type + '<' + (p.killedBy || '?'));
  t.theirDeadBy = g.pieces.filter(p => p.owner === 'enemy' && !p.alive).map(p => p.type + '<' + (p.killedBy || '?'));
  t.enemyDead = g.pieces.filter(p => p.owner === 'enemy' && !p.alive).length;
  t.turns = g.turnCount;
  t.timeout = g.phase === 'battle';
  cmbEnd(K, g, plies);
  K.playoutErrors = PLAYOUT.errors - playoutErrors0;
  if (t.sig) { t.sig.used = (t.actions && t.actions[t.sig.id]) || 0; t.sig.openTurns = t.sig.openTurns || 0; t.sig.turns = K.side.player.turns; delete t.sig.at; }
  // The doctrine: player firings of the expedition's own rules (its mods that are not actions), with the clashes they
  // decided (a formation's or the pack's tie, Underdogs, a backstab), the Dig's tunnel moves and the Burglars' masks.
  if (startDef && startDef.mods) {
    const D = t.doctrine = {};
    for (const id of Object.keys(startDef.mods)) {
      if (Engine.ACTIONS[id]) continue;
      const n = (t.fired[id + '|player'] || 0) + (K.side.player.by[id] || 0);
      if (n) D[id] = n;
    }
    if (K.side.player.tunnels) D.tunnelMoves = K.side.player.tunnels;
    if (t.masks && startDef.mods.masks) D.masksWorn = t.masks;
  }
  // Masters that wake (docs/VARIETY.md item 2): whether it woke, and on which turn.
  if (g.wake) { t.hasWake = true; t.woke = !!g.awake; t.turnWoke = g.awake ? g.wokeTurn || null : null; }
  // The ordeals (docs/ORDEALS.md 4.8): which, how often the gates gave way, your turns with a rank frozen, and what the
  // gates taught the horrors (pieces with a ruled fact at the end).
  if (g.ordeals && g.ordeals.length) {
    t.ordeals = g.ordeals.map(o => o.id);
    t.giveWays = (t.fired['frost|player'] || 0) + (t.fired['pinning|player'] || 0);
    t.ruled = Object.keys((g.ruled && g.ruled.enemy) || {}).length;
    t.frozenTurns = t.frozenTurns || 0;
    // Stages 2 and 3: each ordeal's firings (both sides), and what its marks came to by the end.
    t.ordealFired = {};
    for (const o of g.ordeals) t.ordealFired[o.id] = (t.fired[o.id + '|player'] || 0) + (t.fired[o.id + '|enemy'] || 0);
    const n = (side, k) => { const v = g.memo && g.memo[side] && g.memo[side][k]; return v ? (Array.isArray(v) ? v.length : Object.keys(v).length) : 0; };
    t.ordealMarks = { meals: n('enemy', 'fed'), skins: n('player', 'skin'), ebbed: n('player', 'ebb'), struck: n('enemy', 'struck'), candles: n('player', 'candles'),
      // Stage 4: the rows the sea took (the Drowning Vault) and the pieces of yours that turned (Turncoats).
      flooded: ((g.memo && g.memo.player && g.memo.player.vault && g.memo.player.vault.flooded) || []).length, turned: (g.turned && g.turned.list && g.turned.list.length) || 0 };
  }
  TEL.end(t, g);
  // Keep the tool's execution bound out of combat rules and distinguish it from an in-game loss.
  if (g.phase === 'battle') g.reason = 'simulationCap';
  const sum = Run.endFight(run);
  K.rollCall = sum.rollCall || 0; K.sanityAfter = run.sanity;
  t.won = sum.won; t.reason = sum.reason; t.fallen = sum.fallen.map(u => u.type); t.wounded = (sum.wounded || []).map(u => u.type);
  t.fooled = sum.beliefs.filter(x => x.fooled).length; t.sanityLost = sum.sanityLost; t.sanityDelta = sum.sanity;
  t.sanity = { toll: sum.toll || 0, stare: sum.stared || 0, due: sum.due || 0, evensong: sum.evensong || 0 };
  t.sanityAfter = run.sanity; t.maxSanity = run.maxSanity;
  // Nerve (docs/VARIETY.md item 3): Steels called, the sanity they cost, and whether the fight began shaken.
  t.steels = sum.steels || 0; t.steelPaid = sum.steelPaid || 0; t.shaken = !!sum.shaken;
  // Roguelike pass 6: The Missing Courier’s Dispatch’s reveals, turned Eyes' sights, and the sanity both cost.
  // The sanity accounts (occult Milestone 1): each change by class and source, and the fight's casualty book.
  if (sum.accounts) t.accounts = sum.accounts;
  if (sum.casualties) t.casualties = sum.casualties;
  if (sum.victory) t.victory = sum.victory;
  if (sum.routed) t.routed = true;
  if (sum.haunted) t.haunted = true;
  if (sum.mind) t.mind = sum.mind;
  t.dispatches = sum.dispatches || 0; t.sights = sum.sights || 0; t.sightPaid = sum.sightPaid || 0;   // a master's fight ends its floor: this is the floor's closing sanity
  t.leadChanges = 0;
  t.leadChangesAwake = 0;
  for (let i = 1; i < t.leads.length; i++) if (Math.sign(t.leads[i]) !== Math.sign(t.leads[i - 1]) && t.leads[i] !== 0) {
    t.leadChanges++;
    if (t.wakeIdx != null && i >= t.wakeIdx) t.leadChangesAwake++;
  }
  delete t.wakeIdx;
  t.minLead = Math.min(0, ...t.leads); t.maxLead = Math.max(0, ...t.leads);
  delete t.leads;
  chainClose(t);
  t.chain = t.chain || {}; t.chainBest = Engine.chainBest ? Engine.chainBest(g, 'player') : 0;
  delete t.chainCur; delete t.chainKey;
  return t;
}

/* ---------- The combat rules' telemetry (t.cmb; tools/playbot/compare.js, docs/combat-results) ----------
 * Per fight: the rules held, plies, each side's quiet moves, attacks, actions, turns and moves a turn, the second
 * actions of coordinated turns, supported attacks, Exploitation's follow-ups (offered, taken, declined), the pressure's
 * stages, the Manuscript's reads, the Shelves' shifts, the horrors' forward ranks, the last engagement, the sanity
 * spent by cause, and the horrors' decision times. Read only: nothing here draws a die or changes the fight. */
const now = () => require('perf_hooks').performance.now();
const SIDES = ['player', 'enemy'];
const cmbBeside = (g, side, id, at) => g.pieces.some(q => q.owner === side && q.alive && q.r >= 0 && q.id !== id && INFO[q.type] && INFO[q.type].mover &&
  Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]) === 1);
function cmbSide() {
  return { decisions: 0, quiet: 0, attacks: 0, attacksWon: 0, beside: 0, besideWon: 0, supported: 0, supportedWon: 0, supportDecided: 0, actions: {}, turns: 0, movesPerTurn: {}, second: 0,
    exploitOffered: 0, exploitTaken: 0, exploitDeclined: 0, manuscript: 0, revealed: 0, by: {}, intoTraps: 0, trapsHeld: 0, tunnels: 0 };
}
function cmbStart(run, g) {
  const f = run.fight;
  const rules = (Engine.COMBAT_RULES || []).filter(id => SIDES.some(sd => g.mods && g.mods[sd] && g.mods[sd][id]));
  // The condition and objective held: the fight's dealt ones (the game's own rules), or one named by run.combat (a
  // per-rule arm of tools/playbot/compare.js puts it in every fight, docs/combat-results/PER_RULE.md).
  const held = (dealt, ids) => (rules.indexOf(dealt) >= 0 ? dealt : ids.find(id => rules.indexOf(id) >= 0) || null);
  return { rules, condition: held(f.condition, ['manuscript', 'shelves']), objective: held(f.objective, ['breach', 'rout']), plies: 0, cap: 0, botMs: 0, hms: [], hcpu: [],
    side: { player: cmbSide(), enemy: cmbSide() }, cur: null, curMoves: 0, curActs: 0,
    pressure: { max: 0, stages: {}, volumesShown: 0, faces: 0 }, shelves: { shifts: 0, warns: 0, placed: 0 }, manuscriptPlaced: 0,
    forward: 0, lastContact: null, firstContact: null, objectives: {},
    sanityBefore: run.sanity, maxSanity: run.maxSanity, spent: { reveal: 0, toll: 0, stare: 0, actions: {}, other: 0 }, gained: 0 };
}
// The horrors' pieces standing outside their zone as the fight begins: forward ranks (forwardDeploy).
function cmbForward(K, g) {
  K.forward = g.pieces.filter(p => p.owner === 'enemy' && p.alive && p.r >= 0 && !Engine.inZone(g, 'enemy', p.r, p.c)).length;
}
const cmbBefore = run => ({ s: run.sanity, toll: (run.fight && run.fight.tollPaid) || 0, stare: (run.fight && run.fight.stared) || 0 });
function cmbSanity(K, run, b, ev) {
  const d = b.s - run.sanity, f = run.fight;
  if (d < 0) { K.gained += -d; return; }
  if (!d) return;
  const toll = Math.max(0, ((f && f.tollPaid) || 0) - b.toll), stare = Math.max(0, ((f && f.stared) || 0) - b.stare);
  K.spent.toll += toll; K.spent.stare += stare;
  let rest = d - toll - stare;
  if (rest <= 0) return;
  const g = f && f.game;
  const horrors = ((ev && (ev.allReveals || ev.reveals)) || []).filter(id => { const p = g && g.pieces.find(x => x.id === id); return p && p.owner === 'enemy'; }).length;
  if (ev && ev.action) K.spent.actions[ev.action] = (K.spent.actions[ev.action] || 0) + rest;
  else if (horrors) K.spent.reveal += rest;
  else K.spent.other += rest;
}
// Each decision: closes the turn of the side that moved before when the turn has passed.
function cmbTurn(K, g) {
  K.plies++;
  if (K.cur !== g.turn) {
    if (K.cur) { const S = K.side[K.cur]; S.turns++; S.movesPerTurn[K.curMoves] = (S.movesPerTurn[K.curMoves] || 0) + 1; }
    K.cur = g.turn; K.curMoves = 0; K.curActs = 0;
  }
}
// Whether the side's next decision is Exploitation's optional follow-up (armed now).
const cmbFollowUp = (g, side) => !!(g.extra && g.extra[side] && g.extra[side].armed && g.extra[side].src === 'exploit');
function cmbEvent(K, g, ev, side, b, run, turnNo) {
  if (!ev) return;
  const S = K.side[side];
  S.decisions++;
  if (ev.action) S.actions[ev.action] = (S.actions[ev.action] || 0) + 1;
  if (ev.action === 'decline') S.exploitDeclined++;
  // The horrors' intentions (intent): each new one gives the player a clue (ev.clue: its type), counted by type.
  if (ev.clue && ev.clue.type) { K.clues = K.clues || {}; K.clues[ev.clue.type] = (K.clues[ev.clue.type] || 0) + 1; }
  if (ev.coordAct) { if (K.curActs >= 1) S.second++; K.curActs++; }
  if (ev.from && ev.to) {
    K.curMoves++;
    if (ev.attack) {
      S.attacks++;
      const by = ev.attack.by || [];
      const won = ev.attack.result === 'attacker' || ev.attack.result === 'capture';
      if (won) S.attacksWon++;
      // Support's own label: the +1 changed the result (and no Underdogs or backstab claimed it first).
      if (by.indexOf('support') >= 0) S.supportDecided++;
      // Every rule the clash names as deciding it (Underdogs, a backstab, a formation's or the pack's tie...), and the
      // attacks into traps (the Watch's, or any side's) with what came of them.
      for (const k of by) S.by[k] = (S.by[k] || 0) + 1;
      if (ev.attack.defType === 'mine') { S.intoTraps++; if (!won) S.trapsHeld++; }
      // The geometry, measured on the true board after the clash (nothing else moved): another mover of the attacker's
      // beside the defender's square. Under the combat rules (support held) against a mover, that attack fought a rank
      // higher; under the classic rules it counts the same shape for comparison.
      const def = ev.attack.defType;
      if (ev.to && cmbBeside(g, side, ev.pieceId, ev.to)) {
        S.beside++;
        if (won) S.besideWon++;
        if (def && INFO[def] && INFO[def].mover && g.mods[side] && g.mods[side].support) { S.supported++; if (won) S.supportedWon++; }
      }
      const at = turnNo != null ? turnNo : g.turnCount;
      if (K.firstContact == null) K.firstContact = at;
      K.lastContact = at;
    } else S.quiet++;
    if (ev.tunnel) S.tunnels++;
  }
  cmbFired(K, g, ev, side);
  if (b) cmbSanity(K, run, b, ev);
}
// An event's firings and reveals (a decision's, or the fight's start).
function cmbFired(K, g, ev, side) {
  for (const e of ev.fired || []) {
    const k = e.data && e.data.kind;
    if (e.rule === 'exploit' && k === 'followUp') K.side[e.side || side].exploitOffered++;
    if (e.rule === 'pressure' && k === 'pressure') {
      const st = e.data.stage || 0;
      K.pressure.stages[st] = (K.pressure.stages[st] || 0) + 1;
      K.pressure.max = Math.max(K.pressure.max, st);
      if (st === 4) K.pressure.volumesShown += (e.ids || []).length;
      if (e.data.faces) K.pressure.faces += e.data.faces;
    }
    if (e.rule === 'manuscript' && k === 'manuscript') { const p = g.pieces.find(x => x.id === (e.ids || [])[0]); K.side[p ? p.owner : side].manuscript++; }
    if (e.rule === 'manuscript' && k === 'manuscriptPlaced') K.manuscriptPlaced++;
    if (e.rule === 'shelves' && k === 'shelvesShift') K.shelves.shifts++;
    if (e.rule === 'shelves' && k === 'shelvesWarn') K.shelves.warns++;
    if (e.rule === 'shelves' && k === 'shelvesPlaced') K.shelves.placed++;
    if ((e.rule === 'breach' || e.rule === 'rout') && k) K.objectives[e.rule + ':' + k] = (K.objectives[e.rule + ':' + k] || 0) + 1;
  }
  for (const id of ev.allReveals || ev.reveals || []) { const p = g.pieces.find(x => x.id === id); if (p) K.side[p.owner].revealed++; }
}
function cmbEnd(K, g, plies) {
  if (K.cur) { const S = K.side[K.cur]; S.turns++; S.movesPerTurn[K.curMoves] = (S.movesPerTurn[K.curMoves] || 0) + 1; K.cur = null; }
  K.rounds = g.turnCount;
  K.afterLastContact = K.lastContact == null ? null : g.turnCount - K.lastContact;
  K.botMs = Math.round(K.botMs);
  K.pressureQuiet = (g.memo && g.memo.enemy && g.memo.enemy.pressure && g.memo.enemy.pressure.quiet) || 0;
  delete K.curMoves; delete K.curActs; delete K.cur;
}

/* Fielding telemetry (pass 3): pieces fielded, places of the cap left empty, traps fielded and owned, the roster's
 * size, the strength fielded and the strength of the horror movers met, preset or mirrored composition, and the
 * lineup's style (players.styleOf). Read
 * after the lineup is locked and the disguises are set. */
function fielding(t, run) {
  const f = run.fight, uids = run.lineup || f.lineup || [];
  const units = uids.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
  t.capacity = Run.fieldCap(run);
  t.fielded = units.length; t.empty = Math.max(0, t.capacity - units.length);
  t.traps = units.filter(u => u.type === 'mine').length;
  t.rosterTraps = run.army.filter(u => u.type === 'mine').length;
  t.roster = run.army.length;
  t.sevens = units.filter(u => u.type === 'warlord').length;
  const b = f.host ? Run.hostBudget(run, uids) : null;
  if (b) { t.S = b.S; t.H = b.H; t.met = b.met; t.bound = b.bound; }
  t.style = styleOf(units, run.relics.concat(run.tactics || []), t.masks);
  t.lineupTypes = units.map(u => u.type + ((u.quirks || []).length ? '+' + u.quirks.join('+') : ''));
}

function meanCands(g) {
  const b = playerBelief(g);
  const hid = g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed);
  if (!hid.length) return 0;
  return +(hid.reduce((a, p) => a + ((b.pieces[p.id] && b.pieces[p.id].cands.length) || 0), 0) / hid.length).toFixed(2);
}

function tally(t, ev) {
  if (ev.ambush) t.ambushes++;
  if (ev.eyeSeen) t.eyeSeen += ev.eyeSeen.length;
  if (ev.called) t.twists.called++;
  if (ev.mended) t.twists.mended++;
  if (ev.grief) t.twists.grief++;
  if (ev.shuffled) t.twists.shuffled++;
  if (ev.lamped && ev.lamped.length) t.twists.lamped = (t.twists.lamped || 0) + 1;
  if (ev.followed) t.twists.followed = (t.twists.followed || 0) + 1;
  if (ev.woke) t.twists.woke = (t.twists.woke || 0) + 1;
  if (ev.moths) t.twists.moths = (t.twists.moths || 0) + 1;
  if (ev.tide) t.tide = true;
  if (ev.litCorner) t.litCorners = (t.litCorners || 0) + 1;
  if (ev.shares) t.shares = { player: +ev.shares.player.toFixed(3), enemy: +ev.shares.enemy.toFixed(3) };
}

/* Telemetry for one event (a move, or the fight's start): its rule firings, what it found out and why, and which
 * horrors the player can now name. A horror counts as identified each time it is revealed or Deduce leaves it one
 * candidate after being unknown (at first, or again after a shuffle, a mend or Shade undid what was known). The
 * credit goes to the cause of that last narrowing:
 *   revealed: what revealed it (ev.revealCause: 'fight', 'start', 'eye', 'twist', 'tide', 'rule:<id>', 'act:<id>');
 *   deduced: a rule whose firing names the piece, else 'move' when its own move narrowed it, else the cause of the
 *   event's first reveal of a horror (a count closing after a fight elsewhere credits 'fight'), else 'fight' after
 *   an attack, a firing rule, the event's own label ('start'), and 'move' (another piece's movement) last. */
/* The chain (docs/ENGINE_REWORK.md, phase 1): every one of your turns' count of actions (ev.chain, memo.links), kept as
 * a histogram, length -> turns (t.chain), as each turn closes; t.chainBest is the fight's longest. Read only. */
function chainClose(t) {
  if (t.chainCur) { t.chain = t.chain || {}; t.chain[t.chainCur] = (t.chain[t.chainCur] || 0) + 1; }
  t.chainCur = 0;
}
function chainNote(t, g, ev) {
  const L = g.memo && g.memo.player && g.memo.player.links;
  if (ev.chain == null && !L) return;
  const key = L ? L.key : t.chainKey;
  if (key !== t.chainKey || ev.chain === 1) { chainClose(t); t.chainKey = key; }
  t.chainCur = ev.chain != null ? ev.chain : L.n;
}

function record(t, g, ev, known, label) {
  if (!ev) return;
  chainNote(t, g, ev);
  for (const e of ev.fired || []) {
    const k = e.rule + '|' + e.side;
    t.fired[k] = (t.fired[k] || 0) + 1;
  }
  // Rules that bend a move or a clash without a firing of their own: a clash with a horror the Netmender’s Pincers held
  // (two or more of the attacker's side beside the horror), and a 1's run under Soft Shoes. Counted here so the rule
  // tables see them.
  const bump = k => { t.fired[k] = (t.fired[k] || 0) + 1; };
  if (ev.attack && ev.from && ev.to && g.mods[ev.side] && g.mods[ev.side].pincer) {
    const [r, c] = ev.to, near = (q, a, b) => Math.abs(q.r - a) + Math.abs(q.c - b) === 1;
    const k = (Math.abs(ev.from[0] - r) + Math.abs(ev.from[1] - c) === 1 ? 1 : 0) +
      g.pieces.filter(q => q.alive && q.owner === ev.side && q.r >= 0 && !(q.r === r && q.c === c) && near(q, r, c) && !(q.r === ev.from[0] && q.c === ev.from[1])).length;
    if (k >= 2) bump('pincer|' + ev.side);
  }
  // The Gull Row Wards: a trap's one-square step (its runs fire as the rule itself).
  if (ev.from && ev.to && ev.type === 'mine' && !ev.attack && g.mods[ev.side] && g.mods[ev.side].walkingWards && Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]) === 1) bump('walkingWards|' + ev.side);
  // Trap moves by either walking rule (the Pedlar’s Barrow, the Gull Row Wards), for the fort line.
  if (ev.from && ev.to && ev.type === 'mine' && !ev.attack) t.trapMoves = (t.trapMoves || 0) + 1;
  if (ev.from && ev.to && ev.type && INFO[ev.type] && INFO[ev.type].rank === 1 && Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]) >= 2 &&
      !ev.tunnel && g.mods[ev.side] && g.mods[ev.side].softShoes) bump('softShoes|' + ev.side);
  const causeOf = ev.revealCause || {};
  const reveals = ev.allReveals || ev.reveals || [];
  for (const id of reveals) {
    const p = g.pieces.find(x => x.id === id);
    if (!p) continue;
    const k = p.owner + '|' + (causeOf[id] || label || 'rule');
    t.reveals[k] = (t.reveals[k] || 0) + 1;
  }
  // A horror known before can be unknown again: a shuffle or Shade wipes the notes on it, a mend or a raise
  // stands it up face down, an unseen trade rewrites them. It leaves `known`, so finding it out again counts.
  let b = null;
  for (const id of Array.from(known)) {
    const p = g.pieces.find(x => x.id === id);
    if (!p || !p.alive || p.revealed) continue;
    if (!b) b = playerBelief(g);
    const bp = b.pieces[p.id];
    if (!bp || bp.cands.length !== 1) known.delete(id);
  }
  const horrors = g.pieces.filter(p => p.owner === 'enemy' && !known.has(p.id));
  if (!horrors.length) return;
  const firstHorrorReveal = reveals.find(id => { const p = g.pieces.find(x => x.id === id); return p && p.owner === 'enemy'; });
  const realFired = (ev.fired || []).filter(e => !(e.data && (e.data.tooDeep || e.data.refused)));
  for (const p of horrors) {
    let cause = null;
    if (p.revealed) cause = causeOf[p.id] || label || 'rule';
    else if (p.alive) {
      if (!b) b = playerBelief(g);
      const bp = b.pieces[p.id];
      if (!bp || bp.cands.length !== 1) continue;
      const named = realFired.find(e => (e.ids || []).indexOf(p.id) >= 0);
      if (named) cause = 'rule:' + named.rule;
      else if (ev.pieceId === p.id) cause = 'move';
      else if (firstHorrorReveal) cause = causeOf[firstHorrorReveal] || label || 'rule';
      else if (ev.attack) cause = 'fight';
      else if (realFired.length) cause = 'rule:' + realFired[0].rule;
      else cause = label || 'move';
    } else continue;
    known.add(p.id);
    t.identified[cause] = (t.identified[cause] || 0) + 1;
    if (!p.revealed) t.deduced = (t.deduced || 0) + 1;   // named by the pencil marks, not shown
  }
}

/* One card on an offer screen, as the telemetry logs it. */
function card(o) {
  const c = { kind: o.kind };
  if (o.kind === 'relic') {
    c.id = o.evolution ? 'dynamite-evolution' : o.id;
    c.rarity = o.evolution ? 'rare' : C.RELICS[o.id]?.rarity || 'common';
    if (o.evolution) c.branches = o.choices.map(choice => choice.id);
  }
  if (o.kind === 'tactic') { c.id = o.id; c.rarity = C.TACTICS[o.id]?.rarity || 'common'; }
  if (o.kind === 'tactics') { c.id = 'tactics'; c.ids = (o.ids || []).slice(); }
  if (o.slot) c.slot = o.slot;
  if (o.kind === 'unit') {
    c.id = o.type; c.rank = INFO[o.type] && INFO[o.type].rank; c.quirks = (o.quirks || []).slice();
    const tier = c.quirks.reduce((a, q) => Math.max(a, (C.QUIRKS[q] && C.QUIRKS[q].tier) || 1), 0);
    c.rarity = o.rarity || (tier >= 3 ? 'rare' : tier === 2 ? 'uncommon' : tier === 1 ? 'common' : 'plain');
  }
  if (o.kind === 'promote') { c.id = 'promote'; if (o.choices) c.to = o.choices.map(x => x.to); }
  if (o.kind === 'teach') { c.id = 'teach'; c.quirks = (o.choices || []).map(x => x.q).filter(Boolean); if ((o.choices || []).some(x => x.promote)) c.promote = true; }
  if (o.kind === 'retrain') c.id = 'retrain:' + o.to;
  if (o.kind === 'refit') c.id = o.choices ? 'refit' : 'refit:' + o.what;
  if (o.lane) c.lane = o.lane;
  if (o.price != null) c.price = o.price;
  return c;
}

/* The bot's controls on the horrors (docs/AI.md 8, batch.js): cfg.horrors 'legacy' plays them with the reference
 * scorer (no profile: the matched A/B), cfg.skill forces their skill, cfg.search scales their search. Bot-only fields on the run, never set in play. */
function horrorsCfg(run, cfg) {
  if (cfg && cfg.horrors === 'legacy') run.aiLegacy = true;
  if (cfg && cfg.skill != null) run.aiSkillForce = +cfg.skill;
  if (cfg && cfg.temper) run.aiTemperForce = cfg.temper;
  // cfg.search: a multiple of the horrors' search playouts (0: one ply only, for a quick batch; docs/AI.md 3.11).
  // Only a number: cfg.search false (or true) is the bot's own switch (makePlayer) and leaves the horrors as the game has them.
  if (cfg && typeof cfg.search === 'number') run.aiSearchScale = cfg.search;
  // The masters' ordeals (docs/ORDEALS.md 4.8): cfg.noOrdeal, the control (no master brings one); cfg.ordeal, one forced on
  // every floor whose master's deck holds it (the rest as dealt).
  if (cfg && (cfg.noOrdeal || cfg.ordeal) && run.ordeals) for (const act of Object.keys(run.ordeals)) {
    const boss = Run.bossOf(run, act), deck = (C.BOSSES[boss] && C.BOSSES[boss].deck) || [];
    if (cfg.noOrdeal) run.ordeals[act] = { id: null, second: null, boss };
    else if (deck.indexOf(cfg.ordeal) >= 0 && C.ORDEALS[cfg.ordeal] && C.ORDEALS[cfg.ordeal].built) run.ordeals[act] = { id: cfg.ordeal, second: null, boss };
  }
}

/* cfg.terror (or the older cfg.runDepth) is the Terror the descent sets out at. cfg.terrorSet and cfg.reserves are bot-only. */
function terrorOpts(cfg) {
  if (!cfg) return {};
  const terror = cfg.terror != null ? cfg.terror : cfg.runDepth;
  const bot = !!(cfg.terrorSet || cfg.reserves);
  // cfg.combat: the combat rules the fights play instead of the game's (Run.combatOf), {} for the classic rules.
  // cfg.unlocks: the accessions open to the descent ('all', or a map of keys; docs/ACCESSIONS.md), none when unset.
  // cfg.variant: the expedition's variant (docs/EXPEDITIONS.md, Variants), where the accessions open it.
  return Object.assign({ terror, bot, terrorSet: cfg.terrorSet, reserves: cfg.reserves }, cfg.combat && typeof cfg.combat === 'object' ? { combat: cfg.combat } : {},
    cfg.unlocks ? { unlocks: cfg.unlocks } : {}, cfg.variant ? { variant: true } : {});
}

/* A whole descent. */
function playDescent(seed, kind, cfg) {
  const player = makePlayer(kind, cfg);
  const rng = Engine.makeRng(seed * 2654435761 >>> 0);
  const run = Run.newRun(Object.assign({ seed, start: (cfg && cfg.start) || 'library', flags: cfg && cfg.flags }, terrorOpts(cfg)));
  // cfg.units (bot-only): pieces added to the starting army, to try an expedition's opening (docs/combat-results/BALANCE.md).
  for (const t of (cfg && cfg.units) || []) Run.addUnit(run, t);
  // The set-out choice (docs/ENGINE_REWORK.md 7.1), as the game deals it when a descent begins.
  Run.setOut(run);
  horrorsCfg(run, cfg);
  const out = { seed, kind, cfg: player.cfg, party: run.startId, fights: [], floorStarts: [], nodes: [], events: [], rewards: [], shop: [], offers: [], dismissals: [], ms: Date.now() };
  let floorSeen = 0, steps = 0;
  // cfg.lastFloor (bot-only): stop once the descent leaves that floor, to measure the first floors alone (docs/combat-results/BALANCE.md).
  const last = cfg && cfg.lastFloor;
  while (run.screen !== 'over' && !(last && run.act > last) && steps++ < 4000) {
    if (run.act !== floorSeen && run.screen === 'map') {
      floorSeen = run.act;
      out.floorStarts.push({ floor: run.act, sanity: run.sanity, max: run.maxSanity, mind: Run.mindOf(run), army: run.army.length, movers: run.army.filter(u => INFO[u.type].mover).length, silver: run.silver, relics: run.relics.slice(), tactics: (run.tactics || []).slice() });
    }
    if (run.screen === 'map') {
      // The flesh waits (docs/OCCULT_OVERHAUL.md sections 5 and 7): a Notes or Covenant draft goes to the strongest soldier
      // it fits (never Many-jointed or the Long Arm, which fix the lineup), a recruit takes the first mutation its fellows
      // hold; a rite or relic draft its first, the Muster's recruits the highest rank.
      for (let guard = 0; Run.boonsOf(run).length && guard < 20; guard++) {
        const ch = Run.boonChoices(run, 0), best = id => Run.mutationRecipients(run, id).filter(u => INFO[u.type].mover).sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a))[0];
        let pick = null;
        if (ch.kind === 'notes' || ch.kind === 'covenant') { const id = ch.draft.find(m => m !== 'manyJointed' && m !== 'longArm' && best(m)); if (id) pick = { id, uid: best(id).uid }; }
        else if (ch.kind === 'rite' || ch.kind === 'relic' || ch.kind === 'lesson' || ch.kind === 'plan') { if (ch.draft && ch.draft.length) pick = { id: ch.draft[0] }; }
        else if (ch.kind === 'recruit') { if (ch.offers.length) pick = { i: ch.offers.map((o, i) => i).sort((a, b) => (INFO[ch.offers[b].type].rank || 0) - (INFO[ch.offers[a].type].rank || 0))[0] }; }
        else if (Array.isArray(ch.ids)) { const id = ch.ids.find(m => m !== 'manyJointed' && m !== 'longArm'); if (id) pick = { id }; }
        const got = pick && Run.claimBoon(run, 0, pick);
        if (got) (out.boons ||= []).push({ floor: run.act, kind: ch.kind, id: got.id });
        else Run.declineBoon(run, 0);
      }
      const id = player.choices.node(run, rng);
      out.nodes.push({ floor: run.act, kind: Run.nodeById(run, id).kind });
      Run.enterNode(run, id);
    } else if (run.screen === 'fight') {
      out.fights.push(playFight(run, player, rng));
    } else if (run.screen === 'reward') {
      if (Run.mindOf(run) === 'lucid') for (const offer of (run.result?.admissions || []).slice()) {
        if (Run.mindOf(run) !== 'lucid') break;
        Run.admit(run, offer.id);
      }
      // A pick is an index, or { i, sub } for one choice on a card (pass 4); null takes the silver.
      const pick = player.choices.reward(run, rng, out);
      const i = pick == null ? null : typeof pick === 'object' ? pick.i : pick, sub = pick && typeof pick === 'object' ? pick.sub : null;
      const screen = run.pending.setOut ? 'set-out' : run.pending.quartermaster ? 'quartermaster' : run.pending.draft ? (run.pending.boss ? 'draft-master' : run.pending.elite ? 'draft-elite' : 'draft') : run.pending.boss ? 'reward-master' : run.pending.elite ? 'reward-elite' : 'reward';
      out.offers.push(Object.assign({ screen, ...(run.pending.mixedReward ? { mixedReward: true } : {}), ...(run.pending.ordinary ? { ordinary: true } : {}), floor: run.act, cards: run.pending.options.map(card), pick: i == null ? [] : [i], sub }, out.worth ? { worth: out.worth } : {}));
      delete out.worth;
      const selected = i == null ? null : Run.choiceOf(run.pending.options[i], sub);
      out.rewards.push(selected ? selected.kind === 'relic' ? selected.id : selected.kind : Run.takeSilver(run) ? 'silver' : 'pass');
      if (Run.chooseReward(run, i, sub) == null && run.screen === 'reward') Run.chooseReward(run, null);   // refused (the card's piece gone): move on
    } else if (run.screen === 'find') {
      // The Dig's find (pass 4): keep one of two relics, or leave both.
      const i = player.choices.find(run, rng, out);
      out.offers.push({ screen: 'find', floor: run.act, cards: run.pending.find.map(id => card({ kind: 'relic', id })), pick: i == null ? [] : [i] });
      Run.takeFind(run, i == null ? null : i);
    } else if (run.screen === 'stair') {
      const p = run.pending, cards = p.offers.map(card).concat(p.teach ? [card(p.teach)] : []);
      player.choices.stair(run, rng, out);
      out.offers.push({ screen: 'stair', floor: run.act, cards, pick: p.taken.map(k => k === 'teach' ? p.offers.length : k) });
    } else if (run.screen === 'recruit') {
      const i = player.choices.recruit(run, rng, out);
      out.offers.push({ screen: 'recruit', floor: run.act, cards: run.pending.offers.map(card), pick: i == null ? [] : [i] });
      if (Run.recruitPick(run, i) == null && run.screen === 'recruit') Run.recruitPick(run, null);
    } else if (run.screen === 'shop') {
      const before = run.silver, p = run.pending, prov = p.provisions || [], cards = p.units.concat(p.relics, prov).map(card);
      player.choices.shop(run, rng, out);
      out.shop.push(before - run.silver);
      // The trader's hands and relics, and which were bought (p.sold: 'unit0', 'relic2'...).
      const sold = (p.sold || []).map(k => { const m = /^(unit|relic|provision)(\d+)$/.exec(k); return m ? (m[1] === 'unit' ? +m[2] : m[1] === 'relic' ? p.units.length + +m[2] : p.units.length + p.relics.length + +m[2]) : -1; }).filter(i => i >= 0);
      out.offers.push({ screen: 'shop', floor: run.act, cards, pick: sold });
      // The Provisions shelf (pass 4): what each visit showed and bought, for the share of descents buying each.
      out.provisions = (out.provisions || []).concat(prov.map((o, i) => ({ floor: run.act, id: o.id, price: o.price, bought: (p.sold || []).indexOf('provision' + i) >= 0 })));
    } else if (run.screen === 'tithe') {
      // The Tithe (Terror 2): the silver, else the sanity, else the weakest soldier, else the least relic.
      const d = Run.titheDefault(run);
      out.tithes = (out.tithes || []).concat([d ? d[0] : 'none']);
      if (!d || !Run.payTithe(run, d[0], d[1])) { run.pending = null; run.screen = 'map'; }
    } else if (run.screen === 'pact-stair') {
      Run.settlePacts(run);
    } else if (run.screen === 'reading') {
      const before = run.sanity;
      // A draft's pick (the occult overhaul): a mutation for the strongest soldier that can take one (never Many-jointed,
      // which fixes the lineup), or the cheapest of the Changed while the purse stays well above half.
      const strongest = id => Run.mutationRecipients(run, id).filter(u => INFO[u.type].mover).sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a))[0];
      const pickOf = (card, i) => {
        if (card.kind === 'mutation') {
          const id = card.draft.find(m => m !== 'manyJointed' && m !== 'longArm' && strongest(m) && !Run.readingWhy(run, i, { id: m }));
          return id ? { id, uid: strongest(id).uid } : null;
        }
        const k = card.draft.map((r, k) => k).filter(k => !Run.readingWhy(run, i, k)).sort((a, b) => Run.readingPrice(run, i, a) - Run.readingPrice(run, i, b))[0];
        return k != null && run.sanity - Run.readingPrice(run, i, k) >= .6 * run.maxSanity ? k : null;
      };
      let pick;
      const i = run.pending.shelves.findIndex((card, i) => {
        pick = undefined;
        if (!card || Run.readingWhy(run, i)) return false;
        if (Run.mindOf(run) === 'shaken' || Run.mindOf(run) === 'broken') return card.kind === 'bargain' && Run.readingPrice(run, i) < 0;
        if (Run.mindOf(run) !== 'lucid') return false;
        // A tactic on the shelf (docs/ENGINE_REWORK.md section 8): while the purse stays well above half.
        if (card.kind === 'tactic') return run.sanity - Run.readingPrice(run, i) >= .7 * run.maxSanity;
        if (card.kind === 'rite') return ['lateHour', 'quietMind'].includes(card.id) && !run.ritebook.includes(card.id);
        if (card.draft && run.sanity > .8 * run.maxSanity) { pick = pickOf(card, i); return pick != null; }
        if (card.kind === 'mutation' && run.sanity > .8 * run.maxSanity && card.id !== 'manyJointed') {
          const best = run.army.filter(u => INFO[u.type].mover).sort((a, b) => Run.unitStrength(b) - Run.unitStrength(a))[0];
          return best && best.uid === card.uid;
        }
        return false;
      });
      if (i >= 0) Run.buyReading(run, i, pick);
      out.sanity = out.sanity || {};
      out.sanity.reading = (out.sanity.reading || 0) + before - run.sanity;
      Run.leave(run);
    } else if (run.screen === 'camp') {
      if (run.startId === 'order' && run.sanity > .7 * run.maxSanity) {
        const piece = run.army.find(u => Run.nightChoices(run, u.uid, 'immersion').length);
        if (piece) Run.campChange(run, piece.uid, 'immersion', Run.nightChoices(run, piece.uid, 'immersion')[0]);
      }
      player.choices.camp(run, rng, out);
    } else if (run.screen === 'event') {
      const i = player.choices.event(run, rng);
      out.events.push(Run.eventOf(run).id + ':' + i);
      Run.eventChoose(run, i);
      Run.eventDone(run);
    }
  }
  out.sanity = Object.assign({ reading: 0 }, out.sanity, { innNights: run.innNights || 0, haunts: run.haunts || 0 });
  out.ms = Date.now() - out.ms;
  out.result = last && !run.over && run.act > last ? { won: true, reason: 'lastFloor', floor: last }
    : { won: run.over && run.over.won, reason: run.over ? run.over.reason : 'stuck', floor: run.over ? run.over.act : run.act };
  // The draw's cadence (pass 4): rares and legendaries dealt over the descent, and where the rare pity stood.
  out.draw = { legends: (run.legendsOffered || []).slice(), pity: run.pity ? run.pity.rare : 0 };
  out.final = { relics: run.relics.slice(), tactics: (run.tactics || []).slice(), army: run.army.map(u => u.type), sanity: run.sanity, silver: run.silver, stats: run.stats };
  if (run.sanityAccounts) out.accounts = run.sanityAccounts;
  // What the descent built of the occult (the Army tab's rows, Run.occultStats).
  if (Run.occultStats) out.occult = Object.fromEntries(Run.occultStats(run));
  return out;
}

/* One fight on a given floor with a standard party, for controlled experiments. */
/* cfg.boss names the master to meet (and sets the floor to its own); it implies nodeKind 'boss'. */
// The first open action of the action economy's own (js/revisions.js), with its first target.
function grantAct(run, g, cfg) {
  if (cfg && cfg.keptSteps === 'none') return null;   // a diagnostic: the kept actions are never drawn
  const v = Engine.viewFor(g, 'player');
  // cfg.keptSteps 'careful' (the Battle Laboratory's occult builds): a kept free step is taken only forward, onto a
  // square with no horror beside it, and is otherwise kept for later, as a player would; every other kept action as
  // before. Without it, the first target of each, at once.
  const bank = (g.memo && g.memo.player && g.memo.player.bank) || [];
  const careful = t => {
    const b = bank[t.i];
    if (!b || !b.free || t.at != null || t.with != null) return true;
    const p = Engine.byId(v, t.by);
    return !!p && t.r < p.r && v.pieces.every(q => q.owner === 'player' || !q.alive || Math.abs(q.r - t.r) + Math.abs(q.c - t.c) > 1);
  };
  for (const id of ['drawBanked', 'forcedMarch', 'overdrive'].concat(run.flags && run.flags.redCatalogue ? ['redCatalogue'] : [])) {
    if (!Engine.ACTIONS[id] || !Engine.canAction(g, 'player', id)) continue;
    let ts = Engine.ACTIONS[id].targets(v, 'player');
    if (cfg && cfg.keptSteps === 'careful' && id === 'drawBanked') ts = ts.filter(careful);
    if (ts.length) return { id, target: ts[0] };
  }
  return null;
}
function playFloorFight(seed, floor, kind, cfg, nodeKind) {
  const player = makePlayer(kind, cfg);
  const rng = Engine.makeRng(seed * 40503 >>> 0);
  const run = Run.newRun(Object.assign({ seed, start: cfg && cfg.start, flags: cfg && cfg.flags }, terrorOpts(cfg)));
  horrorsCfg(run, cfg);
  if (cfg && cfg.boss) {
    if (!C.BOSSES[cfg.boss]) throw new Error('no master ' + cfg.boss);
    floor = C.BOSSES[cfg.boss].act; nodeKind = 'boss';
    run.bosses = Object.assign({}, run.bosses, { [floor]: cfg.boss });
    horrorsCfg(run, cfg);   // again, so a forced ordeal meets the master just set
  }
  run.act = floor; run.newFloor = false;
  for (const id of (cfg && cfg.relics) || []) Run.giveRelic(run, id);
  for (const id of (cfg && cfg.tactics) || []) Run.giveTactic(run, id);
  const extra = { 1: [], 2: ['seer', 'runner'], 3: ['seer', 'runner', 'martyr', 'captain'], 4: ['seer', 'runner', 'martyr', 'captain', 'sapper'],
    5: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner'], 6: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner', 'mine', 'captain'] }[floor];
  for (const t of extra) Run.addUnit(run, t);
  // The occult builds of the Battle Laboratory (tools/playbot/lab.js --occult): units added to both arms, then the
  // pacts, lore and rites the build holds (given, not bought: neither arm pays for them), and a state of mind (sanity
  // set to a Lucid, Steady or Shaken share of the limit). All before the board is dealt, as the fight's start reads them.
  for (const t of (cfg && cfg.units) || []) Run.addUnit(run, t);
  for (const id of (cfg && cfg.pacts) || []) { if (!C.PACTS[id]) throw new Error('no pact ' + id); (run.pacts ||= []).push(id); }
  for (const id of (cfg && cfg.lore) || []) { if (!C.LORE[id]) throw new Error('no lore ' + id); (run.lore ||= {})[id] = ((run.lore || {})[id] || 0) + 1; }
  for (const id of (cfg && cfg.rites) || []) { if (!C.RITES[id]) throw new Error('no rite ' + id); if (!run.ritebook.includes(id)) run.ritebook.push(id); }
  if (cfg && cfg.mind) {
    const m = run.maxSanity;
    run.sanity = cfg.mind === 'lucid' ? m : cfg.mind === 'shaken' ? Math.max(1, Math.ceil(m * C.SANITY.shaken) - 1) : Math.round(m / 2);
  }
  // Controlled abilities (the Battle Laboratory, tools/playbot/lab.js): each [type, ability] goes to the first unit of
  // that type that does not hold it yet.
  for (const [type, q] of (cfg && cfg.quirks) || []) {
    if (!C.QUIRKS[q]) throw new Error('no ability ' + q);
    const u = run.army.find(x => x.type === type && !x.quirks.includes(q));
    if (!u) throw new Error('no ' + type + ' for ' + q);
    u.quirks.push(q);
  }
  Run.setupFight(run, { id: run.map.rows[0][0].id, kind: nodeKind || 'fight' });
  // Controlled additions happen after the board, encounter and placement seed have been dealt.
  for (const type of cfg?.extra || []) {
    const unit = Run.addUnit(run, type);
    if (!Run.benchAdd(run, unit.uid)) run.fight.bench.push(unit.uid);
  }
  return playFight(run, player, rng);
}

module.exports = { playDescent, playFight, playFloorFight, record, card };
