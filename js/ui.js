/* None of Us May Wake: browser UI. Title, party picker, floor map, fights (deploy,
 * battle, result), rewards, recruits, shop, camp, events, game over, plus the
 * HUD, roster and menu. The enemy turn runs through the AI with a view only. */
(function () {
  'use strict';
  const FD = window.FD;
  const scriptUrl = document.currentScript?.src;
  let workerUrl = scriptUrl && /^https?:/.test(scriptUrl) ? new URL('horror-worker.js', scriptUrl) : null;
  if (workerUrl) workerUrl.search = new URL(scriptUrl).search;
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
  // exact: the drawing itself, never the skin worn over it (the Register's previews name their own).
  function spr(name, cls, fallback, exact) {
    const base = name;
    // A missing icon (a rule with none drawn yet) shows the fallback, as it did before the skins: never a throw, which
    // would leave the screen it was drawing half made (the end card of a won fight, 8 Dec 2026).
    if (typeof name !== 'string' || !name) return `<span class="spr fb ${cls || ''}">${esc(fallback || '?')}</span>`;
    if (!exact && S) name = skinned(name);
    const u = S && S.url(name);
    if (!u) return `<span class="spr fb ${cls || ''}">${esc(fallback || '?')}</span>`;
    const u2 = !reduced && S.has(name + '@2') && S.url(name + '@2');
    if (u2) {
      const k = base === 'e_hidden' ? ' blinker' : '';   // the face-down tile blinks rarely, not every frame
      return `<img class="spr f1${k} ${cls || ''}" src="${u}" alt="" draggable="false"><img class="spr f2${k} ${cls || ''}" src="${u2}" alt="" draggable="false">`;
    }
    return `<img class="spr ${cls || ''}" src="${u}" alt="" draggable="false">`;
  }
  /* The skins (docs/SKINS.md, js/skins.js): an expedition's figures in the skin chosen for it on the wheel, the horrors'
   * in the one chosen in Settings, each only once its accession is open. Every figure of a side is painted alike (the
   * face-down tile with the rest), so a skin shows nothing a plain figure would not. */
  function skinned(name) {
    let look = null;
    if (name.indexOf('e_') === 0) look = horrorSkin();
    else { const m = /^pp_([a-z]+)_/.exec(name); if (m) look = partySkin(m[1]); }
    return look && S.has(name + '~' + look) ? name + '~' + look : name;
  }
  // Your pieces are drawn as your party's people; the party's own drawing if there is one, else the old one.
  const partySpr = (id, type) => { const n = `pp_${id}_${type}`; return S.has(n) ? n : 'p_' + type; };
  const unitSpr = (side, type, cls, partyId) => spr(side === 'player' ? partySpr(partyId || C.partyOf(), type) : 'e_' + type, cls, C.MARKS[side][type]);
  const trapSpec = (side, piece) => side === 'player' ? C.QUIRKS[C.watchTrap(piece)] : undefined;
  const pieceSpr = (side, p, cls) => {
    const spec = trapSpec(side, p);
    return spec ? spr(spec.icon, cls, C.MARKS[side].mine) : unitSpr(side, p.type, cls);
  };
  const pieceLabel = (side, p) => trapSpec(side, p)?.name || C.label(side, p.type);
  const NODE_INFO = {
    fight: { name: 'Fight', icon: 'n_fight' }, elite: { name: 'Elite', icon: 'n_elite' }, boss: { name: 'Boss', icon: 'n_boss' },
    shop: { name: 'Trader', icon: 'n_shop' }, camp: { name: 'Rest', icon: 'n_camp' }, event: { name: 'Unknown', icon: 'n_event' },
    quartermaster: { name: 'Quartermaster’s Visit', icon: 'n_recruit' },
    recruit: { name: 'Recruit', icon: 'n_recruit' }, reading: { name: 'Reading Room', icon: 'n_reading' },
    digsite: { name: 'Dig site', icon: 'i_find' },
  };

  /* ---------- Settings, meta progress, saves ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };
  // Deduction help is off by default (owner, 2 Dec 2026: trust the players; pencil marks and odds are options).
  // A setting saved before then (v < 2) had marks on by default, so it starts off once.
  const savedSettings = store.get('facedown.settings', null);
  // anim, the presentation speed (owner, 7 Dec 2026): 'off' Instant (results at once), 'quick' Fast, 'full' Normal,
  // 'cinema' Cinematic (a fight's presentation half again as long; the rest of the game moves as at Normal). It sets
  // fight scenes, slides, the map's travel and a taken card. frames: pieces on their old
  // framed tiles instead of standing figures; lamp: the lantern's light over the board (owner, 2 Dec 2026).
  // There are no experimental rules (the owner, 7 Dec 2026): every rule, relic and reward is a base rule of the game,
  // played in every descent (Engine.standardFlags is every flag), so Settings has no Experimental rules. A setting saved
  // with one (experimental) is dropped; a descent saved without a rule takes it as it loads (Run.sanitize).
  // music: the floor music (js/sound/), apart from the rest of the sound (owner, 8 Dec 2026).
  const settings = Object.assign({ deduce: 'off', enemyView: false, sound: true, music: true, anim: 'full', frames: false, lamp: true }, savedSettings || {}, { v: 5 });
  delete settings.experimental;
  // The base rules are the game's own: the rules pages read them before any descent is begun or loaded.
  if (C.applyRevisions) C.applyRevisions(Object.fromEntries(Engine.standardFlags().map(k => [k, 1])));
  if (savedSettings && !(savedSettings.v >= 2)) settings.deduce = 'off';
  if (savedSettings && !(savedSettings.v >= 5)) store.set('facedown.settings', settings);
  const meta = Object.assign({ runs: 0, wins: 0, bestAct: 1, unlocked: {}, v: 0 }, store.get('facedown.meta', {}));
  SND.muted = !settings.sound;
  SND.musicOn = settings.music !== false;
  const saveSettings = () => store.set('facedown.settings', settings);
  const saveMeta = () => store.set('facedown.meta', meta);
  // Once, when the old Depth ladder is still on the meta (docs/TERRORS.md 6): it carries over as open Terrors, and no seal is lit.
  if ((meta.v | 0) < 2) {
    const carried = Math.min(5, meta.depth || 0);
    meta.carriedAll = carried;
    meta.terrors = meta.terrors || {};
    const pick = Math.min(meta.depthPick || 0, carried);
    for (const id of Object.keys(C.STARTS)) {
      if (id === 'library') continue;
      const u = C.STARTS[id].unlock;
      const open = !u || (u.floor ? (meta.bestAct || 1) >= u.floor : (meta.wins || 0) > 0);
      if (open) meta.terrors[id] = { won: -1, pick, carried };
    }
    if (carried) meta.terrorNote = carried;
    delete meta.depth;
    delete meta.depthPick;
    meta.v = 2;
    saveMeta();
  }

  /* ---------- Tips: every rule explained, on its own page (How to play, Tips), never over the play ----------
   * (owner, 1 Dec 2026: the coach that popped up in play is gone; whoever wants to learn more opens the page). */
  const TIPS = {
    visitReading: () => 'Buying a rite and reading it are two separate prices. Save enough to read it in the fight where it matters.',
    terrorOpen: () => `You came back up. This expedition can now set out at Terror 1, ${C.TERRORS[0].name}: one more rule against you. Win at a Terror to open the next, up to 5. Each expedition keeps its own.`,
    terrorRun: () => 'A Terror’s rules are under Rules in force (T), and on the floor’s card.',
    haunted: () => 'Each Haunt drains sanity as soon as you enter a room. A night’s rest clears them all.',
    tideBook: () => 'The Tide-Book keeps its pages. Raise a piece that can live through the fight and Evensong pays one sanity back.',
    // The horrors (docs/AI.md 4): on How to play's Tips page only; nothing is shown in play.
    map: () => 'Choose a room. Fights, elite fights (harder, and they pay a relic), rest sites, traders, recruits and events lie between you and the floor’s master at the bottom. A lost fight ends the descent.',
    lineup: () => `Choose who takes the field: up to ${Run.fieldCap(run)} pieces, and your ${P('banner')}.${Run.waveOf(run) ? ` The Lowell Mill Bell: two of those places take ranks 1 to ${Run.waveOf(run).rank}, never a trap.` : ''} The horrors’ column shows the host you will face. Mirror masters and Turncoats can change with your lineup. Change your lineup beside the board, then press Start fight (F).`,
    roster: () => `Your roster has no limit: every piece you take joins it, and those you do not field wait on the bench. You may dismiss one if you wish (D): at a rest site, at the trader, or on a screen that offers pieces. A piece that has fought goes with ${C.DISMISS_SILVER} silver.`,
    deploy: () => `Set up face down: click two of your squares to swap them. Keep your ${P('banner')} at the back, with a trap or a strong piece beside it. Your setup is remembered for the next fight. Press Start fight (F) when ready.`,
    battle: () => 'Your turn: two different pieces act, in either order. One action is a move that does not attack; the other may be a move, an attack or a turn action (a prod, a survey and the like). End turn (F) gives up the second after the first. A piece moves one square, never diagonally. Click a piece, then a square, or drag it there; a square only one of your pieces can reach takes one click (pointing at it shows which piece will go). Attack by moving onto a horror: both turn face up, the higher rank wins, equal ranks both fall. The army columns beside the board show every piece: yours on the left, theirs on the right, a horror grey until you find it, the fallen crossed out.',
    runner: () => `${C.plural('player', 'runner')} run any distance in a straight line and can attack at the end. They are your cheapest way to find out what a horror is.`,
    attack: () => 'Red rings are attacks; clicking one attacks at once. With Deduction help on (Settings), the letters on a hidden horror are what it could still be, a badge on each ring shows your odds, the ring’s colour and a small diamond in its corner say how the attack stands (green, amber, red) and whether you know the horror (a dot) or have narrowed it (half a dot), a short line beside a horror says when what it can be narrows, and pointing at one shows what your attack would do against each.',
    route: () => 'The piece you choose stays chosen after it moves and through the horrors’ turn. With a piece chosen, an empty square it cannot reach in one move draws a route in brass dots. Follow route (R) takes one step along it, one square, each time you press it; it never attacks and never moves by itself, and it stops when anything changes round the piece. The buttons under a chosen piece are what it can do now.',
    setups: () => 'Each expedition remembers its setup on each board. Last setup (Y) puts your pieces back where they stood the last time you fought there, by piece and then by kind, new pieces on the free squares; Quick start (Q) does that and starts the fight. Setups (B) saves the board as it stands under a name of your own, for this expedition and boards of this shape; choose one to set up as it was, or rename or delete it.',
    reveal: () => 'Now you know that one. Attacking is the only sure way to learn what a horror is.',
    notes: () => 'Keep your own notes: right-click a hidden horror (a long press on a touch screen, or K on the keyboard cursor) to tag a guess in its corner (a rank, T for a trap, B for the book, or ?) or strike pencil letters you have ruled out. Type a rank on the pad to tag it at once. The game never reads your notes. The horrors’ last move stays drawn in violet until you move: brackets where it started and ended, dots on the squares it crossed.',
    moved: () => `A horror that moves can’t be a ${E('mine')} or the ${E('banner')}.`,
    trap: () => `${articleFor(E('mine'))} ${E('mine')}: only your 3, the ${P('sapper')}, can clear one. Anything else that attacks it is destroyed.`,
    fallen: () => 'Your piece fell. It will be back for the next fight; only losing the fight costs you anything.',
    master: () => 'A floor’s master brings an ordeal, told in the strip above the board, and its horrors fight by a doctrine of their own. The fight is won the same way.',
    ordeal: () => 'A master’s ordeal is on the floor’s map from its first room: the whole floor is yours to prepare for it, and the lineup is where you answer it. Point at its plaque for how it works.',
    ability: () => 'Some new pieces come with an ability: a rule of their own, printed on the card (common, uncommon or rare). Building an army is half of a descent: fast pieces, heavy ones or a wall of traps. You choose who takes the field before each fight.',
    doctrine: () => 'This master’s horrors fight by a rule of their own, as your expedition does: it is the first line of the strip above the board, and a ✦ in their army column marks the horrors it changes. Plan your setup around it before you start.',
    mad: () => `Broken: your sanity is gone. ${C.SANITY.brokenShown} of your pieces start each fight face up, each further loss in a fight shows one more (one a turn at most), and Steel and your pencil marks are gone. Any sanity regained lifts it: a rest, the inn, a master, a careful win.`,
    // The sanity pass (docs/SANITY.md 14): How to play's Tips, never shown in play.
    toll: () => `Every piece of yours that falls costs sanity (${C.SANITY.toll.runner} for a 1 or 2, ${C.SANITY.toll.sapper} for a 3 to 5, ${C.SANITY.toll.warlord} for a 6 or 7), and more once a quarter of your field has fallen. Throwing pieces away wins fights and empties your mind.`,
    rollcall: () => `Every won fight gives back ${C.SANITY.victory} sanity. Besides, a win with ${C.SANITY.rollFew} or fewer of your field fallen (or a quarter, if that is more) gives back ${C.SANITY.rollCall.few}; with none fallen, ${C.SANITY.rollCall.clean}. A floor with no rout raises your limit by ${C.SANITY.maxSteady}, not ${C.SANITY.maxPerFloor}.`,
    stare: () => 'Keep your pieces off the squares beside an Eye in the Wall, and away from a Cyclops once it is shown: each turn one stares at you costs sanity. The Hand Mirror shuts them all.',
    listener: () => `Each of their ${C.plural('enemy', 'seer')} still standing makes every fall of yours cost ${C.SANITY.listener} more (${C.SANITY.listenerCap} more at most, however many stand): hunt them first.`,
    sleepkill: () => `A master destroyed before it wakes gives back ${C.SANITY.bossSleep} sanity, not ${C.SANITY.bossWin}, and its waking costs you some.`,
    inn: () => `The inn costs half as much again for every night you have bought this descent (${[0, 1, 2, 3, 4].map(n => C.innPrice(n)).join(', ')}). Silver buys sanity back, but dearer each time.`,
    lanes: () => 'A victory pays silver and offers three recruits. Choose one, train a soldier already with you, or pass. Any relic spoils come in a separate choice.',
    teach: () => 'Teach: the named piece learns the ability you choose, for good. Teaching gives common and uncommon abilities. Recruits can arrive with rare abilities. A piece may hold any number of abilities.',
    calling: () => `A promotion you choose may take up a calling: a 1 rises to either 2, a runner becomes a 3, the rest go up a rank. Retraining moves a 2 or a 1 sideways (a ${C.name('player', 'runner')} to a ${C.name('player', 'seer')}, one 1 to the other) and keeps its abilities. A calling or a retraining keeps an animal or a machine its kind; the next rank up is whatever stands there. The piece keeps every ability; one its new role cannot use becomes another of the same rarity, and the screen says so.`,
    stair: () => 'After a master, more of the town comes down the stair. Take the pieces you want (they wait on the bench), or spend one pick on the lesson: teach a piece an ability instead of adding one. Go down (X) when you are done.',
    camp: () => `A rest site gives one night: rest, train a piece (promote it), or study (teach it one of two abilities). Retraining one piece sideways costs ${C.SANITY.retrain} sanity and leaves the night free; so does dismissing.`,
    rarity: () => `Relics come common, uncommon, rare or legendary; the deeper the floor, the rarer they run, and a floor deals only what its table holds (no rare on Floor I, no legendary before Floor III). After ${C.PITY_RARE} relic cards on elite and master screens with no rare among them, the next is rare, and a rare you have seen comes back only after the others.`,
    provisions: () => `The trader is the Antiquary: a shelf of five relics (six from Floor IV) beside three or four choices from recruits, provisions and services. Specialists come with an ability. The Witch Bottle can appear from Floor III.`,
    find: () => 'The Dig turned something up. Keep one of the two relics, or leave both; the reward screen comes next as usual.',
    dawn: () => `Battles have no turn limit. If both sides pass in succession, the side with the larger share of its opening strength still standing wins. Higher ranks weigh more. Equal shares are a draw, and a draw ends the descent. The same holds when neither side can reach the other for ${Engine.APART_ROUNDS} rounds running.`,
  };
  // Each rule's one explanation, the first time it fires (Content.RULE_TIPS).
  for (const id of Object.keys(C.RULE_TIPS)) TIPS['rule_' + id] = () => C.RULE_TIPS[id];
  // The wake's tip names who sets this master off (C.wakeHow): a turn, your losses, or its falls, which you choose.
  TIPS.rule_wake = () => { const g = game(), how = g && g.wake ? C.wakeHow(g.wake) : ''; return C.RULE_TIPS.wake + (how ? ' ' + how : ''); };
  TIPS.rule_withdraw = () => `Drawn back instead of lost. A seer (your ${P('seer')}, their ${E('seer')}) can do that once a fight, and some abilities and relics give more (the Planchette, every attack): both pieces are still revealed, so she can attack where nothing else dares.`;
  TIPS.maskDebt = () => 'The Plaster Mask has no limit: disguise as many pieces as you like. The free ones cost nothing; each one more shows the horrors one of your other pieces, at random, as the fight starts (never your Volume).';
  // The Tips page, by subject. Each entry is [TIPS id, title].
  const TIP_GROUPS = [
    ['The fight', [['battle', 'Your turn'], ['attack', 'Attacking'], ['route', 'Routes and your chosen piece'], ['reveal', 'Learning by attacking'], ['moved', 'Reading their moves'], ['notes', 'Your own notes'], ['runner', 'Runners'], ['trap', 'Traps'], ['fallen', 'When a piece falls'], ['dawn', 'Ending the fight'], ['deploy', 'Setting up'], ['setups', 'Remembered setups']]],
    ['Masters', [['master', 'Masters'], ['ordeal', 'Ordeals'], ['doctrine', 'Their doctrine'], ['rule_wake', 'Masters that wake']]],
    ['Your army', [['lineup', 'The lineup'], ['roster', 'The roster'], ['ability', 'Abilities'], ['teach', 'Teach'], ['calling', 'Promotions and callings']]],
    ['The descent', [['map', 'The map'], ['lanes', 'Spoils'], ['rarity', 'Relic rarity'], ['find', 'Finds'], ['stair', 'The stair'], ['camp', 'Rest sites'], ['provisions', 'The trader'], ['inn', 'The inn'], ['terrorOpen', 'Terrors'], ['terrorRun', 'Rules in force']]],
    ['Your mind', [['toll', 'The toll'], ['rollcall', 'The roll call'], ['stare', 'The stare'], ['listener', 'The Listeners'], ['sleepkill', 'Masters asleep'], ['mad', 'Broken'], ['visitReading', 'Reading Room'], ['haunted', 'Haunts'], ['tideBook', 'The Tide-Book']]],
  ];
  /* How to play's ordeals, master by master (docs/ORDEALS.md 2.3): each built ordeal of each deck, by floor, its line
   * at the params it is dealt with, and how it works. */
  function ordealHowto() {
    const by = {}, order = [];
    for (const act of Object.keys(C.BOSS_POOL)) for (const id of C.BOSS_POOL[act]) {
      for (const oid of C.BOSSES[id].deck || []) {
        if (!C.ORDEALS[oid] || !C.ORDEALS[oid].built) continue;
        if (!by[oid]) { by[oid] = []; order.push(oid); }
        by[oid].push(`${C.BOSSES[id].name}, Floor ${ROMAN[act - 1]}`);
      }
    }
    return order.map(oid => {
      const O = C.ORDEALS[oid];
      return `<li>${spr(O.icon, '', '◆')} <b>${esc(O.name)}</b> (${esc(by[oid].join('; '))}): ${esc(O.line(O.params || null))} ${esc(O.howto || '')}${O.groups.indexOf('gate') >= 0 ? ' ' + esc(C.GIVE_WAY) : ''}</li>`;
    }).join('');
  }
  // Rules, relics and actions, A to Z, one entry a name (the three ways to draw back share one).
  function ruleTipList() {
    const seen = new Set(), out = [];
    for (const id of Object.keys(C.RULE_TIPS)) {
      if (id === 'wake') continue;
      const name = C.RULE_NAMES[id] || id;
      if (seen.has(name)) continue;
      seen.add(name);
      out.push([id === 'withdraw' || /Withdraw$/.test(id) ? 'rule_withdraw' : 'rule_' + id, name]);
    }
    return out.sort((a, b) => a[1].localeCompare(b[1]));
  }
  function tipsPage() {
    const card = ([id, title]) => { let t = ''; try { t = TIPS[id](); } catch (e) { t = ''; } return t ? `<li><b>${esc(title)}.</b> ${esc(t)}</li>` : ''; };
    return TIP_GROUPS.map(([h, list]) => `<h3>${esc(h)}</h3><ul class="tips">${list.map(card).join('')}</ul>`).join('')
      + `<h3>Rules, relics and actions</h3><ul class="tips">${ruleTipList().map(card).join('')}</ul>`;
  }
  function saveRun() {
    if (!run || run.mode !== 'run') return;
    if (run.screen === 'over') { store.del('facedown.run'); store.del('facedown.grat'); }
    else { store.set('facedown.run', run); gratKeep(); }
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
      busy: false, thinking: false, flips: [], ghosts: [], clashAt: null, arrive: null,
      fresh: false, report: null, lastFight: null, summary: null, showEnd: true, outcome: null, cursor: null, kbd: false, layTrap: false,
      // Interaction: the soldier last chosen (kept across its move and the horrors' turn), and its route, if any.
      keepSel: null, route: null,
      // Presentation pace: the last event's presentation, the turn's rule count, whether the rest of the presentation
      // is skipped, the horrors your probes felt out, a move queued while the board was not yours, the end card's wait.
      pres: null, paceTurn: null, paceSkip: false, probed: [], queued: null, endLate: 0,
      // Gratification: the fight's record of what you saw, where a long route just ended, the end card's accolades.
      grat: null, routeDone: null, accolades: null, reckon: null,
      // The turn on the screen: the horrors' staged turn while it plays, and your turn's last slots as it was handed over.
      foeTurn: null, youSlots: null,
    };
  }

  /* The optional lineup editor shows the board and both armies before placement, rebuilt when the lineup changes. */
  let preview = null;
  function lineupGame() {
    const f = run.fight, key = `${f.nodeId}|${f.seed}|${f.board}|${f.lineup.join(',')}`;
    if (!preview || preview.key !== key) preview = { key, game: Run.previewGame(run) };
    return preview.game;
  }
  const inLineup = () => !ui.lastFight && !!run && Run.inLineup(run);
  const game = () => ui.lastFight ? ui.lastFight.game : run?.fight && (inLineup() ? lineupGame() : run.fight.game);
  const byId = id => Engine.byId(game(), id);
  /* The master's ordeals this screen may show (docs/ORDEALS.md 2.3): the game's, less any still sealed (a Terrors
   * hook: sealed until the battle begins). */
  function ordealsOn(g) {
    const f = ui.lastFight || (run && run.fight);
    const sealed = ((f && f.ordeals) || []).filter(o => o && o.sealed).map(o => o.id);
    return ((g && g.ordeals) || []).filter(o => C.ORDEALS[o.id] && sealed.indexOf(o.id) < 0);
  }
  // The rank a piece of yours fights at, where an ordeal bends it (else null): the chalk numeral on its token.
  // A sealed ordeal (a Terrors hook) bends nothing on the screen until the battle begins.
  const fightsAs = (g, p, type) => (g && p && Engine.rankBent(g, p.owner) && ordealsOn(g).length === (g.ordeals || []).length && INFO[type || p.type] && INFO[type || p.type].mover
    ? (r => (r !== INFO[type || p.type].rank ? r : null))(Engine.rankOf(g, p, type || p.type)) : null);
  // A piece's rank: a drawn badge (css .rk, js/skin.js rk-*), each expedition's own (a horror's is the violet seal), the
  // numeral kept as text for reading aloud.
  // Your expedition's badge (js/skin.js rk-*), the Grand Army's where it has none of its own.
  const badgeId = () => (FD.RANK_BADGES || []).includes(C.partyOf()) ? C.partyOf() : 'grandarmy';
  const rkMark = r => {
    const pid = badgeId();
    return `<span class="rk" style="--n:${r};--rk:var(--sk-rk-${pid});--rks:var(--sk-rks-${pid})">${r}</span>`;
  };
  const chalk = (r, cls) => (r != null ? `<span class="${cls || 'chalk'}" title="Fights as ${r}">${r}</span>` : '');
  // The Frost's marks on your own pieces (your view only): rime on this turn's frozen ranks, a crystal on the next.
  function frostMark(g, t) {
    const f = g && g.phase === 'battle' && g.memo && g.memo.player && g.memo.player.frost;
    if (!f || !INFO[t] || !INFO[t].mover) return '';
    const r = INFO[t].rank;
    if ((f.now || []).indexOf(r) >= 0) return `<span class="rime" title="Frozen this turn">${spr('mk_rime', '', '')}</span>`;
    if ((f.next || []).indexOf(r) >= 0) return `<span class="rime next" title="Frozen next turn">${spr('mk_rime_next', '', '')}</span>`;
    return '';
  }
  /* The stage 2 and 3 ordeals' marks on a token (docs/ORDEALS.md 3.4 to 3.27), each from public facts only: your rested
   * pieces' hourglass (Weary Feet), the ridden piece's bridle ring (the Rider), the hand-cart on the two the horrors
   * swapped (Moving Day), and on a shown horror its cut stitch (The First Stitch). */
  function ordMarks(g, p) {
    if (!g || g.phase !== 'battle' || !p || !p.alive) return '';
    const m = g.memo && g.memo[p.owner];
    if (!m) return '';
    let h = '';
    if (m.rested && m.rested.indexOf(p.id) >= 0 && g.mods[p.owner].ord_wearyFeet) h += `<span class="omark rest" title="Resting: it moved last turn">${spr('mk_rest', '', '')}</span>`;
    const R = Engine.riderNow && Engine.riderNow(g, p.owner);
    if (R && R.id === p.id) h += `<span class="omark ride" title="Ridden: it must make this turn's first move">${spr('mk_ridden', '', '')}</span>`;
    if (m.swapped && m.swapped.turn === g.turnCount && g.turn === p.owner && m.swapped.ids.indexOf(p.id) >= 0) h += `<span class="omark cart" title="Moved by the horrors on moving day">${spr('mk_swap', '', '')}</span>`;
    if (m.struck && m.struck[p.id] && (p.owner === 'player' || p.revealed)) h += `<span class="omark thread" title="Its stitch is cut: the next blow finishes it">${spr('mk_struck', '', '')}</span>`;
    return h;
  }
  const unitOf = p => run && run.army && p && p.unit ? run.army.find(u => u.uid === p.unit) : null;
  const sq = rc => Engine.squareName(game(), rc[0], rc[1]);
  const pl = (side, t) => C.label(side, t);
  const nm = (side, t) => C.name(side, t);
  // Pieces go by their role and rank, never a personal name. Ranks come from Engine.INFO, never a fixed list.
  const rankOf = t => INFO[t].mover ? INFO[t].rank : t === 'mine' ? 'Trap' : t === 'banner' ? 'Book' : '–';
  const rankKey = t => INFO[t].mover ? INFO[t].rank : t === 'mine' ? -1 : -2;
  const byRank = (a, b) => rankKey(b) - rankKey(a) || TYPES.indexOf(a) - TYPES.indexOf(b);
  const maxRank = () => Math.max(...TYPES.map(t => INFO[t].mover ? INFO[t].rank : 0));
  // A side whose traps walk (the Pedlar’s Barrow, the Gull Row Wards) has traps that move and never attack.
  const kindWord = (t, side, piece) => INFO[t].mover ? `rank ${INFO[t].rank}` : t === 'mine' ? (piece?.quirks?.some(q => q === 'dropGrate' || q === 'creeping') ? 'a trap: never attacks' : side && game() && Engine.trapsWalk(game().mods[side]) ? 'a trap: walks, never attacks' : 'a trap: never moves') : t === 'banner' ? 'the book: never moves' : 'never moves';
  // A short note that tells two pieces of the same rank apart: kills and quirks.
  const unitNote = u => [u.kills ? `${u.kills} kill${u.kills > 1 ? 's' : ''}` : '', ...quirkGroups(u.quirks).map(quirkName)].filter(Boolean).join(' · ');
  /* Copies on the screen (docs/STACKING.md 10). The count plaque: "x2" in the pixel font on a brass plaque, violet
   * when the Twin Glass or the Copying Press raised it; nothing at one copy. Above 999 it prints x999 under a bar
   * (the card gives the whole number). */
  const countPlq = (eff, held, cls) => eff > 1 ? `<span class="cnt${eff > held ? ' eld' : ''}${eff > 999 ? ' over' : ''}${cls ? ' ' + cls : ''}" aria-hidden="true">x${Math.min(999, eff)}</span>` : '';
  // The run's abilityMult (the Copying Press, doubled by the Glass); 1 outside a descent.
  const abilityMultNow = () => (run && Array.isArray(run.relics) ? C.abilityMult(run.relics) : 1);
  // A piece's abilities grouped by id, in the order first learned: { q, held, eff } (a curse is never doubled).
  function quirkGroups(qs) {
    const out = [], at = {}, mult = abilityMultNow();
    for (const q of qs || []) {
      if (!C.QUIRKS[q]) continue;
      if (at[q] == null) { at[q] = out.length; out.push({ q, held: 0 }); }
      out[at[q]].held++;
    }
    for (const o of out) o.eff = C.QUIRKS[o.q].curse ? o.held : Math.min(Engine.MANY, o.held * mult);
    return out;
  }
  // What an ability does at a count: its card text at one, its stack line above (no further than its max).
  function quirkText(q, n) {
    const Q = C.QUIRKS[q], mx = Q.stack && typeof Q.stack.max === 'number' ? Q.stack.max : null;
    return n > 1 && Q.stack && Q.stack.line ? C.lineBody(Q.stack.line(mx ? Math.min(n, mx) : n)) : Q.text;
  }
  const quirkName = o => C.QUIRKS[o.q].name + (o.eff > 1 ? ` x${o.eff}` : '');
  function quirkIcon(q) { const Q = C.QUIRKS[q]; return Q && Q.icon ? Q.icon : 'i_star'; }
  const abilityBadges = (quirks, primary) => {
    const ab = (quirks || []).filter(q => q !== 'marked');
    if (!ab.length) return quirks && quirks.indexOf('marked') >= 0 ? spr('i_seen', '', '◉') : '';
    if (ab.length === 1 || primary) {
      const q = primary && ab.indexOf(primary) >= 0 ? primary : ab[0];
      return spr(quirkIcon(q), '', '★');
    }
    return ab.slice(0, 3).map(q => `<span class="badge-mini">${spr(quirkIcon(q), '', '')}</span>`).join('');
  };
  const quirkChips = qs => quirkGroups(qs).map(quirkWord).join('');
  const mad = () => !!(run && run.mode === 'run' && run.sanity <= 0);
  const deduceMode = () => mad() ? 'off' : settings.deduce;
  // How long the game's motion takes, as a share of full (0: none, the result at once).
  const animK = () => reduced || settings.anim === 'off' ? 0 : settings.anim === 'quick' ? 0.5 : 1;
  // A fight's presentation (Presentation pace): as animK, and half again as long at Cinematic.
  const fightK = () => animK() * (settings.anim === 'cinema' ? 1.5 : 1);

  function playerBelief() {
    const g = game();
    const v = Engine.viewFor(g, 'player');
    return Deduce.ofView(v);
  }
  // What the horrors believe (Settings): their weighted guess, the marks as their own prior on your Lullaby leans them
  // (docs/AI.md 3.3). Your own pencil marks stay Deduce's.
  const enemyBelief = () => {
    // Over the end card (ui.lastFight) with the profile and memory the end card's list was weighed with.
    const L = ui.lastFight;
    const v = Engine.viewFor(game(), 'enemy'), b = AI.beliefs(v), prof = L ? L.prof : run && run.fight ? Run.aiProfile(run) : null;
    return prof ? AI.weighBeliefs(v, b, prof, L ? L.memo : Run.aiMemoLull(run)) : b;
  };
  // The odds of p attacking q, built by the engine's own Engine.fightOpts on the player's view, so they count
  // only what the player may know (a horror's abilities once a fight has shown it, tie rules by position).
  const oddsOpts = (p, q) => { const v = Engine.viewFor(game(), 'player'); return Engine.fightOpts(v, p.id, q ? q.id : null); };

  /* ---------- Flow ---------- */
  function startRun(startId, terror) {
    if (!partyOpen(startId)) return;
    const open = Run.terrorOpen(meta, startId);
    const n = Math.max(0, Math.min(open, terror | 0));
    const row = Run.terrorRow(meta, startId);
    meta.terrors = meta.terrors || {};
    meta.terrors[startId] = { won: row.won, pick: n, carried: row.carried };
    delete meta.terrorNote;
    run = Run.newRun({ start: startId, terror: n, first: !meta.runs, variant: variantPicked(startId), unlocks: ALL_ACCESSIONS_OPEN ? 'all' : Object.assign({}, meta.accessions) });
    page = 'run'; ui = fresh(); modal = null; tab = 'game';
    meta.runs++; saveMeta();
    SND.play('sting-set-out');
    render();
  }
  function quick(preset) {
    stopEnemyWorker(); fightToken++;
    C.setParty('grandarmy');
    run = Run.quickFight(preset);
    page = 'run'; ui = fresh(); modal = null; tab = 'game';
    say('A single fight, outside any descent. Arrange your pieces, then start.');
    render();
  }
  function toTitle() {
    const fromPicker = page === 'starts';
    if (fromPicker && meta.terrorNote) { delete meta.terrorNote; saveMeta(); }
    stopEnemyWorker();
    page = 'title'; modal = null; tab = 'game'; ui = fresh(); fightToken++; render();
    if (fromPicker) $('[data-act="starts"]').focus({ preventScroll: true });
  }

  /* Capture the picked card before the screen changes, then fly it to its new HUD position. */
  function renderPicked(card) {
    const k = animK();
    if (!k || !card) return render();
    const r = card.getBoundingClientRect(), w = card.offsetWidth, h = card.offsetHeight;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const style = getComputedStyle(card);
    const pose = `${style.transform === 'none' ? '' : style.transform} ${style.rotate === 'none' ? '' : `rotate(${style.rotate})`}`;
    const relic = card.dataset.relic;
    const front = card.cloneNode(true);
    front.classList.remove('hot');
    front.style.cssText = '';
    front.querySelectorAll('[data-act]').forEach(el => el.removeAttribute('data-act'));

    render();
    const aim = (relic && $(`.hud .relic-btn[data-id="${CSS.escape(relic)}"]`)) || $('.hud [data-act="tab"][data-id="army"]') || $('.hud');
    if (!aim) return;
    const t = aim.getBoundingClientRect(), dx = t.left + t.width / 2 - x, dy = t.top + t.height / 2 - y;
    const fly = document.createElement('div');
    fly.className = 'card-flight';
    fly.inert = true;
    fly.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`;
    const back = document.createElement('div');
    back.className = 'box card paper card-back';
    back.innerHTML = '<span class="card-seal"></span>';
    fly.append(front, back);
    fxLayer().append(fly);
    if (pose.trim()) front.animate([{ transform: pose }, { transform: 'none' }], { duration: 100 * k, easing: 'ease-out' });
    const flat = 'perspective(900px)';
    fly.animate([
      { transform: `${flat} translate(0,0) rotateY(0deg) scale(1)`, easing: 'cubic-bezier(.26,.6,.5,1)' },
      { transform: `${flat} translate(${dx * .16}px,${dy * .16 - 12}px) rotateY(-180deg) scale(.84)`, offset: .42, easing: 'cubic-bezier(.4,0,.6,1)' },
      { transform: `${flat} translate(${dx}px,${dy}px) rotateY(-180deg) scale(.06)` },
    ], { duration: 360 * k, fill: 'forwards' }).finished.then(() => fly.remove(), () => fly.remove());
  }

  /* The way to the chosen room draws itself on the chart, in the ink of a way taken, before you go in. */
  let travelling = false;
  function travelTo(id, keyboard) {
    if (travelling || !Run.availableNodes(run).includes(id)) return;
    const descent = run, floor = run.map;
    const stillHere = () => page === 'run' && tab === 'game' && run === descent && run.map === floor && run.screen === 'map';
    const cv = document.querySelector('.map canvas.paths'), here = document.querySelector('.map .node.here');
    const to = document.querySelector(`.map .node[data-id="${CSS.escape(String(id))}"]`), k = animK();
    if (!cv || !to || !k) return enterNode(id, keyboard);
    // From the room you stand in; on a new floor, from the stair at the top of the chart, straight down to the room.
    const cr = cv.getBoundingClientRect(), b = to.getBoundingClientRect(), U = 2;
    const x2 = Math.round((b.left + b.width / 2 - cr.left) / U), y2 = Math.round((b.top + b.height / 2 - cr.top) / U);
    const a = here && here.getBoundingClientRect();
    const x1 = a ? Math.round((a.left + a.width / 2 - cr.left) / U) : x2, y1 = a ? Math.round((a.top + a.height / 2 - cr.top) / U) : 0;
    // The line's pixels, in order (Bresenham), drawn a few more each frame.
    const pts = [];
    { let x = x1, y = y1; const dx = Math.abs(x2 - x), dy = -Math.abs(y2 - y), sx = x < x2 ? 1 : -1, sy = y < y2 ? 1 : -1; let err = dx + dy;
      for (;;) { pts.push([x, y]); if (x === x2 && y === y2) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } } }
    travelling = true; SND.play('map-step');
    to.classList.add('going');
    const dur = 300 * k, t0 = performance.now(), ctx = cv.getContext('2d');
    // The floor's matter kicked up at the head of the way, rings round the room reached (js/fx.js walk).
    if (FD.FX) FD.FX.walk({ pts: pts.map(([x, y]) => [cr.left + x * U, cr.top + y * U]), dur: dur / 1000, to, floor: run.act });
    let inked = 0, revision = pathsRevision;
    const step = now => {
      if (!stillHere() || !cv.isConnected) { travelling = false; return; }
      const t = Math.min(1, (now - t0) / dur), n = Math.round(pts.length * (1 - (1 - t) * (1 - t)));
      if (revision !== pathsRevision) { inked = 0; revision = pathsRevision; }
      for (; inked < n; inked++) {
        const [x, y] = pts[inked];
        if (FD.FloorMaps) FD.FloorMaps.step(ctx, run.act, x, y, inked);
        else inkPathPixel(ctx, x, y, 'done');
      }
      if (t < 1) return requestAnimationFrame(step);
      requestAnimationFrame(() => {
        travelling = false;
        if (stillHere() && cv.isConnected) enterNode(id, keyboard);
      });
    };
    requestAnimationFrame(step);
  }
  function enterNode(id, keyboard) {
    const sanityBefore = run.sanity, room = Run.nodeById(run, id);
    Run.enterNode(run, id);
    ui = fresh();
    if (inLineup()) arrangeFight();
    SND.play(room && room.kind === 'reading' && run.pending && run.pending.room ? 'occ-reading' : ROOM_SOUND[room && room.kind] || 'ui-confirm');
    render();
    if (keyboard) $('[data-act="start"]')?.focus({ preventScroll: true });
    if (run.sanity < sanityBefore) floatSanity(run.sanity - sanityBefore, '.haunt-plaque', 'san-haunt');
  }

  /* ---------- Fight: the optional lineup editor ----------
   * Up to Run.fieldCap(run) pieces of the roster take the field; the rest wait on the bench. The horrors' army column shows, by
   * rank, the host this lineup would meet, and changes with every piece moved across. Locking the lineup places the
   * horrors (they never see your pieces); then you arrange yours (step two). */
  function lineupOpening() {
    return `Choose who takes the field (up to ${Run.fieldCap(run)}), then press Arrange.`;
  }
  const lineupUnits = () => run.fight.lineup.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
  const benchUnits = () => run.army.filter(u => run.fight.lineup.indexOf(u.uid) < 0);
  const byUnit = (a, b) => byRank(a.type, b.type) || b.kills - a.kills || (a.uid < b.uid ? -1 : 1);
  // The horrors' army a lineup meets, as a { type: count } table (Run.hostFor; the Floor VI masters copy it).
  const hostNow = () => Run.hostFor(run, run.fight.lineup) || {};
  const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen'];
  const numWord = n => NUM_WORD[n] || String(n);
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
    let did = null, focus = uid, swap = false;
    if (inLine && ui.luSel) {
      const inU = run.army.find(x => x.uid === ui.luSel);
      if (Run.benchSwap(run, uid, ui.luSel)) {
        did = `Your ${pl('player', inU.type)} takes the field in place of your ${pl('player', u.type)}.`;
        focus = inU.uid; swap = true;
      }
      ui.luSel = null;
    } else if (inLine) {
      if (Run.benchRemove(run, uid)) did = `Your ${pl('player', u.type)} goes to the bench.`;
    } else {
      const why = Run.benchAddWhy(run, uid);
      if (why) {
        // The lineup is full: this piece waits, chosen, for the lineup piece it will replace.
        ui.luSel = ui.luSel === uid ? null : uid;
        if (ui.luSel) { say(`All ${Run.fieldCap(run)} places are filled: choose the piece in the lineup that your ${pl('player', u.type)} replaces.`, 'warn'); SND.play('ui-refuse'); }
        else say('Nothing moved.');
        return focus;
      }
      if (Run.benchAdd(run, uid)) did = `Your ${pl('player', u.type)} takes the field.`;
      ui.luSel = null;
    }
    if (!did) return focus;
    say(`${did} ${hostChange(before, hostNow())}`);
    ui.hostFresh = { before };
    SND.play(swap ? 'arr-swap' : 'arr-place');
    return focus;
  }
  function arrangeFight(replacement = null) {
    const why = Run.lockWhy(run);
    if (why) { say(why, 'warn'); return; }
    const f = run.fight, previous = f.game;
    Run.lockLineup(run, true);
    const view = ui.armyView;
    ui = fresh(); ui.armyView = view; preview = null;
    // Interaction: this board's own formation from this descent first, else the last setup on a board of the same shape.
    const sameShape = run.lastSetupShape ? run.lastSetupShape === shapeOf(f.game) : (run.lastSetupCols || 8) === f.game.cols;
    const boardFormation = run.formations && run.formations[f.board];
    const positions = previous ? setupSquares(previous)
      : boardFormation ? Object.assign({}, boardFormation) : sameShape && run.lastSetup ? Object.assign({}, run.lastSetup) : null;
    if (replacement && positions?.[replacement.out]) positions[replacement.in] = positions[replacement.out];
    const kept = previous !== f.game && restoreSetup(positions);
    if (previous && previous !== f.game) {
      const masks = new Map(previous.pieces.filter(p => p.owner === 'player' && p.mask).map(p => [p.unit, p.mask]));
      for (const p of f.game.pieces) {
        if (p.owner === 'player' && masks.has(p.unit)) Engine.setMask(f.game, p.id, masks.get(p.unit));
      }
    }
    say(kept && !previous ? 'Your pieces stand as they did last fight.' : 'Start with this lineup, or select two of your pieces to swap them.', f.kind === 'boss' ? 'eld' : '');
  }
  // Change fielding directly on the arranged board, using the same validated lineup transaction.
  function arrangeUnit(uid, keyboard) {
    if (ui.lastFight || !Run.canEditLineup(run)) return;
    const f = run.fight, unit = run.army.find(u => u.uid === uid);
    if (!unit || Run.benched(run, unit)) return;
    const was = f.lineup.slice(), bench = f.bench.slice(), fielded = was.includes(uid);
    const incoming = ui.luSel;
    if (!Run.editLineup(run)) return;
    const rollback = () => { f.lineup = was; f.bench = bench; delete f.stage; };
    if (!fielded && Run.benchAddWhy(run, uid)) {
      rollback();
      ui.luSel = incoming === uid ? null : uid;
      ui.deploySel = null;
      say(ui.luSel ? 'Choose a fielded piece to replace with this reserve.' : 'Reserve selection cleared.');
      render();
      if (keyboard) focusArrangeUnit(uid);
      return;
    }
    const changed = fielded
      ? (incoming ? Run.benchSwap(run, uid, incoming) : Run.benchRemove(run, uid))
      : Run.benchAdd(run, uid);
    const why = changed ? Run.lockWhy(run) : 'This piece cannot leave the field.';
    if (why) {
      rollback(); ui.luSel = null;
      say(why, 'warn'); render();
      if (keyboard) focusArrangeUnit(uid);
      return;
    }
    arrangeFight(fielded && incoming ? { out: uid, in: incoming } : null);
    say(fielded ? (incoming ? 'The reserve takes the field.' : 'The piece goes to the bench.') : 'The reserve takes the field.');
    SND.play(fielded && incoming ? 'arr-swap' : 'arr-place'); render();
    if (keyboard) {
      const focus = incoming && fielded ? incoming : uid;
      ui.luCur = lineupCursorAt(lineupRows(), focus);
      ui.kbd = true;
      focusArrangeUnit(focus);
    }
  }
  function focusArrangeUnit(uid) {
    $(`[data-act="arrange-unit"][data-id="${CSS.escape(uid)}"]`)?.focus({ preventScroll: true });
  }
  function cancelLineup() {
    run.fight.lineup = run.lineup.slice();
    arrangeFight();
    render();
    $('[data-act="start"]')?.focus({ preventScroll: true });
  }
  // The keyboard's cursor over the lineup's chips: two rows, the lineup and the bench.
  function lineupRows() {
    return [lineupUnits(), benchUnits()].map(units => units.filter(u => !Run.benched(run, u)).sort(byUnit).map(u => u.uid));
  }
  function lineupCursorAt(rows, uid) {
    const row = rows.findIndex(list => list.includes(uid));
    return row >= 0 ? { row, i: rows[row].indexOf(uid) } : null;
  }
  function focusLineupChip(uid) {
    $(`.lu-chip[data-id="${CSS.escape(uid || '')}"]:not(:disabled)`)?.focus();
  }
  function moveLuCursor(dr, dc, from) {
    const rows = lineupRows();
    const previous = lineupCursorAt(rows, from) || ui.luCur;
    let c = previous || { row: rows[0].length ? 0 : 1, i: 0 };
    if (previous) {
      let row = Math.max(0, Math.min(1, c.row + dr));
      if (!rows[row].length) row = c.row;
      c = { row, i: Math.max(0, Math.min(rows[row].length - 1, c.i + dc)) };
    }
    c.i = Math.max(0, Math.min(rows[c.row].length - 1, c.i));
    ui.luCur = c; ui.kbd = true;
    render(false);
    focusLineupChip(rows[c.row][c.i]);
  }
  function luCursorUid() {
    if (!ui.luCur) return null;
    const rows = lineupRows(), row = rows[ui.luCur.row] || [];
    return row[Math.min(ui.luCur.i, row.length - 1)] || null;
  }

  /* Your setup is remembered from fight to fight (run.lastSetup: each piece's square by its unit), so a good
   * arrangement need not be made again: after the lineup is locked, every piece that fought last time goes back to
   * its square if it can; the rest keep the squares the shuffle gave them, or take the first free ones. */
  function rememberSetup() {
    const g = game();
    if (!g) return;
    if (run.mode === 'run') {
      run.lastSetup = setupSquares(g);
      run.lastSetupCols = g.cols;
      run.lastSetupShape = shapeOf(g);
      (run.formations = run.formations || {})[boardKey(g)] = setupSquares(g);
    }
    // Interaction: the expedition's formation on this board, kept between descents (by unit and by kind).
    const all = store.get('facedown.formations', {}) || {}, exp = formationKey();
    all[exp] = Object.assign({}, all[exp], { [boardKey(g)]: { run: runMark(), at: g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0).map(p => ({ u: p.unit || null, t: p.type, r: p.r, c: p.c })) } });
    store.set('facedown.formations', all);
  }
  const setupSquares = g => Object.fromEntries(g.pieces.filter(p => p.owner === 'player' && p.unit).map(p => [p.unit, [p.r, p.c]]));
  /* Faster placement (Interaction). A setup (a formation, in the code) is remembered for each expedition on each board
   * id (facedown.formations, and run.formations within a descent), not by the board's width alone. Arrange opens with
   * this board's setup from this descent, else the last setup on a board of the same shape. Last setup (Y) puts your
   * pieces back on this board's remembered squares, by unit within a descent, then by kind, with any new piece on the
   * free squares; Quick start (Q) does that and begins the fight. Clicking one placed piece and then another swaps
   * them (deployClick, as before). */
  const formationKey = () => run.mode === 'run' ? run.startId || 'grandarmy' : 'quick';
  const shapeOf = g => `${g.rows}x${g.cols}x${g.deployRows}`;
  const boardKey = g => (run.fight && run.fight.board) || run.presetId || shapeOf(g);
  // Which descent a formation was made in (units are matched by unit only within it; between descents, by kind).
  const runMark = () => run.mode === 'run' ? String(run.rngState0 || '') : '';
  function formationOf(g) {
    const all = store.get('facedown.formations', {}) || {}, form = all[formationKey()] && all[formationKey()][boardKey(g)];
    return form && Array.isArray(form.at) && form.at.length ? form : null;
  }
  // Where the formation puts each piece now on the board ({ piece id: [r, c] }): by unit, then by kind.
  function formationPlan(g, form) {
    const list = form.at, same = !!form.run && form.run === runMark();
    const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0), want = {}, taken = new Set();
    if (same) for (const p of mine) { const e = p.unit && list.find(x => x.u === p.unit); if (e) { want[p.id] = [e.r, e.c]; taken.add(e); } }
    for (const p of mine) {
      if (want[p.id]) continue;
      const e = list.find(x => !taken.has(x) && x.t === p.type);
      if (e) { want[p.id] = [e.r, e.c]; taken.add(e); }
    }
    return want;
  }
  // Whether the board already stands as the formation would put it (a square holding a piece of the same kind will do).
  function formationShown(g, form) {
    return Object.entries(formationPlan(g, form)).every(([id, [r, c]]) => { const p = byId(id), q = Engine.pieceAt(g, r, c); return !!q && q.owner === 'player' && q.type === p.type; });
  }
  function applyFormation(form) {
    const g = run.fight && run.fight.game;
    if (!g || g.phase !== 'deploy' || !form) return false;
    const mine = g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0), want = formationPlan(g, form);
    const masks = new Map(mine.filter(p => p.mask && p.unit).map(p => [p.unit, p.mask]));
    const done = restoreSetup(want, p => p.id);
    for (const p of g.pieces) if (p.owner === 'player' && p.unit && masks.has(p.unit)) Engine.setMask(g, p.id, masks.get(p.unit));
    return done;
  }
  /* Named setups (beside Last setup and Quick start): the arrangement on the board saved under a short name, chosen
   * among, renamed and deleted, for each expedition and board shape. Kept with the remembered setups: localStorage
   * facedown.formations[expedition]['@named'][shape], mirrored in run.formations['@named'][shape] within a descent. Each
   * is a formation (by unit within the descent it was made in, then by kind), put back as Last setup puts one back.
   * No advice and no rating: only the names the player gave. */
  const NAMED = '@named', SETUP_NAME_MAX = 24;
  const setupName = s => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, SETUP_NAME_MAX);
  const namedOk = list => (Array.isArray(list) ? list : []).filter(x => x && typeof x.name === 'string' && x.name && Array.isArray(x.at) && x.at.length);
  function namedSetups(g) {
    if (!g || !run) return [];
    const all = store.get('facedown.formations', {}) || {}, exp = all[formationKey()] || {}, sh = shapeOf(g);
    const kept = exp[NAMED] && Array.isArray(exp[NAMED][sh]) ? exp[NAMED][sh] : null;
    return namedOk(kept || (run.formations && run.formations[NAMED] && run.formations[NAMED][sh]));
  }
  function storeNamed(g, list) {
    const all = store.get('facedown.formations', {}) || {}, key = formationKey(), sh = shapeOf(g);
    const exp = all[key] = Object.assign({}, all[key]);
    exp[NAMED] = Object.assign({}, exp[NAMED], { [sh]: list });
    store.set('facedown.formations', all);
    if (run.mode === 'run') { run.formations = run.formations || {}; run.formations[NAMED] = Object.assign({}, run.formations[NAMED], { [sh]: list }); saveRun(); }
  }
  const formationNow = g => ({ run: runMark(), at: g.pieces.filter(p => p.owner === 'player' && p.alive && p.r >= 0).map(p => ({ u: p.unit || null, t: p.type, r: p.r, c: p.c })) });
  function setupsPanel(g) {
    const list = namedSetups(g);
    const rows = list.map((x, i) => ui.setupRename === i
      ? `<li class="setup-row"><input type="text" class="setup-name" data-setup-rename="${i}" maxlength="${SETUP_NAME_MAX}" value="${esc(x.name)}" aria-label="${esc(`New name for ${x.name}`)}"><button type="button" class="btn small" data-act="setup-rename-ok" data-id="${i}">Done</button></li>`
      : `<li class="setup-row"><button type="button" class="btn small setup-use" data-act="setup-use" data-id="${i}" aria-label="${esc(`Set up as ${x.name}`)}">${esc(x.name)}</button>`
        + `<button type="button" class="btn ghost small" data-act="setup-rename" data-id="${i}" aria-label="${esc(`Rename ${x.name}`)}">Rename</button>`
        + `<button type="button" class="btn ghost small" data-act="setup-delete" data-id="${i}" aria-label="${esc(`Delete ${x.name}`)}">Delete</button></li>`).join('');
    return `<div class="box bench setups-panel" role="group" aria-label="Named setups">`
      + `<div class="setup-save"><input type="text" class="setup-name" data-setup-new maxlength="${SETUP_NAME_MAX}" placeholder="${esc(`Setup ${list.length + 1}`)}" aria-label="Name for this setup">`
      + `<button type="button" class="btn small" data-act="setup-save">Save</button></div>`
      + (rows ? `<ul class="setup-list">${rows}</ul>` : '') + '</div>';
  }
  function restoreSetup(last, keyOf = p => p.unit) {
    const g = run.fight && run.fight.game;
    if (!g || !last || g.phase !== 'deploy') return false;
    const mine = g.pieces.filter(p => p.owner === 'player');
    const ok = (r, c) => Engine.inZone(g, 'player', r, c) && !Engine.isLake(g, r, c);
    const taken = new Set(), at = new Map();
    const front = Engine.frontRow(g, 'player'), jointed = mine.filter(p => Engine.hasQuirk(p, 'manyJointed'));
    const take = (p, sq) => { at.set(p, sq); taken.add(sq.join()); };
    const free = [];
    for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) if (ok(r, c)) free.push([r, c]);
    let kept = 0;
    // The remembered position may predate a mutation. Reserve the compulsory front-row squares first.
    for (const p of jointed) {
      const sq = last[keyOf(p)];
      if (sq && sq[0] === front && ok(...sq) && !taken.has(sq.join())) { take(p, sq); kept++; }
    }
    for (const p of jointed) {
      if (at.has(p)) continue;
      const own = [p.r, p.c];
      const sq = !taken.has(own.join()) ? own : free.find(x => x[0] === front && !taken.has(x.join()));
      take(p, sq);
    }
    for (const p of mine) {
      if (at.has(p)) continue;
      const sq = last[keyOf(p)];
      if (sq && ok(...sq) && !taken.has(sq.join())) { take(p, sq); kept++; }
    }
    const forward = g.mods.player.forwardTraps ? mine.filter(p => p.type === 'mine' && last[keyOf(p)] && Engine.middleDeploy(g, ...last[keyOf(p)])) : [];
    if (!kept && !forward.length) return false;
    const left = free.filter(sq => !taken.has(sq.join()));
    for (const p of mine) {
      if (at.has(p)) continue;
      const i = left.findIndex(([r, c]) => r === p.r && c === p.c);
      at.set(p, left.splice(i >= 0 ? i : 0, 1)[0]);
    }
    Engine.placeArmy(g, 'player', mine.map(p => ({ type: p.type, r: at.get(p)[0], c: at.get(p)[1], unit: p.unit, quirks: p.quirks.slice(), admitted: p.admitted })));
    for (const trap of forward) {
      const [r, c] = last[keyOf(trap)], [fromR, fromC] = at.get(trap);
      if (Engine.swapInZone(g, 'player', { r: fromR, c: fromC }, { r, c })) kept++;
    }
    return kept > 0;
  }

  /* ---------- Fight: deploy ---------- */
  function beginFight(keyboard) {
    if (inLineup() || game()?.phase !== 'deploy') return;
    rememberSetup();
    const res = Run.beginFight(run);
    ui.deploySel = null; ui.benchSel = null; ui.maskFor = null; ui.maskMode = false; ui.setupsOpen = false; ui.setupRename = null;
    // What happened as the fight began goes into the report: the firings first (a reveal leads), then the rest.
    const items = [line('The fight is on.')];
    const fired = Engine.firedFor({ fired: res.fired }, 'player');
    for (const e of fired) items.push(firedLine(e));
    for (const n of res.notes) {
      const p = byId(n.id);
      if (n.kind === 'known' && p) items.push(line(`The master already knows your ${pl('player', p.type)}.`, 'reveal', 'bad'));
      if (n.kind === 'maskBroken') items.push(line('A disguise could not hold: the horrors have already seen the real thing.', 'reveal', 'bad'));
    }
    items.push(...twistLines(res));
    setReport(items, 'As the fight began');
    SND.play(fightSound());
    if (res.sanityLoss) floatSanity(-res.sanityLoss);
    if (res.reveals.length) { ui.flips = res.reveals.slice(); const files = fired.some(e => e.rule === 'caseFiles'); setTimeout(() => SND.play(files ? 'exp-asy-casefile' : 'know-shown-start', { n: res.reveals.length }), 700); }
    render();
    if (keyboard) focusBoard();
    ui.flips = [];
    // Significance: a relic of yours that acted as the fight began (a horror shown, sanity restored) lights on the bar,
    // one after another, as any relic does when it acts.
    const k = presK(), lit = [...new Set(fired.flatMap(e => sigEntryRelics(e)))];
    if (k) lit.forEach((id, i) => sigLater(Math.round((SIG.lead + i * SIG.gap.minor) * k), () => sigGlint([id], k)));
  }

  function deployClick(r, c, p) {
    const g = game();
    // The Runner’s Field Notes (U): a hidden horror in their front row is picked, or a pick taken back; anything else ends the mode.
    if (ui.scoutMode) {
      if (p && p.owner === 'enemy' && Engine.deployAction(g, 'player', 'scout', p.id)) { ui.inspect = p.id; SND.play('ui-press'); }
      else if (!(p && p.owner === 'enemy')) ui.scoutMode = false;
      return render();
    }
    if (ui.maskMode) {
      if (p && p.owner === 'player' && p.type !== 'banner') { ui.maskFor = p.id; ui.inspect = p.id; SND.play('arr-pick'); }
      return render();
    }
    if (ui.luSel && p?.owner === 'player' && p.unit && p.type !== 'banner') return arrangeUnit(p.unit, false);
    if (!ui.deploySel) {
      if (p?.owner === 'player') { ui.deploySel = { r, c }; ui.inspect = p.id; SND.play('arr-pick'); }
      else if (p) ui.inspect = p.id;
    } else if (ui.deploySel.r === r && ui.deploySel.c === c) ui.deploySel = null;
    else if (Engine.swapInZone(g, 'player', ui.deploySel, { r, c })) { ui.deploySel = null; SND.play('arr-deploy-swap'); }
    else if (p?.owner === 'player') { ui.deploySel = { r, c }; ui.inspect = p.id; }
    else if (p) ui.inspect = p.id;
    render();
  }

  /* ---------- Fight: battle ---------- */
  function onCell(r, c) {
    const g = game();
    if (!g || inLineup() || ui.woke) return;   // the board is empty until the lineup is locked; a master's banner holds it
    // Engineer's Kit works on squares, shelving and water among them.
    if (ui.fortifyMode && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.lastFight) return fortifyClick(r, c);
    if (ui.sigMode && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.lastFight) return sigClick(r, c);
    // Combat rules: Probe and the tactical swap pick their pieces on the board.
    if (ui.pairMode && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.lastFight) return pairClick(r, c);
    if (ui.layMode && g.phase === 'deploy') return layClick(r, c);
    // The Pencilled Plan (batch I2): a shelf, then where it goes.
    if (ui.earthMode && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.lastFight) return earthClick(r, c);
    const selected = ui.sel && byId(ui.sel);
    if (Engine.isLake(g, r, c) && !Engine.pieceAt(g, r, c) &&
        !(selected && Engine.movesFor(g, selected).some(m => m.r === r && m.c === c))) {
      if ((g.eyes || []).some(([er, ec]) => er === r && ec === c)) { ui.inspect = 'eye'; render(); }
      return;
    }
    const p = Engine.pieceAt(g, r, c);
    if (g.phase === 'deploy') return deployClick(r, c, p);
    if (ui.lastFight || g.phase === 'over' || ui.busy || g.turn !== 'player') {
      if (p) ui.inspect = p.id;
      queueClick(g, r, c, p);   // Presentation pace: a soldier, then a square, for when the board is yours again
      return renderBattleSelection();
    }
    if (ui.prodMode) return prodClick(p);
    if (ui.surveyMode) return surveyClick(p);
    if (ui.dispatchMode) return dispatchClick(p);
    if (ui.tradeMode) return tradeClick(p);
    if (ui.sleightMode) {
      const ok = Engine.sleightPieces(g, 'player');
      if (!p || !ok.includes(p)) { ui.sleightMode = false; ui.sleightFirst = null; return render(); }
      if (!ui.sleightFirst) { ui.sleightFirst = p.id; return render(); }
      const [x, y] = [ui.sleightFirst, p.id].sort(), before = snapshot();
      const ev = x !== y && Run.useAction(run, 'sleight', { a: x, b: y });
      if (ev) {
        const a = byId(ui.sleightFirst), e = Engine.firedFor(ev, 'player').find(f => f.rule === 'sleight');
        setReport([firedLine(e, `Sleight of hand: your ${nm('player', a.type)} and ${nm('player', p.type)} trade places. The horrors saw nothing.`)]); SND.play('exp-burg-sleight');
      }
      ui.sleightMode = false; ui.sleightFirst = null;
      return ev ? paceFree(ev, before) : render();
    }
    if (ui.sel) {
      const moves = Engine.movesFor(g, byId(ui.sel));
      const mv = moveAt(moves, r, c);
      if (mv) return playerMove(mv);
    }
    // One click: an empty square only one of your pieces can step to moves that piece there (never an attack).
    if (!p && !ui.sel) { const mv = onlyMove(g, r, c); if (mv) return playerMove(mv); }
    // Interaction: an empty square your chosen soldier cannot reach now sets its route.
    if (!p && ui.sel && setRoute(byId(ui.sel), r, c)) return render(false);
    // Deduction help on: their book (shown, or the only one your marks leave), pointed at with a soldier chosen, sets a
    // pursuit route to a square beside it (or to the first horror that guards the way).
    if (p && p.owner !== 'player' && ui.sel && knownBook(g, p) && setPursuit(byId(ui.sel), p)) { ui.inspect = p.id; return render(false); }
    if (p && p.owner === 'player') {
      ui.inspect = p.id;
      const can = Engine.movesFor(g, p).length > 0 || ctxReady(g, p), was = ui.sel;
      ui.sel = ui.sel === p.id ? null : can ? p.id : null;
      // Kept selection: a soldier that cannot move now is only looked at; one parked for your next turn stays kept.
      ui.keepSel = can ? ui.sel : ui.keepSel === p.id ? p.id : null;
      if (ui.sel) SND.play('brd-select');
      else if (was === p.id) SND.play('brd-deselect');
    } else if (p) ui.inspect = p.id;
    else { ui.sel = null; ui.keepSel = null; }
    renderBattleSelection();
  }

  // The one-click move a square would make now (your turn, nothing chosen, an empty square only one piece reaches).
  function quickMoveAt(r, c) {
    const g = game();
    if (!g || ui.lastFight || ui.sel || ui.busy || g.phase !== 'battle' || g.turn !== 'player' || ui.prodMode || ui.tradeMode || ui.sleightMode || ui.sigMode || ui.pairMode || ui.woke) return null;
    if (Engine.pieceAt(g, r, c) || Engine.isLake(g, r, c)) return null;
    return onlyMove(g, r, c);
  }
  // The one move onto an empty square (r, c), if exactly one of your pieces can make it.
  function onlyMove(g, r, c) {
    let found = null;
    for (const q of g.pieces) {
      if (q.owner !== 'player' || !q.alive) continue;
      const mv = moveAt(Engine.movesFor(g, q), r, c, true);
      if (!mv) continue;
      if (found) return null;
      found = mv;
    }
    return found;
  }
  function moveAt(moves, r, c, quiet = false) {
    const matches = m => m.r === r && m.c === c && (!quiet || !m.attack);
    if (ui.layTrap) {
      const lay = moves.find(m => m.layTrap && matches(m));
      if (lay) return lay;
    }
    return moves.find(m => !m.layTrap && matches(m));
  }

  /* ---------- Interaction: kept selection, routes, contextual actions, target marks, callouts ----------
   * Everything here reads your own pieces and Engine.viewFor(g, 'player') (with Deduce on it), never a hidden kind.
   *
   * Kept selection: the soldier you chose (ui.keepSel) stays chosen after it moves and through the horrors' turn. It is
   * parked, with nothing lit, while it may not act now (their turn, a clash, a master's banner, the turn's other
   * action under two actions a turn, an extra move locked to another piece); an armed extra move's lock picks its own
   * piece first. It clears when it falls, stops being yours, or can no longer be chosen. */
  const anyPick = () => !!(ui.prodMode || ui.surveyMode || ui.dispatchMode || ui.tradeMode || ui.sleightMode || ui.sigMode || ui.fortifyMode || ui.pairMode || ui.earthMode);
  function choose(id) { ui.sel = id; ui.keepSel = id; }
  function settleSel() {
    const g = game();
    if (!g || g.phase !== 'battle' || ui.lastFight) { ui.sel = null; if (!g || g.phase === 'over' || ui.lastFight) ui.keepSel = null; return; }
    // Parked: no move marks are drawn while the board is not yours to move on.
    if (g.turn !== 'player' || ui.busy || ui.woke || ui.scene) { ui.sel = null; return; }
    if (anyPick()) { ui.sel = null; return; }
    const ex = g.extra && g.extra.player;
    if (ex && ex.armed && ex.lock && ex.lock.only) {
      const kp = byId(ex.lock.only);
      if (kp && kp.alive && kp.owner === 'player' && Engine.movesFor(g, kp).length) { ui.sel = kp.id; return; }
    }
    const k = ui.keepSel && byId(ui.keepSel);
    if (!k || !k.alive || k.owner !== 'player' || k.r < 0) { ui.keepSel = null; ui.sel = null; return; }
    if (Engine.movesFor(g, k).length || ctxReady(g, k)) { ui.sel = k.id; return; }
    ui.sel = null;
    // The turn's own rules hold it back for now (mid-turn under two actions a turn: it took the first action, or the
    // second may not attack; an extra move is armed): it waits for your next turn. Anything else that leaves it no move
    // at the start of a turn (boxed in, frozen, held) lets it go.
    if (!(turnLeft(g) || (ex && ex.armed))) ui.keepSel = null;
  }

  /* Routes: an empty square your chosen soldier cannot reach now sets a route, the shortest path over empty open
   * squares (your view: any piece blocks, so a route never passes a hidden kind). Follow route (R) takes one step
   * along it, one square, only when you press it; it never attacks and never plays your turn by itself. It stops when
   * anything changes round it (routeWatch). The turn's other business (another soldier's move, End turn) leaves it be. */
  const ROUTE_KEY = 'R';
  function routePath(g, p, r, c) {
    if (!g || !p || g.phase !== 'battle') return null;
    const v = Engine.viewFor(g, 'player');
    const open = (rr, cc) => Engine.inBounds(v, rr, cc) && !Engine.isLake(v, rr, cc) && !Engine.pieceAt(v, rr, cc) && !(Engine.poolAt && Engine.poolAt(v, rr, cc));
    if (!open(r, c) || (p.r === r && p.c === c)) return null;
    const key = (rr, cc) => rr * v.cols + cc, from = new Map([[key(p.r, p.c), null]]), queue = [[p.r, p.c]];
    while (queue.length) {
      const [qr, qc] = queue.shift();
      if (qr === r && qc === c) break;
      for (const [dr, dc] of Engine.DIRS) {
        const nr = qr + dr, nc = qc + dc, k = key(nr, nc);
        if (from.has(k) || !open(nr, nc)) continue;
        from.set(k, [qr, qc]);
        queue.push([nr, nc]);
      }
    }
    if (!from.has(key(r, c))) return null;
    const path = [];
    for (let at = [r, c]; at && !(at[0] === p.r && at[1] === p.c); at = from.get(key(at[0], at[1]))) path.unshift(at);
    return path.length >= 2 ? path : null;
  }
  // What the route watches: the horrors beside it, whether it may attack, the actions naming it, an extra move, what
  // each hidden horror can be (Deduce on your view), and the battlefield's marked squares.
  const adjFoes = (g, p) => { const v = Engine.viewFor(g, 'player'); return Engine.DIRS.map(([dr, dc]) => Engine.inBounds(v, p.r + dr, p.c + dc) && Engine.pieceAt(v, p.r + dr, p.c + dc)).filter(q => q && q.owner !== 'player').map(q => q.id); };
  const fieldSig = g => JSON.stringify(Object.entries(fieldMarks(g)).map(([k, m]) => k + ':' + m.cls.replace(' warn', '')).sort());
  function candMap(g) {
    const v = Engine.viewFor(g, 'player'), b = Deduce.ofView(v), out = {};
    for (const p of v.pieces) if (p.owner !== 'player' && p.alive && b.pieces[p.id] && !b.pieces[p.id].known) out[p.id] = b.pieces[p.id].cands.slice();
    return out;
  }
  function routeLook(g, p) {
    const mine = g.turn === 'player' && !ui.busy ? Engine.movesFor(g, p) : null;
    // (Probe and the tactical swap come with a neighbour, a horror's or one of yours: the horror is watched as a horror.)
    return { foes: adjFoes(g, p), attack: mine && mine.length ? mine.some(m => m.attack) : null, acts: mine && mine.length ? ctxIds(g, p, false).filter(id => PAIR_ACTS.indexOf(id) < 0) : null,
      extra: !!(g.extra && g.extra.player && g.extra.player.armed), field: fieldSig(g) };
  }
  function setRoute(p, r, c) {
    const g = game(), path = p && routePath(g, p, r, c);
    if (!path) return false;
    const look = routeLook(g, p);
    ui.route = { id: p.id, path, at: [p.r, p.c], foes: look.foes, attack: !!look.attack, acts: look.acts || [], extra: look.extra, field: look.field, cands: candMap(g), len: path.length };
    SND.play('ui-press');
    return true;
  }
  // The next step: the route's next square, if it is a quiet move your soldier may make now.
  function routeNext() {
    const g = game(), rt = ui.route, p = rt && byId(rt.id);
    if (!rt || !p || !p.alive || !g || g.phase !== 'battle' || g.turn !== 'player' || ui.busy || ui.woke || ui.lastFight) return null;
    const [r, c] = rt.path[0];
    return moveAt(Engine.movesFor(g, p), r, c, true) || null;
  }
  function routeStep() {
    // A pick half made (Probe, a sig, a trade...) is put down first, as any other control puts it down.
    if (anyPick()) Object.assign(ui, { sigMode: null, sigBy: null, prodMode: false, prodBy: null, sleightMode: false, sleightFirst: null, tradeMode: false, tradeA: null, tradeB: null,
      surveyMode: false, dispatchMode: false, fortifyMode: false, fortifyBy: null, pairMode: null, pairBy: null, earthMode: false, earthFrom: null });
    const rt = ui.route, mv = routeNext();
    if (!rt || !mv) return render(false);
    rt.path = rt.path.slice(1);
    rt.at = [mv.r, mv.c];
    rt.stepping = true;
    choose(rt.id);
    playerMove(mv);
  }
  /* After every event (yours or theirs), before it is told: whether the route stops, and why (a short line for the
   * report, or '' when it stops for a reason you made: you moved the piece yourself, it arrived). */
  function routeWatch(ev, before) {
    const rt = ui.route, g = game();
    if (!rt || !g) return null;
    const stepped = rt.stepping;
    rt.stepping = false;
    const p = byId(rt.id), stop = why => { ui.route = null; return why; };
    if (!p || !p.alive || p.owner !== 'player' || g.phase !== 'battle') return stop('');
    if (p.r !== rt.at[0] || p.c !== rt.at[1]) return stop('');   // moved by any other command, or swapped
    if (stepped && !rt.path.length) {                               // it has arrived
      if ((rt.len || 0) >= 3) ui.routeDone = { r: p.r, c: p.c };    // Gratification: dust where a long route ends
      return stop('');
    }
    const name = nm('player', p.type);
    if (ev.woke) return stop(`Your ${name}’s route stops: the master wakes.`);
    if (g.pieces.some(q => q.revealed && !before.revealed.has(q.id))) return stop(`Your ${name}’s route stops: a piece is revealed.`);
    const look = routeLook(g, p);
    if (look.foes.some(id => rt.foes.indexOf(id) < 0)) return stop(`Your ${name}’s route stops: a horror stands beside it.`);
    rt.foes = look.foes;
    if (look.extra && !rt.extra) return stop(`Your ${name}’s route stops: a move is offered.`);
    rt.extra = look.extra;
    if (look.attack && !rt.attack) return stop(`Your ${name}’s route stops: it can attack.`);
    if (look.acts && look.acts.some(id => rt.acts.indexOf(id) < 0)) return stop(`Your ${name}’s route stops: it has a new action.`);
    if (look.field !== rt.field) return stop(`Your ${name}’s route stops: the field changes.`);
    const cands = candMap(g);
    if (Object.keys(cands).some(id => rt.cands[id] && cands[id].length < rt.cands[id].length)) return stop(`Your ${name}’s route stops: something new is known.`);
    rt.cands = cands;
    // The way ahead: still open squares, on your view.
    const v = Engine.viewFor(g, 'player');
    // (A pursuit's route ends on the horror that guards the way: that square is its end, not a block.)
    const isGuard = (r, c) => !!rt.guard && rt.guard[0] === r && rt.guard[1] === c;
    if (rt.path.some(([r, c]) => Engine.isLake(v, r, c) || (!isGuard(r, c) && Engine.pieceAt(v, r, c)) || (Engine.poolAt && Engine.poolAt(v, r, c)))) return stop(`Your ${name}’s route stops: the way is blocked.`);
    return null;
  }
  // The route's squares on the board: 'r,c' -> 'dot' | 'end'.
  function routeCells() {
    const rt = ui.route, out = {};
    if (!rt || ui.lastFight) return out;
    rt.path.forEach(([r, c], i) => { out[r + ',' + c] = i === rt.path.length - 1 ? 'end' : 'dot'; });
    return out;
  }

  /* Contextual actions: under the chosen soldier, the actions it may take now (Engine.ACTIONS, Engine.canAction, a
   * target that names it, on your view), each with its key, its uses or price, and whether it is free or takes the
   * turn (one of the turn's two actions). Each is the same button as the action's own, with the soldier chosen. */
  const CTX_SKIP = ['rite', 'endTurn', 'decline', 'stay', 'standDown', 'forward', 'steel', 'raise', 'redCatalogue', 'buyoff', 'dispatch', 'overhaul'];
  const namesPiece = (t, id) => t === id || (!!t && typeof t === 'object' && ['by', 'a', 'b', 'id'].some(k => t[k] === id));
  // strict: what may be done now (Engine.canAction, the two actions' own check); else what it could do this fight, which
  // the route watches without the turn's coming and going.
  function ctxIds(g, p, strict = true) {
    if (!g || !p || g.phase !== 'battle' || p.owner !== 'player') return [];
    const v = Engine.viewFor(g, 'player'), out = [];
    for (const A of Object.values(Engine.ACTIONS)) {
      if (A.kind === 'deploy' || CTX_SKIP.indexOf(A.id) >= 0 || !Engine.actionHeld(g, 'player', A.id)) continue;
      if (strict && !Engine.canAction(g, 'player', A.id)) continue;
      if (!strict && !A.canUse(v, 'player')) continue;
      let ts = A.targets(v, 'player').filter(t => namesPiece(t, p.id));
      if (strict && A.kind === 'turn' && Engine.coordAllowsAction && g.mods.player.coord) ts = ts.filter(t => Engine.coordAllowsAction(v, 'player', A, t));
      if (ts.length) out.push(A.id);
    }
    return out;
  }
  const CTX_ACT = id => PAIR_ACTS.indexOf(id) >= 0 ? 'pair' : SIGS.indexOf(id) >= 0 ? 'sig' : ['prod', 'survey', 'fortify', 'trade', 'sleight'].indexOf(id) >= 0 ? id : null;
  // Two actions a turn: a pick offers only the targets the turn's baseline still allows (Engine.coordAllowsAction on your
  // view, as useAction asks: a turn action is made by a soldier that has not acted, first or after the maneuver).
  function coordTargets(id, ts) {
    const g = game(), A = Engine.ACTIONS[id];
    if (!g || !A || !Array.isArray(ts) || g.phase !== 'battle' || !Engine.coordAllowsAction || !(g.mods.player && g.mods.player.coord)) return ts;
    const v = Engine.viewFor(g, 'player');
    return ts.filter(t => Engine.coordAllowsAction(v, 'player', A, t));
  }
  // Whether your soldier has acted this turn (spent: dimmed, ticked, never chosen again until your next turn).
  function spentNow(g, p) {
    if (!g || !p || g.phase !== 'battle' || g.turn !== 'player') return false;
    const v = Engine.viewFor(g, 'player');
    if (g.mods.player && g.mods.player.coord && Engine.actedThisTurn) return Engine.actedThisTurn(v, 'player').indexOf(p.id) >= 0;
    return ((v.movedThisTurn && v.movedThisTurn.player) || []).indexOf(p.id) >= 0;
  }
  // A soldier with no move may still be chosen for an action of its own (a 3 boxed in may still prod), unless it is spent.
  const ctxReady = (g, p) => !!p && !spentNow(g, p) && ctxIds(g, p).some(CTX_ACT);
  function ctxPanel() {
    const g = game(), p = ui.sel && byId(ui.sel);
    if (!g || !p || g.phase !== 'battle' || g.turn !== 'player' || ui.busy || ui.woke || ui.lastFight || anyPick() || inLineup()) return '';
    const ids = ctxIds(g, p).filter(CTX_ACT);
    if (!ids.length) return '';
    const coord = !!(g.mods.player && g.mods.player.coord);
    const buttons = ids.map(id => {
      const A = Engine.ACTIONS[id], key = (ui.actKeys && ui.actKeys[id]) || A.key, name = C.RULE_NAMES[id] || id;
      const left = A.uses ? Engine.usesLeft(g, 'player', id) : null;
      const cost = run.mode === 'run' && id === 'seize' && Run.seizeCost(run) ? `${Run.seizeCost(run)} sanity` : '';
      const takes = A.kind === 'turn' ? (coord ? 'action' : 'turn') : 'free';
      const say = `${name}${left != null && left !== Infinity ? `, ${left} ${left === 1 ? 'use' : 'uses'} left` : ''}${cost ? `, costs ${cost}` : ''}, ${takes === 'free' ? 'free' : takes === 'action' ? 'takes one of your two actions' : 'takes the turn'}`;
      return `<button type="button" class="ctx-act" data-act="${CTX_ACT(id)}" data-id="${esc(id)}" data-k="${esc(key)}" aria-label="${esc(say)}" title="${esc(say)}">${spr(C.RULE_ICON[id] || 'i_star', '', '')}`
        + `${left != null && left !== Infinity ? `<span class="ctx-n">${left}</span>` : ''}${cost ? `<span class="ctx-n cost">−${esc(cost.split(' ')[0])}</span>` : ''}`
        // Free in green; one that takes the turn (or one of its two actions) wears the turn's hourglass.
        + `${takes === 'free' ? '<span class="ctx-t free">free</span>' : `<span class="ctx-t turn">${spr('i_turn', '', '')}</span>`}</button>`;
    }).join('');
    // Under the square (on the bottom row, over it), flush with the board's edge in its first and last columns.
    const edge = (p.c === 0 ? ' l' : p.c === g.cols - 1 ? ' r' : '') + (p.r === g.rows - 1 ? ' up' : '');
    return `<div class="ctx-acts${edge}" role="group" aria-label="${esc(`What your ${nm('player', p.type)} can do`)}" style="--r:${p.r};--c:${p.c}">${buttons}</div>`;
  }

  /* Target marks (Deduction help on): on each horror the chosen soldier can attack, the bracket says how the attack
   * stands on your odds (favourable, uncertain, dangerous: oddsBadge's thresholds) and a pip says what you know of it
   * (known, or partly deduced: fewer kinds than any hidden horror could be). Your view only: Deduce.ofView, and
   * Deduce.attackOdds with Engine.fightOpts. */
  function targetMark(sel, q, pb) {
    const o = Deduce.attackOdds(sel.type, Deduce.distOf(pb, q), oddsOpts(sel, q));
    const out = o.win >= 0.6 ? 'good' : o.win >= 0.35 ? 'warn' : 'bad';
    const b = pb.pieces[q.id], pool = TYPES.filter(t => (pb.remaining[t] || 0) > 0).length;
    const known = (q.revealed && !(b && b.doubted)) || !!(b && (b.known || b.cands.length === 1));
    const part = !known && !!b && b.cands.length < pool;
    return { out, know: known ? 'known' : part ? 'part' : '' };
  }
  const MARK_WORD = { good: 'favourable attack', warn: 'uncertain attack', bad: 'dangerous attack', known: 'known', part: 'partly deduced' };

  /* Callouts (Deduction help on): when what a hidden horror can be narrows (the marks before and after a move, never
   * the move's own kind), a short line beside it, fading on its own; it never takes a click. */
  const kindWord1 = t => INFO[t].mover ? String(INFO[t].rank) : t === 'mine' ? 'a trap' : t === 'banner' ? 'the book' : t;
  const orList = xs => xs.length > 1 ? xs.slice(0, -1).join(', ') + ' or ' + xs[xs.length - 1] : xs[0];
  function calloutText(was, now) {
    if (now.length === 1) return INFO[now[0]].mover ? `It is a ${INFO[now[0]].rank}` : `It is ${kindWord1(now[0])}`;
    if (now.length <= 3) return orList(now.slice().sort((a, b) => rankKey(b) - rankKey(a)).map(kindWord1));
    return 'Not ' + orList(was.filter(t => now.indexOf(t) < 0).sort((a, b) => rankKey(b) - rankKey(a)).map(kindWord1));
  }
  function showCallouts(before) {
    if (!before || !before.cands || deduceMode() === 'off' || ui.lastFight) return;
    const g = game(), housing = $('.housing');
    if (!g || !housing || g.phase !== 'battle') return;
    const now = candMap(g);
    for (const id of Object.keys(now)) {
      const was = before.cands[id];
      if (!was || now[id].length >= was.length) continue;
      const q = byId(id);
      if (!q || !q.alive) continue;
      const el = document.createElement('span');
      el.className = 'callout' + (q.r === 0 ? ' below' : '') + (q.c === 0 ? ' l' : q.c === g.cols - 1 ? ' r' : '');
      el.dataset.id = id;
      el.style.setProperty('--r', q.r);
      el.style.setProperty('--c', q.c);
      el.setAttribute('aria-hidden', 'true');
      el.textContent = calloutText(was, now[id]);
      housing.querySelector(`.callout[data-id="${CSS.escape(id)}"]`)?.remove();
      housing.append(el);
      setTimeout(() => el.remove(), 2600);
    }
  }

  /* The Fallen Officer’s Sword’s avengers on the turn it is live for you (none once one has moved or an extra move is pending). */
  function avengersNow(g) {
    const v = g.memo && g.memo.player && g.memo.player.vengeance;
    if (!v || v.on !== ((g.moves && g.moves.player) || 0) || (g.extra && g.extra.player)) return [];
    // The memo lists every piece that stood beside the officer (so it tells nothing of their kinds); you know your
    // own, so only those that can move are lit.
    return v.among.filter(id => { const p = byId(id); return p && p.alive && Engine.INFO[p.type].mover; });
  }

  /* Trade (I; the Informer’s Letters, roguelike pass 5): pick the piece to trade (a revealed piece of yours), then its
   * partner (where each source allows: C.TRADE_HINT); then Trade or Feint (buttons under the bar, I and V). Anything else cancels. Free of the turn. */
  const tradeTargets = () => coordTargets('trade', Engine.ACTIONS.trade.targets(Engine.viewFor(game(), 'player'), 'player'));
  function tradeClick(p) {
    const ts = tradeTargets();
    if (p && p.owner === 'player' && ts.some(t => t.a === p.id)) { ui.tradeA = p.id; ui.tradeB = null; ui.inspect = p.id; SND.play('brd-select'); return render(); }
    if (p && ui.tradeA && ts.some(t => t.a === ui.tradeA && t.b === p.id)) { ui.tradeB = p.id; ui.inspect = p.id; SND.play('ui-press'); return render(); }
    ui.tradeMode = false; ui.tradeA = null; ui.tradeB = null;
    return render();
  }
  function tradeGo(swap) {
    // When two sources offer the same pair (the Informer’s Letters and the Thimblerigger’s Cups), the one with no count is used.
    const t = ui.tradeA && ui.tradeB ? Engine.tradePick(Engine.viewFor(game(), 'player'), 'player', ui.tradeA, ui.tradeB, swap) : null;
    ui.tradeMode = false;
    if (!t) { ui.tradeA = null; ui.tradeB = null; return render(); }
    const a = byId(t.a), b = byId(t.b), at = a.type, bt = b.type, before = snapshot();
    const ev = Run.useAction(run, 'trade', t);
    ui.tradeA = null; ui.tradeB = null;
    if (ev) {
      const fired = Engine.firedFor(ev, 'player'), e = fired.find(f => f.rule === t.src);
      setReport([firedLine(e, C.tradeReport(t.src, at, bt, swap))].concat(fired.filter(f => f !== e).map(f => firedLine(f)))); SND.play('brd-trade');
      return paceFree(ev, before);
    }
    return render();
  }

  /* Prodding Rod (K): pick the prodder (your 3, or a piece with Forgery-sense; chosen for you when only one can
   * prod), then the hidden horror beside it. Anything else cancels. The prod is your turn. */
  const prodTargets = () => coordTargets('prod', Engine.ACTIONS.prod.targets(Engine.viewFor(game(), 'player'), 'player'));
  function prodBy() {
    const ts = prodTargets(), bys = [...new Set(ts.map(t => t.by))];
    return ui.prodBy && bys.indexOf(ui.prodBy) >= 0 ? ui.prodBy : bys.length === 1 ? bys[0] : null;
  }
  function prodClick(p) {
    const ts = prodTargets(), by = prodBy();
    if (p && p.owner === 'player' && ts.some(t => t.by === p.id)) { ui.prodBy = p.id; ui.inspect = p.id; SND.play('brd-select'); return render(); }
    const pick = p && ts.filter(t => t.at === p.id && (!by || t.by === by));
    if (!pick || pick.length !== 1) { ui.prodMode = false; ui.prodBy = null; return render(); }
    ui.prodMode = false; ui.prodBy = null; ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, 'prod', pick[0]);
    if (!ev) return render();
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; horrorsThink(t, presLeft()); }
  }

  /* The Pilot’s Sounding Lead (Y): the 3 that surveys (chosen for you when only one can), then the turn passes. */
  const surveyBys = () => { const g = game(); return Engine.canAction(g, 'player', 'survey') ? coordTargets('survey', Engine.ACTIONS.survey.targets(Engine.viewFor(g, 'player'), 'player')) : []; };
  function survey(id) {
    ui.surveyMode = false; ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, 'survey', id);
    if (!ev) return render();
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; horrorsThink(t, presLeft()); }
  }
  function surveyClick(p) {
    if (p && surveyBys().indexOf(p.id) >= 0) return survey(p.id);
    ui.surveyMode = false;
    return render();
  }
  /* Engineer's Kit (J): the 3 that works (chosen for you when only one can), then a lit square beside it: an empty one
   * takes a barricade, shelving, water or a barricade is cleared. The turn passes. Anything else cancels. */
  const fortifyTargets = () => { const g = game(); return Engine.canAction(g, 'player', 'fortify') ? coordTargets('fortify', Engine.ACTIONS.fortify.targets(Engine.viewFor(g, 'player'), 'player')) : []; };
  function fortifyBy() {
    const bys = [...new Set(fortifyTargets().map(t => t.by))];
    return ui.fortifyBy && bys.indexOf(ui.fortifyBy) >= 0 ? ui.fortifyBy : bys.length === 1 ? bys[0] : null;
  }
  function fortifyClick(r, c) {
    const g = game(), ts = fortifyTargets(), by = fortifyBy(), p = Engine.pieceAt(g, r, c);
    if (p && p.owner === 'player' && ts.some(t => t.by === p.id)) { ui.fortifyBy = p.id; ui.inspect = p.id; SND.play('brd-select'); return render(); }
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
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; horrorsThink(t, presLeft()); }
  }
  /* The Missing Courier’s Dispatch (U): the hidden horrors the fallen runner's word may show are lit; one is picked, for its sanity.
   * Free of the turn. */
  const dispatchTargets = () => { const g = game(); return Engine.canAction(g, 'player', 'dispatch') ? coordTargets('dispatch', Engine.ACTIONS.dispatch.targets(Engine.viewFor(g, 'player'), 'player')) : []; };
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

  /* The expeditions' signatures and the Dig's Pick and shovel (docs/EXPEDITIONS.md), one picker for all: a target is
   * a piece of yours (the Hymn) or of theirs (the Restraint), a square (the Whistle), or a piece of yours `by` and then
   * a square or a piece `at` (the Shaft, Pick and shovel, the Jemmy). Overhaul rebuilds your strongest fallen machine. */
  // The actions used at once with no target, each with what it does (the action bar's line).
  const ARTEFACT_SAYS = {
    smokedMirror: 'Learn which row the horrors’ Volume stands on.',
    shelfMark: 'Your hidden pieces that have not moved trade places at random; the horrors forget what they knew of them.',
    watchLamp: 'Show the square of nine on their side that hides the most horrors.',
    followersGlass: 'Show the horror that moved last.',
    stackKey: 'The Shifting Shelves change now.',
  };
  const SIGS = ['emptyCartridge', 'secondMuster', 'brokenSpring', 'peoplesArmy', 'ruthlessPursuit', 'flywheel', 'specialistStep', 'demolish', 'shaft', 'burrow', 'jemmy', 'hymn', 'whistle', 'restraint', 'overhaul', 'drawWire', 'seize', 'drawBanked', 'overdrive', 'authorise', 'declineCommittal', 'forgottenFace', 'invisibleLabyrinth', 'guillotine', 'minersLamp', 'curseTablet', 'bridle'];
  const SIG_HINT = {
    bridle: ['The Mare’s Bridle: choose a lit horror. Their next move must be its move.'],
    minersLamp: ['Choose a soldier of yours to lift the lamp. It is shown.'],
    curseTablet: ['Choose a horror to curse.'],
    emptyCartridge: ['Choose a rank 1 or 2 to take a free step.', 'Choose an adjacent empty square.'],
    secondMuster: ['Choose a soldier beside the arriving reserve.'],
    brokenSpring: ['Choose a nearby engine to receive one steam instead of the bonus move.'],
    specialistStep: ['Choose a specialist who has banked a step.', 'Choose a lit square for a free step.'],
    flywheel: ['Choose an engine with steam.', 'Choose a lit square for a free step.'],
    ruthlessPursuit: ['Choose a mover beside the horror that retreated.', 'Choose a lit square for a free step.'],
    peoplesArmy: ['Choose a friendly mover.', 'Choose a lit empty square for a free step.'],
    demolish: ['Pick and shovel: choose the 3 that digs.', 'Pick and shovel: choose the lit shelving or water to knock down. Your 3 is revealed, and the turn passes.'],
    burrow: ['Burrow: choose the 3.', 'Burrow: choose the shelving, the water, or the stone around the board beside it. Your 3 is revealed, and the turn passes. The second mouth joins the two. Either side may step through.'],
    shaft: ['Choose a piece next to a wall or water.', 'Choose a highlighted square to surface. This ends your turn.'],
    jemmy: ['The Jemmy: choose a piece of yours beside a hidden horror.', 'The Jemmy: choose the lit horror to peek at.'],
    hymn: ['The Hymn: choose the piece that stays.', 'The Hymn: choose the lit piece beside it to sing into it.'],
    whistle: ['The Whistle: choose any square. Every dog steps one square toward it, and the turn passes.'],
    restraint: ['The Restraint: choose a lit horror to strap down until the other side loses another piece.'],
    authorise: ['Authorise committal: choose the lit horror. It is yours for the rest of the fight, for its sanity.'],
    declineCommittal: ['Decline committal: choose the lit horror. It stays theirs, and nothing is paid.'],
    drawWire: ['Draw the Wire: choose the first trap.', 'Choose the second trap. Both traps will be shown.'],
    seize: ['Seize: choose the horror.', 'Seize: choose where it moves, even into its own side.'],
    // The action economy (js/revisions.js): a kept action, and Overdrive.
    drawBanked: ['Choose a soldier holding a kept action.', 'Choose its lit square, or the soldier again for a kept attack.'],
    overdrive: ['Overdrive: choose an engine at full steam. After your next move it moves or attacks again.'],
    // The revised catalog (js/catalog-relics.js).
    forgottenFace: ['The Painted-Over Portrait: choose one of your shown soldiers to hide again.'],
    // The Watch's catalog relics (batch I7).
    invisibleLabyrinth: ['The Watch-House Map: choose the soldier that sets the trap.', 'Choose a lit empty square beside it for the Bell Snare. It costs a salvage; you still make your move.'],
    guillotine: ['The Wrenhaven Guillotine: choose a trap holding the wire.', 'Choose the lit square it steps to. The other trap steps with it, the wire cuts down every horror it ran across, and the turn passes.'],
  };
  // The prompts a flag changes (the action economy's second pass): the action keeps the turn's move.
  const SIG_HINT_FLAGGED = {
    demolish: ['digManeuvers', ['Pick and shovel: choose the 3 that digs.', 'Pick and shovel: choose the lit shelving or water to knock down. Your 3 is revealed; you still make your move.']],
    burrow: ['digManeuvers', ['Burrow: choose the 3.', 'Burrow: choose the shelving, the water, or the stone around the board beside it. Your 3 is revealed; you still make your move. The second mouth joins the two. Either side may step through.']],
    shaft: ['shaftStrike', ['Choose a piece next to a wall or water.', 'Choose a highlighted square to surface. It may then step or attack.']],
    whistle: ['whistleManeuver', ['The Whistle: choose a square to see where every dog would step; choose it again to whistle. You still make your move.']],
  };
  const sigHint = (g, id) => { const f = SIG_HINT_FLAGGED[id]; return f && g.mods.player['xf_' + f[0]] ? f[1] : SIG_HINT[id] || []; };
  /* An earned action said on one line (docs/ACTION_ECONOMY.md section 7): its source, its kind (Step, Move, Strike, Act,
   * Command, Advance), who may take it, and how to pass it up. No dialog: the hint under the board carries it. */
  const grantName = x => `${C.RULE_NAMES[x.src] || 'An earned action'} (${((Engine.GRANT_TYPES || {})[x.type || ((Engine.GRANT_SOURCES || {})[x.src] || {}).type] || { name: 'Act' }).name})`;
  function grantHint(g, ex, keys) {
    const T = (Engine.GRANT_TYPES || {})[ex.type || ((Engine.GRANT_SOURCES || {})[ex.src] || {}).type];
    if (!T) return '';
    const G = (Engine.GRANT_SOURCES || {})[ex.src] || {};
    const one = ex.lock && ex.lock.only ? byId(ex.lock.only) : null;
    const who = one ? `your ${nm('player', one.type)}` : G.what || 'a soldier';
    const can = id => Engine.canAction(g, 'player', id);
    const pass = can('decline') ? ` Decline (${keys.decline || Engine.ACTIONS.decline.key}) passes it up.` : can('standDown') ? ` Stand down (${keys.standDown || Engine.ACTIONS.standDown.key}) passes it up.` : '';
    return `${C.RULE_NAMES[ex.src] || 'An earned action'}: ${T.name}, ${who}: ${T.text}${ex.attackOnly && !/attack only/.test(T.text) ? ', an attack only' : ''}.${pass}`;
  }
  // What a turn action costs, said as the turn stands: under two actions a turn it is one of them; classic, the turn.
  const coordOn = g => !!(g && g.mods && g.mods.player && g.mods.player.coord);
  const turnCost = g => (coordOn(g) ? 'and takes one of your turn’s two actions' : 'and ends the turn');
  const turnWords = (g, t) => !coordOn(g) ? String(t || '') : String(t || '').replace(', and the turn passes.', '; this is one of your turn’s two actions.').replace('This ends your turn.', 'This is one of your turn’s two actions.');
  const sigTargets = id => { const g = game(); return g && Engine.canAction(g, 'player', id) ? coordTargets(id, Engine.ACTIONS[id].targets(Engine.viewFor(g, 'player'), 'player')) : []; };
  const sigHasBy = ts => ts.length > 0 && ts[0] && typeof ts[0] === 'object' && 'by' in ts[0];
  function sigBy(ts) {
    const bys = [...new Set(ts.map(t => t.by))];
    return ui.sigBy && bys.indexOf(ui.sigBy) >= 0 ? ui.sigBy : bys.length === 1 ? bys[0] : null;
  }
  function castRite(target) {
    modal = null;
    if (!target) return render();
    riteRead = target.id;
    const before = snapshot(), ev = Run.useAction(run, 'rite', target);
    if (!ev) return render();
    if (game().phase === 'deploy') { SND.play(riteSound(target.id)); render(); }
    else handleEvent(ev, before, '');
    const board = $('.board');
    if (board && !reduced && settings.anim !== 'off') {
      const seal = document.createElement('span');
      seal.className = 'rite-print rite-impression';
      seal.dataset.rite = target.id;
      seal.style.setProperty('--rite-print', `var(--sk-rite-${(C.RITES[target.id] && C.RITES[target.id].print) || target.id})`);
      if (settings.anim === 'quick') seal.style.setProperty('--rite-time', '200ms');
      seal.setAttribute('aria-hidden', 'true');
      board.append(seal);
      seal.addEventListener('animationend', () => seal.remove(), { once: true });
    }
  }
  function sigUse(id, t) {
    ui.sigMode = null; ui.sigBy = null; ui.sel = null;
    const before = snapshot();
    const ev = Run.useAction(run, id, t);
    if (!ev) return render();
    // The Jemmy's peek goes on your note for that horror, as a guess you know to be right.
    const peek = Engine.firedFor(ev, 'player').find(e => e.rule === 'jemmy' && e.data.kind === 'peek');
    if (peek) { const n = noteOf(peek.ids[1]); n.tag = peek.data.type; }
    const gm = game();
    if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, '');
    if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const tk = ++fightToken; horrorsThink(tk, presLeft()); }
  }
  function sigClick(r, c) {
    const id = ui.sigMode, g = game(), ts = sigTargets(id), p = Engine.pieceAt(g, r, c);
    if (!ts.length) { ui.sigMode = null; return render(); }
    if (typeof ts[0] === 'string') { if (p && ts.indexOf(p.id) >= 0) return sigUse(id, p.id); ui.sigMode = null; return render(); }
    if (!sigHasBy(ts)) {
      const t = ts.find(x => x.r === r && x.c === c);
      // The Whistle as a maneuver (a flag): the first choice of a square shows the steps, the second whistles.
      if (t && id === 'whistle' && g.mods.player.xf_whistleManeuver && !(ui.whistleAt && ui.whistleAt.r === r && ui.whistleAt.c === c)) { ui.whistleAt = { r, c }; SND.play('ui-press'); return render(); }
      ui.whistleAt = null;
      if (t) return sigUse(id, t);
      ui.sigMode = null; return render();
    }
    const by = sigBy(ts);
    const t = by && ts.find(x => x.by === by && ((x.at && p && x.at === p.id) || (x.r === r && x.c === c)));
    if (t) return sigUse(id, t);
    if (p && ts.some(x => x.by === p.id) && (p.owner === 'player' || id === 'seize')) { ui.sigBy = p.id; ui.inspect = p.id; SND.play(p.owner === 'player' ? 'brd-select' : 'ui-press'); return render(); }
    ui.sigMode = null; ui.sigBy = null;
    return render();
  }
  /* What the board lights for the picker: pieces (id: class) and squares ('r,c': class). */
  function sigLight() {
    const id = ui.sigMode, g = game(), ts = sigTargets(id), lit = {}, sq = {};
    if (!id || !ts.length) return null;
    if (typeof ts[0] === 'string') for (const x of ts) lit[x] = Engine.byId(g, x).owner === 'player' ? 'can-gaze' : 'can-attack';
    else if (!sigHasBy(ts)) {
      const pk = g.mods.player.pack || [];
      const at = id === 'whistle' && ui.whistleAt, plan = at ? Engine.whistlePlan(Engine.viewFor(g, 'player'), 'player', at.r, at.c) : null;
      if (plan) { sq[at.r + ',' + at.c] = 'cursor'; for (const st of plan) { lit[st.id] = 'cursor'; sq[st.r + ',' + st.c] = 'can-move'; } }
      else for (const q of g.pieces) if (q.owner === 'player' && q.alive && pk.indexOf(q.type) >= 0) lit[q.id] = 'can-gaze';
    }
    else {
      const by = sigBy(ts);
      if (!by) for (const x of ts) lit[x.by] = 'can-gaze';
      else { lit[by] = 'cursor'; for (const x of ts.filter(y => y.by === by)) { if (x.at) lit[x.at] = id === 'drawWire' ? 'can-gaze' : 'can-attack'; else sq[x.r + ',' + x.c] = 'can-move'; } }
    }
    return { lit, sq };
  }

  /* ---------- Combat rules (docs/COMBAT.md): Probe (O) and the tactical swap (C) ----------
   * Each picks a pair on the board, read from your own view. Probe: one of your soldiers, then a lit hidden horror
   * beside it; or the horror first, probed at once when one soldier stands beside it. The swap: two of your soldiers
   * side by side, either one first. Escape, a right-click or a square outside the pair cancels. */
  // The Parley Flag (an accession) picks its pair as a Probe does: one of your hidden soldiers, then a hidden horror beside it.
  // The Lodger's Rent-Book (an accession) picks two of their pieces side by side, either one first.
  const PAIR_ACTS = ['probe', 'swap', 'parleyFlag', 'rentBook'];
  function pairTargets(id) {
    const g = game();
    if (!g || PAIR_ACTS.indexOf(id) < 0 || !Engine.canAction(g, 'player', id)) return [];
    const A = Engine.ACTIONS[id], v = Engine.viewFor(g, 'player');
    // Two actions a turn: a swap never uses the piece that has already acted (the engine's own check, on your view).
    return A.targets(v, 'player').filter(t => !Engine.coordAllowsAction || Engine.coordAllowsAction(v, 'player', A, t));
  }
  // Every order a pair may be picked in: [first, second, target].
  const pairList = id => pairTargets(id).flatMap(t => t.by ? [[t.by, t.at, t], [t.at, t.by, t]] : [[t.a, t.b, t], [t.b, t.a, t]]);
  const pairSide = id => (byId(id) || {}).owner === 'player' ? 'can-gaze' : 'can-attack';
  function pairOpen(id) {
    const was = ui.pairMode === id;
    ui.sigMode = null; ui.sigBy = null; ui.prodMode = false; ui.prodBy = null; ui.sleightMode = false; ui.sleightFirst = null; ui.tradeMode = false;
    ui.surveyMode = false; ui.dispatchMode = false; ui.fortifyMode = false; ui.fortifyBy = null;
    ui.pairMode = was ? null : id; ui.pairBy = null;
    if (ui.pairMode) {
      const mine = [...new Set(pairList(id).map(x => x[0]))].filter(x => (byId(x) || {}).owner === 'player');
      // The soldier already chosen is the one that acts; a probe with one soldier able to probe starts from it.
      if (ui.sel && mine.indexOf(ui.sel) >= 0) ui.pairBy = ui.sel;
      else if (id === 'probe' && mine.length === 1) ui.pairBy = mine[0];
    }
    ui.sel = null;
    if (ui.pairMode) SND.play('ui-press');
    render();
  }
  function pairClick(r, c) {
    const id = ui.pairMode, p = Engine.pieceAt(game(), r, c), P = pairList(id);
    const close = () => { ui.pairMode = null; ui.pairBy = null; return render(); };
    if (!P.length || !p) return close();
    const hit = ui.pairBy && P.find(x => x[0] === ui.pairBy && x[1] === p.id);
    if (hit) return pairUse(id, hit[2]);
    const from = P.filter(x => x[0] === p.id);
    if (!from.length) return close();
    // A first pick of a horror with one soldier beside it probes at once (a probe is once a fight: never after another pick).
    if (id === 'probe' && !ui.pairBy && p.owner !== 'player' && from.length === 1) return pairUse(id, from[0][2]);
    ui.pairBy = ui.pairBy === p.id ? null : p.id; ui.inspect = p.id;
    SND.play(!ui.pairBy ? 'brd-deselect' : p.owner === 'player' ? 'brd-select' : 'ui-press');
    return render();
  }
  function pairUse(id, t) {
    ui.pairMode = null; ui.pairBy = null;
    return sigUse(id, t);
  }
  // What the board lights for the pick: the first pieces of the pairs, then the chosen one ringed and its partners lit.
  function pairLight() {
    const P = pairList(ui.pairMode), lit = {};
    if (!P.length) return null;
    if (!ui.pairBy) for (const x of P) lit[x[0]] = pairSide(x[0]);
    else { lit[ui.pairBy] = 'cursor'; for (const x of P) if (x[0] === ui.pairBy) lit[x[1]] = pairSide(x[1]); }
    return lit;
  }
  function pairPrompt(id) {
    if (ui.pairMode !== id) return '';
    const by = ui.pairBy && byId(ui.pairBy);
    if (id === 'probe') return !by ? 'Choose the soldier that probes, or a lit horror beside one.' : by.owner === 'player' ? 'Choose a lit hidden horror beside it.' : 'Choose the soldier that probes it.';
    if (id === 'parleyFlag') return !by ? 'Choose the hidden soldier that parleys, or a lit horror beside one.' : by.owner === 'player' ? 'Choose a lit hidden horror beside it.' : 'Choose the soldier that parleys with it.';
    if (id === 'rentBook') return by ? 'Choose the lit piece of theirs beside it: the two swap squares.' : 'Choose one of two pieces of theirs side by side.';
    return by ? 'Choose the soldier beside it to trade squares with.' : 'Choose one of two soldiers side by side.';
  }
  /* Two actions a turn, from your own view (the turn's actions are public): what is left of your turn once its first
   * action is taken ({ not: ids that acted, attack: whether the second may attack }), or null. An armed extra move
   * (Forward!'s second, a follow-up) is its own business and says so itself. */
  function turnLeft(g, v) {
    if (!g || g.phase !== 'battle' || g.turn !== 'player' || !Engine.coordLimit || !(g.mods.player && g.mods.player.coord)) return null;
    v = v || Engine.viewFor(g, 'player');
    const ex = v.extra && v.extra.player;
    return ex && ex.armed ? null : Engine.coordLimit(v, 'player');
  }
  /* The battlefield's marked squares, from your own view (both are public): the Forbidden Manuscript, and the Shifting
   * Shelves' passages, in blood the round before they change. 'r,c' -> { cls, label, title }. */
  function fieldMarks(g) {
    const out = {};
    if (!g || g.phase === 'deploy' || !(g.mods.enemy && (g.mods.enemy.manuscript || g.mods.enemy.shelves))) return out;
    const m = (Engine.viewFor(g, 'player').memo || {}).enemy || {}, M = m.manuscript, S = m.shelves;
    if (S && Array.isArray(S.cells)) {
      const warn = g.phase === 'battle' && g.turnCount >= S.next - 1;
      for (const x of S.cells) if (!x.gone) out[x.r + ',' + x.c] = { cls: 'passage' + (warn ? ' warn' : ''),
        label: `a passage of the Shifting Shelves${warn ? ', changing next round' : ''}`,
        title: warn ? 'The Shifting Shelves: this passage changes as the next round begins.' : `The Shifting Shelves: this passage changes as round ${S.next} begins.` };
    }
    if (M) out[M.r + ',' + M.c] = { cls: 'manu' + (M.by ? ' read' : ''), label: M.by ? 'the Forbidden Manuscript, read' : 'the Forbidden Manuscript',
      title: M.by ? 'The Forbidden Manuscript: read.' : 'The Forbidden Manuscript: the first piece to end a move here reads it.' };
    return out;
  }
  // Pressure's public count beside the turn, once a round has gone by with nothing lost, nothing shown and no ground gained.
  function pressureChip(g) {
    if (!g || g.phase !== 'battle' || !(g.mods.enemy && g.mods.enemy.pressure)) return '';
    const P = ((Engine.viewFor(g, 'player').memo || {}).enemy || {}).pressure;
    if (!P || (!P.quiet && !P.stage)) return '';
    const st = Math.max(0, Math.min(4, P.stage | 0)), q = P.quiet | 0, T = Engine.PRESSURE || { warn: 4, wide: 6, narrow: 9, show: 12 };
    const at = st >= 4 ? 0 : [T.warn, T.wide, T.narrow, T.show][st];
    const next = st >= 4 ? '' : ` At ${at}: ${['a warning', 'every disguise falls, and each side learns a group of four that holds the other’s book', 'every disguise falls, and the groups narrow to two', 'both books are shown'][st]}.`;
    // Deduction help on: how many quiet rounds are left before the next stage.
    const left = st < 4 && deduceMode() !== 'off' ? Math.max(1, at - q) : 0;
    const say = `Pressure: ${q} quiet round${q === 1 ? '' : 's'}.${next}${left ? ` ${left} more quiet round${left === 1 ? '' : 's'} to the next stage.` : ''}`;
    return `<span class="press-chip${st ? ' on' : ''}" role="img" aria-label="${esc(say)}" title="${esc(say)}">Quiet ${q}${[1, 2, 3, 4].map(n => `<span class="pip${n <= st ? ' on' : ''}"></span>`).join('')}</span>`;
  }
  /* ---------- Combat rules: the objectives on the fight screen (js/combat.js, the Breach and the Breaking) ----------
   * Read from your own view only: the back rows' squares, the Breach's public word of who stands there, and the
   * Breaking's public counts and lines. Quiet marks and one small count; no advice. */
  const OBJECTIVE_IDS = ['breach', 'rout'];
  const fightHolds = (g, id) => !!(g && g.mods && ((g.mods.enemy && g.mods.enemy[id]) || (g.mods.player && g.mods.player[id])));
  // 'r,c' -> { edge: 'goal' (their back row, yours to reach) | 'guard' (your back row), threat (a horror stands on your back
  // row), hold (a soldier of yours stands on theirs) }.
  function breachMarks(g) {
    const out = {};
    if (!g || !fightHolds(g, 'breach') || !Engine.breachRow || (g.phase !== 'battle' && g.phase !== 'deploy')) return out;
    const goal = Engine.breachRow(g, 'player'), guard = Engine.breachRow(g, 'enemy');
    const at = (r, c) => (out[r + ',' + c] = out[r + ',' + c] || {});
    for (let c = 0; c < g.cols; c++) {
      if (!Engine.isLake(g, goal, c)) at(goal, c).edge = 'goal';
      if (!Engine.isLake(g, guard, c)) at(guard, c).edge = 'guard';
    }
    const B = g.phase === 'battle' ? ((Engine.viewFor(g, 'player').memo || {}).enemy || {}).breach : null;
    if (B && B.on) {
      for (const id of B.on.enemy || []) { const p = byId(id); if (p && p.alive && p.owner === 'enemy' && p.r === guard) at(p.r, p.c).threat = true; }
      for (const id of B.on.player || []) { const p = byId(id); if (p && p.alive && p.owner === 'player' && p.r === goal) at(p.r, p.c).hold = true; }
    }
    return out;
  }
  // The Breaking's count beside the pressure slot: each side's movers by the public counts, and the line it breaks at;
  // a side one fall from its line in amber.
  function breakChip(g) {
    if (!g || g.phase !== 'battle' || !fightHolds(g, 'rout') || !Engine.routCount) return '';
    const v = Engine.viewFor(g, 'player'), R = ((v.memo || {}).enemy || {}).rout;
    if (!R || !R.t) return '';
    const n = { player: Engine.routCount(v, 'player'), enemy: Engine.routCount(v, 'enemy') }, near = R.near || {};
    const part = (sd, word) => `<span class="brk-side${near[sd] ? ' near' : ''}">${word} ${n[sd]}/${R.t[sd]}</span>`;
    const say = `${C.RULE_NAMES.rout || 'The Breaking'}: you have ${n.player} movers and break at ${R.t.player}${near.player ? ' (one fall away)' : ''}; they have ${n.enemy} and break at ${R.t.enemy}${near.enemy ? ' (one fall away)' : ''}.`;
    return `<span class="brk-chip${near.player || near.enemy ? ' near' : ''}" role="img" aria-label="${esc(say)}" title="${esc(say)}">${spr(C.RULE_ICON.rout || 'r_army', '', '')}${part('player', 'You')}<span class="sep" aria-hidden="true">·</span>${part('enemy', 'Them')}</span>`;
  }
  const breachWords = bm => (bm.edge === 'goal' ? ', their back row' : bm.edge === 'guard' ? ', your back row' : '')
    + (bm.threat ? ', a horror stands on your back row' : '') + (bm.hold ? ', your soldier stands on their back row' : '');

  /* ---------- Deduction help (marks or odds, off by default): the hunt for their book (docs/ENDGAME_AUDIT.md 9) ----------
   * From your own view and your own pencil marks only (Deduce on Engine.viewFor(g, 'player')), drawn as board marks. */
  // The hidden horrors that may still be their book by your marks, narrowed to the smallest pressure group you were
  // given: outlined when three or fewer (or all of a pressure group); none once the book is shown.
  function bookCands(g, pb) {
    if (!g || !pb || g.phase !== 'battle' || ui.lastFight) return null;
    const v = Engine.viewFor(g, 'player');
    if (v.pieces.some(p => p.owner !== 'player' && p.alive && p.revealed && p.type === 'banner')) return null;
    let ids = v.pieces.filter(p => p.owner !== 'player' && p.alive && p.r >= 0 && !p.revealed && pb.pieces[p.id] && pb.pieces[p.id].cands.indexOf('banner') >= 0).map(p => p.id);
    const zs = (Array.isArray(v.zones) ? v.zones : []).filter(z => z.why === 'pressure' && z.type === 'banner' && z.n === 1 && !z.atLeast).sort((a, b) => a.ids.length - b.ids.length);
    const group = zs.length ? zs[0].ids : null;
    if (group) ids = ids.filter(id => group.indexOf(id) >= 0);
    return ids.length && (ids.length <= 3 || (group && ids.length <= group.length)) ? ids : null;
  }
  // Whether a horror is their book as far as you know: shown, or the only one your marks leave.
  function knownBook(g, q) {
    if (!g || !q || q.owner === 'player' || deduceMode() === 'off') return false;
    const v = Engine.viewFor(g, 'player'), vq = v.pieces.find(x => x.id === q.id);
    if (vq && vq.revealed) return vq.type === 'banner';
    const pb = playerBelief();
    const left = v.pieces.filter(p => p.owner !== 'player' && p.alive && p.r >= 0 && !p.revealed && pb.pieces[p.id] && pb.pieces[p.id].cands.indexOf('banner') >= 0);
    return left.length === 1 && left[0].id === q.id;
  }
  // A pursuit route: the shortest way for your soldier to a square beside their book, round the shelving over empty
  // squares; where horrors shut every such way, the way through them, cut at the first horror in it (the guard), so the
  // route ends on it. Your view only: any piece of yours blocks, a hidden horror is only a piece in the way.
  function pursuitPath(g, p, book) {
    if (!g || !p || !book || g.phase !== 'battle') return null;
    const v = Engine.viewFor(g, 'player');
    const ground = (r, c) => Engine.inBounds(v, r, c) && !Engine.isLake(v, r, c) && !(Engine.poolAt && Engine.poolAt(v, r, c));
    const beside = (r, c) => Math.abs(r - book.r) + Math.abs(c - book.c) === 1;
    const key = (r, c) => r * v.cols + c;
    const walk = throughFoes => {
      const from = new Map([[key(p.r, p.c), null]]), queue = [[p.r, p.c]];
      while (queue.length) {
        const [qr, qc] = queue.shift();
        if (!(qr === p.r && qc === p.c) && beside(qr, qc)) {
          const path = [];
          for (let at = [qr, qc]; at && !(at[0] === p.r && at[1] === p.c); at = from.get(key(at[0], at[1]))) path.unshift(at);
          return path;
        }
        for (const [dr, dc] of Engine.DIRS) {
          const nr = qr + dr, nc = qc + dc, k = key(nr, nc);
          if (from.has(k) || !ground(nr, nc) || (nr === book.r && nc === book.c)) continue;
          const q = Engine.pieceAt(v, nr, nc);
          if (q && (q.owner === 'player' || !throughFoes)) continue;
          from.set(k, [qr, qc]);
          queue.push([nr, nc]);
        }
      }
      return null;
    };
    const clear = walk(false);
    if (clear) return { path: clear, guard: null };
    const way = walk(true);
    if (!way) return null;
    const cut = way.findIndex(([r, c]) => !!Engine.pieceAt(v, r, c));
    return cut < 0 ? { path: way, guard: null } : { path: way.slice(0, cut + 1), guard: way[cut] };
  }
  function setPursuit(p, book) {
    const g = game(), found = p && pursuitPath(g, p, book);
    if (!found || !found.path.length) return false;
    const look = routeLook(g, p);
    ui.route = { id: p.id, path: found.path, at: [p.r, p.c], foes: look.foes, attack: !!look.attack, acts: look.acts || [], extra: look.extra, field: look.field, cands: candMap(g), guard: found.guard, len: found.path.length };
    SND.play('ui-press');
    return true;
  }
  // Before the fight (the lineup and Arrange): its battlefield condition and its objective, each a small plaque that
  // explains itself when pointed at.
  function fieldChips(f, g) {
    if (!f || f.kind === 'boss') return '';
    // Only what this fight plays (under the classic rules a dealt condition or objective is not played).
    return [f.condition, f.objective].filter(id => id && C.RULE_NAMES[id] && fightHolds(g, id)).map(id => {
      const obj = OBJECTIVE_IDS.indexOf(id) >= 0;
      return `<span class="obj-chip${obj ? ' obj' : ''}" data-tip="rule:${esc(id)}" tabindex="0" role="note" aria-label="${esc(`${obj ? 'Objective' : 'Battlefield condition'}: ${C.RULE_NAMES[id]}`)}">${spr(C.RULE_ICON[id] || 'i_star', '', '')}<span>${esc(C.RULE_NAMES[id])}</span></span>`;
    }).join('');
  }
  // A combat rule pointed at (an objective or a condition): its plaque, its name and its rule.
  function ruleTip(id) {
    const t = C.RULE_TIPS[id];
    if (!t) return '';
    const at = t.indexOf(': '), rest = at > 0 ? t.slice(at + 2) : t, obj = OBJECTIVE_IDS.indexOf(id) >= 0;
    const body = rest.replace(/^(an objective|a battlefield condition)\.\s*/i, '');
    return tipHead('', spr(C.RULE_ICON[id] || 'i_star', '', '◆'), esc(C.RULE_NAMES[id] || id), obj ? 'An objective' : 'A battlefield condition') + `<p>${esc(body)}</p>`;
  }

  let vaulting = false;
  function playerMove(mv) {
    const g = game();
    const me = byId(mv.pieceId);
    let note = '';
    if (mv.attack && deduceMode() === 'odds' && !(me && me.borrowed && !me.revealed)) {
      const q = byId(mv.attack);
      if (!q.revealed) note = ` (You had ${pct(Deduce.attackOdds(me.type, Deduce.distOf(playerBelief(), q), oddsOpts(me, q)).win)} to win.)`;
    }
    const before = snapshot();
    vaulting = !!(mv.attack && mv.vault);   // the Watch's vault: the clash's contact is its own
    const ev = Run.playerMove(run, mv);
    ui.sel = null; ui.foeMove = null; ui.queued = null;
    if (mv.layTrap) ui.layTrap = false;
    // Kept selection: the soldier that moved stays chosen while it stands and is yours. As the move is told
    // (settleSel), a second move armed for one piece (the Fallen Officer’s Sword’s avenger) picks that piece, one free for the same
    // piece (the Hobnailed Boots) keeps it lit, and one locked to another piece parks it.
    if (mv.pieceId) { const mp = byId(mv.pieceId); ui.keepSel = mp && mp.alive && mp.owner === 'player' ? mp.id : null; }
    // A route is followed only by its own step (R): any other move of its soldier ends it (routeWatch).
    // Forward!'s first move does not end the turn: the turn is still yours.
    if (g.phase === 'battle' && g.turn === 'enemy') ui.busy = true;
    handleEvent(ev, before, note);
    if (g.phase === 'battle' && g.turn === 'enemy' && !ui.woke) {
      const t = ++fightToken, slide = ui.slide;
      if (slide?.painted) {
        // Start the search between paints, while the slide continues and before the rest of the fight redraws.
        afterFightPaint(1).then(() => {
          if (t !== fightToken || run?.fight?.game !== g || g.phase !== 'battle' || g.turn !== 'enemy') return;
          horrorsThink(t, 0, slide);
        });
      } else horrorsThink(t, presLeft());   // Presentation pace: as soon as your event has played
    }
  }

  /* Search on a worker. Keep the sliced job for environments that block workers. */
  const THINK = { slice: 10, show: 400, guard: 1600, workerTimeout: 10000 };
  let enemyWorker = null, pendingThought = null, workerFailed = false;
  function stopEnemyWorker() {
    if (!pendingThought) return;
    clearTimeout(pendingThought.timer);
    enemyWorker.terminate();
    enemyWorker = pendingThought = null;
  }
  function openEnemyWorker() {
    if (workerFailed || typeof Worker === 'undefined') return null;
    if (enemyWorker) return enemyWorker;
    try {
      const embedded = !workerUrl && $('#horror-worker-source');
      if (embedded) workerUrl = URL.createObjectURL(new Blob([JSON.parse(embedded.textContent)], { type: 'text/javascript' }));
      if (!workerUrl) return null;
      const worker = enemyWorker = new Worker(workerUrl);
      // A worker that fails before its first request still leaves the sliced search available.
      worker.onerror = e => {
        e.preventDefault();
        if (enemyWorker !== worker) return;
        worker.terminate();
        enemyWorker = null;
        workerFailed = true;
      };
      return worker;
    } catch {
      workerFailed = true;
      return null;
    }
  }
  function warmEnemyWorker(fight) {
    if (!fight || enemyWorker || workerFailed) return;
    // Let the board paint before the worker loads its rules. It gets a head start while the player sees the board.
    afterFightPaint().then(() => {
      if (page === 'run' && run?.fight === fight && !document.hidden) openEnemyWorker();
    });
  }
  function thinkOnWorker(input, finish, fallback) {
    stopEnemyWorker();
    const worker = openEnemyWorker();
    if (!worker) return false;
    let request;
    const failed = () => {
      if (pendingThought !== request) return;
      stopEnemyWorker();
      workerFailed = true;
      fallback();
    };
    try {
      pendingThought = request = { timer: setTimeout(failed, THINK.workerTimeout) };
      worker.onmessage = e => {
        if (pendingThought !== request) return;
        clearTimeout(request.timer);
        pendingThought = null;
        finish(Run.enemyThought(input, e.data));
      };
      worker.onerror = e => { e.preventDefault(); failed(); };
      worker.onmessageerror = failed;
      worker.postMessage(input);
      return true;
    } catch {
      stopEnemyWorker();
      workerFailed = true;
      return false;
    }
  }
  /* While the horrors think, the fight screen's idle loops hold still (css: body.think-hold): the pieces' bob, the dust
   * over the board, the brackets' breathing, the fog, and the water's second frame, the hidden horrors' blink and the
   * lamplight dust (the intervals at boot). They share the machine with the horrors' search, worker or not. The move
   * and the clash keep playing, and the hourglass is still anyway. Released when the thought is done, and by any
   * redraw once it is no longer theirs to think (a fight left, a turn that came back). */
  let idleHeld = 0;
  function holdIdle(t) {
    idleHeld = t;
    if (!document.body.classList.contains('think-hold')) document.body.classList.add('think-hold');
  }
  function releaseIdle(t) {
    if (!idleHeld || (t != null && t !== idleHeld)) return;
    idleHeld = 0;
    document.body.classList.remove('think-hold');
  }
  function checkIdle() {
    if (!idleHeld) return;
    const g = run && run.fight && run.fight.game;
    if (idleHeld !== fightToken || !g || g.phase !== 'battle' || g.turn !== 'enemy') releaseIdle();
  }
  function horrorsThink(t, pause, slide) {
    const t0 = performance.now();
    let T = null;
    const live = () => {
      const g = run && run.fight && run.fight.game;
      return t === fightToken && g && g.phase === 'battle' && g.turn === 'enemy';
    };
    // The staged turn (owner, 7 Dec 2026): the first think of their turn hands it over (a banner once your last action
    // has played, then a beat before their first action); a later one holds their last action a moment before the next.
    const first = foeTurnBegin(t);
    const lead = (first ? PACE.handoverWait + PACE.handover : PACE.foeHold) * presK();
    const base = () => (slide ? slide.start + slide.duration : t0 + pause);
    if (first) {
      const F = ui.foeTurn;
      const hand = () => {
        if (!live() || ui.foeTurn !== F || !F.pending) return;
        F.pending = false;
        if (presK()) { showBanner('foe', 'The horrors’ turn'); cheer('brd-their-turn'); }
        updateFightStatus();
      };
      if (!F.pending) hand();
      else (slide ? slide.painted : Promise.resolve()).then(() => paceAt(base(), hand, PACE.handoverWait * presK(), true));
    }
    // The horrors thinking is shown, never heard (the owner, 8 Dec 2026: "Remove the tick while the horrors think").
    const hint = setTimeout(() => {
      if (live()) { ui.thinking = true; updateFightStatus(); }
    }, (slide?.duration ?? pause) + lead + THINK.show);
    holdIdle(t);
    function slice() {
      if (!live()) return releaseIdle(t);
      try {
        if (!T) T = Run.enemyThink(run);
        if (!T.done) T.step(THINK.slice);
      } catch (e) { console.error(e); return finish(null); }
      if (T.done) finish(T);
      else setTimeout(slice, 0);
    }
    async function finish(thought) {
      clearTimeout(hint);
      releaseIdle(t);
      paceMark('thought', { ms: performance.now() - t0, worker: !!onWorker, pause });
      if (slide) await slide.painted;
      if (!live()) return;
      // Once the last action has played (its beats too), and the lead. A skip (skipPresentation) plays it at once.
      paceAt(base(), () => foeCue(t, thought), lead);
    }
    const onWorker = !workerFailed && thinkOnWorker(Run.enemyInput(run), finish, () => setTimeout(slice, 0));
    if (!onWorker) setTimeout(slice, 0);
  }
  /* Before each action of theirs, the banner names it and the piece that will act is marked (violet brackets, and the
   * square it attacks), for a moment (cue); then it plays. What it shows is what the action shows a moment later. */
  function foeCue(t, T) {
    const g = run && run.fight && run.fight.game;
    if (t !== fightToken || !g || g.phase !== 'battle' || g.turn !== 'enemy') return;
    if (ui.scene) { ui.scene.then(() => foeCue(t, T)); return; }
    const k = presK(), F = foeStage(g), plan = k && F ? thoughtPlan(g, T) : null;
    if (!plan) return enemyTurn(t, T);
    if (F.pending) { F.pending = false; }
    F.cue = plan;
    if (plan.slot && F.slots) F.slots[plan.slot] = 'now';
    showBanner('foe', plan.words);
    ui.thinking = false;
    renderBattleSelection();
    const go = () => { clearTimeout(timer); if (paceWait === go) paceWait = null; F.cue = null; enemyTurn(t, T); };
    const timer = setTimeout(go, PACE.cue * k);
    paceWait = go;
  }
  function enemyTurn(t, T) {
    const g = run && run.fight && run.fight.game;
    if (t !== fightToken || !g || g.phase !== 'battle' || g.turn !== 'enemy') return;
    if (ui.scene) { ui.scene.then(() => enemyTurn(t, T)); return; }
    ui.thinking = false;
    const before = snapshot();
    const F = foeStage(g);
    if (F) F.cue = null;
    // A thought made for another position (it never should be) is not played: they think again, with the clock's guard.
    const ev = (T && Run.enemyCommit(run, T)) || Run.enemyMove(run, undefined, { guardMs: THINK.guard });
    // Forward!'s first move does not use the turn, so the horrors may still have their move to make.
    const again = g.phase === 'battle' && g.turn === 'enemy';
    // Their last action: the board waits for it to land (endFoeTurn), so you see it before the turn is yours.
    const hold = !again && g.phase === 'battle' && !!F;
    ui.busy = again || hold;
    handleEvent(ev, before, '');
    // Presentation pace: their next action follows once this one has played and held a moment (foeHold).
    if (again && !ui.woke) horrorsThink(t, presLeft());
    else if (hold) endFoeTurn(t, g);
    else if (!again) ui.foeTurn = null;
  }
  // After their last action: once it has played, a beat (settle), then the board is yours, with "Your turn".
  function endFoeTurn(t, g) {
    const F = foeStage(g);
    if (ui.woke || !F) { ui.foeTurn = null; ui.busy = false; updateFightStatus(); return; }   // the master's banner reads first
    if (F.slots) for (const k of ['maneuver', 'tactical']) if (F.slots[k] !== 'done') F.slots[k] = 'skip';
    if (F.slots && F.slots.extra) F.slots.extra = F.slots.extra === 'now' ? 'done' : F.slots.extra;
    const go = () => {
      if (ui.scene) { ui.scene.then(go); return; }
      if (ui.foeTurn !== F || game() !== g) return;
      ui.foeTurn = null;
      if (g.phase !== 'battle') return;
      ui.busy = false;
      if (g.turn === 'player' && !ui.woke && presK()) { showBanner('you', 'Your turn', PACE.banner); cheer('brd-your-turn'); }
      render(false);
    };
    paceAt(performance.now(), go, PACE.settle * presK());
  }

  /* ---------- The turn on the screen (owner, 7 Dec 2026) ----------
   * Whose turn it is and which of its two actions each side has taken, read from what both sides saw (the turn's
   * actions are public: js/combat.js coordActs). Under the classic rules (one move a turn) there are no slots. */
  // The turn's actions so far: { n, first: whether the first was the tactical action, armed: an extra move waits }.
  function coordNow(g, side) {
    if (!g || g.phase !== 'battle' || g.turn !== side || !(g.mods[side] && g.mods[side].coord) || !Engine.coordActs) return null;
    const acts = Engine.coordActs(g, side), ex = g.extra && g.extra[side];
    return { n: acts.length, first: acts.length ? !!acts[0].tactical : null, armed: !!(ex && ex.armed) };
  }
  // Which action the next one is: a first attack or turn action is the tactical action, a first quiet move (or a swap)
  // the maneuver, and the second takes whichever is left. A move an armed extra move gives is neither ('extra').
  const slotNext = (c, tactical) => !c ? null : c.armed ? 'extra' : c.n === 0 ? (tactical ? 'tactical' : 'maneuver') : c.n === 1 ? (c.first ? 'maneuver' : 'tactical') : 'extra';
  const actTactical = id => ((Engine.ACTIONS[id] && Engine.ACTIONS[id].coordAs) || 'tactical') === 'tactical';
  // Which action an event was ('maneuver', 'tactical', 'extra'), or null (a free action, End turn, a pass, the classic rules).
  function slotOf(ev, before) {
    const c = before && before.coord;
    if (!c || !ev || ev.endTurn || ev.pass) return null;
    if (ev.coordAct) return slotNext(Object.assign({}, c, { armed: false }), ev.action ? actTactical(ev.action) : !!ev.attack);
    return ev.from && ev.to && !ev.action ? 'extra' : null;
  }
  // The slots of a turn so far: 'open', 'done' ('now' while theirs plays; 'skip' when the turn passed with it unused).
  function slotsFrom(c) {
    if (!c) return null;
    const both = c.n >= 2;
    return { maneuver: both || (c.n === 1 && !c.first) ? 'done' : 'open', tactical: both || (c.n === 1 && c.first) ? 'done' : 'open', extra: c.armed ? 'open' : null };
  }
  const SLOT_WORDS = { maneuver: 'maneuver', tactical: 'tactical action', extra: 'extra move' };
  const slotWords = (slot, side) => slot ? `${side === 'enemy' ? 'Their' : 'Your'} ${SLOT_WORDS[slot]}` : side === 'enemy' ? 'Their move' : 'Your move';
  // The horrors' staged turn, while it plays and until the board is yours again.
  const foeStage = g => (ui.foeTurn && g && ui.foeTurn.game === g ? ui.foeTurn : null);
  function foeTurnBegin(t) {
    const g = game(), key = `${g.turnCount || 0}:${(g.moves && g.moves.enemy) || 0}`, F = foeStage(g);
    if (F && F.key === key) { F.token = t; return false; }
    const you = ui.youSlots && ui.youSlots.game === g ? ui.youSlots.slots : null;
    ui.youSlots = null;
    ui.foeTurn = { game: g, key, token: t, slots: slotsFrom(coordNow(g, 'enemy')), pending: !!presK(), you, cue: null };
    return true;
  }
  /* What their thought will do, before it is played: the action's name on the banner, the square of the piece that will
   * act, and the square it attacks. Only what the action itself shows as it plays (the piece that moves, and where). */
  function thoughtPlan(g, T) {
    if (!T || !T.done) return null;
    const c = coordNow(g, 'enemy'), on = q => q && q.alive && q.r >= 0;
    if (T.action) {
      const a = T.action, A = Engine.ACTIONS[a.id];
      if (a.id === 'endTurn') return { slot: null, words: 'They end the turn', at: [], aim: null };
      if (!A || A.kind !== 'turn') return null;   // a free action: told as it is made
      const tg = a.target, ids = typeof tg === 'string' ? [tg] : tg && typeof tg === 'object' ? ['by', 'a', 'b', 'id'].map(k => tg[k]).filter(x => typeof x === 'string') : [];
      const at = ids.map(byId).filter(q => on(q) && q.owner === 'enemy').map(q => [q.r, q.c]);
      const slot = slotNext(c, actTactical(a.id));
      return { slot, words: slotWords(slot, 'enemy'), at, aim: null };
    }
    let R = null;
    try { R = T.result || (T.job && T.job.result()); } catch (e) { return null; }
    const m = R && R.move, p = m && byId(m.pieceId);
    if (!m || m.pass || !on(p)) return null;
    const slot = slotNext(c, !!m.attack);
    return { slot, words: slotWords(slot, 'enemy'), at: [[p.r, p.c]], aim: m.attack ? [m.r, m.c] : null };
  }
  /* The banner at the head of the board: brass for you, violet for the horrors. Without a life it stays until the next
   * one (their turn, action by action); with one it goes by itself. Nothing with animation off or during a skip. */
  function showBanner(side, text, life) {
    const housing = $('.housing'), k = presK();
    housing?.querySelector('.turn-banner')?.remove();
    if (!housing || !k) return;
    const el = document.createElement('div');
    el.className = `turn-banner ${side === 'foe' ? 'foe' : 'you'}${life ? ' brief' : ''}`;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = text;
    if (life) {
      el.style.setProperty('--life', `${Math.round(life * k)}ms`);
      setTimeout(() => el.remove(), life * k);
    }
    housing.append(el);
  }
  const clearBanner = () => document.querySelectorAll('.housing .turn-banner').forEach(el => el.remove());

  const poolsOf = g => (g.pools || []).filter(x => x.owner === 'player').length;   // your flood on the board (the Order)
  function snapshot() {
    const g = game();
    // Significance: the game on the screen records the ranks its clashes are fought at (never a copy of it).
    Engine.present(g);
    // turn: whose turn it was, and which of theirs (a turn's later actions add to its report, its trails stay drawn).
    return { revealed: new Set(g.pieces.filter(p => p.revealed).map(p => p.id)), alive: new Set(g.pieces.filter(p => p.alive).map(p => p.id)),
      // Significance: the fallen (to see one rise) and each side's extra move as it stood (to see one given).
      dead: new Set(g.pieces.filter(p => !p.alive).map(p => p.id)), extra: { player: (g.extra && g.extra.player) || null, enemy: (g.extra && g.extra.enemy) || null },
      turn: g.phase === 'battle' ? `${g.turn}:${(g.moves && g.moves[g.turn]) || 0}:${g.turnCount || 0}` : null, round: g.turnCount || 0, pools: poolsOf(g),
      // The turn on the screen: the actions of the side to move so far (public), to tell which one the event was.
      side: g.phase === 'battle' ? g.turn : null, coord: g.phase === 'battle' ? coordNow(g, g.turn) : null,
      // Gratification: the clashes and the falls seen so far (the point the fight's record was kept at).
      hist: (g.history || []).length, blood: bloodSeen(g),
      // Interaction: what each hidden horror could be before the event (your view), for the callouts.
      cands: g.phase === 'battle' && deduceMode() !== 'off' ? candMap(g) : null };
  }

  /* ---------- The one-line report (docs/ROGUELIKE.md 3.9) ----------
   * A move's sentences, each { text, kind, cls, icon, rule }, in order of importance (C.orderReport: a reveal,
   * then a fact, then the rest). The line above the board shows the first, with the rule's icon if it has one,
   * and "+n more"; pointing at the line, tapping it or L opens the move's whole list in the details-card slot
   * beside the board. There is no history: what a firing taught stays on the pieces' cards. The report is saved
   * on run.fight.report, so a reload shows it. */
  const line = (text, kind, cls, extra) => Object.assign({ text, kind: kind || 'other', cls: cls || '' }, extra || {});
  function setReport(items, head, turn) {
    items = (items || []).filter(it => it && it.text);
    // A turn of two actions (or a move and its follow-up) keeps the turn's earlier lines after the newest.
    const chained = !!(turn && ui.report && ui.report.turn === turn && ui.report.items && ui.report.items.length);
    if (chained) items = items.concat(ui.report.items);
    items = C.orderReport(items);
    ui.report = { items, cls: items.length ? items[0].cls : '', head: head || (chained ? 'This turn' : 'This move') };
    if (turn) ui.report.turn = turn;
    if (run && run.fight) run.fight.report = ui.report;
    if (tipFrom && tipFrom.key === 'report' && tipFrom.src !== 'hover') hideTip();
  }
  const say = (text, cls) => setReport([line(text, 'other', cls)]);
  /* A rule firing as a report line, in the rule's colour with its icon (a relic of yours that carries it, or the
   * rule's own). text: a fuller sentence the screen already has, in place of Content.FIRED's. */
  /* The horrors' intention clue (js/ai.js AI.clueDue sets ev.clue on a public schedule, from public facts alone; the words
   * are C.clueLine's): only theirs, only while they play intentions (never the classic rules), picked by a hash of the
   * fight's seed and the turn, so a skip or a reload says the same. Nothing without ev.clue or C.clueLine. */
  function clueText(ev, g) {
    if (!ev || !ev.clue || ev.side !== 'enemy' || typeof C.clueLine !== 'function') return null;
    if (!g || !g.mods || !(g.mods.enemy && g.mods.enemy.intent)) return null;
    try { return C.clueLine(ev.clue, `${(run && run.fight && run.fight.seed) || 0}:${g.turnCount}`) || null; } catch (e) { return null; }
  }
  function firedLine(e, text) {
    if (!e) return text ? line(text, 'other', 'rule') : null;
    return line(text || C.firedText(e, 'player', game()), C.firedKind(e), 'rule', { icon: C.ruleIcon(e.rule, e.side, run && run.relics), rule: e.rule });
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
    if (ev.called) add(ev.climbed ? 'The Climber exposes your Lullaby.'
      : boss === 'sleeper' ? `The Sleeper dreams your ${name(ev.called)} true: the horrors know ${know} now.`
      : boss === 'unpicker' ? `The Unpicker pulls a thread, and your ${name(ev.called)} ${know === 'it' ? 'comes' : 'come'} undone before the horrors.`
      : boss === 'mourner' ? `The Mourner turns her face to you, and knows your ${name(ev.called)} now.`
      : `The Vigil calls its singers, and the hymn finds your ${name(ev.called)}: the horrors know ${know} now.`);
    const lamp = boss === 'mothmother' ? 'The moths go round with their lamp' : boss === 'mare' ? 'The Mare opens its eyes in the dark' : 'The Watchman’s lamp goes round';
    if (ev.lamped && ev.lamped.length) add(`${lamp}, and it finds your ${ev.lamped.map(name).join(' and ')}.`);
    else if (ev.lamped) add(`${lamp}, and finds nothing of yours still hidden.`, 'other');
    if (ev.pursued) add(`The master’s pursuit exposes your ${name(ev.pursued)}.`);
    if (ev.followed && ev.followed !== ev.pursued) add(`The Follower comes on a step behind, and the horrors know your ${name(ev.followed)} now.`);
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

  /* ---------- Presentation pace (owner, 6 Dec 2026; slowed and staged, owner, 7 Dec 2026; docs/COMBAT.md 15) ----------
   * Each event plays for as long as it matters. The figures are ms at full speed; Quick halves them, Off plays nothing:
   *   quiet   a move or an action that shows nothing new      yours 200 (+40 a square, at most 360); theirs 420 (+60, 700)
   *   attack  a clash the ranks on view foretold              650
   *   reveal  a horror shown for the first time               850
   *   upset   a lower rank wins, a trap bites, a draw-back    1000
   *   combo   two or more rules acting in one turn            1050
   *   master  a master's fall                                 1500 (a 1000 ms clash, then the end card)
   * The horrors' turn is staged so each of their actions can be followed (foeStage): the turn is handed over with a
   * banner ("The horrors' turn", handover), then each action is announced by name on the banner ("Their maneuver",
   * "Their tactical action") while the piece that will act is marked (cue), it plays, and it stays a moment (foeHold)
   * before the next. After their last the board waits a beat (settle) and comes back with "Your turn". It reads only
   * the event and what both sides saw (a clash shows both ranks), never a hidden kind, and it never writes to the game.
   * While the board is not yours, a click or a key skips the rest of the turn's presentation (skipPresentation): every
   * event is still told, in the same order. */
  const PACE = { quiet: 200, quietStep: 40, quietMax: 360, foeQuiet: 420, foeStep: 60, foeQuietMax: 700,
    attack: 650, reveal: 850, upset: 1000, combo: 1050, master: 1500, masterScene: 1000,
    handoverWait: 350, handover: 550, cue: 420, foeHold: 450, settle: 300, banner: 1100, bannerYou: 900,
    light: 900, rareLight: 1500, chip: 1300, comboLight: 1200 };
  const presK = () => (ui.paceSkip ? 0 : fightK());
  const paceRank = t => (INFO[t] && INFO[t].mover ? INFO[t].rank : 0);
  // What the rest of the last event's presentation needs (ms from now).
  const presLeft = () => { const P = ui.pres; return P && !P.skipped ? Math.max(0, P.at + P.ms * P.k - performance.now()) : 0; };
  // The rules an event shows acting: its firings you see (not the turn's own commands, not a fight's opening words),
  // and a supported attack that changed the clash.
  const PACE_NOT = ['endTurn', 'decline', 'coord'], PACE_WORDS = ['lapse', 'manuscriptPlaced', 'shelvesPlaced', 'breachLine', 'routLine'];
  function ruleActs(ev) {
    const out = Engine.firedFor(ev, 'player').filter(e => PACE_NOT.indexOf(e.rule) < 0 && !(e.data && (e.data.tooDeep || PACE_WORDS.indexOf(e.data.kind) >= 0)));
    if (ev.attack && ev.to && (ev.attack.by || []).indexOf('support') >= 0) out.push({ rule: 'support', side: ev.side, ids: [], data: { at: ev.to } });
    return out;
  }
  // An upset: the lower rank won (a strike, a supported attack, a martyr), a trap bit, a draw-back or a stitch.
  function upsetOf(ev) {
    const a = ev.attack;
    if (!a) return false;
    const r = a.result, A = paceRank(ev.type), D = paceRank(a.defType);
    if (r === 'withdrew' || r === 'held') return true;
    if (a.defType === 'mine') return r !== 'attacker';
    if (!A || !D) return false;
    return r === 'attacker' ? A < D : r === 'defender' ? D < A : r === 'both' ? A !== D : false;
  }
  function presOf(ev, before) {
    const g = game(), f = run && run.fight, acts = ruleActs(ev);
    // The turn's rule count: a turn of two actions (or a move and its follow-up) adds up.
    const T = ui.paceTurn && ui.paceTurn.turn === before.turn ? ui.paceTurn : { turn: before.turn, all: 0, mine: 0 };
    T.all += acts.length; T.mine += acts.filter(e => e.side === 'player').length;
    ui.paceTurn = T;
    const probed = ui.probed || (ui.probed = []);
    for (const e of acts) if (e.rule === 'probe' && e.side === 'player' && e.ids && e.ids[1] && probed.indexOf(e.ids[1]) < 0) probed.push(e.ids[1]);
    const fell = !!(g.phase === 'over' && g.winner === 'player' && f && f.boss);
    const shown = !!(ev.attack && (ev.side === 'player' ? !ev.attack.defWasRevealed : !ev.wasRevealed))
      || g.pieces.some(p => p.owner === 'enemy' && p.revealed && !before.revealed.has(p.id));
    const d = ev.from && ev.to && !ev.action ? Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]) : 0;
    const foe = ev.side === 'enemy';
    const slide = d ? Math.min(foe ? PACE.foeQuietMax : PACE.quietMax, (foe ? PACE.foeQuiet : PACE.quiet) + (foe ? PACE.foeStep : PACE.quietStep) * (d - 1)) : 0;
    const tier = fell ? 'master' : acts.length && T.all >= 2 ? 'combo' : upsetOf(ev) ? 'upset' : shown ? 'reveal' : ev.attack ? 'attack' : 'quiet';
    // The rare moments: a master's fall, your supported attack over a higher rank, a probe of yours that decided the fight.
    const a = ev.attack, won = !!(a && ev.side === 'player' && (a.result === 'attacker' || a.result === 'capture'));
    const rare = fell ? 'master' : won && (a.by || []).indexOf('support') >= 0 && paceRank(ev.type) < paceRank(a.defType) ? 'support'
      : won && g.phase === 'over' && g.winner === 'player' && probed.indexOf(a.defenderId) >= 0 ? 'probe' : null;
    const pres = { tier, ms: tier === 'quiet' ? slide || PACE.quiet : PACE[tier], slide, k: presK(), acts, mine: T.mine, rare, at: performance.now() };
    pres.grat = gratNote(ev, before, pres);   // Gratification: what the event gives to see and hear, and the fight's record
    pres.sig = sigOf(ev, before, pres);       // Significance: its rank steps, the rules that acted, an extra move, a feat
    if (pres.sig && ev.attack) pres.ms += pres.sig.clash;
    return pres;
  }

  /* Highlights: the squares the event's rules acted on light for a moment (a brass ring, js/skin.js hl-rule), a rare
   * moment more strongly (violet and brass, hl-rare; a master's fall rings the whole board), and two or more of your
   * rules in one turn put a small count on the board. Over the board, never taking a click; skipped with the rest. */
  function clearLights() {
    document.querySelectorAll('.board .hl, .housing .combo-chip, .housing .grat-call').forEach(el => el.remove());
    clearParticles();   // Gratification: the particles go with the rest
    sigClear();         // Significance: the names, the plates, the feat and their timers
  }
  function paceLights(ev, pres) {
    const board = $('.board'), g = game();
    if (!pres.k || pres.skipped || !board || !g) return;
    const spots = new Map();
    const add = (r, c, rare) => {
      if (r == null || c == null || !Engine.inBounds(g, r, c)) return;
      const key = r + ',' + c, was = spots.get(key);
      spots.set(key, { r, c, rare: !!(rare || (was && was.rare)) });
    };
    for (const e of pres.acts) {
      for (const id of e.ids || []) { const q = byId(id); if (q && q.alive && q.r >= 0) add(q.r, q.c); }
      const d = e.data || {};
      if (Array.isArray(d.at)) add(d.at[0], d.at[1]);
      for (const x of d.changed || []) add(x.r, x.c);
    }
    if (pres.rare && ev.to) add(ev.to[0], ev.to[1], true);
    const put = (cls, key, style, life) => {
      board.querySelector(`.hl[data-at="${key}"]`)?.remove();
      const el = document.createElement('span');
      el.className = cls; el.dataset.at = key; el.setAttribute('aria-hidden', 'true');
      if (style) el.style.cssText = style;
      board.append(el);
      setTimeout(() => el.remove(), life * pres.k);
    };
    // Gratification: a combo of three or more of your rules rings its squares more strongly (hl-combo), a little longer.
    const mine3 = pres.mine >= 3 && pres.acts.some(e => e.side === 'player');
    for (const [key, x] of spots) put('hl' + (x.rare ? ' rare' : mine3 ? ' combo' : ''), key, `--r:${x.r};--c:${x.c}`, x.rare ? PACE.rareLight : mine3 ? PACE.comboLight : PACE.light);
    if (pres.rare === 'master') put('hl rare all', 'all', '', PACE.rareLight);
    // The turn's chain of your rules is counted rule by rule with their names (Significance, sigChain).
  }

  /* Skipping. While the board is not yours (the horrors' turn, a clash), a click or a key skips the rest of the turn's
   * presentation: the clash ends, slides land, highlights and big words go, and the horrors' remaining actions play at
   * once. Every event is still told as it would be, with its report line and its callouts; the skip ends when the board
   * is yours again. */
  const presenting = () => {
    if (ui.scene) return true;   // a clash, the last one of a fight among them
    const g = run && run.fight && run.fight.game;
    return !!(g && page === 'run' && !ui.lastFight && g.phase === 'battle' && !inLineup() && !ui.woke && (ui.busy || g.turn !== 'player'));
  };
  let paceWait = null;   // the horrors' next action, waiting for the last one's presentation to end
  // When the presentation on the screen ends (its beats lengthen it as they are told: sigBeats).
  const presEnd = () => { const P = ui.pres; return P && !P.skipped ? P.at + P.ms * P.k : 0; };
  /* fn, once the moment at has come and the presentation on the screen has ended (a scene, then its beats), and lead
   * after that. It looks again when the time comes, since a clash's beats are only told when its scene ends. A skip
   * calls it at once (the one kept as paceWait, unless loose; a loose one finds the skip when it next looks). */
  function paceAt(at, fn, lead, loose) {
    let timer = null, done = false;
    const go = () => { if (done) return; done = true; clearTimeout(timer); if (paceWait === go) paceWait = null; fn(); };
    const look = () => {
      if (done) return;
      if (ui.paceSkip) return go();
      if (ui.scene) { ui.scene.then(() => setTimeout(look, 0)); return; }
      const wait = Math.max(at, presEnd()) + (lead || 0) - performance.now();
      if (wait <= 0) return go();
      clearTimeout(timer);
      timer = setTimeout(look, wait);
    };
    if (!loose) paceWait = go;
    look();
  }
  // Whether a key is a control's own (as onKey finds it); look: only one that opens something to read, never one that acts.
  const LOOK_ACTS = ['rulesin', 'howto', 'menu', 'report-more'];
  const commandKey = (e, look) => {
    const k = e.key && e.key.length === 1 ? e.key.toUpperCase() : e.key, scope = $('#modal') || $('#notepad') || $('#screen');
    const el = k && scope && scope.querySelector(`[data-key="${CSS.escape(k)}"]`);
    return !!(el && !el.disabled && (!look || LOOK_ACTS.indexOf(el.dataset.act) >= 0));
  };
  function skipPresentation() {
    if (FD.FX && FD.FX.busy()) FD.FX.skip();   // the effects (js/fx.js) to their end, in a fight or out of one
    // The end card after a master's fall: shown at once.
    const late = $('.endcard.late');
    if (late) {
      late.classList.remove('late'); ui.endLate = 0;
      const R = ui.reckon;
      if (R && !R.started && !R.done) setTimeout(() => startReckon(R), RECKON.lead * fightK() / 2);
    }
    if (!presenting()) return !!late;
    ui.paceSkip = true;
    if (ui.pres) ui.pres.skipped = true;
    skipScene();
    document.querySelectorAll('.board .piece.slide').forEach(el => el.getAnimations().forEach(a => { try { a.finish(); } catch (e) { /* gone */ } }));
    clearLights();
    document.querySelectorAll('#fx > *').forEach(el => el.remove());
    if (FD.FX) FD.FX.skip();   // the effects to their end: what they leave on the stone stays
    clearBanner();
    if (paceWait) paceWait();
    return true;
  }

  /* A move chosen while the board is not yours: a soldier of yours pressed is chosen for when the turn comes back (the
   * kept selection); an empty square pressed after it is its queued move, marked with a ring. As the board opens again
   * it is played only if that soldier may still make that very move, a quiet one, onto a square still empty. An attack
   * is never queued: a horror pressed during their turn is only looked at, and an attack is decided on the board as it
   * stands. Pressing the ring again, Escape, or any move of yours drops it. */
  function queueClick(g, r, c, p) {
    if (!g || g.phase !== 'battle' || ui.lastFight || ui.woke || anyPick() || inLineup()) return;
    if (p && p.owner === 'player') {
      if (p.alive && INFO[p.type].mover) { ui.keepSel = p.id; ui.queued = null; }
      return;
    }
    const k = ui.keepSel && byId(ui.keepSel);
    if (p || !k || !k.alive || k.owner !== 'player') return;
    ui.queued = ui.queued && ui.queued.r === r && ui.queued.c === c ? null : { id: k.id, r, c, token: fightToken };
  }
  function playQueued(q) {
    const g = game();
    if (!q || ui.queued !== q) return;
    ui.queued = null;
    const p = byId(q.id);
    const mv = g && fightReady(g) && !anyPick() && p && p.alive && p.owner === 'player' && !Engine.pieceAt(g, q.r, q.c)
      ? moveAt(Engine.movesFor(g, p), q.r, q.c, true) : null;
    if (!mv) return renderBattleSelection();
    choose(p.id);
    playerMove(mv);
  }
  // A free action told without handleEvent (a trade, Sleight of hand, Steel, a free action's button): its rules light
  // and count toward the turn's combo too.
  function paceFree(ev, before) {
    const pres = ui.pres = presOf(ev, before);
    render();
    paceLights(ev, pres);
    sigBeats(ev, pres);
    gratTell(ev, pres);
  }

  /* ---------- Gratification (owner, 6 Dec 2026) ----------
   * More to feel in every fight, on top of the presentation pace above, purely presentational, quick and skippable:
   * - particles over the board (one canvas, a canvas pixel to a skin pixel; sprites in js/skin.js pt-*): paper scraps
   *   and ink where a piece falls, brass sparks for your win over a higher rank, dust at the end of a long route, violet
   *   motes on a piece a rule shows, torn pages for the horrors' book taken, more for a master's fall; as many and as
   *   long as the event's tier says (PACE's tiers);
   * - short sounds (js/audio.js) for your upset, the first blood (yours or theirs), a supported attack, a probe's answer,
   *   a tactical swap, a decline, each pressure stage, the Manuscript read, the Shelves shifting, a Breach arrival, the
   *   Breaking near, a combo (rising with its count), a master's fall, a flawless win and the fight's end;
   * - a word beside the square on a catalogue card (C.GRAT_WORDS: Upset, First blood, Supported, Combo n, Held the
   *   line (the Breach won, not its arrival), They break, Master felled, Flawless), one a square, never over the chosen
   *   soldier's plates, never taking a click; none for routine events;
   * - the combo's count plaque a step larger at 3 and again at 4 and more, its squares ringed more strongly;
   * - the end card's accolades (C.accoladeLines): at most four lines of what happened worth remembering.
   * Everything is read from what you saw: the clash (both ranks are shown), the falls (a fallen piece lies face up),
   * Engine.firedFor(ev, 'player') and the fight's public end; the fight's record (ui.grat, kept beside the run's save in
   * UI-only storage so a reload tells the same) keeps only that. Nothing here writes to the game. The particles and the words follow the Animations setting (fewer and shorter at Quick,
   * none at Off or with reduced motion) and go with a skip; the sounds follow the Sound setting. */
  // A tier's [count, life] factors for the particles.
  const GRAT_TIER = { quiet: [.5, .8], attack: [.7, .85], reveal: [.85, .9], upset: [1.1, 1], combo: [1.25, 1.05], master: [1.8, 1.3] };
  const GRAT = { call: 1000, hold: 450 };   // a word's life, the end card's wait after a win's last word (ms, full speed)
  const rankSaid = t => (INFO[t] && INFO[t].mover ? String(INFO[t].rank) : t === 'mine' ? 'trap' : t === 'banner' ? 'book' : '?');
  // Who an upset favoured: a lower rank beat (or took down with it) a higher one, or a trap decided the clash.
  // Draw-backs and stitches are no upset here: nothing falls.
  function upsetSide(ev) {
    const a = ev.attack;
    if (!a || !ev.type) return null;
    const side = ev.side, them = side === 'player' ? 'enemy' : 'player', r = a.result;
    if (a.defType === 'mine') return r === 'defender' || r === 'both' ? them : null;
    const A = paceRank(ev.type), D = paceRank(a.defType);
    if (!A || !D) return null;
    if (r === 'attacker') return A < D ? side : null;
    if (r === 'defender') return D < A ? them : null;
    if (r === 'both') return A < D ? side : D < A ? them : null;
    return null;
  }
  const upsetWords = ev => ({ mine: rankSaid(ev.side === 'player' ? ev.type : ev.attack.defType), theirs: rankSaid(ev.side === 'player' ? ev.attack.defType : ev.type) });
  /* The falls you saw, by side: the game's public counts (a fallen piece lies face up; js/engine.js s.falls), less the
   * book and less the Hymn's vessels (a singing is no fall to mourn, as js/run.js reads it; the run counts the Hymns
   * you saw in run.fight.fired). Whether one of yours fell is read from these, so a reload cannot change it. */
  // The fight a game is of: the one under way, or the one just ended (ui.lastFight keeps its seed and its tally).
  const fightOf = g => (run && run.fight && run.fight.game === g ? run.fight : ui.lastFight && ui.lastFight.game === g ? ui.lastFight : null);
  function bloodSeen(g) {
    const f = fightOf(g), sung = (f && f.fired) || {};
    const n = side => Math.max(0, Object.entries((g && g.falls && g.falls[side]) || {}).reduce((t, [k, v]) => t + (k === 'banner' ? 0 : +v || 0), 0) - (sung['hymn|' + side] || 0));
    return { player: n('player'), enemy: n('enemy') };
  }
  const fellAny = g => bloodSeen(g).player > 0;
  // The point of a fight the record is kept for: the fight (its seed), its clashes and rounds, and the falls seen.
  const gratKey = (g, at) => { const f = fightOf(g), b = (at && at.blood) || bloodSeen(g); return [f && f.seed, at ? at.hist : (g.history || []).length, at ? at.round : g.turnCount || 0, b.player, b.enemy].join(':'); };
  // The record is kept beside the run's save (UI-only storage, never in the run), so a fight opened again at the
  // same point tells the same end card.
  function gratKeep() {
    const g = run && run.fight && run.fight.game, R = ui.grat;
    if (g && R && R.game === g && g.phase === 'battle') store.set('facedown.grat', { key: gratKey(g), first: R.first, upsets: R.upsets, best: R.best });
  }
  /* The fight's record of what you saw (first blood, your upsets, your longest chain), kept with its game. A fight
   * opened part-way (a reload) takes its kept record back when it was kept at this very point (before: the event now
   * told had not happened yet). Else it reads the start again from the game's own record of its clashes, all but the
   * clash being told now (ev: its entry holds the same attack), and says only what that record holds for sure: a fall
   * outside a clash (a tide, a tripwire, a spent ordeal) cannot be put in order with the clashes, so the first blood is
   * then not known (no line); an upset whose striker still stands is left out (the rank it struck with is not kept: a
   * Hymn or a trade may have changed it since); a combo from before is not kept. */
  function gratRec(g, ev, before) {
    if (ui.grat && ui.grat.game === g) return ui.grat;
    const kept = store.get('facedown.grat', null);
    if (kept && kept.key === gratKey(g, before && before.blood ? before : null)) {
      return (ui.grat = { game: g, first: kept.first || null, upsets: Array.isArray(kept.upsets) ? kept.upsets : [], best: +kept.best || 0 });
    }
    const R = ui.grat = { game: g, first: null, upsets: [], best: 0 };
    const inClash = { player: 0, enemy: 0 };
    for (const h of g.history || []) {
      const a = h.attack;
      if (!a || (ev && a === ev.attack)) continue;
      const them = h.side === 'player' ? 'enemy' : 'player', at = byId(h.pieceId);
      const fell = a.result === 'attacker' ? [them] : a.result === 'defender' ? [h.side] : a.result === 'both' ? [h.side, them] : [];
      for (const sd of fell) inClash[sd]++;
      if (!R.first && fell.length) R.first = { by: (fell.length === 1 ? fell[0] === 'enemy' : h.side === 'player') ? 'yours' : 'theirs', round: null };
      const told = { side: h.side, type: at && at.type, attack: a };
      if (fell.indexOf(h.side) >= 0 && at && !at.alive && upsetSide(told) === 'player') R.upsets.push(upsetWords(told));
    }
    const seen = before && before.blood ? before.blood : bloodSeen(g);
    if (seen.player !== inClash.player || seen.enemy !== inClash.enemy) R.first = { by: null, round: null };
    return R;
  }
  // What one event gives (worked out as it is played, before its scene, so the end card's wait can know it).
  function gratNote(ev, before, pres) {
    const g = game();
    if (!g || !ev || !before || !before.alive || inLineup()) return null;
    const R = gratRec(g, ev, before), a = ev.attack, round = before.round || g.turnCount || 0, fired = Engine.firedFor(ev, 'player');
    // The falls: pieces standing before the event and fallen now, where they fell (a clash's on its square). A book
    // taken ends the fight: it is no first blood, and no fall of a soldier. Nor is the piece the Hymn sings into
    // another (sung): it leaves the board, and nobody drew its blood.
    const sung = fired.filter(e => e.rule === 'hymn' && e.ids && e.ids[1]).map(e => e.ids[1]);
    const falls = g.pieces.filter(p => before.alive.has(p.id) && !p.alive).map(p => ({ id: p.id, side: p.owner, book: p.type === 'banner', sung: sung.indexOf(p.id) >= 0,
      at: a && ev.to && (p.id === ev.pieceId || p.id === a.defenderId) ? ev.to : p.r >= 0 ? [p.r, p.c] : null }));
    const blood = falls.filter(x => !x.book && !x.sung);
    let first = null;
    if (!R.first && blood.length) {
      const theirs = blood.some(x => x.side === 'enemy'), mine = blood.some(x => x.side === 'player');
      first = (theirs && mine ? ev.side === 'player' : theirs) ? 'yours' : 'theirs';
      R.first = { by: first, round };
    }
    const upset = upsetSide(ev);
    if (upset === 'player') R.upsets.push(upsetWords(ev));
    const combo = pres.mine >= 2 && pres.acts.some(e => e.side === 'player') ? pres.mine : 0;
    if (combo > R.best) R.best = combo;
    // Shown by a rule: newly face up, not the two a clash shows.
    const inClash = a ? [ev.pieceId, a.defenderId] : [];
    const shown = g.pieces.filter(p => p.alive && p.revealed && p.r >= 0 && !before.revealed.has(p.id) && inClash.indexOf(p.id) < 0).map(p => p.id);
    const won = g.phase === 'over' && g.winner === 'player';
    const G = { falls, first, upset, combo, shown, won, fired,
      supported: a && (a.by || []).indexOf('support') >= 0 ? ev.side : null,
      master: pres.tier === 'master', took: !!(a && a.result === 'capture' && ev.side === 'player'), flawless: won && !fellAny(g) };
    G.calls = gratCalls(ev, G, g, pres);
    return G;
  }
  // The words for an event: { r, c, text, pri, rare }, the rarest one a square.
  function gratCalls(ev, G, g, pres) {
    const W = C.GRAT_WORDS, out = [];
    const fallAt = (G.falls.find(x => x.at) || {}).at;
    const at = ev.to || fallAt || [Math.floor(g.rows / 2), Math.floor(g.cols / 2)];
    const add = (sq, text, pri, rare) => { if (sq && Engine.inBounds(g, sq[0], sq[1])) out.push({ r: sq[0], c: sq[1], text, pri, rare: !!rare }); };
    if (G.master) add(at, W.masterFelled, 9, true);
    for (const e of G.fired) {
      const d = e.data || {};
      if (e.rule === 'rout' && d.kind === 'routWin' && d.side === 'enemy') add(at, W.theyBreak, 8);
      // Held the line: your soldier still stood on their back row as your turn came back, and the Breach is won (its
      // arrival has its call and its report line, and no word: nothing is held yet).
      if (e.rule === 'breach' && d.kind === 'breachWin' && d.side === 'player') {
        const q = (e.ids || []).map(byId).find(p => p && p.alive && p.r >= 0);
        add(q ? [q.r, q.c] : at, W.heldLine, 6);
      }
    }
    if (G.flawless) add(at, W.flawless, 7, true);
    if (G.upset === 'player') add(ev.to, W.upset, 5);
    if (G.supported === 'player') add(ev.to, W.supported, 4);
    // A combo has no word: the chain's count says it (Significance).
    if (G.first === 'yours') add((G.falls.find(x => x.at && !x.book) || {}).at || at, W.firstBlood, 2);
    const best = new Map();
    for (const x of out) { const k = x.r + ',' + x.c, was = best.get(k); if (!was || x.pri > was.pri) best.set(k, x); }
    return [...best.values()];
  }
  // A sound of these, asked only with the Sound setting on (js/audio.js keeps three at once).
  const cheer = (name, opt) => { if (settings.sound && !SND.muted) SND.play(name, opt); };
  /* The sound library (js/sound/, picked in the Sound Lab): each moment plays its own id, one sound a moment; an older
   * name stays where a moment has none. These pick the id from what the event was. */
  // A step on the board: the horrors' own; your rule-made steps (a tunnel, light feet, an engine); a run; a light or
  // heavy foot by rank (a 4 takes the light one, its rank lifting it).
  function moveSound(ev) {
    if (ev.side !== 'player') return ['brd-horror-step'];
    const span = ev.from && ev.to ? Math.abs(ev.from[0] - ev.to[0]) + Math.abs(ev.from[1] - ev.to[1]) : 1, rank = paceRank(ev.type);
    if (ev.tunnel || ev.burrow) return ['exp-dig-tunnel'];
    if ((ev.fired || []).some(e => e.rule === 'layLine' && e.data && e.data.kind === 'trapLaid')) return ['exp-watch-snare'];
    if (ev.type === 'mine' && ((byId(ev.pieceId) || {}).quirks || []).indexOf('dropGrate') >= 0) return ['exp-watch-grate'];
    if (run && run.startId === 'burglars' && span === 2 && (rank === 1 || rank === 3)) return ['exp-burg-feet'];
    if (run && run.startId === 'works' && rank >= 6) return ['exp-works-engine'];
    if (ev.type === 'runner' && span > 1) return ['brd-run', { n: span }];
    return rank >= 5 ? ['brd-step-heavy'] : ['brd-step-light', { rank: Math.max(1, Math.min(4, rank || 1)) }];
  }
  // An action of the turn: the expeditions' own, the rite by its grade, the horrors' voice; the Probe, the swap and a
  // decline are said by Gratification (gratSounds).
  const ACTION_SOUND = { steel: 'exp-army-steel', forward: 'exp-army-forward', demolish: 'exp-dig-pick', shaft: 'exp-dig-shaft', burrow: 'exp-dig-burrow',
    jemmy: 'exp-burg-jemmy', sleight: 'exp-burg-sleight', buyoff: 'exp-burg-buy', hymn: 'exp-order-hymn', raise: 'exp-order-raise', whistle: 'exp-kennel-whistle',
    restraint: 'exp-asy-restraint', authorise: 'exp-asy-commit', declineCommittal: 'exp-asy-release', seize: 'exp-asy-move', overhaul: 'exp-works-overhaul',
    drawWire: 'exp-watch-wire', endTurn: 'brd-end-turn', probe: null, swap: null, decline: null, declineAll: null };
  let riteRead = null, wireSeen = {};   // the rite being read (castRite), for its grade's sound; the Spare Spool's segments drawn
  function actionSound(ev) {
    const a = ev.action;
    if (a in ACTION_SOUND && !ACTION_SOUND[a]) return null;
    if (ev.side !== 'player') return 'hor-voice';
    if (a === 'rite') return riteSound(riteRead);
    if (a === 'drawWire') { const g = game(), m = (g && g.memo && g.memo.player) || {}, n = m.wireSegDrawn || 0, was = wireSeen.g === g ? wireSeen.n : 0; wireSeen = { g, n }; if (n > was) return 'exp-watch-spool'; }
    return ACTION_SOUND[a] || 'select';
  }
  const riteSound = id => { const g = C.RITES[id] && C.RITES[id].grade; return g === 'forbidden' ? 'occ-rite-forbidden' : g === 'developed' ? 'occ-rite-developed' : 'occ-rite'; };
  // A master's waking: its own sound (the Climber and the Moth-Mother have theirs as their fight begins).
  const wakeSound = boss => (boss && boss !== 'climber' && boss !== 'mothmother' ? 'hor-wake-' + boss : 'sting-wake');
  // The fight's opening sting, by its kind: the Climber and the Moth-Mother begin with their own.
  function fightSound() {
    const f = run && run.fight;
    if (!f || run.mode !== 'run') return 'arr-begin';
    if (f.kind === 'boss') return f.boss === 'climber' || f.boss === 'mothmother' ? 'hor-wake-' + f.boss : 'sting-master-fight';
    return f.kind === 'elite' ? 'sting-elite' : 'sting-fight';
  }
  // Entering a room of the map, by its kind.
  const ROOM_SOUND = { fight: 'map-fight', elite: 'map-elite', boss: 'map-master', shop: 'map-shop', camp: 'map-camp', reading: 'map-reading', event: 'map-event',
    recruit: 'map-recruit', quartermaster: 'map-event' };
  // A change of sanity just made (d): a line crossed says it before its size; a price paid by choice, a haunt, a toll
  // and a stare are asked by name (floatSanity's third argument).
  function sanitySound(d) {
    const now = run.sanity, was = now - d, mind = n => Run.mindOf({ mode: 'run', sanity: n, maxSanity: run.maxSanity });
    if (d > 0) return mind(now) === 'lucid' && mind(was) !== 'lucid' ? 'san-lucid' : 'san-gain';
    if (now > 0 && now <= 3 && was > 3) return 'san-last';
    if (mind(now) === 'shaken' && mind(was) !== 'shaken') return 'san-shaken';
    return -d >= 5 ? 'san-loss-big' : 'san-loss';
  }
  // An offer taken (a reward, a find, a recruit, a boon): what it gives, how rare, and a second copy as a double.
  function offerSound(o, uid) {
    if (!o) return 'grow-draft';
    if (o.kind === 'relic' && C.RELICS[o.id]) {
      const R = C.RELICS[o.id];
      if (R.curse) return 'grow-relic-cursed';
      if ((run.relics || []).indexOf(o.id) >= 0) return 'grow-double';
      return R.rarity === 'common' ? 'grow-relic-common' : R.rarity === 'uncommon' ? 'grow-relic-uncommon' : 'grow-relic-rare';
    }
    if (o.kind === 'unit') return o.changed || (o.quirks || []).some(q => C.MUTATIONS && C.MUTATIONS[q]) ? 'occ-changed' : 'grow-recruit';
    if (o.kind === 'promote' || o.promote || (o.kind === 'refit' && o.what === 'rank')) return 'grow-rank';
    if (o.kind === 'refit') return 'exp-works-workshop';
    const q = o.q || o.quirk;
    if (q && C.QUIRKS[q]) {
      const Q = C.QUIRKS[q], u = run.army.find(x => x.uid === (o.uid || uid));
      if (o.mutation || (C.MUTATIONS && C.MUTATIONS[q])) return 'occ-mutation';
      if (Q.curse) return 'grow-relic-cursed';
      if (u && (u.quirks || []).indexOf(q) >= 0) return 'grow-double';
      return (Q.tier || 1) >= 3 ? 'grow-ability-rare' : Q.tier === 2 ? 'grow-ability-major' : 'grow-ability';
    }
    return 'grow-draft';
  }
  // The screens: the Spoils after a won fight, a descent's end, offer cards dealt; a floor gone down (the stair, then the
  // new floor's sting as its name is shown).
  let sndAct = null, sndScreen = null;
  function screenSound(was) {
    if (!run || run.mode !== 'run' || page !== 'run' || tab !== 'game') return;
    // Once a screen: a visit to the Army and back is no new screen.
    const at = run.screen + (ui.lastFight ? ':f' : ''), prev = /^run:/.test(was) ? sndScreen : null;
    sndScreen = at;
    if (ui.lastFight || prev === at) return;
    if (run.screen === 'over') return cheer(run.over && run.over.won ? 'sting-descent-won' : 'sting-descent-lost', { lead: true });
    if (run.screen === 'reward' && prev === 'reward:f') return cheer('grow-spoils');
    if (['reward', 'find', 'stair', 'recruit'].indexOf(run.screen) >= 0 && prev && prev !== 'map' && $('#screen .card.offer:not(.sold)')) setTimeout(() => cheer('ui-card-flip'), 120);
  }
  function floorSound() {
    const was = sndAct;
    sndAct = run && run.mode === 'run' ? { run, act: run.act } : null;
    if (!was || !sndAct || was.run !== run || run.act <= was.act) return;
    cheer('map-stair');
    setTimeout(() => cheer('sting-floor', { lead: true }), Math.max(600, 700 * animK()));
  }
  function readingSound(shelf) {
    const card = run.pending && run.pending.shelves && run.pending.shelves[shelf];
    if (card && card.kind === 'rite') return card.form ? 'occ-rite-form' : 'occ-shelf';
    return (card && { pact: 'occ-pact', lore: 'occ-lore', mutation: 'occ-mutation', changed: 'occ-changed' }[card.kind]) || 'occ-shelf';
  }
  // A boon newly waiting on the map.
  let sndBoons = null;
  function boonSound() {
    const was = sndBoons, n = run && run.mode === 'run' ? Run.boonsOf(run).length : 0;
    sndBoons = { run, n };
    if (was && was.run === run && n > was.n && page === 'run') cheer('occ-boon-wait');
  }
  function gratSounds(ev, G, pres) {
    if (!settings.sound) return;
    const want = [], add = (name, pri, opt) => want.push({ name, pri, opt });
    if (G.master) add('sting-master-falls', 10, { lead: true });
    if (G.upset === 'player') add('clash-upset', 9);   // your upset only: the brass stab is no sound for your own piece's fall
    if (G.first) add(G.first === 'yours' ? 'clash-first-yours' : 'clash-first-theirs', 8);
    // A combo's bell rings with each count of the chain (Significance).
    for (const e of G.fired) {
      const d = e.data || {};
      if (e.rule === 'breach' && d.kind === 'breach') add(d.side === 'player' ? 'cond-breach-yours' : 'cond-breach-theirs', 6);
      else if (e.rule === 'rout' && d.kind === 'routWin') add('cond-breaking', 7);
      else if (e.rule === 'rout' && d.kind === 'routNear') add('cond-breaking-near', 6);
      else if (e.rule === 'pressure' && d.kind === 'pressure' && d.stage >= 1 && d.stage <= 4) add('cond-pressure-' + d.stage, 5);
      else if (d.kind === 'manuscript') add('cond-manuscript', 5);
      else if (d.kind === 'shelvesShift') add('cond-shelves', 5);
      else if (d.kind === 'shelvesWarn') add('cond-shelves-warn', 4);
      else if (e.rule === 'probe' && d.kind === 'probe') add('know-probe', 3, { answer: d.answer });
      else if (d.kind === 'compare' && e.side === 'player') add('know-compare', 3);
      else if (e.rule === 'swap' && d.kind === 'swap') add(e.side === 'player' ? 'brd-swap' : 'hor-voice', 3);
      else if (e.rule === 'decline') add(e.side === 'player' ? 'brd-decline' : 'hor-voice', 2);
    }
    // A supported attack the clash's scene named as a step has had its sound there.
    const told = pres && pres.sig && pres.sig.scene && pres.sig.ranks && pres.sig.ranks.you && pres.sig.ranks.you.steps.some(st => st.by === 'support');
    if (G.supported && !told) add('clash-support', 4);
    // Three at most for one event, the more telling first, a breath apart and after the clash's own sound.
    const seen = new Set(), pick = want.sort((x, y) => y.pri - x.pri).filter(w => !seen.has(w.name) && seen.add(w.name)).slice(0, 3);
    pick.forEach((w, i) => setTimeout(() => cheer(w.name, w.opt), (ev.attack ? 90 : 30) + i * 120));
  }

  /* The particle layer: one canvas in the board's housing (over the board, under the plates, the words and the end
   * card), a canvas pixel to a skin pixel (2 CSS px), so each sprite sits on the pixel grid at its own size. A sprite
   * tumbles through its frames (spin), shrinks or spreads through them over its life (byLife), or keeps one (pick); a
   * tumbling one blinks out at the end rather than fading. Speeds in skin pixels a millisecond. */
  const PT = {
    scrap: { f: 6, n: 4, spin: 90, grav: .00016, drag: .004, sway: .02, life: [520, 760], speed: [.07, .14], up: .05 },
    ink: { f: 4, n: 3, pick: true, grav: .0006, drag: .002, life: [280, 420], speed: [.09, .18], up: .05 },
    brass: { f: 7, n: 4, byLife: true, grav: 0, drag: .005, life: [260, 460], speed: [.11, .2], up: 0 },
    dust: { f: 7, n: 4, byLife: true, grav: -.00002, drag: .006, life: [300, 460], speed: [.012, .035], up: .004, low: true },
    mote: { f: 5, n: 4, spin: 110, grav: -.00005, drag: .003, sway: .015, life: [560, 820], speed: [.01, .03], up: .015 },
    page: { f: 11, n: 4, spin: 120, grav: .00012, drag: .0035, sway: .03, life: [760, 1050], speed: [.08, .16], up: .08 },
  };
  const FXP = { list: [], raf: 0, last: 0, cv: null, ctx: null };
  function partCanvas() {
    const housing = $('.housing');
    if (!housing) return null;
    let cv = housing.querySelector(':scope > canvas.fx-parts');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'fx-parts'; cv.setAttribute('aria-hidden', 'true'); cv.dataset.live = '0';
      housing.append(cv);
    }
    if (FXP.cv !== cv) { if (FXP.raf) cancelAnimationFrame(FXP.raf); Object.assign(FXP, { cv, ctx: null, list: [], raf: 0 }); }
    const w = Math.max(1, Math.round(housing.clientWidth / 2)), h = Math.max(1, Math.round(housing.clientHeight / 2));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; cv.style.width = w * 2 + 'px'; cv.style.height = h * 2 + 'px'; FXP.ctx = null; }
    return cv;
  }
  // n sprites of a kind from the square (r, c): radial, or a fountain (opt.up); opt.life scales their lives, opt.delay
  // and opt.stagger hold them back, opt.spread scatters where they start.
  function burst(kind, r, c, n, opt) {
    opt = opt || {};
    const P = PT[kind], sheet = FD.Skin && FD.Skin.canvasOf && FD.Skin.canvasOf('pt-' + kind);
    const cell = $(`.board .cell[data-r="${r}"][data-c="${c}"]`), cv = P && sheet && cell && n > 0 ? partCanvas() : null;
    if (!cv) return;
    const cr = cv.getBoundingClientRect(), er = cell.getBoundingClientRect();
    const x0 = (er.left + er.width / 2 - cr.left) / 2, y0 = (er.top + er.height * (P.low ? .82 : .5) - cr.top) / 2, jit = er.width / 4 * (opt.spread || .6);
    for (let i = 0; i < n; i++) {
      const ang = opt.up ? -Math.PI / 2 + (Math.random() - .5) * 2.4 : Math.random() * Math.PI * 2;
      const sp = P.speed[0] + Math.random() * (P.speed[1] - P.speed[0]);
      FXP.list.push({ P, sheet, x: x0 + (Math.random() - .5) * jit, y: y0 + (Math.random() - .5) * jit, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - P.up,
        age: -(opt.delay || 0) - Math.random() * (opt.stagger || 0), life: (P.life[0] + Math.random() * (P.life[1] - P.life[0])) * (opt.life || 1),
        ph: Math.random() * 7, v: Math.floor(Math.random() * P.n) });
    }
    cv.dataset.live = String(FXP.list.length);
    cv.classList.add('live');
    if (!FXP.raf) { FXP.last = performance.now(); FXP.raf = requestAnimationFrame(partTick); }
  }
  function partTick(now) {
    const cv = FXP.cv, L = FXP.list;
    FXP.raf = 0;
    if (!cv || !cv.isConnected) { L.length = 0; return; }
    const ctx = FXP.ctx || (FXP.ctx = cv.getContext('2d'));
    ctx.imageSmoothingEnabled = false;
    const dt = Math.min(64, Math.max(0, now - FXP.last));
    FXP.last = now;
    ctx.clearRect(0, 0, cv.width, cv.height);
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i], P = p.P;
      p.age += dt;
      if (p.age < 0) continue;
      if (p.age >= p.life) { L.splice(i, 1); continue; }
      const k = Math.max(0, 1 - P.drag * dt);
      p.vx *= k; p.vy = p.vy * k + P.grav * dt;
      p.x += (p.vx + (P.sway ? Math.cos(p.age * .012 + p.ph) * P.sway : 0)) * dt;
      p.y += p.vy * dt;
      const t = p.age / p.life;
      if (!P.byLife && t > .78 && Math.floor(p.age / 45) % 2) continue;   // blinks out
      const fr = P.pick ? p.v : P.byLife ? Math.min(P.n - 1, Math.floor(t * P.n)) : Math.floor(p.age / P.spin + p.ph) % P.n;
      ctx.drawImage(p.sheet, fr * P.f, 0, P.f, P.f, Math.round(p.x - P.f / 2), Math.round(p.y - P.f / 2), P.f, P.f);
    }
    cv.dataset.live = String(L.length);
    if (L.length) FXP.raf = requestAnimationFrame(partTick);
    else { cv.classList.remove('live', 'over'); ctx.clearRect(0, 0, cv.width, cv.height); }
  }
  function clearParticles() {
    if (FXP.raf) cancelAnimationFrame(FXP.raf);
    FXP.raf = 0; FXP.list.length = 0;
    const cv = FXP.cv;
    if (cv) { (FXP.ctx || cv.getContext('2d')).clearRect(0, 0, cv.width, cv.height); cv.dataset.live = '0'; cv.classList.remove('live', 'over'); }
  }
  function gratParticles(ev, pres, G) {
    const g = game(), T = GRAT_TIER[pres.tier] || GRAT_TIER.attack, few = pres.k < 1;
    const n = base => Math.max(1, Math.round(base * T[0] * (few ? .5 : 1))), life = T[1] * (few ? .75 : 1);
    for (const x of G.falls) if (x.at) { burst('scrap', x.at[0], x.at[1], n(6), { life, up: true }); burst('ink', x.at[0], x.at[1], n(5), { life }); }
    if (G.upset === 'player' && ev.to) burst('brass', ev.to[0], ev.to[1], n(10), { life });
    for (const id of G.shown) {
      const q = byId(id);
      if (!q || q.r < 0) continue;
      burst('mote', q.r, q.c, n(5), { life, up: true, spread: 1 });
      // Shown by a power, not an attack: it develops out of violet (js/fx.js develop).
      const img = FD.FX && shownImg(document.querySelector(`.board .cell[data-r="${q.r}"][data-c="${q.c}"] .piece`));
      if (img) FD.FX.develop({ img, k: pres.k || animK(), seed: q.id.length + q.r * 7 + q.c });
    }
    if (G.took && ev.to) burst('page', ev.to[0], ev.to[1], n(6), { life, up: true });
    if (G.master && g) {
      // A master's fall: torn pages over the whole board in two waves, and brass at its square; they fall over the end
      // card as it comes (never taking a click).
      partCanvas()?.classList.add('over');
      for (let i = 0, m = n(12); i < m; i++) burst('page', Math.floor(Math.random() * g.rows), Math.floor(Math.random() * g.cols), 1, { life, up: true, delay: (i % 2) * 220, stagger: 120, spread: 1.4 });
      if (ev.to) burst('brass', ev.to[0], ev.to[1], n(12), { life });
    }
    // Dust where a long route ends, as the soldier lands.
    const rd = ui.routeDone;
    ui.routeDone = null;
    if (rd) {
      const sl = ui.slide, wait = sl ? Math.max(0, (sl.start != null ? sl.start : performance.now()) + sl.duration * .8 - performance.now()) : 0;
      setTimeout(() => { if (!ui.paceSkip && animK()) burst('dust', rd.r, rd.c, n(8), { life }); }, wait);
    }
  }

  /* The words: a catalogue card beside the square, placed where it covers neither the chosen soldier's plates, another
   * word nor the combo's count (above, below, right, left); where none is free there is no word. One a square: a rarer word replaces
   * the one there. They fade in about a second (CSS) and never take a click. */
  const boxesMeet = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  function gratCallout(x, life) {
    const housing = $('.housing'), g = game();
    if (!housing || !g) return;
    const key = x.r + ',' + x.c, was = housing.querySelector(`.grat-call[data-at="${key}"]`);
    if (was) { if (+was.dataset.pri > x.pri) return; was.remove(); }
    const el = document.createElement('span');
    el.className = 'grat-call';
    el.dataset.at = key; el.dataset.pri = String(x.pri);
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--r', x.r); el.style.setProperty('--c', x.c);
    el.textContent = x.text;
    housing.append(el);
    const blocks = [...housing.querySelectorAll('.ctx-acts, .callout, .grat-call, .combo-chip, .ab-float, .extra-notice, .feat')].filter(b => b !== el).map(b => b.getBoundingClientRect());
    const edge = x.c === 0 ? ' l' : x.c === g.cols - 1 ? ' r' : '';
    const spots = (x.r === 0 ? ['down', 'up'] : ['up', 'down']).concat(x.c < g.cols - 1 ? ['side-r'] : [], x.c > 0 ? ['side-l'] : []);
    const spot = spots.find(s => {
      el.className = `grat-call ${s}${s === 'up' || s === 'down' ? edge : ''}${x.rare ? ' rare' : ''}`;
      const box = el.getBoundingClientRect();
      return !blocks.some(b => boxesMeet(box, b));
    });
    if (!spot) { el.remove(); return; }
    setTimeout(() => el.remove(), life);
  }
  // A word that a redraw has put under the chosen soldier's plates goes at once.
  function gratDodge() {
    const calls = document.querySelectorAll('.housing .grat-call');
    if (!calls.length) return;
    const plates = $('.housing .ctx-acts');
    if (!plates) return;
    const pb = plates.getBoundingClientRect();
    calls.forEach(el => { if (boxesMeet(el.getBoundingClientRect(), pb)) el.remove(); });
  }
  // As the event is told (after its scene): its sounds, and with the presentation on, its particles and words.
  function gratTell(ev, pres) {
    const G = pres && pres.grat;
    if (!G) return;
    gratSounds(ev, G, pres);
    if (!pres.k || pres.skipped || ui.paceSkip || !$('.housing')) { ui.routeDone = null; return; }
    gratParticles(ev, pres, G);
    const life = Math.round(GRAT.call * pres.k), S = pres.sig;
    // Significance: a feat's title card says what an upset's word would, and the clash's own step what "Supported"
    // would; a feat seen before in this fight is a word.
    const said = S && S.ranks && S.ranks.you ? S.ranks.you.steps.some(st => st.by === 'support') : false;
    const calls = G.calls.filter(x => !(S && S.featShown && x.text === C.GRAT_WORDS.upset) && !(said && x.text === C.GRAT_WORDS.supported));
    if (S) for (const f of S.repeats || []) if (f.at && f.side === 'player') calls.push({ r: f.at[0], c: f.at[1], text: f.words, pri: 6, rare: false });
    const words = () => { for (const x of calls) gratCallout(x, life); };
    if (S && S.wordsAt > 0) sigLater(S.wordsAt, words); else words();
  }
  // The end card's accolades, from the fight's record.
  function accoladesOf(g, f) {
    const R = gratRec(g), won = g.winner === 'player';
    return C.accoladeLines ? C.accoladeLines({ won, master: won && !!(f && f.boss), objective: won && (g.reason === 'breach' || g.reason === 'rout') ? g.reason : null,
      flawless: won && !fellAny(g), rounds: g.turnCount || 0, upsets: R.upsets, best: R.best, first: R.first }) : [];
  }

  /* ---------- Significance (owner, 7 Dec 2026) ----------
   * Each event told in the order it happened, cause before consequence, every beat as long as it matters (ordinary
   * moves stay quick; the rarer the moment, the more it is given):
   * 1. In a clash, once both ranks are up: each named step that raised or lowered a rank (Supported attack +1, the
   *    Column Drill-Book +1, the Lesser Hand -2...) ticks its number with its name under it, quicker as they come; then a tag for
   *    what decided it beyond rank (Ironclad, a tie won, the strike); then the result.
   * 2. Each rule that acted: its name rises over the soldier it acted through, a relic of yours behind it lights on the
   *    bar above, and your turn's chain counts it (from 2, at the board's corner: a step larger at 3, amber at 4, violet
   *    at 5 and more, its bell climbing with the count).
   * 3. An extra action given: an amber plate names it (theirs blood-red), never the turn's own banner.
   * 4. A feat (an assassination, a heroic defence, the fallen risen, a win against the odds, two or more at a stroke): a
   *    title card over the board, its sound, a burst at the square and a restrained shake; the first of each kind in a
   *    fight. Later ones are a word beside the square, so nothing is said the same way twice.
   * All of it is read from the event's own record: Engine.firedFor(ev, 'player') (the rules as you see them), the ranks
   * the clash was fought at (ev.attack.ranks, recorded only for the game on the screen: Engine.present) for a piece you
   * see once it has played, the falls and risings on the board, and the extra move armed. A horror still hidden is never
   * named and has no name put over it. Minor names on one soldier share one card; at most four cards an event. Instant
   * plays none of it (the report line says all of it); a click or a key skips it with the rest. Nothing here writes to
   * the game. Times are ms at Normal. */
  const SIG = { step: 300, stepMin: 170, stepFall: 30, steps: 5, verdict: 360, lead: 140, gap: { minor: 170, major: 280, rare: 420 },
    life: { minor: 1000, major: 1300, rare: 1700 }, cards: 4, chainLife: 1600, extra: 1250, featLead: 220, feat: 1500, omen: 1250, tail: 260 };
  // Short names for what decides a clash beyond rank (C.clashBy says each in full in the report).
  const SIG_WORDS = { combatGrowth: 'Rank bonus', support: 'Supported attack', exception: 'The strike', trueName: 'The true name', formation: 'Formation', rally: 'Rallying',
    pack: 'The pack', steady: 'Steady', tiesWin: 'Ties win', captainTies: 'Ties win', warlordTies: 'Ties win', iron: 'Ironclad', slayer: 'Giant-killer',
    grudge: 'Grudge', barbed: 'Barbed', engineFive: 'The Walking Engine', tomeWarded: 'Warded book', wardsHold: 'St. Wren’s Candle Stubs', saltCircle: 'Salt Circle', strongroom: 'The strongroom',
    sense: 'Forgery-sense', assassinKillsCaptain: 'The 1 strikes first', hold: 'Hold the line', barnacled: 'Barnacled', hollow: 'Hollow', martyr: 'The martyr',
    closeQuarters: 'Close quarters', lesserHand: 'The lesser hand', wetPowder: 'Wet powder', firstStitch: 'The First Stitch', pincer: 'The Netmender’s Pincers', brand: 'The Brand' };
  // The clash's own stages that are the clash itself, not a rule acting on it.
  const SIG_PLAIN = ['capture', 'sapper', 'support', 'underdogs', 'backstab', 'combatGrowth'];
  // The rules that bring the fallen back or spend a life: always the rarest card.
  const SIG_RARE = ['raise', 'hymn', 'firstStitch', 'hollowReturn', 'candles', 'skinForSkin', 'turncoats', 'twinGlass', 'copyingPress'];
  const SIG_STRIKE = ['exception', 'assassinKillsCaptain', 'slayer'];
  const sigKey = id => { const R = Engine.RULES[id] || Engine.ACTIONS[id]; return R ? (R.mod || R.id) : id; };
  // Your relics that carry a rule or a rank's step (by its engine mod). A relic's revision (js/revisions.js) acts under
  // its flag's mod (xSpearhead under xf_spearhead), and the flag names its relic.
  function sigRelics(key) {
    const out = [];
    if (!run || !key) return out;
    for (const id of new Set(run.relics || [])) { const r = C.RELICS[id]; if (r && r.mods && r.mods[key] != null) out.push(id); }
    const k = typeof key === 'string' && key.indexOf('xf_') === 0 ? key : sigKey(key);
    const flag = !out.length && typeof k === 'string' && k.indexOf('xf_') === 0 && Engine.XFLAGS ? Engine.XFLAGS[k.slice(3)] : null;
    if (flag && flag.relic && (run.relics || []).indexOf(flag.relic) >= 0) out.push(flag.relic);
    return out;
  }
  function sigName(id, side) {
    if (C.RULE_NAMES[id]) return C.RULE_NAMES[id];
    if (SIG_WORDS[id]) return SIG_WORDS[id];
    if (C.QUIRKS[id]) return C.QUIRKS[id].name;
    const rel = side === 'player' ? sigRelics(id)[0] : null;
    return rel ? C.RELICS[rel].name : null;
  }
  function sigIcon(id, side) {
    const rel = side === 'player' ? sigRelics(sigKey(id))[0] : null;
    if (rel) return C.RELICS[rel].icon;
    if (C.QUIRKS[id]) return quirkIcon(id);
    return C.ruleIcon(id, side, run && run.relics) || null;
  }
  // Whether a piece may be named: yours, or one of theirs that is face up (or lies fallen, face up).
  const sigSeen = q => !!q && (q.owner === 'player' || q.revealed || !q.alive);
  // The ranks a clash was fought at, by your side and theirs, for the pieces you may see; the steps that bent them, the
  // first few one by one and the rest together.
  function sigRanks(ev, g) {
    const R = ev.attack && ev.attack.ranks;
    if (!R) return null;
    const att = byId(ev.pieceId), def = byId(ev.attack.defenderId);
    // A horror's step by a rule only its owner sees is not named: its steps join one unnamed "Rank bonus".
    const open = (by, owner) => owner === 'player' || !by || !(Engine.RULES[by] && Engine.RULES[by].seen === 'owner');
    const side = (x, q, owner) => {
      if (!x || !q || !sigSeen(q)) return null;
      let steps = x.steps.filter(st => st.n && open(st.by, owner));
      const hid = x.steps.filter(st => st.n && !open(st.by, owner)).reduce((t, st) => t + st.n, 0);
      if (hid) steps.push({ by: 'combatGrowth', n: hid });
      if (steps.length > SIG.steps) {
        const rest = steps.slice(SIG.steps - 1);
        steps = steps.slice(0, SIG.steps - 1).concat([{ by: null, n: rest.reduce((t, st) => t + st.n, 0), more: rest.length }]);
      }
      return { base: x.base, rank: x.rank, owner, steps: steps.map(st => ({ n: st.n, by: st.by, more: st.more || 0,
        name: st.by ? sigName(st.by, owner) || 'Rank bonus' : 'and others', icon: st.by ? sigIcon(st.by, owner) : null,
        relics: !st.by ? [] : owner === 'player' ? sigRelics(st.by) : sigTheirs(st.by) })) };
    };
    const a = side(R.a, att, ev.side), d = side(R.d, def, ev.side === 'player' ? 'enemy' : 'player');
    if (!(a && a.steps.length) && !(d && d.steps.length)) return null;
    return ev.side === 'player' ? { you: a, foe: d, first: 'you' } : { you: d, foe: a, first: 'foe' };
  }
  // A rule of yours acting on their side of a clash (the Martyr's Finger, the Blank Accession Book lower a horror's rank;
  // the Wrenhaven Spirit Level ties a fight no one won): your relic lights, unless the horrors hold that rule themselves.
  function sigTheirs(by) {
    const g = game(), key = sigKey(by), m = g && g.mods && g.mods.enemy;
    return m && m[key] ? [] : sigRelics(key);
  }
  // What decided a clash beyond rank, as tags: the rule's short name, and whose it was.
  function sigVerdict(ev) {
    const a = ev.attack;
    if (!a || a.result === 'withdrew') return [];
    const BY_OWNER = { att: ev.side, def: ev.side === 'player' ? 'enemy' : 'player' };
    const won = a.result === 'attacker' || a.result === 'capture' ? ev.side : a.result === 'defender' ? BY_OWNER.def : null;
    const out = [];
    for (const id of a.by || []) {
      if (SIG_PLAIN.indexOf(id) >= 0 || out.some(x => x.id === id)) continue;
      const owner = SIG_STRIKE.indexOf(id) >= 0 || id === 'lesserHand' ? BY_OWNER.att : ['iron', 'tomeWarded', 'wardsHold', 'barbed', 'engineFive', 'saltCircle', 'strongroom', 'wetPowder', 'brand'].indexOf(id) >= 0 ? BY_OWNER.def : won;
      const name = sigName(id, owner);
      if (name) out.push({ id, name, owner: owner || null, relics: owner === 'player' ? sigRelics(id) : sigTheirs(id) });
    }
    return out.slice(0, 2);
  }
  // A rule's weight: rare (a raising, a doubler, a legendary relic), major (it shows a horror, someone falls by it, it
  // gives an extra move), minor (the rest).
  function sigWeight(e, before, relics) {
    if (SIG_RARE.indexOf(e.rule) >= 0) return 'rare';
    if ((relics || []).some(id => C.RELICS[id].rarity === 'legendary')) return 'rare';
    const d = e.data || {};
    if (C.firedKind(e) === 'reveal' || d.kind === 'followUp') return 'major';
    if ((e.ids || []).some(id => before.alive && before.alive.has(id) && !(byId(id) || {}).alive)) return 'major';
    return 'minor';
  }
  // Where a rule's name rises: over the first soldier it names that may be named, else the square it names.
  function sigAnchor(e) {
    for (const id of e.ids || []) {
      const q = byId(id);
      if (!q || q.r == null || q.r < 0) continue;
      if (!sigSeen(q)) continue;
      return [q.r, q.c];
    }
    const at = e.data && e.data.at;
    return Array.isArray(at) && at.length === 2 ? at : null;
  }
  // The rules that acted, each a beat: its name, where, how heavy, the relics behind it, and whether your chain counts it.
  function sigActs(ev, before, pres, ranks) {
    const stepped = new Set();
    if (ranks) for (const x of [ranks.you, ranks.foe]) if (x) for (const st of x.steps) if (st.by) stepped.add(st.by);
    // A rule the clash already named (a rank's step) gets no card, and counts first: it acted first.
    const out = pres.acts.map(e => {
      const inClash = stepped.has(e.rule), relics = inClash ? [] : sigEntryRelics(e);
      // A shared rule (the catalogue's, the reserve's) is named by the relic that acted through it.
      const own = SIG_SHARED.indexOf(e.rule) >= 0 && relics.length ? C.RELICS[relics[0]] : null;
      return { rule: e.rule, side: e.side, at: inClash ? null : sigAnchor(e), name: own ? own.name : sigName(e.rule, e.side), icon: own ? own.icon : sigIcon(e.rule, e.side), inClash,
        weight: sigWeight(e, before, relics), relics, chain: e.side === 'player' };
    });
    // A trap of yours that walks walks by a relic (the Quarrymen’s Dynamite’s chalk): it lights, with no card (a walk is a move).
    const walked = ev.side === 'player' && !ev.attack && !ev.action && ev.type === 'mine' && !pres.acts.length ? sigRelics('wardsMove') : [];
    if (walked.length) out.push({ rule: 'wardsMove', side: 'player', at: null, name: null, icon: null, inClash: false, weight: 'minor', relics: walked, chain: false });
    return out.filter(x => x.inClash).concat(out.filter(x => !x.inClash));
  }
  // Rules that many relics act through, each entry naming its relic's engine mod (data.kind), or the grant it drew
  // (data.src: a kept action drawn with J).
  const SIG_SHARED = ['catalogBattle', 'reservePayoff', 'drawBanked'];
  // Your relics behind an entry: by its rule's engine mod; else (a shared rule) by the mod its entry names, or the
  // grant a kept action came from; else the relic whose icon is the rule's own (a relic with no engine mod: the Clerk's
  // Carbon, the Duelist's Purse...). With them, the relics that give the action more uses (sigRoomRelics).
  function sigEntryRelics(e) {
    if (e.side !== 'player' || !run) return [];
    let out = sigRelics(sigKey(e.rule));
    const d = e.data || {};
    if (!out.length && typeof d.kind === 'string') out = sigRelics(d.kind);
    if (!out.length && typeof d.src === 'string') out = sigRelics(sigKey(d.src));
    const icon = C.RULE_ICON[e.rule];
    if (!out.length && icon) out = [...new Set(run.relics || [])].filter(id => C.RELICS[id] && C.RELICS[id].icon === icon);
    const room = sigRoomRelics(e.rule);
    return room.length ? [...new Set(out.concat(room))] : out;
  }
  /* A relic that gives an action more uses acts whenever the action is used: found by the action's own count (its uses,
   * with the relic's mods taken away, are fewer: Leather Restraints, Lucid Interval, the Library Beneath, the
   * Wandering Bastion), or listed where the uses are counted elsewhere (the Engineers' Union's Fortify, the Officers'
   * Commission's Forward!, the wire's redraws and segments). */
  const SIG_ROOM = { fortify: ['engineersUnion'], forward: ['officersCommission'], drawWire: ['spoolBlackWire', 'watchmansReel', 'wireSegments'] };
  function sigRoomRelics(rule) {
    const A = Engine.ACTIONS[rule], g = game(), m = g && g.mods && g.mods.player;
    if (!A || !m || !run) return [];
    const listed = SIG_ROOM[rule] || [];
    let full = null;
    try { full = A.uses ? A.uses(m, g, 'player') : null; } catch (err) { full = null; }
    return [...new Set(run.relics || [])].filter(id => {
      const R = C.RELICS[id], keys = R && R.mods ? Object.keys(R.mods) : [];
      if (keys.some(k => listed.indexOf(k) >= 0)) return true;
      if (typeof full !== 'number' || !keys.some(k => m[k])) return false;
      const less = Object.assign({}, m);
      for (const k of keys) less[k] = 0;
      try { return A.uses(less, g, 'player') < full; } catch (err) { return false; }
    });
  }
  // An extra move armed by this event: whose, and its name when you may know it (yours, or one a rule you saw gave).
  function sigExtra(ev, before, g) {
    const side = g.turn;
    const ex = g.extra && g.extra[side], was = before.extra && before.extra[side];
    if (g.phase !== 'battle' || !ex || !ex.armed || ex === was) return null;
    const src = ex.src && typeof ex.src === 'string' ? ex.src : null;
    const said = src && (side === 'player' || Engine.firedFor(ev, 'player').some(e => e.rule === src));
    return { side, name: said ? sigName(src, side) : null, src };
  }
  // A rank's step in the clash: quicker as they come, and a step of more than one held a little longer.
  const sigStep = (i, st) => Math.max(SIG.stepMin, SIG.step - SIG.stepFall * i) + (Math.abs(st.n) > 1 ? 60 : 0);
  const SIG_COUNT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
  // The feats an event holds, rarest first.
  function sigFeats(ev, before, g) {
    const out = [], a = ev.attack, by = (a && a.by) || [];
    const A = paceRank(ev.type), D = a ? paceRank(a.defType) : 0;
    if (a && a.result === 'attacker' && by.some(x => SIG_STRIKE.indexOf(x) >= 0)) out.push({ kind: 'assassin', side: ev.side, at: ev.to, words: 'Assassination' });
    else if (a && ev.side === 'enemy' && a.result === 'defender' && A && D && D < A) out.push({ kind: 'heroic', side: 'player', at: ev.to, words: 'A Heroic Defence' });
    else if (a && ev.side === 'player' && a.result === 'attacker' && A && D && D - A >= 2) out.push({ kind: 'odds', side: 'player', at: ev.to, words: 'Against the Odds' });
    const fell = g.pieces.filter(p => before.alive.has(p.id) && !p.alive && p.owner === 'enemy' && p.type !== 'banner');
    if (ev.side === 'player' && fell.length >= 2) {
      const q = fell.find(p => p.r >= 0);
      out.push({ kind: 'stroke', side: 'player', at: ev.to || (q ? [q.r, q.c] : null), words: `${SIG_COUNT[fell.length] || fell.length} at a Stroke` });
    }
    // The fallen risen: a piece that lay fallen before the event and stands now. Theirs comes back face down: the square
    // is public, its kind is not said.
    const risen = before.dead ? g.pieces.filter(p => before.dead.has(p.id) && p.alive && p.r >= 0) : [];
    for (const side of ['player', 'enemy']) {
      const mine = risen.filter(p => p.owner === side);
      if (!mine.length) continue;
      const T = ui.sigRisen && ui.sigRisen.turn === before.turn ? ui.sigRisen : (ui.sigRisen = { turn: before.turn, n: { player: 0, enemy: 0 } });
      T.n[side] += mine.length;
      out.push({ kind: 'risen', side, at: [mine[0].r, mine[0].c], words: T.n[side] > 1 ? 'Risen Again' : 'Risen', n: T.n[side] > 1 ? T.n[side] : 0 });
    }
    return out;
  }
  // The significance of an event, worked out as it is played (before its scene: the clash takes its rank steps).
  function sigOf(ev, before, pres) {
    const g = game();
    if (!g || !ev || !before || inLineup()) return null;
    const ranks = ev.attack && !ev.action ? sigRanks(ev, g) : null;
    const verdict = ev.attack && !ev.action ? sigVerdict(ev) : [];
    let clash = 0, i = 0;
    if (ranks) for (const x of [ranks.you, ranks.foe]) if (x) for (const st of x.steps) clash += sigStep(i++, st);
    clash += verdict.length * SIG.verdict;
    const acts = sigActs(ev, before, pres, ranks);
    // The chain: your rules this turn before this event, and after it. Each step of your rank in the clash is a link
    // (a relic's or a doctrine's as much as a rule's), counted in the order the clash names them, as it names them.
    const chainFrom = Math.max(0, pres.mine - acts.filter(x => x.chain).length);
    const links = [];
    if (ranks && ranks.you) for (const st of ranks.you.steps) {
      const named = st.by && acts.find(x => x.rule === st.by && x.side === 'player');
      if (named) { links.push(named); continue; }
      for (let i = 0; i < (st.by ? 1 : st.more || 1); i++) links.push({ rule: st.by, side: 'player', at: null, inClash: true, chain: true, relics: [], weight: 'minor', name: st.name });
    }
    const added = links.filter(x => acts.indexOf(x) < 0).length;
    if (added && ui.paceTurn && ui.paceTurn.turn === before.turn) ui.paceTurn.mine += added;
    const S = { ranks, verdict, clash, acts: links.concat(acts.filter(x => links.indexOf(x) < 0)), extra: sigExtra(ev, before, g), feats: sigFeats(ev, before, g), omens: sigOmens(ev), chainFrom };
    S.turn = before.turn;
    // The fight's record (the end card's "Longest chain") counts the links as the chain does.
    const total = chainFrom + S.acts.filter(x => x.chain).length, R = ui.grat;
    if (R && R.game === g && total >= 2 && total > R.best) R.best = total;
    return S;
  }

  /* The beats on the screen. Each timer is kept, so a skip or the fight's end takes them all. */
  const sigTimers = new Set();
  function sigLater(ms, fn) {
    const t = setTimeout(() => { sigTimers.delete(t); fn(); }, ms);
    sigTimers.add(t);
  }
  function sigClear() {
    for (const t of sigTimers) clearTimeout(t);
    sigTimers.clear();
    document.querySelectorAll('.housing .ab-float, .housing .feat, .housing .extra-notice, .hud .relic-btn.glint').forEach(el => el.classList.contains('relic-btn') ? el.classList.remove('glint') : el.remove());
  }
  // Effects (js/fx.js): a relic's light runs from its button down to the soldier it acted for.
  const cellAt = at => at && document.querySelector(`.board .cell[data-r="${at[0]}"][data-c="${at[1]}"]`);
  // A piece's figure as it shows now: a figure of two frames has one of them hidden at any moment.
  const shownImg = el => el ? [...el.querySelectorAll('img.spr:not(.veil)')].find(e => e.offsetWidth > 0) || null : null;
  function fxRelics(ids, at, k) {
    if (!FD.FX || !k || !ids || !ids.length) return;
    const cell = cellAt(at), img = shownImg(cell && cell.querySelector('.piece'));
    for (const id of ids) { const b = document.querySelector(`.hud .relic-btn[data-id="${CSS.escape(id)}"]`); if (b) FD.FX.beam({ from: b, img, k }); }
  }
  // A relic of yours lights on the bar above as its rule acts.
  function sigGlint(ids, k) {
    for (const id of ids || []) {
      const el = document.querySelector(`.hud .relic-btn[data-id="${CSS.escape(id)}"]`);
      if (!el) continue;
      el.classList.remove('glint'); void el.offsetWidth; el.classList.add('glint');
      el.style.setProperty('--glint', `${Math.round(900 * k)}ms`);
      sigLater(900 * k, () => el.classList.remove('glint'));
    }
  }
  // A name over a soldier: a card that rises a step and goes. Names that act together on one soldier share a card.
  function sigFloat(x, k) {
    const housing = $('.housing'), g = game();
    if (!housing || !g || !x.at || !Engine.inBounds(g, x.at[0], x.at[1])) return;
    const key = x.at[0] + ',' + x.at[1];
    const stack = housing.querySelectorAll(`.ab-float[data-at="${key}"]`).length;
    const el = document.createElement('span');
    el.className = `ab-float ${x.side === 'enemy' ? 'foe' : 'you'} ${x.weight}${x.at[0] === 0 ? ' low' : ''}`;
    el.dataset.at = key;
    el.setAttribute('aria-hidden', 'true');
    el.style.setProperty('--r', x.at[0]); el.style.setProperty('--c', x.at[1]); el.style.setProperty('--n', stack);
    const life = Math.round(SIG.life[x.weight] * k);
    el.style.setProperty('--life', life + 'ms');
    el.innerHTML = (x.icon ? spr(x.icon, '', '') : '') + `<span class="nm">${esc(x.names.slice(0, 2).join(' · '))}${x.names.length > 2 ? ` <i>+${x.names.length - 2}</i>` : ''}</span>`;
    housing.append(el);
    sigLater(life, () => el.remove());
    if (x.weight === 'rare' && x.at) burst(x.side === 'enemy' ? 'mote' : 'brass', x.at[0], x.at[1], Math.round(5 * Math.min(1, k)), { life: 1, up: true });
  }
  // The chain's count at the board's corner: it appears at 2 and steps up with each rule, its bell climbing.
  function sigChain(n, turn, k) {
    const housing = $('.housing');
    if (!housing) return;
    let el = housing.querySelector('.combo-chip');
    if (el && el.dataset.turn !== String(turn)) { el.remove(); el = null; }
    if (!el) {
      el = document.createElement('span');
      el.setAttribute('aria-hidden', 'true');
      el.dataset.turn = String(turn);
      el.innerHTML = '<span class="cc-l">Chain</span><span class="cc-n"></span>';
      housing.append(el);
    }
    el.className = 'combo-chip' + (n >= 5 ? ' c5' : n >= 4 ? ' c4' : n >= 3 ? ' c3' : '');
    el.dataset.n = String(n);
    const num = el.querySelector('.cc-n');
    num.textContent = String(n);
    num.animate([{ translate: '0 -6px' }, { translate: '0 -2px', offset: .5 }, { translate: '0 0' }], { duration: 160 * k, easing: 'steps(3)' });
    clearTimeout(el.__gone);
    el.__gone = setTimeout(() => el.remove(), SIG.chainLife * k);
    if (n >= 5) { const r = el.getBoundingClientRect(); fxPixels(r.left + r.width / 2, r.top + r.height / 2, ['#ffd27a', '#e0a0e8', '#f0d98c'], 4 + Math.min(6, n - 5), 22); }
  }
  // An extra action given: an amber plate at the head of the board (blood-red for theirs), the slot's plus beside it.
  function sigExtraShow(x, k) {
    const housing = $('.housing');
    if (!housing) return;
    housing.querySelector('.turn-banner')?.remove();
    housing.querySelector('.extra-notice')?.remove();
    const el = document.createElement('div');
    el.className = `extra-notice ${x.side === 'enemy' ? 'foe' : 'you'}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<i class="ic x"></i><b>${x.side === 'enemy' ? 'Their extra move' : 'Extra move'}</b>${x.name ? `<small>${esc(x.name)}</small>` : ''}`;
    el.style.setProperty('--life', Math.round(SIG.extra * k) + 'ms');
    housing.append(el);
    sigLater(SIG.extra * k, () => el.remove());
  }
  // A feat: the title card over the board, its sound, a burst at its square and a restrained shake.
  const FEAT_SOUND = { assassin: 'clash-assassin', heroic: 'clash-heroic', odds: 'clash-odds', stroke: 'clash-stroke', risen: 'clash-risen' };
  // An extra action given: yours (Exploitation's step its own), or theirs.
  const extraSound = x => (x.side !== 'player' ? 'hor-extra' : x.src === 'exploit' ? 'brd-exploit' : 'brd-extra');
  // A rule's name over a soldier: the horrors' voice, an expedition's own rule, or a rule's tap by its weight.
  const CARD_SOUND = { mob: 'exp-kennel-mob', kennel: 'exp-kennel-out', steam: 'exp-works-steam', bellSnare: 'exp-watch-ring' };
  const cardSound = card => (card.side === 'enemy' ? 'hor-voice' : CARD_SOUND[card.first && card.first.rule]
    || (card.weight === 'rare' ? 'brd-rule-rare' : card.weight === 'major' ? 'brd-rule-major' : 'brd-rule'));
  const FEAT_BURST = { assassin: ['ink', 'brass'], heroic: ['brass', 'dust'], odds: ['brass', 'brass'], stroke: ['scrap', 'ink'], risen: ['mote', 'mote'] };
  function sigFeatShow(f, k) {
    const housing = $('.housing'), g = game();
    if (!housing || !g) return;
    housing.querySelector('.feat')?.remove();
    const el = document.createElement('div');
    el.className = `feat ${f.side === 'enemy' ? 'foe' : 'you'} f-${f.kind}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<span class="ft">${esc(f.words)}</span>${f.n ? `<span class="fn">x${f.n}</span>` : ''}<span class="orn"></span>`;
    el.style.setProperty('--life', Math.round(SIG.feat * k) + 'ms');
    if (f.at) { el.style.setProperty('--r', f.at[0]); if (f.at[0] < 1) el.classList.add('low'); }
    housing.append(el);
    sigCardDodge(housing, el);
    sigLater(SIG.feat * k, () => el.remove());
    const [b1, b2] = FEAT_BURST[f.kind] || ['brass', 'brass'];
    // Fewer at Fast, as every effect (no more at Cinematic: only longer).
    const m = Math.min(1, k);
    if (f.at && Engine.inBounds(g, f.at[0], f.at[1])) { burst(b1, f.at[0], f.at[1], Math.round(8 * m), { life: 1.1, up: true }); burst(b2, f.at[0], f.at[1], Math.round(6 * m), { life: 1 }); }
    fxShake(housing, f.kind === 'odds' || f.kind === 'risen' ? 2 : 3);
  }
  /* An omen: the big words the fight always had (an ambush sprung, the tide turned, a master's hidden horrors shifted),
   * told in the sequence after the names and the feat, on a plainer card than a feat's: an ambush over its square with
   * what it paid, the others over the middle of the board. A master's waking says its shift on its own banner. */
  function sigOmens(ev) {
    const out = [];
    if (ev.ambush) {
      const paid = run && run.mode === 'run' ? `+${ev.ambush.silver} silver${ev.ambush.sanity ? `, +${ev.ambush.sanity} sanity` : ''}` : '';
      // The relics that add to what it pays light with it.
      const relics = run ? [...new Set(run.relics || [])].filter(id => C.RELICS[id] && C.RELICS[id].run && (C.RELICS[id].run.ambushSilver || C.RELICS[id].run.ambushSanity)) : [];
      out.push({ kind: 'ambush', words: 'Ambush!', sub: paid, side: 'player', at: ev.to || null, sound: 'clash-ambush', relics });
    }
    if (ev.tide) out.push({ kind: 'tide', words: 'The tide turns', side: 'enemy', at: null, sound: 'cond-tide' });
    if (ev.shuffled && !ev.woke) out.push({ kind: 'shift', words: 'It shifts', side: 'enemy', at: null, sound: 'hor-twist-shuffle' });
    return out;
  }
  function sigOmenShow(o, k) {
    const housing = $('.housing'), g = game();
    if (!housing || !g) return;
    housing.querySelector('.feat')?.remove();
    const el = document.createElement('div');
    el.className = `feat omen ${o.side === 'enemy' ? 'foe' : 'you'} f-${o.kind}`;
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<span class="ft">${esc(o.words)}</span>${o.sub ? `<span class="fs">${esc(o.sub)}</span>` : ''}`;
    el.style.setProperty('--life', Math.round(SIG.omen * k) + 'ms');
    const r = o.at ? o.at[0] : Math.ceil(g.rows / 2);
    el.style.setProperty('--r', r);
    if (r < 1) el.classList.add('low');
    housing.append(el);
    sigCardDodge(housing, el);
    sigLater(SIG.omen * k, () => el.remove());
  }
  // A word under a card as it lands goes (a later word finds its place round the card; the clash's own word, fading,
  // ends there), so nothing is read under it.
  function sigCardDodge(housing, el) {
    const box = el.getBoundingClientRect();
    housing.querySelectorAll('.grat-call, .ab-float').forEach(w => { if (boxesMeet(w.getBoundingClientRect(), box)) w.remove(); });
    document.querySelectorAll('#fx .fx-word').forEach(w => { if (boxesMeet(w.getBoundingClientRect(), box)) w.remove(); });
  }
  // A beat's time before the next: its card's weight; a name sharing a card, or a link counted with no card, less.
  const sigGap = x => x.inClash ? 0 : !x.at || !x.name ? (x.chain ? SIG.gap.minor * .6 : 0) : x.card && x.card.first !== x ? SIG.gap.minor * .7 : SIG.gap[x.weight];
  // Whether any rule that acted has something to show: a card, a link of a chain of two or more, a relic lit.
  function sigActsTold(S) {
    let n = S.chainFrom;
    for (const x of S.acts) {
      if (x.chain) n++;
      if (x.inClash && S.scene) continue;
      if ((x.at && x.name) || (x.chain && n >= 2) || x.relics.length) return true;
    }
    return false;
  }
  // How long an event's beats take after its motion, at Normal (as sigBeats tells them; a feat already seen this fight
  // is only a word).
  function sigSpan(S, slide) {
    const R = ui.sigFeatSeen && ui.sigFeatSeen.game === game() ? ui.sigFeatSeen.seen : new Set();
    const feat = S.feats.some(f => !R.has(f.kind + f.side)), omens = (S.omens || []).length;
    if (!feat && !omens && !S.extra && !sigActsTold(S)) return { words: 0, end: 0 };
    let t = (slide || 0) + SIG.lead;
    for (const x of S.acts) t += sigGap(x);
    if (S.extra) t += 420;
    const words = t;
    if (feat) t += SIG.featLead + SIG.feat * (omens ? .8 : .7);
    if (omens) t += (feat ? 0 : SIG.featLead) + SIG.omen * (.75 * (omens - 1) + .7);
    return { words: Math.min(2600, words), end: Math.min(3200, t + SIG.tail) };
  }
  /* The event's beats after its motion (the slide or the scene): the names, the relics, the chain, then an extra action
   * given and a feat. Lengthens the event's presentation to hold them, so the horrors' next action waits for them. */
  function sigBeats(ev, pres) {
    const S = pres && pres.sig;
    if (!S) return;
    const k = pres.k && !pres.skipped && !ui.paceSkip && $('.housing') ? pres.k : 0;
    const g = game(), R = ui.sigFeatSeen && ui.sigFeatSeen.game === g ? ui.sigFeatSeen : (ui.sigFeatSeen = { game: g, seen: new Set() });
    const feats = S.feats.filter(f => !R.seen.has(f.kind + f.side));
    for (const f of S.feats) R.seen.add(f.kind + f.side);
    S.featShown = feats.length > 0;
    S.repeats = S.feats.filter(f => feats.indexOf(f) < 0);
    if (!k) {
      // Instant: the report says it all; the sounds still say it, once.
      const n = S.chainFrom + S.acts.filter(x => x.chain).length;
      if (n >= 2) cheer('cond-combo', { n });
      if (S.extra) cheer(extraSound(S.extra));
      if (feats[0]) cheer(FEAT_SOUND[feats[0].kind], { lead: true });
      S.omens.forEach((o, i) => setTimeout(() => cheer(o.sound, { again: true }), i * 160));
      S.wordsAt = 0;
      return;
    }
    // Nothing to tell (a plain move, a plain clash): no beat, and the presentation is as long as it was.
    if (!sigActsTold(S) && !S.extra && !feats.length && !S.omens.length) { S.wordsAt = 0; return; }
    // Wait for a slide to land.
    const slide = ui.slide;
    let t = (slide ? Math.max(0, (slide.start != null ? slide.start : performance.now()) + slide.duration - performance.now()) : 0) + SIG.lead * k;
    // The cards: consecutive minor names on one soldier, of one side, share a card.
    const cards = [];
    for (const x of S.acts) {
      const last = cards[cards.length - 1];
      if (x.at && last && last.weight === 'minor' && x.weight === 'minor' && last.side === x.side && last.at && last.at[0] === x.at[0] && last.at[1] === x.at[1]) { last.names.push(x.name); x.card = last; continue; }
      if (x.at && x.name && cards.length < SIG.cards) { x.card = { at: x.at, side: x.side, weight: x.weight, names: [x.name], icon: x.icon, first: x }; cards.push(x.card); }
    }
    let n = S.chainFrom;
    for (const x of S.acts) {
      const at = t, card = x.card && x.card.first === x ? x.card : null, step = x.chain ? ++n : 0;
      if (x.inClash && S.scene) continue;   // counted in the clash, as it was named
      sigLater(at, () => {
        if (card) {
          sigFloat(card, k);
          if (FD.FX) FD.FX.brackets({ el: cellAt(card.at), side: card.side, k });
          cheer(cardSound(card), { again: true });
        }
        sigGlint(x.relics, k);
        fxRelics(x.relics, x.at, k);
        if (step >= 2) { sigChain(step, S.turn, k); cheer('cond-combo', { n: step, again: true }); }
      });
      t += sigGap(x) * k;
    }
    if (S.extra) {
      const at = t;
      sigLater(at, () => { sigExtraShow(S.extra, k); cheer(extraSound(S.extra)); });
      t += 420 * k;
    }
    S.wordsAt = t;
    if (feats.length) {
      const f = feats[0], at = t + SIG.featLead * k;
      sigLater(at, () => { sigFeatShow(f, k); cheer(FEAT_SOUND[f.kind], { lead: true }); });
      t = at + SIG.feat * (S.omens.length ? .8 : .7) * k;
    }
    // The omens last, each on its own card: what the event set off, after what it was.
    S.omens.forEach((o, i) => {
      const at = t + (i || feats.length ? 0 : SIG.featLead * k);
      sigLater(at, () => { sigOmenShow(o, k); sigGlint(o.relics, k); cheer(o.sound, { again: true }); });
      t = at + SIG.omen * (i < S.omens.length - 1 ? .75 : .7) * k;
    });
    t += SIG.tail * k;
    // The event's presentation holds until its beats are told.
    const now = performance.now();
    pres.ms = Math.max(pres.ms, (now - pres.at) / pres.k + t / k);
    if (pres.mark) pres.mark.ms = pres.ms * pres.k;   // the presentation audit: the event's whole length
  }

  /* ---------- Presentation audit (docs/COMBAT.md 15, "Presentation audit (main game)") ----------
   * A measuring page (tools/pace-audit.js, test/ui-pace.test.js) sets window.__pace = [] before the game loads; the
   * fight then pushes its timing points there: each event told (side, tier, the length of its presentation), each
   * think of the horrors (its wall time, on the worker or in slices), each scene's end, and each moment the board
   * opens for you again. Nothing is kept when the page did not ask. */
  let paceWasReady = false;
  function paceMark(name, extra) {
    const L = window.__pace;
    if (!Array.isArray(L)) return null;
    const e = Object.assign({ name, t: performance.now() }, extra);
    L.push(e);
    return e;
  }
  function paceNoteReady() {
    const g = run && run.fight && run.fight.game, now = !!(page === 'run' && g && fightReady(g));
    if (now && !paceWasReady) {
      paceMark('ready');
      // The board is yours again: the skip is over, and a move queued meanwhile is played once the last one has landed.
      ui.paceSkip = false;
      const q = ui.queued;
      if (q) setTimeout(() => playQueued(q), presLeft());
    }
    paceWasReady = now;
  }

  /* An attack plays as a short scene over the board as it stood (playClash), and the move is told when it ends;
   * anything else is told at once. While a scene plays the board does not redraw, and a click or a key skips it. */
  function handleEvent(ev, before, note) {
    const after = ui.busy;
    sigClear();   // Significance: the last event's beats still to come give way to this one (the chain stays)
    const pres = ui.pres = presOf(ev, before);
    pres.slot = slotOf(ev, before);
    yourActionTold(ev, before, pres);
    const scene = ev.attack && !ev.action ? playClash(ev, pres) : null;
    if (pres.sig) pres.sig.scene = !!scene;   // Significance: your rank's steps were counted in the scene
    pres.mark = paceMark('event', { side: ev.side, attack: !!ev.attack, action: ev.action || null, scene: !!scene, tier: pres.tier, ms: pres.ms * pres.k });
    paceWasReady = false;   // the next time the board is found open counts from this event
    if (!scene) return tellEvent(ev, before, note, null, pres);
    ui.busy = true;
    const fight = game(), t0 = performance.now();
    // A scene that fails for any reason still tells the move (as if it had never played), so play never sticks.
    ui.scene = scene.catch(e => { console.error(e); return null; }).then(done => {
      ui.scene = null; ui.busy = after;
      paceMark('scene', { ms: performance.now() - t0 });
      if (run?.fight?.game === fight) tellEvent(ev, before, note, done, pres);
    });
    updateFightStatus();
  }

  /* The turn on the screen: your action named on the banner as it begins to play, and your turn's slots kept as they
   * ended while the turn is handed over (before a clash plays, so the plate never runs ahead of the board). */
  function yourActionTold(ev, before, pres) {
    const g = game(), slot = pres.slot;
    if (ev.side !== 'player' || before.side !== 'player') return;
    if (slot && pres.k) showBanner('you', slotWords(slot, 'player'), PACE.bannerYou);
    if (!before.coord || g.phase !== 'battle' || g.turn === 'player') return;
    const S = slotsFrom(before.coord);
    if (slot === 'extra') S.extra = 'done'; else if (slot) S[slot] = 'done';
    for (const k of ['maneuver', 'tactical']) if (S[k] !== 'done') S[k] = 'skip';
    if (S.extra === 'open') S.extra = 'skip';
    ui.youSlots = { game: g, slots: S };
  }

  function tellEvent(ev, before, note, scened, pres) {
    const g = game();
    pres = pres || { k: 0, slide: 0, acts: [], mine: 0 };
    const shown = scened ? scened.ids : [];   // the pieces the scene already turned over or broke
    ui.flips = g.pieces.filter(p => p.alive && p.revealed && !before.revealed.has(p.id) && shown.indexOf(p.id) < 0).map(p => p.id);
    ui.ghosts = g.pieces.filter(p => !p.alive && before.alive.has(p.id) && shown.indexOf(p.id) < 0).map(p => ({ r: p.r, c: p.c, side: p.owner, type: p.type, quirks: p.quirks }));
    ui.clashAt = ev.attack && !scened ? ev.to : null;
    ui.arrive = !ev.attack && !ev.action ? ev.pieceId : null;
    // Keep the slide's start time across redraws, including when a player selects their next piece.
    ui.slide = null;
    const mover = ev.pieceId && !ev.action && ev.from && ev.to ? byId(ev.pieceId) : null;
    if (pres.k && !scened && mover?.alive && mover.r === ev.to[0] && mover.c === ev.to[1]) {
      const dr = ev.from[0] - mover.r, dc = ev.from[1] - mover.c;
      // Presentation pace: a slide is a quiet move's length (60-100 ms at full speed), whatever the event's tier.
      const duration = Math.round((pres.slide || PACE.quietMax) * pres.k);
      ui.slide = { id: mover.id, r: mover.r, c: mover.c, dr, dc, duration, start: null };
      ui.arrive = null;
      paceMark('slide', { side: mover.owner, ms: duration });
    }
    // The horrors' last move stays drawn on the board (a trail from where it started) until you move; under two actions
    // a turn, every move of their turn.
    // Their tactical swap, made in plain view, is drawn as the two steps it is.
    const swapped = ev.side === 'enemy' && ev.action === 'swap' ? (Engine.firedFor(ev, 'player').find(e => e.rule === 'swap') || {}).ids || [] : [];
    // The turn on the screen: which of the turn's actions this was, on the trail, the report and the turn's slots.
    const slot = pres.slot !== undefined ? pres.slot : slotOf(ev, before);
    const steps = ev.side === 'enemy' && ev.from && ev.to && !ev.action ? [{ from: ev.from, to: ev.to, slot }]
      : swapped.length === 2 ? (([a, b]) => a && b ? [{ from: [b.r, b.c], to: [a.r, a.c], slot }, { from: [a.r, a.c], to: [b.r, b.c] }] : [])(swapped.map(byId)) : [];
    const F = ev.side === 'enemy' ? foeStage(g) : null;
    if (F && F.slots && slot) { if (slot === 'extra') F.slots.extra = 'done'; else F.slots[slot] = 'done'; }
    if (steps.length) {
      const was = ui.foeMove && before.turn && ui.foeMove.turn === before.turn ? ui.foeMove.list : [];
      ui.foeMove = { turn: before.turn, list: was.concat(steps) };
    }
    const fired = Engine.firedFor(ev, 'player');
    const items = [];
    if (ev.action) { /* an action (Prod): its firings say it all */ }
    else if (ev.attack) {
      // A draw-back is told by the clash itself; the line carries the rule's icon (the Lantern, say).
      const { text, cls } = describeClash(ev), by = clashByLines(ev), w = fired.find(e => e.data && e.data.kind === 'withdraw');
      items.push(line(text + note, 'reveal', cls, Object.assign({ slot, side: ev.side }, w ? { icon: C.ruleIcon(w.rule, w.side, run.relics), rule: w.rule } : null)));
      for (const why of by) items.push(line(why, 'other', 'rule'));
    } else if (ev.pass) {
      items.push(line(ev.side === 'player' ? 'You pass.' : 'The horrors pass.', 'other'));
    } else {
      const taught = ev.side === 'enemy' && !ev.wasRevealed && (ev.far || ev.firstMove) && deduceMode() !== 'off';
      items.push(line(describeMove(ev) + note, taught ? 'fact' : 'other', '', { slot, side: ev.side }));
    }
    for (const n of ev.notes) {
      const p = byId(n.id);
      if (n.kind !== 'maskBroken' || n.why === 'fight' || !p || p.owner !== 'player') continue;
      items.push(line(n.why === 'move' ? `Your ${nm('player', p.type)} moved in a way its disguise couldn’t, and the disguise is gone.` : 'The horrors have seen the real thing: your disguise is exposed.', 'reveal', 'bad'));
    }
    if (ev.ambush) items.push(line(`Ambush! +${ev.ambush.silver} silver${ev.ambush.sanity ? `, +${ev.ambush.sanity} sanity` : ''}.`, 'other', 'good'));
    if (ev.deathSilver) items.push(line(`+${ev.deathSilver} silver for the fallen.`, 'other'));
    if (ev.dug) items.push(line('A find in the wall: yours if you win.', 'other', 'good'));
    if (ev.steelSpent) items.push(line(C.steelSpentText(ev.steelSpent, ev.steelBy), 'other', 'rule', { icon: C.RULE_ICON.steel, rule: 'steel' }));
    const burst = (ev.shuffled ? [line(`${shuffleWords()}: its hidden horrors have traded places, and your notes on them are void.`, 'fact', 'eld')] : []).concat(twistLines(ev));
    items.push(...burst);
    for (const e of fired) if (!(e.data && e.data.kind === 'withdraw' && !e.data.tooDeep)) items.push(firedLine(e));
    // A turn action (a prod, a swap): its own firing is its line, and carries the action it was.
    if (ev.action && slot) { const it = items.find(x => x.rule === ev.action) || items.find(x => x.rule); if (it && !it.slot) Object.assign(it, { slot, side: ev.side }); }
    // Combat rules (intent): the horrors' intention clue, vague and public, said in the turn's report on its schedule
    // (never a banner or a mark); none under the classic rules. A skip tells it all the same.
    const clue = clueText(ev, g);
    if (clue) items.push(line(clue, 'other', 'eld', { icon: C.RULE_ICON.intent || null, rule: 'intent' }));
    // Interaction: a route stops on anything new round it, and says why.
    const routed = !!(ui.route && ui.route.stepping) && ev.side === 'player' && !ev.attack;
    const routeStop = routeWatch(ev, before);
    if (routeStop) items.push(line(routeStop, 'other'));
    setReport(items, null, before.turn);
    ui.fresh = true;
    if (run.mode === 'run') {
      // Soft Shoes: a 1's two-square move, or any two-square move by a side that holds it, read as "a runner or a 1".
    }
    if (ev.attack && scened) { /* the scene played its sound */ }
    else if (ev.attack) clashSound(ev);
    else if (ev.action) { const a = actionSound(ev); if (a) SND.play(a); }
    else if (ev.wireKill && ev.side !== 'player') SND.play('exp-watch-cross');
    else if (!ev.pass && ev.side !== 'player' && poolsOf(g) < (before.pools || 0) && ev.pieceId && byId(ev.pieceId) && !byId(ev.pieceId).alive) SND.play('exp-order-drown');
    else SND.play(...(ev.pass ? ['move'] : routed ? ['brd-route'] : moveSound(ev)));
    // The music breathes (js/audio.js, BREATH): each moment of the fight warms the heat its drums follow (a clash more
    // than a step, a fall more again, a master waking most), and a warm enough one calls the music back from a rest.
    if (SND.stir) {
      SND.stir(ev.woke ? 'wake' : ev.attack ? 'clash' : ev.action ? 'action' : ev.pass ? null : 'move');
      if (g.pieces.some(p => !p.alive && before.alive.has(p.id))) SND.stir('fall');
    }
    // A master's waking says its own twist and its pieces shown (below).
    const woke = !!(ev.woke && run.fight && run.fight.boss);
    if (!woke && ui.flips.some(id => byId(id).owner === 'enemy') && !ev.attack) setTimeout(() => SND.play('know-reveal'), 120);
    if (!woke && ev.notes.some(n => n.kind === 'maskBroken' && n.why !== 'fight')) setTimeout(() => SND.play('know-disguise-broken'), 160);
    const twist = ev.climbed ? 'hor-twist-climb' : ev.called ? 'hor-twist-call' : ev.mended ? 'hor-twist-mend' : ev.grief ? 'hor-twist-grief' : ev.followed ? 'hor-twist-follow'
      : ev.moths ? 'hor-twist-moths' : ev.litCorner || (ev.lamped && ev.lamped.length) ? 'hor-twist-lamp' : ev.eyeSeen && ev.eyeSeen.length ? 'know-eye' : null;
    if (twist && !woke) setTimeout(() => SND.play(twist), 300);
    if (poolsOf(g) > (before.pools || 0)) setTimeout(() => SND.play('exp-order-flood'), 250);
    // An ambush, the tide and a shift are told in the event's beats, after its names and its feat (sigBeats: omens).
    // A master wakes: the fight stops on its banner until it is read (Enter, or the button).
    if (ev.woke && run.fight && run.fight.boss) {
      ui.woke = { boss: run.fight.boss, burst: ev.woke.burst, lines: burst.map(it => it.text).slice(0, 3), fx: true };
      const boss = run.fight.boss;
      setTimeout(() => SND.play(wakeSound(boss), { lead: true }), 150);
    }
    floatFightSanity(ev);
    if (ev.treated) floatSanity(ev.treated);
    if (ev.ambush && ev.ambush.sanity) setTimeout(() => floatSanity(ev.ambush.sanity), 400);
    if (ui.inspect && ui.inspect !== 'eye' && !(byId(ui.inspect) || {}).alive) ui.inspect = null;
    // Presentation pace: a master's fall holds the board a moment (its rare ring) before the end card; a click shows it.
    if (g.phase === 'over') {
      const masterLate = pres.tier === 'master' && pres.k && !pres.skipped ? (scened ? PACE.master - PACE.masterScene : PACE.master) : 0;
      // Gratification: a win's last word ("Master felled", "They break", "Flawless") is seen a moment before the card.
      const wordLate = pres.grat && pres.grat.won && pres.grat.calls.length && pres.k && !pres.skipped ? GRAT.hold : 0;
      // Significance: a last blow's names and feat are told before the card too, and its words come after them.
      const B = pres.sig && pres.k && !pres.skipped ? sigSpan(pres.sig, ev.attack ? 0 : pres.slide) : null;
      ui.endLate = Math.round(Math.max(masterLate, (B ? B.words : 0) + wordLate, B ? B.end : 0) * (pres.k || 0));
    }
    if (g.phase === 'over') finishFight();
    settleSel();   // Interaction: the kept soldier, chosen again once the board is yours (or parked until it is)
    const sprite = startLongSlide(g, ev);
    if (sprite) {
      const slide = ui.slide;
      saveRun();
      updateFightStatus();
      slide.painted = afterFightPaint().then(() => {
        if (ui.slide !== slide || game() !== g) return;
        // Continue the same motion when the complete board model replaces the provisional sprite.
        const movement = sprite.getAnimations().find(a => a.animationName === 'slide');
        if (movement?.currentTime != null) slide.start = performance.now() - movement.currentTime;
        render(false);
        ui.fresh = false;
        landDust(slide);
      });
    } else {
      render();
      if (!scened && pres.k) impact(ev);
      if (ui.slide) {
        ui.slide.start = performance.now();
        landDust(ui.slide);
      }
    }
    ui.flips = []; ui.ghosts = []; ui.clashAt = null; ui.arrive = null;
    if (!sprite) ui.fresh = false;
    showCallouts(before);   // Interaction (Deduction help on): what a hidden horror can be, where it narrowed
    paceLights(ev, pres);   // Presentation pace: the squares its rules acted on, a rare moment
    sigBeats(ev, pres);     // Significance: the names of the rules that acted, your chain, an extra move, a feat
    gratTell(ev, pres);     // Gratification: its sounds, particles and words (the words after the names)
  }

  // A long, quiet move can use the piece that is already on screen. Let it start before repainting the rails,
  // lantern and details, or preparing the horrors' search. Special moves use the complete redraw as usual.
  function startLongSlide(g, ev) {
    const slide = ui.slide, mounted = mountedFight;
    if (!slide || ev.side !== 'player' || ev.attack || g.phase !== 'battle' || g.turn !== 'enemy'
        || ui.woke || modal || tab !== 'game' || document.hidden || mounted?.game !== g
        || Math.abs(slide.dr) + Math.abs(slide.dc) < 3 || ui.flips.length || ui.ghosts.length) return null;

    const from = mounted.nodes[ev.from[0] * g.cols + ev.from[1]];
    const to = mounted.nodes[slide.r * g.cols + slide.c];
    const piece = from?.querySelector('.piece.you');
    if (!piece?.isConnected || !to?.isConnected || to.querySelector('.piece')) return null;

    // Give the fast path a slightly shorter slide, with the full landing animation.
    slide.duration = Math.round(slide.duration * .85);
    piece.classList.remove('selected', 'carried', 'arrive', 'flip');
    piece.classList.add('slide');
    piece.style.setProperty('--dr', slide.dr);
    piece.style.setProperty('--dc', slide.dc);
    piece.style.setProperty('--slide-time', `${slide.duration}ms`);
    piece.style.setProperty('--slide-delay', '0ms');
    from.classList.remove('sliding');
    to.classList.add('sliding');
    to.append(piece);
    slide.start = performance.now();
    slide.sprite = piece;
    landedSprite = null;
    return piece;
  }

  function afterFightPaint(frames = 2) {
    return new Promise(resolve => {
      let frame;
      // The timer also completes the redraw if the tab goes into the background.
      const fallback = setTimeout(() => { cancelAnimationFrame(frame); resolve(); }, 120);
      const afterPaint = () => {
        clearTimeout(fallback);
        setTimeout(resolve, 0);
      };
      frame = requestAnimationFrame(() => {
        if (frames === 1) afterPaint();
        else frame = requestAnimationFrame(afterPaint);
      });
    });
  }

  function finishFight() {
    const g = game();
    ui.busy = false;
    ui.foeTurn = ui.youSlots = null;   // the turn on the screen: nothing more to stage
    clearBanner();
    const f = run.fight;
    // What Fight rules and the enemy-view overlay read once the fight is over, taken while the fight still stands: the
    // skill, profile and Lullaby memory for the optional enemy-view overlay.
    const skill = run.mode === 'run' ? Run.aiSkill(run, f) : C.AI_QUICK;
    const prof = Run.aiProfile(run, f), memo = Run.aiMemoLull(run);
    const summary = Run.endFight(run);
    ui.woke = null;
    ui.lastFight = { game: g, name: f.name, kind: f.kind, boss: f.boss, seed: f.seed, skill,
      prof, memo: memo ? memo.slice() : null, fired: Object.assign({}, f.fired) };
    ui.summary = summary;
    ui.showEnd = true;
    ui.lostFx = !summary.won;   // the board goes dark from its edges (js/fx.js defeat), once it is drawn
    // Gratification: the end card's accolades, from the fight's record; the sting of a win or a loss (a master's fall
    // has had its own, longer one, as it was told; the old book shut is gone, the sting holds the moment), and a
    // flawless win's. A sting leads (js/audio.js): it is never left without a voice.
    ui.accolades = accoladesOf(g, f);
    // The Reckoning: the end card counts its lines in, a beat each, once the card is up and the sting has landed.
    ui.reckon = { n: 0, done: run.mode !== 'run' || !fightK() };
    if (!ui.reckon.done) { const R = ui.reckon; setTimeout(() => startReckon(R), (ui.endLate || 0) + RECKON.lead * fightK()); }
    const fanfare = !!(summary.won && f.boss && ui.pres && ui.pres.grat && ui.pres.grat.master);   // 'sting-master-falls', asked as it is told
    if (!fanfare) setTimeout(() => SND.play(summary.won ? 'sting-win' : 'sting-lost', { lead: true }), 500);
    if (summary.won && !fellAny(g)) setTimeout(() => cheer('sting-flawless'), 950);
    if (run.mode === 'run' && run.screen === 'over') recordRunEnd();
  }

  /* The Reckoning's count (renderEndcard): a line every beat, its sound, the purse rolling to its new balance; the card
   * is patched in place, so it never redraws (nor replays its arrival) while it counts. */
  const RECKON = { lead: 900, beat: 300, roll: 140 };
  const reckonBusy = () => !!(ui.reckon && !ui.reckon.done && ui.lastFight && ui.showEnd);
  function startReckon(R) {
    if (R !== ui.reckon || R.started || R.done) return;
    R.started = true;
    const s = ui.summary || {};
    R.tot = {};
    for (const key of ['silver', 'sanity']) { const a = s.resources && s.resources[key]; if (a && Number.isFinite(a.before)) R.tot[key] = a.before; }
    tickReckon(R);
  }
  function tickReckon(R) {
    if (R !== ui.reckon || R.done) return;
    const rows = run.mode === 'run' ? reckonRows(ui.summary || {}) : [];
    if (R.n >= rows.length) return doneReckon(R);
    const box = $('.endbox.reckoning');
    if (!box) return doneReckon(R);
    const i = R.n++, r = rows[i], li = box.querySelector(`.rk-row[data-i="${i}"]`);
    if (li) {
      li.classList.remove('rk-wait'); li.classList.add('rk-in');
      // A long count on a short card: the card scrolls to keep the line just counted in sight, above its buttons.
      const foot = box.querySelector('.af-footer'), over = li.getBoundingClientRect().bottom - (foot ? foot.getBoundingClientRect().top : box.getBoundingClientRect().bottom) + 8;
      if (over > 0) box.scrollTop += over;
    }
    if (r.key !== 'change' && Number.isFinite(R.tot[r.key])) {
      const el = box.querySelector(`.rk-n[data-key="${r.key}"]`), from = R.tot[r.key], to = from + r.v, k = fightK();
      R.tot[r.key] = to;
      if (el) {
        el.classList.remove('rk-roll'); void el.offsetWidth; el.classList.add('rk-roll');
        // Counters roll to their new value, in four steps.
        for (let f = 1; f <= 4; f++) setTimeout(() => { if (R === ui.reckon && !R.done && el.isConnected) el.textContent = Math.round(from + (to - from) * f / 4); }, RECKON.roll * k * f / 4);
      }
    }
    SND.play(r.snd);
    R.timer = setTimeout(() => tickReckon(R), RECKON.beat * fightK());
  }
  // The whole count at once (a key, a press, the count's end): every line in, the purse at its balance.
  function doneReckon(R) {
    if (!R || R.done) return;
    R.done = true;
    clearTimeout(R.timer);
    const box = $('.endbox.reckoning'), s = ui.summary || {};
    if (!box || R !== ui.reckon) return;
    box.classList.remove('counting');
    box.querySelectorAll('.rk-row.rk-wait').forEach(li => li.classList.remove('rk-wait'));
    for (const key of ['silver', 'sanity']) {
      const a = s.resources && s.resources[key], el = box.querySelector(`.rk-n[data-key="${key}"]`);
      if (a && Number.isFinite(a.after) && el) el.textContent = a.after;
    }
  }

  function recordRunEnd() {
    const o = run.over;
    if (!o || o.recorded) return;
    o.recorded = true;
    const before = Object.keys(C.STARTS).filter(id => id !== 'library' && partyOpen(id));
    meta.bestAct = Math.max(meta.bestAct || 1, o.act);
    if (o.act >= 3) meta.unlocked.deep = true;
    // What the descent opens is written won or lost (a lost descent keeps what it accessioned); the end card names a
    // Terror only when one opened.
    const metaBefore = JSON.parse(JSON.stringify(meta));
    Object.assign(meta, Run.metaAfterEnd(meta, { startId: run.startId, terror: Run.terror(run), won: !!o.won, act: o.act, deeds: Run.deedsOf ? Run.deedsOf(run) : null }));
    o.terrorLine = Run.terrorEndLine(metaBefore, meta, run, !!o.won);
    run.newlyOpen = Object.keys(C.STARTS).filter(id => id !== 'library' && partyOpen(id) && before.indexOf(id) < 0);
    run.accessioned = (meta.lastAccessioned || []).slice();
    saveMeta();
    store.del('facedown.run');
  }

  /* ---------- Words ---------- */
  function articleFor(word) { return /^[AEIOU]/.test(word) ? 'an' : 'a'; }
  function describeMove(ev) {
    const from = sq(ev.from), to = sq(ev.to);
    if (ev.side === 'player') {
      const spec = trapSpec('player', ev.type === 'mine' ? byId(ev.pieceId) : null);
      return `Your ${spec?.name || pl('player', ev.type)} advances ${from} → ${to}.`;
    }
    if (ev.wasRevealed) return `The ${pl('enemy', ev.type)} moved ${from} → ${to}.`;
    const help = deduceMode() !== 'off';
    if (ev.far) {
      // Soft Shoes on their side: a two-square move may be one of their 1s as well (Engine.farTypes).
      const span = Math.abs(ev.to[0] - ev.from[0]) + Math.abs(ev.to[1] - ev.from[1]), g = game();
      const also = Object.keys(Engine.farTypes(g && g.mods.enemy)).filter(t => Engine.farTypes(g.mods.enemy)[t] >= span);
      return `A hidden horror flew ${from} → ${to}.` + (help ? ` Only a ${E('runner')}${also.length ? ' or ' + also.map(E).join(' or ') : ''} can do that.` : '');
    }
    if (ev.firstMove) return `A hidden horror stirs for the first time, ${from} → ${to}.` + (help ? ` It can’t be a ${E('mine')} or the ${E('banner')}.` : '');
    return `Something unseen shifts ${from} → ${to}.`;
  }
  function describeClash(ev) {
    const A = ev.type, D = ev.attack.defType, r = ev.attack.result, at = sq(ev.to);
    const martyr = r === 'both' && (INFO[A].martyr || INFO[D].martyr) && A !== D;
    if (ev.side === 'player') {
      const what = ev.attack.defWasRevealed ? `the ${pl('enemy', D)}` : `it was ${articleFor(nm('enemy', D))} ${pl('enemy', D)}`;
      const lead = `Your ${pl('player', A)} attacked ${at}: ${what}.`;
      if (r === 'capture') return { text: `Your ${pl('player', A)} seized the ${E('banner')} on ${at}.`, cls: 'good' };
      if (r === 'withdrew') return { text: `${lead} Your ${nm('player', A)} would have lost, and draws back${ev.attack.bySteel ? ' on your Steel' : ev.attack.byLantern ? ' by the Lantern' : ''}. Both are revealed.`, cls: 'eld' };
      // The First Stitch: nothing falls, and both stand where they were.
      if (r === 'held') return { text: `${lead} ${(ev.attack.by || []).indexOf('firstStitch') >= 0 && INFO[D].mover ? 'It is stitched, and stands; your ' + nm('player', A) + ' stands its ground.' : 'Your ' + nm('player', A) + ' is stitched, and stands its ground.'} Both are revealed.`, cls: 'eld' };
      if (r === 'attacker' && D === 'mine') return { text: `Your ${pl('player', A)} knows a forgery: the ${E('mine')} on ${at} is unmade.`, cls: 'good' };
      if (D === 'mine') return { text: `Your ${pl('player', A)} reached for a ${E('mine')} on ${at}${martyr ? ', and took it down with her' : '. Its bite was the end of it'}.`, cls: martyr ? 'warn' : 'bad' };
      if (r === 'attacker') return { text: `${lead} The horror falls.`, cls: 'good' };
      if (r === 'defender') return { text: `${lead} Your ${nm('player', A)} falls.`, cls: 'bad' };
      return { text: `${lead} ${martyr ? (INFO[A].martyr ? `Your ${P('martyr')} takes it down with her, singing.` : 'It drags your piece down into the water with it.') : 'Both destroyed.'}`, cls: 'warn' };
    }
    const who = ev.wasRevealed ? `The ${pl('enemy', A)}` : 'A hidden horror';
    const was = ev.wasRevealed ? '' : ` It was ${articleFor(nm('enemy', A))} ${pl('enemy', A)}.`;
    if (r === 'capture') return { text: `${who} took your ${P('banner')} on ${at}.${was}`, cls: 'bad' };
    if (r === 'withdrew') return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} It would have lost, and draws back. Both are revealed.`, cls: 'eld' };
    if (r === 'held') return { text: `${who} attacked your ${pl('player', D)} on ${at}.${was} It would have fallen, but it is stitched, and stands where it was. Both are revealed.`, cls: 'eld' };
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
    // Combat rules (the objectives): the Breach and the Breaking say their own end (C.endReason).
    else if ((r === 'breach' || r === 'rout') && C.endReason && C.endReason(r, w)) reason = C.endReason(r, w);
    else if (r === 'turns' || r === 'apart') reason = (r === 'turns' ? 'Both sides passed. ' : `Neither side could reach the other for ${Engine.APART_ROUNDS} rounds. `) + (w === 'player' ? 'More of your strength is still standing than of theirs.' : w === 'enemy' ? 'More of their strength is still standing than of yours.' : 'Both sides have the same share of their strength left.');
    return { title, reason };
  }

  /* ---------- Spectacle ---------- */
  /* An attack lands: the arena shudders, sparks fly from the square in the outcome's colour, and a word says
   * how it went for you. The game state is already updated; this only plays over it. */
  const SPARK = { good: ['#8fc26a', '#c7e88a', '#ece3c8'], bad: ['#ef7b72', '#c23a40', '#ece3c8'], warn: ['#ffd27a', '#f2a93b', '#ece3c8'], eld: ['#e0a0e8', '#a04fae', '#ece3c8'] };
  function impact(ev) {
    if (!animK() || !ev || !ev.attack || !ev.to) return;
    const cell = document.querySelector(`.cell[data-r="${ev.to[0]}"][data-c="${ev.to[1]}"]`);
    const board = cell && cell.closest('.board');
    if (!board) return;
    const { word, cls } = clashWord(ev);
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
    fxShake(board.closest('.housing') || board, 4);
  }
  // How a clash went for you: the word that pops, and its colour.
  function clashWord(ev) {
    const r = ev.attack.result, mine = ev.side === 'player';
    const won = (r === 'attacker' || r === 'capture') === mine;
    if (r === 'withdrew') return { word: 'Drawn back', cls: 'eld' };
    if (r === 'held') return { word: 'Stitched', cls: 'eld' };
    if (r === 'both') return { word: 'Both fall', cls: 'warn' };
    if (r === 'capture') return { word: mine ? 'Seized!' : 'Taken!', cls: mine ? 'good' : 'bad' };
    if (ev.attack.defType === 'mine' && r !== 'attacker') return { word: 'Trapped', cls: mine ? 'bad' : 'good' };
    if (won) return { word: mine ? 'Destroyed' : 'Held', cls: 'good' };
    return { word: 'Lost', cls: 'bad' };
  }
  function clashSound(ev) {
    const r = ev.attack.result, mine = ev.side === 'player', D = ev.attack.defType, won = (r === 'attacker' || r === 'capture') === mine;
    if (D === 'mine' && r !== 'attacker') SND.play('clash-trap');
    else if (r === 'both') SND.play(INFO[mine ? ev.type : D] && INFO[mine ? ev.type : D].martyr && ev.type !== D ? 'clash-martyr' : 'clash-tie');
    else if (r === 'withdrew') SND.play(mine ? 'clash-seer' : 'hor-voice');
    else if (D === 'banner' && (r === 'attacker' || r === 'capture')) SND.play(mine ? 'clash-volume' : 'clash-lullaby');
    else if (D === 'mine' && won) SND.play('clash-clear-trap');
    else SND.play(won ? 'clash-win' : 'clash-lose');
  }

  /* ---------- The clash as a scene (owner, 2 Dec 2026) ----------
   * Played on the board as it stood before the move (the game state is already decided): the attacker lifts,
   * draws back and lunges; everything freezes on a white frame for a beat; a hidden piece turns over; both ranks
   * slam up large; the loser breaks into pixel pieces and the winner lands on its square.
   * A click or a key skips to the end. The pieces and
   * the words that outlive the board's redraw fly in a fixed layer over the page (#fx). Returns a promise of
   * { ids } (the pieces it showed), or null where it can't play (reduced motion, no board, a piece not drawn). */
  // deadline (Presentation pace): when the scene's tier time is up. A step that would run past it is cut to end there,
  // and the steps after it are drawn at once, so a slow frame rate never stretches a clash beyond its time.
  const SCENE = { skip: false, k: 1, deadline: Infinity, anims: new Set(), waits: new Set() };
  function skipScene() {
    if (!ui.scene || SCENE.skip) return;
    SCENE.skip = true;
    for (const a of SCENE.anims) { try { a.finish(); } catch (e) { /* already done */ } }
    for (const w of SCENE.waits) w();
    SCENE.waits.clear();
  }
  const sceneLeft = () => SCENE.deadline - performance.now();
  const sWait = ms => SCENE.skip || sceneLeft() <= 0 ? Promise.resolve() : new Promise(res => {
    const done = () => { clearTimeout(t); SCENE.waits.delete(done); res(); };
    const t = setTimeout(done, Math.min(ms * SCENE.k, sceneLeft())); SCENE.waits.add(done);
  });
  function sAnim(el, kf, ms, ease) {
    const left = sceneLeft();
    const a = el.animate(kf, { duration: Math.max(0, Math.min(ms * SCENE.k, left)), easing: ease || 'linear', fill: 'forwards' });
    if (left <= 0) a.finish();
    SCENE.anims.add(a);
    return a.finished.catch(() => {}).then(() => SCENE.anims.delete(a));
  }
  function fxLayer() {
    let fx = document.getElementById('fx');
    if (!fx) { fx = document.createElement('div'); fx.id = 'fx'; fx.setAttribute('aria-hidden', 'true'); document.body.append(fx); }
    return fx;
  }
  // Pixels thrown from a point (screen coordinates), falling as they go.
  function fxPixels(x, y, cols, n, spread) {
    const fx = document.createDocumentFragment();
    for (let i = 0; i < n; i++) {
      const e = document.createElement('span'); e.className = 'fx-px';
      const sz = i % 3 === 0 ? 8 : 4, a = Math.random() * Math.PI * 2, d = spread * (.5 + Math.random() * .7);
      e.style.cssText = `width:${sz}px;height:${sz}px;left:${Math.round(x / 2) * 2}px;top:${Math.round(y / 2) * 2}px;background:${cols[i % cols.length]}`;
      fx.append(e);
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d;
      e.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px,${dy - 10}px)`, opacity: 1, offset: .5 }, { transform: `translate(${dx * 1.3}px,${dy + 26}px)`, opacity: 0 }],
        { duration: 300 * animK(), easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove());
    }
    fxLayer().append(fx);
  }
  // A piece breaks: its sprite cut into a 4x4 of chunks that fly and fall; the piece itself is hidden.
  function fxShatter(piece) {
    const im = [...piece.querySelectorAll('.spr')].find(e => e.offsetWidth > 0);
    if (im) {
      const r = im.getBoundingClientRect(), n = 4, w = r.width / n, fx = document.createDocumentFragment(), mir = piece.classList.contains('mir');
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const e = document.createElement('span'); e.className = 'fx-chunk';
        const sx = mir ? n - 1 - i : i;
        e.style.cssText = `left:${r.left + i * w}px;top:${r.top + j * w}px;width:${Math.ceil(w)}px;height:${Math.ceil(w)}px;background-image:url(${im.src});background-size:${r.width}px ${r.height}px;background-position:${-sx * w}px ${-j * w}px${mir ? ';transform:scaleX(-1)' : ''}`;
        fx.append(e);
        const vx = (i - 1.5) * (14 + Math.random() * 16), vy = -30 - Math.random() * 30 + j * 6, kf = [];
        for (let k = 0; k <= 8; k++) { const t = k / 8; kf.push({ transform: `translate(${vx * t * 2}px,${vy * t * 2 + 140 * t * t}px)${mir ? ' scaleX(-1)' : ''}`, opacity: t < .6 ? 1 : 1 - (t - .6) / .4 }); }
        e.animate(kf, { duration: (360 + Math.random() * 100) * animK(), fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove());
      }
      fxLayer().append(fx);
    }
    piece.style.visibility = 'hidden';
  }
  function fxWord(x, y, text, cls) {
    const e = document.createElement('span'); e.className = 'fx-word ' + cls; e.textContent = text;
    e.style.left = Math.round(x) + 'px'; e.style.top = Math.round(y) + 'px'; fxLayer().append(e);
    // It drops onto the square in three frames, rises a little as it is read, and blinks out.
    const at = (y, sc) => ({ transform: `translate(-50%,${y}%) scale(${sc})` });
    e.animate([{ ...at(-50, 1.5), opacity: 1 }, { ...at(-50, 1.5), offset: .04 }, { ...at(-50, 1.22), offset: .045 }, { ...at(-50, 1.22), offset: .09 }, { ...at(-50, 1), offset: .095 },
      { ...at(-90, 1), opacity: 1, offset: .8 }, { opacity: 0, offset: .801 }, { opacity: 0, offset: .85 }, { opacity: 1, offset: .851 }, { opacity: 1, offset: .9 }, { opacity: 0, offset: .901 }, { ...at(-100, 1), opacity: 0 }],
      { duration: 900 * animK(), fill: 'forwards' }).finished.then(() => e.remove(), () => e.remove());
  }
  function fxShake(el, mag) {
    el.animate([
      { translate: `${-mag}px ${mag / 2}px` },
      { translate: `${mag / 2}px ${-mag / 4}px`, offset: .32 },
      { translate: `${-mag / 5}px 0`, offset: .66 },
      { translate: '0 0' },
    ], { duration: 150 * animK(), easing: 'ease-out' });
  }
  const rankWord = t => INFO[t].mover ? String(INFO[t].rank) : t === 'mine' ? 'Trap' : 'Book';
  /* The clash's badges (owner, 8 Dec 2026: the numbers "look really cheap and out of place"): each side's own badge from
   * its piece (js/skin.js rkl-*: your expedition's, the horrors' violet seal), large, its numeral drawn. Face 10 is a
   * trap's, 11 the book's, 12 bare (a rank past 9 is written over it). The text stays for reading aloud. */
  const badgeFace = t => INFO[t].mover ? INFO[t].rank : t === 'mine' ? 10 : 11;
  function clashBadge(who, t) {
    const pid = who === 'you' ? badgeId() : 'foe';
    return `<b class="${who}" data-base="${INFO[t].mover ? INFO[t].rank : 0}" style="--n:${badgeFace(t)};--rkl:var(--sk-rkl-${pid})">${rankWord(t)}</b>`;
  }
  function badgeShows(b, rank) {
    b.textContent = String(rank);
    b.style.setProperty('--n', rank > 9 || rank < 0 ? 12 : rank);
    if (rank > 9 || rank < 0) b.dataset.wide = ''; else delete b.dataset.wide;
  }
  // A rank's step in the clash: the number turns to the new rank (a pop), and the step's name hangs under it, the last
  // one replacing the one before.
  function clashStep(vs, b, st, rank, who) {
    if (!b) return;
    badgeShows(b, rank);
    b.classList.toggle('up', rank > (+b.dataset.base || 0));
    b.classList.toggle('down', rank < (+b.dataset.base || 0));
    b.animate([{ transform: 'translateY(-6px) scale(1.25)' }, { transform: 'translateY(2px) scale(.94)', offset: .5 }, { transform: 'none' }], { duration: 150 * SCENE.k, easing: 'steps(3)' });
    vs.querySelector(`.fx-step.${who}`)?.remove();
    const tag = document.createElement('span');
    tag.className = `fx-step ${who} ${st.n > 0 ? 'plus' : 'minus'}`;
    tag.innerHTML = `<b>${st.n > 0 ? '+' : '−'}${Math.abs(st.n)}</b>${st.icon ? spr(st.icon, '', '') : ''}<span>${esc(st.name)}${st.more ? ` <i>x${st.more}</i>` : ''}</span>`;
    const r = b.getBoundingClientRect(), v = vs.getBoundingClientRect();
    tag.style.left = Math.round(r.left + r.width / 2 - v.left) + 'px';
    vs.append(tag);
    tag.animate([{ translate: '-50% -8px', opacity: 0 }, { translate: '-50% 0', opacity: 1 }], { duration: 90 * SCENE.k, easing: 'steps(2)', fill: 'backwards' });
  }
  // What decided a clash beyond rank: a tag under the two ranks, in its owner's colour.
  function clashVerdict(vs, v) {
    vs.querySelector('.fx-step.you')?.remove(); vs.querySelector('.fx-step.foe')?.remove();
    const tag = document.createElement('span');
    tag.className = `fx-verdict ${v.owner === 'enemy' ? 'foe' : v.owner === 'player' ? 'you' : ''}`;
    tag.textContent = v.name;
    const n = vs.querySelectorAll('.fx-verdict').length;
    tag.style.setProperty('--n', n);
    vs.append(tag);
    tag.animate([{ scale: '1.6', opacity: 0 }, { scale: '.94', opacity: 1, offset: .6 }, { scale: '1' }], { duration: 120 * SCENE.k, easing: 'steps(3)', fill: 'backwards' });
  }

  /* The falls of a clash (js/fx.js). Who lost falls where the clash was, the defender's square (owner, 8 Dec 2026: an
   * attacker that ran across the board and died bled on the square it came from, not where the horror stood): a soldier
   * or a horror bleeds (tier 1 an ordinary fall, 2 an upset or a run of rules, 3 a master's fall, which also whitens the
   * window), a trap that goes off bursts in its floor's matter and the one it caught falls, a trap defused and the book
   * taken crumble without blood. The blood is thrown the way the blow went (back the way it came for an attacker that
   * loses). still: the scene was skipped; only what stays on the stone is left there. */
  const PAPER = ['#efe6cc', '#cfc19b', '#9c8a64'];
  function clashFalls(ev, pres, A, D, ang, still) {
    const FX = FD.FX, g = game();
    if (!FX || !ev.attack || !ev.from || !ev.to) return;
    const res = ev.attack.result, tier = pres && pres.tier === 'master' ? 3 : pres && (pres.tier === 'upset' || pres.tier === 'combo') ? 2 : 1;
    const floor = (run && run.act) || 1, k = SCENE.k || 1, turn = g ? g.turnCount : 0;
    const img = el => el && [...el.querySelectorAll('img.spr, img')].find(e => e.offsetWidth > 0);
    const fall = (el, type, at, a) => {
      const o = { el, img: img(el), r: at[0], c: at[1], ang: a, tier, k, turn, floor, mir: !!el && el.classList.contains('mir') };
      if (still) {
        if (type !== 'mine' && type !== 'banner') FX.addStain({ kind: 'blood', r: o.r, c: o.c, ang: a, tier, seed: 1 + Math.floor(Math.random() * 1e6), turn });
        return;
      }
      if (type === 'mine') FX.crumble(o);
      else if (type === 'banner') FX.crumble({ ...o, cols: PAPER });
      else FX.kill(o);
    };
    const attLost = res === 'defender' || res === 'both', defLost = res === 'attacker' || res === 'capture' || res === 'both';
    if (ev.attack.defType === 'mine' && attLost && !still) FX.trap({ r: ev.to[0], c: ev.to[1], floor, k });
    if (defLost) fall(D, ev.attack.defType, ev.to, ang);
    if (attLost) fall(A, ev.type, ev.to, ang + Math.PI);
    if (tier === 3 && !still) FX.flash(k);
    if (still) FX.drawStains();
  }
  /* The meters (js/fx.js meter): sanity lost chips glass off its tube, sanity gained rises into it, silver gained rolls
   * into the purse and silver spent drops out of it; a new state of mind is named on a tag over the tube. Only a change
   * seen on the HUD of the same descent (never the first sight of it). */
  let fxSeen = null;
  const GLASS = { lucid: '#e8e0c8', steady: '#a04fae', shaken: '#c23a40', broken: '#5a4a6a' };
  function fxMeters() {
    const bar = $('#sanbar');
    if (!run || run.mode !== 'run' || !bar) return;
    const now = { run, s: run.sanity, v: run.silver, mind: Run.mindOf(run) }, was = fxSeen;
    fxSeen = now;
    if (!was || was.run !== run || !FD.FX || !animK()) return;
    if (now.s !== was.s) FD.FX.meter({ kind: 'sanity', d: now.s - was.s, at: bar.querySelector('.fill') || bar, glass: GLASS[now.mind], k: animK(), seed: now.s });
    const purse = document.querySelector('.hud [data-tip="say:silver"] .spr, .hud [data-tip="say:silver"]');
    if (now.v !== was.v && purse) FD.FX.meter({ kind: 'silver', d: now.v - was.v, at: purse, k: animK(), seed: now.v });
    if (now.mind !== was.mind) {
      const r = bar.getBoundingClientRect(), tag = document.createElement('span');
      tag.className = 'fx-mind ' + now.mind; tag.textContent = MIND_WORD[now.mind];
      tag.style.left = Math.round(r.left + r.width / 2) + 'px'; tag.style.top = Math.round(r.bottom + 6) + 'px';
      fxLayer().append(tag);
      tag.animate([{ transform: 'translateX(-50%) scale(1.5)' }, { transform: 'translateX(-50%) scale(1.2)', offset: .04 }, { transform: 'translateX(-50%) scale(1)', offset: .08 },
        { transform: 'translateX(-50%)', opacity: 1, offset: .85 }, { opacity: 0, offset: .851 }, { opacity: 1, offset: .9 }, { transform: 'translateX(-50%)', opacity: 0, offset: .901 }],
      { duration: 1600 * animK(), fill: 'forwards' }).finished.then(() => tag.remove(), () => tag.remove());
    }
  }
  // Finds (js/fx.js deal): the cards of a reward, a find, a stair or a recruitment dealt as the screen opens, each rarity
  // louder than the last. Any press or key skips to the end (and still does what it does).
  const DEAL_SCREENS = ['reward', 'find', 'stair', 'recruit'];
  function fxDeal() {
    if (!FD.FX || !animK() || page !== 'run' || tab !== 'game' || !run || ui.lastFight || DEAL_SCREENS.indexOf(run.screen) < 0) return;
    const cards = [...document.querySelectorAll('#screen .card.offer:not(.sold)')];
    if (!cards.length) return;
    const words = [...document.querySelectorAll('#screen :is(h1, h2, .lede, button, .btn)')].filter(e => !e.closest('.card'));
    FD.FX.deal(cards, { k: animK(), words, shake: cards[0].parentElement, seed: cards.length * 7 + (run.seed | 0) });
  }
  // A master's waking (js/fx.js wake): the board dims, violet rings spread, the master rises from the floor in the
  // board's middle and its banner comes after. A lost fight: the board goes dark from its edges in, your soldiers fall
  // over one by one.
  function fxBoardTurns() {
    const board = $('.board'), k = animK();
    if (ui.woke && ui.woke.fx) {
      ui.woke.fx = false;
      const box = $('.wakecard .wakebox'), img = $('.wakecard .wake-head img.spr');
      if (FD.FX && board && k && FD.FX.wake({ board, img, floor: run && run.act, k, dur: 1.5 }) && box)
        box.animate([{ opacity: 0 }, { opacity: 0, offset: .99 }, { opacity: 1 }], { duration: 1150 * k });
    }
    if (ui.lostFx) {
      ui.lostFx = false;
      if (!FD.FX || !board || !k) return;
      FD.FX.defeat({ board, keep: $('.endcard'), k });
      const mine = [...board.querySelectorAll('.cell .piece.you > img.spr')];
      const st = 'steps(1, end)';   // whole frames: it rocks, then lies on its side
      mine.forEach((f, i) => f.animate([{ transform: 'none', easing: st }, { transform: 'translateX(4px)', offset: .2, easing: st }, { transform: 'translate(-30%, 4px) rotate(90deg)', offset: .4, easing: st }, { transform: 'translate(-30%, 4px) rotate(90deg)', filter: 'brightness(.6)' }],
        { duration: 1200 * k, delay: (400 + i * 90) * k, fill: 'forwards' }));
    }
  }
  /* Between fights (js/fx.js): a floor gone down (the old floor's matter falls over the window, the new floor's name,
   * the matter falls away below), a promotion (chevrons rise over what the screen says), a mutation (veins), a rite
   * read (its sigil drawn) and a pact sealed (a wax seal pressed). Only changes seen in the same descent. */
  let fxRunSeen = null;
  function fxRunMarks() {
    if (!run || run.mode !== 'run' || page !== 'run' || !run.army) return;
    const units = new Map(run.army.map(u => [u.uid, { type: u.type, muts: (u.quirks || []).filter(q => C.MUTATIONS && C.MUTATIONS[q]).length }]));
    const now = { run, act: run.act, units, pacts: (run.pacts || []).length, rites: (run.ritebook || []).length }, was = fxRunSeen;
    fxRunSeen = now;
    const k = animK();
    if (!was || was.run !== run || !FD.FX || !k || tab !== 'game') return;
    if (now.act > was.act) return fxDescent(was.act, now.act, k);
    const spot = $('#screen .screen-head .good, #screen .outcome') || $('#screen .screen-head h1');
    const rank = t => (INFO[t] && INFO[t].rank) || 0;
    let promoted = false, mutated = false;
    for (const [uid, u] of units) {
      const w = was.units.get(uid);
      if (!w) continue;
      if (w.type !== u.type && rank(u.type) > rank(w.type)) promoted = true;
      if (u.muts > w.muts) mutated = true;
    }
    if (promoted) FD.FX.promote({ el: spot, k });
    if (mutated) FD.FX.mutate({ el: spot, k, seed: now.units.size });
    if (now.rites > was.rites) FD.FX.sigil({ el: spot, k, seed: now.rites * 7 + 3 });
    if (now.pacts > was.pacts) {
      const item = C.PACTS[run.pacts[run.pacts.length - 1]], url = item && S && S.url(item.icon);
      const icon = url && Object.assign(new Image(), { src: url });
      const go = () => FD.FX.seal({ el: spot, icon, k });
      if (icon && !icon.complete) icon.decode().then(go, go); else go();
    }
  }
  function fxDescent(from, to, k) {
    const act = C.ACTS[to - 1], t = document.createElement('div');
    t.className = 'fx-title'; t.setAttribute('aria-hidden', 'true');
    t.innerHTML = `<b>Floor ${ROMAN[to - 1] || to}</b>${act ? `<span>${esc(act.name)}</span>` : ''}`;
    document.body.append(t);   // over the falling matter (#fxo), as #fx is under it
    FD.FX.descent({ from, to, k, hold: .9 });
    // The title: wiped open from its middle once the window is covered, held, wiped shut as the matter falls away.
    const ins = v => `inset(0 ${v}% 0 ${v}%)`, at = [[0, 50], [.26, 50], [.29, 30], [.32, 16], [.35, 0], [.58, 0], [.61, 22], [.64, 40], [.67, 50], [1, 50]];
    t.animate(at.map(([offset, v]) => ({ offset, clipPath: ins(v), easing: 'steps(1, end)' })), { duration: 2000 * k, fill: 'forwards' })
      .finished.then(() => t.remove(), () => t.remove());
  }
  // The fight's stains: kept for the fight and drawn again with the board; a new fight's stone is clean, and blood two
  // turns old is drawn dry.
  function fxStains() {
    const g = game();
    if (FD.FX && g && run && run.fight && $('.board')) FD.FX.stains(g, g.turnCount);
  }

  // The scene's own steps at full speed (lunge, contact, a hidden piece turning, the ranks, the hold, the landing).
  function sceneLength(ev, dragged) {
    const unseen = ev.side === 'player' ? !ev.attack.defWasRevealed : !ev.wasRevealed, r = ev.attack.result;
    return (dragged ? 68 : 90) + 25 + (unseen ? 88 : 0) + 65 + (unseen ? 110 : 72)
      + (r === 'attacker' || r === 'capture' ? 115 : r === 'withdrew' || r === 'held' ? 125 : r === 'defender' ? 100 : 0);
  }
  function playClash(ev, pres) {
    const k = pres ? pres.k : animK();
    if (!k || fightInspector() || !ev.from || !ev.to || !ev.attack) return null;
    const board = document.querySelector('.board');
    const cell = (rc) => board && board.querySelector(`.cell[data-r="${rc[0]}"][data-c="${rc[1]}"]`);
    const ca = cell(ev.from), cd = cell(ev.to);
    const A = ca && ca.querySelector('.piece'), D = cd && cd.querySelector('.piece');
    if (!A || !D) return null;
    const def = byId(ev.attack.defenderId), att = byId(ev.pieceId);
    if (!def || !att) return null;
    // Presentation pace: the scene plays in its tier's time (a master's fall in 1000 ms, then a moment before the end
    // card). The motion keeps near its own speed (at most a third slower); the rest of the time is the hold on both
    // ranks, so a longer clash is one that can be read, not one that drags.
    // The ranks' steps and what decided it (sigOf) are told at their own pace, inside the scene's time and on top of it.
    const S = pres && pres.sig, told = S ? S.clash : 0;
    const want = pres ? (pres.tier === 'master' ? PACE.masterScene : pres.ms - told) : 0, base = sceneLength(ev, A.classList.contains('carried'));
    const scale = want ? Math.min(want / base, 1.35) : 1, hold = want ? Math.max(0, want - base * scale) / scale : 0, t0 = performance.now();
    return (async () => {
      SCENE.skip = false; SCENE.k = k * scale;
      SCENE.deadline = want ? t0 + (want + told) * k : Infinity;
      const done = { ids: [att.id, def.id] };
      const skipped = () => { clashSound(ev); clashFalls(ev, pres, A, D, Math.atan2(dy, dx), true); return done; };
      const res = ev.attack.result, s = cd.offsetWidth;
      const dx = (ev.to[1] - ev.from[1]) * s, dy = (ev.to[0] - ev.from[0]) * s, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const housing = board.closest('.housing') || board;
      // The scene temporarily edits the two pieces and the attacker's stacking order.
      ca.dataset.clashScene = cd.dataset.clashScene = '';
      const dragged = A.classList.contains('carried');
      A.classList.remove('carried', 'flip', 'arrive', 'slide');
      A.classList.add('acting');
      A.style.zIndex = 30; ca.style.zIndex = 30;
      const p2 = `translate(${-ux * 8}px,${-uy * 8 - 8}px)`, p3 = `translate(${dx - ux * s * .5}px,${dy - uy * s * .5 - 4}px)`;
      // Lift and draw back, then lunge: one motion (a dragged piece was already in the air: it only lunges).
      if (dragged) await sAnim(A, [{ transform: 'none' }, { transform: p3 }], 68, 'cubic-bezier(.5,0,1,.7)');
      else await sAnim(A, [{ transform: 'none', easing: 'cubic-bezier(.2,.9,.3,1)' }, { transform: p2, offset: .5, easing: 'cubic-bezier(.7,0,1,.6)' }, { transform: p3 }], 90);
      if (SCENE.skip) return skipped();
      // Contact: a white frame, held for a beat.
      const ra = cd.getBoundingClientRect(), mx = ra.left + ra.width / 2 - ux * s * .5, my = ra.top + ra.height / 2 - uy * s * .5;
      const sprites = [...A.querySelectorAll('.spr'), ...D.querySelectorAll('.spr')];
      sprites.forEach(e => { e.style.filter = 'brightness(0) invert(1)'; });
      SND.play(vaulting && ev.side === 'player' ? 'exp-watch-vault' : 'clash-begin');
      await sWait(25);
      sprites.forEach(e => { e.style.filter = ''; });
      if (SCENE.skip) return skipped();
      // A feat lands harder (a little); an ordinary contact only nudges the board.
      const feat = S && S.feats.length ? S.feats[0].kind : null;
      fxShake(housing, feat ? 4 : 3);
      FD.FX && FD.FX.blow(mx, my, feat ? 3 : 2, SCENE.k);
      // A hidden piece turns over.
      const turn = async (el, p, type) => {
        await sAnim(el, [{ scale: '1 1' }, { scale: '0 1' }], 36, 'ease-in');
        if (SCENE.skip) return;
        el.className = el.className.replace(/\b(hidden|deduced|unveiled)\b/g, '');
        el.innerHTML = stand() + pieceSpr(p.owner, type === p.type ? p : { type }) + (INFO[type].mover ? rkMark(INFO[type].rank) : '');
        await sAnim(el, [{ scale: '0 1' }, { scale: '1.15 1', offset: .7 }, { scale: '1 1' }], 52, 'ease-out');
      };
      const unseen = ev.side === 'player' ? !ev.attack.defWasRevealed : !ev.wasRevealed;
      if (ev.side === 'player' && unseen) await turn(D, def, ev.attack.defType);
      else if (ev.side === 'enemy' && unseen) await turn(A, att, ev.type);
      if (SCENE.skip) return skipped();
      // Both ranks as their badges, large: each lifts off its piece's corner and flies above the two squares, yours on
      // the left and theirs on the right, where they meet with a knock.
      const mine = ev.side === 'player', yT = mine ? ev.type : ev.attack.defType, tT = mine ? ev.attack.defType : ev.type;
      const vs = document.createElement('div'); vs.className = 'fx-vs';
      vs.innerHTML = clashBadge('you', yT) + clashBadge('foe', tT);
      const top = Math.min(ra.top, ra.top - uy * s);
      vs.style.left = Math.round(Math.min(innerWidth - 110, Math.max(110, mx))) + 'px'; vs.style.top = Math.round(Math.max(60, top - 10)) + 'px';
      fxLayer().append(vs);
      const bs0 = vs.querySelectorAll(':scope > b');
      [[bs0[0], mine ? A : D], [bs0[1], mine ? D : A]].forEach(([b, el]) => {
        const from = el.querySelector('.rk') || el, f = from.getBoundingClientRect(), t = b.getBoundingClientRect();
        if (from.classList.contains('rk')) from.style.visibility = 'hidden';
        const k = from === el ? .5 : Math.min(1, f.width / t.width);
        const fx = f.left + f.width / 2, fy = from === el ? f.top + f.height * .7 : f.top + f.height / 2;
        b.animate([{ transform: `translate(${Math.round(fx - t.left - t.width / 2)}px,${Math.round(fy - t.top - t.height / 2)}px) scale(${k})` },
          { transform: 'translateY(-10px) scale(1.08)', offset: .75 }, { transform: 'none' }], { duration: 65 * SCENE.k, easing: 'steps(5, end)', fill: 'backwards' });
      });
      await sAnim(vs, [{ opacity: .99 }, { opacity: 1 }], 65);
      if (!SCENE.skip) {
        bs0[0].animate([{ translate: '0 0' }, { translate: '6px 0' }, { translate: '0 0' }], { duration: 70 * SCENE.k, easing: 'steps(3)' });
        bs0[1].animate([{ translate: '0 0' }, { translate: '-6px 0' }, { translate: '0 0' }], { duration: 70 * SCENE.k, easing: 'steps(3)' });
        const v = vs.getBoundingClientRect();
        FD.FX && FD.FX.blow(v.left + v.width / 2, v.top + v.height / 2, 1, SCENE.k);
      }
      await sWait(unseen ? 110 : 72);
      if (SCENE.skip) { vs.remove(); return skipped(); }
      // The ranks it was fought at: each named step ticks its side's number, its name under it, quicker as they come;
      // then what decided it beyond rank. Each relic of yours behind a step lights on the bar above as it is named.
      const bs = vs.querySelectorAll(':scope > b');
      if (S && S.ranks) {
        let i = 0, link = S.chainFrom;
        for (const who of S.ranks.first === 'you' ? ['you', 'foe'] : ['foe', 'you']) {
          const x = S.ranks[who];
          if (!x) continue;
          let r = x.base;
          for (let j = 0; j < x.steps.length; j++) {
            const st = x.steps[j];
            r = j === x.steps.length - 1 ? x.rank : Math.max(1, r + st.n);
            clashStep(vs, bs[who === 'you' ? 0 : 1], st, r, who);
            // A support or a backstab is its own sound (the support said here, not after); any other step its rank's tick.
            const named = st.n > 0 && (st.by === 'support' ? 'clash-support' : st.by === 'backstab' ? (run && run.startId === 'burglars' && who === 'you' ? 'exp-burg-backstab' : 'clash-backstab') : null);
            cheer(named || (st.n > 0 ? 'clash-rank-up' : 'clash-rank-down'), named ? { again: true } : { n: i + 1, again: true });
            sigGlint(st.relics, SCENE.k);
            // Your chain climbs with it (its bell is the step's own tick here).
            if (who === 'you') { link += st.by ? 1 : st.more || 1; if (link >= 2) sigChain(link, S.turn, SCENE.k); }
            await sWait(sigStep(i++, st) / scale);
            if (SCENE.skip) { vs.remove(); return skipped(); }
          }
        }
      }
      for (const v of (S && S.verdict) || []) {
        clashVerdict(vs, v);
        cheer(v.id === 'formation' ? 'exp-army-formation' : v.id === 'pack' ? 'exp-kennel-pack' : 'clash-verdict', { again: true });
        sigGlint(v.relics, SCENE.k);
        await sWait(SIG.verdict / scale);
        if (SCENE.skip) { vs.remove(); return skipped(); }
      }
      await sWait(hold);
      if (SCENE.skip) { vs.remove(); return skipped(); }
      const yLost = mine ? (res === 'defender' || res === 'both') : (res === 'attacker' || res === 'capture' || res === 'both');
      const tLost = mine ? (res === 'attacker' || res === 'capture' || res === 'both') : (res === 'defender' || res === 'both');
      for (const [b, lost] of [[bs[0], yLost], [bs[1], tLost]]) {
        if (!b) continue;
        if (lost) {
          const k = document.createElement('i'); k.className = 'crack'; b.append(k);
          b.animate([{ transform: 'none', opacity: 1, filter: 'brightness(1.7)' }, { transform: 'none', opacity: 1, filter: 'none', offset: .1 },
            { transform: 'translateY(6px) rotate(-4deg)', opacity: 1, offset: .4 }, { transform: 'translateY(14px) rotate(-8deg)', opacity: 0, offset: .55 },
            { transform: 'translateY(20px) rotate(-10deg)', opacity: 1, offset: .7 }, { transform: 'translateY(28px) rotate(-12deg)', opacity: 0 }],
          { duration: 300 * SCENE.k, easing: 'steps(8, end)', fill: 'forwards' });
        } else b.animate([{ transform: 'none' }, { transform: 'translateY(-8px) scale(1.12)', offset: .4 }, { transform: 'translateY(-4px) scale(1.06)' }], { duration: 160 * SCENE.k, easing: 'steps(4, end)', fill: 'forwards' });
      }
      vs.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 240 * SCENE.k, duration: 100 * SCENE.k, easing: 'steps(3, end)', fill: 'forwards' })
        .finished.then(() => vs.remove(), () => vs.remove());
      // The loser falls: it flashes and sinks, or (a good kill, a master's fall) breaks apart; blood stays on the stone
      // for the fight (js/fx.js). A trap bursts in its floor's matter; a trap defused and the book taken crumble.
      clashFalls(ev, pres, A, D, Math.atan2(dy, dx));
      clashSound(ev);
      const { word, cls } = clashWord(ev);
      fxWord(mx, my, word, cls);
      fxShake(housing, feat ? 3 : 2);
      if (res === 'attacker' || res === 'capture') {
        await sAnim(A, [{ transform: p3, easing: 'cubic-bezier(.3,.8,.5,1)' }, { transform: `translate(${dx}px,${dy - 6}px)`, offset: .45, easing: 'ease-in' },
          { transform: `translate(${dx}px,${dy}px) scale(1.1,.88)`, offset: .75, easing: 'ease-out' }, { transform: `translate(${dx}px,${dy}px)` }], 115);
        if (!SCENE.skip) fxPixels(ra.left + ra.width / 2, ra.top + ra.height * .84, ['#857b6c', '#5c4e3c'], 6, s * .3);
      } else if (res === 'withdrew' || res === 'held') {
        await sAnim(A, [{ transform: p3 }, { transform: 'translate(0,-6px)' }, { transform: 'none' }], 125, 'cubic-bezier(.3,1.4,.6,1)');
      } else if (res === 'defender') {
        await sAnim(D, [{ transform: 'none' }, { transform: 'translateY(-6px)' }, { transform: 'none' }], 100, 'ease-out');
      }
      if (SCENE.skip) vs.remove();
      return done;
    })();
  }

  /* A slide kicks up dust near the landing. Look up the cell again if the board redrew mid-flight. A run of two
   * squares or more leaves its ghost on each square it crossed (js/fx.js trail). */
  function landDust(slide) {
    const n = Math.max(Math.abs(slide.dr), Math.abs(slide.dc));
    if (FD.FX && n >= 2 && animK()) requestAnimationFrame(() => {
      const el = $(`.board .cell[data-r="${slide.r}"][data-c="${slide.c}"]`), img = shownImg(el && el.querySelector('.piece'));
      if (!img) return;
      const sr = Math.sign(slide.dr), sc = Math.sign(slide.dc), w = el.getBoundingClientRect().width;
      FD.FX.trail({ img, c2: w, dur: slide.duration, path: Array.from({ length: n }, (_, i) => [sc * (i + 1), sr * (i + 1)]) });
    });
    setTimeout(() => {
      if (ui.slide !== slide || ui.scene || !animK()) return;
      const el = $(`.board .cell[data-r="${slide.r}"][data-c="${slide.c}"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      fxPixels(r.left + r.width / 2, r.top + r.height * .86, ['#857b6c', '#5c4e3c', '#9c8a64'], 5, r.width * .28);
    }, Math.max(0, slide.start + slide.duration * .8 - performance.now()));
  }
  /* Offer cards float a little, each at its own phase (kept across redraws by the clock), and tilt toward the
   * pointer (bindCards). A few degrees of rotation, for cards only (ART_DIRECTION.md, Motion). */
  function floatCards() {
    if (!animK()) return;
    const now = performance.now();
    document.querySelectorAll('.card.offer:not(.sold)').forEach((el, i) => {
      el.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -4px', rotate: (i % 2 ? -.5 : .5) + 'deg' }, { translate: '0 0', rotate: '0deg' }],
        { duration: 3200, iterations: Infinity, easing: 'ease-in-out', delay: -((now + i * 1100) % 3200) });
    });
  }
  let hotCard = null;
  function tiltCard(e) {
    const card = animK() && e.pointerType !== 'touch' && e.target.isConnected && e.target.closest('.card.offer:not(.sold)');
    if (hotCard && hotCard !== card) { hotCard.classList.remove('hot'); hotCard.style.transform = ''; hotCard = null; }
    if (!card) return;
    if (hotCard !== card) cheer('ui-card-hover');
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    hotCard = card; card.classList.add('hot');
    card.style.transform = `perspective(700px) translateY(-8px) rotateX(${(-y * 10).toFixed(1)}deg) rotateY(${(x * 12).toFixed(1)}deg)`;
  }

  function floatSanity(d, anchor, snd) {
    if (!d || !run || run.mode !== 'run') return;
    if (snd !== false) SND.play(snd || sanitySound(d));
    setTimeout(() => {
      const bar = $('#sanbar');
      if (!bar) return;
      bar.classList.remove('hit'); void bar.offsetWidth; bar.classList.add('hit');
      if (!animK()) return;
      const source = anchor && $(anchor);
      const r = (source || bar).getBoundingClientRect();
      const el = document.createElement('div');
      el.className = 'floater ' + (d < 0 ? (source ? 'sanity-loss' : 'eldt') : 'good');
      el.textContent = (d > 0 ? '+' : '') + d + (source && d < 0 ? '' : ' sanity');
      el.style.left = Math.max(8, r.left + r.width / 2 - (source && d < 0 ? 12 : 50)) + 'px';
      el.style.top = (source && d < 0 ? r.top + r.height / 3 : r.bottom + 4) + 'px';
      document.body.append(el);
      setTimeout(() => el.remove(), 1300);
    }, 30);
  }
  function floatFightSanity(ev) {
    let rest = ev.sanityLoss || 0;
    if (!rest) return;
    const cellAt = (r, c) => `.cell[data-r="${r}"][data-c="${c}"]`;
    for (const toll of ev.toll || []) {
      const p = ev.casualties?.find(x => x.id === toll.id) || byId(toll.id);
      if (!p) continue;
      floatSanity(-toll.n, cellAt(p.r, p.c), 'san-toll');
      rest -= toll.n;
    }
    if (ev.stare) for (const e of ev.fired || []) {
      if (e.rule !== 'stare' || e.side !== 'player') continue;
      floatSanity(-C.SANITY.stare, cellAt(...e.data.at), 'san-stare');
      rest -= C.SANITY.stare;
    }
    if (ev.wakeSanity) {
      floatSanity(-ev.wakeSanity, '.fight-info.boss .fight-id');
      rest -= ev.wakeSanity;
    }
    if (rest > 0) floatSanity(-rest);
  }

  /* ---------- Rendering: shell ---------- */
  let screenKey = '', enterTimer = 0, mountedFight = null;
  const FIGHT_PANELS = {
    hud: '.hud', info: '.fight-info', actions: '.fight-acts', you: '.armycol.you', foe: '.armycol.foe',
    motes: '.bmotes', wake: '.wakecard', end: '.endcard', ctx: '.ctx-acts',
  };
  function updateFight(root, hud, model, parts) {
    const old = mountedFight?.game === model.game ? mountedFight : null;
    const panels = model.panels = { ...parts, hud };
    const { cols, rows } = model.game;
    const arena = inLineup() ? 'arena lu' : 'arena';
    if (!old) {
      root.innerHTML = `${hud}<div class="fight">
        <section class="${arena}" aria-label="Board" style="--cols:${cols};--rows:${rows}"><div class="arena-in">
          <div class="fight-rail player">${panels.info}${panels.you}</div>
          <div class="stage"><div class="housing" style="--cols:${cols};--rows:${rows}">
            <div class="board" role="grid" aria-label="Battle board" tabindex="0"></div>${panels.motes}${panels.ctx || ''}${panels.wake}${panels.end}
          </div></div>
          <div class="fight-rail enemy">${panels.actions}${panels.foe}</div>
        </div></section>
      </div>`;
      warmEnemyWorker(run.fight);
    } else {
      const section = root.querySelector('.arena');
      if (section.className !== arena) section.className = arena;
      for (const [name, selector] of Object.entries(FIGHT_PANELS)) {
        const html = panels[name];
        if (html === old.panels[name]) continue;
        const panel = root.querySelector(selector);
        if (panel) panel.outerHTML = html;
        else if (html) root.querySelector('.housing').insertAdjacentHTML('beforeend', html);
      }
    }
    patchBoard(root.querySelector('.board'), model, old);
    mountedFight = model;
  }

  function patchBoard(board, model, old) {
    const { cells, rims, lamp, files, ranks, wireOverlay, game: g } = model;
    board.className = `board c${g.cols}${settings.frames ? '' : ' figs'}`;
    if (!old) {
      board.style.cssText = `--cols:${g.cols};--rows:${g.rows}`;
      board.innerHTML = cells.map(({ classes, style, r, c, label, inner }) =>
        `<div id="square-${r}-${c}" class="${classes}" style="${style}" data-act="cell" data-r="${r}" data-c="${c}" role="gridcell" aria-label="${esc(label)}">${inner}</div>`
      ).join('') + `<div class="coords files" aria-hidden="true">${files}</div><div class="coords ranks" aria-hidden="true">${ranks}</div>`;
      model.nodes = [...board.querySelectorAll('.cell')];
    } else {
      model.nodes = old.nodes;
      cells.forEach(({ classes, style, label, inner, key }, i) => {
        const prev = old.cells[i], cell = model.nodes[i], scened = cell.hasAttribute('data-clash-scene');
        if (prev.classes !== classes) cell.className = classes;
        if (scened || prev.style !== style) cell.style.cssText = style;
        if (prev.label !== label) cell.setAttribute('aria-label', label);
        if (scened || (prev.key !== key && !keepsSlideSprite(cell, inner))) {
          cell.innerHTML = inner;
          // A hidden horror's pencil marks, changed: written in, left to right (docs/UI_DIRECTIONS.md section 7).
          if (animK() && marksOf(inner) && marksOf(inner) !== marksOf(prev.inner)) cell.querySelector('.marks')?.classList.add('writing');
        }
        if (scened) cell.removeAttribute('data-clash-scene');
      });
    }
    if (old?.lamp !== lamp) {
      board.querySelector('canvas.lamp')?.remove();
      if (lamp) board.insertAdjacentHTML('afterbegin', lamp);
    }
    if (old?.wireOverlay !== wireOverlay) {
      board.querySelector('.watch-wire-overlay')?.remove();
      if (wireOverlay) board.insertAdjacentHTML('beforeend', wireOverlay);
    }
    if (old?.rims !== rims) {
      board.querySelectorAll('.rim').forEach(el => el.remove());
      board.querySelector('.coords').insertAdjacentHTML('beforebegin', rims);
    }
  }
  const marksOf = html => { const i = html ? html.indexOf('<span class="marks">') : -1; return i < 0 ? '' : html.slice(i, html.indexOf('</span></span>', i)); };
  let landedSprite = null;   // a long slide's sprite that landed before the full redraw came (the animationend handler)
  function keepsSlideSprite(cell, html) {
    const sprite = ui.slide?.sprite || landedSprite;
    if (sprite?.parentNode !== cell || cell.childNodes.length !== 1) return false;
    const fragment = document.createElement('template');
    fragment.innerHTML = html;
    const next = fragment.content.firstElementChild;
    if (fragment.content.childNodes.length !== 1 || !next) return false;
    if (!next.classList.contains('slide')) {
      // Presentation pace: a quiet slide is short enough to land before the full redraw. The landed sprite stays, made
      // the same as the redraw's (classes, style, figure), so the piece that moved is still the one on its square.
      // It stays through the redraws after (the turn coming back chooses it again) until its square shows anything else.
      if (sprite !== landedSprite || !next.classList.contains('piece')) { if (sprite === landedSprite) landedSprite = null; return false; }
      sprite.closest('.cell')?.classList.remove('sliding');
      sprite.className = next.className;
      sprite.style.cssText = next.style.cssText;
      if (sprite.innerHTML !== next.innerHTML) sprite.innerHTML = next.innerHTML;
      return true;
    }
    // Keep the running animation if the full redraw wants the same figure and no other content on this square.
    next.style.setProperty('--slide-delay', sprite.style.getPropertyValue('--slide-delay'));
    return next.className === sprite.className && next.style.cssText === sprite.style.cssText && next.innerHTML === sprite.innerHTML;
  }
  // Selecting a piece changes its highlights and the turn caption. The armies, actions and save stay in place.
  function renderBattleSelection() {
    if (ui.scene) return;
    const board = $('.board'), old = mountedFight;
    if (!board || old?.game !== game()) return render(false);
    if (ui.slide?.start != null && performance.now() >= ui.slide.start + ui.slide.duration) ui.slide = null;
    const model = renderBoard();
    model.panels = old.panels;
    patchBoard(board, model, old);
    // Interaction: the chosen soldier's contextual actions follow the selection.
    const ctx = ctxPanel();
    if (ctx !== (old.panels.ctx || '')) {
      model.panels = Object.assign({}, old.panels, { ctx });
      const panel = $('.ctx-acts');
      if (panel) panel.outerHTML = ctx;
      else if (ctx) $('.housing').insertAdjacentHTML('beforeend', ctx);
      assignKeys();
    }
    mountedFight = model;
    paintBoardCursor();
    labelTips();
    updateFightStatus();
    refreshTip();
    gratDodge();   // Gratification: no word stays over the chosen soldier's plates
  }
  function render(persist = true) {
    checkIdle();   // the idle loops held for a thought that is no longer theirs to think
    if (ui.scene) return;   // the board holds still while a clash plays; the scene's end redraws it
    if (page === 'run' && run && run.fight && !ui.lastFight) settleSel();   // Interaction: the kept soldier, or nothing lit
    hideAbility();
    if (ui.slide && (!animK() || (ui.slide.start != null && performance.now() >= ui.slide.start + ui.slide.duration))) {
      if (ui.slide.sprite) landedSprite = ui.slide.sprite;   // landed by the clock: kept by the redraw (keepsSlideSprite)
      ui.slide = null;
    }
    cancelWheelDrag();
    const root = $('#screen');
    const active = document.activeElement;
    const armyFocused = active?.closest('.army-view') ? active : null;
    const actionFocused = active?.matches('.fight-acts button[data-act]') ? active : null;
    const actionScroll = $('#fight-action-extra:not([hidden])')?.scrollTop;
    const oldLineup = root.querySelector('.arena.lu');
    const lineupScroll = oldLineup ? ['you', 'foe'].map(side => oldLineup.querySelector(`.armycol.${side}`).scrollTop) : [];
    const focusedRoom = document.activeElement?.matches('[data-act="node"]') ? document.activeElement.dataset.id : null;
    let html = '', boardModel = null, fightPanels = null;
    if (page === 'starts') {
      if (!$('#expedition-status')) announceExpedition('');
      html = renderStarts();
    }
    else if (page === 'title' || !run) html = renderTitle();
    else {
      if (run.mode === 'run') html += renderHud();
      else html += `<header class="box hud"><div class="act">Quick skirmish<small>One fight, no descent</small></div><div></div><div class="menu"><button type="button" class="btn ghost" data-act="howto">Rules</button><button type="button" class="btn ghost" data-act="menu">Menu</button></div></header>`;
      if (tab === 'army' && run.mode === 'run') html += renderArmy();
      else if (ui.lastFight || run.screen === 'fight') {
        fightPanels = renderFight();
        boardModel = renderBoard();
      }
      else if (run.screen === 'map') html += renderMap();
      else if (run.screen === 'reward') html += renderReward();
      else if (run.screen === 'find') html += renderFind();
      else if (run.screen === 'recruit') html += renderRecruit();
      else if (run.screen === 'shop') html += renderShop();
      else if (run.screen === 'reading') html += renderReading();
      else if (run.screen === 'camp') html += renderCamp();
      else if (run.screen === 'stair') html += renderStair();
      else if (run.screen === 'pact-stair') html += renderPactStair();
      else if (run.screen === 'tithe') html += renderTithe();
      else if (run.screen === 'event') html += renderEvent();
      else if (run.screen === 'over') html += renderOver();
    }
    hotCard = null;
    if (boardModel) updateFight(root, html, boardModel, fightPanels);
    else { mountedFight = null; root.innerHTML = html; }
    if (lineupScroll.length && boardModel && inLineup()) ['you', 'foe'].forEach((side, i) => { $(`.armycol.${side}`).scrollTop = lineupScroll[i]; });
    paintBoardCursor();
    // A new screen arrives with a short rise. Ordinary redraws don't replay the entrance.
    const key = `${page}:${run ? run.screen : ''}:${ui.lastFight ? 'f' : ''}:${tab}`;
    const changed = key !== screenKey, wasKey = screenKey;
    if (changed) {
      screenKey = key;
      root.classList.add('enter');
      clearTimeout(enterTimer); enterTimer = setTimeout(() => root.classList.remove('enter'), 240);
    } else root.classList.remove('enter');
    floatCards();
    drawLamp();
    fxStains();
    if (changed) fxDeal();
    if (changed) screenSound(wasKey);
    floorSound(); boonSound();
    fxMeters();
    fxBoardTurns();
    fxRunMarks();
    document.body.classList.toggle('anim-quick', settings.anim === 'quick');
    document.body.classList.toggle('anim-off', settings.anim === 'off');
    document.body.classList.toggle('anim-cinema', settings.anim === 'cinema');
    document.body.classList.toggle('madness', mad());
    document.body.classList.toggle('infight', page === 'run' && !!run && tab === 'game' && (!!ui.lastFight || run.screen === 'fight'));
    // The map and the board fill the window; the other panels fit round them.
    document.body.classList.toggle('fit', page === 'run' && !!run && !(tab === 'army' && run.mode === 'run') && (!!ui.lastFight || run.screen === 'fight' || run.screen === 'map'));
    labelTips();
    renderModal();
    restrictedStacks();
    renderNotepad();
    drawPaths();
    assignKeys();
    if (persist) saveRun();
    if (boardModel) updateFightStatus();
    else announceFightStatus('');
    const guidance = $('#fight-guidance-live'), prompt = boardModel && !modal ? $('.fight-acts .action-prompt')?.textContent || '' : '';
    if (guidance.textContent !== prompt) guidance.textContent = prompt;
    refreshTip();
    if (!modal && tab === 'game') {
      const expanded = $('#fight-action-extra:not([hidden])');
      if (expanded && actionScroll != null) expanded.scrollTop = actionScroll;
      if (actionFocused && !actionFocused.isConnected && boardModel) {
        const next = [...document.querySelectorAll('.fight-acts button[data-act]:not(:disabled)')].find(el =>
          el.dataset.act === actionFocused.dataset.act && el.dataset.id === actionFocused.dataset.id && !el.closest('[hidden]'));
        const target = next || $('[data-act="fight-actions"]') || $('[data-act="rulesin"]');
        target?.focus({ preventScroll: true });
      }
      if (page === 'run' && run.screen === 'map' && !ui.lastFight && (changed || focusedRoom)) focusMapRoom(focusedRoom);
      if (changed && ui.lastFight && ui.showEnd && ui.kbd) $('.endcard [data-act="continue-fight"]')?.focus({ preventScroll: true });
      if (changed && run?.screen === 'reward' && !ui.lastFight) $('.spoils [data-act="reward"]:not(:disabled)')?.focus({ preventScroll: true });
    }
    if (!modal && armyFocused && tab === 'army') restoreArmyControl(armyFocused);
    SND.setMenu(page !== 'run');   // the menu loop plays on every page before a descent
    SND.music(...floorMusic());
    if (boardModel) gratDodge();   // Gratification: no word stays over the chosen soldier's plates
  }
  // The floor music for where the player is (js/audio.js, FD.Audio.music): the floor's theme on its map and rooms,
  // risen a level in a fight and two in a master's; none in the menus or on a descent's end screen.
  function floorMusic() {
    if (page !== 'run' || !run || run.screen === 'over') return [null, 0];
    const floor = Math.max(1, Math.min(6, run.act || 1));
    if (run.screen !== 'fight' || !run.fight) return [floor, 0];
    return [floor, run.fight.kind === 'boss' ? 2 : 1];
  }
  // What the main tab is called on each screen.
  const SCREEN_TAB = { stair: 'Stair', 'pact-stair': 'Stair', tithe: 'Stair', fight: 'Fight', map: 'Map', reward: 'Spoils', recruit: 'Recruit', shop: 'Trader', reading: 'Reading Room', camp: 'Rest', event: 'Event', over: 'Descent' };
  function tabsHtml() {
    const main = ui.lastFight ? 'Fight' : SCREEN_TAB[run.screen] || 'Map';
    if (ui.lastFight || run.screen === 'fight') {
      const id = tab === 'army' ? 'game' : 'army';
      const label = id === 'army' ? 'Army overview' : (Run.canEditLineup(run) || inLineup() ? 'Back to Arrange' : 'Back to fight');
      return `<div class="battle-view-tools"><button type="button" class="btn ghost small" data-act="tab" data-id="${id}">${label}</button></div>`;
    }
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
    // The tube (docs/SANITY.md 14): brass notches at the Lucid line (three quarters, never under lucidMin) and a quarter;
    // its glass by the state of mind: bone-white Lucid, violet Steady, red Shaken, empty and cracked Broken.
    const mind = Run.mindOf(run), lucidAt = Math.min(1, Math.max(C.SANITY.lucid, C.SANITY.lucidMin / Math.max(1, run.maxSanity)));
    const haunt = run.haunts > 0 ? `<span class="haunt-plaque${settings.anim === 'off' ? ' still' : ''}" data-tip="say:haunts" tabindex="0" aria-label="${run.haunts} Haunts">${spr('i_haunt', '', '')}${run.haunts > 1 ? `<span>${run.haunts}</span>` : ''}</span>` : '';
    const pactSeals = Object.entries(C.relicCounts(run.pacts || [])).map(([id, n]) => {
      const item = C.PACTS[id];
      return item ? `<button type="button" class="relic-btn pact-seal" data-act="pact" data-id="${id}" aria-label="${esc(item.name)}. ${n * item.upkeep} sanity upkeep.">${spr(item.icon, '', '')}${countPlq(n, n)}<span class="pact-due">${n * item.upkeep}</span></button>` : '';
    }).join('');
    const counts = C.relicCounts(run.relics);
    const relics =
      Object.entries(counts).map(([id, held]) => {
        const r = C.RELICS[id], eff = C.effCount(run.relics, id);
        return `<button type="button" class="relic-btn" data-act="relic" data-id="${id}" data-tip="relic:${id}" aria-label="${esc(r.name + (eff > 1 ? `: ${heldWords(id, held, eff)}` : ''))}">${spr(r.icon, '', '◆')}${countPlq(eff, held)}</button>`;
      }).join('');
    const notch = (x, cls) => `<span class="notch ${cls}" style="left:${(x * 100).toFixed(1)}%"></span>`;
    const salvage = Run.startOf(run).run.salvage ? (run.fight?.game?.memo?.player?.trapBag ?? run.trapParts ?? 0) : null;
    return `<header class="box hud tabbed">
      <div class="act">Floor ${ROMAN[run.act - 1]}${run.terror ? ` <button type="button" class="terror-tag" data-act="terror-list" data-tip="note:The Terrors in force this descent.">Terror ${run.terror}</button>` : ''}<small>${esc(act.name)}</small></div>
      <div class="stats">
        <button type="button" class="stat sanbar mind-${mind} ${frac < C.SANITY.shaken ? 'low' : ''}" id="sanbar" data-act="sanity" data-tip="say:sanity" aria-label="Sanity ${run.sanity} of ${run.maxSanity}, ${MIND_WORD[mind]}">
          ${spr('i_sanity', '', '✦')}<span class="track"><span class="fill" style="width:${(frac * 100).toFixed(1)}%"></span>${notch(C.SANITY.shaken, 'q')}${lucidAt < 1 ? notch(lucidAt, 'l') : ''}${mind === 'broken' ? '<span class="crack"></span>' : ''}</span>
          <span class="num ${rolled('sanity', run.sanity)}">${run.sanity}<span class="dim">/${run.maxSanity}</span></span></button>
        ${haunt}<button type="button" class="stat" data-act="sanity" data-tip="say:silver" aria-label="Silver ${run.silver}">${spr('i_silver', '', '$')}<span class="num ${rolled('silver', run.silver)}">${run.silver}</span></button>
        ${relics || pactSeals ? `<span class="relics" role="group" aria-label="Held relics and pacts">${relics}${pactSeals}</span>` : ''}
        ${run.parts != null && Run.startOf(run).run.parts ? `<span class="stat" data-tip="say:parts" tabindex="0">${spr('i_gear', '', 'P')}<span class="num ${rolled('parts', run.parts)}">${run.parts}</span></span>` : ''}
        ${salvage != null ? `<span class="stat" title="Salvage" aria-label="Salvage ${salvage}">${spr(C.RULE_ICON.layLine, '', '')}<span class="num">${salvage}</span></span>` : ''}
        ${run.rites ? `<span class="stat" data-tip="say:rites" tabindex="0">${spr('i_rite', '', 'R')}<span class="num">${run.rites + 1}</span></span>` : ''}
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
      <p class="tagline">Stratego against hidden horrors, six floors deep. Lose a fight and the descent is over.</p>
      <div class="menu-list">
        ${canContinue ? `<button type="button" class="btn" data-act="continue">Resume the descent</button>` : ''}
        <button type="button" class="btn ${canContinue ? 'ghost' : ''}" data-act="starts">Begin a new descent</button>
        <button type="button" class="btn ghost" data-act="quick" data-id="skirmish">Quick skirmish</button>
        <button type="button" class="btn ghost" data-act="howto">How to play</button>
        <button type="button" class="btn ghost" data-act="register">The Register</button>
        <button type="button" class="btn ghost" data-act="menu">Settings</button>
      </div>
      ${oldSave ? `<p class="meta-line">${esc(Run.OLD_SAVE)}</p>` : ''}
      <p class="meta-line">${meta.runs ? `Descents: ${meta.runs} · Deepest: Floor ${ROMAN[Math.min(6, meta.bestAct) - 1]} · Came back up: ${meta.wins}${terrorBlurb()}` : 'The service stair is behind the circulation desk.'}</p>
    </section>`;
  }

  /* The accessions register (docs/ACCESSIONS.md): every entry, open or sealed, with its deed. Off the title, never in
   * play. */
  const FAMILY_WORD = { relic: 'Relics', rite: 'Rites', mutation: 'Mutations', pact: 'Pacts', lore: 'Lore', event: 'Rooms', variant: 'Expeditions', badge: 'Gilt', skin: 'Skins' };
  // A skin's entry shows it worn: two of its expedition's figures (the horrors' for theirs), as the wheel stands them.
  const skinPreview = sk => {
    const K = C.SKINS[sk], types = K.party === 'horrors' ? ['major', 'hidden'] : wheelPortraits(K.party).slice(0, 2);
    const name = t => (K.party === 'horrors' ? 'e_' + t : partySpr(K.party, t)) + '~' + sk;
    return `<span class="reg-skin" aria-hidden="true">${types.map(t => `<span class="wheel-figure">${STAND_FIG}${spr(name(t), '', '', true)}</span>`).join('')}</span>`;
  };
  function renderRegister() {
    const open = meta.accessions || {}, all = Object.values(C.ACCESSIONS);
    const n = all.filter(A => open[A.key]).length;
    const groups = Object.keys(FAMILY_WORD).map(f => {
      const list = all.filter(A => A.family === f);
      if (!list.length) return '';
      return `<h3>${FAMILY_WORD[f]}</h3><ul class="register">${list.map(A => {
        const got = !!open[A.key], rec = C.accessionRecord(A);
        const say = A.family === 'badge' && rec ? `Its rank badges in gilt on every card, and a page of its own: ${rec.name}. ${rec.text}` : A.family === 'skin' && rec ? `${rec.text} ${rec.party === 'horrors' ? 'Worn by the horrors, chosen in Settings.' : `Worn by ${C.PARTY_WORD[rec.party]}, chosen on the wheel.`}` : (rec && (rec.text || rec.line || rec.changes)) || '';
        // A skin shows itself even sealed: it is a look, and the look is the reason to want it.
        const what = got || ALL_ACCESSIONS_OPEN ? `<b>${esc(C.accessionName(A))}.</b> ${esc(say)}` : A.family === 'skin' ? `<b>${esc(C.accessionName(A))}.</b>` : '<b>Sealed.</b>';
        const line = `${what} <span class="small">${got ? 'Accessioned.' : esc(A.deed)}</span>`;
        return A.family === 'skin' ? `<li class="${got ? 'open' : 'sealed'} skin">${skinPreview(A.id)}<span>${line}</span></li>` : `<li class="${got ? 'open' : 'sealed'}">${line}</li>`;
      }).join('')}</ul>`;
    }).join('');
    return `<h2>The Register</h2><p>What the descents have recovered from under Wrenhaven. An entry is sealed until its deed is done once, in any descent, won or lost; from then on it may be dealt in every descent. ${n} of ${all.length} accessioned.${ALL_ACCESSIONS_OPEN ? ' For now every entry is dealt, sealed or not.' : ''}</p>${groups}`;
  }
  function terrorBlurb() {
    const won = Object.keys(C.STARTS).filter(id => id !== 'library').map(id => {
      const t = Run.terrorRow(meta, id);
      return t.won >= 0 ? { name: C.STARTS[id].name.replace(/^The /, 'the '), n: t.won } : null;
    }).filter(Boolean).sort((a, b) => b.n - a.n);
    if (!won.length) return '';
    const show = won.slice(0, 3).map(x => `${x.name} ${x.n}`).join(' · ');
    return ` · Terrors won: ${show}${won.length > 3 ? ` and ${won.length - 3} more` : ''}`;
  }
  function sealRow(id) {
    const t = Run.terrorRow(meta, id), open = Run.terrorOpen(meta, id);
    const seal = (n, lit, top, label) => `<span class="seal ${top ? 'top' : lit ? 'on' : 'off'}" role="img" aria-label="${label}"></span>`;
    const seals = seal(0, t.won >= 0, false, t.won >= 0 ? 'Came back up' : 'Not yet come back up')
      + [1, 2, 3, 4, 5].map(n => seal(n, t.won >= n, n === 5 && t.won >= 5, t.won >= n ? `Terror ${n} won` : `Terror ${n} unwon`)).join('');
    const tag = open > 0 ? `<span class="terror-open">Terror ${open} open</span>` : '';
    return `<div class="seals">${seals}${tag}</div>`;
  }
  // Temporary playtesting switch: retain the normal unlock requirements and earned progress.
  const ALL_EXPEDITIONS_OPEN = true;
  // The same for the accessions register (the owner, 8 Dec 2026: "I want everything unlocked for me right now"): every
  // accession is dealt; the deeds are still kept and the register still opens entries, for when it is switched off.
  const ALL_ACCESSIONS_OPEN = true;
  // An expedition's variant (docs/ACCESSIONS.md 4): open with its Terror 3 seal's accession; chosen on the wheel (V).
  const variantOpen = id => !!(C.STARTS[id] && C.STARTS[id].variant && (ALL_ACCESSIONS_OPEN || (meta.accessions && meta.accessions['variant:' + id])));
  const variantPicked = id => variantOpen(id) && !!(meta.variantPick && meta.variantPick[id]);
  // An expedition's gilt badges (its Terror 5 seal's accession).
  const giltOpen = id => !!(FD.Skin && FD.Skin.I['rkg-' + id]) && (ALL_ACCESSIONS_OPEN || !!(meta.accessions && meta.accessions['gilt:' + id]));
  // The skins (docs/SKINS.md): each open with its own accession; an expedition's chosen on the wheel (K), the horrors' in
  // Settings.
  const skinOpen = sk => !!(C.SKINS[sk] && FD.LOOKS && FD.LOOKS[sk]) && (ALL_ACCESSIONS_OPEN || !!(meta.accessions && meta.accessions['skin:' + sk]));
  const skinsOf = party => Object.keys(C.SKINS).filter(sk => C.SKINS[sk].party === party && skinOpen(sk));
  function partySkin(party) {
    const sk = meta.skinPick && meta.skinPick[party];
    return sk && C.SKINS[sk] && C.SKINS[sk].party === party && skinOpen(sk) ? sk : null;
  }
  function horrorSkin() {
    const sk = settings.horrorSkin;
    return sk && C.SKINS[sk] && C.SKINS[sk].party === 'horrors' && skinOpen(sk) ? sk : null;
  }
  function partyOpen(id) {
    if (ALL_EXPEDITIONS_OPEN && C.STARTS[id]) return true;
    const u = C.STARTS[id] && C.STARTS[id].unlock;
    if (!u) return true;
    if (u.floor) return (meta.bestAct || 1) >= u.floor;
    if (u.win) return (meta.wins || 0) > 0;
    return true;
  }
  function unlockText(u) { return u.floor ? `Reach Floor ${ROMAN[u.floor - 1]} to unlock.` : 'Come back up from the Vault to unlock.'; }
  /* The expedition wheel wraps, with shortcuts for the two neighbours and each stop. The scene shows a
   * representative trio from the starting party. The full roster and rules are in the brief. */
  const startIds = () => Object.keys(C.STARTS).filter(id => id !== 'library');
  const WHEEL_PORTRAITS = {
    grandarmy: ['runner', 'warlord', 'assassin'],
    dig: ['runner', 'sapper', 'major'],
    burglars: ['seer', 'captain', 'assassin'],
    order: ['runner', 'captain', 'sapper'],
    kennel: ['runner', 'warlord', 'major'],
    asylum: ['runner', 'captain', 'martyr'],
    works: ['captain', 'warlord', 'colonel'],
    watch: ['mine', 'warlord', 'grate'],
  };
  let wheelAt = null;
  function wheelIndex() {
    const ids = startIds();
    if (wheelAt == null) wheelAt = Math.max(0, ids.indexOf(meta.startPick));
    return (wheelAt % ids.length + ids.length) % ids.length;
  }
  const currentPortraits = stage => stage.querySelector('.wheel-figures:not(.wheel-leaving, .wheel-drag-preview)');
  let wheelDrag = null;
  let wheelRest = 0;
  function turnWheel(d, to, release) {
    cancelWheelDrag();
    const n = startIds().length;
    const at = wheelIndex();
    const focus = document.activeElement;
    wheelAt = to != null ? to : (at + d + n) % n;
    if (wheelAt === at) return;
    SND.play('ui-wheel-step');
    clearTimeout(wheelRest); wheelRest = setTimeout(() => { if (page === 'starts') SND.play('ui-wheel-settle'); }, 260);
    const track = $('.wheel-track'), center = track.querySelector('.wheel-card');
    const oldArt = currentPortraits(center.querySelector('.wheel-stage'));
    const ids = startIds(), id = ids[wheelAt], start = C.STARTS[id], locked = !partyOpen(id);
    const next = document.createElement('template');
    next.innerHTML = wheelPreviews(ids, wheelAt, -1) + wheelArt(id) + wheelDetails(id) + wheelPreviews(ids, wheelAt, 1);
    const [left, art, copy, actions, right] = next.content.children;
    rollPortraits(oldArt, art, d, release);
    track.firstElementChild.replaceWith(left);
    track.lastElementChild.replaceWith(right);
    center.dataset.party = id;
    center.classList.toggle('locked', locked);
    center.querySelector('.wheel-info > .wheel-copy').replaceWith(copy);
    center.querySelector('.wheel-info > .wheel-actions').replaceWith(actions);
    if (animK()) {
      for (const preview of [left, right]) {
        preview.querySelector('.wheel-mini').animate(
          [{ translate: `${d * 16}px 0`, opacity: .55 }, { translate: '0 0', opacity: 1 }],
          { duration: 160 * animK(), easing: 'ease-out' }
        );
      }
    }

    $('.wheel-stop[aria-current]').removeAttribute('aria-current');
    $(`.wheel-stop[data-id="${wheelAt}"]`).setAttribute('aria-current', 'true');
    if (FD.FX && animK()) FD.FX.twinkle({ el: $(`.wheel-stop[data-id="${wheelAt}"]`), k: animK() });
    assignKeysIn(center);
    if (!focus.isConnected) $('#expedition-name').focus({ preventScroll: true });
    announceExpedition(`${start.name}. ${locked ? unlockText(start.unlock) : start.short}`);
  }
  function rollPortraits(outgoing, incoming, direction, release) {
    const stage = outgoing.parentElement, k = animK();
    stage.querySelector('.wheel-leaving')?.remove();
    if (!k) { outgoing.replaceWith(incoming); return; }

    // A new turn can start while the current portraits are still moving.
    const style = getComputedStyle(outgoing);
    const from = release ? { transform: wheelTranslate(release.x), opacity: 1 } : { transform: style.transform, opacity: style.opacity };
    outgoing.getAnimations().forEach(a => a.cancel());
    outgoing.classList.add('wheel-leaving');
    stage.append(incoming);
    const shift = release ? `${release.travel}px` : 'clamp(36px, 9vw, 68px)';
    const enter = release ? { transform: wheelTranslate(release.x + direction * release.travel), opacity: 1 }
      : { transform: `translateX(calc(${shift} * ${direction}))`, opacity: .35 };
    const options = { duration: 220 * k, easing: 'cubic-bezier(.2,.75,.28,1)' };
    outgoing.animate([from, { transform: `translateX(calc(${shift} * ${-direction}))`, opacity: 0 }], options)
      .finished.then(() => outgoing.remove(), () => outgoing.remove());
    incoming.animate([enter, { transform: 'none', opacity: 1 }], options);
  }
  const wheelTranslate = x => `translateX(${x}px)`;
  function wheelDragPosition(drag, dx) {
    return Math.max(-drag.travel, Math.min(drag.travel, dx));
  }
  function drawWheelDrag(drag) {
    const { art, travel, x } = drag;
    const direction = x < 0 ? 1 : -1;
    if (direction !== drag.direction) {
      drag.preview?.remove();
      const ids = startIds();
      const next = document.createElement('template');
      next.innerHTML = wheelArt(ids[(wheelIndex() + direction + ids.length) % ids.length]);
      drag.preview = next.content.firstElementChild;
      drag.preview.classList.add('wheel-drag-preview');
      art.parentElement.append(drag.preview);
      drag.direction = direction;
    }
    art.style.transform = wheelTranslate(x);
    drag.preview.style.transform = wheelTranslate(x + direction * travel);
    drag.preview.style.opacity = String(Math.min(1, Math.abs(x) / 24));
  }
  function cancelWheelDrag(settle = false) {
    const drag = wheelDrag;
    if (!drag) return;
    wheelDrag = null;
    cancelAnimationFrame(drag.frame);
    const { art, preview, stage } = drag;
    if (stage.hasPointerCapture(drag.id)) stage.releasePointerCapture(drag.id);
    const transform = art.style.transform;
    art.style.transform = '';
    if (!settle || !preview || !animK() || !art.isConnected) { preview?.remove(); return; }
    const timing = { duration: 170 * animK(), easing: 'cubic-bezier(.2,.75,.28,1)' };
    art.animate([{ transform }, { transform: 'none' }], timing);
    preview.animate([{ transform: preview.style.transform }, { transform: wheelTranslate(drag.direction * drag.travel), opacity: 0 }], timing)
      .finished.then(() => preview.remove(), () => preview.remove());
  }
  function bindWheelDrag() {
    document.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || modal || wheelDrag) return;
      const stage = e.target.closest('.wheel-stage');
      if (!stage) return;
      wheelDrag = { id: e.pointerId, stage, art: currentPortraits(stage), startX: e.clientX, startY: e.clientY,
        travel: Math.min(320, Math.round(stage.clientWidth * .78)), horizontal: false, x: 0, frame: 0 };
    });
    document.addEventListener('pointermove', e => {
      const drag = wheelDrag;
      if (!drag || drag.released || e.pointerId !== drag.id) return;
      if (!drag.stage.isConnected || modal) return cancelWheelDrag();
      const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
      if (!drag.horizontal) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return cancelWheelDrag();
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
        drag.horizontal = true;
        // Touch already has implicit capture on the original target.
        if (e.pointerType === 'mouse') drag.stage.setPointerCapture(e.pointerId);
        drag.stage.querySelectorAll('.wheel-leaving, .wheel-drag-preview').forEach(el => el.remove());
        drag.art.getAnimations().forEach(animation => animation.cancel());
      }
      drag.x = wheelDragPosition(drag, dx);
      if (animK() && !drag.frame) drag.frame = requestAnimationFrame(() => {
        drag.frame = 0;
        if (wheelDrag === drag && drag.art.isConnected) drawWheelDrag(drag);
      });
    }, { passive: true });
    document.addEventListener('pointerup', e => {
      const drag = wheelDrag;
      if (!drag || e.pointerId !== drag.id) return;
      const x = wheelDragPosition(drag, e.clientX - drag.startX);
      if (drag.horizontal && Math.abs(x) >= Math.min(62, drag.travel * .33) && page === 'starts' && !modal && drag.stage.isConnected) {
        const direction = x < 0 ? 1 : -1;
        // Let touchend reach its original portrait before the next expedition replaces it.
        drag.released = true;
        requestAnimationFrame(() => {
          if (wheelDrag === drag && drag.stage.isConnected && !modal) turnWheel(direction, null, { x, travel: drag.travel });
        });
      } else cancelWheelDrag(true);
    });
    const lost = e => { if (e.pointerId === wheelDrag?.id && !wheelDrag.released) cancelWheelDrag(true); };
    document.addEventListener('pointercancel', lost);
    document.addEventListener('lostpointercapture', e => { if (e.target === wheelDrag?.stage) lost(e); });
  }
  function announceExpedition(message) {
    let status = $('#expedition-status');
    if (!status) {
      status = document.createElement('div');
      status.id = 'expedition-status';
      status.className = 'sr';
      status.setAttribute('role', 'status');
      document.body.append(status);
    }
    status.textContent = message;
  }
  const wheelPortraits = id => WHEEL_PORTRAITS[id] || [...new Set(C.STARTS[id].units)].slice(0, 3);
  const wheelFigure = (id, type) => `<span class="wheel-figure">${STAND_FIG}${unitSpr('player', type, '', id)}</span>`;
  function wheelArt(id) {
    return `<div class="wheel-figures" data-locked="${!partyOpen(id)}">${wheelPortraits(id).map(type => wheelFigure(id, type)).join('')}</div>`;
  }
  function wheelPreviews(ids, at, step) {
    const idx = (at + step + ids.length) % ids.length;
    const id = ids[idx], name = esc(C.STARTS[id].name), locked = !partyOpen(id);
    return `<button type="button" class="box wheel-preview${locked ? ' locked' : ''}" data-party="${id}" data-act="wheel-to" data-id="${idx}" aria-label="${name}${locked ? ' (locked)' : ''}">
      <span class="wheel-mini" aria-hidden="true">${wheelFigure(id, wheelPortraits(id)[1])}</span><span>${name}</span>
    </button>`;
  }
  function wheelDetails(id, measure = false) {
    const open = partyOpen(id), alt = open && variantOpen(id), picked = alt && variantPicked(id), s = C.startOf(id, picked);
    const details = measure ? '' : `data-act="expedition-details" data-id="${id}"`;
    const begin = measure ? '' : `data-act="begin" data-id="${id}"`;
    // The variant (docs/ACCESSIONS.md 4): the card's second face, turned with V; its one line of changes under the name.
    const face = alt ? `<button type="button" class="btn ghost" ${measure ? '' : `data-act="variant" data-id="${id}" data-k="V"`} aria-pressed="${picked}">${esc(picked ? C.STARTS[id].name : C.STARTS[id].variant.name)}${measure ? '<kbd class="hk">V</kbd>' : ''}</button>` : '';
    // The skin (docs/SKINS.md): turned with K through the open ones and back to the figures as drawn.
    const skins = open ? skinsOf(id) : [], worn = partySkin(id);
    const skin = skins.length ? `<button type="button" class="btn ghost" ${measure ? '' : `data-act="skin" data-id="${id}" data-k="K"`} title="${esc(worn ? C.SKINS[worn].name : 'The figures as drawn')}">Skin: ${esc(worn ? C.SKINS[worn].short : 'Plain')}${measure ? '<kbd class="hk">K</kbd>' : ''}</button>` : '';
    return `<div class="wheel-copy">
        <h2 ${measure ? '' : 'id="expedition-name" tabindex="-1"'}>${esc(s.name)}</h2>
        <p>${esc(s.short)}</p>
        ${picked ? `<p class="wheel-variant">${esc(C.STARTS[id].variant.changes)}</p>` : ''}
        ${open ? sealRow(id) : ''}
      </div>
      <div class="wheel-actions">
        ${face}${skin}
        <button type="button" class="btn ghost" ${details}>Details${measure ? '<kbd class="hk">I</kbd>' : ''}</button>
        ${open ? `<button type="button" class="btn wheel-begin" ${begin}>Set out${measure ? '<kbd class="hk">↵</kbd>' : ''}</button>` : `<p ${measure ? '' : 'class="wheel-lock"'}>${unlockText(s.unlock)}</p>`}
      </div>`;
  }
  function renderStarts() {
    const ids = startIds(), at = wheelIndex(), id = ids[at];
    const dots = ids.map((id, i) => {
      const open = partyOpen(id), name = C.STARTS[id].name;
      return `<button type="button" class="wheel-stop${open ? '' : ' locked'}" data-act="wheel-to" data-id="${i}" ${i === at ? 'aria-current="true"' : ''} aria-label="${esc(name)}${open ? '' : ' (locked)'}" title="${esc(name)}"></button>`;
    }).join('');
    const arrow = (left, act, label, disabled = false) => `<button type="button" class="btn ghost wheel-arrow" data-act="${act}" ${act === 'wheel' ? `data-id="${left ? -1 : 1}"` : ''} aria-label="${label}" title="${label}" ${disabled ? 'disabled' : ''}>${spr(left ? 'i_left' : 'i_right', '', left ? '<' : '>')}</button>`;
    const note = meta.terrorNote ? `<p class="meta-line">Your old Depth ${meta.terrorNote} carries over: every expedition may set out up to Terror ${meta.terrorNote}. Seals are won anew.</p>` : '';
    return `<section class="expedition-select">
      <header class="screen-head"><h1>Choose your expedition</h1>${note}</header>
      <div class="wheel" role="group" aria-label="Expeditions">
        <div class="wheel-track">
          ${wheelPreviews(ids, at, -1)}
          <article class="box wheel-card${partyOpen(id) ? '' : ' locked'}" data-party="${id}" aria-labelledby="expedition-name">
            <div class="wheel-stage" aria-hidden="true">
              <span class="wheel-scenery"></span><span class="wheel-floor"></span>
              ${wheelArt(id)}
            </div>
            <div class="wheel-info">
              <div class="wheel-measure" aria-hidden="true" inert>${ids.map(id => wheelDetails(id, true)).join('')}</div>
              ${wheelDetails(id)}
            </div>
          </article>
          ${wheelPreviews(ids, at, 1)}
        </div>
        <div class="wheel-nav">
          ${arrow(true, 'wheel', 'Previous expedition')}
          <div class="wheel-stops" role="group" aria-label="Choose an expedition">${dots}</div>
          ${arrow(false, 'wheel', 'Next expedition')}
        </div>
      </div>
      <footer class="wheel-footer"><button type="button" class="btn ghost" data-act="title">Back</button></footer>
    </section>`;
  }

  /* ---------- Map ---------- */
  let focusingRoom = false;
  function focusMapRoom(id) {
    const rooms = [...document.querySelectorAll('.map [data-act="node"]')];
    const room = rooms.find(el => el.dataset.id === id) || rooms[0];
    focusingRoom = true;
    room?.focus();
    focusingRoom = false;
  }
  function stepMapFocus(from, direction) {
    const rooms = [...document.querySelectorAll('.map [data-act="node"]')];
    const next = Math.max(0, Math.min(rooms.length - 1, rooms.indexOf(from) + direction));
    focusMapRoom(rooms[next]?.dataset.id);
  }
  /* The map's paths, inked in pixels on a canvas at the interface's own scale (2 CSS pixels a pixel):
   * faint dots for later routes, solid red for the way taken, bright brass dashes for reachable rooms. */
  let pathPhase = 0, pathsRevision = 0;
  const mapInk = { '': '#514435', done: '#cc5950', open: '#f1ca78' };
  const mapEdge = { done: '#531c24', open: '#6f4c21' };
  function inkPathPixel(ctx, x, y, style) {
    if (style) { ctx.fillStyle = mapEdge[style]; ctx.fillRect(x, y, 3, 3); }
    ctx.fillStyle = mapInk[style];
    const size = style ? 2 : 1;
    ctx.fillRect(x, y, size, size);
  }
  function drawPaths() {
    const cv = document.querySelector('.map canvas.paths');
    if (!cv) return;
    pathsRevision++;
    const box = cv.parentElement, U = 2;
    const W = Math.max(1, Math.floor(box.clientWidth / U)), H = Math.max(1, Math.floor(box.clientHeight / U));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    cv.style.width = W * U + 'px'; cv.style.height = H * U + 'px';
    const ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, W, H);
    const list = JSON.parse(cv.dataset.paths || '[]');
    // Enamel & Signal: the floor's map carved in its own matter (js/floor-maps.js); the chart's ink below where it is not loaded.
    if (FD.FloorMaps && run && run.act) return FD.FloorMaps.draw(ctx, W, H, run.act, list, pathPhase);
    // Ways not taken first, then the way you came, then the open ways on top.
    for (const k of ['', 'done', 'open']) for (const [x1, y1, x2, y2, cls] of list) {
      if (cls !== k) continue;
      let x = Math.round(x1 / 100 * (W - 1)), y = Math.round(y1 / 100 * (H - 1));
      const ex = Math.round(x2 / 100 * (W - 1)), ey = Math.round(y2 / 100 * (H - 1));
      const dx = Math.abs(ex - x), dy = -Math.abs(ey - y), sx = x < ex ? 1 : -1, sy = y < ey ? 1 : -1;
      let err = dx + dy, i = 0;
      for (;;) {
        const on = cls === 'done' || (cls === 'open' ? (i + pathPhase) % 8 < 5 : i % 4 === 0);
        if (on) inkPathPixel(ctx, x, y, cls);
        if (x === ex && y === ey) break;
        const e2 = 2 * err;
        if (e2 >= dy) { err += dy; x += sx; }
        if (e2 <= dx) { err += dx; y += sy; }
        i++;
      }
    }
  }
  // Map-only labels: the complete, live rule is retained verbatim in the inspector.
  function mapRuleLabel(x) {
    if (/^Ordeal: sealed/i.test(x)) return 'Sealed ordeal';
    if (/^Ordeal: /.test(x)) return x.slice(8).split('. ')[0].replace(/\.$/, '');
    if (/^Would turn now:/.test(x)) return 'Turncoats preview';
    if (/^Awake since turn/.test(x)) return 'Awakened';
    if (/^(Awake,|Wakes)/.test(x)) return x.split(':')[0].replace(/^Awake,/, 'Wakes');
    if (/^Asleep:/.test(x)) return 'While asleep';
    if (/^Its waking costs/.test(x)) return 'Sanity cost of waking';
    if (/^Take its Volume by turn/.test(x)) return 'Turn ' + (x.match(/turn (\d+)/)?.[1] || '') + ' deadline';
    const periodic = x.match(/^Every (\d+\w*) turn/);
    if (periodic) {
      const effect = /comes back/.test(x) ? 'Resurrection' : /swap places/.test(x) ? 'Shuffle' : /lamp/.test(x) ? 'Lamp reveal' : /moved last/.test(x) ? 'Last mover revealed' : 'Reveal';
      return effect + ' · ' + periodic[1] + ' turn';
    }
    if (/^Its Volume starts/.test(x)) return 'Guarded Volume';
    if (/^Its host copies/.test(x)) return 'Mirror army';
    if (/^Each time you lose sanity/.test(x)) return 'Grief reveals';
    if (/teaches it one of your pieces/.test(x)) return 'Relics feed grief';
    if (/^If your piece wins ties too/.test(x)) return 'Mutual ties';
    if (/^It wins every tied fight/.test(x)) return 'Wins ties';
    if (/^No 1 of yours/.test(x)) return 'Protected highest rank';
    if (/^Its pieces win tied fights/.test(x)) return 'Formation';
    if (/win tied fights when they attack beside/.test(x)) return 'Pack tactics';
    if (/^Its .*win tied fights\./.test(x)) return 'Elite ties';
    if (/tunnel under/.test(x)) return 'Tunneling';
    if (/^Its .*destroy your .*when they attack first/.test(x)) return 'Assassin advantage';
    if (/^Its disguises past/.test(x)) return 'Disguise cost';
    if (/^It starts the fight knowing/.test(x)) return 'Two known faces';
    const named = x.match(/^([^:.]{1,48}): /);
    if (named) return named[1];
    if (/draws? back|draw back/.test(x)) return 'Withdrawal';
    // Bargains carry a name followed by a period; use the actual name, including stacked versions.
    for (const b of Object.values(C.BARGAINS || {})) if (x.startsWith(b.name)) return b.name;
    // Unknown rules remain readable instead of being cut off in the middle of a thought.
    return x.replace(/\.$/, '');
  }
  function mapRuleChip(label, detail, icon) {
    return '<li class="map-rule-chip">' + (icon ? '<span class="map-rule-icon" aria-hidden="true">' + spr(icon, '', '◆') + '</span>' : '') + abilityWord(label, detail, 'map-rule-key') + '</li>';
  }
  function mapFloorRules(act) {
    const labels = {1:['Shelving · 3 layouts'],2:['Presses','Trap-clearing hounds'],3:['Flooded aisles · 1 Eye','Higher reveal cost','Eye stare'],4:['Salt galleries · 2 Eyes','Eye stare'],5:['Machinery · 2 Eyes','Turn 35: reveal all','Higher reveal cost','Eye stare'],6:['3 Eyes','Turn 35: reveal all','Eye stare']};
    // Lines a rule may move between floors (the sanity rebalance's) are named by what they say, the rest by place.
    const named = x => /^Each turn an Eye stares/.test(x) ? 'Eye stare' : /^Seeing (a|almost any) horror now costs/.test(x) ? 'Higher reveal cost' : /both books are revealed/.test(x) ? 'Turn 35: reveal all' : null;
    return (C.FLOOR_RULES[act] || []).map((x,i) => mapRuleChip(named(x) || labels[act]?.[i] || mapRuleLabel(x), x, /stare|sanity/i.test(x) ? 'i_sanity' : null)).join('');
  }
  function renderMap() {
    const rows = run.map.rows, n = rows.length;
    const open = new Set(Run.availableNodes(run));
    const Y = row => 9 + row / (n - 1) * 80;   // you go down: the first rooms at the top, the master at the bottom
    const X = node => Math.max(9, Math.min(91, node.x * 100));
    const trail = Run.mapTrail(run);
    const steps = new Map(trail.slice(1).map((id, i) => [trail[i], id]));
    const boss = C.BOSSES[Run.bossOf(run, run.act)];
    const paths = [];
    let nodes = '';
    for (const row of rows) for (const node of row) {
      for (const id of node.links) {
        const m = Run.nodeById(run, id);
        const cls = steps.get(node.id) === id ? 'done' : run.pos === node.id && open.has(id) ? 'open' : '';
        paths.push([X(node), Y(node.row), X(m), Y(m.row), cls]);
      }
      const isOpen = open.has(node.id), here = run.pos === node.id;
      const state = here ? 'here' : isOpen ? 'open' : node.visited ? 'done' : 'far';
      const cls = ['node', ['boss', 'quartermaster'].includes(node.kind) ? node.kind : '', state].join(' ');
      if (node.row === 0 && (!run.pos || trail[0] === node.id)) {
        paths.push([X(node), 0, X(node), Y(0), isOpen ? 'open' : 'done']);
      }
      // The Dig's dig site: a fight, named for what it is.
      const info = node.kind === 'fight' && node.digsite ? NODE_INFO.digsite : NODE_INFO[node.kind];
      const icon = node.kind === 'boss' ? spr(boss.sprite, '', '☠') : spr(info.icon, '', info.name[0]);
      const room = C.RECRUIT_ROOMS[Run.recruitRoom(run, node)] || C.READING_ROOMS[Run.readingRoom(run, node)];
      const label = node.kind === 'boss' ? boss.name : node.kind === 'quartermaster'
        ? `Quartermaster · ${room.specialty}` : room?.name || info.name;
      const labelMarkup = node.kind === 'quartermaster'
        ? `Quartermaster<br>${esc(room.specialty)}` : esc(label);
      const status = here ? 'current room' : isOpen ? 'reachable' : node.visited ? 'visited' : 'out of reach';
      nodes += `<button type="button" class="${cls}" style="left:${X(node)}%;top:${Y(node.row)}%" ${isOpen ? `data-act="node" data-id="${node.id}"` : 'tabindex="-1" aria-disabled="true"'}${here ? ' aria-current="location"' : ''} data-tip="node:${node.kind}:${node.id}" aria-label="${esc(label + ', ' + status)}">
        <span class="plate">${icon}</span><span class="lbl">${labelMarkup}</span></button>`;
    }
    const A = C.ACTS[run.act - 1];
    const came = run.newFloor && run.act > 1 ? (run.reinforced || []).map(uid => run.army.find(u => u.uid === uid)).filter(Boolean) : [];
    const r = run.result;
    // One side box: the floor's rule, its master and what the master does, and the last fight's result.
    return `<div class="map-wrap">
      <section class="box map-box">
        <div class="map-head"><h2>Floor ${ROMAN[run.act - 1]}: ${esc(A.name)}</h2></div>
        ${ui.outcome ? `<p class="good outcome">${esc(ui.outcome)}</p>` : ''}
        <div class="map"><canvas class="paths" aria-hidden="true" data-paths='${JSON.stringify(paths)}'></canvas>${nodes}</div>
      </section>
      <aside class="side">
        <section class="box">
          <div class="insp-head"><span class="tile foe">${spr(boss.sprite, '', '☠')}</span><div><h3>${esc(boss.name)}</h3></div></div>
          <p class="unit-lore master-lore">${esc(boss.lore || '')}</p>
          <details class="floor-history"><summary>About this floor</summary><p class="unit-lore floor-lore">${esc(A.intro)}</p></details>
          <details class="master-rules" open><summary>Master &amp; floor rules</summary>
            <div class="map-rule-heading">Master</div><ul class="map-rule-chips">${(() => { const ords = Run.masterPlan(run, run.act).ordeals; return Run.masterRules(run, run.act).map(x => {
              const o = /^Ordeal: /.test(x) && ords.find(k => !k.sealed && x.indexOf(C.ORDEALS[k.id].name + '.') === 8);
              return mapRuleChip(mapRuleLabel(x), x, o ? C.ORDEALS[o.id].icon : /^Ordeal: sealed/.test(x) ? 'o_sealed' : null);
            }).join(''); })()}</ul>
            <div class="map-rule-heading">Floor</div><ul class="map-rule-chips">${mapFloorRules(run.act)}</ul>
            ${Run.terrorsHeld(run).length ? '<div class="map-rule-heading">Terrors</div><ul class="map-rule-chips">' + Run.terrorsHeld(run).map(t => mapRuleChip(t.name, t.line)).join('') + '</ul>' : ''}
          </details>
        </section>
        ${boonBox()}
        ${came.length ? `<section class="box"><p class="amb" style="margin:0">Came down the stair: ${came.map(u => `<span data-tip="unit:${u.uid}" tabindex="0" class="tip-word">${esc(pl('player', u.type))}</span>`).join(', ')}.</p></section>` : ''}
        ${r ? `<p class="${r.won ? 'good' : 'bad'} party-line">${r.won ? 'Won' : 'Lost'}: ${esc(r.name)}${r.retreat ? '. The Witch Bottle broke.' : ''}</p>` : ''}
      </aside></div>`;
  }

  /* The gifts that wait on the map until chosen or left (docs/OCCULT_OVERHAUL.md sections 5 and 7): a free mutation the
   * Anatomist's Notes or the Flesh Covenant offers, a recruit the Flesh Remembers lets take one, a rite, the Endless
   * Muster's recruits, the Unseen Patron's relics, the Last Covenant's mutation lent for the floor. */
  const boonGiver = b => (b.src === 'digFind' && C.DIG_FIND) || C.PACTS[b.src] || C.LORE[b.src] || C.RELICS[b.src] || (b.kind === 'notes' ? C.RELICS.anatomists_notes : b.kind === 'rite' ? C.LORE.endlessVerse : C.RELICS.flesh_remembers);
  function boonBox() {
    const boons = Run.boonsOf(run);
    if (!boons.length) return '';
    const line = b => {
      const G = boonGiver(b), head = `${spr(G.icon, '', '')} ${esc(G.name)}: `;
      if (b.kind === 'notes') return head + 'a mutation, free';
      if (b.kind === 'rite') return head + 'a rite, free';
      if (b.kind === 'recruit') return head + 'a recruit, free';
      if (b.kind === 'relic') return head + 'a relic, free';
      if (b.kind === 'covenant') return head + 'a mutation for this floor';
      if (b.kind === 'plan') return head + 'change a room of this floor';
      if (b.kind === 'lesson') { const u = run.army.find(x => x.uid === b.uid); return head + `${u ? esc(Run.roleName(u)) : 'a soldier'} may learn an ability`; }
      const u = run.army.find(x => x.uid === b.uid);
      return head + `${u ? esc(Run.roleName(u)) : 'a recruit'} may take a mutation`;
    };
    const flesh = b => ['notes', 'inherit', 'covenant'].includes(b.kind);
    const title = boons.every(flesh) ? 'The flesh waits' : boons.every(b => b.kind === 'rite') ? 'The book waits' : 'Gifts wait';
    return `<section class="box boons"><h3>${title}</h3>${boons.map((b, i) => `<button type="button" class="btn eld" data-act="boon" data-id="${i}">${line(b)}</button>`).join('')}</section>`;
  }

  /* ---------- The Army tab: the party, rank by rank, and its relics ---------- */
  // The occult over the descent (docs/OCCULT_OVERHAUL.md section 8): what the run counts exactly, nothing at zero.
  function occultBox() {
    const rows = Run.occultStats(run);
    if (!rows.length) return '';
    return `<section class="box occult-stats"><h3>The occult</h3><dl class="stat-list">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(String(v))}</dd></div>`).join('')}</dl></section>`;
  }
  const armyView = () => ui.armyView ||= { filter: 'all', compare: false, units: [], scroll: 0 };
  function armyAbilities(u, details) {
    const learned = quirkChips(u.quirks);
    return details ? loreLine(u.admitted ? 'enemy' : 'player', u.type, u) + rulesList(u.admitted ? 'enemy' : 'player', u.type, u.quirks) + learned : learned;
  }
  function armyComparison(units, status) {
    const slot = u => `<section class="army-compare-unit"><h4>${esc(Run.roleName(u))} <span class="muted">${esc(rankOf(u.type))}</span></h4>
      ${status(u) ? `<p class="muted">${esc(status(u))}</p>` : ''}${armyAbilities(u, true)}</section>`;
    return `<aside class="box army-compare" aria-labelledby="army-compare-title"><h3 id="army-compare-title">Compare abilities</h3>
      ${units.length ? `<div class="army-comparison">${units.map(slot).join('')}${units.length === 1 ? '<p class="muted">Select another piece.</p>' : ''}</div>` : '<p class="muted">Select two pieces from the roster.</p>'}</aside>`;
  }
  function restoreArmyControl(el) {
    const { act, id, unit } = el.dataset;
    const match = unit ? `[data-unit="${CSS.escape(unit)}"]` : act ? `[data-act="${CSS.escape(act)}"]${id == null ? '' : `[data-id="${CSS.escape(id)}"]`}` : '';
    const target = (match && $(`.army-view ${match}`)) || $('.army-top h2');
    if (el.isConnected) return;
    target?.focus({ preventScroll: true });
  }
  function armyProgressLine(progress) {
    const start = progress.starting == null ? '' : ` · began with ${progress.starting}`;
    const promotions = progress.promotions ? ` · ${progress.promotions} promotions` : '';
    return `${progress.owned} owned${start} · ${progress.fielded}/${progress.capacity} fielded · ${progress.specialists} specialists · ${progress.abilities} abilities · ${progress.relics} relics${promotions}`;
  }
  function renderArmy() {
    const view = armyView(), f = run.fight, g = f?.game;
    const s = Run.startOf(run);
    const lineup = f?.lineup || run.lineup ? new Set(f?.lineup || run.lineup) : null;
    const pieces = new Map((g?.pieces || []).filter(p => p.owner === 'player').map(p => [p.unit, p]));
    const status = u => {
      if (!lineup) return '';
      const p = pieces.get(u.uid);
      if (f?.stage === 'lineup' && Run.relapses(run, u)) return 'Relapsed to the horrors';
      if (f?.stage === 'lineup' && Run.sitsOut(run, u)) return run.vault && run.vault.second && (run.vault.fallen || []).includes(u.uid) ? 'Fell to the first master' : 'Sits out this floor';
      if (!f || f.stage === 'lineup' || g?.phase === 'deploy') return lineup.has(u.uid) ? 'In the lineup' : 'In reserve';
      if (!lineup.has(u.uid) && !p) return 'In reserve';
      return p ? (p.alive ? 'On the board' : 'Fallen this fight') : 'Fielded this fight';
    };
    // Dismiss (docs/ROGUELIKE.md 4.4): a free choice where the run allows it (a rest site, the trader, a screen that offers pieces).
    const canDismiss = run.army.some(u => !Run.dismissWhy(run, u.uid));
    const fielded = u => lineup?.has(u.uid) || (f?.stage !== 'lineup' && pieces.has(u.uid));
    const fieldCount = lineup ? run.army.filter(fielded).length : 0;
    const labels = [['all', `All ${run.army.length}`], ['field', `Fielded ${fieldCount}`], ['reserve', `Reserve ${run.army.length - fieldCount}`]];
    const filtered = !lineup || view.filter === 'all' ? run.army : run.army.filter(u => Boolean(fielded(u)) === (view.filter === 'field'));
    const sorted = new Map();
    for (const u of filtered.slice().sort(byUnit)) {
      if (!sorted.has(u.type)) sorted.set(u.type, []);
      sorted.get(u.type).push(u);
    }
    const groups = Array.from(sorted, ([t, us]) => {
      return `<section class="box army-type"><div class="insp-head"><span class="tile you">${unitSpr('player', t)}</span><div><h3>${esc(nm('player', t))} <span class="rank-tag">${esc(rankOf(t))}</span></h3><span class="muted">${us.length} in your party</span></div></div>
        ${loreLine('player', t)}${rulesList('player', t)}
        <div class="army-units">${us.map(u => {
          const selected = view.units.includes(u.uid), tag = view.compare ? 'button' : 'div';
          const attrs = view.compare ? `type="button" data-act="army-compare-unit" data-id="${u.uid}" aria-pressed="${selected}"` : 'tabindex="0"';
          const abilities = armyAbilities(u, false), place = status(u);
          return `<${tag} class="army-unit" ${attrs} data-unit="${u.uid}" data-tip="unit:${u.uid}"><span class="art">${pieceSpr(u.admitted ? 'enemy' : 'player', u)}</span><span class="who"><b>${esc(Run.roleName(u))}</b>
            <span class="dim">${esc(place)}${place && u.kills ? ' · ' : ''}${u.kills ? `${u.kills} kill${u.kills > 1 ? 's' : ''}` : ''}</span>
            ${abilities ? `<span class="q-line">${abilities}</span>` : ''}</span></${tag}>`;
        }).join('')}</div></section>`;
    }).join('');
    const relics = run.relics.length ? Object.keys(C.relicCounts(run.relics)).map(id => { const r = C.RELICS[id], held = C.relicCount(run.relics, id), eff = C.effCount(run.relics, id); return `<article class="box card paper relic-card"><span class="art">${spr(r.icon, '', '◆')}${countPlq(eff, held)}</span><span class="kind">${C.relicKind(r)}</span><h3>${esc(r.name)}</h3>${relicLore(r)}${relicEffect(id)}${relicHeld(id)}${relicNotes(id)}</article>`; }).join('')
      : '<p class="muted">No relics yet.</p>';
    const compare = view.units.map(id => run.army.find(u => u.uid === id)).filter(Boolean);
    const where = (ui.lastFight ? 'Fight' : SCREEN_TAB[run.screen] || 'Map').toLowerCase();
    return `<section class="army-view">
      <div class="box army-top"><div><h2 tabindex="-1">${esc(s.name)}</h2><p class="muted">${esc(armyProgressLine(Run.armyProgress(run)))}</p>
        ${ui.dismissed ? `<p class="good">${esc(ui.dismissed)}</p>` : ''}
        ${canDismiss ? '<div class="row"><button type="button" class="btn ghost small" data-act="dismiss-pick">Dismiss a piece</button></div>' : ''}</div>
        <p><b class="amb">${esc(s.doctrine.name).toUpperCase()}</b> ${esc(s.doctrine.text)}</p>
        <p><b class="eldt">${esc(s.track.name).toUpperCase()}</b> ${esc(s.track.text)}</p></div>
      <div class="box army-tools">
        <button type="button" class="btn ghost small" data-act="tab-back" data-id="">Back to the ${esc(where)}</button>
        ${lineup ? `<div class="row army-filters" role="group" aria-label="Filter your pieces">${labels.map(([key, label]) => `<button type="button" class="btn ${view.filter === key ? 'on' : 'ghost'} small" data-act="army-filter" data-id="${key}" aria-pressed="${view.filter === key}">${label}</button>`).join('')}</div>` : ''}
        <button type="button" class="btn ${view.compare ? 'on' : 'ghost'} small" data-act="army-compare" data-id="" aria-pressed="${view.compare}">Compare pieces</button>
      </div>
      ${occultBox()}
      <h2 class="section">Your pieces, by rank</h2>
      <div class="army-browser${view.compare ? ' comparing' : ''}">
        ${view.compare ? armyComparison(compare, status) : ''}<div class="army-grid">${groups || '<p class="muted">No pieces in this group.</p>'}</div>
      </div>
      <h2 class="section">Relics</h2>
      <div class="cards">${relics}</div>
    </section>`;
  }

  /* ---------- Fight screen ---------- */
  function fightStatus(g) {
    if (inLineup()) return 'Arrange';
    if (g.phase === 'deploy') return 'Arrange';
    if (ui.woke) return 'The master wakes';
    if (g.phase === 'over') return endTitle(g).title;
    const T = turnSlots(g);
    return T && T.side === 'enemy' ? 'Their turn' : 'Your turn';
  }
  // Whether the board waits for you (the turn plate lit).
  const fightReady = g => !!g && !inLineup() && g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.woke && !ui.scene && !ui.lastFight;
  /* The turn plate (owner, 7 Dec 2026): whose turn it is, on a plate in the side's colour, and its two actions, the
   * maneuver and the tactical action, each still to take, taken, or (theirs) being taken. An extra move that waits
   * shows as a third. While their turn is handed over it still shows yours as it ended. */
  function turnSlots(g) {
    const F = foeStage(g);
    if (F) return F.pending && F.you ? { side: 'player', slots: F.you } : { side: 'enemy', slots: F.slots };
    if (!g || g.phase !== 'battle') return null;
    // Your last action is still playing and the turn not yet handed over: your turn as it ended.
    const Y = ui.youSlots;
    if (Y && Y.game === g && g.turn === 'enemy' && presK()) return { side: 'player', slots: Y.slots };
    return { side: g.turn, slots: slotsFrom(coordNow(g, g.turn)) };
  }
  const SLOT_LABEL = { maneuver: 'Maneuver', tactical: 'Tactical', extra: 'Extra' };
  const SLOT_SAY = { maneuver: 'Maneuver: a move that does not attack.', tactical: 'Tactical action: a move, an attack, or an action such as a prod.', extra: 'Extra move: a move a rule or relic gave.' };
  const SLOT_STATE = { open: 'still to take', done: 'taken', now: 'being taken', skip: 'not taken' };
  const SLOT_IC = { maneuver: 'm', tactical: 't', extra: 'x' };
  function turnPlate(g, status, ready) {
    const T = inLineup() || g.phase !== 'battle' || ui.lastFight ? null : turnSlots(g);
    const who = T ? (T.side === 'enemy' ? 'foe' : 'you') : 'none';
    const think = ui.thinking && who === 'foe' ? '<span class="think" aria-hidden="true"></span>' : '';
    const slots = T && T.slots ? ['maneuver', 'tactical', 'extra'].filter(k => T.slots[k]).map(k => {
      const st = T.slots[k], say = `${SLOT_SAY[k]} ${who === 'foe' ? 'Theirs' : 'Yours'}: ${SLOT_STATE[st]}.`;
      return `<span class="tp-slot ${k} ${st}" role="img" aria-label="${esc(say)}" title="${esc(say)}"><i class="ic ${SLOT_IC[k]}" aria-hidden="true"></i>${SLOT_LABEL[k]}</span>`;
    }).join('') : '';
    return `<span class="turn-plate ${who}"><span class="st" data-ready="${ready}">${think}${esc(status)}</span>${slots ? `<span class="tp-slots">${slots}</span>` : ''}</span>`;
  }
  function announceFightStatus(status) {
    const live = $('#fight-status');
    if (live.textContent !== status) live.textContent = status;
  }
  /* The turn's slots in motion: an extra action drops onto the plate as it is given, flaring as it lands; a slot
   * taken is stamped down in brass. */
  let slotSeen = null;
  function fxSlots() {
    const g = game(), k = animK();
    const T = g && page === 'run' && !ui.lastFight && g.phase === 'battle' && !inLineup() ? turnSlots(g) : null;
    const now = T && T.slots ? { g, side: T.side, s: Object.assign({}, T.slots) } : null, was = slotSeen;
    slotSeen = now;
    if (!now || !was || was.g !== g || was.side !== now.side || !k) return;
    for (const key of ['maneuver', 'tactical', 'extra']) {
      const a = was.s[key], b = now.s[key], el = a !== b && b && document.querySelector(`.fight-id .turn-plate .tp-slot.${key}`);
      if (!el) continue;
      if (!a) el.animate([{ transform: 'translateY(-24px)' }, { transform: 'translateY(-14px)' }, { transform: 'translateY(-6px)' }, { transform: 'none', filter: 'brightness(1.8)' }, { transform: 'translateY(-2px)', filter: 'brightness(1.8)' }, { transform: 'none' }],
        { duration: 300 * k, easing: 'steps(6, end)' });
      else if (b === 'done') el.animate([{ transform: 'scale(1.35)', filter: 'brightness(1.6)' }, { transform: 'scale(1.15)' }, { transform: 'none' }], { duration: 150 * k, easing: 'steps(3, end)' });
    }
  }
  function updateFightStatus() {
    const plate = $('.fight-id .turn-plate');
    if (!plate) return;
    const g = game(), status = fightStatus(g), html = turnPlate(g, status, fightReady(g));
    // The plate the page shows remembers what it was drawn from; it is drawn again only when that changes.
    if (plate.__plate !== html) {
      const t = document.createElement('template');
      t.innerHTML = html;
      const el = t.content.firstElementChild;
      el.__plate = html;
      plate.replaceWith(el);
    }
    fxSlots();
    announceFightStatus(status);
    paceNoteReady();
  }
  function fightAction(act, name, options = {}) {
    const { id, key, icon, uses, cost, meter, disabled, active, pressed, why, core, preferred, primary, prompt } = options;
    const state = active ? ' on' : primary ? '' : ' ghost';
    const mark = uses == null || (active && uses === 0) ? '' : `<span class="action-meter"><span aria-hidden="true">${uses === 0 ? 'Spent' : uses}</span><span class="sr">${uses === 0 ? 'Spent' : `${uses} ${uses === 1 ? 'use' : 'uses'} left`}</span></span>`;
    const [amount, resource] = cost?.split(' ') || [];
    const priceIcon = { sanity: 'i_sanity', silver: 'i_silver', parts: 'i_gear' }[resource];
    const price = cost ? `<span class="action-cost"><span aria-hidden="true">−${esc(amount)}</span>${spr(priceIcon, '', '')}<span class="sr">Costs ${esc(cost)}</span></span>` : '';
    const note = prompt ? `target-${act}${id ? `-${id}` : ''}` : '';
    const button = `<button type="button" class="btn fight-action${state}${primary ? ' action-primary' : ''}" data-act="${act}"${id == null ? '' : ` data-id="${esc(id)}"`}${key ? ` data-k="${esc(key)}"` : ''}${disabled ? ' disabled' : ''}${pressed == null ? '' : ` aria-pressed="${pressed}"`}${why ? ` title="${esc(why)}"` : ''}${note ? ` aria-describedby="${esc(note)}"` : ''}>
        ${icon ? spr(icon, '', '') : ''}<span class="action-name">${esc(name)}</span>${mark}${meter ? `<span class="action-meter">${esc(meter)}</span>` : ''}${price}
      </button>`;
    return {
      uid: `${act}:${id ?? ''}`, disabled, active, core, preferred, prompt,
      html: note ? `<div class="guided-action">${button}<p class="action-prompt" id="${esc(note)}">${esc(prompt)}</p></div>` : button,
    };
  }
  function fightActionPanel({ actions, extra, hint }, g) {
    let main = actions.filter(a => a.core || a.active);
    const optional = actions.filter(a => !main.includes(a));
    if (g.phase === 'battle' && !inLineup() && !ui.lastFight) {
      const slots = Math.max(0, 2 - main.length);
      // Keep the same buttons in place when the turn passes, even though their readiness changes.
      const resting = g.turn !== 'player' || ui.busy;
      const ready = optional.filter(a => !a.disabled);
      if (resting && ui.fightMain && ui.fightMain.game === g) {
        // Their turn: every button keeps the place it had on yours, and one that is gone (End turn) leaves its place
        // empty, so nothing beside the board moves while the horrors act.
        const kept = ui.fightMain.uids.map(uid => actions.find(a => a.uid === uid) || null);
        main = [...kept, ...main.filter(a => !kept.includes(a))];
      } else {
        const quick = resting ? (ui.quickFightActions || []).map(uid => optional.find(a => a.uid === uid)).filter(Boolean).slice(0, slots) : [
          ...ready.filter(a => a.preferred), ...ready.filter(a => !a.preferred),
        ].slice(0, slots);
        if (!resting) ui.quickFightActions = quick.map(a => a.uid);
        main.push(...quick);
      }
      // Two places at least, held empty when there is less to show, so the column below them stays put.
      while (main.length < 2) main.push(null);
      if (!resting) ui.fightMain = { game: g, uids: main.map(a => a && a.uid) };
    }
    const shown = main.filter(Boolean);
    const rest = optional.filter(a => !shown.includes(a));
    const enabled = rest.filter(a => !a.disabled), disabled = rest.filter(a => a.disabled);
    if (!rest.length) ui.fightActionsOpen = false;
    const open = rest.length > 0 && !!ui.fightActionsOpen;
    const buttons = list => list.map(a => a ? a.html : '<span class="fight-action-held" aria-hidden="true"></span>').join('');
    return `<section class="fight-acts" aria-label="Battle actions">
      ${main.length ? `<div class="fight-action-main">${buttons(main)}</div>` : ''}
      ${hint && !shown.some(a => a.prompt) ? `<div class="action-guidance">${hint}</div>` : ''}
      ${ui.lastFight ? '' : `<div class="fight-action-tools">
        ${rest.length ? `<button type="button" class="btn ghost action-tools-toggle" data-act="fight-actions" aria-label="${shown.length ? 'More actions' : 'Actions'}" aria-expanded="${open}" aria-controls="fight-action-extra">Actions</button>` : ''}
        <button type="button" class="btn ghost" data-act="rulesin" aria-label="Fight rules"><span class="fight-rules-prefix">Fight</span> Rules</button>
      </div>`}
      ${rest.length ? `<div id="fight-action-extra" class="fight-action-extra" ${open ? '' : 'hidden'}>
        ${enabled.length ? `<div class="fight-action-list" role="group" aria-label="Available actions">${buttons(enabled)}</div>` : ''}
        ${disabled.length ? `<div class="action-group-label" id="unavailable-actions">Unavailable</div><div class="fight-action-list" role="group" aria-labelledby="unavailable-actions">${buttons(disabled)}</div>` : ''}
      </div>` : ''}${extra}
    </section>`;
  }
  function renderFight() {
    const g = game();
    const f = ui.lastFight || run.fight;
    const isBoss = f.kind === 'boss';
    const lu = inLineup();
    const status = fightStatus(g);
    const ready = fightReady(g);
    const turn = lu || g.phase === 'deploy' ? `${Engine.armySize(g.armies.player)} vs ${Engine.armySize(g.armies.enemy)} pieces` : `Turn ${g.turnCount}`;
    const rep = ui.report && ui.report.items ? ui.report : { items: [] };
    const first = rep.items[0], more = rep.items.length - 1;
    const lead = (first && first.icon ? `<span class="rep-icon">${spr(first.icon, '', '◆')}</span>` : '<span class="dot"></span>') + repSlot(first);
    const acts = renderActions();
    const wake = isBoss ? C.wakeOf(g, C.BOSSES[f.boss]) : null;
    // The wake's live counter, beside the turn: what is left before the master wakes, or that it is awake.
    const findChip = f.buried && g.phase === 'battle' ? `<span class="find-chip" title="Finds hidden in the walls, and dug out">Finds ${f.buried.length}${f.dug ? ` · ${f.dug} dug` : ''}</span>` : '';
    const wakeChip = wake ? `<span class="wake-chip ${wake.awake ? 'on' : ''}" aria-label="${esc(C.wakeCounter(wake))}"><span class="ic" aria-hidden="true"></span>${esc(C.wakeCounter(wake))}</span>` : '';
    const pressChip = !lu && !ui.lastFight ? pressureChip(g) + breakChip(g) : '';   // Combat rules (pressure; the Breaking's count)
    const fieldChip = lu || g.phase === 'deploy' ? fieldChips(f, g) : '';   // Combat rules: the fight's condition and objective
    /* On a wide screen the report stands above your army and the action controls above theirs. */
    return {
      info: `<section class="box fight-info ${isBoss ? 'boss' : ''}" aria-label="The fight">
          <div class="fight-id">${isBoss ? `<span class="tile foe">${spr(C.BOSSES[f.boss].sprite, '', '☠')}</span>` : ''}<div><span class="fid-top"><span class="name">${esc(f.name)}</span><span class="tc">${turn}</span></span><span class="turn">${turnPlate(g, status, ready)}${wakeChip}${findChip}${fieldChip}${pressChip}</span></div></div>
          <button type="button" class="report ${first ? first.cls : ''} ${ui.fresh ? 'fresh' : ''}" data-tip="report" data-act="report-more" aria-label="Show full move report" aria-describedby="fight-report-preview">${lead}<span class="rep-line"><span id="fight-report-preview" class="rep-text">${esc(first ? first.text : '')}</span>${more > 0 ? `<span class="rep-more" aria-hidden="true">+${more}</span>` : ''}</span></button>
          <span class="sr" aria-live="polite">${esc(rep.items.map(x => x.text).join(' '))}</span>
        </section>`,
      actions: fightActionPanel(acts, g),
      you: lu || (!ui.lastFight && Run.canEditLineup(run)) ? lineupRoster('player') : renderRoster('player'),
      foe: lu ? lineupRoster('enemy') : renderRoster('enemy'),
      motes: animK() ? (mountedFight?.game === g && mountedFight.panels.motes || boardMotes()) : '',
      wake: renderWake(),
      end: renderEndcard(),
      ctx: ctxPanel(),   // Interaction: the chosen soldier's own actions, under it
    };
  }

  /* The lineup step's bar and its two rows of chips, the lineup and the bench: a chip moves across when it is
   * tapped (or Enter on the keyboard's cursor). With all places full, a bench piece waits, chosen, for the lineup
   * piece it replaces. No weight or price is shown anywhere: what a piece brings shows in the horrors' column. */
  const isWitness = uid => uid && run?.witnesses?.includes(uid);
  const witnessPin = uid => isWitness(uid) ? '<span class="witness-pin" aria-hidden="true"></span>' : '';
  function lineupChip(u, row, cursor) {
    const cur = cursor === u.uid;
    const badges = abilityBadges(u.quirks), badge = badges ? `<span class="pc-badge">${badges}</span>` : '';
    const rk = INFO[u.type].mover ? `<span class="pc-rk">${INFO[u.type].rank}</span>` : '';
    // Under an ordeal that bends ranks, the rank it would fight at, in chalk.
    const fa = chalk(fightsAs(game(), { owner: 'player', r: 0, c: 0, type: u.type }, u.type), 'pc-chalk');
    const relapsed = Run.benched(run, u);
    const where = Run.relapses(run, u) ? 'relapsed to the horrors' : relapsed ? 'sitting out' : row === 2 ? 'committed reinforcement: send to the bench' : row === 0 ? 'starting on the board: send to the bench' : 'on the bench: take the field';
    return `<button type="button" class="pc you lu-chip ${ui.luSel === u.uid ? 'sel' : ''} ${cur ? 'cursor' : ''}" data-act="${inLineup() ? 'lu' : 'arrange-unit'}" data-id="${u.uid}" data-tip="unit:${u.uid}" aria-label="${esc(`Your ${Run.roleName(u)}${unitNote(u) ? ' (' + unitNote(u) + ')' : ''}, ${where}${isWitness(u.uid) ? ', witness pledged' : ''}`)}" ${relapsed ? 'disabled' : ''}>${pieceSpr(u.admitted ? 'enemy' : 'player', u)}${rk}${fa}${badge}${witnessPin(u.uid)}${u.admitted ? '<span class="admission-strap"></span>' : ''}</button>`;
  }
  function lineupActions() {
    const why = Run.lockWhy(run);
    let hint = '';
    if (ui.luSel) hint = 'Now the piece it replaces.';
    else if (why) hint = why;
    const pa = !why && Run.effCount(run, 'professional_army') && run.fight.lineup.length > 10 ? 'The Regulars’ Manual: field 10 or fewer' : '';
    const actions = [fightAction('lock', 'Arrange', { core: true, primary: true, disabled: !!why, why })];
    if (run.fight.bench.length || run.alternateLineup) actions.push(fightAction('lineup-save', 'Save alternate lineup'));
    if (run.alternateLineup) actions.push(fightAction('lineup-switch', 'Switch lineup'));
    if (run.fight.game) actions.push(fightAction('lineup-cancel', 'Cancel', { core: true }));
    // The Excavation (a variant): the fight's ground, one of the floor's layouts (L cycles).
    const grounds = Run.groundChoices(run);
    if (grounds.length > 1) actions.push(fightAction('ground', `Ground ${grounds.indexOf(run.fight.board) + 1} of ${grounds.length}`, { icon: C.RULE_ICON.lay, key: 'L', core: true, why: 'The Excavation: choose this fight’s ground from the floor’s layouts.' }));
    return { hint: (hint || pa) ? `<span class="hint ${hint ? 'warn' : ''}">${esc(hint || pa)}</span>` : '', extra: '', actions };
  }
  /* The army columns in the lineup step: yours as the lineup stands, theirs as that lineup would meet them, by rank
   * (their kinds and counts, never their squares: they are not placed until the lineup is locked). */
  function lineupRoster(side) {
    const you = side === 'player', R = ROSTER[side];
    const field = you ? lineupUnits().sort(byUnit) : [], cursor = you && ui.kbd ? luCursorUid() : null;
    const waiting = you ? new Set((game().mods.player.kennel || []).map(u => u.unit)) : null;
    const army = you ? field.filter(u => !waiting.has(u.uid)).reduce((a, u) => { a[u.type] = (a[u.type] || 0) + 1; return a; }, { banner: 1 }) : hostNow();
    const before = !you && ui.hostFresh ? ui.hostFresh.before : null;
    const rkTag = t => INFO[t].mover ? `<span class="pc-rk">${INFO[t].rank}</span>` : '';
    const ruled = you ? [] : C.doctrineTypes(game().mods.enemy);
    const types = TYPES.filter(t => army[t]).sort(byRank);
    const groups = types.map(t => {
      const n = army[t], fresh = before ? Math.max(0, n - (before[t] || 0)) : 0, name = nm(side, t);
      let chips = '';
      if (you && t !== 'banner') for (const u of field.filter(x => x.type === t && !waiting.has(x.uid))) chips += lineupChip(u, 0, cursor);
      else for (let i = 0; i < n; i++) chips += `<span class="pc ${R.cls} ${you ? '' : 'hidden'} ${i >= n - fresh ? 'new' : ''}" data-tip="type:${side}:${t}" tabindex="0" role="img" aria-label="${esc(name)}">${unitSpr(side, t)}${rkTag(t)}</span>`;
      const star = ruled.indexOf(t) >= 0 ? '<span class="ruled">✦</span>' : '';
      return `<div class="rg"><div class="rg-head" data-tip="type:${side}:${t}"><span class="rg-rk${INFO[t].mover ? '' : ' word'}">${rankOf(t)}</span><span class="rg-nm">${esc(name)}</span>${star}</div><div class="rg-pcs">${chips}</div></div>`;
    }).join('');
    const total = Object.values(army).reduce((a, b) => a + b, 0);
    const small = you ? `<span class="${rolled('lineup', run.fight.lineup.length)}">${run.fight.lineup.length}/${Run.fieldCap(run)}</span> fielded` : `${total} pieces`;
    const bench = you ? benchUnits().sort(byUnit) : [];
    const reserve = you && run.relics.some(id => ['reserve_battalion', 'second_line', 'emergency_commission', 'final_muster'].includes(id))
      ? bench.filter(u => INFO[u.type].mover && !Run.benched(run, u)) : [];
    const priority = reserve.length ? `<label class="small">First reserve
      <select data-reserve-lead><option value="">Roster order</option>${reserve.map(u =>
        `<option value="${esc(u.uid)}" ${u.uid === run.reserveLead ? 'selected' : ''}>${esc(Run.roleName(u))}</option>`).join('')}</select></label>` : '';
    // The bench stands first, so a piece sent there stays in sight; tap it to bring it back.
    const benchUi = bench.length ? `<div class="rg lu-bench"><div class="rg-head"><span class="rg-rk word">Bench · ${bench.length}</span>${priority}</div><div class="rg-pcs">${bench.map(u => lineupChip(u, 1, cursor)).join('')}</div></div>` : '';
    const reinforcements = waiting?.size ? `<div class="rg"><div class="rg-head"><span class="rg-rk word">Reinforcements · ${waiting.size}</span></div><div class="rg-pcs">${field.filter(u => waiting.has(u.uid)).map(u => lineupChip(u, 2, cursor)).join('')}</div></div>` : '';
    const roster = you ? groups + reinforcements : compactEnemyRoster(groups, types.map(t => enemyRankButton(t, army[t], army[t])));
    const guide = you && !inLineup() ? `<p class="arrange-roster-hint">${ui.luSel ? 'Select a fielded piece or its square to replace it.' : 'Select a piece to field or bench it. Move pieces on the board to arrange.'}</p>` : '';
    const presets = you && !inLineup() && (bench.length || run.alternateLineup) ? `<div class="arrange-presets" role="group" aria-label="Lineup presets"><button type="button" class="btn ghost small" data-act="lineup-save" title="Save the current fielded pieces as your alternate lineup">Save alternate</button>${run.alternateLineup ? '<button type="button" class="btn ghost small" data-act="lineup-switch" title="Swap the active and alternate lineups">Switch lineup</button>' : ''}</div>` : '';
    return `<section class="armycol ${R.cls}" aria-label="${R.label}"><div class="armycol-head"><b>${R.head}</b><small>${small}</small></div>${guide}${presets}${benchUi}${roster}</section>`;
  }

  /* The Rules in force card (docs/ROGUELIKE.md 3.9): both sides' rules for this fight, in its own window (the
   * Fight rules button, T), so it never pushes the board about. */
  function rulesBox() {
    const g = game(), f = ui.lastFight || run.fight;
    if (!g || !f) return '';
    const isBoss = f.kind === 'boss';
    const R = C.rulesInForce({ g, startId: run.mode === 'run' ? run.startId : null, variant: run.mode === 'run' && !!run.variant, relics: run.relics || [], boss: isBoss ? C.BOSSES[f.boss] : null, act: run.mode === 'run' ? run.act : 0 });
    const li = x => `<li class="rif-${x.kind}">${x.icon ? `<span class="rep-icon">${spr(x.icon, '', '◆')}</span>` : '<span class="dot"></span>'}<span><b>${esc(x.name)}.</b> ${glossaryText(x.text, x.name)}</span></li>`;
    const col = (head, list, empty) => `<div class="rif-col"><h3>${head}</h3>${list.length ? `<ul>${list.map(li).join('')}</ul>` : `<p class="muted">${empty}</p>`}</div>`;
    const held = run.mode === 'run' ? Run.terrorsHeld(run) : [];
    const terror = held.length ? `<section class="rif-terror"><h3>Terror ${run.terror}</h3><ul>${held.map(t => `<li><b>${esc(t.name)}.</b> ${esc(t.line)}</li>`).join('')}</ul></section>` : '';
    return `<h2 id="fight-rules-heading">Rules in force</h2><section class="rules-in-force" aria-label="Rules in force">${col('Yours', R.yours, 'Only the usual rules.')}${col('Theirs', R.theirs, 'Only the usual rules.')}</section>${terror}${combatBox(g, f)}${mindBox(g, f)}`;
  }
  /* Fight rules' "The turn and the field" (docs/COMBAT.md): the combat rules this fight plays, as both views print them
   * (the side mods), its battlefield condition first. A fight with none of them plays the classic rules. */
  const COMBAT_TURN = ['coord', 'endTurn', 'support', 'swap', 'exploit', 'decline', 'probe', 'pressure', 'forwardDeploy'];
  const COMBAT_HELD = { endTurn: 'coord', decline: 'exploit' };
  function combatBox(g, f) {
    const held = id => { const k = COMBAT_HELD[id] || id; return !!(g.mods.player[k] || g.mods.enemy[k]); };
    const rules = COMBAT_TURN.filter(held), conds = ['manuscript', 'shelves'].filter(id => g.mods.enemy[id]);
    // Combat rules (the objectives): the Breach or the Breaking, listed with the battlefield conditions when the fight holds one.
    const objs = OBJECTIVE_IDS.filter(id => g.mods.enemy[id] || g.mods.player[id]);
    if (!rules.length && !conds.length && !objs.length) return '';
    const li = (id, cls) => {
      const t = C.RULE_TIPS[id] || '', at = t.indexOf(': ');
      const body = at > 0 ? `<b>${esc(t.slice(0, at))}.</b> ${glossaryText(t.charAt(at + 2).toUpperCase() + t.slice(at + 3))}` : `<b>${esc(C.RULE_NAMES[id] || id)}.</b> ${glossaryText(t)}`;
      // A condition carries its own mark from the board; an objective its rule's plaque.
      const icon = cls === 'rif-cond' ? `<span class="howto-mark${id === 'manuscript' ? ' manu' : ''}" aria-hidden="true"></span>` : `<span class="rep-icon">${spr(C.RULE_ICON[id] || 'i_star', '', '◆')}</span>`;
      return `<li class="${cls}">${icon}<span>${body}</span></li>`;
    };
    const none = f.kind === 'boss' ? 'A master’s fight has its ordeal instead of a battlefield condition.' : 'This fight has no battlefield condition.';
    return `<section class="rif-combat" aria-label="The turn and the field"><h3>The turn and the field</h3>
      ${conds.length ? `<ul>${conds.map(id => li(id, 'rif-cond')).join('')}</ul>` : `<p class="muted">${esc(none)}</p>`}
      ${objs.length ? `<ul class="rif-objs">${objs.map(id => li(id, 'rif-obj')).join('')}</ul>` : ''}
      ${rules.length ? `<ul>${rules.map(id => li(id, 'rif-rule')).join('')}</ul>` : ''}</section>`;
  }
  /* Fight rules' "Your mind" (docs/SANITY.md 14): what this fight costs your sanity, in a descent only. */
  const MIND_WORD = { lucid: 'Lucid', steady: 'Steady', shaken: 'Shaken', broken: 'Broken' };
  const MIND_SAY = { lucid: 'Three quarters of your limit or more.', steady: 'Nothing special.', shaken: 'One of your pieces starts each fight face up.', broken: 'Pieces start face up and every loss in a fight shows one more; no Steel.' };
  function mindLines(g, f) {
    if (!run || run.mode !== 'run') return [];
    const P = Run.startOf(run) || {}, R = (P.run && P.run.toll) || null, fx = Run.effects(run).run;
    const field = f.field || (f.lineup || []).length || 0, L = C.routLines(field), out = [];
    let reading = '';
    const and = list => list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list.join('');
    const kinds = list => and(list.filter((t, i) => list.indexOf(t) === i).map(t => C.plural('player', t)));
    if (R && R.free) reading = ` Your ${kinds(R.free)} cost nothing; the rest cost ${R.staff === 2 ? 'double' : R.staff + ' times as much'}.`;
    else if ((P.animals || []).length || (P.machines || []).length) reading = ` Your ${kinds((P.animals || []).concat(P.machines || []))} cost half, rounded down.`;
    out.push({ name: 'The toll', icon: 'i_skull', text: `Each piece of yours that falls costs sanity: ${C.SANITY.toll.runner} for a 1 or 2, ${C.SANITY.toll.sapper} for a 3, 4 or 5, ${C.SANITY.toll.warlord} for a 6 or 7; traps nothing.${reading}${fx.tideDue ? ' The tide takes it when the fight ends, for each piece still down; each fallen Offering pays the dearest other.' : ''}` });
    if (field) {
      // Soldiers fallen, each once; the near-destruction line; the victory's own sanity (docs/SANITY.md 23).
      const near = Math.max(2, Math.ceil(field * C.SANITY.nearRout));
      const nearSay = near <= L.h ? ` ${near} of ${field} fallen routs the fight.` : '';
      const fallen = f.falls != null ? ` Fallen so far: ${Run.casualtiesOf(f)} (each soldier once).` : '';
      out.push({ name: 'The rout', icon: 'i_skull', text: `Past ${L.q} fallen, +${C.SANITY.rout.quarter} each; past ${L.h}, +${C.SANITY.rout.half}.${fallen}${nearSay} A win gives back ${C.SANITY.victory}; with ${L.few} or fewer fallen, ${C.SANITY.rollCall.few} more, with none ${C.SANITY.rollCall.clean} more.` });
    }
    const n = g && g.pieces ? g.pieces.filter(p => p.owner === 'enemy' && p.alive && p.type === 'seer').length : 0;
    if (n) out.push({ name: C.plural('enemy', 'seer'), art: unitSpr('enemy', 'seer'), text: `${n === 1 ? 'Their Listener stands' : `${n} of their Listeners stand`}: every fall of yours costs ${C.listenerCharge(n)} more.` });
    const pm = (g && g.mods && g.mods.player) || {};
    if (pm.stare || f.lineup) out.push({ name: 'The stare', icon: 'i_stare', text: pm.mirror ? 'Your Hand Mirror shuts the Eyes and the Cyclops: they do not stare.' : `As each of your turns ends, each open Eye with a piece of yours beside it${C.SANITY.stareMoved ? ' that moved this turn' : ''} costs ${C.SANITY.stare}, and so does a shown Cyclops.` });
    const mind = Run.mindOf(run);
    const say = { lucid: `At three quarters of your limit or more (and at least ${C.SANITY.lucidMin}).`, steady: 'Nothing special.', shaken: 'Under a quarter of your limit: one of your pieces starts each fight face up.', broken: `At zero: ${C.SANITY.brokenShown} of your pieces start each fight face up, and each further loss in a fight shows one more (one a turn at most). Any sanity regained lifts it.` };
    out.push({ name: `Your mind: ${MIND_WORD[mind]}`, icon: mind === 'broken' ? 'i_fear' : 'i_sanity', text: say[mind] });
    for (const [id, count] of Object.entries(C.relicCounts(run.pacts || []))) {
      const item = C.PACTS[id];
      if (item) out.push({ name: item.name, icon: item.icon, text: count > 1 ? item.stack.line(count) : item.text });
    }
    if (run.witnesses?.length) out.push({ name: C.WITNESS_PAGE.name, icon: 'i_lore_names', text: C.WITNESS_PAGE.text });
    if (pm.composure) out.push({ name: 'Composure', icon: 'i_admission', text: 'Their losing attacks cannot draw back.' });
    if (f.relapsed && f.relapsed.length) out.push({ name: 'Relapse', icon: 'i_ward', text: f.relapsed.map(t => nm('enemy', t)).join(', ') });
    if (f.kind === 'boss') for (const text of Run.bargainLines(run, run.act)) {
      out.push({ name: 'Bargain', icon: 'i_bargain_trade', text });
    }
    if (run.ritebook && run.ritebook.length) out.push({ name: run.startId === 'order' ? 'Tide-Book' : 'Rites', icon: 'n_reading',
      text: run.startId === 'order' ? 'Read two different rites with V. They stay in the Tide-Book, and the first reading while Lucid costs one less.' : 'Open your book with V. The first reading while Lucid costs one less.' });
    if (f.kind === 'boss' && f.wake) out.push({ name: 'Its wake', icon: 'i_wake', text: `When it wakes you lose ${C.SANITY.wake[Math.max(0, Math.min(5, run.act - 1))]} sanity. Destroyed before it wakes, it gives back ${C.SANITY.bossSleep}, not ${C.SANITY.bossWin}.` });
    return out;
  }
  function mindBox(g, f) {
    const list = mindLines(g, f);
    if (!list.length) return '';
    return `<section class="rif-mind" aria-label="Your mind"><h3>Your mind</h3><ul>${list.map(x => `<li class="rif-nerve"><span class="rep-icon">${x.art || spr(x.icon, '', '◆')}</span><span><b>${esc(x.name)}.</b> ${glossaryText(x.text, x.name)}</span></li>`).join('')}</ul></section>`;
  }

  function renderBoard() {
    const g = game();
    const lights = lampSources();
    const pb = deduceMode() === 'off' ? null : playerBelief();
    const eb = settings.enemyView && g.phase !== 'deploy' ? enemyBelief() : null;
    const sel = ui.sel ? byId(ui.sel) : null;
    // Interaction: a kept soldier's moves are lit only while the board is yours to move on (never in the horrors' turn).
    const moves = sel && g.phase === 'battle' && g.turn === 'player' && !ui.lastFight ? Engine.movesFor(g, sel) : [];
    // Target marks (Deduction help on): on the horrors the chosen soldier can attack, from your view.
    const tmarks = {};
    if (pb && sel && !(sel.borrowed && !sel.revealed)) for (const m of moves) if (m.attack && !tmarks[m.attack]) { const q = byId(m.attack); if (q && q.owner !== 'player') tmarks[m.attack] = targetMark(sel, q, pb); }
    const routeAt = routeCells();
    const wire = new Set();
    const links = [];
    for (const side of ['player', 'enemy']) {
      // Every link stands drawn: the wire and the Spare Spool's segments.
      const all = Engine.wireLinks(g, side);
      if (!all.length) continue;
      for (const [r, c] of Engine.wireCells(g, side)) wire.add(r + ',' + c);
      for (const [a, b] of all) links.push(`<line x1="${a.c + .5}" y1="${a.r + .5}" x2="${b.c + .5}" y2="${b.r + .5}" class="wire-shadow"/><line x1="${a.c + .5}" y1="${a.r + .5}" x2="${b.c + .5}" y2="${b.r + .5}" class="wire-thread"/>`);
    }
    const wireOverlay = links.length ? `<svg class="watch-wire-overlay" viewBox="0 0 ${g.cols} ${g.rows}" preserveAspectRatio="none" aria-hidden="true">${links.join('')}</svg>` : '';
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
    // The Runner’s Field Notes at placement: the horrors that may be picked lit, the picked ones ringed. Survey: the 3s that may
    // survey. The Missing Courier’s Dispatch: the horrors the fallen runner's word may show.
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
    const sigL = ui.sigMode && g.phase === 'battle' && !ui.lastFight ? sigLight() : null;
    // Combat rules: Probe and the swap's picks; the battlefield's marked squares; the piece that took the turn's first
    // action (all from your own view).
    const pairL = ui.pairMode && g.phase === 'battle' && g.turn === 'player' && !ui.lastFight ? pairLight() : null;
    const marks = fieldMarks(g);
    // Combat rules (the objectives): the Breach's back rows, and who stands on them (your view).
    const bmarks = breachMarks(g);
    // Deduction help on: the horrors that may still be their book, outlined when three or fewer (or a pressure group).
    const vols = pb ? bookCands(g, pb) : null, volSet = new Set(vols || []);
    const left = !ui.lastFight ? turnLeft(g) : null, acted = new Set(left ? left.not : []);
    // The Dig's walls at placement: the walls that may move, then where the chosen one may go.
    // The Pencilled Plan in battle (batch I2) lights its shelves and squares the same way.
    const earthOn = ui.earthMode && g.phase === 'battle' && g.turn === 'player' && !ui.lastFight;
    const layL = (ui.layMode && g.phase === 'deploy') || earthOn ? (() => { const ts = earthOn ? earthTargets() : layTargets(), sq = {}, from = earthOn ? ui.earthFrom : ui.layFrom;
      if (!from) for (const t of ts) sq[t.from.join(',')] = 'can-gaze';
      else { sq[from.join(',')] = 'cursor'; for (const t of ts.filter(x => x.from[0] === from[0] && x.from[1] === from[1])) sq[t.to.join(',')] = 'can-move'; }
      return sq; })() : null;
    // Barricades raised by an Engineer's Kit (either side's): drawn over the floor, and nothing enters them.
    const bars = Engine.barricades(g);
    const isBar = (r, c) => bars.some(([br, bc]) => br === r && bc === c);
    // The Fallen Officer’s Sword: on the turn it is live, the pieces that may avenge are lit until one has moved.
    const avengers = g.phase === 'battle' && g.turn === 'player' && !ui.sel && !prodLit && !tradeLit ? avengersNow(g) : [];
    const floor = run && run.mode === 'run' ? run.act : 1;
    const FT = (FD.FloorTiles && FD.FloorTiles[floor]) || null;
    const tile = (kind, r, c, n) => FT ? S.url(`t_f${floor}_${kind}_${(r * 7 + c * 3 + (r * c) % 5) % n}`) : S.url(kind === 'floor' ? 't_floor_' + ((r * 7 + c * 3) % 6) : 't_water');
    const isEye = (r, c) => (g.eyes || []).some(([er, ec]) => er === r && ec === c);
    const candles = (g.phase !== 'deploy' && g.mods.player.ord_candles && g.memo && g.memo.player && g.memo.player.candles) || [];
    // The Drowning Vault: the rows the sea has taken are seawater; the rows it takes next show ripples (both public).
    const vault = g.phase === 'battle' || g.phase === 'over' ? (Engine.vaultOf && Engine.vaultOf(g)) : null;
    const sea = r => !!(vault && vault.flooded.indexOf(r) >= 0), rippled = r => !!(vault && g.phase === 'battle' && vault.warned.indexOf(r) >= 0);
    const habits = {};
    if (g.phase === 'deploy' && g.mods.player.ord_oldHabits && ordealsOn(g).some(o => o.id === 'oldHabits')) for (const e of g.oldSetup || []) habits[e.r + ',' + e.c] = { k: e.k, title: e.k.charAt(0) === 'r' ? 'rank ' + e.k.slice(1) : e.k === 'mine' ? 'a trap' : 'your Lullaby' };
    // An Eye is drawn shut under the Hand Mirror (while it is not turned), and once a turned Eye has seen.
    const turner = Engine.eyesTurner(g), open = Engine.openEyes(g);
    const eyeShut = (r, c) => turner ? !open.some(([er, ec]) => er === r && ec === c) : !!g.mods.player.mirror;
    // The stare (docs/SANITY.md 6.1): an open Eye with a piece of yours beside it opens its lid (public: both see it).
    const staresAt = (r, c) => !!(g.mods.player.stare && !g.mods.player.mirror && g.phase === 'battle' && turner !== 'player' && !eyeShut(r, c) &&
      Engine.DIRS.some(([dr, dc]) => { const q = Engine.inBounds(g, r + dr, c + dc) && Engine.pieceAt(g, r + dr, c + dc); return !!(q && q.owner === 'player'); }));
    // The horrors' last moves (their turn's, two under two actions a turn): where each started, the squares it crossed,
    // where it ended.
    const fm = !ui.lastFight && g.phase === 'battle' && ui.foeMove ? ui.foeMove.list : null;
    const trailOf = (m, r, c) => {
      const [fr, fc] = m.from, [tr, tc] = m.to;
      if (r === fr && c === fc) return 'from';
      if (r === tr && c === tc) return 'to';
      if (fr === tr && r === fr && c > Math.min(fc, tc) && c < Math.max(fc, tc)) return 'mid';
      if (fc === tc && c === fc && r > Math.min(fr, tr) && r < Math.max(fr, tr)) return 'mid';
      return '';
    };
    const trailAt = (r, c) => {
      for (let i = fm ? fm.length - 1 : -1; i >= 0; i--) { const t = trailOf(fm[i], r, c); if (t) return t; }   // the newest move first
      return '';
    };
    // The turn on the screen: where each of their actions ended carries its slot's mark (the maneuver's stride, the
    // tactical action's blade), as on the turn's slots; and while one is announced, the piece that will act is marked.
    const trailSlot = (r, c) => {
      for (let i = fm ? fm.length - 1 : -1; i >= 0; i--) if (fm[i].slot && fm[i].to[0] === r && fm[i].to[1] === c) return fm[i].slot;
      return '';
    };
    const cue = (F => (F && F.cue) || null)(foeStage(g));
    const notes = (run && run.fight && run.fight.notes) || {};
    const cells = [];
    for (let r = 0; r < g.rows; r++) {
      for (let c = 0; c < g.cols; c++) {
        const cls = ['cell'];
        const lake = Engine.isLake(g, r, c);
        let style;
        if (lake && isBar(r, c)) {
          const f = FT ? tile('floor', r, c, FT.floor) : S.url('t_floor_' + ((r * 7 + c * 3 + (r * c) % 5) % 6));
          cls.push('lake', 'barricade');
          style = `--w1:url(${f});--w2:url(${f})`;
        } else if (lake && sea(r) && !isEye(r, c)) {
          // The Drowning Vault's sea: seawater, whatever the floor.
          cls.push('lake', 'sea');
          style = `--w1:url(${S.url('t_water')});--w2:url(${S.url('t_water@2')})`;
        } else if (!lake && Engine.poolAt(g, r, c)) {
          cls.push('tidepool');
          style = `--w1:url(${S.url('t_water')});--w2:url(${S.url('t_water@2')})`;
        } else if (lake) {
          cls.push('lake');
          // Seawater moves; shelving, brick, salt, iron and flesh keep still.
          const b1 = FT ? tile('block', r, c, FT.block) : S.url('t_water');
          const b2 = floor === 3 && FT ? S.url(`t_f3_block_${((r * 7 + c * 3 + (r * c) % 5) + 1) % FT.block}`) : FT ? b1 : S.url('t_water@2');
          style = `--w1:url(${b1});--w2:url(${b2})`;
          if (isEye(r, c)) cls.push('eye');
        }
        else style = `background-image:url(${FT ? tile('floor', r, c, FT.floor) : S.url('t_floor_' + ((r * 7 + c * 3 + (r * c) % 5) % 6))})`;
        if (g.phase === 'deploy') {
          if (Engine.inZone(g, 'player', r, c)) cls.push('zone');
          if (ds && !Engine.pieceAt(g, r, c) && Engine.canSwapInZone(g, 'player', ds, { r, c })) cls.push('can-move', 'zone');
        }
        // The Miner's Lamp (a Dig artefact, js/fieldwork.js): the squares a lifted lamp lights, public to both sides.
        if (g.phase === 'battle' && Engine.lampLit && Engine.lampLit(g, 'player', r, c)) cls.push('lamplit');
        if (lm && g.phase !== 'deploy' && !fm) {
          if (lm.from[0] === r && lm.from[1] === c) cls.push('last-from');
          if (lm.to[0] === r && lm.to[1] === c) cls.push('last-to');
        }
        const mv = moveAt(moves, r, c);
        if (mv) cls.push(mv.attack ? 'can-attack' : 'can-move');
        const tm = mv && mv.attack ? tmarks[mv.attack] : null;
        if (tm) cls.push('tm-' + tm.out);
        if (tm && tm.know) cls.push('tk-' + tm.know);
        if (ui.sleightMode) { const sp = Engine.pieceAt(g, r, c); if (sp && Engine.sleightPieces(g, 'player').includes(sp)) cls.push(ui.sleightFirst === sp.id ? 'cursor' : 'can-gaze'); }
        if (prodLit) { const sp = Engine.pieceAt(g, r, c); if (sp && prodLit[sp.id]) cls.push(prodLit[sp.id]); }
        if (tradeLit) { const sp = Engine.pieceAt(g, r, c); if (sp && tradeLit[sp.id]) cls.push(tradeLit[sp.id]); }
        if (pickLit) { const sp = Engine.pieceAt(g, r, c); if (sp && pickLit[sp.id]) cls.push(pickLit[sp.id]); }
        if (fortLit) { const sp = Engine.pieceAt(g, r, c); if (sp && fortLit[sp.id]) cls.push(fortLit[sp.id]); }
        if (fortSq && fortSq.some(t => t.r === r && t.c === c)) cls.push('can-move', 'fortify');
        if (layL && layL[r + ',' + c]) cls.push(layL[r + ',' + c], 'fortify');
        if (sigL) { const sp = Engine.pieceAt(g, r, c); if (sp && sigL.lit[sp.id]) cls.push(sigL.lit[sp.id]); if (sigL.sq[r + ',' + c]) cls.push(sigL.sq[r + ',' + c], 'fortify'); }
        if (pairL) { const sp = Engine.pieceAt(g, r, c); if (sp && pairL[sp.id]) cls.push(pairL[sp.id]); }
        if (avengers.length) { const sp = Engine.pieceAt(g, r, c); if (sp && avengers.indexOf(sp.id) >= 0) cls.push('can-gaze'); }
        if (ui.clashAt && ui.clashAt[0] === r && ui.clashAt[1] === c) cls.push('clash');
        if (cue && cue.at.some(([cr, cc]) => cr === r && cc === c)) cls.push('foe-cue');
        if (cue && cue.aim && cue.aim[0] === r && cue.aim[1] === c) cls.push('foe-aim');
        const wired = wire.has(r + ',' + c);
        const chalked = g.phase === 'battle' && (g.memo.player?.watchChalk || []).some(m => m.r === r && m.c === c);
        let inner = chalked ? '<span class="watch-chalk-mark" title="Watchman’s Chalk: this square is marked." aria-hidden="true">×</span>' : '';
        if (lake && isBar(r, c)) inner += `<span class="barricade-art">${spr('x_barricade', '', '#')}</span>`;
        if (lake && isEye(r, c)) inner += `<span class="wall-eye${turner === 'player' ? ' turned' : ''}">${spr(eyeShut(r, c) ? 'x_eye_shut' : floor === 6 ? 'x_eye_flesh' : 'x_eye', '', 'O')}${staresAt(r, c) ? '<span class="lid-open" title="It stares"></span>' : ''}</span>`;
        if (lake && (g.burrow || []).some(([br, bc]) => br === r && bc === c)) inner += `<span class="mouth shelf" title="${!Engine.mouthJoined(g, r, c) ? 'A mouth. It opens when the second is cut.' : 'A mouth of the burrow. Stepping in comes out beside the other. Either side may.'}">${spr('x_mouth', '', '')}</span>`;
        if (!lake && rippled(r)) inner += `<span class="ripple" title="The sea takes this row at ${vault.next} losses">${spr('mk_ripple', '', '')}</span>`;
        // Candles for the Dead: a candle stub where a horror fell (public).
        if (candles.some(x => x[0] === r && x[1] === c)) inner += `<span class="candle" title="A candle: your pieces on or beside it are shown">${spr('mk_candle', '', '')}</span>`;
        // Combat rules: the Forbidden Manuscript's square, a passage of the Shifting Shelves (public).
        const fmk = marks[r + ',' + c];
        const bm = bmarks[r + ',' + c];
        if (bm && bm.edge) inner += `<span class="brc-edge ${bm.edge}" aria-hidden="true"></span>`;
        if (fmk) inner += `<span class="field-mark ${fmk.cls}" title="${esc(fmk.title)}" aria-hidden="true"></span>`;
        // Old Habits: in deployment, the pale mark of what stood on a square last fight (your own setup, your own view).
        const hab = g.phase === 'deploy' ? habits[r + ',' + c] : null;
        if (hab) inner += `<span class="habit" title="Last fight: ${esc(hab.title)}">${hab.k.charAt(0) === 'r' ? esc(hab.k.slice(1)) : unitSpr('player', hab.k)}</span>`;
        const p = Engine.pieceAt(g, r, c);
        const tr = trailAt(r, c);
        if (tr) inner += `<span class="trail ${tr}" aria-hidden="true"></span>`;
        const ts = tr === 'to' ? trailSlot(r, c) : '';
        if (ts) inner += `<span class="trail-slot ${ts}" aria-hidden="true"></span>`;
        // Interaction: a route's squares (small brass dots, a ring where it ends).
        const rd = routeAt[r + ',' + c];
        if (rd) inner += `<span class="route-dot${rd === 'end' ? ' end' : ''}" aria-hidden="true"></span>`;
        // Presentation pace: a move queued while the board was not yours (a ring where it goes).
        if (ui.queued && ui.queued.r === r && ui.queued.c === c && !p) inner += '<span class="route-dot end queued" aria-hidden="true"></span>';
        if (p && ui.slide && ui.slide.id === p.id) cls.push('sliding');
        if (p) inner += pieceHtml(p, pb, eb, sel, mv, notes[p.id], lights, acted.has(p.id));
        if (tm) inner += `<span class="tmark ${tm.out}${tm.know ? ' ' + tm.know : ''}" aria-hidden="true"></span>`;
        if (p && acted.has(p.id)) inner += '<span class="acted-mark" title="It has taken this turn’s first action" aria-hidden="true"></span>';
        if (bm && bm.threat) inner += '<span class="brc-mark threat" aria-hidden="true"></span>';
        if (bm && bm.hold) inner += '<span class="brc-mark hold" aria-hidden="true"></span>';
        if (p && volSet.has(p.id)) inner += `<span class="vol-cand${volSet.size === 1 ? ' one' : ''}" aria-hidden="true"></span>`;
        for (const gh of ui.ghosts) if (gh.r === r && gh.c === c) inner += `<span class="wraith">${pieceSpr(gh.side, gh)}</span>`;
        const words = p ? ', ' + (p.borrowed && !p.revealed ? 'a bought piece' : p.owner === 'player' ? 'your ' + pieceLabel('player', p) : p.revealed || g.phase === 'over' ? pl('enemy', p.type) : 'a hidden horror') + ((p.under && p.under.length) ? `, ${p.under.length + 1} on the square` : '') : lake && isEye(r, c) ? ', the Eye in the Wall' : lake && (g.burrow || []).some(([br, bc]) => br === r && bc === c) ? ', a mouth of the burrow' : lake && isBar(r, c) ? ', a barricade' : Engine.poolAt(g, r, c) ? ', flood' : '';
        const key = p?.id === ui.slide?.id && ui.slide ? inner.replace(/--slide-delay:[^;"]+/, '') : inner;
        const marked = tm ? ', ' + MARK_WORD[tm.out] + (tm.know ? ', ' + MARK_WORD[tm.know] : '') : '';
        const routed = rd ? (rd === 'end' ? ', where your route ends' : ', on your route') : '';
        cells.push({ classes: cls.join(' '), style, r, c, label: sq([r, c]) + words + (p && acted.has(p.id) ? ', it has acted this turn' : '') + (wired ? ', live tripwire' : '') + (chalked ? ', marked by Watchman’s Chalk' : '') + (fmk ? ', ' + fmk.label : '') + (bm ? breachWords(bm) : '') + (p && volSet.has(p.id) ? (volSet.size === 1 ? ', the only horror that may be their book' : ', a horror that may be their book') : '') + marked + routed + (ts ? `, where their ${SLOT_WORDS[ts]} ended` : ''), inner, key });
      }
    }
    // Coordinates are engraved in the stone round the board.
    const files = Array.from({ length: g.cols }, (_, c) => `<span>${'abcdefghij'[c]}</span>`).join('');
    const ranks = Array.from({ length: g.rows }, (_, r) => `<span>${g.rows - r}</span>`).join('');
    const lamp = settings.lamp ? `<canvas class="lamp" width="${g.cols * 16}" height="${g.rows * 16}" aria-hidden="true"></canvas>` : '';
    // The stone around the board: a mouth cut in it, or a lit place a 3 may cut one.
    let rims = '';
    if ((g.mods.player && g.mods.player.burrow) || (g.burrow || []).length) {
      const slots = [];
      for (let c = 0; c < g.cols; c++) { slots.push([-1, c, 'n']); slots.push([g.rows, c, 's']); }
      for (let r = 0; r < g.rows; r++) { slots.push([r, -1, 'w']); slots.push([r, g.cols, 'e']); }
      const said = (r, c) => !Engine.mouthJoined(g, r, c) ? 'A mouth in the stone. It opens when the second is cut.' : 'A mouth of the burrow, in the stone around the board. Stepping in comes out beside the other. Either side may.';
      for (const [r, c, side] of slots) {
        const open = (g.burrow || []).some(([br, bc]) => br === r && bc === c);
        const lit = sigL && sigL.sq[r + ',' + c];
        const cur = ui.kbd && ui.cursor && ui.cursor.r === r && ui.cursor.c === c;
        if (!open && !lit && !cur) continue;
        const cls = ['rim', side];
        if (lit) cls.push(lit);
        if (cur) cls.push('cursor');
        rims += `<button type="button" class="${cls.join(' ')}" data-act="rim" data-r="${r}" data-c="${c}" style="--i:${side === 'n' || side === 's' ? c : r}" aria-label="${esc(Engine.mouthName(g, r, c))}"${open ? ` title="${esc(said(r, c))}"` : ''}>${open ? `<span class="mouth wall">${spr('x_mouth_wall', '', '')}</span>` : ''}</button>`;
      }
    }
    return { game: g, cells, lamp, rims, files, ranks, wireOverlay };
  }

  // A figure stands on a base with its shadow under it (skin.js: base-you, base-foe, base-hid, pshadow).
  const STAND_FIG = '<i class="psh" aria-hidden="true"></i><i class="pb" aria-hidden="true"></i>';
  const stand = () => settings.frames ? '' : STAND_FIG;
  function idHash(id) { let x = 2166136261; for (const ch of String(id)) x = Math.imul(x ^ ch.charCodeAt(0), 16777619); return ((x >>> 0) % 1000) / 1000; }
  /* ---------- The lantern (owner, 2 Dec 2026: a much lighter version of the mock-up) ----------
   * Your pieces carry the light; the squares far from all of them sit a little in the dark (at most about a third,
   * in dithered pixel steps, never a gradient or a glow), and a piece there dims a little. Both armies stay easy to
   * read. Settings: Lantern light on the board. */
  const LAMP_R = 2.6, LAMP_MAX = 0.34;
  const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function lampSources() {
    const g = game();
    return g && settings.lamp ? g.pieces.filter(p => p.owner === 'player' && p.alive && p.r != null) : [];
  }
  function lampLight(src, x, y) {
    let nearest = LAMP_R * LAMP_R;
    for (const p of src) {
      const dx = x - p.c - .5, dy = y - p.r - .5;
      nearest = Math.min(nearest, dx * dx + dy * dy);
    }
    return Math.min(1, (1 - Math.sqrt(nearest) / LAMP_R) * 1.8);
  }
  // Every light sits at a cell centre, so it shares the same dither phase. The brightest stamp wins at each pixel.
  const LAMP_PIXELS = 16, LAMP_EDGE = Math.ceil(LAMP_R * LAMP_PIXELS), LAMP_DIAMETER = LAMP_EDGE * 2;
  const LAMP_ALPHA = Math.round(255 * LAMP_MAX);
  let lampStamp = null;
  function stampLamp(img, src) {
    if (!src.length) return;
    if (!lampStamp) {
      lampStamp = new Uint8Array(LAMP_DIAMETER ** 2);
      const origin = [{ r: 0, c: 0 }];
      for (let y = -LAMP_EDGE; y < LAMP_EDGE; y++) for (let x = -LAMP_EDGE; x < LAMP_EDGE; x++) {
        const v = (1 - lampLight(origin, .5 + (x + .5) / LAMP_PIXELS, .5 + (y + .5) / LAMP_PIXELS)) * 3;
        const lo = Math.floor(v), dither = BAYER4[(y & 3) * 4 + (x & 3)] / 16;
        lampStamp[(y + LAMP_EDGE) * LAMP_DIAMETER + x + LAMP_EDGE] = Math.round(255 * LAMP_MAX * (lo + (dither < v - lo ? 1 : 0)) / 3);
      }
    }
    const { data, width, height } = img;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 6; data[i + 1] = 5; data[i + 2] = 10; data[i + 3] = LAMP_ALPHA;
    }
    for (const { r, c } of src) {
      const left = c * LAMP_PIXELS + LAMP_PIXELS / 2 - LAMP_EDGE;
      const top = r * LAMP_PIXELS + LAMP_PIXELS / 2 - LAMP_EDGE;
      const right = Math.min(width, left + LAMP_DIAMETER), bottom = Math.min(height, top + LAMP_DIAMETER);
      const x0 = Math.max(0, left);
      for (let y = Math.max(0, top); y < bottom; y++) {
        let pixel = (y * width + x0) * 4 + 3, stamp = (y - top) * LAMP_DIAMETER + x0 - left;
        for (let x = x0; x < right; x++, pixel += 4, stamp++) {
          if (lampStamp[stamp] < data[pixel]) data[pixel] = lampStamp[stamp];
        }
      }
    }
  }
  let lampRaster = null, lampCanvas = null;
  function drawLamp() {
    const cv = $('.board canvas.lamp');
    if (!cv) return;
    const src = lampSources(), W = cv.width, H = cv.height, ctx = cv.getContext('2d');
    const key = `${W}x${H}:${src.map(p => `${p.r},${p.c}`).sort().join(';')}`;
    if (lampRaster?.key !== key) {
      const img = ctx.createImageData(W, H);
      stampLamp(img, src);
      lampRaster = { key, img };
    }
    if (lampCanvas?.node === cv && lampCanvas.key === key) return;
    ctx.putImageData(lampRaster.img, 0, 0);
    lampCanvas = { node: cv, key };
  }

  /* ---------- The screens between fights ----------
   * The screens between fights (spoils, the trader, recruits, the stair, a find, a rest, an event) stand on the plain
   * enamel ground (owner, 8 Dec 2026: Enamel & Signal), with eyes that blink in the dark behind them. The damp, the
   * mould, the RESTRICTED stamp and the manuscript's burn of the restricted stacks (2 Dec 2026) went with the paper. */
  const STACK_SCREENS = new Set(['reward', 'reading', 'pact-stair', 'tithe', 'shop', 'recruit', 'stair', 'find', 'camp', 'event']);
  const stacksScreen = () => page === 'run' && !!run && run.mode === 'run' && tab === 'game' && !ui.lastFight && STACK_SCREENS.has(run.screen);
  function restrictedStacks() {
    const on = stacksScreen();
    document.body.classList.toggle('stacks', on);
    let eyes = document.getElementById('stack-eyes');
    if (on && !eyes && !reduced) {
      eyes = document.createElement('div'); eyes.id = 'stack-eyes'; eyes.setAttribute('aria-hidden', 'true');
      eyes.innerHTML = [[4, 18, 4.2, -1], [93, 26, 6.3, -3], [7, 64, 5.1, -2.2], [90, 74, 7, -.6], [50, 4, 5.7, -4], [22, 88, 6.6, -5]]
        .map(([x, y, t, d]) => `<span class="eyes" style="left:${x}%;top:${y}%;--t:${t}s;--d:${d}s"></span>`).join('');
      document.body.prepend(eyes);
    }
    if (eyes) eyes.hidden = !on;
  }

  /* Dust drifting in the light over the board (a few pixels, a slow climb). Each mote keeps its phase across
   * redraws by the clock, so a move doesn't restart them. */
  function boardMotes() {
    if (!animK()) return '';
    const now = performance.now() / 1000;
    let h = '';
    for (let i = 0; i < 14; i++) {
      const t = 6 + (i % 5) * 1.7;
      h += `<span class="bmote${i % 5 === 0 ? ' big' : ''}" style="left:${(i * 37) % 100}%;top:${28 + (i * 53) % 70}%;--t:${t}s;--d:${-((now + i * 1.3) % t).toFixed(2)}s;--mx:${((i % 3) - 1) * 24 + 16}px;--my:${-60 - (i % 4) * 30}px"></span>`;
    }
    return `<div class="bmotes" aria-hidden="true">${h}</div>`;
  }
  function pieceHtml(p, pb, eb, sel, mv, note, lights, acted = false) {
    const g = game();
    const extra = settings.frames ? ['idle'] : ['fig', 'idle'];
    if (acted) extra.push('acted');   // Combat rules: it took the turn's first action
    if (ui.flips.includes(p.id)) extra.push('flip');
    if (ui.arrive === p.id) extra.push('arrive');
    if (ui.dragId === p.id) extra.push('carried');
    // Each figure idles at its own pace (and a horror faces its own way), from a hash of its id: steady across renders.
    const h = idHash(p.id);
    const bt = 1.3 + h * .9;
    let st = `--d:${(-(h * 3 % bt)).toFixed(2)}s;--bt:${bt.toFixed(2)}s`;
    if (p.owner === 'enemy' && h > .5 && !settings.frames) extra.push('mir');
    if (Engine.pinOf(g, p)) extra.push('pinned');
    const slide = ui.slide;
    if (slide?.id === p.id) {
      extra.push('slide');
      const elapsed = slide.start == null ? 0 : performance.now() - slide.start;
      st += `;--dr:${slide.dr};--dc:${slide.dc};--slide-time:${slide.duration}ms;--slide-delay:${-elapsed}ms`;
    }
    const dk = lights.length ? (1 - lampLight(lights, p.c + .5, p.r + .5)) * LAMP_MAX : 0;
    if (dk > 0.02) st += `;filter:brightness(${(1 - dk * 0.55).toFixed(2)})`;
    const sl = ` style="${st}"`;
    if ((sel && sel.id === p.id) || (ui.deploySel && ui.deploySel.r === p.r && ui.deploySel.c === p.c) || ui.maskFor === p.id) extra.push('selected');
    const rk = INFO[p.type].mover ? rkMark(INFO[p.type].rank) : '';
    if (p.owner === 'player' && p.borrowed && !p.revealed) {
      return `<div class="piece you hidden ${extra.join(' ')}"${sl}>${stand()}${spr('e_hidden', 'veil', '?')}<span class="ppile" title="You do not know what it is">?</span></div>`;
    }
    if (p.owner === 'player') {
      const upgrades = p.quirks.filter(q => q !== 'marked' && !C.WATCH_TRAPS.includes(q));
      let badges = '';
      if (p.under && p.under.length) badges += `<span class="ppile" title="${p.under.length + 1} on this square">${p.under.length + 1}</span>`;
      if (p.mask) badges += `<span class="badge l">${spr('i_mask', '', '☺')}</span>`;
      else if (p.quirks.some(q => C.MUTATIONS[q])) {
        const mark = C.MUTATIONS[p.quirks.find(q => C.MUTATIONS[q])];
        badges += `<span class="badge l mutation-mark" title="${esc(mark.name)}">${spr(mark.icon, '', '')}</span>`;
      }
      else if (upgrades.length) badges += `<span class="badge l">${abilityBadges(upgrades)}</span>`;
      // Salt Circle: a ring round your Lullaby while the circle stands.
      else if (p.type === 'banner' && g.mods.player.saltCircle && Engine.usesLeft(g, 'player', 'saltCircle') > 0) badges += `<span class="badge l" title="Salt Circle">${spr('r_salt', '', 'o')}</span>`;
      if (p.revealed) badges += `<span class="badge r">${spr('i_seen', '', '◉')}</span>`;
      // Steam (the Works): its gauge, 1 to 3.
      if (p.steam) badges += `<span class="psteam s${Math.min(p.steam, Engine.STEAM_FULL)}" title="Steam ${p.steam} of ${Engine.steamCap(g, p)}">${p.steam}/${Engine.steamCap(g, p)}</span>`;
      let belief = '';
      if (eb && !p.revealed && !p.mask && eb.pieces[p.id]) belief = `<span class="belief" title="What the horrors think it could be">${eb.pieces[p.id].cands.map(t => C.MARKS.player[t]).join('')}</span>`;
      else if (eb && p.mask) belief = `<span class="belief" title="The horrors believe this is a ${esc(nm('player', p.mask))}">${C.MARKS.player[p.mask]}!</span>`;
      // An ordeal's marks (docs/ORDEALS.md D-art): the chalk "fights as" numeral, and the Frost's rime.
      const extraRank = (p.combatMark?.secondMuster || 0) + (p.combatMark?.watchChalk || 0);
      if (extraRank) badges += `<span class="relic-rank-mark" title="Bonus combat rank on next attack">+${extraRank}</span>`;
      // The catalog's marks (js/catalog-relics.js): the Borrowed Uniform's next clash and the Tide-Line Gospel’s fight.
      const catRank = Engine.catalogMarks ? Engine.catalogMarks(p) : 0;
      if (catRank > 0) badges += `<span class="relic-rank-mark" title="Fights ${catRank} rank${catRank === 1 ? '' : 's'} higher">+${catRank}</span>`;
      else if (catRank < 0) badges += `<span class="relic-rank-mark" title="Fights ${-catRank} rank${catRank === -1 ? '' : 's'} lower">${catRank}</span>`;
      // The Paste Crown (js/catalog-relics.js): the crowned soldier fights as a 7.
      if (Engine.crowned && Engine.crowned(g, p)) badges += chalk(7);
      const ord = chalk(fightsAs(g, p)) + frostMark(g, p.type) + ordMarks(g, p);
      const strapped = p.admitted || p.committed;
      return `<div class="piece you ${extra.join(' ')}"${sl}>${stand()}${pieceSpr(strapped ? 'enemy' : 'player', p)}${rk}${badges}${belief}${ord}${strapped ? '<span class="admission-strap"></span>' : ''}</div>`;
    }
    const badge = (mv && sel && mv.attack && !(sel.borrowed && !sel.revealed) ? oddsBadge(sel, p, pb, mv) : '') + (g.phase === 'battle' && Engine.heldNow(g, p) ? `<span class="pheld" title="Held: it cannot move or attack this turn">${spr('i_asleep', '', 'z')}</span>` : '')
      + (g.phase === 'battle' && !Engine.heldNow(g, p) && Engine.falterNow(g, p) ? `<span class="pheld" title="Faltering: it makes no attack this turn">${spr('i_fear', '', '!')}</span>` : '');
    // A shown horror's ordeal marks: what it fights at (the Glutton's meals), its cut stitch.
    // A shown turncoat (Turncoats) is one of yours, in your party's art, with the horrors' violet cockade.
    const tc = (p.revealed || g.phase === 'over') && g.turned && g.turned.ids && g.turned.ids[p.id];
    if (tc) return `<div class="piece foe turncoat ${extra.join(' ')}"${sl}>${stand()}${pieceSpr('player', p)}${rk}${badge}${chalk(fightsAs(g, p))}${ordMarks(g, p)}<span class="omark turned" title="A turncoat: your own piece, fighting for the horrors">${spr('mk_turned', '', '')}</span></div>`;
    // The Martyr's Finger (js/catalog-relics.js): a horror that fights lower for the rest of the fight.
    const low = Engine.catalogMarks ? Engine.catalogMarks(p) : 0;
    const lowered = low < 0 ? `<span class="relic-rank-mark" title="Fights ${-low} rank${low === -1 ? '' : 's'} lower">${low}</span>` : '';
    if (p.revealed) return `<div class="piece foe ${extra.join(' ')}"${sl}>${stand()}${unitSpr('enemy', p.type)}${rk}${badge}${chalk(fightsAs(g, p))}${ordMarks(g, p)}${lowered}</div>`;
    // A horror you know by a rule of your own (the Jemmy's peek): its kind shows on it, faintly, while it stays hidden.
    const fk = (g.facts && g.facts.player && g.facts.player[p.id]) || [];
    const only = fk.length === TYPES.length - 1 ? TYPES.find(t => fk.indexOf(t) < 0) : null;
    if (only && g.phase !== 'over') return `<div class="piece foe hidden deduced ${extra.join(' ')}"${sl}>${stand()}<span class="ded">${unitSpr('enemy', only)}</span>${factBadge(p)}${badge}</div>`;
    if (g.phase === 'over') return `<div class="piece foe unveiled ${extra.join(' ')}"${sl}>${stand()}${unitSpr('enemy', p.type)}${rk}</div>`;
    const mode = deduceMode();
    // Your own note on a hidden horror (right-click, a long press or K): a guess in its corner, letters you struck.
    const tag = note && note.tag ? `<span class="pnote">${esc(noteLabel(note.tag))}</span>` : '';
    const struck = (note && note.x) || [];
    if (mode === 'off') return `<div class="piece foe hidden ${extra.join(' ')}"${sl}>${stand()}${spr('e_hidden', 'veil', '?')}${tag}${factBadge(p)}${badge}</div>`;
    const cands = pb.pieces[p.id] ? pb.pieces[p.id].cands : [];
    if (cands.length === 1) {
      return `<div class="piece foe hidden deduced ${extra.join(' ')}"${sl}>${stand()}<span class="ded">${unitSpr('enemy', cands[0])}</span>${factBadge(p)}${badge}</div>`;
    }
    const present = TYPES.filter(t => g.armies.enemy[t]);
    const marks = present.map(t => `<span class="${!cands.includes(t) ? 'off' : struck.indexOf(t) >= 0 ? 'struck' : ''}">${C.MARKS.enemy[t]}</span>`).join('');
    return `<div class="piece foe hidden ${extra.join(' ')}"${sl}>${stand()}${spr('e_hidden', 'veil', '?')}<span class="marks">${marks}</span>${tag}${factBadge(p)}${badge}</div>`;
  }

  // A hidden horror a rule has compared ("≥4": rank 4 or higher), from your facts' reasons (C.factBadge).
  function factBadge(p) {
    const g = game(), whys = ((g.factWhy && g.factWhy.player) || {})[p.id], t = C.factBadge(whys);
    if (!t) return '';
    // A comparison that never rules out a piece that never moves (the Probe's: cmp.statics) leaves a lower bound open to
    // a trap or their book: "≥5?" (rank 5 or higher, or a piece that never moves), while nothing else rules them out.
    const still = t.charAt(0) !== '≤' && staticsOpen(g, p, whys);
    return `<span class="fbadge${still ? ' still' : ''}" title="${esc(ruleKnown('player', p).join(' '))}">${esc(t)}${still ? '<span class="or-still" aria-hidden="true">?</span>' : ''}</span>`;
  }
  // Whether a hidden horror may still be a piece that never moves, by its comparisons (every one that gives it a lower
  // bound says "or a piece that never moves"), its facts and whether it was seen to move, on your view.
  function staticsOpen(g, p, whys) {
    const highs = (whys || []).filter(w => w && w.cmp && w.cmp.at && w.cmp.high);
    if (!highs.length || !highs.every(w => w.cmp.statics)) return false;
    const out = (g.facts && g.facts.player && g.facts.player[p.id]) || [];
    if (out.indexOf('mine') >= 0 && out.indexOf('banner') >= 0) return false;
    const vq = Engine.viewFor(g, 'player').pieces.find(x => x.id === p.id);
    return !(vq && vq.moved);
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

  const ORDER_NAME = { hold: 'Hold the line', advance: 'Advance', bayonets: 'Fix bayonets', noQuarter: 'No quarter', volley: 'Volley' };
  const ORDER_TEXT = { hold: 'Unmoved pieces win ties when attacked.', advance: 'One more Forward!', bayonets: 'Steel costs no sanity.', noQuarter: 'Kills count double for Veterans.', volley: 'Once a fight, a lost attack: a piece beside that horror attacks it at once.' };
  const layTargets = () => { const g = game(); return g && g.phase === 'deploy' && Engine.ACTIONS.lay.canUse(Engine.viewFor(g, 'player'), 'player') ? Engine.ACTIONS.lay.targets(Engine.viewFor(g, 'player'), 'player') : []; };
  function layClick(r, c) {
    const ts = layTargets(), at = x => x[0] === r && x[1] === c;
    if (ui.layFrom) {
      const t = ts.find(x => x.from[0] === ui.layFrom[0] && x.from[1] === ui.layFrom[1] && at(x.to));
      if (t) { Engine.deployAction(game(), 'player', 'lay', t); SND.play('exp-dig-walls'); ui.layFrom = null; if (!layTargets().length) ui.layMode = false; return render(); }
    }
    if (ts.some(x => at(x.from))) { ui.layFrom = [r, c]; SND.play('ui-press'); return render(); }
    ui.layMode = false; ui.layFrom = null; return render();
  }
  // The Pencilled Plan (the revised catalog, batch I2): a kept move of the earth, a shelf and then an empty square, for nothing.
  const earthTargets = () => { const g = game(); return g && g.phase === 'battle' && Engine.canAction(g, 'player', 'movingEarth') ? Engine.ACTIONS.movingEarth.targets(Engine.viewFor(g, 'player'), 'player') : []; };
  function earthClick(r, c) {
    const ts = earthTargets(), at = x => x[0] === r && x[1] === c;
    if (ui.earthFrom) {
      const t = ts.find(x => x.from[0] === ui.earthFrom[0] && x.from[1] === ui.earthFrom[1] && at(x.to));
      if (t) {
        ui.earthMode = false; ui.earthFrom = null;
        const before = snapshot(), ev = Run.useAction(run, 'movingEarth', t);
        if (ev) { SND.play('brd-earth'); setReport(Engine.firedFor(ev, 'player').map(e => firedLine(e)), null, before.turn); return paceFree(ev, before); }
        return render();
      }
    }
    if (ts.some(x => at(x.from))) { ui.earthFrom = [r, c]; SND.play('ui-press'); return render(); }
    ui.earthMode = false; ui.earthFrom = null; return render();
  }
  // Spare letters, for an action that shares a key with another, or whose own key the screen holds (SCREEN_KEYS).
  const ACTION_KEYS = ['V', 'X', 'Z', 'I', 'U', 'J', 'Y', 'E', 'G', 'Q', 'O', 'C'];
  // Keys the fight screen holds for itself: How to play (H), the whole move (L), the menu (M), the army (P), Fight rules
  // (T), the next piece (N), a note on the horror under the cursor (K), and the board's walk (W, A, S, D).
  const SCREEN_KEYS = ['H', 'L', 'M', 'P', 'T', 'N', 'K', 'W', 'A', 'S', 'D'];
  // Actions whose own key their words name, in C.RULE_TIPS, a relic's text, Fight rules or a hint: "Steel (E)",
  // "The Informer’s Letters (I)", "Stand down (X)"… and every expedition's signature, which Fight rules names with its key
  // (C.rulesInForce). Each keeps its key whenever its button shows (renderActions).
  const KEY_NAMED = ['endTurn', 'decline', 'stay', 'standDown', 'probe', 'swap', 'steel', 'trade', 'survey', 'dispatch', 'fortify', 'drawWire']
    .concat(Object.values(C.STARTS).map(P => P.signature && P.signature.id).filter(Boolean)).filter((id, i, a) => a.indexOf(id) === i);
  function renderActions() {
    const g = game();
    if (ui.lastFight) {
      const actions = [fightAction('continue-fight', run.mode === 'quick' ? 'Next fight' : 'Continue', { core: true, primary: true })];
      if (!ui.showEnd) actions.push(fightAction('result', 'Result', { core: true }));
      return { hint: '', extra: '', actions };
    }
    if (inLineup()) return lineupActions();
    if (g.phase === 'deploy') {
      const masks = g.mods.player.masks || 0, used = Engine.masksUsed(g, 'player');
      let hint = '';
      let disguisePrompt = '';
      let maskUi = '';
      if (ui.maskMode) {
        // The Plaster Mask (maskDebt): as many disguises as you like; past the free ones, each shows one of yours.
        // used and owed are the engine's own counts (Engine.masksUsed, masksOwed): a Two-faced piece's face is free.
        const debt = g.mods.player.maskDebt, free = Math.max(0, masks - used), owed = Engine.masksOwed(g, 'player');
        const p = ui.maskFor && byId(ui.maskFor);
        disguisePrompt = p ? 'Choose the rank this piece will appear to be.' : 'Choose a piece to disguise.';
        if (debt) disguisePrompt += free ? ` ${free} free before a disguise exposes another piece.` : owed ? ` ${owed} of your pieces will be shown.` : ' Another disguise exposes one of your other pieces.';
        if (p) {
          // Never the book's face, but under the Wreckers’ False Light a trap may wear it (Engine.canMask has the last word).
          const types = TYPES.filter(t => g.armies.player[t] && t !== p.type && (t !== 'banner' || (p.type === 'mine' && g.mods.player.falseColors)));
          maskUi = `<div class="box bench"><b>Your ${esc(nm('player', p.type))} will look like:</b><div class="mask-pick">${types.map(t => `<button type="button" class="unit-chip ${p.mask === t ? 'sel' : ''}" data-act="mask" data-id="${t}" data-tip="type:player:${t}" ${Engine.canMask(g, p, t) ? '' : 'disabled'}>${unitSpr('player', t)}${esc(pl('player', t))}</button>`).join('')}
            ${p.mask ? '<button type="button" class="unit-chip" data-act="mask" data-id="">No disguise</button>' : ''}</div>
            <span class="dim">A disguise holds until the piece fights, moves in a way its false rank can’t, or the horrors see the real one. You can’t show them more of a rank than your party has.</span></div>`;
        }
      }
      const actions = [fightAction('start', 'Start fight', { core: true, primary: true })];
      actions.push(fightAction('shuffle', 'Shuffle', { core: true }));
      // The Excavation (a variant): the fight's ground, until the fight begins.
      const grounds = Run.groundChoices(run);
      if (grounds.length > 1 && !ui.maskMode && !ui.scoutMode && !ui.layMode) actions.push(fightAction('ground', `Ground ${grounds.indexOf(run.fight.board) + 1} of ${grounds.length}`, { icon: C.RULE_ICON.lay, key: 'L', why: 'The Excavation: choose this fight’s ground from the floor’s layouts. Your pieces are set out again on it.' }));
      // Interaction: this board's remembered setup (this expedition's), when the board does not stand so already.
      const form = formationOf(g);
      if (form && !ui.maskMode && !ui.scoutMode && !ui.layMode && !formationShown(g, form)) {
        actions.push(fightAction('formation', 'Last setup', { key: 'Y', core: true, why: 'Put your pieces back where they stood the last time you fought on this board; new pieces take the free squares.' }),
          fightAction('quickstart', 'Quick start', { key: 'Q', core: true, why: 'Take your last setup on this board and start the fight at once.' }));
      }
      // Named setups (B): save this arrangement under a name, or choose, rename or delete one saved for this board's shape.
      if (!ui.maskMode && !ui.scoutMode && !ui.layMode) {
        const n = namedSetups(g).length;
        actions.push(fightAction('setups', 'Setups', { key: 'B', core: true, active: !!ui.setupsOpen, pressed: !!ui.setupsOpen, meter: n ? String(n) : '',
          why: 'Save this arrangement under a name, or choose one you saved for a board of this shape.' }));
        if (ui.setupsOpen) maskUi = setupsPanel(g);
      }
      if (masks || g.mods.player.falseColors) actions.push(fightAction('maskmode', 'Disguise', {
        icon: 'i_mask', active: ui.maskMode, pressed: !!ui.maskMode, meter: g.mods.player.maskDebt ? `${used} used · ${masks} free` : `${used}/${masks}`, prompt: disguisePrompt,
      }));
      // Roguelike pass 6: The Runner’s Field Notes’ picks (U) and the Masonry Lens’ switch (E), the choices made at placement.
      // A rite read at placement (the Cleared Aisle, the Thinned Veil): the button whenever one in the book has a reading.
      if ([...new Set(run.ritebook || [])].some(id => C.RITES[id] && C.RITES[id].kind === 'deploy' && Run.riteTargets(run, id).length)) actions.push(riteButton());
      if (g.mods.player.scoutReport) {
        const room = Engine.scoutRoom(g, 'player'), n = Engine.scoutPicks(g, 'player').length;
        actions.push(fightAction('scoutmode', 'Scout', {
          icon: 'r_report', key: 'U', active: ui.scoutMode, pressed: !!ui.scoutMode, meter: `${n}/${room}`, disabled: !room,
          why: room ? '' : 'Field a runner to pick a horror.', prompt: ui.scoutMode ? 'Choose a horror in the front row. Select it again to unmark it.' : '',
        }));
      }
      // The switch is the holder's whenever the Eyes can be turned: The Masonry Lens, or the Hand Mirror held twice (the Twin
      // Glass counts), as the engine's action and the fight's setup have it.
      if (Engine.turnsEyes(g.mods.player)) {
        const on = !!g.mods.player.eyesTurned, eyes = (g.eyes || []).length;
        const silent = !!g.mods.player.contractOfSilence;
        actions.push(fightAction('eyes', on ? 'Eyes on the horrors' : 'Eyes on you', { icon: 'r_eye', key: 'E', pressed: on, disabled: !eyes || silent, why: silent ? 'The Inkless Contract: you take no look.' : eyes ? '' : 'No Eye on this board.' }));
      }
      // The Grand Army's order of the day (O, cycles), the Dig's walls (J): choices made at placement.
      if (g.mods.player.orders) {
        const o = (g.orders && g.orders.player) || 'hold';
        // The Colour Party's order is dealt: shown, never changed.
        const dealt = !!g.mods.player.ordersDealt;
        actions.push(fightAction('order', ORDER_NAME[o], { icon: C.RULE_ICON.orders, key: 'O', disabled: dealt, why: dealt ? `${ORDER_TEXT[o]} Dealt for this fight.` : ORDER_TEXT[o] }));
      }
      if (g.mods.player.layWalls) {
        const left = g.mods.player.layWalls - (((g.memo && g.memo.player && g.memo.player.lay) || {}).n || 0);
        // J: W walks the board's cursor (WASD), so it never reached this button.
        actions.push(fightAction('laymode', 'Walls', {
          icon: C.RULE_ICON.lay, key: 'J', active: ui.layMode, pressed: !!ui.layMode, uses: left, disabled: left <= 0,
          prompt: ui.layMode ? (ui.layFrom ? 'Choose a lit square for the wall.' : 'Choose a wall in the middle rows to move.') : '',
        }));
      }
      if (ui.deploySel && !ui.maskMode && !ui.layMode && !ui.scoutMode && g.mods.player.forwardTraps && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c)?.type === 'mine') {
        const traps = g.pieces.filter(p => p.owner === 'player' && p.type === 'mine');
        const ahead = traps.filter(p => Engine.middleDeploy(g, p.r, p.c)).length;
        const cap = Math.min(g.mods.player.forwardTraps, traps.length);
        hint = `<span class="hint">Choose an empty middle square for the trap (${ahead}/${cap} forward).</span>`;
      }
      if (g.mods.player.train && Engine.longestTrain(g, 'player')) {
        const on = !!(g.memo && g.memo.player && g.memo.player.train);
        actions.push(fightAction('couple', on ? 'Coupled' : 'Couple', { icon: C.RULE_ICON.train, key: 'C', pressed: on }));
      }
      // The Paste Crown (T, js/catalog-relics.js): crown the selected rank 1, or take its crown off.
      if (g.mods.player.falseKing) {
        const sel = ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        const one = !!(sel && sel.owner === 'player' && INFO[sel.type] && INFO[sel.type].mover && INFO[sel.type].rank === 1);
        const on = one && Engine.crowned(g, sel);
        actions.push(fightAction('falseKing', on ? 'Uncrown' : 'Crown', { icon: 'r_false_king', key: 'T', pressed: !!on, disabled: !one, why: one ? '' : 'Select one of your rank 1 soldiers to crown it.' }));
      }
      // The Poacher's Glove (P, js/catalog-relics.js): choose the selected trap, or let it go.
      if (g.mods.player.poachersGlove) {
        const sel = ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        const trap = !!(sel && sel.owner === 'player' && sel.type === 'mine');
        const ids = (g.memo && g.memo.player && g.memo.player.poachersGlove && g.memo.player.poachersGlove.ids) || [];
        const on = trap && ids.indexOf(sel.id) >= 0;
        actions.push(fightAction('poachersGlove', on ? 'Let go' : 'Glove', { icon: 'r_poachers_glove', key: 'P', pressed: !!on, disabled: !trap, why: trap ? '' : 'Select one of your traps to choose it.' }));
      }
      // The Officers’ Pier Glass (Y) and the Struck-Through Roll (I): the selected soldier is chosen, or let go.
      for (const [id, key, on1, off1, icon] of [['mirrorBattalion', 'Y', 'Mirror', 'Unmirror', 'r_mirror_battalion'], ['companyOfOne', 'I', 'Champion', 'Dismiss', 'r_company_of_one']]) {
        if (!g.mods.player[id]) continue;
        const sel = ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        const ok = !!(sel && sel.owner === 'player' && INFO[sel.type] && INFO[sel.type].mover);
        const ids = (g.memo && g.memo.player && g.memo.player[id] && g.memo.player[id].ids) || [];
        const on = ok && ids.indexOf(sel.id) >= 0;
        actions.push(fightAction(id, on ? off1 : on1, { icon, key, pressed: !!on, disabled: !ok, why: ok ? '' : 'Select one of your soldiers to choose it.' }));
      }
      // The Spring-Latched Firebox (R, an evolution of the Broken Spring's): the selected engine is a furnace, or let go.
      if (g.mods.player.centralFurnace) {
        const sel = ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        const ok = !!(sel && sel.owner === 'player' && Engine.isEngine(g.mods.player, sel.type, sel.quirks));
        const on = ok && Engine.furnacesOf(g, 'player').indexOf(sel.id) >= 0;
        actions.push(fightAction('centralFurnace', on ? 'Let go' : 'Furnace', { icon: 'r_central_furnace', key: 'R', pressed: !!on, disabled: !ok, why: ok ? '' : 'Select one of your engines to make it the furnace.' }));
      }
      // The Reliquary of Flesh (Z): the selected soldier's relic cycles through the rank relics held, then none.
      if (g.mods.player.reliquaryFlesh && Engine.reliquaryHeld(g, 'player').length) {
        const sel = ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        const ok = !!(sel && sel.owner === 'player' && INFO[sel.type] && INFO[sel.type].mover);
        const pair = ok && Engine.reliquaryOf(g, 'player').pairs.find(x => x.at === sel.id);
        actions.push(fightAction('reliquary', pair ? C.RULE_NAMES[pair.key] || pair.key : 'Reliquary', { icon: 'r_reliquary_flesh', key: 'Z', pressed: !!pair, disabled: !ok, why: ok ? 'Lay a rank relic on this soldier: twice for it, nothing for the rest.' : 'Select one of your soldiers to lay a relic on it.' }));
      }
      // The Speaker’s Gavel (L, js/catalog-relics.js): the motion cycles through its three offers.
      const motion = g.mods.player.parliamentFools && g.memo && g.memo.player && g.memo.player.parliament;
      if (motion && motion.offers.length) {
        const q = motion.pick || motion.offers[0], Q = C.QUIRKS[q];
        actions.push(fightAction('parliament', Q ? Q.name : 'Motion', { icon: 'r_parliament_fools', key: 'L', why: Q ? `The Speaker’s Gavel: ${Q.name}. ${Q.text || ''}` : '' }));
      }
      return { hint, extra: maskUi, actions };
    }
    let hint = '';
    const myTurn = g.phase === 'battle' && g.turn === 'player' && !ui.busy;
    // One button per action the side holds (Engine.ACTIONS: Forward!, Sleight, Raise), each with its key: the
    // action's own (Q), or the next free one when two actions share it.
    const acts = [], keys = run.ritebook && run.ritebook.length ? ['V'] : [];
    const actKeys = ui.actKeys = {};
    if (g.phase === 'battle') {
      if (run.ritebook && run.ritebook.some(id => Run.riteTargets(run, id).length) && myTurn) acts.push(riteButton());
      const m = g.mods.player, uses = (g.uses && g.uses.player) || {}, ex = g.extra && g.extra.player;
      // Combat rules: End turn (F) and Decline (Z) show, as Stand down and Stay do, only while they may be used; they,
      // Probe (O) and the swap (C) keep their own keys, and any other action that shares one takes a spare letter.
      const whenUsable = ['standDown', 'stay', 'endTurn', 'decline'];
      // Stay and Decline share Z: each answers an armed extra move (the Storming Ladder’s step, Exploitation's follow-up), and a
      // side has one armed at a time, so they are never offered together (test/ui-objectives.test.js).
      // Key texts: every action whose own key its words name (its rule's tip on its button, its relic's text, Fight rules,
      // the hint under the board) keeps that key while its button shows, as these five always did; another action that
      // shares the key takes a spare letter, so the words and the button agree (test/ui-objectives.test.js).
      const own = {};
      for (const id of KEY_NAMED) if (Engine.ACTIONS[id]) own[id] = whenUsable.includes(id) ? myTurn && Engine.canAction(g, 'player', id) : Engine.actionHeld(g, 'player', id);
      const reserved = Object.keys(own).filter(id => own[id] && Engine.ACTIONS[id]).map(id => Engine.ACTIONS[id].key);
      // Keys the fight screen holds for itself, and the ones drawn after this list (Follow route R, Pass B): an action
      // whose own key is one of them takes a spare letter, shown on its button and its plate.
      const late = [];
      if (ui.route) late.push(ROUTE_KEY);
      if (g.turn === 'player' && Engine.legalMoves(g, 'player').some(m => m.pass)) late.push('B');
      for (const A of Object.values(Engine.ACTIONS)) {
        // Stand down (X) is shown only while an extra move it may refuse is armed (docs/STACKING.md 7.8).
        if (A.id === 'rite' || A.kind === 'deploy' || (whenUsable.includes(A.id) ? !(myTurn && Engine.canAction(g, 'player', A.id)) : !Engine.actionHeld(g, 'player', A.id))) continue;
        // Committal's word (a flag) shows only while an offer waits.
        if (['emptyCartridge', 'secondMuster', 'brokenSpring', 'authorise', 'declineCommittal'].includes(A.id) && ui.sigMode !== A.id && !(myTurn && Engine.canAction(g, 'player', A.id))) continue;
        const free = k => !!k && keys.indexOf(k) < 0 && SCREEN_KEYS.indexOf(k) < 0 && late.indexOf(k) < 0 && (own[A.id] || reserved.indexOf(k) < 0);
        const key = free(A.key) ? A.key : ACTION_KEYS.find(free);
        keys.push(key);
        actKeys[A.id] = key;   // Interaction: the contextual buttons show the same key
        if (PAIR_ACTS.includes(A.id)) {
          // Probe (free, once a fight) and the tactical swap (a maneuver) pick their pair on the board.
          const active = ui.pairMode === A.id, can = myTurn && Engine.canAction(g, 'player', A.id);
          acts.push(fightAction('pair', C.RULE_NAMES[A.id] || A.id, { id: A.id, icon: C.RULE_ICON[A.id] || 'i_star', key, preferred: A.id === 'probe',
            active, pressed: active, disabled: !can && !active, uses: A.id === 'swap' ? null : uses[A.id] || 0, prompt: pairPrompt(A.id),
            why: A.id === 'parleyFlag' ? 'Show one of your hidden soldiers; learn how a hidden horror beside it compares with it.'
              : A.id === 'rentBook' ? 'Swap two of their pieces that stand side by side. Earned for every 2 they lose.' : undefined }));
          continue;
        }
        if (A.id === 'forward') {
          const on = !!ex && ex.src === 'forward';
          // The Hobnailed Boots: after a step that was not an attack, the same piece may move again (the lock is lifted).
          const prompt = !on ? '' : ex.armed ? (ex.lock == null ? 'Move again with this piece or another.' : 'Move a different piece.')
            : m.forcedMarch ? 'Make your first move. A move without an attack lets this piece move again.' : 'Make your first move; a different piece then moves at once, an extra move.';
          acts.push(fightAction('forward', 'Forward!', { icon: C.RULE_ICON.forward, key, preferred: true, active: on, pressed: on,
            uses: uses.forward || 0, disabled: !(myTurn && Engine.canForward(g, 'player')), prompt,
          }));
        } else if (A.id === 'sleight') {
          acts.push(fightAction('sleight', 'Sleight', { icon: C.RULE_ICON.sleight, key, preferred: true, active: ui.sleightMode, pressed: !!ui.sleightMode,
            uses: uses.sleight || 0, disabled: !(myTurn && Engine.canSleight(g, 'player')),
            prompt: ui.sleightMode ? (ui.sleightFirst ? 'Choose a second piece to trade with.' : 'Choose one of your pieces that hasn’t moved.') : '',
          }));
        } else if (A.id === 'trade') {
          // Trade (I): The Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s Cups. One source: the button
          // carries its name. The count is the counted sources' uses left (the Thimblerigger’s Cups has none, and shows none).
          const srcs = Engine.TRADES.filter(t => t.held(m)), name = srcs.length === 1 ? C.RULE_NAMES[srcs[0].id] : 'Trade';
          const counted = srcs.every(t => t.id in uses), left = srcs.reduce((n, t) => n + (uses[t.id] || 0), 0);
          const can = myTurn && Engine.canAction(g, 'player', 'trade');
          const offered = can ? tradeTargets() : [];
          const live = srcs.filter(t => offered.some(x => x.src === t.id && (!ui.tradeA || x.a === ui.tradeA)));
          const H = (k) => (live.length ? live : srcs).map(t => C.TRADE_HINT[t.id] && C.TRADE_HINT[t.id][k]).filter((x, i, a) => x && a.indexOf(x) === i).join(', or ');
          // The source the button stands for: once the pair is chosen, the one the trade will use (Engine.tradePick: a
          // source with no count before a counted one); before that, the one with something to offer, uncounted first.
          const picked = ui.tradeMode && ui.tradeA && ui.tradeB ? Engine.tradePick(Engine.viewFor(g, 'player'), 'player', ui.tradeA, ui.tradeB, true) : null;
          const lead = picked ? picked.src : ((live.length ? live : srcs).slice().sort((x, y) => (x.id in uses) - (y.id in uses))[0] || {}).id;
          const icon = C.RULE_ICON[lead || ''] || 'i_mask';
          if (ui.tradeMode && ui.tradeA && ui.tradeB) {
            const nm = picked ? C.RULE_NAMES[picked.src] : name;
            // Feint is V, unless another button holds V (the rites' Read a rite, say): then a spare letter, named in the hint.
            // (With every spare letter taken, as any action may be, it has none, and the hint names none.)
            const spare = k => !!k && keys.indexOf(k) < 0 && SCREEN_KEYS.indexOf(k) < 0 && late.indexOf(k) < 0 && reserved.indexOf(k) < 0;
            const feint = spare('V') ? 'V' : ACTION_KEYS.find(spare);
            const named = k => k ? ` (${k})` : '';
            hint = `${nm}: trade them${named(key)}, or feint${named(feint)}: both go face down either way, and the horrors cannot tell which you chose.`;
            acts.push(fightAction('trade-go', 'Trade them', { id: '1', key, icon, core: true, primary: true }),
              fightAction('trade-go', 'Feint', { id: '0', key: feint, core: true }));
            if (feint) keys.push(feint);
            continue;
          }
          const prompt = ui.tradeMode ? (ui.tradeA ? `Choose ${H('b')}.` : `Choose ${H('a')}.`) : '';
          // A chance readied for this turn only (the Coal-Hole Cover, the Thimblerigger’s Cups): said under the board until it is used.
          if (!ui.tradeMode && myTurn && !ui.prodMode && !ui.sleightMode) {
            if (offered.some(x => x.src === 'coveredPit')) hint = `The Coal-Hole Cover: your trap may slip aside this turn${key ? ` (${key})` : ''}. The chance lapses when the turn ends.`;
            else if (offered.some(x => x.src === 'shellGame')) hint = `The Thimblerigger’s Cups: a piece of yours that was revealed may trade places this turn${key ? ` (${key})` : ''}. The chance lapses when the turn ends.`;
          }
          acts.push(fightAction('trade', name, { icon, key, active: ui.tradeMode, pressed: !!ui.tradeMode, uses: counted ? left : null, disabled: !can, prompt }));
        } else if (A.id === 'prod') {
          const can = myTurn && Engine.canAction(g, 'player', 'prod');
          acts.push(fightAction('prod', 'Prod', { icon: 'r_rod', key, active: ui.prodMode, pressed: !!ui.prodMode, disabled: !can,
            prompt: ui.prodMode ? (prodBy() ? `Choose a hidden horror beside your piece. This reveals your piece ${turnCost(g)}.` : 'Choose a 3 or a piece with Forgery-sense.') : '',
          }));
        } else if (A.id === 'survey') {
          // The Pilot’s Sounding Lead (Y): once a fight, the turn and a 3's face.
          const can = myTurn && Engine.canAction(g, 'player', 'survey');
          acts.push(fightAction('survey', 'Survey', { icon: 'r_survey', key, active: ui.surveyMode, pressed: !!ui.surveyMode, uses: uses.survey || 0, disabled: !can,
            prompt: ui.surveyMode ? `Choose a highlighted 3. The survey reveals it ${turnCost(g)}.` : '',
          }));
        } else if (A.id === 'fortify') {
          // Engineer's Kit (J): once a fight, the turn and a 3's face.
          const can = myTurn && Engine.canAction(g, 'player', 'fortify');
          acts.push(fightAction('fortify', 'Fortify', { icon: 'r_kit', key, active: ui.fortifyMode, pressed: !!ui.fortifyMode, uses: uses.fortify || 0, disabled: !can,
            prompt: ui.fortifyMode ? (fortifyBy() ? `Choose a lit square to raise a barricade or clear an obstacle. The work reveals your 3 ${turnCost(g)}.` : 'Choose the 3 that will fortify.') : '',
          }));
        } else if (A.id === 'dispatch') {
          // The Missing Courier’s Dispatch (U): live on the turn after a runner fell, for its sanity.
          const ts = myTurn ? dispatchTargets() : [], why = run.mode === 'run' ? Run.dispatchWhy(run) : (ts.length ? null : 'Not now.');
          const can = ts.length > 0 && !why;
          if (ts.length) {
            if (!ui.dispatchMode && !ui.prodMode && !ui.sleightMode && !ui.tradeMode && !ui.surveyMode && !ui.fortifyMode) hint = `Dispatch is available until the turn ends.${why ? ' ' + why : ''}`;
          }
          if (ts.length || ui.dispatchMode) acts.push(fightAction('dispatch', 'Dispatch', {
            icon: 'r_dispatch', key, core: can, active: ui.dispatchMode, pressed: !!ui.dispatchMode,
            disabled: !can, cost: `${C.SANITY.dispatch} sanity`, why: why || 'Reveal a hidden horror near your fallen runner.',
            prompt: ui.dispatchMode ? 'Choose a lit horror to reveal.' : '',
          }));
        } else if (A.id === 'steel') {
          // Steel (Nerve): once a fight, for sanity by floor; lit while it is armed for this turn's attack.
          const on = Engine.steeled(g, 'player'), why = run.mode === 'run' ? Run.steelWhy(run) : (Engine.canAction(g, 'player', 'steel') ? null : 'Not now.');
          const can = myTurn && !why, cost = run.mode === 'run' ? Run.steelCost(run) + (Run.taleDue(run, 'steel') ? Run.TWICE_TOLD : 0) : 0, spent = !on && !(Engine.usesLeft(g, 'player', 'steel') > 0);
          if (on) hint = 'This turn, a losing attack draws back.';
          acts.push(fightAction('steel', on ? 'Steeled' : 'Steel', {
            icon: C.RULE_ICON.steel, key, preferred: true, active: on, pressed: on, disabled: !(can || (on && myTurn)),
            uses: spent ? 0 : null, cost: cost && !on && !spent ? `${cost} sanity` : '', why: why || 'Steel yourself: this turn’s attack, if it would lose, draws back.',
          }));
        } else if (A.id === 'redCatalogue') {
          const left = g.memo.player?.redCatalogue?.owed || 0;
          acts.push(fightAction('action', C.RULE_NAMES[A.id], {
            id: A.id, icon: C.RULE_ICON[A.id], key, uses: left, disabled: !myTurn || !Engine.canAction(g, 'player', A.id),
          }));
        } else if (SIGS.indexOf(A.id) >= 0) {
          // The Twice-Told Tale (an accession): the signature's use it gave is paid as it is used.
          const tale = run.mode === 'run' && Run.taleDue(run, A.id);
          const paid = tale ? Run.taleWhy : A.id === 'overhaul' ? Run.overhaulWhy : A.id === 'authorise' ? Run.authoriseWhy : Run.ARTEFACT_PRICE[A.id] ? (r => Run.artefactWhy(r, A.id)) : null;
          const can = myTurn && Engine.canAction(g, 'player', A.id) && !(paid && run.mode === 'run' && paid(run));
          const why = paid && run.mode === 'run' ? paid(run) : null;
          const active = ui.sigMode === A.id, targets = active ? sigTargets(A.id) : [], prompts = sigHint(g, A.id);
          const prompt = active ? turnWords(g, prompts[sigHasBy(targets) && sigBy(targets) ? 1 : 0] || prompts[0] || '') : '';
          const left = A.uses ? Engine.usesLeft(g, 'player', A.id) : 0;
          const cost = tale ? `${Run.TWICE_TOLD} sanity` : A.id === 'overhaul' && run.mode === 'run' ? `${Run.overhaulCost(run)} parts` : A.id === 'seize' && run.mode === 'run' && Run.seizeCost(run) ? `${Run.seizeCost(run)} sanity` : A.id === 'authorise' && run.mode === 'run' ? `${C.SANITY.committal} sanity`
            : Run.ARTEFACT_PRICE[A.id] && run.mode === 'run' ? `${Run.ARTEFACT_PRICE[A.id]} sanity` : '';
          acts.push(fightAction('sig', C.RULE_NAMES[A.id], {
            id: A.id, icon: C.RULE_ICON[A.id] || 'i_star', key, preferred: true, active, pressed: active,
            disabled: !can, uses: A.uses ? left : null, cost, why, prompt,
          }));
        } else if (A.id === 'omniscientEye') {
          // The Many-Pupilled Glass Eye (the revised catalog): one look at every hidden horror mover, for its sanity.
          const why = run.mode === 'run' ? Run.omniscientWhy(run) : (Engine.canAction(g, 'player', A.id) ? null : 'Not now.');
          acts.push(fightAction('action', C.RULE_NAMES[A.id], { id: A.id, icon: C.RULE_ICON[A.id], key, disabled: !(myTurn && !why),
            cost: run.mode === 'run' ? `${Run.omniscientPrice(run)} sanity` : '', why: why || 'Show every hidden horror mover.' }));
        } else if (ARTEFACT_SAYS[A.id]) {
          // The Smoked Mirror (a Dig artefact): the row of the horrors' Volume, for its sanity. The accessions' looks and
          // shuffles (the Shelf-Mark, the Lamp, the Follower's Glass, the Stack Key) are used the same way, at once.
          const priced = Run.ARTEFACT_PRICE[A.id] && run.mode === 'run';
          const why = priced ? Run.artefactWhy(run, A.id) : (Engine.canAction(g, 'player', A.id) ? null : 'Not now.');
          acts.push(fightAction('action', C.RULE_NAMES[A.id], { id: A.id, icon: C.RULE_ICON[A.id], key, disabled: !(myTurn && !why),
            uses: A.uses ? Engine.usesLeft(g, 'player', A.id) : null, cost: priced ? `${Run.ARTEFACT_PRICE[A.id]} sanity` : '', why: why || ARTEFACT_SAYS[A.id] }));
        } else if (A.id === 'collectiveDelusion') {
          // The Night Nurse’s Report (the revised catalog, batch I5): every shown horror two of yours stand beside, strapped
          // down at once, for its sanity.
          const why = run.mode === 'run' ? Run.delusionWhy(run) : (Engine.canAction(g, 'player', A.id) ? null : 'Not now.');
          acts.push(fightAction('action', C.RULE_NAMES[A.id], { id: A.id, icon: C.RULE_ICON[A.id], key, disabled: !(myTurn && !why),
            uses: Engine.usesLeft(g, 'player', A.id), cost: run.mode === 'run' ? `${Run.delusionPrice(run)} sanity` : '',
            why: why || 'Strap down every shown horror with two of your soldiers beside it, until its army loses another piece.' }));
        } else if (A.id === 'otherVoice') {
          // The Night-Ward Speaking Tube (the revised catalog): one more move or attack, for its sanity.
          const why = run.mode === 'run' ? Run.otherVoiceWhy(run) : (Engine.canAction(g, 'player', A.id) ? null : 'Not now.');
          acts.push(fightAction('action', C.RULE_NAMES[A.id], { id: A.id, icon: C.RULE_ICON[A.id], key, disabled: !(myTurn && !why),
            cost: run.mode === 'run' ? `${Run.OTHER_VOICE} sanity` : '', why: why || 'One more move or attack by any soldier.' }));
        } else if (A.id === 'movingEarth') {
          // The Pencilled Plan (the revised catalog, batch I2): each kept move of the earth, used on the board.
          const left = Engine.earthOf(g, 'player').banked, can = myTurn && Engine.canAction(g, 'player', A.id) && earthTargets().length > 0;
          acts.push(fightAction('earth', 'Move the earth', {
            icon: C.RULE_ICON[A.id], key, active: !!ui.earthMode, pressed: !!ui.earthMode, uses: left, disabled: !can,
            why: can ? 'Move a shelf of the middle rows to an empty square there. It costs no move.' : left ? 'No shelf can move now.' : 'Dig out a square to keep a move of the earth.',
            prompt: ui.earthMode ? (ui.earthFrom ? 'Choose a lit square for the shelf.' : 'Choose a shelf in the middle rows to move.') : '',
          }));
        } else if (A.id === 'cursedExchange') {
          // The Pawnbroker’s Ticket (the revised catalog): the pair cycles (Another); the first press asks, the second gives.
          const ts = myTurn && Engine.canAction(g, 'player', A.id) ? Engine.ACTIONS.cursedExchange.targets(Engine.viewFor(g, 'player'), 'player') : [];
          const t = ts.find(x => ui.exchangePick && x.at === ui.exchangePick.at && x.give === ui.exchangePick.give) || ts[0];
          const fallen = t && byId(t.at), giveU = t && run.army.find(u => u.uid === t.give);
          const asking = !!(t && ui.exchangeAsk);
          acts.push(fightAction('exchange', asking ? `Give up ${nm('player', giveU ? giveU.type : 'runner')}?` : t ? `Exchange for ${nm('player', fallen.type)}` : 'Exchange', {
            icon: C.RULE_ICON[A.id], key, active: asking, pressed: asking, disabled: !t, uses: Engine.usesLeft(g, 'player', A.id),
            why: t ? `Your reserve ${nm('player', giveU ? giveU.type : 'runner')} leaves your roster for good; your fallen ${nm('player', fallen.type)} rises.${asking ? ' Press again to confirm.' : ''}` : 'No fallen soldier a reserve soldier can pay for.',
          }));
          if (ts.length > 1) acts.push(fightAction('exchange-pick', 'Another', { icon: C.RULE_ICON[A.id], why: 'Choose another fallen soldier, or another reserve soldier to give.' }));
        } else if (A.id === 'bostonCallingCard') {
          // The Boston Calling Card (the revised catalog): a disguise given back, put on a hidden soldier; Another cycles.
          const ts = myTurn && Engine.canAction(g, 'player', A.id) ? Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(g, 'player'), 'player') : [];
          const t = ts.find(x => ui.facePick && x.at === ui.facePick.at && x.face === ui.facePick.face) || ts[0];
          const who = t && byId(t.at), left = Engine.callingCardFaces(g, 'player');
          acts.push(fightAction('callingcard', t ? `Disguise as ${nm('player', t.face)}` : 'Disguise', {
            icon: C.RULE_ICON[A.id], key, disabled: !t, uses: left,
            why: t ? `Your hidden ${nm('player', who.type)} shows the horrors a ${nm('player', t.face)}.` : left ? 'No hidden soldier can wear a face the army could show.' : 'No disguise to put on.',
          }));
          if (ts.length > 1) acts.push(fightAction('callingcard-pick', 'Another', { icon: C.RULE_ICON[A.id], why: 'Choose another soldier, or another face.' }));
        } else if (A.id === 'buyoff') {
          const why = run.mode === 'run' ? Run.buyoffWhy(run) : (Engine.canAction(g, 'player', 'buyoff') ? null : 'Not now.');
          const can = myTurn && !why;
          acts.push(fightAction('buyoff', 'Buy', { icon: C.RULE_ICON.buyoff, key, disabled: !can, cost: `${run.mode === 'run' ? Run.buyoffPrice(run) : 40} silver`, why: why || 'Buy one hidden horror onto your side. You do not learn what it is.' }));
        } else if (A.id === 'raise' && run.mode === 'run') {
          const t = Run.raiseTarget(run, ui.raisePick);
          acts.push(fightAction('raise', t ? `Raise ${nm('player', t.type)}` : 'Raise', {
            icon: C.RULE_ICON.raise, key, preferred: true, disabled: !(myTurn && t), cost: `${Run.raiseCost(run)} sanity`, uses: Run.raisesLeft(run),
          }));
          // The chosen dead (a flag): the Raise takes the strongest by default; Another names the next fallen soldier.
          if (t && myTurn && g.mods.player.xf_raiseChoice && Run.raiseChoices(run).length > 1) {
            acts.push(fightAction('raise-pick', 'Another', { icon: C.RULE_ICON.raise, why: 'Choose another fallen soldier to raise.' }));
          }
        } else if (A.id !== 'raise') {
          // An action with no screen of its own yet: one target or none, used at once.
          const can = myTurn && Engine.canAction(g, 'player', A.id);
          acts.push(fightAction('action', C.RULE_NAMES[A.id] || A.id, {
            id: A.id, key, core: whenUsable.includes(A.id), disabled: !can, uses: A.uses ? uses[A.id] || 0 : null,
          }));
        }
      }
    }
    // The Fallen Officer’s Sword: the second move armed for the avenger, or the chance waiting this turn for one of the lit pieces.
    if (g.phase === 'battle' && g.turn === 'player') {
      const ex = g.extra && g.extra.player;
      if (ex && ex.armed && ex.src === 'vengeance' && ex.lock && ex.lock.only) { const a = byId(ex.lock.only); if (a) hint = `The Fallen Officer’s Sword: your ${nm('player', a.type)} moves again.`; }
      else if (ex && ex.armed && ex.src === 'breakthrough') { const z = actKeys.stay || Engine.ACTIONS.stay.key; hint = ex.thenChain ? `The Storming Ladder: step one square, or stay (${z}). The Signaller’s Flags still comes after.` : `The Storming Ladder: step one square onto an empty square, or stay (${z}).`; }
      else if (ex && ex.armed && ex.src === 'chain') hint = 'The Signaller’s Flags: move a piece that has not moved. It may attack only a revealed horror, never the Volume.';
      // Combat rules: the follow-ups of Exploitation and the Forbidden Manuscript.
      else if (ex && ex.armed && ex.src === 'exploit') hint = `Exploitation: another piece may step one square, without attacking, or decline (${actKeys.decline || Engine.ACTIONS.decline.key}).`;
      else if (ex && ex.armed && ex.src === 'manuscript') hint = `The Forbidden Manuscript: another piece may move at once, or decline (${actKeys.decline || Engine.ACTIONS.decline.key}).`;
      else if (!ui.prodMode && !ui.sleightMode && !ui.tradeMode && avengersNow(g).length) hint = 'The Fallen Officer’s Sword: one of the lit pieces, beside your fallen officer, may move twice this turn.';
      // The action economy (js/grants.js): any other earned action says its source, its soldier, what it may do and
      // whether it may be declined; the ones waiting behind it are named after it, in order.
      if (ex && ex.armed && !hint) hint = grantHint(g, ex, actKeys);
      const waiting = Engine.pendingGrants ? Engine.pendingGrants(g, 'player').filter(x => x.pending) : [];
      if (waiting.length) hint = (hint ? hint + ' ' : '') + `Then: ${waiting.map(x => grantName(x)).join(', ')}.`;
      if (Engine.legalMoves(g, 'player').some(m => m.pass)) {
        hint = hint || 'Pinned: the only attacks are on the pieces that hold you. Pass (B) waits.';
        acts.push(fightAction('pass', 'Pass', { key: 'B', core: true }));
      }
      if (g.mods.player.layLine) {
        const bag = g.memo.player?.trapBag || 0;
        if (bag) acts.push(fightAction('lay-trap', 'Lay behind', {
          icon: C.RULE_ICON.layLine, active: ui.layTrap, pressed: !!ui.layTrap, meter: `${bag} traps`, why: 'Step and leave a Bell Snare on the square you left.',
        }));
      }
    }
    // Interaction: Follow route (R) while a route stands (lit on your turn): one step, one square, each time it is pressed.
    if (g.phase === 'battle' && ui.route) {
      const rp = byId(ui.route.id), steps = ui.route.path.length;
      acts.push(fightAction('route', 'Follow route', { key: ROUTE_KEY, core: true, disabled: !routeNext(), meter: String(steps),
        why: rp ? `Your ${nm('player', rp.type)} takes one step along its route (${steps} to go). It stops if anything changes round it.` : '' }));
    }
    return { hint: hint ? `<span class="hint">${hint}</span>` : '', actions: acts, extra: '' };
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
      <p class="wake-burst">${w.burst ? `At once, ${esc(C.WAKE_BURST[w.burst])}.` : 'The opening burst was suppressed.'}</p>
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
    if (g && g.phase === 'battle' && g.turn === 'enemy') { ui.busy = true; const t = ++fightToken; horrorsThink(t, PACE.quiet * animK()); }
    else ui.busy = false;
    settleSel();   // Interaction: the kept soldier, once the banner is read
    render();
  }

  /* The Reckoning (owner, 9 Dec 2026, chosen from tools/post-fight-mockups.js, option B): the end card counts what the
   * fight paid and cost, one line at a time, each source of silver and of sanity on its own line with its figure, the
   * purse beneath rolling to its new balance as each lands; then what the fight changed in the army, then who stood.
   * A line comes in at every beat (ui.reckon, tickReckon), with its sound; any key or a press on the card shows the
   * whole count at once, and the first press of Continue only does that. Instant, Animations off and reduced motion
   * show it counted. The account is the player's expedition, never an explanation of the horrors' play. */
  function renderEndcard() {
    if (!ui.lastFight || !ui.showEnd) return '';
    const s = ui.summary, g = ui.lastFight.game, t = endTitle(g), descent = run.mode === 'run';
    const rows = descent ? reckonRows(s) : [];
    const R = ui.reckon && !ui.reckon.done ? ui.reckon : null;
    const shown = R ? Math.min(R.n, rows.length) : rows.length;
    const signed = n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';
    // The purse beneath the lines: each balance as it stands after the lines shown so far.
    const purse = (key, label, icon, current, max) => {
      const a = s.resources?.[key];
      const exact = a && Number.isFinite(a.before) && Number.isFinite(a.after);
      const now = exact ? rows.slice(0, shown).reduce((n, r) => n + (r.key === key ? r.v : 0), a.before) : current;
      const was = exact ? 'was ' + a.before : key === 'silver' ? 'held now' : 'earlier balance unavailable';
      return '<section class="rk-sum af-' + key + '" aria-label="' + label + '">' + spr(icon, '', '') + '<div><span class="rk-k">' + label + '</span>' +
        '<strong class="rk-n" data-key="' + key + '">' + now + '</strong>' + (max != null ? '<span class="rk-max">/ ' + max + '</span>' : '') +
        '<small>' + was + (exact ? ' · net ' + signed(a.after - a.before) : '') + '</small></div></section>';
    };
    const rowHtml = (r, i) => '<li class="rk-row rk-' + r.key + (r.v < 0 ? ' rk-neg' : '') + (i >= shown ? ' rk-wait' : '') + '" data-i="' + i + '">' +
      '<span class="rk-ic">' + spr(r.icon, '', '') + '</span><span class="rk-tx">' + r.html + '</span><span class="rk-dots"></span>' +
      (r.tag ? '<span class="rk-tag ' + r.tag[0] + '">' + r.tag[1] + '</span>' : '<b class="rk-v">' + (r.capped ? '+0' : signed(r.v)) + '</b>') + '</li>';
    const purseRows = rows.filter(r => r.key !== 'change'), changeRows = rows.filter(r => r.key === 'change');
    const reckoning = descent ? '<h3 class="rk-h">The reckoning</h3>' +
      (purseRows.length ? '<ol class="rk-rows">' + purseRows.map(r => rowHtml(r, rows.indexOf(r))).join('') + '</ol>' : '<p class="rk-none">Nothing gained, nothing spent.</p>') +
      '<div class="af-resources rk-tot">' + purse('silver', 'Silver', 'i_silver', run.silver) + purse('sanity', 'Sanity', 'i_sanity', run.sanity, run.maxSanity) + '</div>' +
      (changeRows.length ? '<h3 class="rk-h">The army</h3><ol class="rk-rows">' + changeRows.map(r => rowHtml(r, rows.indexOf(r))).join('') + '</ol>' : '') : '';
    // Who stood: your soldiers in the fight by rank, those down struck through as in the army column; what each
    // destroyed on a brass tag at its corner.
    const pid = badgeId();
    const mine = (g.pieces || []).filter(p => p.owner === 'player' && p.unit && p.unit !== 'tome' && INFO[p.type] && INFO[p.type].mover)
      .sort((a, b) => INFO[b.type].rank - INFO[a.type].rank);
    const anyDown = mine.some(p => !p.alive);
    const standing = mine.length ? '<h3 class="rk-h">Who stood</h3><ul class="rk-figs">' + mine.map(p => {
      const kills = Math.max(0, (p.kills || 0) - (p.turnKills || 0)), r = INFO[p.type].rank;
      return '<li class="rk-fig' + (p.alive ? '' : ' down') + '" aria-label="' + esc(C.name('player', p.type)) + (p.alive ? '' : ', down') + (kills ? ', ' + kills + (kills === 1 ? ' kill' : ' kills') : '') + '">' +
        '<span class="rk-well">' + unitSpr('player', p.type) + '<span class="rk-rank" style="--n:' + r + ';--rks:var(--sk-rks-' + pid + ')">' + r + '</span>' +
        (kills ? '<span class="rk-kills" title="' + kills + (kills === 1 ? ' kill' : ' kills') + '">' + spr('i_skull', '', '') + kills + '</span>' : '') + '</span></li>';
    }).join('') + '</ul>' + (descent && anyDown && (s.won || s.secondChance) ? '<p class="rk-note">Those who fell stand again for the next fight.' + (s.routed ? ' A rout was recorded for this floor.' : '') + '</p>' : '') : '';
    const fired = (s.fired || []).filter(x => x.side === 'player');
    const details = fired.length ? '<details class="af-details rk-details"><summary>Rules at work <b>' + fired.length + '</b></summary><ul class="af-firings">' +
      fired.map(x => '<li>' + spr(C.ruleIcon(x.rule, 'player', run.relics) || 'i_star', '', '') + '<span>' + esc(C.RULE_NAMES[x.rule] || x.rule) + '</span><b>×' + x.n + '</b></li>').join('') + '</ul></details>' : '';
    const notice = s.secondChance ? '<p class="af-notice">The Witch Bottle ' + (s.bottleCracked ? 'cracks' : 'breaks') + '. You retreat and the descent continues.</p>' : descent && !s.won ? '<p class="af-notice">The descent has ended.</p>'
      : s.vault && C.BOSSES[s.vault] ? '<p class="af-notice eld">The Vault keeps both: ' + esc(C.BOSSES[s.vault].name) + ' takes the field at once.' + (run.vault && run.vault.fallen && run.vault.fallen.length ? ' Who fell to the first cannot face it.' : '') + '</p>' : '';
    const next = !descent ? 'Next fight' : s.vault && run.fight ? 'Face the second master' : run.screen === 'over' ? 'View descent results' : run.screen === 'map' ? 'Return to map' : run.screen === 'find' ? 'Inspect spoils' : run.screen === 'reward' ? 'Choose reward' : 'Continue';
    // Gratification: what happened worth remembering (at most four lines, words only), each on a catalogue card.
    const acc = ui.accolades || [];
    const accolades = acc.length ? '<ul class="af-accolades" aria-label="Worth remembering">' + acc.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '';
    // Presentation pace: after a master's fall the card waits a moment more (ui.endLate ms), so the fall is seen; a click shows it.
    const late = ui.endLate > 0 ? ' late" style="--end-late:' + Math.round(ui.endLate) + 'ms' : '';
    const kind = g.winner === 'player' ? 'win' : g.winner === 'enemy' ? 'loss' : 'draw';
    return '<div class="endcard' + late + '"><div class="box endbox aftermath reckoning ' + (s.won ? 'win' : 'loss') + (R ? ' counting' : '') + '" role="dialog" aria-label="' + esc(t.title) + '">' +
      '<header class="af-head rk-head"><h2 class="rk-plq ' + kind + '">' + t.title + '</h2><div class="rk-sub"><p>' + esc(t.reason) + '</p><span class="af-encounter">' + esc(s.name || ui.lastFight.name || '') + ' · ' + (s.turns || g.turnCount || 0) + ' turns</span></div></header>' +
      accolades + notice + reckoning + standing + details +
      '<footer class="af-footer"><button type="button" class="btn" data-act="continue-fight">' + next + '</button><button type="button" class="btn ghost" data-act="board">Review board</button></footer></div></div>';
  }

  /* The Reckoning's lines, in the order they are counted: the silver, then the sanity, each source once with its sum, in
   * the order the fight paid them (Run.endFight's logs: summary.silverLog, summary.sanityLog); a line for anything the
   * logs did not name, so the lines always add up to the purse; then what the fight changed in the army.
   * Each line: { key: 'silver' | 'sanity' | 'change', v, icon, html, tag?, snd }. */
  function reckonRows(s) {
    const out = [];
    // Each source once, at the place it first came, with its sum: so the purse beneath, counting with the lines, is
    // always a balance the descent really held. asked: what a source asked for (a gain the limit kept out shows +0).
    const group = (log, keyOf, gotAt, askedAt) => {
      const m = new Map();
      for (const e of log || []) {
        const k = keyOf(e), x = m.get(k) || { v: 0, asked: 0 };
        x.v += e[gotAt]; x.asked += e[askedAt]; m.set(k, x);
      }
      return [...m].filter(([, x]) => x.v || x.asked > 0);
    };
    const purse = (key, groups) => {
      const a = s.resources && s.resources[key];
      let sum = 0;
      for (const [k, x] of groups) {
        sum += x.v;
        const r = Object.assign({ key, v: x.v }, reckonName(key, k, x.v, s));
        r.capped = !x.v && x.asked > 0;
        r.html = esc(r.name) + (r.capped ? ' <small>at your limit</small>' : '');
        r.snd = x.v > 0 || (!x.v && x.asked > 0) ? (key === 'silver' ? 'grow-silver' : 'grow-refund') : 'grow-spend';
        out.push(r);
      }
      // What no log named (a change written directly, a fight saved before the logs): one line, so the lines add up.
      if (a && Number.isFinite(a.before) && Number.isFinite(a.after) && a.after - a.before !== sum) {
        const v = a.after - a.before - sum;
        out.push({ key, v, icon: key === 'silver' ? 'i_silver' : 'i_sanity', html: v > 0 ? 'Other gains' : 'Spent and lost', snd: v > 0 ? 'grow-silver' : 'grow-spend' });
      }
    };
    purse('silver', group(s.silverLog, e => e[0] || '', 1, 1));
    purse('sanity', group(s.sanityLog, e => e[1] ? e[1] : 'kind:' + e[0], 3, 2));
    // What the fight changed in the army: abilities learned, promotions, finds, parts and the rest.
    const typeName = type => INFO[type] ? C.name('player', type) : 'Soldier';
    const change = (icon, html, tag, snd) => out.push({ key: 'change', v: 0, icon, html, tag, snd: snd || 'grow-draft' });
    for (const q of s.quirks || []) if (C.QUIRKS[q.quirk]) change(C.QUIRKS[q.quirk].icon || 'i_star', 'Your <b>' + esc(typeName(q.type)) + '</b> learned ' + abilityWord(C.QUIRKS[q.quirk].name, C.QUIRKS[q.quirk].text) + '.', ['good', 'Learned'], 'grow-ability');
    for (const x of s.promoted || []) change('i_star', 'Your <b>' + esc(typeName(x.from)) + '</b> rises to ' + esc(typeName(x.to)) + esc(Run.changedText({ changed: x.changed || [] })) + '.', ['brass', 'Promoted'], 'grow-rank');
    for (const x of s.catalog || []) if (C.RELICS[x.relic]) change(C.RELICS[x.relic].icon, esc(x.text), null);
    if (s.find) change('i_find', 'In the spoil: ' + esc(s.find) + '.', ['brass', 'Find'], 'grow-spoils');
    for (const item of s.dug || []) change('i_find', 'Unearthed: ' + esc(item) + '.', ['brass', 'Find'], 'grow-spoils');
    if (s.dugOccult) change(C.DIG_FIND.icon, (s.dugOccult === 1 ? 'A find held more' : s.dugOccult + ' finds held more') + ': chosen on the map.', ['eld', 'Find'], 'grow-spoils');
    if (s.follyLeft) change('r_archaeologists_folly', 'The Archaeologist’s Monograph: ' + s.follyLeft + ' left in the spoil, for want of sanity.', null);
    if (s.rite) change('n_reading', 'A rite learned: +' + s.rite + ' permanent raising' + (s.rite === 1 ? '' : 's') + ' each fight.', ['eld', 'Rite']);
    if (s.salvage) change('i_gear', 'Salvage recovered.', ['bone', '+' + s.salvage]);
    if (s.parts) change('i_gear', 'Machine parts.', ['bone', '+' + s.parts]);
    if (s.witness) change('i_sanity', 'Witnesses: ' + s.witness.fulfilled + ' kept their word, ' + s.witness.forfeited + ' forfeited.', null);
    return out;
  }
  /* A source's name and icon on its line: the end's own lines by name, a relic, ability, pact, page or rule by its
   * own name, and anything else by its class (docs/SANITY.md 23). */
  function reckonName(key, src, v, s) {
    const OWN = key === 'silver' ? {
      win: { name: s.kind === 'boss' ? 'A master’s hoard' : s.kind === 'elite' ? 'Victory over an elite' : 'Victory', icon: 'i_silver' },
      buyoff: { name: 'A horror bought', icon: 'i_silver' }, ambush: { name: 'Ambush', icon: 'i_silver' }, spoil: { name: 'Silver in the spoil', icon: 'i_find' },
      victoryCredit: { name: 'Credit for a victory', icon: 'i_silver' }, catalogBattle: { name: 'The catalogue’s fees', icon: 'i_silver' }, '': { name: v > 0 ? 'Silver found' : 'Silver spent', icon: 'i_silver' },
    } : {
      victory: { name: 'Victory restores morale', icon: 'i_sanity' },
      rollCall: { name: (s.casualties && s.casualties.counted === 0) ? 'The roll call: none fell' : 'The roll call: few fell', icon: 'i_sanity' },
      master: { name: 'The master falls', icon: 'i_wake' }, toll: { name: 'The toll for the fallen', icon: 'i_skull' }, grief: { name: 'Grief', icon: 'i_skull' },
      tide: { name: 'The tide’s due', icon: 'i_lore_tides' }, witness: { name: 'The Witness Page gives back', icon: 'i_sanity' }, ambush: { name: 'Ambush', icon: 'i_sanity' },
      evensong: { name: 'Evensong', icon: 'i_sanity' }, sight: { name: 'A horror seen for what it is', icon: 'i_eye' }, eye: { name: 'An Eye’s sight of yours', icon: 'i_eye' },
      haunt: { name: 'A haunt', icon: 'i_haunt' }, tithe: { name: 'The Tithe', icon: 'i_sanity' }, lastThought: { name: 'The Last Thought', icon: 'i_sanity' },
    };
    if (OWN[src]) return OWN[src];
    const id = String(src).replace(/^(pact|lore|bargain|reading):/, ''), pre = (/^([a-z]+):/.exec(src) || [])[1];
    if (pre === 'pact' && C.PACTS[id]) return { name: C.PACTS[id].name, icon: C.PACTS[id].icon };
    if (pre === 'lore' && C.LORE[id]) return { name: C.LORE[id].name, icon: C.LORE[id].icon };
    if (C.RELICS[id]) return { name: C.RELICS[id].name, icon: C.RELICS[id].icon };
    // An effect's key (fx.run.silverPerWin): the relic that holds it, one you hold first.
    const holds = r => ['run', 'mods'].some(o => r[o] && typeof r[o] === 'object' && id in r[o]);
    const rid = (run.relics || []).find(x => C.RELICS[x] && holds(C.RELICS[x])) || Object.keys(C.RELICS).find(x => holds(C.RELICS[x]));
    if (rid) return { name: C.RELICS[rid].name, icon: C.RELICS[rid].icon };
    if (C.QUIRKS[id]) return { name: C.QUIRKS[id].name, icon: C.QUIRKS[id].icon || 'i_star' };
    if (C.PACTS[id]) return { name: C.PACTS[id].name, icon: C.PACTS[id].icon };
    if (C.LORE[id]) return { name: C.LORE[id].name, icon: C.LORE[id].icon };
    if (C.RITES[id]) return { name: C.RITES[id].name, icon: C.RITES[id].icon || 'n_reading' };
    if (C.RULE_NAMES[id]) return { name: C.RULE_NAMES[id], icon: C.ruleIcon(id, 'player', run.relics) || (key === 'silver' ? 'i_silver' : 'i_sanity') };
    const KIND = { spend: 'Spent on your powers', loss: 'Lost', toll: 'The toll for the fallen', rout: 'The rout', listener: 'The Listeners', sight: 'Sight', house: 'The house', master: 'The master', mutation: 'A mutation’s price', ritePurchase: 'A rite learned', riteReading: 'A rite read', pact: 'A pact', limit: 'Over the limit', refund: 'Given back', recovery: 'Recovered', due: 'The tide’s due' };
    const k = /^kind:/.test(src) ? src.slice(5) : null;
    return { name: (k && KIND[k]) || (key === 'silver' ? (v > 0 ? 'Silver found' : 'Silver spent') : v > 0 ? 'Recovered' : 'Lost'), icon: key === 'silver' ? 'i_silver' : v < 0 && (k === 'toll' || k === 'rout') ? 'i_skull' : 'i_sanity' };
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
    // Live charges are shown separately from the named draw-back rule.
    if (p.withdraws > 0) facts.push(`Draw-backs remaining: ${p.withdraws}.`);
    const m = g.mods.player;
    if (m.lanternBack) facts.push(g.memo?.player?.lanternBack ? 'Lantern: next draw-back costs sanity.' : 'Lantern: first draw-back free.');
    if (p.moveOnce && p.type === 'mine' && !Engine.trapsWalk(g.mods.player)) facts.push(`Trap moves remaining: ${p.moveOnce}.`);
    // Abilities lent for this fight (batch H: the Misfits’ Tintype, the Speaker’s Gavel, the Barracks Door).
    const lent = g.memo && g.memo.player && g.memo.player.lent && g.memo.player.lent[p.id];
    if (lent && lent.length) facts.push(`For this fight only: ${lent.map(q => (C.QUIRKS[q] && C.QUIRKS[q].name) || q).join(', ')}.`);
    return facts;
  }
  /* What `obs` knows of piece p by a rule (Engine.learn and trade): each fact with its reason (s.factWhy) and each
   * zone it is a member of ("Sleight: 1 of these 4 is a 3"). Pointing at the piece outlines the zone's others. */
  function ruleKnown(obs, p) {
    const g = game(), out = [];
    for (const w of ((g.factWhy && g.factWhy[obs]) || {})[p.id] || []) out.push(C.factLine(p.owner, w));
    // What an ordeal's gate showed (the Frost: "Moved while your 6s were frozen: not a 6").
    for (const w of ((g.ruledWhy && g.ruledWhy[obs]) || {})[p.id] || []) out.push(C.ruledLine(p.owner, w));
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
  // Keywords carry a single explanation, on demand; counts are the effective stack.
  function abilityWord(name, description, cls = '', suffix = '') {
    const tone = C.keywordTone(name, description);
    return `<span class="ability-key quirk ${cls} tone-${tone}" role="button" tabindex="0" data-ability="${esc(description)}" data-ability-name="${esc(name)}" data-tone="${tone}" aria-label="${esc(name + ': ' + description)}">${esc(name)}${suffix}</span>`;
  }
  function glossaryText(text, exclude = '') {
    const value = String(text || ''), entries = C.glossaryEntries().filter(([name]) => name !== exclude && name.length > 3 && !['Drowned', 'Hollow', 'Standard Bearer'].includes(name));
    const words = new Map(entries);
    const escapeRE = v => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!entries.length) return esc(value);
    const matcher = new RegExp('(^|[^A-Za-z0-9])(' + entries.map(([name]) => escapeRE(name)).join('|') + ')(?=$|[^A-Za-z0-9])', 'g');
    let out = '', at = 0;
    for (const m of value.matchAll(matcher)) {
      const start = m.index + m[1].length;
      out += esc(value.slice(at, start)) + '<span class="ability-key glossary-word tone-' + C.keywordTone(m[2], words.get(m[2])) + '" role="button" tabindex="0" data-ability-name="' + esc(m[2]) + '" data-ability="' + esc(words.get(m[2])) + '" aria-label="' + esc(m[2] + ': ' + words.get(m[2])) + '">' + esc(m[2]) + '</span>';
      at = start + m[2].length;
    }
    return out + esc(value.slice(at));
  }
  function inspectKeyword(name, description) {
    return `<span class="ability-key keyword-inspect tone-${C.keywordTone(name, description)}" role="button" tabindex="0" data-ability-name="${esc(name)}" data-ability="${esc(description)}" aria-label="${esc('Explain ' + name + ': ' + description)}">?</span>`;
  }
  function quirkWord(o) {
    const Q = C.QUIRKS[o.q];
    const detail = quirkText(o.q, o.eff) + (o.eff > o.held ? ` (Learned ${o.held} · Copying Press: ${o.eff} effective.)` : '');
    return abilityWord(Q.name, detail, 'tier' + (Q.tier || 1), countPlq(o.eff, o.held, 'in'));
  }
  const quirkLines = qs => qs?.length ? `<div class="q-list">${quirkGroups(qs).map(quirkWord).join('')}</div>` : '';
  const loreLine = (side, t, p) => { const lore = C.unitLore(side, t, p); return lore ? `<p class="unit-lore">${esc(lore)}</p>` : ''; };
  const rulesList = (side, t, quirks) => {
    const keys = C.unitKeywords(side, t, game() ? game().mods : undefined, quirks);
    return keys.length ? `<div class="q-list intrinsic-keys">${keys.map(k => abilityWord(k.name, k.text, 'intrinsic')).join('')}</div>` : '';
  };
  const relicLore = r => r?.lore ? `<p class="unit-lore">${esc(r.lore)}</p>` : '';
  const candsHtml = b => `<div class="cands">${b.cands.map(t => `<span class="cand">${unitSpr('enemy', t)}${esc(pl('enemy', t))} <b>${C.MARKS.enemy[t]}</b></span>`).join('')}</div>`;

  // The Eye in the Wall, as this fight has it: watching you (or shut by the Hand Mirror), or turned on the horrors
  // (the Masonry Lens), open until it has seen once. r, c: the Eye's square, when one is pointed at.
  const eyeText = (r, c) => {
    const g = game(), base = 'An eye that has grown in the stone. It cannot move, and nothing can stand on it';
    const t = g ? Engine.eyesTurner(g) : null;
    if (t === 'player') {
      const open = r == null || Engine.openEyes(g).some(([er, ec]) => er === r && ec === c);
      return open ? `${base}. The Masonry Lens: it watches the horrors. After any move, the first hidden horror beside it is seen for what it is, for ${C.SANITY.turnedEye} sanity, and the Eye closes for the fight.`
        : `${base}. The Masonry Lens: it has seen once, and is closed for the rest of the fight.`;
    }
    if (g && g.mods.player.mirror) return `${base}. Your Hand Mirror shuts it: it sees none of your pieces, and it does not stare.`;
    return `${base}, but a piece of yours that stands beside it is seen for what it is, and the seeing costs you ${C.SANITY.eye} sanity.${g && g.mods.player.stare ? ` Each of your turns that ends with a piece of yours beside it costs ${C.SANITY.stare} more: it stares.` : ''}${g && Engine.turnsEyes(g.mods.player) && g.phase === 'deploy' ? ' The switch (E) can turn it on the horrors.' : ''}`;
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
  // Both roster layouts read the same public counts. Bought pieces stay in the enemy roster until identified.
  const rosterPieces = (g, side) => g.pieces.filter(p => p.type && INFO[p.type] && (p.borrowed && !p.revealed ? side === 'enemy' : p.owner === side));
  function enemyRankButton(t, standing, total) {
    const label = `${nm('enemy', t)}, ${standing} standing${standing < total ? ` of ${total}` : ''}`;
    return `<button type="button" class="foe-rank${standing ? '' : ' empty'}" data-act="foe-rank" data-id="${t}" aria-haspopup="dialog" aria-label="${esc(label)}"><span class="foe-rank-role">${INFO[t].mover ? INFO[t].rank : unitSpr('enemy', t)}</span><span class="foe-rank-count">${standing}</span></button>`;
  }
  function compactEnemyRoster(groups, ranks) {
    return `<div class="foe-full">${groups}</div><div class="foe-compact" role="group" aria-label="Enemy ranks">${ranks.join('')}</div>`;
  }
  function enemyRankDetails(t) {
    const g = game(), lineup = inLineup();
    const of = lineup ? [] : rosterPieces(g, 'enemy').filter(p => p.type === t);
    const standing = of.filter(p => p.alive);
    const found = standing.filter(p => p.revealed || g.phase === 'over');
    const count = lineup ? hostNow()[t] || 0 : standing.length;
    const unknown = standing.length - found.length, fallen = of.length - standing.length;
    const named = found.map(p => {
      const name = Number.isInteger(p.r) && p.r >= 0 && Number.isInteger(p.c) && p.c >= 0 ? sq([p.r, p.c]) : 'Found off the board';
      return `<li><details class="foe-found" data-inspect-piece="${esc(p.id)}"><summary>${esc(name)}</summary>${pieceTip(p.id)}</details></li>`;
    }).join('');
    return `<h2 id="fight-inspector-heading">${esc(pl('enemy', t))}</h2>
      <p>${INFO[t].mover ? `Rank ${INFO[t].rank} · ` : ''}${count} ${lineup ? 'expected' : 'standing'}${fallen ? ` · ${fallen} fallen` : ''}</p>
      ${lineup ? '' : `${named ? `<ul class="foe-found-list" aria-label="Found horrors">${named}</ul>` : ''}${unknown ? `<p>${unknown} unfound</p>` : ''}`}
      ${loreLine('enemy', t)}${rulesList('enemy', t)}${typeRuled(t)}`;
  }
  function renderRoster(side) {
    const g = game(), you = side === 'player', over = g.phase === 'over', R = ROSTER[side];
    const all = rosterPieces(g, side);
    const ruled = you ? [] : C.doctrineTypes(g.mods.enemy);
    const inRun = you && run && run.mode === 'run' && run.fight && run.fight.field > 0, tideRun = inRun && !!Run.effects(run).run.tideDue;
    const rkTag = t => INFO[t].mover ? `<span class="pc-rk">${INFO[t].rank}</span>` : '';
    const chip = (t, st, key, label, badge, p) => `<span class="pc ${R.cls} ${st}" data-tip="${key}" tabindex="0" role="img" aria-label="${esc(label)}">${p ? pieceSpr(side, p) : unitSpr(side, t)}${rkTag(t)}${badge || ''}</span>`;
    const ledger = tideRun ? Run.tideLedger(run, g) : null;
    const ranks = [];
    const groups = TYPES.filter(t => all.some(p => p.type === t)).sort(byRank).map(t => {
      const of = all.filter(p => p.type === t), name = nm(side, t);
      let chips = '';
      if (you) {
        // Yours keep the army's order, so a piece stays where it was when it falls.
        for (const p of of) {
          const st = !p.alive ? 'dead' : p.revealed ? 'seen' : '';
          // The Order (docs/SANITY.md 10.1): a fallen piece carries the tide's due in chalk, owed at the fight's end.
          const due = !p.alive && tideRun && p.type !== 'martyr' ? (run.fight.fallOrder || []).findLast(mark => mark.id === p.id)?.toll || 0 : 0;
          const badge = !p.alive ? (due ? `<span class="pc-chalk due ${ledger?.covered.includes(p.id) ? 'paid' : ''}" title="The tide’s due: ${due} sanity if it stays down">${due}</span>` : '') : p.revealed ? `<span class="pc-badge">${spr('i_seen', '', '◉')}</span>` : p.mask ? `<span class="pc-badge">${spr('i_mask', '', '☺')}</span>` : '';
          chips += chip(t, st, `piece:${p.id}`, `Your ${pieceLabel('player', p)}: ${!p.alive ? 'destroyed' : p.revealed ? 'seen by the horrors' : p.mask ? 'disguised' : 'hidden from them'}${isWitness(p.unit) ? ', witness pledged' : ''}`, badge + witnessPin(p.unit), p);
        }
      } else {
        // Theirs: the ones you have found, then the ones still hidden, then the fallen.
        const found = of.filter(p => p.alive && (p.revealed || over)), dead = of.filter(p => !p.alive);
        ranks.push(enemyRankButton(t, of.length - dead.length, of.length));
        for (const p of found) chips += chip(t, 'known', `piece:${p.id}`, `${name}: found, on ${sq([p.r, p.c])}`);
        for (let i = found.length + dead.length; i < of.length; i++) chips += chip(t, 'hidden', `hid:${t}`, `${name}: not found yet`);
        for (const p of dead) chips += chip(t, 'dead', `piece:${p.id}`, `${name}: destroyed`);
      }
      const star = ruled.indexOf(t) >= 0 ? '<span class="ruled">✦</span>' : '';
      // Yours under an ordeal: the rank this kind fights at, and the Frost's rime on the row of a frozen rank.
      const ord = you ? chalk(fightsAs(g, of[0], t), 'rg-chalk') + frostMark(g, t) : '';
      return `<div class="rg"><div class="rg-head" data-tip="type:${side}:${t}"><span class="rg-rk${INFO[t].mover ? '' : ' word'}">${rankOf(t)}</span><span class="rg-nm">${esc(name)}</span>${star}${ord}</div><div class="rg-pcs">${chips}</div></div>`;
    }).join('');
    const up = all.filter(p => p.alive);
    // The rout (docs/SANITY.md 5.2, 14): your falls this fight, and a brass tick for each line passed (a quarter, half).
    let rout = '';
    if (inRun) {
      const L = C.routLines(run.fight.field), n = Run.casualtiesOf(run.fight), ticks = (n > L.q ? 1 : 0) + (n > L.h ? 1 : 0);
      rout = ` · <span class="rout" title="Past ${L.q} fallen, each fall costs ${C.SANITY.rout.quarter} more sanity; past ${L.h}, ${C.SANITY.rout.half} more">${n} fallen${'<span class="rout-tick"></span>'.repeat(ticks)}</span>`;
    }
    const waiting = Math.max(0, (g.mods[side].kennel?.length || 0) - (g.memo[side].kennel?.out || 0));
    const roster = you ? groups : compactEnemyRoster(groups, ranks);
    return `<section class="armycol ${R.cls}" aria-label="${R.label}"><div class="armycol-head"><b>${R.head}</b><small>${up.length} standing · ${!you && over ? 'all shown' : up.filter(p => p.revealed).length + ' ' + R.seen}${!over && waiting ? ' · ' + waiting + ' reinforcing' : ''}${rout}</small></div>${roster}</section>`;
  }
  /* ---------- Reward, recruit, shop, camp, event, over ---------- */
  // A piece's sprite with what is done to it (the slate of Teach, the coats of Retrain) in the corner.
  const badgeArt = (type, icon) => `${unitSpr('player', type)}<span class="art-badge">${spr(icon, '', '+')}</span>`;
  /* What a card is, at a glance (Enamel & Signal, owner 8 Dec 2026): every card is the same dark plate; its head
   * names its kind and its rarity (a relic's, or the ability a new piece comes with), the rarity in its colour with a
   * pip a step, and the plate's pinstripe is the rarity's colour too. Rare and legendary cards sparkle, and a
   * legendary's frame flickers and a bar of light crosses its head. */
  const CARD_KIND = { piece: 'New piece', specialist: 'Specialist', upgrade: 'Upgrade', relic: 'Relic', provision: 'Provision' };
  const RARITY_WORD = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', legendary: 'Legendary' };
  const TIER_RARITY = { 1: 'common', 2: 'uncommon', 3: 'rare' };
  function cardHead(kind, rarity, note) {
    const tone = rarity || (kind === 'upgrade' ? 'iron' : 'common');
    const shine = rarity === 'legendary' ? '<span class="shine" aria-hidden="true"></span>' : '';
    return `<div class="card-head rb-${tone}"><span>${CARD_KIND[kind]}${note ? ` · ${esc(note)}` : ''}</span>${rarity ? `<span>${RARITY_WORD[rarity]}</span>` : ''}${shine}</div>`;
  }
  // Sparkles on a rare or legendary card's frame, each at its own place and moment.
  const SPARKS = [[2, 4], [98, 30], [1, 62], [97, 97], [55, 1], [30, 99]];   // on the frame, round the card
  const sparkles = rarity => rarity === 'rare' || rarity === 'legendary'
    ? SPARKS.slice(0, rarity === 'legendary' ? 6 : 3).map(([x, y], i) => `<span class="spark" aria-hidden="true" style="left:${x}%;top:${y}%;animation-delay:${-i * 0.37 - (x % 5) * 0.11}s"></span>`).join('') : '';
  // A role's rules on a card, without the "Rank 6." the art's corner and the title already show.
  // A piece's art with its rank on its expedition's badge in the corner, as on the board.
  // Off the fight, an expedition whose gilt badges are accessioned (its Terror 5 seal) wears them (js/skin.js rkg-*).
  const rankedArt = (type, p) => `${p ? pieceSpr('player', p) : unitSpr('player', type)}${INFO[type].mover ? `<span class="art-rank" style="--n:${INFO[type].rank};--rk:var(--sk-rk${giltOpen(badgeId()) ? 'g' : ''}-${badgeId()})">${INFO[type].rank}</span>` : ''}`;
  /* One card. A card with choices (Teach's two abilities, a promotion's callings, the Works' refits) has a button
   * for each, data-id "index.choice"; the rest one button. `sold` marks a card already taken (the trader's sold,
   * the stair's taken). No details card opens over an offer: the card says all it needs. */
  function offerCard(o, action, idx, price, sold) {
    let art, title, text = '', extra = '', choices = null, head, rarity = null;
    const u = o.uid != null ? run.army.find(x => x.uid === o.uid) : null;
    if (o.kind === 'unit') {
      art = rankedArt(o.type, o);
      title = o.specialist && C.SPECIALISTS[o.specialist] ? `${C.SPECIALISTS[o.specialist].label} (${rankOf(o.type)})` : pieceLabel('player', o);
      text = '';
      extra = loreLine('player', o.type, o) + rulesList('player', o.type, o.quirks);
      const q = (o.quirks || []).find(q => !C.WATCH_TRAPS.includes(q));
      rarity = o.rarity || (q ? TIER_RARITY[C.QUIRKS[q].tier || 1] : null);
      head = cardHead(o.changed ? 'the Changed' : o.slot === 'specialist' ? 'specialist' : 'piece', rarity, o.loyalty ? o.loyalty + ' silver' : o.parts ? o.parts + ' parts' : o.sanity ? o.sanity + ' sanity' : null);
      if (o.quirks && o.quirks.length) extra += quirkLines(o.quirks);
    }
    else if (o.kind === 'relic' && o.evolution) {
      const base = C.RELICS[C.RELICS[o.choices[0].id].evolution];
      art = spr(base.icon, '', '◆'); title = `${base.name} evolution`; rarity = 'rare'; head = cardHead('relic', rarity);
      extra = `<ul class="callings">${o.choices.map(c => {
        const r = C.RELICS[c.id];
        return `<li><b>${esc(r.name)}</b> ${esc(r.text)}</li>`;
      }).join('')}</ul>`;
      choices = o.choices.map((c, i) => ({ i, label: C.RELICS[c.id].name, why: Run.offerWhy(run, o, i) }));
    }
    else if (o.kind === 'relic') {
      const r = C.RELICS[o.id]; art = spr(r.icon, '', '◆'); title = r.name; text = r.text;
      rarity = r.rarity === 'provision' ? null : RARITY_WORD[r.rarity] ? r.rarity : 'common';
      head = rarity ? cardHead('relic', rarity) : cardHead('provision');
      extra = relicLore(r);
      if (!sold) extra += relicOffered(o.id) + relicNotes(o.id);
      if (o.stolen) extra += '<p class="small amb">Stolen: under the counter, for you only.</p>';
      const alt = action === 'reward' && !sold ? Run.collectList(run, o.id) : [];
      if (alt.length) choices = [{ i: 0, label: 'Take it', why: null }].concat(alt.map((id, k) => ({ i: k + 1, label: `Another ${C.RELICS[id].name}`, why: null })));
    }
    else if (o.kind === 'teach' && o.targeted) {
      art = spr('i_teach', '', '+'); title = o.mutation ? 'Choose a soldier to mutate' : o.veteran ? 'A Veteran’s Choice' : o.fieldPromotion ? 'Field Promotion' : o.lesson ? 'An inherited lesson' : o.advanced ? 'Advanced training' : 'Choose a soldier to train'; head = cardHead('upgrade', null, o.clerkCost ? o.clerkCost + ' silver' : null);
      if (o.fieldPromotion) text = 'Teach a soldier one ability at their current rank.';
      if (o.veteran) text = 'Promote, or keep the rank and learn an ability.';
      choices = o.choices.map((c, i) => {
        const soldier = run.army.find(x => x.uid === c.uid);
        const place = (run.lineup || []).includes(c.uid) ? 'fielded' : 'reserve';
        // A pick row (Enamel & Signal): the soldier's figure, who it is over what it gains.
        const row = what => (soldier ? { type: soldier.type, who: `${Run.roleName(soldier)} · ${place}, ${kills(soldier)}`, what } : {});
        if (c.promote) return Object.assign({ i, label: soldier ? `${Run.roleName(soldier)} · Promote to ${pl('player', C.PROMOTE[soldier.type])}` : 'Gone', why: Run.offerWhy(run, o, i), ability: 'One rank higher.' }, row(soldier && `Promote to ${pl('player', C.PROMOTE[soldier.type])}`));
        if (c.school) return Object.assign({ i, label: soldier ? `${Run.roleName(soldier)} · Two abilities instead` : 'Gone', why: Run.offerWhy(run, o, i), ability: 'Keeps its rank and learns two abilities.' }, row('Two abilities instead'));
        return Object.assign({ i, label: soldier ? `${Run.roleName(soldier)} (${place}, ${kills(soldier)}) · ${C.QUIRKS[c.q].name}` : 'Gone',
          why: Run.offerWhy(run, o, i), ability: C.QUIRKS[c.q].text }, row(C.QUIRKS[c.q].name));
      });
    }
    else if (o.kind === 'refit' && o.choices) {
      // The Works' refits on one card: each choice names its own piece.
      art = spr('i_star', '', '★'); title = 'Refit a piece'; head = cardHead('upgrade', null, `3 parts (${run.parts || 0})`);
      choices = o.choices.map((c, i) => {
        const v = run.army.find(x => x.uid === c.uid);
        const label = !v ? 'Gone' : c.what === 'rank' ? `${pl('player', v.type)} to ${pl('player', C.PROMOTE[v.type])}` : `${c.what === 'armour' ? 'Armour' : 'Gears'}: ${pl('player', v.type)}`;
        return { i, label, why: Run.offerWhy(run, o, i) };
      });
      extra = '<p class="small">Armour wins ties. Gears move two squares.</p>';
    }
    else if (!u) {   // the piece a card named is gone: the card stays, and cannot be taken
      art = spr('i_star', '', '★'); title = { refit: 'A refit', teach: 'A lesson', retrain: 'Retraining' }[o.kind] || 'A promotion'; head = cardHead('upgrade'); text = 'No piece to take it.';
    }
    else if (o.kind === 'refit') {
      const to = o.what === 'rank' ? C.PROMOTE[u.type] : u.type;
      art = rankedArt(to); title = o.what === 'rank' ? `${pl('player', u.type)} to ${pl('player', to)}` : `${o.what === 'armour' ? 'Armour' : 'Gears'}: ${pl('player', u.type)}`;
      head = cardHead('upgrade', null, '3 parts');
      if (o.what === 'rank') extra = loreLine('player', to) + rulesList('player', to);
      else extra = abilityWord(o.what === 'armour' ? 'Armour' : 'Gears', o.what === 'armour' ? 'Wins tied fights.' : 'Moves two squares at a time.');
    }
    else if (o.kind === 'teach') {
      // Teach: the card names the piece; each button is one ability it may learn.
      art = badgeArt(u.type, 'i_teach'); title = `Teach: ${pl('player', u.type)}`; head = cardHead('upgrade');
      const qs = (o.choices || [{ q: o.q }]).map(c => c.q);
      choices = qs.map((q, i) => ({ i, label: C.QUIRKS[q].name, why: Run.offerWhy(run, o, i), ability: C.QUIRKS[q].text }));
    }
    else if (o.kind === 'retrain') {
      const to = C.RETRAIN[u.type];
      art = badgeArt(to, 'i_retrain'); title = `${pl('player', u.type)} to ${pl('player', to)}`; head = cardHead('upgrade', null, 'Retrain'); extra = loreLine('player', to) + rulesList('player', to);
    }
    else {
      // A promotion: the next rank, or a calling; where two roles are above it, a button for each.
      const tos = o.choices ? o.choices.filter(c => !c.school).map(c => c.to) : [o.to || Run.promoteTargets(u, run)[0] || C.PROMOTE[u.type]].filter(Boolean);
      const school = (o.choices || []).findIndex(c => c.school);
      art = rankedArt(tos[0] || u.type); head = cardHead('upgrade', null, 'Promotion');
      title = tos.length > 1 ? `Promote: ${pl('player', u.type)}` : `${pl('player', u.type)} to ${pl('player', tos[0])}`;
      if (tos.length === 1) extra = loreLine('player', tos[0]) + rulesList('player', tos[0]);
      if (tos.length > 1) { extra = `<ul class="callings">${tos.map(t => `<li><b>${esc(pl('player', t))}</b> ${rulesList('player', t)}</li>`).join('')}</ul>`; choices = tos.map((t, i) => ({ i, label: pl('player', t), why: Run.offerWhy(run, o, i) })); }
      // The Schoolroom Slate: two abilities at its rank instead.
      if (school >= 0) choices = (choices || tos.map((t, i) => ({ i, label: 'Promote', why: Run.offerWhy(run, o, i) }))).concat([{ i: school, label: 'Two abilities instead', why: Run.offerWhy(run, o, school), ability: 'Keeps its rank and learns two abilities.' }]);
    }
    const afford = price == null || run.silver >= price;
    const why = !sold && (Run.offerWhy(run, o) || (!afford && `Need ${price - run.silver} more silver`));
    const label = sold ? (action === 'stair' ? 'Taken' : 'Sold') : price != null ? (o.kind === 'unit' ? 'Hire' : 'Buy')
      : ({ unit: 'Recruit', teach: 'Teach', promote: 'Promote', retrain: 'Retrain', refit: 'Refit' }[o.kind] || 'Take');
    const payment = price != null && !sold ? offerPrice(price) : '';
    const shelfOf = /^buy-/.test(action) ? action.slice(4) : null, tp = shelfOf && !sold && price != null ? Run.treasuryPrice(run, shelfOf, o) : null;
    const treasury = tp != null ? `<button type="button" class="btn eld offer-action" data-act="buy-sanity" data-id="${shelfOf}.${idx}" aria-label="${esc(`Pay ${tp} sanity for ${title}`)}" ${Run.offerWhy(run, o) || run.sanity <= tp ? 'disabled' : ''}>Pay ${tp} sanity</button>` : '';
    const buttonName = text => esc(`${text} ${title}${price != null && !sold ? ` for ${price} silver` : ''}`);
    const btns = choices && !sold
      ? `<div class="choices">${choices.map(c => `<div class="keyword-choice"><button type="button" class="btn choice offer-action" data-act="${action}" data-id="${idx}.${c.i}" aria-label="${buttonName(c.label)}" ${c.ability ? `data-ability="${esc(c.ability)}" data-ability-name="${esc(c.label)}"` : ''} ${c.why || !afford ? `disabled title="${esc(c.why || why)}"` : ''}>${c.what ? `<span class="pick-art">${unitSpr('player', c.type)}</span><span class="pick-txt"><small>${esc(c.who)}</small><b>${esc(c.what)}</b></span>` : esc(c.label)}${payment}</button>${c.ability ? inspectKeyword(c.label, c.ability) : ''}</div>`).join('')}</div>`
      : `<button type="button" class="btn offer-action" data-act="${action}" data-id="${idx}" aria-label="${buttonName(label)}" ${sold || why ? 'disabled' : ''}>${label}${payment}</button>`;
    // The paper's colour is the card's kind, its band the rarity (skin.js, card-<kind>-<rarity>).
    const ck = o.kind === 'unit' ? 'piece' : o.kind === 'relic' && rarity ? 'relic' : 'plain';
    const look = ck === 'plain' && !(rarity && rarity !== 'common') ? '' : `ck-${ck} rc-${rarity || 'common'}`;
    const relicId = o.evolution ? C.RELICS[o.choices[0].id].evolution : o.id;
    const relic = ck === 'relic' ? ` data-relic="${esc(relicId)}"` : '';
    return `<article class="box card paper offer catalogue-card ${look} ${sold ? 'sold' : ''}"${relic}>
      ${sold ? '' : sparkles(rarity)}${head}
      <div class="offer-title"><span class="art">${art}</span><h3>${esc(title)}</h3></div>
      ${text ? `<p class="offer-effect">${glossaryText(text, title)}</p>` : ''}${extra}
      <div class="offer-actions">${why ? `<p class="full-line">${esc(why.replace(/\.$/, ''))}.</p>` : ''}${btns}${treasury}</div>
    </article>`;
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
    const cards = p.options.map((o, i) => offerCard(o, 'reward', i)).join('');
    const elite = !p.boss && (p.elite || (p.elite == null && p.options.filter(o => o.kind === 'relic').length >= 2));
    const head = p.quartermaster ? ['Quartermaster’s Visit', 'Choose one offer.'] : p.veteranChoice ? ['A Veteran’s Choice', 'Promote, or keep the rank and learn an ability. Pass keeps the rank.'] : p.mixedReward ? [p.boss ? 'Master’s reward' : p.elite ? 'Elite reward' : 'Victory reward', 'Choose one card.'] : p.catalogTitle ? [esc(p.catalogTitle), p.clerkTraining ? 'Choose discounted training or pass.' : p.passOnly ? 'Take it, or pass.' : p.draft ? 'Recruit one soldier or pass.' : 'Take one card, or silver.'] : p.draft ? [p.boss ? 'Veteran recruitment' : p.elite ? 'Elite recruitment' : 'Recruitment',
      p.options.some(o => o.lane === 'drill') ? 'Recruit one soldier or train a member of your expedition.' : 'Recruit one soldier.'] : p.boss ? ['It is dead', 'Take one card, or silver.'] : elite ? ['Elite spoils', 'Take one card, or silver.'] : ['Spoils', 'Take one card, or silver.'];
    return `<section class="screen-head"><h1>${head[0]}</h1><p>${head[1]}</p>
      ${p.draft || p.mixedReward ? `<p>${run.army.length} in the expedition · ${Run.defaultFielded(run).length} of ${Run.fieldCap(run)} deployment places filled</p>` : ''}
      ${p.victorySpoils && ui.outcome ? `<p class="good">${esc(ui.outcome)}</p>` : ''}</section><div class="spoils">
      ${dismissedNote()}<div class="cards">${cards}</div>
      ${admissionCards()}
      <div class="center"><button type="button" class="btn ghost" data-act="reward" data-id="">${p.draft || p.mixedReward || p.passOnly ? 'Pass' : `${spr('i_silver', '', '$')}Take ${Run.takeSilver(run)} silver`}</button>${dismissBtn()}</div></div>`;
  }
  /* The stair after a master (docs/ROGUELIKE.md 6): take 2 of 4 who came down after you (3 of 5 from Floor V), or
   * spend one pick on the lesson. */
  function admissionCards() {
    const offers = run.result?.admissions || [];
    if (!offers.length) return '';
    return `<h2 class="section">Admission</h2><div class="cards">${offers.map(p => {
      const price = Run.admissionPrice(p.type), keep = Run.admissionAbility(run, p);
      return `<article class="box card paper offer reading-card">
        <div class="card-head rb-ash"><span>Admission</span></div><span class="art">${unitSpr('enemy', p.type)}<span class="admission-strap"></span></span>
        <h3>${esc(nm('enemy', p.type))}</h3><p>${esc(C.QUIRKS.relapsing.text)}</p>
        <button type="button" class="btn eld" data-act="admit" data-id="${p.id}" ${run.sanity > price ? '' : 'disabled'}>Admit · ${price} sanity</button>
        ${keep ? `<button type="button" class="btn eld" data-act="admit-keep" data-id="${p.id}" ${run.sanity > price + C.ADMIT_ABILITY ? '' : 'disabled'}>Admit with ${esc(C.QUIRKS[keep].name)} · ${price + C.ADMIT_ABILITY} sanity</button>` : ''}
      </article>`;
    }).join('')}</div>`;
  }

  function renderStair() {
    const p = run.pending, left = Run.stairLeft(run);
    const cards = p.offers.map((o, i) => offerCard(o, 'stair', i, null, p.taken.indexOf(i) >= 0)).join('')
      + (p.teach ? offerCard(p.teach, 'stair', 'teach', null, p.taken.indexOf('teach') >= 0) : '');
    const took = (run.reinforced || []).map(uid => run.army.find(u => u.uid === uid)).filter(Boolean);
    return `<section class="screen-head"><h1>The stair</h1>${ui.outcome ? `<p class="good">${esc(ui.outcome)}</p>` : ''}</section>
      ${dismissedNote()}
      <div class="stair-art">${spr('i_stair', '', '#')}<span class="stair-left"><b>${left}</b> of ${p.picks} picks left${took.length ? ` · came down: ${took.map(u => esc(pl('player', u.type))).join(', ')}` : ''}</span></div>
      <div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="stair-done">Go down${left < p.picks ? ' with these' : ' alone'}</button>${dismissBtn()}</div>`;
  }
  /* The Dig's find (docs/ROGUELIKE.md 6): keep one of two relics, or leave both; the reward screen follows. */
  function renderFind() {
    const p = run.pending;
    return `<section class="screen-head"><h1>${spr('i_find', '', '#')} A find</h1><p>Keep one, or leave both.</p></section>
      <div class="cards">${p.find.map((id, i) => offerCard({ kind: 'relic', id }, 'find', i)).join('')}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="find" data-id="">Leave ${p.find.length > 1 ? 'both' : 'it'}</button></div>`;
  }
  function renderRecruit() {
    const cards = run.pending.offers.map((o, i) => offerCard(o, 'recruit', i)).join('');
    return `<section class="screen-head"><h1>${esc(C.RECRUIT_ROOMS[run.pending.room]?.name || 'Lantern in the fog')}</h1><p>One of them can join you.</p></section>
      ${dismissedNote()}<div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="recruit" data-id="">Turn them away</button>${dismissBtn()}</div>`;
  }
  function riteButton() {
    return fightAction('rites', 'Read a rite', { key: 'V', icon: 'n_reading' });
  }
  function pactPortrait(id, broken = false) {
    const motion = settings.anim === 'off' ? ' still' : settings.anim === 'quick' ? ' quick' : '';
    // A pact with no drawn scene shows its seal.
    if (!(FD.Skin && FD.Skin.urls['pact-' + id]) && C.PACTS[id]) return `<span class="art pact-emblem pact-seal${broken ? ' broken' : ''}">${spr(C.PACTS[id].icon, '', '')}</span>`;
    return `<span class="art pact-emblem${broken ? ' broken' : ''}"><span class="pact-scene${motion}" style="--pact-scene:var(--sk-pact-${id})" aria-hidden="true"></span></span>`;
  }

  /* The Tithe (Terror 2): the house takes one thing at the stair, your choice. */
  function renderTithe() {
    const opts = Run.titheOptions(run), T = C.TERROR.tithe;
    const card = (head, art, title, text, buttons) => `<article class="box card paper offer reading-card tithe-card">
        <div class="card-head rb-ash"><span>${esc(head)}</span></div><span class="art">${art}</span>
        <h3>${esc(title)}</h3><p>${esc(text)}</p><div class="tithe-picks">${buttons}</div></article>`;
    const btn = (key, label, tip) => `<button type="button" class="btn ghost" data-act="tithe" data-id="${esc(key)}"${tip ? ` data-tip="${esc(tip)}"` : ''}>${esc(label)}</button>`;
    const cards = opts.map(o => {
      if (o.kind === 'relic') return card('A relic', spr('i_find', '', ''), 'One of your relics', 'One copy of a relic you hold goes to the house.',
        o.choices.map(id => btn('relic:' + id, C.RELICS[id].name, 'relic:' + id)).join(''));
      if (o.kind === 'sanity') return card('Sanity', spr('i_sanity', '', ''), `${o.n} sanity`, `You hold ${run.sanity} of ${run.maxSanity}.`, btn('sanity:', `Pay ${o.n} sanity`));
      if (o.kind === 'silver') return card('Silver', spr('i_silver', '', ''), `${o.n} silver`, `You hold ${run.silver}.`, btn('silver:', `Pay ${o.n} silver`));
      return card('A soldier', spr('i_stair', '', ''), 'A soldier sits out', 'It stays with you, but cannot be fielded on this floor.',
        o.choices.map(uid => run.army.find(u => u.uid === uid)).filter(Boolean).map(u => btn('soldier:' + u.uid, Run.roleName(u), 'unit:' + u.uid)).join(''));
    }).join('');
    return `<section class="screen-head"><h1>The Tithe</h1><p>The house takes its tithe at the stair: one of these, your choice (Terror 2).</p></section>
      <div class="cards">${cards}</div>`;
  }
  function renderPactStair() {
    const p = run.pending;
    let left = run.sanity;
    const cards = p.pacts.map((id, i) => {
      const item = C.PACTS[id], broken = p.broken.includes(i), paid = !broken && left > item.upkeep;
      if (paid) left -= item.upkeep;
      const detail = broken ? 'Renounced. Your strongest piece will be Marked.' :
        paid ? `${item.upkeep} sanity due at this stair.` : 'The payment falls short. Your strongest piece will be Marked.';
      return `<article class="box card paper offer reading-card pact-card${broken ? ' sold' : ''}">
        <div class="card-head rb-ash"><span>Pact</span></div>${pactPortrait(id, broken)}
        <h3>${esc(item.name)}</h3><p>${esc(detail)}</p>
        <button type="button" class="btn ghost" data-act="break-pact" data-id="${i}" ${broken ? 'disabled' : ''}>Renounce</button>
      </article>`;
    }).join('');
    return `<section class="screen-head"><h1>Pacts at the stair</h1></section><div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn eld" data-act="settle-pacts">Descend</button></div>`;
  }
  function renderReading() {
    const p = run.pending;
    const cards = p.shelves.map((card, i) => {
      if (!card || p.sold[i]) return '';
      // A draft (docs/OCCULT_OVERHAUL.md, Milestone 2): one card, its choices in a dialog.
      if (card.draft) {
        const muts = card.kind === 'mutation';
        const icons = muts ? card.draft.map(id => spr(C.MUTATIONS[id].icon, '', '')).join('') : card.draft.map(r => unitSpr('player', r.type)).join('');
        const names = muts ? card.draft.map(id => C.MUTATIONS[id].name) : card.draft.map(r => nm('player', r.type));
        const price = Run.readingPrice(run, i);
        return `<article class="box card paper offer reading-card" data-reading-shelf="${i}">
          <div class="card-head rb-ash"><span>${muts ? 'mutation' : 'the Changed'}</span></div>
          <span class="art draft-art">${icons}</span>
          <h3>${esc(muts ? `${names.length === 1 ? 'A mutation' : `One of ${names.length} mutations`}` : `One of ${names.length} recruits`)}</h3>
          <p>${esc(names.join(', '))}. ${esc(muts ? 'You choose the soldier.' : C.CHANGED.text)}</p>
          <div class="reading-controls"><button type="button" class="btn eld" data-act="read-draft" data-id="${i}" ${Run.readingWhy(run, i) ? 'disabled' : ''}>Choose · from ${price} sanity</button></div>
        </article>`;
      }
      const item = Run.readingItem(card);
      const unit = card.uid && run.army.find(u => u.uid === card.uid);
      const art = unit || card.type ? badgeArt(unit ? unit.type : card.type, item.icon) : spr(item.icon, '', '');
      const motion = settings.anim === 'off' ? ' still' : settings.anim === 'quick' ? ' quick' : '';
      const portrait = card.kind === 'rite' ? `<span class="art rite-emblem"><span class="rite-print${motion}" style="--rite-print:var(--sk-rite-${item.print || card.id})" aria-hidden="true"></span></span>`
        : card.kind === 'pact' ? pactPortrait(card.id) : `<span class="art">${art}</span>`;
      const held = unit || card.type ? ` · ${nm('player', unit ? unit.type : card.type)}` : '';
      return `<article class="box card paper offer reading-card" data-reading-shelf="${i}">
        <div class="card-head rb-ash"><span>${esc(card.kind)}</span></div>
        ${portrait}
        <h3>${esc(item.name + held)}${card.form ? ` · ${esc(C.RITE_FORM_NAMES[card.form])}` : ''}</h3><p>${glossaryText(item.text, item.name)}</p>${card.form ? riteFormLines(card.id, card.form) : ''}${card.quirks ? quirkLines(card.quirks) : ''}${card.kind === 'pact' ? pactWhen(card.id) : ''}
        <div class="reading-controls"><button type="button" class="btn eld" data-act="read-buy" data-id="${i}" ${Run.readingWhy(run, i) ? 'disabled' : ''}>${Run.witnessChoices(run, i).length ? 'Buy or pledge' : Run.readingPriceLine(run, i)}</button></div>
      </article>`;
    }).join('');
    const room = p.room && C.READING_ROOMS[p.room];
    return `<section class="screen-head reading-head"><span class="reading-lectern ${settings.anim === 'off' ? 'still' : settings.anim === 'quick' ? 'quick' : ''}" aria-hidden="true"></span><h1>${esc(room ? room.name : 'The Reading Room')}</h1>${ui.outcome ? `<p class="good">${esc(ui.outcome)}</p>` : ''}</section>
      <div class="cards">${cards}</div>
      <div class="center"><button type="button" class="btn ghost" data-act="read-ask" ${Run.readingRerollWhy(run) ? 'disabled' : ''}>Reroll · ${C.READING.reroll} sanity</button><button type="button" class="btn ghost" data-act="leave">Leave</button></div>`;
  }
  // When a pact pays (docs/OCCULT_OVERHAUL.md section 7): from the next fight, after each master, from the next floor, or in
  // every Reading Room.
  const pactWhen = id => C.PACTS[id] && C.PACT_WHEN[C.PACTS[id].when] ? `<p class="small muted">${esc(C.PACT_WHEN[C.PACTS[id].when])}</p>` : '';
  /* The occult overhaul's rites (docs/OCCULT_OVERHAUL.md section 6): what a rite target names (a soldier, a pair, a
   * fallen soldier, a soldier of the roster, a rank, or nothing), and the lines a developed form adds. */
  function riteTargetTitle(t) {
    const where = p => p.alive ? Engine.squareName(game(), p.r, p.c) : 'fallen';
    const who = p => p ? `${p.owner === 'player' ? nm('player', p.type) + ' · ' : ''}${where(p)}` : '';
    if (t.unit != null) { const u = run.army.find(x => x.uid === t.unit); return u ? `${nm('player', u.type)} · from the roster` : 'A soldier of the roster'; }
    if (t.a && t.b && t.id === 'severedThread') return `${who(byId(t.a))} and ${who(byId(t.b))}`;
    if (t.piece && t.b) return `Give ${who(byId(t.piece))} · lift ${who(byId(t.b))}`;
    const p = byId(t.piece || t.b);
    if (p) return who(p);
    if (t.rank != null) return t.rank === 'mine' ? 'Trap' : 'Rank ' + t.rank;
    return 'Read it';
  }
  function riteFormText(id, form) {
    const f = C.RITE_FORMS[id] || {};
    return Object.keys(f).filter(k => +k <= form).map(k => f[k]).join(' ');
  }
  const riteFormLines = (id, form) => `<p class="muted">${esc(C.RITE_FORM_NAMES[form])}: ${esc(riteFormText(id, form))}</p>`;
  const offerPrice = price => `<span class="offer-price">${spr('i_silver', '', '$')}${price}<span class="sr"> silver</span></span>`;
  function renderShop() {
    const p = run.pending;
    const services = Object.entries(Run.SERVICES).filter(([k]) => Run.shopHasService(run, k))
      .filter(([k]) => k !== 'cleanse' || run.army.some(u => u.quirks.indexOf('marked') >= 0))
      .filter(([k]) => k !== 'promote' || run.army.some(u => Run.canPromote(u, run)))
      .filter(([k]) => k !== 'teach' || run.army.some(u => !Run.studyWhy(run, u)));
    const offers = (kind, list) => (list || []).map((o, i) => offerCard(o, `buy-${kind}`, i, Run.shelfPrice(run, kind, o), p.sold.includes(kind + i))).join('');
    const serviceCards = services.map(([key, service]) => {
      const price = Run.servicePrice(run, key);
      const desc = key === 'rest' ? `Recover ${Run.innRestore(run)} sanity and lift all Haunts. Each night costs half as much again.` : service.text;
      const short = price - run.silver;
      return `<article class="box card paper catalogue-card"><h3>${esc(service.name)}</h3><p class="offer-effect">${esc(desc)}</p>
        <div class="offer-actions">${short > 0 ? `<p class="full-line">Need ${short} more silver.</p>` : ''}
        <button type="button" class="btn offer-action" data-act="service" data-id="${key}" aria-label="${esc(`${service.name} for ${price} silver`)}" ${short > 0 ? 'disabled' : ''}>Select${offerPrice(price)}</button></div></article>`;
    }).join('');
    const shelf = (name, cards) => cards ? `<section><h2 class="section">${name}</h2><div class="cards">${cards}</div></section>` : '';
    return `<section class="screen-head"><h1>${p.antiquary ? 'The Antiquary' : 'The trader'}</h1>${ui.outcome ? `<p class="good" role="status">${esc(ui.outcome)}</p>` : ''}</section>
      ${dismissedNote()}<div class="shop-stock">
        ${shelf('Relics', offers('relic', p.relics))}
        ${shelf('Recruits', offers('unit', p.units))}
        ${shelf('Provisions', offers('provision', p.provisions))}
        ${shelf('Services', serviceCards)}
      </div>
      ${Run.effects(run).run.fence && run.relics.length ? `<details><summary>Sell relics</summary><div class="roster fence">${[...new Set(run.relics)].map(id => { const R = C.RELICS[id], why = Run.sellWhy(run, id); return R ? `<button type="button" class="unit-chip" data-act="sell" data-id="${id}" ${why ? `disabled title="${esc(why)}"` : ''}>${spr(R.icon, '', '◆')}<span><b>${esc(R.name)}</b><br><span class="muted">Sell for ${Run.sellPrice(id)} silver</span></span></button>` : ''; }).join('')}</div></details>` : ''}
      <div class="center">${dismissBtn()}<button type="button" class="btn ghost" data-act="leave">Leave</button></div>`;
  }
  function renderCamp() {
    const canStudy = run.army.some(u => !Run.studyWhy(run, u));
    const canTrain = run.army.some(u => Run.canPromote(u, run));
    const reWhy = run.pending && run.pending.retrained ? 'One piece retrains a night.' : run.sanity < C.SANITY.retrain ? `It takes ${C.SANITY.retrain} sanity.` : !run.army.some(u => !Run.retrainWhy(run, u)) ? 'No 2 or 1 can retrain.' : '';
    // The Night-Sexton's Bargain (a pact): the night kept for another choice, or left.
    const kept = !!(run.pending && run.pending.nights);
    return `<section class="screen-head"><h1>A fire in the dark</h1>${ui.outcome ? `<p class="good">${esc(ui.outcome)}</p>` : ''}${kept ? '<p>The Night-Sexton keeps the night: choose again, or leave.</p>' : ui.outcome ? '' : '<p>One night: choose how to spend it.</p>'}${kept ? '<div class="center"><button type="button" class="btn ghost" data-act="leave">Leave</button></div>' : ''}</section>
      <div class="cards">
        <article class="box card paper"><span class="art">${spr('n_camp', '', '☼')}</span><h3>Rest</h3><p>Recover ${Run.restAmount(run)} sanity.</p><button type="button" class="btn" data-act="camp-rest">Rest</button></article>
        <article class="box card paper"><span class="art">${spr('i_star', '', '★')}</span><h3>Train</h3><p>Promote one piece a rank. A 1 takes up the calling of either 2, a runner becomes a 3.</p><button type="button" class="btn" data-act="pick-unit" data-id="camp" ${canTrain ? '' : 'disabled'}>Choose who</button></article>
        <article class="box card paper"><span class="art">${spr('i_teach', '', '?')}</span><h3>Study</h3><p>Teach one piece one of two abilities, common or uncommon.</p><button type="button" class="btn" data-act="study-pick" data-id="camp" ${canStudy ? '' : 'disabled'}>Choose who</button></article>
        ${Run.canWhelp(run) ? `<article class="box card paper"><span class="art">${unitSpr('player', 'runner')}</span><h3>Litters</h3><p>Two of your dogs whelp: a new ${esc(P('runner'))} joins the pack.</p><button type="button" class="btn" data-act="camp-whelp">Let them</button></article>` : ''}
      </div>
      <h2 class="section">Before you sleep</h2>
      <div class="cards camp-extra">
        ${run.startId === 'asylum' ? nightCard('transference', 'Transference', `Recover ${C.TRANSFER} sanity. Give one patient a mutation and a place in every lineup.`) : ''}
        ${run.startId === 'order' ? nightCard('immersion', 'Immersion', `Spend ${C.IMMERSE} sanity. Give one piece a tide-mark.`) : ''}
        ${run.army.some(u => u.quirks.some(q => C.MUTATIONS[q])) ? `<article class="box card paper reading-card"><span class="art">${spr('i_gills', '', '')}</span><h3>Cut it out</h3><p>Remove one mutation for ${C.MUTATION.cut} sanity. The night stays yours.</p><button type="button" class="btn eld" data-act="cut-pick" ${run.sanity <= C.MUTATION.cut ? 'disabled' : ''}>Choose a mutation</button></article>` : ''}
        ${Run.effects(run).run.binding ? `<article class="box card paper"><span class="art">${spr('i_rite', '', '+')}</span><span class="kind">Free · once a night · the night stays yours</span><h3>The Binding</h3><p>Two pieces become one: the higher role, a rank up if equal, every ability of both and one more. The other is gone.</p>${Run.bindWhy(run, (run.army[0] || {}).uid) === 'One binding a night.' ? '<p class="full-line">One binding a night.</p>' : ''}<button type="button" class="btn" data-act="bind-pick" ${Run.bindWhy(run, (run.army[0] || {}).uid) === 'One binding a night.' || run.army.length < 2 ? 'disabled' : ''}>Choose two</button></article>` : ''}
        ${Run.effects(run).run.mentions ? (() => { const full = !!(run.pending && run.pending.mentioned), can = !full && run.army.some(u => !Run.mentionWhy(run, u.uid)); return `<article class="box card paper"><span class="art">${spr('i_star', '', '*')}</span><span class="kind">Free · once a night · the night stays yours</span><h3>Mentioned in dispatches</h3><p>A piece with ${Run.MENTION_KILLS} kills is mentioned, once a descent. Another piece learns one of its abilities.</p>${full ? '<p class="full-line">One mention a night.</p>' : ''}<button type="button" class="btn" data-act="mention-pick" ${can ? '' : 'disabled'}>Choose who</button></article>`; })() : ''}
        ${Run.effects(run).run.workshop ? `<article class="box card paper"><span class="art">${spr('i_gear', '', '*')}</span><span class="kind">${run.parts || 0} parts · the night stays yours</span><h3>The Workshop</h3><p>Fit a piece: ${Object.values(Run.fittingsFor(run)).map(F => `${esc(F.name.toLowerCase())} ${F.cost}`).join(', ')} parts.</p><button type="button" class="btn" data-act="fit-pick" ${run.army.some(u => Object.keys(Run.fittingsFor(run)).some(w => !Run.fitWhy(run, u.uid, w))) ? '' : 'disabled'}>Choose who</button></article>` : ''}
        ${Run.effects(run).run.trapworks ? `<article class="box card paper"><span class="art">${spr(C.RULE_ICON.layLine, '', '*')}</span><span class="kind">${run.trapParts || 0} salvage · the night stays yours</span><h3>The Trapworks</h3><p>Refit a trap: ${Object.values(Run.trapFittingsFor(run)).map(F => `${esc(F.name.toLowerCase())} ${F.cost}`).join(', ')} salvage.</p><button type="button" class="btn" data-act="trap-fit-pick" ${run.army.some(u => u.type === 'mine' && Object.keys(Run.trapFittingsFor(run)).some(w => !Run.trapFitWhy(run, u.uid, w))) ? '' : 'disabled'}>Choose which trap</button></article>` : ''}
        ${Run.effects(run).run.workshop ? `<article class="box card paper"><span class="art">${spr('i_gear', '', '*')}</span><span class="kind">Free · the night stays yours</span><h3>Scrap</h3><p>Break a piece up for ${Run.SCRAP_PARTS} parts. It is gone.</p><button type="button" class="btn ghost" data-act="scrap-pick">Choose who</button></article>` : ''}
        <article class="box card paper"><span class="art">${spr('i_retrain', '', '~')}</span><span class="kind">${C.SANITY.retrain} sanity · the night stays yours</span><h3>Retrain</h3><p>One 2 or 1 changes role within its rank: ${esc(pl('player', 'runner'))} and ${esc(pl('player', 'seer'))}, ${esc(pl('player', 'assassin'))} and ${esc(pl('player', 'martyr'))}. It keeps its abilities.</p>${reWhy ? `<p class="full-line">${esc(reWhy)}</p>` : ''}<button type="button" class="btn" data-act="retrain-pick" ${reWhy ? 'disabled' : ''}>Choose who</button></article>
        ${Run.effects(run).run.laughingSaint > (run.saintUsed || 0) ? (() => { const u = run.saintOffering && run.army.find(x => x.uid === run.saintOffering); return `<article class="box card paper"><span class="art">${spr('r_laughing_saint', '', '')}</span><span class="kind">Free · the night stays yours</span><h3>The Laughing Saint</h3><p>${u ? `Offered: your ${esc(C.label('player', u.type))}. If a loss would leave you no sanity, it takes this soldier instead and leaves you 5.` : 'Nothing offered. Offer a soldier: if a loss would leave you no sanity, it takes that soldier instead and leaves you 5.'}</p><button type="button" class="btn" data-act="saint-next">${u ? 'Offer another' : 'Offer a soldier'}</button>${u ? '<button type="button" class="btn ghost" data-act="saint-none">Take it back</button>' : ''}</article>`; })() : ''}
        ${Run.effects(run).run.relicEater ? (() => { const full = Run.eatWhy(run, null, null); return `<article class="box card paper"><span class="art">${spr('r_relic_eater', '', '')}</span><span class="kind">Free · the night stays yours</span><h3>The Tooth-Lidded Box</h3><p>Feed it a relic you hold: it is gone, and a soldier you choose learns three abilities.</p>${full ? `<p class="full-line">${esc(full)}</p>` : ''}<button type="button" class="btn" data-act="eat-pick" ${full || !Run.eatable(run).length ? 'disabled' : ''}>Choose a relic</button></article>`; })() : ''}
        <article class="box card paper"><span class="kind">Free · the night stays yours</span><h3>Dismiss</h3><p>Send a piece home; one that has fought earns ${C.DISMISS_SILVER} silver.</p>${ui.dismissed ? `<p class="good">${esc(ui.dismissed)}</p>` : ''}<button type="button" class="btn ghost" data-act="dismiss-pick">Dismiss one</button></article>
      </div>`;
  }
  function nightArt(scene, cls = '') {
    const motion = settings.anim === 'off' ? ' still' : settings.anim === 'quick' ? ' quick' : '';
    return `<span class="night-art ${cls}${motion}" style="--night-image:var(--sk-night-${scene})" aria-hidden="true"></span>`;
  }
  function nightCard(kind, name, text) {
    const eligible = run.army.some(u => Run.nightChoices(run, u.uid, kind).length);
    return `<article class="box card paper offer reading-card"><div class="card-head rb-ash"><span>${name}</span></div>${nightArt(kind === 'transference' ? 'ward' : 'tide')}<p>${esc(text)}</p>
      <button type="button" class="btn eld" data-act="night-change" data-id="${kind}" ${eligible ? '' : 'disabled'}>Choose who</button></article>`;
  }

  function renderEvent() {
    const e = Run.eventOf(run);
    const out = run.pending.outcome;
    const opts = Run.eventOptions(run);
    return `<section class="event"><div class="screen-head">${e.icon ? nightArt(['lockedWard', 'nightPorter'].includes(e.id) ? 'ward' : 'tide', 'event-emblem') + spr(e.icon, 'event-icon', '') : ''}<h1>${esc(e.title)}</h1></div>
      <div class="box paper"><p class="story">${esc(e.text)}</p>
      ${out != null ? `<p class="story eldt">${glossaryText(out)}</p><div class="center"><button type="button" class="btn" data-act="event-done">Continue</button></div>`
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
        <p>${esc(armyProgressLine(Run.armyProgress(run)))}</p>
        ${firedOver()}
        ${o.terrorLine ? `<p class="amb">${esc(o.terrorLine)}</p>` : ''}
        ${unlocks.length ? `<p class="amb">Unlocked: ${unlocks.map(esc).join(', ')}.</p>` : ''}
        ${(run.accessioned || []).length ? `<p class="amb">Accessioned: ${run.accessioned.map(k => esc(C.accessionName(C.ACCESSIONS[k] || { id: k }))).join(', ')}.</p>` : ''}
        <div class="center"><button type="button" class="btn" data-act="starts">Begin a new descent</button><button type="button" class="btn ghost" data-act="title">Title</button></div>
      </div>`;
  }

  /* ---------- Your notes on hidden horrors ----------
   * Right-click, a long press or K on a hidden horror opens a small pad beside it: tag a guess (a rank, a trap, the
   * book, or just "?") and strike pencil letters you have ruled out yourself. Notes are yours only (run.fight.notes,
   * saved with the fight); the game never reads them. */
  // A guess's label: the rank, with the kind's pencil letter where two kinds share it (the 2s, the 1s); T a trap, B the book.
  const sharedRank = t => INFO[t].mover && TYPES.filter(x => INFO[x].mover && INFO[x].rank === INFO[t].rank).length > 1;
  const noteLabel = t => t === '?' ? '?' : t === 'mine' ? 'T' : t === 'banner' ? 'B' : INFO[t] && INFO[t].mover ? INFO[t].rank + (sharedRank(t) ? C.MARKS.enemy[t] : '') : '?';
  // Typed on the pad: a rank (its first kind), T, B or ?.
  function noteKey(k) {
    const g = game(), present = TYPES.filter(t => g.armies.enemy[t]).sort(byRank);
    if (k === '?' || k === '/') return '?';
    if (k === 'T') return present.indexOf('mine') >= 0 ? 'mine' : null;
    if (k === 'B') return 'banner';
    return present.find(t => INFO[t].mover && String(INFO[t].rank) === k) || null;
  }
  function noteable(p) {
    const g = game();
    return !!(p && g && !ui.lastFight && p.owner === 'enemy' && p.alive && !p.revealed && g.phase !== 'over' && run.fight);
  }
  function openNote(p) {
    if (!noteable(p)) return false;
    ui.notePad = p.id; hideTip(); SND.play('ui-open');
    render();
    return true;
  }
  function noteOf(id) { const n = run.fight.notes = run.fight.notes || {}; return (n[id] = n[id] || { tag: null, x: [] }); }
  function renderNotepad() {
    let el = $('#notepad');
    const g = game(), p = ui.notePad && byId(ui.notePad);
    if (!p || !noteable(p) || modal || tab !== 'game') { ui.notePad = null; if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'notepad'; el.className = 'notepad box paper'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Your note'); document.body.append(el); }
    const n = (run.fight.notes || {})[p.id] || { tag: null, x: [] };
    const present = TYPES.filter(t => g.armies.enemy[t]).sort(byRank);
    const guess = t => `<button type="button" class="note-b ${n.tag === t ? 'on' : ''}" data-act="note-tag" data-id="${t}" title="${esc(t === '?' ? 'Unsure' : E(t))}">${esc(noteLabel(t))}</button>`;
    const pb = deduceMode() === 'off' ? null : playerBelief();
    const cands = pb && pb.pieces[p.id] ? pb.pieces[p.id].cands : [];
    const strike = cands.length > 1 ? `<div class="note-row"><span class="note-h">Strike</span>${present.filter(t => cands.includes(t)).map(t => `<button type="button" class="note-b x ${n.x.indexOf(t) >= 0 ? 'on' : ''}" data-act="note-x" data-id="${t}" title="${esc(E(t))}">${C.MARKS.enemy[t]}</button>`).join('')}</div>` : '';
    el.innerHTML = `<div class="note-row"><span class="note-h">Guess</span>${present.map(guess).join('')}${guess('?')}</div>${strike}
      <div class="note-row end">${n.tag || n.x.length ? '<button type="button" class="note-b wide" data-act="note-clear">Clear</button>' : ''}<button type="button" class="note-b wide" data-act="note-close">Done</button></div>`;
    // Beside the horror's square, inside the window.
    const cell = document.querySelector(`.cell[data-r="${p.r}"][data-c="${p.c}"]`);
    if (!cell) return;
    const r = cell.getBoundingClientRect(), vw = document.documentElement.clientWidth, vh = window.innerHeight, m = 8;
    const w = el.offsetWidth, h = el.offsetHeight;
    let x = r.right + m, y = r.top;
    if (x + w > vw - m) x = r.left - m - w;
    if (x < m) { x = Math.max(m, Math.min(vw - w - m, r.left + r.width / 2 - w / 2)); y = r.bottom + m + h <= vh ? r.bottom + m : r.top - m - h; }
    el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(Math.max(m, Math.min(vh - h - m, y))) + 'px';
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
  function expeditionDialog() {
    return modal?.kind === 'expedition-details' || modal?.kind === 'terror';
  }
  const fightInspector = () => ['rif', 'foe-rank'].includes(modal?.kind) || (modal?.kind === 'relic' && !!modal.returnFocus);
  function openFightInspector(kind, trigger, id) {
    const active = document.activeElement;
    modal = { kind, id, returnFocus: active?.matches('.board') ? active : trigger };
    hideTip();
    render(false);
  }
  function closeModal() {
    const inspect = fightInspector();
    const from = expeditionDialog() ? modal.kind : modal?.kind === 'rif' ? 'rulesin' : inspect ? modal.kind : null;
    const id = modal?.id;
    const previous = modal?.returnFocus;
    if (modal) SND.play('ui-close');
    modal = null;
    render();
    const focus = previous?.isConnected ? previous : from && $(`[data-act="${from}"]${['foe-rank', 'relic'].includes(from) ? `[data-id="${CSS.escape(id)}"]` : ''}`);
    if (focus?.getClientRects().length) focus.focus({ preventScroll: true });
    else if (inspect) focusBoard();
  }
  let modalMarkup = '';
  function renderModal() {
    let el = $('#modal');
    $('#screen').inert = expeditionDialog() || fightInspector();
    if (!modal) { if (el) el.remove(); modalMarkup = ''; return; }
    if (!el) { el = document.createElement('div'); el.id = 'modal'; el.className = 'modal'; document.body.append(el); }
    let body = '';
    if (modal.kind === 'expedition-details') {
      const id = modal.id, s = C.startOf(id, variantOpen(id) && variantPicked(id));
      const rules = [s.doctrine, s.signature, s.track].filter(Boolean);
      let trapIndex = 0;
      body = `<h2 id="expedition-dialog-name" tabindex="-1">${esc(s.name)}</h2>
        <dl class="expedition-brief">${rules.map(r => `<div><dt>${esc(r.name)}${r.key ? ` (${esc(r.key)})` : ''}</dt><dd>${esc(r.text)}</dd></div>`).join('')}</dl>
        <p class="expedition-supplies">${s.units.length} starting pieces · Fields up to ${s.cap || C.CAP} · ${s.silver} silver · ${s.sanity} sanity</p>
        <ul class="expedition-roster" aria-label="Starting roster">${s.units.slice().sort(byRank).map(t => {
          const spec = id === 'watch' && t === 'mine' ? C.QUIRKS[C.WATCH_TRAPS[trapIndex++ % C.WATCH_TRAPS.length]] : null;
          const role = spec?.name || s.names[t] || INFO[t].name || t;
          return `<li title="${esc(role)}" aria-label="${esc(role)}">${spec ? spr(spec.icon, '', 'T') : unitSpr('player', t, '', id)}</li>`;
        }).join('')}</ul>`;
    } else if (modal.kind === 'terror') {
      const id = modal.id, s = C.STARTS[id], open = Run.terrorOpen(meta, id), pick = Math.max(0, Math.min(open, modal.pick | 0));
      modal.pick = pick;
      const row = n => {
        const on = n <= pick, name = n ? C.TERRORS[n - 1].name : 'No Terror', line = n ? C.TERRORS[n - 1].line : 'The descent as first made.';
        return `<button type="button" class="terror-row ${on ? 'on' : 'dim'}" data-act="terror-pick" data-id="${n}" aria-pressed="${n === pick}"><span class="terror-name">${esc(name)}</span><span>${esc(line)}</span></button>`;
      };
      body = `<h2 id="expedition-dialog-name" tabindex="-1">${esc(s.name)}</h2><p>Choose how far the Terrors go. Each one keeps the rules before it.</p><div class="terror-sheet" role="listbox">${[...Array(open + 1).keys()].map(row).join('')}</div><div class="center"><button type="button" class="btn" data-act="terror-go">Set out</button></div>`;
    } else if (modal.kind === 'terror-list') {
      const held = Run.terrorsHeld(run);
      body = `<h2>Terror ${run.terror}</h2><ul>${held.map(t => `<li><b>${esc(t.name)}.</b> ${esc(t.line)}</li>`).join('')}</ul>`;
    } else if (modal.kind === 'night-change') {
      const units = run.army.filter(u => Run.nightChoices(run, u.uid, modal.change).length);
      const heading = modal.change === 'transference' ? 'Transference' : 'Immersion';
      body = `<h2>${heading}</h2><div class="roster">${paged(units.map(u => `<button type="button" class="unit-chip" data-act="night-who" data-id="${u.uid}">${unitSpr('player', u.type)}${esc(Run.roleName(u))}</button>`))}</div>`;
    } else if (modal.kind === 'night-choice') {
      const choices = Run.nightChoices(run, modal.uid, modal.change);
      body = `<h2>${modal.change === 'transference' ? 'Choose a mutation' : 'Choose a tide-mark'}</h2><div class="roster">${choices.map(id => {
        const q = C.QUIRKS[id];
        return `<button type="button" class="unit-chip" data-act="night-apply" data-id="${id}">${spr(q.icon || 'i_immersion', '', '')}<span><b>${esc(q.name)}</b><br>${esc(q.text)}</span></button>`;
      }).join('')}</div>`;
    } else if (modal.kind === 'read-mutation') {
      const card = run.pending.shelves[modal.shelf];
      body = `<h2>Choose a mutation</h2><div class="roster">${card.draft.map(id => {
        const m = C.MUTATIONS[id], why = Run.readingWhy(run, modal.shelf, { id });
        return `<button type="button" class="unit-chip" data-act="read-mut" data-id="${id}" ${why ? 'disabled' : ''}>${spr(m.icon, '', '')}<span><b>${esc(m.name)}</b> · ${Run.readingPrice(run, modal.shelf, { id })} sanity<br>${esc(why || m.text)}</span></button>`;
      }).join('')}</div>`;
    } else if (modal.kind === 'read-mutation-who') {
      const m = C.MUTATIONS[modal.id], units = Run.mutationRecipients(run, modal.id);
      body = `<h2>${spr(m.icon, '', '')} ${esc(m.name)}: which soldier?</h2><p>${esc(m.text)}</p><div class="roster">${paged(units.map(u => `<button type="button" class="unit-chip" data-act="read-mut-who" data-id="${u.uid}">${pieceSpr(u.admitted ? 'enemy' : 'player', u)}${esc(Run.roleName(u))}${unitNote(u) ? ' · ' + esc(unitNote(u)) : ''}</button>`))}</div>`;
    } else if (modal.kind === 'boon-notes' || modal.kind === 'boon-covenant') {
      const ch = Run.boonChoices(run, modal.boon), G = boonGiver(Run.boonsOf(run)[modal.boon] || { kind: 'notes' }), lent = modal.kind === 'boon-covenant';
      body = `<h2>${esc(G.name)}: choose a mutation</h2><p>${esc(G.text)}</p><div class="roster">${(ch ? ch.draft : []).map(id => {
        const m = C.MUTATIONS[id];
        return `<button type="button" class="unit-chip" data-act="boon-mut" data-id="${id}">${spr(m.icon, '', '')}<span><b>${esc(m.name)}</b> · ${lent ? 'this floor' : 'free'}<br>${esc(m.text)}</span></button>`;
      }).join('') || '<p class="muted">No soldier of yours can take these now.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'boon-recruit' || modal.kind === 'boon-relic') {
      const ch = Run.boonChoices(run, modal.boon), G = boonGiver(Run.boonsOf(run)[modal.boon] || { kind: 'rite' });
      const offers = !ch ? [] : ch.kind === 'recruit' ? ch.offers : ch.draft.map(id => ({ kind: 'relic', id }));
      body = `<h2>${esc(G.name)}: choose ${ch && ch.kind === 'relic' ? 'a relic' : 'a recruit'}</h2><div class="cards">${offers.map((o, k) => offerCard(o, 'boon-pick', k)).join('') || '<p class="muted">Nothing is left to take.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'boon-notes-who') {
      const m = C.MUTATIONS[modal.id], units = Run.mutationRecipients(run, modal.id);
      body = `<h2>${spr(m.icon, '', '')} ${esc(m.name)}: which soldier?</h2><p>${esc(m.text)}</p><div class="roster">${paged(units.map(u => `<button type="button" class="unit-chip" data-act="boon-who" data-id="${u.uid}">${pieceSpr(u.admitted ? 'enemy' : 'player', u)}${esc(Run.roleName(u))}${unitNote(u) ? ' · ' + esc(unitNote(u)) : ''}</button>`))}</div>`;
    } else if (modal.kind === 'boon-rite') {
      const ch = Run.boonChoices(run, modal.boon), L = boonGiver(Run.boonsOf(run)[modal.boon] || { kind: 'rite' });
      body = `<h2>${esc(L.name)}: choose a rite</h2><div class="roster">${(ch ? ch.draft : []).map(id => {
        const r = C.RITES[id], form = ch.form(id);
        return `<button type="button" class="unit-chip" data-act="boon-take" data-id="${id}">${spr(r.icon, '', '')}<span><b>${esc(r.name)}</b>${form ? ' · ' + esc(C.RITE_FORM_NAMES[form]) : ''} · free<br>${esc(form ? riteFormText(id, form) : r.text)}</span></button>`;
      }).join('') || '<p class="muted">No rite is left to take.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'boon-lesson') {
      // The Garrison Diary's lesson: one of two abilities for its soldier.
      const ch = Run.boonChoices(run, modal.boon), G = boonGiver(Run.boonsOf(run)[modal.boon] || { src: 'garrison_diary' }), u = ch && run.army.find(x => x.uid === ch.uid);
      body = `<h2>${esc(G.name)}: ${u ? esc(Run.roleName(u)) : 'a soldier'} may learn</h2><div class="roster">${(ch ? ch.draft : []).map(q => {
        const Q = C.QUIRKS[q];
        return `<button type="button" class="unit-chip" data-act="boon-take" data-id="${q}">${spr(Q.icon, '', '')}<span><b>${esc(Q.name)}</b><br>${esc(Q.text || '')}</span></button>`;
      }).join('') || '<p class="muted">It has nothing left to learn of these.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'boon-plan') {
      // The Annotated Floor-Plan: a fight of the first two rows becomes an elite, or an elite a fight.
      const ch = Run.boonChoices(run, modal.boon), G = boonGiver(Run.boonsOf(run)[modal.boon] || { src: 'annotated_floorplan' });
      body = `<h2>${esc(G.name)}: change a room</h2><p>${esc(G.text)}</p><div class="roster">${(ch ? ch.draft : []).map(id => {
        const n = Run.nodeById(run, id), to = n.kind === 'elite' ? 'fight' : 'elite';
        return `<button type="button" class="unit-chip" data-act="boon-take" data-id="${id}"><span><b>Row ${n.row + 1}: ${n.kind === 'elite' ? 'an elite fight' : 'a fight'}</b><br>Make it ${to === 'elite' ? 'an elite fight' : 'a fight'}.</span></button>`;
      }).join('') || '<p class="muted">No room of the first two rows is left to change.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'boon-inherit') {
      const ch = Run.boonChoices(run, modal.boon), u = ch && run.army.find(x => x.uid === ch.uid);
      body = `<h2>The Flesh Remembers</h2><p>${u ? `Your ${esc(Run.roleName(u))} may take a mutation one of your soldiers holds. That soldier keeps it.` : 'The recruit is gone.'}</p><div class="roster">${(ch && u ? ch.ids : []).map(id => {
        const m = C.MUTATIONS[id];
        return `<button type="button" class="unit-chip" data-act="boon-take" data-id="${id}">${spr(m.icon, '', '')}<span><b>${esc(m.name)}</b><br>${esc(m.text)}</span></button>`;
      }).join('') || '<p class="muted">No mutation of your soldiers fits it.</p>'}</div><div class="center"><button type="button" class="btn" data-act="boon-leave">Leave it</button></div>`;
    } else if (modal.kind === 'read-changed') {
      const card = run.pending.shelves[modal.shelf];
      body = `<h2>The Changed: choose a recruit</h2><div class="cards">${card.draft.map((r, k) => {
        const why = Run.readingWhy(run, modal.shelf, k);
        return `<article class="box card paper">${unitSpr('player', r.type)}<h3>${esc(nm('player', r.type))}</h3>${quirkLines(r.quirks)}
          <button type="button" class="btn eld" data-act="read-recruit" data-id="${k}" ${why ? 'disabled' : ''}>${esc(why || `Recruit · ${Run.readingPrice(run, modal.shelf, k)} sanity`)}</button></article>`;
      }).join('')}</div>`;
    } else if (modal.kind === 'witness-terms') {
      const page = C.WITNESS_PAGE, rite = run.pending.shelves[modal.shelf];
      const motion = settings.anim === 'off' ? ' still' : settings.anim === 'quick' ? ' quick' : '';
      body = `<span class="rite-print witness-print${motion}" aria-hidden="true"></span>
        <h2>${esc(page.name)}</h2><p>${esc(C.RITES[rite.id].name)}. ${esc(page.text)}</p>
        <div class="row"><button type="button" class="btn" data-act="read-pay">Buy · ${Run.readingPriceLine(run, modal.shelf)}</button>
        <button type="button" class="btn eld" data-act="witness-choose">Name a witness · ${page.stake} sanity</button></div>`;
    } else if (modal.kind === 'witness-piece') {
      const units = Run.witnessChoices(run, modal.shelf);
      body = `<h2>Name a witness</h2><div class="roster">${paged(units.map(u => `<button type="button" class="unit-chip" data-act="witness-name" data-id="${u.uid}">${pieceSpr(u.admitted ? 'enemy' : 'player', u)}${esc(Run.roleName(u))}${unitNote(u) ? ' · ' + esc(unitNote(u)) : ''}</button>`))}</div>`;
    } else if (modal.kind === 'pact') {
      const item = C.PACTS[modal.id], count = Run.pactCount(run, modal.id);
      body = `<h2>${spr(item.icon, '', '')} ${esc(item.name)}</h2><p>${esc(count > 1 ? item.stack.line(count) : item.text)}</p>${pactWhen(modal.id)}<p>${count * item.upkeep} sanity at each stair.</p>`;
    } else if (modal.kind === 'ordeal-trade') {
      body = `<h2>Which ordeal to trade?</h2><div class="roster">${Run.bargainChoices(run).map(slot => {
        const plan = Run.masterPlan(run, run.act);
        const ordeal = plan.ordeals[slot === 'second' ? 1 : 0];
        const label = ordeal && !ordeal.sealed ? C.ORDEALS[ordeal.id].name : slot === 'id' ? 'First ordeal' : 'Second ordeal';
        return `<button type="button" class="unit-chip" data-act="trade-ordeal" data-id="${slot}">${esc(label)}</button>`;
      }).join('')}</div>`;
    } else if (modal.kind === 'rites') {
      const ids = [...new Set(run.ritebook)].filter(id => Run.riteTargets(run, id).length);
      body = `<h2>Read a rite</h2><div class="roster">${ids.map(id => {
        const rite = C.RITES[id], copies = run.ritebook.filter(key => key === id).length, form = Run.riteForm(run, id);
        const forms = form ? ` · ${C.RITE_FORM_NAMES[form]}<br><span class="muted">${esc(riteFormText(id, form))}</span>` : '';
        return `<button type="button" class="unit-chip" data-act="rite-pick" data-id="${id}">${spr(rite.icon, '', '')}<span><b>${esc(rite.name)}</b>${copies > 1 ? ' ×' + copies : ''} · ${Run.riteCost(run, id)} sanity${forms}<br><span class="muted">${esc(rite.text)}</span></span></button>`;
      }).join('')}</div>`;
    } else if (modal.kind === 'cut') {
      body = `<h2>Cut it out</h2><div class="roster">${paged(run.army.flatMap(u => [...new Set(u.quirks)].filter(q => C.MUTATIONS[q]).map(q =>
        `<button type="button" class="unit-chip" data-act="cut" data-id="${u.uid}:${q}">${spr(C.MUTATIONS[q].icon, '', '')}<span><b>${esc(nm('player', u.type))}</b> · ${esc(C.MUTATIONS[q].name)}</span></button>`)))}</div>`;
    } else if (modal.kind === 'rite-target') {
      const rite = C.RITES[modal.id], targets = Run.riteTargets(run, modal.id);
      body = `<h2>${esc(rite.name)}</h2><div class="roster">${paged(targets.map((t, i) =>
        `<button type="button" class="unit-chip" data-act="rite-read" data-id="${i}">${esc(riteTargetTitle(t))}</button>`))}</div>`;
    } else if (modal.kind === 'relic') {
      const r = C.RELICS[modal.id];
      const held = run && Array.isArray(run.relics) ? C.relicCount(run.relics, modal.id) : 0, eff = held ? C.effCount(run.relics, modal.id) : 0;
      body = `<div class="insp-head"><span class="tile relic-tile">${spr(r.icon, '', '◆')}${countPlq(eff, held)}</span><div><h2 id="fight-inspector-heading" style="margin:0">${esc(r.name)}</h2><span class="muted">${C.relicKind(r)}</span></div></div>${relicLore(r)}${relicEffect(modal.id)}${relicHeld(modal.id)}${relicNotes(modal.id)}`;
    } else if (modal.kind === 'rif') {
      body = rulesBox();
    } else if (modal.kind === 'foe-rank') {
      body = enemyRankDetails(modal.id);
    } else if (modal.kind === 'menu') {
      const inRun = page === 'run' && run;
      body = `<h2>Settings</h2>
        <label class="field" for="opt-deduce"><span>Deduction help</span><select id="opt-deduce" data-set="deduce">
          <option value="off" ${settings.deduce === 'off' ? 'selected' : ''}>Off</option>
          <option value="marks" ${settings.deduce === 'marks' ? 'selected' : ''}>Pencil marks</option>
          <option value="odds" ${settings.deduce === 'odds' ? 'selected' : ''}>Pencil marks and odds</option></select></label>
        <label class="field" for="opt-anim"><span>Presentation speed</span><select id="opt-anim" data-set="anim">
          <option value="off" ${settings.anim === 'off' ? 'selected' : ''}>Instant: results at once</option>
          <option value="quick" ${settings.anim === 'quick' ? 'selected' : ''}>Fast</option>
          <option value="full" ${settings.anim === 'full' ? 'selected' : ''}>Normal</option>
          <option value="cinema" ${settings.anim === 'cinema' ? 'selected' : ''}>Cinematic</option></select></label>
        ${(() => { const hs = Object.keys(C.SKINS).filter(sk => C.SKINS[sk].party === 'horrors' && skinOpen(sk)); return hs.length ? `<label class="field" for="opt-horrorskin"><span>The horrors’ skin</span><select id="opt-horrorskin" data-set="horrorSkin">
          <option value="" ${horrorSkin() ? '' : 'selected'}>As they are</option>${hs.map(sk => `<option value="${sk}" ${horrorSkin() === sk ? 'selected' : ''}>${esc(C.SKINS[sk].name)}</option>`).join('')}</select></label>` : ''; })()}
        <label class="check" for="opt-frames"><input type="checkbox" id="opt-frames" data-set="frames" ${settings.frames ? 'checked' : ''}><span>Pieces on framed tiles</span></label>
        <label class="check" for="opt-lamp"><input type="checkbox" id="opt-lamp" data-set="lamp" ${settings.lamp ? 'checked' : ''}><span>Lantern light on the board</span></label>
        <label class="check" for="opt-enemyview"><input type="checkbox" id="opt-enemyview" data-set="enemyView" ${settings.enemyView ? 'checked' : ''}><span>Show what the horrors believe about your pieces</span></label>
        <label class="check" for="opt-sound"><input type="checkbox" id="opt-sound" data-set="sound" ${settings.sound ? 'checked' : ''}><span>Sound</span></label>
        <label class="check" for="opt-music"><input type="checkbox" id="opt-music" data-set="music" ${settings.music !== false ? 'checked' : ''}${settings.sound ? '' : ' disabled'}><span>Floor music</span></label>
        ${inRun ? `<div class="row" style="margin-top:12px">${run.mode === 'run' && run.screen !== 'over' ? (modal.confirm ? '<button type="button" class="btn eld" data-act="abandon-yes">Yes, abandon it</button>' : '<button type="button" class="btn ghost" data-act="abandon">Abandon the descent</button>') : ''}<button type="button" class="btn ghost" data-act="title">Title screen</button></div>
          ${run.mode === 'run' ? '<p class="dim">The descent is saved in this browser. Resume it from the title screen.</p>' : ''}` : ''}`;
    } else if (modal.kind === 'sanity') {
      const costs = TYPES.filter(t => C.revealCost(t, run.act) > 0).map(t => `${esc(E(t))} ${C.revealCost(t, run.act)}`);
      body = `<h2>Sanity and silver</h2>
        <p><b>Sanity ${run.sanity} of ${run.maxSanity}.</b> Seeing a horror for what it is costs sanity, more the deeper you go (once a fight for each horror: hidden and seen again, it costs nothing more). On this floor: ${costs.length ? costs.join(', ') : 'nothing yet'}. The Eye in the Wall costs ${C.SANITY.eye} each time it sees one of your pieces.${Run.startOf(run).run.raise ? ' The Order spends it to raise the fallen.' : ''}${run.relics.indexOf('last_dispatch') >= 0 ? ` The Missing Courier’s Dispatch costs ${C.SANITY.dispatch} for each horror it shows.` : ''}${run.relics.indexOf('turned_eye') >= 0 || Run.effCount(run, 'psalm') >= 2 ? ` A turned Eye costs ${C.SANITY.turnedEye} for each horror it sees.` : ''}</p>
        <p><b>Steel</b> (E, once a fight) costs ${Run.steelCost(run)} on this floor: this turn’s attack, if it would lose, draws back instead.${run.relics.indexOf('lantern') >= 0 ? ' While you carry the Bull’s-eye Lantern you do not need it: the Lantern draws back every losing attack for less.' : ''}</p>
        <p>Each piece of yours that falls costs its toll, more once a quarter of your field has fallen; a careful win gives some back (How to play, Sanity). After a master the limit rises by ${C.SANITY.maxSteady}, or ${C.SANITY.maxPerFloor} after a rout${C.SANITY.stairRestore ? `; from Floor ${ROMAN[C.SANITY.stairRestore - 1]} down, the stair restores as much` : ''}. Rest sites, the trader’s inn (${Run.servicePrice(run, 'rest')} silver tonight), a fallen master, some relics and some events restore it. Below ${Math.ceil(run.maxSanity * C.SANITY.shaken)} (a quarter of the limit) you are Shaken: one of your pieces starts each fight face up. At zero you are Broken: ${C.SANITY.brokenShown} start face up, each loss shows one more, and Steel and your pencil marks are gone until you recover. Sanity never ends a descent; a lost fight does.</p>
        <p><b>Silver ${run.silver}.</b> Won fights and ambushes pay it; the trader takes it.</p>`;
    } else if (modal.kind === 'register') {
      body = renderRegister();
    } else if (modal.kind === 'howto') {
      const marks = TYPES.map(t => `${C.MARKS.enemy[t]} ${E(t)}`).join(', ');
      const rankRows = TYPES.slice().sort(byRank).map(t => `<tr><td class="rk">${rankOf(t)}</td><td>${esc(P(t))}</td><td>${esc(E(t))}</td><td>${esc(C.rules('player', t, game() ? game().mods : undefined).slice(1).join(' '))}</td></tr>`).join('');
      const sec = modal.sec === 'tips' ? 'tips' : 'rules';
      const stab = (id, label, k) => sec === id ? `<span class="tab on" role="tab" aria-selected="true">${label}</span>` : `<button type="button" class="tab" role="tab" aria-selected="false" data-act="howto-sec" data-id="${id}" data-k="${k}">${label}</button>`;
      const head = `<div class="howto-head"><h2>How to play</h2><div class="tabs" role="tablist" aria-label="Section">${stab('rules', 'Rules', 'R')}${stab('tips', 'Tips', 'T')}</div></div>`;
      if (sec === 'tips') body = `${head}<div class="rules-page">${tipsPage()}</div>`;
      else body = `${head}<div class="rules-page">
        <p class="lead">A game of hidden ranks, like Stratego. Both sides set their pieces face down. You know what the horrors brought, never where each one stands.</p>
        <h3>Win a fight</h3>
        <p>Take the horrors’ ${E('banner')}, or destroy every horror that can move. If they take your ${P('banner')}, or you run out of pieces that can move, you lose. There is no turn limit. If both sides pass in succession, the side with the larger share of its opening strength still standing wins. Higher ranks weigh more. Equal shares are a draw. The same holds when neither side can reach the other for ${Engine.APART_ROUNDS} rounds running (a board cut in two). <b>A lost or drawn fight ends the descent.</b></p>
        <h3>Your turn: two actions</h3>
        <ul><li>Each turn you take <b>two actions, with two different pieces</b>, in either order: a <b>maneuver</b>, a move that does not attack, and a <b>tactical action</b>, a move, an attack, or a turn action (a prod, a survey and the like) by a piece that has not acted. After the first, <b>End turn</b> (F) gives up the second. The horrors play the same turn.</li>
          <li>A move is one square: up, down, left or right. Never diagonally.</li>
          <li>${C.plural('player', 'runner')} (and their ${C.plural('enemy', 'runner')}) run any distance in a straight line.</li>
          <li>Traps and books never move, unless a relic says so (the Pedlar’s Barrow, the Gull Row Wards: traps only).</li>
          <li><b>Attack</b> by moving onto a horror. Both pieces are turned face up. The higher rank wins and the loser is destroyed; equal ranks both fall.</li>
          <li><b>Supported attack.</b> Attack a piece that already has another of your movers beside it and you fight one rank higher. Never against a trap or their ${E('banner')}. A mover counts once both sides know it as one: shown, or hidden and moved where your traps cannot walk.</li>
          <li><b>Tactical swap</b> (C). Two of your movers side by side trade squares, in plain view. It is the turn’s maneuver.</li>
          <li><b>Exploitation.</b> Once a turn, when a piece of yours beats a horror that was already face up, another of your pieces may step one square without attacking. <b>Decline</b> (Z) passes it up.</li></ul>
        <h3>The ranks</h3>
        <table class="ladder howto-ranks"><thead><tr><th>Rank</th><th>Yours</th><th>Theirs</th><th>What it does</th></tr></thead><tbody>${rankRows}</tbody></table>
        <h3>The three exceptions</h3>
        <ul><li>A <b>1</b> that attacks the enemy <b>7</b> destroys it. If the 7 attacks first, the 1 loses as usual.</li>
          <li>A <b>trap</b> destroys any piece that attacks it, except a <b>3</b>, which clears it.</li>
          <li>The <b>${P('martyr')}</b> and the <b>${E('martyr')}</b> take whatever destroys them down too. A <b>${P('seer')}</b> (and a ${E('seer')}) can draw back from one attack a fight that would lose.</li></ul>
        <h3>Finding out what they are</h3>
        <ul><li>The only sure way is to attack. That is the whole game: spend weak pieces to find their strong ones, and hide your own strong ones until they matter.</li>
          <li><b>Probe</b> (O): once a fight, free, a mover of yours beside a hidden horror learns whether it ranks above, level with or below it, if it moves at all. A trap or their ${E('banner')} answers as a mover would, so a probe never tells them apart. The horrors learn the same of your piece.</li>
          <li>Their moves give them away a little. A horror that moves can’t be a trap or their book. One that runs more than one square is a ${E('runner')}. (Where a side’s traps walk, as yours do with the Pedlar’s Barrow or the Gull Row Wards, the other side’s marks keep “or a trap” on its pieces that have moved, and under the Gull Row Wards on its runs too.)</li>
          <li><b>Deduction help</b> (Settings, off at first): pencil marks on each hidden horror show what it could still be: ${marks}. With one of your pieces selected, point at a horror you can attack to see what would happen against each of them.</li>
          <li>Some relics teach you a <b>comparison</b> when a piece falls: whether a hidden horror is rank 4 or higher, or outranks the one that fell. It never names a piece and it is always true. It stays on the horror’s card with its reason, and a badge on the board says what it is (≥4: rank 4 or higher; ≤3: rank 3 or lower, or a piece that never moves; ≥5?: rank 5 or higher, or a piece that never moves, as a probe answers).</li>
          <li>Some relics <b>count</b> or <b>show</b>: The Pilot’s Sounding Lead counts the traps among the hidden horrors of each of their rows (“1 of these 6 is a trap”); the Runner’s Field Notes compares a horror you picked with rank 4 as the fight starts. A few <b>show a horror outright</b>, each at its own price and with no count: The Missing Courier’s Dispatch (a runner that falls lets you reveal a horror near it, for ${C.SANITY.dispatch} sanity) and the Masonry Lens (the Eyes in the Wall watch the horrors, each seeing once, for ${C.SANITY.turnedEye} sanity a sight). None can show their ${E('banner')}: that is found by attacking, or by the tide.</li>
          <li><b>Trades</b> (Sleight; the Informer’s Letters, the Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s Cups on I): pieces that may have traded places go face down, and what each side knew of them is kept only where it is still true of all of them, with a note that at least one of them is the rank it had seen. A <b>Feint</b> (V) puts them face down untraded; nobody else can tell. A trap trades only by the Coal-Hole Cover, and a book only by the False-Bottomed Valise, once a fight, while it is hidden. Under the Wreckers’ False Light any face shown at the start may be a trap: the marks say so.</li></ul>
        <h3>Long fights and the field</h3>
        <ul><li><b>Pressure.</b> Rounds in which nothing falls, nothing is shown and neither side gains ground close in on your ${P('banner')} and their ${E('banner')}: a warning after 4 such rounds, then each side learns a group of four pieces that holds the other’s (after 6), a group of two (after 9), and both are shown (after 12). Each time a group is given, every disguise on both sides falls first. The count stands beside the turn.</li>
          <li><b>Forward ranks.</b> The horrors may set up to three movers one row ahead of their own, never where your first move could reach them.</li>
          <li><b>Battlefield conditions.</b> An ordinary or elite fight may have one. <span class="howto-mark manu" aria-hidden="true"></span> <b>The Forbidden Manuscript</b>: a marked square in the middle; the first piece to end a move on it is shown, and its side may move another piece at once. <span class="howto-mark" aria-hidden="true"></span> <b>The Shifting Shelves</b>: two marked passages open and close every four rounds, marked in red <span class="howto-mark warn" aria-hidden="true"></span> the round before; a passage with a piece on it waits. A master brings its ordeal instead.</li></ul>
        <h3>Objectives</h3>
        <p>Some ordinary and elite fights carry a second way to win, besides taking the book: one objective, named on the fight’s plaque before it starts and in Fight rules (T). It holds for both sides alike.</p>
        <ul>${OBJECTIVE_IDS.map(id => { const t = C.RULE_TIPS[id] || '', at = t.indexOf(': '); return `<li>${spr(C.RULE_ICON[id] || 'i_star', '', '')} <b>${esc(C.RULE_NAMES[id] || id)}</b>: ${esc(at > 0 ? t.slice(at + 2).replace(/^an objective\.\s*/i, '') : t)}${id === 'breach' ? ' Both back rows carry a mark at their edge.' : ' The count of both sides stands beside the turn.'}</li>`; }).join('')}</ul>
        <h3>The ground</h3>
        <ul><li>Shelving, water, brick and flesh stand where nothing can enter, and the Eyes in the Wall among them. With ${spr('r_kit', '', '')} <b>Engineer’s Kit</b> (J) a 3 of yours may raise a <b>barricade</b> ${spr('x_barricade', '', '')} on an empty square beside it, or clear one such square, once a fight: never an Eye, never in either side’s two rows, never so that the board is cut in two or a side is left with no move. A barricade is ground like any other: nothing stands on it, a tunnel passes under.</li></ul>
        <h3>Nerve</h3>
        <ul><li>${spr(C.RULE_ICON.steel, '', '')} <b>Steel</b> (E): once a fight, before you attack, pay sanity (${C.SANITY.steel[0]} on Floors I and II, ${C.SANITY.steel[2]} on III and IV, ${C.SANITY.steel[4]} on V and VI). If this turn’s attack would lose, your piece draws back instead, and both are still revealed; a trade still trades. It is spent on that attack whatever happens, or when the turn ends. At zero sanity you cannot steel yourself. While you carry the Bull’s-eye Lantern you are not offered Steel: the Lantern already draws back every losing attack, for less.</li>
          <li><b>Sanity does not come back with a new floor.</b> Rest sites, the inn, a fallen master, a careful win and a few relics and events give it back (see Sanity).</li></ul>
        <h3>Sanity</h3>
        <ul>
          <li><b>The Reading Room.</b> Spend sanity on rites, mutations and Changed recruits. A mutation shelf offers two mutations: choose one, then the soldier who takes it. A Changed shelf offers two recruits. Some rooms lean one way, named on the map. Read a rite with V at its printed price. Lucid offers three choices instead of two and makes the first reading cost one less. Shaken or Broken, a bargain that pays comes first, and something to grow by stays on the shelves. The Unburnt Margin adds a reading per copy.</li>
          <li><b>The Witness Page.</b> Stake ${C.WITNESS_PAGE.stake} sanity on a Reading Room rite. To recover it, your witness must attack at least once in the next fight and still be standing when you win it.</li>
          <li><b>Lore, bargains and pacts.</b> Lore cuts your sanity limit. A bargain changes this floor’s master fight. Four of them are paid to you: Let it sleep light (the master’s recurring twists or ordeal trigger after fewer losses), Name two faces (it learns two of your pieces a copy), Take the harsh form (its ordeal’s harsh form), and Pay the dread (a sighting that already costs sanity costs 1 more a copy, in that fight). Pacts collect when you sign and at every stair. Break a pact or miss a payment and your strongest piece is Marked.</li>
          <li><b>Haunted.</b> A rout you survive or an event may leave a Haunt. Each one costs one sanity on room entry. Rest or the inn lifts them all. Defeat a master to lift one.</li>
          <li><b>The Asylum.</b> Lucid Composure denies the horrors’ draw-backs. Admission keeps a living horror turned by Committal, but below half sanity it fights for the host. Transference restores sanity by passing a mutation to a patient.</li>
          <li><b>The Order.</b> Keep rites in the Tide-Book and read two different ones per fight at their printed price. Evensong pays one sanity per raised piece still standing after a win. At rest sites, Immersion grants a tide-mark for sanity.</li>
        </ul>
        <p>Silver piles up; sanity must be kept. It is spent on Steel, the Order’s raisings and other prices, and it drains in every fight of a descent.</p>
        <ul><li><b>The toll.</b> Each piece of yours that falls costs sanity: ${C.SANITY.toll.runner} for a 1 or 2, ${C.SANITY.toll.sapper} for a 3, 4 or 5, ${C.SANITY.toll.warlord} for a 6 or 7; traps nothing. Animals and machines cost half (rounded down). The Asylum’s patients cost nothing and its staff double; the Order pays when the fight ends, for each piece still down, and each fallen Offering pays the dearest other.</li>
          <li><b>The rout.</b> Once ${C.SANITY.routMin.quarter} of the pieces you fielded have fallen (or a quarter, if that is more), each further fall costs ${C.SANITY.rout.quarter} more; once ${C.SANITY.routMin.half} (or half), ${C.SANITY.rout.half} more. A soldier counts once, however often it falls and rises. Your army column counts your falls, with a brass tick for each line passed. A fight with more than half the field fallen is routed, and so is a small army that loses three quarters of its field (a Haunt, if you win; the floor’s limit rises less).</li>
          <li><b>The roll call.</b> Every won fight gives back ${C.SANITY.victory} sanity (never more for Laudanum or the Roll of Names). Besides, a won fight with none of yours fallen gives back ${C.SANITY.rollCall.clean}; with ${C.SANITY.rollFew} or fewer (or a quarter, if that is more), ${C.SANITY.rollCall.few}. After a master, your limit rises by ${C.SANITY.maxSteady} if no fight on that floor lost more than half its field, else by ${C.SANITY.maxPerFloor}${C.SANITY.stairRestore ? `; from Floor ${ROMAN[C.SANITY.stairRestore - 1]} down, the stair restores as much` : ''}.</li>
          <li><b>The house.</b> As each of your turns ends, each open Eye in the Wall with a piece of yours beside it costs ${C.SANITY.stare} (one an Eye, not one a piece), and so does a Cyclops once it is shown. The Hand Mirror shuts both; an Eye you turned never stares. Each of their ${C.plural('enemy', 'seer')} standing adds ${C.SANITY.listener} to every fall, ${C.SANITY.listenerCap} at most however many stand. A master’s waking costs ${C.SANITY.wake[0]} (Floors I and II), ${C.SANITY.wake[2]} (III and IV) or ${C.SANITY.wake[4]} (V and VI); destroyed before it wakes, it gives back ${C.SANITY.bossSleep}, not ${C.SANITY.bossWin}.</li>
          <li><b>Your mind.</b> <b>Lucid</b> at three quarters of the limit or more (and at least ${C.SANITY.lucidMin}): the tube glows bone-white. <b>Shaken</b> under a quarter: one of your pieces (never the ${P('banner')}) starts every fight face up. <b>Broken</b> at zero: ${C.SANITY.brokenShown} start face up, every further loss in a fight shows one more (one a turn at most), and Steel and your pencil marks are gone. Any sanity regained lifts it. Sanity never ends a descent.</li>
          <li><b>The inn</b> (at the trader) restores ${C.INN.restore} and costs half as much again for every night already bought this descent: ${[0, 1, 2, 3, 4].map(n => C.innPrice(n)).join(', ')} silver.</li></ul>
        <h3>Relics that bend a fight</h3>
        <ul>${Object.values(C.RELICS).filter(r => r.howto).map(r => `<li>${spr(r.icon, '', '◆')} ${esc(r.howto)}</li>`).join('')}
          <li>Before a fight, <b>Rules in force</b> lists both sides’ rules: your doctrine, track and relics, and the horrors’ ordeal, doctrine, wake and floor. In the fight its button (T) opens it again.</li>
          <li><b>Relics and abilities stack.</b> You may hold any relic, or teach any piece any ability, more than once; each copy adds to the first. The same one is offered a little less often for every copy you hold (a fifth less a copy), and one that another copy would not change is not offered again. Each lost fight a ${spr('r_bottle', '', '')} Witch Bottle saves breaks one bottle (under the Twin Glass a bottle cracks first, and breaks when it has saved as many fights as the Glass counts it), and each bottle the trader sells after the first costs half as much again. A relic or ability held more than once shows its count on its icon or its name (x2), and its card says what that count does.</li>
          <li>${spr('r_twinglass', '', '')} ${spr('r_press', '', '')} <b>Two rare relics double.</b> The Twin Glass counts every other relic you carry twice, the Copying Press among them; the Copying Press counts every ability on your pieces twice, but never the Marked curse. A second of either doubles again (four times, then eight), and one Glass with one Press counts your abilities four times. Neither doubles your expedition’s doctrine or a price paid for each use. A count a doubler raised shows in violet, and the card says how many you hold.</li>
          <li><b>How copies add.</b> A once-a-fight relic or ability is used once more a fight for each copy. A reach grows a square a copy (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders, the Prodding Rod, Soft Shoes, the Netmender’s Pincers, the Thimblerigger’s Cups, the Pedlar’s Barrow). Ties go to the strongest single claim: Steady held twice beats a piece that wins ties once, and two different claims do not add. Ironclad held twice needs a piece two ranks higher to destroy it; Giant-killer and the Quarrymen’s Dynamite held more reach lower ranks; Grudge held more takes down an Ironclad killer. Barbed held twice stands when a piece clears it, and the clearer falls. St. Wren’s Candle Stubs, the Catalogue, the Planchette, the Hand Mirror, Shade and the Marked curse climb a ladder, one rung a copy, as each card says.</li>
          <li><b>Stand down (X).</b> Some copies give extra moves: The Fallen Officer’s Sword held twice lets its avenger move three times, and Fleet held twice may run again after a run. The Storming Ladder and the Signaller’s Flags, held twice, may be stood down the same way. Each such move past the one a single copy gives is yours to refuse: stand down, the piece holds, and the turn goes on to any action it has left, or passes.</li>
          <li><b>Stay (Z).</b> The Storming Ladder’s step is a choice: step one square onto an empty square, or stay. The piece that steps stays face up.</li>
          <li><b>Pass (B).</b> The Gatling Crank holds a piece between two of the other side’s. When a side can only attack the pieces that pin it, it may pass. Two passes in a row end the fight.</li></ul>
        <h3>Bluffing</h3>
        <p>The horrors only know what you have shown them, and they reason as you do. A <b>disguise</b> shows them a false rank until that piece fights, moves in a way the false rank can’t, or they see the real one.</p>
        <h3>Hidden information</h3>
        <p>The horrors do not know your hidden ranks. Both sides learn from moves, clashes and the effects of their rules.</p>
        <h3>Who takes the field</h3>
        <ul><li>Each expedition fields its own number of pieces of any kind, plus your ${P('banner')}, on every floor: ${Object.entries(C.STARTS).filter(([k]) => k !== 'library').map(([k, x]) => `${esc(x.name.replace(/^The /, 'the '))} ${x.cap || C.CAP}`).join(', ')}. The board has room for ${Run.boardRoom(1)}; The Kennel and extra places from the Lowell Mill Bell or the Long Table can commit reinforcements. Each time one of yours falls the next enters, shown, on your rows. Your roster has no limit; the rest wait on the bench.</li>
          <li>Every fight opens at <b>Arrange</b>. Select a piece in your army or bench to change who takes the field directly beside the board. When full, select a reserve and then a fielded piece to swap them. Save or switch an alternate lineup beside your army, without leaving Arrange. The horrors bring a host of their own. The Floor VI masters copy your lineup; the Turncoats ordeal can draw pieces from your bench.</li>
          <li>Lineup changes apply immediately, and you can swap positions on the board until you press <b>Start fight</b> (F). The horrors set up without seeing your pieces. The lineup you take into battle stays for the next fight, and new pieces automatically take eligible open field slots before waiting on the bench.</li>
          <li><b>No caps.</b> Nothing limits how many pieces you own or how many abilities a piece holds, and a relic that would break a fight if used freely has a price for each use rather than a count (the Lantern, the Plaster Mask, the Draft Wheel: see Relics above). The once-a-fight actions keep their count: Forward!, Sleight and Raise (the Hobnailed Boots and rites add to them), each expedition’s signature (the Grand Army’s Steel, the others’ G action), the Dig’s Pick and shovel (twice), the Pilot’s Sounding Lead’s survey, Engineer’s Kit’s barricade, Salt Circle’s first attack, and the trades the Informer’s Letters, the Coal-Hole Cover and the False-Bottomed Valise (the Trade button shows what is left); each further copy of one of those relics adds a use. The Thimblerigger’s Cups has no count: every reveal without a fight readies it. The Missing Courier’s Dispatch and the Masonry Lens have none either: each sight has its sanity price, and the Runner’s Field Notes picks one horror for each runner you field. You may <b>dismiss</b> a piece if you wish: at a rest site, at the trader, or on a screen that offers pieces (D). A piece that has fought goes with ${C.DISMISS_SILVER} silver; a piece a card on the screen names stays. Ironclad is offered to ranks 3 to 6 only, but a 6 that has it keeps it when it becomes a 7.</li></ul>
        <h3>The descent</h3>
        <ul><li>Six floors, each ending at its master. A master brings an <b>ordeal</b> (below), and its horrors fight by a rule of their own (its doctrine, marked ✦ in their army column). Between fights: trader, rest sites, recruits, events, elite fights for a relic.</li>
          <li><b>Most masters wake.</b> Its box says what wakes it (<b>Wakes</b> on a turn, or after so many falls), with a counter beside the turn. When it wakes the fight stops on its banner, something happens at once (its pieces swap, a fallen horror comes back, your pieces are seen), and it gains twists for the rest of the fight. A turn trigger comes whatever you do (the Watchman, the Sleeper); the Mourner wakes on your own losses, which the horrors can force; the rest wake on their own falls, so you choose when: get into place first, or force it early.</li>
          <li><b>Build your army</b> on the way down: rewards, recruits and the trader bring new pieces, and any of them may come with an <b>ability</b>, a rule of its own printed on the piece (common, uncommon or rare). Only your pieces have abilities.</li>
          <li><b>After a won fight</b> choose one of three recruits, train a piece you already have, or pass. Victories pay silver. An ordinary win deals no relic; an <b>elite</b> adds a second screen of three relics, and a <b>master</b> three by a richer table: take one, or half the silver a declined reward pays. Elite and master drafts include stronger candidates, and recruit abilities become rarer as you descend. When training is offered, a Teach, promotion or Retrain card names a piece of your last lineup three times as often as one on the bench. The last master ends the descent.</li>
          <li><b>Promotions</b> you choose may take up a calling: a 1 rises to either 2, a runner becomes a 3, the rest go up a rank. <b>Retrain</b> (at a rest site, ${C.SANITY.retrain} sanity, the night still yours) moves a 2 or a 1 sideways and keeps its abilities. A calling or a retraining keeps an animal or a machine its kind; the next rank up is whatever stands there. Either way the piece keeps every ability: an ability is never a reason it cannot be promoted, and one its new role cannot use becomes another of the same rarity (the screen says so). <b>Teach</b> gives one of two common or uncommon abilities: on a Drill card, at the stair, at a rest site (Study) or from the trader’s tutor (${C.TEACH_PRICE} silver).</li>
          <li><b>Relic cards</b> come common, uncommon, rare or legendary, rarer on deeper floors, by two tables: the ordinary (an elite’s choice, the Antiquary’s shelf) and the master’s (a master’s choice, a curio). A rarity a floor’s table holds at none is never dealt there: no rare on Floor I, no legendary before Floor III (a relic that names its rarity deals it as named). After ${C.PITY_RARE} relic cards on elite and master screens with no rare among them, the next is rare; a rare or a legendary you have been offered comes back only after every other of its rarity has been; at most one legendary comes to a screen, and while you hold one the others come half as often. If no legendary has been offered by Floor III’s master, its first card is one. One card on each screen leans toward what you already hold (your doctrine’s own kind left out).</li>
          <li><b>The trader is the Antiquary</b>: a shelf of five relics (six from Floor IV), all different, each at its own price, beside three or four choices from hires, provisions and services. A specialist always brings an ability. The Witch Bottle can appear from Floor III, and each one bought raises the price of the next by half.</li>
          <li><b>The Dig’s finds</b> turn up two relics after a won fight: keep one, or leave both, before the fight’s spoils.</li>
          <li><b>A curio.</b> From Floor II, an unknown room sometimes leaves something behind as you go: two relics by the master’s table. Take one, or pass.</li>
          <li>Pieces that fall in a fight are back for the next one. Only losing a fight costs you anything, and it costs you the descent.</li>
          <li><b>Sanity</b> drains when you see horrors (more the deeper you go) and pays for the Grand Army’s Steel. A new floor does not refill it. Under a quarter of it one of your pieces starts each fight face up; at zero your pencil marks stop making sense and Steel is gone until you rest.</li>
          <li>Come back up from the Vault and that expedition may set out at Terror 1.</li></ul>
        <h3>Going deeper</h3>
        <ul><li>Each floor down the horrors bring a larger, stronger host: each room's host is set for its floor, not for the army you bring.</li>
          <li>Win a descent with an expedition to open its next Terror. Each Terror adds one rule against you and keeps the ones before it. There are five:
            <ul>${C.TERRORS.map(t => `<li><b>${t.n}. ${esc(t.name)}.</b> ${esc(t.line)}</li>`).join('')}</ul></li>
          <li>Each expedition keeps its own Terrors. A wax seal marks each one you have won.</li></ul>
        <h3>Ordeals</h3>
        <ul><li>Every master brings an <b>ordeal</b>: one rule that bends its whole fight, as a boss bends a round. Each master has a deck of two or three, and one is dealt when the descent sets out; no ordeal comes twice in one descent. Most punish one shape of army (a stack of 7s, a trap wall, one piece that carries the fight, a heavy bench), and each has an answer.</li>
          <li>You see it coming: its plaque and line head the master’s box on the floor’s map from the floor’s first room (point at the plaque for how it works), and it stands at the top of the lineup, where you choose who takes the field against it, above the board with its live state, and whole in Fight rules (T).</li>
          <li>It binds the horrors as it binds you. They read it only from what they can see, and whatever it lets them learn is shown to you as well, on the piece’s card. A rank it bends shows as a chalk numeral beside the rank plaque.</li>
          ${ordealHowto()}</ul>
        <h3>Controls</h3>
        <ul><li><b>Mouse or touch.</b> Click a piece, then a square, or drag the piece there (in setup, click one piece and then another, or drag one onto another, to swap them). The piece you choose stays chosen after it moves and through the horrors’ turn. With nothing chosen, an empty square only one of your pieces can reach moves it in one click: pointing at it shows that piece bracketed and a faint print of it on the square. With a piece chosen, an empty square it cannot reach in one move sets a <b>route</b>: <b>Follow route</b> (R) takes one step along it each time you press it, and it stops when anything changes round the piece. The small buttons under a chosen piece are what it can do now. Every action has a button. Arrange opens with this board’s remembered setup; <b>Last setup</b> (Y) and <b>Quick start</b> (Q) bring back this expedition’s last setup on this board, from this descent or an earlier one; <b>Setups</b> (B) keeps arrangements under names of your own, for each expedition and board shape, to choose, rename or delete. Press <b>Start fight</b> (F) when ready. Right-click the board, or click outside a box, to cancel.</li>
          <li><b>The horrors’ turn.</b> Their moves and clashes play in a moment, longer when something new or rare happens. A click or a key while they play finishes it at once; nothing is missed, and the line above the board tells all of it. Meanwhile you can point at any piece, and choose one of yours and an empty square: that move, marked with a ring, is made as the board comes back if it still can be. A square a rule acted on lights for a moment. The Presentation speed setting makes it all quicker or slower, or shows results at once (Instant).</li>
          <li><b>Effects.</b> In a clash each bonus to a rank is named as it counts. The abilities and relics that act are named over their soldiers or lit on the bar above, your chain of them this turn is counted in the board's corner, and a rare feat has its title. All of it, and the sparks, scraps and short words, follow the Presentation speed setting (none at Instant), and their sounds the Sound setting.</li>
          <li><b>Your notes.</b> Right-click a hidden horror (long press on touch, K on the keyboard) to tag your guess or strike letters you have ruled out; type a rank on the pad to tag it at once. The horrors’ last move stays drawn in violet until you move.</li>
          <li><b>Keyboard.</b> Arrows or WASD move a cursor; Enter or Space acts; N picks your next piece; K notes the horror under the cursor; F ends the turn, Z declines, O probes, C swaps, R follows a route; Esc cancels. Every button shows its key.</li>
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
          <p>It learns the one you choose, for good:</p><div class="roster">${qs.map(q => `<button type="button" class="unit-chip" data-act="study" data-id="${q}" data-ability="${esc(C.QUIRKS[q].text)}" data-ability-name="${esc(C.QUIRKS[q].name)}">${spr('i_teach', '', '?')}<span><span class="quirk tier${C.QUIRKS[q].tier || 1}">${esc(C.QUIRKS[q].name)}</span> <span class="muted">${esc(C.TIER_NAME[C.QUIRKS[q].tier || 1])}</span></span></button>`).join('')}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="study-back">Someone else</button></div>`;
      } else {
        const list = run.army.slice().sort(byUnit);
        body = `<h2>Who studies?</h2>${cost}<p class="muted">Each is offered two abilities, common or uncommon. A piece may hold any number.</p>
          <div class="roster">${paged(list.map(v => { const why = Run.studyWhy(run, v); return `<button type="button" class="unit-chip" data-act="study-who" data-id="${v.uid}" data-tip="unit:${v.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', v.type)}<span><b>${esc(pl('player', v.type))}</b><br><span class="muted">${esc(why || unitNote(v) || 'No abilities yet')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'scrap') {
      const list = run.army.slice().sort(byUnit);
      body = `<h2>Scrap whom?</h2><p class="muted">${Run.SCRAP_PARTS} parts each. It cannot be undone.</p>
        <div class="roster">${paged(list.map(u => { const why = Run.scrapWhy(run, u.uid); return `<button type="button" class="unit-chip" data-act="scrap" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? `disabled title="${esc(why)}"` : ''}>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(why || unitNote(u) || 'No abilities')}</span></span></button>`; }))}</div>`;
    } else if (modal.kind === 'mention') {
      // Mentioned in dispatches: the veteran, the ability it teaches, then the piece that learns it.
      const v = modal.vet && run.army.find(u => u.uid === modal.vet);
      if (v && modal.q) {
        const list = run.army.filter(u => u !== v).sort(byUnit);
        body = `<h2>Who learns ${esc(C.QUIRKS[modal.q].name)}?</h2><p class="muted">From your ${esc(pl('player', v.type))}, mentioned in dispatches.</p>
          <div class="roster">${paged(list.map(u => { const why = Run.mentionWhy(run, v.uid, modal.q, u.uid); return `<button type="button" class="unit-chip" data-act="mention" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? `disabled title="${esc(why)}"` : ''}>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(why || unitNote(u) || 'No abilities')}</span></span></button>`; }))}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="mention-vet" data-id="${v.uid}">Another ability</button></div>`;
      } else if (v) {
        body = `<h2>What does your ${esc(pl('player', v.type))} teach?</h2><p class="muted">A copy: it keeps the ability.</p>
          <div class="cards">${Run.mentionAbilities(run, v).map(q => `<button type="button" class="btn opt" data-act="mention-q" data-id="${esc(q)}"><b>${esc(C.QUIRKS[q].name)}</b><br><span class="muted">${esc(C.QUIRKS[q].text || '')}</span></button>`).join('')}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="mention-pick">Another veteran</button></div>`;
      } else {
        const list = run.army.filter(u => (u.kills || 0) >= Run.MENTION_KILLS || u.mentioned).sort(byUnit);
        body = `<h2>Who is mentioned in dispatches?</h2><p class="muted">A piece with ${Run.MENTION_KILLS} kills, once a descent.</p>
          <div class="roster">${paged(list.map(u => { const why = Run.mentionWhy(run, u.uid); return `<button type="button" class="unit-chip" data-act="mention-vet" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? `disabled title="${esc(why)}"` : ''}>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b> · ${u.kills || 0} kills<br><span class="muted">${esc(why || unitNote(u) || 'No abilities')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'bind') {
      // The Binding: the one that stays, then the one bound into it.
      const k = modal.keep && run.army.find(u => u.uid === modal.keep);
      const list = run.army.filter(u => u.type !== 'mine' && (!k || u !== k)).sort(byUnit);
      if (k) {
        body = `<h2>Bind into your ${esc(pl('player', k.type))}</h2><p class="muted">Choose the piece that goes into it, for good.</p>
          <div class="roster">${paged(list.map(v => { const why = Run.bindWhy(run, k.uid, v.uid), to = why ? null : Run.bindResult(run, k, v); return `<button type="button" class="unit-chip" data-act="bind" data-id="${v.uid}" data-tip="unit:${v.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', v.type)}<span><b>${esc(pl('player', v.type))}</b>${to ? ` · becomes ${esc(pl('player', to))}` : ''}<br><span class="muted">${esc(why || unitNote(v) || 'No abilities')}</span></span></button>`; }))}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="bind-pick">Another to keep</button></div>`;
      } else {
        body = `<h2>Which piece stays?</h2><p class="muted">It keeps its place and takes in the other.</p>
          <div class="roster">${paged(list.map(u => { const why = Run.bindWhy(run, u.uid); return `<button type="button" class="unit-chip" data-act="bind-keep" data-id="${u.uid}" data-tip="unit:${u.uid}" ${why ? 'disabled' : ''}>${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(why || unitNote(u) || 'No abilities')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'fit') {
      // The Workshop: a piece, then a fitting. Parts are spent at once; the screen stays open while parts last.
      const u = modal.uid && run.army.find(x => x.uid === modal.uid);
      if (u) {
        body = `<h2>Fit your ${esc(pl('player', u.type))}</h2><p class="muted">${run.parts || 0} parts.</p>
          <div class="roster">${Object.entries(Run.fittingsFor(run)).map(([w, F]) => { const why = Run.fitWhy(run, u.uid, w); return `<button type="button" class="unit-chip" data-act="fit" data-id="${w}" ${why ? 'disabled' : ''}>${spr('i_gear', '', '*')}<span><b>${esc(F.name)}</b> · ${Run.fitPrice ? Run.fitPrice(run, w) : F.cost} parts<br><span class="muted">${esc(why || F.text)}</span></span></button>`; }).join('')}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="fit-pick">Someone else</button></div>`;
      } else {
        const list = run.army.filter(x => INFO[x.type].mover).sort(byUnit);
        body = `<h2>Who is fitted?</h2><p class="muted">${run.parts || 0} parts.</p>
          <div class="roster">${paged(list.map(v => { const ok = Object.keys(Run.fittingsFor(run)).some(w => !Run.fitWhy(run, v.uid, w)); return `<button type="button" class="unit-chip" data-act="fit-who" data-id="${v.uid}" data-tip="unit:${v.uid}" ${ok ? '' : 'disabled'}>${unitSpr('player', v.type)}<span><b>${esc(pl('player', v.type))}</b><br><span class="muted">${esc(ok ? unitNote(v) || 'No abilities' : 'Nothing it can take now')}</span></span></button>`; }))}</div>`;
      }
    } else if (modal.kind === 'trap-fit') {
      const u = modal.uid && run.army.find(x => x.uid === modal.uid);
      if (u) {
        body = `<h2>Refit your ${esc(pieceLabel('player', u))}</h2><p class="muted">${run.trapParts || 0} salvage parts.</p>
          <div class="roster">${Object.entries(Run.trapFittingsFor(run)).map(([w, F]) => { const why = Run.trapFitWhy(run, u.uid, w); return `<button type="button" class="unit-chip" data-act="trap-fit" data-id="${w}" ${why ? 'disabled' : ''}>${spr(C.RULE_ICON.layLine, '', '*')}<span><b>${esc(F.name)}</b> · ${F.cost} salvage<br><span class="muted">${esc(why || F.text)}</span></span></button>`; }).join('')}</div>
          <div class="row"><button type="button" class="btn ghost" data-act="trap-fit-pick">Another trap</button></div>`;
      } else {
        const list = run.army.filter(x => x.type === 'mine').sort(byUnit);
        body = `<h2>Which trap?</h2><p class="muted">${run.trapParts || 0} salvage parts.</p>
          <div class="roster">${paged(list.map(v => { const ok = Object.keys(Run.trapFittingsFor(run)).some(w => !Run.trapFitWhy(run, v.uid, w)); return `<button type="button" class="unit-chip" data-act="trap-fit-who" data-id="${v.uid}" data-tip="unit:${v.uid}" ${ok ? '' : 'disabled'}>${pieceSpr('player', v)}<span><b>${esc(pieceLabel('player', v))}</b><br><span class="muted">${esc(ok ? unitNote(v) || 'No abilities' : 'Nothing it can take now')}</span></span></button>`; }))}</div>`;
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
    } else if (modal.kind === 'eat') {
      if (!modal.relic) {
        body = `<h2>Feed it which relic?</h2><div class="roster">${paged(Run.eatable(run).map(id => { const R = C.RELICS[id]; return `<button type="button" class="unit-chip" data-act="eat-relic" data-id="${id}">${spr(R.icon, '', '')}<span><b>${esc(R.name)}</b><br><span class="muted">${esc(R.text)}</span></span></button>`; }))}</div>`;
      } else {
        const list = run.army.filter(u => !Run.eatWhy(run, modal.relic, u.uid));
        body = `<h2>Who learns?</h2><p class="muted">${esc(C.RELICS[modal.relic].name)} is eaten; the soldier learns three abilities.</p><div class="roster">${paged(list.map(u => `<button type="button" class="unit-chip" data-act="eat" data-id="${u.uid}" data-tip="unit:${u.uid}">${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(unitNote(u))}</span></span></button>`))}</div>`;
      }
    } else if (modal.kind === 'pick-cleanse') {
      const list = run.army.filter(u => u.quirks.indexOf('marked') >= 0);
      body = `<h2>Cleanse whom?</h2><div class="roster">${paged(list.map(u => `<button type="button" class="unit-chip" data-act="cleanse" data-id="${u.uid}" data-tip="unit:${u.uid}">${unitSpr('player', u.type)}<span><b>${esc(pl('player', u.type))}</b><br><span class="muted">${esc(unitNote(u))}</span></span></button>`))}</div>`;
    }
    const inspection = fightInspector();
    const name = expeditionDialog() ? ' aria-labelledby="expedition-dialog-name"' : inspection ? ` aria-labelledby="${modal.kind === 'rif' ? 'fight-rules-heading' : 'fight-inspector-heading'}" tabindex="-1"` : '';
    const markup = `<div class="box paper${expeditionDialog() ? ' expedition-dialog' : ''}" role="dialog" aria-modal="true"${name}>${body}<div class="center"><button type="button" class="btn ghost" data-act="close">Close</button></div></div>`;
    if (modalMarkup === markup) return;
    const oldDialog = el.firstElementChild;
    const oldScroll = oldDialog?.scrollTop || 0, closeFocused = document.activeElement?.matches('#modal [data-act="close"]');
    const expandedPieces = inspection ? [...el.querySelectorAll('[data-inspect-piece][open]')].map(node => node.dataset.inspectPiece) : [];
    const focusedPiece = inspection ? document.activeElement?.closest('#modal [data-inspect-piece]')?.dataset.inspectPiece : null;
    modalMarkup = markup;
    el.innerHTML = markup;
    if (inspection) {
      const dialog = el.firstElementChild;
      for (const piece of dialog.querySelectorAll('[data-inspect-piece]')) piece.open = expandedPieces.includes(piece.dataset.inspectPiece);
      const piece = focusedPiece && dialog.querySelector(`[data-inspect-piece="${CSS.escape(focusedPiece)}"] summary`);
      (closeFocused ? dialog.querySelector('[data-act="close"]') : piece || dialog).focus({ preventScroll: true });
      dialog.scrollTop = oldScroll;
    }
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
  const sideWord = (side, t, p) => (side === 'player' ? 'Yours' : 'A horror') + (INFO[t].mover ? ` · rank ${INFO[t].rank}` : ` · ${kindWord(t, side, p)}`);
  // A master's doctrine line, on the card of a horror kind it changes.
  const typeRuled = t => { const g = game(); return g && C.doctrineTypes(g.mods.enemy).includes(t) ? abilityWord('Master’s doctrine', C.doctrineLines(g.mods.enemy).join(' '), 'intrinsic') : ''; };
  function typeTip(side, t, extra, p) {
    return tipHead(side === 'player' ? 'you' : 'foe', p ? pieceSpr(side, p) : unitSpr(side, t), esc(p ? pieceLabel(side, p) : pl(side, t)), sideWord(side, t, p)) + loreLine(side, t, p) + rulesList(side, t, p?.quirks) + (side === 'enemy' ? typeRuled(t) : '') + (extra || '');
  }
  /* The one line a relic card adds to its rule: a Standing Order replaces the one you hold. What a relic works with
   * or against is left for the player to find out (owner, 1 Dec 2026); the data stays for the bot (relicWorth). */
  /* A held relic's copies, said in words: "held 2, the Twin Glass doubles them: counts as 4". */
  function heldWords(id, held, eff) {
    const n = C.relicCount(run.relics, C.GLASS), by = n ? `the Twin Glass${n > 1 ? 'es' : ''}` : '';
    const Cap = by.charAt(0).toUpperCase() + by.slice(1), it = held === 1 ? 'it' : 'them';
    return `Held ${held}.` + (eff > held ? (n > 1 ? ` ${Cap} count ${it} as ${eff}.` : ` ${Cap} doubles ${it}: counts as ${eff}.`) : '');
  }
  /* A held relic's card (the bar, the army tab): held and counted, and what that count does (its stack line). */
  function relicEffect(id) {
    const r = C.RELICS[id];
    const eff = run?.relics ? C.effCount(run.relics, id) : 0;
    if (eff > 1 && r.stack?.line) return `<details class="base-effect"><summary>Base effect</summary><p>${glossaryText(r.text, r.name)}</p></details>`;
    return `<p>${glossaryText(r.text, r.name)}</p>`;
  }
  function relicHeld(id) {
    const R = C.RELICS[id];
    if (!R || !run || run.mode !== 'run' || !Array.isArray(run.relics)) return '';
    const held = C.relicCount(run.relics, id), eff = C.effCount(run.relics, id);
    if (!held || eff <= 1 || !(R.stack && R.stack.line)) return '';
    return `<p class="rnote"><b class="amb">${esc(heldWords(id, held, eff))}</b> ${glossaryText(C.lineBody(R.stack.line(eff)), R.name)}</p>`;
  }
  /* Report the actual stack after the pick, including the Twin Glass and the first copy it counts twice. */
  function relicOffered(id) {
    const R = C.RELICS[id];
    if (!R?.stack?.line || !run || run.mode !== 'run' || !Array.isArray(run.relics)) return '';
    const held = C.relicCount(run.relics, id), before = C.effCount(run.relics, id);
    const after = C.effCount(run.relics.concat(id), id);
    if (!held && after <= 1) return '';
    const counts = after !== held + 1 || before !== held ? ` · Effective copies ${before} → ${after}` : '';
    return `<p class="rnote offer-stack"><b>Copies ${held} → ${held + 1}${counts}</b><br>${glossaryText(C.lineBody(R.stack.line(after)), R.name)}</p>`;
  }
  function relicNotes(id) {
    if (!C.RELICS[id] || !run || run.mode !== 'run') return '';
    const L = C.relicLinks(id, { relics: run.relics, quirks: [], types: [], party: run.startId });
    return L.replaces ? `<p class="rnote"><b class="amb">Replaces</b> your ${esc(L.replaces)}.</p>` : '';
  }
  /* What a fall of your piece costs (docs/SANITY.md 14), before the rout: in a descent only. */
  function fallsLine(type, quirks, admitted) {
    if (!run || run.mode !== 'run' || type === 'banner') return '';
    const n = Run.tollNow(run, type, quirks, admitted);
    const due = Run.effects(run).run.tideDue;
    return `<p class="tip-falls">Falls: ${n ? `${n} sanity${due ? ', owed at the fight’s end if it stays down' : ''}` : 'nothing'}</p>`;
  }
  function unitTip(u) {
    const g = run.fight && run.fight.game, p = g && g.pieces.find(x => x.owner === 'player' && x.unit === u.uid);
    const origin = RARITY_WORD[u.recruitRarity];
    return typeTip(u.admitted ? 'enemy' : 'player', u.type, `${origin ? `<p class="tip-sub">${origin} recruit</p>` : ''}${quirkLines(u.quirks)}${fallsLine(u.type, u.quirks, u.admitted)}<p class="tip-kills">${kills(u, p)}</p>`, u);
  }
  function offerTip(o) {
    if (o.kind === 'unit') return typeTip('player', o.type, quirkLines(o.quirks) + '<p class="tip-kills">A new piece: no kills yet.</p>', o);
    if (o.kind === 'relic' && o.evolution) {
      const branches = o.choices.map(c => C.RELICS[c.id]);
      const base = C.RELICS[branches[0].evolution];
      return tipHead('', spr(base.icon, '', '◆'), esc(`${base.name} evolution`), 'Rare relic') +
        branches.map(r => `<p><b>${esc(r.name)}</b> ${glossaryText(r.text, r.name)}</p>`).join('');
    }
    if (o.kind === 'relic') { const r = C.RELICS[o.id]; return tipHead('', spr(r.icon, '', '◆'), esc(r.name), C.relicKind(r)) + relicLore(r) + `<p>${glossaryText(r.text, r.name)}</p>` + relicOffered(o.id) + relicNotes(o.id); }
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
    if (!p) {
      if (Engine.poolAt(g, r, c)) return tipHead('you', spr('i_rite', '', ''), 'Flood', 'You can walk it. The first horror to enter it falls, and the flood dries.');
      return '';
    }
    const where = sq([r, c]);
    if (p.borrowed && !p.revealed) return tipHead('you', spr('e_hidden', '', '?'), 'A bought piece', `On ${where}. You do not know what it is.`);
    if (p.owner === 'player') {
      const u = unitOf(p);
      let belief = '';
      if (settings.enemyView && !p.revealed && !p.mask && g.phase !== 'deploy') {
        const b = enemyBelief().pieces[p.id];
        if (b) belief = `<div class="tip-sub">What the horrors think it is</div><ul class="tip-odds">${TYPES.filter(t => b.probs[t] > 0.005).sort((x, y) => b.probs[y] - b.probs[x]).map(t => `<li>${esc(nm('player', t))} <b>${pct(b.probs[t])}</b></li>`).join('')}</ul>`;
      }
      return tipHead('you', pieceSpr('player', p), 'Your ' + esc(pieceLabel('player', p)), `On ${where} · ${INFO[p.type].mover ? 'rank ' + INFO[p.type].rank : kindWord(p.type, 'player', p)}`)
        + loreLine('player', p.type, u || p) + rulesList('player', p.type, p.quirks) + quirkLines(p.quirks) + `<ul class="facts">${myFacts(p).map(li).join('')}</ul>${belief}${p.unit && p.unit !== 'tome' ? fallsLine(p.type, p.quirks, p.admitted) : ''}<p class="tip-kills">${kills(u, p)}</p>`;
    }
    if (p.revealed || g.phase === 'over') return typeTip('enemy', p.type, `<ul class="facts"><li>${p.revealed ? 'Revealed' : 'Never revealed during the fight'}, on ${where}.</li></ul>${attackTip(p, null)}`);
    const mode = deduceMode(), b = playerBelief().pieces[p.id];
    let body = tipHead('foe', spr('e_hidden', '', '?'), 'A hidden horror', `On ${where}`) + `<ul class="facts">${hiddenFacts(p).map(li).join('')}</ul>`;
    if (mode === 'marks' && b) body += `<div class="tip-sub">${b.cands.length === 1 ? 'Deduced' : 'It could be'}</div>${candsHtml(b)}`;
    else if (mode === 'odds' && b) body += `<div class="tip-sub">Odds, from what you’ve seen</div><ul class="tip-odds">${TYPES.filter(t => b.probs[t] > 0).sort((x, y) => b.probs[y] - b.probs[x]).map(t => `<li>${esc(pl('enemy', t))} <b>${pct(b.probs[t])}</b></li>`).join('')}</ul>`;
    else if (mad() && settings.deduce !== 'off') body += '<p class="eldt">Your notes swim on the page. You can’t make sense of them.</p>';
    return body + attackTip(p, b);
  }
  /* With one of your pieces selected and this horror in its reach: what the attack would do. Against a
   * hidden horror, what happens against each thing it could be (pencil marks) or the odds (odds mode). */
  function attackTip(q, b) {
    const g = game(), sel = ui.sel && byId(ui.sel);
    if (!g || g.phase !== 'battle' || ui.lastFight || !sel || sel.owner !== 'player' || !q.alive) return '';
    if (!Engine.movesFor(g, sel).some(m => m.attack === q.id)) return '';
    // A draw-back with no count (the Planchette, the Catalogue, the Lantern) saves a loss, never a trade.
    const back = Engine.drawsBack(g, sel, 'defender', q), backTie = Engine.drawsBack(g, sel, 'both', q);
    const word = t => {
      const r = Engine.outcome(sel.type, t, oddsOpts(sel, q));
      return r === 'attacker' || r === 'capture' ? ['wins', 'good'] : r === 'defender' ? [back ? 'draws back' : 'loses', back ? 'amb' : 'bad'] : r === 'held' ? ['is stitched: nothing falls', 'amb'] : [backTie ? 'draws back' : 'both fall', 'amb'];
    };
    // The Netmender’s Pincers’ note, only where a tie could happen (q known to be of sel's rank, or one of its candidates) and only
    // where the engine gives that tie to you by the Netmender’s Pincers: a horror that wins ties too (a doctrine's Steady) leaves
    // it a tie, and both fall. Read from the same fight options as the odds below, so the two never disagree.
    const ties = t => INFO[t] && INFO[t].mover && INFO[t].rank === INFO[sel.type].rank;
    const tying = !g.mods.player.pincer ? [] : q.revealed ? [q.type].filter(ties) : b ? b.cands.filter(ties) : [];
    const v = tying.length ? Engine.viewFor(g, 'player') : null;
    const won = tying.filter(t => Engine.pincerWins(v, Engine.byId(v, sel.id), Engine.byId(v, q.id), t));
    const anvil = won.length && Engine.pincerAnvil(g, sel, q);
    const head = `<div class="tip-sub">If your ${esc(nm('player', sel.type))} attacks</div>` +
      (anvil ? `<p class="rnote"><b class="good">the Netmender’s Pincers:</b> your ${esc(nm('player', anvil.type))} stands just beyond it, so a tie is yours${won.length < tying.length ? ' unless the horror wins ties too' : ''}.</p>` : '');
    if (q.revealed) { const [w, c] = word(q.type); return `${head}<p>It <b class="${c}">${w}</b>.</p>`; }
    const mode = deduceMode();
    if (!b || mode === 'off') return '';
    if (mode === 'odds') {
      const o = Deduce.attackOdds(sel.type, b.probs, oddsOpts(sel, q));
      return `${head}<p>Win <b class="good">${pct(o.win)}</b> · lose <b class="bad">${pct(o.lose)}</b> · both fall <b class="amb">${pct(o.tie)}</b>${o.held > 0 ? ` · stitched <b class="amb">${pct(o.held)}</b>` : ''}</p>`;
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
      return typeTip('player', p.type, `${quirkLines(p.quirks)}<ul class="facts"><li>Destroyed in this fight. Every piece recovers after a fight.</li></ul><p class="tip-kills">${kills(u, p)}</p>`, p);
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
    } else if (mad() && settings.deduce !== 'off') notes = '<p class="eldt">Your notes swim on the page. You can’t make sense of them.</p>';
    else notes = '';
    return tipHead('foe hidden-kind', unitSpr('enemy', t), esc(pl('enemy', t)), 'A horror not found yet · ' + kindWord(t, 'enemy')) + loreLine('enemy', t) + rulesList('enemy', t) + typeRuled(t) + facts + notes;
  }
  /* The move's whole report, for the details-card slot: every sentence whole, the most important first. */
  // The turn on the screen: a report line's action (the maneuver's stride, the tactical action's blade), in the side's colour.
  const repSlot = it => it && it.slot && SLOT_WORDS[it.slot] ? `<span class="rep-slot ${it.slot} ${it.side === 'enemy' ? 'foe' : 'you'}" role="img" aria-label="${esc(slotWords(it.slot, it.side))}" title="${esc(slotWords(it.slot, it.side))}"></span>` : '';
  function reportTip() {
    const rep = ui.report;
    if (!rep || !rep.items || !rep.items.length) return '';
    return `<div class="tip-sub">${esc(rep.head || 'This move')}</div><ul class="rep-list">${rep.items.map(it =>
      `<li class="${it.cls || ''}">${it.icon ? `<span class="rep-icon">${spr(it.icon, '', '◆')}</span>` : '<span class="dot"></span>'}${repSlot(it)}<span>${glossaryText(it.text)}</span></li>`).join('')}</ul>`;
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
    if (kind === 'say') return sayTip(a);
    if (kind === 'ordeal') return ordealTip(a);
    if (kind === 'node') return nodeTip(a, b);
    if (kind === 'rule') return ruleTip(a);   // Combat rules: an objective or a battlefield condition
    if (kind === 'act') return actTip(el, a, b);
    if (kind === 'note') return el.dataset.why ? `<p>${esc(el.dataset.why)}</p>` : '';
    // A relic in the bar: pointing at it says what it does (owner, 2 Dec 2026: on hover, not a click).
    if (kind === 'relic') { const r = C.RELICS[a]; return r ? tipHead('', spr(r.icon, '', '◆'), esc(r.name), C.relicKind(r)) + relicLore(r) + `${relicEffect(a)}${relicHeld(a)}${relicNotes(a)}` : ''; }
    return '';
  }
  /* A master's ordeal, pointed at (docs/ORDEALS.md 2.3): its plaque, its line, how it works and, in a fight, where it
   * stands now. The params are the ones this descent meets (the fight's, else the floor's plan). */
  function ordealTip(id) {
    const O = C.ORDEALS[id], g = game();
    if (!O) return '';
    const inFight = g && ordealsOn(g).find(o => o.id === id);
    const o = inFight || (run && run.mode === 'run' ? Run.masterPlan(run, run.act).ordeals.find(x => x.id === id && !x.sealed) : null) || { id, params: O.params || null };
    const st = inFight ? C.ordealState(o, g) : '';
    const bossName = run && run.mode === 'run' ? C.BOSSES[Run.bossOf(run, run.act)].name : '';
    return tipHead('', spr(O.icon, '', '◆'), esc(O.name), esc(`Ordeal${bossName ? ' of ' + bossName : ''}`)) + `<p>${esc(C.ordealLine(o))}</p>`
      + (O.howto ? `<p>${esc(O.howto)}</p>` : '') + (O.groups.indexOf('gate') >= 0 ? `<p>${esc(C.GIVE_WAY)}</p>` : '') + (st ? `<p class="muted">${esc(st)}</p>` : '');
  }
  /* ---------- Everything says what it does when pointed at (owner, 2 Dec 2026) ----------
   * The bar's counters (sayTip), every action button in a fight or its setup (actTip: the rule it comes from, by
   * the relic or the party that gives it, with why it can't be used now), and anything else that had only a
   * browser title (labelTips turns it into a details card). */
  function sayTip(key) {
    const li = list => `<ul class="facts">${list.map(x => `<li>${x}</li>`).join('')}</ul>`;
    if (key === 'haunts') return tipHead('', spr('i_haunt', '', ''), 'Haunted', String(run.haunts)) + `<p>Each room costs ${run.haunts} sanity until you sleep. Each fallen master lifts one Haunt.</p>`;
    if (key === 'sanity') {
      const low = Math.ceil(run.maxSanity * C.SANITY.shaken);
      return tipHead('', spr('i_sanity', '', '✦'), 'Sanity', `${run.sanity} of ${run.maxSanity}`) + li([
        `${MIND_WORD[Run.mindOf(run)]}. ${MIND_SAY[Run.mindOf(run)]}`,
        'Your falls, seeing horrors, the Eyes’ stare and the masters’ waking drain it.',
        'Rest sites, the inn, a careful win, a fallen master and some relics and events restore it.',
        `Under ${low} (a quarter) you are Shaken. Sanity never ends a descent.`]);
    }
    if (key === 'silver') return tipHead('', spr('i_silver', '', '$'), 'Silver', String(run.silver)) + li([
      'Spent at the trader: new pieces, relics, provisions and services.',
      'Comes from spoils (take silver instead of a card), ambushes, pieces you dismiss after they have fought, and some relics.']);
    if (key === 'parts') return tipHead('', spr('i_gear', '', 'P'), 'Parts', String(run.parts || 0)) + li(['Won fights bring parts. Three parts buy a refit after a fight: a rank, armour (wins tied fights) or gears (moves two squares).']);
    if (key === 'rites') return tipHead('', spr('i_rite', '', 'R'), 'Rites', `${run.rites + 1} raisings a fight`) + li(['Each master destroyed teaches one more raising a fight.']);
    return '';
  }
  // A room on the map: what you find in it.
  const NODE_TEXT = {
    fight: 'A fight against the floor’s horrors. Win it to recruit or train.',
    elite: 'A harder fight, with better spoils: a choice of three relics besides.',
    boss: 'The floor’s master. Destroy it to go down the stair to the next floor.',
    shop: 'The Antiquary: a shelf of relics, with pieces, provisions and services, for silver.',
    reading: 'Rites, mutations and bargains, paid in sanity.',
    camp: 'A rest site: one night to rest (recover sanity), train (promote a piece) or study (teach an ability).',
    event: 'Something unknown. You learn what it is when you go in.',
    quartermaster: 'Choose a recruit from the named specialty, a lesson, or a relic.',
    recruit: 'Someone who could join you: take one new piece into your army, or none.',
    digsite: 'A fight among more shelving than most, with four finds buried in it.',
  };
  function nodeTip(kind, nodeId) {
    const nd = nodeId ? Run.nodeById(run, nodeId) : null;
    if (kind === 'fight' && nd && nd.digsite) kind = 'digsite';
    const info = NODE_INFO[kind];
    if (!info) return '';
    const boss = kind === 'boss' ? C.BOSSES[Run.bossOf(run, run.act)] : null;
    // A Reading Room with a leaning (C.READING_ROOMS) names it.
    const room = kind === 'reading' && nodeId ? C.READING_ROOMS[Run.readingRoom(run, Run.nodeById(run, nodeId))] : null;
    return tipHead('', boss ? spr(boss.sprite, '', '☠') : spr(info.icon, '', info.name[0]), esc(boss ? boss.name : room ? room.name : info.name), boss ? 'The master of the floor' : 'A room') + `<p>${esc(room ? room.text : NODE_TEXT[kind] || '')}</p>`;
  }
  // The rule an action button stands for: the relic of yours that gives it, else your party's doctrine.
  const ACT_RULES = { forward: ['forward', 'forcedMarch', 'officersCommission'], sleight: ['sleight'], raise: ['raise'], prod: ['prod'], survey: ['survey'], fortify: ['fortify', 'engineersUnion'],
    dispatch: ['lastDispatch'], scoutmode: ['scoutReport'], eyes: ['turnedEye'], trade: ['counterintel', 'coveredPit', 'elasticDefense', 'shellGame'], 'trade-go': ['counterintel', 'coveredPit', 'elasticDefense', 'shellGame'] };
  const RULE_OF = { forward: 'forward', sleight: 'sleight', raise: 'raise', prod: 'prod', survey: 'survey', fortify: 'fortify', dispatch: 'lastDispatch', scoutmode: 'scoutReport', eyes: 'turnedEye', steel: 'steel' };
  function actTip(el, act, id) {
    const label = el.querySelector('.action-name')?.textContent || (el.textContent || '').replace(/\s+/g, ' ').trim().replace(/\s*[A-Z]$/, '');
    // Why it can't be used now (a disabled button's reason); an enabled one's old title only restated the rule.
    const why = el.dataset.why && el.disabled ? `<p class="muted">${esc(el.dataset.why)}</p>` : '';
    const rid = act === 'action' || act === 'sig' || act === 'pair' ? id : RULE_OF[act];
    const keys = ACT_RULES[act] || (rid ? [rid] : null);
    // Where it comes from: a relic of yours, or your party.
    // One card a relic however many are held (run.relics repeats a stacked relic); held more than once, its card is the
    // x n name and stack line, as Rules in force and the relic bar show it (docs/STACKING.md).
    const relics = keys ? Object.keys(C.relicCounts(run.relics || [])).map(rid0 => {
      const r0 = C.RELICS[rid0];
      if (!r0 || !r0.mods || !keys.some(k => r0.mods[k] != null)) return null;
      const n = C.effCount(run.relics, rid0);
      return n > 1 && r0.stack && r0.stack.line ? Object.assign({}, r0, { name: `${r0.name} x${n}`, text: C.lineBody(r0.stack.line(n)), stacked: true }) : r0;
    }).filter(Boolean) : [];
    const P = Run.startOf(run);
    const sig = P && P.signature && P.signature.id === rid ? P.signature : null;   // the expedition's signature ability
    const party = !relics.length && P && P.doctrine && keys ? P : null;
    // What it does: the rule's own explanation, else the relic's or the party's text.
    const ruleText = rid && TIPS['rule_' + rid] ? TIPS['rule_' + rid]() : '';
    if (act === 'trade' || act === 'trade-go') return relics.map(r => tipHead('', spr(r.icon, '', '◆'), esc(r.name), C.relicKind(r)) + `<p>${esc(r.text)}</p>`).join('') + why;
    if (rid || relics.length) {
      const icon = relics[0] ? spr(relics[0].icon, '', '◆') : spr(C.RULE_ICON[rid] || 'i_star', '', '★');
      const sub = relics[0] ? relics[0].name : sig ? `${P.name}: its signature` : party ? `${P.name}: ${P.doctrine.name}` : act === 'steel' ? 'Nerve' : '';
      // A stacked relic's line says what its count does; the rule's own one-copy explanation would disagree with it.
      const text = (relics[0] && (relics[0].stacked || relics[0].mods.engineersUnion) ? relics[0].text : '') || ruleText || (sig ? sig.text : relics[0] ? relics[0].text : party ? P.doctrine.text : '');
      if (text) return tipHead('', icon, esc(act === 'fortify' && relics[0]?.mods.engineersUnion ? label : C.RULE_NAMES[rid] || label), sub) + `<p>${esc(text)}</p>` + why;
    }
    const fixed = { shuffle: 'Deal your pieces a new setup within your rows.', start: 'Begin the fight with your pieces where they stand.', maskmode: 'Choose a piece of yours, then the rank it pretends to be. The horrors see the false rank until the piece fights or moves in a way that rank cannot.',
      rulesin: 'Every rule in this fight: yours (your party, your relics, your nerve) and theirs (their doctrine, the master, the floor).', result: 'The fight’s result and what the horrors believed.', 'continue-fight': 'Back to the descent.', lock: 'Place this lineup on the board.' };
    if (fixed[act]) return `<div class="tip-sub">${esc(label)}</div><p>${esc(fixed[act])}</p>` + why;
    if (el.dataset.why) return `<div class="tip-sub">${esc(label)}</div><p>${esc(el.dataset.why)}</p>`;
    return '';
  }
  // After each render: action buttons get their card, and any browser title becomes a details card instead.
  function labelTips() {
    let n = 0;
    document.querySelectorAll('#screen .fight-acts [data-act], #screen .fight-info [data-act]').forEach(b => {
      if (b.dataset.tip || b.closest('.notepad')) return;
      if (b.title) { b.dataset.why = b.title; b.removeAttribute('title'); }
      b.dataset.tip = `act:${b.dataset.act}:${b.dataset.id || ''}`;
    });
    document.querySelectorAll('#screen [title], #screen [data-tip^="note:"]').forEach(e => {
      if (e.hasAttribute('title')) {
        if (e.dataset.tip) { e.removeAttribute('title'); return; }
        e.dataset.why = e.title;
        e.removeAttribute('title');
      }
      const key = `note:${n++}`;
      if (e.dataset.tip !== key) e.dataset.tip = key;
      if (tipFrom?.el === e) tipFrom.key = key;
    });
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
    // Reserve the stone frame and every square for play. On wider windows, use a full-width outside gutter
    // when one is available, then fit the card in the space alongside the board.
    const arena = el.closest('.arena');
    const isFightDetail = arena && el.closest('.cell, .rim, .armycol, .fight-info, .fight-acts');
    const housing = isFightDetail && arena.querySelector('.housing').getBoundingClientRect();
    t.classList.remove('side-docked');
    if (housing && vw >= 900) {
      const onLeft = r.left + r.width / 2 < (housing.left + housing.right) / 2;
      const { left, right } = arena.querySelector('.arena-in').getBoundingClientRect();
      const slots = [
        { from: m, to: left - m, side: 'left', outside: true },
        { from: right + m, to: vw - m, side: 'right', outside: true },
        { from: m, to: housing.left - m, side: 'left' },
        { from: housing.right + m, to: vw - m, side: 'right' },
      ];
      const preferred = onLeft ? 'right' : 'left';
      const useful = slot => slot.to - slot.from >= (slot.outside ? 280 : 145);
      const slot = slots.find(slot => slot.outside && slot.side === preferred && useful(slot))
        || slots.find(slot => slot.outside && useful(slot))
        || slots.find(slot => slot.side === preferred && useful(slot))
        || slots.find(useful);
      if (slot) {
        t.classList.add('side-docked');
        t.style.width = Math.min(360, Math.floor(slot.to - slot.from)) + 'px';
        tw = t.offsetWidth; th = t.offsetHeight;
        x = slot.side === 'left' ? slot.to - tw : slot.from;
        const panel = arena.querySelector(slot.side === 'left' ? '.fight-info' : '.fight-acts');
        const below = slot.outside ? m : panel.getBoundingClientRect().bottom + m;
        y = Math.max(below + th <= vh - m ? below : m, r.top + (r.height - th) / 2);
      }
    }
    if (housing && x == null) {
      // In a stacked layout, keep the card at the end of the screen furthest from the target.
      if (vw < 600) {
        t.style.width = (vw - 2 * m) + 'px';
        tw = t.offsetWidth; th = t.offsetHeight;
      }
      x = (vw - tw) / 2;
      y = r.top + r.height / 2 < vh / 2 ? vh - th - m : m;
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
  function showTip(el, src, html) {
    if (ui.notePad) return hideTip();
    markZone(el);
    html ??= tipHtml(el);
    if (!html) return hideTip();
    const t = tipEl();
    hideAbility();
    if (!tipFrom || tipFrom.el !== el) cheer('ui-tooltip');
    t.innerHTML = html; t.hidden = false;
    t.classList.toggle('side-foe', !!el.querySelector && (!!el.querySelector('.piece.foe') || el.matches('.pc.foe, .armycol.foe [data-tip]')));
    placeTip(t, el);
    tipFrom = { el, key: tipKey(el), src };
  }
  function hideTip(keepAbility) {
    clearTimeout(hoverTimer);
    clearTimeout(tipLeave);
    if (keepAbility !== true) hideAbility();
    tipFrom = null;
    markZone(null);
    const t = $('#tooltip');
    if (t) t.hidden = true;
  }
  // After every render the card follows its target (the same square, row or card), or goes.
  function refreshTip() {
    if (boardShown() && document.activeElement?.matches('.board') && ui.kbd && ui.cursor && !(ui.lastFight && ui.showEnd)) {
      const cell = findTip(`cell:${ui.cursor.r}:${ui.cursor.c}`);
      const html = cell && tipHtml(cell);
      if (html) return showTip(cell, 'cursor', html);
    }
    if (!tipFrom) return;
    if (tipFrom.src === 'cursor') return hideTip();
    const el = tipFrom.el.isConnected ? tipFrom.el : findTip(tipFrom.key);
    if (!el || (modal && !el.closest('#modal'))) return hideTip();
    showTip(el, tipFrom.src);
  }
  let abilityFrom = null, abilityAt = '', tipLeave = 0;
  // Where a keyword stood when its card was placed: a scroll that has not moved it since leaves the card where it is.
  const placeKey = el => { const r = el.getBoundingClientRect(); return `${Math.round(r.left)},${Math.round(r.top)}`; };
  function hideAbility() { const box = $('#ability-tooltip'); if (box) box.hidden = true; abilityFrom = null; }
  function showAbility(el) {
    if (!el?.dataset.ability) return;
    let box = $('#ability-tooltip');
    if (!box) { box = document.createElement('div'); box.id = 'ability-tooltip'; box.className = 'tooltip box paper'; box.setAttribute('role', 'tooltip'); document.body.append(box); }
    // The name, then its text on the next line (a block, not a paragraph: no blank line between them).
    box.innerHTML = `<b>${esc(el.dataset.abilityName || '')}</b><span class="ability-text">${esc(el.dataset.ability)}</span>`;
    box.hidden = false; placeTip(box, el); abilityFrom = el; abilityAt = placeKey(el);
  }
  function bindTips() {
    document.addEventListener('mouseover', e => {
      if (!canHover) return;
      clearTimeout(tipLeave);
      const ability = e.target.closest('[data-ability]');
      if (ability) { clearTimeout(hoverTimer); showAbility(ability); return; }
      hideAbility();
      if (e.target.closest('#tooltip')) { clearTimeout(hoverTimer); return; }
      const t = e.target.closest('[data-tip], .cell');
      if (t === hoverEl && tipFrom?.el === t) return;
      hoverEl = t;
      clearTimeout(hoverTimer);
      if (!t) { if (tipFrom && tipFrom.src === 'hover') tipLeave = setTimeout(hideTip, 350); return; }
      const open = tipFrom && tipFrom.src === 'hover';
      // Give the pointer time to cross from a board square to its interactive detail card.
      // (A full redraw in between replaces the element: the card goes to the one now standing for it.)
      hoverTimer = setTimeout(() => showTip(t.isConnected ? t : findTip(tipKey(t)) || t, 'hover'), open && $('#tooltip')?.querySelector('.ability-key') ? 350 : open ? 40 : 260);
    });
    document.addEventListener('mouseout', e => {
      if (e.relatedTarget) return;
      hoverEl = null;
      if (tipFrom && tipFrom.src === 'hover') hideTip(); else clearTimeout(hoverTimer);
    });
    document.addEventListener('focusin', e => {
      const ability = e.target.closest('[data-ability]');
      if (ability) { showAbility(ability); return; }
      hideAbility();
      const armyUnit = e.target.closest('.army-view [data-unit]');
      if (armyUnit) armyView().control = armyUnit.dataset.unit;
      if (e.target.matches('.board:focus-visible') && boardShown() && !inLineup()) {
        if (!ui.kbd) moveCursor(0, 0);
        else queueCursorTip();
        return;
      }
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (focusingRoom && e.target.matches('.node')) return;
      if (t && e.target.matches(':focus-visible')) showTip(t, 'focus');
      else if (tipFrom && (tipFrom.src === 'focus' || tipFrom.src === 'cursor')) hideTip();   // Tab moved on from the board or a row
    });
    document.addEventListener('focusout', e => { if (e.target.closest('[data-ability]')) hideAbility(); if (!e.relatedTarget && tipFrom && tipFrom.src === 'focus') hideTip(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && abilityFrom) { hideAbility(); e.preventDefault(); e.stopImmediatePropagation(); return; }
      const key = e.target.closest?.('.ability-key');
      if (key && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopImmediatePropagation(); if (abilityFrom === key) hideAbility(); else showAbility(key); }
    }, true);
    document.addEventListener('scroll', () => {
      if (abilityFrom && abilityFrom.closest('#tooltip')) { placeTip($('#ability-tooltip'), abilityFrom); return; }
      // A scroll event comes a frame after the scroll. A card placed in between (its keyword scrolled into view by a
      // focus or a pointer that reached it as the page moved) stands where its keyword still is: it stays.
      const keep = !!abilityFrom && abilityFrom.isConnected && placeKey(abilityFrom) === abilityAt;
      if (!keep) hideAbility();
      if (!tipFrom) return;
      if (tipFrom.src === 'cursor') queueCursorTip();
      else hideTip(keep);
    }, { capture: true, passive: true });
    window.addEventListener('resize', () => { if (tipFrom && tipFrom.el.isConnected) placeTip(tipEl(), tipFrom.el); drawPaths(); restrictedStacks(); });
  }
  // On a touch screen a tap on a row or card (not on its button) shows its card; a tap elsewhere hides it.
  function tapTip(e) {
    if (canHover) return false;
    const t = e.target.closest('[data-tip]');
    if (t && !e.target.closest('[data-act]')) { if (tipFrom && tipFrom.el === t) hideTip(); else showTip(t, 'tap'); return true; }
    if (tipFrom && tipFrom.src === 'tap') hideTip();
    return false;
  }

  /* ---------- Input ---------- */
  function onAct(act, id, el, keyboard = false) {
    SND.unlock();
    if (ui.fightActionsOpen && el?.closest('.fight-action-extra') && !['order', 'eyes', 'couple'].includes(act)) ui.fightActionsOpen = false;
    // Combat rules: a pair being picked (Probe, the swap) is put down by any other control.
    if (ui.pairMode && !['cell', 'rim', 'pair', 'fight-actions', 'report-more'].includes(act)) { ui.pairMode = null; ui.pairBy = null; }
    const pickedCard = () => el?.closest('.card.offer');
    switch (act) {
      case 'cell': case 'rim': return onCell(+el.dataset.r, +el.dataset.c);
      case 'pair': return pairOpen(id);
      case 'route': return routeStep();   // Interaction: one step along the route, only when asked
      case 'continue': {
        const saved = store.get('facedown.run', null);
        if (!Run.canResume(saved)) return;
        stopEnemyWorker(); fightToken++;
        run = Run.sanitize(saved); page = 'run'; ui = fresh(); modal = null; tab = 'game';
        C.setParty(run.startId);
        SND.play('ui-continue');
        if (inLineup()) arrangeFight();
        else if (run.fight) {
          // The report as it stood is saved with the fight (run.fight.report), so a reload shows it.
          const g = run.fight.game, rep = run.fight.report;
          if (rep && Array.isArray(rep.items) && rep.items.length) ui.report = rep;
          else say(g.phase === 'deploy' ? `${run.fight.name}. ${run.fight.text}` : `You return to ${run.fight.name}. The fight is where you left it.`, run.fight.kind === 'boss' ? 'eld' : '');
        }
        resumeFight(); render(); return;
      }
      case 'starts': page = 'starts'; modal = null; render(); return $('#expedition-name').focus({ preventScroll: true });
      case 'begin': {
        meta.startPick = id;
        const open = Run.terrorOpen(meta, id);
        if (open > 0) {
          modal = { kind: 'terror', id, pick: Math.min(open, Run.terrorRow(meta, id).pick) };
          render(); return $('#expedition-dialog-name').focus({ preventScroll: true });
        }
        return startRun(id, 0);
      }
      case 'terror-pick': if (modal && modal.kind === 'terror') { modal.pick = +id; SND.play('ui-press'); render(); } return;
      case 'terror-go': if (modal && modal.kind === 'terror') { const tid = modal.id, n = modal.pick; meta.startPick = tid; return startRun(tid, n); } return;
      case 'terror-list': modal = { kind: 'terror-list' }; SND.play('ui-open'); return render();
      case 'wheel': return turnWheel(+id);
      case 'wheel-to': { const d = +id - wheelIndex(), n = startIds().length; return turnWheel(Math.abs(d) > n / 2 ? -Math.sign(d) : Math.sign(d), +id); }
      case 'skin': {
        const list = [null].concat(skinsOf(id)), i = list.indexOf(partySkin(id));
        if (list.length < 2) return;
        meta.skinPick = Object.assign({}, meta.skinPick, { [id]: list[(i + 1) % list.length] });
        saveMeta(); SND.play('ui-wheel-step'); render(); return;
      }
      case 'variant': if (variantOpen(id)) { meta.variantPick = Object.assign({}, meta.variantPick, { [id]: !variantPicked(id) }); saveMeta(); SND.play('ui-wheel-step'); render(); } return;
      case 'expedition-details':
        modal = { kind: act, id }; SND.play('ui-open'); render(); return $('#expedition-dialog-name').focus({ preventScroll: true });
      case 'wake-ok': return wakeDone();
      case 'pass': return playerMove({ pass: true });
      case 'lay-trap': ui.layTrap = !ui.layTrap; return render();
      case 'forward': case 'action': {
        const aid = act === 'forward' ? 'forward' : id, A = Engine.ACTIONS[aid];
        const before = snapshot();
        const ev = Run.useAction(run, aid, null);
        // An action that uses the turn (Stand down) hands it to the horrors, as a move does.
        if (ev && A && (A.kind === 'turn' || (game().phase === 'battle' && game().turn === 'enemy') || game().phase === 'over')) {
          const gm = game();
          ui.sel = null;
          if (gm.phase === 'battle' && gm.turn === 'enemy') ui.busy = true;
          handleEvent(ev, before, '');
          if (gm.phase === 'battle' && gm.turn === 'enemy' && !ui.woke) { const t = ++fightToken; horrorsThink(t, presLeft()); }
          return;
        }
        if (ev) { const fired = Engine.firedFor(ev, 'player'), a = actionSound({ action: aid, side: 'player' }); if (a) SND.play(a); setReport(fired.map(e => firedLine(e)), null, before.turn); return paceFree(ev, before); }
        return render();
      }
      case 'rulesin': SND.play('ui-open'); return openFightInspector('rif', el);
      case 'foe-rank': if (INFO[id]) { SND.play('ui-open'); return openFightInspector(act, el, id); } return;
      case 'fight-actions':
        hideTip();
        ui.fightActionsOpen = !ui.fightActionsOpen;
        return render(false);
      case 'report-more': {
        // The move's whole report, beside the board; pressed again (or a click elsewhere), it closes.
        if (tipFrom && tipFrom.key === 'report' && tipFrom.src === 'pin') hideTip();
        else showTip(el, 'pin');
        return;
      }
      case 'sig': {
        ui.surveyMode = false; ui.dispatchMode = false; ui.prodMode = false; ui.sleightMode = false; ui.tradeMode = false; ui.fortifyMode = false;
        if (id === 'overhaul') {
          // Your strongest fallen machine is rebuilt.
          const ts = sigTargets('overhaul').map(x => byId(x)).sort((a, b) => INFO[b.type].rank - INFO[a.type].rank);
          ui.sigMode = null;
          return ts.length ? sigUse('overhaul', ts[0].id) : render();
        }
        // Interaction: from the chosen soldier's own button, an action whose target is that soldier is used on it at once.
        if (el?.closest('.ctx-acts') && ui.sel && ui.sigMode !== id) {
          const own = sigTargets(id), mine = ui.sel;
          if (typeof own[0] === 'string' && own.indexOf(mine) >= 0) { ui.sigMode = null; return sigUse(id, mine); }
        }
        ui.sigMode = ui.sigMode === id ? null : id;
        ui.whistleAt = null;
        const ts = ui.sigMode ? sigTargets(id) : [];
        ui.sigBy = ui.sigMode && ui.sel && sigHasBy(ts) && ts.some(t => t.by === ui.sel) ? ui.sel : null;
        ui.sel = null; return render();
      }
      case 'sleight': {
        ui.sleightMode = !ui.sleightMode;
        // A piece already chosen that may trade places is taken as the first.
        ui.sleightFirst = ui.sleightMode && ui.sel && Engine.sleightPieces(game(), 'player').some(q => q.id === ui.sel) ? ui.sel : null;
        ui.sel = null; ui.prodMode = false; ui.tradeMode = false; ui.fortifyMode = false; return render();
      }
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
      case 'eyes': { const g = game(); Engine.deployAction(g, 'player', 'eyes', !g.mods.player.eyesTurned); SND.play('arr-lens'); return render(); }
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
        const before = snapshot(), ev = Run.useAction(run, 'steel', null);
        if (ev) { const fired = Engine.firedFor(ev, 'player'); SND.play('exp-army-steel'); setReport(fired.map(e => firedLine(e)).concat(twistLines(ev))); if (ev.sanityLoss) floatSanity(-ev.sanityLoss, null, false); return paceFree(ev, before); }
        return render();
      }
      case 'earth': ui.earthMode = !ui.earthMode; ui.earthFrom = null; ui.sel = null; return render();
      case 'callingcard-pick': {
        const g = game(), ts = Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(g, 'player'), 'player');
        const i = ts.findIndex(x => ui.facePick && x.at === ui.facePick.at && x.face === ui.facePick.face);
        ui.facePick = ts.length ? ts[(i + 1) % ts.length] : null;
        return render();
      }
      case 'callingcard': {
        const g = game(), ts = Engine.ACTIONS.bostonCallingCard.targets(Engine.viewFor(g, 'player'), 'player');
        const t = ts.find(x => ui.facePick && x.at === ui.facePick.at && x.face === ui.facePick.face) || ts[0];
        if (!t) return render();
        ui.facePick = null;
        const before = snapshot(), ev = Run.useAction(run, 'bostonCallingCard', t);
        if (ev) { SND.play('brd-calling-card'); setReport(Engine.firedFor(ev, 'player').map(e => firedLine(e)), null, before.turn); return paceFree(ev, before); }
        return render();
      }
      case 'exchange-pick': {
        const g = game(), ts = Engine.ACTIONS.cursedExchange.targets(Engine.viewFor(g, 'player'), 'player');
        const i = ts.findIndex(x => ui.exchangePick && x.at === ui.exchangePick.at && x.give === ui.exchangePick.give);
        ui.exchangePick = ts.length ? ts[(i + 1) % ts.length] : null; ui.exchangeAsk = false;
        return render();
      }
      case 'exchange': {
        const g = game(), ts = Engine.ACTIONS.cursedExchange.targets(Engine.viewFor(g, 'player'), 'player');
        const t = ts.find(x => ui.exchangePick && x.at === ui.exchangePick.at && x.give === ui.exchangePick.give) || ts[0];
        if (!t) return render();
        if (!ui.exchangeAsk) { ui.exchangeAsk = true; ui.exchangePick = t; return render(); }
        ui.exchangeAsk = false; ui.exchangePick = null;
        const before = snapshot(), ev = Run.useAction(run, 'cursedExchange', t);
        if (ev) { SND.play('brd-exchange'); setReport(Engine.firedFor(ev, 'player').map(e => firedLine(e)), null, before.turn); return paceFree(ev, before); }
        return render();
      }
      case 'raise-pick': {
        const list = Run.raiseChoices(run), cur = Run.raiseTarget(run, ui.raisePick);
        if (list.length) ui.raisePick = list[(Math.max(0, list.findIndex(p => cur && p.id === cur.id)) + 1) % list.length].id;
        SND.play('ui-press');
        return render();
      }
      case 'raise': {
        const before = snapshot(), out = Run.raise(run, ui.raisePick);
        ui.raisePick = null;
        if (out) {
          const p = byId(out.raised), fired = Engine.firedFor(out, 'player');
          const others = fired.filter(e => e.rule !== 'raise').map(e => firedLine(e));
          setReport([firedLine(fired.find(e => e.rule === 'raise'), `The tide gives back: your ${pl('player', p.type)} rises on your back row, face down.`), ...twistLines(out), ...others]); floatSanity(-out.sanityLoss, null, false); SND.play('exp-order-raise');
          // Its beats, as any action's: the Raise named over the risen soldier, then the Risen card (Significance).
          return paceFree(Object.assign({ side: 'player', action: 'raise' }, out), before);
        }
        return render();
      }
      case 'note-tag': { const n = noteOf(ui.notePad); n.tag = n.tag === id ? null : id; ui.notePad = null; SND.play('know-pencil'); return render(); }
      case 'note-x': { const n = noteOf(ui.notePad); n.x = n.x.indexOf(id) >= 0 ? n.x.filter(t => t !== id) : n.x.concat(id); SND.play('know-pencil'); return render(); }
      case 'note-clear': if (run.fight.notes) delete run.fight.notes[ui.notePad]; ui.notePad = null; SND.play('know-pencil'); return render();
      case 'note-close': ui.notePad = null; SND.play('ui-close'); return render();
      case 'howto-sec': SND.play('ui-page'); modal.sec = id; { const d = document.querySelector('#modal .rules-page'); if (d) d.scrollTop = 0; } return render();
      case 'quick': return quick(id);
      case 'title': SND.play('ui-back'); return toTitle();
      case 'howto': modal = { kind: 'howto' }; SND.play('ui-open'); return render();
      case 'register': modal = { kind: 'register' }; SND.play('ui-open'); return render();
      case 'menu': modal = { kind: 'menu' }; SND.play('ui-open'); return render();
      case 'roster': case 'tab': SND.play('ui-tab'); return switchTab(id === 'game' ? 'game' : 'army');
      case 'tab-back': SND.play('ui-tab'); return switchTab('game');
      case 'army-filter': armyView().filter = id; return render(false);
      case 'army-compare': armyView().compare = !armyView().compare; return render(false);
      case 'army-compare-unit': {
        const view = armyView(), ids = view.units.filter(uid => run.army.some(u => u.uid === uid));
        view.units = ids.includes(id) ? ids.filter(uid => uid !== id) : ids.slice(-1).concat(id);
        return render(false);
      }
      case 'relic':
        SND.play('ui-open');
        if (tab === 'game' && (run.screen === 'fight' || ui.lastFight)) return openFightInspector(act, el, id);
        modal = { kind: 'relic', id }; return render();
      case 'sanity': modal = { kind: 'sanity' }; SND.play('ui-open'); return render();
      case 'close': return closeModal();
      case 'abandon': modal.confirm = true; return render();
      case 'abandon-yes': stopEnemyWorker(); fightToken++; run.fight = null; run.over = { won: false, reason: 'abandoned', act: run.act }; run.screen = 'over'; recordRunEnd(); modal = null; tab = 'game'; ui = fresh(); return render();
      case 'cut-pick': modal = { kind: 'cut' }; return render();
      case 'cut': {
        const [uid, mutation] = id.split(':');
        if (Run.cutMutation(run, uid, mutation)) { modal = null; SND.play('san-price'); }
        return render();
      }
      case 'rites': modal = { kind: 'rites' }; SND.play(run.startId === 'order' ? 'occ-tidebook' : 'ui-open'); return render();
      case 'rite-pick': {
        const targets = Run.riteTargets(run, id);
        if (!targets.length) return render();
        if (targets.length === 1 && !targets[0].piece && !targets[0].b && !targets[0].rank) return castRite(targets[0]);
        modal = { kind: 'rite-target', id }; return render();
      }
      case 'rite-read': return modal && castRite(Run.riteTargets(run, modal.id)[Number(id)]);
      case 'admit': case 'admit-keep': {
        const name = Run.admit(run, id, act === 'admit-keep'), card = el && el.closest('.card');
        if (name) SND.play('grow-recruit');
        return renderPicked(name && card);
      }
      case 'night-change': modal = { kind: 'night-change', change: id }; return render();
      case 'night-who': modal = { kind: 'night-choice', change: modal.change, uid: id }; return render();
      case 'night-apply': {
        if (Run.campChange(run, modal.uid, modal.change, id)) {
          ui.outcome = C.QUIRKS[id].name;
          modal = null;
        }
        return render();
      }
      case 'pact': if (C.PACTS[id]) { modal = { kind: 'pact', id }; SND.play('ui-open'); return render(); } return;
      case 'break-pact': {
        if (!Run.breakPact(run, Number(id))) return;
        SND.play('occ-pact-price');
        render();
        return;
      }
      case 'tithe': {
        const i = String(id || '').indexOf(':'), kind = String(id).slice(0, i), sub = String(id).slice(i + 1) || undefined;
        const text = Run.payTithe(run, kind, sub);
        if (!text) return;
        ui.outcome = text; SND.play('occ-pact-price');
        return render();
      }
      case 'settle-pacts': { const before = run.sanity; Run.settlePacts(run); if (run.sanity < before) SND.play('occ-pact-price'); return render(); }
      case 'trade-ordeal': {
        const snd = readingSound(modal.shelf), name = Run.buyReading(run, modal.shelf, id);
        if (name) { ui.outcome = name; SND.play(snd); }
        modal = null;
        return render();
      }
      case 'witness-choose':
        modal = { kind: 'witness-piece', shelf: modal.shelf, page: 0 }; SND.play('ui-press');
        return render();
      case 'read-draft': {
        const shelf = Number(id), card = run.pending.shelves[shelf];
        if (!card || !card.draft || Run.readingWhy(run, shelf)) return;
        modal = { kind: card.kind === 'mutation' ? 'read-mutation' : 'read-changed', shelf, page: 0 };
        SND.play('occ-shelf');
        return render();
      }
      case 'boon': {
        const i = Number(id), b = Run.boonsOf(run)[i];
        if (!b) return;
        modal = { kind: { notes: 'boon-notes', rite: 'boon-rite', recruit: 'boon-recruit', relic: 'boon-relic', covenant: 'boon-covenant', lesson: 'boon-lesson', plan: 'boon-plan' }[b.kind] || 'boon-inherit', boon: i, page: 0 };
        SND.play('ui-open');
        return render();
      }
      case 'boon-mut':
        if (!modal || (modal.kind !== 'boon-notes' && modal.kind !== 'boon-covenant')) return;
        modal = { kind: 'boon-notes-who', boon: modal.boon, id, page: 0 };
        return render();
      case 'boon-who':
      case 'boon-take':
      case 'boon-pick': {
        if (!modal) return;
        const ch = act === 'boon-pick' ? Run.boonChoices(run, modal.boon) : null;
        const pick = act === 'boon-who' ? { id: modal.id, uid: id } : !ch ? { id } : ch.kind === 'recruit' ? { i: Number(id) } : { id: ch.draft[Number(id)] };
        const got = Run.claimBoon(run, modal.boon, pick);
        modal = null;
        if (got) {
          const u = run.army.find(x => x.uid === got.uid), what = C.MUTATIONS[got.id] || C.RITES[got.id] || C.RELICS[got.id] || C.QUIRKS[got.id];
          ui.outcome = ch && ch.kind === 'recruit' ? `${u ? Run.roleName(u) : 'A recruit'} joins you.` : got.room ? `The room is ${got.room === 'elite' ? 'an elite fight' : 'a fight'} now.`
            : `${u ? Run.roleName(u) + ': ' : ''}${what ? what.name : ''}.`;
          SND.play('occ-boon');
          saveRun();
        }
        return render();
      }
      case 'boon-leave':
        if (modal && modal.boon != null) { Run.declineBoon(run, modal.boon); saveRun(); }
        modal = null; SND.play('ui-close');
        return render();
      case 'read-mut':
        if (Run.readingWhy(run, modal.shelf, { id })) return;
        modal = { kind: 'read-mutation-who', shelf: modal.shelf, id, page: 0 };
        return render();
      case 'read-mut-who':
      case 'read-recruit': {
        const shelf = modal.shelf, pick = act === 'read-mut-who' ? { id: modal.id, uid: id } : Number(id);
        const u = act === 'read-mut-who' && run.army.find(x => x.uid === id);
        const name = Run.buyReading(run, shelf, pick);
        modal = null;
        if (name) {
          SND.play(act === 'read-mut-who' ? 'occ-mutation' : 'occ-changed');
          ui.outcome = u ? `${Run.roleName(u)}: ${name}.` : name;
          return renderPicked($(`[data-reading-shelf="${shelf}"]`));
        }
        return render();
      }
      case 'read-pay':
      case 'witness-name':
      case 'read-buy': {
        const shelf = act === 'read-buy' ? Number(id) : modal.shelf;
        const card = run.pending.shelves[shelf];
        if (act === 'read-buy' && Run.witnessChoices(run, shelf).length) {
          modal = { kind: 'witness-terms', shelf };
          return render();
        }
        if (card?.id === 'tradeOrdeal' && Run.bargainChoices(run).length > 1) {
          modal = { kind: 'ordeal-trade', shelf };
          return render();
        }
        const snd = readingSound(shelf), name = Run.buyReading(run, shelf, act === 'witness-name' ? id : undefined);
        modal = null;
        if (name) {
          SND.play(snd);
          const u = act === 'witness-name' && run.army.find(u => u.uid === id);
          ui.outcome = u ? `${Run.roleName(u)} witnessed ${name}.` : name;
          return renderPicked($(`[data-reading-shelf="${shelf}"]`));
        }
        return render();
      }
      case 'read-ask':
        ui.outcome = Run.askReading(run) ? null : 'The shelves offer nothing new.';
        if (!ui.outcome) SND.play('san-price');
        return render();
      case 'node': ui.outcome = null; return travelTo(id, keyboard);
      // Deploy
      case 'shuffle': {
        if (run.mode === 'run') Run.reshuffle(run);
        else {
          // A quick fight's shuffle draws from its own seed (each its own draw), as a descent's does.
          const g = game(), f = run.fight;
          f.shuffles = (f.shuffles || 0) + 1;
          const rng = f.seed > 0 ? Engine.makeRng(Engine.hashOf(f.seed, 'shuffle', f.shuffles)) : Math.random;
          Engine.placeArmy(g, 'player', Run.playerSetup(run, g, rng));
        }
        ui.deploySel = null; SND.play('arr-shuffle'); return render();
      }
      // Interaction: faster placement.
      case 'formation': case 'quickstart': {
        const g = game(), form = g && g.phase === 'deploy' ? formationOf(g) : null;
        const done = !!form && !formationShown(g, form) && applyFormation(form);
        ui.deploySel = null;
        if (act === 'quickstart') { ui.rules = null; ui.scoutMode = false; ui.maskMode = false; ui.layMode = false; return beginFight(keyboard); }
        if (done) { say('Your pieces stand as they did the last time on this board.'); SND.play('arr-shuffle'); }
        return render();
      }
      // Named setups: open the list (B), save the board under a name, choose one, rename it, delete it.
      case 'setups':
        ui.setupsOpen = !ui.setupsOpen; ui.setupRename = null; ui.maskMode = false; ui.maskFor = null; ui.scoutMode = false; ui.layMode = false; ui.deploySel = null;
        render();
        if (ui.setupsOpen && keyboard) $('[data-setup-new]')?.focus({ preventScroll: true });
        return;
      case 'setup-save': {
        const g = game();
        if (!g || g.phase !== 'deploy') return render();
        const list = namedSetups(g).slice(), name = setupName($('[data-setup-new]')?.value) || `Setup ${list.length + 1}`;
        const entry = Object.assign({ name }, formationNow(g)), at = list.findIndex(x => x.name === name);
        if (at >= 0) list[at] = entry; else list.push(entry);
        storeNamed(g, list);
        say(`Setup saved: ${name}.`); SND.play('ui-confirm');
        return render();
      }
      case 'setup-use': {
        const g = game(), x = g && g.phase === 'deploy' ? namedSetups(g)[+id] : null;
        if (!x) return render();
        const done = !formationShown(g, x) && applyFormation(x);
        ui.deploySel = null;
        say(done ? `Your pieces stand as in ${x.name}.` : `Your pieces already stand as in ${x.name}.`);
        if (done) SND.play('arr-shuffle');
        return render();
      }
      case 'setup-rename':
        ui.setupRename = +id;
        render();
        $(`[data-setup-rename="${+id}"]`)?.focus({ preventScroll: true });
        return;
      case 'setup-rename-ok': {
        const g = game(), list = namedSetups(g).slice(), i = +id, x = list[i];
        const name = setupName($(`[data-setup-rename="${i}"]`)?.value);
        if (x && name && !list.some((y, j) => j !== i && y.name === name)) { list[i] = Object.assign({}, x, { name }); storeNamed(g, list); }
        ui.setupRename = null;
        return render();
      }
      case 'setup-delete': {
        const g = game(), list = namedSetups(g).slice();
        if (list[+id]) { const gone = list.splice(+id, 1)[0]; storeNamed(g, list); say(`Setup deleted: ${gone.name}.`); }
        ui.setupRename = null;
        return render();
      }
      case 'maskmode': ui.maskMode = !ui.maskMode; ui.maskFor = null; ui.benchSel = null; ui.scoutMode = false; return render();
      case 'mask': { const g = game(); if (ui.maskFor) Engine.setMask(g, ui.maskFor, id || null); SND.play(id ? 'arr-mask-on' : 'arr-mask-off'); return render(); }
      case 'bench': ui.benchSel = ui.benchSel === id ? null : id; ui.maskMode = false; if (ui.benchSel) SND.play('arr-pick'); return render();
      case 'start': ui.rules = null; ui.scoutMode = false; return beginFight(keyboard);
      case 'arrange-unit': return arrangeUnit(id, keyboard);
      case 'lu': {
        const uid = lineupToggle(id);
        if (keyboard) { ui.kbd = true; ui.luCur = lineupCursorAt(lineupRows(), uid); }
        render();
        if (keyboard) focusLineupChip(uid);
        return;
      }
      case 'lineup-save': case 'lineup-switch': {
        const arranged = !inLineup();
        if (arranged && !Run.editLineup(run)) return;
        const why = act === 'lineup-save' ? Run.saveAlternate(run) : Run.switchLineup(run);
        if (arranged) {
          if (why || act === 'lineup-save') delete run.fight.stage;
          else arrangeFight();
        }
        if (why) say(why, 'bad');
        else {
          preview = null;
          ui.luSel = null;
          say(act === 'lineup-save' ? 'Alternate lineup saved.' : 'Lineups switched.');
        }
        render();
        if (keyboard) $(`[data-act="${act}"]`)?.focus({ preventScroll: true });
        return;
      }
      case 'lineup-cancel': return cancelLineup();
      case 'lock':
        arrangeFight(); SND.play('arr-lock'); render();
        if (keyboard) $('[data-act="start"]')?.focus({ preventScroll: true });
        return;
      // Battle
      case 'result': ui.showEnd = true; return render();
      case 'board': if (ui.reckon) ui.reckon.done = true; ui.showEnd = false; return render();
      case 'continue-fight':
        // The Reckoning: the first press while it counts shows the whole count; the next goes on.
        if (reckonBusy()) return doneReckon(ui.reckon);
        if (run.mode === 'quick') return quick(run.presetId);
        // The Vault Keeps Both: the second master's fight is already set, its lineup to arrange.
        ui = fresh(); if (inLineup()) arrangeFight(); return render();
      // Screens
      case 'reward': {
        const [i, sub] = id === '' ? [null, null] : String(id).split('.').map(Number);
        const pend = run.pending, card = i == null ? null : pend && pend.options && pend.options[i], vet = !!(pend && pend.veteranChoice), silver0 = run.silver;
        const snd = card ? offerSound(Run.choiceOf(card, Number.isFinite(sub) ? sub : null)) : null;
        const t = Run.chooseReward(run, i, Number.isFinite(sub) ? sub : null);
        if (t == null) return render();
        if (run.screen === 'over') recordRunEnd(); ui = fresh(); ui.outcome = t; SND.play(snd || (run.silver > silver0 ? 'grow-silver' : 'ui-confirm'));
        if (!vet && run.pending && run.pending.veteranChoice) setTimeout(() => cheer('exp-army-veteran'), 400);
        return renderPicked(pickedCard());
      }
      case 'stair': {
        const [k, sub] = String(id).split('.');
        const o = run.pending && (k === 'teach' ? run.pending.teach : run.pending.offers && run.pending.offers[+k]), snd = o ? offerSound(Run.choiceOf(o, sub != null ? +sub : null)) : 'ui-confirm';
        const t = Run.stairPick(run, k === 'teach' ? 'teach' : +k, sub != null ? +sub : null);
        if (t) { ui = fresh(); ui.outcome = t; SND.play(snd); }
        return renderPicked(t && pickedCard());
      }
      case 'stair-done': Run.stairDone(run); ui = fresh(); return render();
      case 'study-pick': modal = { kind: 'study', from: id || 'camp' }; hideTip(); return render();
      case 'study-who': modal.uid = id; hideTip(); return render();
      case 'study-back': modal.uid = null; SND.play('ui-back'); return render();
      case 'study': {
        const from = modal && modal.from, uid = modal && modal.uid; modal = null;
        const t = from === 'shop' ? Run.buy(run, 'teach', uid, id) : Run.campStudy(run, uid, id);
        if (t) { if (from !== 'shop') ui = fresh(); ui.outcome = t; SND.play(from === 'shop' ? 'grow-spend' : 'grow-ability'); }
        return render();
      }
      case 'retrain-pick': modal = { kind: 'retrain' }; hideTip(); return render();
      case 'bind-pick': modal = { kind: 'bind' }; hideTip(); return render();
      case 'mention-pick': modal = { kind: 'mention' }; hideTip(); return render();
      case 'mention-vet': modal = { kind: 'mention', vet: id }; hideTip(); return render();
      case 'mention-q': modal = { kind: 'mention', vet: modal && modal.vet, q: id }; hideTip(); return render();
      case 'mention': { const t = Run.mention(run, modal && modal.vet, modal && modal.q, id); modal = null; if (t) ui.outcome = t; return render(); }
      case 'scrap-pick': modal = { kind: 'scrap' }; hideTip(); return render();
      case 'scrap': { const t = Run.scrap(run, id); modal = null; if (t) { ui.outcome = t; SND.play('grow-refund'); } return render(); }
      case 'sell': { const t = Run.sell(run, id); if (t) { ui.outcome = t; SND.play(run.startId === 'burglars' ? 'exp-burg-fence' : 'grow-refund'); } return render(); }
      case 'ground': {
        // On the arranged board the lineup is reopened, the ground changed and the lineup locked again (arrangeFight).
        const arranged = !inLineup();
        if (arranged && !Run.editLineup(run)) return;
        const ok = Run.chooseGround(run);
        if (arranged) { if (ok) arrangeFight(); else delete run.fight.stage; }
        if (ok) { preview = null; SND.play('ui-wheel-step'); }
        return render();
      }
      case 'order': { const g = game(), O = Engine.ORDERS, cur = g.orders && g.orders.player; if (g.mods.player.ordersDealt) return; Engine.deployAction(g, 'player', 'orders', O[(O.indexOf(cur) + 1) % O.length]); run.lastOrder = g.orders.player; SND.play('exp-army-orders'); return render(); }
      case 'laymode': ui.layMode = !ui.layMode; ui.layFrom = null; ui.scoutMode = false; ui.maskMode = false; ui.maskFor = null; ui.deploySel = null; return render();
      case 'couple': { const g = game(); if (g && Engine.deployAction(g, 'player', 'couple', null)) SND.play('exp-works-couple'); return render(); }
      case 'falseKing': { const g = game(), sel = g && ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c); if (sel && Engine.deployAction(g, 'player', 'falseKing', sel.id)) SND.play('arr-relic'); return render(); }
      case 'mirrorBattalion': case 'companyOfOne': case 'centralFurnace': { const g = game(), sel = g && ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c); if (sel && Engine.deployAction(g, 'player', act, sel.id)) SND.play('arr-relic'); return render(); }
      case 'reliquary': {
        const g = game(), sel = g && ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c);
        if (!sel) return render();
        const keys = Engine.reliquaryHeld(g, 'player').concat([null]), pair = Engine.reliquaryOf(g, 'player').pairs.find(x => x.at === sel.id);
        const next = keys[(keys.indexOf(pair ? pair.key : null) + 1) % keys.length];
        if (Engine.deployAction(g, 'player', 'reliquaryFlesh', { at: sel.id, key: next })) SND.play('arr-relic');
        return render();
      }
      case 'parliament': { const g = game(), m = g && g.memo && g.memo.player && g.memo.player.parliament; if (m && m.offers.length) { const cur = m.pick || m.offers[0]; Engine.deployAction(g, 'player', 'parliamentFools', m.offers[(m.offers.indexOf(cur) + 1) % m.offers.length]); SND.play('arr-relic'); } return render(); }
      case 'poachersGlove': { const g = game(), sel = g && ui.deploySel && Engine.pieceAt(g, ui.deploySel.r, ui.deploySel.c); if (sel && Engine.deployAction(g, 'player', 'poachersGlove', sel.id)) SND.play('arr-relic'); return render(); }
      case 'buyoff': {
        const before = snapshot(), ev = Run.useAction(run, 'buyoff', null);
        if (!ev) return render();
        setReport([firedLine(Engine.firedFor(ev, 'player').find(e => e.rule === 'buyoff'), 'Bought: a hidden horror crosses to your side. You do not know what it is.')]);
        SND.play('exp-burg-buy');
        return paceFree(ev, before);
      }
      case 'bind-keep': modal = { kind: 'bind', keep: id }; hideTip(); return render();
      case 'bind': { const t = Run.bind(run, modal && modal.keep, id); modal = null; if (t) { ui.outcome = t; SND.play('exp-order-binding'); } return render(); }
      case 'fit-pick': modal = { kind: 'fit' }; hideTip(); return render();
      case 'fit-who': modal = { kind: 'fit', uid: id }; hideTip(); return render();
      case 'fit': { const t = Run.fit(run, modal && modal.uid, id); if (t) { ui.outcome = t; SND.play('exp-works-workshop'); modal = null; } return render(); }
      case 'trap-fit-pick': modal = { kind: 'trap-fit' }; hideTip(); return render();
      case 'trap-fit-who': modal = { kind: 'trap-fit', uid: id }; hideTip(); return render();
      case 'trap-fit': { const t = Run.trapFit(run, modal && modal.uid, id); if (t) { ui.outcome = t; SND.play('exp-watch-salvage'); modal = null; } return render(); }
      case 'retrain': {
        const before = run.sanity; modal = null;
        const t = Run.campRetrain(run, id);
        if (t) { ui.outcome = t; SND.play(run.sanity < before ? 'san-price' : 'ui-confirm'); render(); floatSanity(run.sanity - before, null, false); return; }
        return render();
      }
      case 'recruit': {
        const o = id === '' ? null : run.pending && run.pending.offers && run.pending.offers[+id], snd = o ? offerSound(o) : 'ui-confirm';
        const t = Run.recruitPick(run, id === '' ? null : +id); ui = fresh(); ui.outcome = t; if (t) SND.play(snd); return renderPicked(t && pickedCard());
      }
      case 'buy-unit': case 'buy-relic': case 'buy-provision': {
        const slot = keyboard ? [...document.querySelectorAll('.shop-stock button[data-act]')].indexOf(el) : -1;
        const t = Run.buy(run, act.slice(4), +id);
        if (t) { ui.outcome = t; SND.play('grow-spend'); }
        renderPicked(t && pickedCard());
        if (t && slot >= 0) {
          const buttons = [...document.querySelectorAll('.shop-stock button[data-act]')];
          const next = buttons.slice(slot + 1).find(b => !b.disabled) || buttons.find(b => !b.disabled) || $('[data-act="leave"]');
          next?.focus();
        }
        return;
      }
      case 'find': { const t = Run.takeFind(run, id === '' ? null : +id); if (t) { ui = fresh(); ui.outcome = t; SND.play(id === '' ? 'ui-confirm' : 'exp-dig-find'); } return renderPicked(t && pickedCard()); }
      case 'service':
        if (id === 'promote') { modal = { kind: 'pick-unit', from: 'shop' }; return render(); }
        if (id === 'teach') { modal = { kind: 'study', from: 'shop' }; return render(); }
        if (id === 'cleanse') { modal = { kind: 'pick-cleanse' }; return render(); }
        { const t = Run.buy(run, id); if (t) { ui.outcome = t; SND.play(id === 'rest' ? 'grow-rest' : 'grow-spend'); if (id === 'rest') floatSanity(C.INN.restore, null, false); } } return render();
      case 'leave': Run.leave(run); ui = fresh(); return render();
      case 'camp-rest': { const n = Run.restAmount(run); const t = Run.campRest(run); ui = fresh(); ui.outcome = t; SND.play('grow-rest'); render(); floatSanity(n, null, false); return; }
      case 'camp-whelp': { const t = Run.campWhelp(run); ui = fresh(); ui.outcome = t; SND.play('exp-kennel-litter'); return render(); }
      case 'eat-pick': modal = { kind: 'eat' }; hideTip(); return render();
      case 'saint-next': {
        const ok = run.army.filter(u => !Run.saintWhy(run, u.uid)).map(u => u.uid);
        if (ok.length) Run.offerToSaint(run, ok[(ok.indexOf(run.saintOffering) + 1) % ok.length]);
        return render();
      }
      case 'saint-none': Run.offerToSaint(run, null); return render();
      case 'eat-relic': modal = { kind: 'eat', relic: id }; hideTip(); return render();
      case 'eat': { const relic = modal && modal.relic; modal = null; const t = relic ? Run.campEat(run, relic, id) : null; if (t) { ui.outcome = t; SND.play('ui-confirm'); } return render(); }
      case 'buy-sanity': { const [w, i] = String(id).split('.'); const t = Run.buy(run, w, +i, undefined, 'sanity'); if (t) { ui.outcome = t; SND.play('san-price'); } return renderPicked(t && pickedCard()); }
      case 'pick-unit': modal = { kind: 'pick-unit', from: id }; return render();
      case 'promote': {
        const from = modal && modal.from; modal = null;
        const [uid, to] = String(id).split(':');
        const t = from === 'camp' ? Run.campTrain(run, uid, to || undefined) : Run.buy(run, 'promote', uid, to || undefined);
        if (t) { if (from === 'camp') ui = fresh(); ui.outcome = t; SND.play('grow-rank'); }
        return render();
      }
      case 'dismiss-pick': modal = { kind: 'dismiss' }; hideTip(); return render();
      case 'page-prev': case 'page-next': if (modal) modal.page = Math.max(0, (modal.page | 0) + (act === 'page-next' ? 1 : -1)); SND.play('ui-page'); hideTip(); return render();
      case 'dismiss-ask': modal = { kind: 'dismiss', uid: id, picked: !!(modal && modal.kind === 'dismiss') }; hideTip(); return render();
      case 'dismiss-yes': {
        const t = modal && Run.dismiss(run, modal.uid);
        modal = null;
        if (t) { ui.dismissed = t; SND.play('grow-dismiss'); }
        return render();
      }
      case 'cleanse': modal = null; { const t = Run.buy(run, 'cleanse', id); if (t) { ui.outcome = t; SND.play('grow-spend'); } } return render();
      case 'event': { const before = run.sanity; Run.eventChoose(run, +id); render(); if (run.sanity !== before) floatSanity(run.sanity - before); return; }
      case 'event-done': Run.eventDone(run); if (run.screen === 'over') recordRunEnd(); ui = fresh(); return render();
    }
  }

  function resumeFight() {
    const g = run && run.fight && run.fight.game;
    // A fight loaded on the horrors' turn: a moment to see the board before they move (not an event's presentation).
    if (g && g.phase === 'battle' && g.turn === 'enemy') { ui.busy = true; const t = ++fightToken; horrorsThink(t, 150 * animK()); }
  }

  /* ---------- Keyboard and mouse: every action both ways ---------- */
  function switchTab(to) {
    const view = armyView();
    if (to === 'army') {
      view.boardFocus = document.activeElement?.matches('.board');
      view.gameScroll = window.scrollY;
      view.rails = ['you', 'foe'].map(side => $(`.armycol.${side}`)?.scrollTop || 0);
    } else {
      view.scroll = window.scrollY;
    }
    tab = to;
    hideTip();
    render(false);
    if (to === 'army') {
      window.scrollTo(0, view.scroll);
      const control = view.control && $(`.army-view [data-unit="${CSS.escape(view.control)}"]`);
      (control || $('.army-top h2'))?.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, view.gameScroll || 0);
      if (boardShown()) {
        ['you', 'foe'].forEach((side, i) => { $(`.armycol.${side}`).scrollTop = view.rails?.[i] || 0; });
        if (view.boardFocus && !inLineup()) return focusBoard();
        if (inLineup() && ui.luCur) return focusLineupChip(luCursorUid());
      }
      $('[data-act="tab"][data-id="army"]')?.focus({ preventScroll: true });
    }
  }
  function cancelAll() {
    if (ui.notePad) { ui.notePad = null; return; }
    if (modal) { modal = null; return; }
    if (tab === 'army') { tab = 'game'; return; }
    ui.sel = null; ui.deploySel = null; ui.sleightMode = false; ui.sleightFirst = null; ui.prodMode = false; ui.prodBy = null; ui.tradeMode = false; ui.tradeA = null; ui.tradeB = null; ui.maskMode = false; ui.maskFor = null; ui.benchSel = null; ui.luSel = null;
    ui.scoutMode = false; ui.surveyMode = false; ui.dispatchMode = false; ui.fortifyMode = false; ui.fortifyBy = null; ui.sigMode = null; ui.sigBy = null; ui.layMode = false; ui.layFrom = null;
    ui.pairMode = null; ui.pairBy = null; ui.earthMode = false; ui.earthFrom = null;
    ui.keepSel = null; ui.route = null;   // Interaction: a cancel lets the kept soldier and its route go
    ui.queued = null;   // Presentation pace: and a move queued while the board was not yours
    ui.setupsOpen = false; ui.setupRename = null;   // the Setups panel (B) closes too, its name box with it
  }

  // Keys for buttons, by what they do. Lists of choices are numbered 1 to 9, then 0.
  const FIXED_KEYS = {
    begin: 'Enter', continue: 'C', starts: 'N', quick: 'Q', howto: 'H', menu: 'M', tab: 'P', 'tab-back': 'Escape', shuffle: 'R', maskmode: 'G', start: 'F', lock: 'R', 'lineup-cancel': 'Escape',
    'read-ask': 'R', 'expedition-details': 'I', 'terror-go': 'Enter',
    'settle-pacts': 'Enter', 'wake-ok': 'Enter', 'camp-whelp': 'W', 'stair-done': 'X', 'study-back': 'B', 'report-more': 'L', rulesin: 'T', 'continue-fight': 'Enter', board: 'B', result: 'B', 'event-done': 'Enter', leave: 'X',
    close: 'Escape', 'note-close': 'Escape', abandon: 'A', 'abandon-yes': 'Y', 'dismiss-yes': 'Y', 'dismiss-pick': 'D', 'page-prev': '[', 'page-next': ']',
  };
  const NUMBERED = ['setup-use', 'admit', 'night-change', 'night-who', 'night-apply', 'break-pact', 'trade-ordeal', 'read-buy', 'read-pay', 'read-draft', 'read-mut', 'read-mut-who', 'read-recruit', 'boon', 'boon-mut', 'boon-who', 'boon-take', 'boon-pick', 'witness-choose', 'witness-name', 'rite-pick', 'rite-read', 'cut-pick', 'cut', 'node', 'begin', 'reward', 'find', 'recruit', 'stair', 'buy-unit', 'buy-relic', 'buy-provision', 'service', 'camp-rest', 'pick-unit', 'study-pick', 'retrain-pick', 'bind-pick', 'fit-pick', 'bind-keep', 'bind', 'mention-pick', 'mention-vet', 'mention-q', 'mention', 'fit-who', 'fit', 'scrap-pick', 'scrap', 'sell', 'event', 'mask', 'bench', 'promote', 'study-who', 'study', 'retrain', 'cleanse', 'dismiss-ask'];
  // Past ten, a list goes on in letters that nothing else on the screen holds (a roster of twenty, say).
  const MORE_KEYS = 'ZXVUIKJEBQYOLTGRCHFPM'.split('');   // never W, A, S, D or N, which walk the board
  const KEY_LABEL = { Enter: '↵', Escape: 'Esc', ArrowLeft: '←', ArrowRight: '→' };
  function keyFor(el) {
    const act = el.dataset.act, id = el.dataset.id;
    if (el.dataset.k) return el.dataset.k;   // an action's own key (Engine.ACTIONS), set where it is drawn
    if (act === 'terror-pick') return id;
    if (act === 'wheel') return id === '-1' ? 'ArrowLeft' : 'ArrowRight';
    if ((act === 'reward' || act === 'recruit' || act === 'find') && id === '') return 'X';
    if (act === 'title') return page === 'starts' ? 'X' : 'T';
    return FIXED_KEYS[act] || null;
  }
  // The screen keeps its keys while the note pad is open (so nothing on it moves); a dialog takes them all.
  function assignKeys() {
    if ($('#modal')) return assignKeysIn($('#modal'));
    assignKeysIn($('#screen'));
    if ($('#notepad')) assignKeysIn($('#notepad'));
  }
  function assignKeysIn(scope) {
    if (!scope) return;
    // Two buttons that do the same thing (the bar's Continue and the end card's) both show the key.
    const used = new Map();
    const els = [...scope.querySelectorAll('[data-act]')];
    const fixed = new Set(els.map(keyFor).filter(Boolean));
    const spare = MORE_KEYS.filter(k => !fixed.has(k));
    let n = 0;
    for (const el of els) {
      const act = el.dataset.act;
      if (act === 'cell' || act === 'rim' || act === 'relic' || act === 'lu' || act === 'arrange-unit') continue;   // the board's squares and the lineup's chips go by the arrows
      let key = keyFor(el);
      // A trader's stock keeps its shortcuts after a sale or a change in your silver.
      if (!key && NUMBERED.indexOf(act) >= 0 && (!el.disabled || el.closest('.shop-stock')) && !((act === 'reward' || act === 'recruit' || act === 'find') && el.dataset.id === '')) key = n < 10 ? String((++n) % 10) : (n++, spare.shift() || null);
      if (!key || el.disabled && el.closest('.shop-stock')) continue;
      // A chosen soldier's plate (data-act="prod" data-id="prod") is the same control as the action's own button.
      const same = `${act}:${el.dataset.id && el.dataset.id !== act ? el.dataset.id : ''}`;
      if (used.has(key) && used.get(key) !== same) continue;
      used.set(key, same);
      if (el.dataset.key !== key) el.dataset.key = key;
      if (!el.querySelector('.hk')) {
        const k = document.createElement('kbd');
        k.className = 'hk'; k.textContent = KEY_LABEL[key] || key;
        el.append(k);
      }
    }
  }

  const boardShown = () => page === 'run' && run && (ui.lastFight || run.screen === 'fight') && !modal && tab === 'game';
  function paintQuickMove(cell, ghost) {
    const board = $('.board');
    if (!board) return;
    board.querySelectorAll('.quick-to, .quick-from').forEach(el => el.classList.remove('quick-to', 'quick-from'));
    board.querySelector('.quick-ghost')?.remove();
    if (!cell) return;
    const move = quickMoveAt(+cell.dataset.r, +cell.dataset.c);
    if (!move) return;
    const from = byId(move.pieceId), source = from && findTip(`cell:${from.r}:${from.c}`);
    cell.classList.add('quick-to');
    source?.classList.add('quick-from');
    const sprite = ghost && source?.querySelector('.piece .spr');
    if (sprite) {
      const image = document.createElement('span');
      image.className = 'quick-ghost';
      image.setAttribute('aria-hidden', 'true');
      image.append(sprite.cloneNode(true));
      cell.append(image);
    }
  }
  function paintBoardCursor() {
    const board = $('.board');
    if (!board) return;
    board.querySelector('.kbd-cursor')?.classList.remove('kbd-cursor');
    const cell = ui.kbd && ui.cursor && findTip(`cell:${ui.cursor.r}:${ui.cursor.c}`);
    if (cell) {
      cell.classList.add('kbd-cursor');
      board.setAttribute('aria-activedescendant', cell.id);
    } else board.removeAttribute('aria-activedescendant');
    paintQuickMove(cell, false);
  }
  let cursorFrame = 0;
  function queueCursorTip() {
    if (!cursorFrame) cursorFrame = requestAnimationFrame(() => { cursorFrame = 0; refreshTip(); });
  }
  function focusBoard() {
    const board = $('.board');
    if (board && board !== document.activeElement) board.focus({ preventScroll: true });
  }
  function moveCursor(dr, dc) {
    const g = game();
    if (!ui.cursor) {
      const mine = g.pieces.find(p => p.owner === 'player' && p.alive && p.type !== 'banner') || { r: g.rows - 1, c: 0 };
      ui.cursor = { r: mine.r, c: mine.c };
    } else {
      const rim = ui.sigMode === 'burrow';
      let r = ui.cursor.r + dr, c = ui.cursor.c + dc;
      r = Math.max(rim ? -1 : 0, Math.min(rim ? g.rows : g.rows - 1, r));
      c = Math.max(rim ? -1 : 0, Math.min(rim ? g.cols : g.cols - 1, c));
      if ((r < 0 || r >= g.rows) && (c < 0 || c >= g.cols)) { ui.kbd = true; render(); return; }
      ui.cursor = { r, c };
    }
    ui.kbd = true;
    const p = Engine.pieceAt(g, ui.cursor.r, ui.cursor.c);
    if (p && !ui.maskMode) ui.inspect = p.id;
    focusBoard();
    if (ui.sigMode === 'burrow') return render();
    paintBoardCursor();
    queueCursorTip();
  }
  // N: the next of your pieces that can move, in reading order.
  function nextPiece(dir) {
    const g = game();
    if (!g || g.phase !== 'battle' || ui.busy || g.turn !== 'player' || ui.lastFight) return;
    const list = g.pieces.filter(p => p.owner === 'player' && p.alive && Engine.movesFor(g, p).length).sort((a, b) => a.r - b.r || a.c - b.c);
    if (!list.length) return;
    const i = list.findIndex(p => p.id === ui.sel);
    const p = list[(i + dir + list.length) % list.length];
    choose(p.id); ui.inspect = p.id; ui.cursor = { r: p.r, c: p.c }; ui.kbd = true;
    SND.play('brd-select');
    renderBattleSelection();
    focusBoard();
  }
  const ARROWS = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], w: [-1, 0], s: [1, 0], a: [0, -1], d: [0, 1], W: [-1, 0], S: [1, 0], A: [0, -1], D: [0, 1] };
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target;
    const typing = t && (t.tagName === 'SELECT' || t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    if (e.key === 'Escape') {
      e.preventDefault(); hideTip();
      if (modal && !ui.notePad) return closeModal();
      if (!ui.notePad && $('#fight-action-extra:not([hidden])')) {
        ui.fightActionsOpen = false;
        render(false);
        return $('[data-act="fight-actions"]')?.focus({ preventScroll: true });
      }
      if (tab === 'army' && !ui.notePad) return switchTab('game');
      if (page === 'starts') return toTitle();
      if (boardShown() && inLineup() && run.fight.game) return cancelLineup();
      // The Setups panel closes, and the keys go back to the screen: the focus leaves its name box for the Setups button.
      const setups = !!ui.setupsOpen;
      cancelAll(); render();
      if (setups) $('[data-act="setups"]')?.focus({ preventScroll: true });
      return;
    }
    if (fightInspector() && e.key === 'Tab') {
      e.preventDefault();
      const controls = [...document.querySelectorAll('#modal [data-inspect-piece] > summary, #modal [data-act="close"]')];
      const at = controls.indexOf(t);
      const next = at < 0 ? (e.shiftKey ? controls.length - 1 : 0) : (at + (e.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[next]?.focus();
      return;
    }
    // A setup's name: Enter saves it (or the new name of one being renamed).
    if (typing && e.key === 'Enter' && t.matches('[data-setup-new], [data-setup-rename]')) {
      e.preventDefault();
      return t.matches('[data-setup-new]') ? onAct('setup-save', '', t, true) : onAct('setup-rename-ok', t.dataset.setupRename, t, true);
    }
    if (typing) return;
    SND.unlock();
    // The lineup step: the arrows walk the chips (the lineup's row and the bench's), Enter or Space moves one across.
    if (boardShown() && (inLineup() || (Run.canEditLineup(run) && t.closest('.lu-chip')))) {
      if (ARROWS[e.key]) { e.preventDefault(); moveLuCursor(...ARROWS[e.key], t.closest('.lu-chip')?.dataset.id); return; }
      const onBtn = t && t.tagName === 'BUTTON';   // a focused button (a chip reached by Tab) is pressed by the browser
      if (inLineup() && (e.key === 'Enter' || e.key === ' ') && !onBtn && ui.kbd && luCursorUid()) { e.preventDefault(); return onAct('lu', luCursorUid(), null, true); }
    }
    // The expedition wheel turns on the left and right arrows (or A and D).
    if (modal && modal.kind === 'terror' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault();
      const open = Run.terrorOpen(meta, modal.id), dir = e.key === 'ArrowDown' ? 1 : -1;
      modal.pick = Math.max(0, Math.min(open, (modal.pick | 0) + dir));
      SND.play('ui-press'); render(); return;
    }
    if (page === 'starts' && !modal && ARROWS[e.key] && ARROWS[e.key][1]) { e.preventDefault(); turnWheel(ARROWS[e.key][1]); return; }
    if (!modal && t?.matches('.map [data-act="node"]') && ['ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      stepMapFocus(t, ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
      return;
    }
    if (boardShown() && ARROWS[e.key]) { e.preventDefault(); moveCursor(...ARROWS[e.key]); return; }
    if (boardShown() && (e.key === 'n' || e.key === 'N')) { e.preventDefault(); nextPiece(e.shiftKey ? -1 : 1); return; }
    // On the note pad: a rank, T, B or ? tags the horror at once.
    if (ui.notePad && e.key.length === 1) { const t = noteKey(e.key.toUpperCase()); if (t) { e.preventDefault(); return onAct('note-tag', t); } }
    // K: a note on the hidden horror under the cursor.
    if (boardShown() && !ui.notePad && (e.key === 'k' || e.key === 'K') && ui.cursor) { const q = Engine.pieceAt(game(), ui.cursor.r, ui.cursor.c); if (openNote(q)) { e.preventDefault(); return; } }
    const onButton = t && t.tagName === 'BUTTON';
    // A master's banner holds the fight until it is read: Enter or Space goes on.
    if (ui.woke && boardShown() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); wakeDone(); return; }
    if (e.key === 'Enter' || e.key === ' ') {
      if (onButton) return;   // the browser presses the focused button
      if (boardShown() && ui.kbd && ui.cursor && !(ui.lastFight && ui.showEnd)) { e.preventDefault(); onCell(ui.cursor.r, ui.cursor.c); return; }
      if (e.key === ' ') return;
    }
    const key = e.key.length === 1 ? e.key.toUpperCase() : e.key;
    const scope = $('#modal') || $('#notepad') || $('#screen');
    const el = scope && scope.querySelector(`[data-key="${CSS.escape(key)}"]`);
    if (el && !el.disabled) { e.preventDefault(); el.click(); }
  }

  function bind() {
    const live = document.createElement('div');
    live.id = 'fight-status'; live.className = 'sr'; live.setAttribute('role', 'status');
    const guidance = live.cloneNode(false);
    guidance.id = 'fight-guidance-live';
    document.body.append(live, guidance);
    let tapDetails = 0;
    // Browsers block audio until a gesture; any tap on the page unlocks SFX and title ambience.
    document.addEventListener('pointerdown', () => SND.unlock(), { passive: true });
    document.addEventListener('click', e => {
      const tap = ++tapDetails;
      if (pressed) { pressed = false; e.preventDefault(); return; }   // the click that ends a long press
      if (e.target.id === 'modal') return closeModal();   // a click outside a dialog closes it
      if (ui.notePad && !e.target.closest('#notepad')) { ui.notePad = null; return render(); }   // a click outside the pad only closes it
      if (tipFrom && tipFrom.src === 'pin' && !e.target.closest('.report')) hideTip();   // the report's list closes
      const keyword = e.target.closest('.ability-key');
      if (keyword) { e.preventDefault(); if (!canHover && abilityFrom === keyword) hideAbility(); else showAbility(keyword); return; }
      hideAbility();
      if (tapTip(e)) return;
      const el = e.target.closest('[data-act]');
      const locked = !el && e.target.closest('[aria-disabled="true"]');
      if (locked) cheer(locked.closest('.map') ? 'map-locked' : 'ui-refuse');
      if (!el || el.disabled) return;
      if (el.dataset.act !== 'cell') return onAct(el.dataset.act, el.dataset.id, el, e.detail === 0);
      ui.cursor = { r: +el.dataset.r, c: +el.dataset.c }; ui.kbd = false;
      // On a touch screen there is no pointing: a tap that looks at a piece (rather than moving one) shows its card.
      ui.inspect = null;
      onAct('cell', null, el);
      if (!canHover && ui.inspect) {
        const cursor = ui.cursor, inspect = ui.inspect;
        // Paint the selection first. The detail card then measures the updated board and places itself.
        requestAnimationFrame(() => setTimeout(() => {
          if (tap !== tapDetails || ui.cursor !== cursor || ui.inspect !== inspect || ui.scene || !boardShown()) return;
          const cell = findTip(`cell:${cursor.r}:${cursor.c}`);
          if (cell) showTip(cell, 'tap');
        }, 0));
      }
    });
    document.addEventListener('change', e => {
      if (e.target.matches('[data-reserve-lead]')) {
        if (Run.setReserveLead(run, e.target.value)) {
          preview = null;
          saveRun();
        }
        return;
      }
      const k = e.target.dataset && e.target.dataset.set;
      if (!k) return;
      settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
      SND.muted = !settings.sound;
      if (e.target.type === 'checkbox') SND.play('ui-toggle', { on: e.target.checked });
      SND.musicOn = settings.music !== false;
      SND.setMenu(page !== 'run');   // the menu loop plays on every page before a descent
      SND.refresh();
      saveSettings();
      render();
    });
    let latestPoint, tiltFrame = 0;
    document.addEventListener('pointermove', e => {
      if (!hotCard && !e.target.closest?.('.card.offer')) return;
      latestPoint = e;
      if (!tiltFrame) tiltFrame = requestAnimationFrame(() => { tiltFrame = 0; tiltCard(latestPoint); });
    }, { passive: true });
    document.addEventListener('animationend', e => {
      if (e.animationName === 'slide') {
        e.target.classList.remove('slide');
        e.target.closest('.cell')?.classList.remove('sliding');
        if (e.target === ui.slide?.sprite) landedSprite = e.target;
      }
    });
    // Keep a skip gesture from landing on a different control when the scene redraws during the press.
    let clashPress = null;
    document.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      clashPress = null;
      // Presentation pace: outside a clash, a press while the board is not yours skips the rest of the presentation and
      // still goes where it was aimed (a piece looked at, a soldier and a square queued, a menu opened).
      if (!ui.scene) {
        // The Reckoning: a press anywhere but on a control shows the whole count (Continue's own press does, in onAct).
        if (reckonBusy() && !e.target.closest('[data-act]')) doneReckon(ui.reckon);
        skipPresentation(); return;
      }
      const cell = e.target.closest('.board .cell');
      clashPress = { pointer: e.pointerId, cell, fight: game(), scene: ui.scene };
      e.stopPropagation(); e.preventDefault();
      skipPresentation();
    }, true);
    document.addEventListener('pointercancel', e => {
      if (clashPress?.pointer === e.pointerId) clashPress = null;
    }, true);
    document.addEventListener('click', e => {
      const press = e.detail && clashPress?.pointer === e.pointerId ? clashPress : null;
      if (!press && !ui.scene) return;
      clashPress = null;
      e.stopPropagation(); e.preventDefault();
      skipPresentation();
      // A press on a friendly piece can select it as the turn returns. Never replay a move or a button action.
      if (!press?.cell || e.target.closest('.board .cell') !== press.cell) return;
      press.scene.then(() => {
        const g = game(), { cell } = press;
        // Presentation pace: the horrors' turn goes on after the clash: the press queues as any press then does.
        if (g === press.fight && cell.isConnected && boardShown() && !ui.woke && g.phase === 'battle' && !fightReady(g)) {
          queueClick(g, +cell.dataset.r, +cell.dataset.c, Engine.pieceAt(g, +cell.dataset.r, +cell.dataset.c));
          return renderBattleSelection();
        }
        if (g !== press.fight || !cell.isConnected || !boardShown() || ui.busy || ui.woke || g.phase !== 'battle' || g.turn !== 'player') return;
        if (ui.prodMode || ui.surveyMode || ui.dispatchMode || ui.tradeMode || ui.sleightMode || ui.sigMode || ui.fortifyMode || ui.pairMode) return;
        const r = +cell.dataset.r, c = +cell.dataset.c, q = Engine.pieceAt(g, r, c);
        // The pressed piece wins over a kept one; pressed on the kept one itself, it stays chosen.
        if (q?.owner !== 'player' || ui.sel === q.id) return;
        ui.cursor = { r, c }; ui.kbd = false;
        onCell(r, c);
      });
    }, true);
    const clashKeys = new Set();
    document.addEventListener('keydown', e => {
      const key = e.code || e.key;
      // Presentation pace: outside a clash, a key while the board is not yours skips the rest of the presentation and
      // still does what it does (the cursor, a soldier and a square queued with Enter, Fight rules).
      // A key that is a control's (Fight rules T, the menu, How to play) only does that: looking is not skipping.
      if (!ui.scene && !clashKeys.has(key)) {
        if (!e.repeat && !e.target.closest?.('input, textarea, select') && !commandKey(e)) {
          // The Reckoning: any key but a control's shows the whole count (Enter is Continue's, and its first press does).
          if (reckonBusy() && ['Shift', 'Control', 'Alt', 'Meta', 'Tab'].indexOf(e.key) < 0) doneReckon(ui.reckon);
          skipPresentation();
        }
        return;
      }
      // During a clash a key skips it; one that opens something to read (Fight rules, How to play, the menu, the
      // report) also opens it, as the clash ends. Any other is held, so nothing acts on the board as it stood.
      if (!clashKeys.has(key) && !e.repeat && commandKey(e, true)) {
        e.stopPropagation(); e.preventDefault();
        const k = e.key.length === 1 ? e.key.toUpperCase() : e.key, scope = $('#modal') || $('#notepad') || $('#screen');
        const el = scope.querySelector(`[data-key="${CSS.escape(k)}"]`);
        onAct(el.dataset.act, el.dataset.id, el, true);   // opened now; drawn as the clash ends
        skipPresentation();
        return;
      }
      clashKeys.add(key);
      e.stopPropagation(); e.preventDefault();
      skipPresentation();
    }, true);
    document.addEventListener('keyup', e => clashKeys.delete(e.code || e.key), true);
    window.addEventListener('blur', () => clashKeys.clear());
    document.addEventListener('contextmenu', e => {
      if (!ui.scene) return;
      e.stopPropagation(); e.preventDefault(); skipPresentation();
    }, true);
    document.addEventListener('keydown', onKey);
    bindWheelDrag();
    bindTips();
    // Right-click on a hidden horror opens your note on it; anywhere else on the board it cancels whatever is half
    // done, as Escape does. A long press (touch) on a hidden horror opens the note too.
    const cellPiece = el => { const c = el && el.closest('.cell'); return c && game() ? Engine.pieceAt(game(), +c.dataset.r, +c.dataset.c) : null; };
    document.addEventListener('contextmenu', e => {
      if (!e.target.closest('.board')) return;
      e.preventDefault();
      if (openNote(cellPiece(e.target))) return;
      cancelAll();
      render();
    });
    let pressT = 0, pressed = false;
    // The click a long press or a drag ends with is eaten; if none comes (the pointer left the square), the flag lapses.
    const eatClick = () => { pressed = true; setTimeout(() => { pressed = false; }, 0); };
    document.addEventListener('pointerdown', e => {
      clearTimeout(pressT);
      if (e.button === 0) dragStart(e);
      if (e.pointerType === 'mouse') return;
      const q = cellPiece(e.target);
      if (!noteable(q)) return;
      pressT = setTimeout(() => { eatClick(); openNote(q); }, 450);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointermove']) document.addEventListener(ev, e => { if (ev !== 'pointermove' || Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressT); });

    /* Drag a piece of yours onto a square: a move (or an attack) in one gesture, or in setup a swap. The squares it
     * may go to are lit while it is carried, as when it is chosen; dropped anywhere else, it stays chosen. */
    let drag = null;
    function dragStart(e) {
      const g = game(), c = e.target.closest && e.target.closest('.cell');
      if (!e.isPrimary || drag || !g || !c || ui.lastFight || ui.woke || modal || ui.notePad || inLineup()) return;
      const p = Engine.pieceAt(g, +c.dataset.r, +c.dataset.c);
      if (!p || p.owner !== 'player') return;
      const battle = g.phase === 'battle' && g.turn === 'player' && !ui.busy && !ui.prodMode && !ui.tradeMode && !ui.sleightMode && !ui.sigMode && !ui.pairMode && Engine.movesFor(g, p).length;
      const setup = g.phase === 'deploy' && !ui.maskMode;
      if (!battle && !setup) return;
      const cr = c.getBoundingClientRect();
      drag = { pointer: e.pointerId, board: c.closest('.board'), x: e.clientX, y: e.clientY,
        r: p.r, c: p.c, id: p.id, on: false, setup, size: cr.width, cx: cr.left + cr.width / 2, cy: cr.top + cr.height / 2 };
    }
    function clearDrag() {
      const d = drag;
      drag = null;
      if (!d?.on) return;
      $('#dragghost')?.remove();
      ui.dragId = null;
      if (d.board.hasPointerCapture(d.pointer)) d.board.releasePointerCapture(d.pointer);
      return d;
    }
    document.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      if (!drag.on) {
        if (Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 8) return;
        drag.on = true; hideTip();
        if (e.pointerType === 'mouse') drag.board.setPointerCapture(e.pointerId);
        if (drag.setup) ui.deploySel = { r: drag.r, c: drag.c }; else choose(drag.id);
        ui.dragId = drag.id;
        render();
        const src = document.querySelector(`.cell[data-r="${drag.r}"][data-c="${drag.c}"] .piece`);
        const gh = document.createElement('div');
        gh.id = 'dragghost'; gh.className = (src ? src.className : 'piece you').replace(/\b(carried|selected|arrive|slide|flip)\b/g, '') + ' ghost';
        gh.innerHTML = src ? src.innerHTML : '';
        gh.style.width = gh.style.height = drag.size + 'px'; gh.style.setProperty('--cell', drag.size + 'px');
        document.body.append(gh);
      }
      const gh = $('#dragghost');
      if (gh) gh.style.transform = `translate(${Math.round(e.clientX - drag.size / 2)}px, ${Math.round(e.clientY - drag.size / 2)}px)`;
      e.preventDefault();
    });
    document.addEventListener('pointerup', e => {
      if (!drag || e.pointerId !== drag.pointer) return;
      const d = clearDrag();
      if (!d) return;
      eatClick();
      const g = game();
      if (!g || !d.board.isConnected || !boardShown() || ui.woke || ui.lastFight) return render();
      if (d.setup ? g.phase !== 'deploy' : g.phase !== 'battle' || g.turn !== 'player' || ui.busy) return render();
      const at = document.elementFromPoint(e.clientX, e.clientY), c = at && at.closest('.board .cell');
      if (d.setup) {
        if (c) {
          const r = +c.dataset.r, cc = +c.dataset.c;
          if (Engine.swapInZone(g, 'player', { r: d.r, c: d.c }, { r, c: cc })) { ui.deploySel = null; SND.play('arr-deploy-swap'); }
        }
        return render();
      }
      // Dropped on a square it can reach, it goes there; dropped anywhere else, it goes the way it was thrown.
      const p = byId(d.id), moves = p ? Engine.movesFor(g, p) : [];
      const mv = (c && moveAt(moves, +c.dataset.r, +c.dataset.c)) || aimedMove(moves, d, e);
      if (mv) return playerMove(mv);
      render();
    });
    /* The move a drag points at: the pointer's offset from the piece's square, in squares, against each legal
     * move's. A drag shorter than a third of a square points nowhere; a move more than about 40 degrees off the
     * drag's line is not meant; of the rest, the one whose square is nearest where the pointer let go. */
    function aimedMove(moves, d, e) {
      const vx = (e.clientX - d.cx) / d.size, vy = (e.clientY - d.cy) / d.size, len = Math.hypot(vx, vy);
      if (len < 0.34) return null;
      let best = null, bestD = Infinity;
      for (const m of moves) {
        const ux = m.c - d.c, uy = m.r - d.r, ul = Math.hypot(ux, uy);
        if (!ul || (vx * ux + vy * uy) / (len * ul) < 0.76) continue;
        const dist = Math.hypot(vx - ux, vy - uy);
        if (dist < bestD) { best = m; bestD = dist; }
      }
      return best && moveAt(moves, best.r, best.c);
    }
    document.addEventListener('pointercancel', e => { if (e.pointerId === drag?.pointer && clearDrag()) render(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') clearDrag(); }, true);
    window.addEventListener('blur', () => { if (clearDrag()) render(); });

    /* One click: pointing at an empty square only one of your pieces can step to shows which piece will go (its
     * brackets) and where (the move mark), before you click. */
    document.addEventListener('mouseover', e => {
      const cell = e.target.closest?.('.board .cell');
      if (cell === e.relatedTarget?.closest?.('.board .cell')) return;
      paintQuickMove(drag ? null : cell, true);
    });
    // Two-frame idle animation for sprites that have a second frame, and the water.
    if (!reduced) {
      // (Each holds still while the horrors think: holdIdle.)
      setInterval(() => { if (!document.hidden && animK() && !idleHeld) document.body.classList.toggle('frame2'); }, 650);
      setInterval(() => { if (!document.hidden && animK() && !travelling && $('.map canvas.paths')) { pathPhase = (pathPhase + 5) % 6; drawPaths(); } }, 220);
      // The hidden horrors blink one at a time, each on its own moment, so they never read as a row of clones.
      setInterval(() => {
        if (document.hidden || !animK() || idleHeld) return;
        const all = document.querySelectorAll('.spr.f1.blinker');
        if (!all.length || Math.random() < .35) return;
        const el = all[Math.floor(Math.random() * all.length)].parentElement;
        el.classList.add('blink'); setTimeout(() => el.classList.remove('blink'), 170);
      }, 420);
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
      if (document.hidden || !animK() || idleHeld) return;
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
    el.style.setProperty('--fog-art', `url(${cv.toDataURL()})`);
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
