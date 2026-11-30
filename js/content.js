/* None of Us May Wake: content, set in Wrenhaven. 1892: under the town library the house goes down
 * six floors to where the Sleeper lies, and the horrors are Wrenhaven's own.
 * Themed names, relics, quirks, floors, encounters, bosses, starting parties and events.
 * Pure data plus small builder functions. (The run calls a floor an 'act' internally.)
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
  // Your party takes Wrenhaven's callings; the horrors are Wrenhaven's horrors.
  const NAMES = {
    player: { warlord: 'Veteran', captain: 'Cultist', sapper: 'Antiquarian', runner: 'Terrier', seer: 'Medium',
              assassin: 'Burglar', martyr: 'Congregant', mine: 'Chalk Sign', banner: 'Lullaby' },
    enemy:  { warlord: 'Cyclops', captain: 'Tall Curator', sapper: 'Hound of the Angles', runner: 'Lamp-Moth', seer: 'Listener',
              assassin: 'Whisperer', martyr: 'Drowned', mine: 'Counterfeit', banner: 'Volume' },
  };
  // Short forms, for tight places and running text.
  const SHORT = { 'Hound of the Angles': 'Hound', 'Tall Curator': 'Curator' };
  const PLURAL = { 'Cyclops': 'Cyclopes', 'Drowned': 'Drowned', 'Hound of the Angles': 'Hounds of the Angles', 'Tall Curator': 'Tall Curators', 'Lullaby': 'Lullabies' };
  // One letter per type, for pencil marks (ranks repeat, so numbers can't tell types apart).
  const MARKS = {
    player: { warlord: 'V', captain: 'C', sapper: 'A', runner: 'T', seer: 'M', assassin: 'B', martyr: 'G', mine: 'S', banner: 'L' },
    enemy:  { warlord: 'O', captain: 'C', sapper: 'H', runner: 'M', seer: 'L', assassin: 'W', martyr: 'D', mine: 'X', banner: 'V' },
  };
  function name(side, type) { return NAMES[side][type]; }
  function short(side, type) { const n = NAMES[side][type]; return SHORT[n] || n; }
  function plural(side, type) { const n = NAMES[side][type]; return PLURAL[n] || n + 's'; }
  function label(side, type) {
    const i = Engine.INFO[type];
    return i.mover ? `${NAMES[side][type]} (${i.rank})` : NAMES[side][type];
  }

  const BLURBS = {
    warlord: { player: 'Rank 5. Came back from Flanders with steady hands, and has not slept a night through since. Beats every horror, but a Whisperer that reaches him first talks him into agreeing.',
               enemy: 'Rank 5. Twice a man’s bulk, with one great eye. Beats everything, but a Burglar who strikes first puts out the eye.' },
    captain: { player: 'Rank 4. Once of the Order, a Binder by the cord at his wrist. Knows the rites, and what they cost.',
               enemy: 'Rank 4. Taller than a man, in a curator’s black coat, with a face as shut as a book. Beats anything below 4.' },
    sapper:  { player: 'Rank 3. Thirty years among parish registers. Knows a forgery: the only piece that survives laying hands on a Counterfeit.',
               enemy: 'Rank 3. All corners, and more of them than a body has room for. It goes round by the angles, so your Chalk Signs cannot stop it.' },
    runner:  { player: 'Rank 2. A ratcatcher’s terrier. Runs any distance in a straight line and can bite at the end of the run.',
               enemy: 'Rank 2. A pale moth the bigness of a dog. Flies any distance in a straight line, and can strike at the end of the flight.' },
    seer:    { player: 'Rank 2. A medium of the Boston circles. Once a fight she sits with an adjacent hidden horror and learns what it is. It does not cost her the turn.',
               enemy: 'Rank 2. Its eyes are sewn shut, and it hears everything. Once a fight it can listen at one of your pieces and learn what it is, and still move.' },
    assassin:{ player: 'Rank 1. Has been in darker houses than this. Weakest, but if he strikes the Cyclops first he puts out its one eye.',
               enemy: 'Rank 1. A thin shape at the edge of sight. It does the body no harm, but if it reaches your Veteran first it talks him into agreeing.' },
    martyr:  { player: 'Rank 1. Of the Congregation of the Quiet Tide. She goes down singing, and takes with her whatever kills her.',
               enemy: 'Rank 1. A townsman in sodden Sunday clothes. Whatever kills it, it drags down into the water with it.' },
    mine:    { player: 'Never moves. A chalk sign on the flags: any horror that steps on it is held for good, except a Hound of the Angles, which goes round.',
               enemy: 'Never moves. It wears the shape of something you would walk up to, and its bite is the end of you. Only an Antiquarian knows it for a forgery.' },
    banner:  { player: 'Never moves. This year’s volume for the Below, to be read aloud at the tide. If the horrors take it, you lose the fight.',
               enemy: 'Never moves. One of the forty-one volumes, torn in six, one piece to a floor. Take it to win the fight.' },
  };

  const FIRST = ['Ada', 'Silas', 'Harriet', 'Ezra', 'Mabel', 'Jonas', 'Wilhelmina', 'Amos', 'Clara', 'Thaddeus', 'Ruth',
    'Obed', 'Agnes', 'Cyrus', 'Lavinia', 'Elias', 'Hester', 'Rufus', 'Ida', 'Barnaby', 'Prudence', 'Horace', 'Winifred', 'Ambrose'];
  const LAST = ['Whitlock', 'Crane', 'Pickering', 'Ashby', 'Thorne', 'Halloway', 'Greaves', 'Sutter', 'Vane', 'Blackwood',
    'Fenwick', 'Carver', 'Moody', 'Pryor', 'Hale', 'Lockridge', 'Merriwether', 'Quill', 'Abernathy', 'Sloane'];
  const DOGS = ['Pip', 'Jack', 'Biscuit', 'Tinker', 'Nell', 'Patch', 'Sexton', 'Bramble', 'Toby', 'Rags', 'Flint', 'Midge'];
  const SIGNS = ['The Square', 'The Compasses', 'The Monad', 'The Seal', 'The Pentacle', 'The Hexagram', 'The Knot', 'The Ring'];
  function unitName(type, rng) {
    if (type === 'runner') return DOGS[Math.floor(rng() * DOGS.length)];
    if (type === 'mine') return SIGNS[Math.floor(rng() * SIGNS.length)];
    if (type === 'banner') return 'The Lullaby';
    return FIRST[Math.floor(rng() * FIRST.length)] + ' ' + LAST[Math.floor(rng() * LAST.length)];
  }

  /* ---------- Quirks (earned by kills, or by events) ---------- */
  const QUIRKS = {
    steady: { name: 'Steady', text: 'Wins tied fights.' },
    sense:  { name: 'Forgery-sense', text: 'Knows a Counterfeit: reveals any Counterfeit next to it, and rules it out for other neighbours.' },
    quick:  { name: 'Light-footed', text: 'Can move two squares in a line. The horrors take it for a Terrier.' },
    marked: { name: 'Marked', text: 'The house knows its measure: it starts every fight revealed to the horrors.', curse: true },
  };
  const EARNABLE = ['steady', 'sense', 'quick'];

  /* ---------- Relics ---------- */
  const RELICS = {
    pallid_mask:    { name: 'A Borrowed Face', icon: 'r_mask', rarity: 'start', price: 80,
      text: 'One disguise per fight: before the fight, one of your pieces can show the horrors a false rank.', mods: { masks: 1 } },
    many_faces:     { name: 'A Second Face', icon: 'r_mask2', rarity: 'rare', price: 95,
      text: 'One more disguise per fight.', mods: { masks: 1 } },
    lantern:        { name: 'Bull’s-eye Lantern', icon: 'r_lantern', rarity: 'rare', price: 100,
      text: 'Once per fight, unshutter it on a 3×3 patch of the board and see every horror there. Doesn’t use your turn, but unshuttering it costs sanity.', mods: { lantern: 1 } },
    iron_resolve:   { name: 'Flanders Medal', icon: 'r_medal', rarity: 'rare', price: 110,
      text: 'Ties go to you: when ranks are equal, only the horror dies.', mods: { tiesWin: true } },
    silver_dagger:  { name: 'Dynamite', icon: 'r_dynamite', rarity: 'common', price: 70,
      text: 'Your Burglars also kill Tall Curators when they strike first.', mods: { assassinKillsCaptain: true } },
    dynamite:       { name: 'Chalk in the Pocket', icon: 'r_chalk', rarity: 'common', price: 60,
      text: 'Each Chalk Sign may be redrawn one square away, once per fight. The horrors will take it for something that walks.', mods: { wardsMove: true } },
    hounds_nose:    { name: 'Terrier’s Nose', icon: 'r_bone', rarity: 'common', price: 75,
      text: 'When a Terrier stops, every horror next to it is found out.', mods: { houndNose: true } },
    elder_sign:     { name: 'Lit Corners', icon: 'r_candle', rarity: 'common', price: 70,
      text: 'Candle stubs at the corners of your Chalk Signs. A horror that comes up beside one is seen by their light.', mods: { litCorners: true } },
    funds:          { name: 'Library Stipend', icon: 'r_coin', rarity: 'common', price: 50,
      text: '+12 silver after every fight you win.', run: { silverPerWin: 12 } },
    laudanum:       { name: 'Laudanum', icon: 'r_vial', rarity: 'common', price: 60,
      text: 'Recover 3 sanity after every fight you win.', run: { sanityPerWin: 3 } },
    field_glasses:  { name: 'Field Glasses', icon: 'r_glass', rarity: 'common', price: 70,
      text: 'At the start of each fight, one random horror is found out.', mods: { revealAtStart: 1 } },
    athame:         { name: 'Ratcatcher’s Bounty', icon: 'r_dagger', rarity: 'common', price: 55,
      text: 'Ambushes pay 10 more silver.', run: { ambushSilver: 10 } },
    witch_bottle:   { name: 'Witch Bottle', icon: 'r_bottle', rarity: 'common', price: 60,
      text: 'Nails, pins and a lock of hair, corked in glass. Staring costs you 2 less sanity.', run: { stareDiscount: 2 } },
    revolver:       { name: 'Service Revolver', icon: 'r_revolver', rarity: 'common', price: 60,
      text: 'Your Veteran wins tied fights.', mods: { warlordTies: true } },
    grimoire:       { name: 'Annotated Catalogue', icon: 'r_tome', rarity: 'common', price: 70,
      text: 'Your Antiquarians can study an adjacent hidden horror once per fight, as a Medium does.', mods: { sapperGaze: true } },
    telescope:      { name: 'Planchette', icon: 'r_telescope', rarity: 'common', price: 55,
      text: 'From a talking board of 1890. Your first stare in each fight costs no sanity, and your Mediums can sit with one more horror.', mods: { extraGaze: 1 }, run: { freeStare: 1 } },
    salt:           { name: 'Salt Line', icon: 'r_salt', rarity: 'common', price: 50,
      text: 'A Whisperer that reaches your Lullaby is stopped dead.', mods: { tomeWarded: true } },
    psalm:          { name: 'Hand Mirror', icon: 'r_mirror', rarity: 'common', price: 65,
      text: 'Held up, it shuts the Eye in the Wall: Eyes cannot see your pieces.', mods: { mirror: true } },
    torn_page:      { name: 'Leaf of the Forty-first Volume', icon: 'r_page', rarity: 'rare', price: 80,
      text: 'A space ruled with no title. Seeing horrors costs no sanity. But one of your pieces starts each fight exposed.', mods: { exposeOne: true }, run: { noRevealSanity: true } },
    smelling_salts: { name: 'Smelling Salts', icon: 'r_salts', rarity: 'common', price: 50,
      text: 'Lost fights cost half as much sanity.', run: { halfLossSanity: true } },
  };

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
  // How dreadful each horror is to look upon (Wrenhaven's own 'horror' figures).
  const DREAD = { captain: 5, warlord: 4, sapper: 4, martyr: 3, assassin: 3, seer: 3, runner: 3, mine: 3, banner: 0 };
  const SANITY = { max: 40, loss: 10, eliteLoss: 12, rest: 15, bossWin: 10, eye: 1 };
  // The deeper the floor, the worse it is to see them. Floors 1-2: only the Curator; 5-6: nearly everything.
  function revealCost(type, floor) {
    const ramp = floor >= 5 ? 4 : floor >= 3 ? 3 : 2;
    return Math.max(0, (DREAD[type] || 0) - 6 + ramp);
  }
  // Sanity you spend on purpose: to unshutter the Lantern, and to stare at a horror beside one of your pieces.
  const LANTERN_COST = [4, 4, 5, 5, 6, 6];
  const STARE_COST = [3, 3, 4, 4, 5, 5];
  const lanternCost = floor => LANTERN_COST[Math.min(6, Math.max(1, floor || 1)) - 1];
  const stareCost = floor => STARE_COST[Math.min(6, Math.max(1, floor || 1)) - 1];
  // The horrors keep pace with the party: an ordinary fight brings about this many movers for each of yours
  // (never fewer than the floor's own number), an elite a little more, and the masters of floors III to V
  // fill out their armies the same way.
  const SCALE = {
    fight: [0.85, 0.95, 1.05, 1.1, 1.15, 1.2],
    elite: [0.95, 1.05, 1.1, 1.15, 1.2, 1.25],
    boss:  [0, 1.05, 1.05, 1.1, 1.0, 0],
  };
  // How many movers beyond yours the horrors may ever bring, by kind of fight and floor.
  const OVER = {
    fight: [1, 1, 1, 2, 2, 2],
    elite: [1, 2, 2, 2, 2, 3],
    boss:  [1, 1, 2, 2, 2, 3],
  };
  const SILVER = { win: [14, 24], elite: [30, 40], boss: 45, ambush: 6 };
  const UNIT_PRICE = { runner: 25, assassin: 30, martyr: 30, mine: 35, seer: 40, sapper: 40, captain: 60, warlord: 100 };
  // Taking up a harder calling. Terriers stay terriers.
  const PROMOTE = { seer: 'sapper', sapper: 'captain', captain: 'warlord' };
  const PROMOTE_PRICE = 40;

  /* ---------- The six floors ---------- */
  const ACTS = [
    { n: 1, name: 'The Marrow Collection', board: 'f1', movers: { fight: 5, elite: 6 }, mines: 1,
      intro: 'The old service stair lets you down into the lower stacks of the town library. Tall shelving runs off in aisles under a low ceiling, and the air smells of old paper and dust. Not a spine on the shelves is lettered.' },
    { n: 2, name: 'The Bindery', board: 'f2', movers: { fight: 6, elite: 7 }, mines: 1,
      intro: 'The workshop under the stacks, where the library bound its own books until the bindery was closed, thirty years since. The smell of hot glue meets you on the bottom step, and the glue-pots on the bench are warm to the hand.' },
    { n: 3, name: 'The Drowned Chapel', board: 'f3', movers: { fight: 6, elite: 8 }, mines: 2,
      intro: 'A chapel of which no deed or parish record makes mention. Seawater stands shin-deep in the aisles, though the bay is a mile off, and somewhere in the nave the singing has not left off. An eye is set in the font’s stone, and open.' },
    { n: 4, name: 'The Salt Catacombs', board: 'f4', movers: { fight: 7, elite: 9 }, mines: 2,
      intro: 'Passages cut through the rock salt and lined on both hands with niches. In every niche is a skull, and every skull has been set with its face to the floor, as one listens at a door. The walls watch the narrow ways.' },
    { n: 5, name: 'The Tide Engine', board: 'f5', movers: { fight: 9, elite: 10 }, mines: 2,
      intro: 'Iron bellows, each the size of a house, rise and fall in the dark, with no furnace under them and no engine to drive them. A brass gauge is graduated in years. The needle stands a hair short of the red.' },
    { n: 6, name: 'The Sleeper’s Vault', board: 'f6', movers: { fight: 10, elite: 11 }, mines: 3,
      intro: 'The foot of the last stair. The air is blood-warm, and it moves in and out of the passage slowly, as it would at the lips of a sleeper. It is only a sleeper, and Wrenhaven is what it dreams.' },
  ];

  const ENCOUNTERS = [
    { act: 1, name: 'The Lower Stacks', text: 'Slow, even footsteps, the tread of one who has never had cause to hurry.', bias: { captain: 2 } },
    { act: 1, name: 'The Reading Room', text: 'Candles burn on the long tables, and something pale beats at the ceiling.', bias: { runner: 3 } },
    { act: 1, name: 'The Card Catalogue', text: 'A drawer for every family in the town. Something is listening at yours.', bias: { seer: 2 } },
    { act: 1, name: 'The East Wing', text: 'The wing is longer than it was this morning. Your name is spoken, in an ordinary voice.', bias: { assassin: 2 } },
    { act: 2, name: 'The Glue Pots', text: 'A glue pot ticks as it cools. Grey dust sifts down from wings.', bias: { runner: 3 } },
    { act: 2, name: 'The Drying Hides', text: 'Hides hang to dry, some with the hair on. The shadows in the corners thicken.', bias: { sapper: 3 } },
    { act: 2, name: 'The Paper Press', text: 'The press is warm, and inked. Something with stitched eyes holds its breath.', bias: { seer: 3 } },
    { act: 2, name: 'The Finishing Room', text: 'Gold leaf stirs in its book, though there is no draught.', bias: { assassin: 2, captain: 1 } },
    { act: 3, name: 'The Flooded Aisle', text: 'A heavy body drags through water. "Come down to the water," it says.', bias: { martyr: 4 } },
    { act: 3, name: 'The Hymn Board', text: 'Pages are turned all together, as at the giving out of a psalm.', bias: { martyr: 2, assassin: 2 } },
    { act: 3, name: 'The Vestry', text: 'Snuffed wax, and wings at the candle-box.', bias: { runner: 2, seer: 1 } },
    { act: 4, name: 'The Ossuary', text: 'A loose bone rolls down the salt and clicks against a wall. Something clicks its tongue in answer.', bias: { seer: 3 } },
    { act: 4, name: 'The Brine Seep', text: 'Brine ticks in the dark, one drop at a time, on stone.', bias: { martyr: 3 } },
    { act: 4, name: 'The Narrow Gallery', text: 'Claws on salt, and then on nothing.', bias: { sapper: 3 } },
    { act: 5, name: 'The Bellows', text: 'Something very heavy sets its foot down, and the grating answers.', bias: { warlord: 1, captain: 1 } },
    { act: 5, name: 'The Gauge Room', text: 'ELEVEN YEARS, ELEVEN YEARS, ELEVEN, scratched in the paint.', bias: { seer: 2, assassin: 2 } },
    { act: 5, name: 'The Grating', text: 'Warm air rises through the iron. The corners are full of breath.', bias: { sapper: 3, runner: 1 } },
    { act: 6, name: 'The Ribbed Passage', text: 'A floorboard gives under a step that is not yours, in a room that is not here.', bias: { captain: 2, sapper: 2 } },
    { act: 6, name: 'The Mirror Pool', text: 'Black water, flat as slate. Your reflection is there before you, looking up.', bias: { martyr: 2, assassin: 2 } },
    { act: 6, name: 'The Warm Silt', text: 'Somewhere close, a clock you once owned strikes the half.', bias: { warlord: 1, seer: 2 } },
  ];
  const ELITES = [
    { act: 1, name: 'The Curator’s Desk', text: 'A tall figure turns the leaf of a book it is not holding, and raises its head to you.', bias: { captain: 3 } },
    { act: 1, name: 'The Locked Case', text: 'Behind the glass, a lead casket crusted with barnacle. Something very large stands guard.', bias: { warlord: 1, captain: 1 } },
    { act: 2, name: 'The Binder’s Bench', text: 'Work left half done, on leather finer in the grain than any calf.', bias: { sapper: 3, captain: 1 } },
    { act: 2, name: 'The Order Book', text: 'One volume a year, since 1801, for delivery at a high tide.', bias: { assassin: 2, seer: 2 } },
    { act: 3, name: 'The Choir Stalls', text: '"Sing with us," says a voice you know, through a throat full of water.', bias: { martyr: 5 } },
    { act: 3, name: 'The Pulpit', text: 'A tide table is cut into the back of a pew. It takes no account of the moon.', bias: { captain: 2, assassin: 2 } },
    { act: 4, name: 'The Roll of Members', text: 'THE CONGREGATION OF THE QUIET TIDE. The roll runs down the wall and across the floor.', bias: { seer: 3, martyr: 2 } },
    { act: 4, name: 'The Deep Gallery', text: 'The air moves against your face, cold, as from a door opened below.', bias: { sapper: 3, warlord: 1 } },
    { act: 5, name: 'The Furnace With No Fire', text: 'The salt of the fourth floor, the furnace of the fifth: an athanor that was never lit.', bias: { warlord: 1, captain: 2 } },
    { act: 5, name: 'The Great Valve', text: 'A wheel-valve the size of a cartwheel, stencilled DO NOT CLOSE.', bias: { sapper: 3, assassin: 2 } },
    { act: 6, name: 'The Lips of the Sleeper', text: 'The passage breathes out, slowly, and smells of a sickroom.', bias: { warlord: 1, captain: 2, martyr: 2 } },
    { act: 6, name: 'Obadiah’s Wall', text: 'A man has grown into the wall here, and his lips are moving.', bias: { seer: 2, assassin: 2, captain: 1 } },
  ];

  /* The masters of the floors. Each has a twist the fight is built around. */
  const BOSSES = {
    curator: { act: 1, name: 'The Tall Curator', sprite: 'b_curator',
      text: 'It keeps every shelf in order, and its Volume is walled in with Counterfeits. Bring an Antiquarian, who knows a forgery.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 1, seer: 1, assassin: 1, mine: 2, banner: 1 }), wall: true },
    restorer: { act: 2, name: 'The Restorer', sprite: 'b_restorer',
      text: 'A brass thing that mends what breaks. Every fifth turn it rebinds one fallen horror and sets it back, face down, among its own.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 2, seer: 1, assassin: 1, mine: 1, banner: 1 }),
      twists: [{ kind: 'mend', every: 5 }] },
    vigil: { act: 3, name: 'The Vigil', sprite: 'b_vigil',
      text: 'It calls its singers. Every fourth turn the hymn finds one of your hidden pieces, and the horrors learn what it is.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 1, seer: 1, assassin: 2, martyr: 4, mine: 2, banner: 1 }),
      twists: [{ kind: 'vigil', every: 4 }] },
    mourner: { act: 4, name: 'The Mourner', sprite: 'b_mourner',
      text: 'She cannot see or hear. She feels grief: every time you lose sanity, she learns what one of your hidden pieces is.',
      army: () => ({ warlord: 1, captain: 2, sapper: 2, runner: 1, seer: 2, assassin: 1, martyr: 1, mine: 2, banner: 1 }), grief: true },
    climber: { act: 5, name: 'The Climber', sprite: 'b_climber',
      text: 'It is going up, to the town, a floor at a time. Take its Volume within 35 turns, or it reaches the stair and you lose.',
      army: () => ({ warlord: 2, captain: 2, sapper: 3, runner: 3, seer: 1, assassin: 2, martyr: 2, mine: 2, banner: 1 }),
      twists: [{ kind: 'timer' }], maxTurns: 35 },
    sleeper: { act: 6, name: 'The Sleeper', sprite: 'b_sleeper',
      text: 'Wrenhaven is what it dreams. It dreams your party back at you, piece for piece and two more. Every third turn the dream shifts, and every fourth it dreams one of your pieces true.',
      army: (fielded) => {
        const a = Object.assign({}, fielded);
        a.captain = (a.captain || 0) + 1;
        a.sapper = (a.sapper || 0) + 1;
        a.banner = 1; a.mine = Math.max(2, a.mine || 0);
        return a;
      },
      twists: [{ kind: 'shuffle', every: 3 }, { kind: 'vigil', every: 4 }] },
  };
  // Each floor has two masters; a descent meets one of them, dealt when it sets out.
  Object.assign(BOSSES, {
    watchman: { act: 1, name: 'The Watchman', sprite: 'b_watchman', alt: true,
      text: 'It keeps the stacks at night with a lamp on a pole. Every fifth turn the lamp goes round, and whatever of yours stands in its light is seen.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 2, seer: 1, assassin: 1, mine: 2, banner: 1 }),
      twists: [{ kind: 'lamp', every: 5 }] },
    lodger: { act: 2, name: 'The Lodger', sprite: 'b_lodger', alt: true,
      text: 'It has taken a room over the bindery and will not be put out. Its Volume is walled in with Counterfeits, and every fifth turn it moves its things about.',
      army: () => ({ warlord: 1, captain: 1, sapper: 2, runner: 1, seer: 1, assassin: 1, mine: 2, banner: 1 }), wall: true,
      twists: [{ kind: 'shuffle', every: 5 }] },
    follower: { act: 3, name: 'The Follower', sprite: 'b_follower', alt: true,
      text: 'It walks where you have walked, a step behind. Every third turn the horrors learn which of your pieces moved last.',
      army: () => ({ warlord: 1, captain: 2, sapper: 1, runner: 2, seer: 1, assassin: 2, martyr: 1, mine: 2, banner: 1 }),
      twists: [{ kind: 'follow', every: 3 }] },
    unpicker: { act: 4, name: 'The Unpicker', sprite: 'b_unpicker', alt: true,
      text: 'It unpicks what was sewn and sews it again. Every fifth turn one of your hidden pieces comes undone before the horrors, and one of its fallen is stitched up and set back.',
      army: () => ({ warlord: 1, captain: 2, sapper: 2, runner: 1, seer: 2, assassin: 1, martyr: 1, mine: 2, banner: 1 }),
      twists: [{ kind: 'vigil', every: 5 }, { kind: 'mend', every: 5 }] },
    mothmother: { act: 5, name: 'The Moth-Mother', sprite: 'b_mothmother', alt: true,
      text: 'Her children come to any light. Each time you stare or unshutter the Lantern, one of your hidden pieces is found out, and every third turn the moths go round with a lamp of their own.',
      army: () => ({ warlord: 2, captain: 2, sapper: 2, runner: 5, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 }), moths: true,
      twists: [{ kind: 'lamp', every: 3 }] },
    mare: { act: 6, name: 'The Mare', sprite: 'b_mare', alt: true,
      text: 'It sits on the Sleeper’s chest and rides its dream. It dreams your party back at you, piece for piece and one more; it feels every loss of your sanity and learns one of your pieces by it; and every fourth turn the dream shifts.',
      army: (fielded) => {
        const a = Object.assign({}, fielded);
        a.captain = (a.captain || 0) + 1;
        a.banner = 1; a.mine = Math.max(2, a.mine || 0);
        return a;
      }, grief: true,
      twists: [{ kind: 'shuffle', every: 4 }] },
  });
  const BOSS_BY_ACT = { 1: 'curator', 2: 'restorer', 3: 'vigil', 4: 'mourner', 5: 'climber', 6: 'sleeper' };
  const BOSS_POOL = { 1: ['curator', 'watchman'], 2: ['restorer', 'lodger'], 3: ['vigil', 'follower'], 4: ['mourner', 'unpicker'], 5: ['climber', 'mothmother'], 6: ['sleeper', 'mare'] };

  /* The horrors' tells: each kind moves with one of three sounds, dealt fresh for every descent.
   * You learn which kind makes which sound by seeing one that you heard move. */
  const SOUNDS = { drag: 'a wet drag', scratch: 'a dry scratching', hush: 'no sound at all' };
  const SOUND_KINDS = ['warlord', 'captain', 'sapper', 'runner', 'seer', 'assassin', 'martyr'];
  function dealSounds(rng) {
    const kinds = SOUND_KINDS.slice();
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
    const ids = Object.keys(SOUNDS), out = {};
    kinds.forEach((k, i) => { out[k] = ids[i % ids.length]; });
    return out;
  }

  /* Depth: each return from the Vault opens a harder descent, one more rule against you each time. */
  const DEPTHS = [
    'The horrors bring one more mover to every fight.',
    'Rest sites restore 10 sanity, not 15.',
    'The masters’ twists come a turn sooner, and the Climber gives you 3 turns fewer.',
    'You go down with 6 less sanity, and every lost fight costs 3 more.',
    'Every piece that falls is lost for good.',
  ];

  // Where each horror is found: the Curators in the stacks, the Drowned in the chapel, and so on.
  const MOVER_WEIGHTS = {
    1: { warlord: 0, captain: 1.6, sapper: 1.2, runner: 2.6, seer: 2, assassin: 2, martyr: 0.6 },
    2: { warlord: 0, captain: 1.6, sapper: 2.4, runner: 2.4, seer: 2.2, assassin: 1.6, martyr: 0.8 },
    3: { warlord: 0, captain: 1.8, sapper: 1.6, runner: 1.6, seer: 1.6, assassin: 2, martyr: 3.2 },
    4: { warlord: 0.2, captain: 2, sapper: 2.4, runner: 1.4, seer: 2.6, assassin: 1.6, martyr: 2 },
    5: { warlord: 0.4, captain: 2.4, sapper: 2.6, runner: 2, seer: 1.6, assassin: 1.6, martyr: 1.4 },
    6: { warlord: 0.5, captain: 2.8, sapper: 2.4, runner: 1.8, seer: 2, assassin: 2, martyr: 2 },
  };

  /* Build an enemy army for an encounter. Always one Cyclops and one Volume. */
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

  /* ---------- Starting parties ---------- */
  const STARTS = {
    library: { name: 'The Library Party', unlock: null,
      text: 'Townsfolk who answered the curator’s note: a Veteran, a Cultist who left the Order, an Antiquarian, two Terriers, a Burglar, and chalk for one sign.',
      units: ['warlord', 'captain', 'sapper', 'runner', 'runner', 'assassin', 'mine'], relics: ['pallid_mask'], silver: 40, sanity: 40 },
    order: { name: 'The Order’s Defectors', unlock: 'deep',
      text: 'Hearers and Binders who walked out of the Order. Two faces to borrow, a Medium and a Congregant, but little silver and less nerve.',
      units: ['warlord', 'captain', 'sapper', 'seer', 'runner', 'martyr', 'mine'], relics: ['pallid_mask', 'many_faces'], silver: 20, sanity: 36 },
    kennel: { name: 'The Ratcatcher’s Kennel', unlock: 'win',
      text: 'Three terriers who can smell out a horror, and the men who keep them. No Cultist.',
      units: ['warlord', 'sapper', 'runner', 'runner', 'runner', 'assassin', 'mine'], relics: ['pallid_mask', 'hounds_nose'], silver: 40, sanity: 40 },
  };

  const RECRUIT_WEIGHTS = {
    1: { runner: 3, assassin: 2, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.6 },
    2: { runner: 2.6, assassin: 1.8, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.9 },
    3: { runner: 2.4, assassin: 1.6, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.1, warlord: 0.15 },
    4: { runner: 2.2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.3, warlord: 0.25 },
    5: { runner: 2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.5, warlord: 0.35 },
    6: { runner: 2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 1.6, warlord: 0.45 },
  };

  /* ---------- Events ----------
   * Each option: { label, hint, when?(run, R), apply(run, R) -> result text }. R is the Run API. */
  const EVENTS = [
    { id: 'catalogue', title: 'The Card Catalogue',
      text: 'Some hundreds of small drawers, each ticketed with the surname of a family in the town. Yours is among them, in the same hand as the rest.',
      options: [
        { label: 'Open your family’s drawer', hint: 'Lose 6 sanity, gain a relic', apply: (run, R) => { R.sanity(run, -6); const id = R.giveRandomRelic(run, 'common'); return `Inside, on a card in your own hand, a note of something you have not yet done. Behind the cards: ${R.relicName(id)}.`; } },
        { label: 'Leave it shut', hint: 'Nothing happens', apply: () => 'You leave it. You hear the drawer slide open behind you, and shut again.' },
      ] },
    { id: 'font', title: 'A Face in the Font',
      text: 'A stone font, brim-full of seawater that lies without a tremor. The face in it follows yours a little late, and it is offering you another.',
      options: [
        { label: 'Drop 35 silver in the water', hint: 'Gain A Second Face', when: run => run.silver >= 35 && run.relics.indexOf('many_faces') < 0,
          apply: (run, R) => { R.silver(run, -35); R.giveRelic(run, 'many_faces'); return 'The coins go down without a sound. The face you lift out is warm, as if someone had just taken it off.'; } },
        { label: 'Turn away', hint: 'Nothing happens', apply: () => 'When you look back, the face in the water is still looking at where you were.' },
      ] },
    { id: 'orderbook', title: 'The Order Book',
      text: 'An order book from the bindery. In every year since 1801 it has made up one volume to the account of "the Below", for delivery at a high tide. One of your Antiquarians wants to read it.',
      options: [
        { label: 'Read it', hint: run => run.relics.indexOf('grimoire') < 0 ? 'Lose 8 sanity, gain the Annotated Catalogue' : 'Lose 8 sanity, an Antiquarian takes up the Cultist’s calling',
          when: run => run.army.some(u => u.type === 'sapper'),
          apply: (run, R) => { R.sanity(run, -8); if (run.relics.indexOf('grimoire') < 0) { R.giveRelic(run, 'grimoire'); return 'Their notes in the margins will be useful. Their handwriting has changed.'; } const u = run.army.find(x => x.type === 'sapper'); u.type = 'captain'; return `${u.name} reads until the tide turns, and ties a cord at the wrist.`; } },
        { label: 'Burn it', hint: 'Recover 6 sanity', apply: (run, R) => { R.sanity(run, 6); return 'It burns slowly, page by page, as if it had time. You sleep well, after.'; } },
      ] },
    { id: 'congregant', title: 'A Woman on the Stair',
      text: 'A woman in Sunday black sits on the stair, humming. "We listen, that it need not speak," she says. "We go down singing, that the town may stay."',
      options: [
        { label: 'Take her with you', hint: 'A Congregant joins you', apply: (run, R) => { const u = R.addUnit(run, 'martyr'); return `${u.name} takes your arm, and does not stop humming.`; } },
        { label: 'Send her up to the town', hint: 'Recover 3 sanity', apply: (run, R) => { R.sanity(run, 3); return 'She goes up without a word. The humming goes up with her, a long way.'; } },
      ] },
    { id: 'niche', title: 'The Empty Niche',
      text: 'A niche cut in the salt, and no skull in it. It has been made to your measure, and you are surprised how much you wish to lie down.',
      options: [
        { label: 'Lie down a while', hint: 'Recover 12 sanity, but one piece becomes Marked', apply: (run, R) => { R.sanity(run, 12); const u = R.randomUnit(run, x => x.quirks.indexOf('marked') < 0); if (u) { u.quirks.push('marked'); return `You wake rested. ${u.name} has been measured too, and the house remembers.`; } return 'You wake rested.'; } },
        { label: 'Take the coins left in it', hint: 'Gain 45 silver, lose 6 sanity', apply: (run, R) => { R.silver(run, 45); R.sanity(run, -6); return 'Obols, for the ferry. Whoever left them meant to come back.'; } },
        { label: 'Walk on', hint: 'Nothing happens', apply: () => 'You do not look back at it. That is a kind of courage.' },
      ] },
    { id: 'rival', title: 'The Other Party’s Camp',
      text: 'Another party came down before you. Their lamps are still lit, their bedrolls laid out, their tea cold in the cups. They are not here.',
      options: [
        { label: 'Take their supplies', hint: 'Gain 25 silver', apply: (run, R) => { R.silver(run, 25); return 'Tinned beef, lamp oil, and a little money in a tobacco tin.'; } },
        { label: 'Search the bedrolls', hint: 'Even odds: a relic, or lose 8 sanity', apply: (run, R) => {
          if (R.rand(run) < 0.5) { const id = R.giveRandomRelic(run, 'common'); return `Under a pillow: ${R.relicName(id)}.`; }
          R.sanity(run, -8); return 'One of the bedrolls is not empty after all.'; } },
      ] },
    { id: 'kennel', title: 'The Kennel Door',
      text: 'A low door, scratched pale at the bottom by claws. There is a gap under it, and something on the other side is listening. One of your Terriers will not leave it alone.',
      when: run => run.army.some(u => u.type === 'runner'),
      options: [
        { label: 'Open it', hint: 'Lose 5 sanity; the Terrier learns something', apply: (run, R) => { R.sanity(run, -5); const u = run.army.find(x => x.type === 'runner'); const q = R.giveQuirk(run, u); return q ? `You find ${u.name} at dawn, standing over something that was all corners. It has learned: ${R.quirkName(q)}.` : `You find ${u.name} at dawn, shaking but whole.`; } },
        { label: 'Leave it shut', hint: 'The Terrier slips under the door and is gone', apply: (run, R) => { const u = run.army.find(x => x.type === 'runner'); R.removeUnit(run, u.uid); return `${u.name} is under the door before you can catch the collar. It does not come back.`; } },
      ] },
    { id: 'hearer', title: 'The Order’s Hearer',
      text: 'A young man in a plain coat, a Hearer by the look of him, holds out a leaf sewn into nothing. "The Order has no use for it," he says. "It is from the forty-first."',
      options: [
        { label: 'Take the leaf', hint: 'Gain the Leaf of the Forty-first Volume', when: run => run.relics.indexOf('torn_page') < 0,
          apply: (run, R) => { R.giveRelic(run, 'torn_page'); return 'You understand the horrors a little better now. They understand you, too.'; } },
        { label: 'Decline', hint: 'Recover 2 sanity', apply: (run, R) => { R.sanity(run, 2); return 'He seems disappointed, in a patient way, as if he will ask again on a lower floor.'; } },
      ] },
    { id: 'defector', title: 'A Binder in the Dark',
      text: 'A man in a plum-black robe, a Binder by the cord at his wrist, wants to come down with you. He wants paying first. "The Order pays in years," he says. "I would rather silver."',
      options: [
        { label: 'Pay 40 silver', hint: 'A Cultist joins you', when: run => run.silver >= 40, apply: (run, R) => { R.silver(run, -40); const u = R.addUnit(run, 'captain'); return `${u.name} counts the coins twice, and falls in behind you.`; } },
        { label: 'Walk past', hint: 'Nothing happens', apply: () => 'He watches you go, and then, after a while, follows at a distance.' },
      ] },
    { id: 'mirrorpool', title: 'The Mirror Pool',
      text: 'Black water, lying flat as slate. When you lean over it your reflection is there before you, looking up. In its hand is a small mirror.',
      options: [
        { label: 'Reach in and take it', hint: 'Lose 4 sanity, gain the Hand Mirror', when: run => run.relics.indexOf('psalm') < 0,
          apply: (run, R) => { R.sanity(run, -4); R.giveRelic(run, 'psalm'); return 'The water is warm. Your reflection lets go of the mirror a moment after you take it.'; } },
        { label: 'Cover the pool with your coat', hint: 'Recover 4 sanity', apply: (run, R) => { R.sanity(run, 4); return 'Under the coat, something taps twice on the underside of the water.'; } },
      ] },
  ];

  return {
    NAMES, MARKS, name, short, plural, label, BLURBS, unitName, QUIRKS, EARNABLE, RELICS, relicEffects,
    SANITY, DREAD, revealCost, lanternCost, stareCost, SCALE, OVER, MOVER_WEIGHTS, SILVER, UNIT_PRICE, PROMOTE, PROMOTE_PRICE, ACTS, ENCOUNTERS, ELITES, BOSSES, BOSS_BY_ACT, BOSS_POOL, SOUNDS, SOUND_KINDS, dealSounds, DEPTHS,
    enemyArmy, STARTS, RECRUIT_WEIGHTS, EVENTS,
  };
});
