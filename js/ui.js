/* None of Us May Wake: browser UI. Title, party picker, floor map, fights (deploy,
 * battle, result), rewards, recruits, shop, camp, events, game over, plus the
 * HUD, roster and menu. The enemy turn runs through the AI with a view only. */
(function () {
  'use strict';
  const FD = window.FD;
  const { Engine, Deduce, AI, Run } = FD;
  const C = FD.Content, S = FD.Sprites, SND = FD.Audio;
  const { INFO, TYPES } = Engine;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const pct = x => Math.round(x * 100) + '%';
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI'];
  const E = t => C.name('enemy', t), P = t => C.name('player', t);   // themed names

  /* ---------- Sprites ---------- */
  function spr(name, cls, fallback) {
    const u = S && S.url(name);
    if (!u) return `<span class="spr fb ${cls || ''}">${esc(fallback || '?')}</span>`;
    const u2 = !reduced && S.has(name + '@2') && S.url(name + '@2');
    if (u2) {
      const k = name === 'e_hidden' ? ' blinker' : '';   // the face-down tile blinks rarely, not every frame
      return `<img class="spr f1${k} ${cls || ''}" src="${u}" alt="" draggable="false"><img class="spr f2${k} ${cls || ''}" src="${u2}" alt="" draggable="false">`;
    }
    return `<img class="spr ${cls || ''}" src="${u}" alt="" draggable="false">`;
  }
  // Your pieces are drawn as your party's people; the party's own drawing if there is one, else the old one.
  const partySpr = (id, type) => { const n = `pp_${id}_${type}`; return S.has(n) ? n : 'p_' + type; };
  const unitSpr = (side, type, cls, partyId) => spr(side === 'player' ? partySpr(partyId || C.partyOf(), type) : 'e_' + type, cls, C.MARKS[side][type]);
  const NODE_INFO = {
    fight: { name: 'Fight', icon: 'n_fight' }, elite: { name: 'Elite', icon: 'n_elite' }, boss: { name: 'Boss', icon: 'n_boss' },
    shop: { name: 'Trader', icon: 'n_shop' }, camp: { name: 'Rest', icon: 'n_camp' }, event: { name: 'Unknown', icon: 'n_event' },
    recruit: { name: 'Recruit', icon: 'n_recruit' },
  };

  /* ---------- Settings, meta progress, saves ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  const settings = Object.assign({ deduce: 'marks', enemyView: false, sound: true, coach: true }, store.get('facedown.settings', {}));
  const meta = Object.assign({ runs: 0, wins: 0, bestAct: 1, unlocked: {} }, store.get('facedown.meta', {}));
  SND.muted = !settings.sound;
  const saveSettings = () => store.set('facedown.settings', settings);
  const saveMeta = () => store.set('facedown.meta', meta);

  /* ---------- The coach: each rule explained once, the first time it comes up in play ---------- */
  const TIPS = {
    map: () => 'Choose a room. Fights, elite fights (harder, and they pay a relic), rest sites, traders, recruits and events lie between you and the floor’s master at the bottom. A lost fight ends the descent.',
    lineup: () => `Choose who takes the field: up to ${C.CAP} pieces of any kind, and your ${P('banner')}. The horrors answer the strength you field: stronger pieces bring more horrors, or stronger ones. Their column shows the army this lineup meets. Lock the lineup (F) and they take their places; then you arrange yours.`,
    roster: () => `Your roster has no limit: every piece you take joins it, and those you do not field wait on the bench. You may dismiss one if you wish (D): at a rest site, at the trader, or on a screen that offers pieces. A piece that has fought goes with ${C.DISMISS_SILVER} silver.`,
    deploy: () => `Set up face down: click two of your squares to swap them. Keep your ${P('banner')} at the back, with a trap or a strong piece beside it. Press F to start.`,
    battle: () => 'Your move: one piece, one square, never diagonally. Attack by moving onto a horror: both turn face up, the higher rank wins, equal ranks both fall. The army columns beside the board show every piece: yours on the left, theirs on the right, a horror grey until you find it, the fallen crossed out.',
    runner: () => `${C.plural('player', 'runner')} run any distance in a straight line and can attack at the end. They are your cheapest way to find out what a horror is.`,
    attack: () => 'Red rings are attacks; clicking one attacks at once. The badge on each shows your odds, and the letters on a hidden horror are what it could still be. Point at one to see what your attack would do against each.',
    reveal: () => 'Now you know that one, and the pencil letters on the others narrow. Attacking is the only sure way to learn what a horror is.',
    moved: () => `A horror that moves can’t be a ${E('mine')} or the ${E('banner')}: those letters are struck off it.`,
    trap: () => `${articleFor(E('mine'))} ${E('mine')}: only your 3, the ${P('sapper')}, can clear one. Anything else that attacks it is destroyed.`,
    fallen: () => 'Your piece fell. It will be back for the next fight; only losing the fight costs you anything.',
    master: () => 'A floor’s master has a twist, told in the strip above the board. The fight is won the same way.',
    ability: () => 'Some new pieces come with an ability: a rule of their own, printed on the card (common, uncommon or rare). Building an army is half of a descent: fast pieces, heavy ones or a wall of traps. You choose who takes the field before each fight.',
    doctrine: () => 'This master’s horrors fight by a rule of their own, as your expedition does: it is the first line of the strip above the board, and a ✦ in their army column marks the horrors it changes. Plan your setup around it before you start.',
    mad: () => 'Your sanity is gone, and your pencil marks with it, and Steel. A new floor does not bring it back: rest at a rest site or the inn, or destroy a master.',
    lanes: () => `A won fight offers three cards, one from each lane: Recruit (a new piece), Relic (a new rule) or Drill (shape a piece you have: teach it, promote it or retrain it). Take one, or take silver instead (X): ${C.TAKE_SILVER[0]} on the first floors, up to ${C.TAKE_SILVER[C.TAKE_SILVER.length - 1]} on the last. Elites and masters offer rarer relics and pieces with rarer abilities.`,
    teach: () => 'Teach: the named piece learns the ability you choose, for good. Teaching gives only common and uncommon abilities; a rare one comes from a master’s gift or from kills. A piece may hold any number of abilities.',
    calling: () => `A promotion you choose may take up a calling: a 1 rises to either 2, a runner becomes a 3, the rest go up a rank. Retraining moves a 2 or a 1 sideways (a ${C.name('player', 'runner')} to a ${C.name('player', 'seer')}, one 1 to the other) and keeps its abilities. A calling or a retraining keeps an animal or a machine its kind; the next rank up is whatever stands there. The piece keeps every ability; one its new role cannot use becomes another of the same rarity, and the screen says so.`,
    stair: () => 'After a master, more of the town comes down the stair. Take the pieces you want (they wait on the bench), or spend one pick on the lesson: teach a piece an ability instead of adding one. Go down (X) when you are done.',
    camp: () => `A rest site gives one night: rest, train a piece (promote it), or study (teach it one of two abilities). Retraining one piece sideways costs ${C.SANITY.retrain} sanity and leaves the night free; so does dismissing.`,
    rarity: () => `Relics come common, uncommon, rare or legendary; the deeper the floor, the rarer they run. After ${C.PITY_RARE} relic cards on reward screens with no rare among them, the next is rare, and a rare you have seen comes back only after the others. Each card says what it works with and against, and which of those you have.`,
    provisions: () => `The Provisions shelf: things that pay in silver or sanity rather than change a rule. The trader shows ${C.PROVISION_SHELF} a visit; the Witch Bottle (a lost fight that does not end the descent) only from Floor III. The fifth hand for hire is a specialist: a piece with an ability for certain.`,
    find: () => 'The Dig turned something up. Keep one of the two relics, or leave both; the reward screen comes next as usual.',
    dawn: () => 'Dawn is near. If neither book has fallen at the turn limit, the side with the larger share of its strength still standing wins, measured against what it brought (higher ranks weigh more). Equal shares are a draw, and a draw ends the descent.',
  };
  // Each rule's one explanation, the first time it fires (Content.RULE_TIPS).
  for (const id of Object.keys(C.RULE_TIPS)) TIPS['rule_' + id] = () => C.RULE_TIPS[id];
  // The wake's tip names who sets this master off (C.wakeHow): a turn, your losses, or its falls, which you choose.
  TIPS.rule_wake = () => { const g = game(), how = g && g.wake ? C.wakeHow(g.wake) : ''; return C.RULE_TIPS.wake + (how ? ' ' + how : ''); };
  TIPS.rule_withdraw = () => `Drawn back instead of lost. A seer (your ${P('seer')}, their ${E('seer')}) can do that once a fight, and some abilities and relics give more (the Planchette, every attack): both pieces are still revealed, so she can attack where nothing else dares.`;
  TIPS.maskDebt = () => 'A Borrowed Face has no limit: disguise as many pieces as you like. The free ones cost nothing; each one more shows the horrors one of your other pieces, at random, as the fight starts (never your Volume).';
  function tip(id) {
    if (!settings.coach || !TIPS[id]) return;
    meta.tips = meta.tips || {};
    if (meta.tips[id] || (ui.coach && ui.coach.id === id)) return;
    if (ui.coach) { ui.coachQueue = (ui.coachQueue || []).filter(x => x !== id).concat(id); return; }
    ui.coach = { id, text: TIPS[id]() };
  }
  function coachDone() {
    if (ui.coach) { meta.tips = meta.tips || {}; meta.tips[ui.coach.id] = true; saveMeta(); }
    ui.coach = null;
    while (ui.coachQueue && ui.coachQueue.length) { const n = ui.coachQueue.shift(); if (!(meta.tips || {})[n]) { ui.coach = { id: n, text: TIPS[n]() }; break; } }
  }
  function coachBox() {
    if (!ui.coach || !settings.coach) return '';
    return `<div class="box coach paper" role="note"><span class="coach-tag">How it works</span><span class="coach-text">${esc(ui.coach.text)}</span><button type="button" class="btn ghost" data-act="coach-ok">Got it</button></div>`;
  }
  function saveRun() {
    if (!run || run.mode !== 'run') return;
    if (run.screen === 'over') store.del('facedown.run');
    else store.set('facedown.run', run);
  }

  /* ---------- State ---------- */
  let run = null;          // the current run, or a quick fight
  let page = 'title';      // title | starts | run
  let ui = fresh();
  let modal = null;        // { kind, ... }
  let tab = 'game';        // game: the map, fight or room | army: the party and its relics
  let fightToken = 0;
  function fresh() {
    return { sel: null, inspect: null, deploySel: null, benchSel: null, maskFor: null, maskMode: false,
      busy: false, flips: [], ghosts: [], clashAt: null, arrive: null,
      fresh: false, report: null, lastFight: null, summary: null, showEnd: true, outcome: null, cursor: null, kbd: false,
      rules: null };   // the Rules in force card: null = as the phase has it (open while deploying), else open or shut
  }

  /* In the lineup step the fight has no game yet: the board, the rules and the horrors this lineup meets come from
   * Run.previewGame, a picture with no piece on it, rebuilt only when the lineup changes. */
  let preview = null;
  function lineupGame() {
    const f = run.fight, key = `${f.nodeId}|${f.seed}|${f.lineup.join(',')}`;
    if (!preview || preview.key !== key) preview = { key, game: Run.previewGame(run) };
    return preview.game;
  }
  const inLineup = () => !ui.lastFight && !!run && Run.inLineup(run);
  const game = () => ui.lastFight ? ui.lastFight.game : run && run.fight && (run.fight.game || (inLineup() ? lineupGame() : null));
  const byId = id => Engine.byId(game(), id);
  const unitOf = p => run && run.army && p && p.unit ? run.army.find(u => u.uid === p.unit) : null;
  const sq = rc => Engine.squareName(game(), rc[0], rc[1]);
  const pl = (side, t) => C.label(side, t);
  const nm = (side, t) => C.name(side, t);
  // Pieces go by their role and rank, never a personal name. Ranks come from Engine.INFO, never a fixed list.
  const rankOf = t => INFO[t].mover ? INFO[t].rank : t === 'mine' ? 'Trap' : t === 'banner' ? 'Book' : '–';
  const rankKey = t => INFO[t].mover ? INFO[t].rank : t === 'mine' ? -1 : -2;
  const byRank = (a, b) => rankKey(b) - rankKey(a) || TYPES.indexOf(a) - TYPES.indexOf(b);
  const maxRank = () => Math.max(...TYPES.map(t => INFO[t].mover ? INFO[t].rank : 0));
  // A side whose traps walk (Chalk in the Pocket, Walking Wards) has traps that move and never attack.
  const kindWord = (t, side) => INFO[t].mover ? `rank ${INFO[t].rank}` : t === 'mine' ? (side && game() && Engine.trapsWalk(game().mods[side]) ? 'a trap: walks, never attacks' : 'a trap: never moves') : t === 'banner' ? 'the book: never moves' : 'never moves';
  // A short note that tells two pieces of the same rank apart: kills and quirks.
  const unitNote = u => [u.kills ? `${u.kills} kill${u.kills > 1 ? 's' : ''}` : '', ...(u.quirks || []).map(q => C.QUIRKS[q].name)].filter(Boolean).join(' · ');
  const quirkChips = qs => (qs || []).map(q => `<span class="quirk ${C.QUIRKS[q].curse ? 'curse' : ''}">${esc(C.QUIRKS[q].name)}</span>`).join('');
  const mad = () => !!(run && run.mode === 'run' && run.sanity <= 0);
  const deduceMode = () => mad() ? 'off' : settings.deduce;

  function playerBelief() {
    const g = game();
    const v = Engine.viewFor(g, 'player');
    return Deduce.ofView(v);
  }
  const enemyBelief = () => AI.beliefs(Engine.viewFor(game(), 'enemy'));
  // The odds of p attacking q, built by the engine's own Engine.fightOpts on the player's view, so they count
  // only what the player may know (a horror's abilities once a fight has shown it, tie rules by position).
  const oddsOpts = (p, q) => { const v = Engine.viewFor(game(), 'player'); return Engine.fightOpts(v, p.id, q ? q.id : null); };

  /* ---------- Flow ---------- */
  function startRun(startId) {
    if (!partyOpen(startId)) return;
    run = Run.newRun({ start: startId, depth: Math.min(meta.depthPick || 0, meta.depth || 0) });
    page = 'run'; ui = fresh(); modal = null; tab = 'game';
    meta.runs++; saveMeta();
    SND.play('select');
    render();
  }
  function quick(preset) {
    C.setParty('grandarmy');
    run = Run.quickFight(preset);
    page = 'run'; ui = fresh(); modal = null; tab = 'game';
    say('A single fight, outside any descent. Arrange your pieces, then start.');
    render();
  }
  function toTitle() { page = 'title'; modal = null; tab = 'game'; ui = fresh(); fightToken++; render(); }

  function enterNode(id) {
    Run.enterNode(run, id);
    ui = fresh();
    if (run.screen === 'fight') say(lineupOpening(), run.fight.kind === 'boss' ? 'eld' : '');
    SND.play('select');
    render();
  }

  /* ---------- Fight: the lineup (step one of two) ----------
   * Up to C.CAP pieces of the roster take the field; the rest wait on the bench. The horrors' army column shows, by
   * rank, the host this lineup would meet, and changes with every piece moved across. Locking the lineup places the
   * horrors (they never see your pieces); then you arrange yours (step two). */
  const kindOf = f => f.kind === 'boss' ? 'A master: ' : f.kind === 'elite' ? 'An elite fight: ' : '';
  function lineupOpening() {
    const f = run.fight;
    return `${kindOf(f)}${f.name}. Choose who takes the field: up to ${C.CAP} of your ${run.army.length} pieces.`;
  }
  const lineupUnits = () => run.fight.lineup.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
  const benchUnits = () => run.army.filter(u => run.fight.lineup.indexOf(u.uid) < 0);
  const byUnit = (a, b) => byRank(a.type, b.type) || b.kills - a.kills || (a.uid < b.uid ? -1 : 1);
  // The horrors' army a lineup meets, as a { type: count } table (Run.hostFor; the Floor VI masters copy it).
  const hostNow = () => Run.hostFor(run, run.fight.lineup) || {};
  const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
  const numWord = n => NUM_WORD[n] || String(n);
  // "Horrors: one 7, three officers, seven others": their movers, the 7s, the ranks 4 to 6 and the rest.
  function hostSummary(army) {
    let sevens = 0, officers = 0, others = 0;
    for (const [t, n] of Object.entries(army)) {
      if (!INFO[t] || !INFO[t].mover) continue;
      if (INFO[t].rank >= 7) sevens += n; else if (INFO[t].rank >= 4) officers += n; else others += n;
    }
    const bits = [];
    if (sevens) bits.push(`${numWord(sevens)} 7${sevens > 1 ? 's' : ''}`);
    if (officers) bits.push(`${numWord(officers)} officer${officers > 1 ? 's' : ''}`);
    if (others) bits.push(`${numWord(others)} other${others > 1 ? 's' : ''}`);
    return bits.join(', ') || 'none that move';
  }
  // What changed in the horrors' army when a piece moved across: one more of a kind, one fewer, or one raised.
  function hostChange(before, after) {
    const more = [], fewer = [];
    for (const t of TYPES) {
      const d = (after[t] || 0) - (before[t] || 0);
      if (d > 0) more.push([t, d]); else if (d < 0) fewer.push([t, -d]);
    }
    if (!more.length && !fewer.length) return 'The horrors’ army does not change.';
    if (more.length === 1 && fewer.length === 1 && more[0][1] === 1 && fewer[0][1] === 1)
      return `One of their ${C.plural('enemy', fewer[0][0])} becomes ${articleFor(E(more[0][0]))} ${E(more[0][0])}.`;
    const say1 = (word, [t, n]) => `${numWord(n)} ${word} ${n > 1 ? C.plural('enemy', t) : E(t)}`;
    const bits = more.map(x => say1('more', x)).concat(fewer.map(x => say1('fewer', x)));
    return `The horrors bring ${bits.length > 1 ? bits.slice(0, -1).join(', ') + ' and ' + bits[bits.length - 1] : bits[0]}.`;
  }
  function lineupToggle(uid) {
    const f = run.fight, before = hostNow(), u = run.army.find(x => x.uid === uid);
    if (!u) return;
    const inLine = f.lineup.indexOf(uid) >= 0;
    let did = null;
    if (inLine && ui.luSel) {
      const inU = run.army.find(x => x.uid === ui.luSel);
      if (Run.benchSwap(run, uid, ui.luSel)) did = `Your ${pl('player', inU.type)} takes the field in place of your ${pl('player', u.type)}.`;
      ui.luSel = null;
    } else if (inLine) {
      if (Run.benchRemove(run, uid)) did = `Your ${pl('player', u.type)} goes to the bench.`;
    } else {
      const why = Run.benchAddWhy(run, uid);
      if (why) {
        // The lineup is full: this piece waits, chosen, for the lineup piece it will replace.
        ui.luSel = ui.luSel === uid ? null : uid;
        if (ui.luSel) { say(`All ${C.CAP} places are filled: choose the piece in the lineup that your ${pl('player', u.type)} replaces.`, 'warn'); SND.play('tick'); }
        else say('Nothing moved.');
        return;
      }
      if (Run.benchAdd(run, uid)) did = `Your ${pl('player', u.type)} takes the field.`;
      ui.luSel = null;
    }
    if (!did) return;
    tip('lineup');
    say(`${did} ${hostChange(before, hostNow())}`);
    ui.hostFresh = { before };
    SND.play('move');
  }
  function lockLineup() {
    const why = Run.lockWhy(run);
    if (why) { say(why, 'warn'); return render(); }
    Run.lockLineup(run);
    ui.luSel = null; ui.luCur = null; ui.hostFresh = null; preview = null;
    const f = run.fight, g = f.game;
    say(`${kindOf(f)}${Engine.armySize(g.armies.enemy)} horrors against your ${Engine.armySize(g.armies.player)}. They have taken their places. Take their ${E('banner')} or destroy every horror that can move. Arrange your pieces, then start.`, f.kind === 'boss' ? 'eld' : '');
    SND.play('select');
    render();
  }
  // The keyboard's cursor over the lineup's chips: two rows, the lineup and the bench.
  function lineupRows() { return [lineupUnits().sort(byUnit).map(u => u.uid), benchUnits().sort(byUnit).map(u => u.uid)]; }
  function moveLuCursor(dr, dc) {
    const rows = lineupRows();
    let c = ui.luCur || { row: rows[0].length ? 0 : 1, i: 0 };
    if (ui.luCur) {
      let row = Math.max(0, Math.min(1, c.row + dr));
      if (!rows[row].length) row = c.row;
      c = { row, i: Math.max(0, Math.min(rows[row].length - 1, c.i + dc)) };
    }
    c.i = Math.max(0, Math.min(rows[c.row].length - 1, c.i));
    ui.luCur = c; ui.kbd = true;
    render();
  }
  function luCursorUid() {
    if (!ui.luCur) return null;
    const rows = lineupRows(), row = rows[ui.luCur.row] || [];
    return row[Math.min(ui.luCur.i, row.length - 1)] || null;
  }

  /* ---------- Fight: deploy ---------- */
  function beginFight() {
    const res = Run.beginFight(run);
    ui.deploySel = null; ui.benchSel = null; ui.maskFor = null; ui.maskMode = false;
    // What happened as the fight began goes into the report: the firings first (a reveal leads), then the rest.
    const items = [line('The fight is on. Probe with cheap pieces; strike when you’re sure.')];
    const fired = Engine.firedFor({ fired: res.fired }, 'player');
    for (const e of fired) items.push(firedLine(e));
    for (const n of res.notes) {
      const p = byId(n.id);
      if (n.kind === 'known' && p) items.push(line(`The master already knows your ${pl('player', p.type)}.`, 'reveal', 'bad'));
      if (n.kind === 'maskBroken') items.push(line('A disguise could not hold: the horrors have already seen the real thing.', 'reveal', 'bad'));
    }
    items.push(...twistLines(res));
    setReport(items, 'As the fight began');
    ruleTips(fired);
    if (res.sanityLoss) floatSanity(-res.sanityLoss);
    if (res.reveals.length) { ui.flips = res.reveals.slice(); SND.play('reveal'); }
    render();
    ui.flips = [];
  }

  function deployClick(r, c, p) {
    const g = game();
    // Scout Report (U): a hidden horror in their front row is picked, or a pick taken back; anything else ends the mode.
    if (ui.scoutMode) {
      if (p && p.owner === 'enemy' && Engine.deployAction(g, 'player', 'scout', p.id)) { ui.inspect = p.id; SND.play('tick'); }
      else if (!(p && p.owner === 'enemy')) ui.scoutMode = false;
      return render();
    }
    if (ui.maskMode) {
      if (p && p.owner === 'player' && p.type !== 'banner') { ui.maskFor = p.id; ui.inspect = p.id; SND.play('tick'); }
      return render();
    }
    if (!Engine.inZone(g, 'player', r, c)) { if (p) ui.inspect = p.id; return render(); }
    if (!ui.deploySel) { if (p) { ui.deploySel = { r, c }; ui.inspect = p.id; SND.play('tick'); } }
    else if (ui.deploySel.r === r && ui.deploySel.c === c) ui.deploySel = null;
    else { Engine.swapInZone(g, 'player', ui.deploySel, { r, c }); ui.deploySel = null; SND.play('move'); }
    render();
  }

  /* ---------- Fight: battle ---------- */
  function onCell(r, c) {
    const g = game();
    if (!g || inLineup() || ui.woke) return;   // the board is empty until the lineup is locked; a master's banner holds it
    // Engineer's Kit works on squares, shelving and water among them.
    if (ui.fortifyMode && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.lastFight) return fortifyClick(r, c);
    if (Engine.isLake(g, r, c)) {
      if ((g.eyes || []).some(([er, ec]) => er === r && ec === c)) { ui.inspect = 'eye'; render(); }
      return;
    }
    const p = Engine.pieceAt(g, r, c);
    if (g.phase === 'deploy') return deployClick(r, c, p);
    if (ui.lastFight || g.phase === 'over' || ui.busy || g.turn !== 'player') { if (p) ui.inspect = p.id; return render(); }
    if (ui.prodMode) return prodClick(p);
    if (ui.surveyMode) return surveyClick(p);
    if (ui.dispatchMode) return dispatchClick(p);
    if (ui.tradeMode) return tradeClick(p);
    if (ui.sleightMode) {
      const ok = Engine.sleightPieces(g, 'player');
      if (!p || !ok.includes(p)) { ui.sleightMode = false; ui.sleightFirst = null; return render(); }
      if (!ui.sleightFirst) { ui.sleightFirst = p.id; return render(); }
      const [x, y] = [ui.sleightFirst, p.id].sort();
      const ev = x !== y && Run.useAction(run, 'sleight', { a: x, b: y });
      if (ev) {
        const a = byId(ui.sleightFirst), e = Engine.firedFor(ev, 'player').find(f => f.rule === 'sleight');
        setReport([firedLine(e, `Sleight of hand: your ${nm('player', a.type)} and ${nm('player', p.type)} trade places. The horrors saw nothing.`)]);
        ruleTips(Engine.firedFor(ev, 'player')); SND.play('shuffle');
      }
      ui.sleightMode = false; ui.sleightFirst = null;
      return render();
    }
    if (ui.sel) {
      const moves = Engine.movesFor(g, byId(ui.sel));
      const mv = moves.find(m => m.r === r && m.c === c);
      if (mv) return playerMove(mv);
    }
    if (p && p.owner === 'player') {
      ui.inspect = p.id;
      const can = Engine.movesFor(g, p).length > 0;
      ui.sel = ui.sel === p.id ? null : can ? p.id : null;
      if (ui.sel) SND.play('tick');
    } else if (p) ui.inspect = p.id;
    else ui.sel = null;
    render();
  }

  /* Vengeance's avengers on the turn it is live for you (none once one has moved or an extra move is pending). */
  function avengersNow(g) {
    const v = g.memo && g.memo.player && g.memo.player.vengeance;
    if (!v || v.on !== ((g.moves && g.moves.player) || 0) || (g.extra && g.extra.player)) return [];
    // The memo lists every piece that stood beside the officer (so it tells nothing of their kinds); you know your
    // own, so only those that can move are lit.
    return v.among.filter(id => { const p = byId(id); return p && p.alive && Engine.INFO[p.type].mover; });
  }

  /* Trade (I; Counterintelligence, roguelike pass 5): pick the piece to trade (a revealed piece of yours), then its
   * partner (where each source allows: C.TRADE_HINT); then Trade or Feint (buttons under the bar, I and V). Anything else cancels. Free of the turn. */
  const tradeTargets = () => Engine.ACTIONS.trade.targets(Engine.viewFor(game(), 'player'), 'player');
  function tradeClick(p) {
    const ts = tradeTargets();
    if (p && p.owner === 'player' && ts.some(t => t.a === p.id)) { ui.tradeA = p.id; ui.tradeB = null; ui.inspect = p.id; SND.play('tick'); return render(); }
    if (p && ui.tradeA && ts.some(t => t.a === ui.tradeA && t.b === p.id)) { ui.tradeB = p.id; ui.inspect = p.id; SND.play('tick'); return render(); }
    ui.tradeMode = false; ui.tradeA = null; ui.tradeB = null;
    return render();
  }
  function tradeGo(swap) {
    // When two sources offer the same pair (Counterintelligence and Shell Game), the one with no count is used.
    const t = ui.tradeA && ui.tradeB ? Engine.tradePick(Engine.viewFor(game(), 'player'), 'player', ui.tradeA, ui.tradeB, swap) : null;
    ui.tradeMode = false;
    if (!t) { ui.tradeA = null; ui.tradeB = null; return render(); }
    const a = byId(t.a), b = byId(t.b), at = a.type, bt = b.type;
    const ev = Run.useAction(run, 'trade', t);
    ui.tradeA = null; ui.tradeB = null;
    if (ev) {
      const fired = Engine.firedFor(ev, 'player'), e = fired.find(f => f.rule === t.src);
      setReport([firedLine(e, C.tradeReport(t.src, at, bt, swap))].concat(fired.filter(f => f !== e).map(f => firedLine(f))));
      ruleTips(fired); SND.play('shuffle');
    }
    return render();
  }

  /* Prodding Rod (K): pick the prodder (your 3, or a piece with Forgery-sense; chosen for you when only one can
   * prod), then the hidden horror beside it. Anything else cancels. The prod is your turn. */
  const prodTargets = () => Engine.ACTIONS.prod.targets(Engine.viewFor(game(), 'player'), 'player');
  function prodBy() {
    const ts = prodTargets(), bys = [...new Set(ts.map(t => t.by))];
    return ui.prodBy && bys.indexOf(ui.prodBy) >= 0 ? ui.prodBy : bys.length === 1 ? bys[0] : null;
  }
  function prodClick(p) {
    const ts = prodTargets(), by = prodBy();
    if (p && p.owner === 'player' && ts.some(t => t.by === p.id)) { ui.prodBy = p.id; ui.inspect = p.id; SND.play('tick'); return render(); }
    const pick = p && ts.filter(t => t.at === p.id && (!by || t.by === by));
    if (!pick || pick.length !== 1) { ui.prodMode = false; ui.prodBy = null; return render(); }
    ui.prodMode = false; ui.prodBy = null; ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, 'prod', pick[0]);
    if (!ev) return render();
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; setTimeout(() => enemyTurn(t), 900); }
  }

  /* Deep Reconnaissance (Y): the 3 that surveys (chosen for you when only one can), then the turn passes. */
  const surveyBys = () => { const g = game(); return Engine.canAction(g, 'player', 'survey') ? Engine.ACTIONS.survey.targets(Engine.viewFor(g, 'player'), 'player') : []; };
  function survey(id) {
    ui.surveyMode = false; ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, 'survey', id);
    if (!ev) return render();
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; setTimeout(() => enemyTurn(t), 900); }
  }
  function surveyClick(p) {
    if (p && surveyBys().indexOf(p.id) >= 0) return survey(p.id);
    ui.surveyMode = false;
    return render();
  }
  /* Engineer's Kit (J): the 3 that works (chosen for you when only one can), then a lit square beside it: an empty one
   * takes a barricade, shelving, water or a barricade is cleared. The turn passes. Anything else cancels. */
  const fortifyTargets = () => { const g = game(); return Engine.canAction(g, 'player', 'fortify') ? Engine.ACTIONS.fortify.targets(Engine.viewFor(g, 'player'), 'player') : []; };
  function fortifyBy() {
    const bys = [...new Set(fortifyTargets().map(t => t.by))];
    return ui.fortifyBy && bys.indexOf(ui.fortifyBy) >= 0 ? ui.fortifyBy : bys.length === 1 ? bys[0] : null;
  }
  function fortifyClick(r, c) {
    const g = game(), ts = fortifyTargets(), by = fortifyBy(), p = Engine.pieceAt(g, r, c);
    if (p && p.owner === 'player' && ts.some(t => t.by === p.id)) { ui.fortifyBy = p.id; ui.inspect = p.id; SND.play('tick'); return render(); }
    const pick = by && ts.find(t => t.by === by && t.r === r && t.c === c);
    ui.fortifyMode = false; ui.fortifyBy = null;
    if (!pick) return render();
    ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, 'fortify', pick);
    if (!ev) return render();
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; setTimeout(() => enemyTurn(t), 900); }
  }
  /* Last Dispatch (U): the hidden horrors the fallen runner's word may show are lit; one is picked, for its sanity.
   * Free of the turn. */
  const dispatchTargets = () => { const g = game(); return Engine.canAction(g, 'player', 'dispatch') ? Engine.ACTIONS.dispatch.targets(Engine.viewFor(g, 'player'), 'player') : []; };
  function dispatchClick(p) {
    const t = p && dispatchTargets().find(x => x.at === p.id);
    ui.dispatchMode = false;
    if (!t) return render();
    const before = snapshot();
    const ev = Run.useAction(run, 'dispatch', t);
    if (!ev) return render();
    ui.inspect = p.id;
    handleEvent(ev, before, '');
  }

  function playerMove(mv) {
    const g = game();
    const me = byId(mv.pieceId);
    let note = '';
    if (mv.attack && deduceMode() === 'odds') {
      const q = byId(mv.attack);
      if (!q.revealed) note = ` (You had ${pct(Deduce.attackOdds(me.type, Deduce.distOf(playerBelief(), q), oddsOpts(me, q)).win)} to win.)`;
    }
    const before = snapshot();
    const ev = Run.playerMove(run, mv);
    ui.sel = null;
    // A second move armed for one piece (Vengeance's avenger), or free for the same piece (Forced March): it stays
    // picked, so the next click is its move.
    const ex = g.phase === 'battle' && g.turn === 'player' && g.extra && g.extra.player;
    if (ex && ex.armed) {
      const keep = ex.lock && ex.lock.only ? ex.lock.only : ex.lock == null && ex.src === 'forward' ? mv.pieceId : null;
      const kp = keep && byId(keep);
      if (kp && kp.alive && Engine.movesFor(g, kp).length) ui.sel = keep;
    }
    // Forward!'s first move does not end the turn: the turn is still yours.
    if (g.phase === 'battle' && g.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, note);
    if (g.phase === 'battle' && g.turn === 'enemy' && !ui.woke) {
      const t = ++fightToken;
      setTimeout(() => enemyTurn(t), ev.attack ? 1350 : 600);
    }
  }

  function enemyTurn(t) {
    const g = run && run.fight && run.fight.game;
    if (t !== fightToken || !g || g.phase !== 'battle' || g.turn !== 'enemy') return;
    const before = snapshot();
    const ev = Run.enemyMove(run);
    // Forward!'s first move does not use the turn, so the horrors may still have their move to make.
    const again = g.phase === 'battle' && g.turn === 'enemy';
    ui.busy = again;
    handleEvent(ev, before, '');
    if (again && !ui.woke) setTimeout(() => enemyTurn(t), 1100);
  }

  function snapshot() {
    const g = game();
    return { revealed: new Set(g.pieces.filter(p => p.revealed).map(p => p.id)), alive: new Set(g.pieces.filter(p => p.alive).map(p => p.id)) };
  }

  /* ---------- The one-line report (docs/ROGUELIKE.md 3.9) ----------
   * A move's sentences, each { text, kind, cls, icon, rule }, in order of importance (C.orderReport: a reveal,
   * then a fact, then the rest). The line above the board shows the first, with the rule's icon if it has one,
   * and "+n more"; pointing at the line, tapping it or L opens the move's whole list in the details-card slot
   * beside the board. There is no history: what a firing taught stays on the pieces' cards. The report is saved
   * on run.fight.report, so a reload shows it. */
  const line = (text, kind, cls, extra) => Object.assign({ text, kind: kind || 'other', cls: cls || '' }, extra || {});
  function setReport(items, head) {
    items = C.orderReport((items || []).filter(it => it && it.text));
    ui.report = { items, cls: items.length ? items[0].cls : '', head: head || 'This move' };
    if (run && run.fight) run.fight.report = ui.report;
    if (tipFrom && tipFrom.key === 'report' && tipFrom.src !== 'hover') hideTip();
  }
  const say = (text, cls) => setReport([line(text, 'other', cls)]);
  /* A rule firing as a report line, in the rule's colour with its icon (a relic of yours that carries it, or the
   * rule's own). text: a fuller sentence the screen already has, in place of Content.FIRED's. */
  function firedLine(e, text) {
    if (!e) return text ? line(text, 'other', 'rule') : null;
    return line(text || C.firedText(e, 'player', game()), C.firedKind(e), 'rule', { icon: C.ruleIcon(e.rule, e.side, run && run.relics), rule: e.rule });
  }
  // The coach explains each rule the first time it fires, whichever side holds it.
  function ruleTips(fired) {
    if (!run || run.mode !== 'run') return;
    for (const e of fired || []) if (!(e.data && (e.data.tooDeep || e.data.refused))) tip('rule_' + e.rule);
  }

  /* How a master's shuffle is told: the dream shifts for the floor VI masters, the shelves for the others. */
  function shuffleWords() {
    const boss = (run && run.fight && run.fight.boss) || (ui.lastFight && ui.lastFight.boss);
    return boss === 'curator' ? 'The Tall Curator puts its shelves in order' : boss === 'lodger' ? 'The Lodger moves its things about'
      : boss === 'unpicker' ? 'The Unpicker unpicks its own and sews them again' : 'The dream shifts';
  }
  /* What the Eye, the Vigil, the Restorer and the Mourner did this move, as report lines. */
  function twistLines(ev) {
    const out = [], add = (text, kind) => out.push(line(text, kind || 'reveal', 'eld'));
    const name = id => Array.isArray(id) ? id.map(name).join(' and ') : (p => (p ? pl('player', p.type) : 'piece'))(byId(id));
    if (ev.eyeSeen && ev.eyeSeen.length) add(`The Eye in the Wall sees your ${ev.eyeSeen.map(name).join(' and ')}.`);
    const boss = (run && run.fight && run.fight.boss) || (ui.lastFight && ui.lastFight.boss);
    const know = Array.isArray(ev.called) && ev.called.length > 1 ? 'them' : 'it';
    if (ev.called) add(boss === 'sleeper' ? `The Sleeper dreams your ${name(ev.called)} true: the horrors know ${know} now.`
      : boss === 'unpicker' ? `The Unpicker pulls a thread, and your ${name(ev.called)} ${know === 'it' ? 'comes' : 'come'} undone before the horrors.`
      : boss === 'mourner' ? `The Mourner turns her face to you, and knows your ${name(ev.called)} now.`
      : `The Vigil calls its singers, and the hymn finds your ${name(ev.called)}: the horrors know ${know} now.`);
    const lamp = boss === 'mothmother' ? 'The moths go round with their lamp' : boss === 'mare' ? 'The Mare opens its eyes in the dark' : 'The Watchman’s lamp goes round';
    if (ev.lamped && ev.lamped.length) add(`${lamp}, and it finds your ${ev.lamped.map(name).join(' and ')}.`);
    else if (ev.lamped) add(`${lamp}, and finds nothing of yours still hidden.`, 'other');
    if (ev.followed) add(`The Follower comes on a step behind, and the horrors know your ${name(ev.followed)} now.`);
    if (ev.moths) add(`Moths come to the light, and they settle on your ${name(ev.moths)}.`);
    if (ev.litCorner) { const q = byId(ev.litCorner); add(`A candle at the corner of your chalk shows it: ${q ? articleFor(nm('enemy', q.type)) + ' ' + pl('enemy', q.type) : 'a horror'}.`); }
    if (ev.tide) add('The tide turns. Both books lie open now, the horrors’ and yours, and every piece on the board knows where they are.');
    if (ev.mended) add(boss === 'unpicker' ? 'The Unpicker stitches up one of its fallen and sets it back, face down, among its own.'
      : boss === 'lodger' ? 'The Lodger brings one of its fallen back up the stair and sets it, face down, among its own.'
      : 'The Restorer’s key turns: a fallen horror is rebound and set back, face down, among its own.', 'other');
    if (ev.grief) add(`${boss === 'mare' ? 'The Mare' : 'The Mourner'} feels it, and knows your ${name(ev.grief)} now.`);
    return out;
  }
  // What decided a clash beyond rank, named (Content.clashBy on ev.attack.by): tie rules, exceptions, abilities.
  function clashByLines(ev) {
    const f = (run && run.fight) || ui.lastFight || {};
    return C.clashBy(ev.attack.by, { attSide: ev.side, result: ev.attack.result, attType: ev.type, defType: ev.attack.defType, observer: 'player',
      relics: run && run.mode === 'run' ? run.relics : [], startId: run && run.startId, bossId: f.boss });
  }

  function handleEvent(ev, before, note) {
    const g = game();
    ui.flips = g.pieces.filter(p => p.alive && p.revealed && !before.revealed.has(p.id)).map(p => p.id);
    ui.ghosts = g.pieces.filter(p => !p.alive && before.alive.has(p.id)).map(p => ({ r: p.r, c: p.c, side: p.owner, type: p.type }));
    ui.clashAt = ev.attack ? ev.to : null;
    ui.arrive = !ev.attack && !ev.action ? ev.pieceId : null;
    const fired = Engine.firedFor(ev, 'player');
    const items = [];
    if (ev.action) { /* an action (Prod): its firings say it all */ }
    else if (ev.attack) {
      // A draw-back is told by the clash itself; the line carries the rule's icon (the Lantern, say).
      const { text, cls } = describeClash(ev), by = clashByLines(ev), w = fired.find(e => e.data && e.data.kind === 'withdraw');
      items.push(line([text, ...by].join(' ') + note, 'reveal', cls, w ? { icon: C.ruleIcon(w.rule, w.side, run.relics), rule: w.rule } : null));
    } else {
      const taught = ev.side === 'enemy' && !ev.wasRevealed && (ev.far || ev.firstMove) && deduceMode() !== 'off';
      items.push(line(describeMove(ev) + note, taught ? 'fact' : 'other'));
    }
    for (const n of ev.notes) {
      const p = byId(n.id);
      if (n.kind !== 'maskBroken' || n.why === 'fight' || !p || p.owner !== 'player') continue;
      items.push(line(n.why === 'move' ? `Your ${nm('player', p.type)} moved in a way its disguise couldn’t, and the disguise is gone.` : 'The horrors have seen the real thing: your disguise is exposed.', 'reveal', 'bad'));
    }
    if (ev.ambush) items.push(line(`Ambush! +${ev.ambush.silver} silver${ev.ambush.sanity ? `, +${ev.ambush.sanity} sanity` : ''}.`, 'other', 'good'));
    if (ev.deathSilver) items.push(line(`+${ev.deathSilver} silver for the fallen.`, 'other'));
    if (ev.steelSpent) items.push(line(C.steelSpentText(ev.steelSpent, ev.steelBy), 'other', 'rule', { icon: 'i_steel', rule: 'steel' }));
    const burst = (ev.shuffled ? [line(`${shuffleWords()}: its hidden horrors have traded places, and your notes on them are void.`, 'fact', 'eld')] : []).concat(twistLines(ev));
    items.push(...burst);
    for (const e of fired) if (!(e.data && e.data.kind === 'withdraw' && !e.data.tooDeep)) items.push(firedLine(e));
    setReport(items);
    ui.fresh = true;
    if (run.mode === 'run') {
      ruleTips(fired);
      if (ev.attack && ev.side === 'player' && !ev.attack.defWasRevealed) tip('reveal');
      if (ev.attack && ev.attack.defType === 'mine' && ev.side === 'player') tip('trap');
      if (ev.attack && (ev.attack.by || []).indexOf('pincer') >= 0) tip('rule_pincer');
      // Soft Shoes: a 1's two-square move, or any two-square move by a side that holds it, read as "a runner or a 1".
      if (ev.far && !ev.attack && Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]) === 2 && g.mods[ev.side].softShoes) tip('rule_softShoes');
      if (ev.side === 'enemy' && !ev.attack && !ev.wasRevealed && ev.firstMove) tip('moved');
      if (g.pieces.some(p => p.owner === 'player' && !p.alive && p.type !== 'banner') && g.phase === 'battle') tip('fallen');
    }
    if (ev.attack) {
      const r = ev.attack.result, mine = ev.side === 'player';
      if (ev.attack.defType === 'mine' && r !== 'attacker') SND.play('boom');
      else if (r === 'both') SND.play('trade');
      else if ((r === 'attacker' || r === 'capture') === mine) SND.play('win');
      else SND.play('lose');
    } else SND.play(ev.action ? 'select' : 'move');
    if (ui.flips.some(id => byId(id).owner === 'enemy') && !ev.attack) setTimeout(() => SND.play('reveal'), 120);
    if (ev.ambush) { bigText('Ambush!'); setTimeout(() => SND.play('ambush'), 250); }
    if (ev.called || ev.mended || ev.grief || ev.followed || ev.moths || ev.litCorner || (ev.lamped && ev.lamped.length) || (ev.eyeSeen && ev.eyeSeen.length)) setTimeout(() => SND.play('gaze'), 300);
    if (ev.tide) { bigText('The tide turns', 'eld'); setTimeout(() => SND.play('reveal'), 200); }
    if (ev.shuffled && !ev.woke) { bigText('It shifts', 'eld'); SND.play('shuffle'); }
    // A master wakes: the fight stops on its banner until it is read (Enter, or the button).
    if (ev.woke && run.fight && run.fight.boss) {
      ui.woke = { boss: run.fight.boss, burst: ev.woke.burst, lines: burst.map(it => it.text).slice(0, 3) };
      setTimeout(() => SND.play('reveal'), 150);
      if (ev.shuffled) SND.play('shuffle');
      tip('rule_wake');
    }
    if (ev.sanityLoss) floatSanity(-ev.sanityLoss);
    if (ev.ambush && ev.ambush.sanity) setTimeout(() => floatSanity(ev.ambush.sanity), 400);
    if (ui.inspect && ui.inspect !== 'eye' && !(byId(ui.inspect) || {}).alive) ui.inspect = null;
    if (g.phase === 'over') finishFight();
    render();
    impact(ev);
    ui.flips = []; ui.ghosts = []; ui.clashAt = null; ui.fresh = false; ui.arrive = null;
  }

  function finishFight() {
    const g = game();
    ui.busy = false;
    const f = run.fight;
    const summary = Run.endFight(run);
    ui.woke = null;
    ui.lastFight = { game: g, name: f.name, kind: f.kind, boss: f.boss };
    ui.summary = summary;
    ui.showEnd = true;
    setTimeout(() => SND.play(summary.won ? 'victory' : 'defeat'), 500);
    if (run.mode === 'run' && run.screen === 'over') recordRunEnd();
  }

  function recordRunEnd() {
    const o = run.over;
    if (!o || o.recorded) return;
    o.recorded = true;
    const before = Object.keys(C.STARTS).filter(id => id !== 'library' && partyOpen(id));
    meta.bestAct = Math.max(meta.bestAct || 1, o.act);
    if (o.act >= 3) meta.unlocked.deep = true;
    if (o.won) { meta.wins++; meta.unlocked.win = true; meta.depth = Math.max(meta.depth || 0, Math.min(C.DEPTHS.length, (run.depth || 0) + 1)); }
    run.newlyOpen = Object.keys(C.STARTS).filter(id => id !== 'library' && partyOpen(id) && before.indexOf(id) < 0);
    saveMeta();
    store.del('facedown.run');
  }

  /* ---------- Words ---------- */
  function articleFor(word) { return /^[AEIOU]/.test(word) ? 'an' : 'a'; }
  function describeMove(ev) {
    const from = sq(ev.from), to = sq(ev.to);
    if (ev.side === 'player') return `You moved your ${pl('player', ev.type)} ${from} → ${to}.`;
    if (ev.wasRevealed) return `The ${pl('enemy', ev.type)} moved ${from} → ${to}.`;
    const help = deduceMode() !== 'off';
    if (ev.far) {
      // Soft Shoes on their side: a two-square move may be one of their 1s as well (Engine.farTypes).
      const span = Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]), g = game();
      const also = Object.keys(Engine.farTypes(g && g.mods.enemy)).filter(t => Engine.farTypes(g.mods.enemy)[t] >= span);
      return `A hidden horror flew ${from} → ${to}.` + (help ? ` Only a ${E('runner')}${also.length ? ' or ' + also.map(E).join(' or ') : ''} can do that.` : '');
    }
    if (ev.firstMove) return `A hidden horror stirs for the first time, ${from} → ${to}.` + (help ? ` It can’t be a ${E('mine')} or the ${E('banner')}.` : '');
    return `A hidden horror moved ${from} → ${to}.`;
  }
  function describeClash(ev) {
    const A = ev.type, D = ev.attack.defType, r = ev.attack.result, at = sq(ev.to);
    const martyr = r === 'both' && (INFO[A].martyr || INFO[D].martyr) && A !== D;
    if (ev.side === 'player') {
      const what = ev.attack.defWasRevealed ? `the ${pl('enemy', D)}` : `it was ${articleFor(nm('enemy', D))} ${pl('enemy', D)}`;
      const lead = `Your ${pl('player', A)} attacked ${at}: ${what}.`;
      if (r === 'capture') return { text: `Your ${pl('player', A)} seized the ${E('banner')} on ${at}.`, cls: 'good' };
      if (r === 'withdrew') return { text: `${lead} Your ${nm('player', A)} would have lost, and draws back${ev.attack.bySteel ? ' on your Steel' : ev.attack.byLantern ? ' by the Lantern' : ''}. Both are revealed.`, cls: 'eld' };
      if (r === 'attacker' && D === 'mine') return { text: `Your ${pl('player', A)} knows a forgery: the ${E('mine')} on ${at} is unmade.`, cls: 'good' };
      if (D === 'mine') return { text: `Your ${pl('player', A)} reached for a ${E('mine')} on ${at}${martyr ? ', and took it down with her' : '. Its bite was the end of it'}.`, cls: martyr ? 'warn' : 'bad' };
      if (r === 'attacker') return { text: `${lead} It’s destroyed.`, cls: 'good' };
      if (r === 'defender') return { text: `${lead} Your ${nm('player', A)} was destroyed.`, cls: 'bad' };
      return { text: `${lead} ${martyr ? (INFO[A].martyr ? `Your ${P('martyr')} takes it down with her, singing.` : 'It drags your piece down into the water with it.') : 'Both destroyed.'}`, cls: 'warn' };
    }
    const who = ev.wasRevealed ? `The ${pl('enemy', A)}` : 'A hidden horror';
    const was = ev.wasRevealed ? '' : ` It was ${articleFor(nm('enemy', A))} ${pl('enemy', A)}.`;
    if (r === 'capture') return { text: `${who} took your ${P('banner')} on ${at}.${was}`, cls: 'bad' };
    if (r === 'withdrew') return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} It would have lost, and draws back. Both are revealed.`, cls: 'eld' };
    if (r === 'attacker' && D === 'mine') return { text: `${who} went round your ${P('mine')} on ${at} by the corners.${was}`, cls: 'bad' };
    if (r === 'attacker') return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} Your ${nm('player', D)} was destroyed.`, cls: 'bad' };
    if (D === 'mine') return { text: `${who} stepped on your ${P('mine')} on ${at} and was held there for good.${was}`, cls: 'good' };
    if (r === 'defender') return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} Your ${nm('player', D)} held and destroyed it.`, cls: 'good' };
    return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} Both destroyed.`, cls: 'warn' };
  }
  function endTitle(g) {
    const w = g.winner, r = g.reason;
    const title = w === 'player' ? 'Victory' : w === 'enemy' ? 'Defeat' : 'Stalemate';
    let reason = '';
    if (r === 'banner') reason = w === 'player' ? `You seized the ${E('banner')}.` : `The horrors took your ${P('banner')}.`;
    else if (r === 'climb') reason = 'The Climber reached the stair, and went on up toward the town.';
    else if (r === 'movers') reason = w === 'player' ? 'Nothing that can move is left on their side.' : w === 'enemy' ? 'None of your pieces can move.' : 'Neither side has anything left that can move.';
    else if (r === 'stuck') reason = w === 'player' ? 'The horrors have nowhere left to go.' : 'You have no legal move left.';
    else if (r === 'turns') reason = `Dawn breaks after ${g.maxTurns} turns. ` + (w === 'player' ? 'More of your strength is still standing than of theirs.' : w === 'enemy' ? 'More of their strength is still standing than of yours.' : 'Both sides have the same share of their strength left.');
    return { title, reason };
  }

  /* ---------- Spectacle ---------- */
  /* An attack lands: the arena shudders, sparks fly from the square in the outcome's colour, and a word says
   * how it went for you. The game state is already updated; this only plays over it. */
  const SPARK = { good: ['#8fc26a', '#c7e88a', '#ece3c8'], bad: ['#ef7b72', '#c23a40', '#ece3c8'], warn: ['#ffd27a', '#f2a93b', '#ece3c8'], eld: ['#e0a0e8', '#a04fae', '#ece3c8'] };
  function impact(ev) {
    if (reduced || !ev || !ev.attack || !ev.to) return;
    const cell = document.querySelector(`.cell[data-r="${ev.to[0]}"][data-c="${ev.to[1]}"]`);
    const board = cell && cell.closest('.board');
    if (!board) return;
    const r = ev.attack.result, mine = ev.side === 'player';
    const won = (r === 'attacker' || r === 'capture') === mine;
    let word, cls;
    if (r === 'withdrew') { word = 'Drawn back'; cls = 'eld'; }
    else if (r === 'both') { word = 'Both fall'; cls = 'warn'; }
    else if (r === 'capture') { word = mine ? 'Seized!' : 'Taken!'; cls = mine ? 'good' : 'bad'; }
    else if (ev.attack.defType === 'mine' && r !== 'attacker') { word = 'Trapped'; cls = mine ? 'bad' : 'good'; }
    else if (won) { word = mine ? 'Destroyed' : 'Held'; cls = 'good'; }
    else { word = 'Lost'; cls = 'bad'; }
    const x = cell.offsetLeft + cell.offsetWidth / 2, y = cell.offsetTop + cell.offsetHeight / 2;
    const add = el => { board.append(el); setTimeout(() => el.remove(), 1100); };
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4, d = 20 + Math.random() * cell.offsetWidth * 0.5;
      const el = document.createElement('span');
      el.className = 'spark';
      const sz = i % 3 === 0 ? 8 : 4;
      el.style.cssText = `width:${sz}px;height:${sz}px;left:${Math.round(x / 2) * 2}px;top:${Math.round(y / 2) * 2}px;background:${SPARK[cls][i % 3]};--dx:${Math.round(Math.cos(a) * d / 4) * 4}px;--dy:${Math.round((Math.sin(a) * d - 16) / 4) * 4}px`;
      add(el);
    }
    const w = document.createElement('span');
    w.className = 'impact ' + cls; w.textContent = word;
    w.style.left = Math.round(x) + 'px'; w.style.top = Math.round(cell.offsetTop) + 'px';
    add(w);
    const arena = board.closest('.arena');
    if (arena) { arena.classList.remove('shake'); void arena.offsetWidth; arena.classList.add('shake'); setTimeout(() => arena.classList.remove('shake'), 320); }
  }
  function bigText(t, cls) {
    if (reduced) return;
    const el = document.createElement('div');
    el.className = 'bigtext ' + (cls || ''); el.textContent = t;
    document.body.append(el);
    setTimeout(() => el.remove(), 1500);
  }
  function floatSanity(d) {
    if (!d || !run || run.mode !== 'run') return;
    if (d < 0) SND.play('sanity');
    setTimeout(() => {
      const bar = $('#sanbar');
      if (!bar) return;
      bar.classList.remove('hit'); void bar.offsetWidth; bar.classList.add('hit');
      if (reduced) return;
      const r = bar.getBoundingClientRect();
      const el = document.createElement('div');
      el.className = 'floater ' + (d < 0 ? 'eldt' : 'good');
      el.textContent = (d > 0 ? '+' : '') + d + ' sanity';
      el.style.left = Math.max(8, r.left + r.width / 2 - 50) + 'px'; el.style.top = (r.bottom + 4) + 'px';
      document.body.append(el);
      setTimeout(() => el.remove(), 1300);
    }, 30);
  }

  /* ---------- Rendering: shell ---------- */
  let screenKey = '', enterTimer = 0;
  function render() {
    const root = $('#screen');
    let html = '';
    if (page === 'starts') html = renderStarts();
    else if (page === 'title' || !run) html = renderTitle();
    else {
      if (run.mode === 'run') html += renderHud();
      else html += `<header class="box hud"><div class="act">Quick skirmish<small>One fight, no descent</small></div><div></div><div class="menu"><button type="button" class="btn ghost" data-act="howto">Rules</button><button type="button" class="btn ghost" data-act="menu">Menu</button></div></header>`;
      if (tab === 'army' && run.mode === 'run') html += renderArmy();
      else if (ui.lastFight || run.screen === 'fight') html += renderFight();
      else if (run.screen === 'map') html += renderMap();
      else if (run.screen === 'reward') html += renderReward();
      else if (run.screen === 'find') html += renderFind();
      else if (run.screen === 'recruit') html += renderRecruit();
      else if (run.screen === 'shop') html += renderShop();
      else if (run.screen === 'camp') html += renderCamp();
      else if (run.screen === 'stair') html += renderStair();
      else if (run.screen === 'event') html += renderEvent();
      else if (run.screen === 'over') html += renderOver();
    }
    root.innerHTML = html;
    // A new screen arrives: its panels rise into place in a few steps (not on every redraw).
    const key = `${page}:${run ? run.screen : ''}:${ui.lastFight ? 'f' : ''}:${tab}`;
    if (key !== screenKey) {
      screenKey = key;
      root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter');
      clearTimeout(enterTimer); enterTimer = setTimeout(() => root.classList.remove('enter'), 360);
    }
    document.body.classList.toggle('madness', mad());
    // The map and the board fill the window; the other panels fit round them.
    document.body.classList.toggle('fit', page === 'run' && !!run && !(tab === 'army' && run.mode === 'run') && (!!ui.lastFight || run.screen === 'fight' || run.screen === 'map'));
    renderModal();
    drawPaths();
    assignKeys();
    saveRun();
    refreshTip();
  }
  // What the main tab is called on each screen.
  const SCREEN_TAB = { stair: 'Stair', fight: 'Fight', map: 'Map', reward: 'Spoils', recruit: 'Recruit', shop: 'Trader', camp: 'Rest', event: 'Event', over: 'Descent' };
  function tabsHtml() {
    const main = ui.lastFight ? 'Fight' : SCREEN_TAB[run.screen] || 'Map';
    const t = (id, label) => tab === id ? `<span class="tab on" role="tab" aria-selected="true">${label}</span>`
      : `<button type="button" class="tab" role="tab" aria-selected="false" data-act="tab" data-id="${id}">${label}</button>`;
    return `<div class="tabs" role="tablist" aria-label="View">${t('game', main)}${t('army', 'Army')}</div>`;
  }

  // A counter that changed since the last frame rolls to its new value.
  const lastNum = {};
  function rolled(key, v) { const was = lastNum[key]; lastNum[key] = v; return was != null && was !== v ? 'roll' : ''; }
  function renderHud() {
    const act = C.ACTS[run.act - 1];
    const frac = Math.max(0, run.sanity / run.maxSanity);
    return `<header class="box hud tabbed">
      <div class="act">Floor ${ROMAN[run.act - 1]}${run.depth ? ` <span class="depth-tag">Depth ${run.depth}</span>` : ''}<small>${esc(act.name)}</small></div>
      <div class="stats">
        <button type="button" class="stat sanbar ${frac < C.SANITY.shaken ? 'low' : ''}" id="sanbar" data-act="sanity" title="Sanity: seeing horrors, the Eye in the Wall and Steel drain it, and a new floor does not refill it. Under a quarter one of your pieces starts each fight shown; at zero your pencil marks and Steel are gone until you rest.">
          ${spr('i_sanity', '', '✦')}<span class="track"><span class="fill" style="width:${(frac * 100).toFixed(1)}%"></span></span>
          <span class="num ${rolled('sanity', run.sanity)}">${run.sanity}<span class="dim">/${run.maxSanity}</span></span></button>
        <button type="button" class="stat" data-act="sanity" title="Silver">${spr('i_silver', '', '$')}<span class="num ${rolled('silver', run.silver)}">${run.silver}</span></button>
        ${run.parts != null && C.STARTS[run.startId].run.parts ? `<span class="stat" title="Parts, for refits after a won fight">${spr('i_gear', '', 'P')}<span class="num ${rolled('parts', run.parts)}">${run.parts}</span></span>` : ''}
        ${run.rites ? `<span class="stat" title="Rites learned: raisings each fight">${spr('i_rite', '', 'R')}<span class="num">${run.rites + 1}</span></span>` : ''}
        <span class="relics">${run.relics.map(id => `<button type="button" class="relic-btn" data-act="relic" data-id="${id}" title="${esc(C.RELICS[id].name)}">${spr(C.RELICS[id].icon, '', '◆')}</button>`).join('')}</span>
      </div>
      ${tabsHtml()}
      <div class="menu"><button type="button" class="btn ghost" data-act="howto">Rules</button><button type="button" class="btn ghost" data-act="menu">Menu</button></div>
    </header>`;
  }

  /* ---------- Title and party picker ---------- */
  function renderTitle() {
    const saved = store.get('facedown.run', null);
    const canContinue = Run.canResume(saved);
    const oldSave = saved && saved.mode === 'run' && saved.screen !== 'over' && !canContinue;
    return `<section class="title-screen">
      <div class="title-art" aria-hidden="true"><div class="scene"></div></div>
      <h1 class="logo">None of Us<br>May Wake</h1>
      <p class="tagline">A game of hidden ranks, like Stratego, six floors deep. Every piece starts face down: attack to find out what the horrors are, and keep them guessing about yours. Lose a fight and the descent is over.</p>
      <div class="menu-list">
        ${canContinue ? `<button type="button" class="btn" data-act="continue">Resume the descent</button>` : ''}
        <button type="button" class="btn ${canContinue ? 'ghost' : ''}" data-act="starts">Begin a new descent</button>
        <button type="button" class="btn ghost" data-act="quick" data-id="skirmish">Quick skirmish</button>
        <button type="button" class="btn ghost" data-act="howto">How to play</button>
        <button type="button" class="btn ghost" data-act="menu">Settings</button>
      </div>
      ${oldSave ? `<p class="meta-line">${esc(Run.OLD_SAVE)}</p>` : ''}
      <p class="meta-line">${meta.runs ? `Descents: ${meta.runs} · Deepest: Floor ${ROMAN[Math.min(6, meta.bestAct) - 1]} · Came back up: ${meta.wins}${meta.depth ? ` · Depth ${meta.depth} open` : ''}` : 'The service stair is behind the circulation desk.'}</p>
    </section>`;
  }

  function partyOpen(id) {
    const u = C.STARTS[id] && C.STARTS[id].unlock;
    if (!u) return true;
    if (u.floor) return (meta.bestAct || 1) >= u.floor;
    if (u.win) return (meta.wins || 0) > 0;
    return true;
  }
  function unlockText(u) { return u.floor ? `Reach Floor ${ROMAN[u.floor - 1]} to unlock.` : 'Come back up from the Vault to unlock.'; }
  function renderStarts() {
    const ids = Object.keys(C.STARTS).filter(id => id !== 'library');
    const cards = ids.map(id => {
      const s = C.STARTS[id], open = partyOpen(id);
      return `<article class="box start-card ${open ? '' : 'locked'}">
        <h2>${esc(s.name)}</h2>
        <p class="party-short">${esc(s.short)}</p>
        <div class="units">${s.units.slice().sort(byRank).map(t => `<span title="${esc(s.names[t])} (${INFO[t].mover ? INFO[t].rank : esc(rankOf(t).toLowerCase())})">${unitSpr('player', t, '', id)}</span>`).join('')}</div>
        <p><b class="amb">${esc(s.doctrine.name).toUpperCase()}</b> ${esc(s.doctrine.text)}</p>
        <p><b class="eldt">${esc(s.track.name).toUpperCase()}</b> ${esc(s.track.text)}</p>
        <p class="dim">${s.units.length} pieces · ${s.silver} silver · ${s.sanity} sanity</p>
        ${open ? `<button type="button" class="btn" data-act="begin" data-id="${id}">Set out</button>` : `<p class="amb">${unlockText(s.unlock)}</p>`}
      </article>`;
    }).join('');
    const maxD = meta.depth || 0, d = Math.min(meta.depthPick || 0, maxD);
    const depthUi = maxD ? `<section class="box depth-box"><div class="depth-head"><h2>Depth ${d}</h2>
        <span class="row"><button type="button" class="btn ghost" data-act="depth-down" ${d <= 0 ? 'disabled' : ''}>Shallower</button><button type="button" class="btn ghost" data-act="depth-up" ${d >= maxD ? 'disabled' : ''}>Deeper</button></span></div>
        ${d ? `<ol class="depth-rules">${C.DEPTHS.slice(0, d).map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '<p class="muted">The descent as it was first made.</p>'}
        <p class="dim">Each time you come back up from the Vault, the next depth opens.</p></section>` : '';
    return `<section class="screen-head"><h1>Choose your expedition</h1><p>Every party plays the same ranks (${maxRank()} down to 1, traps and the book) but changes one rule of the fight, and grows its own way during the descent.</p></section>
      ${depthUi}<div class="starts">${cards}</div><div class="center"><button type="button" class="btn ghost" data-act="title">Back</button></div>`;
  }

  /* ---------- Map ---------- */
  /* The map's paths, inked in pixels on a canvas at the interface's own scale (2 CSS pixels a pixel):
   * dotted for the ways not taken, solid red for the way you came, brass dashes that march for the ways open. */
  let pathPhase = 0;
  function drawPaths() {
    const cv = document.querySelector('.map canvas.paths');
    if (!cv) return;
    const box = cv.parentElement, U = 2;
    const W = Math.max(1, Math.floor(box.clientWidth / U)), H = Math.max(1, Math.floor(box.clientHeight / U));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    cv.style.width = W * U + 'px'; cv.style.height = H * U + 'px';
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const list = JSON.parse(cv.dataset.paths || '[]');
    const ink = { '': '#5e4c39', done: '#a8323a', open: '#e2b55a' };
    // Ways not taken first, then the way you came, then the open ways on top.
    for (const k of ['', 'done', 'open']) for (const [x1, y1, x2, y2, cls] of list) {
      if (cls !== k) continue;
      let x = Math.round(x1 / 100 * (W - 1)), y = Math.round(y1 / 100 * (H - 1));
      const ex = Math.round(x2 / 100 * (W - 1)), ey = Math.round(y2 / 100 * (H - 1));
      const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1;
      let err = dx + dy, i = 0;
      for (;;) {
        const on = cls === 'done' ? true : cls === 'open' ? ((i + pathPhase) % 6) < 3 : (i % 4) < 2;
        if (on) {
          ctx.fillStyle = ink[cls]; ctx.fillRect(x, y, 1, 1);
          if (cls) { ctx.fillStyle = cls === 'open' ? '#5c3f16' : '#4a1218'; ctx.fillRect(x + 1, y + 1, 1, 1); }
        }
        if (x === ex && y === ey) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x += sx; }
        if (e2 <= dx) { err += dx; y += sy; }
        i++;
      }
    }
  }
  function renderMap() {
    const rows = run.map.rows, n = rows.length;
    const open = Run.availableNodes(run);
    const Y = row => 9 + row / (n - 1) * 80;   // you go down: the first rooms at the top, the master at the bottom
    const X = node => Math.max(9, Math.min(91, node.x * 100));
    const visited = new Set(Run.allNodes(run).filter(x => x.visited).map(x => x.id));
    const boss = C.BOSSES[Run.bossOf(run, run.act)];
    const paths = [];
    let nodes = '';
    for (const row of rows) for (const node of row) {
      for (const id of node.links) {
        const m = Run.nodeById(run, id);
        const cls = visited.has(node.id) && visited.has(id) ? 'done' : run.pos === node.id ? 'open' : '';
        paths.push([X(node), Y(node.row), X(m), Y(m.row), cls]);
      }
      const isOpen = open.indexOf(node.id) >= 0;
      const cls = ['node', node.kind === 'boss' ? 'boss' : '', isOpen ? 'open' : '', visited.has(node.id) ? 'done' : '', run.pos === node.id ? 'here' : '', !isOpen && !visited.has(node.id) ? 'far' : ''].join(' ');
      const info = NODE_INFO[node.kind];
      const icon = node.kind === 'boss' ? spr(boss.sprite, '', '☠') : spr(info.icon, '', info.name[0]);
      const label = node.kind === 'boss' ? boss.name : info.name;
      nodes += `<button type="button" class="${cls}" style="left:${X(node)}%;top:${Y(node.row)}%" ${isOpen ? `data-act="node" data-id="${node.id}"` : 'tabindex="-1" aria-disabled="true"'} title="${esc(label)}">
        <span class="plate">${icon}</span><span class="lbl">${esc(label)}</span></button>`;
    }
    const help = !run.pos ? 'Choose where to begin. Paths lead down to the master of the floor.' : 'Choose your next step.';
    const A = C.ACTS[run.act - 1];
    const came = (run.reinforced || []).map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
    const master = C.BOSSES[Run.bossOf(run, run.act)];
    const intro = run.newFloor ? `<section class="box floor-intro"><h2>Floor ${ROMAN[run.act - 1]}: ${esc(A.name)}</h2>
      <ul class="rules">${(C.FLOOR_RULES[run.act] || []).map(x => `<li>${esc(x)}</li>`).join('')}<li>Its master: <b>${esc(master.name)}</b>. ${esc(Run.masterRules(run, run.act)[0] || '')}</li></ul>
      ${came.length && run.act > 1 ? `<p class="amb">Word went up the stair, and more of the town came down after you: ${came.map(u => `<span data-tip="unit:${u.uid}" tabindex="0" class="tip-word">${articleFor(nm('player', u.type))} ${esc(pl('player', u.type))}</span>`).join(', ')}.</p>` : ''}</section>` : '';
    const r = run.result;
    tip('map');
    const cap = C.CAP;
    return `<div class="map-wrap ${intro || ui.coach ? 'has-top' : ''}">
      ${intro || ui.coach ? `<div class="map-top">${coachBox()}${intro}</div>` : ''}
      <section class="box map-box">
        <div class="map-head"><h2>${intro ? 'The way down' : `Floor ${ROMAN[run.act - 1]}: ${esc(C.ACTS[run.act - 1].name)}`}</h2><span class="muted">${help}</span></div>
        ${ui.outcome ? `<p class="good outcome">${esc(ui.outcome)}</p>` : ''}
        <div class="map"><canvas class="paths" aria-hidden="true" data-paths='${JSON.stringify(paths)}'></canvas>${nodes}</div>
        <div class="legend">${Object.entries(NODE_INFO).filter(([k]) => k !== 'boss').map(([, v]) => `<span>${spr(v.icon, '', v.name[0])}${v.name}</span>`).join('')}</div>
      </section>
      <aside class="side">
        <section class="box"><h2>The master of the floor</h2>
          <div class="insp-head"><span class="tile foe">${spr(boss.sprite, '', '☠')}</span><h3>${esc(boss.name)}</h3></div><ul class="rules">${Run.masterRules(run, run.act).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        </section>
        ${r ? `<section class="box"><h2>Last fight</h2><p class="${r.won ? 'good' : 'bad'}" style="margin:0">${r.won ? 'Won' : 'Lost'}: ${esc(r.name)}${r.retreat ? '. The Witch Bottle broke, and you fell back.' : '.'}</p></section>` : ''}
        <p class="dim party-line">${run.army.length} pieces and the ${esc(P('banner'))}; up to ${cap} take the field. See them in the Army tab.</p>
      </aside></div>`;
  }

  /* ---------- The Army tab: the party, rank by rank, and its relics ---------- */
  function renderArmy() {
    const s = C.STARTS[run.startId];
    const g = run.fight && run.fight.game;
    const bench = (run.fight && run.fight.bench) || [];
    const lu = !!(run.fight && run.fight.stage === 'lineup');
    const status = u => {
      if (lu) return run.fight.lineup.indexOf(u.uid) >= 0 ? 'In the lineup' : 'On the bench';
      if (!g) return '';
      if (bench.indexOf(u.uid) >= 0) return 'In reserve this fight';
      const p = g.pieces.find(x => x.owner === 'player' && x.unit === u.uid);
      return p ? (p.alive ? 'On the board' : 'Fallen this fight') : '';
    };
    const cap = C.CAP;
    // Dismiss (docs/ROGUELIKE.md 4.4): a free choice where the run allows it (a rest site, the trader, a screen that offers pieces).
    const canDismiss = run.army.some(u => !Run.dismissWhy(run, u.uid));
    const types = run.army.map(u => u.type).filter((t, i, a) => a.indexOf(t) === i).sort(byRank);
    const groups = types.map(t => {
      const us = run.army.filter(u => u.type === t).sort((a, b) => b.kills - a.kills);
      return `<section class="box army-type"><div class="insp-head"><span class="tile you">${unitSpr('player', t)}</span><div><h3>${esc(nm('player', t))} <span class="rank-tag">${esc(rankOf(t))}</span></h3><span class="muted">${us.length} in your party</span></div></div>
        <ul class="rules">${C.rules('player', t, g ? g.mods : undefined).map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <div class="army-units">${us.map(u => `<div class="army-unit" data-tip="unit:${u.uid}" tabindex="0"><span class="art">${unitSpr('player', u.type)}</span><span class="who"><b>${esc(pl('player', u.type))}</b>
          <span class="dim">${u.kills ? `${u.kills} kill${u.kills > 1 ? 's' : ''}` : 'No kills yet'}${status(u) ? ' · ' + status(u) : ''}</span>
          ${u.quirks.map(q => `<span class="q-line">${quirkChips([q])} <span class="muted">${esc(C.QUIRKS[q].text)}</span></span>`).join('')}</span></div>`).join('')}</div></section>`;
    }).join('');
    const relics = run.relics.length ? run.relics.map(id => { const r = C.RELICS[id]; return `<article class="box card paper relic-card"><span class="art">${spr(r.icon, '', '◆')}</span><span class="kind">${C.relicKind(r)}</span><h3>${esc(r.name)}</h3><p>${esc(r.text)}</p>${relicNotes(id)}</article>`; }).join('')
      : '<p class="muted">No relics yet.</p>';
    return `<section class="army-view">
      <div class="box army-top"><div><h2>${esc(s.name)}</h2><p class="muted">${run.army.length} piece${run.army.length === 1 ? '' : 's'}, and the ${esc(P('banner'))}. The roster has no limit; up to ${cap} take the field; the lineup you lock stays from fight to fight, and new pieces wait on the bench.</p>
        ${ui.dismissed ? `<p class="good">${esc(ui.dismissed)}</p>` : ''}
        <p class="muted">${canDismiss ? `You can dismiss a piece here: it goes back up the stair, with ${C.DISMISS_SILVER} silver if it has fought. It cannot be undone.` : 'You can dismiss a piece at a rest site, at the trader, or on a screen that offers pieces.'}</p>
        ${canDismiss ? '<div class="row"><button type="button" class="btn ghost small" data-act="dismiss-pick">Dismiss a piece</button></div>' : ''}</div>
        <p><b class="amb">${esc(s.doctrine.name).toUpperCase()}</b> ${esc(s.doctrine.text)}</p>
        <p><b class="eldt">${esc(s.track.name).toUpperCase()}</b> ${esc(s.track.text)}</p></div>
      <h2 class="section">Your pieces, by rank</h2>
      <div class="army-grid">${groups}</div>
      <h2 class="section">Relics</h2>
      <div class="cards">${relics}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="tab-back">Back to the ${esc((ui.lastFight ? 'Fight' : SCREEN_TAB[run.screen] || 'Map').toLowerCase())}</button></div>
    </section>`;
  }

  /* ---------- Fight screen ---------- */
  function renderFight() {
    const g = game();
    const f = ui.lastFight || run.fight;
    const isBoss = f.kind === 'boss';
    const lu = inLineup();
    if (run.mode === 'run' && !ui.lastFight) {
      if (lu) { tip('lineup'); if (run.army.length > C.CAP) tip('roster'); if (isBoss) tip('master'); if (isBoss && C.doctrineLines(g.mods.enemy).length) tip('doctrine'); if (isBoss && g.wake) tip('rule_wake'); }
      else if (g.phase === 'deploy') { tip('deploy'); if (isBoss) tip('master'); if (isBoss && C.doctrineLines(g.mods.enemy).length) tip('doctrine'); if (isBoss && g.wake) tip('rule_wake'); }
      if (g.phase === 'battle') {
        tip('battle');
        if (g.turnCount >= g.maxTurns - 10 && !g.twists.some(t => t.kind === 'timer')) tip('dawn');
        const sel = ui.sel && byId(ui.sel);
        if (sel && sel.type === 'runner') tip('runner');
        if (sel && Engine.movesFor(g, sel).some(m => m.attack)) tip('attack');
      }
      if (mad()) tip('mad');
      if (g.mods && g.mods.player.shaken && (lu || g.phase === 'deploy')) tip('rule_shaken');
    }
    const status = lu ? 'Lineup' : g.phase === 'deploy' ? 'Deploy' : g.phase === 'over' ? endTitle(g).title : ui.busy || g.turn === 'enemy' ? 'The horrors move…' : ui.sel ? `Move your ${nm('player', byId(ui.sel).type)}` : 'Your move';
    const turn = lu ? 'Step 1 of 2' : g.phase === 'deploy' ? `${Engine.armySize(g.armies.player)} vs ${Engine.armySize(g.armies.enemy)} pieces` : `Turn ${g.turnCount}/${g.maxTurns}`;
    const rep = ui.report && ui.report.items ? ui.report : { items: [] };
    const first = rep.items[0], more = rep.items.length - 1;
    const lead = first && first.icon ? `<span class="rep-icon">${spr(first.icon, '', '◆')}</span>` : '<span class="dot"></span>';
    const acts = renderActions();
    // The rules of this fight that are not the usual ones: a master's twists, or the horrors' doctrine.
    // They stay in sight above the board, before deployment and after.
    const wake = isBoss ? C.wakeOf(g, C.BOSSES[f.boss]) : null;
    const rules = isBoss ? C.twistRules(C.BOSSES[f.boss], g.twists, g.maxTurns, g.mods.enemy, wake, run.relics) : C.doctrineLines(g.mods.enemy);
    const ruleCls = x => /^Asleep:/.test(x) ? ' class="asleep"' : /^Awake/.test(x) ? ` class="awake${wake && wake.awake ? ' now' : ''}"` : '';
    // The wake's live counter, beside the turn: what is left before the master wakes, or that it is awake.
    const wakeChip = wake ? `<span class="wake-chip ${wake.awake ? 'on' : ''}" aria-label="${esc(C.wakeCounter(wake))}"><span class="ic" aria-hidden="true"></span>${esc(C.wakeCounter(wake))}</span>` : '';
    return `<div class="fight">
      <div class="fight-top">
        <section class="box fight-bar ${isBoss ? 'boss' : ''}" aria-label="The fight">
          <div class="fight-id">${isBoss ? `<span class="tile foe">${spr(C.BOSSES[f.boss].sprite, '', '☠')}</span>` : ''}<div><span class="name">${esc(f.name)}</span><span class="turn"><span class="st">${esc(status)}</span><span class="tc">${turn}</span>${wakeChip}</span></div></div>
          <div class="report ${first ? first.cls : ''} ${ui.fresh ? 'fresh' : ''}" data-tip="report" tabindex="0" aria-label="What just happened">${lead}<div class="rep-body"><span class="rep-line"><span class="rep-text">${esc(first ? first.text : '')}</span>${more > 0 ? `<button type="button" class="rep-more" data-act="report-more" aria-label="${more} more: show this move’s whole report">+${more} more</button>` : ''}</span><span class="sr" aria-live="polite">${esc(rep.items.map(x => x.text).join(' '))}</span>${acts.hint}</div></div>
          <div class="acts row">${acts.buttons}${ui.lastFight ? '' : `<button type="button" class="btn ghost chip-rules ${rulesOpen(g) ? 'on' : ''}" data-act="rulesin" aria-expanded="${rulesOpen(g)}">Rules in force</button>`}</div>
          ${rules.length ? `<ul class="fight-rules" aria-label="${isBoss ? 'Its rules' : 'The horrors’ rule'}">${rules.map(x => `<li${ruleCls(x)}>${esc(x)}</li>`).join('')}</ul>` : ''}
        </section>
        ${coachBox()}${rulesBox(g, f, isBoss)}${acts.extra}
      </div>
      <section class="arena" aria-label="Board" style="--cols:${g.cols};--rows:${g.rows}"><div class="arena-in">
        ${lu ? lineupRoster('player') : renderRoster('player')}
        <div class="stage"><div class="housing" style="--cols:${g.cols};--rows:${g.rows}">${renderBoard()}${renderWake()}${renderEndcard()}</div></div>
        ${lu ? lineupRoster('enemy') : renderRoster('enemy')}
      </div></section></div>`;
  }

  /* The lineup step's bar and its two rows of chips, the lineup and the bench: a chip moves across when it is
   * tapped (or Enter on the keyboard's cursor). With all places full, a bench piece waits, chosen, for the lineup
   * piece it replaces. No weight or price is shown anywhere: what a piece brings shows in the horrors' column. */
  function lineupChip(u, row, i) {
    const cur = ui.kbd && ui.luCur && ui.luCur.row === row && luCursorUid() === u.uid;
    const ab = (u.quirks || []).filter(q => q !== 'marked');
    const badge = ab.length ? `<span class="pc-badge">${spr('i_star', '', '★')}</span>` : u.quirks.indexOf('marked') >= 0 ? `<span class="pc-badge">${spr('i_seen', '', '◉')}</span>` : '';
    const rk = INFO[u.type].mover ? `<span class="pc-rk">${INFO[u.type].rank}</span>` : '';
    const where = row === 0 ? 'in the lineup: send to the bench' : 'on the bench: take the field';
    return `<button type="button" class="pc you lu-chip ${ui.luSel === u.uid ? 'sel' : ''} ${cur ? 'cursor' : ''}" data-act="lu" data-id="${u.uid}" data-tip="unit:${u.uid}" aria-label="${esc(`Your ${pl('player', u.type)}${unitNote(u) ? ' (' + unitNote(u) + ')' : ''}, ${where}`)}">${unitSpr('player', u.type)}${rk}${badge}</button>`;
  }
  function lineupActions() {
    const f = run.fight, n = f.lineup.length, empty = Math.max(0, C.CAP - n), why = Run.lockWhy(run);
    const line = lineupUnits().sort(byUnit), bench = benchUnits().sort(byUnit);
    let hint = ui.kbd ? 'Arrows choose a piece, Enter moves it across. F locks the lineup.'
      : 'Tap a piece to move it between the lineup and the bench. Lock the lineup, then arrange your pieces.';
    if (ui.luSel) hint = ui.kbd ? 'Enter on a piece in the lineup swaps it out; Esc lets the bench piece go.' : 'Tap a piece in the lineup to swap it out, or the bench piece again to let it go.';
    else if (why) hint = why;
    const bar = `<div class="lu-bar"><b class="lu-count ${rolled('lineup', n)}">Pieces ${n}/${C.CAP}</b>${empty ? `<span class="lu-empty">${numWord(empty)} place${empty > 1 ? 's' : ''} left empty</span>` : '<span class="lu-empty">every place filled</span>'}<span class="lu-host">Horrors: ${esc(hostSummary(hostNow()))}</span></div>`;
    const extra = `<section class="box lineup" aria-label="Who takes the field">${bar}
      <div class="lu-row"><span class="lu-label">Taking the field</span><div class="lu-tray">${line.map((u, i) => lineupChip(u, 0, i)).join('') || '<span class="muted">Nobody yet.</span>'}</div></div>
      <div class="lu-row lu-bench"><span class="lu-label">Bench</span><div class="lu-tray">${bench.map((u, i) => lineupChip(u, 1, i)).join('') || '<span class="muted">Nobody waits on the bench.</span>'}</div></div></section>`;
    return { hint: `<span class="hint ${ui.luSel || why ? 'warn' : ''}">${esc(hint)}</span>`, extra,
      buttons: `<button type="button" class="btn" data-act="lock" ${why ? 'disabled' : ''}>Lock lineup</button>` };
  }
  /* The army columns in the lineup step: yours as the lineup stands, theirs as that lineup would meet them, by rank
   * (their kinds and counts, never their squares: they are not placed until the lineup is locked). */
  function lineupRoster(side) {
    const you = side === 'player', R = ROSTER[side];
    const army = you ? lineupUnits().reduce((a, u) => { a[u.type] = (a[u.type] || 0) + 1; return a; }, { banner: 1 }) : hostNow();
    const before = !you && ui.hostFresh ? ui.hostFresh.before : null;
    const rkTag = t => INFO[t].mover ? `<span class="pc-rk">${INFO[t].rank}</span>` : '';
    const ruled = you ? [] : C.doctrineTypes(game().mods.enemy);
    const groups = TYPES.filter(t => army[t]).sort(byRank).map(t => {
      const n = army[t], fresh = before ? Math.max(0, n - (before[t] || 0)) : 0, name = nm(side, t);
      let chips = '';
      if (you && t !== 'banner') for (const u of lineupUnits().filter(x => x.type === t).sort(byUnit)) chips += `<span class="pc you" data-tip="unit:${u.uid}" tabindex="0" role="img" aria-label="${esc('Your ' + name + ', in the lineup')}">${unitSpr(side, t)}${rkTag(t)}</span>`;
      else for (let i = 0; i < n; i++) chips += `<span class="pc ${R.cls} ${you ? '' : 'hidden'} ${i >= n - fresh ? 'new' : ''}" data-tip="type:${side}:${t}" tabindex="0" role="img" aria-label="${esc(name)}">${unitSpr(side, t)}${rkTag(t)}</span>`;
      const star = ruled.indexOf(t) >= 0 ? '<span class="ruled">✦</span>' : '';
      return `<div class="rg"><div class="rg-head" data-tip="type:${side}:${t}"><span class="rg-rk${INFO[t].mover ? '' : ' word'}">${rankOf(t)}</span><span class="rg-nm">${esc(name)}</span>${star}</div><div class="rg-pcs">${chips}</div></div>`;
    }).join('');
    const total = Object.values(army).reduce((a, b) => a + b, 0);
    const small = you ? `${run.fight.lineup.length} fielded · ${benchUnits().length} on the bench` : `${total} pieces · as this lineup meets them`;
    return `<section class="armycol ${R.cls}" aria-label="${R.label}"><div class="armycol-head"><b>${R.head}</b><small>${small}</small></div>${groups}</section>`;
  }

  /* The Rules in force card (docs/ROGUELIKE.md 3.9): both sides' rules for this fight, under the bar, never over
   * the board. Open while you deploy (on a wide screen); the "Rules in force" chip (T) opens and shuts it. */
  // On a phone the card would push the board off the screen, so there it waits for its button even at deployment.
  // In the lineup step it waits for its button too, so the lineup's rows and the board keep the room.
  const rulesOpen = g => !ui.lastFight && (ui.rules != null ? ui.rules : !inLineup() && g.phase === 'deploy' && window.innerWidth >= 700 && window.innerHeight >= 640);
  function rulesBox(g, f, isBoss) {
    if (!rulesOpen(g)) return '';
    const R = C.rulesInForce({ g, startId: run.mode === 'run' ? run.startId : null, relics: run.relics || [], boss: isBoss ? C.BOSSES[f.boss] : null, act: run.mode === 'run' ? run.act : 0 });
    const li = x => `<li class="rif-${x.kind}">${x.icon ? `<span class="rep-icon">${spr(x.icon, '', '◆')}</span>` : '<span class="dot"></span>'}<span><b>${esc(x.name)}.</b> ${esc(x.text)}</span></li>`;
    const col = (head, list, empty) => `<div class="rif-col"><h3>${head}</h3>${list.length ? `<ul>${list.map(li).join('')}</ul>` : `<p class="muted">${empty}</p>`}</div>`;
    return `<section class="box rules-in-force" aria-label="Rules in force">${col('Yours', R.yours, 'Only the usual rules.')}${col('Theirs', R.theirs, 'Only the usual rules.')}</section>`;
  }

  function renderBoard() {
    const g = game();
    const pb = playerBelief();
    const eb = settings.enemyView && g.phase !== 'deploy' ? enemyBelief() : null;
    const sel = ui.sel ? byId(ui.sel) : null;
    const moves = sel ? Engine.movesFor(g, sel) : [];
    const lm = g.lastMove;
    const ds = ui.deploySel;
    // Prodding Rod: the chosen prodder ringed, the pieces it may prod (or the pieces that may prod) lit.
    let prodLit = null;
    if (ui.prodMode && g.phase === 'battle') {
      const ts = prodTargets(), by = prodBy();
      prodLit = {};
      for (const t of ts) if (!by) prodLit[t.by] = 'can-gaze'; else if (t.by === by) prodLit[t.at] = 'can-attack';
      if (by) prodLit[by] = 'cursor';
    }
    // Trade: the pieces that may trade lit; once one is chosen it is ringed and its partners are lit.
    let tradeLit = null;
    if (ui.tradeMode && g.phase === 'battle' && !ui.lastFight) {
      tradeLit = {};
      for (const t of tradeTargets()) if (!ui.tradeA) tradeLit[t.a] = 'can-gaze'; else if (t.a === ui.tradeA) tradeLit[t.b] = ui.tradeB === t.b ? 'cursor' : 'can-gaze';
      if (ui.tradeA) tradeLit[ui.tradeA] = 'cursor';
    }
    // Scout Report at placement: the horrors that may be picked lit, the picked ones ringed. Survey: the 3s that may
    // survey. Last Dispatch: the horrors the fallen runner's word may show.
    let pickLit = null;
    if (ui.scoutMode && g.phase === 'deploy') {
      pickLit = {};
      for (const id of Engine.ACTIONS.scout.targets(Engine.viewFor(g, 'player'), 'player')) pickLit[id] = 'can-gaze';
    }
    if (g.phase === 'deploy' && g.mods.player.scoutReport) for (const id of Engine.scoutPicks(g, 'player')) (pickLit = pickLit || {})[id] = 'cursor';
    if (ui.surveyMode && g.phase === 'battle') { pickLit = {}; for (const id of surveyBys()) pickLit[id] = 'can-gaze'; }
    if (g.phase === 'battle' && g.turn === 'player' && !ui.lastFight && !ui.sel && !prodLit && !tradeLit && (ui.dispatchMode || dispatchTargets().length)) {
      pickLit = pickLit || {};
      for (const t of dispatchTargets()) pickLit[t.at] = ui.dispatchMode ? 'can-attack' : 'can-gaze';
    }
    // Engineer's Kit: the 3s that may work lit; once one is chosen it is ringed and the squares it may change are lit.
    let fortLit = null, fortSq = null;
    if (ui.fortifyMode && g.phase === 'battle' && !ui.lastFight) {
      const ts = fortifyTargets(), by = fortifyBy();
      fortLit = {};
      if (!by) for (const t of ts) fortLit[t.by] = 'can-gaze';
      else { fortLit[by] = 'cursor'; fortSq = ts.filter(t => t.by === by); }
    }
    // Barricades raised by an Engineer's Kit (either side's): drawn over the floor, and nothing enters them.
    const bars = Engine.barricades(g);
    const isBar = (r, c) => bars.some(([br, bc]) => br === r && bc === c);
    // Vengeance: on the turn it is live, the pieces that may avenge are lit until one has moved.
    const avengers = g.phase === 'battle' && g.turn === 'player' && !ui.sel && !prodLit && !tradeLit ? avengersNow(g) : [];
    const floor = run && run.mode === 'run' ? run.act : 1;
    const FT = (FD.FloorTiles && FD.FloorTiles[floor]) || null;
    const tile = (kind, r, c, n) => FT ? S.url(`t_f${floor}_${kind}_${(r * 7 + c * 3 + (r * c) % 5) % n}`) : S.url(kind === 'floor' ? 't_floor_' + ((r * 7 + c * 3) % 6) : 't_water');
    const isEye = (r, c) => (g.eyes || []).some(([er, ec]) => er === r && ec === c);
    // An Eye is drawn shut under the Hand Mirror (while it is not turned), and once a turned Eye has seen.
    const turner = Engine.eyesTurner(g), open = Engine.openEyes(g);
    const eyeShut = (r, c) => turner ? !open.some(([er, ec]) => er === r && ec === c) : !!g.mods.player.mirror;
    let html = '';
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cls = ['cell'];
        const lake = Engine.isLake(g, r, c);
        let style;
        if (lake && isBar(r, c)) {
          const f = FT ? tile('floor', r, c, FT.floor) : S.url('t_floor_' + ((r * 7 + c * 3 + (r * c) % 5) % 6));
          cls.push('lake', 'barricade');
          style = `--w1:url(${f});--w2:url(${f})`;
        } else if (lake) {
          cls.push('lake');
          // Seawater moves; shelving, brick, salt, iron and flesh keep still.
          const b1 = FT ? tile('block', r, c, FT.block) : S.url('t_water');
          const b2 = floor === 3 && FT ? S.url(`t_f3_block_${((r * 7 + c * 3 + (r * c) % 5) + 1) % FT.block}`) : FT ? b1 : S.url('t_water@2');
          style = `--w1:url(${b1});--w2:url(${b2})`;
          if (isEye(r, c)) cls.push('eye');
        }
        else style = `background-image:url(${FT ? tile('floor', r, c, FT.floor) : S.url('t_floor_' + ((r * 7 + c * 3 + (r * c) % 5) % 6))})`;
        if (g.phase === 'deploy' && Engine.inZone(g, 'player', r, c)) {
          cls.push('zone');
          if (ds && !(ds.r === r && ds.c === c) && !Engine.pieceAt(g, r, c)) cls.push('can-move');
        }
        if (lm && g.phase !== 'deploy') {
          if (lm.from[0] === r && lm.from[1] === c) cls.push('last-from');
          if (lm.to[0] === r && lm.to[1] === c) cls.push('last-to');
        }
        const mv = moves.find(m => m.r === r && m.c === c);
        if (mv) cls.push(mv.attack ? 'can-attack' : 'can-move');
        if (ui.sleightMode) { const sp = Engine.pieceAt(g, r, c); if (sp && Engine.sleightPieces(g, 'player').includes(sp)) cls.push(ui.sleightFirst === sp.id ? 'cursor' : 'can-gaze'); }
        if (prodLit) { const sp = Engine.pieceAt(g, r, c); if (sp && prodLit[sp.id]) cls.push(prodLit[sp.id]); }
        if (tradeLit) { const sp = Engine.pieceAt(g, r, c); if (sp && tradeLit[sp.id]) cls.push(tradeLit[sp.id]); }
        if (pickLit) { const sp = Engine.pieceAt(g, r, c); if (sp && pickLit[sp.id]) cls.push(pickLit[sp.id]); }
        if (fortLit) { const sp = Engine.pieceAt(g, r, c); if (sp && fortLit[sp.id]) cls.push(fortLit[sp.id]); }
        if (fortSq && fortSq.some(t => t.r === r && t.c === c)) cls.push('can-move', 'fortify');
        if (avengers.length) { const sp = Engine.pieceAt(g, r, c); if (sp && avengers.indexOf(sp.id) >= 0) cls.push('can-gaze'); }
        if (ui.clashAt && ui.clashAt[0] === r && ui.clashAt[1] === c) cls.push('clash');
        if (ui.kbd && ui.cursor && ui.cursor.r === r && ui.cursor.c === c) cls.push('cursor');
        let inner = '';
        if (lake && isBar(r, c)) inner += `<span class="barricade-art">${spr('x_barricade', '', '#')}</span>`;
        if (lake && isEye(r, c)) inner += `<span class="wall-eye${turner === 'player' ? ' turned' : ''}">${spr(eyeShut(r, c) ? 'x_eye_shut' : floor === 6 ? 'x_eye_flesh' : 'x_eye', '', 'O')}</span>`;
        const p = Engine.pieceAt(g, r, c);
        if (p) inner += pieceHtml(p, pb, eb, sel, mv);
        for (const gh of ui.ghosts) if (gh.r === r && gh.c === c) inner += `<span class="wraith">${unitSpr(gh.side, gh.type)}</span>`;
        const words = p ? ', ' + (p.owner === 'player' ? 'your ' + pl('player', p.type) : p.revealed || g.phase === 'over' ? pl('enemy', p.type) : 'a hidden horror') : lake && isEye(r, c) ? ', the Eye in the Wall' : lake && isBar(r, c) ? ', a barricade' : '';
        html += `<div class="${cls.join(' ')}" style="${style}" data-act="cell" data-r="${r}" data-c="${c}" role="gridcell" aria-label="${esc(sq([r, c]) + words)}">${inner}</div>`;
      }
    }
    // Coordinates are engraved in the stone round the board.
    const files = Array.from({ length: g.cols }, (_, c) => `<span>${'abcdefghij'[c]}</span>`).join('');
    const ranks = Array.from({ length: g.rows }, (_, r) => `<span>${g.rows - r}</span>`).join('');
    return `<div class="board c${g.cols}" style="--cols:${g.cols};--rows:${g.rows}" role="grid">${html}<div class="coords files" aria-hidden="true">${files}</div><div class="coords ranks" aria-hidden="true">${ranks}</div></div>`;
  }

  function pieceHtml(p, pb, eb, sel, mv) {
    const g = game();
    const extra = [];
    if (ui.flips.includes(p.id)) extra.push('flip');
    if (ui.arrive === p.id) extra.push('arrive');
    if ((sel && sel.id === p.id) || (ui.deploySel && ui.deploySel.r === p.r && ui.deploySel.c === p.c) || ui.maskFor === p.id) extra.push('selected');
    const rk = INFO[p.type].mover ? `<span class="rk">${INFO[p.type].rank}</span>` : '';
    if (p.owner === 'player') {
      let badges = '';
      if (p.mask) badges += `<span class="badge l">${spr('i_mask', '', '☺')}</span>`;
      else if (p.quirks.some(q => q !== 'marked')) badges += `<span class="badge l">${spr('i_star', '', '★')}</span>`;
      // Salt Circle: a ring round your Lullaby while the circle stands.
      else if (p.type === 'banner' && g.mods.player.saltCircle && Engine.usesLeft(g, 'player', 'saltCircle') > 0) badges += `<span class="badge l" title="Salt Circle">${spr('r_salt', '', 'o')}</span>`;
      if (p.revealed) badges += `<span class="badge r">${spr('i_seen', '', '◉')}</span>`;
      let belief = '';
      if (eb && !p.revealed && !p.mask && eb.pieces[p.id]) belief = `<span class="belief" title="What the horrors think it could be">${eb.pieces[p.id].cands.map(t => C.MARKS.player[t]).join('')}</span>`;
      else if (eb && p.mask) belief = `<span class="belief" title="The horrors believe this is a ${esc(nm('player', p.mask))}">${C.MARKS.player[p.mask]}!</span>`;
      return `<div class="piece you ${extra.join(' ')}">${unitSpr('player', p.type)}${rk}${badges}${belief}</div>`;
    }
    const badge = mv && sel && mv.attack ? oddsBadge(sel, p, pb, mv) : '';
    if (p.revealed) return `<div class="piece foe ${extra.join(' ')}">${unitSpr('enemy', p.type)}${rk}${badge}</div>`;
    if (g.phase === 'over') return `<div class="piece foe unveiled ${extra.join(' ')}">${unitSpr('enemy', p.type)}${rk}</div>`;
    const mode = deduceMode();
    if (mode === 'off') return `<div class="piece foe hidden ${extra.join(' ')}">${spr('e_hidden', 'veil', '?')}${factBadge(p)}${badge}</div>`;
    const cands = pb.pieces[p.id] ? pb.pieces[p.id].cands : [];
    if (cands.length === 1) {
      return `<div class="piece foe hidden deduced ${extra.join(' ')}"><span class="ded">${unitSpr('enemy', cands[0])}</span>${factBadge(p)}${badge}</div>`;
    }
    const present = TYPES.filter(t => g.armies.enemy[t]);
    const marks = present.map(t => `<span class="${cands.includes(t) ? '' : 'off'}">${C.MARKS.enemy[t]}</span>`).join('');
    return `<div class="piece foe hidden ${extra.join(' ')}">${spr('e_hidden', 'veil', '?')}<span class="marks">${marks}</span>${factBadge(p)}${badge}</div>`;
  }

  // A hidden horror a rule has compared ("≥4": rank 4 or higher), from your facts' reasons (C.factBadge).
  function factBadge(p) {
    const g = game(), t = C.factBadge(((g.factWhy && g.factWhy.player) || {})[p.id]);
    return t ? `<span class="fbadge" title="${esc(ruleKnown('player', p).join(' '))}">${esc(t)}</span>` : '';
  }
  function oddsBadge(sel, q, pb, mv) {
    const mode = deduceMode();
    if (mode === 'off') return '';
    const o = Deduce.attackOdds(sel.type, Deduce.distOf(pb, q), oddsOpts(sel, q));
    if (mode === 'odds') return `<span class="odds ${o.win >= 0.6 ? 'good' : o.win >= 0.35 ? 'warn' : 'bad'}">${pct(o.win)}</span>`;
    if (o.win > 0.999) return '<span class="odds good">Win</span>';
    if (o.lose > 0.999) return '<span class="odds bad">Lose</span>';
    if (o.tie > 0.999) return '<span class="odds warn">Trade</span>';
    return '';
  }

  const ACTION_KEYS = ['V', 'X'];   // for a second action that shares a key with the first
  function renderActions() {
    const g = game();
    if (ui.lastFight) {
      return { hint: '<span class="hint">Every horror is shown now.</span>', extra: '',
        buttons: `${ui.showEnd ? '' : '<button type="button" class="btn ghost" data-act="result">Result</button>'}
        <button type="button" class="btn" data-act="continue-fight">${run.mode === 'quick' ? 'Next fight' : 'Continue'}</button>` };
    }
    if (inLineup()) return lineupActions();
    if (g.phase === 'deploy') {
      const masks = g.mods.player.masks || 0, used = Engine.masksUsed(g, 'player');
      const lanes = AI.openLanes(g, 'player').map(c => 'abcdefghij'[c]);
      let hint = AI.bannerExposed(g, 'player') ? `<span class="hint warn">Nothing stands in front of your ${P('banner')}. A ${E('runner')} could fly straight at it.</span>`
        : lanes.length ? `<span class="hint warn">Open lane${lanes.length > 1 ? 's' : ''} at ${lanes.join(', ')}: ${C.plural('enemy', 'runner')} can fly into your back row there.</span>`
          : `<span class="hint">${ui.kbd ? 'Press Enter on two of your squares to swap them. F starts the fight.' : 'Tap two of your squares to swap them.'}</span>`;
      let maskUi = '';
      if (ui.maskMode) {
        // A Borrowed Face (maskDebt): as many disguises as you like; past the free ones, each shows one of yours.
        // used and owed are the engine's own counts (Engine.masksUsed, masksOwed): a Two-faced piece's face is free.
        const debt = g.mods.player.maskDebt, free = Math.max(0, masks - used), owed = Engine.masksOwed(g, 'player');
        hint = `<span class="hint">Disguise: tap one of your pieces, then choose what the horrors will think it is. ${debt
          ? (free ? `(${free} free left; each one more shows the horrors one of your other pieces)` : `(no free one left: ${owed ? `${owed} of your pieces will be shown` : 'each one more shows the horrors one of your other pieces'})`)
          : `(${free} left)`}</span>`;
        if (debt && !free) tip('maskDebt');
        if (g.mods.player.falseColors) { tip('rule_falseColors'); hint = hint.replace('</span>', ' False Colors: your traps’ disguises are free, and one may wear your Lullaby’s face.</span>'); }
        const p = ui.maskFor && byId(ui.maskFor);
        if (p) {
          // Never the book's face, but under False Colors a trap may wear it (Engine.canMask has the last word).
          const types = TYPES.filter(t => g.armies.player[t] && t !== p.type && (t !== 'banner' || (p.type === 'mine' && g.mods.player.falseColors)));
          maskUi = `<div class="box bench"><b>Your ${esc(nm('player', p.type))} will look like:</b><div class="mask-pick">${types.map(t => `<button type="button" class="unit-chip ${p.mask === t ? 'sel' : ''}" data-act="mask" data-id="${t}" data-tip="type:player:${t}" ${Engine.canMask(g, p, t) ? '' : 'disabled'}>${unitSpr('player', t)}${esc(pl('player', t))}</button>`).join('')}
            ${p.mask ? '<button type="button" class="unit-chip" data-act="mask" data-id="">No disguise</button>' : ''}</div>
            <span class="dim">A disguise holds until the piece fights, moves in a way its false rank can’t, or the horrors see the real one. You can’t show them more of a rank than your party has.</span></div>`;
        }
      }
      // Reserves stay off the board once the lineup is locked (pass 3): nothing moves between them at placement.
      const benchUi = '';
      // Roguelike pass 6: Scout Report's picks (U) and Turned Eye's switch (E), the choices made at placement.
      let deployBtns = '';
      if (g.mods.player.scoutReport) {
        const room = Engine.scoutRoom(g, 'player'), n = Engine.scoutPicks(g, 'player').length;
        tip('rule_scoutReport');
        if (ui.scoutMode) hint = `<span class="hint">Scout Report: tap a hidden horror in their front row to pick it (again to take it back): one for each runner you field. ${n} of ${room} picked; you learn as the fight starts whether each is rank 4 or higher.</span>`;
        deployBtns += `<button type="button" class="btn ${ui.scoutMode ? 'on' : 'ghost'}" data-act="scoutmode" data-k="U" ${room ? '' : 'disabled title="Field a runner to pick a horror."'}>${spr('r_report', '', '')}Scout ${n}/${room}</button>`;
      }
      if (g.mods.player.turnedEye) {
        const on = !!g.mods.player.eyesTurned, eyes = (g.eyes || []).length;
        tip('rule_turnedEye');
        deployBtns += `<button type="button" class="btn ${on ? 'on' : 'ghost'}" data-act="eyes" data-k="E" aria-pressed="${on}" ${eyes ? '' : 'disabled title="No Eye on this board."'}>${spr('r_eye', '', '')}${on ? 'Eyes on the horrors' : 'Eyes on you'}</button>`;
        if (eyes && run.fight && run.fight.grief && on) hint = `<span class="hint warn">Turned Eye: each sight costs ${C.SANITY.turnedEye} sanity, and this master learns one of your pieces for every loss of sanity.</span>`;
      }
      return { hint, extra: maskUi + benchUi, buttons: `<button type="button" class="btn ghost" data-act="shuffle">Shuffle</button>
        ${masks || g.mods.player.falseColors ? `<button type="button" class="btn ${ui.maskMode ? 'on' : 'ghost'}" data-act="maskmode">${spr('i_mask', '', '')}Disguise ${g.mods.player.maskDebt ? `${used} (${masks} free)` : `${used}/${masks}`}</button>` : ''}
        ${deployBtns}
        <button type="button" class="btn" data-act="start">Start fight</button>` };
    }
    const sel = ui.sel && byId(ui.sel);
    let hint = ui.kbd ? 'Arrows move the cursor, Enter acts, N picks your next piece, Esc cancels. Red rings are attacks.'
      : canHover ? 'Click a piece, then a square. Red rings are attacks. Point at any piece to read it.' : 'Tap a piece, then a square. Red rings are attacks.';
    if (mad()) hint = 'Your sanity is gone: your pencil marks no longer make sense, and you cannot steel yourself. Rest to recover.';
    const myTurn = g.phase === 'battle' && g.turn === 'player' && !ui.busy;
    // One button per action the side holds (Engine.ACTIONS: Forward!, Sleight, Raise), each with its key: the
    // action's own (Q), or the next free one when two actions share it.
    const acts = [], keys = [];
    if (g.phase === 'battle') {
      const m = g.mods.player, uses = (g.uses && g.uses.player) || {}, ex = g.extra && g.extra.player;
      for (const A of Object.values(Engine.ACTIONS)) {
        if (A.kind === 'deploy' || !Engine.actionHeld(g, 'player', A.id)) continue;
        const key = keys.indexOf(A.key) < 0 ? A.key : ACTION_KEYS.find(k => keys.indexOf(k) < 0);
        keys.push(key);
        const k = key ? ` data-k="${key}"` : '';
        if (A.id === 'forward') {
          const on = !!ex && ex.src === 'forward';
          // Forced March: after a step that was not an attack, the same piece may move again (the lock is lifted).
          if (on) hint = ex.armed ? (ex.lock == null ? 'Forced March: move again, the same piece or another.' : 'Forward!: now move a different piece.')
            : m.forcedMarch ? 'Forward!: make the first of two moves. After a step that is not an attack, the same piece may move again.' : 'Forward!: move two different pieces this turn.';
          if (myTurn && m.forcedMarch && Engine.canForward(g, 'player')) tip('rule_forcedMarch');
          acts.push(`<button type="button" class="btn ${on ? 'on' : 'eld'}" data-act="forward"${k} ${myTurn && Engine.canForward(g, 'player') ? '' : 'disabled'}>Forward! (${uses.forward || 0})</button>`);
        } else if (A.id === 'sleight') {
          if (ui.sleightMode) hint = ui.sleightFirst ? 'Sleight: now the second piece to trade with.' : 'Sleight: choose one of your pieces that hasn’t moved.';
          acts.push(`<button type="button" class="btn ${ui.sleightMode ? 'on' : 'eld'}" data-act="sleight"${k} ${myTurn && Engine.canSleight(g, 'player') ? '' : 'disabled'}>Sleight (${uses.sleight || 0})</button>`);
        } else if (A.id === 'trade') {
          // Trade (I): Counterintelligence, Covered Pit, Elastic Defense and Shell Game. One source: the button
          // carries its name. The count is the counted sources' uses left (Shell Game has none, and shows none).
          const srcs = Engine.TRADES.filter(t => t.held(m)), name = srcs.length === 1 ? C.RULE_NAMES[srcs[0].id] : 'Trade';
          const counted = srcs.every(t => t.id in uses), left = srcs.reduce((n, t) => n + (uses[t.id] || 0), 0);
          const can = myTurn && Engine.canAction(g, 'player', 'trade');
          const offered = can ? tradeTargets() : [];
          // The coach explains each source the first time it has something to offer.
          for (const t of srcs) if (offered.some(x => x.src === t.id)) tip('rule_' + t.id);
          const live = srcs.filter(t => offered.some(x => x.src === t.id && (!ui.tradeA || x.a === ui.tradeA)));
          const H = (k) => (live.length ? live : srcs).map(t => C.TRADE_HINT[t.id] && C.TRADE_HINT[t.id][k]).filter((x, i, a) => x && a.indexOf(x) === i).join(', or ');
          // The source the button stands for: once the pair is chosen, the one the trade will use (Engine.tradePick: a
          // source with no count before a counted one); before that, the one with something to offer, uncounted first.
          const picked = ui.tradeMode && ui.tradeA && ui.tradeB ? Engine.tradePick(Engine.viewFor(g, 'player'), 'player', ui.tradeA, ui.tradeB, true) : null;
          const lead = picked ? picked.src : ((live.length ? live : srcs).slice().sort((x, y) => (x.id in uses) - (y.id in uses))[0] || {}).id;
          const icon = spr(C.RULE_ICON[lead || ''] || 'i_mask', '', '');
          if (ui.tradeMode && ui.tradeA && ui.tradeB) {
            const nm = picked ? C.RULE_NAMES[picked.src] : name;
            hint = `${nm}: trade them (${key}), or feint (V): both go face down either way, and the horrors cannot tell which you chose.`;
            acts.push(`<button type="button" class="btn on" data-act="trade-go" data-id="1"${k}>${icon}Trade them</button>`,
              `<button type="button" class="btn eld" data-act="trade-go" data-id="0" data-k="V">Feint</button>`);
            keys.push('V');
            continue;
          }
          if (ui.tradeMode) hint = ui.tradeA ? `${name}: now ${H('b')}.` : `${name}: choose ${H('a')}.`;
          // A chance readied for this turn only (Covered Pit, Shell Game): said under the board until it is used.
          else if (myTurn && !ui.prodMode && !ui.sleightMode) {
            if (offered.some(x => x.src === 'coveredPit')) hint = `Covered Pit: your trap may slip aside this turn (${key}). The chance lapses when the turn ends.`;
            else if (offered.some(x => x.src === 'shellGame')) hint = `Shell Game: a piece of yours that was revealed may trade places this turn (${key}). The chance lapses when the turn ends.`;
          }
          acts.push(`<button type="button" class="btn ${ui.tradeMode ? 'on' : 'eld'}" data-act="trade"${k} ${can ? '' : 'disabled'}>${icon}${esc(name)}${counted ? ` (${left})` : ''}</button>`);
        } else if (A.id === 'prod') {
          const can = myTurn && Engine.canAction(g, 'player', 'prod');
          if (can) tip('rule_prod');
          if (ui.prodMode) hint = prodBy() ? 'Prodding Rod: now the hidden horror beside it to prod. It costs your turn and shows your piece.' : 'Prodding Rod: choose your 3 (or a piece with Forgery-sense) to prod with.';
          acts.push(`<button type="button" class="btn ${ui.prodMode ? 'on' : 'eld'}" data-act="prod"${k} ${can ? '' : 'disabled'}>${spr('r_rod', '', '')}Prod</button>`);
        } else if (A.id === 'survey') {
          // Deep Reconnaissance (Y): once a fight, the turn and a 3's face.
          const can = myTurn && Engine.canAction(g, 'player', 'survey');
          if (can) tip('rule_survey');
          if (ui.surveyMode) hint = 'Deep Reconnaissance: choose the 3 that surveys. It is revealed, and the turn passes.';
          acts.push(`<button type="button" class="btn ${ui.surveyMode ? 'on' : 'eld'}" data-act="survey"${k} ${can ? '' : 'disabled'}>${spr('r_survey', '', '')}Survey (${uses.survey || 0})</button>`);
        } else if (A.id === 'fortify') {
          // Engineer's Kit (J): once a fight, the turn and a 3's face.
          const can = myTurn && Engine.canAction(g, 'player', 'fortify');
          if (can) tip('rule_fortify');
          if (ui.fortifyMode) hint = fortifyBy() ? 'Engineer’s Kit: choose a lit square. An empty one takes a barricade; shelving, water or a barricade is cleared. Your 3 is revealed, and the turn passes.'
            : 'Engineer’s Kit: choose the 3 that works.';
          acts.push(`<button type="button" class="btn ${ui.fortifyMode ? 'on' : 'eld'}" data-act="fortify"${k} ${can ? '' : 'disabled'}>${spr('r_kit', '', '')}Fortify (${uses.fortify || 0})</button>`);
        } else if (A.id === 'dispatch') {
          // Last Dispatch (U): live on the turn after a runner fell, for its sanity.
          const ts = myTurn ? dispatchTargets() : [], why = run.mode === 'run' ? Run.dispatchWhy(run) : (ts.length ? null : 'Not now.');
          const can = ts.length > 0 && !why;
          if (ts.length) {
            tip('rule_lastDispatch');
            if (!ui.prodMode && !ui.sleightMode && !ui.tradeMode && !ui.surveyMode && !ui.fortifyMode) hint = ui.dispatchMode ? `Last Dispatch: choose the lit horror to reveal (${C.SANITY.dispatch} sanity).`
              : `Last Dispatch: your fallen runner’s word may show one of the lit horrors (${key}, ${C.SANITY.dispatch} sanity). The chance lapses when the turn ends.${why ? ' ' + why : ''}`;
          }
          if (ts.length || ui.dispatchMode) acts.push(`<button type="button" class="btn ${ui.dispatchMode ? 'on' : 'eld'}" data-act="dispatch"${k} ${can ? '' : 'disabled'} title="${esc(why || 'Reveal a hidden horror near your fallen runner.')}">${spr('r_dispatch', '', '')}Dispatch <span class="cost">−${C.SANITY.dispatch}</span></button>`);
        } else if (A.id === 'steel') {
          // Steel (Nerve): once a fight, for sanity by floor; lit while it is armed for this turn's attack.
          const on = Engine.steeled(g, 'player'), why = run.mode === 'run' ? Run.steelWhy(run) : (Engine.canAction(g, 'player', 'steel') ? null : 'Not now.');
          const can = myTurn && !why, cost = run.mode === 'run' ? Run.steelCost(run) : 0, spent = !on && !(Engine.usesLeft(g, 'player', 'steel') > 0);
          if (on) hint = 'Steeled: if this turn’s attack would lose, your piece draws back instead. Both are still revealed.';
          if (can) tip('rule_steel');
          acts.push(`<button type="button" class="btn ${on ? 'on' : 'eld'}" data-act="steel"${k} ${can || (on && myTurn) ? '' : 'disabled'} aria-pressed="${on}" title="${esc(why || 'Steel yourself: this turn’s attack, if it would lose, draws back.')}">${spr('i_steel', '', '')}${on ? 'Steeled' : spent ? 'Steel spent' : 'Steel'}${cost && !on && !spent ? ` <span class="cost">−${cost}</span>` : ''}</button>`);
        } else if (A.id === 'raise' && run.mode === 'run') {
          const t = Run.raiseTarget(run);
          acts.push(`<button type="button" class="btn eld" data-act="raise"${k} ${myTurn && t ? '' : 'disabled'}>Raise${t ? ' ' + esc(nm('player', t.type)) : ''} <span class="cost">−${Run.raiseCost(run)}</span> (${Run.raisesLeft(run)})</button>`);
        } else if (A.id !== 'raise') {
          // An action with no screen of its own yet: one target or none, used at once.
          const can = myTurn && Engine.canAction(g, 'player', A.id);
          acts.push(`<button type="button" class="btn eld" data-act="action" data-id="${A.id}"${k} ${can ? '' : 'disabled'}>${esc(C.RULE_NAMES[A.id] || A.id)}${A.uses ? ` (${uses[A.id] || 0})` : ''}</button>`);
        }
      }
    }
    // Vengeance: the second move armed for the avenger, or the chance waiting this turn for one of the lit pieces.
    if (g.phase === 'battle' && g.turn === 'player') {
      const ex = g.extra && g.extra.player;
      if (ex && ex.armed && ex.src === 'vengeance' && ex.lock && ex.lock.only) { const a = byId(ex.lock.only); if (a) hint = `Vengeance: your ${nm('player', a.type)} moves again.`; }
      else if (!ui.prodMode && !ui.sleightMode && !ui.tradeMode && avengersNow(g).length) hint = 'Vengeance: one of the lit pieces, beside your fallen officer, may move twice this turn.';
    }
    const action = acts.join('');
    return { hint: `<span class="hint">${hint}</span>`, buttons: action, extra: '' };
  }

  /* The banner when a master wakes (docs/VARIETY.md item 2): over the board, like the end card, until it is read.
   * Its portrait in the violet medallion, what woke it, what happened at once, and what it does from now on. */
  function renderWake() {
    const w = ui.woke, g = game();
    if (!w || !g || ui.lastFight) return '';
    const b = C.BOSSES[w.boss], wk = C.wakeOf(g, b);
    const now = wk ? C.wakeLines(wk, g.maxTurns)[0].replace(/^Awake since turn \d+: /, '') : '';
    return `<div class="wakecard"><div class="box wakebox ${w.lines.length ? 'has-what' : ''}" role="dialog" aria-label="${esc(b.name)} wakes">
      <div class="wake-head"><span class="tile foe">${spr(b.sprite, '', '')}</span><h2>${esc(b.name)} wakes</h2><span class="wake-ic">${spr('i_wake', '', '')}</span></div>
      <p class="wake-burst">At once, ${esc(C.WAKE_BURST[w.burst] || '')}.</p>
      ${w.lines.length ? `<ul class="wake-what">${w.lines.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      <p class="wake-now"><b>From now on:</b> ${esc(now)}</p>
      <div class="row"><button type="button" class="btn eld" data-act="wake-ok">Go on</button></div>
    </div></div>`;
  }
  /* The banner is read: the fight goes on, and if it is the horrors' turn they move. */
  function wakeDone() {
    if (!ui.woke) return;
    ui.woke = null;
    const g = game();
    if (g && g.phase === 'battle' && g.turn === 'enemy') { ui.busy = true; const t = ++fightToken; setTimeout(() => enemyTurn(t), 500); }
    else ui.busy = false;
    render();
  }

  function renderEndcard() {
    if (!ui.lastFight || !ui.showEnd) return '';
    const s = ui.summary, g = ui.lastFight.game;
    const t = endTitle(g);
    const fooled = s.beliefs.filter(b => b.fooled);
    const beliefRows = s.beliefs.filter(b => b.type !== 'banner').map(b => {
      const thought = b.believed ? `${nm('player', b.believed)}${b.prob < 0.995 ? ` (${pct(b.prob)})` : ''}` : 'no idea';
      return `<div class="b">${unitSpr('player', b.type)}<span>Your ${esc(pl('player', b.type))}${b.alive ? '' : ' (fell)'}: it thought <b class="${b.fooled ? 'eldt' : ''}">${esc(thought)}</b>${b.masked ? ' · disguised' : ''}</span></div>`;
    }).join('');
    const lines = [];
    if (run.mode === 'run') {
      if (s.silver) lines.push(`<span class="good">+${s.silver} silver</span>`);
      if (s.sanity) lines.push(`<span class="${s.sanity > 0 ? 'good' : 'bad'}">${s.sanity > 0 ? '+' : ''}${s.sanity} sanity</span>`);
      if (s.sanityLost) lines.push(`<span class="eldt">${s.sanityLost} sanity lost to what you saw</span>`);
    }
    if (s.ambushes) lines.push(`<span class="amb">${s.ambushes} ambush${s.ambushes > 1 ? 'es' : ''}</span>`);
    // Pieces by role and rank, never by name.
    const role = (t, fallback) => t && INFO[t] ? `your ${esc(pl('player', t))}` : fallback || 'a piece';
    const cap1 = w => w.charAt(0).toUpperCase() + w.slice(1);
    // "your Courier (2) ×3" rather than the same words three times.
    const roles = list => list.map(u => u.type).filter((t, i, a) => a.indexOf(t) === i).map(t => { const n = list.filter(u => u.type === t).length; return role(t) + (n > 1 ? ` ×${n}` : ''); }).join(', ');
    const fallen = s.fallen.length ? `<p><b class="bad">Lost for good:</b> ${roles(s.fallen)}</p>` : '';
    const wounded = s.won && s.wounded && s.wounded.length ? `<p><b class="amb">Fell, and will be back for the next fight:</b> ${roles(s.wounded)}</p>` : '';
    const quirks = (s.quirks.length ? `<p><b class="amb">Hardened:</b> ${s.quirks.map(q => `${cap1(role(q.type))} learned <span class="quirk">${esc(C.QUIRKS[q.quirk].name)}</span> <span class="muted">${esc(C.QUIRKS[q.quirk].text)}</span>`).join(', ')}</p>` : '')
      + (s.promoted ? `<p><b class="good">Field promotion:</b> ${s.promoted.map(x => `${cap1(role(x.from))} is now a ${esc(pl('player', x.to))}`).join(', ')}${esc(Run.changedText({ changed: [].concat(...s.promoted.map(x => x.changed || [])) }))}</p>` : '')
      + (s.find ? `<p><b class="good">A find:</b> ${esc(s.find)}</p>` : '')
      + (s.rite ? '<p><b class="eldt">A rite learned:</b> one more raising every fight.</p>' : '')
      + (s.parts ? `<p><b class="amb">Parts:</b> +${s.parts} from the horrors destroyed.</p>` : '')
      + (s.fired && s.fired.length ? `<p class="fired-tally"><b class="rulet">Rules that fired:</b> ${s.fired.map(f => `${esc(C.RULE_NAMES[f.rule] || f.rule)} ×${f.n}${f.side === 'player' ? '' : ' (theirs)'}`).join(' · ')}</p>` : '');
    const extra = s.secondChance ? '<p class="amb">The Witch Bottle breaks in your pocket. You fall back to the map; the descent goes on.</p>'
      : !s.won && run.mode === 'run' ? '<p class="bad">A lost fight ends the descent.</p>' : '';
    return `<div class="endcard"><div class="box endbox ${s.won ? 'win' : 'loss'}" role="dialog" aria-label="${t.title}">
      <h2>${t.title}</h2><p>${esc(t.reason)}</p>${lines.length ? `<p class="row">${lines.join(' · ')}</p>` : ''}
      ${fallen}${wounded}${quirks}${extra}
      <h3>What the horrors believed${fooled.length ? ` · <span class="eldt">fooled ${fooled.length}×</span>` : ''}</h3>
      <div class="belief-list">${beliefRows}</div>
      <div class="row"><button type="button" class="btn" data-act="continue-fight">${run.mode === 'quick' ? 'Next fight' : 'Continue'}</button><button type="button" class="btn ghost" data-act="board">See the board</button></div>
    </div></div>`;
  }

  /* What you know about a piece, for its details card: a hidden horror shows only what you have learned of it. */
  /* What a piece of yours draws back from, for its card. The rules with no count come first (the Planchette's seers,
   * the Catalogue's 3s, the Lantern's movers: every attack it would lose, never a trade), then its own counted
   * draw-backs, which the Planchette and the Catalogue leave for a trade and the Lantern spends first (js/rules.js).
   * A trap or the Volume never attacks, so it draws back from nothing. */
  function drawBackFacts(g, p) {
    if (!INFO[p.type] || !INFO[p.type].mover) return [];
    const n = p.withdraws || 0, more = n === 1 ? 'one more attack' : n + ' more attacks', go = n === 1 ? 'goes' : 'go';
    const m = (g && g.phase === 'battle' && g.mods.player) || {};
    const free = (p.type === 'seer' && m.planchette) || (p.type === 'sapper' && m.catalogue);
    if (free) return ['It draws back from every attack it would lose this fight (a trade still trades).'
      + (n ? ` Its own draw-back is kept for a trade: ${n === 1 ? 'one' : n} this fight.` : '')];
    if (m.lanternBack) {
      const spent = g.memo && g.memo.player && g.memo.player.lanternBack;
      return [(n ? `It can draw back from ${more} that ${go} wrong this fight, free; after that, the` : 'The')
        + ` Lantern draws it back from any attack it would lose (a trade still trades)${spent ? `: the free draw-back is spent, so the next costs ${C.LANTERN_SANITY} sanity` : ''}.`];
    }
    if (n) return [`It can draw back from ${more} that ${go} wrong this fight.`];
    return g && g.phase === 'battle' && Engine.drawsBack(g, p) ? ['It can draw back from an attack that goes wrong this fight.'] : [];
  }
  function myFacts(p) {
    const g = game(), facts = [];
    if (p.revealed) facts.push('The horrors have seen this piece.');
    else if (p.mask) facts.push(`Disguised: the horrors think this is your ${nm('player', p.mask)}.`);
    else {
      facts.push('Hidden from the horrors.');
      if (g.mods.player.unreadable) { if (p.moved) facts.push('It has moved, but the horrors cannot read your movement.'); }
      else if (p.movedFar) facts.push(`It moved more than one square, so they take it for a ${P('runner')}.`);
      else if (p.moved) facts.push(`It has moved, so they know it isn’t a ${P('mine')} or the ${P('banner')}.`);
    }
    // What the horrors know of it by a rule, and why (s.factWhy, s.zones).
    for (const t of ruleKnown('enemy', p)) facts.push('The horrors know: ' + t);
    const g0 = game();
    for (const t of drawBackFacts(g0, p)) facts.push(t);
    if (p.moveOnce) facts.push(p.type === 'mine' && game() && game().mods.player.walkingWards ? 'It moves as a runner does, as often as you like, and never attacks (Walking Wards).'
      : p.type === 'mine' && game() && game().mods.player.wardsMove ? 'It can step one square at a time, as often as you like (Chalk in the Pocket).' : 'It can step one square, once, this fight.');
    return facts;
  }
  /* What `obs` knows of piece p by a rule (Engine.learn and trade): each fact with its reason (s.factWhy) and each
   * zone it is a member of ("Sleight: 1 of these 4 is a 3"). Pointing at the piece outlines the zone's others. */
  function ruleKnown(obs, p) {
    const g = game(), out = [];
    for (const w of ((g.factWhy && g.factWhy[obs]) || {})[p.id] || []) out.push(C.factLine(p.owner, w));
    for (const z of zonesOf(obs, p)) out.push(C.zoneLine(p.owner, z));
    return out;
  }
  const zonesOf = (obs, p) => ((game().zones || {})[obs] || []).filter(z => z.ids.indexOf(p.id) >= 0);
  function hiddenFacts(p) {
    const g = game(), help = deduceMode() !== 'off', facts = [];
    if (p.movedFar) facts.push(help ? `It flew more than one square: a ${E('runner')}.` : 'It has flown more than one square.');
    else if (p.moved) facts.push(help ? `It has moved, so it can’t be a ${E('mine')} or the ${E('banner')}.` : 'It has moved.');
    else facts.push('It hasn’t moved yet.');
    // What you know of it by a rule, and why: each fact's reason, and each count it is part of.
    for (const t of ruleKnown('player', p)) facts.push(t);
    return facts;
  }
  const kills = (u, p) => {
    if (ui.lastFight && u) p = null;   // the fight is over: its kills are already the unit's
    const total = (u ? u.kills : 0) + (p ? p.kills || 0 : 0);
    return `${total ? `${total} kill${total > 1 ? 's' : ''}` : 'No kills yet'}${p && p.kills ? ` (${p.kills} this fight)` : ''}`;
  };
  const quirkLines = qs => qs && qs.length ? `<p class="q-list">${qs.map(q => `<span class="quirk ${C.QUIRKS[q].curse ? 'curse' : 'tier' + (C.QUIRKS[q].tier || 1)}" title="${esc(C.QUIRKS[q].curse ? 'A curse' : C.TIER_NAME[C.QUIRKS[q].tier || 1] + ' ability')}">${esc(C.QUIRKS[q].name)}</span> <span class="muted">${esc(C.QUIRKS[q].text)}</span>`).join('<br>')}</p>` : '';
  const rulesList = (side, t) => `<ul class="rules">${C.rules(side, t, game() ? game().mods : undefined).map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const candsHtml = b => `<div class="cands">${b.cands.map(t => `<span class="cand">${unitSpr('enemy', t)}${esc(pl('enemy', t))} <b>${C.MARKS.enemy[t]}</b></span>`).join('')}</div>`;

  // The Eye in the Wall, as this fight has it: watching you (or shut by the Hand Mirror), or turned on the horrors
  // (Turned Eye), open until it has seen once. r, c: the Eye's square, when one is pointed at.
  const eyeText = (r, c) => {
    const g = game(), base = 'An eye that has grown in the stone. It cannot move, and nothing can stand on it';
    const t = g ? Engine.eyesTurner(g) : null;
    if (t === 'player') {
      const open = r == null || Engine.openEyes(g).some(([er, ec]) => er === r && ec === c);
      return open ? `${base}. Turned Eye: it watches the horrors. After any move, the first hidden horror beside it is seen for what it is, for ${C.SANITY.turnedEye} sanity, and the Eye closes for the fight.`
        : `${base}. Turned Eye: it has seen once, and is closed for the rest of the fight.`;
    }
    if (g && g.mods.player.mirror) return `${base}. Your Hand Mirror shuts it: it sees none of your pieces.`;
    return `${base}, but a piece of yours that stands beside it is seen for what it is, and the seeing costs you ${C.SANITY.eye} sanity.${g && g.mods.player.turnedEye && g.phase === 'deploy' ? ' Turned Eye (E) can turn it on the horrors.' : ''}`;
  };

  /* The two armies beside the board: yours at its left, the horrors' at its right (above and below it on a
   * phone). Every piece is listed, each rank once and highest first, as its sprite and rank. A destroyed piece
   * stays in its place, struck through, so the count stays readable. A horror is grey until it is discovered
   * (it fought, the tide, the lamp...); yours are always in colour and carry an eye once the horrors have seen
   * them. A hidden horror's chip stands for its kind only, never for a square, so it gives nothing away. */
  const ROSTER = {
    player: { cls: 'you', head: 'Yours', label: 'Your army', seen: 'seen' },
    enemy: { cls: 'foe', head: 'Theirs', label: 'The horrors’ army', seen: 'located' },
  };
  function renderRoster(side) {
    const g = game(), you = side === 'player', over = g.phase === 'over', R = ROSTER[side];
    const all = g.pieces.filter(p => p.owner === side && p.type && INFO[p.type]);
    const ruled = you ? [] : C.doctrineTypes(g.mods.enemy);
    const rkTag = t => INFO[t].mover ? `<span class="pc-rk">${INFO[t].rank}</span>` : '';
    const chip = (t, st, key, label, badge) => `<span class="pc ${R.cls} ${st}" data-tip="${key}" tabindex="0" role="img" aria-label="${esc(label)}">${unitSpr(side, t)}${rkTag(t)}${badge || ''}</span>`;
    const groups = TYPES.filter(t => all.some(p => p.type === t)).sort(byRank).map(t => {
      const of = all.filter(p => p.type === t), name = nm(side, t);
      let chips = '';
      if (you) {
        // Yours keep the army's order, so a piece stays where it was when it falls.
        for (const p of of) {
          const st = !p.alive ? 'dead' : p.revealed ? 'seen' : '';
          const badge = !p.alive ? '' : p.revealed ? `<span class="pc-badge">${spr('i_seen', '', '◉')}</span>` : p.mask ? `<span class="pc-badge">${spr('i_mask', '', '☺')}</span>` : '';
          chips += chip(t, st, `piece:${p.id}`, `Your ${name}: ${!p.alive ? 'destroyed' : p.revealed ? 'seen by the horrors' : p.mask ? 'disguised' : 'hidden from them'}`, badge);
        }
      } else {
        // Theirs: the ones you have found, then the ones still hidden, then the fallen.
        const found = of.filter(p => p.alive && (p.revealed || over)), dead = of.filter(p => !p.alive);
        for (const p of found) chips += chip(t, 'known', `piece:${p.id}`, `${name}: found, on ${sq([p.r, p.c])}`);
        for (let i = found.length + dead.length; i < of.length; i++) chips += chip(t, 'hidden', `hid:${t}`, `${name}: not found yet`);
        for (const p of dead) chips += chip(t, 'dead', `piece:${p.id}`, `${name}: destroyed`);
      }
      const star = ruled.indexOf(t) >= 0 ? '<span class="ruled">✦</span>' : '';
      return `<div class="rg"><div class="rg-head" data-tip="type:${side}:${t}"><span class="rg-rk${INFO[t].mover ? '' : ' word'}">${rankOf(t)}</span><span class="rg-nm">${esc(name)}</span>${star}</div><div class="rg-pcs">${chips}</div></div>`;
    }).join('');
    const up = all.filter(p => p.alive);
    return `<section class="armycol ${R.cls}" aria-label="${R.label}"><div class="armycol-head"><b>${R.head}</b><small>${up.length} standing · ${!you && over ? 'all shown' : up.filter(p => p.revealed).length + ' ' + R.seen}</small></div>${groups}</section>`;
  }
  /* ---------- Reward, recruit, shop, camp, event, over ---------- */
  // The three lanes of a won fight's screen (docs/ROGUELIKE.md 6): more pieces, a new rule, or better pieces.
  const LANES = { recruit: ['Recruit', 'warn'], relic: ['Relic', 'eld'], drill: ['Drill', 'good'] };
  const laneTag = o => o && LANES[o.lane] ? `<span class="lane ${LANES[o.lane][1]}">${LANES[o.lane][0]}</span>` : '';
  // A piece's sprite with what is done to it (the slate of Teach, the coats of Retrain) in the corner.
  const badgeArt = (type, icon) => `${unitSpr('player', type)}<span class="art-badge">${spr(icon, '', '+')}</span>`;
  /* One card. A card with choices (Teach's two abilities, a promotion's callings, the Works' refits) has a button
   * for each, data-id "index.choice"; the rest one button. `taken` marks a card already taken (the trader's sold,
   * the stair's taken). */
  function offerCard(o, action, idx, price, sold) {
    let art, title, kind, text, extra = '', choices = null;
    const u = o.uid != null ? run.army.find(x => x.uid === o.uid) : null;
    if (o.kind === 'unit') {
      art = unitSpr('player', o.type); title = pl('player', o.type); kind = (o.slot === 'specialist' ? 'A specialist' : 'A new piece') + (INFO[o.type].mover ? '' : ` · ${rankOf(o.type)}`); text = C.rulesLine('player', o.type);
      if (o.quirks && o.quirks.length) { extra = quirkLines(o.quirks); kind += ` · ${C.TIER_NAME[C.QUIRKS[o.quirks[0]].tier || 1]} ability`; tip('ability'); }
    }
    else if (o.kind === 'relic') { const r = C.RELICS[o.id]; art = spr(r.icon, '', '◆'); title = r.name; kind = C.relicKind(r); text = r.text; extra = relicNotes(o.id); tip('rarity'); }
    else if (o.kind === 'refit' && o.choices) {
      // The Works' refits on one card: each choice names its own piece.
      art = spr('i_star', '', '★'); title = 'A refit'; kind = `3 parts · you have ${run.parts || 0}`; text = 'Rebuild one piece:';
      choices = o.choices.map((c, i) => {
        const v = run.army.find(x => x.uid === c.uid);
        const label = !v ? 'Gone' : c.what === 'rank' ? `${pl('player', v.type)} to ${pl('player', C.PROMOTE[v.type])}` : `${c.what === 'armour' ? 'Armour' : 'Gears'}: ${pl('player', v.type)}`;
        return { i, label, why: Run.offerWhy(run, o, i) };
      });
      extra = '<p class="muted small">Armour: wins tied fights. Gears: moves two squares at a time.</p>';
    }
    else if (!u) {   // the piece a card named is gone: the card stays, and cannot be taken
      art = spr('i_star', '', '★'); title = { refit: 'A refit', teach: 'A lesson', retrain: 'Retraining' }[o.kind] || 'A promotion'; kind = 'No piece to take it'; text = '';
    }
    else if (o.kind === 'refit') {
      const to = o.what === 'rank' ? C.PROMOTE[u.type] : u.type;
      art = unitSpr('player', to); title = `Refit your ${pl('player', u.type)}`; kind = `3 parts${o.what === 'rank' ? ' · becomes ' + pl('player', to) : ''}${unitNote(u) ? ' · ' + unitNote(u) : ''}`;
      text = o.what === 'rank' ? C.rulesLine('player', to) : o.what === 'armour' ? 'Armour: wins tied fights.' : 'Gears: moves two squares at a time.';
    }
    else if (o.kind === 'teach') {
      // Teach: the card names the piece; each button is one ability it may learn.
      art = badgeArt(u.type, 'i_teach'); title = `Teach your ${pl('player', u.type)}`; kind = `Teach · one of two${unitNote(u) ? ' · ' + unitNote(u) : ''}`; text = 'It learns the one you choose, for good:';
      const qs = (o.choices || [{ q: o.q }]).map(c => c.q);
      extra = quirkLines(qs);
      choices = qs.map((q, i) => ({ i, label: C.QUIRKS[q].name, why: Run.offerWhy(run, o, i) }));
      tip('teach');
    }
    else if (o.kind === 'retrain') {
      const to = C.RETRAIN[u.type];
      art = badgeArt(to, 'i_retrain'); title = `Retrain your ${pl('player', u.type)}`; kind = `Becomes ${pl('player', to)} · keeps its abilities`; text = C.rulesLine('player', to);
      if (u.quirks.length) extra = quirkLines(u.quirks);
      tip('calling');
    }
    else {
      // A promotion: the next rank, or a calling; where two roles are above it, a button for each.
      const tos = o.choices ? o.choices.map(c => c.to) : [o.to || Run.promoteTargets(u, run)[0] || C.PROMOTE[u.type]].filter(Boolean);
      art = unitSpr('player', tos[0] || u.type); title = `Promote your ${pl('player', u.type)}`;
      kind = `${tos.length > 1 ? 'Choose its calling' : 'Becomes ' + pl('player', tos[0])}${unitNote(u) ? ' · ' + unitNote(u) : ''}`;
      text = tos.length > 1 ? '' : (tos[0] ? C.rulesLine('player', tos[0]) : '');
      if (tos.length > 1) { extra = `<ul class="callings">${tos.map(t => `<li><b>${esc(pl('player', t))}</b> ${esc(C.rulesLine('player', t))}</li>`).join('')}</ul>`; choices = tos.map((t, i) => ({ i, label: pl('player', t), why: Run.offerWhy(run, o, i) })); }
      if (!INFO[u.type].mover || !C.PROMOTE[u.type]) tip('calling');
    }
    const afford = price == null || run.silver >= price;
    // A card that cannot be taken (its piece gone, or nothing left it can take) says why.
    const full = !sold && run.mode === 'run' && Run.offerWhy(run, o);
    if (full) extra += `<p class="full-line">${esc(full.replace(/\.$/, ''))}.</p>`;
    const btns = choices && !sold
      ? `<div class="choices">${choices.map(c => `<button type="button" class="btn choice" data-act="${action}" data-id="${idx}.${c.i}" ${c.why || !afford ? `disabled title="${esc(c.why || '')}"` : ''}>${price != null ? `${spr('i_silver', '', '$')}${price} ` : ''}${esc(c.label)}</button>`).join('')}</div>`
      : `<button type="button" class="btn" data-act="${action}" data-id="${idx}" ${sold || !afford || full ? 'disabled' : ''}>${sold ? (action === 'stair' ? 'Taken' : 'Sold') : full ? 'Cannot' : price != null ? `${spr('i_silver', '', '$')}${price}` : o.kind === 'retrain' ? 'Retrain' : 'Take'}</button>`;
    return `<article class="box card paper ${sold ? (action === 'stair' ? 'sold taken' : 'sold') : ''}${o.lane ? ' laned' : ''}" data-tip="offer:${action}:${idx}">${laneTag(o)}<span class="art">${art}</span><span class="kind">${esc(kind)}</span><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${extra}
      ${btns}</article>`;
  }
  // The offer behind a card, for its details card.
  function offerOf(action, idx) {
    const p = run && run.pending;
    if (!p) return null;
    if (action === 'stair' && idx === 'teach') return p.teach;
    if (action === 'find') return p.find ? { kind: 'relic', id: p.find[+idx] } : null;
    const list = action === 'reward' ? p.options : action === 'recruit' ? p.offers : action === 'stair' ? p.offers : action === 'buy-unit' ? p.units : action === 'buy-relic' ? p.relics : action === 'buy-provision' ? p.provisions : null;
    return list ? list[+idx] : null;
  }

  /* Dismiss (D) on a screen that offers pieces or sells them: a free choice, never forced (the roster has no limit).
   * The line it left, once one has gone, and the button that sits beside the way to decline. */
  const dismissedNote = () => (ui.dismissed ? `<div class="box dismissed-note"><p class="good">${esc(ui.dismissed)}</p></div>` : '');
  const dismissBtn = () => (run.army.some(u => !Run.dismissWhy(run, u.uid)) ? '<button type="button" class="btn ghost" data-act="dismiss-pick">Dismiss a piece</button>' : '');
  function renderReward() {
    const p = run.pending;
    tip('lanes');
    const cards = p.options.map((o, i) => offerCard(o, 'reward', i)).join('');   // then: an offered ability calls the coach
    const elite = !p.boss && (p.elite || (p.elite == null && p.options.filter(o => o.kind === 'relic').length >= 2));
    const head = p.boss ? ['It is dead', 'Something precious lies where it fell. Take one card, or take silver.']
      : elite ? ['Spoils', 'The elite guarded more than the others. Take one card, or take silver.']
        : ['Spoils', 'More pieces, a new rule, or better pieces? Take one card, or take silver.'];
    return `<section class="screen-head"><h1>${head[0]}</h1><p>${head[1]}</p></section>
      ${coachBox()}${dismissedNote()}<div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="reward" data-id="">${spr('i_silver', '', '$')}Take ${Run.takeSilver(run)} silver</button>${dismissBtn()}</div>`;
  }
  /* The stair after a master (docs/ROGUELIKE.md 6): take 2 of 4 who came down after you (3 of 5 from Floor V), or
   * spend one pick on the lesson. */
  function renderStair() {
    const p = run.pending, left = Run.stairLeft(run);
    tip('stair');
    const cards = p.offers.map((o, i) => offerCard(o, 'stair', i, null, p.taken.indexOf(i) >= 0)).join('')
      + (p.teach ? offerCard(p.teach, 'stair', 'teach', null, p.taken.indexOf('teach') >= 0) : '');
    const took = (run.reinforced || []).map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
    return `<section class="screen-head"><h1>The stair</h1><p>Word went up the stair, and more of the town came down after you. Take ${left} more${p.teach ? ', or spend a pick on the lesson' : ''}. New pieces wait on the bench.${ui.outcome ? `<br><span class="good">${esc(ui.outcome)}</span>` : ''}</p></section>
      ${coachBox()}${dismissedNote()}
      <div class="stair-art">${spr('i_stair', '', '#')}<span class="stair-left"><b>${left}</b> of ${p.picks} picks left${took.length ? ` · came down: ${took.map(u => esc(pl('player', u.type))).join(', ')}` : ''}</span></div>
      <div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="stair-done">Go down${left < p.picks ? ' with these' : ' alone'}</button>${dismissBtn()}</div>`;
  }
  /* The Dig's find (docs/ROGUELIKE.md 6): keep one of two relics, or leave both; the reward screen follows. */
  function renderFind() {
    const p = run.pending;
    tip('find');
    return `<section class="screen-head"><h1>${spr('i_find', '', '#')} A find</h1><p>The diggers turned something up in the spoil. Keep one; the spoils of the fight come next.</p></section>
      ${coachBox()}<div class="cards">${p.find.map((id, i) => offerCard({ kind: 'relic', id }, 'find', i)).join('')}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="find" data-id="">Leave ${p.find.length > 1 ? 'both' : 'it'}</button></div>`;
  }
  function renderRecruit() {
    const cards = run.pending.offers.map((o, i) => offerCard(o, 'recruit', i)).join('');
    return `<section class="screen-head"><h1>Lantern in the fog</h1><p>Survivors have found your camp. One of them can join you.</p></section>
      ${coachBox()}${dismissedNote()}<div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="recruit" data-id="">Turn them away</button>${dismissBtn()}</div>`;
  }
  function renderShop() {
    const p = run.pending;
    const services = Object.entries(Run.SERVICES).filter(([k]) => k !== 'cleanse' || run.army.some(u => u.quirks.indexOf('marked') >= 0))
      .filter(([k]) => k !== 'promote' || run.army.some(u => Run.canPromote(u, run)))
      .filter(([k]) => k !== 'teach' || run.army.some(u => !Run.studyWhy(run, u)));
    const hands = p.units.map((o, i) => offerCard(o, 'buy-unit', i, o.price, p.sold.indexOf('unit' + i) >= 0)).join('');
    const prov = p.provisions || [];
    if (prov.length || p.units.some(o => o.slot === 'specialist')) tip('provisions');
    return `<section class="screen-head"><h1>The trader</h1><p>A wagon with its lamps lit, parked where no road should be. He takes silver and doesn’t ask questions.${ui.outcome ? `<br><span class="good">${esc(ui.outcome)}</span>` : ''}</p></section>
      ${coachBox()}${dismissedNote()}<h2 class="section">Hands for hire</h2><p class="muted" style="margin:0 6px">A light piece, a middle one, a heavy one, a trap and a specialist.</p><div class="cards">${hands}</div>
      <h2 class="section">Curios</h2><div class="cards">${p.relics.map((o, i) => offerCard(o, 'buy-relic', i, o.price, p.sold.indexOf('relic' + i) >= 0)).join('')}</div>
      ${prov.length ? `<h2 class="section shelf-head">${spr('i_provisions', '', '#')}Provisions</h2><p class="muted" style="margin:0 6px">Silver and sanity, not new rules. Two on the shelf this visit.</p><div class="cards">${prov.map((o, i) => offerCard(o, 'buy-provision', i, o.price, p.sold.indexOf('provision' + i) >= 0)).join('')}</div>` : ''}
      <h2 class="section">Services</h2><div class="cards">${services.map(([k, s]) => `<article class="box card paper"><h3>${esc(s.name)}</h3><p>${esc(s.text)}</p><button type="button" class="btn" data-act="service" data-id="${k}" ${run.silver < Run.priceOf(run, s.price) ? 'disabled' : ''}>${spr('i_silver', '', '$')}${Run.priceOf(run, s.price)}</button></article>`).join('')}</div>
      <div class="center">${dismissBtn()}<button type="button" class="btn ghost" data-act="leave">Leave</button></div>`;
  }
  function renderCamp() {
    const canStudy = run.army.some(u => !Run.studyWhy(run, u));
    const canTrain = run.army.some(u => Run.canPromote(u, run));
    const reWhy = run.pending && run.pending.retrained ? 'One piece retrains a night.' : run.sanity < C.SANITY.retrain ? `It takes ${C.SANITY.retrain} sanity.` : !run.army.some(u => !Run.retrainWhy(run, u)) ? 'No 2 or 1 can retrain.' : '';
    if (canStudy || !reWhy) tip('camp');
    return `<section class="screen-head"><h1>A fire in the dark</h1><p>For one night, nothing comes. Choose how to spend it.${ui.outcome ? `<br><span class="good">${esc(ui.outcome)}</span>` : ''}</p></section>
      ${coachBox()}<div class="cards">
        <article class="box card paper"><span class="art">${spr('n_camp', '', '☼')}</span><h3>Rest</h3><p>Recover ${Run.restAmount(run)} sanity.</p><button type="button" class="btn" data-act="camp-rest">Rest</button></article>
        <article class="box card paper"><span class="art">${spr('i_star', '', '★')}</span><h3>Train</h3><p>Promote one piece a rank. A 1 takes up the calling of either 2, a runner becomes a 3.</p><button type="button" class="btn" data-act="pick-unit" data-id="camp" ${canTrain ? '' : 'disabled'}>Choose who</button></article>
        <article class="box card paper"><span class="art">${spr('i_teach', '', '?')}</span><h3>Study</h3><p>Teach one piece one of two abilities, common or uncommon.</p><button type="button" class="btn" data-act="study-pick" data-id="camp" ${canStudy ? '' : 'disabled'}>Choose who</button></article>
        ${Run.canWhelp(run) ? `<article class="box card paper"><span class="art">${unitSpr('player', 'runner')}</span><h3>Litters</h3><p>Two of your dogs whelp: a new ${esc(P('runner'))} joins the pack.</p><button type="button" class="btn" data-act="camp-whelp">Let them</button></article>` : ''}
      </div>
      <h2 class="section">Before you sleep</h2>
      <div class="cards camp-extra">
        <article class="box card paper"><span class="art">${spr('i_retrain', '', '~')}</span><span class="kind">${C.SANITY.retrain} sanity · the night stays yours</span><h3>Retrain</h3><p>One 2 or 1 changes role within its rank: ${esc(pl('player', 'runner'))} and ${esc(pl('player', 'seer'))}, ${esc(pl('player', 'assassin'))} and ${esc(pl('player', 'martyr'))}. It keeps its abilities.</p>${reWhy ? `<p class="full-line">${esc(reWhy)}</p>` : ''}<button type="button" class="btn" data-act="retrain-pick" ${reWhy ? 'disabled' : ''}>Choose who</button></article>
        <article class="box card paper"><span class="kind">Free · the night stays yours</span><h3>Dismiss</h3><p>Send a piece back up the stair. One that has fought goes with ${C.DISMISS_SILVER} silver. Your roster holds ${run.army.length}, with no limit.</p>${ui.dismissed ? `<p class="good">${esc(ui.dismissed)}</p>` : ''}<button type="button" class="btn ghost" data-act="dismiss-pick">Dismiss one</button></article>
      </div>`;
  }
  function renderEvent() {
    const e = Run.eventOf(run);
    const out = run.pending.outcome;
    const opts = Run.eventOptions(run);
    return `<section class="event"><div class="screen-head"><h1>${esc(e.title)}</h1></div>
      <div class="box paper"><p class="story">${esc(e.text)}</p>
      ${out != null ? `<p class="story eldt">${esc(out)}</p><div class="center"><button type="button" class="btn" data-act="event-done">Continue</button></div>`
        : `<div style="display:grid;gap:10px">${opts.map((o, i) => `<button type="button" class="btn ${i ? 'ghost' : ''} opt" data-act="event" data-id="${i}" ${o.ok ? '' : 'disabled'}><span>${esc(o.label)}</span><small>${esc(o.hint || '')}</small></button>`).join('')}</div>`}
      </div></section>`;
  }
  // The score screen's tally of your rules' firings over the descent (run.stats.fired), most first.
  function firedOver() {
    const f = Object.entries(run.stats.fired || {}).sort((a, b) => b[1] - a[1]);
    return f.length ? `<p class="fired-tally"><b class="rulet">What your rules did:</b> ${f.map(([r, n]) => `${esc(C.RULE_NAMES[r] || r)} ×${n}`).join(' · ')}</p>` : '';
  }
  function renderOver() {
    const o = run.over, s = run.stats;
    const text = o.won ? 'You came back. Not everyone did, and you will never talk about what you saw. But you came back.'
      : o.reason === 'defeat' ? 'You lost a fight, and with it the descent. The horrors keep the Lullaby until next year.'
      : o.reason === 'madness' ? 'Your mind gave way under the library. The party never came back up the stair.'
        : o.reason === 'army' ? 'No one is left who can fight. The fog closes over your camp.'
          : 'You turned back. The fog keeps what it took.';
    const unlocks = (run.newlyOpen || []).map(id => C.STARTS[id].name);
    return `<section class="screen-head"><h1 class="${o.won ? 'good' : 'bad'}">${o.won ? 'You returned' : 'Lost in the fog'}</h1><p>${esc(text)}</p></section>
      <div class="box" style="max-width:520px;margin:0 auto"><h2>${esc(run.startName)}</h2>
        <div class="bars" style="grid-template-columns:minmax(0,1fr) auto">
          <span>Reached</span><b>Floor ${ROMAN[o.act - 1]}</b>
          <span>Fights won</span><b>${s.wins} of ${s.fights}</b>
          <span>Ambushes</span><b>${s.ambushes}</b>
          <span>Horrors seen</span><b>${s.horrors}</b>
          <span>Horrors destroyed</span><b>${s.kills}</b>
        </div>
        ${firedOver()}
        ${unlocks.length ? `<p class="amb">Unlocked: ${unlocks.map(esc).join(', ')}.</p>` : ''}
        <div class="center"><button type="button" class="btn" data-act="starts">Begin a new descent</button><button type="button" class="btn ghost" data-act="title">Title</button></div>
      </div>`;
  }

  /* ---------- Modals ---------- */
  /* A list of chips in a modal, PAGE at a time (the roster has no limit, and a page of PAGE keeps a key on every
   * chip: 1 to 0, then letters). Earlier ([) and More (]) turn the page. */
  const PAGE = 20;
  function paged(rows) {
    if (rows.length <= PAGE) return rows.join('');
    const pages = Math.ceil(rows.length / PAGE), at = Math.max(0, Math.min(pages - 1, (modal && modal.page) | 0));
    return rows.slice(at * PAGE, at * PAGE + PAGE).join('')
      + `<div class="row page-row"><button type="button" class="btn ghost small" data-act="page-prev" ${at ? '' : 'disabled'}>Earlier</button><span class="muted">${at * PAGE + 1}-${Math.min(rows.length, at * PAGE + PAGE)} of ${rows.length}</span><button type="button" class="btn ghost small" data-act="page-next" ${at < pages - 1 ? '' : 'disabled'}>More</button></div>`;
  }
  function renderModal() {
    let el = $('#modal');
    if (!modal) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'modal'; el.className = 'modal'; document.body.append(el); }
    let body = '';
    if (modal.kind === 'relic') {
      const r = C.RELICS[modal.id];
      body = `<div class="insp-head"><span class="tile">${spr(r.icon, '', '◆')}</span><div><h2 style="margin:0">${esc(r.name)}</h2><span class="muted">${C.relicKind(r)}</span></div></div><p>${esc(r.text)}</p>${relicNotes(modal.id)}`;
    } else if (modal.kind === 'menu') {
      const inRun = page === 'run' && run;
      body = `<h2>Settings</h2>
        <label class="field" for="opt-deduce"><span>Deduction help</span><select id="opt-deduce" data-set="deduce">
          <option value="off" ${settings.deduce === 'off' ? 'selected' : ''}>Off: remember it yourself</option>
          <option value="marks" ${settings.deduce === 'marks' ? 'selected' : ''}>Pencil marks</option>
          <option value="odds" ${settings.deduce === 'odds' ? 'selected' : ''}>Pencil marks and odds</option></select></label>
        <label class="check" for="opt-enemyview"><input type="checkbox" id="opt-enemyview" data-set="enemyView" ${settings.enemyView ? 'checked' : ''}><span>Show what the horrors believe about your pieces</span></label>
        <label class="check" for="opt-sound"><input type="checkbox" id="opt-sound" data-set="sound" ${settings.sound ? 'checked' : ''}><span>Sound</span></label>
        <label class="check" for="opt-coach"><input type="checkbox" id="opt-coach" data-set="coach" ${settings.coach ? 'checked' : ''}><span>Coach: explain each rule the first time it comes up</span></label>
        <button type="button" class="btn ghost" data-act="coach-reset">Show every tip again</button>
        ${inRun ? `<div class="row" style="margin-top:12px">${run.mode === 'run' && run.screen !== 'over' ? (modal.confirm ? '<button type="button" class="btn eld" data-act="abandon-yes">Yes, abandon it</button>' : '<button type="button" class="btn ghost" data-act="abandon">Abandon the descent</button>') : ''}<button type="button" class="btn ghost" data-act="title">Title screen</button></div>
          ${run.mode === 'run' ? '<p class="dim">The descent is saved in this browser. Resume it from the title screen.</p>' : ''}` : ''}`;
    } else if (modal.kind === 'sanity') {
      const costs = TYPES.filter(t => C.revealCost(t, run.act) > 0).map(t => `${esc(E(t))} ${C.revealCost(t, run.act)}`);
      body = `<h2>Sanity and silver</h2>
        <p><b>Sanity ${run.sanity} of ${run.maxSanity}.</b> Seeing a horror for what it is costs sanity, more the deeper you go. On this floor: ${costs.length ? costs.join(', ') : 'nothing yet'}. The Eye in the Wall costs ${C.SANITY.eye} each time it sees one of your pieces.${C.STARTS[run.startId].run.raise ? ' The Order spends it to raise the fallen.' : ''}${run.relics.indexOf('last_dispatch') >= 0 ? ` Last Dispatch costs ${C.SANITY.dispatch} for each horror it shows.` : ''}${run.relics.indexOf('turned_eye') >= 0 ? ` A turned Eye costs ${C.SANITY.turnedEye} for each horror it sees.` : ''}</p>
        <p><b>Steel</b> (E, once a fight) costs ${Run.steelCost(run)} on this floor: this turn’s attack, if it would lose, draws back instead.${run.relics.indexOf('lantern') >= 0 ? ' While you carry the Bull’s-eye Lantern you do not need it: the Lantern draws back every losing attack for less.' : ''}</p>
        <p>A new floor raises the limit by ${C.SANITY.maxPerFloor} and gives nothing back. Rest sites, the trader’s inn, a fallen master, some relics and some events do. Below ${Math.ceil(run.maxSanity * C.SANITY.shaken)} (a quarter of the limit) you are shaken: one of your pieces starts each fight face up. At zero your pencil marks stop making sense and Steel is gone until you recover. Sanity never ends a descent; a lost fight does.</p>
        <p><b>Silver ${run.silver}.</b> Won fights and ambushes pay it; the trader takes it.</p>`;
    } else if (modal.kind === 'howto') {
      const marks = TYPES.map(t => `${C.MARKS.enemy[t]} ${E(t)}`).join(', ');
      const rankRows = TYPES.slice().sort(byRank).map(t => `<tr><td class="rk">${rankOf(t)}</td><td>${esc(P(t))}</td><td>${esc(E(t))}</td><td>${esc(C.rules('player', t, game() ? game().mods : undefined).slice(1).join(' '))}</td></tr>`).join('');
      body = `<h2>How to play</h2><div class="rules-page">
        <p class="lead">A game of hidden ranks, like Stratego. Both sides set their pieces face down. You know what the horrors brought, never where each one stands.</p>
        <h3>Win a fight</h3>
        <p>Take the horrors’ ${E('banner')}, or destroy every horror that can move. If they take your ${P('banner')}, or you run out of pieces that can move, you lose. At the turn limit (60) the side with the larger share of its strength still standing wins: each side is measured against what it brought, its higher ranks weighing more, so hiding a crowd of small pieces does not win. Equal shares are a draw. <b>A lost or drawn fight ends the descent.</b></p>
        <h3>Your turn</h3>
        <ul><li>Move one piece one square: up, down, left or right. Never diagonally.</li>
          <li>${C.plural('player', 'runner')} (and their ${C.plural('enemy', 'runner')}) run any distance in a straight line.</li>
          <li>Traps and books never move, unless a relic says so (Chalk in the Pocket, Walking Wards: traps only).</li>
          <li><b>Attack</b> by moving onto a horror. Both pieces are turned face up. The higher rank wins and the loser is destroyed; equal ranks both fall.</li></ul>
        <h3>The ranks</h3>
        <table class="ladder howto-ranks"><thead><tr><th>Rank</th><th>Yours</th><th>Theirs</th><th>What it does</th></tr></thead><tbody>${rankRows}</tbody></table>
        <h3>The three exceptions</h3>
        <ul><li>A <b>1</b> that attacks the enemy <b>7</b> destroys it. If the 7 attacks first, the 1 loses as usual.</li>
          <li>A <b>trap</b> destroys any piece that attacks it, except a <b>3</b>, which clears it.</li>
          <li>The <b>${P('martyr')}</b> and the <b>${E('martyr')}</b> take whatever destroys them down too. A <b>${P('seer')}</b> (and a ${E('seer')}) can draw back from one attack a fight that would lose.</li></ul>
        <h3>Finding out what they are</h3>
        <ul><li>The only sure way is to attack. That is the whole game: spend weak pieces to find their strong ones, and hide your own strong ones until they matter.</li>
          <li>Their moves give them away a little. A horror that moves can’t be a trap or their book. One that runs more than one square is a ${E('runner')}. (Where a side’s traps walk, as yours do with Chalk in the Pocket or Walking Wards, the other side’s marks keep “or a trap” on its pieces that have moved, and under Walking Wards on its runs too.)</li>
          <li><b>Pencil marks</b> on each hidden horror show what it could still be: ${marks}. With one of your pieces selected, point at a horror you can attack to see what would happen against each of them.</li>
          <li>Some relics teach you a <b>comparison</b> when a piece falls: whether a hidden horror is rank 4 or higher, or outranks the one that fell. It never names a piece and it is always true. It stays on the horror’s card with its reason, and a badge on the board says what it is (≥4: rank 4 or higher; ≤3: rank 3 or lower, or a piece that never moves).</li>
          <li>Some relics <b>count</b> or <b>show</b>: Deep Reconnaissance counts the traps among the hidden horrors of each of their rows (“1 of these 6 is a trap”); Scout Report compares a horror you picked with rank 4 as the fight starts. A few <b>show a horror outright</b>, each at its own price and with no count: Last Dispatch (a runner that falls lets you reveal a horror near it, for ${C.SANITY.dispatch} sanity) and Turned Eye (the Eyes in the Wall watch the horrors, each seeing once, for ${C.SANITY.turnedEye} sanity a sight). None can show their ${E('banner')}: that is found by attacking, or by the tide.</li>
          <li><b>Trades</b> (Sleight; Counterintelligence, Covered Pit, Elastic Defense and Shell Game on I): pieces that may have traded places go face down, and what each side knew of them is kept only where it is still true of all of them, with a note that at least one of them is the rank it had seen. A <b>Feint</b> (V) puts them face down untraded; nobody else can tell. A trap trades only by Covered Pit, and a book only by Elastic Defense, once a fight, while it is hidden. Under False Colors any face shown at the start may be a trap: the marks say so.</li></ul>
        <h3>The ground</h3>
        <ul><li>Shelving, water, brick and flesh stand where nothing can enter, and the Eyes in the Wall among them. With ${spr('r_kit', '', '')} <b>Engineer’s Kit</b> (J) a 3 of yours may raise a <b>barricade</b> ${spr('x_barricade', '', '')} on an empty square beside it, or clear one such square, once a fight: never an Eye, never in either side’s two rows, never so that the board is cut in two or a side is left with no move. A barricade is ground like any other: nothing stands on it, a tunnel passes under.</li></ul>
        <h3>Nerve</h3>
        <ul><li>${spr('i_steel', '', '')} <b>Steel</b> (E): once a fight, before you attack, pay sanity (${C.SANITY.steel[0]} on Floors I and II, ${C.SANITY.steel[2]} on III and IV, ${C.SANITY.steel[4]} on V and VI). If this turn’s attack would lose, your piece draws back instead, and both are still revealed; a trade still trades. It is spent on that attack whatever happens, or when the turn ends. At zero sanity you cannot steel yourself. While you carry the Bull’s-eye Lantern you are not offered Steel: the Lantern already draws back every losing attack, for less.</li>
          <li><b>Sanity does not come back with a new floor</b> (the limit rises by ${C.SANITY.maxPerFloor}). Rest sites, the inn, a fallen master and a few relics and events give it back. Under a quarter of the limit you are <b>shaken</b>: one of your pieces (never the ${P('banner')}) starts every fight face up. At zero your pencil marks go too.</li></ul>
        <h3>Relics that bend a fight</h3>
        <ul>${Object.values(C.RELICS).filter(r => r.howto).map(r => `<li>${spr(r.icon, '', '◆')} ${esc(r.howto)}</li>`).join('')}
          <li>Before a fight, <b>Rules in force</b> lists both sides’ rules: your doctrine, track and relics, and the horrors’ doctrine, twists and floor. In the fight its button (T) opens it again.</li></ul>
        <h3>Bluffing</h3>
        <p>The horrors only know what you have shown them, and they reason as you do. A <b>disguise</b> shows them a false rank until that piece fights, moves in a way the false rank can’t, or they see the real one.</p>
        <h3>Who takes the field</h3>
        <ul><li>Up to <b>${C.CAP} pieces</b> of any kind, plus your ${P('banner')}, on every floor. Your roster has no limit; the rest wait on the bench.</li>
          <li>Every fight begins with the <b>lineup</b>: tap a piece (or Enter on it) to move it between the lineup and the bench. <b>The horrors answer the strength you field</b>: stronger pieces bring more horrors, or stronger ones, and their army column shows what this lineup meets as you change it. A lineup with a 7 meets a 1 kept back for it; three 7s meet two (the Floor VI masters copy your own lineup instead). A place left empty takes a little off their answer. Their host has no limit either: a strong enough lineup meets any number of their 7s.</li>
          <li><b>Lock the lineup</b> (F): the horrors take their places without seeing yours, and then you arrange your pieces. The lineup you lock stays for the next fight; new pieces wait on the bench.</li>
          <li><b>No caps.</b> Nothing limits how many pieces you own or how many abilities a piece holds, and a relic that would break a fight if used freely has a price for each use rather than a count (the Lantern, A Borrowed Face, Conscription: see Relics above). The once-a-fight actions keep their count: Forward!, Sleight and Raise (Forced March and rites add to them), Steel, Deep Reconnaissance’s survey, Engineer’s Kit’s barricade, Salt Circle’s first attack, and the trades Counterintelligence, Covered Pit and Elastic Defense (the Trade button shows what is left). Shell Game has no count: every reveal without a fight readies it. Last Dispatch and Turned Eye have none either: each sight has its sanity price, and Scout Report picks one horror for each runner you field. You may <b>dismiss</b> a piece if you wish: at a rest site, at the trader, or on a screen that offers pieces (D). A piece that has fought goes with ${C.DISMISS_SILVER} silver; a piece a card on the screen names stays. Ironclad is offered to ranks 3 to 6 only, but a 6 that has it keeps it when it becomes a 7.</li></ul>
        <h3>The descent</h3>
        <ul><li>Six floors, each ending at its master. A master’s horrors fight by a rule of their own (the first line of the strip above the board, marked ✦ in their army column), and it has a twist. Between fights: trader, rest sites, recruits, events, elite fights for a relic.</li>
          <li><b>Most masters wake.</b> The strip above the board has two lines for one: <b>Asleep</b>, what it does now, and <b>Awake</b>, what wakes it (a turn, or so many falls), with a counter beside the turn. When it wakes the fight stops on its banner, something happens at once (its pieces swap, a fallen horror comes back, your pieces are seen), and its twists change for the rest of the fight. A turn trigger comes whatever you do (the Watchman, the Sleeper); the Mourner wakes on your own losses, which the horrors can force; the rest wake on their own falls, so you choose when: get into place first, or force it early.</li>
          <li><b>Build your army</b> on the way down: rewards, recruits, the trader and the stair bring new pieces, and any of them may come with an <b>ability</b>, a rule of its own printed on the piece (common, uncommon or rare). Only your pieces have abilities.</li>
          <li><b>After a won fight</b> take one of three cards, one from each lane: <b>Recruit</b> (a piece), <b>Relic</b> (a rule) or <b>Drill</b> (teach a piece an ability, promote it, retrain it, or for the Works a refit; a Teach, promotion or Retrain card names a piece of your last lineup three times as often as one on the bench), or <b>take silver</b> instead (${C.TAKE_SILVER[0]}, ${C.TAKE_SILVER[2]} or ${C.TAKE_SILVER[4]}, deeper floors paying more). Elites offer two relics, uncommon or better, and a piece with an uncommon ability, sometimes a lesson instead of a relic; masters a relic, a piece with a rare ability and a rare or legendary relic. The last master gives no spoils: the descent is won.</li>
          <li><b>Promotions</b> you choose may take up a calling: a 1 rises to either 2, a runner becomes a 3, the rest go up a rank. <b>Retrain</b> (at a rest site, ${C.SANITY.retrain} sanity, the night still yours) moves a 2 or a 1 sideways and keeps its abilities. A calling or a retraining keeps an animal or a machine its kind; the next rank up is whatever stands there. Either way the piece keeps every ability: an ability is never a reason it cannot be promoted, and one its new role cannot use becomes another of the same rarity (the screen says so). <b>Teach</b> gives one of two common or uncommon abilities: on a Drill card, at the stair, at a rest site (Study) or from the trader’s tutor (${C.TEACH_PRICE} silver).</li>
          <li><b>The stair</b> after each master: take ${2} of the 4 who came down after you (3 of 5 from Floor V), or spend one pick on the lesson.</li>
          <li><b>Relic cards</b> come common, uncommon, rare or legendary, rarer on deeper floors. After ${C.PITY_RARE} relic cards on reward screens with no rare among them, the next is rare; a rare you have been offered comes back only after every other rare has been; each legendary is offered once a descent, at most one to a screen, and once you hold one they come half as often. If no legendary has been offered by Floor III’s master, it offers one. One card on each screen leans toward what you already hold (your doctrine’s own kind left out). Every relic card says what it <b>works with</b> and <b>against</b>, and which of those you have.</li>
          <li><b>The trader</b> sells five hands (a light piece, a middle one, a heavy one, a trap and a <b>specialist</b>, a piece with an ability for certain), three relics (two common, one uncommon or rare, never legendary) and two things from the <b>Provisions</b> shelf: silver and sanity rather than rules (Library Stipend, dearer each floor; Laudanum; Ratcatcher’s Bounty; Smelling Salts; and from Floor III the Witch Bottle, once a descent). Provisions are never offered as a reward.</li>
          <li><b>The Dig’s finds</b> turn up two relics after a won fight: keep one, or leave both, before the fight’s spoils.</li>
          <li>Pieces that fall in a fight are back for the next one. Only losing a fight costs you anything, and it costs you the descent.</li>
          <li><b>Sanity</b> drains when you see horrors (more the deeper you go) and pays for Steel. A new floor does not refill it. Under a quarter of it one of your pieces starts each fight face up; at zero your pencil marks stop making sense and Steel is gone until you rest.</li>
          <li>Come back up from the Vault and a deeper descent opens, with one more rule against you.</li></ul>
        <h3>Controls</h3>
        <ul><li><b>Mouse or touch.</b> Click a piece, then a square. Every action has a button. Right-click the board, or click outside a box, to cancel.</li>
          <li><b>Keyboard.</b> Arrows or WASD move a cursor; Enter or Space acts; N picks your next piece; Esc cancels. Every button shows its key.</li>
          <li><b>What just happened</b> is the line above the board, the most important thing first (something found out, then something learned, then the rest). When a move did more, the line ends “+n more”: point at it, tap it or press L for the whole move. What you know of a piece, and why, stays on its card.</li></ul>
      </div>`;
    } else if (modal.kind === 'pick-unit') {
      // Every piece with a rank or a calling above it, a line for each result (a 1 has two callings); one its kind
      // holds back says why (Run.promoteWhy). Abilities never hold one back.
      const list = run.army.filter(u => C.PROMOTE[u.type] || C.CALLINGS[u.type]).slice().sort((a, b) => byRank(a.type, b.type) || b.kills - a.kills);
      const rows = [];
      for (const u of list) {
        const tos = Run.callingsOf(u, run);
        if (!tos.length) { rows.push(`<button type="button" class="unit-chip" data-act="promote" data-id="${u.uid}:" data-tip="unit:${u.uid}" disabled>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(Run.promoteWhy(u, run))}</span></span></button>`); continue; }
        for (const to of tos) { const why = Run.promoteWhy(u, run, to); rows.push(`<button type="button" class="unit-chip" data-act="promote" data-id="${u.uid}:${to}" data-tip="unit:${u.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', to)}<span><b>${esc(pl('player', u.type))}</b> to ${esc(pl('player', to))}<br><span class="muted">${esc(why || unitNote(u) || 'No kills yet')}</span></span></button>`); }
      }
      body = `<h2>Who trains?</h2>${modal.from === 'shop' ? `<p class="muted">Costs ${Run.priceOf(run, Run.SERVICES.promote.price)} silver.</p>` : '<p class="muted">A 1 may take up either 2; a runner becomes a 3; an animal or a machine takes up a calling only of its kind. It keeps its abilities.</p>'}<div class="roster">${paged(rows)}</div>`;
    } else if (modal.kind === 'study') {
      // Study (a rest site) or the trader's tutor: choose the piece, then one of its two abilities.
      const u = modal.uid && run.army.find(x => x.uid === modal.uid);
      const cost = modal.from === 'shop' ? `<p class="muted">Costs ${Run.priceOf(run, Run.SERVICES.teach.price)} silver.</p>` : '';
      if (u) {
        const qs = Run.studyChoices(run, u.uid);
        body = `<h2>Teach your ${esc(pl('player', u.type))}</h2>${cost}<div class="dismiss-who"><span class="tile you">${unitSpr('player', u.type)}</span><span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(unitNote(u) || 'No kills yet')}</span></span></div>
          <p>It learns the one you choose, for good:</p><div class="roster">${qs.map(q => `<button type="button" class="unit-chip" data-act="study" data-id="${q}">${spr('i_teach', '', '?')}<span><span class="quirk tier${C.QUIRKS[q].tier || 1}">${esc(C.QUIRKS[q].name)}</span> <span class="muted">${esc(C.TIER_NAME[C.QUIRKS[q].tier || 1])}</span><br>${esc(C.QUIRKS[q].text)}</span></button>`).join('')}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="study-back">Someone else</button></div>`;
      } else {
        const list = run.army.slice().sort(byUnit);
        body = `<h2>Who studies?</h2>${cost}<p class="muted">Each is offered two abilities, common or uncommon. A piece may hold any number.</p>
          <div class="roster">${paged(list.map(v => { const why = Run.studyWhy(run, v); return `<button type="button" class="unit-chip" data-act="study-who" data-id="${v.uid}" data-tip="unit:${v.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', v.type)}<span><b>${esc(pl('player', v.type))}</b><br><span class="muted">${esc(why || unitNote(v) || 'No abilities yet')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'retrain') {
      const list = run.army.filter(u => C.RETRAIN[u.type]).sort(byUnit);
      body = `<h2>Who retrains?</h2><p class="muted">Costs ${C.SANITY.retrain} sanity; the night stays yours. It keeps its abilities, and animals and machines stay their kind.</p>
        <div class="roster">${paged(list.map(u => { const why = Run.campRetrainWhy(run, u.uid), to = C.RETRAIN[u.type]; return `<button type="button" class="unit-chip" data-act="retrain" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', to)}<span><b>${esc(pl('player', u.type))}</b> to ${esc(pl('player', to))}<br><span class="muted">${esc(why || unitNote(u) || 'No kills yet')}</span></span></button>`; }))}</div>`;
    } else if (modal.kind === 'dismiss') {
      // Dismiss: choose whom (when it came from the button that asks), then confirm. It is the only lasting loss, and chosen.
      const u = modal.uid && run.army.find(x => x.uid === modal.uid);
      if (u) {
        const pay = Run.dismissPay(u), why = Run.dismissWhy(run, u.uid);
        body = `<h2>Dismiss your ${esc(pl('player', u.type))}?</h2>
          <div class="dismiss-who"><span class="tile you">${unitSpr('player', u.type)}</span><span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(unitNote(u) || 'No kills yet')}${run.lineup && run.lineup.indexOf(u.uid) >= 0 ? ' · in your lineup' : ''}</span></span></div>
          <p>It goes back up the stair${pay ? ` with ${pay} silver for the road` : ' with nothing: it has not fought yet'}. It cannot be undone.${run.lineup && run.lineup.indexOf(u.uid) >= 0 ? ' Its place in the lineup falls free.' : ''}</p>
          ${why ? `<p class="bad">${esc(why)}</p>` : ''}
          <div class="row"><button type="button" class="btn eld" data-act="dismiss-yes" ${why ? 'disabled' : ''}>Yes, dismiss it</button>${modal.picked ? '<button type="button" class="btn ghost" data-act="dismiss-pick">Someone else</button>' : ''}</div>`;
      } else {
        const list = run.army.slice().sort(byUnit);
        body = `<h2>Dismiss whom?</h2><p class="muted">Your roster holds ${run.army.length}, with no limit. A dismissed piece goes back up the stair, with ${C.DISMISS_SILVER} silver if it has fought.</p>
          <div class="roster">${paged(list.map(u => { const why = Run.dismissWhy(run, u.uid); return `<button type="button" class="unit-chip" data-act="dismiss-ask" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? `disabled title="${esc(why)}"` : ''}>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${why ? esc(why) : esc(unitNote(u) || 'No kills yet') + (Run.dismissPay(u) ? ` · ${Run.dismissPay(u)} silver` : '')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'pick-cleanse') {
      const list = run.army.filter(u => u.quirks.indexOf('marked') >= 0);
      body = `<h2>Cleanse whom?</h2><div class="roster">${paged(list.map(u => `<button type="button" class="unit-chip" data-act="cleanse" data-id="${u.uid}" data-tip="unit:${u.uid}">${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(unitNote(u))}</span></span></button>`))}</div>`;
    }
    el.innerHTML = `<div class="box paper" role="dialog" aria-modal="true">${body}<div class="center"><button type="button" class="btn ghost" data-act="close">Close</button></div></div>`;
  }

  /* ---------- Details cards: point at (or focus) any piece to read it ----------
   * One floating card, styled like the boxes. Targets are board cells and anything with data-tip:
   * "unit:<uid>" (a piece of your party), "type:<side>:<type>" (a rank), "offer:<action>:<index>".
   * A hidden horror's card says only what you have learned of it: the facts and the pencil marks. With one of
   * your pieces selected, a horror it can attack also shows what that attack would do. */
  const canHover = !!(window.matchMedia && window.matchMedia('(hover: hover)').matches);
  let tipFrom = null;      // { el, key, src: hover | focus | cursor | tap }
  let hoverEl = null, hoverTimer = 0;
  const li = x => `<li>${esc(x)}</li>`;
  function tipEl() {
    let el = $('#tooltip');
    if (!el) { el = document.createElement('div'); el.id = 'tooltip'; el.className = 'tooltip box paper'; el.setAttribute('role', 'tooltip'); el.hidden = true; document.body.append(el); }
    return el;
  }
  function tipHead(cls, art, title, sub) {
    return `<div class="tip-head"><span class="tile ${cls}">${art}</span><div><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  }
  const sideWord = (side, t) => (side === 'player' ? 'Yours' : 'A horror') + (INFO[t].mover ? ` · rank ${INFO[t].rank}` : ` · ${kindWord(t, side === 'player' ? 'player' : 'enemy')}`);
  // A master's doctrine line, on the card of a horror kind it changes.
  const typeRuled = t => { const g = game(); return g && C.doctrineTypes(g.mods.enemy).indexOf(t) >= 0 ? `<p class="thumb foe-rule"><b>✦ Theirs:</b> ${C.doctrineLines(g.mods.enemy).map(esc).join(' ')}</p>` : ''; };
  function typeTip(side, t, extra) {
    return tipHead(side === 'player' ? 'you' : 'foe', unitSpr(side, t), esc(pl(side, t)), sideWord(side, t)) + rulesList(side, t) + (side === 'enemy' ? typeRuled(t) : '') + (extra || '');
  }
  /* What a relic works with and against, printed on every relic card (docs/ROGUELIKE.md 6), with what of yours each
   * line means ("you have Captured Orders"), and the Standing Order it would replace. */
  function relicNotes(id) {
    const r = C.RELICS[id];
    if (!r) return '';
    const held = run && run.mode === 'run' ? { relics: run.relics, quirks: [].concat(...run.army.map(u => u.quirks)), types: run.army.map(u => u.type), party: run.startId } : {};
    const L = C.relicLinks(id, held);
    const have = list => list.length ? ` <span class="have">(you have ${esc(list.join(', '))})</span>` : '';
    return (r.works ? `<p class="rnote"><b class="good">Works with:</b> ${esc(r.works)}${have(L.with)}</p>` : '')
      + (r.against ? `<p class="rnote"><b class="bad">Works against:</b> ${esc(r.against)}${have(L.against)}</p>` : '')
      + (L.replaces ? `<p class="rnote"><b class="amb">Standing Order:</b> replaces your ${esc(L.replaces)}.</p>` : '');
  }
  function unitTip(u) {
    const g = run.fight && run.fight.game, p = g && g.pieces.find(x => x.owner === 'player' && x.unit === u.uid);
    return typeTip('player', u.type, `${quirkLines(u.quirks)}<p class="tip-kills">${kills(u, p)}</p>`);
  }
  function offerTip(o) {
    if (o.kind === 'unit') return typeTip('player', o.type, quirkLines(o.quirks) + '<p class="tip-kills">A new piece: no kills yet.</p>');
    if (o.kind === 'relic') { const r = C.RELICS[o.id]; return tipHead('', spr(r.icon, '', '◆'), esc(r.name), C.relicKind(r)) + `<p>${esc(r.text)}</p>` + relicNotes(o.id); }
    if (o.kind === 'refit' && o.choices) return tipHead('', spr('i_star', '', '★'), 'A refit', `3 parts · you have ${run.parts || 0}`) + `<p>A rank higher, armour (wins tied fights) or gears (moves two squares), each for the piece it names.</p>`;
    const u = run.army.find(x => x.uid === o.uid);
    if (!u) return '';
    if (o.kind === 'teach') return typeTip('player', u.type, `<div class="tip-sub">Learns one of</div>${quirkLines((o.choices || []).map(c => c.q))}${u.quirks.length ? `<div class="tip-sub">Has</div>${quirkLines(u.quirks)}` : ''}<p class="tip-kills">${kills(u)}</p>`);
    const to = o.kind === 'retrain' ? C.RETRAIN[u.type] : o.kind === 'promote' ? (o.to || (o.choices && o.choices[0] && o.choices[0].to) || Run.promoteTargets(u, run)[0] || C.PROMOTE[u.type] || u.type) : o.what === 'rank' ? C.PROMOTE[u.type] : u.type;
    const gain = o.what === 'armour' ? ['steady'] : o.what === 'gears' ? ['quick'] : [];
    return typeTip('player', to, `${gain.length ? `<div class="tip-sub">Gains</div>${quirkLines(gain)}` : ''}${quirkLines(u.quirks)}<p class="tip-kills">${to !== u.type ? `Now your ${esc(pl('player', u.type))}. ` : ''}${kills(u)}</p>`);
  }
  function cellTip(r, c) {
    const g = game();
    if (!g) return '';
    if (Engine.isLake(g, r, c)) {
      if (Engine.barricades(g).some(([br, bc]) => br === r && bc === c)) {
        const mine = ((g.memo && g.memo.player && g.memo.player.fortify && g.memo.player.fortify.raised) || []).some(([br, bc]) => br === r && bc === c);
        return tipHead(mine ? 'you' : 'foe', spr('x_barricade', '', '#'), 'A barricade', mine ? 'raised by your Engineer’s Kit' : 'raised by the horrors')
          + `<p>Nothing can stand on it or pass through it; a tunnel passes under. A 3 with Engineer’s Kit can clear it.</p>`;
      }
      if (!(g.eyes || []).some(([er, ec]) => er === r && ec === c)) return '';
      const shutEye = Engine.eyesTurner(g) ? !Engine.openEyes(g).some(([er, ec]) => er === r && ec === c) : g.mods.player.mirror;
      return tipHead('foe', spr(shutEye ? 'x_eye_shut' : 'x_eye', '', 'O'), 'The Eye in the Wall', 'set in the masonry') + `<p>${eyeText(r, c)}</p>`;
    }
    const p = Engine.pieceAt(g, r, c);
    if (!p) return '';
    const where = sq([r, c]);
    if (p.owner === 'player') {
      const u = unitOf(p);
      let belief = '';
      if (settings.enemyView && !p.revealed && !p.mask && g.phase !== 'deploy') {
        const b = enemyBelief().pieces[p.id];
        if (b) belief = `<div class="tip-sub">What the horrors think it is</div><ul class="tip-odds">${TYPES.filter(t => b.probs[t] > 0.005).sort((x, y) => b.probs[y] - b.probs[x]).map(t => `<li>${esc(nm('player', t))} <b>${pct(b.probs[t])}</b></li>`).join('')}</ul>`;
      }
      return tipHead('you', unitSpr('player', p.type), 'Your ' + esc(pl('player', p.type)), `On ${where} · ${INFO[p.type].mover ? 'rank ' + INFO[p.type].rank : kindWord(p.type, 'player')}`)
        + rulesList('player', p.type) + quirkLines(p.quirks) + `<ul class="facts">${myFacts(p).map(li).join('')}</ul>${belief}<p class="tip-kills">${kills(u, p)}</p>`;
    }
    if (p.revealed || g.phase === 'over') return typeTip('enemy', p.type, `<ul class="facts"><li>${p.revealed ? 'Revealed' : 'Never revealed during the fight'}, on ${where}.</li></ul>${attackTip(p, null)}`);
    const mode = deduceMode(), b = playerBelief().pieces[p.id];
    let body = tipHead('foe', spr('e_hidden', '', '?'), 'A hidden horror', `On ${where}`) + `<ul class="facts">${hiddenFacts(p).map(li).join('')}</ul>`;
    if (mode === 'marks' && b) body += `<div class="tip-sub">${b.cands.length === 1 ? 'Deduced' : 'It could be'}</div>${candsHtml(b)}`;
    else if (mode === 'odds' && b) body += `<div class="tip-sub">Odds, from what you’ve seen</div><ul class="tip-odds">${TYPES.filter(t => b.probs[t] > 0).sort((x, y) => b.probs[y] - b.probs[x]).map(t => `<li>${esc(pl('enemy', t))} <b>${pct(b.probs[t])}</b></li>`).join('')}</ul>`;
    else if (mad()) body += '<p class="eldt">Your notes swim on the page. You can’t make sense of them.</p>';
    else body += '<p class="muted">Deduction help is off. Attack it to find out.</p>';
    return body + attackTip(p, b);
  }
  /* With one of your pieces selected and this horror in its reach: what the attack would do. Against a
   * hidden horror, what happens against each thing it could be (pencil marks) or the odds (odds mode). */
  function attackTip(q, b) {
    const g = game(), sel = ui.sel && byId(ui.sel);
    if (!g || g.phase !== 'battle' || ui.lastFight || !sel || sel.owner !== 'player' || !q.alive) return '';
    if (!Engine.movesFor(g, sel).some(m => m.attack === q.id)) return '';
    // A draw-back with no count (the Planchette, the Catalogue, the Lantern) saves a loss, never a trade.
    const back = Engine.drawsBack(g, sel, 'defender'), backTie = Engine.drawsBack(g, sel, 'both');
    const word = t => {
      const r = Engine.outcome(sel.type, t, oddsOpts(sel, q));
      return r === 'attacker' || r === 'capture' ? ['wins', 'good'] : r === 'defender' ? [back ? 'draws back' : 'loses', back ? 'amb' : 'bad'] : [backTie ? 'draws back' : 'both fall', 'amb'];
    };
    // Pincer's note, only where a tie could happen (q known to be of sel's rank, or one of its candidates) and only
    // where the engine gives that tie to you by Pincer: a horror that wins ties too (a doctrine's Steady) leaves
    // it a tie, and both fall. Read from the same fight options as the odds below, so the two never disagree.
    const ties = t => INFO[t] && INFO[t].mover && INFO[t].rank === INFO[sel.type].rank;
    const tying = !g.mods.player.pincer ? [] : q.revealed ? [q.type].filter(ties) : b ? b.cands.filter(ties) : [];
    const v = tying.length ? Engine.viewFor(g, 'player') : null;
    const won = tying.filter(t => Engine.pincerWins(v, Engine.byId(v, sel.id), Engine.byId(v, q.id), t));
    const anvil = won.length && Engine.pincerAnvil(g, sel, q);
    const head = `<div class="tip-sub">If your ${esc(nm('player', sel.type))} attacks</div>` +
      (anvil ? `<p class="rnote"><b class="good">Pincer:</b> your ${esc(nm('player', anvil.type))} stands just beyond it, so a tie is yours${won.length < tying.length ? ' unless the horror wins ties too' : ''}.</p>` : '');
    if (q.revealed) { const [w, c] = word(q.type); return `${head}<p>It <b class="${c}">${w}</b>.</p>`; }
    const mode = deduceMode();
    if (!b || mode === 'off') return '';
    if (mode === 'odds') {
      const o = Deduce.attackOdds(sel.type, b.probs, oddsOpts(sel, q));
      return `${head}<p>Win <b class="good">${pct(o.win)}</b> · lose <b class="bad">${pct(o.lose)}</b> · both fall <b class="amb">${pct(o.tie)}</b></p>`;
    }
    return `${head}<ul class="vs">${b.cands.map(t => { const [w, c] = word(t); return `<li>${esc(nm('enemy', t))}: <b class="${c}">${w}</b></li>`; }).join('')}</ul>`;
  }
  // A piece in the army columns. One on the board reads as its square does; a fallen one as its rank, struck.
  function pieceTip(id) {
    const g = game(), p = g && Engine.byId(g, id);
    if (!p || !p.type || !INFO[p.type]) return '';
    if (p.alive && p.r != null) return cellTip(p.r, p.c);
    if (p.owner === 'player') {
      const u = unitOf(p);
      return typeTip('player', p.type, `${quirkLines(p.quirks)}<ul class="facts"><li>Destroyed in this fight. Every piece recovers after a fight.</li></ul><p class="tip-kills">${kills(u, p)}</p>`);
    }
    return typeTip('enemy', p.type, '<ul class="facts"><li>Destroyed.</li></ul>');
  }
  /* A horror in the army columns not found yet: you know its kind (the army list is public), not where it
   * stands. The card gives the pencil marks by kind, the squares it could be on, never which piece is which. */
  function hiddenKindTip(t) {
    const g = game();
    if (!g) return '';
    const of = g.pieces.filter(p => p.owner === 'enemy' && p.type === t);
    const left = of.filter(p => p.alive && !p.revealed).length;
    const facts = `<ul class="facts"><li>${left} of ${of.length} not found yet: you don’t know where ${left > 1 ? 'they stand' : 'it stands'}.</li></ul>`;
    const hidden = g.pieces.filter(p => p.owner === 'enemy' && p.alive && !p.revealed && p.r != null);
    const mode = deduceMode(), b = mode === 'off' ? null : playerBelief();
    const squares = list => list.map(p => sq([p.r, p.c])).sort().join(', ');
    let notes;
    if (g.phase === 'deploy') notes = '<p class="muted">The fight hasn’t started: every horror could be anywhere in their rows.</p>';
    else if (mode === 'marks') {
      const could = hidden.filter(p => b.pieces[p.id] && b.pieces[p.id].cands.indexOf(t) >= 0);
      const sure = could.filter(p => b.pieces[p.id].cands.length === 1), maybe = could.filter(p => b.pieces[p.id].cands.length > 1);
      notes = `<div class="tip-sub">Your pencil marks</div><p>${sure.length ? `Deduced on ${squares(sure)}. ` : ''}${maybe.length ? `It could be on ${squares(maybe)}.` : sure.length ? '' : 'No square left for it.'}</p>`;
    } else if (mode === 'odds') {
      const odds = hidden.map(p => [p, b.pieces[p.id] ? b.pieces[p.id].probs[t] || 0 : 0]).filter(x => x[1] > 0.005).sort((x, y) => y[1] - x[1]);
      notes = `<div class="tip-sub">Most likely squares</div>${odds.length ? `<ul class="tip-odds">${odds.slice(0, 8).map(([p, v]) => `<li>${sq([p.r, p.c])} <b>${pct(v)}</b></li>`).join('')}</ul>` : '<p>No square left for it.</p>'}`;
    } else if (mad()) notes = '<p class="eldt">Your notes swim on the page. You can’t make sense of them.</p>';
    else notes = '<p class="muted">Deduction help is off. Attack to find out.</p>';
    return tipHead('foe hidden-kind', unitSpr('enemy', t), esc(pl('enemy', t)), 'A horror not found yet · ' + kindWord(t, 'enemy')) + rulesList('enemy', t) + typeRuled(t) + facts + notes;
  }
  /* The move's whole report, for the details-card slot: every sentence whole, the most important first. */
  function reportTip() {
    const rep = ui.report;
    if (!rep || !rep.items || !rep.items.length) return '';
    return `<div class="tip-sub">${esc(rep.head || 'This move')}</div><ul class="rep-list">${rep.items.map(it =>
      `<li class="${it.cls || ''}">${it.icon ? `<span class="rep-icon">${spr(it.icon, '', '◆')}</span>` : '<span class="dot"></span>'}<span>${esc(it.text)}</span></li>`).join('')}</ul>`;
  }
  function tipHtml(el) {
    if (!el || !el.isConnected) return '';
    if (el.classList.contains('cell')) return page === 'run' && run ? cellTip(+el.dataset.r, +el.dataset.c) : '';
    const [kind, a, b] = (el.dataset.tip || '').split(':');
    if (!run) return '';
    if (kind === 'unit') { const u = run.army && run.army.find(x => x.uid === a); return u ? unitTip(u) : ''; }
    if (kind === 'type') return INFO[b] ? typeTip(a, b) : '';
    if (kind === 'piece') return pieceTip(a);
    if (kind === 'hid') return INFO[a] ? hiddenKindTip(a) : '';
    if (kind === 'offer') { const o = offerOf(a, b); return o ? offerTip(o) : ''; }
    if (kind === 'report') return reportTip();
    return '';
  }
  const tipKey = el => el.classList.contains('cell') ? `cell:${el.dataset.r}:${el.dataset.c}` : el.dataset.tip;
  function findTip(key) {
    if (key.indexOf('cell:') === 0) { const [, r, c] = key.split(':'); return document.querySelector(`.cell[data-r="${r}"][data-c="${c}"]`); }
    return document.querySelector(`[data-tip="${CSS.escape(key)}"]`);
  }
  function placeTip(t, el) {
    const vw = document.documentElement.clientWidth, vh = window.innerHeight, m = 10;
    t.style.width = '';
    const r = el.getBoundingClientRect();
    let tw = t.offsetWidth, th = t.offsetHeight, x = null, y = null;
    // On the board, or in the army columns beside it, the card stands beside the arena, level with the piece,
    // when the window leaves room there. Otherwise it lies over the far side of the arena from the piece,
    // so the piece and the squares round it stay in sight. On a phone it takes the top or bottom of the screen.
    const arena = ((el.classList.contains('cell') || el.closest('.armycol')) && el.closest('.arena')) || (el.classList.contains('report') && $('.arena'));
    if (arena && vw < 600) {
      t.style.width = (vw - 2 * m) + 'px'; tw = t.offsetWidth; th = t.offsetHeight; x = m;
      y = r.top + r.height / 2 < vh / 2 ? vh - th - m : m;
    } else if (arena) {
      const rs = [...arena.querySelectorAll('.housing, .armycol')].map(x => x.getBoundingClientRect()).filter(x => x.width);
      const b = { left: Math.min(...rs.map(x => x.left)), right: Math.max(...rs.map(x => x.right)) };
      const roomL = b.left - 2 * m, roomR = vw - b.right - 2 * m, onLeft = r.left + r.width / 2 < (b.left + b.right) / 2;
      const fit = w => { t.style.width = Math.min(340, w) + 'px'; tw = t.offsetWidth; th = t.offsetHeight; };
      if (Math.max(roomL, roomR) >= 260) {
        const right = roomR >= 260 && (onLeft || roomL < 260);
        fit(right ? roomR : roomL); x = right ? b.right + m : b.left - m - tw;
      } else x = onLeft ? b.right - tw : b.left;
      // Never over the bar above the arena (its buttons and the coach) when the card fits below it.
      y = Math.max(arena.getBoundingClientRect().top, r.top + r.height / 2 - th / 2);
    }
    // An offer card's details go below it, so the cards beside it (and their buttons) stay in sight.
    if (x == null && el.classList.contains('card') && r.bottom + m + th <= vh) { x = r.left; y = r.bottom + m; }
    if (x == null) {
      if (r.right + m + tw <= vw) { x = r.right + m; y = r.top; }
      else if (r.left - m - tw >= 0) { x = r.left - m - tw; y = r.top; }
      else { x = r.left + r.width / 2 - tw / 2; y = r.bottom + m + th <= vh ? r.bottom + m : r.top - m - th; }
    }
    t.style.left = Math.round(Math.max(m, Math.min(vw - tw - m, x))) + 'px';
    t.style.top = Math.round(Math.max(m, Math.min(vh - th - m, y))) + 'px';
  }
  // The other members of the zones a pointed-at piece is in are outlined on the board.
  function markZone(el) {
    document.querySelectorAll('.cell.zone-mate').forEach(c => c.classList.remove('zone-mate'));
    const g = game();
    if (!el || !el.classList || !el.classList.contains('cell') || !g || !g.zones) return;
    const p = Engine.pieceAt(g, +el.dataset.r, +el.dataset.c);
    if (!p) return;
    const ids = new Set();
    for (const obs of ['player', 'enemy']) for (const z of zonesOf(obs, p)) if (obs === 'player' || p.owner === 'player') z.ids.forEach(id => id !== p.id && ids.add(id));
    for (const id of ids) { const q = Engine.byId(g, id); const c = q && q.alive && findTip(`cell:${q.r}:${q.c}`); if (c) c.classList.add('zone-mate'); }
  }
  function showTip(el, src) {
    markZone(el);
    const html = tipHtml(el);
    if (!html) return hideTip();
    const t = tipEl();
    t.innerHTML = html; t.hidden = false;
    t.classList.toggle('side-foe', !!el.querySelector && (!!el.querySelector('.piece.foe') || el.matches('.pc.foe, .armycol.foe [data-tip]')));
    placeTip(t, el);
    tipFrom = { el, key: tipKey(el), src };
  }
  function hideTip() {
    clearTimeout(hoverTimer);
    tipFrom = null;
    markZone(null);
    const t = $('#tooltip');
    if (t) t.hidden = true;
  }
  // After every render the card follows its target (the same square, row or card), or goes.
  function refreshTip() {
    if (boardShown() && ui.kbd && ui.cursor && !(ui.lastFight && ui.showEnd)) {
      const cell = findTip(`cell:${ui.cursor.r}:${ui.cursor.c}`);
      if (cell && tipHtml(cell)) return showTip(cell, 'cursor');
    }
    if (!tipFrom) return;
    if (tipFrom.src === 'cursor') return hideTip();
    const el = tipFrom.el.isConnected ? tipFrom.el : findTip(tipFrom.key);
    if (!el || (modal && !el.closest('#modal'))) return hideTip();
    showTip(el, tipFrom.src);
  }
  function bindTips() {
    document.addEventListener('mouseover', e => {
      if (!canHover) return;
      const t = e.target.closest('[data-tip], .cell');
      if (t === hoverEl) return;
      hoverEl = t;
      clearTimeout(hoverTimer);
      if (!t) { if (tipFrom && tipFrom.src === 'hover') hideTip(); return; }
      const open = tipFrom && tipFrom.src === 'hover';
      hoverTimer = setTimeout(() => showTip(t, 'hover'), open ? 40 : 260);
    });
    document.addEventListener('mouseout', e => {
      if (e.relatedTarget) return;
      hoverEl = null;
      if (tipFrom && tipFrom.src === 'hover') hideTip(); else clearTimeout(hoverTimer);
    });
    document.addEventListener('focusin', e => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (t && e.target.matches(':focus-visible')) showTip(t, 'focus');
      else if (tipFrom && (tipFrom.src === 'focus' || tipFrom.src === 'cursor')) hideTip();   // Tab moved on from the board or a row
    });
    document.addEventListener('focusout', e => { if (!e.relatedTarget && tipFrom && tipFrom.src === 'focus') hideTip(); });
    window.addEventListener('scroll', () => { if (tipFrom && tipFrom.src !== 'cursor') hideTip(); }, { passive: true });
    window.addEventListener('resize', () => { if (tipFrom && tipFrom.el.isConnected) placeTip(tipEl(), tipFrom.el); drawPaths(); });
  }
  // On a touch screen a tap on a row or card (not on its button) shows its card; a tap elsewhere hides it.
  function tapTip(e) {
    if (canHover) return false;
    if (e.target.closest('.rep-more')) return false;
    const t = e.target.closest('[data-tip]');
    if (t && !e.target.closest('[data-act]')) { if (tipFrom && tipFrom.el === t) hideTip(); else showTip(t, 'tap'); return true; }
    if (tipFrom && tipFrom.src === 'tap') hideTip();
    return false;
  }

  /* ---------- Input ---------- */
  function onAct(act, id, el) {
    SND.unlock();
    switch (act) {
      case 'cell': return onCell(+el.dataset.r, +el.dataset.c);
      case 'continue': {
        const saved = store.get('facedown.run', null);
        if (!Run.canResume(saved)) return;
        run = Run.sanitize(saved); page = 'run'; ui = fresh(); modal = null; tab = 'game';
        C.setParty(run.startId);
        if (inLineup()) say(lineupOpening(), run.fight.kind === 'boss' ? 'eld' : '');
        else if (run.fight) {
          // The report as it stood is saved with the fight (run.fight.report), so a reload shows it.
          const g = run.fight.game, rep = run.fight.report;
          if (rep && Array.isArray(rep.items) && rep.items.length) ui.report = rep;
          else say(g.phase === 'deploy' ? `${run.fight.name}. ${run.fight.text}` : `You return to ${run.fight.name}. The fight is where you left it.`, run.fight.kind === 'boss' ? 'eld' : '');
        }
        resumeFight(); render(); return;
      }
      case 'starts': page = 'starts'; modal = null; return render();
      case 'begin': return startRun(id);
      case 'coach-ok': coachDone(); return render();
      case 'wake-ok': return wakeDone();
      case 'forward': case 'action': {
        const ev = Run.useAction(run, act === 'forward' ? 'forward' : id, null);
        if (ev) { const fired = Engine.firedFor(ev, 'player'); SND.play('select'); setReport(fired.map(e => firedLine(e))); ruleTips(fired); }
        return render();
      }
      case 'rulesin': ui.rules = !rulesOpen(game()); return render();
      case 'report-more': {
        // The move's whole report, beside the board; pressed again (or a click elsewhere), it closes.
        if (tipFrom && tipFrom.key === 'report' && tipFrom.src === 'pin') hideTip();
        else { const r = $('.report'); if (r) showTip(r, 'pin'); }
        return;
      }
      case 'sleight': ui.sleightMode = !ui.sleightMode; ui.sleightFirst = null; ui.sel = null; ui.prodMode = false; ui.tradeMode = false; ui.fortifyMode = false; return render();
      case 'survey': {
        const bys = surveyBys();
        if (bys.length === 1 && !ui.surveyMode) return survey(bys[0]);
        ui.surveyMode = !ui.surveyMode; ui.dispatchMode = false; ui.prodMode = false; ui.sleightMode = false; ui.tradeMode = false; ui.fortifyMode = false;
        if (ui.surveyMode && ui.sel && bys.indexOf(ui.sel) >= 0) return survey(ui.sel);
        ui.sel = null; return render();
      }
      case 'dispatch': {
        const ts = dispatchTargets();
        ui.dispatchMode = !ui.dispatchMode; ui.surveyMode = false; ui.prodMode = false; ui.sleightMode = false; ui.tradeMode = false; ui.fortifyMode = false; ui.sel = null;
        // A single horror in reach is shown at once.
        if (ui.dispatchMode && ts.length === 1) return dispatchClick(byId(ts[0].at));
        return render();
      }
      case 'fortify': {
        ui.fortifyMode = !ui.fortifyMode; ui.surveyMode = false; ui.dispatchMode = false; ui.prodMode = false; ui.sleightMode = false; ui.tradeMode = false;
        // A 3 already selected that can work is taken as the one that works.
        ui.fortifyBy = ui.fortifyMode && ui.sel && fortifyTargets().some(t => t.by === ui.sel) ? ui.sel : null;
        ui.sel = null; return render();
      }
      case 'scoutmode': ui.scoutMode = !ui.scoutMode; ui.maskMode = false; ui.maskFor = null; ui.deploySel = null; return render();
      case 'eyes': { const g = game(); Engine.deployAction(g, 'player', 'eyes', !g.mods.player.eyesTurned); SND.play('select'); return render(); }
      case 'prod': ui.prodMode = !ui.prodMode; ui.prodBy = ui.prodMode && ui.sel ? ui.sel : null; ui.sel = null; ui.sleightMode = false; ui.tradeMode = false; ui.fortifyMode = false; return render();
      case 'trade': {
        ui.tradeMode = !ui.tradeMode; ui.tradeB = null; ui.sleightMode = false; ui.prodMode = false; ui.fortifyMode = false;
        // A revealed piece already selected is taken as the one to trade.
        ui.tradeA = ui.tradeMode && ui.sel && tradeTargets().some(t => t.a === ui.sel) ? ui.sel : null;
        ui.sel = null;
        return render();
      }
      case 'trade-go': return tradeGo(id === '1');
      case 'steel': {
        const ev = Run.useAction(run, 'steel', null);
        if (ev) { const fired = Engine.firedFor(ev, 'player'); SND.play('select'); setReport(fired.map(e => firedLine(e)).concat(twistLines(ev))); ruleTips(fired); if (ev.sanityLoss) floatSanity(-ev.sanityLoss); }
        return render();
      }
      case 'raise': {
        const out = Run.raise(run);
        if (out) {
          const p = byId(out.raised), fired = Engine.firedFor(out, 'player');
          const others = fired.filter(e => e.rule !== 'raise').map(e => firedLine(e));
          setReport([firedLine(fired.find(e => e.rule === 'raise'), `The tide gives back: your ${pl('player', p.type)} rises on your back row, face down.`), ...twistLines(out), ...others]);
          ruleTips(fired); floatSanity(-out.sanityLoss); SND.play('gaze');
        }
        return render();
      }
      case 'coach-reset': meta.tips = {}; saveMeta(); ui.coach = null; ui.coachQueue = []; return render();
      case 'depth-up': case 'depth-down': {
        const maxD = meta.depth || 0, d = Math.min(meta.depthPick || 0, maxD);
        meta.depthPick = Math.max(0, Math.min(maxD, d + (act === 'depth-up' ? 1 : -1))); saveMeta(); SND.play('tick'); return render();
      }
      case 'quick': return quick(id);
      case 'title': return toTitle();
      case 'howto': modal = { kind: 'howto' }; return render();
      case 'menu': modal = { kind: 'menu' }; return render();
      case 'roster': case 'tab': tab = id === 'game' ? 'game' : 'army'; hideTip(); SND.play('tick'); return render();
      case 'tab-back': tab = 'game'; hideTip(); return render();
      case 'relic': modal = { kind: 'relic', id }; return render();
      case 'sanity': modal = { kind: 'sanity' }; return render();
      case 'close': modal = null; return render();
      case 'abandon': modal.confirm = true; return render();
      case 'abandon-yes': fightToken++; run.fight = null; run.over = { won: false, reason: 'abandoned', act: run.act }; run.screen = 'over'; recordRunEnd(); modal = null; ui = fresh(); return render();
      case 'node': ui.outcome = null; return enterNode(id);
      // Deploy
      case 'shuffle': if (run.mode === 'run') Run.reshuffle(run); else { const g = game(); Engine.placeArmy(g, 'player', AI.chooseSetup(g, 'player')); } ui.deploySel = null; SND.play('move'); return render();
      case 'maskmode': ui.maskMode = !ui.maskMode; ui.maskFor = null; ui.benchSel = null; ui.scoutMode = false; return render();
      case 'mask': { const g = game(); if (ui.maskFor) Engine.setMask(g, ui.maskFor, id || null); SND.play('select'); return render(); }
      case 'bench': ui.benchSel = ui.benchSel === id ? null : id; ui.maskMode = false; return render();
      case 'start': ui.rules = null; ui.scoutMode = false; return beginFight();
      case 'lu': lineupToggle(id); return render();
      case 'lock': return lockLineup();
      // Battle
      case 'result': ui.showEnd = true; return render();
      case 'board': ui.showEnd = false; return render();
      case 'continue-fight':
        if (run.mode === 'quick') return quick(run.presetId);
        ui = fresh(); return render();
      // Screens
      case 'reward': {
        const [i, sub] = id === '' ? [null, null] : String(id).split('.').map(Number);
        const t = Run.chooseReward(run, i, Number.isFinite(sub) ? sub : null);
        if (t == null) return render();
        if (run.screen === 'over') recordRunEnd(); ui = fresh(); ui.outcome = t; SND.play(i == null ? 'coin' : 'select'); return render();
      }
      case 'stair': {
        const [k, sub] = String(id).split('.');
        const t = Run.stairPick(run, k === 'teach' ? 'teach' : +k, sub != null ? +sub : null);
        if (t) { ui = fresh(); ui.outcome = t; SND.play('select'); }
        return render();
      }
      case 'stair-done': Run.stairDone(run); ui = fresh(); return render();
      case 'study-pick': modal = { kind: 'study', from: id || 'camp' }; hideTip(); return render();
      case 'study-who': modal.uid = id; hideTip(); return render();
      case 'study-back': modal.uid = null; return render();
      case 'study': {
        const from = modal && modal.from, uid = modal && modal.uid; modal = null;
        const t = from === 'shop' ? Run.buy(run, 'teach', uid, id) : Run.campStudy(run, uid, id);
        if (t) { if (from !== 'shop') ui = fresh(); ui.outcome = t; SND.play(from === 'shop' ? 'coin' : 'select'); }
        return render();
      }
      case 'retrain-pick': modal = { kind: 'retrain' }; hideTip(); return render();
      case 'retrain': {
        const before = run.sanity; modal = null;
        const t = Run.campRetrain(run, id);
        if (t) { ui.outcome = t; SND.play('select'); render(); floatSanity(run.sanity - before); return; }
        return render();
      }
      case 'recruit': { const t = Run.recruitPick(run, id === '' ? null : +id); ui = fresh(); ui.outcome = t; return render(); }
      case 'buy-unit': case 'buy-relic': case 'buy-provision': { const t = Run.buy(run, act.slice(4), +id); if (t) { ui.outcome = t; SND.play('coin'); } return render(); }
      case 'find': { const t = Run.takeFind(run, id === '' ? null : +id); if (t) { ui = fresh(); ui.outcome = t; SND.play('select'); } return render(); }
      case 'service':
        if (id === 'promote') { modal = { kind: 'pick-unit', from: 'shop' }; return render(); }
        if (id === 'teach') { modal = { kind: 'study', from: 'shop' }; return render(); }
        if (id === 'cleanse') { modal = { kind: 'pick-cleanse' }; return render(); }
        { const t = Run.buy(run, id); if (t) { ui.outcome = t; SND.play('coin'); if (id === 'rest') floatSanity(12); } } return render();
      case 'leave': Run.leave(run); ui = fresh(); return render();
      case 'camp-rest': { const n = Run.restAmount(run); const t = Run.campRest(run); ui = fresh(); ui.outcome = t; render(); floatSanity(n); return; }
      case 'camp-whelp': { const t = Run.campWhelp(run); ui = fresh(); ui.outcome = t; SND.play('select'); return render(); }
      case 'pick-unit': modal = { kind: 'pick-unit', from: id }; return render();
      case 'promote': {
        const from = modal && modal.from; modal = null;
        const [uid, to] = String(id).split(':');
        const t = from === 'camp' ? Run.campTrain(run, uid, to || undefined) : Run.buy(run, 'promote', uid, to || undefined);
        if (t) { if (from === 'camp') ui = fresh(); ui.outcome = t; SND.play('coin'); }
        return render();
      }
      case 'dismiss-pick': modal = { kind: 'dismiss' }; hideTip(); return render();
      case 'page-prev': case 'page-next': if (modal) modal.page = Math.max(0, (modal.page | 0) + (act === 'page-next' ? 1 : -1)); hideTip(); return render();
      case 'dismiss-ask': modal = { kind: 'dismiss', uid: id, picked: !!(modal && modal.kind === 'dismiss') }; hideTip(); return render();
      case 'dismiss-yes': {
        const t = modal && Run.dismiss(run, modal.uid);
        modal = null;
        if (t) { ui.dismissed = t; SND.play('coin'); }
        return render();
      }
      case 'cleanse': modal = null; { const t = Run.buy(run, 'cleanse', id); if (t) ui.outcome = t; } return render();
      case 'event': { const before = run.sanity; Run.eventChoose(run, +id); render(); if (run.sanity !== before) floatSanity(run.sanity - before); return; }
      case 'event-done': Run.eventDone(run); if (run.screen === 'over') recordRunEnd(); ui = fresh(); return render();
    }
  }

  function resumeFight() {
    const g = run && run.fight && run.fight.game;
    if (g && g.phase === 'battle' && g.turn === 'enemy') { ui.busy = true; const t = ++fightToken; setTimeout(() => enemyTurn(t), 500); }
  }

  /* ---------- Keyboard and mouse: every action both ways ---------- */
  function cancelAll() {
    if (modal) { modal = null; return; }
    if (tab === 'army') { tab = 'game'; return; }
    ui.sel = null; ui.deploySel = null; ui.sleightMode = false; ui.sleightFirst = null; ui.prodMode = false; ui.prodBy = null; ui.tradeMode = false; ui.tradeA = null; ui.tradeB = null; ui.maskMode = false; ui.maskFor = null; ui.benchSel = null; ui.luSel = null;
    ui.scoutMode = false; ui.surveyMode = false; ui.dispatchMode = false; ui.fortifyMode = false; ui.fortifyBy = null;
  }

  // Keys for buttons, by what they do. Lists of choices are numbered 1 to 9, then 0.
  const FIXED_KEYS = {
    continue: 'C', starts: 'N', quick: 'Q', howto: 'H', menu: 'M', tab: 'P', 'tab-back': 'Escape', shuffle: 'R', maskmode: 'G', start: 'F', lock: 'F',
    'coach-ok': 'O', 'wake-ok': 'Enter', 'camp-whelp': 'W', 'stair-done': 'X', 'study-back': 'B', 'coach-reset': 'R', 'report-more': 'L', rulesin: 'T', 'depth-down': '[', 'depth-up': ']', 'continue-fight': 'Enter', board: 'B', result: 'B', 'event-done': 'Enter', leave: 'X',
    close: 'Escape', abandon: 'A', 'abandon-yes': 'Y', 'dismiss-yes': 'Y', 'dismiss-pick': 'D', 'page-prev': '[', 'page-next': ']',
  };
  const NUMBERED = ['node', 'begin', 'reward', 'find', 'recruit', 'stair', 'buy-unit', 'buy-relic', 'buy-provision', 'service', 'camp-rest', 'pick-unit', 'study-pick', 'retrain-pick', 'event', 'mask', 'bench', 'promote', 'study-who', 'study', 'retrain', 'cleanse', 'dismiss-ask'];
  // Past ten, a list goes on in letters that nothing else on the screen holds (a roster of twenty, say).
  const MORE_KEYS = 'ZXVUIKJEBQYOLTGRCHFPM'.split('');   // never W, A, S, D or N, which walk the board
  const KEY_LABEL = { Enter: '↵', Escape: 'Esc' };
  function keyFor(el) {
    const act = el.dataset.act, id = el.dataset.id;
    if (el.dataset.k) return el.dataset.k;   // an action's own key (Engine.ACTIONS), set where it is drawn
    if ((act === 'reward' || act === 'recruit' || act === 'find') && id === '') return 'X';
    if (act === 'title') return page === 'starts' ? 'X' : 'T';
    return FIXED_KEYS[act] || null;
  }
  function assignKeys() {
    const scope = $('#modal') || $('#screen');
    if (!scope) return;
    // Two buttons that do the same thing (the bar's Continue and the end card's) both show the key.
    const used = new Map();
    const els = [...scope.querySelectorAll('[data-act]')];
    const fixed = new Set(els.map(keyFor).filter(Boolean));
    const spare = MORE_KEYS.filter(k => !fixed.has(k));
    let n = 0;
    for (const el of els) {
      const act = el.dataset.act;
      if (act === 'cell' || act === 'relic' || act === 'lu') continue;   // the board's squares and the lineup's chips go by the arrows
      let key = keyFor(el);
      if (!key && NUMBERED.indexOf(act) >= 0 && !el.disabled && !((act === 'reward' || act === 'recruit' || act === 'find') && el.dataset.id === '')) key = n < 10 ? String((++n) % 10) : (n++, spare.shift() || null);
      if (!key) continue;
      const same = `${act}:${el.dataset.id || ''}`;
      if (used.has(key) && used.get(key) !== same) continue;
      used.set(key, same);
      el.dataset.key = key;
      if (!el.querySelector('.hk')) {
        const k = document.createElement('kbd');
        k.className = 'hk'; k.textContent = KEY_LABEL[key] || key;
        el.append(k);
      }
    }
  }

  const boardShown = () => page === 'run' && run && (ui.lastFight || run.screen === 'fight') && !modal && tab === 'game';
  function moveCursor(dr, dc) {
    const g = game();
    if (!ui.cursor) {
      const mine = g.pieces.find(p => p.owner === 'player' && p.alive && p.type !== 'banner') || { r: g.rows - 1, c: 0 };
      ui.cursor = { r: mine.r, c: mine.c };
    } else {
      ui.cursor = { r: Math.max(0, Math.min(g.rows - 1, ui.cursor.r + dr)), c: Math.max(0, Math.min(g.cols - 1, ui.cursor.c + dc)) };
    }
    ui.kbd = true;
    const p = Engine.pieceAt(g, ui.cursor.r, ui.cursor.c);
    if (p && !ui.maskMode) ui.inspect = p.id;
    render();
  }
  // N: the next of your pieces that can move, in reading order.
  function nextPiece(dir) {
    const g = game();
    if (!g || g.phase !== 'battle' || ui.busy || g.turn !== 'player' || ui.lastFight) return;
    const list = g.pieces.filter(p => p.owner === 'player' && p.alive && Engine.movesFor(g, p).length).sort((a, b) => a.r - b.r || a.c - b.c);
    if (!list.length) return;
    const i = list.findIndex(p => p.id === ui.sel);
    const p = list[(i + dir + list.length) % list.length];
    ui.sel = p.id; ui.inspect = p.id; ui.cursor = { r: p.r, c: p.c }; ui.kbd = true;
    SND.play('tick');
    render();
  }
  const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1], W: [-1, 0], S: [1, 0], A: [0, -1], D: [0, 1] };
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const typing = t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    if (e.key === 'Escape') { hideTip(); cancelAll(); if (!modal && page === 'starts') page = 'title'; render(); e.preventDefault(); return; }
    if (typing) return;
    SND.unlock();
    // The lineup step: the arrows walk the chips (the lineup's row and the bench's), Enter or Space moves one across.
    if (boardShown() && inLineup()) {
      if (ARROWS[e.key]) { e.preventDefault(); moveLuCursor(...ARROWS[e.key]); return; }
      const onBtn = t && t.tagName === 'BUTTON';   // a focused button (a chip reached by Tab) is pressed by the browser
      if ((e.key === 'Enter' || e.key === ' ') && !onBtn && ui.kbd && luCursorUid()) { e.preventDefault(); lineupToggle(luCursorUid()); render(); return; }
    }
    if (boardShown() && ARROWS[e.key]) { e.preventDefault(); moveCursor(...ARROWS[e.key]); return; }
    if (boardShown() && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); nextPiece(e.shiftKey ? -1 : 1); return; }
    const onButton = t && t.tagName === 'BUTTON';
    // A master's banner holds the fight until it is read: Enter or Space goes on.
    if (ui.woke && boardShown() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); wakeDone(); return; }
    if (e.key === 'Enter' || e.key === ' ') {
      if (onButton) return;   // the browser presses the focused button
      if (boardShown() && ui.kbd && ui.cursor && !(ui.lastFight && ui.showEnd)) { e.preventDefault(); onCell(ui.cursor.r, ui.cursor.c); return; }
      if (e.key === ' ') return;
    }
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const scope = $('#modal') || $('#screen');
    const el = scope && scope.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (el && !el.disabled) { e.preventDefault(); el.click(); }
  }

  function bind() {
    document.addEventListener('click', e => {
      if (e.target.id === 'modal') { modal = null; return render(); }   // a click outside a dialog closes it
      if (tipFrom && tipFrom.src === 'pin' && !e.target.closest('.rep-more')) hideTip();   // the report's list closes
      if (tapTip(e)) return;
      const el = e.target.closest('[data-act]');
      if (!el || el.disabled) return;
      if (el.dataset.act !== 'cell') return onAct(el.dataset.act, el.dataset.id, el);
      ui.cursor = { r: +el.dataset.r, c: +el.dataset.c }; ui.kbd = false;
      // On a touch screen there is no pointing: a tap that looks at a piece (rather than moving one) shows its card.
      ui.inspect = null;
      onAct('cell', null, el);
      if (!canHover && ui.inspect) { const cell = findTip(`cell:${ui.cursor.r}:${ui.cursor.c}`); if (cell) showTip(cell, 'tap'); }
    });
    document.addEventListener('change', e => {
      const k = e.target.dataset && e.target.dataset.set;
      if (!k) return;
      settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      SND.muted = !settings.sound;
      saveSettings();
      render();
    });
    document.addEventListener('keydown', onKey);
    bindTips();
    // Right-click on the board cancels whatever is half done, as Escape does.
    document.addEventListener('contextmenu', e => {
      if (!e.target.closest('.board')) return;
      e.preventDefault();
      cancelAll();
      render();
    });
    // Two-frame idle animation for sprites that have a second frame, and the water.
    if (!reduced) {
      setInterval(() => document.body.classList.toggle('frame2'), 650);
      setInterval(() => { if (document.querySelector('.map canvas.paths')) { pathPhase = (pathPhase + 5) % 6; drawPaths(); } }, 220);
      // Hidden horrors close their eyes together, briefly, every few seconds.
      setInterval(() => { document.body.classList.add('blink'); setTimeout(() => document.body.classList.remove('blink'), 170); }, 3400);
    }
    makeFog();
    makeMotes();
  }

  /* Dust in the lamplight: a few motes drifting up, drawn at the interface's pixel scale, a few frames a second. */
  function makeMotes() {
    if (reduced || document.getElementById('motes')) return;
    const cv = document.createElement('canvas');
    cv.id = 'motes'; cv.setAttribute('aria-hidden', 'true');
    document.body.prepend(cv);
    const ctx = cv.getContext('2d'), U = 2, motes = [];
    let W = 0, H = 0;
    const size = () => { W = Math.ceil(innerWidth / U); H = Math.ceil(innerHeight / U); cv.width = W; cv.height = H; };
    size(); addEventListener('resize', size);
    for (let i = 0; i < 26; i++) motes.push({ x: Math.random() * W, y: Math.random() * H, v: 0.15 + Math.random() * 0.35, p: Math.random() * 6, b: Math.random() < 0.3 });
    setInterval(() => {
      if (document.hidden) return;
      ctx.clearRect(0, 0, W, H);
      for (const m of motes) {
        m.y -= m.v; m.p += 0.05; m.x += Math.sin(m.p) * 0.25;
        if (m.y < -2) { m.y = H + 2; m.x = Math.random() * W; }
        ctx.fillStyle = m.b ? 'rgba(255, 210, 122, .35)' : 'rgba(232, 223, 198, .16)';
        ctx.fillRect(Math.round(m.x), Math.round(m.y), 1, 1);
      }
    }, 110);
  }

  /* A low-res fog texture, drifting slowly behind everything. */
  function makeFog() {
    const el = $('#fog');
    if (!el) return;
    const w = 96, h = 54, cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(w, h);
    const GX = 12, GY = 8, grid = [];
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < GX * GY; i++) grid.push(rnd());
    const at = (x, y) => grid[(y % GY) * GX + (x % GX)];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const fx = x / w * GX, fy = y / h * GY, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const v = at(ix, iy) * (1 - tx) * (1 - ty) + at(ix + 1, iy) * tx * (1 - ty) + at(ix, iy + 1) * (1 - tx) * ty + at(ix + 1, iy + 1) * tx * ty;
      const dither = ((x + y * 2) % 4) / 16;
      const a = Math.max(0, v - 0.42 + dither) * 150;
      const i = (y * w + x) * 4;
      img.data[i] = 72; img.data[i + 1] = 56; img.data[i + 2] = 98; img.data[i + 3] = Math.min(150, a);
    }
    ctx.putImageData(img, 0, 0);
    el.style.backgroundImage = `url(${cv.toDataURL()})`;
  }

  function start(data) {
    bind();
    if (data && data.run) { run = Run.sanitize(data.run); page = data.page || 'run'; C.setParty(run.startId || 'grandarmy'); resumeFight(); }
    render();
  }

  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => JSON.parse(JSON.stringify({ run, page })));
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});
})();
