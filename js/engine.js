/* Face Down: rules engine.
 * Pure game logic: board, pieces, legal moves, combat, win checks.
 * State is plain JSON so it can be saved, cloned and snapshotted.
 * Works in the browser (window.FD.Engine) and in Node (module.exports).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Engine: api });
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Display order: strongest first, statics last.
  const TYPES = ['warlord', 'captain', 'sapper', 'runner', 'assassin', 'mine', 'banner'];

  const INFO = {
    warlord:  { rank: 5, name: 'Warlord',  glyph: '5', mover: true,
                blurb: 'Beats every rank, but dies if an Assassin strikes it first.' },
    captain:  { rank: 4, name: 'Captain',  glyph: '4', mover: true,
                blurb: 'Solid fighter. Beats everything below it.' },
    sapper:   { rank: 3, name: 'Sapper',   glyph: '3', mover: true,
                blurb: 'The only piece that can clear a Mine.' },
    runner:   { rank: 2, name: 'Runner',   glyph: '2', mover: true, far: true,
                blurb: 'Moves any distance in a straight line, and can attack at the end of the run.' },
    assassin: { rank: 1, name: 'Assassin', glyph: '1', mover: true,
                blurb: 'Weakest piece, but kills the Warlord if it attacks first.' },
    mine:     { rank: 0, name: 'Mine',     glyph: 'M', mover: false,
                blurb: 'Never moves. Destroys any attacker except a Sapper.' },
    banner:   { rank: 0, name: 'Banner',   glyph: 'F', mover: false,
                blurb: 'Never moves. Capture it to win the fight.' },
  };

  // Lakes split the middle of the board into three lanes.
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

  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function opponent(side) { return side === 'player' ? 'enemy' : 'player'; }

  function armySize(army) {
    return Object.values(army).reduce((a, b) => a + b, 0);
  }

  function createGame(presetId) {
    const p = PRESETS[presetId] || PRESETS.skirmish;
    const lakeGrid = new Array(p.rows * p.cols).fill(0);
    for (const [r, c] of p.lakes) lakeGrid[r * p.cols + c] = 1;
    return {
      presetId: p.id,
      cols: p.cols, rows: p.rows, deployRows: p.deployRows, maxTurns: p.maxTurns,
      lakeGrid,
      army: Object.assign({}, p.army),
      pieces: [],
      phase: 'deploy',     // deploy | battle | over
      turn: 'player',
      turnCount: 1,        // full rounds; increments after the enemy moves
      winner: null,        // player | enemy | draw
      reason: null,        // banner | movers | stuck | turns
      lastMove: null,
      history: [],
    };
  }

  const inBounds = (s, r, c) => r >= 0 && r < s.rows && c >= 0 && c < s.cols;
  const isLake = (s, r, c) => s.lakeGrid[r * s.cols + c] === 1;

  // Deployment rows: enemy at the top, player at the bottom.
  function zoneRows(s, side) {
    return side === 'enemy' ? [0, s.deployRows - 1] : [s.rows - s.deployRows, s.rows - 1];
  }
  function inZone(s, side, r, c) {
    const [a, b] = zoneRows(s, side);
    return inBounds(s, r, c) && r >= a && r <= b && !isLake(s, r, c);
  }
  function backRow(s, side) { return side === 'enemy' ? 0 : s.rows - 1; }
  function frontRow(s, side) { return side === 'enemy' ? s.deployRows - 1 : s.rows - s.deployRows; }

  function pieceAt(s, r, c) {
    for (const p of s.pieces) if (p.alive && p.r === r && p.c === c) return p;
    return null;
  }
  function byId(s, id) { return s.pieces.find(p => p.id === id) || null; }

  /* layout: [{type, r, c}] in the side's deployment zone, matching the army counts. */
  function placeArmy(s, side, layout) {
    const counts = {};
    for (const it of layout) {
      if (!inZone(s, side, it.r, it.c)) throw new Error('Square outside ' + side + ' zone: ' + it.r + ',' + it.c);
      counts[it.type] = (counts[it.type] || 0) + 1;
    }
    for (const t of TYPES) {
      if ((counts[t] || 0) !== (s.army[t] || 0)) throw new Error('Layout does not match army for ' + t);
    }
    const seen = new Set();
    for (const it of layout) {
      const k = it.r + ',' + it.c;
      if (seen.has(k)) throw new Error('Two pieces on ' + k);
      seen.add(k);
    }
    s.pieces = s.pieces.filter(p => p.owner !== side);
    const prefix = side === 'player' ? 'p' : 'e';
    layout.forEach((it, i) => {
      s.pieces.push({
        id: prefix + i, owner: side, type: it.type, r: it.r, c: it.c,
        alive: true,
        revealed: false,  // true once the opponent has seen it (any combat reveals both pieces)
        moved: false,     // has moved at least once: the opponent knows it can't be a Mine or Banner
        movedFar: false,  // moved more than one square at once: the opponent knows it is a Runner
        lastFrom: null,
      });
    });
  }

  function swapInZone(s, side, a, b) {
    // a, b: {r, c}. Moves or swaps pieces during deployment.
    if (s.phase !== 'deploy') return false;
    if (!inZone(s, side, a.r, a.c) || !inZone(s, side, b.r, b.c)) return false;
    const pa = pieceAt(s, a.r, a.c), pb = pieceAt(s, b.r, b.c);
    if (pa) { pa.r = b.r; pa.c = b.c; }
    if (pb) { pb.r = a.r; pb.c = a.c; }
    return true;
  }

  function startBattle(s) {
    s.phase = 'battle';
    s.turn = 'player';
  }

  /* Legal moves for one piece. Needs only own types and board positions,
   * so it works on a view where opponent types are hidden. */
  function movesFor(s, p) {
    const out = [];
    if (!p.alive || !INFO[p.type] || !INFO[p.type].mover) return out;
    const far = !!INFO[p.type].far;
    for (const [dr, dc] of DIRS) {
      let r = p.r + dr, c = p.c + dc;
      while (inBounds(s, r, c) && !isLake(s, r, c)) {
        const q = pieceAt(s, r, c);
        if (q) {
          if (q.owner !== p.owner) out.push({ pieceId: p.id, r, c, attack: q.id });
          break;
        }
        out.push({ pieceId: p.id, r, c, attack: null });
        if (!far) break;
        r += dr; c += dc;
      }
    }
    return out;
  }

  function legalMoves(s, side) {
    const out = [];
    for (const p of s.pieces) if (p.owner === side && p.alive) out.push(...movesFor(s, p));
    return out;
  }

  /* Combat outcome by type: 'capture' | 'attacker' | 'defender' | 'both'. */
  function combat(att, def) {
    if (def === 'banner') return 'capture';
    if (def === 'mine') return att === 'sapper' ? 'attacker' : 'defender';
    if (att === 'assassin' && def === 'warlord') return 'attacker';
    const a = INFO[att].rank, d = INFO[def].rank;
    return a > d ? 'attacker' : a < d ? 'defender' : 'both';
  }

  function moverCount(s, side) {
    let n = 0;
    for (const p of s.pieces) if (p.owner === side && p.alive && INFO[p.type].mover) n++;
    return n;
  }

  function finish(s, winner, reason) {
    s.winner = winner; s.reason = reason; s.phase = 'over';
  }

  /* Apply a move. Mutates state; returns an event describing what happened. */
  function applyMove(s, move) {
    if (s.phase !== 'battle') throw new Error('Not in battle');
    const p = byId(s, move.pieceId);
    if (!p || !p.alive || p.owner !== s.turn) throw new Error('Not your piece to move');
    const legal = movesFor(s, p).find(m => m.r === move.r && m.c === move.c);
    if (!legal) throw new Error('Illegal move');

    const from = [p.r, p.c], to = [move.r, move.c];
    const dist = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
    const ev = {
      side: p.owner, pieceId: p.id, type: p.type, from, to, far: dist > 1,
      wasRevealed: p.revealed, firstMove: !p.moved, attack: null, turnCount: s.turnCount,
    };
    p.moved = true;
    if (dist > 1) p.movedFar = true;

    const q = pieceAt(s, to[0], to[1]);
    if (!q) {
      p.lastFrom = from; p.r = to[0]; p.c = to[1];
    } else {
      const result = combat(p.type, q.type);
      ev.attack = { defenderId: q.id, defType: q.type, defWasRevealed: q.revealed, result };
      p.revealed = true; q.revealed = true;
      if (result === 'capture' || result === 'attacker') {
        q.alive = false; p.lastFrom = from; p.r = to[0]; p.c = to[1];
      } else if (result === 'defender') {
        p.alive = false;
      } else {
        p.alive = false; q.alive = false;
      }
    }

    s.lastMove = ev;
    s.history.push({ side: ev.side, pieceId: ev.pieceId, from, to, attack: ev.attack });
    checkEnd(s, ev);
    return ev;
  }

  function checkEnd(s, ev) {
    const me = ev.side, them = opponent(me);
    if (ev.attack && ev.attack.result === 'capture') return finish(s, me, 'banner');

    const mine = moverCount(s, me), theirs = moverCount(s, them);
    if (mine === 0 && theirs === 0) return finish(s, 'draw', 'movers');
    if (theirs === 0) return finish(s, me, 'movers');
    if (mine === 0) return finish(s, them, 'movers');

    s.turn = them;
    if (me === 'enemy') s.turnCount++;
    if (s.turnCount > s.maxTurns) {
      // Time limit: more surviving movers wins, then higher total rank.
      const score = side => s.pieces.filter(p => p.owner === side && p.alive && INFO[p.type].mover)
        .reduce((a, p) => a + 100 + INFO[p.type].rank, 0);
      const a = score('player'), b = score('enemy');
      s.turnCount = s.maxTurns;
      return finish(s, a > b ? 'player' : b > a ? 'enemy' : 'draw', 'turns');
    }
    if (legalMoves(s, them).length === 0) return finish(s, me, 'stuck');
  }

  /* What one side is allowed to know. Opponent piece types are removed
   * unless revealed. The AI only ever receives a view, never the state. */
  function viewFor(s, side) {
    return {
      side,
      cols: s.cols, rows: s.rows, deployRows: s.deployRows, maxTurns: s.maxTurns,
      lakeGrid: s.lakeGrid, army: s.army, phase: s.phase, turn: s.turn, turnCount: s.turnCount,
      pieces: s.pieces.map(p => {
        const q = Object.assign({}, p, { lastFrom: p.lastFrom && p.lastFrom.slice() });
        if (p.owner !== side && !p.revealed) q.type = null;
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
    TYPES, INFO, PRESETS, DIRS,
    opponent, armySize, createGame, inBounds, isLake, zoneRows, inZone, backRow, frontRow,
    pieceAt, byId, placeArmy, swapInZone, startBattle, movesFor, legalMoves, combat,
    moverCount, applyMove, viewFor, makeRng, squareName,
  };
});
