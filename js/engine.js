/* None of Us May Wake: rules engine.
 * Pure game logic: board, pieces, legal moves, combat, win checks, and the
 * rule-bending hooks that relics, quirks, disguises and boss twists use.
 * State is plain JSON so it can be saved, cloned and snapshotted.
 * Works in the browser (window.FD.Engine) and in Node (module.exports).
 *
 * Type ids are abstract (warlord, captain, ...). Themed names per side live
 * in content.js.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Engine: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Display order: strongest first, statics last.
  const TYPES = ['warlord', 'captain', 'colonel', 'major', 'sapper', 'runner', 'seer', 'assassin', 'martyr', 'mine', 'banner'];

  const INFO = {
    // Seven ranks, as Stratego's ten folded down: the 7 (Marshal) falls to a 1 that strikes first;
    // the 6, 5 and 4 are plain officers; the 3 clears traps; the 2s scout or draw back; the 1s are the Spy and the martyr.
    warlord:  { rank: 7, name: 'Warlord',  glyph: '7', mover: true },
    captain:  { rank: 6, name: 'Captain',  glyph: '6', mover: true },
    colonel:  { rank: 5, name: 'Colonel',  glyph: '5', mover: true },
    major:    { rank: 4, name: 'Major',    glyph: '4', mover: true },
    sapper:   { rank: 3, name: 'Sapper',   glyph: '3', mover: true },
    runner:   { rank: 2, name: 'Runner',   glyph: '2', mover: true, far: true },
    seer:     { rank: 2, name: 'Seer',     glyph: '2', mover: true, withdraw: 1 },
    assassin: { rank: 1, name: 'Assassin', glyph: '1', mover: true },
    martyr:   { rank: 1, name: 'Martyr',   glyph: '1', mover: true, martyr: true },
    mine:     { rank: 0, name: 'Mine',     glyph: 'M', mover: false },
    banner:   { rank: 0, name: 'Banner',   glyph: 'F', mover: false },
  };
  const TOP_RANK = Math.max(...Object.values(INFO).map(i => i.rank));

  // Quick fights outside a run. Lakes split the middle into lanes.
  const PRESETS = {
    skirmish: {
      id: 'skirmish', name: 'Skirmish', label: 'Skirmish · 6×6 · 8 pieces',
      cols: 6, rows: 6, deployRows: 2, maxTurns: 40,
      lakes: [[2, 1], [3, 1], [2, 4], [3, 4]],
      army: { warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 1, banner: 1 },
    },
    battle: {
      id: 'battle', name: 'Battle', label: 'Battle · 8×8 · 12 pieces',
      cols: 8, rows: 8, deployRows: 3, maxTurns: 60,
      lakes: [[3, 2], [4, 2], [3, 5], [4, 5]],
      army: { warlord: 1, captain: 2, sapper: 2, runner: 3, assassin: 1, mine: 2, banner: 1 },
    },
  };

  // Board shapes used by the run, one for each of Wrenhaven's six floors. 'lakes' are squares
  // nothing can enter (shelving, presses, seawater, salt, iron, flesh); 'eyes' are lakes with an Eye in the Wall.
  const BOARDS = {
    small:  { cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: [[2, 1], [3, 1], [2, 4], [3, 4]] },
    medium: { cols: 7, rows: 7, deployRows: 2, maxTurns: 50, lakes: [[2, 1], [3, 1], [4, 1], [2, 5], [3, 5], [4, 5]] },
    large:  { cols: 8, rows: 8, deployRows: 3, maxTurns: 60, lakes: [[3, 2], [4, 2], [3, 5], [4, 5]] },
    // The descent's boards: 8×8 on every floor, set up two rows deep. Three layouts a floor, one dealt for each fight;
    // each floor keeps its own ground (shelving, presses, water, galleries, iron, flesh) and its Eyes.
    f1a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 2], [4, 2], [3, 5], [4, 5]] },
    f1b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 1], [4, 1], [3, 2], [4, 2], [3, 5], [4, 5], [3, 6], [4, 6]] },
    f1c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[2, 3], [3, 3], [4, 4], [5, 4], [3, 0], [4, 7]] },
    f2a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 0], [3, 1], [4, 6], [4, 7], [3, 3], [4, 4]] },
    f2b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[2, 2], [3, 2], [4, 5], [5, 5]] },
    f2c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 1], [3, 2], [3, 5], [3, 6], [4, 3], [4, 4]] },
    f3a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 1], [4, 1], [3, 6], [4, 6], [3, 3], [4, 4]], eyes: [[3, 3]] },
    f3b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 0], [3, 1], [3, 3], [3, 4], [3, 6], [3, 7]], eyes: [[3, 3]] },
    f3c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[2, 2], [3, 2], [4, 5], [5, 5], [3, 4]], eyes: [[3, 4]] },
    f4a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 2], [4, 2], [3, 4], [4, 4], [3, 6], [4, 6]], eyes: [[3, 2], [4, 6]] },
    f4b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[2, 1], [3, 1], [4, 3], [5, 3], [2, 5], [3, 5], [4, 7], [5, 7]], eyes: [[3, 1], [4, 7]] },
    f4c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, lakes: [[3, 0], [3, 1], [3, 2], [3, 5], [3, 6], [3, 7], [4, 1], [4, 6]], eyes: [[3, 1], [4, 6]] },
    f5a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[3, 2], [4, 2], [3, 5], [4, 5]], eyes: [[3, 2], [4, 5]] },
    f5b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[2, 1], [3, 1], [4, 4], [5, 4], [2, 6], [3, 6]], eyes: [[3, 1], [4, 4]] },
    f5c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[3, 0], [3, 1], [4, 3], [4, 4], [3, 6], [3, 7]], eyes: [[4, 3], [3, 6]] },
    f6a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[3, 1], [4, 1], [3, 4], [4, 3], [3, 6], [4, 6]], eyes: [[3, 1], [3, 4], [4, 6]] },
    f6b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[2, 3], [3, 3], [4, 4], [5, 4], [3, 0], [4, 7]], eyes: [[3, 3], [4, 4], [3, 0]] },
    f6c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: 35, lakes: [[3, 2], [4, 2], [3, 5], [4, 5], [2, 0], [5, 7]], eyes: [[3, 2], [4, 5], [2, 0]] },
  };

  /* Rule changes a side can carry (from relics). All default off. */
  const MOD_DEFAULTS = {
    masks: 0,               // disguises available at deployment
    tiesWin: false,         // this side wins tied fights
    captainTies: false,     // this side's captains win tied fights
    warlordTies: false,     // this side's warlords win tied fights
    mirror: false,          // an Eye in the Wall cannot see this side's pieces
    assassinKillsCaptain: false,
    wardsMove: false,       // each mine may step once per fight
    wardsHold: false,       // mines also stop sappers
    tomeWarded: false,      // the banner kills an attacking assassin
    extraWithdraw: 0,       // seers withdraw this many more times a fight
    sapperWithdraw: false,  // sappers withdraw once a fight, as seers do
    anyWithdraw: 0,         // this many attacks a fight, by any piece, withdraw instead of losing
    // The expeditions' doctrines
    formation: false,       // a piece with a friend beside it wins tied fights (the Grand Army)
    forward: 0,             // times a fight two pieces move in one turn (the Grand Army)
    tunnel: false,          // pieces can step under one lake square to the open square beyond (the Dig)
    masksHold: false,       // a disguise survives moving in a way its false rank can't (the Burglars)
    sleight: 0,             // times a fight two unmoved hidden pieces trade identities unseen (the Burglars)
    pack: null,             // types that move two squares and win ties attacking beside one another (the Kennel)
    unreadable: false,      // the other side learns nothing from this side's movement (the Asylum)
    engineFive: false,      // this side's 5 can't be killed by a 1, but moves only on odd turns (the Works)
    extraGaze: 0,           // seers get extra gazes
    sapperGaze: false,      // sappers can gaze once
    lantern: 0,             // lantern uses per fight (reveal a 3x3 area)

    exposeOne: false,       // one random own piece starts revealed to the enemy
  };

  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function opponent(side) { return side === 'player' ? 'enemy' : 'player'; }
  function armySize(army) { return Object.values(army).reduce((a, b) => a + b, 0); }

  /* cfg: a preset id, or { cols, rows, deployRows, maxTurns, lakes, eyes, armies: {player, enemy}, mods, twists, seed }
   * twists (boss rules): { kind: 'shuffle'|'mend'|'vigil', every: n } and { kind: 'timer' } (time running out loses). */
  function createGame(cfg) {
    if (typeof cfg === 'string' || !cfg) {
      const p = PRESETS[cfg] || PRESETS.skirmish;
      cfg = Object.assign({}, p, { presetId: p.id, armies: { player: p.army, enemy: p.army } });
    }
    const lakeGrid = new Array(cfg.rows * cfg.cols).fill(0);
    for (const [r, c] of cfg.lakes || []) lakeGrid[r * cfg.cols + c] = 1;
    for (const [r, c] of cfg.eyes || []) lakeGrid[r * cfg.cols + c] = 1;
    const mods = { player: Object.assign({}, MOD_DEFAULTS, cfg.mods && cfg.mods.player),
                   enemy: Object.assign({}, MOD_DEFAULTS, cfg.mods && cfg.mods.enemy) };
    return {
      presetId: cfg.presetId || null,
      cols: cfg.cols, rows: cfg.rows, deployRows: cfg.deployRows, maxTurns: cfg.maxTurns || 40,
      lakeGrid,
      armies: { player: Object.assign({}, cfg.armies.player), enemy: Object.assign({}, cfg.armies.enemy) },
      mods,
      twists: cfg.twists || (cfg.twist ? [cfg.twist] : []),
      eyes: (cfg.eyes || []).map(([r, c]) => [r, c]),
      lanternLeft: { player: mods.player.lantern, enemy: mods.enemy.lantern },
      tide: cfg.tide || 0,         // on this turn the tide turns and both books are found out (deep floors)
      lastMoved: { player: null, enemy: null },
      facts: { player: {}, enemy: {} }, // facts[observer][pieceId] = types ruled out
      rngState: (cfg.seed >>> 0) || 1234567,
      pieces: [],
      phase: 'deploy',     // deploy | battle | over
      turn: 'player',
      turnCount: 1,        // full rounds; increments after the enemy moves
      enemyMoves: 0,
      winner: null,        // player | enemy | draw
      reason: null,        // banner | movers | stuck | turns
      lastMove: null,
      history: [],
    };
  }

  function nextRand(s) {
    s.rngState = (Math.imul(s.rngState, 1103515245) + 12345) >>> 0;
    return (s.rngState >>> 8) / 16777216;
  }

  const inBounds = (s, r, c) => r >= 0 && r < s.rows && c >= 0 && c < s.cols;
  const isLake = (s, r, c) => s.lakeGrid[r * s.cols + c] === 1;

  function zoneRows(s, side) {
    return side === 'enemy' ? [0, s.deployRows - 1] : [s.rows - s.deployRows, s.rows - 1];
  }
  function inZone(s, side, r, c) {
    const [a, b] = zoneRows(s, side);
    return inBounds(s, r, c) && r >= a && r <= b && !isLake(s, r, c);
  }
  function zoneSize(s, side) {
    let n = 0; const [a, b] = zoneRows(s, side);
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c)) n++;
    return n;
  }
  function backRow(s, side) { return side === 'enemy' ? 0 : s.rows - 1; }
  function frontRow(s, side) { return side === 'enemy' ? s.deployRows - 1 : s.rows - s.deployRows; }

  function pieceAt(s, r, c) {
    for (const p of s.pieces) if (p.alive && p.r === r && p.c === c) return p;
    return null;
  }
  function byId(s, id) { return s.pieces.find(p => p.id === id) || null; }
  const hasQuirk = (p, q) => !!(p.quirks && p.quirks.indexOf(q) >= 0);

  /* layout: [{type, r, c, unit?, quirks?}] in the side's zone, matching that side's army. */
  function placeArmy(s, side, layout) {
    const counts = {};
    const seen = new Set();
    for (const it of layout) {
      if (!inZone(s, side, it.r, it.c)) throw new Error('Square outside ' + side + ' zone: ' + it.r + ',' + it.c);
      counts[it.type] = (counts[it.type] || 0) + 1;
      const k = it.r + ',' + it.c;
      if (seen.has(k)) throw new Error('Two pieces on ' + k);
      seen.add(k);
    }
    for (const t of TYPES) {
      if ((counts[t] || 0) !== (s.armies[side][t] || 0)) throw new Error('Layout does not match army for ' + t);
    }
    s.pieces = s.pieces.filter(p => p.owner !== side);
    const prefix = side === 'player' ? 'p' : 'e';
    layout.forEach((it, i) => {
      s.pieces.push({
        id: prefix + i, owner: side, type: it.type, r: it.r, c: it.c,
        unit: it.unit || null, quirks: (it.quirks || []).slice(),
        alive: true,
        revealed: false,  // the opponent knows its true type
        mask: null,       // a false type the opponent believes it saw
        moved: false,     // has moved: the opponent knows it isn't static
        movedFar: false,  // moved more than one square: the opponent thinks it's a Runner
        lastFrom: null,
        gazes: 0, moveOnce: 0, kills: 0,
      });
    });
  }

  function swapInZone(s, side, a, b) {
    if (s.phase !== 'deploy') return false;
    if (!inZone(s, side, a.r, a.c) || !inZone(s, side, b.r, b.c)) return false;
    const pa = pieceAt(s, a.r, a.c), pb = pieceAt(s, b.r, b.c);
    if (pa) { pa.r = b.r; pa.c = b.c; }
    if (pb) { pb.r = a.r; pb.c = a.c; }
    return true;
  }

  /* Disguises: a masked piece looks to the opponent like it has been seen as `type`. */
  function masksUsed(s, side) { return s.pieces.filter(p => p.owner === side && p.mask).length; }
  function canMask(s, p, type) {
    if (s.phase !== 'deploy' || !p) return false;
    if (type === null) return true;
    if (type === p.type || !(s.armies[p.owner][type] > 0)) return false;
    // No more faces of a rank than the army holds: two false Veterans in an army of one would give each other away.
    if (maskRoom(s, p, type) <= 0) return false;
    return p.mask ? true : masksUsed(s, p.owner) < s.mods[p.owner].masks;
  }
  /* How many more pieces could show as `type` without the count giving the disguise away. */
  function maskRoom(s, p, type) {
    const shown = s.pieces.filter(q => q !== p && q.owner === p.owner && ((q.revealed && q.type === type) || q.mask === type)).length;
    return (s.armies[p.owner][type] || 0) - shown;
  }
  function setMask(s, pieceId, type) {
    const p = byId(s, pieceId);
    if (!canMask(s, p, type)) return false;
    p.mask = type || null;
    return true;
  }

  /* Begin the fight. Applies fight-start relic effects; returns a list of notes. */
  function startBattle(s) {
    // Two-faced: a piece that starts every fight disguised, free of the side's disguise count, as a rank its army
    // could still show (the same limit as any disguise).
    for (const p of s.pieces) {
      if (!p.alive || p.mask || !hasQuirk(p, 'twofaced')) continue;
      const faces = TYPES.filter(t => t !== p.type && t !== 'banner' && (s.armies[p.owner][t] || 0) > 0 && maskRoom(s, p, t) > 0);
      if (faces.length) p.mask = faces[Math.floor(nextRand(s) * faces.length)];
    }
    s.phase = 'battle';
    s.turn = 'player';
    const notes = [];
    for (const p of s.pieces) {
      const m = s.mods[p.owner];
      p.gazes = 0;
      // A seer (the Medium, the Listener) can draw back from one attack that goes wrong each fight.
      p.withdraws = (INFO[p.type].withdraw ? INFO[p.type].withdraw + (m.extraWithdraw || 0) : 0) + (p.type === 'sapper' && m.sapperWithdraw ? 1 : 0) + (hasQuirk(p, 'wary') ? 1 : 0);
      p.moveOnce = p.type === 'mine' && (m.wardsMove || hasQuirk(p, 'creeping')) ? 1 : 0;
      if (hasQuirk(p, 'marked')) { p.revealed = true; p.mask = null; notes.push({ kind: 'marked', id: p.id }); }
    }
    for (const side of ['player', 'enemy']) {
      const m = s.mods[side], opp = opponent(side);
      if (m.exposeOne) {
        const mine = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask);
        if (mine.length) {
          const q = mine[Math.floor(nextRand(s) * mine.length)];
          reveal(s, q);
          notes.push({ kind: 'exposed', side, id: q.id });
        }
      }
    }
    checkMaskContradictions(s, notes);
    return notes;
  }

  function reveal(s, p) {
    p.revealed = true;
    p.mask = null;
  }

  /* Ward-sense quirk: learn whether adjacent hidden enemies are Mines. */
  function senseAround(s, p) {
    const found = [];
    for (const [dr, dc] of DIRS) {
      const q = inBounds(s, p.r + dr, p.c + dc) && pieceAt(s, p.r + dr, p.c + dc);
      if (!q || q.owner === p.owner || q.revealed) continue;
      if (q.type === 'mine') { reveal(s, q); found.push(q.id); }
      else {
        const f = s.facts[p.owner][q.id] = s.facts[p.owner][q.id] || [];
        if (f.indexOf('mine') < 0) f.push('mine');
      }
    }
    return found;
  }

  /* If the opponent has now seen more of a type than the army holds, disguises of that type are exposed. */
  function checkMaskContradictions(s, notes) {
    for (const side of ['player', 'enemy']) {
      for (const t of TYPES) {
        const shown = s.pieces.filter(p => p.owner === side && ((p.revealed && p.type === t) || (p.alive && p.mask === t))).length;
        if (shown > (s.armies[side][t] || 0)) {
          for (const p of s.pieces) if (p.owner === side && p.mask === t) {
            p.mask = null;
            if (notes) notes.push({ kind: 'maskBroken', id: p.id, why: 'count' });
          }
        }
      }
    }
  }

  /* Legal moves for one piece. Needs only own types and board positions,
   * so it also works on a view where opponent types are hidden. */
  function movesFor(s, p) {
    const out = [];
    if (!p.alive || !p.type || !INFO[p.type]) return out;
    const canStep = INFO[p.type].mover || (p.type === 'mine' && p.moveOnce > 0);
    if (!canStep) return out;
    const m = s.mods[p.owner] || MOD_DEFAULTS;
    if (s.forwardFirst === p.id && s.turn === p.owner) return out;   // Forward!: the second move is another piece's
    // The Walking Engine rests on even turns, unless nothing else of its side could move (other engines rest too,
    // so two engines never ask each other).
    if (p.type === 'warlord' && m.engineFive && s.phase === 'battle' && s.turnCount % 2 === 0 &&
        s.pieces.some(q => q !== p && q.owner === p.owner && q.alive && q.type !== 'warlord' && INFO[q.type] && (INFO[q.type].mover || q.moveOnce > 0) && movesFor(s, q).length)) return out;
    const packed = m.pack && m.pack.indexOf(p.type) >= 0;
    const far = INFO[p.type].far || hasQuirk(p, 'fleet');   // Fleet: runs like a 2
    const reach = far ? 99 : hasQuirk(p, 'quick') || packed ? 2 : 1;
    const attacks = INFO[p.type].mover;
    // Tunnels: under one square of shelving, water or rock (never an Eye) to the open square beyond.
    if (m.tunnel && INFO[p.type].mover) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        if (!inBounds(s, r1, c1) || !isLake(s, r1, c1) || (s.eyes || []).some(([er, ec]) => er === r1 && ec === c1)) continue;
        if (!inBounds(s, r2, c2) || isLake(s, r2, c2)) continue;
        const q = pieceAt(s, r2, c2);
        if (!q) out.push({ pieceId: p.id, r: r2, c: c2, attack: null, tunnel: true });
        else if (q.owner !== p.owner) out.push({ pieceId: p.id, r: r2, c: c2, attack: q.id, tunnel: true });
      }
    }
    for (const [dr, dc] of DIRS) {
      let r = p.r + dr, c = p.c + dc, n = 0;
      while (inBounds(s, r, c) && !isLake(s, r, c) && n < reach) {
        const q = pieceAt(s, r, c);
        if (q) {
          if (q.owner !== p.owner && attacks) out.push({ pieceId: p.id, r, c, attack: q.id, step2: n > 0 && !far ? true : undefined });
          break;
        }
        out.push({ pieceId: p.id, r, c, attack: null, step2: n > 0 && !far ? true : undefined });
        r += dr; c += dc; n++;
      }
    }
    if (p.gazes > 0) {
      for (const [dr, dc] of DIRS) {
        const r = p.r + dr, c = p.c + dc;
        const q = inBounds(s, r, c) && pieceAt(s, r, c);
        if (q && q.owner !== p.owner && !q.revealed) out.push({ pieceId: p.id, r, c, gaze: q.id });
      }
    }
    return out;
  }

  function legalMoves(s, side) {
    const out = [];
    for (const p of s.pieces) if (p.owner === side && p.alive) out.push(...movesFor(s, p));
    return out;
  }

  /* Base combat by type: 'capture' | 'attacker' | 'defender' | 'both'. */
  function combat(att, def) {
    if (def === 'banner') return 'capture';
    if (def === 'mine') return att === 'sapper' ? 'attacker' : 'defender';
    if (att === 'assassin' && def === 'warlord') return 'attacker';
    const a = INFO[att].rank, d = INFO[def].rank;
    return a > d ? 'attacker' : a < d ? 'defender' : 'both';
  }

  /* Combat with relic and quirk rules. o = { attMods, defMods, attQuirks, defQuirks } */
  function outcome(att, def, o) {
    o = o || {};
    const am = o.attMods || MOD_DEFAULTS, dm = o.defMods || MOD_DEFAULTS;
    const aq = o.attQuirks || [], dq = o.defQuirks || [];
    let r = combat(att, def);
    if (def === 'banner' && att === 'assassin' && dm.tomeWarded) r = 'defender';
    if (def === 'mine' && att === 'sapper' && dm.wardsHold) r = 'defender';
    if (def === 'mine' && aq.indexOf('sense') >= 0) r = 'attacker';   // Forgery-sense: knows a Counterfeit, as an Antiquarian does
    if (att === 'assassin' && def === 'captain' && am.assassinKillsCaptain) r = 'attacker';
    if (att === 'assassin' && def === 'warlord' && dm.engineFive) r = 'defender';   // a machine has no eye to put out
    // Giant-killer: strikes the 7 down as a 1 does.
    if (def === 'warlord' && aq.indexOf('slayer') >= 0 && !dm.engineFive) r = 'attacker';
    // Ironclad: only a higher rank destroys it (or an equal one, in a tie), never an exception.
    if (dq.indexOf('iron') >= 0 && def !== 'banner' && def !== 'mine' && r === 'attacker' && INFO[att].rank < INFO[def].rank) r = 'defender';
    if (r === 'both') {
      const aWins = am.tiesWin || (att === 'captain' && am.captainTies) || (att === 'warlord' && am.warlordTies) || aq.indexOf('steady') >= 0;
      const dWins = dm.tiesWin || (def === 'captain' && dm.captainTies) || (def === 'warlord' && dm.warlordTies) || dq.indexOf('steady') >= 0;
      if (aWins && !dWins) r = 'attacker';
      else if (dWins && !aWins) r = 'defender';
    }
    // The martyr (and a piece with a Grudge) takes its killer with it; a Walking Engine (engineFive) has nothing
    // to drown, and an Ironclad piece is never taken down by an exception.
    const grudge = (t, q) => INFO[t].martyr || q.indexOf('grudge') >= 0;
    if (r === 'defender' && grudge(att, aq) && !(def === 'warlord' && dm.engineFive) && dq.indexOf('iron') < 0) r = 'both';
    if (r === 'attacker' && grudge(def, dq) && !(att === 'warlord' && am.engineFive) && aq.indexOf('iron') < 0) r = 'both';
    // Barbed trap: the 3 that clears it falls with it.
    if (def === 'mine' && r === 'attacker' && dq.indexOf('barbed') >= 0) r = 'both';
    return r;
  }

  function resolve(s, p, q) {
    return outcome(p.type, q.type, { attMods: s.mods[p.owner], defMods: s.mods[q.owner], attQuirks: fightQuirks(s, p, q, true), defQuirks: fightQuirks(s, q, p, false) });
  }
  /* A piece's quirks for one fight: the doctrines that win ties count as Steady. */
  function fightQuirks(s, p, foe, attacking) {
    const m = s.mods[p.owner], out = p.quirks.slice();
    const friendNear = pred => DIRS.some(([dr, dc]) => { const f = inBounds(s, p.r + dr, p.c + dc) && pieceAt(s, p.r + dr, p.c + dc); return f && f !== foe && f.owner === p.owner && f.alive && pred(f); });
    if (m.formation && friendNear(() => true)) out.push('steady');
    if (friendNear(f => f.quirks && f.quirks.indexOf('rally') >= 0)) out.push('steady');   // Rallying: pieces beside it win ties
    if (attacking !== false && m.pack && m.pack.indexOf(p.type) >= 0 && friendNear(f => m.pack.indexOf(f.type) >= 0)) out.push('steady');
    return out;
  }

  function moverCount(s, side) {
    let n = 0;
    for (const p of s.pieces) if (p.owner === side && p.alive && INFO[p.type].mover) n++;
    return n;
  }

  function finish(s, winner, reason) {
    s.winner = winner; s.reason = reason; s.phase = 'over';
  }

  /* Lantern: reveal the opponent's pieces in the 3x3 around (r, c). Free action. */
  function useLantern(s, side, r, c) {
    if (s.phase !== 'battle' || s.turn !== side || !(s.lanternLeft[side] > 0)) return null;   // kept for old saves; no relic grants it now
    s.lanternLeft[side]--;
    const ids = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const q = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
      if (q && q.owner !== side && !q.revealed) { reveal(s, q); ids.push(q.id); }
    }
    const notes = [];
    checkMaskContradictions(s, notes);
    return { ids, notes };
  }

  /* Apply a move. Mutates state; returns an event describing what happened. */
  function applyMove(s, move) {
    if (s.phase !== 'battle') throw new Error('Not in battle');
    const p = byId(s, move.pieceId);
    if (!p || !p.alive || p.owner !== s.turn) throw new Error('Not your piece to move');
    const legal = movesFor(s, p).find(m => m.r === move.r && m.c === move.c && !!m.gaze === !!move.gaze);
    if (!legal) throw new Error('Illegal move');
    if (s.forwardFirst && s.forwardFirst === p.id) throw new Error('Forward! moves two different pieces');

    const from = [p.r, p.c], to = [move.r, move.c];
    const ev = {
      side: p.owner, pieceId: p.id, type: p.type, from, to, far: false,
      wasRevealed: p.revealed, wasMask: p.mask, firstMove: !p.moved, attack: null, gaze: null,
      reveals: [], notes: [], turnCount: s.turnCount, shuffled: false,
    };

    if (legal.gaze) {
      // A study is free: it does not use the turn.
      const q = byId(s, legal.gaze);
      p.gazes--;
      ev.gaze = { targetId: q.id, type: q.type, wasMask: q.mask };
      ev.free = true;
      reveal(s, q);
      ev.reveals.push(q.id);
    } else {
      // A pack dog's two squares are its doctrine, open to the other side: they don't mark it as a runner.
      // Where a side's pack walks two squares, any two-square step of that side reads the same way, runners'
      // included, or a runner going exactly two would give itself away against the dogs.
      const pk = s.mods[p.owner].pack, span = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
      const packStep = !legal.tunnel && ((legal.step2 && pk && pk.indexOf(p.type) >= 0) || (span === 2 && pk && pk.some(t => !INFO[t].far)));
      const dist = legal.tunnel || packStep ? 1 : span;
      ev.far = dist > 1; ev.tunnel = !!legal.tunnel; ev.packStep = !!packStep;
      p.moved = true;
      if (dist > 1) p.movedFar = true;
      if (p.type === 'mine') p.moveOnce = 0;
      // A disguise can't survive doing something its false rank can't do.
      const maskPack = s.mods[p.owner].pack && p.mask && s.mods[p.owner].pack.indexOf(p.mask) >= 0;
      if (p.mask && !s.mods[p.owner].masksHold && (!INFO[p.mask].mover || (dist > 1 && !INFO[p.mask].far) || (packStep && !maskPack))) {
        ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'move' });
        p.mask = null;
      }
      const q = pieceAt(s, to[0], to[1]);
      if (!q) {
        p.lastFrom = from; p.r = to[0]; p.c = to[1];
      } else {
        let result = resolve(s, p, q);
        ev.attack = { defenderId: q.id, defType: q.type, defWasRevealed: q.revealed, defMask: q.mask, result };
        if (p.mask) ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'fight' });
        if (q.mask) ev.notes.push({ kind: 'maskBroken', id: q.id, why: 'fight' });
        reveal(s, p); reveal(s, q);
        // An attack that goes wrong: a piece that can withdraw draws back, and both stand revealed.
        if (result === 'defender' || result === 'both') {
          const pool = s.withdrawLeft || (s.withdrawLeft = { player: s.mods.player.anyWithdraw || 0, enemy: s.mods.enemy.anyWithdraw || 0 });
          if (p.withdraws > 0) { p.withdraws--; result = 'withdrew'; }
          else if (pool[p.owner] > 0) { pool[p.owner]--; result = 'withdrew'; ev.attack.byLantern = true; }
          if (result === 'withdrew') { ev.attack.result = 'withdrew'; ev.attack.would = resolve(s, p, q); p.moved = true; }
        }
        if (result === 'withdrew') { /* both stay where they stood */ }
        else if (result === 'capture' || result === 'attacker') {
          q.alive = false; q.killedBy = p.type; p.kills++; p.lastFrom = from; p.r = to[0]; p.c = to[1];
          // Shade: after it destroys a piece it slips back into the dark. The other side forgets what it saw.
          if (hasQuirk(p, 'shade') && result !== 'capture') { p.revealed = false; p.mask = null; if (s.facts[opponent(p.owner)]) delete s.facts[opponent(p.owner)][p.id]; ev.shaded = p.id; }
        } else if (result === 'defender') {
          p.alive = false; p.killedBy = q.type; q.kills++;
        } else {
          p.alive = false; q.alive = false; p.killedBy = q.type; q.killedBy = p.type;
        }
      }
      if (s.lastMoved) s.lastMoved[p.owner] = p.id;
    }

    ev.eyeSeen = eyesLook(s);
    checkMaskContradictions(s, ev.notes);
    s.lastMove = ev;
    s.history.push({ side: ev.side, pieceId: ev.pieceId, from, to, attack: ev.attack, gaze: ev.gaze });
    if (!ev.free && s.forwardArmed && s.forwardArmed[ev.side]) {
      // Forward!: the first of two moves keeps the turn, if another piece can make the second.
      s.forwardArmed[ev.side] = false; s.forwardFirst = p.id;
      const me = ev.side, them = opponent(me);
      const over = (ev.attack && ev.attack.result === 'capture') || moverCount(s, me) === 0 || moverCount(s, them) === 0;
      if (!over && hasRealMove(s, me)) { ev.free = true; ev.forward = true; }
      else s.forwardFirst = null;   // nothing else could move, or the fight is decided: the turn ends as usual
    } else if (!ev.free) s.forwardFirst = null;
    if (ev.free) {
      if (!hasRealMove(s, ev.side)) finish(s, opponent(ev.side), 'stuck');
      return ev;
    }
    checkEnd(s, ev);
    return ev;
  }

  /* Forward! (the Grand Army): arm it, and the next two moves this turn are both yours, by different pieces. */
  function canForward(s, side) {
    return s.phase === 'battle' && s.turn === side && !s.forwardFirst && !(s.forwardArmed && s.forwardArmed[side]) &&
      (s.forwardLeft ? s.forwardLeft[side] : s.mods[side].forward) > 0 && s.pieces.filter(p => p.owner === side && p.alive && movesFor(s, p).length).length >= 2;
  }
  function useForward(s, side) {
    if (!canForward(s, side)) return false;
    s.forwardLeft = s.forwardLeft || { player: s.mods.player.forward || 0, enemy: s.mods.enemy.forward || 0 };
    s.forwardLeft[side]--;
    s.forwardArmed = Object.assign({}, s.forwardArmed, { [side]: true });
    return true;
  }
  /* Sleight (the Burglars): two of your pieces that haven't moved trade identities, unseen. */
  function sleightPieces(s, side) {
    return s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.moved && p.type !== 'banner');
  }
  function canSleight(s, side) {
    return s.phase === 'battle' && s.turn === side && (s.sleightLeft ? s.sleightLeft[side] : s.mods[side].sleight) > 0 && sleightPieces(s, side).length >= 2;
  }
  function sleight(s, side, aId, bId) {
    if (!canSleight(s, side) || aId === bId) return false;
    const ok = sleightPieces(s, side), a = ok.find(p => p.id === aId), b = ok.find(p => p.id === bId);
    if (!a || !b) return false;
    // Identities trade; disguises stay where the horrors saw them, so nothing in their view changes.
    for (const k of ['type', 'unit', 'quirks', 'kills', 'withdraws', 'moveOnce', 'gazes']) { const t = a[k]; a[k] = b[k]; b[k] = t; }
    s.sleightLeft = s.sleightLeft || { player: s.mods.player.sleight || 0, enemy: s.mods.enemy.sleight || 0 };
    s.sleightLeft[side]--;
    return true;
  }
  /* The Order: a fallen piece of `side`'s rises, face down, on an empty square of its back rows. */
  function raiseOne(s, side, pieceId) {
    const p = byId(s, pieceId);
    if (!p || p.owner !== side || p.alive || p.type === 'banner') return null;
    const [a, b] = zoneRows(s, side), free = [];
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c) && !pieceAt(s, r, c)) free.push({ r, c });
    if (!free.length) return null;
    const back = free.filter(f => f.r === backRow(s, side));
    const pool = back.length ? back : free;
    const sq = pool[Math.floor(nextRand(s) * pool.length)];
    Object.assign(p, { alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, r: sq.r, c: sq.c, killedBy: null });
    delete s.facts[opponent(side)][p.id];
    return p.id;
  }
  function hasRealMove(s, side) { return legalMoves(s, side).some(m => !m.gaze); }


  function checkEnd(s, ev) {
    const me = ev.side, them = opponent(me);
    if (ev.attack && ev.attack.result === 'capture') return finish(s, me, 'banner');

    const mine = moverCount(s, me), theirs = moverCount(s, them);
    if (mine === 0 && theirs === 0) return finish(s, 'draw', 'movers');
    if (theirs === 0) return finish(s, me, 'movers');
    if (mine === 0) return finish(s, them, 'movers');

    if (me === 'enemy') {
      s.enemyMoves++;
      for (const t of s.twists) {
        if (!t.every || s.enemyMoves % t.every !== 0) continue;
        if (t.kind === 'shuffle') ev.shuffled = shuffleHidden(s, 'enemy');
        if (t.kind === 'mend') ev.mended = mendOne(s, 'enemy');
        if (t.kind === 'vigil') ev.called = callOne(s, 'player');
        if (t.kind === 'lamp') ev.lamped = lampSweep(s, 'player');
        if (t.kind === 'follow') ev.followed = followOne(s, 'player');
      }
      if (ev.called || ev.mended || ev.followed || (ev.lamped && ev.lamped.length)) checkMaskContradictions(s, ev.notes);
    }
    s.turn = them;
    if (me === 'enemy') s.turnCount++;
    // The tide turns on the deep floors: both books are found out, and the fight goes to them.
    if (me === 'enemy' && s.tide && s.turnCount === s.tide && !s.tideTurned) {
      s.tideTurned = true;
      ev.tide = [];
      for (const p of s.pieces) if (p.type === 'banner' && p.alive && !p.revealed) { reveal(s, p); ev.tide.push(p.id); }
      checkMaskContradictions(s, ev.notes);
    }
    if (s.turnCount > s.maxTurns && s.twists.some(t => t.kind === 'timer')) {
      s.turnCount = s.maxTurns;
      return finish(s, 'enemy', 'climb');
    }
    if (s.turnCount > s.maxTurns) {
      // Time limit: more surviving movers wins, then higher total rank.
      const score = side => s.pieces.filter(p => p.owner === side && p.alive && INFO[p.type].mover)
        .reduce((a, p) => a + 100 + INFO[p.type].rank, 0);
      const a = score('player'), b = score('enemy');
      s.turnCount = s.maxTurns;
      return finish(s, a > b ? 'player' : b > a ? 'enemy' : 'draw', 'turns');
    }
    if (!hasRealMove(s, them)) return finish(s, me, 'stuck');
  }

  /* The Eye in the Wall: a piece of the other side standing next to an open Eye is seen for what it is.
   * The Eyes belong to the horrors, so they watch the player's pieces. Returns the ids newly seen. */
  function eyesLook(s) {
    const seen = [];
    if (!s.eyes || !s.eyes.length || s.mods.player.mirror) return seen;
    for (const [r, c] of s.eyes) {
      for (const [dr, dc] of DIRS) {
        const p = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
        if (p && p.owner === 'player' && !p.revealed) { reveal(s, p); seen.push(p.id); }
      }
    }
    return seen;
  }

  /* Boss twist (the Restorer): one fallen piece is mended and set back, face down, in its own rows. */
  function mendOne(s, side) {
    const fallen = s.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner');
    if (!fallen.length) return null;
    const free = [];
    const [a, b] = zoneRows(s, side);
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c) && !pieceAt(s, r, c)) free.push({ r, c });
    if (!free.length) return null;
    const back = free.filter(f => f.r === backRow(s, side));
    const sq = (back.length ? back : free)[Math.floor(nextRand(s) * (back.length ? back : free).length)];
    const p = fallen[Math.floor(nextRand(s) * fallen.length)];
    Object.assign(p, { alive: true, revealed: false, mask: null, moved: false, movedFar: false, lastFrom: null, r: sq.r, c: sq.c, killedBy: null });
    delete s.facts[opponent(side)][p.id];
    return p.id;
  }

  /* Boss twist (the Vigil): the hymn finds one of the other side's hidden pieces. */
  function callOne(s, side) {
    const hidden = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed);
    if (!hidden.length) return null;
    const p = hidden[Math.floor(nextRand(s) * hidden.length)];
    reveal(s, p);
    return p.id;
  }

  /* Boss twist (the Watchman): its lamp goes round the 3x3 of `side`'s that hides the most, and sees it all. */
  function lampSweep(s, side) {
    let best = null, most = 0;
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const q = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
        if (q && q.owner === side && !q.revealed) n++;
      }
      if (n > most || (n === most && n > 0 && nextRand(s) < 0.3)) { most = n; best = { r, c }; }
    }
    if (!best) return [];
    const ids = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const q = inBounds(s, best.r + dr, best.c + dc) && pieceAt(s, best.r + dr, best.c + dc);
      if (q && q.owner === side && !q.revealed) { reveal(s, q); ids.push(q.id); }
    }
    return ids;
  }
  /* Boss twist (the Follower): it learns the piece of `side`'s that moved last. */
  function followOne(s, side) {
    const p = s.lastMoved && s.lastMoved[side] && byId(s, s.lastMoved[side]);
    if (!p || !p.alive || p.revealed) return null;
    reveal(s, p);
    return p.id;
  }

  /* Boss twist: hidden pieces trade identities; everything learned about them is void. */
  function shuffleHidden(s, side) {
    const hidden = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed);
    if (hidden.length < 2) return false;
    const types = hidden.map(p => ({ type: p.type, withdraws: p.withdraws || 0 }));
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand(s) * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    hidden.forEach((p, i) => {
      p.type = types[i].type; p.withdraws = types[i].withdraws; p.moved = false; p.movedFar = false; p.lastFrom = null; p.gazes = 0;
      delete s.facts[opponent(side)][p.id];
    });
    return true;
  }

  /* What one side is allowed to know. Opponent types are removed unless revealed;
   * a disguised opponent piece shows its false type as if revealed.
   * The AI only ever receives a view, never the state. */
  function viewFor(s, side) {
    return {
      side,
      cols: s.cols, rows: s.rows, deployRows: s.deployRows, maxTurns: s.maxTurns,
      lakeGrid: s.lakeGrid, armies: s.armies, mods: s.mods, twists: s.twists, eyes: s.eyes,
      phase: s.phase, turn: s.turn, turnCount: s.turnCount,
      withdrawLeft: s.withdrawLeft ? { player: s.withdrawLeft.player, enemy: s.withdrawLeft.enemy } : null,
      facts: s.facts[side],
      pieces: s.pieces.map(p => {
        const q = Object.assign({}, p, { lastFrom: p.lastFrom && p.lastFrom.slice(), quirks: p.quirks.slice() });
        if (p.owner !== side) {
          q.quirks = [];
          if (s.mods[p.owner].unreadable && !p.revealed) { q.moved = false; q.movedFar = false; q.lastFrom = null; }
          if (!p.revealed) {
            if (p.mask && p.alive) { q.type = p.mask; q.revealed = true; }
            else q.type = null;
          }
          delete q.mask; delete q.unit; delete q.gazes; delete q.moveOnce; delete q.kills; delete q.withdraws;
        }
        return q;
      }),
    };
  }

  /* Seeded RNG (mulberry32) so tests and simulations are reproducible. */
  function makeRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function squareName(s, r, c) {
    return 'abcdefghij'[c] + (s.rows - r);
  }

  return {
    TYPES, INFO, TOP_RANK, PRESETS, BOARDS, MOD_DEFAULTS, DIRS,
    opponent, armySize, createGame, inBounds, isLake, zoneRows, inZone, zoneSize, backRow, frontRow,
    pieceAt, byId, hasQuirk, placeArmy, swapInZone, checkMaskContradictions, masksUsed, canMask, maskRoom, setMask, startBattle, canForward, useForward, sleightPieces, canSleight, sleight, raiseOne, fightQuirks,
    movesFor, legalMoves, combat, outcome, resolve, moverCount, useLantern, applyMove, viewFor, reveal, eyesLook, callOne, mendOne, lampSweep, followOne,
    makeRng, squareName, nextRand, shuffleHidden,
  };
});
