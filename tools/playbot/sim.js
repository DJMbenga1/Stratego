'use strict';
/* Plays whole descents (or single fights) with a playtest player, and records what happened. */
const Engine = require('../../js/engine.js');
const Deduce = require('../../js/deduce.js');
const AI = require('../../js/ai.js');
const C = require('../../js/content.js');
const Run = require('../../js/run.js');
const { makePlayer, playerBelief, pieceValue, entropy } = require('./players.js');
const { INFO } = Engine;

function material(g, side) {
  let v = 0;
  for (const p of g.pieces) if (p.owner === side && p.alive) v += pieceValue(p.type, side, g);
  return v;
}

/* Fights one prepared fight to its end. run.fight must be in deploy. */
function playFight(run, player, rng) {
  const f = run.fight, g = f.game;
  const t = {
    floor: run.act || 1, kind: f.kind, boss: f.boss, name: f.name,
    mine: Engine.armySize(g.armies.player), theirs: Engine.armySize(g.armies.enemy),
    attacks: [], enemyAttacks: 0, enemyAttackWins: 0, masks: 0, lantern: 0, studies: 0, stares: 0, eyeSeen: 0, twists: { called: 0, mended: 0, grief: 0, shuffled: 0 },
    ambushes: 0, leads: [], decisions: [], deducedAtEnd: 0, revealedAtEnd: 0, hiddenAtStart: 0, turnsToFirstContact: null,
  };
  t.masks = player.deploy(run, rng);
  const start = Run.beginFight(run);
  t.eyeSeen += (start.eyeSeen || []).length;
  t.hiddenAtStart = g.pieces.filter(p => p.owner === 'enemy' && !p.revealed).length;
  let plies = 0;
  while (g.phase === 'battle' && plies++ < 400) {
    if (g.turn === 'player') {
      t.leads.push(material(g, 'player') - material(g, 'enemy'));
      const a = player.act(run, rng, t.decisions);
      if (a.lantern) {
        const out = Run.lantern(run, a.lantern.r, a.lantern.c);
        if (out) { t.lantern++; tally(t, out); continue; }
        player.cfg.lantern = false; // could not use it: stop asking this fight
        continue;
      }
      if (a.stare) {
        const out = Run.stare(run, a.stare);
        if (out) { t.stares++; tally(t, out); }
        else player.cfg.stare = false;
        continue;
      }
      const mv = a.move;
      if (!mv) break;
      if (mv.attack) {
        const q = g.pieces.find(p => p.id === mv.attack), me = g.pieces.find(p => p.id === mv.pieceId);
        const b = playerBelief(g);
        const dist = Deduce.distOf(b, q);
        const o = Deduce.attackOdds(me.type, dist, { attMods: g.mods.player, defMods: g.mods.enemy, attQuirks: me.quirks });
        t.attacks.push({ att: me.type, cands: Object.keys(dist).length, known: !!q.revealed, winp: o.win, losep: o.lose, turn: g.turnCount });
      }
      if (mv.gaze) t.studies++;
      const ev = Run.playerMove(run, mv);
      if (ev.attack) {
        const last = t.attacks[t.attacks.length - 1];
        last.result = ev.attack.result; last.def = ev.attack.defType;
        if (t.turnsToFirstContact == null) t.turnsToFirstContact = g.turnCount;
      }
      tally(t, ev);
    } else {
      const ev = Run.enemyMove(run, rng);
      if (ev.attack) {
        t.enemyAttacks++;
        if (ev.attack.result === 'attacker' || ev.attack.result === 'capture') t.enemyAttackWins++;
        if (t.turnsToFirstContact == null) t.turnsToFirstContact = g.turnCount;
      }
      tally(t, ev);
    }
  }
  const b = playerBelief(g);
  for (const p of g.pieces) if (p.owner === 'enemy' && p.alive) {
    if (p.revealed) t.revealedAtEnd++;
    else if (b.pieces[p.id] && b.pieces[p.id].cands.length === 1) t.deducedAtEnd++;
  }
  t.myDead = g.pieces.filter(p => p.owner === 'player' && !p.alive).map(p => p.type);
  t.enemyDead = g.pieces.filter(p => p.owner === 'enemy' && !p.alive).length;
  t.turns = g.turnCount;
  const sum = Run.endFight(run);
  t.won = sum.won; t.reason = sum.reason; t.fallen = sum.fallen.map(u => u.type); t.wounded = (sum.wounded || []).map(u => u.type);
  t.fooled = sum.beliefs.filter(x => x.fooled).length; t.sanityLost = sum.sanityLost; t.sanityDelta = sum.sanity;
  t.sanityAfter = run.sanity; t.maxSanity = run.maxSanity;   // a master's fight ends its floor: this is the floor's closing sanity
  t.leadChanges = 0;
  for (let i = 1; i < t.leads.length; i++) if (Math.sign(t.leads[i]) !== Math.sign(t.leads[i - 1]) && t.leads[i] !== 0) t.leadChanges++;
  t.minLead = Math.min(0, ...t.leads); t.maxLead = Math.max(0, ...t.leads);
  delete t.leads;
  return t;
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
  if (ev.moths) t.twists.moths = (t.twists.moths || 0) + 1;
  if (ev.tide) t.tide = true;
  if (ev.litCorner) t.litCorners = (t.litCorners || 0) + 1;
  if (ev.learned) t.learned = (t.learned || 0) + ev.learned.length;
}

