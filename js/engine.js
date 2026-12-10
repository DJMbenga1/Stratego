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
  // The rules themselves live in js/rules.js: in Node it is required here; in the browser it is the next script.
  // The combat rules (js/combat.js: coordinated turns, Probe, supported attacks...) install the same way, after the
  // rules; each is held through its side mod, which every fight of a descent sets (docs/COMBAT.md).
  if (typeof module === 'object' && module.exports) { module.exports = api; require('./rules.js')(api); require('./combat.js')(api); require('./grants.js')(api); require('./revisions.js')(api); require('./expansions.js')(api); require('./catalog-relics.js')(api); require('./combos.js')(api); require('./occult.js')(api); require('./rites.js')(api); require('./minds.js')(api); require('./fieldwork.js')(api); require('./terrors.js')(api); require('./accessions.js')(api); }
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

  // Board shapes used by the run. 'lakes' are squares
  // nothing can enter (shelving, presses, seawater, salt, iron, flesh); 'eyes' are lakes with an Eye in the Wall.
  const BOARDS = {
    small:  { cols: 6, rows: 6, deployRows: 2, maxTurns: 40, lakes: [[2, 1], [3, 1], [2, 4], [3, 4]] },
    medium: { cols: 7, rows: 7, deployRows: 2, maxTurns: 50, lakes: [[2, 1], [3, 1], [4, 1], [2, 5], [3, 5], [4, 5]] },
    large:  { cols: 8, rows: 8, deployRows: 3, maxTurns: 60, lakes: [[3, 2], [4, 2], [3, 5], [4, 5]] },
    // Legacy descent boards. Saved encounters refer to these IDs.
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
    f5a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[3, 2], [4, 2], [3, 5], [4, 5]], eyes: [[3, 2], [4, 5]] },
    f5b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[2, 1], [3, 1], [4, 4], [5, 4], [2, 6], [3, 6]], eyes: [[3, 1], [4, 4]] },
    f5c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[3, 0], [3, 1], [4, 3], [4, 4], [3, 6], [3, 7]], eyes: [[4, 3], [3, 6]] },
    f6a: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[3, 1], [4, 1], [3, 4], [4, 3], [3, 6], [4, 6]], eyes: [[3, 1], [3, 4], [4, 6]] },
    f6b: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[2, 3], [3, 3], [4, 4], [5, 4], [3, 0], [4, 7]], eyes: [[3, 3], [4, 4], [3, 0]] },
    f6c: { cols: 8, rows: 8, deployRows: 2, maxTurns: 60, tide: true, lakes: [[3, 2], [4, 2], [3, 5], [4, 5], [2, 0], [5, 7]], eyes: [[3, 2], [4, 5], [2, 0]] },
  };

  // Neutral rows, viewed from the horrors' side. # is terrain and * is terrain with an Eye.
  // Both sides always have two clear deployment rows. The old IDs still resolve for saves.
  const DESCENT_TERRAIN = {
    // Short shelves, a long central stack, and offset ends of shelving.
    d1a: ['.......', '.#...#.', '.#...#.'],
    d1b: ['...#...', '..###..', '.......'],
    d1c: ['.##....', '.......', '....##.'],
    // Staggered presses, open worktables, and a single offset machine bank.
    d2a: ['..#....', '....#..', '..#....'],
    d2b: ['#......', '.......', '..#....'],
    d2c: ['.......', '.###...', '..#....'],
    // A broken aisle, flooded crossing, and a pool with a broad flank.
    d3a: ['..#....', '..*..#.', '.....#.'],
    d3b: ['....#..', '.#.*.#.', '.......'],
    d3c: ['.......', '...*##.', '....#..'],
    // Three galleries, offset niches, and a salt island.
    d4a: ['.#...#.', '.*...*.', '.#...#.'],
    d4b: ['.##....', '.*...*.', '....##.'],
    d4c: ['...*...', '..###..', '...*...'],
    // Split drive shafts, a winding route between wheels, and an open engine hall.
    d5a: ['..*....', '..#.#..', '....*..'],
    d5b: ['.*#....', '.....#.', '...#*..'],
    d5c: ['*......', '...#...', '......*'],
    // A crooked spine, three watching niches, and a mouth with two ways around it.
    d6a: ['...*...', '..*#...', '...#*..'],
    d6b: ['.*...#.', '...*...', '.#...*.'],
    d6c: ['..*.*..', '...*...', '..###..'],
  };
  for (const [id, rows] of Object.entries(DESCENT_TERRAIN)) {
    const lakes = [], eyes = [];
    rows.forEach((row, r) => [...row].forEach((tile, c) => {
      if (tile !== '.') lakes.push([r + 2, c]);
      if (tile === '*') eyes.push([r + 2, c]);
    }));
    BOARDS[id] = { cols: 7, rows: 7, deployRows: 2, maxTurns: 60, lakes, eyes, tide: /^d[56]/.test(id) };
  }

  /* Rule changes a side can carry (from relics, a doctrine or Nerve). All default off. A relic's key is a count since
   * the stacking pass (docs/STACKING.md 3.2): relicEffects writes how many copies a side holds, after the Twin Glass,
   * and a rule reads it through Engine.copies (a master's doctrine authored `true` reads as 1). The keys that stay a
   * switch at any count (a doctrine's, Nerve's, the Plaster Mask’s maskDebt) default to false. */
  const MOD_DEFAULTS = {
    hasFlywheel: false,
    redFuse: 0, blackPowder: 0,
    spearhead: 0, shieldWall: 0, killingField: 0, officersGuard: 0,
    funeralBell: 0, redCatalogue: 0, ruthlessPursuit: 0,
    counterfeitObituary: 0, lullabyLegs: 0,
    surveyorsChain: 0, emptyCartridge: 0, secondMuster: 0, tidePsalter: 0, brokenSpring: 0, watchChalk: 0, unpostedLetter: 0,
    lastWill: 0, martyrsTestament: 0, huntingLedger: 0, familiarFace: 0, anatomicalStudies: 0,
    investigatorsReward: 0, perfectReading: 0, bloodOnBayonet: 0, neverRelent: 0,
    rollingAdvance: 0, generalsWhistle: 0, theOpening: 0,
    reserveBattalion: 0, secondLine: 0, emergencyCommission: 0, finalMuster: 0,
    peoplesArmy: 0, officersCommission: 0, blackCompany: 0, fourthRegiment: 0,
    masks: 0,               // disguises free at deployment
    maskDebt: false,        // more disguises than masks may be worn, each paid for by a piece shown (The Plaster Mask; a flag at any count)
    tiesWin: 0,             // this side wins tied fights (the Cannon-Bronze Star; a master's doctrine)
    gildedStandard: 0,      // movers fight higher and concede ties to the other side
    captainTies: false,     // this side's captains win tied fights
    warlordTies: false,     // this side's warlords win tied fights
    mirror: 0,              // an Eye in the Wall cannot see this side's pieces (Hand Mirror)
    assassinKillsCaptain: 0, // the Quarrymen’s Dynamite
    wardsMove: 0,           // each mine may step one square at a time, as often as it likes (the Pedlar’s Barrow)
    wardsHold: 0,           // mines also stop sappers (St. Wren’s Candle Stubs)
    tomeWarded: false,      // the banner kills an attacking assassin
    extraWithdraw: 0,       // seers withdraw this many more times a fight
    sapperWithdraw: false,  // sappers withdraw once a fight, as seers do
    anyWithdraw: 0,         // this many attacks a fight, by any piece, withdraw instead of losing (the Watchman)
    planchette: 0,          // seers draw back from every attack that goes wrong (the Planchette)
    catalogue: 0,           // sappers draw back from every attack that goes wrong (the Annotated Catalogue)
    lanternBack: 0,         // every attack that would lose draws back; each after the first a fight costs the run sanity (the Lantern)
    // The expeditions' doctrines
    formation: false,       // a piece with a friend beside it wins tied fights (the Grand Army)
    diagSupport: false,     // this side's supported attacks count a friend on a diagonal of the defender too (the Grand Army's Formation)
    strongroom: false,      // with two of this side's traps truly shown beside its Volume, an attack on the Volume fails (the Watch)
    morale: false,          // a veteran (5 kills, career and fight) that destroys a horror makes the horrors beside it falter (the Grand Army)
    forward: 0,             // times a fight two pieces move in one turn (the Grand Army)
    tunnel: false,          // pieces can step under one lake square to the open square beyond (the Dig)
    masksHold: false,       // a disguise survives moving in a way its false rank can't (the Burglars)
    sleight: 0,             // times a fight two unmoved hidden pieces trade identities unseen (the Burglars)
    pack: null,             // types that move two squares and win ties attacking beside one another (the Kennel)
    unreadable: false,      // the other side learns nothing from this side's movement (the Asylum)
    engineFive: false,      // this side's 7 can't be killed by a 1, but moves only on odd turns (the Works)
    // docs/EXPEDITIONS.md: the expeditions' themes
    engines: null,          // types that are engines: no 1 destroys them, no martyr takes them, they move every other turn (the Works)
    holdDown: false,        // an opposing piece with two or more of this side's beside it keeps only its attacks (the Asylum)
    underdogs: false,       // this side's 1s and 2s attack one rank higher where a friend already stands beside the foe (the Kennel)
    lightFeet: false,       // this side's 1s and 3s step up to two squares (the Burglars; a movement rule in js/rules.js)
    demolish: 0,            // times a fight a 3 knocks down shelving beside it, instead of moving (the Dig)
    shaft: false, jemmy: false, hymn: false, whistle: false, restraint: false, overhaul: false, drawWire: false,   // the signatures (once a fight)
    layLine: false,         // movers lay portable traps behind them and vault friendly traps to strike beyond (the Watch)
    // docs/EXPEDITIONS.md, the second pass: one feature of its own kind for each expedition
    orders: false,          // an order of the day is chosen at placement, secret until it shows (the Grand Army; s.orders)
    engineersUnion: 0, ironFoundry: 0,
    forwardTraps: 0,        // extra placement squares for fielded traps in the middle rows
    layWalls: 0,            // shelving squares in the middle rows that may be moved at placement (the Dig)
    backstab: false,        // an attack from behind (from the defender's own side, in its column) fights two ranks higher (the Burglars)
    offerings: false,       // every second piece of this side's that falls adds a raising this fight (the Order)
    drowned: false,         // this side's Drowned pieces rise once a fight as they fall (the Order's tide-mark)
    mob: false,             // three of this side's 1s and 2s around a piece drag it down at this side's turn's end (the Kennel)
    committal: false,       // a piece of the other side's strapped down its full three turns turns to this side (the Asylum)
    steam: false,           // this side's engines build steam while they wait; at full steam a winning attack rolls on (the Works)
    exposeOne: 0,           // one random own piece starts revealed to the enemy (the Leaf)
    caseFiles: 0,           // this many hidden enemy pieces (never the book) are known as the fight starts (the Asylum's track)
    raise: 0,               // times a fight a fallen piece of this side may rise again (the Order; the run pays its sanity)
    extraRite: 0,           // additional rites that may be read each fight (the Unburnt Margin)
    steel: 0,               // once a fight this side may steel itself: its turn's first losing attack draws back (Nerve; the run pays its sanity)
    shaken: false,          // one random own piece (never the book) starts revealed: nerve under a quarter (Nerve)
    // Roguelike pass 2: the relics of docs/ROGUELIKE.md 5
    transmission: 0,        // a 2 that falls to a ranked piece compares the hidden pieces beside its killer (the Last Telegram)
    tripwire: 0,            // a trap's kill compares the hidden pieces beside the attacker's square with rank 4 (the Gamekeeper’s Tripwire)
    capturedOrders: 0,      // a won attack compares the hidden pieces beside the fallen one (Captured Orders)
    prod: 0,                // instead of moving, a 3 prods a hidden piece beside it (Prodding Rod)
    softShoes: 0,           // the 1s move as runners do (Soft Shoes)
    pincer: 0,              // a horror with two or more of the holder's pieces beside it fights two ranks lower (the Netmender’s Pincers)
    // The audit's new relics (phase 5c).
    fieldServiceBook: 0,    // the holder's tactics give a tactical action where they gave a maneuver
    thirdBell: 0,           // each go again of the holder's gives another pair of actions a copy
    brevetRibbon: 0,        // a tactic that names a rank also takes the ranks either side of it
    echoingOrderBook: 0,    // a tactic's own action may set it off again
    championsSpurs: 0,      // the holder's highest rank may take both actions of a pair
    steelGorget: 0,         // the holder's 7 falls to no 1 striking first
    ironShutters: 0,        // a horror that attacks the holder's piece is revealed first and fights a rank lower
    forcedMarch: 0,         // Forward! may move one piece twice (the Hobnailed Boots)
    conscription: 0,        // every third fall, a fallen 1 or 2 stands up again (the Draft Wheel)
    vengeance: 0,           // a fallen 5, 6 or 7 lets a piece beside it move twice (Take Up the Sword)
    // Roguelike pass 5: deception
    falseColors: 0,         // this side's traps wear disguises free of its count, and one may wear the Volume's face (the Wreckers’ False Light)
    counterintel: 0,        // once a fight a revealed piece and an unmoved hidden one within two squares go face down, maybe traded (the Informer’s Letters)
    coveredPit: 0,          // once a fight a trap that destroys an attacker may trade places unseen with an unmoved piece beside it (the Coal-Hole Cover)
    elasticDefense: 0,      // once a fight the hidden Volume may trade places unseen with an unmoved piece within two squares (the False-Bottomed Valise)
    shellGame: 0,           // a piece revealed without a fight may trade, on its side's next turn, with an unmoved piece within two squares (the Thimblerigger’s Cups)
    // Roguelike pass 6: the reveal power-ups and their intelligence
    survey: 0,              // once a fight, instead of moving, a 3 counts the traps in each of the other side's two rows (the Pilot’s Sounding Lead)
    scoutReport: 0,         // at deployment, one hidden piece on the other side's front row per runner fielded is compared with rank 4 (the Runner’s Field Notes)
    lastDispatch: 0,        // a runner that falls lets its side reveal a hidden piece within two squares, on its next turn (the Missing Courier’s Dispatch; the run pays sanity)
    turnedEye: 0,           // the Eyes in the Wall may be turned on the other side, each seeing once (the Masonry Lens; the run pays sanity)
    eyesTurned: false,      // the Masonry Lens’ switch, set at placement: the Eyes watch the other side this fight
    // Roguelike pass 6: fortification and engineering
    fortify: 0,             // once a fight, instead of moving, a 3 raises a barricade or clears a square beside it (Engineer's Kit)
    saltCircle: 0,          // the first attack each fight on this side's Volume destroys the attacker, unless a 3 (Salt Circle)
    walkingWards: 0,        // this side's traps step, and run in a straight line as a runner does, never attacking (the Gull Row Wards)
    // Planned relics (docs/ROGUELIKE.md 5, passes 7 and 8), declared so that their keys read as counts from the start
    pinningFire: 0, breakthrough: 0, chain: 0, armyWithdraw: 0,
    humanWave: 0, professionalArmy: 0,
    // The stacking pass (docs/STACKING.md 5): the two doublers, and the factors relicEffects writes (public).
    twinGlass: 0, copyingPress: 0,
    relicMult: 1,           // every relic of this side counts this many times (2 to the Twin Glasses held)
    abilityMult: 1,         // every ability on this side's pieces counts this many times, a curse aside (2 to the Copying Presses)
    // Third pass: each expedition's own power (docs/EXPEDITIONS.md). Counts are filled as the fight is set up.
    seize: false,           // under half sanity, once a fight, move one horror (the Asylum)
    tidepool: false,        // at or above half sanity, a fallen piece leaves flood (the Order)
    buyoff: 0,              // times a fight a hidden horror may be bought (the Burglars; the run pays silver)
    stackMax: 0,            // dogs that may share a square, the top one included (the Kennel; 0 is one)
    memory: false,          // a veteran's kills of a horror kind are remembered (the Grand Army)
    knownRanks: null,       // horror kinds that start face up, from earlier in the descent (memoryCounts, set only when
                            // there is a count: each kind the veterans destroyed earlier in the descent, how often; no
                            // default here, so a game without it is the game it was, byte for byte)
    burrow: false,          // a 3 opens two mouths on shelving or water; either side may step through (the Dig)
    train: false,           // four engines may be coupled into one train at placement (the Works)
    trainBends: false,      // on compact descent boards the cars can follow the front around a corner
    // The revised relic catalog (js/catalog-relics.js, docs/RELIC_CATALOG.md), each behind its own flag: counts.
    twinGraves: 0, stalemateBell: 0, narrowDefeat: 0, martyrsFinger: 0, greatLeveller: 0,
    cartographersEye: 0, borrowedUniform: 0, gospelOfRebirth: 0, childrensCrusade: 0, cowardsMedal: 0,
    travellingSnare: 0, spoolBlackWire: 0, watchmansReel: 0,
    ordersNeverDelivered: 0, davidsStone: 0, pavlovsBell: 0, allSeeingCoin: 0, notesDissection: 0, priceOfKnowledge: 0,
    theWitness: 0, emptyCatalogue: 0, bookReadsBack: 0, omniscientEye: 0, forbiddenIndex: 0, forgottenFace: 0, anatomistsLens: 0,
    // Batch E: rank.
    lastRecruit: 0, abandonedFace: 0, invertedCrown: 0, pendulum: 0, brokenHierarchy: 0, emptyBarracks: 0, blindGeneral: 0, glassCoffin: 0,
    bloodiedCrown: 0, crownOfDelirium: 0, lastManStanding: 0, secondLaw: 0, falseKing: 0, pactOfEquals: 0, lastAmongMen: 0, immortalCoward: 0,
    orderOfNoRetreat: 0, coloursOldRegiment: 0, ratKingsCrown: 0,
    thirteenthHour: 0, emptySheath: 0, poachersGlove: 0, deadMansWire: 0, unbrokenLine: 0, nestingInstinct: 0, falseRetreat: 0,
    locksmithsHand: 0, commonMan: 0, blackCommunion: 0, gnawedWhistle: 0, funeralProcession: 0, otherVoice: 0, generalsLastOrder: 0,
    surveyorsCompass: 0, livingPerimeter: 0, movingFortress: 0, greatLocomotive: 0,
    unfinishedDuel: 0,
    // Batch H: charges, temporary abilities, the closed door and the silence.
    bloodTithe: 0, lanternInquiry: 0, parliamentFools: 0, doorThatCloses: 0, contractOfSilence: 0,
    emptyUniform: 0, twoDeaths: 0, cursedExchange: 0, mirrorBattalion: 0, companyOfOne: 0, reliquaryFlesh: 0,
    // Batch I1: the faction relics of the Grand Army and the Kennel (the rest are the run's).
    breedingCage: 0,
    // Batch I2: the Dig's faction relics in the fight (the Journal and the Monograph are the run's).
    buriedHoard: 0, endlessPick: 0, movingEarth: 0, libraryBeneath: 0,
    // Batch I4: the Order's faction relics.
    saltAltar: 0, blackEstuary: 0, drownedRosary: 0, gospelReturned: 0, fleshOfMany: 0, drownedKingdom: 0,
    // Batch I3: the Burglars' faction relics in the fight (the rest are the run's).
    bostonCallingCard: 0, crookedPurse: 0, stolenInheritance: 0,
    // Batch I5: the Asylum's faction relics in the fight (the Admission Ledger is the run's).
    unfinishedCasebook: 0, leatherRestraints: 0, lucidInterval: 0, doctorsThesis: 0, reversalDiagnosis: 0, collectiveDelusion: 0,
    // The evolutions, part E1 (js/catalog-relics.js, docs/RELIC_CATALOG.md, Evolutions).
    bookOfPardons: 0, bookOfCowards: 0, listeningWire: 0, wiremansPurse: 0, peoplesMuster: 0, chosenMuster: 0, wanderingBastion: 0, ironBastion: 0,
    // Batch I6: the Works' faction relics in the fight (the Gear and the Foundry Plan are the run's).
    salvagersPatent: 0, couplingPin: 0, patentImmortality: 0, perpetualEngine: 0,
    // The evolutions, part E2 (the Bell Tower’s Fee Box and the two Duels are the run's, js/run.js).
    marchOfDead: 0, dividedCurrent: 0, centralFurnace: 0, silentGraves: 0, openGraves: 0,
    // Batch I7: the Watch's faction relics.
    invisibleLabyrinth: 0, salvagersHook: 0, watchNeverEnds: 0, guillotine: 0, bellWithoutEnd: 0,
    // The occult overhaul's mutation relics (js/occult.js, docs/OCCULT_OVERHAUL.md section 5).
    blackAnatomy: 0, perfectSpecimen: 0,
    // The minds' relics and the Hollow Throne (js/minds.js, docs/OCCULT_OVERHAUL.md section 7).
    orderedMind: 0, brokenSeal: 0, unquietChampion: 0, hollowThrone: 0,
    scent: false,           // the Kennel's Scent: front-row dogs learn the traps in their files as the fight begins (js/fieldwork.js)
    // The Dig's artefacts, drawn only from its buried finds (js/fieldwork.js, docs/EXPEDITION_AUDIT.md).
    smokedMirror: 0, minersLamp: 0, curseTablet: 0,
    // The accessions (js/accessions.js, docs/ACCESSIONS.md): cards sealed in the register until their deed is done.
    shelfMark: 0, watchLamp: 0, restorersThread: 0, followersGlass: 0, mothWick: 0, soundingCane: 0, gallantryMedal: 0,
    // The Spirit Trumpet, the Probe made a legendary relic (js/combat.js; the owner, 9 Dec 2026).
    reapersLedger: 0, parleyFlag: 0, stackKey: 0, bookExchanges: 0, marshalBelow: 0, brokenColours: 0, copyistsGloves: 0,
    handOfGlory: 0, rentBook: 0, unpickersNeedle: 0, maresBridle: 0, twiceTold: 0,
    // The gates the horrors' side holds for a rite or relic of yours (js/rites.js, js/accessions.js; set by js/run.js).
    frostGate: 0, needleGate: 0, bridleGate: 0,
  };

  /* ---------- Counts (docs/STACKING.md 3) ----------
   * Relics and abilities may be held any number of times. A side's mods hold each relic's effective count, a piece's
   * quirks list holds each ability once per copy. Counts saturate where nothing more could happen: MANY bounds every
   * multiplier and count (a storage bound, never a limit in play), and fightBound what can be spent in one fight. */
  const MANY = 2 ** 20;
  const clampMany = n => (n > MANY ? MANY : n);
  // How many copies of a mod key a side holds: true reads 1, a number itself (at most MANY), anything else set 1, unset 0.
  function copies(m, k) {
    const v = m && m[k];
    if (v === true) return 1;
    if (typeof v === 'number') return v > 0 ? (v >= MANY || !isFinite(v) ? MANY : v) : 0;
    return v ? 1 : 0;
  }
  /* The Brevet Ribbon (a relic, phase 5c): a tactic that names ranks lo to hi also takes the ranks either side of them,
   * one more on each side a copy (never below a 1). Every tactic that names a rank of the side's asks through it, with
   * its mod key: a tactic drilled wider (Drill, phase 6: mods.drilled[key].wide, from run.drill) takes one more on
   * each side a step. */
  const drillOf = (mods, key) => (key && mods && mods.drilled && mods.drilled[key]) || null;
  /* rank: a number, or the piece (a soldier of the roster: { type, quirks }) whose rank is asked. A mover with the Many
   * Names (a mutation, phase 6b: "For your tactics that name a rank, it is every rank") is every rank. */
  const manyNamed = (s, p) => !!(p && INFO[p.type] && INFO[p.type].mover && (s ? abilityHeld(s, p, 'manyNames') : Array.isArray(p.quirks) && p.quirks.includes('manyNames')));
  function ranksNamed(mods, rank, lo, hi, key) {
    if (rank && typeof rank === 'object') { if (manyNamed(null, rank)) return true; rank = (INFO[rank.type] && INFO[rank.type].rank) || 0; }
    const d = drillOf(mods, key), w = copies(mods, 'brevetRibbon') + ((d && d.wide) || 0);
    return rank >= Math.max(1, lo - w) && rank <= (hi == null ? lo : hi) + w;
  }
  const rankNamed = (s, side, rank, lo, hi, key) => (rank && typeof rank === 'object' && manyNamed(s, rank)) || ranksNamed(s && s.mods && s.mods[side], rank, lo, hi, key);
  // Abilities never doubled by the Copying Press: the curses (content.js sets them from QUIRKS[q].curse at load).
  const UNDOUBLED = new Set();
  function setUndoubled(list) { UNDOUBLED.clear(); for (const q of list || []) UNDOUBLED.add(q); }
  // The copies of ability q a piece carries (its quirks list may repeat).
  function quirkCount(p, q) {
    const l = p && p.quirks;
    if (!l || !l.length) return 0;
    let n = 0;
    for (let i = 0; i < l.length; i++) if (l[i] === q) n++;
    return n;
  }
  /* Abilities made behind a flag (docs/ACTION_ECONOMY.md; content.js sets them from QUIRKS[q].flag at load; every flag
   * is now a base rule): a piece holding one plays it only while its side has that flag on, so a fight under the classic
   * rules is the fight it was, whatever a piece carries. */
  const FLAGGED_Q = new Map();
  function setFlaggedQuirks(map) { FLAGGED_Q.clear(); for (const q in map || {}) FLAGGED_Q.set(q, 'xf_' + map[q]); }
  // What the rules read of ability q on a piece: its copies times its side's abilityMult (never a curse's), saturated.
  function quirkN(s, p, q) {
    const n = quirkCount(p, q);
    if (!n) return n;
    const m = s && s.mods && s.mods[p.owner];
    if (FLAGGED_Q.size && FLAGGED_Q.has(q) && !(m && m[FLAGGED_Q.get(q)])) return 0;
    if (UNDOUBLED.has(q)) return n;
    // The Brand (docs/ORDEALS.md 3.6): a branded piece has none of its abilities (its curses stay).
    if (m && m.ord_brand && branded(m, p.type)) return 0;
    const f = (m && m.abilityMult > 1) ? m.abilityMult : 1;
    return clampMany(n * f);
  }
  /* The owner (7 December 2026): "the AI needs a limit for amount of extra actions they can make per turn, but the
   * player should not. Do not limit the players fun or ability to make a broken build." Your turn has no cap: no limit
   * of moves, no ceiling of extra actions, no emergency guard; each source keeps only its own printed limits (twice a
   * fight, once a turn and the like). The horrors' turn keeps every limit below. */
  const uncapped = side => side === 'player';
  /* The most moves a side may make in one turn: three, as ever, and one more for each copy of Chain of Command past the
   * first (a planned relic, docs/STACKING.md 7.8), never more than the side's living pieces, since each link needs an
   * unmoved piece. Yours: no limit. */
  function maxMoves(s, side) {
    if (uncapped(side)) return Infinity;
    const m = s && s.mods && s.mods[side], extra = Math.max(0, copies(m, 'chain') - 1);
    // Combat rules (coord): the baseline gives two moves a turn, so the shared cap on extra moves rises by one (on top of
    // the classic cap, Chain's alive-piece bound included).
    const coord = m && m.coord ? 1 : 0;
    // The action economy (js/grants.js, the grants flag): the generous ceiling instead of three or four moves.
    const gm = grantMode(s, side);
    if (!extra) return gm ? GRANT_HOOKS.maxMoves(s, side, 0) : MAX_MOVES_A_TURN + coord;
    let alive = 0;
    for (const p of s.pieces || []) if (p.owner === side && p.alive) alive++;
    return gm ? GRANT_HOOKS.maxMoves(s, side, Math.min(extra, alive)) : MAX_MOVES_A_TURN + coord + Math.min(extra, alive);
  }
  // What one side can spend in a fight at most: one use a move (uses, draw-backs, steps and charges are stored up to it).
  // With no turn limit, uses share the engine's numeric storage bound.
  function fightBound() { return MANY; }
  // The longest counted chain of extra moves in one turn: every square to stand on and every piece of the other side to attack.
  function chainBound(s, side) {
    let foes = 0;
    for (const p of (s && s.pieces) || []) if (p.owner !== side && p.alive) foes++;
    return ((s && s.rows) || 8) * ((s && s.cols) || 8) + foes;
  }

  /* Whether a side's traps may step, by its public rules (the Pedlar’s Barrow, the Gull Row Wards): every trap of its
   * keeps its step all fight. Creeping (an ability, hidden) is a trap's own and once a fight. */
  const trapsWalk = m => !!(m && (m.wardsMove || m.walkingWards));
  /* How many times a piece of a side may have moved and still be a trap, by its public rules (Deduce's
   * opts.staticSteps; docs/ROGUELIKE.md 7): none for most sides, any number where its traps walk (no caps: the Pedlar’s
   * Barrow and the Gull Row Wards have no count of steps). */
  const staticSteps = m => (trapsWalk(m) ? Infinity : 0);

  /* The weight of each kind when both sides pass: each side is scored on the share of its fielded movers' strength still standing. Hidden: no screen
   * prints these numbers; the rules text says only "the share of its strength still standing". */
  const STRENGTH = { warlord: 5, captain: 4, colonel: 3, major: 2, sapper: 2, runner: 1, seer: 1, assassin: 1.5, martyr: 1.5 };

  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function opponent(side) { return side === 'player' ? 'enemy' : 'player'; }
  function armySize(army) { return Object.values(army).reduce((a, b) => a + b, 0); }

  /* cfg: a preset id, or { cols, rows, deployRows, maxTurns, lakes, eyes, armies: {player, enemy}, mods, twists, seed }
   * twists (boss rules): { kind: 'shuffle'|'mend'|'vigil', every: n } and { kind: 'climb' } (reveal the Lullaby at half losses). */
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
    // A master's ordeals (docs/ORDEALS.md 4.2): [{ id, params, side }]. Each sets the flag its rule is held by,
    // mods[side]['ord_' + id] (its params, or true), on the side whose pieces it bends, so both views print it.
    const ordeals = (cfg.ordeals || []).filter(o => o && o.id).map(o => ({ id: o.id, params: o.params ? JSON.parse(JSON.stringify(o.params)) : null, side: o.side || 'player' }));
    for (const o of ordeals) mods[o.side]['ord_' + o.id] = o.params ? JSON.parse(JSON.stringify(o.params)) : true;
    // Combat rules (docs/COMBAT.md): cfg.combat names the fight's rules (js/run.js combatOf), each set as the side mod
    // of its id. Both sides hold a rule alike; forward deployment and the horrors' intentions are the horrors' own. A
    // value is a count or true. A game made with no cfg.combat plays the classic rules.
    for (const [k, v] of Object.entries(cfg.combat || {})) {
      if (!v) continue;
      const val = typeof v === 'number' ? v : 1;
      if (k !== 'forwardDeploy' && k !== 'intent') mods.player[k] = val;
      mods.enemy[k] = val;
    }
    return {
      presetId: cfg.presetId || null,
      cols: cfg.cols, rows: cfg.rows, deployRows: cfg.deployRows, maxTurns: cfg.maxTurns || 40,
      lakeGrid,
      armies: { player: Object.assign({}, cfg.armies.player), enemy: Object.assign({}, cfg.armies.enemy) },
      mods,
      twists: cfg.twists || (cfg.twist ? [cfg.twist] : []),
      // A master that wakes (docs/VARIETY.md item 2): { side, when, burst, twists, doctrine, asleep, need }. When its
      // trigger is met (wakeLeft 0) the wake rule (js/rules.js) wakes it: s.awake, the burst, the awake twists.
      wake: cfg.wake ? makeWake(cfg.wake, cfg.twists || (cfg.twist ? [cfg.twist] : [])) : null,
      awake: false, awakeAt: 0, wokeTurn: 0,
      ordeals,                     // public: printed on the floor card, the master's box and Fight rules
      ordealBag: { player: [], enemy: [] },   // a draw's bag (the Frost's ranks), in no view: s.ruleRng draws from it
      // Old Habits: the squares and ranks of the player's last setups ([{ r, c, k }], k 'r<rank>' or a kind), in no view.
      oldSetup: Array.isArray(cfg.oldSetup) ? cfg.oldSetup.map(e => ({ r: e.r, c: e.c, k: e.k })) : [],
      ruled: { player: {}, enemy: {} },       // ruled[observer][pieceId] = types a gated move ruled out (movement evidence)
      ruledWhy: { player: {}, enemy: {} },    // ruledWhy[observer][pieceId] = [{ rule, out, data }]: why, for the cards
      falls: { player: {}, enemy: {} },   // falls[side][type]: how many of that side's pieces of a type have fallen (public)
      eyes: (cfg.eyes || []).map(([r, c]) => [r, c]),
      tideDelay: cfg.tideDelay || 0,
      tide: cfg.tide || 0,         // whether army losses can expose both books (deep floors)
      lastMoved: { player: null, enemy: null },
      facts: { player: {}, enemy: {} },   // facts[observer][pieceId] = types ruled out (written only by learn, forget, trade)
      factWhy: { player: {}, enemy: {} }, // factWhy[observer][pieceId] = [{ rule, out }]: why each fact holds (for the cards)
      zones: { player: [], enemy: [] },   // zones[observer] = [{ ids, type, n, why, atLeast? }]: exactly n (atLeast: n or more) of those pieces are of type
      uses: { player: {}, enemy: {} },    // uses[side][ruleId]: what each rule has left this fight (filled by startBattle)
      extra: { player: null, enemy: null }, // an extra move in this turn (Forward! and its kind): { armed | primed, lock, src, ... }
      movedThisTurn: { player: [], enemy: [] }, // the pieces that have moved in the turn being played
      memo: { player: {}, enemy: {} },    // memo[side][ruleId]: what a rule keeps between events (fx.memo; public, e.g. Take Up the Sword’s avengers)
      moves: { player: 0, enemy: 0 },     // turns each side has finished (the masters' twists count the horrors')
      strength: { player: 0, enemy: 0 },  // fielded movers' strength, counted at the fight's start (and as pieces enter)
      deployChoices: { player: [], enemy: [] },
      rngState: (cfg.seed >>> 0) || 1234567,
      ruleRng: (((cfg.seed >>> 0) || 1234567) ^ 0x5bd1e995) >>> 0 || 1, // the rules' own dice, so nextRand sequences do not shift
      pieces: [],
      pools: [],           // the Order's flood: { r, c, owner, pieceId, fresh } (not lakes; public)
      burrow: [],          // the Dig's mouths, [r, c] then [r, c]: open once both stand on shelving (public)
      sanity: cfg.sanity || null,   // { n, max } while a descent is in the fight; the gates read it live
      silver: cfg.silver || 0,
      phase: 'deploy',     // deploy | battle | over
      turn: 'player',
      turnCount: 1,        // full rounds; increments after the enemy moves
      winner: null,        // player | enemy | draw
      reason: null,        // banner | movers | stuck | turns
      lastMove: null,
      history: [],
    };
  }

  /* A wake as the game keeps it: plain JSON, copied so the master's record is never changed. */
  const WAKE_WHEN = ['armyHalf'];
  const WAKE_BURSTS = ['shuffle', 'mend', 'call', 'call2', 'lamp', 'follow'];
  function makeWake(w, asleep) {
    if (!['armyHalf', 'turn', 'fallen', 'moversLost'].includes(w.when?.kind)) throw new Error('Unknown wake trigger');
    if (WAKE_BURSTS.indexOf(w.burst) < 0) throw new Error('No such burst: ' + w.burst);
    return JSON.parse(JSON.stringify({ side: w.side || 'enemy', when: { kind: 'armyHalf' }, burst: w.burst, twists: w.twists || [],
      quiet: !!w.quiet, doctrine: w.doctrine || null, asleep: w.asleep || asleep || [], need: null }));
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
    // A piled dog stands off the board (r < 0), so a coordinate check never has to read that flag. The horrors'
    // view may not be asked for it (test/honesty.test.js).
    for (const p of s.pieces) if (p.alive && p.r === r && p.c === c) return p;
    return null;
  }
  /* Sanity gates for the Asylum and the Order, read live (a toll mid-fight moves them). No sanity object: the gate
   * is shut, so a skirmish with the doctrine and no descent does not seize or flood. The lines match Content.SANITY. */
  function mindOfGame(s) {
    const z = s && s.sanity;
    return z && z.max > 0 ? z : null;
  }
  const mindHigh = s => { const z = mindOfGame(s); return !!z && z.n * 2 >= z.max; };
  const mindLow = s => { const z = mindOfGame(s); return !!z && z.n * 2 < z.max; };
  const mindLucid = s => { const z = mindOfGame(s); return !!z && z.n * 4 >= z.max * 3 && z.n >= 24; };
  const mindShaken = s => { const z = mindOfGame(s); return !!z && z.n * 4 < z.max; };
  /* The Order's flood reads the sanity its rites cost this fight as still held (owner, 8 Dec 2026): s.tideCredit is
   * what the fight's readings paid and was not given back (kept by the run, js/run.js tideCredit), and the flood's
   * two lines (half, Lucid) read the purse with it, never above the limit. Losses, haunts and the rout still lower it. */
  const floodSanity = s => { const z = mindOfGame(s); return z ? Math.min(z.max, z.n + Math.max(0, s.tideCredit || 0)) : null; };
  const floodHigh = s => { const z = mindOfGame(s); return !!z && floodSanity(s) * 2 >= z.max; };
  const floodLucid = s => { const z = mindOfGame(s), n = floodSanity(s); return !!z && n * 4 >= z.max * 3 && n >= 24; };
  function poolAt(s, r, c) {
    if (!s.pools) return null;
    for (const p of s.pools) if (p.r === r && p.c === c) return p;
    return null;
  }
  function addPool(s, side, r, c, pieceId) {
    if (!inBounds(s, r, c) || isLake(s, r, c) || poolAt(s, r, c)) return false;
    if ((s.eyes || []).some(([er, ec]) => er === r && ec === c)) return false;
    s.pools.push({ r, c, owner: side, pieceId: pieceId || null, fresh: true });
    return true;
  }
  function dryPools(s, pieceId) {
    if (!s.pools || !pieceId) return;
    s.pools = s.pools.filter(p => p.pieceId !== pieceId);
  }
  /* One square of flood, orthogonally, for each pool that was already standing. A pool laid this turn waits. */
  function spreadPools(s, side) {
    if (!s.pools) return 0;
    const born = s.pools.filter(p => p.owner === side && !p.fresh);
    let n = 0;
    for (const p of born) {
      for (const [dr, dc] of DIRS) {
        const r = p.r + dr, c = p.c + dc;
        if (!inBounds(s, r, c) || isLake(s, r, c) || pieceAt(s, r, c) || poolAt(s, r, c)) continue;
        if ((s.eyes || []).some(([er, ec]) => er === r && ec === c)) continue;
        s.pools.push({ r, c, owner: side, pieceId: null, fresh: true });
        n++;
        break;
      }
    }
    for (const p of s.pools) if (p.owner === side) p.fresh = false;
    return n;
  }
  const pileCount = p => (p && ((p.under && p.under.length) || p.pile)) || 0;
  /* Dogs of one pack may share a square, up to the side's stack (the top counted). The mover brings no dog of its own. */
  function canPile(s, mover, host) {
    if (!mover || !host || mover === host || mover.r < 0 || host.r < 0 || mover.owner !== host.owner) return false;
    const m = (s.mods && s.mods[mover.owner]) || {};
    const max = m.stackMax || 0;
    if (!(max > 1) || pileCount(host) + 1 >= max) return false;
    if (pileCount(mover)) return false;
    const pk = m.pack || [];
    return pk.indexOf(mover.type) >= 0 && pk.indexOf(host.type) >= 0;
  }
  function pileOnto(s, mover, host) {
    if (!canPile(s, mover, host)) return false;
    host.under = host.under || [];
    host.under.push(mover.id);
    mover.piled = true;
    mover.underHost = host.id;
    mover.under = [];
    mover.r = -1; mover.c = -1;
    return true;
  }
  /* The next dog in the pile stands on the square, still hidden. The attacker does not step in. */
  function peelUnder(s, top) {
    const ids = top.under || [];
    if (!ids.length) return null;
    const next = byId(s, ids[0]);
    top.under = [];
    if (!next) return null;
    next.piled = false;
    next.underHost = null;
    next.r = top.r; next.c = top.c;
    next.under = ids.slice(1);
    next.revealed = false; next.seen = null; next.mask = null;
    for (const id of next.under) { const u = byId(s, id); if (u) u.underHost = next.id; }
    forget(s, [next.id]);
    return next;
  }
  /* Fight mods of one piece: its side's. A relic laid on one soldier (the Reliquary of Flesh, js/catalog-relics.js:
   * memo.reliquary, on once the fight starts) reads that relic doubled for the soldier and not at all for the rest
   * (PIECE_MODS.hook); with no reliquary the side's own mods, as ever. */
  const PIECE_MODS = { hook: null };
  function pieceMods(s, p) {
    const m = (s.mods && p && s.mods[p.owner]) || MOD_DEFAULTS;
    const rq = PIECE_MODS.hook && s.memo && p && s.memo[p.owner] && s.memo[p.owner].reliquary;
    return rq && rq.on ? PIECE_MODS.hook(s, p, m, rq) : m;
  }
  /* The stone that encloses the board: one square outside each edge, never a corner. */
  function edgeWall(s, r, c) {
    return (r === -1 && c >= 0 && c < s.cols) || (r === s.rows && c >= 0 && c < s.cols)
      || (c === -1 && r >= 0 && r < s.rows) || (c === s.cols && r >= 0 && r < s.rows);
  }
  /* The board square just inside an enclosing-wall mouth. */
  function burrowInside(s, r, c) {
    if (r === -1) return [0, c];
    if (r === s.rows) return [s.rows - 1, c];
    if (c === -1) return [r, 0];
    if (c === s.cols) return [r, s.cols - 1];
    return null;
  }
  /* A barricade still standing (an Engineer's Kit). Read from the memo, so a view works too. */
  function raisedHere(s, r, c) {
    for (const side of ['player', 'enemy']) {
      const m = s.memo && s.memo[side] && s.memo[side].fortify;
      if ((m && m.raised || []).some(([br, bc]) => br === r && bc === c)) return true;
    }
    return false;
  }
  /* Shelving or water (never an Eye, never a barricade), or the stone around the board. A cleared shelf breaks it. */
  function mouthStands(s, r, c) {
    if (edgeWall(s, r, c)) return true;
    if (!inBounds(s, r, c) || !isLake(s, r, c)) return false;
    if ((s.eyes || []).some(([er, ec]) => er === r && ec === c)) return false;
    if (raisedHere(s, r, c)) return false;
    return true;
  }
  /* A square a 3 may open: a standing mouth that is not one already. */
  function mouthOpen(s, r, c) {
    return mouthStands(s, r, c) && !(s.burrow || []).some(([br, bc]) => br === r && bc === c);
  }
  /* The Dig's burrows: s.burrow lists the mouths in the order they were cut, and each two make one network (the first
   * and second, then the third and fourth: a second network is the Undercroft Catalogue’s, the revised catalog's
   * batch I2). A network stands while both its mouths still stand; one never joins another, and no square is two
   * mouths (mouthOpen). */
  function burrowPairs(s) {
    const b = s.burrow, out = [];
    if (!b) return out;
    for (let i = 0; i + 1 < b.length; i += 2) {
      const a = b[i], c = b[i + 1];
      if (a && c && mouthStands(s, a[0], a[1]) && mouthStands(s, c[0], c[1])) out.push([a, c]);
    }
    return out;
  }
  /* The first standing network (the Dig's own), or null. */
  function burrowPair(s) {
    return burrowPairs(s)[0] || null;
  }
  /* The other mouth of (r, c)'s network, when (r, c) is a mouth of one that stands. */
  function burrowOther(s, r, c) {
    for (const pair of burrowPairs(s)) {
      if (pair[0][0] === r && pair[0][1] === c) return pair[1];
      if (pair[1][0] === r && pair[1][1] === c) return pair[0];
    }
    return null;
  }
  /* Whether the mouth at (r, c) has been joined: its network's other mouth is cut (standing or not). */
  function mouthJoined(s, r, c) {
    const b = s.burrow || [], i = b.findIndex(x => x && x[0] === r && x[1] === c);
    return i >= 0 && !!b[i ^ 1];
  }
  /* Where a step through comes out. A shelf's far side keeps the way you walked in. The stone around the
   * board puts you on the square just inside it. */
  function burrowLand(s, other, dr, dc, fromR, fromC) {
    const ok = (r, c) => inBounds(s, r, c) && !isLake(s, r, c) && !(r === fromR && c === fromC);
    if (edgeWall(s, other[0], other[1])) {
      const inn = burrowInside(s, other[0], other[1]);
      return inn && ok(inn[0], inn[1]) ? inn : null;
    }
    const r = other[0] + dr, c = other[1] + dc;
    return ok(r, c) ? [r, c] : null;
  }
  function mouthName(s, r, c) {
    if (!s || r == null) return 'the wall';
    if (edgeWall(s, r, c)) {
      const side = r === -1 ? 'north' : r === s.rows ? 'south' : c === -1 ? 'west' : 'east';
      const inn = burrowInside(s, r, c);
      return `the ${side} wall (${squareName(s, inn[0], inn[1])})`;
    }
    return inBounds(s, r, c) ? squareName(s, r, c) : 'the wall';
  }
  /* A hidden horror bought for this fight. It changes sides at once and stays face down: the army counts wait
   * until it is revealed, so the other horrors' pencil marks do not lose its kind early. */
  function borrowPiece(s, id, side) {
    const p = byId(s, id);
    if (!p || !p.alive || p.owner === side || p.revealed || p.type === 'banner' || p.borrowed) return false;
    p.wasOwner = p.owner;
    p.owner = side;
    p.borrowed = true;
    p.unit = null;
    return true;
  }
  function claimBorrowed(s, p) {
    if (!p || !p.borrowed || p.claimed) return;
    p.claimed = true;
    const from = p.wasOwner;
    if (from && s.armies && s.armies[from] && s.armies[from][p.type]) s.armies[from][p.type]--;
    if (s.armies && s.armies[p.owner]) s.armies[p.owner][p.type] = (s.armies[p.owner][p.type] || 0) + 1;
    if (s.strength && from) {
      const w = STRENGTH[p.type] || 0;
      s.strength[from] = Math.max(0, (s.strength[from] || 0) - w);
      s.strength[p.owner] = (s.strength[p.owner] || 0) + w;
    }
  }
  function trainOf(s, owner) {
    const tr = s.memo && s.memo[owner] && s.memo[owner].train;
    return tr && tr.ids && tr.ids.length >= 2 ? tr : null;
  }
  /* The longest orthogonal line of engines, front first: the end nearer the other side (the lower row, or the
   * lower column of a row). Four or more, or null. */
  function longestTrain(s, side) {
    const eng = s.pieces.filter(p => p.alive && p.r >= 0 && p.owner === side && isEngine(s.mods[side], p.type, p.quirks));
    let best = null;
    const consider = (line) => {
      if (line.length < 4) return;
      if (!best || line.length > best.length) best = line;
    };
    const byRow = {};
    const byCol = {};
    for (const p of eng) {
      (byRow[p.r] || (byRow[p.r] = [])).push(p);
      (byCol[p.c] || (byCol[p.c] = [])).push(p);
    }
    const runs = (list, key) => {
      list.sort((a, b) => a[key] - b[key]);
      let run = [];
      for (const p of list) {
        if (run.length && p[key] !== run[run.length - 1][key] + 1) { consider(run.map(x => x.id)); run = []; }
        run.push(p);
      }
      if (run.length) consider(run.map(x => x.id));
    };
    for (const r in byRow) runs(byRow[r], 'c');
    for (const c in byCol) runs(byCol[c], 'r');
    if (!best) return null;
    const a = byId(s, best[0]), b = byId(s, best[best.length - 1]);
    if (a && b && (a.r > b.r || (a.r === b.r && a.c > b.c))) best.reverse();
    return best;
  }
  function trainOk(s, side, ids) {
    if (!ids || ids.length < 4) return false;
    const ps = ids.map(id => byId(s, id));
    if (ps.some(p => !p || !p.alive || p.r < 0 || p.owner !== side || !isEngine(s.mods[side], p.type, p.quirks))) return false;
    const sameR = ps.every(p => p.r === ps[0].r), sameC = ps.every(p => p.c === ps[0].c);
    if (sameR === sameC) return false;
    const key = sameC ? 'r' : 'c';
    for (let i = 1; i < ps.length; i++) if (ps[i][key] !== ps[i - 1][key] + 1) return false;
    return true;
  }
  function breakTrain(s, side, id) {
    const tr = trainOf(s, side);
    if (!tr) return;
    const i = tr.ids.indexOf(id);
    if (i < 0) return;
    const left = tr.ids.slice(0, i), right = tr.ids.slice(i + 1);
    let keep = null;
    if (left.length >= 2 && left.length >= right.length) keep = left.slice();
    else if (right.length >= 2) keep = right.slice();
    if (!keep) { delete s.memo[side].train; return; }
    const a = byId(s, keep[0]), b = byId(s, keep[keep.length - 1]);
    if (!s.mods[side].trainBends && a && b && (a.r > b.r || (a.r === b.r && a.c > b.c))) keep.reverse();
    s.memo[side].train = { ids: keep };
  }
  /* Cars follow the front's quiet step. Legacy trains must stay on their original axis. */
  function dragTrain(s, p, from) {
    const tr = trainOf(s, p.owner);
    if (!tr || tr.ids[0] !== p.id || !p.alive) return false;
    const mr = p.r - from[0], mc = p.c - from[1];
    if (Math.abs(mr) + Math.abs(mc) !== 1) return false;
    const bends = s.mods[p.owner].trainBends;
    const plan = [];
    let destR = from[0], destC = from[1];
    for (let i = 1; i < tr.ids.length; i++) {
      const car = byId(s, tr.ids[i]);
      if (!car?.alive || car.r < 0) return false;
      const dr = destR - car.r, dc = destC - car.c;
      if (bends ? Math.abs(dr) + Math.abs(dc) !== 1 : dr !== mr || dc !== mc) return false;
      plan.push(car);
      destR = car.r; destC = car.c;
    }
    destR = from[0]; destC = from[1];
    // The flagged corrections (js/revisions.js expeditionFixes): a dragged engine has moved, for steam as for the rest.
    const fixes = !!(s.mods[p.owner] && s.mods[p.owner].xf_expeditionFixes);
    for (const car of plan) {
      const nr = car.r, nc = car.c;
      car.r = destR; car.c = destC; car.moved = true;
      if (fixes) { car.steamShift = s.moves[p.owner]; if (car.steam) car.steam = 0; }
      destR = nr; destC = nc;
    }
    return true;
  }
  /* One move of a horror, played on the player's turn: the turn does not pass and their turn is not spent. */
  function seizeList(s, side) {
    const o = opponent(side), out = [], was = s.seizeGen;
    s.seizeGen = true;
    try {
      for (const mv of legalMoves(s, o)) {
        const p = byId(s, mv.pieceId);
        if (!p || p.type === 'banner') continue;
        const q = mv.attack ? byId(s, mv.attack) : null;
        if (q && q.type === 'banner' && q.owner === o) continue;
        out.push({ by: p.id, r: mv.r, c: mv.c });
      }
    } finally { if (was === undefined) delete s.seizeGen; else s.seizeGen = false; }   // a view leaves the fight as it found it
    return out;
  }
  function playSeized(s, side, move) {
    const p = byId(s, move.by || move.pieceId);
    if (!p || !p.alive || p.owner === side || p.type === 'banner') return null;
    const q = move.attack ? byId(s, move.attack) : pieceAt(s, move.r, move.c);
    if (q && q.type === 'banner' && q.owner === p.owner) return null;
    const prev = s.turn;
    s.turn = p.owner;
    s.seizeHold = true;
    s.seizeGen = true;
    let ev;
    try { ev = applyMove(s, { pieceId: p.id, r: move.r, c: move.c }); }
    finally { s.seizeHold = false; s.seizeGen = false; }
    s.turn = prev;
    if (s.extra) s.extra[p.owner] = null;
    return ev;
  }
  function byId(s, id) { return s.pieces.find(p => p.id === id) || null; }
  const hasQuirk = (p, q) => !!(p.quirks && p.quirks.indexOf(q) >= 0);
  /* Whether a piece may go face down again (Shade, St. Wren’s Candle Stubs x3, the Catalogue's and Planchette's third copy, the
   * trades): not one Marked three times, which nothing hides (docs/STACKING.md 7.5). A curse is never doubled, so its
   * copies are read as they stand. */
  const hideable = p => !(p && p.quirks && p.quirks.length >= 3 && quirkCount(p, 'marked') >= 3);

  /* ---------- The rule registry (docs/ROGUELIKE.md 3.2-3.6) ----------
   * Every rule that bends a fight is a record defined with defineRule (js/rules.js holds them). A rule is active
   * for a side when s.mods[side][rule.mod || rule.id] is set, for every living piece of that side that carries its
   * ability (rule.quirk), or always (rule.always: the base rules both sides share). Its hooks answer the events
   * the engine emits (EVENTS); it changes the game only through fx, whose effects are queued and applied after
   * every rule has tested the hook. */
  const RULES = {};
  const RULE_ORDER = [];
  // Rules with a movement hook (moves: { span, types }: those kinds may step that many squares in a line) and rules
  // with a positional hook (positional(s, ctx): extra quirks for one fight, from public positions only).
  const MOVE_RULES = [];
  const POS_RULES = [];
  // The masters' ordeals (docs/ORDEALS.md 4.3): rules with a rank hook (rank(s, p, type, r, at) -> the rank a piece of
  // `type` fights at, from public facts only) and rules with a gate hook (gate(s, p, move, type) -> whether a piece of
  // `type` may make that move, from public facts and the moving side's own pieces only).
  const RANK_RULES = [];
  const GATE_RULES = [];
  // Rules that show more pieces with one (alsoReveals(s, p, cause) -> ids: Family Likeness), asked as a piece is shown.
  const KIN_RULES = [];
  // Rules that mark a piece for one fight (flag: { name, of(s, p) -> bool }, from public facts: The First Stitch's
  // unstruck officers); steadyOf gathers them on the piece's half and decide's stages read o.attFlags / o.defFlags.
  const FLAG_RULES = [];
  /* The catalog's rank rules (js/catalog-relics.js, docs/RELIC_CATALOG.md section 3). A rule with `growth(s, p, foe,
   * offense, mods, type, hyp) -> n` adds to the rank a piece fights at while its side holds the rule's mod; a rule with
   * `mark: { key, when: 'any' | 'attack' | 'defend' }` adds what a piece's combatMark[key] holds (a mark a rule set
   * on it, for the rest of the fight or until spent). Both are read by fightPair's growth, so the clash, the odds on
   * screen and the horrors' search agree. */
  const GROWTH_RULES = [], MARK_RULES = [];
  // The memo keys a side keeps from the other side's view (what it knows, what it has banked); the rest are public.
  // riteForms: the forms the player's rites are read in (js/rites.js), set by the run; witness: the Witness Below's guess.
  const PRIVATE_MEMO = ['secondMuster', 'grantLog', 'bank', 'xCatalogue', 'ritesRead', 'riteForms', 'witness'];
  // turnBegun: a side's turn has just begun (the turn has passed to it; ctx.side is the side to move). The combo relics
  // (js/combos.js) arm an action there that comes first thing in the turn: a counter-attack earned on the other side's turn.
  const EVENTS = ['armyReduced', 'reserveEntered', 'entered', 'deploy', 'fightStart', 'moved', 'attackResolved', 'killed', 'revealed', 'afterMove', 'turnEnd', 'turnBegun', 'fightEnd', 'acted'];
  function defineRule(rule) {
    if (!rule || !rule.id) throw new Error('A rule needs an id');
    if (RULES[rule.id]) throw new Error('Rule defined twice: ' + rule.id);
    const depth = rule.depth == null ? 0 : rule.depth;
    // Rules run at event depth 0 or 1 only: one whose effects could need depth 2 is refused here.
    if (depth !== 0 && depth !== 1) throw new Error(`Rule ${rule.id}: its effects would chain too deep (depth ${depth}; at most 1)`);
    for (const k in rule.on || {}) if (EVENTS.indexOf(k) < 0) throw new Error(`Rule ${rule.id}: no such event: ${k}`);
    RULES[rule.id] = Object.assign({ seen: 'all' }, rule, { depth });
    RULE_ORDER.push(rule.id);
    if (rule.combat) (COMBAT_STAGES[rule.combat.stage] = COMBAT_STAGES[rule.combat.stage] || []).push(RULES[rule.id]);
    if (rule.moves) {
      // A span is a number, or a function of the side's mods (m => n: a span that grows with copies, docs/STACKING.md 3.7).
      const sp = rule.moves.span;
      if (!(typeof sp === 'function' || sp >= 2) || !Array.isArray(rule.moves.types)) throw new Error(`Rule ${rule.id}: moves needs a span of 2 or more (or a function of the mods) and a list of types`);
      MOVE_RULES.push(RULES[rule.id]);
    }
    if (rule.positional) POS_RULES.push(RULES[rule.id]);
    if (rule.rank) RANK_RULES.push(RULES[rule.id]);
    if (rule.gate) GATE_RULES.push(RULES[rule.id]);
    if (rule.alsoReveals) KIN_RULES.push(RULES[rule.id]);
    if (rule.flag) FLAG_RULES.push(RULES[rule.id]);
    if (rule.growth) GROWTH_RULES.push(RULES[rule.id]);
    if (rule.mark) MARK_RULES.push(RULES[rule.id]);
    return RULES[rule.id];
  }
  /* Who holds a rule on a side: [] (inactive), [null] (the side holds it) or the living pieces that carry it. */
  function holders(s, rule, side) {
    if (rule.always) return [null];
    if (rule.quirk) return s.pieces.filter(p => p.owner === side && p.alive && abilityHeld(s, p, rule.quirk));
    const m = s.mods && s.mods[side];
    return m && m[rule.mod || rule.id] ? [null] : [];
  }
  /* Whether a piece has an ability for this fight: it holds the quirk, and the Brand has not taken it (a curse stays). */
  function abilityHeld(s, p, q) {
    if (!p || !hasQuirk(p, q)) return false;
    return UNDOUBLED.has(q) || !branded(s && s.mods && s.mods[p.owner], p.type);
  }
  function ruleHeld(s, id, side) { const r = RULES[id]; return !!r && holders(s, r, side).length > 0; }
  /* What a side has left of a rule or an action this fight (s or a view): its count in s.uses for a counted one,
   * Infinity for one held with no count (no caps, the owner's decision of 1 December 2026: an action with `held`
   * and no `uses`, a rule with no `uses`), and 0 for one not held. Infinity is never stored: a save keeps only
   * the counts. */
  function usesLeft(s, side, id) {
    const u = s.uses && s.uses[side];
    if (u && id in u) return u[id];
    const A = ACTIONS[id], m = (s.mods && s.mods[side]) || {};
    if (A) return !A.uses && A.held && A.held(m) ? Infinity : 0;
    const r = RULES[id];
    return r && !r.uses && holders(s, r, side).length ? Infinity : 0;
  }
  /* Whether a side holds an action this fight (a button to show), counted or not. */
  function actionHeld(s, side, id) {
    const A = ACTIONS[id], m = (s.mods && s.mods[side]) || {};
    if (!A) return false;
    return A.uses ? A.uses(m, s, side) > 0 : !!(A.held && A.held(m));
  }

  /* Older games (and the bot's sampled worlds) may lack the registry's state: fill in what is missing. */
  function ensureRuleState(s) {
    const two = v => ({ player: v(), enemy: v() });
    if (!s.facts) s.facts = two(() => ({}));
    if (!s.factWhy) s.factWhy = two(() => ({}));
    if (!s.zones) s.zones = two(() => []);
    if (!s.uses) s.uses = two(() => ({}));
    if (!s.extra) s.extra = { player: null, enemy: null };
    if (!s.movedThisTurn) s.movedThisTurn = two(() => []);
    if (!s.memo) s.memo = two(() => ({}));
    if (!s.moves) s.moves = { player: 0, enemy: 0 };
    if (!s.strength) s.strength = { player: 0, enemy: 0 };
    if (!s.falls) s.falls = { player: {}, enemy: {} };
    if (!s.deployChoices) s.deployChoices = two(() => []);
    if (!s.ruleRng) s.ruleRng = ((s.rngState >>> 0) ^ 0x5bd1e995) >>> 0 || 1;
    if (!s.ordeals) s.ordeals = [];
    if (!s.ordealBag) s.ordealBag = { player: [], enemy: [] };
    if (!s.ruled) s.ruled = two(() => ({}));
    if (!s.ruledWhy) s.ruledWhy = two(() => ({}));
    if (!s.pools) s.pools = [];
    if (!s.burrow) s.burrow = [];
    return s;
  }
  /* The rules' own dice (s.ruleRng), so twists, raises and shuffles keep their nextRand sequence. */
  function ruleRand(s) {
    s.ruleRng = (Math.imul(s.ruleRng >>> 0, 1664525) + 1013904223) >>> 0;
    return (s.ruleRng >>> 8) / 16777216;
  }

  /* An event scope: one move, one fight start, one action. Everything that happens inside it reports into one
   * event (ev.fired, ev.reveals), and each rule fires at most once an event per side (per piece for abilities). */
  let SCOPE = null;
  function withEvent(s, ev, fn) {
    ev = ev || {};
    if (!ev.fired) ev.fired = [];
    if (!ev.reveals) ev.reveals = [];
    if (!ev.notes) ev.notes = [];
    const prev = SCOPE;
    if (prev && prev.s === s && prev.ev === ev) return fn(ev);
    SCOPE = { s, ev, keys: new Set() };
    try { return fn(ev); } finally { SCOPE = prev; }
  }
  const scopeOf = s => (SCOPE && SCOPE.s === s ? SCOPE : null);

  function entryOf(rule, side, e) {
    // An action that fires for a rule of its own (the Trade action, for the Informer’s Letters and its kind) names it.
    const r = e.rule && RULES[e.rule] ? RULES[e.rule] : rule;
    return { rule: r.id, side, ids: (e.ids || []).slice(), data: Object.assign({}, e.data), seen: e.seen || r.seen };
  }
  /* Fire an event: the acting side's rules first (ctx.side, else whose turn it is), then the other side's, each
   * in the order they were defined. Effects a rule causes emit their own events one level deeper; rules run at
   * depth 0 and 1 only, and a firing cut at depth 2 is reported ("chained too deep"), never dropped silently. */
  function fire(s, event, ctx, depth) {
    const sc = scopeOf(s);
    if (!sc) return withEvent(s, {}, () => fire(s, event, ctx, depth));
    depth = depth || 0;
    ctx = ctx || {};
    const first = ctx.side || s.turn || 'player';
    const groups = [];
    for (const side of [first, opponent(first)]) for (const id of RULE_ORDER) {
      const rule = RULES[id], hook = rule.on && rule.on[event];
      if (!hook) continue;
      for (const piece of holders(s, rule, side)) {
        // A rule with `each: 'piece'` fires once for each piece an event is about (ctx.piece), not once an event:
        // The Thimblerigger’s Cups readies every piece a burst reveals at once (the Vigil's wake shows two).
        const key = id + '|' + event + '|' + side + '|' + (piece ? piece.id : '') + (rule.each === 'piece' && ctx.piece ? '#' + ctx.piece.id : '');
        if (sc.keys.has(key)) continue;
        const g = { rule, side, effects: [], entries: [] };
        const out = hook(s, piece ? Object.assign({}, ctx, { piece }) : ctx, side, makeFx(s, g, groups));
        const outs = out == null || out === false ? [] : Array.isArray(out) ? out : [out];
        if (!outs.length && !g.effects.length) continue;
        sc.keys.add(key);
        if (depth > 1) {
          sc.ev.fired.push({ rule: id, side, ids: [], data: { tooDeep: true, event }, seen: 'all' });
          continue;
        }
        g.entries = outs.map(e => entryOf(rule, side, e));
        groups.push(g);
      }
    }
    // Optional catalog follow-ups wait until established rules have taken their extra moves.
    let optional;
    for (const g of groups) {
      if (g.effects.some(effect => effect[0] === 'arm' && effect[2]?.ifEmpty)) (optional ||= []).push(g);
      else applyGroup(s, g, depth);
    }
    if (optional) for (const g of optional) applyGroup(s, g, depth);
  }
  function makeFx(s, g, groups) {
    const q = (...a) => { g.effects.push(a); };
    return {
      // The pieces the rules that tested this hook before this one have queued to reveal (their effects apply only
      // after every rule has run): a rule that pays with a piece shown (The Plaster Mask) does not pick one already
      // going to be shown (Marked, the Leaf).
      pending: () => (groups || []).concat([g]).reduce((ids, x) => ids.concat(x.effects.filter(e => e[0] === 'reveal').map(e => e[1])), []),
      // why: the rule's id (the default), or { rule?, cmp } for a comparison the cards can word ("rank 4 or higher").
      learn: (obs, id, types, why) => q('learn', obs, id, types, why && typeof why === 'object' ? Object.assign({ rule: g.rule.id }, why) : why || g.rule.id),
      zone: (obs, ids, type, n, why) => q('zone', obs, ids, type, n, why || g.rule.id),
      // Forget the observer's zones this rule (why) wrote before (the Pilot’s Sounding Lead replaces its older counts).
      unzone: (obs, why) => q('unzone', obs, why || g.rule.id),
      reveal(id, cause = 'rule') {
        const p = byId(s, id);
        if (!p || !p.alive || p.revealed || !canReveal(s, p, cause)) return false;
        q('reveal', id, cause);
        return true;
      },
      hide: id => q('hide', id),
      // A Barbed trap's barb holds and is spent (docs/STACKING.md 7.2).
      barb: id => q('barb', id),
      // A count a piece keeps for itself this fight (Fleet's runs again), in no view of the other side's; kept only if
      // the extra move armed in the same firing is granted.
      combatMark: (id, mark) => q('combatMark', id, mark),
      // by: how many (one by default; Travelling Snare adds a step a copy).
      count: (id, key, by) => q('count', id, key, by),
      // opts: { swap: false (a feint: both face down, nothing traded), known: [types none of eligible is], why }.
      trade: (aId, bId, eligible, opts) => q('trade', aId, bId, eligible, opts || {}),
      enter: (side, spec, opts) => q('enter', side, spec, opts || {}),
      arm: (side, extra) => q('arm', side, extra),
      // What a rule keeps between events for a side (s.memo[side][key]; null forgets it). Public: both views hold it.
      memo: (side, key, value, requiresArm = false) => q('memo', side, key, value, requiresArm,
        // The kept actions (the bank) as this rule read them: two rules that keep actions on one event both keep them.
        key === 'bank' ? JSON.stringify((s.memo && s.memo[side] && s.memo[side].bank) || []) : undefined),
      terrain: (r, c, lake) => q('terrain', r, c, lake),
      // A piece of `side` goes to an empty square without a fight (the Shaft, the Whistle): one step, as far as the
      // marks are concerned. how names it in the 'moved' event.
      shift: (id, r, c, how) => q('shift', id, r, c, how),
      // Two pieces of one side change squares (Moving Day): not a move, so neither is marked; each keeps its id and marks.
      swap: (aId, bId) => q('swap', aId, bId),
      // Combat rules: a face a piece wears comes off, with a maskBroken note (why: 'move', 'pressure'...).
      unmask: (id, why) => q('unmask', id, why),
      // A hidden piece puts on a face in the fight (the Boston Calling Card): what the other side's view shows of it from now.
      mask: (id, type) => q('mask', id, type),
      // Borrowed Skin (js/occult.js): hidden again wearing a kind, what the other side learned of it kept (never forget()).
      skin: (id, type) => q('skin', id, type),
      // A piece is carried to an empty square (the Drowning Vault's float): not a move, so it is not marked.
      place: (id, r, c) => q('place', id, r, c),
      // The sea takes whole rows (the Drowning Vault): see floodRows.
      flood: rows => q('flood', rows),
      // A piece is held (the Restraint): it neither moves nor attacks for its side's next n turns.
      hold: (id, n) => q('hold', id, n),
      // A piece falters (the Grand Army's morale): it makes no attack on its side's next turn (this one, if it is
      // its side's turn now and it has not ended). Public.
      falter: id => q('falter', id),
      // A piece is destroyed outside a fight (the Mob): revealed, then fallen, its killer credited.
      slay: (id, killerId, cause) => q('slay', id, killerId, cause),
      // An engine's steam (the Works), public.
      steam: (id, n) => q('steam', id, n),
      // A piece of the other side's turns to `side` for the rest of the fight (Committal), face up.
      convert: (id, side) => q('convert', id, side),
      // A side gains n more uses of an action or rule this fight (Advance, Offerings).
      gain: (side, id, n) => q('gain', side, id, n),
      // Two pieces of a side become one for the fight (the Hymn): b leaves the board as fallen, a becomes `to` with
      // both pieces' abilities. Both should be revealed first (the act shows them).
      fuse: (aId, bId, to) => q('fuse', aId, bId, to),
      // A piece's abilities for the rest of the fight (the Picked Slips, the Many-Named Anatomy Chart): `add` (an ability or a
      // list) joins them, one copy of each in `drop` leaves. Never its unit's, so the roster keeps its own and nothing
      // outlasts the fight; its side's memo.lent (private) keeps what is lent, for the piece's card.
      lend: (id, add, drop) => q('lend', id, [].concat(add || []), drop || []),
      // A count in a side's memo (the Watch's trap bag) changes by n, read as it applies: two rules that add to it on
      // one event both add (fx.memo would write what each read, and the last would win). Never below 0; a count the
      // memo does not hold stays unheld.
      bump: (side, key, n) => q('bump', side, key, n),
      spend: (side, id) => q('spend', side, id || g.rule.id),
      pool: (r, c, pieceId) => q('pool', r, c, pieceId || null),
      spread: () => q('spread'),
      borrow: (id, side) => q('borrow', id, side),
      pile: (id, hostId) => q('pile', id, hostId),
      // A master wakes (the wake rule): its burst, its awake twists and doctrine (wakeUp).
      wake: side => q('wake', side),
      rand: () => ruleRand(s),   // a draw now, from the rules' own dice
    };
  }
  /* One rule's own `call` hook, fired now as an event of its own, outside the engine's events: a hook the run calls
   * (Broken's fear, docs/SANITY.md 4). The rule need not be held. Returns the event ({ fired, reveals, notes }). */
  function callRule(s, id, side, ctx) {
    const rule = RULES[id];
    if (!rule || typeof rule.call !== 'function') return null;
    ensureRuleState(s);
    return withEvent(s, {}, ev => {
      const g = { rule, side, effects: [], entries: [] };
      const out = rule.call(s, ctx || {}, side, makeFx(s, g, []));
      const outs = out == null || out === false ? [] : Array.isArray(out) ? out : [out];
      if (!outs.length && !g.effects.length) return ev;
      g.entries = outs.map(e => entryOf(rule, side, e));
      applyGroup(s, g, 0);
      return ev;
    });
  }
  /* A bank written by a rule that read it as `base`, after another rule of the same event changed it to `cur`: the
   * entries this rule took out come out of cur, and the entries it added go on (each entry matched whole). */
  function mergeBank(cur, base, value) {
    const key = x => JSON.stringify(x), out = cur.map(x => JSON.parse(JSON.stringify(x)));
    const left = value.map(key);
    for (const b of base) {
      const i = left.indexOf(key(b));
      if (i >= 0) { left.splice(i, 1); continue; }
      const j = out.findIndex(x => key(x) === key(b));
      if (j >= 0) out.splice(j, 1);
    }
    for (const k of left) out.push(JSON.parse(k));
    return out;
  }
  function applyGroup(s, g, depth) {
    const sc = scopeOf(s), ev = sc.ev;
    // What found a piece out, for ev.revealCause: a rule's firing ('rule:<id>') or an action ('act:<id>').
    const byWas = sc.by;
    sc.by = (ACTIONS[g.rule.id] && !RULES[g.rule.id] ? 'act:' : 'rule:') + g.rule.id;
    try { applyEffects(s, g, depth, sc, ev); } finally { sc.by = byWas; }
  }
  function applyEffects(s, g, depth, sc, ev) {
    // An extra move is granted only if a legal move exists under its lock; otherwise nothing is armed and the
    // rule's use is not spent, and the report says why.
    let refused = null;
    for (const e of g.effects) if (e[0] === 'arm') { const why = armRefusal(s, e[1], e[2]); if (why) refused = why; }
    for (const e of g.effects) {
      const [k, a, b, c, d, w] = e;
      if (refused && (k === 'arm' || k === 'spend' || k === 'count' || k === 'memo' && d)) continue;
      if (k === 'learn') learn(s, a, b, c, d);
      else if (k === 'zone') learn(s, a, { ids: b, type: c, n: d }, null, w);
      else if (k === 'reveal') { const p = byId(s, a); if (p && p.alive && !p.revealed) { reveal(s, p, b, depth + 1); checkMaskContradictions(s, ev.notes); } }
      else if (k === 'hide') { const p = byId(s, a); if (p && hideable(p)) { p.revealed = false; p.seen = null; p.mask = null; forget(s, [p.id]); ev.shaded = p.id; } }
      else if (k === 'combatMark') { const p = byId(s, a); if (p) p.combatMark = { ...p.combatMark, ...b }; }
      else if (k === 'count') { const p = byId(s, a); if (p) p[b] = clampMany((p[b] || 0) + (c > 0 ? c : 1)); }
      else if (k === 'barb') { const p = byId(s, a); if (p && p.barbs > 0) p.barbs--; }
      else if (k === 'unzone') { if (s.zones && s.zones[a]) s.zones[a] = s.zones[a].filter(z => z.why !== b); }
      else if (k === 'trade') trade(s, g.side, a, b, c, (d && d.why) || g.rule.id, d);
      else if (k === 'enter') {
        // The Barracks Door (js/catalog-relics.js): no fresh piece enters for its holder in battle (a reserve, a
        // reinforcement, a new piece); a fallen piece raised by its id still rises, and opts.past lets a rule's own
        // piece through (the Officers’ Pier Glass’ copy, made as the fight starts).
        if (typeof b !== 'string' && s.phase === 'battle' && s.mods[a] && s.mods[a].doorThatCloses && !(c && c.past)) continue;
        if (c.reserveSource) {
          const at = backSquareNear(s, a, 0, c.column);
          const id = at && enterPiece(s, a, b, { at, revealed: typeof b === 'string' });
          if (id) {
            // Hollow Return and Second Heart (a mutation) return the piece itself, once a fight, kept by its id.
            const hollow = c.reserveSource === 'hollowReturn' || c.reserveSource === 'secondHeart';
            const rule = hollow ? c.reserveSource : 'reservePayoff';
            const key = hollow ? id : c.reserveSource;
            const used = s.memo[a][rule] ||= {};
            used[key] = (used[key] || 0) + 1;
            ev.fired.push({ rule, side: a, ids: [id], data: { kind: c.reserveSource }, seen: 'all' });
            if (hollow && depth === 0) fire(s, 'entered', { side: a, piece: byId(s, id) }, depth + 1);
            // This leaf notification only records relic marks; also report reserves called by a nested kill.
            if (!hollow) fire(s, 'reserveEntered', { side: a, piece: byId(s, id), source: c.reserveSource }, Math.min(depth + 1, 1));
          }
        } else {
          const id = enterPiece(s, a, b, c);
          if (id && typeof b === 'string' && depth === 0) fire(s, 'entered', { side: a, piece: byId(s, id) }, depth + 1);
        }
      }
      else if (k === 'arm') armExtra(s, a, b);
      else if (k === 'memo' && b === 'bank' && typeof w === 'string' && c != null && JSON.stringify(s.memo[a].bank || []) !== w) s.memo[a].bank = mergeBank(s.memo[a].bank || [], JSON.parse(w), c);
      else if (k === 'memo') { if (c == null) delete s.memo[a][b]; else s.memo[a][b] = JSON.parse(JSON.stringify(c)); }
      else if (k === 'terrain') { const i = a * s.cols + b; if (inBounds(s, a, b) && !(c && pieceAt(s, a, b))) s.lakeGrid[i] = c ? 1 : 0; }
      else if (k === 'spend') { const u = s.uses[a]; if (u && u[b] > 0) u[b]--; }
      else if (k === 'bump') { const m = s.memo[a], v = m && m[b]; if (Number.isSafeInteger(v) && Number.isSafeInteger(v + c)) m[b] = Math.max(0, v + c); }
      else if (k === 'wake') wakeUp(s, a, ev);
      else if (k === 'shift') shiftPiece(s, a, b, c, d, depth, ev);
      else if (k === 'swap') { const x = byId(s, a), y = byId(s, b); if (x && y && x !== y && x.alive && y.alive) { const r0 = x.r, c0 = x.c; x.r = y.r; x.c = y.c; y.r = r0; y.c = c0; } }
      else if (k === 'unmask') { const p = byId(s, a); if (p && p.alive && p.mask) { p.mask = null; ev.notes.push({ kind: 'maskBroken', id: p.id, why: b || 'rule' }); } }
      else if (k === 'mask') { const p = byId(s, a); if (p && p.alive && !p.revealed && !p.mask && b && INFO[b] && !unmaskable(s, p)) p.mask = b; }
      else if (k === 'skin') { const p = byId(s, a); if (p && p.alive && hideable(p) && b && INFO[b] && !unmaskable(s, p)) { p.revealed = false; p.seen = null; p.mask = b; ev.shaded = p.id; } }
      else if (k === 'flood') floodRows(s, a, depth, ev);
      else if (k === 'place') { const x = byId(s, a); if (x && x.alive && inBounds(s, b, c) && !isLake(s, b, c) && !pieceAt(s, b, c)) { x.r = b; x.c = c; } }
      else if (k === 'fuse') fusePieces(s, a, b, c, depth, ev);
      else if (k === 'steam') { const p = byId(s, a); if (p && p.alive) p.steam = b; }
      else if (k === 'gain') { const u = s.uses[a]; if (u) u[b] = (u[b] || 0) + c; }
      else if (k === 'lend') {
        const p = byId(s, a);
        if (p) {
          const less = list => { const out = (list || []).slice(); for (const x of c) { const i = out.indexOf(x); if (i >= 0) out.splice(i, 1); } return out; };
          p.quirks = less(p.quirks).concat(b);
          const L = s.memo[p.owner].lent = Object.assign({}, s.memo[p.owner].lent);
          const now = less(L[p.id]).concat(b);
          if (now.length) L[p.id] = now; else delete L[p.id];
        }
      }
      else if (k === 'convert') convertPiece(s, a, b, ev);
      else if (k === 'slay') {
        const p = byId(s, a), kl = b ? byId(s, b) : null;
        if (p && p.alive) {
          const wasRevealed = p.revealed;
          if (!p.revealed) { reveal(s, p, 'rule', depth + 1); checkMaskContradictions(s, ev.notes); }
          const kk = fall(s, p, kl, { cause: c || 'rule', wasRevealed });
          if (kl) credit(s, kl, p);
          fire(s, 'killed', Object.assign({ side: kl ? kl.owner : opponent(p.owner) }, kk), depth + 1);
          if (s.phase === 'battle') endChecks(s, null, kl ? kl.owner : opponent(p.owner));
        }
      }
      else if (k === 'hold') { const p = byId(s, a); if (p && p.alive) p.heldLoss = Math.max(p.heldLoss || 0, armyLoss(s, p.owner) + b); }
      else if (k === 'falter') { const p = byId(s, a); if (p && p.alive) p.falter = Math.max(p.falter || 0, ((s.moves && s.moves[p.owner]) || 0) + 1); }
      else if (k === 'pool') addPool(s, g.side, a, b, c);
      else if (k === 'spread') spreadPools(s, g.side);
      else if (k === 'borrow') borrowPiece(s, a, b);
      else if (k === 'pile') {
        const p = byId(s, a), host = byId(s, b);
        if (p && host && pileOnto(s, p, host)) { p.moved = true; fire(s, 'moved', { side: p.owner, piece: p, from: null, to: [host.r, host.c], how: 'pile' }, depth + 1); }
      }
    }
    if (g.effects.some(e => e[0] === 'shift' || e[0] === 'swap' || e[0] === 'place')) { const seen = eyesLook(s); if (seen.length) { ev.eyeSeen = (ev.eyeSeen || []).concat(seen); checkMaskContradictions(s, ev.notes); } }
    for (const en of g.entries) { if (refused) en.data.refused = refused; ev.fired.push(en); }
  }
  /* The Drowning Vault (docs/ORDEALS.md 3.28): the sea takes whole rows. Every square of them becomes water at once (so
   * nothing stands up on them again); each Volume standing there floats to the nearest empty square of the next dry row
   * toward the middle (straight ahead first, then the nearest, then toward the centre), shown, and not marked as moved;
   * every other piece there drowns: shown, then fallen with no killer (cause 'drown'), so nothing that needs a killer
   * fires. A Volume with nowhere to go keeps its square, which stays dry. Both sides alike. */
  function floodRows(s, rows, depth, ev) {
    rows = (rows || []).filter(r => r >= 0 && r < s.rows);
    if (!rows.length) return { drowned: [], floated: [] };
    const out = { drowned: [], floated: [] };
    for (const r of rows) for (let c = 0; c < s.cols; c++) s.lakeGrid[r * s.cols + c] = 1;
    const here = s.pieces.filter(p => p.alive && rows.indexOf(p.r) >= 0).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const mid = (s.cols - 1) / 2, half = (s.rows - 1) / 2;
    for (const p of here.filter(x => x.type === 'banner')) {
      const dir = p.r < half ? 1 : -1;
      let best = null;
      for (let r = p.r + dir; r >= 0 && r < s.rows && !best; r += dir) {
        for (let c = 0; c < s.cols; c++) {
          if (isLake(s, r, c) || pieceAt(s, r, c)) continue;
          const k = [Math.abs(c - p.c), Math.abs(c - mid), c];
          if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && (k[1] < best.k[1] || (k[1] === best.k[1] && k[2] < best.k[2])))) best = { r, c, k };
        }
      }
      if (!best) { s.lakeGrid[p.r * s.cols + p.c] = 0; continue; }
      p.r = best.r; p.c = best.c;
      out.floated.push(p.id);
      if (!p.revealed) reveal(s, p, 'rule', depth + 1);
    }
    for (const p of here.filter(x => x.type !== 'banner')) {
      if (!p.alive) continue;
      const wasRevealed = p.revealed;
      if (!p.revealed) reveal(s, p, 'rule', depth + 1);
      const kk = fall(s, p, null, { cause: 'drown', wasRevealed });
      out.drowned.push(p.id);
      fire(s, 'killed', Object.assign({ side: opponent(p.owner) }, kk), depth + 1);
    }
    checkMaskContradictions(s, ev.notes);
    if (s.phase === 'battle') endChecks(s, null, 'player');
    return out;
  }
  /* Committal (the Asylum): a piece changes sides for the rest of the fight, face up. The counts follow it; what
   * either side noted of it is void (it is face up now); its hold ends. */
  function convertPiece(s, id, side, ev) {
    const p = byId(s, id);
    if (!p || !p.alive || p.owner === side || p.type === 'banner') return false;
    const from = p.owner;
    if (!p.revealed) reveal(s, p, 'rule');
    s.armies[from][p.type] = Math.max(0, (s.armies[from][p.type] || 0) - 1);
    s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
    if (s.strength) { s.strength[from] -= STRENGTH[p.type] || 0; s.strength[side] += STRENGTH[p.type] || 0; }
    forget(s, [p.id]);
    // The abilities it held as it turned (Admission may keep one under its flag: js/run.js admissionAbility).
    if (p.quirks && p.quirks.length && s.mods[side] && s.mods[side].xf_admissionAbility) p.formerQuirks = p.quirks.slice();
    p.owner = side; p.committed = true; p.heldLoss = 0; p.unit = null; p.quirks = []; p.mask = null; p.withdraws = 0; p.withdrawFrom = [];
    p.revealed = true; p.seen = p.seen || 'rule';
    if (s.lastMoved && s.lastMoved[from] === p.id) s.lastMoved[from] = null;
    endChecks(s, null, side);
    return true;
  }
  function fusePieces(s, aId, bId, to, depth, ev) {
    const a = byId(s, aId), b = byId(s, bId);
    if (!a || !b || a === b || !a.alive || !b.alive || a.owner !== b.owner || !INFO[to]) return false;
    const side = a.owner, from = a.type;
    // Every copy of b's abilities goes into a, as the Binding keeps them (docs/STACKING.md 4.3).
    for (const q of b.quirks || []) (a.quirks = a.quirks || []).push(q);
    a.kills = (a.kills || 0) + (b.kills || 0);
    if (b.turnKills) a.turnKills = (a.turnKills || 0) + b.turnKills;
    // b goes as a fallen piece does (public, counted), with no killer; a takes its new rank, and the counts follow.
    const k = fall(s, b, null, { cause: 'hymn' });
    s.armies[side][from] = Math.max(0, (s.armies[side][from] || 0) - 1);
    s.armies[side][to] = (s.armies[side][to] || 0) + 1;
    if (s.strength) s.strength[side] += (STRENGTH[to] || 0) - (STRENGTH[from] || 0);
    a.type = to;
    fire(s, 'killed', Object.assign({ side }, k), depth + 1);
    return true;
  }
  function shiftPiece(s, id, r, c, how, depth, ev) {
    const p = byId(s, id);
    if (!p || !p.alive || !inBounds(s, r, c) || isLake(s, r, c) || pieceAt(s, r, c)) return false;
    if (s.phase === 'battle' && rootedHolds(s, p)) return false;   // Rooted Flesh: nothing but its own move shifts it
    const me = p.owner, from = [p.r, p.c], m = s.mods[me] || MOD_DEFAULTS;
    // A kept maneuver (the two actions, js/grants.js: a free step made a maneuver) moves as its piece moves: a run of a
    // runner's crosses the ground between (a wire on it is sprung) and shows its reach, as any run does.
    const run = MANEUVER_SHIFTS.has(how) && (from[0] === r || from[1] === c) ? Math.abs(r - from[0]) + Math.abs(c - from[1]) : 1;
    const hit = wireHit(p, { r, c }, wireCells(s, opponent(me)), run < 2);
    if (hit && run > 1 && (hit[0] !== r || hit[1] !== c)) { r = hit[0]; c = hit[1]; }
    const dist = Math.abs(r - from[0]) + Math.abs(c - from[1]) > 1 && run > 1 ? Math.abs(r - from[0]) + Math.abs(c - from[1]) : 1;
    p.lastFrom = from; p.r = r; p.c = c;
    p.moved = true; p.steps = (p.steps || 0) + 1; p.far = Math.max(p.far || 0, dist);
    if (dist > 1) p.movedFar = true;
    if (dist > 1 && p.mask && !m.masksHold && stepReach(m, p.mask) < dist) { ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'move' }); p.mask = null; }
    // A trap's free step of its own (the Living Mine, specialistStep) is no move of Creeping's: its charge stays
    // (docs/ACTION_ECONOMY.md section 5: every other shift of a trap spends it, as before).
    // A kept free step drawn from the bank (the action economy's flagged grants: Advance the Line, Drop Grate's own steps,
    // the Ratchet) is no move of Creeping's either.
    if (p.type === 'mine' && !trapsWalk(m) && how !== 'specialistStep' && how !== 'bank') p.moveOnce = 0;
    if (how === 'flywheel') p.steamShift = s.moves[me];
    // A dog that answers the Whistle shows it is a dog: a face of another kind comes off.
    const dogFace = how === 'whistle' && p.mask && !(m.pack && m.pack.indexOf(p.mask) >= 0);
    if (p.mask && ((!m.masksHold && !INFO[p.mask].mover) || dogFace)) { ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'move' }); p.mask = null; }
    if (s.lastMoved) s.lastMoved[me] = p.id;
    if (hit) springWire(s, p, from, hit, ev, depth + 1);
    else fire(s, 'moved', { side: me, piece: p, from, to: [r, c], span: dist, how: how || 'step' }, depth + 1);
    return true;
  }
  // The shifts that are kept maneuvers (the two actions): a free step of these may be a run.
  const MANEUVER_SHIFTS = new Set(['bank', 'emptyCartridge', 'ruthlessPursuit', 'specialistStep', 'peoplesArmy', 'flywheel']);
  /* The entries one observer may read: a rule seen only by its holder is dropped for the other side. */
  function firedFor(ev, observer) {
    return ((ev && ev.fired) || []).filter(e => e.seen !== 'owner' || e.side === observer);
  }

  /* ---------- What a side knows: facts and zones (3.6). learn, forget and trade are their only writers. ---------- */
  /* learn(s, obs, id, types, why): obs now knows piece id is none of types. learn(s, obs, {ids, type, n}, null, why):
   * obs knows exactly n of those pieces are of type (a zone). */
  function learn(s, obs, what, types, why) {
    ensureRuleState(s);
    if (what && typeof what === 'object' && Array.isArray(what.ids)) {
      s.zones[obs].push(Object.assign({ ids: what.ids.slice(), type: what.type, n: what.n, why: why || null }, what.atLeast ? { atLeast: true } : {}));
      return;
    }
    const cur = s.facts[obs][what] || [];
    for (const t of types || []) if (cur.indexOf(t) < 0) cur.push(t);
    s.facts[obs][what] = cur;
    // A reason is the rule's id, or { rule, cmp } where cmp = { at, high, ref? }: the piece is of rank `at` or
    // higher (high) or below it, said against the revealed piece of type `ref` when there is one.
    const w = why && typeof why === 'object' ? why : { rule: why || null };
    const entry = { rule: w.rule || null, out: (types || []).slice() };
    if (w.cmp) entry.cmp = Object.assign({}, w.cmp);
    (s.factWhy[obs][what] = s.factWhy[obs][what] || []).push(entry);
  }
  /* Everything known of these pieces is void (a re-hide, a rising, a shuffle): their facts go, and every zone that
   * holds one of them goes whole, so no stale count is left behind. */
  /* learnRuled(s, obs, id, types, why): obs knows piece id is none of types, by what a gate let it do (docs/ORDEALS.md
   * 4.4): movement evidence, relaxed with `moved` before faces and rule facts (Deduce), so a face that held keeps its
   * meaning. why: { rule, data }. */
  function learnRuled(s, obs, id, types, why) {
    ensureRuleState(s);
    if (!types || !types.length) return;
    const cur = s.ruled[obs][id] || [];
    for (const t of types) if (cur.indexOf(t) < 0) cur.push(t);
    s.ruled[obs][id] = cur;
    const w = why && typeof why === 'object' ? why : { rule: why || null };
    (s.ruledWhy[obs][id] = s.ruledWhy[obs][id] || []).push(Object.assign({ rule: w.rule || null, out: types.slice() }, w.data ? { data: Object.assign({}, w.data) } : {}));
  }
  function forget(s, ids) {
    ensureRuleState(s);
    for (const obs of ['player', 'enemy']) {
      for (const id of ids) { delete s.facts[obs][id]; delete s.factWhy[obs][id]; delete s.ruled[obs][id]; delete s.ruledWhy[obs][id]; }
      s.zones[obs] = s.zones[obs].filter(z => !z.ids.some(id => ids.indexOf(id) >= 0));
    }
  }
  /* A zone member that is found out (to the zone's observer) or falls leaves the zone; if it was of the zone's
   * type, the count drops by one. */
  function zoneDrop(s, p, observers) {
    if (!s.zones) return;
    for (const obs of observers || ['player', 'enemy']) {
      const zs = s.zones[obs] || [];
      for (const z of zs) {
        const i = z.ids.indexOf(p.id);
        if (i < 0) continue;
        z.ids.splice(i, 1);
        if (p.type === z.type) z.n--;
      }
      // An "at least" zone whose count has run out says nothing more.
      s.zones[obs] = zs.filter(z => z.ids.length > 0 && !(z.atLeast && z.n <= 0));
    }
  }
  /* An unseen trade (the Burglars' sleight, the Informer’s Letters, and later the Coal-Hole Cover, the False-Bottomed Valise and the Thimblerigger’s
   * Cups; docs/ROGUELIKE.md 3.6). a and b swap identities at fixed squares (ids stay on their squares) and both are
   * face down. Disguises stay on their squares, as the other side saw them, so nothing in its view changes. The other
   * side keeps exactly what is still true, over the public set `eligible` (the pieces that could have traded, as it
   * sees them):
   *   1. each eligible piece's exclusions become the intersection of the exclusions of all of them (a revealed
   *      piece counts as "every type but its own"): each now holds the old type of some eligible piece; with
   *      opts.known, the kinds the rule's own public partner rule says none of them is (the Informer’s Letters: never a
   *      trap or the Volume, where the pair is public);
   *   2. for each type that was revealed among them, a zone over the hidden ones: at least that many are of it (a
   *      partner that was hidden may be of the same kind);
   *   3. a zone that held some of them but not all is void;
   *   4. a long move seen on one of them is kept only if every one of them made one (a runner's square may now hold
   *      a 4): the marks loosen and never lie. "Moved" stays with the square: a partner is never a trap or the Volume.
   * Wiping only a's and b's facts would tell which two traded.
   * opts.swap === false: a feint. Nothing is traded, but both go face down and the other side's notes are
   * rewritten exactly as for a trade, so it cannot tell the two apart.
   * The partner rules (3.6): a trap or the Volume is never traded unless opts.trap or opts.volume (the Coal-Hole Cover’s
   * trap, the False-Bottomed Valise’s Volume) says so. Returns false (nothing done) for a trade the rules refuse. */
  const IDENTITY_FIELDS = ['type', 'unit', 'quirks', 'admitted', 'committed', 'raisedBy', 'kills', 'turnKills', 'withdraws', 'withdrawFrom', 'moveOnce', 'barbs', 'fleetRuns', 'locksteps', 'seatThefts', 'marshalOrders', 'combatMark', 'everRevealed', 'boneTurn', 'rootTurn'];

  function trade(s, side, aId, bId, eligible, why, opts) {
    ensureRuleState(s);
    opts = opts || {};
    const a = byId(s, aId), b = byId(s, bId);
    if (!a || !b || a === b || a.owner !== side || b.owner !== side || !a.alive || !b.alive) return false;
    for (const p of [a, b]) {
      if (p.type === 'mine' && !opts.trap) return false;
      if (p.type === 'banner' && !opts.volume) return false;
      if (!hideable(p) || bound(s, p)) return false;
    }
    // At most one Volume relocation a fight, from every source together (docs/ROGUELIKE.md 2): only the False-Bottomed Valise
    // passes opts.volume, once a fight, and this count (hidden: a feint does not move it) holds the line for any later
    // source. A feint relocates nothing and is never refused for it.
    const movesBook = opts.swap !== false && (a.type === 'banner' || b.type === 'banner');
    if (movesBook) {
      if (!s.volumeMoves) s.volumeMoves = { player: 0, enemy: 0 };
      // One relocation a fight, or one for each copy of the False-Bottomed Valise (docs/STACKING.md 8.1).
      if ((s.volumeMoves[side] || 0) >= Math.max(1, copies(s.mods && s.mods[side], 'elasticDefense'))) return false;
      s.volumeMoves[side] = (s.volumeMoves[side] || 0) + 1;
    }
    const obs = opponent(side);
    const elig = (eligible || [aId, bId]).map(id => byId(s, id)).filter(p => p && p.owner === side && p.alive);
    for (const p of [a, b]) if (elig.indexOf(p) < 0) elig.push(p);
    const exOf = p => p.revealed ? TYPES.filter(t => t !== p.type) : (s.facts[obs][p.id] || []);
    const known = opts.known || [];
    const inter = TYPES.filter(t => known.indexOf(t) >= 0 || elig.every(p => exOf(p).indexOf(t) >= 0));
    // What a gate ruled out (docs/ORDEALS.md 4.4) follows the identity as the facts do: each keeps only what is true of
    // every eligible piece (a revealed one is "every type but its own"); read before the swap, written after it.
    const ruOf = p => p.revealed ? TYPES.filter(t => t !== p.type) : (s.ruled[obs][p.id] || []);
    const ruInter = TYPES.filter(t => elig.every(p => ruOf(p).indexOf(t) >= 0));
    const shown = {};
    for (const p of elig) if (p.revealed) shown[p.type] = (shown[p.type] || 0) + 1;
    if (opts.swap !== false) for (const k of IDENTITY_FIELDS) { const t = a[k]; a[k] = b[k]; b[k] = t; if (a[k] === undefined) delete a[k]; if (b[k] === undefined) delete b[k]; }
    for (const p of [a, b]) { p.revealed = false; p.seen = null; }
    // A kept action (the bank, js/revisions.js) is its soldier's: it follows the face it traded to, so a trade never
    // hands it to another soldier nor gives a spent one back.
    const bank = opts.swap !== false && s.memo && s.memo[side] && s.memo[side].bank;
    if (bank && bank.length) s.memo[side].bank = bank.map(x => x.by === a.id ? Object.assign({}, x, { by: b.id }) : x.by === b.id ? Object.assign({}, x, { by: a.id }) : x);
    const ids = elig.map(p => p.id);
    for (const p of elig) delete p.lidlessSeen;
    s.zones[obs] = s.zones[obs].filter(z => !(z.ids.some(id => ids.indexOf(id) >= 0) && !ids.every(id => z.ids.indexOf(id) >= 0 || byId(s, id).revealed)));
    for (const p of elig) {
      if (inter.length) { s.facts[obs][p.id] = inter.slice(); s.factWhy[obs][p.id] = [{ rule: why || 'trade', out: inter.slice() }]; }
      else { delete s.facts[obs][p.id]; delete s.factWhy[obs][p.id]; }
      if (ruInter.length) { s.ruled[obs][p.id] = ruInter.slice(); s.ruledWhy[obs][p.id] = [{ rule: why || 'trade', out: ruInter.slice() }]; }
      else { delete s.ruled[obs][p.id]; delete s.ruledWhy[obs][p.id]; }
    }
    const hiddenIds = elig.filter(p => !p.revealed).map(p => p.id);
    for (const t in shown) {
      const still = elig.filter(p => p.revealed && p.type === t).length;
      if (shown[t] - still > 0 && hiddenIds.length) s.zones[obs].push({ ids: hiddenIds.slice(), type: t, n: shown[t] - still, why: why || 'trade', atLeast: true });
    }
    if (!elig.every(p => p.movedFar)) for (const p of elig) if (p.movedFar || (p.far || 0) > 1) { p.movedFar = false; p.far = Math.min(p.far || 0, 1); }
    // A visible wire follows its trap identity through a trade, not its old board slot.
    // Every segment the Spare Spool added follows its traps the same way.
    for (const w of [s.memo[side]?.wire].concat(s.memo[side]?.wireSegs || [])) {
      if (!w) continue;
      if (opts.swap !== false) for (const k of ['a', 'b']) {
        if (w[k] === aId) w[k] = bId;
        else if (w[k] === bId) w[k] = aId;
      }
      for (const id of [w.a, w.b]) {
        const anchor = byId(s, id);
        if (anchor?.alive && anchor.type === 'mine' && !anchor.revealed) reveal(s, anchor, 'act');
      }
    }
    // A fallen piece's killer is named while it stands known: one of these is no longer what it was.
    for (const q of s.pieces) if (!q.alive && q.killerId && ids.indexOf(q.killerId) >= 0) q.killerId = null;
    return true;
  }

  /* A piece no trade, feint or shuffle may move (docs/ORDEALS.md D-trades: a binding mark, Skin for Skin's skin, the
   * Glutton's meals, the Rider's ridden piece before it moves): any rule its side holds whose binds(s, p) says so.
   * Read from public marks. */
  function bound(s, p) {
    for (const id of RULE_ORDER) { const ru = RULES[id]; if (ru.binds && holders(s, ru, p.owner).length && ru.binds(s, p)) return true; }
    return false;
  }
  /* A piece stands up on the back rows of its side: a fallen piece rising (spec: its id) or a new one (spec:
   * { type, unit, quirks, id }). Face down, on an empty square of the back row if there is one. rng: the dice to
   * place it with (nextRand by default, as the Order's raise and the Restorer's mend always used). opts.at: that
   * square exactly (it must be empty; the Draft Wheel names it). opts.revealed: face up; a fallen piece whose face
   * both sides saw as it fell keeps it without a new sighting (nothing is learned). */
  function enterPiece(s, side, spec, opts) {
    opts = opts || {};
    const rng = opts.rng || (() => nextRand(s));
    let sq = null;
    if (opts.at) {
      const [r, c] = opts.at;
      if (!inBounds(s, r, c) || isLake(s, r, c) || pieceAt(s, r, c)) return null;
      sq = { r, c };
    } else {
      const free = entryFree(s, side);
      if (!free.length) return null;
      const back = free.filter(f => f.r === backRow(s, side));
      const pool = back.length ? back : free;
      sq = pool[Math.floor(rng() * pool.length)];
    }
    let p = typeof spec === 'string' ? byId(s, spec) : null;
    const wasShown = !!(p && p.revealed && p.seen !== 'start');
    if (typeof spec === 'string') {
      if (!p || p.owner !== side || p.alive || p.type === 'banner') return null;
    } else {
      const n = s.pieces.filter(q => q.owner === side).length;
      p = { id: spec.id || (side === 'player' ? 'p' : 'e') + 'n' + n, owner: side, type: spec.type, r: sq.r, c: sq.c,
        unit: spec.unit || null, ...(spec.admitted ? { admitted: spec.admitted } : {}), ...(spec.temp ? { temp: true } : {}), ...(spec.career ? { career: spec.career } : {}), quirks: (spec.quirks || []).slice(), alive: false, kills: 0, moveOnce: 0, withdraws: 0, withdrawFrom: [] };
      s.pieces.push(p);
      s.armies[side][p.type] = (s.armies[side][p.type] || 0) + 1;
      // A piece that enters mid-fight counts in the stalemate score from its entry.
      if (s.strength) s.strength[side] += STRENGTH[p.type] || 0;
    }
    Object.assign(p, { alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0, lastFrom: null, r: sq.r, c: sq.c, killedBy: null, killerId: null });
    // A trap that stands up again walks as its side's traps do (the Pedlar’s Barrow, the Gull Row Wards).
    if (p.type === 'mine' && trapsWalk(s.mods && s.mods[side])) p.moveOnce = 1;
    forget(s, [p.id]);
    // A fallen piece that stands up again is a fresh body: a rule that keeps marks by piece (Weary Feet's rest, Skin
    // for Skin's skin, the Ebb's sinking) drops this piece's marks (its `rises` hook; docs/ORDEALS.md 3.4 Edges: a raised
    // piece enters unrested).
    if (typeof spec === 'string') { risen(s, p); dryPools(s, p.id); }
    if (opts.revealed && wasShown) { p.revealed = true; p.seen = 'rule'; }
    else if (opts.revealed) reveal(s, p, 'rule');
    return p.id;
  }

  function risen(s, p) { for (const id of RULE_ORDER) { const ru = RULES[id]; if (ru.rises && holders(s, ru, p.owner).length) ru.rises(s, p); } }
  /* The empty square of side's back row nearest [r, c] (fewest columns away, then nearest the middle), or null when
   * the back row is full. */
  /* The empty squares a side's pieces stand up on: its own deploy rows; or, where the sea has taken every square of
   * them (the Drowning Vault, docs/ORDEALS.md 3.28), the nearest row toward the middle with an empty square. */
  const dryRow = (s, r) => { for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c)) return true; return false; };
  function entryFree(s, side) {
    const [a, b] = zoneRows(s, side), free = [];
    let dry = false;
    for (let r = a; r <= b; r++) for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c)) { dry = true; if (!pieceAt(s, r, c)) free.push({ r, c }); }
    if (dry) return free;
    const step = side === 'enemy' ? 1 : -1;
    for (let r = side === 'enemy' ? b + 1 : a - 1; r >= 0 && r < s.rows; r += step) {
      for (let c = 0; c < s.cols; c++) if (!isLake(s, r, c) && !pieceAt(s, r, c)) free.push({ r, c });
      if (free.length) break;
    }
    return free;
  }
  // A side's back row for a rising: its own, or the nearest row toward the middle with dry ground (the Drowning Vault).
  function riseRow(s, side) {
    let br = backRow(s, side);
    const step = side === 'enemy' ? 1 : -1;
    while (!dryRow(s, br) && br + step >= 0 && br + step < s.rows) br += step;
    return br;
  }
  function backSquareNear(s, side, r, c, not) {
    const br = riseRow(s, side), mid = (s.cols - 1) / 2;
    let best = null;
    for (let cc = 0; cc < s.cols; cc++) {
      if (isLake(s, br, cc) || pieceAt(s, br, cc) || (not && not.some(x => x[0] === br && x[1] === cc))) continue;
      const k = [Math.abs(cc - c), Math.abs(cc - mid), cc];
      if (!best || k[0] < best.k[0] || (k[0] === best.k[0] && (k[1] < best.k[1] || (k[1] === best.k[1] && k[2] < best.k[2])))) best = { r: br, c: cc, k };
    }
    return best ? [best.r, best.c] : null;
  }

  /* ---------- Extra moves (3.5) ----------
   * s.extra[side] = { armed: true, lock, noAttack, noHidden, src }: the side moves again this turn, under the lock
   * ({ only: id }, { among: ids }, { not: ids }, or 'different': not a piece that already moved this turn).
   * { primed: true, ... } (Forward!): the next move of the turn arms one. Every source shares one cap on the horrors'
   * turn: at most three moves in one turn (maxMoves). Your turn has none (uncapped, the owner's word of 7 December 2026). */
  const MAX_MOVES_A_TURN = 3;
  /* Combat rules (docs/COMBAT.md): the hooks js/combat.js fills. The coordinated turn's are asked only while the side
   * holds the coord mod, and popQueue only once a rule the side holds (exploit, manuscript) has queued an extra move,
   * so a classic fight never reaches them. */
  const COMBAT_HOOKS = {};
  const combatOn = (s, side, id) => !!(s && s.mods && s.mods[side] && s.mods[side][id]);
  /* The action economy (docs/ACTION_ECONOMY.md, js/grants.js fills these): with the grants flag a grant that finds the
   * slot taken waits on the pending list instead of being refused or overwriting it, and the turn's ceiling replaces
   * the move cap. Without the flag none of them is asked. EMERGENCY_MOVES ends a horrors' turn that runs away whatever
   * the rules say: a guard for simulations, never reached by a rule working as written. Your turn has none (uncapped). */
  const EMERGENCY_MOVES = 48;
  /* A guard for simulations alone (the two actions: a relic's actions have no limit, so a bot that always takes the next
   * one could play one turn for ever). Where there is no page (Node: the tests and the playbots) your turn arms no extra
   * action past SIM_GUARD.moves moves; in the game (a browser) it is null and your turn has no limit. A test may set it. */
  const SIM_GUARD = { moves: typeof window === 'undefined' && typeof document === 'undefined' ? 40 : null };
  const GRANT_HOOKS = {};
  const grantMode = (s, side) => !!(GRANT_HOOKS.on && GRANT_HOOKS.on(s, side));
  function lockAllows(s, side, lock, id) {
    if (!lock) return true;
    if (lock === 'different') return (s.movedThisTurn && s.movedThisTurn[side] || []).indexOf(id) < 0;
    if (lock.only) return id === lock.only;
    if (lock.among) return lock.among.indexOf(id) >= 0;
    if (lock.not) return lock.not.indexOf(id) < 0;
    return true;
  }
  /* ---------- The chain (docs/ENGINE_REWORK.md section 6) ----------
   * A link is every action your side takes in its turn: each move (a baseline action's, an extra action's, a march's
   * step), each turn-using action, your signature, and a free action that moves a piece of yours or takes a kept Recon
   * or Swap. One action that moves many pieces is one link. A plain turn is a chain of 2; go again and every extra action
   * add to it. It is for show alone (the plaque, its bell, the end card's record, the bots' measure): no rule reads it.
   * memo.links { key, n } is the turn's count, memo.chainBest the fight's longest (public: both sides saw every action).
   * Your side's alone: the horrors' turns are not counted. ev.chain is the count after the event. */
  function noteLink(s, side, ev) {
    if (!uncapped(side) || !s.memo || !s.memo[side] || s.turn !== side) return;
    const key = (s.moves && s.moves[side]) || 0, L = s.memo[side].links;
    const n = (L && L.key === key ? L.n : 0) + 1;
    s.memo[side].links = { key, n };
    if (n > (s.memo[side].chainBest || 0)) s.memo[side].chainBest = n;
    if (ev) ev.chain = n;
  }
  // The side's chain this turn so far, and the fight's longest.
  const chainNow = (s, side) => { const L = s && s.memo && s.memo[side] && s.memo[side].links; return L && L.key === ((s.moves && s.moves[side]) || 0) ? L.n : 0; };
  const chainBest = (s, side) => (s && s.memo && s.memo[side] && s.memo[side].chainBest) || 0;
  // The squares of a side's pieces on the board, before a free action (whether it moved one: actionLinks).
  const linkProbe = (s, side) => { const m = new Map(); for (const p of s.pieces) if (p.owner === side && p.alive && p.r >= 0) m.set(p.id, p.r * 64 + p.c); return m; };
  function actionLinks(A, s, side, before, outs) {
    if (A.refusesExtra || A.endsTurn || A.endsGrants || A.kind === 'deploy') return false;
    if (A.kind === 'turn' || A.link) return true;
    if (outs.some(e => e && e.data && (e.data.kind === 'recon' || e.data.kind === 'swap'))) return true;
    for (const p of s.pieces) if (p.owner === side && p.alive && p.r >= 0 && before.has(p.id) && before.get(p.id) !== p.r * 64 + p.c) return true;
    return false;
  }
  // Go again (js/combat.js): the source whose pair a baseline action just began, for the price its rule asks.
  const noteAgain = (s, side, ev) => { const a = COMBAT_HOOKS.againBegun && COMBAT_HOOKS.againBegun(s, side); if (a) ev.againTaken = a; };

  function armRefusal(s, side, extra) {
    if (s.phase !== 'battle') return 'the fight is over';
    if (s.turn !== side) return 'not its turn';
    const gm = grantMode(s, side);
    // The two actions (js/grants.js, twoActions): the grant is tested as the maneuver or tactical action it is armed as,
    // and one that would go round (its source granted from this very board earlier in the turn) is refused.
    if (gm && GRANT_HOOKS.shape) extra = GRANT_HOOKS.shape(s, side, extra);
    if (gm && GRANT_HOOKS.looped && GRANT_HOOKS.looped(s, side, extra)) return 'a loop';
    // The grants flag: a grant not yet counted this turn (no gid) is refused past the turn's ceiling of grants.
    if (gm && !(extra && extra.gid) && GRANT_HOOKS.ceilingHit(s, side)) return 'the turn holds no more extra actions';
    if (!gm && extra?.ifEmpty && s.extra[side]) return 'another extra move is already armed';
    if (extra && extra.primed) return null;   // Forward!: the guard runs when the first move has been made
    // Three moves a turn, or more with Chain of Command’ copies (maxMoves). An extra that counts itself down
    // (extra.counted: Take Up the Sword chain of two or more, docs/STACKING.md 7.8) is bounded by its own count instead.
    if (!(extra && extra.counted) && (s.movedThisTurn[side] || []).length >= maxMoves(s, side)) return 'three moves a turn at most';
    if (gm && !uncapped(side) && (s.movedThisTurn[side] || []).length >= EMERGENCY_MOVES) return 'the turn ran away';
    if (gm && uncapped(side) && SIM_GUARD.moves && (s.movedThisTurn[side] || []).length >= SIM_GUARD.moves) return 'the turn ran away';
    const was = s.extra[side];
    s.extra[side] = Object.assign({}, extra, { armed: true });
    const any = legalMoves(s, side).length > 0;
    s.extra[side] = was;
    return any ? null : 'no legal move';
  }
  function armExtra(s, side, extra) {
    ensureRuleState(s);
    if (armRefusal(s, side, extra)) return false;
    // The grants flag: a grant that finds the slot taken (armed, or primed by Forward!) waits on the pending list; one
    // that finds it free is armed, and counted against the turn's ceiling the first time it is granted.
    if (grantMode(s, side)) {
      const fresh = !extra.gid;
      // The Echoed Order (a rite): each action of a tactic named this turn is armed once more a reading; the twins wait.
      const echo = fresh && GRANT_HOOKS.echoes ? GRANT_HOOKS.echoes(s, side, extra) : 0, raw = extra;
      const twins = () => { for (let i = 0; i < echo; i++) GRANT_HOOKS.queue(s, side, GRANT_HOOKS.decorate(s, side, GRANT_HOOKS.shape ? GRANT_HOOKS.shape(s, side, Object.assign({}, raw, { echo: true })) : Object.assign({}, raw, { echo: true }))); };
      if (GRANT_HOOKS.shape) extra = GRANT_HOOKS.shape(s, side, extra);
      if (fresh && GRANT_HOOKS.markLoop) GRANT_HOOKS.markLoop(s, side, extra);
      extra = GRANT_HOOKS.decorate(s, side, extra);
      const cur = s.extra[side];
      if (cur && (cur.armed || cur.primed)) { GRANT_HOOKS.queue(s, side, extra); twins(); return true; }
      if (fresh) GRANT_HOOKS.note(s, side, extra);
      if (echo) {
        if (extra.primed) s.extra[side] = Object.assign({}, extra);
        else { s.extra[side] = Object.assign({}, extra, { armed: true }); if (s.extra[side].lock === 'different') s.extra[side].lock = { not: s.movedThisTurn[side].slice() }; }
        twins();
        return true;
      }
    }
    if (extra.primed) { s.extra[side] = Object.assign({}, extra); return true; }
    s.extra[side] = Object.assign({}, extra, { armed: true });
    if (s.extra[side].lock === 'different') s.extra[side].lock = { not: s.movedThisTurn[side].slice() };
    return true;
  }

  /* ---------- Actions (3.4): every player-facing action, the same list for the screen, the AI and the bot ----------
   * { id, key, kind: 'free'|'turn', canUse(view, side), targets(view, side), apply(s, side, target, fx) }. */
  const ACTIONS = {};
  function defineAction(a) {
    if (!a || !a.id || ACTIONS[a.id]) throw new Error('Bad or repeated action: ' + (a && a.id));
    ACTIONS[a.id] = a;
    return a;
  }
  /* Use an action: the target is checked again against what the side's own view offers. Returns the event (its
   * firings in ev.fired, what it found out in ev.reveals), or null when the action or target is not allowed. */
  function useAction(s, side, id, target) {
    ensureRuleState(s);
    const A = ACTIONS[id];
    if (!A || s.phase !== 'battle' || turnHeld(s, side, A)) return null;
    // Combat rules (coord): a turn-using action takes one of the two baseline actions, by pieces not yet used.
    if (COMBAT_HOOKS.coordAllowsAction && combatOn(s, side, 'coord') && !COMBAT_HOOKS.coordAllowsAction(s, side, A, target)) return null;
    const view = viewFor(s, side);
    if (!A.canUse(view, side)) return null;
    const key = JSON.stringify(target == null ? null : target);
    if (!A.targets(view, side).some(t => JSON.stringify(t == null ? null : t) === key)) return null;
    const ev = { side, action: id, fired: [], reveals: [], notes: [] };
    // A turn-using action that keeps the turn (the flagged maneuvers, js/expansions.js: a Mason's barricade, the Dig's
    // demolition and burrows, the Whistle): read before it is applied, as it may change what it reads.
    const keeps = A.kind === 'turn' && typeof A.keepsTurn === 'function' && !!A.keepsTurn(s, side, target);
    const probe = uncapped(side) && s.turn === side ? linkProbe(s, side) : null;
    return withEvent(s, ev, () => {
      const g = { rule: RULES[id] || { id, seen: 'all' }, side, effects: [], entries: [] };
      const out = A.apply(s, side, target, makeFx(s, g));
      if (out === false) return null;
      const outs = out == null ? [] : Array.isArray(out) ? out : [out];
      g.entries = outs.map(e => entryOf(g.rule, side, e));
      applyGroup(s, g, 0);
      if (ev.fired.some(e => e.data.refused)) return null;
      // The chain: a link where the action is one (actionLinks).
      if (probe && actionLinks(A, s, side, probe, outs)) noteLink(s, side, ev);
      // An action taken (the action economy's second pass: the Asylum's Clinical Insight and Compulsion read it).
      if (s.phase === 'battle') fire(s, 'acted', { side, action: id, target, entries: outs }, 0);
      if (!endChecks(s, ev, side)) resolveArmyLoss(s, ev);
      // Stay (Breakthrough) clears the step and, when no chain follows, passes the turn.
      // Combat rules (the queue, coord): an extra move refused (Stay, Broken Spring, Decline) hands on to the next queued
      // extra move, and under coordinated turns to the baseline's actions left; End turn (endsTurn) ends it at once.
      if (s.passTurn) {
        const sd = s.passTurn;
        s.passTurn = null;
        if (s.phase === 'battle' && s.turn === sd && !(!A.endsTurn && refusedGoesOn(s, sd, ev))) checkEnd(s, ev);
        return ev;
      }
      // Combat rules: an action that refuses the armed extra move (Stand down) is no move of the side's: the same hand-on.
      if (A.refusesExtra && (combatOn(s, side, 'coord') || (s.memo && s.memo[side] && s.memo[side].xQueue))) {
        if (s.phase === 'battle' && s.turn === side && !refusedGoesOn(s, side, ev)) checkEnd(s, ev);
        return ev;
      }
      // A maneuver (keepsTurn): the action is no move of the turn's. In the classic rules the turn goes on to its move;
      // under coordinated turns it is the maneuver, and the tactical action is left.
      if (keeps && s.phase === 'battle' && s.turn === side) {
        ev.keptTurn = true;
        if (endChecks(s, ev, side)) return ev;
        if (COMBAT_HOOKS.coordRecord && combatOn(s, side, 'coord')) {
          const by = target && typeof target === 'object' ? target.by : target;
          // A collective maneuver (the Whistle under its flag) names its pieces in its entries.
          const named = typeof by === 'string' ? [by] : [];
          if (A.maneuverNames) for (const e of (Array.isArray(out) ? out : [out])) for (const x of (e && e.ids) || []) { const q = byId(s, x); if (q && q.owner === side && named.indexOf(x) < 0) named.push(x); }
          COMBAT_HOOKS.coordRecord(s, side, named, false);
          ev.coordAct = true;
          noteAgain(s, side, ev);
          if (COMBAT_HOOKS.coordContinues(s, side)) { ev.free = true; ev.coordNext = true; return ev; }
          checkEnd(s, ev);
          return ev;
        }
        if (hasRealMove(s, side)) ev.free = true; else checkEnd(s, ev);
        return ev;
      }
      // A turn-using action (Prod) is the side's move: the turn passes, with every check a move's end runs.
      // Combat rules (coord): it is one baseline action, by the pieces its target names (Survey's is the sapper's id);
      // after the first, the turn goes on for the second.
      if (A.kind === 'turn' && COMBAT_HOOKS.coordRecord && combatOn(s, side, 'coord') && s.phase === 'battle' && s.turn === side) {
        const named = typeof target === 'string' ? [target] : target && typeof target === 'object' ? ['by', 'a', 'b', 'id'].map(k => target[k]).filter(x => typeof x === 'string') : [];
        // Combat rules (coord): and the side's pieces the action names in its entries (the Whistle's dogs that stepped:
        // its target is a square), so none of them takes the turn's other action.
        for (const e of outs) for (const x of (e && e.ids) || []) if (named.indexOf(x) < 0) named.push(x);
        const ids = named.filter(x => { const q = byId(s, x); return q && q.owner === side; });
        COMBAT_HOOKS.coordRecord(s, side, ids, (A.coordAs || 'tactical') === 'tactical');
        ev.coordAct = true;
        noteAgain(s, side, ev);
        if (!endChecks(s, ev, side) && COMBAT_HOOKS.coordContinues(s, side)) { ev.free = true; ev.coordNext = true; return ev; }
      }
      // The grants flag (js/grants.js reconInGrant): a reconnaissance taken in place of an armed grant spends that grant,
      // not the turn: the next grant waiting is armed and the turn goes on while one has a move.
      if (A.kind === 'turn' && grantMode(s, side) && s.phase === 'battle' && s.turn === side && s.extra[side] && s.extra[side].armed && !A.refusesExtra) {
        const spentX = s.extra[side];
        s.extra[side] = null;
        const named = target && typeof target === 'object' ? target.by : target;
        s.movedThisTurn[side].push(typeof named === 'string' ? named : spentX.src || 'recon');
        ev.spentGrant = spentX.src || true;
        if (!endChecks(s, ev, side)) {
          expArmQueued(s, side, ev);
          if (s.extra[side] && s.extra[side].armed && hasRealMove(s, side)) { ev.free = true; return ev; }
          if (s.extra[side]) s.extra[side] = null;
          checkEnd(s, ev);
        }
        return ev;
      }
      if (A.kind === 'turn') { if (s.phase === 'battle') checkEnd(s, ev); return ev; }
      // An action can empty a side of movers (a raise never does, a later one might): the end checks run. It can
      // also leave the side to move with movers and no legal move (a trade that boxes its only free piece in;
      // Sleight's targets never offer one): the stuck check runs too, as after a move.
      // Combat rules (coord): once the side has acted this turn (a baseline action or any move) it is never stuck: with
      // no move left the turn passes. An armed extra move is kept while it has a move (its lock, not the baseline's).
      const armed = () => !!(s.extra[side] && s.extra[side].armed);
      const coordMid = combatOn(s, side, 'coord') && (((COMBAT_HOOKS.coordActs && COMBAT_HOOKS.coordActs(s, side)) || []).length > 0 || ((s.movedThisTurn && s.movedThisTurn[side]) || []).length > 0);
      if (endChecks(s, ev, side) || s.turn !== side) return ev;
      if (coordMid) {
        if (!hasRealMove(s, side)) {
          if (armed()) { s.extra[side] = null; ev.lapsed = true; if (refusedGoesOn(s, side, ev)) return ev; }
          checkEnd(s, ev);
        }
        return ev;
      }
      if (!hasRealMove(Object.assign({}, s, { extra: null }), side)) finish(s, opponent(side), 'stuck');
      // Between a turn's two moves, an action that leaves the armed extra move nothing its lock allows (a Raise onto
      // the only open square) lets it lapse, and the turn passes, as after a move (applyMove); the trades and Sleight
      // never offer one that would. Combat rules: the queue and the baseline's actions left first.
      else if (s.phase === 'battle' && armed() && !hasRealMove(s, side)) {
        s.extra[side] = null;
        ev.lapsed = true;
        if (!refusedGoesOn(s, side, ev)) checkEnd(s, ev);
      }
      return ev;
    });
  }
  /* Combat rules (the queue, coord): after an extra move is refused or lost (Stand down, Stay, Broken Spring, Decline, a
   * lapse), whether the turn goes on: the next extra move queued by these rules, if it has a move, or under coordinated
   * turns the baseline's actions left (COMBAT_HOOKS.coordContinues). False in a classic fight (nothing queued, no coord),
   * where the turn passes as it always has. */
  function refusedGoesOn(s, side, ev) {
    if (s.phase !== 'battle' || s.turn !== side || s.seizeHold) return false;
    if (expArmQueued(s, side, ev)) { if (hasRealMove(s, side)) { ev.free = true; return true; } s.extra[side] = null; }
    if (COMBAT_HOOKS.coordContinues && combatOn(s, side, 'coord') && COMBAT_HOOKS.coordContinues(s, side)) { ev.free = true; ev.coordNext = true; return true; }
    return false;
  }
  /* A choice made at placement (an action of kind 'deploy': The Runner’s Field Notes’ picks, the Masonry Lens’ switch), checked
   * against what the side's own view offers, as useAction does. Nothing is fired: the choices wait in
   * s.deployChoices (or the side's mods) for the deploy event as the fight starts. Returns true when it was made. */
  /* Actions a side's relics shut for the fight (the Inkless Contract: every look; the Barracks Door: every call
   * for a fresh piece): each bar is (v, side, id) -> true to refuse. Read by canAction and deployAction, so a refused
   * action is never offered, by the interface or by the horrors. */
  const ACTION_BARS = [];
  const barAction = fn => { ACTION_BARS.push(fn); };
  const actionBarred = (v, side, id) => ACTION_BARS.some(f => f(v, side, id));
  function deployAction(s, side, id, target) {
    ensureRuleState(s);
    const A = ACTIONS[id];
    if (!A || A.kind !== 'deploy' || s.phase !== 'deploy') return false;
    const view = viewFor(s, side);
    if (actionBarred(view, side, id) || !A.canUse(view, side)) return false;
    const key = JSON.stringify(target == null ? null : target);
    if (!A.targets(view, side).some(t => JSON.stringify(t == null ? null : t) === key)) return false;
    return A.apply(s, side, target) !== false;
  }
  function turnHeld(s, side, A) {
    return A.kind === 'turn' && gated(s, side) && GATE_RULES.some(ru => heldBy(s.mods[side], ru) && ru.holdsTurn && ru.holdsTurn(s, side)) && !gatesLapse(s, side);
  }
  function canAction(s, side, id) {
    const A = ACTIONS[id];
    if (!A || s.phase !== 'battle') return false;
    ensureRuleState(s);
    // An action that takes the turn's move (the Prodding Rod) is shut while a gate says what that move must be (the
    // Undertow's attack, the Rider's ridden piece: a rule's holdsTurn(s, side)), unless the gates give way.
    if (turnHeld(s, side, A)) return false;
    const view = viewFor(s, side);
    if (actionBarred(view, side, id) || !A.canUse(view, side)) return false;
    const ts = A.targets(view, side);
    // Combat rules (coord): a turn-using action is offered only with a target the turn's baseline still allows.
    if (A.kind === 'turn' && COMBAT_HOOKS.coordAllowsAction && combatOn(s, side, 'coord')) return ts.some(t => COMBAT_HOOKS.coordAllowsAction(s, side, A, t));
    return ts.length > 0;
  }

  /* layout: [{type, r, c, unit?, quirks?}] in the side's zone, matching that side's army. */
  function placeArmy(s, side, layout) {
    const counts = {};
    const seen = new Set();
    // Combat rules (forward): a side with forwardDeploy may place up to FORWARD_MAX movers (never a runner) on its first
    // neutral row; the template that chooses them keeps them out of reach of the other side's first move (js/ai.js).
    let forward = 0;
    for (const it of layout) {
      if (!inZone(s, side, it.r, it.c) && forwardSquare(s, side, it)) forward++;
      else if (!inZone(s, side, it.r, it.c)) throw new Error('Square outside ' + side + ' zone: ' + it.r + ',' + it.c);
      if (forward > FORWARD_MAX) throw new Error('Too many forward pieces for ' + side);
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
    // Ids are dealt by a seeded permutation, not in layout order (which puts the book first), so an id never
    // names a piece. The seed mixes the game's seed with the layout itself and draws nothing from nextRand.
    let h = (s.rngState ^ (side === 'player' ? 0x9e3779b9 : 0x85ebca6b)) >>> 0;
    for (const it of layout) h = Math.imul(h ^ (TYPES.indexOf(it.type) * 131 + it.r * 17 + it.c + 1), 2654435761) >>> 0;
    const rng = makeRng(h), order = layout.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    // The pieces go into s.pieces in id order too, not layout order: every view lists them in s.pieces's order,
    // and layout order would name the book (always laid first) by its place in the list.
    const byNum = [];
    layout.forEach((it, i) => { byNum[order[i]] = it; });
    byNum.forEach((it, i) => {
      s.pieces.push({
        id: prefix + i, owner: side, type: it.type, r: it.r, c: it.c,
        unit: it.unit || null, ...(it.admitted ? { admitted: it.admitted } : {}), quirks: (it.quirks || []).slice(),
        alive: true,
        revealed: false,  // the opponent knows its true type
        seen: null,       // how the opponent came to see it: 'start' | 'fight' | 'rule'
        mask: null,       // a false type the opponent believes it saw
        moved: false,     // has moved: the opponent knows it isn't static
        movedFar: false,  // moved more than one square: the opponent thinks it's a Runner
        far: 0,           // the longest move it has made, as the opponent read it
        steps: 0,         // how many times it has moved
        lastFrom: null,
        moveOnce: 0, kills: 0,
      });
    });
  }

  const middleDeploy = (s, r, c) => inBounds(s, r, c) && !isLake(s, r, c) && r >= s.deployRows && r < s.rows - s.deployRows;
  // Combat rules (forward): the first neutral row in front of a side's zone, for its movers other than runners.
  const FORWARD_MAX = 3;
  const forwardRow = (s, side) => (side === 'enemy' ? s.deployRows : s.rows - s.deployRows - 1);
  const forwardSquare = (s, side, it) => combatOn(s, side, 'forwardDeploy') && it.r === forwardRow(s, side) && middleDeploy(s, it.r, it.c) &&
    INFO[it.type] && INFO[it.type].mover && !INFO[it.type].far;
  const forwardTrap = (s, p) => p.type === 'mine' && copies(s.mods[p.owner], 'forwardTraps') > 0 && middleDeploy(s, p.r, p.c);
  function canSwapInZone(s, side, a, b) {
    if (s.phase !== 'deploy' || (a.r === b.r && a.c === b.c)) return false;
    const aHome = inZone(s, side, a.r, a.c), bHome = inZone(s, side, b.r, b.c);
    const pa = pieceAt(s, a.r, a.c), pb = pieceAt(s, b.r, b.c);
    if ((pa && pa.owner !== side) || (pb && pb.owner !== side)) return false;
    const front = frontRow(s, side);
    if ((pa && hasQuirk(pa, 'manyJointed') && b.r !== front) || (pb && hasQuirk(pb, 'manyJointed') && a.r !== front)) return false;
    // The Long Arm (a mutation) never fields on its side's back row.
    const back = backRow(s, side);
    if ((pa && hasQuirk(pa, 'longArm') && b.r === back) || (pb && hasQuirk(pb, 'longArm') && a.r === back)) return false;
    if (aHome && bHome) return true;
    const cap = copies(s.mods[side], 'forwardTraps');
    if (!cap || (!aHome && !middleDeploy(s, a.r, a.c)) || (!bHome && !middleDeploy(s, b.r, b.c))) return false;
    if ((!bHome && (pb || pa?.type !== 'mine')) || (!aHome && pb && pb.type !== 'mine')) return false;
    if (!aHome || bHome) return !!pa && pa.type === 'mine';
    return s.pieces.filter(p => p.alive && p.owner === side && forwardTrap(s, p)).length < cap;
  }

  function swapInZone(s, side, a, b) {
    if (!canSwapInZone(s, side, a, b)) return false;
    const pa = pieceAt(s, a.r, a.c), pb = pieceAt(s, b.r, b.c);
    if (pa) { pa.r = b.r; pa.c = b.c; if (forwardTrap(s, pa)) pa.mask = null; }
    if (pb) { pb.r = a.r; pb.c = a.c; if (forwardTrap(s, pb)) pb.mask = null; }
    return true;
  }

  /* Disguises: a masked piece looks to the opponent like it has been seen as `type`. */
  /* The disguises a side's count is charged for: a Two-faced piece's face is free, whether it drew it or was given
   * it by hand. masksOwed: how many of them the Plaster Mask (maskDebt) will make the side pay for as the fight
   * starts, one piece shown for each (js/rules.js, maskDebt; the deploy hint reads the same number). */
  // The Wreckers’ False Light: a trap's disguise is free of the count, and is not counted by it.
  const freeFace = (s, p) => abilityHeld(s, p, 'twofaced') || abilityHeld(s, p, 'colonelsFace') || (p.type === 'mine' && (abilityHeld(s, p, 'decoy') || !!(s.mods[p.owner] || {}).falseColors));
  function masksUsed(s, side) { return s.pieces.filter(p => p.owner === side && p.mask && !freeFace(s, p)).length; }
  /* The side's free disguises: its count (The Plaster Mask, the Spare Plaster Mask, a doctrine), and one more for each copy of
   * Two-faced past the first on its living pieces (docs/STACKING.md 8.3). Private: worked out from the pieces, never
   * written into the mods, which both views copy. */
  function freeMasks(s, side) {
    let n = (s.mods[side] && s.mods[side].masks) || 0;
    for (const p of s.pieces) if (p.owner === side && p.alive) {
      if (p.quirks && p.quirks.length > 1 && abilityHeld(s, p, 'twofaced')) n += Math.max(0, quirkN(s, p, 'twofaced') - 1);
      if (p.type === 'mine' && abilityHeld(s, p, 'decoy')) n += Math.max(0, quirkN(s, p, 'decoy') - 1);
    }
    return clampMany(n);
  }
  function masksOwed(s, side) {
    const m = s.mods[side] || {};
    return m.maskDebt ? Math.max(0, masksUsed(s, side) - freeMasks(s, side)) : 0;
  }
  /* How many pieces of a side may show as `type` before the count gives a face away: its army's count; under the Wreckers’
   * False Light x n, while the real Volume is hidden, up to n faces of the Volume (docs/STACKING.md 8.1). */
  function faceLimit(s, side, type) {
    const n = (s.armies[side][type] || 0);
    if (type !== 'banner') return n;
    const fc = copies(s.mods[side], 'falseColors');
    if (fc < 2) return n;
    const book = s.pieces.some(p => p.owner === side && p.type === 'banner' && p.revealed);
    return book ? n : n - 1 + Math.min(fc, s.pieces.length);
  }
  function canMask(s, p, type) {
    if (s.phase !== 'deploy' || !p) return false;
    if (type === null) return true;
    // Never the book's face: a false Volume would send the other side after the wrong square for the whole fight.
    // The one exception is the Wreckers’ False Light: a trap of its holder may wear it, and the other side knows that any face it
    // sees may hide a trap (Deduce's opts.shownMay); the count below still allows one false Volume at most.
    if ((type === 'banner' && !(p.type === 'mine' && s.mods[p.owner].falseColors)) || type === p.type || !(s.armies[p.owner][type] > 0)) return false;
    // A rule that will show the piece as the fight begins (Old Habits' remembered squares) puts no face on it.
    if (unmaskable(s, p)) return false;
    // No more faces of a rank than the army holds: two false Veterans in an army of one would give each other away.
    if (maskRoom(s, p, type) <= 0) return false;
    // The Plaster Mask (maskDebt): any number of disguises; those past the free ones are paid for when the fight
    // starts (js/rules.js, maskDebt).
    // A Two-faced piece's face is free of the count, whichever face it wears, and so is a trap's under the Wreckers’ False Light.
    return p.mask || freeFace(s, p) ? true : masksUsed(s, p.owner) < freeMasks(s, p.owner) || !!s.mods[p.owner].maskDebt;
  }
  function unmaskable(s, p) {
    if (s.phase === 'deploy' && forwardTrap(s, p)) return true;
    for (const id of RULE_ORDER) { const ru = RULES[id]; if (ru.noMask && holders(s, ru, p.owner).length && ru.noMask(s, p)) return true; }
    return false;
  }
  /* How many more pieces could show as `type` without the count giving the disguise away. */
  function maskRoom(s, p, type) {
    const shown = s.pieces.filter(q => q !== p && q.owner === p.owner && ((q.revealed && q.type === type) || q.mask === type)).length;
    return faceLimit(s, p.owner, type) - shown;
  }
  function setMask(s, pieceId, type) {
    const p = byId(s, pieceId);
    if (!canMask(s, p, type)) return false;
    p.mask = type || null;
    return true;
  }

  /* Begin the fight. Emits deploy (the deploy choices each side queued) and fightStart (Marked, the Leaf, Case
   * files: js/rules.js), fills each rule's uses and counts each side's strength. Returns a list of notes: every
   * fight-start firing, as an ev.fired entry with a `kind` and the `id` it names, then broken disguises.
   * ev (optional) receives the firings (ev.fired) and every piece found out (ev.reveals). */
  function startBattle(s, ev) {
    ensureRuleState(s);
    ev = ev || {};
    return withEvent(s, ev, () => {
      fire(s, 'deploy', { side: 'player', choices: s.deployChoices });
      // Two-faced: a piece that starts every fight disguised, free of the side's disguise count, as a rank its army
      // could still show (the same limit as any disguise).
      for (const p of s.pieces) {
        if (!p.alive || p.mask || !abilityHeld(s, p, 'twofaced') || unmaskable(s, p)) continue;
        const faces = TYPES.filter(t => INFO[t].mover && t !== p.type && t !== 'banner' && (s.armies[p.owner][t] || 0) > 0 && maskRoom(s, p, t) > 0);
        if (faces.length) p.mask = faces[Math.floor(nextRand(s) * faces.length)];
      }
      for (const p of s.pieces) {
        if (p.alive && !p.mask && abilityHeld(s, p, 'colonelsFace') && canMask(s, p, 'warlord')) p.mask = 'warlord';
      }
      // Decoy: a trap dressed as a mover, free of the disguise count (docs/ROGUELIKE.md 4.5).
      for (const p of s.pieces) {
        if (!p.alive || p.mask || p.type !== 'mine' || !abilityHeld(s, p, 'decoy') || unmaskable(s, p)) continue;
        const faces = TYPES.filter(t => INFO[t].mover && (s.armies[p.owner][t] || 0) > 0 && maskRoom(s, p, t) > 0);
        if (faces.length) p.mask = faces[Math.floor(nextRand(s) * faces.length)];
      }
      if (!s.memo) s.memo = { player: {}, enemy: {} };
      for (const side of ['player', 'enemy']) {
        const mason = {}, guard = {};
        for (const p of s.pieces) if (p.owner === side && p.alive) {
          if (abilityHeld(s, p, 'mason')) mason[p.id] = quirkN(s, p, 'mason');
          if (abilityHeld(s, p, 'bodyguard')) guard[p.id] = quirkN(s, p, 'bodyguard');
        }
        if (Object.keys(mason).length) s.memo[side].mason = mason;
        if (Object.keys(guard).length) s.memo[side].bodyguard = guard;
      }
      s.phase = 'battle';
      s.turn = 'player';
      for (const p of s.pieces) {
        p.withdrawFrom = withdrawSources(s, p);
        p.withdraws = p.withdrawFrom.length;
        const m = s.mods[p.owner];
        // Walking traps keep their step all fight. Creeping and Drop Grate each give one step per copy.
        // Under the Watch's grateSteps flag (js/expansions.js) a Drop Grate keeps free steps of its own instead.
        p.moveOnce = p.type !== 'mine' ? 0 : trapsWalk(m) ? 1 : Math.min(fightBound(s, p.owner), quirkN(s, p, 'creeping') + (m.xf_grateSteps ? 0 : quirkN(s, p, 'dropGrate')));
        // A Barbed trap's barbs (docs/STACKING.md 7.2): one for each copy; one is spent each time a barb holds.
        if (p.type === 'mine' && abilityHeld(s, p, 'barbed')) p.barbs = Math.min(fightBound(s, p.owner), quirkN(s, p, 'barbed'));
        else if (p.barbs != null) delete p.barbs;
      }
      s.openingArmy = { player: fieldCount(s, 'player'), enemy: fieldCount(s, 'enemy') };
      fillUses(s);
      for (const side of ['player', 'enemy']) s.strength[side] = strengthOf(s, side);
      const from = ev.fired.length;
      for (const side of ['player', 'enemy']) {
        const traps = s.pieces.filter(p => p.alive && p.owner === side && forwardTrap(s, p));
        if (!traps.length) continue;
        for (const trap of traps) reveal(s, trap, 'act');
        ev.fired.push({ rule: 'forwardTraps', side, ids: traps.map(p => p.id), data: { kind: 'forwardTraps' }, seen: 'all' });
      }
      fire(s, 'fightStart', { side: 'player' });
      checkMaskContradictions(s, ev.notes);
      const notes = ev.fired.slice(from).filter(e => e.data && e.data.kind)
        .map(e => Object.assign({ kind: e.data.kind, id: e.ids[0] }, e));
      return notes.concat(ev.notes);
    });
  }
  /* Each rule's and action's uses for the fight, from the side's mods (startBattle calls it; a test that sets
   * mods on a fight already begun calls it again). */
  function fillUses(s) {
    ensureRuleState(s);
    for (const side of ['player', 'enemy']) {
      s.uses[side] = {};
      // Counts saturate where nothing more could happen: no side spends more uses than it has moves (docs/STACKING.md 3.4).
      const bound = fightBound(s, side);
      for (const id of RULE_ORDER) {
        const r = RULES[id];
        if (r.uses && holders(s, r, side).length) s.uses[side][id] = Math.min(bound, Math.max(0, r.uses(s.mods[side], s, side) || 0));
      }
      for (const id in ACTIONS) if (!(id in s.uses[side]) && ACTIONS[id].uses && s.mods[side][ACTIONS[id].mod || id]) s.uses[side][id] = Math.min(bound, Math.max(0, ACTIONS[id].uses(s.mods[side], s, side) || 0));
    }
    return s.uses;
  }
  /* A piece's withdrawals for one fight: one entry per draw-back, naming the rule that gives it, in rule order
   * (p.withdrawFrom; the rescue spends them from the front and reports each under its own rule). */
  function withdrawSources(s, p) {
    const out = [];
    // A branded kind (the Brand) has no draw-back of its own: not its rank's, not an ability's.
    if (branded(s.mods && s.mods[p.owner], p.type)) return out;
    // The Nailed General Order (docs/RELIC_CATALOG.md batch E): its side never draws back.
    if (s.mods && s.mods[p.owner] && s.mods[p.owner].orderOfNoRetreat) return out;
    for (const id of RULE_ORDER) {
      const r = RULES[id];
      if (!r.withdraws) continue;
      if (r.quirk ? !abilityHeld(s, p, r.quirk) : !holders(s, r, p.owner).length) continue;
      // Each source's draw-backs are stored up to what a fight could spend (docs/STACKING.md 3.4).
      for (let n = Math.min(fightBound(s, p.owner), r.withdraws(s, p) || 0); n > 0; n--) out.push(id);
    }
    return out;
  }
  /* The sum of what every withdrawal rule it falls under gives it. */
  function withdrawsOf(s, p) { return withdrawSources(s, p).length; }

  /* cause: 'fight' (an attack), 'start' (known when the fight begins), or what found it out mid-fight:
   * 'eye', 'twist', 'tide', 'rule'. The opponent's view keeps it as p.seen: 'start', 'fight' or 'rule'.
   * The one path every reveal takes: a piece newly found out goes into the event's reveals, leaves the other
   * side's zones, and fires 'revealed' (depth: the event depth of what caused it). */
  const SEEN_OF = { fight: 'fight', start: 'start' };
  // An action that explicitly pays with its own piece's face still shows it to both sides.
  // The Hand of Glory (a cursed relic, js/accessions.js): its holder's pieces are shown only by a clash, or by an act of
  // its own that pays with a face; never by a rule, a twist or the other side's act.
  const gloryHeld = (s, p, cause) => !!(p && s.mods && s.mods[p.owner] && s.mods[p.owner].handOfGlory) && cause !== 'fight' &&
    !(cause === 'act' && s.turn === p.owner);
  const canReveal = (s, p, cause) => !gloryHeld(s, p, cause) && (cause === 'fight' || cause === 'paleHunger' || cause === 'act' || !abilityHeld(s, p, 'lidless'));
  function reveal(s, p, cause, depth) {
    if (!canReveal(s, p, cause)) return false;
    // Cat-footed (the Burglars, js/expansions.js): a disguised soldier that a rule (not a fight) would show loses the
    // disguise instead and stays hidden, once a fight a copy.
    if (!p.revealed && p.mask && GRANT_HOOKS.catFooted && GRANT_HOOKS.catFooted(s, p, cause)) {
      p.mask = null;
      const sc = scopeOf(s);
      if (sc && sc.ev.notes) sc.ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'catFooted' });
      return false;
    }
    // False Housing (the Watch's flagged refit, js/expansions.js): a hidden trap that a rule (not a fight, not its own
    // act) would show stays hidden, once a fight a copy.
    if (!p.revealed && p.type === 'mine' && GRANT_HOOKS.falseHousing && GRANT_HOOKS.falseHousing(s, p, cause)) return false;
    if (p.borrowed && !p.revealed) claimBorrowed(s, p);
    const was = p.revealed, previousFace = p.mask;
    p.revealed = true;
    p.everRevealed = true;
    p.mask = null;
    p.seen = cause === 'paleHunger' ? 'start' : SEEN_OF[cause] || 'rule';
    if (was) return false;
    zoneDrop(s, p, [opponent(p.owner)]);
    const sc = scopeOf(s);
    if (sc) {
      if (sc.ev.reveals.indexOf(p.id) < 0) {
        sc.ev.reveals.push(p.id);
        // Telemetry: what found each piece out, finer than p.seen: 'fight', 'start', 'eye', 'twist', 'tide',
        // 'rule:<id>' or 'act:<id>'. Read by the playtest bot only.
        if (!sc.ev.revealCause) sc.ev.revealCause = {};
        sc.ev.revealCause[p.id] = sc.by || cause || 'rule';
      }
      fire(s, 'revealed', { piece: p, cause, previousFace }, depth || 0);
    }
    // Pieces shown with this one (Family Likeness: every hidden piece of its side of the same rank), at the same depth
    // and as one volley: those it shows show no more.
    if (KIN_RULES.length && !KIN_BUSY && s.phase !== 'deploy') {
      for (const ru of KIN_RULES) {
        if (!holders(s, ru, p.owner).length) continue;
        const ids = (ru.alsoReveals(s, p, cause) || []).filter(id => { const q = byId(s, id); return q && q.alive && !q.revealed; });
        if (!ids.length) continue;
        const shown = [];
        KIN_BUSY = true;
        try {
          for (const id of ids) if (reveal(s, byId(s, id), cause === 'start' ? 'start' : 'rule', depth)) shown.push(id);
        } finally { KIN_BUSY = false; }
        if (sc && shown.length) sc.ev.fired.push({ rule: ru.id, side: p.owner, ids: [p.id].concat(shown), data: { kind: 'kin', rank: INFO[p.type] ? INFO[p.type].rank : 0 }, seen: 'all' });
      }
    }
    return true;
  }
  let KIN_BUSY = false;

  /* If the opponent has now seen more of a type than the army holds, disguises of that type are exposed. */
  function checkMaskContradictions(s, notes) {
    for (const side of ['player', 'enemy']) {
      for (const t of TYPES) {
        const shown = s.pieces.filter(p => p.owner === side && ((p.revealed && p.type === t) || (p.alive && p.mask === t))).length;
        if (shown > faceLimit(s, side, t)) {
          for (const p of s.pieces) if (p.owner === side && p.mask === t) {
            p.mask = null;
            if (notes) notes.push({ kind: 'maskBroken', id: p.id, why: 'count' });
          }
        }
      }
    }
  }

  /* An engine (the Works' Walking Engines, mods.engines; the old engineFive is the 7 alone): no 1 destroys it, no
   * martyr takes it down, and it moves only every other turn. */
  // A piece with Boiler (the Works' fitting) is an engine whatever its rank.
  const isEngine = (m, t, q) => !!((m && ((m.engineFive && t === 'warlord') || (m.engines && m.engines.indexOf(t) >= 0))) || (q && q.indexOf('boiler') >= 0));
  // A piece that moves only every other turn: an engine, or one with Barnacled (the Order's tide-mark).
  const rests = (m, p) => isEngine(m, p.type, p.quirks) || hasQuirk(p, 'barnacled');
  const STEAM_FULL = 3;
  // An engine's steam capacity: full steam is three, and one more for each Pressure Chamber (a flagged fitting,
  // js/expansions.js). A piece without one is full at three, as always.
  const steamCap = (s, p) => STEAM_FULL + (p && p.quirks && p.quirks.length && hasQuirk(p, 'pressureChamber') ? quirkN(s, p, 'pressureChamber') : 0);
  /* The Grand Army's order of the day: its own (s.orders, on its own view too), or one the other side has seen
   * (memo.orders.shown). */
  const orderOf = (s, side) => (s.orders && s.orders[side]) || (s.memo && s.memo[side] && s.memo[side].orders && s.memo[side].orders.shown) || null;
  /* The Restraint prevents movement and attacks until its army reaches the public loss threshold. */
  // A horror whose committal waits for its holder's word (the committalConsent flag, js/rules.js) stays strapped down.
  const heldNow = (s, p) => !!(p.heldLoss && armyLoss(s, p.owner) - Number(!p.alive) < p.heldLoss) ||
    !!(p.alive && p.owner && s.memo && s.memo[opponent(p.owner)] && s.memo[opponent(p.owner)].committalAsk && s.memo[opponent(p.owner)].committalAsk[p.id]);
  /* Faltering (the Grand Army's morale): a piece that faltered makes no attack until its side's turn ends (p.falter, the
   * count of its side's turns it waits for; public). */
  const falterNow = (s, p) => !!(p && p.falter && s.phase === 'battle' && ((s.moves && s.moves[p.owner]) || 0) < p.falter);
  /* Held down (the Asylum): two or more pieces of the other side beside it, when that side holds it down. */
  function heldDown(s, p) {
    const o = p.owner === 'player' ? 'enemy' : 'player', om = s.mods && s.mods[o];
    if (!om || !om.holdDown) return false;
    let n = 0;
    // The Asylum's Attendant's Grip (a flagged ability, js/expansions.js): its holder counts once more for each copy.
    for (const [dr, dc] of DIRS) { const q = inBounds(s, p.r + dr, p.c + dc) && pieceAt(s, p.r + dr, p.c + dc); if (q && q.owner === o && q.alive) n += 1 + (q.quirks && q.quirks.length && hasQuirk(q, 'attendantsGrip') ? quirkN(s, q, 'attendantsGrip') : 0); }
    return n >= 2;
  }
  /* A hidden Attendant's Grip is felt by the piece it holds down (makeView): when p's grip alone holds a piece of
   * `side` down (p its only neighbour of p's side), that side's view shows p's grip, so the held piece's legal moves in
   * its own view are the fight's. A grip that changes nothing (two neighbours hold it down already) stays hidden. Seen
   * on 9 Dec 2026: the horrors' view counted one plain neighbour, offered a held horror a step, and the fight refused
   * it. */
  function gripFelt(s, p, side) {
    if (!p.alive || p.r < 0 || p.owner === side || !hasQuirk(p, 'attendantsGrip') || !quirkN(s, p, 'attendantsGrip')) return false;
    for (const [dr, dc] of DIRS) {
      const x = inBounds(s, p.r + dr, p.c + dc) && pieceAt(s, p.r + dr, p.c + dc);
      if (!x || x.owner !== side || !x.alive || !heldDown(s, x)) continue;
      const others = DIRS.some(([er, ec]) => { const q = inBounds(s, x.r + er, x.c + ec) && pieceAt(s, x.r + er, x.c + ec); return q && q !== p && q.owner === p.owner && q.alive; });
      if (!others) return true;
    }
    return false;
  }

  /* ---------- The ordeals' hooks (docs/ORDEALS.md 3.1 and 4.3) ----------
   * The rank hook: the rank a mover fights at is its printed rank passed through every rank rule its side holds, in
   * rule order, never below 1 and with no upper limit. Traps and the Volume have no rank. Every rank rule reads only
   * public facts (the kind, the square, the turn, public marks), so every view gives the same number for a piece it
   * can name. at: the square it fights from (its own by default). */
  const MOVER_TYPES = TYPES.filter(t => INFO[t].mover);
  const heldBy = (m, ru) => !!(m && m[ru.mod || ru.id]);
  function rankBent(s, side) {
    const m = s && s.mods && s.mods[side];
    if (!m || !RANK_RULES.length) return false;
    for (const ru of RANK_RULES) if (heldBy(m, ru)) return true;
    return false;
  }
  function rankOf(s, p, type, at, fightAt, steps) {
    const t = type || (p && p.type);
    if (!t || !INFO[t] || !INFO[t].mover) return 0;
    let r = INFO[t].rank;
    const m = p && s && s.mods && s.mods[p.owner];
    // fightAt: the square the fight is fought on (the defender's: Out of Place reads it); its own square by default.
    // steps (the clash on the screen, Engine.present): each rule that bent it, { by, n }.
    if (m) for (const ru of RANK_RULES) if (heldBy(m, ru)) {
      const a = at || [p.r, p.c], was = r;
      r = ru.rank(s, p, t, r, a, fightAt || a);
      if (steps && r !== was) steps.push({ by: ru.id, n: r - was });
    }
    return Math.max(1, r);
  }
  /* Whether a side's rank rules read the square a fight is fought on (Out of Place): then a piece's half alone cannot
   * know its rank as an attacker, and the AI builds each fight whole (posRulesHeld). */
  function rankByFight(s) {
    for (const ru of RANK_RULES) if (ru.byFight) for (const sd of ['player', 'enemy']) if (heldBy(s && s.mods && s.mods[sd], ru)) return true;
    return false;
  }
  /* The Brand (docs/ORDEALS.md 3.6): whether a kind is misfiled on a side (its mods' ord_brand: { rank: 7 to 1, or
   * 'mine' }). A branded mover fights as 1 and loses its abilities and its rank's work (the 3 clears no trap, a runner
   * steps one square, a seer has no draw-back, a 1 neither strikes nor drags its killer down); a branded trap gives
   * way to any attacker. Read from the mods alone, so every view agrees. */
  function branded(m, t) {
    const b = m && m.ord_brand;
    if (!b || !t || !INFO[t]) return false;
    // rank: the branded rank; also: a second (the harsh form).
    const rs = typeof b === 'object' ? [b.rank, b.also] : [];
    return rs.some(r => (r === 'mine' ? t === 'mine' : r != null && INFO[t].mover && INFO[t].rank === r));
  }
  /* A piece's fighting rank for every kind of mover it could be, at a square: { type: rank }, or null when nothing
   * bends its side's ranks (the fight reads the printed ranks then). fightOpts and the AI's halves carry it. */
  function rankTable(s, p, at, fightAt) {
    if (!p || !rankBent(s, p.owner)) return null;
    const out = {};
    for (const t of MOVER_TYPES) out[t] = rankOf(s, p, t, at, fightAt);
    return out;
  }
  /* The gate hook: whether a piece of `type` (its own by default: a view of the other side asks it per candidate) may
   * make a move, by every gate its side holds. A gate reads only public state and the moving side's own pieces. */
  function gated(s, side) {
    const m = s && s.mods && s.mods[side];
    if (!m || !GATE_RULES.length || s.phase !== 'battle') return false;
    for (const ru of GATE_RULES) if (heldBy(m, ru)) return true;
    return false;
  }
  function gateOk(s, p, move, type) {
    const m = s.mods && s.mods[p.owner];
    if (!m || s.phase !== 'battle') return true;
    for (const ru of GATE_RULES) if (heldBy(m, ru) && !ru.gate(s, p, move, type || p.type)) return false;
    return true;
  }
  /* The gates give way (D-lapse): when they would leave a side to move with no move it could otherwise make, they
   * lapse for that move. Never under an armed extra move: that move simply lapses, as it does with no legal move. */
  function gatesLapse(s, side) {
    if (!gated(s, side)) return false;
    const ex = s.extra && s.extra[side];
    if (ex && ex.armed) return false;
    let any = false;
    for (const q of s.pieces) {
      if (q.owner !== side || !q.alive) continue;
      const raw = quietOnly(s, q, guardPost(s, q, rawMoves(s, q)));
      if (!raw.length) continue;
      any = true;
      for (const mv of raw) if (gateOk(s, q, mv)) return false;
    }
    return any;
  }
  /* The kinds a hidden piece cannot be, once its side's gates gave way (D-lapse): every mover kind that would surely
   * have had an allowed move from its square: a step to an empty square the gates allow. Nothing is sure of a piece
   * that may be resting (an even turn: an engine, a Boiler or Barnacled, hidden), held, held down or locked out of an
   * extra move, so such a piece is told nothing. Read from public state and the kind alone, so the fact never excludes
   * the truth and tells nothing of hidden abilities. */
  function giveWayOut(s, p) {
    if (!p || !p.alive || (s.turnCount % 2 === 0) || heldNow(s, p) || heldDown(s, p)) return [];
    const out = [];
    for (const t of MOVER_TYPES) {
      for (const [dr, dc] of DIRS) {
        const r = p.r + dr, c = p.c + dc;
        if (!inBounds(s, r, c) || isLake(s, r, c) || pieceAt(s, r, c)) continue;
        if (gateOk(s, p, { pieceId: p.id, r, c, attack: null }, t)) { out.push(t); break; }
      }
    }
    return out;
  }

  /* The ranks of `side` with a living mover (public: its army less its fallen pieces, which lie face up), highest
   * first. Both 2s share a rank, and both 1s. */
  function liveRanks(s, side) {
    const out = [];
    for (const p of s.pieces) if (p.owner === side && p.alive && INFO[p.type] && INFO[p.type].mover && out.indexOf(INFO[p.type].rank) < 0) out.push(INFO[p.type].rank);
    return out.sort((a, b) => b - a);
  }
  /* The ranks of `side` with a living mover by the public counts alone (its army less its fallen pieces, which lie
   * face up), highest first: the same on the state and on any view. */
  function liveRanksPublic(s, side) {
    const left = Object.assign({}, s.armies && s.armies[side]);
    for (const p of s.pieces) if (p.owner === side && !p.alive && p.type) left[p.type] = (left[p.type] || 0) - 1;
    const out = [];
    for (const t of MOVER_TYPES) if ((left[t] || 0) > 0 && out.indexOf(INFO[t].rank) < 0) out.push(INFO[t].rank);
    return out.sort((a, b) => b - a);
  }
  /* The horrors' choosers for the ordeals that let them choose (docs/ORDEALS.md 4.3: the Rider's pickPuppet, Moving
   * Day's pickSwap): js/ai.js fills them, and each is given only the horrors' view. A rule falls back on a plain
   * choice of its own when none is set (a test without the AI). */
  const CHOOSERS = {};
  /* n ranks of `side`'s living ones, drawn without replacement from its bag (s.ordealBag, in no view), refilled when
   * empty, by the rules' own dice; never one in `not`, never one twice. The Frost and the Pinning draw from it. */
  function ordealDraw(s, side, n, not) {
    ensureRuleState(s);
    const live = liveRanks(s, side), out = [], skip = r => out.indexOf(r) >= 0 || (not || []).indexOf(r) >= 0;
    let bag = (s.ordealBag[side] || []).filter(r => live.indexOf(r) >= 0), refilled = false;
    while (out.length < n) {
      let cands = bag.filter(r => !skip(r));
      if (!cands.length) {
        if (refilled) break;
        bag = live.slice(); refilled = true;
        cands = bag.filter(r => !skip(r));
        if (!cands.length) break;
      }
      const r = cands[Math.floor(ruleRand(s) * cands.length)];
      bag.splice(bag.indexOf(r), 1);
      out.push(r);
    }
    s.ordealBag[side] = bag;
    return out.sort((a, b) => b - a);
  }

  /* Legal moves for one piece. Needs only own types and board positions,
   * so it also works on a view where opponent types are hidden. Under an ordeal's gate (the Frost) only the moves the
   * gates allow, unless they give way. */
  /* The Gatling Crank (docs/ROGUELIKE.md 24, docs/STACKING.md 7): a mover with the other side's pieces on two opposite
   * sides is pinned. Orthogonal pairs at one copy; diagonal pairs from the second. A side of two movers or fewer
   * is spared, one mover at two copies, nobody from three. At four copies a pinned piece may not attack its
   * pinners. Positions and owners only, so a view and the state agree. */
  function pinOf(s, p) {
    if (!p || !p.alive || !INFO[p.type] || !INFO[p.type].mover || !s || !s.mods) return null;
    const foe = opponent(p.owner);
    const n = Math.min(4, copies(s.mods[foe], 'pinningFire'));
    if (!n) return null;
    let movers = 0;
    for (const q of s.pieces) if (q.owner === p.owner && q.alive && INFO[q.type] && INFO[q.type].mover) movers++;
    const spare = n >= 3 ? 0 : n >= 2 ? 1 : 2;
    if (movers <= spare) return null;
    const axes = [[[-1, 0], [1, 0]], [[0, -1], [0, 1]]];
    if (n >= 2) axes.push([[-1, -1], [1, 1]], [[-1, 1], [1, -1]]);
    const ids = [];
    for (const [a, b] of axes) {
      const A = pieceAt(s, p.r + a[0], p.c + a[1]), B = pieceAt(s, p.r + b[0], p.c + b[1]);
      if (A && B && A.alive && B.alive && A.owner === foe && B.owner === foe) ids.push(A.id, B.id);
    }
    if (!ids.length) return null;
    const seen = [];
    for (const id of ids) if (seen.indexOf(id) < 0) seen.push(id);
    return { ids: seen, freeze: n >= 4 };
  }
  function sidePinned(s, side) {
    for (const p of s.pieces || []) if (p.owner === side && pinOf(s, p)) return true;
    return false;
  }
  function withPass(s, side, moves) {
    if (!s || s.phase !== 'battle') return moves;
    if (moves.some(m => !m.pinned)) return moves;
    if (moves.length || sidePinned(s, side)) moves.push({ pass: true });
    return moves;
  }
  // Once a turn, the log names a pin when it has taken moves away.
  function notePins(s, ev, side) {
    if (!ev || !ev.fired) return;
    const mark = (s.turnCount || 0) + ':' + side;
    if (s.pinNoted === mark) return;
    const ids = [];
    for (const p of s.pieces) if (p.owner === side && pinOf(s, p)) ids.push(p.id);
    if (!ids.length) return;
    s.pinNoted = mark;
    ev.fired.push({ rule: 'pinningFire', side: opponent(side), ids, data: { kind: 'pin', n: ids.length }, seen: 'all' });
  }
  // Two passes in a row: the side with the greater share of its fielded strength still standing wins (the shares go on
  // the event). The 'turns' win (the victory conditions, below) reads it.
  function stalemateWinner(s, ev) {
    const a = strengthShare(s, 'player'), b = strengthShare(s, 'enemy');
    if (ev) ev.shares = { player: a, enemy: b };
    return a > b + 1e-9 ? 'player' : b > a + 1e-9 ? 'enemy' : 'draw';
  }

  /* The Watch's Volume guard (a flagged rule, js/expansions.js): a trap beside its own Volume steps only to another
   * square beside it. */
  function guardPost(s, p, raw) {
    if (!raw.length || p.type !== 'mine' || !(s.mods && s.mods[p.owner] && s.mods[p.owner].xf_volumeGuard)) return raw;
    const vol = s.pieces.filter(q => q.alive && q.owner === p.owner && q.type === 'banner' && q.r >= 0);
    const beside = (r, c) => vol.some(v => Math.abs(v.r - r) + Math.abs(v.c - c) === 1);
    return beside(p.r, p.c) ? raw.filter(mv => beside(mv.r, mv.c)) : raw;
  }
  /* A faltering piece keeps its moves that do not attack, unless nothing of its side could move otherwise: then the
   * falter lapses for that move, as the Restraint's holds do (a side never loses by being stuck). */
  function quietOnly(s, p, raw) {
    if (!raw.length || !falterNow(s, p) || !raw.some(mv => mv.attack)) return raw;
    const quiet = raw.filter(mv => !mv.attack);
    if (quiet.length) return quiet;
    const other = s.pieces.some(q => q !== p && q.owner === p.owner && q.alive && !stillNow(s, q) && INFO[q.type] &&
      (INFO[q.type].mover || q.moveOnce > 0) && rawMoves(s, q).some(mv => !mv.attack || !falterNow(s, q)));
    return other ? quiet : raw;
  }
  function movesFor(s, p) {
    const raw = quietOnly(s, p, guardPost(s, p, rawMoves(s, p)));
    // Combat rules (coord): a turn's second baseline action is by another piece, and attacks only if the first did not.
    if (raw.length && COMBAT_HOOKS.coordFilter && combatOn(s, p.owner, 'coord')) return movesFor0(s, p, COMBAT_HOOKS.coordFilter(s, p, raw));
    return movesFor0(s, p, raw);
  }
  function movesFor0(s, p, raw) {
    if (!raw.length || !gated(s, p.owner)) return raw;
    const ok = raw.filter(mv => gateOk(s, p, mv));
    if (ok.length) return ok;
    return gatesLapse(s, p.owner) ? raw : ok;
  }
  /* Combat rules (swap): whether p could make the plain one-square step onto q's square (beside it) if that square
   * stood empty: everything that keeps p from moving now holds as it does for a move (resting, held, held down, pinned,
   * in a Works train, the front included), the step is read with q lifted off the board (shelving, water, the other
   * side's pieces), and the gates are read on the position as it stands (or give way, as for a move). */
  function swapStep(s, p, q) {
    if (!p || !q || !p.alive || !q.alive || p.owner !== q.owner || p.r < 0 || q.r < 0 || Math.abs(p.r - q.r) + Math.abs(p.c - q.c) !== 1) return false;
    if (s.phase === 'battle' && (rootedHolds(s, p) || rootedHolds(s, q))) return false;
    const tr = trainOf(s, p.owner);
    if (tr && (tr.ids.indexOf(p.id) >= 0 || tr.ids.indexOf(q.id) >= 0)) return false;
    if (s.phase === 'battle') {
      // Resting or held now: rawMoves' own test, read with q where it stands (lifting q could make it look free).
      const m = pieceMods(s, p);
      const other = x => x !== p && x.owner === p.owner && x.alive && INFO[x.type] && (INFO[x.type].mover || x.moveOnce > 0);
      if (rests(m, p) && s.turnCount % 2 === 0 && s.pieces.some(x => other(x) && !rests(m, x) && !stillNow(s, x) && rawMoves(s, x).length)) return false;
      if (heldNow(s, p) && s.pieces.some(x => other(x) && !stillNow(s, x) && rawMoves(s, x).length)) return false;
    }
    const lifted = Object.assign({}, s, { pieces: s.pieces.map(x => (x === q ? Object.assign({}, x, { r: -1, c: -1 }) : x)) });
    const mv = rawMoves(lifted, p).find(x => x.r === q.r && x.c === q.c && !x.attack && !x.tunnel && !x.burrow && !x.diagonal && !x.pile && !x.layTrap && !x.vault && !x.drown);
    if (!mv) return false;
    return !gated(s, p.owner) || gateOk(s, p, mv) || gatesLapse(s, p.owner);
  }
  /* Combat rules (swap): whether a face p wears comes off on this quiet step, as applyMove has it: a face of a kind that
   * never moves, or one the gates would have held (gateFacts' gateBreaks), unless the side's faces hold (masksHold). */
  function stepFaceBreaks(s, p, move) {
    if (!p || !p.mask) return false;
    const m = (s.mods && s.mods[p.owner]) || MOD_DEFAULTS;
    if (m.masksHold) return false;
    if (!INFO[p.mask] || !INFO[p.mask].mover) return true;
    return gated(s, p.owner) && !gatesLapse(s, p.owner) && !gateOk(s, p, move, p.mask);
  }
  // Stone Bones: the side's turn count when it last attacked (p.boneTurn); it rests this turn and the next.
  const boneRests = (s, p) => hasQuirk(p, 'stoneBones') && p.boneTurn != null && abilityHeld(s, p, 'stoneBones') &&
    ((s.moves && s.moves[p.owner]) || 0) - p.boneTurn < 2;
  /* Rooted Flesh (a mutation): nothing but its own move shifts it, and it takes no extra move but an attack (rootedHolds);
   * after a whole turn of its side in which it did not move (p.rootTurn: the side's turn count when it last moved), it
   * defends a rank higher (rootedNow). */
  /* Whether a piece is still this turn by a rule that lapses only when nothing else of its side could move: the Walking
   * Engine's rest (an even turn), Stone Bones' rest, the Restraint's hold. Each of those rules asks the side's other
   * pieces whether one could move, and skips every piece still by any of them, so two still pieces never ask each other
   * (an engine and a resting Stone Bones once did, without end). */
  const stillNow = (s, q) => s.phase === 'battle' && ((rests(pieceMods(s, q), q) && s.turnCount % 2 === 0) || boneRests(s, q) || heldNow(s, q));
  const rootedHolds = (s, p) => !!(p && hasQuirk(p, 'rootedFlesh') && abilityHeld(s, p, 'rootedFlesh'));
  const rootedNow = (s, p) => rootedHolds(s, p) && s.phase === 'battle' && ((s.moves && s.moves[p.owner]) || 0) - (p.rootTurn != null ? p.rootTurn : -1) >= 2;
  /* The moves a piece could make with no gate. */
  function rawMoves(s, p) {
    const out = [];
    if (!p.alive || !p.type || !INFO[p.type] || p.r < 0) return out;
    const canStep = INFO[p.type].mover || (p.type === 'mine' && p.moveOnce > 0);
    if (!canStep) return out;
    const tr = trainOf(s, p.owner);
    if (tr && tr.ids.indexOf(p.id) > 0) return out;
    const m = pieceMods(s, p);
    // An extra move in this turn (Forward! and its kind) may be locked to some pieces, or barred from attacking.
    const ex = s.extra && s.extra[p.owner];
    const locked = ex && ex.armed && s.turn === p.owner;
    if (locked && (!lockAllows(s, p.owner, ex.lock, p.id) || (ex.noHidden && !p.revealed))) return out;
    // Breakthrough steps one square and never attacks. A chained move may attack only a revealed piece, never the Volume.
    // A Strike (the action economy, js/grants.js) must attack.
    const rootX = locked && rootedHolds(s, p);
    if (locked && (ex.noAttack || ex.noVolume || ex.openTarget || ex.knownTarget || ex.oneStep || ex.attackOnly || ex.diagonalOnly || ex.targetId || rootX)) {
      return rawMoves(Object.assign({}, s, { extra: null }), p).filter(m => {
        // Rooted Flesh takes an extra move only to attack.
        if (rootX && !m.attack) return false;
        // A diagonal Strike (Many-jointed's flagged action form, js/expansions.js) strikes only on the diagonal.
        if (ex.diagonalOnly && !m.diagonal) return false;
        if (ex.oneStep && Math.abs(m.r - p.r) + Math.abs(m.c - p.c) !== 1) return false;
        if (ex.attackOnly && !m.attack) return false;
        if (!m.attack) return true;
        if (ex.noAttack) return false;
        const tgt = pieceAt(s, m.r, m.c);
        // A Strike at one horror alone (the Grand Army's Volley).
        if (ex.targetId && (!tgt || tgt.id !== ex.targetId)) return false;
        if (ex.noVolume && tgt && tgt.type === 'banner') return false;
        if (ex.openTarget && tgt && !tgt.revealed) return false;
        // A known target (the catalog's kept attacks): a horror shown, or narrowed to one kind by the side's facts.
        if (ex.knownTarget && tgt && !tgt.revealed && !(GRANT_HOOKS.identified && GRANT_HOOKS.identified(s, p.owner, tgt))) return false;
        return true;
      });
    }
    // The Walking Engine rests on even turns, unless nothing else of its side could move (other engines rest too,
    // so two engines never ask each other).
    if (rests(m, p) && s.phase === 'battle' && s.turnCount % 2 === 0 &&
        s.pieces.some(q => q !== p && q.owner === p.owner && q.alive && !rests(m, q) && !stillNow(s, q) && INFO[q.type] && (INFO[q.type].mover || q.moveOnce > 0) && rawMoves(s, q).length)) {
      // The Works' Auxiliary Drive (a flagged fitting, js/expansions.js): on a turn it rests, an engine holding two
      // steam or more may still step one square (the step spends its steam, as every move does).
      if (hasQuirk(p, 'auxiliaryDrive') && quirkN(s, p, 'auxiliaryDrive') && (p.steam || 0) >= 2) return rawMoves(Object.assign({}, s, { turnCount: s.turnCount + 1 }), p).filter(x => Math.abs(x.r - p.r) + Math.abs(x.c - p.c) === 1 && !x.tunnel && !x.burrow && !x.through && !x.vault);
      return out;
    }
    // Stone Bones (a mutation): after a turn it attacked, it rests through the next of its side's turns (extra moves of the
    // turn it attacked included), unless nothing else of its side could move.
    // The others are read with no extra move armed: an extra locked to it shuts them out, and must not wake it.
    if (boneRests(s, p) && s.phase === 'battle' &&
        s.pieces.some(q => q !== p && q.owner === p.owner && q.alive && !stillNow(s, q) && INFO[q.type] && (INFO[q.type].mover || q.moveOnce > 0) && rawMoves(locked ? Object.assign({}, s, { extra: null }) : s, q).length)) return out;
    // A held piece (the Restraint) waits, unless nothing else of its side could move: the holds lapse then.
    if (heldNow(s, p) && s.phase === 'battle' &&
        s.pieces.some(q => q !== p && q.owner === p.owner && q.alive && !stillNow(s, q) && INFO[q.type] && (INFO[q.type].mover || q.moveOnce > 0) && rawMoves(s, q).length)) return out;
    if (s.phase === 'battle' && heldDown(s, p)) return rawMoves(Object.assign({}, s, { mods: Object.assign({}, s.mods, { [p.owner === 'player' ? 'enemy' : 'player']: Object.assign({}, s.mods[p.owner === 'player' ? 'enemy' : 'player'], { holdDown: false }) }) }), p).filter(x => x.attack);
    // A branded kind (the Brand) has lost its rank's work and its abilities: it steps one square.
    const brandT = branded(m, p.type);
    const far = !brandT && (INFO[p.type].far || hasQuirk(p, 'fleet'));   // Fleet: runs like a 2
    // The pack's dogs and the kinds a movement rule names (Soft Shoes: the 1s) step two squares; Light-footed too.
    // Light-footed: one square more for each copy (docs/STACKING.md 8.3); the board's edge bounds it.
    const reach = far ? 99 : brandT ? 1 : Math.max(hasQuirk(p, 'quick') ? 1 + quirkN(s, p, 'quick') : 1, stepReach(m, p.type));
    const attacks = INFO[p.type].mover && !hasQuirk(p, 'hollow');   // Hollow (a tide-mark) never attacks
    // Tunnels: under one square of shelving, water or rock (never an Eye) to the open square beyond.
    if (m.tunnel && INFO[p.type].mover) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        if (!inBounds(s, r1, c1) || !isLake(s, r1, c1) || (s.eyes || []).some(([er, ec]) => er === r1 && ec === c1)) continue;
        if (!inBounds(s, r2, c2) || isLake(s, r2, c2)) continue;
        const q = pieceAt(s, r2, c2);
        if (!q) out.push({ pieceId: p.id, r: r2, c: c2, attack: null, tunnel: true });
        else if (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner')) out.push({ pieceId: p.id, r: r2, c: c2, attack: q.id, tunnel: true });
      }
    }
    // The Kennel's Burrower (a flagged ability, js/expansions.js): through a friendly pile, to the square beyond, as one
    // square (a tunnel of dogs).
    if (!brandT && INFO[p.type].mover && hasQuirk(p, 'burrower') && quirkN(s, p, 'burrower')) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        const host = inBounds(s, r1, c1) ? pieceAt(s, r1, c1) : null;
        if (!host || host.owner !== p.owner || !pileCount(host) || !inBounds(s, r2, c2) || isLake(s, r2, c2)) continue;
        const q = pieceAt(s, r2, c2);
        if (!q) out.push({ pieceId: p.id, r: r2, c: c2, attack: null, through: true });
        else if (attacks && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner'))) out.push({ pieceId: p.id, r: r2, c: c2, attack: q.id, through: true });
      }
    }
    // Phase Flesh (a mutation, docs/OCCULT_OVERHAUL.md): through one of its side's movers beside it, to the square beyond,
    // as one step (never through a trap, the Volume, a horror or a wall; the square beyond must be open ground).
    if (!brandT && INFO[p.type].mover && hasQuirk(p, 'phaseFlesh') && abilityHeld(s, p, 'phaseFlesh')) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        const host = inBounds(s, r1, c1) ? pieceAt(s, r1, c1) : null;
        if (!host || host.owner !== p.owner || !INFO[host.type] || !INFO[host.type].mover || !inBounds(s, r2, c2) || isLake(s, r2, c2)) continue;
        const q = pieceAt(s, r2, c2);
        if (!q) out.push({ pieceId: p.id, r: r2, c: c2, attack: null, through: true, phase: true });
        else if (attacks && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner'))) out.push({ pieceId: p.id, r: r2, c: c2, attack: q.id, through: true, phase: true });
      }
    }
    // The Long Arm (a mutation): an attack on a horror two squares away in a line, over one empty square of open ground
    // (no water, no wall, no piece); a win takes the horror's square, as a runner's would. It reaches only to attack.
    if (!brandT && attacks && hasQuirk(p, 'longArm') && abilityHeld(s, p, 'longArm')) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        if (!inBounds(s, r1, c1) || isLake(s, r1, c1) || pieceAt(s, r1, c1) || !inBounds(s, r2, c2) || isLake(s, r2, c2)) continue;
        const q = pieceAt(s, r2, c2);
        if (q && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner'))) out.push({ pieceId: p.id, r: r2, c: c2, attack: q.id, reach: true });
      }
    }
    // The Warped Aisle (a rite, docs/OCCULT_OVERHAUL.md section 6): once, across one square of water or wall to the open,
    // empty ground beyond it, as one step (never an attack; the terrain stays as it is).
    const warp = s.memo && s.memo[p.owner] && s.memo[p.owner].warp;
    if (!brandT && warp && warp[p.id] && INFO[p.type].mover) {
      for (const [dr, dc] of DIRS) {
        const r1 = p.r + dr, c1 = p.c + dc, r2 = r1 + dr, c2 = c1 + dc;
        if (!inBounds(s, r1, c1) || !isLake(s, r1, c1) || !inBounds(s, r2, c2) || isLake(s, r2, c2) || pieceAt(s, r2, c2)) continue;
        out.push({ pieceId: p.id, r: r2, c: c2, attack: null, through: true, warp: true });
      }
    }
    // The Dig's burrow: step into a mouth and come out beside the other, still one square. Either army may.
    // A shelf keeps the way you walked in. The stone around the board puts you on the square just inside it.
    if (INFO[p.type].mover && burrowPairs(s).length) {
      for (const [dr, dc] of DIRS) {
        const other = burrowOther(s, p.r + dr, p.c + dc);
        if (!other) continue;
        const land = burrowLand(s, other, dr, dc, p.r, p.c);
        if (!land) continue;
        const [r, c] = land;
        const q = pieceAt(s, r, c);
        if (!q) out.push({ pieceId: p.id, r, c, attack: null, burrow: true });
        else if (attacks && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner'))) out.push({ pieceId: p.id, r, c, attack: q.id, burrow: true });
      }
    }
    const gills = !brandT && hasQuirk(p, 'gills');
    const canEnterLake = gills && ((r, c) => !(s.eyes || []).some(([er, ec]) => r === er && c === ec) &&
      !['player', 'enemy'].some(side => (s.memo && s.memo[side]?.fortify?.raised || []).some(([br, bc]) => r === br && c === bc)));
    if (abilityHeld(s, p, 'manyJointed')) {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const r = p.r + dr, c = p.c + dc;
        if (!inBounds(s, r, c) || (isLake(s, r, c) && !(canEnterLake && canEnterLake(r, c)))) continue;
        const q = pieceAt(s, r, c);
        if (!q || (attacks && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner')))) out.push({ pieceId: p.id, r, c, attack: q ? q.id : null, diagonal: true });
      }
    }
    // The Watch's Folding Mechanism (a flagged refit, js/expansions.js): a trap that may move may step one square
    // diagonally to an empty square, once a fight a copy.
    if (p.type === 'mine' && hasQuirk(p, 'foldingMechanism') && ((s.memo && s.memo[p.owner] && s.memo[p.owner].folds && s.memo[p.owner].folds[p.id]) || 0) < quirkN(s, p, 'foldingMechanism')) {
      for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
        const r = p.r + dr, c = p.c + dc;
        if (inBounds(s, r, c) && !isLake(s, r, c) && !pieceAt(s, r, c)) out.push({ pieceId: p.id, r, c, attack: null, diagonal: true });
      }
    }
    for (const [dr, dc] of DIRS) {
      let r = p.r + dr, c = p.c + dc, n = 0;
      while (inBounds(s, r, c) && n < reach) {
        const lake = isLake(s, r, c);
        if (lake && (n > 0 || !canEnterLake || !canEnterLake(r, c))) break;
        const q = pieceAt(s, r, c);
        if (q) {
          if (q.owner === p.owner) {
            if (canPile(s, p, q)) out.push({ pieceId: p.id, r, c, attack: null, pile: q.id });
            if (q.type === 'mine' && m.layLine && attacks) {
              const r2 = r + dr, c2 = c + dc;
              const foe = inBounds(s, r2, c2) && !isLake(s, r2, c2) && pieceAt(s, r2, c2);
              if (foe && foe.owner !== p.owner) out.push({ pieceId: p.id, r: r2, c: c2, attack: foe.id, vault: true });
            }
          }
          // Seize plays one horror move, and that move may strike its own side. A horror's own turn never offers it.
          if (attacks && (q.owner !== p.owner || (s.seizeGen && q.type !== 'banner'))) out.push({ pieceId: p.id, r, c, attack: q.id, step2: n > 0 && !far ? true : undefined });
          break;
        }
        const pool = poolAt(s, r, c);
        out.push({ pieceId: p.id, r, c, attack: null, step2: n > 0 && !far ? true : undefined, drown: pool && pool.owner !== p.owner ? true : undefined });
        if (lake) break;
        r += dr; c += dc; n++;
      }
    }
    if (m.layLine && s.memo[p.owner]?.trapBag > 0 && INFO[p.type].mover && !isLake(s, p.r, p.c)) {
      for (const mv of out.slice()) {
        if (mv.attack || mv.vault || mv.tunnel || mv.burrow || mv.diagonal || mv.pile) continue;
        if (Math.abs(mv.r - p.r) + Math.abs(mv.c - p.c) !== 1) continue;
        out.push(Object.assign({}, mv, { layTrap: true }));
      }
    }
    const pin = pinOf(s, p);
    if (!pin) return out;
    if (pin.freeze) return [];
    return out.filter(m => m.attack && pin.ids.indexOf(m.attack) >= 0).map(m => Object.assign({}, m, { pinned: true }));
  }

  /* How far a piece of `type` may step in a straight line by its side's public rules alone (abilities aside): 99
   * for a runner, 2 for the pack's dogs, and the span of any registry rule that names the kind (Soft Shoes: the
   * 1s). Reads only mods, so it is the same on the state and on any view (the AI's reach, Deduce, disguises). */
  // A movement rule's span for a side (a number, or a function of the side's mods).
  // The longest straight line any board holds (a span past it changes nothing).
  const rowsMax = 16;
  const spanOf = (r, m) => (typeof r.moves.span === 'function' ? r.moves.span(m) || 0 : r.moves.span);
  function stepReach(mods, type) {
    const m = mods || MOD_DEFAULTS;
    if (branded(m, type)) return 1;
    if (INFO[type] && INFO[type].far) return 99;
    let n = m.pack && m.pack.indexOf(type) >= 0 ? 2 : 1;
    // The Pedlar’s Barrow: a trap steps up to as many squares in a line as the side holds copies (one at one copy).
    if (type === 'mine' && m.wardsMove) n = Math.max(n, Math.min(rowsMax, copies(m, 'wardsMove')));
    for (const r of MOVE_RULES) if (m[r.mod || r.id] && r.moves.types.indexOf(type) >= 0) n = Math.max(n, spanOf(r, m));
    return n;
  }
  /* What a side's straight moves of more than one square may be beside its runners, from its public rules:
   * { type: the longest span } (Soft Shoes: { assassin: 2, martyr: 2 }). Deduce reads it as opts.farTypes, so a
   * two-square move by the holder's side marks "a runner or a 1" and a longer one still "a runner". The pack is
   * not here: its two-square steps read as single steps (applyMove). */
  function farTypes(mods) {
    const out = {};
    for (const r of MOVE_RULES) if (mods && mods[r.mod || r.id]) for (const t of r.moves.types) if (!branded(mods, t)) out[t] = Math.max(out[t] || 0, spanOf(r, mods));
    // The Pedlar’s Barrow x2 and up: a trap's step of up to that many squares reads as a trap's, not only a runner's.
    const chalk = Math.min(rowsMax, copies(mods, 'wardsMove'));
    if (chalk >= 2) out.mine = Math.max(out.mine || 0, chalk);
    // A branded runner (the Brand) steps one square: -1 tells Deduce a long move is not its.
    for (const t of MOVER_TYPES) if (INFO[t].far && branded(mods, t)) out[t] = -1;
    return out;
  }

  /* Extra moves the other side can still spend on this piece, this turn and the next (docs/ROGUELIKE.md 3.5): an
   * armed or primed extra, Forward! uses left, and the kill-then-move rules (Breakthrough, Chain of Command).
   * Take Up the Sword’s waiting avenger counts too. Capped by the moves still allowed this turn plus a full next turn. */
  function reachOf(view, q) {
    if (!q || !view) return 0;
    const foe = opponent(q.owner);
    const m = (view.mods && view.mods[foe]) || {};
    const uses = (view.uses && view.uses[foe]) || {};
    const ex = view.extra && view.extra[foe];
    let n = 0;
    if (ex && (ex.armed || ex.primed)) n += 1;
    n += uses.forward || 0;
    n += uses.breakthrough || 0;
    n += uses.chain || 0;
    const ven = view.memo && view.memo[foe] && view.memo[foe].vengeance;
    if (ven && ven.among && ven.among.length) n += Math.max(1, copies(m, 'vengeance'));
    const moved = ((view.movedThisTurn && view.movedThisTurn[foe]) || []).length;
    const room = Math.max(0, maxMoves(view, foe) - moved) + maxMoves(view, foe);
    return Math.min(n, room);
  }
  /* Who on a side may move twice on its next turn, from public rules (the AI's two-step threat). The Hobnailed Boots with
   * a Forward! left: any piece. Take Up the Sword: the avengers. An armed extra locked to one piece: that piece. The Signaller’s
   * Flags move a different piece after a kill, counted by reachOf, not as one piece stepping twice. */
  function doubleMovers(view, side) {
    const m = (view && view.mods && view.mods[side]) || {};
    const uses = (view && view.uses && view.uses[side]) || {};
    const ex = view && view.extra && view.extra[side];
    const ven = view && view.memo && view.memo[side] && view.memo[side].vengeance;
    const ids = [];
    if (ven && Array.isArray(ven.among)) for (const id of ven.among) if (ids.indexOf(id) < 0) ids.push(id);
    if (ex && ex.armed && ex.lock && ex.lock.only && ids.indexOf(ex.lock.only) < 0) ids.push(ex.lock.only);
    const all = (copies(m, 'forcedMarch') > 0 && (uses.forward || 0) > 0) || !!(ex && ex.src === 'forward' && (ex.primed || ex.armed));
    let times = 2;
    const vN = copies(m, 'vengeance');
    if (vN > 1) times = Math.max(times, 1 + Math.min(vN, chainBound(view, side)));
    return { all, ids, times };
  }

  function legalMoves(s, side) {
    const out = [];
    // Combat rules (coord): the baseline filter, per piece, before the gates.
    const cf = COMBAT_HOOKS.coordFilter && combatOn(s, side, 'coord') ? COMBAT_HOOKS.coordFilter : null;
    // The Watch's Volume guard (js/expansions.js volumeGuard) as movesFor reads it: unflagged, rawMoves as it was.
    const rawOf = p => { const raw = quietOnly(s, p, guardPost(s, p, rawMoves(s, p))); return cf ? cf(s, p, raw) : raw; };
    if (!gated(s, side)) {
      for (const p of s.pieces) if (p.owner === side && p.alive) out.push(...rawOf(p));
      return withPass(s, side, out);
    }
    // Under a gate: the moves it allows, or every move when it gives way (gatesLapse, read off the same lists).
    const raw = [];
    for (const p of s.pieces) if (p.owner === side && p.alive) for (const mv of rawOf(p)) { raw.push(mv); if (gateOk(s, p, mv)) out.push(mv); }
    const ex = s.extra && s.extra[side];
    if (out.length || (ex && ex.armed)) return withPass(s, side, out);
    // Combat rules (coord): the gates give way only as movesFor0 has them do (gatesLapse, on the unfiltered moves): when
    // the gates alone leave the side no move. A second action the baseline and the gates together leave no move for is
    // simply not there (the turn passes), so legalMoves and applyMove agree, and a give-way's facts stay true.
    return withPass(s, side, cf ? (gatesLapse(s, side) ? raw : out) : raw);
  }

  /* Base combat by type: 'capture' | 'attacker' | 'defender' | 'both'. */
  function combat(att, def) {
    if (def === 'banner') return 'capture';
    if (def === 'mine') return att === 'sapper' ? 'attacker' : 'defender';
    if (att === 'assassin' && def === 'warlord') return 'attacker';
    const a = INFO[att].rank, d = INFO[def].rank;
    return a > d ? 'attacker' : a < d ? 'defender' : 'both';
  }

  /* Combat with relic and quirk rules, and the stage that decided it.
   * o = { attMods, defMods, attQuirks, defQuirks, attSteady, defSteady } (fightOpts builds it).
   * Returns { result, by }: by names, in order, every rule that decided or changed the result: 'capture',
   * 'sapper' (a 3 clears a trap), 'exception' (a 1 strikes the 7 first), the relics and abilities by their ids
   * ('tomeWarded', 'wardsHold', 'sense', 'assassinKillsCaptain', 'engineFive', 'slayer', 'iron'), a tie by what won
   * it ('tiesWin', 'captainTies', 'warlordTies', 'formation', 'rally', 'pack', 'steady'), 'martyr' or 'grudge',
   * 'barbed', and any registry rule with a combat stage (slotted in by stage name: exception, iron, tie, grudge,
   * barbed, salt). */
  // Registry rules with a combat stage, by stage name (filled by defineRule; empty for the shipped rules).
  const COMBAT_STAGES = {};
  // The fight being explained for the game on the screen (TRACE_NEXT), and the ranks it was fought at (FOUGHT).
  let TRACE_NEXT = false, FOUGHT = null;
  /* What the clash just explained was (docs/RELIC_CATALOG.md section 3): { ra, rd, kind }, the two ranks fought at after
   * every growth and what decided it. Written by decide only when it names its stages (explain: the game's own fights,
   * never the horrors' search), read by applyMove right after explain for the attackResolved rules (ctx.clash) and
   * kept nowhere else (explain's own result is unchanged). */
  let CLASH = null;
  function explain(att, def, o) {
    const by = [];
    FOUGHT = null;
    CLASH = null;
    return { result: decide(att, def, o, by), by };
  }
  /* The game on the screen (js/ui.js marks it): its clashes record the ranks they were fought at and every named step
   * that raised or lowered them (ev.attack.ranks), for the clash to show. Copies of it (the horrors' search, a view)
   * are other objects, so they never pay for it. */
  const PRESENT = typeof WeakSet === 'function' ? new WeakSet() : null;
  function present(s) { if (PRESENT && s && typeof s === 'object') PRESENT.add(s); return s; }
  /* The ranks a clash was fought at, by side ('a' the attacker, 'd' the defender): { base, rank, steps: [{ by, n }] }, a
   * step for each rule that bent the rank (an ordeal's rank rule, the Old Post’s Standard, Underdogs, a backstab, support,
   * each named rank bonus). Whatever the named steps do not add up to is one 'combatGrowth' step, so the steps always
   * reach the rank that was fought at. Null for a piece that never moves, and for a fight decided by its true name. */
  function foughtRanks(s, p, q, F, trace) {
    if (!F) return null;
    const side = (piece, type, at, fightAt, base, rank, extra, who) => {
      if (!INFO[type] || !INFO[type].mover) return null;
      const steps = [];
      rankOf(s, piece, type, at, fightAt, steps);
      for (const [by, n] of extra) if (n) steps.push({ by, n });
      for (const x of trace) if (x.side === who) steps.push({ by: x.by, n: x.n });
      const sum = steps.reduce((t, x) => t + x.n, base);
      if (sum !== rank) steps.push({ by: 'combatGrowth', n: rank - sum });
      return { base, rank, steps };
    };
    const at = [p.r, p.c], dAt = [q.r, q.c];
    return {
      a: side(p, p.type, at, dAt, INFO[p.type].rank, F.ra, [['gildedStandard', F.gildedA], ['underdogs', F.under], ['backstab', F.stab], ['support', F.sup]], 'a'),
      d: side(q, q.type, dAt, dAt, INFO[q.type].rank, F.rd, [['gildedStandard', F.gildedD]], 'd'),
    };
  }
  /* The one combat pipeline. by: an array to name the deciding stages in, or null (outcome: the AI calls this
   * millions of times, so it builds nothing it does not need). */
  // The counts of a quirks list (the opts a test builds by hand carry none of their own).
  function listCounts(l) {
    if (!l || !l.length) return NO_COUNTS;
    const out = blankCounts();
    for (let i = 0; i < l.length; i++) out[l[i]] = (out[l[i]] || 0) + 1;
    return out;
  }
  /* A side's claim on a tied fight (docs/STACKING.md 7.1): the strongest single claim wins, never their sum. The
   * claims of its mods (the Cannon-Bronze Star and a master's tiesWin, the captains' and warlords' doctrines) are read here
   * for the type the fight is asked about; the piece's own and positional claims (Steady, the Netmender’s Pincers, a formation,
   * Rallying, the pack) come from fightOpts (pt: { n, by }), or, in opts built by hand, from the quirks' counts (with
   * names: what gave each Steady). The first claim in that order names the win among equal ones, as before. Returns
   * the claim's strength and leaves its name in TIE_BY. */
  let TIE_BY = null;
  function tieClaim(m, t, counts, names, pt) {
    let n = copies(m, 'tiesWin'), by = n > 0 ? 'tiesWin' : null, k;
    if (t === 'captain' && (k = copies(m, 'captainTies')) > n) { n = k; by = 'captainTies'; }
    if (t === 'warlord' && (k = copies(m, 'warlordTies')) > n) { n = k; by = 'warlordTies'; }
    if (pt) { if (pt.n > n) { n = pt.n; by = pt.by; } }
    else if ((k = counts.steady || 0) > n) { n = k; by = (names && names[0]) || 'steady'; }
    TIE_BY = by;
    return n;
  }
  /* The one combat pipeline. by: an array to name the deciding stages in, or null (outcome: the AI calls this
   * millions of times, so it builds nothing it does not need). Counts (docs/STACKING.md 7.1 to 7.3): o.attN and
   * o.defN hold each ability's effective count (fightOpts), o.attTie and o.defTie each side's tie claim from its
   * piece and position, o.defBarbs the barbs left on a defending trap; opts built by hand count the quirks lists. */
  function decide(att, def, o, by) {
    o = o || {};
    if (o.namedRank && def !== 'banner') {
      if (by) { by.push('trueName'); CLASH = { ra: 0, rd: 0, kind: 'other' }; }
      return o.namedRank === (def === 'mine' ? 'mine' : INFO[def].rank) ? 'attacker' : 'defender';
    }
    const am = o.attMods || MOD_DEFAULTS, dm = o.defMods || MOD_DEFAULTS;
    const aN = o.attN || listCounts(o.attQuirks), dN = o.defN || listCounts(o.defQuirks);
    // The lists, for what is a switch at any count (a Boiler makes an engine: isEngine).
    const aq = o.attQuirks || [], dq = o.defQuirks || [];
    // fightOpts carries the adjusted fighting ranks. Direct calls have printed ranks and the Standard's flat bonus.
    // Jobs stay with the kind: the 3 clears traps, the martyr takes its killer.
    const gildedA = am.gildedStandard ? copies(am, 'gildedStandard') : 0;
    const gildedD = dm.gildedStandard ? copies(dm, 'gildedStandard') : 0;
    const RA = o.attRanks?.[att] ?? (INFO[att].rank + (INFO[att].mover ? gildedA : 0));
    const RD = o.defRanks?.[def] ?? (INFO[def].rank + (INFO[def].mover ? gildedD : 0));
    // The Brand (docs/ORDEALS.md 3.6): a branded kind has lost its rank's work (and, in fightOpts, its abilities).
    const aBr = branded(am, att), dBr = branded(dm, def);
    // The strike: a 1 of the assassin kind attacking a piece that fights at 7 or more (with no rank bent, the 7 alone).
    const strikeHit = att === 'assassin' && !aBr && INFO[def].mover && RD >= TOP_RANK;
    // (combat() by kind, with the fighting ranks, the strike and the Brand: a branded 3 clears no trap, and any piece
    // clears a branded trap.)
    let r = def === 'banner' ? 'capture' : def === 'mine' ? (dBr || (att === 'sapper' && !aBr) ? 'attacker' : 'defender')
      : strikeHit ? 'attacker' : RA > RD ? 'attacker' : RA < RD ? 'defender' : 'both';
    let strikeWon = strikeHit;
    // Underdogs (the Kennel's flanked 1s and 2s) fight one rank higher; a backstab (the Burglars, from behind) two.
    const under = o.attFlank && am.underdogs && INFO[att].mover && INFO[att].rank <= 2 ? 1 : 0;
    const stab = o.attBehind && am.backstab && INFO[att].mover ? 2 : 0;
    // Combat rules (support): a supported attack fights one rank higher (against a mover only, never through a strike):
    // never in the rank a trap or a later stage reads (Wet Powder's ra), so traps stay as they are.
    const sup = o.attSupport && am.support && INFO[att].mover && INFO[def].mover && !strikeHit ? 1 : 0;
    const attGrowth = o.attGrowth || 0, defGrowth = o.defGrowth || 0;
    const boost = under + stab + sup;
    if ((boost || attGrowth || defGrowth) && INFO[def].mover && !strikeHit) {
      const a = RA + boost + attGrowth, d = RD + defGrowth, was = r;
      r = a > d ? 'attacker' : a < d ? 'defender' : 'both';
      if (by && r !== was) by.push(attGrowth || defGrowth ? 'combatGrowth' : stab ? 'backstab' : under ? 'underdogs' : 'support');
    }
    const set = (nr, id) => { if (nr !== r) { r = nr; if (by) by.push(id); } };
    // A stage's rule reads, beside the result so far: the ranks the two fight at (ra: the attacker's, raised by
    // Underdogs or a backstab), whether a strike won it, whether the defender is an engine, and Ironclad's counts.
    const stage = name => {
      const list = COMBAT_STAGES[name];
      if (!list) return;
      for (const ru of list) {
        const cb = ru.combat, k = ru.mod || ru.id;
        if (!(cb.active ? cb.active(o, att, def) : (am[k] || dm[k]))) continue;
        set(cb.apply(r, att, def, o, { ra, rd, strike: strikeWon, engine: isEngine(dm, def, dq), attEngine: isEngine(am, att, aq), ironA: aN.iron || 0, ironD: dN.iron || 0, levelled }), ru.id);
      }
    };
    if (by) {
      if (def === 'banner') by.push('capture');
      else if (def === 'mine' && dBr) by.push('brand');
      else if (def === 'mine' && att === 'sapper' && !aBr) by.push('sapper');
      else if (strikeHit) by.push('exception');
    }
    // The attacker's rank as it fights: Underdogs and a backstab raise it (Ironclad and a strike read it, as the plain
    // comparison above does).
    const ra = RA + boost + attGrowth, rd = RD + defGrowth, dMover = INFO[def].mover;
    // The clash on the screen (Engine.present): the ranks the two fight at and what raised them (never in the search).
    if (by && TRACE_NEXT) FOUGHT = { RA, RD, under, stab, sup, attGrowth, defGrowth, ra, rd, gildedA: o.attRanks ? 0 : gildedA, gildedD: o.defRanks ? 0 : gildedD, strike: strikeHit };
    // The catalog's level stage (the Wrenhaven Spirit Level, js/catalog-relics.js): two movers' ranks that differ by exactly two
    // make a tie, before the strikes (which still win), Ironclad and the tie claims (which may win it). It runs only for
    // a fight in which one side holds the Spirit Level (stage reads the mods).
    const preLevel = r;
    // Read by the later stages (the Foolscap Pact takes a levelled tie for an equal one).
    let levelled = false;
    if (COMBAT_STAGES.level) stage('level');
    levelled = preLevel !== r && r === 'both';
    // The level of a strike by a lower rank that won (7.3): a 1's (the exception, the Quarrymen’s Dynamite) is 1, a Giant-killer's S.
    let strike = 1;
    if (def === 'banner' && att === 'assassin' && dm.tomeWarded) set('defender', 'tomeWarded');
    // The strongroom (the Watch): the Volume between two of its side's shown traps is not taken; the attacker falls.
    if (def === 'banner' && o.defStrongroom) set('defender', 'strongroom');
    if (def === 'mine') {
      // Clearing a trap (7.2): the 3's own level, which St. Wren’s Candle Stubs takes away; Forgery-sense's copies, which a second
      // St. Wren’s Candle Stubs takes away as well.
      const lit = dm.wardsHold ? copies(dm, 'wardsHold') : 0;
      if (att === 'sapper' && lit) set('defender', 'wardsHold');
      if (aN.sense > 0 && lit < 2) set('attacker', 'sense');   // Forgery-sense: knows a Counterfeit, as an Antiquarian does
    }
    // The Quarrymen’s Dynamite: a 1 striking first destroys the 6, and with more copies each rank below it down to the 2s.
    // The Quarrymen’s Dynamite names its kinds (docs/ORDEALS.md D-rank: kind-named rules stay with the kind), so it reads printed ranks.
    if (att === 'assassin' && !aBr && am.assassinKillsCaptain && def !== 'warlord' && dMover && INFO[def].rank >= Math.max(2, 7 - copies(am, 'assassinKillsCaptain'))) { set('attacker', 'assassinKillsCaptain'); strikeWon = true; }
    if (strikeHit && isEngine(dm, def, dq)) set('defender', 'engineFive');   // a machine has no eye to put out
    // Giant-killer: strikes the 7 down as a 1 does, and with more copies each rank below it (8 - S and up).
    const S = aN.slayer || 0;
    // An equal rank's win by it is a strike too (without it the two would tie), so Ironclad answers it below.
    let slain = false;
    if (S > 0 && dMover && rd >= 8 - S && !isEngine(dm, def, dq)) { set('attacker', 'slayer'); strikeWon = true; if (ra <= rd) { strike = S; slain = ra === rd; } }
    stage('exception');
    // Impossible Anatomy (a mutation, docs/OCCULT_OVERHAUL.md 6): no strike by a lower or equal rank (a 1's, the Dynamite's,
    // a Giant-killer's) destroys it; the ranks decide as they stand. A trap, a martyr and a killer taken along are as ever.
    if ((dN.impossibleAnatomy || 0) > 0 && strikeWon && r === 'attacker' && dMover && ra <= rd) { set(ra < rd ? 'defender' : 'both', 'impossibleAnatomy'); strikeWon = false; }
    // The Circle of Ash (a rite): a warded piece is never struck down by a 1 striking first (the exception, the
    // Dynamite); the ranks decide as they stand. A Giant-killer, a trap and a plain higher rank are as ever.
    if (o.defAsh && strikeWon && r === 'attacker' && att === 'assassin' && dMover && ra <= rd) { set(ra < rd ? 'defender' : 'both', 'circleOfAsh'); strikeWon = false; }
    // The Steel Gorget (a relic, phase 5c): the holder's 7 is never struck down by a 1 striking first (the exception, the
    // Dynamite), and each more copy guards the next rank down; the ranks decide as they stand.
    const G = copies(dm, 'steelGorget');
    if (G > 0 && strikeWon && r === 'attacker' && att === 'assassin' && dMover && INFO[def].rank >= 8 - G && ra <= rd) { set(ra < rd ? 'defender' : 'both', 'steelGorget'); strikeWon = false; }
    // Ironclad (7.3): a lower rank's strike destroys it only at a level above its copies; a higher rank must outrank it
    // by its copies, and by fewer it ties. An Ironclad attacker that a piece outranks by fewer than its copies ties too.
    const Id = dN.iron || 0, Ia = aN.iron || 0;
    if (Id > 0 && r === 'attacker' && def !== 'banner' && def !== 'mine') {
      if (ra < rd) { if (Id >= strike) set('defender', 'iron'); }
      // An equal rank's Giant-killer strike that Ironclad holds against leaves the two ranks as they are: a tie (7.1).
      else if (ra === rd && slain) { if (Id >= strike) set('both', 'iron'); }
      else if (Id > 1 && ra > rd && ra - rd < Id) set('both', 'iron');
    }
    if (Ia > 1 && r === 'defender' && dMover && rd > ra && rd - ra < Ia) set('both', 'iron');
    stage('iron');
    // Close Quarters' 'both' (ranks one apart) is not a tie, so no tie claim overturns it (docs/ORDEALS.md 3.15).
    const preClose = r;
    stage('close');
    const tied = r === 'both' && preClose === 'both';
    const equalRanks = INFO[att].mover && dMover && ra === rd;
    if ((tied || equalRanks) && !!gildedA !== !!gildedD) {
      const winner = gildedA ? 'defender' : 'attacker';
      // A strike can turn equal ranks into a win before tie claims are counted. The Standard takes precedence.
      if (equalRanks && r !== winner && by) by.length = 0;
      set(winner, 'gildedStandard');
    } else if (tied) {
      const aT = tieClaim(am, att, aN, o.attSteady, o.attTie), aBy = TIE_BY;
      const dT = tieClaim(dm, def, dN, o.defSteady, o.defTie), dBy = TIE_BY;
      if (aT > dT) set('attacker', aBy);
      else if (dT > aT) set('defender', dBy);
    }
    stage('tie');
    // The catalog's law stage (js/catalog-relics.js): the Underlined Primer, then the Foolscap Pact, after the tie claims and
    // before the revenges.
    stage('law');
    // Revenge (7.3): the martyr and a piece with a Grudge take their killer with them when their level (Grudge's copies;
    // a martyr's own is 1) is above the killer's resistance (Ironclad's copies, one more for an engine). A martyr
    // never carries a Grudge (it does not fit), so the larger of the two is its level, and every one-copy result stands.
    if (r === 'defender') {
      // A martyr's revenge never takes a piece the Circle of Ash wards (a Grudge's still does).
      const mart = INFO[att].martyr && !aBr && !o.defAsh;
      const G = Math.max(aN.grudge || 0, mart ? 1 : 0);
      if (G > 0 && G > Id + (isEngine(dm, def, dq) ? 1 : 0)) set('both', mart ? 'martyr' : 'grudge');
    }
    if (r === 'attacker') {
      // Hollow (a tide-mark) takes its killer down as a Grudge does, at its own level (its copies).
      const mart = INFO[def].martyr && !dBr && !o.attAsh;
      const G = Math.max(dN.grudge || 0, dN.hollow || 0, mart ? 1 : 0);
      if (G > 0 && G > Ia + (isEngine(am, att, aq) ? 1 : 0)) set('both', mart ? 'martyr' : (dN.hollow || 0) >= G ? 'hollow' : 'grudge');
    }
    stage('grudge');
    // Barbed trap (7.2): its barbs, less the clearer's Forgery-sense copies past the first. One that bites takes the
    // clearer down with the trap; two or more and the clearer falls alone, and the trap stands (a barb is spent).
    if (def === 'mine' && r === 'attacker') {
      const b = o.defBarbs != null ? o.defBarbs : (dN.barbed || 0), e = b - Math.max(0, (aN.sense || 0) - 1);
      if (e === 1) set('both', 'barbed');
      else if (e >= 2) set('defender', 'barbed');
    }
    stage('barbed');
    stage('salt');
    // Last (docs/ORDEALS.md 4.3): The First Stitch, which may spare a piece from anything above, a revenge included;
    // its result 'held' (nothing falls, nobody moves) is played as a draw-back that spends nothing.
    stage('stitch');
    if (by) CLASH = { ra, rd, kind: clashKind(r, att, def, by, { levelled, equalRanks, preClose, strikeWon, ra, rd }) };
    return r;
  }
  /* The kind of a clash (docs/RELIC_CATALOG.md section 3), from what decided it: 'capture', 'trap', 'revenge' (a martyr,
   * a Grudge or a Hollow took its killer), 'strike' (a 1, the Quarrymen’s Dynamite or a Giant-killer), 'levelled' (the Wrenhaven Spirit Level
   * made it a tie), 'tie' (equal ranks, both fell: a genuine tie), 'tieWon' (equal ranks, a claim decided it), 'close'
   * (Close Quarters' "both", no tie), 'iron' (Ironclad changed it: a converted tie or a held strike), 'rank' (the ranks decided it) or 'other' (the First Stitch, a ward). */
  function clashKind(r, att, def, by, k) {
    if (def === 'banner') return 'capture';
    if (def === 'mine') return 'trap';
    if (by.some(x => x === 'martyr' || x === 'grudge' || x === 'hollow')) return 'revenge';
    if (r === 'held' || by.indexOf('firstStitch') >= 0 || by.indexOf('lastAmongMen') >= 0) return 'other';
    // Equal ranks the Old Post’s Standard decided (it overrules a strike at equal ranks, and clears what came before).
    if (k.equalRanks && by.indexOf('gildedStandard') >= 0) return r === 'both' ? 'tie' : 'tieWon';
    if (k.strikeWon || by.indexOf('exception') >= 0 || by.indexOf('slayer') >= 0 || by.indexOf('assassinKillsCaptain') >= 0) return 'strike';
    // The Underlined Primer (docs/RELIC_CATALOG.md batch E): its equal-rank win is a won tie; its "both" is no tie at all.
    if (by.indexOf('secondLaw') >= 0) return r === 'both' ? 'law' : 'tieWon';
    if (k.levelled) return 'levelled';
    // A tie Ironclad or Close Quarters made is a converted tie, not a genuine one (the ranks were not equal).
    if (by.indexOf('iron') >= 0) return 'iron';
    if (k.preClose !== 'both' && r === 'both') return 'close';
    if (k.equalRanks) return r === 'both' ? 'tie' : 'tieWon';
    if ((r === 'attacker' && k.ra > k.rd) || (r === 'defender' && k.ra < k.rd)) return 'rank';
    return 'other';
  }
  function outcome(att, def, o) { return decide(att, def, o, null); }

  function resolve(s, p, q) {
    return outcome(p.type, q.type, fightOpts(s, p, q));
  }
  /* A piece's quirks for one fight: its own, plus Steady from the doctrines and abilities that win ties by
   * who stands beside it (formation, Rallying, the pack when attacking). Works on the state and on a view:
   * on a view an opponent piece carries only the abilities that view may see, and a friend of unknown type
   * counts for formation but never for the pack.
   * hyp (optional): { type, at: [r, c], gone: id } to ask about a piece of a guessed type, standing on another
   * square, with one piece taken off the board (the AI's look at a move before it makes it). */
  function fightQuirks(s, p, foe, attacking, hyp) { return steadyOf(s, p, foe, attacking, hyp).quirks; }
  /* fightQuirks, with what gave each Steady ('formation', 'rally', 'pack'), so a won tie can be named. */
  function steadyOf(s, p, foe, attacking, hyp) {
    hyp = hyp || {};
    const m = (s.mods && s.mods[p.owner]) || MOD_DEFAULTS, why = [];
    // A branded kind (the Brand) fights with none of its abilities.
    const brandT = branded(m, hyp.type || p.type);
    const out = brandT ? [] : (p.quirks || []).slice();
    const counts = brandT ? NO_COUNTS : countsOf(s, p);
    // The piece's own and positional claims on a tie (docs/STACKING.md 7.1): the strongest single one, named by the
    // first source that gives it (its own Steady, then the Netmender’s Pincers, a formation, Rallying, the pack).
    let tie = null;
    const claim = (n, nm) => { if (n > 0 && (!tie || n > tie.n)) tie = { n, by: nm }; };
    // Hold the line (the Grand Army's order of the day): a piece that has not moved wins ties when attacked.
    if (attacking === false && !p.moved && orderOf(s, p.owner) === 'hold') { out.push('steady'); why.push('hold'); claim(1, 'hold'); }
    if (out.indexOf('steady') >= 0) { why.push('steady'); claim(counts.steady || 1, 'steady'); }
    // Barnacled (a tide-mark) wins ties as Steady does, at its own count.
    if (out.indexOf('barnacled') >= 0) { out.push('steady'); why.push('barnacled'); claim(counts.barnacled || 1, 'barnacled'); }
    const type = hyp.type || p.type, r = hyp.at ? hyp.at[0] : p.r, c = hyp.at ? hyp.at[1] : p.c;
    const foeId = foe ? (typeof foe === 'string' ? foe : foe.id) : null;
    const packed = attacking !== false && m.pack && m.pack.indexOf(type) >= 0;
    const fp = hyp.foeAt ? { r: hyp.foeAt[0], c: hyp.foeAt[1] } : foe && typeof foe === 'object' ? foe : foeId ? byId(s, foeId) : null;
    // Positional rules (the Netmender’s Pincers): from public positions only, so the odds on any view agree with the engine.
    if (POS_RULES.length && m) {
      const ctx = { piece: p, type, at: [r, c], foe: foeId, foeAt: fp ? [fp.r, fp.c] : null, attacking: attacking !== false, gone: hyp.gone || null };
      for (const ru of POS_RULES) {
        if (!m[ru.mod || ru.id]) continue;
        const qs = ru.positional(s, ctx);
        for (const q of [].concat(qs || [])) { out.push(q); if (q === 'steady') { why.push(ru.id); claim(1, ru.id); } }
      }
    }
    // The friends beside that square (one look round, read by every rule below).
    const near = [];
    for (const [dr, dc] of DIRS) {
      const f = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
      if (f && f.id !== p.id && f.id !== foeId && f.id !== hyp.gone && f.owner === p.owner && f.alive) near.push(f);
    }
    if (near.length) {
      if (m.formation) { out.push('steady'); why.push('formation'); claim(1, 'formation'); }
      // Rallying: pieces beside it win ties; the strongest Rallying neighbour counts, neighbours do not add.
      let rally = 0;
      for (const f of near) if (f.quirks && f.quirks.length && abilityHeld(s, f, 'rally')) rally = Math.max(rally, quirkN(s, f, 'rally'));
      if (rally) { out.push('steady'); why.push('rally'); claim(rally, 'rally'); }
      if (packed && near.some(f => f.type && m.pack.indexOf(f.type) >= 0)) { out.push('steady'); why.push('pack'); claim(1, 'pack'); }
    }
    // The rank it fights at, for each kind it could be, at that square (the ordeals' rank hook; null when none bends).
    // The fight is fought on the defender's square: an attacker that knows its foe reads that square (Out of Place).
    const fightAt = attacking === false ? [r, c] : fp ? [fp.r, fp.c] : null;
    let flags = null;
    for (const ru of FLAG_RULES) if (heldBy(m, ru) && ru.flag.of(s, p)) (flags = flags || {})[ru.flag.name] = true;
    return { quirks: out, steady: why, tie, counts, ranks: rankTable(s, p, [r, c], fightAt), flags };
  }
  /* The one builder of everything outcome() reads for an attack by att on def, on the state or on a view.
   * applyMove, the odds on screen, the AI and Deduce.attackOdds all come through here, so they agree.
   * att, def: pieces or ids. hyp (optional): { attType, defType, attAt, defAt, gone } for a guessed type or
   * square (see fightQuirks). */
  // A piece's abilities as { quirk: effective count }, from its own quirks only (positional ties are in attTie).
  // Every counts object has one shape (the abilities decide reads, then the rest as they come), so that decide's reads
  // stay fast in the AI's search (one shape is one inline cache).
  const NO_COUNTS = Object.freeze(blankCounts());
  function blankCounts() { return { steady: 0, sense: 0, slayer: 0, iron: 0, grudge: 0, barbed: 0 }; }
  /* A piece's ability counts, read by every fight the horrors weigh. Kept per quirks list (a list is replaced, never
   * changed in place, when a piece's abilities change; its length is checked as well) and per Copying Press factor;
   * the counts are read, never written. Counts that hold a flagged rank bonus (FLAGGED_GROWTH) are marked, so growth
   * reads those bonuses only for a piece that could have one. */
  const COUNTS_OF = new WeakMap(), XGROWTH = new WeakSet();
  const FLAGGED_GROWTH = new Set(['consecrated', 'saltbound', 'joinedInPrayer', 'reinforcedPiston', 'counterweight', 'packGuard', 'runt',
    'scentOfBlood', 'observation', 'insideMan', 'subterraneanHunter', 'shoring', 'entrenched', 'stoneBones', 'phaseFlesh', 'rootedFlesh', 'joinedFlesh', 'hollowCarapace', 'takenMantle', 'mirroredFlesh']);
  function countsOf(s, p) {
    const l = p && p.quirks;
    if (!l || !l.length) return NO_COUNTS;
    const m = s && s.mods && s.mods[p.owner], f = (m && m.abilityMult > 1) ? m.abilityMult : 1;
    const hit = COUNTS_OF.get(l);
    if (hit && hit.n === l.length && hit.f === f) return hit.out;
    const out = blankCounts();
    for (let i = 0; i < l.length; i++) out[l[i]] = (out[l[i]] || 0) + 1;
    if (f > 1) for (const q in out) if (!UNDOUBLED.has(q)) out[q] = clampMany(out[q] * f);
    for (const q of FLAGGED_GROWTH) if (out[q]) { XGROWTH.add(out); break; }
    COUNTS_OF.set(l, { n: l.length, f, out });
    return out;
  }
  const NO_TIE = Object.freeze({ n: 0, by: null });
  // The Order's tide-marks (js/content.js TIDE_MARKS, and the flagged ones of js/expansions.js): Joined in Prayer reads them.
  const TIDE_MARK_IDS = ['drowned', 'barnacled', 'hollow', 'saltbound', 'theReturned', 'consecrated', 'theVessel', 'joinedInPrayer'];
  const NO_ADD = (by, k) => k;   // growth's recorder when nothing is traced: the bonus as it is
  function fightOpts(s, att, def, hyp) {
    hyp = hyp || {};
    if (typeof att === 'string') att = byId(s, att);
    if (typeof def === 'string') def = byId(s, def);
    const a = steadyOf(s, att, def, true, { type: hyp.attType, at: hyp.attAt, gone: hyp.gone, foeAt: hyp.defAt });
    const d = def ? steadyOf(s, def, att, false, { type: hyp.defType, at: hyp.defAt, gone: hyp.gone, foeAt: hyp.attAt }) : { quirks: [], steady: [], tie: null, counts: NO_COUNTS, ranks: null, flags: null };
    return fightPair(s, att, def, a, d, hyp);
  }
  /* fightOpts from each piece's half (steadyOf, the piece alone at its square): the AI keeps the halves and builds a
   * fight from two of them (docs/AI.md 3.1), so both paths give one object. Each side's mods and counters are public. */
  function fightHalf(s, p, foe, attacking, hyp) { return steadyOf(s, p, foe, attacking, hyp); }
  function posRulesHeld(s) {
    for (const ru of POS_RULES) for (const sd of ['player', 'enemy']) if (s.mods && s.mods[sd] && s.mods[sd][ru.mod || ru.id]) return true;
    // A rank rule that reads the fight's square (Out of Place) needs the whole fight too.
    return rankByFight(s);
  }
  function fightPair(s, att, def, a, d, hyp) {
    hyp = hyp || {};
    const attM = pieceMods(s, att), defM = def ? pieceMods(s, def) : MOD_DEFAULTS;
    const uses = side => (s.uses && s.uses[side]) || {};
    // The trace (the game on the screen only, never the horrors' search): each named source of a rank bonus, as
    // { side: 'a' | 'd', by, n }, for the clash to show (Engine.present).
    const T = hyp.trace;
    const growth = (p, counts, offense, mods, type) => {
      if (branded(mods, type)) return 0;
      const add = T ? (by, k) => { if (k) T.push({ side: offense ? 'a' : 'd', by, n: k }); return k; } : NO_ADD;
      const ledger = s.memo?.[p.owner]?.catalogBattle || {};
      const mark = p.combatMark;
      // Phase Flesh (a mutation): no rank from a friend beside it (the formation relics, a Standard Bearer, Regimental
      // Colours, a trap's Counterweight, the abilities that read friends beside it).
      const lone = counts.phaseFlesh > 0;
      let n = add('boilerAttachment', (counts.boilerAttachment || 0) * (p.steam || 0))
        + add('blooded', (counts.blooded || 0) * (mark?.wins || 0))
        + add('battleRhythm', counts.battleRhythm && !mods.xf_battleRhythm ? counts.battleRhythm * (mark?.streak || 0) : 0)
        + add('brotherhood', counts.brotherhood && !mods.xf_brotherhood ? counts.brotherhood * (mark?.friends || 0) : 0);
      // The catalog's rank marks and growths (js/catalog-relics.js, docs/RELIC_CATALOG.md section 3): the Martyr's Finger and
      // the Tide-Line Gospel for the rest of the fight, the Borrowed Uniform for the next engagement, and the rest. A mark is
      // never set, and a growth never held, without a catalog relic.
      if (mark) for (let i = 0; i < MARK_RULES.length; i++) {
        const mk = MARK_RULES[i].mark, v = mark[mk.key];
        if (v && (mk.when === 'any' || (mk.when === 'attack') === offense)) n += add(MARK_RULES[i].id, v);
      }
      for (let i = 0; i < GROWTH_RULES.length; i++) {
        const ru = GROWTH_RULES[i];
        if (mods[ru.mod || ru.id]) n += add(ru.id, ru.growth(s, p, offense ? def : att, offense, mods, type, hyp) || 0);
      }
      // The action economy's revisions (js/revisions.js): a relic whose flag is on gives an action instead of a rank.
      if (mods.perfectReading && !mods.xf_perfectReading) {
        const foe = opponent(p.owner);
        const movers = MOVER_TYPES.reduce((total, t) => total + (s.armies?.[foe]?.[t] || 0), 0);
        const read = s.pieces.filter(q => q.owner === foe && q.revealed && q.seen !== 'start' && INFO[q.type]?.mover);
        if (movers && read.length === movers) n += add('perfectReading', copies(mods, 'perfectReading'));
      }
      if (!lone && (mods.spearhead || mods.shieldWall || mods.killingField || mods.officersGuard)) {
        const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c];
        const [tr, tc] = hyp.defAt || [def?.r, def?.c];
        const ally = (row, col) => {
          const q = pieceAt(s, row, col);
          return q && q.owner === p.owner && q.id !== p.id && q.id !== hyp.gone ? q : null;
        };
        if (offense && mods.spearhead && !mods.xf_spearhead && def && (tr === r || tc === c)) {
          if (ally(r - Math.sign(tr - r), c - Math.sign(tc - c))) n += add('spearhead', copies(mods, 'spearhead'));
        }
        if (!offense && mods.shieldWall &&
            ((ally(r - 1, c) && ally(r + 1, c)) || (ally(r, c - 1) && ally(r, c + 1)))) {
          n += add('shieldWall', copies(mods, 'shieldWall'));
        }
        if (offense && mods.killingField && !mods.xf_killingField && def) {
          const surrounded = DIRS.filter(([dr, dc]) => ally(tr + dr, tc + dc)).length
            + (Math.abs(tr - r) + Math.abs(tc - c) === 1 ? 1 : 0);
          if (surrounded >= 3) n += add('killingField', copies(mods, 'killingField'));
        }
        if (mods.officersGuard && !mods.xf_officersGuard && INFO[type]?.rank <= 3 && DIRS.some(([dr, dc]) => {
          const q = ally(r + dr, c + dc);
          return q?.revealed && q.seen === 'fight' && INFO[q.type]?.rank >= 6;
        })) n += add('officersGuard', copies(mods, 'officersGuard'));
      }
      if (offense) {
        n += add('lastWill', mark?.lastWill && !mods.xf_lastWill ? mark.lastWill : 0) + add('secondMuster', mods.secondMuster && !mods.xf_secondMuster ? mark?.secondMuster || 0 : 0) + add('watchChalk', mods.watchChalk && !mods.xf_watchChalk ? mark?.watchChalk || 0 : 0);
        const [r, c] = hyp.attAt || [p.r, p.c];
        if (!lone && mods.hasStandardBearer && !mods.xf_standardBearer) for (const [dr, dc] of DIRS) {
          const ally = pieceAt(s, r + dr, c + dc);
          if (ally?.owner === p.owner && ally.id !== p.id && ally.id !== hyp.gone &&
              ally.revealed && ally.seen === 'fight') {
            n += add('standardBearer', quirkN(s, ally, 'standardBearer'));
          }
        }
        if (type === 'assassin') n += add('assassinOrder', mark?.assassinOrder || 0);
        // Blood Up: the bonus is each soldier's own (ledger.bayonets, by id), so another soldier's attack never
        // takes it away (docs/ACTION_ECONOMY.md section 5); ledger.bayonet is the one-slot ledger of older saves.
        const bay = (ledger.bayonets && ledger.bayonets[p.id]) || (ledger.bayonet?.id === p.id ? ledger.bayonet.turn : null);
        if (mods.bloodOnBayonet && bay === s.turnCount && s.turn === p.owner) n += add('bloodOnBayonet', copies(mods, 'bloodOnBayonet'));
        if (def?.revealed && !def.mask && def.seen !== 'start') {
          n += add('executioner', counts.executioner || 0);
          if (type === 'assassin') n += add('anatomicalStudies', copies(mods, 'anatomicalStudies'));
          if (def.seen === 'fight' && !ledger.hunted?.[def.id]) n += add('huntingLedger', copies(mods, 'huntingLedger'));
          if (ledger.familiar != null && INFO[hyp.defType || def.type]?.rank === ledger.familiar) n += add('familiarFace', copies(mods, 'familiarFace'));
        }
        if (counts.patientHunter && !mods.xf_patientHunter) n += add('patientHunter', counts.patientHunter * Math.floor(Math.max(0, armyLoss(s, opponent(p.owner)) - (mark?.huntLoss || 0)) / 2));
      } else if (counts.lastStand) {
        const falls = Object.values(s.falls?.[p.owner] || {}).reduce((sum, x) => sum + x, 0);
        n += add('lastStand', counts.lastStand * Math.floor(falls / 3));
      }
      // The rites' ranks (docs/OCCULT_OVERHAUL.md section 6): the Unwritten Rank and the Final Offering lift a soldier's next
      // attack (riteRank, by id); the Hollow Scripture the next fight of a mutated mover of its side (scripture).
      const rm = s.memo && s.memo[p.owner];
      if (rm && (rm.riteRank || rm.scripture)) {
        if (offense && rm.riteRank && rm.riteRank[p.id]) n += add('riteRank', rm.riteRank[p.id]);
        if (rm.scripture && INFO[type] && INFO[type].mover && GRANT_HOOKS.mutationsOf && GRANT_HOOKS.mutationsOf(p) > 0) n += add('hollowScripture', rm.scripture);
      }
      // The flagged rank bonuses of the expeditions' abilities (js/expansions.js), read only for a piece that holds one.
      if (XGROWTH.has(counts)) {
        // Stone Bones (a mutation): a rank higher in defence (one, however many copies: a binary change of the flesh).
        if (!offense && counts.stoneBones) n += add('stoneBones', 1);
        // Rooted Flesh: a rank higher in defence after a whole turn of its side unmoved. The Hollow Carapace: a rank lower
        // in attack. The Joined Flesh: a rank higher beside another mutated soldier of its side (none for a Phase Flesh,
        // whom no friend lifts), a rank lower with none beside it. Each binary, however many copies (docs/OCCULT_OVERHAUL.md 6).
        if (!offense && counts.rootedFlesh && rootedNow(s, p)) n += add('rootedFlesh', 1);
        if (offense && counts.hollowCarapace) n += add('hollowCarapace', -1);
        if (counts.joinedFlesh) {
          const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c], M = GRANT_HOOKS.mutationsOf;
          let joined = false;
          for (const [dr, dc] of DIRS) {
            const q = pieceAt(s, r + dr, c + dc);
            if (q && q.owner === p.owner && q.id !== p.id && q.id !== hyp.gone && q.alive && INFO[q.type] && INFO[q.type].mover && M && M(q) > 0) { joined = true; break; }
          }
          n += add('joinedFlesh', joined ? (lone ? 0 : 1) : -1);
        }
        // The Taken Mantle: the rank of the higher horror its attack destroyed, for the rest of the fight (combatMark.mantle).
        // The Mirrored Flesh: its first attack on a horror that moves at its rank turned (8 less its rank), one rank lower
        // after it (combatMark.mirror, set once that clash is fought). Each binary, however many copies.
        if (counts.takenMantle && mark && mark.mantle > (INFO[type]?.rank || 0)) n += add('takenMantle', mark.mantle - INFO[type].rank);
        if (counts.mirroredFlesh && INFO[type] && INFO[type].mover) {
          if (mark && mark.mirror) n += add('mirroredFlesh', -1);
          else if (offense && def && INFO[hyp.defType || def.type] && INFO[hyp.defType || def.type].mover) n += add('mirroredFlesh', 8 - 2 * INFO[type].rank);
        }
        // The Order's flagged tide-marks (js/expansions.js): Consecrated after a rite read; Saltbound beside your flood (in
        // defence); Joined in Prayer, beside another marked soldier (in defence), and a rank lower with no friend beside.
        if (counts.consecrated && s.memo?.[p.owner]?.ritesRead) n += add('consecrated', counts.consecrated);
        if (!lone && (counts.saltbound || counts.joinedInPrayer)) {
          const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c];
          if (!offense && counts.saltbound && (s.pools || []).some(w => w.owner === p.owner && Math.abs(w.r - r) + Math.abs(w.c - c) <= 1)) n += add('saltbound', counts.saltbound);
          if (counts.joinedInPrayer) {
            let friends = 0, marked = false;
            for (const [dr, dc] of DIRS) {
              const q = pieceAt(s, r + dr, c + dc);
              if (!q || q.owner !== p.owner || q.id === p.id || q.id === hyp.gone || !q.alive) continue;
              friends++;
              if (q.quirks && q.quirks.some(x => TIDE_MARK_IDS.indexOf(x) >= 0)) marked = true;
            }
            if (!offense && marked) n += add('joinedInPrayer', counts.joinedInPrayer);
            if (!friends) n += add('joinedInPrayer', -1);
          }
        }
        // The Works' flagged fittings (js/expansions.js): Reinforced Piston attacks higher at full steam; Counterweight
        // defends higher while the engine holds steam (it has stood still to build it).
        if (offense && counts.reinforcedPiston && (p.steam || 0) >= steamCap(s, p)) n += add('reinforcedPiston', counts.reinforcedPiston);
        if (!offense && counts.counterweight && (p.steam || 0) > 0) n += add('counterweight', counts.counterweight);
        // The Kennel's flagged abilities (js/expansions.js): Pack Guard beside another dog and Runt against a higher rank
        // while a friend stands beside it (in defence); Scent of Blood against an identified horror.
        if (!lone && !offense && (counts.packGuard || counts.runt)) {
          const [r, c] = hyp.defAt || [p.r, p.c];
          const pk = mods.pack || [];
          let dog = false, friend = false;
          for (const [dr, dc] of DIRS) {
            const q = pieceAt(s, r + dr, c + dc);
            if (!q || q.owner !== p.owner || q.id === p.id || q.id === hyp.gone || !q.alive) continue;
            friend = true;
            if (pk.indexOf(q.type) >= 0) dog = true;
          }
          if (counts.packGuard && dog) n += add('packGuard', counts.packGuard);
          const foe = att && (INFO[hyp.attType || att.type]?.rank || 0);
          if (counts.runt && friend && foe > (INFO[type]?.rank || 0)) n += add('runt', counts.runt);
        }
        if (offense && counts.scentOfBlood && def && GRANT_HOOKS.identified && GRANT_HOOKS.identified(s, p.owner, def)) n += add('scentOfBlood', counts.scentOfBlood);
        // The Asylum's Observation (js/expansions.js): against a horror its side has learned anything of (seen in the
        // fight, or a pencil mark of any kind).
        if (offense && counts.observation && def && ((def.revealed && def.seen !== 'start') || (s.facts?.[p.owner]?.[def.id] || []).length)) n += add('observation', counts.observation);
        // The Burglars' Inside Man (js/expansions.js): against a horror its side has identified.
        if (offense && counts.insideMan && def && GRANT_HOOKS.identified && GRANT_HOOKS.identified(s, p.owner, def)) n += add('insideMan', counts.insideMan);
        // The Dig's abilities (js/expansions.js): Subterranean Hunter out of a tunnel or burrow; Shoring beside ground the
        // side has altered (shelving knocked down, a burrow mouth).
        if (offense && counts.subterraneanHunter && hyp.attTunnel) n += add('subterraneanHunter', counts.subterraneanHunter);
        if (!offense && counts.shoring) {
          const [r, c] = hyp.defAt || [p.r, p.c];
          const cleared = s.memo?.[p.owner]?.demolish?.cleared || [];
          const near = ([a, b]) => Math.abs(a - r) + Math.abs(b - c) === 1;
          if (cleared.some(near) || (s.burrow || []).some(near)) n += add('shoring', counts.shoring);
        }
      }
      // The Watch's Counterweight (a flagged refit): a mover beside a trap that holds it defends higher (the most of any).
      if (!lone && !offense && INFO[type] && INFO[type].mover && mods.xf_trapCounterweight) {
        const [r, c] = hyp.defAt || [p.r, p.c];
        let w = 0;
        for (const [dr, dc] of DIRS) {
          const q = pieceAt(s, r + dr, c + dc);
          if (q && q.owner === p.owner && q.alive && q.type === 'mine' && q.id !== hyp.gone && hasQuirk(q, 'trapCounterweight')) w = Math.max(w, quirkN(s, q, 'trapCounterweight'));
        }
        n += add('trapCounterweight', w);
      }
      // The Grand Army's veteran abilities (js/expansions.js): Entrenched and Regimental Colours, in defence.
      if (!lone && !offense && (counts.entrenched || mods.hasColours)) {
        const [r, c] = hyp.defAt || [p.r, p.c];
        let friends = 0, colours = 0;
        for (const [dr, dc] of DIRS) {
          const q = pieceAt(s, r + dr, c + dc);
          if (!q || q.owner !== p.owner || q.id === p.id || q.id === hyp.gone || !q.alive) continue;
          friends++;
          if (mods.hasColours && q.quirks && q.quirks.length) colours += quirkN(s, q, 'regimentalColours');
        }
        if (counts.entrenched && friends >= 2) n += add('entrenched', counts.entrenched);
        if (colours && (INFO[type]?.rank || 0) <= 3) n += add('regimentalColours', colours);
      }
      // The Netmender's Pincers (the relic audit's rework): a mover with two or more of the other side's pieces beside
      // its square fights two ranks lower, two more a copy, when that side holds the Pincers. Its foe in this clash
      // counts where it stands (or would stand, hyp); squares are public, so every view agrees. A hidden piece in a view
      // (no type) counts as a mover: decide reads a defender's growth only against a mover, so the odds on each
      // candidate come out as the engine's.
      const om = s.mods && s.mods[opponent(p.owner)];
      if (om && om.pincer && (INFO[type] ? INFO[type].mover : true)) {
        const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c];
        const foe = offense ? def : att, fat = foe ? ((offense ? hyp.defAt : hyp.attAt) || [foe.r, foe.c]) : null;
        let k = foe && foe.owner !== p.owner && foe.id !== hyp.gone && Math.abs(fat[0] - r) + Math.abs(fat[1] - c) === 1 ? 1 : 0;
        for (const [dr, dc] of DIRS) {
          const q = pieceAt(s, r + dr, c + dc);
          if (q && q.alive && q.owner !== p.owner && q.id !== hyp.gone && (!foe || q.id !== foe.id)) k++;
        }
        if (k >= 2) n += add('pincer', -2 * copies(om, 'pincer'));
      }
      // The Iron Shutters (phase 5c): a mover that attacks the holder's piece fights a rank lower, a rank more a copy.
      if (offense && om && om.ironShutters && (INFO[type] ? INFO[type].mover : true)) n += add('ironShutters', -copies(om, 'ironShutters'));
      return n;
    };
    return {
      attGrowth: growth(att, a.counts, true, attM, hyp.attType || att.type),
      defGrowth: def ? growth(def, d.counts, false, defM, hyp.defType || def.type) : 0,
      attMods: attM, defMods: defM,
      attQuirks: a.quirks, defQuirks: d.quirks, attSteady: a.steady, defSteady: d.steady,
      attUses: uses(att.owner), defUses: def ? uses(def.owner) : {},
      // Each ability's effective count on either piece (Engine.quirkN), and each piece's own and positional tie claim,
      // counted once here rather than in decide, which the AI's search calls millions of times (docs/STACKING.md 3.6).
      // A test that builds opts by hand leaves them out, and decide counts the quirks lists.
      attN: a.counts, defN: d.counts, attTie: a.tie || NO_TIE, defTie: d.tie || NO_TIE,
      // The barbs left on a defending trap (set as the fight starts; on a view, only once its abilities are public).
      defBarbs: def && def.barbs != null ? (branded(defM, hyp.defType || def.type) ? 0 : def.barbs) : undefined,
      // Underdogs (the Kennel): another piece of the attacker's already stands beside the defender's square. Public
      // positions only, so every view agrees; decide() applies it to the attacker's 1s and 2s.
      attFlank: !!(def && attM.underdogs && !(a.counts && a.counts.phaseFlesh) && flanked(s, att, def, hyp)),
      // Combat rules (support): another mover of the attacker's already stands beside the defender. Public facts only
      // (knownMover): shown as a mover, or hidden and moved where traps cannot walk; the same on the state and any view.
      attSupport: !!(def && attM.support && !(a.counts && a.counts.phaseFlesh) && supported(s, att, def, hyp)),
      attBehind: !!(def && attM.backstab && behind(s, att, def, hyp)),
      // The strongroom (the Watch): two of the defender's traps truly shown beside its square. Public facts only, so
      // every view agrees; decide() applies it when the defender is the Volume.
      defStrongroom: !!(def && defM.strongroom && strongroomed(s, def, hyp)),
      attSteam: att.steam || 0,
      composure: !!(def && defM.composure),
      namedRank: def && !def.revealed && s.memo && s.memo[att.owner]?.trueName,
      // The Circle of Ash (a rite): each piece warded against a 1's strike and a martyr's revenge, till its side's turn after next.
      attAsh: ashed(s, att), defAsh: def ? ashed(s, def) : false,
      // The fighting ranks (docs/ORDEALS.md D-rank): { type: rank } for each piece, or null where none is bent.
      attRanks: a.ranks || null, defRanks: (d && d.ranks) || null,
      // Marks a rule sets on each piece for the fight (The First Stitch's unstruck officers), or null.
      attFlags: a.flags || null, defFlags: (d && d.flags) || null,
    };
  }

  // The Circle of Ash (a rite, docs/OCCULT_OVERHAUL.md section 6): the pieces it warded, while its side's turns last.
  function ashed(s, p) {
    const a = p && s.memo && s.memo[p.owner] && s.memo[p.owner].ash;
    return !!(a && a.ids && a.ids.indexOf(p.id) >= 0 && ((s.moves && s.moves[p.owner]) || 0) <= a.until);
  }
  // Behind (the Burglars' backstab): the attacker stands in the defender's column, on the side of the defender's own
  // back row: it came round, or through.
  function behind(s, att, def, hyp) {
    const a = hyp.attAt || [att.r, att.c], d = hyp.defAt || [def.r, def.c];
    if (a[1] !== d[1]) return false;
    const toward = backRow(s, def.owner) < d[0] ? -1 : 1;
    return Math.sign(a[0] - d[0]) === toward;
  }
  function flanked(s, att, def, hyp) {
    const at = hyp.defAt || [def.r, def.c];
    for (const [dr, dc] of DIRS) {
      const r = at[0] + dr, c = at[1] + dc;
      if (!inBounds(s, r, c)) continue;
      const q = pieceAt(s, r, c);
      if (q && q.alive && q.owner === att.owner && q.id !== att.id && q.id !== hyp.gone) return true;
    }
    return false;
  }
  /* Combat rules (support): a piece of the attacker's side, other than the attacker, orthogonally beside the defender's
   * square, that both sides know as a mover (knownMover). */
  /* The squares that support an attack, around the defender: beside it, and for a side whose doctrine says so (the
   * Grand Army's Formation, mods.diagSupport) on its diagonals too. Public positions only, so every view agrees. */
  const DIAGS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const SUPPORT_ALL = DIRS.concat(DIAGS);
  const supportDirs = m => (m && m.diagSupport ? SUPPORT_ALL : DIRS);
  /* The strongroom (the Watch's doctrine): STRONGROOM_TRAPS of the defender's own traps beside its square, each truly
   * shown (as knownMover reads a shown piece: not a face, not shown from the start, not sold), read the same on the
   * state and on every view. */
  const STRONGROOM_TRAPS = 2;
  function strongroomed(s, def, hyp) {
    hyp = hyp || {};
    const at = hyp.defAt || [def.r, def.c];
    let n = 0;
    for (const [dr, dc] of DIRS) {
      const r = at[0] + dr, c = at[1] + dc;
      if (!inBounds(s, r, c)) continue;
      const q = pieceAt(s, r, c);
      if (!q || !q.alive || q.owner !== def.owner || q.id === def.id || q.id === hyp.gone) continue;
      if (q.revealed && !q.mask && !q.sold && q.seen !== 'start' && q.type === 'mine') n++;
    }
    // The Lamplighters (the Watch's variant, docs/ACCESSIONS.md 4): one shown trap is enough.
    return n >= (s.mods[def.owner] && s.mods[def.owner].strongroomOne ? 1 : STRONGROOM_TRAPS);
  }
  function supported(s, att, def, hyp) {
    const at = hyp.defAt || [def.r, def.c];
    for (const [dr, dc] of supportDirs(s.mods && s.mods[att.owner])) {
      const r = at[0] + dr, c = at[1] + dc;
      if (!inBounds(s, r, c)) continue;
      const q = pieceAt(s, r, c);
      if (!q || !q.alive || q.owner !== att.owner || q.id === att.id || q.id === hyp.gone) continue;
      if (knownMover(s, q)) return true;
    }
    return false;
  }
  /* A piece both sides know as a mover, by public facts alone, so a clash never turns on a hidden kind and reads the
   * same on the state and on every view (the Combat rules' support): shown as a mover (truly face up: not a face, not
   * shown from the start, not known only to the side that sold it), or hidden and moved where its side's traps cannot
   * walk (the Gull Row Wards, the Pedlar’s Barrow) and its movement is in view (not the unreadable Asylum). A trap that
   * walks by an ability of its own (Creeping) counts once it has moved, as Deduce reads it; a Drop Grate is shown as
   * it moves. */
  function knownMover(s, q) {
    if (q.revealed && !q.mask && !q.sold && q.seen !== 'start') return !!(q.type && INFO[q.type] && INFO[q.type].mover);
    const m = s.mods && s.mods[q.owner];
    return !!q.moved && !trapsWalk(m) && !(m && m.unreadable);
  }
  function moverCount(s, side) {
    let n = 0;
    for (const p of s.pieces) if (p.owner === side && p.alive && INFO[p.type].mover) n++;
    return n;
  }

  function finish(s, winner, reason) {
    s.winner = winner; s.reason = reason; s.phase = 'over';
    if (s.extra) s.extra = { player: null, enemy: null };
    fire(s, 'fightEnd', { winner, reason });
  }

  /* A piece falls: who killed it is kept (the view names the killer only while it stands known), it leaves every
   * zone, and 'killed' fires. ctx: { killer, cause, attacked (the killer was the one attacking), capture }; a fight
   * adds { result, from, to }: the clash's result and the attacker's squares (a losing attacker still stands on
   * `from`). */
  /* A kill to killer's count. One of a turned piece (Turncoats, docs/ORDEALS.md 3.20) is counted apart as well
   * (turnKills): it earns no kill in the descent. Both counts go with the identity when a trade moves it. */
  function credit(s, killer, victim) {
    killer.kills = (killer.kills || 0) + 1;
    if (s.turned && s.turned.ids && s.turned.ids[victim.id] && killer.owner !== victim.owner) killer.turnKills = (killer.turnKills || 0) + 1;
  }
  // Initial attachment requires aligned traps and open ground. Once attached the
  // live endpoints remain linked as they move, even diagonally or across terrain.
  function validWireAnchors(s, a, b) {
    return !!(a && b && a !== b && a.alive && b.alive && !a.piled && !b.piled &&
      inBounds(s, a.r, a.c) && inBounds(s, b.r, b.c) &&
      a.type === 'mine' && b.type === 'mine' && a.owner === b.owner);
  }
  // Cells whose interiors the centre-to-centre segment crosses. Exact corner
  // crossings advance both axes. Integer comparisons give a reversible trace.
  function wireTrace(a, b) {
    const dr = Math.sign(b.r - a.r), dc = Math.sign(b.c - a.c);
    const nr = Math.abs(b.r - a.r), nc = Math.abs(b.c - a.c);
    let r = a.r, c = a.c, ir = 0, ic = 0;
    const cells = [];
    while (ir < nr || ic < nc) {
      const row = (2 * ir + 1) * nc, col = (2 * ic + 1) * nr;
      const stepR = ir < nr && (ic === nc || row <= col);
      const stepC = ic < nc && (ir === nr || col <= row);
      if (stepR) { r += dr; ir++; }
      if (stepC) { c += dc; ic++; }
      if (r !== b.r || c !== b.c) cells.push([r, c]);
    }
    return cells;
  }
  function wireBetween(s, a, b) {
    if (!validWireAnchors(s, a, b) || (a.r !== b.r && a.c !== b.c)) return [];
    const cells = wireTrace(a, b);
    if (cells.some(([r, c]) => isLake(s, r, c))) return [];
    return cells.filter(([r, c]) => !pieceAt(s, r, c));
  }
  function wireAnchors(s, side) {
    const w = s.memo?.[side]?.wire;
    if (!w || !s.mods[side]?.layLine) return null;
    const a = byId(s, w.a), b = byId(s, w.b);
    return validWireAnchors(s, a, b) && a.owner === side ? [a, b] : null;
  }
  /* Every link of a side's wire: the wire itself (memo.wire) and the segments the Spare Spool lets Draw the Wire add
   * (memo.wireSegs, js/expansions.js, a flagged relic), each a pair of the side's traps that stands while both do. */
  function wireLinks(s, side) {
    const mem = s.memo?.[side];
    if (!mem || !s.mods[side]?.layLine) return [];
    const out = [];
    for (const w of [mem.wire].concat(mem.wireSegs || [])) {
      if (!w) continue;
      const a = byId(s, w.a), b = byId(s, w.b);
      if (validWireAnchors(s, a, b) && a.owner === side) out.push([a, b]);
    }
    return out;
  }
  function wireCells(s, side) {
    const links = wireLinks(s, side);
    if (!links.length) return [];
    // Obstacles and pieces cover their squares, but never sever the connection. A square two segments cross is one.
    if (links.length === 1) return wireTrace(...links[0]).filter(([r, c]) => !isLake(s, r, c) && !pieceAt(s, r, c));
    const seen = new Set(), out = [];
    for (const [a, b] of links) for (const [r, c] of wireTrace(a, b)) {
      if (isLake(s, r, c) || pieceAt(s, r, c) || seen.has(r * 64 + c)) continue;
      seen.add(r * 64 + c);
      out.push([r, c]);
    }
    return out;
  }
  function wireHit(p, move, cells, landingOnly = false) {
    if (!cells.length) return null;
    const dr = move.r - p.r, dc = move.c - p.c;
    // Burrows and tunnels bypass intermediate ground. Special shifts also check only where they land.
    if (landingOnly || move.burrow || move.tunnel || (dr && dc))
      return cells.find(([r, c]) => r === move.r && c === move.c) || null;
    for (let n = 1; n <= Math.abs(dr || dc); n++) {
      const r = p.r + n * Math.sign(dr), c = p.c + n * Math.sign(dc);
      if (cells.some(([wr, wc]) => wr === r && wc === c)) return [r, c];
    }
    return null;
  }
  function springWire(s, p, from, to, ev, depth = 0) {
    ev.fired.push({ rule: 'drawWire', side: opponent(p.owner), ids: [p.id], data: { kind: 'wireKill', at: to }, seen: 'all' });
    const wasRevealed = p.revealed;
    if (!p.revealed) reveal(s, p, 'act');
    const kill = fall(s, p, null, { cause: 'wire', attacked: false, wasRevealed });
    fire(s, 'killed', Object.assign({ side: p.owner, result: 'wire', from, to }, kill), depth);
  }
  function clearWatchWireIfAnchor(s, p) {
    if (p.type !== 'mine' || !p.owner) return;
    for (const side of ['player', 'enemy']) {
      if (!s.mods[side] || !s.mods[side].layLine) continue;
      const mem = s.memo[side] || (s.memo[side] = {});
      const w = mem.wire;
      if (w && (p.id === w.a || p.id === w.b)) delete mem.wire;
      // A segment breaks on its own when one of its traps falls; the others stand.
      if (Array.isArray(mem.wireSegs) && mem.wireSegs.some(x => p.id === x.a || p.id === x.b)) mem.wireSegs = mem.wireSegs.filter(x => p.id !== x.a && p.id !== x.b);
    }
  }

  function fall(s, p, killer, ctx) {
    p.alive = false;
    p.killedBy = killer ? killer.type : null; p.killerId = killer ? killer.id : null;
    if (p.owner && s.memo && s.memo[p.owner] && s.memo[p.owner].train) breakTrain(s, p.owner, p.id);
    // What brought it down (the sanity pass reads it: the Hymn's vessel is no fall to mourn). In no view.
    p.fallCause = (ctx && ctx.cause) || 'fight';
    const scope = scopeOf(s);
    if (scope && p.owner === 'player' && p.unit && p.unit !== 'tome') {
      // A rising may change the position or face before the run accounts for the fall.
      (scope.ev.casualties ||= []).push({ id: p.id, type: p.type, quirks: (p.quirks || []).slice(),
        admitted: p.admitted, fallCause: p.fallCause, r: p.r, c: p.c });
    }
    // Every fall is counted, by side and kind (a fall is public: the piece is face up as it falls). A piece that
    // stands up again (a mend, a raise) does not take its fall back.
    if (!s.falls) s.falls = { player: {}, enemy: {} };
    s.falls[p.owner][p.type] = (s.falls[p.owner][p.type] || 0) + 1;
    zoneDrop(s, p);
    clearWatchWireIfAnchor(s, p);
    return Object.assign({ piece: p, killer: killer || null, cause: 'fight' }, ctx);
  }

  // Bodyguard: a revealed neighbour steps in for a hidden piece under attack (docs/ROGUELIKE.md 4.5).
  function bodyguardSwap(s, attacker, target, ev) {
    if (!target || target.revealed || target.owner === attacker.owner) return null;
    const side = target.owner;
    const g = (s.memo[side] && s.memo[side].bodyguard) || {};
    for (const [dr, dc] of DIRS) {
      const n = pieceAt(s, target.r + dr, target.c + dc);
      if (!n || n.owner !== side || !n.alive || !n.revealed || !abilityHeld(s, n, 'bodyguard')) continue;
      const left = g[n.id] || 0;
      if (left <= 0) continue;
      const tr = target.r, tc = target.c, gr = n.r, gc = n.c;
      n.r = tr; n.c = tc;
      target.r = gr; target.c = gc;
      g[n.id] = left - 1;
      if (!s.memo[side]) s.memo[side] = {};
      s.memo[side].bodyguard = g;
      const entry = { rule: 'bodyguard', side, ids: [n.id, target.id], data: { kind: 'bodyguard', guarded: target.id }, seen: 'all' };
      ev.fired.push(entry);
      return { guard: n, defender: n };
    }
    return null;
  }

  /* Combat rules (the queue, docs/COMBAT.md 5): arm the next extra move of these rules waiting for this side, once no
   * established one is armed or primed, and report it (one with no legal move as offered and passed up). Returns the
   * extra armed, or null. */
  function expArmQueued(s, side, ev) {
    const q = s.memo && s.memo[side] && s.memo[side].xQueue;
    if (!q || !COMBAT_HOOKS.popQueue || s.seizeHold || s.phase !== 'battle' || s.turn !== side) return null;
    const said = x => { if (ev) ev.fired.push({ rule: x.src, side, ids: x.by ? [x.by] : [], data: { kind: 'followUp' }, seen: 'all' }); };
    // A follow-up with no legal move is said as offered and passed up, the words of Decline: whether any piece its lock
    // allows can move may turn on hidden kinds, and silence would tell the other side that none can.
    const x = COMBAT_HOOKS.popQueue(s, side, gone => { said(gone); if (ev) ev.fired.push({ rule: 'decline', side, ids: [], data: { kind: 'decline' }, seen: 'all' }); });
    if (x) said(x);
    return x;
  }
  /* Apply a move. Mutates state; returns an event describing what happened. */
  function applyMove(s, move, playerEyeSights = Infinity) {
    if (s.phase !== 'battle') throw new Error('Not in a fight');
    ensureRuleState(s);
    // A pinned side may pass. Two passes in a row end the fight, scored by surviving strength.
    if (move && move.pass) {
      if (!legalMoves(s, s.turn).some(m => m.pass)) throw new Error('Illegal move');
      const ev = { side: s.turn, pass: true, fired: [], reveals: [], notes: [], turnCount: s.turnCount };
      return withEvent(s, ev, () => {
        notePins(s, ev, s.turn);
        // Combat rules (coord): a pass after the side has acted this turn (a baseline action or any move) ends the turn
        // as End turn does; it is no turn without a move, so it does not count toward two passes in a row.
        const me = s.turn;
        if (combatOn(s, me, 'coord') && (((COMBAT_HOOKS.coordActs && COMBAT_HOOKS.coordActs(s, me)) || []).length > 0 || ((s.movedThisTurn && s.movedThisTurn[me]) || []).length > 0)) {
          s.extra[me] = null;
          if (s.memo && s.memo[me]) delete s.memo[me].xQueue;
          ev.endTurn = true;
          checkEnd(s, ev);
          return ev;
        }
        s.passStreak = (s.passStreak || 0) + 1;
        // The second pass in a row ends the fight (the 'turns' win, asked first as the turn ends: checkEnd).
        checkEnd(s, ev);
        return ev;
      });
    }
    const p = byId(s, move.pieceId);
    if (!p || !p.alive || p.owner !== s.turn) throw new Error('Not your piece to move');
    const candidates = movesFor(s, p).filter(m => m.r === move.r && m.c === move.c);
    const legal = candidates.find(m => ['layTrap', 'vault', 'burrow', 'tunnel', 'diagonal', 'pile']
      .every(k => !move[k] || move[k] === m[k]) && !!m.layTrap === !!move.layTrap);
    if (!legal) throw new Error('Illegal move');
    s.passStreak = 0;

    const from = [p.r, p.c];
    const hit = wireHit(p, legal, wireCells(s, opponent(p.owner)));
    const to = hit || [move.r, move.c];
    const ev = {
      side: p.owner, pieceId: p.id, type: p.type, from, to: to.slice(), far: false,
      wasRevealed: p.revealed, wasMask: p.mask, firstMove: !p.moved, attack: null,
      reveals: [], notes: [], fired: [], turnCount: s.turnCount, shuffled: false,
    };
    return withEvent(s, ev, () => {
      const me = p.owner;
      notePins(s, ev, me);
      // The ordeals' gates (docs/ORDEALS.md 4.3), read before anything moves: whether they gave way for this move, a
      // face the gates would have held (it breaks), and what the move or the give-way shows the other side.
      if (gated(s, me)) gateFacts(s, p, legal, ev);
      // An armed extra move is spent by this move; a primed one (Forward!) waits for the move to end.
      let spent = null;
      if (s.extra[me] && s.extra[me].armed) { spent = s.extra[me]; ev.extraMove = s.extra[me].src || true; s.extra[me] = null; }
      s.movedThisTurn[me].push(p.id);
      noteLink(s, me, ev);
      // A pack dog's two squares are its doctrine, open to the other side: they don't mark it as a runner.
      // Where a side's pack walks two squares, any two-square step of that side reads the same way, runners'
      // included, or a runner going exactly two would give itself away against the dogs.
      const pk = s.mods[me].pack, span = Math.abs(to[0] - from[0]) + Math.abs(to[1] - from[1]);
      const packStep = !legal.tunnel && !legal.burrow && !legal.diagonal && !legal.through && ((legal.step2 && pk && pk.indexOf(p.type) >= 0) || (span === 2 && pk && pk.some(t => !INFO[t].far)));
      // The Watch's vault adds one square to the attack. Only the approach to the trap shows a mover's reach.
      const vault = legal.vault && !hit;
      const dist = legal.tunnel || legal.burrow || legal.diagonal || legal.through || packStep ? 1 : span - (vault ? 1 : 0);
      ev.far = dist > 1; ev.tunnel = !!legal.tunnel; ev.burrow = !!legal.burrow; ev.packStep = !!packStep;
      p.moved = true;
      const steamed = (p.steam || 0) >= steamCap(s, p) && s.mods[me].steam && isEngine(s.mods[me], p.type, p.quirks);
      // Steam remains available while computing the clash, and is spent before combat hooks run.
      if (dist > 1) p.movedFar = true;
      p.steps = (p.steps || 0) + 1;
      // Stone Bones tires after a blow: an attack (one a wire did not stop short) rests it through the next turn.
      if (hasQuirk(p, 'stoneBones') && legal.attack && !hit) p.boneTurn = (s.moves && s.moves[me]) || 0;
      if (hasQuirk(p, 'rootedFlesh')) p.rootTurn = (s.moves && s.moves[me]) || 0;
      p.far = Math.max(p.far || 0, dist);
      // The Pedlar’s Barrow: a trap steps as often as it likes (no count); Creeping spends one of its steps.
      if (p.type === 'mine' && !trapsWalk(s.mods[me])) p.moveOnce = Math.max(0, (p.moveOnce || 0) - 1);
      // A disguise can't survive doing something its false rank can't do.
      const maskPack = pk && p.mask && pk.indexOf(p.mask) >= 0;
      // A rule that lets the false rank step that far (Soft Shoes for a false 1) keeps it, and so does a pack's
      // two-square step when the false rank may itself step two by the side's public rules (a runner, a 1 in shoes).
      if (p.mask && !s.mods[me].masksHold && (!INFO[p.mask].mover || (dist > 1 && stepReach(s.mods[me], p.mask) < dist) || (packStep && !maskPack && stepReach(s.mods[me], p.mask) < 2) || ev.gateBreaks)) {
        ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'move' });
        p.mask = null;
      }
      if (legal.pile && !hit) {
        const host = byId(s, legal.pile);
        if (!pileOnto(s, p, host)) throw new Error('Illegal pile');
        fire(s, 'moved', { side: me, piece: p, from, to, span, how: 'pile' });
      } else {
      const q = pieceAt(s, to[0], to[1]);
      if (!q) {
        p.lastFrom = from; p.r = to[0]; p.c = to[1];
        const pool = poolAt(s, to[0], to[1]);
        if (hit) {
          ev.wireKill = true;
          springWire(s, p, from, to, ev);
        } else if (pool && pool.owner !== me) {
          s.pools = s.pools.filter(x => x !== pool);
          const wasRevealed = p.revealed;
          if (!p.revealed) reveal(s, p, 'fight');
          const kk = fall(s, p, null, { cause: 'tide', attacked: false, wasRevealed });
          fire(s, 'killed', Object.assign({ side: me, result: 'tide', from, to }, kk));
        } else {
          // Breakthrough: a piece that steps stays face up (Shade's hiding of the kill does not keep).
          if (spent && spent.src === 'breakthrough' && !p.revealed) reveal(s, p, 'rule');
          if (legal.layTrap) {
            const id = enterPiece(s, me, { type: 'mine', quirks: ['bellSnare'] }, { at: from, revealed: true });
            if (id) {
              s.memo[me].trapBag--;
              ev.fired.push({ rule: 'layLine', side: me, ids: [p.id, id], data: { kind: 'trapLaid', at: from }, seen: 'all' });
            }
          }
          if (p.type === 'mine' && !p.revealed && abilityHeld(s, p, 'dropGrate')) reveal(s, p, 'act');
          // The Warped Aisle's crossing is spent once made.
          if (legal.warp && s.memo[me].warp) { const w = Object.assign({}, s.memo[me].warp); delete w[p.id]; s.memo[me].warp = w; }
          fire(s, 'moved', { side: me, piece: p, from, to, span, how: legal.burrow ? 'burrow' : legal.tunnel ? 'tunnel' : packStep ? 'pack' : dist > 1 ? 'run' : 'step' });
        }
      } else {
        const named = s.memo[me].trueName;
        let defender = q;
        const body = bodyguardSwap(s, p, q, ev);
        if (body) defender = body.defender;
        // The Iron Shutters (phase 5c): a hidden piece that attacks the holder's is revealed before the clash.
        if (s.mods[defender.owner] && s.mods[defender.owner].ironShutters && defender.owner !== me && !p.revealed && INFO[p.type].mover && RULES.ironShutters) {
          if (reveal(s, p, 'shutters')) ev.fired.push(entryOf(RULES.ironShutters, defender.owner, { ids: [p.id], data: { kind: 'shutters' }, seen: 'all' }));
        }
        const namedFight = named && !defender.revealed && defender.type !== 'banner';
        const traced = !!(PRESENT && PRESENT.has(s)), trace = traced ? [] : null;
        // A tunnel or burrow attack (the Dig's Subterranean Hunter reads it, js/expansions.js).
        const tunnelled = !!(legal.tunnel || legal.burrow);
        TRACE_NEXT = traced;
        const fx = explain(p.type, defender.type, fightOpts(s, p, defender, traced || tunnelled ? Object.assign(traced ? { trace } : {}, tunnelled ? { attTunnel: true } : {}) : undefined));
        // The clash record (docs/RELIC_CATALOG.md section 3), taken at once: the rules read it below, nothing keeps it.
        const clash = CLASH;
        TRACE_NEXT = false;
        const fought = traced && !namedFight ? foughtRanks(s, p, defender, FOUGHT, trace) : null;
        const steamHeld = p.steam || 0;   // what the engine held as it struck (the Works' Emergency Valve spends it)
        if (p.steam) p.steam = 0;
        if (namedFight) delete s.memo[me].trueName;
        let result = fx.result;
        const attWasRevealed = p.revealed;   // as it struck (Inspector Hale's Reward pays more for a horror revealed before it fell)
        ev.attack = { defenderId: defender.id, defType: defender.type, defWasRevealed: defender.revealed, defMask: defender.mask, result, by: fx.by, bodyguard: body ? body.guard.id : null };
        // A backstab is recorded only when one was struck (the saved fight and its record are as they were without it).
        if (s.mods[me].backstab && INFO[p.type].mover && behind(s, p, defender, {})) ev.attack.backstab = true;
        if (fought) ev.attack.ranks = fought;
        if (p.mask) ev.notes.push({ kind: 'maskBroken', id: p.id, why: 'fight' });
        if (defender.revealed || defender !== q || !body) {
          if (q.mask && (!body || defender === q)) ev.notes.push({ kind: 'maskBroken', id: q.id, why: 'fight' });
          if (defender.mask && defender !== q) ev.notes.push({ kind: 'maskBroken', id: defender.id, why: 'fight' });
        }
        reveal(s, p, 'fight');
        if (defender.revealed || !body) reveal(s, defender, 'fight');
        // An attack that goes wrong: a piece that can withdraw draws back, and both stand revealed. The rules
        // with a rescue (the seer's own, Wary, the shared pool: js/rules.js) are asked in order; the first saves it.
        let rescuedBy = null;   // the rule whose draw-back saved the attacker (the Catalogue's and Planchette's third copy hide it)
        // The Hollow Carapace (a mutation, js/occult.js): the first trap in a fight that would destroy it leaves it standing
        // where it was, the trap standing and both shown. Not a draw-back: no rule that forbids one stops it.
        if (!namedFight && result === 'defender' && defender.type === 'mine' && GRANT_HOOKS.carapaceHolds && GRANT_HOOKS.carapaceHolds(s, p)) {
          GRANT_HOOKS.carapaceSpent(s, p);
          if (RULES.hollowCarapace) ev.fired.push(entryOf(RULES.hollowCarapace, me, { ids: [p.id, defender.id], data: { kind: 'carapace' } }));
          result = 'withdrew'; rescuedBy = 'hollowCarapace';
          ev.attack.result = 'withdrew'; ev.attack.would = fx.result; p.moved = true;
        }
        if (!namedFight && !s.mods[defender.owner].composure && !s.mods[me].orderOfNoRetreat && (result === 'defender' || result === 'both')) {
          for (const id of RULE_ORDER) {
            const ru = RULES[id];
            if (!ru.rescue || !holders(s, ru, me).length || ((abilityHeld(s, p, 'gills') || abilityHeld(s, p, 'saltbound') || abilityHeld(s, p, 'predatoryLimbs') || abilityHeld(s, p, 'manyMouths')) && ru.id !== 'firstStitch')) continue;
            const out = ru.rescue(s, { attacker: p, defender, result, steam: steamHeld }, me);
            if (!out) continue;
            // A rescue may report under the rule that paid for it (a draw-back given by Wary or the sappers'
            // doctrine is spent by the one withdraw rescue, and fires as Wary or sapperWithdraw).
            ev.fired.push(entryOf(out.rule && RULES[out.rule] ? RULES[out.rule] : ru, me, out));
            if (out.data && (out.data.pool || out.data.lantern)) ev.attack.byLantern = true;
            if (out.data && out.data.steel) ev.attack.bySteel = true;
            rescuedBy = out.rule && RULES[out.rule] ? out.rule : ru.id;
            result = 'withdrew';
            break;
          }
          if (result === 'withdrew') { ev.attack.result = 'withdrew'; ev.attack.would = fx.result; p.moved = true; }
        }
        // The faces the two wore as they met (both came off in the fight): The Wreckers’ False Light names a dressed trap's.
        // steamHeld: the steam the attacker held as it struck, spent before the clash (the Model Engine Under Glass gives some back).
        fire(s, 'attackResolved', { side: me, attacker: p, defender, result, would: ev.attack.would || null, by: fx.by, attMask: ev.wasMask || null, defMask: ev.attack.defMask || null, defWasRevealed: ev.attack.defWasRevealed, rescuedBy, backstab: ev.attack.backstab, clash: clash || null, steamHeld });
        const fallen = [];
        // A draw-back, or a piece the First Stitch held up ('held'): both stay where they stood, and nothing is spent.
        if (result === 'withdrew' || result === 'held') { /* both stay where they stood */ }
        else if (result === 'capture' || result === 'attacker') {
          fallen.push(fall(s, defender, p, { attacked: true, capture: result === 'capture' }));
          credit(s, p, defender);
          if (defender.under && defender.under.length) peelUnder(s, defender);
          else { p.lastFrom = from; p.r = to[0]; p.c = to[1]; }
          if (steamed && result === 'attacker') ev.rollOn = true;
        } else if (result === 'defender') {
          fallen.push(fall(s, p, defender, { attacked: false }));
          credit(s, defender, p);
        } else {
          fallen.push(fall(s, p, defender, { attacked: false }), fall(s, defender, p, { attacked: true }));
          if (defender.under && defender.under.length) peelUnder(s, defender);
        }
        for (const k of fallen) fire(s, 'killed', Object.assign({ side: me, result, from, to, hiddenDefender: !ev.attack.defWasRevealed && defender.id,
          wasRevealed: k.piece === defender ? !!ev.attack.defWasRevealed : attWasRevealed }, k));
      }
      }
      if (!ev.attack && p.steam) p.steam = 0;
      if (!legal.pile && !ev.attack && p.alive) dragTrain(s, p, from);
      if (s.lastMoved) s.lastMoved[me] = p.id;

      ev.eyeSeen = eyesLook(s);
      checkMaskContradictions(s, ev.notes);
      // span: the squares the move covered as the other side read it (a tunnel or a pack's step is one); attack: whether
      // it was an attack (Fleet runs again only after a run that did not attack).
      fire(s, 'afterMove', { side: me, mover: p, extra: spent ? Object.assign({}, spent) : null, span: dist, attack: !!ev.attack, clearedTrap: ev.attack?.defType === 'mine' && ev.attack.result === 'attacker', from, attackResult: ev.attack?.result, defeated: ev.attack?.defType, defenderId: ev.attack?.defenderId, bodyguard: ev.attack?.bodyguard || null, backstab: !!ev.attack?.backstab, wasMask: ev.attack ? ev.wasMask || null : null, steamed: !!steamed, tunnel: !!(legal.tunnel || legal.burrow), vault: !!legal.vault, diagonal: !!legal.diagonal, defWasRevealed: ev.attack ? !!ev.attack.defWasRevealed : null, defMask: ev.attack ? ev.attack.defMask || null : null, playerEyeSights });
      s.lastMove = ev;
      s.history.push({ side: ev.side, pieceId: ev.pieceId, from, to, attack: ev.attack });
      // Forward!: the first of two moves keeps the turn, if another piece can make the second (the arm guard).
      const primed = s.extra[me] && s.extra[me].primed ? s.extra[me] : null;
      if (primed) {
        s.extra[me] = null;
        // A primed move that may follow with the same piece after a step that was not an attack (the Hobnailed Boots:
        // primed.freeAfterStep) lifts its lock; otherwise it is 'different'.
        const lock = (primed.freeAfterStep && !ev.attack) || primed.anyone ? null : primed.lock || 'different';
        // The flagged Hobnailed Boots (js/revisions.js): the same soldier marches on, no attack, only after a move that
        // was not an attack.
        if (primed.same) { if (!ev.attack && p.alive && !endChecks(s, ev, me)) armExtra(s, me, { lock: { only: p.id }, noAttack: true, src: primed.src, type: primed.type, optional: true, standDown: true }); }
        // A banked grant drawn before the turn's first move (js/revisions.js drawBanked) is armed after it, as it was kept.
        else if (primed.after) { if (!endChecks(s, ev, me)) armExtra(s, me, Object.assign({}, primed.after)); }
        else
        // The grants flag: the follow-up keeps the primed grant's id and type, so it is counted once (js/grants.js).
        if (!endChecks(s, ev, me) && armExtra(s, me, Object.assign({ lock, src: primed.src, bonus: !!primed.bonus }, primed.gid ? { gid: primed.gid, type: primed.type } : {}))) ev.forward = primed.src === 'forward';
      }
      // Full steam (the Works): an engine that wins an attack at full steam rolls on, and moves again at once. Without the
      // grants flag an extra move already armed takes its place; with it the roll-on waits behind it (js/grants.js).
      const steamBlocked = grantMode(s, me) ? GRANT_HOOKS.blocked(s, me, 'steam', { extra: spent }) : !!(s.extra[me] && s.extra[me].armed);
      if (ev.rollOn && !endChecks(s, ev, me) && !steamBlocked && armExtra(s, me, { lock: { only: p.id }, src: 'steam' }))
        ev.fired.push({ rule: 'steam', side: me, ids: [p.id], data: { kind: 'roll' }, seen: 'all' });
      // The action economy: an Advance (a move, then an attack by the same soldier) arms its attack once the move is made.
      if (spent && spent.then && !ev.attack && p.alive && !endChecks(s, ev, me)) armExtra(s, me, Object.assign({ src: spent.src }, spent.then, { lock: { only: p.id } }));
      // Combat rules (coord): a move that spent no armed extra move is one of the turn's two baseline actions.
      if (!spent && !s.seizeHold && COMBAT_HOOKS.coordRecord && combatOn(s, me, 'coord')) { COMBAT_HOOKS.coordRecord(s, me, [p.id], !!ev.attack); ev.coordAct = true; noteAgain(s, me, ev); }
      // End checks run after every move, free or not.
      if (endChecks(s, ev, me)) return ev;
      resolveArmyLoss(s, ev);
      if (endChecks(s, ev, me)) return ev;
      // The action economy's emergency guard: a turn that has run away ends here, whatever is armed or pending.
      if (grantMode(s, me) && !uncapped(me) && (s.movedThisTurn[me] || []).length >= EMERGENCY_MOVES) {
        s.extra[me] = null;
        if (s.memo && s.memo[me]) delete s.memo[me].xQueue;
        ev.runaway = true;
        checkEnd(s, ev);
        return ev;
      }
      // Combat rules (the queue): an extra move of these rules waits until no established one is armed or primed.
      expArmQueued(s, me, ev);
      if (s.extra[me] && s.extra[me].armed) {
        // The stuck check ignores an extra-move lock: with no move under it, the extra move lapses and the turn
        // passes as usual.
        if (hasRealMove(s, me)) { ev.free = true; return ev; }
        s.extra[me] = null;
        // Combat rules (the queue): the next queued one, if any, in its place.
        if (expArmQueued(s, me, ev) && hasRealMove(s, me)) { ev.free = true; return ev; }
      }
      // Combat rules (coord): after the first baseline action, the turn goes on for the second.
      if (!s.seizeHold && COMBAT_HOOKS.coordContinues && combatOn(s, me, 'coord') && COMBAT_HOOKS.coordContinues(s, me)) { ev.free = true; ev.coordNext = true; return ev; }
      checkEnd(s, ev);
      return ev;
    });
  }

  /* What a move under the gates shows (docs/ORDEALS.md D-lapse, 3.11): read on the state before the move. When the
   * gates gave way, the log says so to both sides and every hidden piece of the mover's side is told what it could
   * not be (giveWayOut); otherwise a hidden piece that moves is told what the gates would have held (each gate rule's
   * learns: the Frost's frozen ranks), as movement evidence. A face the gates would have held breaks (ev.gateBreaks;
   * the Burglars' masksHold keeps it, and the evidence is then relaxed before the face). Against a side whose
   * movement is unreadable (the Asylum) nothing is learned. */
  function gateFacts(s, p, move, ev) {
    const me = p.owner, obs = opponent(me), blind = !!(s.mods[me] && s.mods[me].unreadable);
    const held = GATE_RULES.filter(ru => heldBy(s.mods[me], ru));
    if (gatesLapse(s, me)) {
      ev.lapsed = held.map(ru => ru.id);
      for (const ru of held) ev.fired.push({ rule: ru.id, side: me, ids: [], data: { kind: 'lapse' }, seen: 'all' });
      // A gate with a give-way of its own says what it shows (ru.lapse(s, side) -> { reveal: ids, out(s, q) -> kinds }:
      // the Rider shows its ridden piece, the Undertow tells what stood beside a horror); the rest tell what each hidden
      // piece could not be (giveWayOut).
      let plain = null;
      for (const ru of held) {
        if (!ru.lapse) { plain = plain || ru; continue; }
        const l = ru.lapse(s, me) || {};
        for (const id of l.reveal || []) { const q = byId(s, id); if (q && q.alive && !q.revealed) { reveal(s, q, 'rule'); checkMaskContradictions(s, ev.notes); } }
        if (l.out && !blind) for (const q of s.pieces) {
          if (q.owner !== me || !q.alive || q.revealed) continue;
          const out = l.out(s, q);
          if (out && out.length) learnRuled(s, obs, q.id, out, { rule: ru.id, data: { lapse: true } });
        }
      }
      if (blind || !plain) return;
      for (const q of s.pieces) {
        if (q.owner !== me || !q.alive || q.revealed) continue;
        const out = giveWayOut(s, q);
        if (out.length) learnRuled(s, obs, q.id, out, { rule: plain.id, data: { lapse: true } });
      }
      return;
    }
    if (p.mask && !gateOk(s, p, move, p.mask)) ev.gateBreaks = true;
    if (blind || p.revealed) return;
    for (const ru of held) {
      const l = ru.learns && ru.learns(s, p, move);
      if (l && l.out && l.out.length) learnRuled(s, obs, p.id, l.out, { rule: ru.id, data: l.data || null });
    }
  }

  /* ---------- How a fight is won (Combat rules: the victory conditions, docs/COMBAT.md) ----------
   * Engine.defineVictory({ id, order, mod?, at, check(s, ev, side, when) -> { winner, reason, ids?, data? } | null,
   *   announce?(s, ev, side) -> entry | entry[] | null }).
   * at 'move': asked by endChecks after every move, free ones included, and after every action; side is the side that
   *   acted (a rule's kill between events names the killer's side), ev the move's or action's event (null for a rule's
   *   kill or flood between events).
   * at 'turnEnd': asked by checkEnd, where a turn ends; side is the side whose turn it is that ends. when 'ending': as
   *   the turn ends, before anything of its end has run (a pass ends one); when 'begun': once the turn has passed to
   *   the other side (s.turn is the other side's).
   * In order (then as defined); the first that answers ends the fight: finish(s, winner, reason), with a fired entry
   * { rule: id, data } first when the answer has data. A win held through a mod is asked only while either side holds
   * it; announce (the threats a held win tells both sides of) is asked after every endChecks that leaves the fight on.
   * The classic wins live here with their results, reasons and order as they always were: the Volume taken
   * ('banner'), no movers ('movers', a draw when neither side has one), the two passes in a row ('turns', scored by
   * the strength still standing) and no legal move for the side to move ('stuck'). A free action that leaves its own
   * side with no move at all ends the fight in useAction, as it always has. One was added (7 Dec 2026), for a fight that
   * could not end at all: 'apart', a board cut in two, scored as two passes are. */
  const VICTORIES = [];
  function defineVictory(v) {
    if (!v || !v.id || VICTORIES.some(x => x.id === v.id) || (v.at !== 'move' && v.at !== 'turnEnd') || typeof v.check !== 'function') throw new Error('Bad or repeated victory: ' + (v && v.id));
    const rec = Object.assign({ order: 100 }, v, { n: VICTORIES.length });
    VICTORIES.push(rec);
    VICTORIES.sort((a, b) => a.order - b.order || a.n - b.n);
    return rec;
  }
  const victoryHeld = (s, v) => !v.mod || !!(s.mods && ((s.mods.player && s.mods.player[v.mod]) || (s.mods.enemy && s.mods.enemy[v.mod])));
  // The event the engine is reporting into now (a move, an action, the fight's start), or null: for a rule's word.
  const currentEvent = s => { const sc = scopeOf(s); return sc ? sc.ev : null; };
  function victoryAt(s, ev, side, at, when) {
    for (const v of VICTORIES) {
      if (v.at !== at || !victoryHeld(s, v)) continue;
      const r = v.check(s, ev, side, when);
      if (!r) continue;
      if (r.data) {
        const E = (ev && ev.fired) ? ev : currentEvent(s);
        if (E && E.fired) E.fired.push({ rule: v.id, side: r.winner === 'draw' ? side : r.winner, ids: (r.ids || []).slice(), data: Object.assign({}, r.data), seen: 'all' });
      }
      finish(s, r.winner, r.reason);
      return true;
    }
    return false;
  }
  function victoryWords(s, ev, side) {
    for (const v of VICTORIES) {
      if (!v.announce || !victoryHeld(s, v)) continue;
      const out = v.announce(s, ev, side);
      const outs = out == null || out === false ? [] : Array.isArray(out) ? out : [out];
      const E = outs.length ? ((ev && ev.fired) ? ev : currentEvent(s)) : null;
      if (E && E.fired) for (const e of outs) E.fired.push({ rule: v.id, side: e.side || side, ids: (e.ids || []).slice(), data: Object.assign({}, e.data), seen: 'all' });
    }
  }
  defineVictory({ id: 'banner', order: 10, at: 'move', check: (s, ev, me) => (ev && ev.attack && ev.attack.result === 'capture' ? { winner: me, reason: 'banner' } : null) });
  defineVictory({ id: 'movers', order: 20, at: 'move', check(s, ev, me) {
    const them = opponent(me), mine = moverCount(s, me), theirs = moverCount(s, them);
    if (mine === 0 && theirs === 0) return { winner: 'draw', reason: 'movers' };
    if (theirs === 0) return { winner: me, reason: 'movers' };
    if (mine === 0) return { winner: them, reason: 'movers' };
    return null;
  } });
  // A pinned side's pass ends its turn: the second pass in a row ends the fight (applyMove's pass; End turn's pass under
  // coordinated turns is no pass of the count).
  defineVictory({ id: 'turns', order: 10, at: 'turnEnd', check: (s, ev, me, when) => (when === 'ending' && ev && ev.pass && !ev.endTurn && (s.passStreak || 0) >= 2 ? { winner: stalemateWinner(s, ev), reason: 'turns' } : null) });
  defineVictory({ id: 'stuck', order: 40, at: 'turnEnd', check: (s, ev, me, when) => (when === 'begun' && !hasRealMove(s, opponent(me)) ? { winner: me, reason: 'stuck' } : null) });
  /* Apart: a board cut in two (the Drowning Vault's floods on the boards whose water then splits it, review 7 Dec 2026:
   * a master fight went on past its 850th round). Once no mover of either side can reach a square a piece of the other
   * side stands on, or one a mover of the other side can reach (apartNow), for APART_ROUNDS rounds running, the fight
   * ends as two passes in a row do: scored by the strength still standing (stalemateWinner). The rounds are counted on
   * s.apartAt (the round it began; gone once the sides can meet again), so a rule that moves a piece across or opens the
   * ground in the meantime (the Shaft, a pick, the Shifting Shelves, a trade) starts the count over. Read where a turn
   * has passed. Nothing is said before the end: whether a hidden piece can move is no one's to learn from it. */
  const APART_ROUNDS = 12;
  defineVictory({ id: 'apart', order: 50, at: 'turnEnd', check(s, ev, me, when) {
    if (when !== 'begun') return null;
    if (!apartNow(s)) { if (s.apartAt != null) delete s.apartAt; return null; }
    if (s.apartAt == null) { s.apartAt = s.turnCount; return null; }
    return s.turnCount - s.apartAt >= APART_ROUNDS ? { winner: stalemateWinner(s, ev), reason: 'apart' } : null;
  } });
  // Whether a mover of one side shares a region of the open ground (plain steps) with a piece of the other: they can meet.
  // The first and cheap question (scratch arrays, reused: asked at every turn's end, in the search's playouts too).
  let apartLab = new Int16Array(64), apartStack = new Int16Array(64);
  function meetByStep(s) {
    const N = s.rows * s.cols;
    if (apartLab.length < N) { apartLab = new Int16Array(N); apartStack = new Int16Array(N); }
    apartLab.fill(-1, 0, N);
    let regions = 0;
    for (let k0 = 0; k0 < N; k0++) {
      if (apartLab[k0] >= 0 || s.lakeGrid[k0] === 1) continue;
      let top = 0;
      apartLab[k0] = regions; apartStack[top++] = k0;
      while (top) {
        const k = apartStack[--top], r = (k / s.cols) | 0, c = k - r * s.cols;
        for (const [dr, dc] of DIRS) {
          const r2 = r + dr, c2 = c + dc, k2 = r2 * s.cols + c2;
          if (r2 < 0 || r2 >= s.rows || c2 < 0 || c2 >= s.cols || apartLab[k2] >= 0 || s.lakeGrid[k2] === 1) continue;
          apartLab[k2] = regions; apartStack[top++] = k2;
        }
      }
      regions++;
    }
    // A region holding a mover of one side and any piece of the other: they can meet.
    const moverIn = { player: [], enemy: [] }, pieceIn = { player: [], enemy: [] };
    for (const p of s.pieces) {
      if (!p.alive || p.r < 0 || p.r >= s.rows || p.c < 0 || p.c >= s.cols) continue;
      const L = apartLab[p.r * s.cols + p.c];
      if (L < 0) continue;
      pieceIn[p.owner][L] = 1;
      if (!p.piled && INFO[p.type] && INFO[p.type].mover) moverIn[p.owner][L] = 1;
    }
    for (let L = 0; L < regions; L++) if ((moverIn.player[L] && pieceIn.enemy[L]) || (moverIn.enemy[L] && pieceIn.player[L])) return true;
    return false;
  }
  /* Whether the two sides can never meet as the board stands: for each side, every square its movers could reach by the
   * ways they move (steps and runs over open squares; under one square of water where its pieces tunnel, the Dig; through
   * water where one of its movers has Gills; diagonally where one is Many-jointed), and the other side's pieces and reach
   * outside it. A standing burrow, or a piece off the board that may yet stand up (the Kennel's), is never apart. */
  function apartNow(s) {
    if (burrowPairs(s).length || meetByStep(s)) return false;
    const N = s.rows * s.cols, occ = { player: new Uint8Array(N), enemy: new Uint8Array(N) }, reach = {};
    const live = s.pieces.filter(p => p.alive);
    if (live.some(p => (p.r < 0 || !inBounds(s, p.r, p.c)) && !p.piled)) return false;
    for (const p of live) if (inBounds(s, p.r, p.c)) occ[p.owner][p.r * s.cols + p.c] = 1;
    const eye = (r, c) => (s.eyes || []).some(([er, ec]) => er === r && ec === c);
    for (const side of ['player', 'enemy']) {
      const movers = live.filter(p => p.owner === side && !p.piled && inBounds(s, p.r, p.c) && INFO[p.type] && INFO[p.type].mover);
      const m = (s.mods && s.mods[side]) || MOD_DEFAULTS;
      const gills = movers.some(p => hasQuirk(p, 'gills')), diag = movers.some(p => abilityHeld(s, p, 'manyJointed'));
      const open = (r, c) => inBounds(s, r, c) && (!isLake(s, r, c) || (gills && !eye(r, c)));
      const R = reach[side] = new Uint8Array(N), stack = [];
      for (const p of movers) { const k = p.r * s.cols + p.c; if (!R[k]) { R[k] = 1; stack.push(k); } }
      const steps = diag ? DIRS.concat([[-1, -1], [-1, 1], [1, -1], [1, 1]]) : DIRS;
      while (stack.length) {
        const k = stack.pop(), r = Math.floor(k / s.cols), c = k % s.cols;
        const go = (r2, c2) => { const k2 = r2 * s.cols + c2; if (!R[k2]) { R[k2] = 1; stack.push(k2); } };
        for (const [dr, dc] of steps) if (open(r + dr, c + dc)) go(r + dr, c + dc);
        if (m.tunnel) for (const [dr, dc] of DIRS) {
          const r1 = r + dr, c1 = c + dc, r2 = r1 + dr, c2 = c1 + dc;
          if (inBounds(s, r1, c1) && isLake(s, r1, c1) && !eye(r1, c1) && inBounds(s, r2, c2) && !isLake(s, r2, c2)) go(r2, c2);
        }
      }
    }
    for (let k = 0; k < N; k++) {
      if (reach.player[k] && (reach.enemy[k] || occ.enemy[k])) return false;
      if (reach.enemy[k] && occ.player[k]) return false;
    }
    return true;
  }

  /* The capture and movers checks, and every other win asked after a move (after every move, free ones included, and
   * after an action). True if over. */
  function endChecks(s, ev, me) {
    if (s.phase !== 'battle') return true;
    if (victoryAt(s, ev, me, 'move')) return true;
    victoryWords(s, ev, me);
    return false;
  }

  /* Forward! (the Grand Army): arm it, and the next two moves this turn are both yours, by different pieces.
   * The action itself is in js/rules.js; these are the old names for it. */
  function canForward(s, side) { return canAction(s, side, 'forward'); }
  function useForward(s, side) { return !!useAction(s, side, 'forward', null); }
  /* Sleight (the Burglars): two of your pieces that haven't moved trade identities, unseen. Never a trap or the
   * Volume (the partner rules, docs/ROGUELIKE.md 3.6, roguelike pass 5). */
  function sleightPieces(s, side) {
    return s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.moved && p.type !== 'banner' && p.type !== 'mine');
  }
  /* The pieces the other side must count as possible partners in a sleight: what it sees of the unmoved, hidden
   * pieces (a disguise looks the same as a face known from the start, so both count; an unreadable side's pieces
   * all look unmoved; the book is in it, because which pieces the holder may not trade is his own business). */
  function sleightEligible(s, side) {
    const blind = s.mods[side] && s.mods[side].unreadable;
    return s.pieces.filter(p => p.owner === side && p.alive && (!p.revealed || p.seen === 'start') && (blind || !p.moved)).map(p => p.id);
  }
  function canSleight(s, side) { return canAction(s, side, 'sleight'); }
  function sleight(s, side, aId, bId) {
    if (aId === bId) return false;
    const [x, y] = [aId, bId].sort();
    return !!useAction(s, side, 'sleight', { a: x, b: y });
  }
  /* The Order: a fallen piece of `side`'s rises, face down, on an empty square of its back rows. Everything the
   * other side knew of it is forgotten. */
  function raiseOne(s, side, pieceId) {
    ensureRuleState(s);
    return enterPiece(s, side, pieceId);
  }
  function hasRealMove(s, side) { return legalMoves(s, side).length > 0; }
  /* Prodding Rod: piece p (a 3, or a piece with Forgery-sense) prods one hidden enemy piece beside it, instead of
   * moving. The action and its checks are in js/rules.js (ACTIONS.prod); returns the event, or null. */
  function prodOne(s, p, targetId) {
    if (typeof p === 'string') p = byId(s, p);
    if (!p) return null;
    return useAction(s, p.owner, 'prod', { by: p.id, at: targetId });
  }

  /* Each side's movers' strength now, and its share of what it fielded (the stalemate score). */
  function strengthOf(s, side) {
    let n = 0;
    for (const p of s.pieces) if (p.owner === side && p.alive && INFO[p.type] && INFO[p.type].mover) n += STRENGTH[p.type] || 0;
    return n;
  }
  function strengthShare(s, side) {
    let fielded = s.strength && s.strength[side];
    // A game without the count (an older one, the bot's sampled worlds): every mover it has ever had on the board.
    if (!(fielded > 0)) { fielded = 0; for (const p of s.pieces) if (p.owner === side && INFO[p.type] && INFO[p.type].mover) fielded += STRENGTH[p.type] || 0; }
    return fielded > 0 ? strengthOf(s, side) / fielded : 0;
  }

  /* strengthShare from a view alone (docs/AI.md 3.2): the fielded strength is in every view (it follows from the
   * public armies and risings), and what stands now is each army's count of a kind less its fallen pieces of that kind,
   * which lie face up. Equal to strengthShare on the state (test/ai-fast.test.js). */
  function shareOfView(view, side) {
    const left = Object.assign({}, view.armies[side]);
    for (const p of view.pieces) if (p.owner === side && !p.alive && p.type) left[p.type] = (left[p.type] || 0) - 1;
    let now = 0, all = 0;
    for (const t in left) if (INFO[t] && INFO[t].mover) now += Math.max(0, left[t]) * (STRENGTH[t] || 0);
    let fielded = view.strength && view.strength[side];
    if (!(fielded > 0)) { for (const t in view.armies[side]) if (INFO[t] && INFO[t].mover) all += (view.armies[side][t] || 0) * (STRENGTH[t] || 0); fielded = all; }
    return fielded > 0 ? now / fielded : 0;
  }
  /* A small FNV-1a mix of its arguments, for the streams made from a fight's seed (docs/AI.md 3.2): the horrors' own
   * move stream and the setups' stream, so the horrors' choices never draw on the run's stream. */
  function hashOf() {
    let h = 0x811c9dc5;
    for (let i = 0; i < arguments.length; i++) {
      const x = String(arguments[i]) + '|';
      for (let j = 0; j < x.length; j++) { h ^= x.charCodeAt(j); h = Math.imul(h, 0x01000193) >>> 0; }
    }
    return h >>> 0;
  }

  function checkEnd(s, ev) {
    ensureRuleState(s);
    // The wins read as a turn ends, before anything of its end runs (the second pass in a row).
    if (s.phase === 'battle' && !s.seizeHold && ev && ev.side && victoryAt(s, ev, ev.side, 'turnEnd', 'ending')) return;
    // The seized move may end the fight (their Volume, or no movers left). It does not pass the turn.
    if (s.seizeHold) { endChecks(s, ev, ev.side); return; }
    const me = ev.side, them = opponent(me);
    if (endChecks(s, ev, me)) return;
    coordPassSaid(s, ev, me);

    s.moves[me]++;
    fire(s, 'turnEnd', { side: me });
    if (s.phase !== 'battle') return;
    resolveArmyLoss(s, ev);
    if (endChecks(s, ev, me)) return;
    s.turn = them;
    s.extra[me] = null;
    s.movedThisTurn = { player: [], enemy: [] };
    // Combat rules: a turn's baseline record and queue live only during that turn (both views hold s.memo).
    // Go again and the chain's count (memo.again, memo.links) go with it.
    if (s.memo && s.memo[me]) { delete s.memo[me].coord; delete s.memo[me].xQueue; delete s.memo[me].again; delete s.memo[me].links; }
    if (me === 'enemy') s.turnCount++;
    // The wins read once the turn has passed: the side to move has no legal move ('stuck'), and those of the conditions.
    victoryAt(s, ev, me, 'turnEnd', 'begun');
    // The new turn begins: a rule may arm the action that opens it (js/combos.js).
    if (s.phase === 'battle' && s.turn === them) fire(s, 'turnBegun', { side: them });
  }

  /* Combat rules (coord): a turn that passes with one of its two actions left, after its side has acted, is said as End
   * turn is ("They end the turn."). Whether any piece could still have taken that action may turn on hidden kinds (a
   * boxed-in mover beside hidden traps): a pass said only when chosen would tell the other side that none could. */
  function coordPassSaid(s, ev, me) {
    if (!ev || ev.endTurn || s.turn !== me || !COMBAT_HOOKS.coordActs || !combatOn(s, me, 'coord')) return;
    const acts = COMBAT_HOOKS.coordActs(s, me) || [];
    if (acts.length >= (COMBAT_HOOKS.coordAllowance ? COMBAT_HOOKS.coordAllowance(s, me) : 2) || !(acts.length || ((s.movedThisTurn && s.movedThisTurn[me]) || []).length)) return;
    if ((ev.fired || []).some(e => e.rule === 'endTurn' && e.side === me)) return;
    ev.fired.push({ rule: 'endTurn', side: me, ids: [], data: { kind: 'endTurn' }, seen: 'all' });
  }

  // The Volume is always one slot. Hidden ranks are irrelevant to this public headcount.
  function fieldCount(s, side) {
    let count = -1;
    for (const piece of s.pieces) if (piece.owner === side && piece.alive) count++;
    return Math.max(0, count);
  }
  function openingCount(s, side) {
    if (s.openingArmy?.[side] != null) return s.openingArmy[side];
    const deployed = s.pieces.filter(p => p.id.startsWith(side === 'player' ? 'p' : 'e') && /^[pe]\d+$/.test(p.id)).length;
    return Math.max(0, (deployed || armySize(s.armies?.[side] || {})) - 1);
  }
  function armyLoss(s, side) {
    return Math.max(0, openingCount(s, side) - fieldCount(s, side));
  }
  function halfArmy(s, side) { return Math.max(1, Math.ceil(openingCount(s, side) / 2)); }
  function wakeNeed(s) { return s.wake ? halfArmy(s, s.wake.side) : 0; }
  function wakeLeft(s) {
    if (!s.wake) return null;
    return s.awake ? 0 : Math.max(0, wakeNeed(s) - armyLoss(s, s.wake.side));
  }
  function resolveArmyLoss(s, ev) {
    if (s.phase !== 'battle') return;
    // The Late Hour: two more losses, three in its Forbidden form (memo lateTier, js/rites.js).
    const tideAt = side => halfArmy(s, side) + (s.tideDelay || 0) + (s.memo?.player?.lateHour ? (s.memo.player.lateTier >= 2 ? 3 : 2) : 0);
    const tideDue = () => s.tide && !s.tideTurned && ['player', 'enemy'].some(side => armyLoss(s, side) >= tideAt(side));
    const turnTide = tideDue();
    // A committal waits in the one slot, or under the committalRecords flag in a record for each horror strapped down.
    const waits = m => !!(m && (m.committal || (m.committals && Object.keys(m.committals).length)));
    const committal = waits(s.memo?.player) || waits(s.memo?.enemy);
    if (committal || (s.wake && !s.awake && wakeLeft(s) === 0)) fire(s, 'armyReduced', { side: s.turn });
    if (committal && s.wake && !s.awake && wakeLeft(s) === 0) fire(s, 'armyReduced', { side: s.turn });
    for (const piece of s.pieces) {
      if (piece.alive && piece.heldLoss && !heldNow(s, piece)) delete piece.heldLoss;
    }
    if (s.phase !== 'battle' || (!s.tide && !s.twists?.length)) return;
    const side = s.wake?.side || 'enemy';
    const loss = armyLoss(s, side);
    const baseline = s.awakeLoss ?? (s.awake ? halfArmy(s, side) : 0);
    const progress = s.twistLoss ||= {};
    for (const t of s.twists || []) {
      if (t.kind === 'pursuit' || t.kind === 'climb' || t.kind === 'timer') {
        if (progress[t.kind] || armyLoss(s, 'player') < halfArmy(s, 'player')) continue;
        progress[t.kind] = 1;
        if (t.kind === 'pursuit') {
          ev.pursued = followOne(s, 'player');
          if (ev.pursued) ev.followed = ev.pursued;
        }
        else {
          const book = s.pieces.find(p => p.owner === 'player' && p.type === 'banner' && p.alive && !p.revealed);
          if (book && reveal(s, book, 'climb')) {
            ev.called = book.id;
            ev.climbed = true;
          }
        }
        continue;
      }
      if (!t.every) continue;
      const step = Math.floor((loss - baseline) / t.every);
      if (step <= (progress[t.kind] || 0)) continue;
      progress[t.kind] = step;
      if (t.kind === 'shuffle') ev.shuffled = shuffleHidden(s, side) || ev.shuffled;
      if (t.kind === 'mend') ev.mended = mendOne(s, side) || ev.mended;
      if (t.kind === 'vigil') ev.called = callOne(s, opponent(side), 'twist') || ev.called;
      if (t.kind === 'lamp') ev.lamped = lampSweep(s, opponent(side)) || ev.lamped;
      if (t.kind === 'follow') ev.followed = followOne(s, opponent(side)) || ev.followed;
    }
    if (turnTide || tideDue()) {
      s.tideTurned = true;
      ev.tide = [];
      // The Late Hour's Inscribed form keeps a free step for any soldier of the player's, for that turn (js/rites.js).
      if (GRANT_HOOKS.tideTurned) GRANT_HOOKS.tideTurned(s);
      for (const p of s.pieces) if (p.alive && p.type === 'banner' && !p.revealed) { reveal(s, p, 'tide'); ev.tide.push(p.id); }
    }
    if (ev.called || ev.mended || ev.shuffled || ev.lamped || ev.followed || ev.tide) checkMaskContradictions(s, ev.notes);
  }

  /* The master wakes (the wake rule's fx.wake): its twists become the awake ones, counted from now; its doctrine
   * gains the awake part; and the burst happens at once, through the twists' own paths. ev.woke says what woke and
   * what the burst did; the burst also sets the twist's own ev field (shuffled, mended, called, lamped, followed),
   * so everything that reads those reads a burst as a twist. */
  function wakeUp(s, side, ev) {
    const w = s.wake;
    if (!w || s.awake || s.phase !== 'battle') return null;
    const foe = opponent(side);
    s.awakeLoss = armyLoss(s, side);
    s.twistLoss = s.twistLoss?.pursuit ? { pursuit: s.twistLoss.pursuit } : {};
    s.awake = true;
    s.awakeAt = (s.moves && s.moves[side]) || 0;
    s.wokeTurn = s.turnCount;
    s.twists = [...s.twists.filter(t => t.kind === 'pursuit'), ...w.twists].map(t => ({ ...t }));
    if (w.doctrine) {
      Object.assign(s.mods[side], w.doctrine);
      // A counted rule the awake doctrine brings starts with its full count; one already held keeps what is left.
      for (const id of RULE_ORDER) {
        const r = RULES[id];
        if (r.uses && !(id in s.uses[side]) && holders(s, r, side).length) s.uses[side][id] = Math.max(0, r.uses(s.mods[side], s, side) || 0);
      }
    }
    let ids = [];
    if (w.quiet) { /* The bargain suppresses the burst, but not the wake. */ }
    else if (w.burst === 'shuffle') { ev.shuffled = shuffleHidden(s, side); }
    else if (w.burst === 'mend') { ev.mended = mendOne(s, side); if (ev.mended) ids = [ev.mended]; }
    else if (w.burst === 'call') { ev.called = callOne(s, foe, 'twist'); if (ev.called) ids = [ev.called]; }
    else if (w.burst === 'call2') {
      for (let i = 0; i < 2; i++) { const id = callOne(s, foe, 'twist'); if (id) ids.push(id); }
      if (ids.length) ev.called = ids.length > 1 ? ids : ids[0];
    } else if (w.burst === 'lamp') { ev.lamped = lampSweep(s, foe); ids = ev.lamped.slice(); }
    else if (w.burst === 'follow') { ev.followed = followOne(s, foe); if (ev.followed) ids = [ev.followed]; }
    if (ev.called || ev.mended || ev.followed || (ev.lamped && ev.lamped.length)) checkMaskContradictions(s, ev.notes || (ev.notes = []));
    ev.woke = { side, burst: w.quiet ? null : w.burst, ids, turn: s.turnCount };
    return ev.woke;
  }

  /* The Eye in the Wall: a piece of the other side standing next to an open Eye is seen for what it is.
   * The Eyes belong to the horrors, so they watch the player's pieces. Returns the ids newly seen. A side that holds
   * the Masonry Lens and has switched it on (eyesTurner) has the Eyes for the fight: they watch its opponent instead, each
   * once (the turnedEye rule, js/rules.js), and this look sees nothing. */
  function eyesTurner(s) {
    for (const side of ['player', 'enemy']) { const m = s.mods && s.mods[side]; if (m && turnsEyes(m) && m.eyesTurned) return side; }
    return null;
  }
  /* Whether a side may turn the Eyes (its switch at placement): The Masonry Lens, or the Hand Mirror held twice or more
   * (docs/STACKING.md 7.7). */
  function turnsEyes(m) { return copies(m, 'turnedEye') > 0 || copies(m, 'mirror') >= 2; }
  /* The Eyes still open (s or a view): every Eye, or with the Eyes turned, those that have not yet seen (the
   * turner's memo, public). */
  function openEyes(s) {
    const t = eyesTurner(s);
    if (!t) return (s.eyes || []).slice();
    const seen = eyeSeen(s.memo && s.memo[t] && s.memo[t].turnedEye), n = eyeSights(s, t);
    return (s.eyes || []).filter(([r, c]) => (seen[r + ',' + c] || 0) < n);
  }
  /* What each turned Eye has seen this fight, { 'r,c': sights } (a copy), from the turner's memo: { seen } since save
   * version 6, { closed: [[r, c]] } before (an Eye closed then has seen once). */
  function eyeSeen(m) {
    const out = {};
    if (!m) return out;
    if (m.seen && typeof m.seen === 'object') Object.assign(out, m.seen);
    else for (const e of m.closed || []) out[e[0] + ',' + e[1]] = 1;
    return out;
  }
  /* How many hidden pieces each turned Eye shows before it closes (docs/STACKING.md 7.7): one for each copy of the Masonry
   * Lens, and one for each copy of the Hand Mirror past the first. Public: both are relic counts. */
  function eyeSights(s, side) {
    const m = s && s.mods && s.mods[side];
    return clampMany(copies(m, 'turnedEye') + Math.max(0, copies(m, 'mirror') - 1));
  }
  function eyesLook(s) {
    const seen = [];
    if (!s.eyes || !s.eyes.length || s.mods.player.mirror || eyesTurner(s)) return seen;
    for (const [r, c] of s.eyes) {
      for (const [dr, dc] of DIRS) {
        const p = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
        if (p && p.owner === 'player' && !p.revealed) {
          if (abilityHeld(s, p, 'lidless')) {
            const scope = scopeOf(s);
            if (!p.lidlessSeen && scope) scope.ev.fired.push({ rule: 'lidless', side: p.owner, ids: [p.id], data: {}, seen: 'all' });
            p.lidlessSeen = true;
          } else if (reveal(s, p, 'eye')) seen.push(p.id);
        }
      }
    }
    return seen;
  }

  /* Boss twist (the Restorer): one fallen piece is mended and set back, face down, in its own rows. */
  function mendOne(s, side) {
    const fallen = s.pieces.filter(p => p.owner === side && !p.alive && p.type !== 'banner');
    if (!fallen.length) return null;
    const free = entryFree(s, side);
    if (!free.length) return null;
    const back = free.filter(f => f.r === backRow(s, side));
    const sq = (back.length ? back : free)[Math.floor(nextRand(s) * (back.length ? back : free).length)];
    const p = fallen[Math.floor(nextRand(s) * fallen.length)];
    Object.assign(p, { alive: true, revealed: false, seen: null, mask: null, moved: false, movedFar: false, far: 0, steps: 0, lastFrom: null, r: sq.r, c: sq.c, killedBy: null, killerId: null });
    forget(s, [p.id]);
    risen(s, p);
    return p.id;
  }

  /* Boss twist (the Vigil): the hymn finds one of the other side's hidden pieces. cause: 'twist' mid-fight
   * (the default), 'start' when it is known as the fight begins (depth 5's masters). */
  function callOne(s, side, cause, eligible = () => true) {
    const hidden = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !abilityHeld(s, p, 'lidless') && eligible(p));
    if (!hidden.length) return null;
    const p = hidden[Math.floor(nextRand(s) * hidden.length)];
    reveal(s, p, cause || 'twist');
    return p.id;
  }

  /* Boss twist (the Watchman): its lamp goes round the 3x3 of `side`'s that hides the most, and sees it all. */
  function lampSweep(s, side) {
    let best = null, most = 0;
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
      let n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const q = inBounds(s, r + dr, c + dc) && pieceAt(s, r + dr, c + dc);
        if (q && q.owner === side && !q.revealed && !abilityHeld(s, q, 'lidless')) n++;
      }
      if (n > most || (n === most && n > 0 && nextRand(s) < 0.3)) { most = n; best = { r, c }; }
    }
    if (!best) return [];
    const ids = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const q = inBounds(s, best.r + dr, best.c + dc) && pieceAt(s, best.r + dr, best.c + dc);
      if (q && q.owner === side && !q.revealed && reveal(s, q, 'twist')) ids.push(q.id);
    }
    return ids;
  }
  /* Boss twist (the Follower): it learns the piece of `side`'s that moved last. */
  function followOne(s, side) {
    const p = s.lastMoved && s.lastMoved[side] && byId(s, s.lastMoved[side]);
    if (!p || !p.alive || p.revealed) return null;
    return reveal(s, p, 'twist') ? p.id : null;
  }

  /* Boss twist: hidden pieces trade identities; everything learned about them is void. */
  function shuffleHidden(s, side) {
    const hidden = s.pieces.filter(p => p.owner === side && p.alive && !p.revealed && !p.mask);
    if (hidden.length < 2) return false;
    const fields = [...IDENTITY_FIELDS, 'steam'];
    const types = hidden.map(p => Object.fromEntries(fields.map(key => [key, p[key]])));
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand(s) * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    hidden.forEach((p, i) => {
      for (const key of fields) {
        if (types[i][key] === undefined) delete p[key];
        else p[key] = types[i][key];
      }
      p.moved = false; p.movedFar = false; p.far = 0; p.steps = 0; p.lastFrom = null;
    });
    forget(s, hidden.map(p => p.id));
    return true;
  }

  /* What one side is allowed to know, as a whitelist: nothing reaches a view unless it is listed here.
   * Opponent types are removed unless known; a disguised opponent piece shows its false type as if revealed
   * (seen 'start', like every face that stands when the fight begins). The AI only ever receives a view.
   * Public per piece: id, owner, r, c, alive, revealed, type when known, moved and movedFar (unless the side
   * is unreadable), far, steps, pinned, seen. An opponent piece's abilities show only once a fight has
   * revealed it; killedBy shows only while the killer stands known. The viewer's own pieces also carry what
   * their owner knows of them: quirks, mask, unit, kills, withdraws, moveOnce, lastFrom. */
  /* Marks that tell nothing of what a piece is (PUBLIC_MARKS: the Lead Curse Tablet's curse, laid on a horror by the other
   * side's choice), shown on every view even while the piece is hidden, so the odds on screen and the horrors' search
   * read them alike. */
  const PUBLIC_MARKS = [];
  function publicMarks(p) {
    if (!p.combatMark || !PUBLIC_MARKS.length) return {};
    let out = null;
    for (const k of PUBLIC_MARKS) if (p.combatMark[k]) (out = out || {})[k] = p.combatMark[k];
    return out ? { combatMark: out } : {};
  }
  const VIEW_PUBLIC = ['id', 'owner', 'r', 'c', 'alive', 'revealed', 'type', 'moved', 'movedFar', 'far', 'steps', 'pinned', 'heldLoss', 'falter', 'steam', 'seen', 'quirks', 'combatMark', 'killedBy', 'barbs', 'pile', 'piled', 'sold', 'boneTurn', 'rootTurn'];
  const VIEW_OWN = VIEW_PUBLIC.concat(['mask', 'unit', 'kills', 'withdraws', 'moveOnce', 'lastFrom', 'borrowed', 'seatThefts', 'temp']);
  const VIEW_TOP = ['side', 'cols', 'rows', 'deployRows', 'maxTurns', 'lakeGrid', 'armies', 'mods', 'twists', 'wake', 'awake', 'awakeAt', 'awakeLoss', 'openingArmy', 'twistLoss', 'wokeTurn', 'falls', 'eyes', 'tide', 'tideDelay', 'tideTurned', 'strength',
    'phase', 'turn', 'turnCount', 'uses', 'extra', 'movedThisTurn', 'memo', 'moves', 'facts', 'factWhy', 'zones', 'pieces', 'orders',
    'ordeals', 'ruled', 'ruledWhy', 'volumeMoves', 'pools', 'burrow', 'seizable', 'sales', 'sanity', 'tideCredit', 'silver'];
  const copyMods = (m, own) => {
    const out = Object.assign({}, m, m && m.pack ? { pack: m.pack.slice() } : {});
    if (!own && out.kennel) {
      out.kennelCount = out.kennel.length;
      delete out.kennel;
    }
    if (!own) {
      delete out.rite;
      delete out.shaken;
      delete out.broken;
    }
    return out;
  };
  /* While a screen is drawn (viewsHeld), each side's view of a fight is built once and shared: drawing the fight reads
   * a view dozens of times (every action's check builds one) and never changes the fight. A view is only read; with
   * FD_CHECK_VIEWS set (the tests can), the fight and each shared view are fingerprinted when first read and again when
   * the drawing ends, which must find them the same (no reader wrote to a view, nothing changed the fight). */
  let VIEWS = null;
  function viewsHeld(fn) {
    if (VIEWS) return fn();
    VIEWS = new Map();
    try { return fn(); } finally {
      const held = VIEWS;
      VIEWS = null;
      if (checkViews()) for (const [st, m] of held) {
        if (m.print !== viewPrint(st)) throw new Error('The fight changed while a screen was drawn from its shared views');
        for (const sd of ['player', 'enemy']) if (m[sd] && m[sd + 'Print'] !== viewPrint(m[sd])) throw new Error('A shared view of the fight was written to while a screen was drawn (' + sd + ')');
      }
    }
  }
  const checkViews = () => typeof globalThis !== 'undefined' && !!globalThis.FD_CHECK_VIEWS;
  const viewPrint = o => { try { return JSON.stringify(o); } catch (e) { return String(Math.random()); } };
  function viewFor(s, side) {
    if (!VIEWS) return makeView(s, side);
    let m = VIEWS.get(s);
    if (!m) { VIEWS.set(s, m = {}); if (checkViews()) m.print = viewPrint(s); }
    if (!m[side]) { m[side] = makeView(s, side); if (checkViews()) m[side + 'Print'] = viewPrint(m[side]); }
    return m[side];
  }
  function makeView(s, side) {
    const facts = {}, factWhy = {};
    for (const id in (s.facts && s.facts[side]) || {}) facts[id] = s.facts[side][id].slice();
    for (const id in (s.factWhy && s.factWhy[side]) || {}) factWhy[id] = s.factWhy[side][id].map(w => Object.assign({ rule: w.rule, out: w.out.slice() }, w.cmp ? { cmp: Object.assign({}, w.cmp) } : {}));
    // Each side's uses are public (both sides see the counters), except a rule seen only by its holder.
    const uses = {};
    for (const sd of ['player', 'enemy']) {
      uses[sd] = {};
      const u = (s.uses && s.uses[sd]) || {};
      for (const id in u) if (sd === side || (id !== 'rite' && !(RULES[id] && RULES[id].seen === 'owner'))) uses[sd][id] = u[id];
    }
    const copyExtra = x => (x ? Object.assign({}, x, x.lock && typeof x.lock === 'object' ? { lock: JSON.parse(JSON.stringify(x.lock)) } : {}) : null);
    // An unreadable side (the Asylum) shows the other side no movement: no id of a piece of its that moved or acted this
    // turn (who moved, an extra move's lock, the baseline record and queue of the combat rules), only how many and of
    // what kind. Its own view keeps every id (its legal moves read them).
    const blindTo = sd => sd !== side && !!(s.mods && s.mods[sd] && s.mods[sd].unreadable);
    const blindLock = x => (x && x.lock && typeof x.lock === 'object' ? Object.assign({}, x, { lock: {} }) : x);
    const blindMemo = m => {
      if (m.coord && Array.isArray(m.coord.acts)) m.coord.acts = m.coord.acts.map(a => ({ ids: [], tactical: !!a.tactical, m: a.m || 0 }));
      if (m.xQueue && Array.isArray(m.xQueue.list)) m.xQueue.list = m.xQueue.list.map(x => { const y = blindLock(Object.assign({}, x)); delete y.by; return y; });
      if (m.exploitReady) delete m.exploitReady.by;
      return m;
    };
    // Fleet's run again is the holder's own (docs/STACKING.md 8.3): the other side is not shown that it is armed.
    const extraFor = sd => { const x = s.extra && s.extra[sd]; return sd !== side && x && (x.src === 'fleet' || x.ownerOnly) ? null : blindTo(sd) ? blindLock(copyExtra(x)) : copyExtra(x); };
    const movedFor = sd => { const l = ((s.movedThisTurn && s.movedThisTurn[sd]) || []); return blindTo(sd) ? l.map(() => '?') : l.slice(); };
    // A dead piece's killer is named only while that killer stands known to this side.
    const killerKnown = p => { const k = p.killerId && byId(s, p.killerId); return !!k && (k.owner === side || k.revealed); };
    return {
      side,
      cols: s.cols, rows: s.rows, deployRows: s.deployRows, maxTurns: s.maxTurns,
      lakeGrid: s.lakeGrid.slice(),
      armies: (() => {
        const armies = { player: Object.assign({}, s.armies.player), enemy: Object.assign({}, s.armies.enemy) };
        // The seller knows the piece it sold. On the seller's view that piece is one more of its kind than the
        // buyer's printed army, so the buyer's other pieces stay solvable. The count is not on the real armies.
        if (side === 'enemy') for (const p of s.pieces) if (p.alive && p.borrowed && !p.revealed && p.owner === 'player' && p.type) armies.player[p.type] = (armies.player[p.type] || 0) + 1;
        return armies;
      })(),
      mods: { player: copyMods(s.mods.player, side === 'player'), enemy: copyMods(s.mods.enemy, side === 'enemy') },
      twists: (s.twists || []).map(t => Object.assign({}, t)),
      // A master's wake is printed in its box, and so is its counter: the trigger, the burst and what it becomes.
      wake: s.wake ? JSON.parse(JSON.stringify(s.wake)) : null,
      awake: !!s.awake, awakeAt: s.awakeAt || 0, wokeTurn: s.wokeTurn || 0,
      openingArmy: s.openingArmy ? { ...s.openingArmy } : null,
      awakeLoss: s.awakeLoss, twistLoss: { ...s.twistLoss },
      falls: { player: Object.assign({}, s.falls && s.falls.player), enemy: Object.assign({}, s.falls && s.falls.enemy) },
      // Each side's fielded strength (the stalemate yardstick): it follows from the public armies and risings.
      strength: { player: (s.strength && s.strength.player) || 0, enemy: (s.strength && s.strength.enemy) || 0 },
      eyes: (s.eyes || []).map(e => e.slice()),
      tide: s.tide || 0, tideDelay: s.tideDelay || 0, tideTurned: !!s.tideTurned,
      phase: s.phase, turn: s.turn, turnCount: s.turnCount,
      uses,
      ...(s.volumeMoves && side === 'player' ? { volumeMoves: { player: s.volumeMoves.player || 0 } } : {}),
      // The extra-move state (Forward! and its kind) and who has moved this turn: both sides watched it.
      extra: { player: extraFor('player'), enemy: extraFor('enemy') },
      movedThisTurn: { player: movedFor('player'), enemy: movedFor('enemy') },
      // What the rules keep between events (Take Up the Sword’s avengers) and how many turns each side has played: public.
      // The action economy (js/grants.js): the other side's pending grants that only their holder sees (Fleet's run
      // again, the owner-only follow-ups) are left out of its list, and its count of grants this turn with them.
      memo: Object.fromEntries(['player', 'enemy'].map(sd => { const m = JSON.parse(JSON.stringify(s.memo?.[sd] || {})); if (sd !== side) { for (const key of PRIVATE_MEMO) delete m[key]; if (m.xQueue && Array.isArray(m.xQueue.list)) m.xQueue.list = m.xQueue.list.filter(x => !(x.src === 'fleet' || x.ownerOnly)); } return [sd, blindTo(sd) ? blindMemo(m) : m]; })),
      moves: { player: (s.moves && s.moves.player) || 0, enemy: (s.moves && s.moves.enemy) || 0 },
      pools: (s.pools || []).map(p => ({ r: p.r, c: p.c, owner: p.owner, pieceId: p.pieceId || null, fresh: !!p.fresh })),
      burrow: (s.burrow || []).map(p => p.slice()),
      // Sanity and silver are the player's purse. The horrors' view never carries them (test/sanity.test.js).
      ...(side === 'player' && s.sanity ? { sanity: { n: s.sanity.n, max: s.sanity.max } } : {}),
      ...(side === 'player' && s.tideCredit > 0 ? { tideCredit: s.tideCredit } : {}),
      ...(side === 'player' ? { silver: s.silver || 0 } : {}),
      // The roster's soldiers not in this fight (a reserve relic, the Summoning rite): the player's own to see.
      ...(side === 'player' && s.reserveRoster ? { reserveRoster: s.reserveRoster.map(u => Object.assign({}, u, { quirks: (u.quirks || []).slice() })) } : {}),
      // Bought horrors still stand in the other army's count until they are revealed. Deduce keeps a hidden
      // slot for each, off the board, so the other pieces are not told what was bought.
      sales: s.pieces.filter(p => p.alive && p.borrowed && !p.revealed && p.owner === side).length,
      seizable: s.mods && s.mods[side] && s.mods[side].seize ? seizeList(s, side) : [],
      // A side's own order of the day (the Grand Army); the other side's only once it has shown (orderOf reads memo).
      orders: s.orders && s.orders[side] ? { [side]: s.orders[side] } : {},
      facts, factWhy,
      // A master's ordeals are printed (their bag is not: s.ordealBag is in no view); what the gates showed this side.
      ordeals: (s.ordeals || []).map(o => ({ id: o.id, params: o.params ? JSON.parse(JSON.stringify(o.params)) : null, side: o.side })),
      ruled: JSON.parse(JSON.stringify((s.ruled && s.ruled[side]) || {})),
      ruledWhy: JSON.parse(JSON.stringify((s.ruledWhy && s.ruledWhy[side]) || {})),
      zones: ((s.zones && s.zones[side]) || []).map(z => Object.assign({ ids: z.ids.slice(), type: z.type, n: z.n, why: z.why }, z.atLeast ? { atLeast: true } : {})),
      pieces: (() => { const rows = s.pieces.map(p => {
        const killedBy = p.killedBy && killerKnown(p) ? p.killedBy : null;
        const pile = (p.under && p.under.length) || 0;
        if (p.owner === side) {
          return { id: p.id, owner: p.owner, r: p.r, c: p.c, alive: p.alive, revealed: !!p.revealed, type: p.type,
            moved: !!p.moved, movedFar: !!p.movedFar, far: p.far || 0, steps: p.steps || 0, pinned: !!pinOf(s, p), heldLoss: p.heldLoss || 0, falter: p.falter || 0, steam: p.steam || 0, seen: p.seen || null,
            quirks: (p.quirks || []).slice(), killedBy, pile, piled: !!p.piled, borrowed: !!p.borrowed,
            mask: p.mask || null, unit: p.unit || null, kills: p.kills || 0, seatThefts: p.seatThefts || 0, withdraws: p.withdraws || 0, moveOnce: p.moveOnce || 0,
            lastFrom: p.lastFrom ? p.lastFrom.slice() : null, ...(p.combatMark ? { combatMark: { ...p.combatMark } } : {}), ...(p.barbs != null ? { barbs: p.barbs } : {}),
            // Stone Bones' rest (js/occult.js): the turn it last attacked, so its own legal moves see it resting.
            ...(p.boneTurn != null ? { boneTurn: p.boneTurn } : {}), ...(p.rootTurn != null ? { rootTurn: p.rootTurn } : {}),
            // A piece of this fight only (the Unnatural Host's): its owner knows no rite stands it up again.
            ...(p.temp ? { temp: true } : {}) };
        }
        const sold = p.borrowed && p.wasOwner === side;
        const masked = !p.revealed && p.mask && p.alive;
        const known = p.revealed || masked || sold;
        const blind = s.mods[p.owner] && s.mods[p.owner].unreadable && !p.revealed;
        const seen = p.revealed ? (p.seen || 'rule') : masked ? 'start' : null;
        // Abilities are public once a fight has revealed the piece, or from the start on a piece Marked twice or more
        // (docs/STACKING.md 8.3); hidden otherwise (a disguise shows none). A trap's barbs go with them.
        const ways = p.revealed && (seen === 'fight' || abilityHeld(s, p, 'bodyguard') || (p.quirks && p.quirks.length > 1 && quirkCount(p, 'marked') >= 2));
        const gripped = !ways && gripFelt(s, p, side);
        return {
          id: p.id, owner: p.owner, r: p.r, c: p.c, alive: p.alive, revealed: !!known,
          type: p.revealed || sold ? p.type : masked ? p.mask : null, pile, piled: !!p.piled, sold: !!sold,
          moved: blind ? false : !!p.moved, movedFar: blind ? false : !!p.movedFar,
          far: blind ? 0 : p.far || 0, steps: blind ? 0 : p.steps || 0, pinned: !!pinOf(s, p), heldLoss: p.heldLoss || 0, falter: p.falter || 0, seen,
          // Steam shows only on a piece truly face up whose engine is public: by its type (the side's engines are printed)
          // or by a Boiler its fight has shown. A hidden or disguised piece's steam would tell it is an engine.
          steam: p.revealed && (ways || isEngine(s.mods[p.owner], p.type, null)) ? p.steam || 0 : 0,
          // Abilities are public once a fight has revealed the piece, hidden otherwise (a disguise shows none).
          quirks: ways ? (p.quirks || []).slice() : (p.lidlessSeen ? ['lidless'] : []).concat(gripped ? p.quirks.filter(q => q === 'attendantsGrip') : []),
          killedBy,
          ...(ways && p.combatMark ? { combatMark: { ...p.combatMark } } : publicMarks(p)),
          ...(ways && p.barbs != null ? { barbs: p.barbs } : {}),
          ...(ways && p.boneTurn != null ? { boneTurn: p.boneTurn } : {}),
          ...(ways && p.rootTurn != null ? { rootTurn: p.rootTurn } : {}),
        };
      });
        return rows;
      })(),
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
    TYPES, INFO, TOP_RANK, PRESETS, BOARDS, MOD_DEFAULTS, DIRS, STRENGTH,
    MANY, copies, rankNamed, ranksNamed, drillOf, quirkCount, quirkN, uncapped, chainNow, chainBest, setUndoubled, isCurse: q => UNDOUBLED.has(q), setFlaggedQuirks, flaggedQuirk: q => FLAGGED_Q.get(q) || null, maxMoves, fightBound, chainBound, eyeSeen, eyeSights, turnsEyes,
    RULES, RULE_ORDER, EVENTS, ACTIONS, PIECE_MODS, barAction, actionBarred, defineRule, defineAction, fire, callRule, withEvent, firedFor, useAction, deployAction, eyesTurner, openEyes, canAction, ruleHeld, usesLeft, actionHeld, ruleRand,
    PRIVATE_MEMO, PUBLIC_MARKS, GRANT_HOOKS, IDENTITY_FIELDS, grantMode, EMERGENCY_MOVES, SIM_GUARD, lockAllows, learn, learnRuled, forget, trade, bound, abilityHeld, credit, unmaskable, enterPiece, entryFree, liveRanks, liveRanksPublic, ordealDraw, CHOOSERS, branded, rankByFight, KIN_RULES, FLAG_RULES, RANK_RULES, GATE_RULES, rankOf, rankTable, rankBent, gated, gateOk, gatesLapse, giveWayOut, rawMoves, armExtra, armRefusal, prodOne, fightHalf, fightPair, posRulesHeld, stepReach, farTypes, trapsWalk, staticSteps, fillUses, explain, present, endChecks, defineVictory, VICTORIES, apartNow, APART_ROUNDS, currentEvent, strengthOf, strengthShare, shareOfView, hashOf, sleightEligible, withdrawsOf, withdrawSources, ensureRuleState,
    opponent, armySize, createGame, inBounds, isLake, zoneRows, inZone, zoneSize, backRow, frontRow,
    pieceAt, byId, hasQuirk, hideable, freeMasks, faceLimit, placeArmy, swapInZone, canSwapInZone, middleDeploy, checkMaskContradictions, masksUsed, masksOwed, canMask, maskRoom, setMask, startBattle, canForward, useForward, sleightPieces, canSleight, sleight, raiseOne, fightQuirks, fightOpts,
    mindHigh, mindLow, mindLucid, mindShaken, floodSanity, floodHigh, floodLucid, poolAt, addPool, spreadPools, pileOnto, peelUnder, canPile, pieceMods, burrowPair, burrowPairs, mouthJoined, edgeWall, mouthOpen, mouthName, borrowPiece, seizeList, playSeized, longestTrain, trainOk, breakTrain, dragTrain,
    backSquareNear, canReveal, isEngine, rests, orderOf, STEAM_FULL, steamCap, heldNow, heldDown, falterNow, supportDirs, strongroomed, STRONGROOM_TRAPS, guardPost, movesFor, legalMoves, pinOf, reachOf, doubleMovers, combat, outcome, resolve, moverCount, applyMove, viewFor, viewsHeld, VIEW_PUBLIC, VIEW_OWN, VIEW_TOP, reveal, eyesLook, callOne, mendOne, lampSweep, followOne,
    makeRng, squareName, nextRand, shuffleHidden, openingCount, armyLoss, halfArmy, wakeLeft, wakeNeed, wakeUp, WAKE_WHEN, WAKE_BURSTS, wireBetween, wireAnchors, wireLinks, wireCells, wireHit,
    // Combat rules (docs/COMBAT.md): the hook registry and helpers.
    COMBAT_HOOKS, combatOn, supported, knownMover, forwardRow, forwardSquare, FORWARD_MAX, swapStep, stepFaceBreaks,
    rootedHolds, rootedNow, ashed,
  };
});
