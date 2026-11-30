/* Face Down: browser UI. Renders the board and panels, handles taps,
 * and runs the enemy turn through the AI (which only gets a view). */
(function () {
  'use strict';
  const { Engine, Deduce, AI } = window.FD;
  const { INFO, TYPES } = Engine;
  const $ = s => document.querySelector(s);

  /* ---------- Icons ---------- */
  const spikes = [0, 45, 90, 135, 180, 225, 270, 315]
    .map(a => `<rect x="11" y="1" width="2" height="6" rx="1" transform="rotate(${a} 12 12)"/>`).join('');
  const ICON = {
    mine: `<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="12" cy="12" r="6.3"/>${spikes}</g></svg>`,
    banner: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><rect x="4" y="2" width="2.4" height="20" rx="1"/><path d="M6.4 3h13l-3.4 4.8 3.4 4.8h-13z"/></g></svg>',
    eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 5C6.5 5 2.7 9.3 1.5 12c1.2 2.7 5 7 10.5 7s9.3-4.3 10.5-7C21.3 9.3 17.5 5 12 5zm0 11.2a4.2 4.2 0 1 1 0-8.4 4.2 4.2 0 0 1 0 8.4zm0-2.2a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/></svg>',
  };
  const glyph = t => ICON[t] || INFO[t].glyph;
  const label = t => INFO[t].mover ? `${INFO[t].name} (${INFO[t].rank})` : INFO[t].name;
  const article = t => /^[AEIOU]/.test(INFO[t].name) ? 'an' : 'a';
  const pct = x => Math.round(x * 100) + '%';

  /* ---------- Settings (per-viewer convenience) ---------- */
  const settings = { preset: 'skirmish', deduce: 'marks', enemyView: false };
  try { Object.assign(settings, JSON.parse(localStorage.getItem('facedown.settings') || '{}')); } catch (e) { /* no storage */ }
  if (!Engine.PRESETS[settings.preset]) settings.preset = 'skirmish';
  function saveSettings() { try { localStorage.setItem('facedown.settings', JSON.stringify(settings)); } catch (e) { /* ignore */ } }

  /* ---------- State ---------- */
  let game = null;
  let log = [];
  let report = null;
  let gameId = 0;
  let ui = freshUi();
  function freshUi() {
    return { sel: null, inspect: null, deploySel: null, busy: false, showEnd: true, flips: [], clashAt: null, fresh: false };
  }

  const sq = (rc) => Engine.squareName(game, rc[0], rc[1]);
  const byId = id => Engine.byId(game, id);
  const playerBelief = () => Deduce.deduce(Engine.viewFor(game, 'player').pieces.filter(p => p.owner === 'enemy'), game.army);
  const enemyBelief = () => AI.beliefs(Engine.viewFor(game, 'enemy'));

  function newGame() {
    gameId++;
    game = Engine.createGame(settings.preset);
    Engine.placeArmy(game, 'enemy', AI.chooseSetup(game, 'enemy'));
    Engine.placeArmy(game, 'player', AI.chooseSetup(game, 'player'));
    log = [];
    report = { text: 'Arrange your army, then start the fight. You know what the enemy brought, not where it stands.', cls: '' };
    ui = freshUi();
    render();
  }

  function addLog(text, cls) {
    log.unshift({ t: game.phase === 'deploy' ? '' : game.lastMove ? game.lastMove.turnCount : game.turnCount, text, cls: cls || '' });
    if (log.length > 80) log.length = 80;
  }

  /* ---------- Input ---------- */
  function onCell(r, c) {
    if (!game || Engine.isLake(game, r, c)) return;
    const p = Engine.pieceAt(game, r, c);
    if (game.phase === 'deploy') return deployClick(r, c, p);
    if (game.phase === 'over' || ui.busy || game.turn !== 'player') {
      if (p) ui.inspect = p.id;
      return render();
    }
    if (ui.sel) {
      const mv = Engine.movesFor(game, byId(ui.sel)).find(m => m.r === r && m.c === c);
      if (mv) return playerMove(mv);
    }
    if (p && p.owner === 'player') {
      ui.inspect = p.id;
      ui.sel = ui.sel === p.id ? null : Engine.movesFor(game, p).length ? p.id : null;
    } else if (p) {
      ui.inspect = p.id;
    } else {
      ui.sel = null;
    }
    render();
  }

  function deployClick(r, c, p) {
    if (!Engine.inZone(game, 'player', r, c)) { if (p) ui.inspect = p.id; return render(); }
    if (!ui.deploySel) {
      if (p) { ui.deploySel = { r, c }; ui.inspect = p.id; }
    } else if (ui.deploySel.r === r && ui.deploySel.c === c) {
      ui.deploySel = null;
    } else {
      Engine.swapInZone(game, 'player', ui.deploySel, { r, c });
      ui.deploySel = null;
    }
    render();
  }

  function playerMove(mv) {
    const me = byId(mv.pieceId);
    let note = '';
    if (mv.attack && settings.deduce === 'odds') {
      const q = byId(mv.attack);
      if (!q.revealed) note = ` (You had ${pct(Deduce.attackOdds(me.type, Deduce.distOf(playerBelief(), q)).win)} to win.)`;
    }
    const before = revealedIds();
    const ev = Engine.applyMove(game, mv);
    ui.sel = null;
    if (game.phase === 'battle') ui.busy = true;
    handleEvent(ev, before, note);
    if (game.phase === 'battle') {
      const id = gameId;
      setTimeout(() => enemyTurn(id), ev.attack ? 1300 : 550);
    }
  }

  function enemyTurn(id) {
    if (id !== gameId || game.phase !== 'battle' || game.turn !== 'enemy') return;
    const mv = AI.chooseMove(Engine.viewFor(game, 'enemy'));
    const before = revealedIds();
    const ev = Engine.applyMove(game, mv);
    ui.busy = false;
    handleEvent(ev, before, '');
  }

  function revealedIds() { return new Set(game.pieces.filter(p => p.revealed).map(p => p.id)); }

  function handleEvent(ev, before, note) {
    ui.flips = game.pieces.filter(p => p.alive && p.revealed && !before.has(p.id)).map(p => p.id);
    ui.clashAt = ev.attack ? ev.to : null;
    let text, cls = '';
    if (ev.attack) ({ text, cls } = describeClash(ev));
    else text = describeMove(ev);
    text += note;
    report = { text, cls };
    ui.fresh = true;
    addLog(text, cls);
    if (game.phase === 'over') { ui.showEnd = true; ui.busy = false; addLog(endLine().title + '. ' + endLine().reason, game.winner === 'player' ? 'good' : game.winner === 'enemy' ? 'bad' : ''); }
    if (ui.inspect && !byId(ui.inspect).alive) ui.inspect = null;
    render();
    ui.flips = []; ui.clashAt = null; ui.fresh = false;
  }

  /* ---------- Words ---------- */
  function describeMove(ev) {
    const from = sq(ev.from), to = sq(ev.to);
    if (ev.side === 'player') return `You moved your ${label(ev.type)} ${from} → ${to}.`;
    if (ev.wasRevealed) return `The enemy ${label(ev.type)} moved ${from} → ${to}.`;
    const help = settings.deduce !== 'off';
    if (ev.far) return `A hidden enemy piece ran ${from} → ${to}.` + (help ? ' Only Runners can do that.' : '');
    if (ev.firstMove) return `A hidden enemy piece moved for the first time, ${from} → ${to}.` + (help ? ' It can’t be a Mine or the Banner.' : '');
    return `A hidden enemy piece moved ${from} → ${to}.`;
  }

  function describeClash(ev) {
    const A = ev.type, D = ev.attack.defType, res = ev.attack.result, at = sq(ev.to);
    if (ev.side === 'player') {
      const what = ev.attack.defWasRevealed ? `the ${label(D)}` : `it was ${article(D)} ${label(D)}`;
      if (res === 'capture') return { text: `Your ${label(A)} captured the enemy Banner on ${at}.`, cls: 'good' };
      if (res === 'attacker' && D === 'mine') return { text: `Your Sapper (3) cleared a Mine on ${at}.`, cls: 'good' };
      if (res === 'attacker') return { text: `Your ${label(A)} attacked ${at}: ${what}. It’s destroyed.`, cls: 'good' };
      if (D === 'mine') return { text: `Your ${label(A)} hit a Mine on ${at} and was destroyed.`, cls: 'bad' };
      if (res === 'defender') return { text: `Your ${label(A)} attacked ${at}: ${what}. Your ${INFO[A].name} was destroyed.`, cls: 'bad' };
      return { text: `Your ${label(A)} attacked ${at}: ${what}. Both destroyed.`, cls: 'warn' };
    }
    const who = ev.wasRevealed ? `The enemy ${label(A)}` : `A hidden enemy piece`;
    const was = ev.wasRevealed ? '' : `: it was ${article(A)} ${label(A)}`;
    if (res === 'capture') return { text: `${who} captured your Banner on ${at}${was}.`, cls: 'bad' };
    if (res === 'attacker' && D === 'mine') return { text: `${who} cleared your Mine on ${at}${was}.`, cls: 'bad' };
    if (res === 'attacker') return { text: `${who} attacked your ${label(D)} on ${at}${was}. Your ${INFO[D].name} was destroyed.`, cls: 'bad' };
    if (D === 'mine') return { text: `${who} ran into your Mine on ${at}${was}. It was destroyed.`, cls: 'good' };
    if (res === 'defender') return { text: `${who} attacked your ${label(D)} on ${at}${was}. Your ${INFO[D].name} held and destroyed it.`, cls: 'good' };
    return { text: `${who} attacked your ${label(D)} on ${at}${was}. Both destroyed.`, cls: 'warn' };
  }

  function endLine() {
    const w = game.winner, r = game.reason;
    const title = w === 'player' ? 'Victory' : w === 'enemy' ? 'Defeat' : 'Draw';
    let reason = '';
    if (r === 'banner') reason = w === 'player' ? 'You captured the enemy Banner.' : 'The enemy captured your Banner.';
    else if (r === 'movers') reason = w === 'player' ? 'Every enemy piece that can move is gone.' : w === 'enemy' ? 'You have no pieces left that can move.' : 'Neither side has a piece that can move.';
    else if (r === 'stuck') reason = w === 'player' ? 'The enemy has no legal move left.' : 'You have no legal move left.';
    else if (r === 'turns') reason = `Time’s up after ${game.maxTurns} turns. ` + (w === 'player' ? 'You have more pieces that can still move.' : w === 'enemy' ? 'The enemy has more pieces that can still move.' : 'Both sides are even.');
    return { title, reason };
  }

  /* ---------- Rendering ---------- */
  function render() {
    renderStatus();
    renderBoard();
    renderActions();
    renderEnd();
    renderInspect();
    renderArmies();
    renderLog();
    $('#opt-preset').value = settings.preset;
    $('#opt-deduce').value = settings.deduce;
    $('#opt-enemyview').checked = settings.enemyView;
  }

  function renderStatus() {
    let s;
    if (game.phase === 'deploy') s = 'Deploy your army';
    else if (game.phase === 'over') s = endLine().title;
    else if (ui.busy || game.turn === 'enemy') s = 'Enemy is moving…';
    else if (ui.sel) s = `Move your ${label(byId(ui.sel).type)}`;
    else s = 'Your move';
    $('#status').textContent = s;
    $('#turn').textContent = game.phase === 'deploy' ? `${Engine.armySize(game.army)} pieces a side` : `Turn ${game.turnCount} of ${game.maxTurns}`;
    const rep = $('#report');
    rep.className = 'report ' + (report && report.cls || '') + (ui.fresh ? ' fresh' : '');
    rep.innerHTML = '<span class="dot"></span><span></span>';
    rep.lastChild.textContent = report ? report.text : '';
  }

  function renderBoard() {
    const b = $('#board');
    b.style.setProperty('--cols', game.cols);
    b.className = 'board c' + game.cols;
    const pb = playerBelief();
    const eb = settings.enemyView ? enemyBelief() : null;
    const sel = ui.sel ? byId(ui.sel) : null;
    const moves = sel ? Engine.movesFor(game, sel) : [];
    const lm = game.lastMove;
    const ds = ui.deploySel;
    let html = '';
    for (let r = 0; r < game.rows; r++) {
      for (let c = 0; c < game.cols; c++) {
        const cls = ['cell'];
        if ((r + c) % 2) cls.push('alt');
        const lake = Engine.isLake(game, r, c);
        if (lake) cls.push('lake');
        if (game.phase === 'deploy' && Engine.inZone(game, 'player', r, c)) {
          cls.push('zone');
          if (ds && !(ds.r === r && ds.c === c) && !Engine.pieceAt(game, r, c)) cls.push('can-move');
        }
        if (lm && game.phase !== 'deploy') {
          if (lm.from[0] === r && lm.from[1] === c) cls.push('last-from');
          if (lm.to[0] === r && lm.to[1] === c) cls.push('last-to');
        }
        const mv = moves.find(m => m.r === r && m.c === c);
        if (mv) cls.push(mv.attack ? 'can-attack' : 'can-move');
        if (ui.clashAt && ui.clashAt[0] === r && ui.clashAt[1] === c) cls.push('clash');
        let inner = '';
        if (!lake && r === game.rows - 1) inner += `<span class="coord file">${'abcdefghij'[c]}</span>`;
        if (!lake && c === 0) inner += `<span class="coord rank">${game.rows - r}</span>`;
        const p = Engine.pieceAt(game, r, c);
        if (p) inner += pieceHTML(p, pb, eb, sel, mv, ds);
        html += `<div class="${cls.join(' ')}" data-r="${r}" data-c="${c}" role="gridcell">${inner}</div>`;
      }
    }
    b.innerHTML = html;
  }

  function pieceHTML(p, pb, eb, sel, mv, ds) {
    const extra = [];
    if (ui.flips.includes(p.id)) extra.push('flip');
    if ((sel && sel.id === p.id) || (ds && ds.r === p.r && ds.c === p.c)) extra.push('selected');
    const name = `<span class="nm">${INFO[p.type].name}</span>`;
    if (p.owner === 'player') {
      let inner = `<span class="glyph">${glyph(p.type)}</span>${name}`;
      if (p.revealed) inner += `<span class="seen" title="The enemy has seen this piece">${ICON.eye}</span>`;
      else if (eb && eb.pieces[p.id]) inner += `<span class="belief" title="What the enemy thinks it could be">${eb.pieces[p.id].cands.map(glyph).join('')}</span>`;
      return `<div class="piece you has-name ${extra.join(' ')}">${inner}</div>`;
    }
    let badge = '';
    if (mv && mv.attack && sel) badge = oddsBadge(sel, p, pb);
    if (p.revealed) return `<div class="piece foe revealed has-name ${extra.join(' ')}"><span class="glyph">${glyph(p.type)}</span>${name}${badge}</div>`;
    if (game.phase === 'over') return `<div class="piece foe unveiled has-name ${extra.join(' ')}"><span class="glyph">${glyph(p.type)}</span>${name}</div>`;
    if (settings.deduce === 'off') return `<div class="piece foe hidden ${extra.join(' ')}"><span class="q">?</span>${badge}</div>`;
    const cands = pb.pieces[p.id] ? pb.pieces[p.id].cands : [];
    if (cands.length === 1) {
      return `<div class="piece foe hidden deduced ${extra.join(' ')}" title="Deduced: ${INFO[cands[0]].name}"><span class="glyph">${glyph(cands[0])}</span>${badge}</div>`;
    }
    const marks = TYPES.filter(t => game.army[t]).map(t => `<span class="${cands.includes(t) ? '' : 'off'}">${glyph(t)}</span>`).join('');
    return `<div class="piece foe hidden ${extra.join(' ')}"><span class="marks">${marks}</span>${badge}</div>`;
  }

  function oddsBadge(sel, q, pb) {
    if (settings.deduce === 'off') return '';
    const o = Deduce.attackOdds(sel.type, Deduce.distOf(pb, q));
    if (settings.deduce === 'odds') {
      const cls = o.win >= 0.6 ? 'good' : o.win >= 0.35 ? 'warn' : 'bad';
      return `<span class="odds ${cls}">${pct(o.win)}</span>`;
    }
    if (o.win > 0.999) return '<span class="odds good">Win</span>';
    if (o.lose > 0.999) return '<span class="odds bad">Lose</span>';
    if (o.tie > 0.999) return '<span class="odds warn">Trade</span>';
    return '';
  }

  function renderActions() {
    const el = $('#actions');
    if (game.phase === 'deploy') {
      const lanes = AI.openLanes(game, 'player').map(c => 'abcdefghij'[c]);
      const hint = AI.bannerExposed(game, 'player')
        ? '<span class="hint warn-text">Nothing stands in front of your Banner. A Runner could charge straight at it.</span>'
        : lanes.length
          ? `<span class="hint warn-text">Open lane${lanes.length > 1 ? 's' : ''} at ${lanes.join(', ')}: enemy Runners can charge into your back row there.</span>`
          : '<span class="hint">Tap two of your squares to swap them.</span>';
      el.innerHTML = hint +
        '<span class="row"><button type="button" class="btn ghost" data-act="shuffle">Shuffle</button> ' +
        '<button type="button" class="btn" data-act="start">Start fight</button></span>';
    } else if (game.phase === 'over') {
      el.innerHTML = '<span class="hint">All enemy pieces are now shown.</span>' +
        '<span class="row">' + (ui.showEnd ? '' : '<button type="button" class="btn ghost" data-act="result">Result</button> ') +
        '<button type="button" class="btn" data-act="again">Next fight</button></span>';
    } else {
      el.innerHTML = '<span class="hint">Tap a piece, then a square. Yellow rings are attacks.</span>';
    }
  }

  function renderEnd() {
    const el = $('#endcard');
    if (game.phase !== 'over' || !ui.showEnd) { el.hidden = true; return; }
    const { title, reason } = endLine();
    const n = Engine.armySize(game.army);
    const lost = game.pieces.filter(p => p.owner === 'player' && !p.alive).length;
    const killed = game.pieces.filter(p => p.owner === 'enemy' && !p.alive).length;
    const known = game.pieces.filter(p => p.owner === 'enemy' && p.revealed).length;
    const seen = game.pieces.filter(p => p.owner === 'player' && p.revealed).length;
    const cls = game.winner === 'player' ? 'win' : game.winner === 'enemy' ? 'loss' : '';
    el.hidden = false;
    el.innerHTML = `<div class="endbox ${cls}" role="dialog" aria-label="${title}">
      <h2>${title}</h2><p>${reason}</p>
      <div class="stats">
        <span>Enemy pieces destroyed</span><b>${killed} of ${n}</b>
        <span>Your pieces lost</span><b>${lost} of ${n}</b>
        <span>Enemy pieces you uncovered</span><b>${known} of ${n}</b>
        <span>Your pieces the enemy saw</span><b>${seen} of ${n}</b>
        <span>Turns</span><b>${game.turnCount}</b>
      </div>
      <div class="row"><button type="button" class="btn" data-act="again">Next fight</button>
      <button type="button" class="btn ghost" data-act="board">See the board</button></div></div>`;
  }

  function bars(probs, side) {
    return '<div class="bars">' + TYPES.filter(t => game.army[t]).map(t => {
      const v = probs[t] || 0;
      return `<span class="lbl ${v ? '' : 'off'}"><i>${glyph(t)}</i>${INFO[t].name}</span>` +
        `<span class="track ${v ? '' : 'off'}"><span class="fill ${side}" style="width:${(v * 100).toFixed(1)}%"></span></span>` +
        `<span class="pct ${v ? '' : 'off'}">${v ? pct(v) : '–'}</span>`;
    }).join('') + '</div>';
  }

  function renderInspect() {
    const el = $('#inspect');
    const p = ui.inspect ? byId(ui.inspect) : null;
    if (!p || !p.alive) {
      el.innerHTML = game.phase === 'deploy'
        ? `<h2>Before the fight</h2><p>If your Banner is taken, you lose. A Mine next to it makes it expensive to reach, but a Sapper can clear Mines. Keep a piece in front of it: Runners can charge down an open column.</p><p class="muted">Tap any piece to read what it does.</p>`
        : `<h2>Inspect</h2><p class="muted">Tap any piece to see what is known about it. Tap one of yours to see where it can go.</p>`;
      return;
    }
    const where = sq([p.r, p.c]);
    if (p.owner === 'player') {
      const facts = [];
      if (p.revealed) facts.push('The enemy has seen this piece in combat.');
      else {
        facts.push('Hidden from the enemy.');
        if (p.movedFar) facts.push('It ran more than one square, so the enemy knows it’s a Runner.');
        else if (p.moved) facts.push('It has moved, so the enemy knows it isn’t a Mine or the Banner.');
      }
      let body = `<div class="insp-head"><span class="tile you">${glyph(p.type)}</span><div><h3>Your ${label(p.type)}</h3><span class="muted">on ${where}</span></div></div>
        <p>${INFO[p.type].blurb}</p><ul class="facts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>`;
      if (settings.enemyView && !p.revealed && game.phase !== 'deploy') {
        const eb = enemyBelief().pieces[p.id];
        if (eb) body += `<h2>What the enemy thinks it is</h2>${bars(eb.probs, 'you')}`;
      }
      el.innerHTML = body;
      return;
    }
    // Enemy piece
    if (p.revealed || game.phase === 'over') {
      el.innerHTML = `<div class="insp-head"><span class="tile foe">${glyph(p.type)}</span><div><h3>Enemy ${label(p.type)}</h3><span class="muted">on ${where}</span></div></div>
        <p>${INFO[p.type].blurb}</p><ul class="facts"><li>${p.revealed ? 'Revealed in combat.' : 'Never revealed during the fight.'}</li></ul>`;
      return;
    }
    const help = settings.deduce !== 'off';
    const facts = [];
    if (p.movedFar) facts.push(help ? 'It ran more than one square, so it’s a Runner.' : 'It has run more than one square.');
    else if (p.moved) facts.push(help ? 'It has moved, so it can’t be a Mine or the Banner.' : 'It has moved.');
    else facts.push('It hasn’t moved yet.');
    let body = `<div class="insp-head"><span class="tile foe hidden">?</span><div><h3>Hidden enemy piece</h3><span class="muted">on ${where}</span></div></div>
      <ul class="facts">${facts.map(f => `<li>${f}</li>`).join('')}</ul>`;
    const pb = playerBelief();
    const b = pb.pieces[p.id];
    if (settings.deduce === 'marks' && b) {
      body += `<h2>${b.cands.length === 1 ? 'Deduced' : 'It could be'}</h2><div class="cands">${b.cands.map(t => `<span class="cand"><i>${glyph(t)}</i>${INFO[t].name}</span>`).join('')}</div>`;
    } else if (settings.deduce === 'odds' && b) {
      body += `<h2>Odds, from what you’ve seen</h2>${bars(b.probs, '')}`;
      const sel = ui.sel ? byId(ui.sel) : null;
      if (sel && Engine.movesFor(game, sel).some(m => m.attack === p.id)) {
        const o = Deduce.attackOdds(sel.type, b.probs);
        body += `<p style="margin-top:10px">If your ${label(sel.type)} attacks: <b>win ${pct(o.win)}</b>, lose ${pct(o.lose)}, trade ${pct(o.tie)}.</p>`;
      }
    } else if (!help) {
      body += '<p class="muted">Deduction help is off. Turn on pencil marks in Settings to track what it could be.</p>';
    }
    el.innerHTML = body;
  }

  function renderArmies() {
    const el = $('#armies');
    const n = Engine.armySize(game.army);
    const row = (side, title) => {
      const mine = game.pieces.filter(p => p.owner === side);
      const standing = mine.filter(p => p.alive).length;
      const known = mine.filter(p => p.alive && p.revealed).length;
      let chips = '';
      for (const t of TYPES) {
        const count = game.army[t] || 0;
        if (!count) continue;
        const ofType = mine.filter(p => p.type === t);
        const dead = ofType.filter(p => !p.alive).length;
        const shown = ofType.filter(p => p.alive && p.revealed).length;
        for (let i = 0; i < count; i++) {
          const state = i < dead ? 'dead' : i < dead + shown ? 'known' : 'hidden';
          const tip = `${INFO[t].name}: ${state === 'dead' ? 'destroyed' : state === 'known' ? (side === 'enemy' ? 'located' : 'seen by the enemy') : (side === 'enemy' ? 'not found yet' : 'hidden from the enemy')}`;
          chips += `<span class="chip ${side === 'enemy' ? 'foe' : 'you'} ${state}" title="${tip}">${glyph(t)}</span>`;
        }
      }
      const tail = side === 'enemy' ? `${standing} of ${n} standing · ${known} located` : `${standing} of ${n} standing · ${known} seen`;
      return `<div class="army"><div class="army-head"><span>${title}</span><span>${tail}</span></div><div class="chips">${chips}</div></div>`;
    };
    el.innerHTML = `<h2>Armies</h2>${row('enemy', 'Enemy')}${row('player', 'You')}
      <div class="legend"><span><i style="background:var(--muted)"></i>Filled: known to both sides</span><span><i style="border:2px solid var(--muted)"></i>Outline: still hidden</span></div>`;
  }

  function renderLog() {
    const el = $('#log');
    if (!log.length) { el.innerHTML = '<li><span class="t"></span><span class="muted">Nothing yet.</span></li>'; return; }
    el.innerHTML = '';
    for (const e of log.slice(0, 60)) {
      const li = document.createElement('li');
      const t = document.createElement('span'); t.className = 't'; t.textContent = e.t;
      const x = document.createElement('span'); x.className = e.cls; x.textContent = e.text;
      li.append(t, x); el.append(li);
    }
  }

  /* ---------- Wiring ---------- */
  function bind() {
    $('#board').addEventListener('click', e => {
      const cell = e.target.closest('.cell');
      if (cell) onCell(+cell.dataset.r, +cell.dataset.c);
    });
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-act]');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'shuffle') { Engine.placeArmy(game, 'player', AI.chooseSetup(game, 'player')); ui.deploySel = null; ui.inspect = null; render(); }
      if (act === 'start') {
        Engine.startBattle(game);
        ui.deploySel = null;
        report = { text: 'The fight is on. Your move: probe with cheap pieces, strike when you’re sure.', cls: '' };
        addLog('The fight begins.', '');
        render();
      }
      if (act === 'again') newGame();
      if (act === 'board') { ui.showEnd = false; render(); }
      if (act === 'result') { ui.showEnd = true; render(); }
    });
    const ps = $('#opt-preset');
    ps.innerHTML = Object.values(Engine.PRESETS).map(p => `<option value="${p.id}">${p.label}</option>`).join('');
    ps.addEventListener('change', () => { settings.preset = ps.value; saveSettings(); newGame(); });
    $('#opt-deduce').addEventListener('change', e => { settings.deduce = e.target.value; saveSettings(); render(); });
    $('#opt-enemyview').addEventListener('change', e => { settings.enemyView = e.target.checked; saveSettings(); render(); });
    $('#btn-new').addEventListener('click', newGame);
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { ui.sel = null; ui.deploySel = null; render(); } });
  }

  function start(data) {
    bind();
    if (data && data.game && data.game.pieces) {
      game = data.game; log = data.log || []; report = data.report || null;
      gameId++;
      if (game.phase === 'battle' && game.turn === 'enemy') {
        ui.busy = true;
        const id = gameId;
        setTimeout(() => enemyTurn(id), 400);
      }
      render();
    } else {
      newGame();
    }
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify({ game, log, report })));
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});
})();
