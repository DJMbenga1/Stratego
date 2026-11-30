/* Face Down: content. Themed names, relics, quirks, acts, encounters, bosses,
 * starting expeditions and events. Pure data plus small builder functions.
 */
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const Engine = isNode ? require('./engine.js') : root.FD.Engine;
  const api = factory(Engine);
  if (isNode) module.exports = api;
  else root.FD = Object.assign(root.FD || {}, { Content: api });
})(typeof self !== 'undefined' ? self : this, function (Engine) {
  'use strict';

  /* ---------- Names ---------- */
  const NAMES = {
    player: { warlord: 'Occultist', captain: 'Veteran', sapper: 'Scholar', runner: 'Hound', seer: 'Medium',
              assassin: 'Saboteur', martyr: 'Zealot', mine: 'Ward', banner: 'Tome' },
    enemy:  { warlord: 'Shoggoth', captain: 'Deep One', sapper: 'Ghoul', runner: 'Nightgaunt', seer: 'Watcher',
              assassin: 'Cultist', martyr: 'Bloat', mine: 'Sigil', banner: 'Idol' },
  };
  const PLURAL = { 'Deep One': 'Deep Ones', 'Medium': 'Mediums' };
  // One letter per type, for pencil marks (ranks repeat, so numbers can't tell types apart).
  const MARKS = {
    player: { warlord: 'O', captain: 'V', sapper: 'S', runner: 'H', seer: 'M', assassin: 'T', martyr: 'Z', mine: 'W', banner: 'B' },
    enemy:  { warlord: 'S', captain: 'D', sapper: 'G', runner: 'N', seer: 'W', assassin: 'C', martyr: 'B', mine: 'X', banner: 'I' },
  };
  function name(side, type) { return NAMES[side][type]; }
  function plural(side, type) { const n = NAMES[side][type]; return PLURAL[n] || n + 's'; }
  function label(side, type) {
    const i = Engine.INFO[type];
    return i.mover ? `${NAMES[side][type]} (${i.rank})` : NAMES[side][type];
  }

  const BLURBS = {
    warlord: { player: 'Rank 5. Knows the old rites; beats every horror, but a Cultist’s knife kills it if the Cultist strikes first.',
               enemy: 'Rank 5. A heaving mass of eyes and mouths. Beats everything, but dies to a Saboteur’s dynamite if the Saboteur strikes first.' },
    captain: { player: 'Rank 4. A Great War veteran with a shotgun. Beats anything below 4.',
               enemy: 'Rank 4. A hunched thing from the sea. Beats anything below 4.' },
    sapper:  { player: 'Rank 3. Reads and breaks Sigils: the only piece that survives attacking one.',
               enemy: 'Rank 3. Digs through Wards: the only horror that survives attacking one.' },
    runner:  { player: 'Rank 2. Runs any distance in a straight line and can attack at the end of the run.',
               enemy: 'Rank 2. Flies any distance in a straight line and can attack at the end of the flight.' },
    seer:    { player: 'Rank 2. Once per fight, instead of moving, gaze at an adjacent hidden piece to reveal it.',
               enemy: 'Rank 2. Once per fight, it can gaze at one of your adjacent pieces and learn what it is.' },
    assassin:{ player: 'Rank 1. Weakest, but its dynamite destroys the Shoggoth if it attacks first.',
               enemy: 'Rank 1. Weakest, but its knife kills your Occultist if it attacks first.' },
    martyr:  { player: 'Rank 1. Whenever it loses a fight, it takes its killer with it.',
               enemy: 'Rank 1. Bursts when it dies, destroying whatever killed it.' },
    mine:    { player: 'Never moves. Destroys any attacker except a Ghoul.',
               enemy: 'Never moves. Destroys any attacker except a Scholar.' },
    banner:  { player: 'Never moves. If the horrors take the Tome, you lose the fight.',
               enemy: 'Never moves. Take the Idol to win the fight.' },
  };

  const FIRST = ['Ada', 'Silas', 'Harriet', 'Ezra', 'Mabel', 'Jonas', 'Wilhelmina', 'Amos', 'Clara', 'Thaddeus', 'Ruth',
    'Obadiah', 'Agnes', 'Cyrus', 'Lavinia', 'Elias', 'Hester', 'Rufus', 'Ida', 'Barnaby', 'Prudence', 'Horace', 'Winifred', 'Ambrose'];
  const LAST = ['Whitlock', 'Crane', 'Pickering', 'Ashby', 'Thorne', 'Halloway', 'Greaves', 'Sutter', 'Vane', 'Blackwood',
    'Fenwick', 'Carver', 'Moody', 'Pryor', 'Hale', 'Lockridge', 'Merriwether', 'Quill', 'Abernathy', 'Sloane'];
  const DOGS = ['Bones', 'Rook', 'Juniper', 'Biscuit', 'Ash', 'Tinker', 'Moss', 'Brandy', 'Pepper', 'Lantern', 'Sexton', 'Fog'];
  const WARDS = ['Elm Ward', 'Ash Ward', 'Iron Ward', 'Salt Ward', 'Bone Ward', 'Rowan Ward', 'Hearth Ward', 'Silver Ward'];
  function unitName(type, rng) {
    if (type === 'runner') return (Math.floor(rng() * 4) === 0 ? 'Old ' : '') + DOGS[Math.floor(rng() * DOGS.length)];
    if (type === 'mine') return WARDS[Math.floor(rng() * WARDS.length)];
    if (type === 'banner') return 'The Tome';
    return FIRST[Math.floor(rng() * FIRST.length)] + ' ' + LAST[Math.floor(rng() * LAST.length)];
  }

  /* ---------- Quirks (earned by kills, or by events) ---------- */
  const QUIRKS = {
    steady: { name: 'Steady', text: 'Wins tied fights.' },
    sense:  { name: 'Ward-sense', text: 'Smells Sigils: reveals any Sigil next to it, and rules them out for other neighbours.' },
    quick:  { name: 'Fleet-footed', text: 'Can move two squares in a line. The horrors take it for a Hound.' },
    marked: { name: 'Marked', text: 'Cursed: starts every fight revealed to the horrors.', curse: true },
  };
  const EARNABLE = ['steady', 'sense', 'quick'];

  /* ---------- Relics ---------- */
  const RELICS = {
    pallid_mask:    { name: 'The Pallid Mask', icon: 'r_mask', rarity: 'start', price: 80,
      text: 'One disguise per fight: before the fight, one of your pieces can show the horrors a false rank.', mods: { masks: 1 } },
    many_faces:     { name: 'Mask of Many Faces', icon: 'r_mask2', rarity: 'rare', price: 95,
      text: 'One more disguise per fight.', mods: { masks: 1 } },
    lantern:        { name: 'Lantern of the Deep Watch', icon: 'r_lantern', rarity: 'rare', price: 100,
      text: 'Once per fight, reveal every horror in a 3×3 area. Doesn’t use your turn.', mods: { lantern: 1 } },
    iron_resolve:   { name: 'Iron Resolve', icon: 'r_medal', rarity: 'rare', price: 110,
      text: 'Ties go to you: when ranks are equal, only the horror dies.', mods: { tiesWin: true } },
    silver_dagger:  { name: 'Silver Dagger', icon: 'r_dagger', rarity: 'common', price: 70,
      text: 'Your Saboteurs also kill Deep Ones (4) when they attack.', mods: { assassinKillsCaptain: true } },
    dynamite:       { name: 'Dynamite Satchel', icon: 'r_dynamite', rarity: 'common', price: 60,
      text: 'Each Ward may step one square once per fight. The horrors will take it for a fighter.', mods: { wardsMove: true } },
    hounds_nose:    { name: 'Hound’s Nose', icon: 'r_bone', rarity: 'common', price: 75,
      text: 'When a Hound stops, every horror next to it is revealed.', mods: { houndNose: true } },
    elder_sign:     { name: 'Elder Sign', icon: 'r_elder', rarity: 'common', price: 70,
      text: 'Your Wards hold against Ghouls too.', mods: { wardsHold: true } },
    funds:          { name: 'Expedition Funds', icon: 'r_coin', rarity: 'common', price: 50,
      text: '+12 silver after every fight you win.', run: { silverPerWin: 12 } },
    laudanum:       { name: 'Laudanum', icon: 'r_vial', rarity: 'common', price: 60,
      text: 'Recover 3 sanity after every fight you win.', run: { sanityPerWin: 3 } },
    field_glasses:  { name: 'Field Glasses', icon: 'r_glass', rarity: 'common', price: 70,
      text: 'At the start of each fight, one random horror is revealed.', mods: { revealAtStart: 1 } },
    athame:         { name: 'Ritual Knife', icon: 'r_athame', rarity: 'common', price: 55,
      text: 'Ambushes pay 10 more silver.', run: { ambushSilver: 10 } },
    witch_bottle:   { name: 'Witch Bottle', icon: 'r_bottle', rarity: 'common', price: 60,
      text: 'Ambushes restore 3 sanity.', run: { ambushSanity: 3 } },
    revolver:       { name: 'Service Revolver', icon: 'r_revolver', rarity: 'common', price: 60,
      text: 'Your Veterans win tied fights.', mods: { captainTies: true } },
    grimoire:       { name: 'Annotated Grimoire', icon: 'r_tome', rarity: 'common', price: 70,
      text: 'Your Scholars can gaze once per fight, like a Medium.', mods: { sapperGaze: true } },
    telescope:      { name: 'Brass Telescope', icon: 'r_telescope', rarity: 'common', price: 55,
      text: 'Your Mediums can gaze one extra time per fight.', mods: { extraGaze: 1 } },
    salt:           { name: 'Salt Circle', icon: 'r_salt', rarity: 'common', price: 50,
      text: 'Cultists that attack your Tome die.', mods: { tomeWarded: true } },
    psalm:          { name: 'Martyr’s Psalm', icon: 'r_candle', rarity: 'common', price: 45,
      text: 'Gain 8 silver whenever one of your pieces dies.', run: { silverPerDeath: 8 } },
    torn_page:      { name: 'Torn Page', icon: 'r_page', rarity: 'rare', price: 80,
      text: 'Seeing horrors costs no sanity. But one of your pieces starts each fight exposed.', mods: { exposeOne: true }, run: { noRevealSanity: true } },
    smelling_salts: { name: 'Smelling Salts', icon: 'r_salts', rarity: 'common', price: 50,
      text: 'Lost fights cost half as much sanity.', run: { halfLossSanity: true } },
  };

  /* Combine relic effects into engine mods and run flags. */
  function relicEffects(ids) {
    const mods = {}, run = {};
    for (const id of ids) {
      const r = RELICS[id]; if (!r) continue;
      for (const [k, v] of Object.entries(r.mods || {})) mods[k] = typeof v === 'number' ? (mods[k] || 0) + v : v;
      for (const [k, v] of Object.entries(r.run || {})) run[k] = typeof v === 'number' ? (run[k] || 0) + v : v;
    }
    return { mods, run };
  }

  /* ---------- Numbers ---------- */
  const SANITY = {
    max: 40,
    reveal: { warlord: 3, captain: 1, seer: 1 }, // seeing these horrors costs sanity
    loss: 10, eliteLoss: 12, rest: 15, bossWin: 10,
  };
  const SILVER = { win: [14, 24], elite: [30, 40], boss: 50, ambush: 6 };
  const UNIT_PRICE = { runner: 25, assassin: 30, martyr: 30, mine: 35, seer: 40, sapper: 40, captain: 60, warlord: 100 };
  const PROMOTE = { runner: 'sapper', seer: 'sapper', sapper: 'captain', captain: 'warlord' };
  const PROMOTE_PRICE = 40;

  /* ---------- Acts, encounters, bosses ---------- */
  const ACTS = [
    { n: 1, name: 'The Drowned Marsh', board: 'small', movers: { fight: 5, elite: 7 }, mines: 1 },
    { n: 2, name: 'The Sunken Library', board: 'medium', movers: { fight: 7, elite: 8 }, mines: 2 },
    { n: 3, name: 'Beneath the Black Stars', board: 'large', movers: { fight: 9, elite: 11 }, mines: 2 },
  ];

  const ENCOUNTERS = [
    { act: 1, name: 'Marsh Cultists', text: 'Torches move between the reeds.', bias: { assassin: 3 } },
    { act: 1, name: 'The Cemetery Ghouls', text: 'Something has been digging among the graves.', bias: { sapper: 3 } },
    { act: 1, name: 'Nightgaunt Roost', text: 'Wings, high up, with no sound at all.', bias: { runner: 3 } },
    { act: 1, name: 'Deep One Scouts', text: 'Wet footprints lead up from the water.', bias: { captain: 2 } },
    { act: 2, name: 'The Watching Stacks', text: 'The shelves have eyes.', bias: { seer: 3 } },
    { act: 2, name: 'Deep One Raiders', text: 'They have come up through the flooded basement.', bias: { captain: 3 } },
    { act: 2, name: 'The Spawning Pools', text: 'Pale things swell in the dark water.', bias: { martyr: 3 } },
    { act: 2, name: 'Lodge of the Veiled Eye', text: 'Robed figures, chanting in a language you almost know.', bias: { assassin: 2, seer: 2 } },
    { act: 3, name: 'The Shoggoth Pits', text: 'The ground heaves and gurgles.', bias: { warlord: 1, captain: 2 } },
    { act: 3, name: 'Choir of the Abyss', text: 'A hymn rises from below, sung by too many mouths.', bias: { seer: 2, martyr: 2 } },
    { act: 3, name: 'Host of the Outer Dark', text: 'Between the stars, the dark is moving.', bias: { runner: 3, sapper: 2 } },
  ];
  const ELITES = [
    { act: 1, name: 'Shoggoth in the Reeds', text: 'The reeds bend under something enormous.', bias: { captain: 2, warlord: 1 } },
    { act: 1, name: 'The Drowned Choir', text: 'Voices sing from under the water.', bias: { seer: 2, martyr: 2 } },
    { act: 2, name: 'The Great Watcher', text: 'One eye, as large as a door, opens in the dark.', bias: { seer: 4 } },
    { act: 2, name: 'Ghoul Warren', text: 'Tunnels everywhere. They know exactly where you are.', bias: { sapper: 4 } },
    { act: 3, name: 'The Twin Shoggoths', text: 'Two masses, moving as one.', bias: { warlord: 2, captain: 2 } },
    { act: 3, name: 'Cathedral of Spawn', text: 'The floor is soft and it is breathing.', bias: { martyr: 4, seer: 1 } },
  ];

  const BOSSES = {
    keeper: { act: 1, name: 'The Keeper of the Shrine', sprite: 'b_keeper',
      text: 'It walls its Idol with Sigils. Bring a Scholar.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 2, assassin: 1, mine: 3, banner: 1 }), wall: true },
    mirror: { act: 2, name: 'The Mirror-Thing', sprite: 'b_mirror',
      text: 'Its host mirrors yours, piece for piece, plus one Deep One.',
      army: (fielded) => {
        const a = Object.assign({}, fielded);
        a.captain = (a.captain || 0) + 1;
        a.banner = 1; a.mine = Math.max(1, a.mine || 0);
        return a;
      } },
    chaos: { act: 3, name: 'The Crawling Chaos', sprite: 'b_chaos',
      text: 'Every fourth turn, its hidden horrors trade places and identities. What you learned about them is lost.',
      army: () => ({ warlord: 2, captain: 3, sapper: 2, runner: 3, seer: 1, assassin: 1, martyr: 1, mine: 3, banner: 1 }),
      twist: { kind: 'shuffle', every: 4 } },
  };
  const BOSS_BY_ACT = { 1: 'keeper', 2: 'mirror', 3: 'chaos' };

  const MOVER_WEIGHTS = {
    1: { warlord: 0, captain: 1.5, sapper: 2, runner: 3, seer: 0.8, assassin: 2, martyr: 0.8 },
    2: { warlord: 0, captain: 2.2, sapper: 2, runner: 2.5, seer: 1.2, assassin: 1.5, martyr: 1.2 },
    3: { warlord: 0.4, captain: 2.6, sapper: 2, runner: 2.5, seer: 1.3, assassin: 1.3, martyr: 1.3 },
  };

  /* Build an enemy army for an encounter. Always one Shoggoth and one Idol. */
  function enemyArmy(act, kind, enc, rng, capacity) {
    const A = ACTS[act - 1];
    const army = { warlord: 1, banner: 1, mine: A.mines + (kind === 'elite' ? 1 : 0) };
    let movers = (A.movers[kind] || A.movers.fight) - 1;
    const w = Object.assign({}, MOVER_WEIGHTS[act]);
    for (const [t, b] of Object.entries(enc.bias || {})) w[t] = (w[t] || 0) + b;
    const total = () => Object.values(w).reduce((a, b) => a + b, 0);
    while (movers-- > 0) {
      let roll = rng() * total();
      for (const t in w) { roll -= w[t]; if (roll <= 0) { army[t] = (army[t] || 0) + 1; break; } }
      if (army.warlord > 2) { army.warlord = 2; army.captain = (army.captain || 0) + 1; }
    }
    if (!army.runner) army.runner = 1;
    while (Engine.armySize(army) > capacity) {
      const t = ['runner', 'martyr', 'seer', 'assassin', 'sapper', 'captain'].find(x => army[x] > 1) || 'mine';
      army[t]--;
    }
    return army;
  }

  /* ---------- Starting expeditions ---------- */
  const STARTS = {
    miskatonic: { name: 'The Miskatonic Expedition', unlock: null,
      text: 'A balanced field team: an Occultist, a Veteran, a Scholar, two Hounds, a Saboteur and a Ward.',
      units: ['warlord', 'captain', 'sapper', 'runner', 'runner', 'assassin', 'mine'], relics: ['pallid_mask'], silver: 40, sanity: 40 },
    silver_key: { name: 'The Order of the Silver Key', unlock: 'act2',
      text: 'Mystics and fanatics. Two masks, a Medium and a Zealot, but less silver and nerve.',
      units: ['warlord', 'captain', 'sapper', 'seer', 'runner', 'martyr', 'mine'], relics: ['pallid_mask', 'many_faces'], silver: 20, sanity: 36 },
    kingsport: { name: 'The Kingsport Kennels', unlock: 'win',
      text: 'Three Hounds that smell out the horrors, but no Veteran.',
      units: ['warlord', 'sapper', 'runner', 'runner', 'runner', 'assassin', 'mine'], relics: ['pallid_mask', 'hounds_nose'], silver: 40, sanity: 40 },
  };

  /* Recruits offered by act (type weights). */
  const RECRUIT_WEIGHTS = {
    1: { runner: 3, assassin: 2, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.6 },
    2: { runner: 2.5, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.2, warlord: 0.2 },
    3: { runner: 2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.5, warlord: 0.4 },
  };

  /* ---------- Events ----------
   * Each option: { label, hint, when?(run, R), apply(run, R) -> result text }.
   * R is the Run API (gain/lose helpers), passed in by run.js. */
  const EVENTS = [
    { id: 'bell', title: 'The Drowned Bell',
      text: 'Under the black water, a bell tolls once. Something down there wants you to fetch it.',
      options: [
        { label: 'Dive for it', hint: 'Lose 6 sanity, gain a relic', apply: (run, R) => { R.sanity(run, -6); const id = R.giveRandomRelic(run, 'common'); return `You come up gasping, clutching ${R.relicName(id)}.`; } },
        { label: 'Row away', hint: 'Nothing happens', apply: () => 'The bell tolls again as you leave. You try not to count.' },
      ] },
    { id: 'stranger', title: 'A Stranger at the Crossroads',
      text: 'A man in a pale mask offers you another face. His price is modest. His smile, under the mask, is not.',
      options: [
        { label: 'Pay 35 silver', hint: 'Gain the Mask of Many Faces', when: run => run.silver >= 35 && run.relics.indexOf('many_faces') < 0,
          apply: (run, R) => { R.silver(run, -35); R.giveRelic(run, 'many_faces'); return 'The mask is warm, as if someone just took it off.'; } },
        { label: 'Refuse', hint: 'Nothing happens', apply: () => 'He bows. When you look back, the crossroads is empty.' },
      ] },
    { id: 'library', title: 'The Whispering Library',
      text: 'A locked case holds a book that is whispering your name. One of your Scholars wants to read it.',
      options: [
        { label: 'Read it', hint: run => run.relics.indexOf('grimoire') < 0 ? 'Lose 8 sanity, gain the Annotated Grimoire' : 'Lose 8 sanity, a Scholar becomes a Veteran',
          when: run => run.army.some(u => u.type === 'sapper'),
          apply: (run, R) => { R.sanity(run, -8); if (run.relics.indexOf('grimoire') < 0) { R.giveRelic(run, 'grimoire'); return 'Their notes in the margins are useful. Their handwriting has changed.'; } const u = run.army.find(x => x.type === 'sapper'); u.type = 'captain'; return `${u.name} reads until dawn and is not afraid of anything any more.`; } },
        { label: 'Burn it', hint: 'Recover 6 sanity', apply: (run, R) => { R.sanity(run, 6); return 'It screams as it burns. You sleep well, after.'; } },
      ] },
    { id: 'survivor', title: 'The Survivor',
      text: 'A woman stumbles out of the fog, eyes wide, laughing. She says she knows how to fight them. She is holding a lit lantern and a can of oil.',
      options: [
        { label: 'Take her in', hint: 'A Zealot joins you', apply: (run, R) => { const u = R.addUnit(run, 'martyr'); return `${u.name} joins the expedition. She has stopped laughing. Mostly.`; } },
        { label: 'Send her away', hint: 'Recover 3 sanity', apply: (run, R) => { R.sanity(run, 3); return 'You give her bread and point her toward town.'; } },
      ] },
    { id: 'shrine', title: 'A Shrine by the Water',
      text: 'An old shrine to something with too many arms. Offerings of silver glint in the bowl.',
      options: [
        { label: 'Pray', hint: 'Recover 12 sanity, but one piece becomes Marked', apply: (run, R) => { R.sanity(run, 12); const u = R.randomUnit(run, x => x.type !== 'banner' && x.quirks.indexOf('marked') < 0); if (u) { u.quirks.push('marked'); return `A calm settles over you. ${u.name} feels watched, and will be.`; } return 'A calm settles over you.'; } },
        { label: 'Take the silver', hint: 'Gain 45 silver, lose 6 sanity', apply: (run, R) => { R.silver(run, 45); R.sanity(run, -6); return 'Cold coins. Colder dreams.'; } },
        { label: 'Leave', hint: 'Nothing happens', apply: () => 'Some things are better left alone.' },
      ] },
    { id: 'camp', title: 'An Abandoned Camp',
      text: 'Tents slashed open, a fire still smoking. Whoever was here left in a hurry, and left their supplies.',
      options: [
        { label: 'Take the supplies', hint: 'Gain 25 silver', apply: (run, R) => { R.silver(run, 25); return 'Tinned food, ammunition, and a little money.'; } },
        { label: 'Search the tents', hint: 'Even odds: a relic, or lose 8 sanity', apply: (run, R) => {
          if (R.rand(run) < 0.5) { const id = R.giveRandomRelic(run, 'common'); return `Under a cot: ${R.relicName(id)}.`; }
          R.sanity(run, -8); return 'You find what is left of them. You will not forget it.'; } },
      ] },
    { id: 'howl', title: 'A Howl in the Night',
      text: 'One of your Hounds breaks its leash and runs toward a sound in the dark.',
      when: run => run.army.some(u => u.type === 'runner'),
      options: [
        { label: 'Follow it', hint: 'Lose 5 sanity; the Hound learns something', apply: (run, R) => { R.sanity(run, -5); const u = run.army.find(x => x.type === 'runner'); const q = R.giveQuirk(run, u); return q ? `You find ${u.name} at dawn, standing over something dead. It has learned: ${R.quirkName(q)}.` : `You find ${u.name} at dawn, shaking but safe.`; } },
        { label: 'Let it go', hint: 'Lose that Hound', apply: (run, R) => { const u = run.army.find(x => x.type === 'runner'); R.removeUnit(run, u.uid); return `${u.name} does not come back.`; } },
      ] },
    { id: 'starry', title: 'The Starry Wisdom Society',
      text: 'Polite men in good suits offer you a torn page from a very old book. "It will help you see," they say.',
      options: [
        { label: 'Accept the page', hint: 'Gain the Torn Page', when: run => run.relics.indexOf('torn_page') < 0,
          apply: (run, R) => { R.giveRelic(run, 'torn_page'); return 'You understand the horrors a little better now. They understand you, too.'; } },
        { label: 'Decline', hint: 'Recover 2 sanity', apply: (run, R) => { R.sanity(run, 2); return 'They seem disappointed, in a patient way.'; } },
      ] },
    { id: 'deserter', title: 'The Deserter',
      text: 'A soldier with a rifle and a thousand-yard stare blocks the road. He wants money to come with you.',
      options: [
        { label: 'Pay 40 silver', hint: 'A Veteran joins you', when: run => run.silver >= 40, apply: (run, R) => { R.silver(run, -40); const u = R.addUnit(run, 'captain'); return `${u.name} shoulders the rifle and falls in without a word.`; } },
        { label: 'Walk past', hint: 'Nothing happens', apply: () => 'He watches you go.' },
      ] },
  ];

  return {
    NAMES, MARKS, name, plural, label, BLURBS, unitName, QUIRKS, EARNABLE, RELICS, relicEffects,
    SANITY, SILVER, UNIT_PRICE, PROMOTE, PROMOTE_PRICE, ACTS, ENCOUNTERS, ELITES, BOSSES, BOSS_BY_ACT,
    enemyArmy, STARTS, RECRUIT_WEIGHTS, EVENTS,
  };
});