/* A whole descent. */
function playDescent(seed, kind, cfg) {
  const player = makePlayer(kind, cfg);
  const rng = Engine.makeRng(seed * 2654435761 >>> 0);
  const run = Run.newRun({ seed, start: (cfg && cfg.start) || 'library', depth: cfg && cfg.runDepth });
  const out = { seed, kind, cfg: player.cfg, fights: [], floorStarts: [], nodes: [], events: [], rewards: [], shop: [], ms: Date.now() };
  let floorSeen = 0, steps = 0;
  while (run.screen !== 'over' && steps++ < 4000) {
    if (run.act !== floorSeen && run.screen === 'map') {
      floorSeen = run.act;
      out.floorStarts.push({ floor: run.act, sanity: run.sanity, max: run.maxSanity, army: run.army.length, movers: run.army.filter(u => INFO[u.type].mover).length, silver: run.silver, relics: run.relics.slice() });
    }
    if (run.screen === 'map') {
      const id = player.choices.node(run, rng);
      out.nodes.push({ floor: run.act, kind: Run.nodeById(run, id).kind });
      Run.enterNode(run, id);
    } else if (run.screen === 'fight') {
      const cfgLantern = player.cfg.lantern, cfgStare = player.cfg.stare;
      out.fights.push(playFight(run, player, rng));
      player.cfg.lantern = cfgLantern; player.cfg.stare = cfgStare;
    } else if (run.screen === 'reward') {
      const i = player.choices.reward(run, rng);
      out.rewards.push(i == null ? 'skip' : run.pending.options[i].kind === 'relic' ? run.pending.options[i].id : run.pending.options[i].kind);
      Run.chooseReward(run, i);
    } else if (run.screen === 'recruit') {
      Run.recruitPick(run, player.choices.recruit(run, rng));
    } else if (run.screen === 'shop') {
      const before = run.silver;
      player.choices.shop(run, rng);
      out.shop.push(before - run.silver);
    } else if (run.screen === 'camp') {
      player.choices.camp(run, rng);
    } else if (run.screen === 'event') {
      const i = player.choices.event(run, rng);
      out.events.push(Run.eventOf(run).id + ':' + i);
      Run.eventChoose(run, i);
      Run.eventDone(run);
    }
  }
  out.ms = Date.now() - out.ms;
  out.result = { won: run.over && run.over.won, reason: run.over ? run.over.reason : 'stuck', floor: run.over ? run.over.act : run.act };
  out.final = { relics: run.relics.slice(), army: run.army.map(u => u.type), sanity: run.sanity, silver: run.silver, stats: run.stats };
  return out;
}

/* One fight on a given floor with a standard party, for controlled experiments. */
/* cfg.boss names the master to meet (and sets the floor to its own); it implies nodeKind 'boss'. */
function playFloorFight(seed, floor, kind, cfg, nodeKind) {
  const player = makePlayer(kind, cfg);
  const rng = Engine.makeRng(seed * 40503 >>> 0);
  const run = Run.newRun({ seed, start: cfg && cfg.start, depth: cfg && cfg.runDepth });
  if (cfg && cfg.boss) {
    if (!C.BOSSES[cfg.boss]) throw new Error('no master ' + cfg.boss);
    floor = C.BOSSES[cfg.boss].act; nodeKind = 'boss';
    run.bosses = Object.assign({}, run.bosses, { [floor]: cfg.boss });
  }
  run.act = floor; run.newFloor = false;
  for (const id of (cfg && cfg.relics) || []) Run.giveRelic(run, id);
  const extra = { 1: [], 2: ['seer', 'runner'], 3: ['seer', 'runner', 'martyr', 'captain'], 4: ['seer', 'runner', 'martyr', 'captain', 'sapper'],
    5: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner'], 6: ['seer', 'runner', 'martyr', 'captain', 'sapper', 'assassin', 'runner', 'mine', 'captain'] }[floor];
  for (const t of extra) Run.addUnit(run, t);
  run.map.rows[0][0].kind = nodeKind || 'fight';
  if (nodeKind === 'boss') { run.pos = run.map.rows[2][0].id; Run.enterNode(run, run.map.rows[3][0].id); }
  else Run.enterNode(run, run.map.rows[0][0].id);
  return playFight(run, player, rng);
}

module.exports = { playDescent, playFight, playFloorFight };
