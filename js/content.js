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
    player: { warlord: 'Veteran', captain: 'Cultist', colonel: 'Constable', major: 'Sexton', sapper: 'Antiquarian', runner: 'Terrier', seer: 'Medium',
              assassin: 'Burglar', martyr: 'Congregant', mine: 'Chalk Sign', banner: 'Lullaby' },
    enemy:  { warlord: 'Cyclops', captain: 'Tall Curator', colonel: 'Hive', major: 'Sitter', sapper: 'Hound of the Angles', runner: 'Lamp-Moth', seer: 'Listener',
              assassin: 'Whisperer', martyr: 'Drowned', mine: 'Counterfeit', banner: 'Volume' },
  };
  // Short forms, for tight places and running text.
  const SHORT = { 'Hound of the Angles': 'Hound', 'Tall Curator': 'Curator' };
  const PLURAL = { 'Canary': 'Canaries', 'Arm of the Tide': 'Arms of the Tide', 'Clockwork Man': 'Clockwork Men', 'Torpedo': 'Torpedoes', 'Navvy': 'Navvies', 'Crazed': 'Crazed', 'Cyclops': 'Cyclopes', 'Drowned': 'Drowned', 'Hound of the Angles': 'Hounds of the Angles', 'Tall Curator': 'Tall Curators', 'Lullaby': 'Lullabies' };
  // One letter per type, for pencil marks (ranks repeat, so numbers can't tell types apart).
  const MARKS = {
    player: { warlord: 'V', captain: 'C', colonel: 'N', major: 'X', sapper: 'A', runner: 'T', seer: 'M', assassin: 'B', martyr: 'G', mine: 'S', banner: 'L' },
    enemy:  { warlord: 'O', captain: 'C', colonel: 'I', major: 'S', sapper: 'H', runner: 'M', seer: 'L', assassin: 'W', martyr: 'D', mine: 'X', banner: 'V' },
  };
  function name(side, type) { return NAMES[side][type]; }
  function short(side, type) { const n = NAMES[side][type]; return SHORT[n] || n; }
  function plural(side, type) { const n = NAMES[side][type]; return PLURAL[n] || (/man$/.test(n) ? n.slice(0, -3) + 'men' : n + 's'); }
  function label(side, type) {
    const i = Engine.INFO[type];
    return i.mover ? `${NAMES[side][type]} (${i.rank})` : NAMES[side][type];
  }

  /* What a piece does, in rules and nothing else: how it moves, what it beats, and its one exception. */
  /* What a piece does, in rules and nothing else. `mods` are the rule changes in force for each side,
   * { player, enemy } as a fight carries them (party doctrine and relics); without them, the current party's. */
  const QUIRK_RULE = {
    signaller: (n, y) => `Signaller: when it falls to ${y ? 'a horror' : 'a piece of yours'} (not a trap), ${y ? 'you learn' : 'the horrors learn'} which hidden ${y ? 'horrors' : 'pieces of yours'} beside its killer outrank the killer${n > 1 ? `, to ${countWord(n)} squares away` : ''}.`,
    decoy: (n, y) => `Decoy: starts disguised as one of ${y ? 'your' : 'their'} movers, free of the disguise count${n > 1 ? `, and gives ${countWord(n - 1)} more free disguises` : ''}.`,
    recruiter: (n, y) => `Recruiter: ${timesCap(n)} a fight, when it destroys ${y ? 'a horror' : 'a piece of yours'}, the lowest fallen runner or seer of ${y ? 'yours' : 'theirs'} stands up again, revealed, on ${y ? 'your' : 'its'} back row.`,
    cartographer: (n, y) => `Cartographer: when it clears a trap, ${y ? 'you learn' : 'the horrors learn'} how many traps are left in that row${n > 1 ? ' and the row behind it' : ''}.`,
    mason: (n, y) => `Mason: ${timesCap(n)} a fight, instead of moving, it may raise or clear one barricade beside it. It is revealed.`,
    bodyguard: (n, y) => `Bodyguard: ${timesCap(n)} a fight, while revealed, when ${y ? 'a horror' : 'a piece of yours'} attacks a hidden piece of ${y ? 'yours' : 'theirs'} beside it, it steps in and fights instead.`,
    warden: (n, y) => `Warden: when it destroys ${y ? 'a horror' : 'a piece of yours'} that attacked it, ${y ? 'you learn' : 'the horrors learn'} which hidden ${y ? 'horrors' : 'pieces of yours'} near where it came from are rank 4 or higher${n > 1 ? `, to ${countWord(n)} squares away` : ''}.`,
  };
  function rules(side, type, mods, quirks) {
    const them = side === 'player' ? 'enemy' : 'player';
    const I = Engine.INFO[type], N = t => label(them, t);
    const yours = side === 'player';
    const party_ = (STARTS[party] && STARTS[party].mods) || {};
    const MP = (mods && mods.player) || party_;   // your side's rule changes
    const ME = (mods && mods.enemy) || {};         // the horrors' (a master's doctrine)
    const MS = yours ? MP : ME;                    // this piece's side's
    const MO = yours ? ME : MP;                    // the other side's
    if (type === 'banner') return ['Never moves.', yours ? 'If the horrors take it, you lose the fight.' : 'Take it and you win the fight.']
      .concat(MS.saltCircle ? [`Salt Circle: once a fight, the first ${yours ? 'horror' : 'piece of yours'} to attack it is destroyed, unless it is a 3${MS.wardsHold ? ' (with St. Wren’s Candle Stubs, a 3 too)' : ', which takes it as usual'}. The attack reveals it, for good.`] : [])
      .concat(MS.elasticDefense ? [`The False-Bottomed Valise: once a fight, while it is hidden, it may trade places, unseen, with an unmoved hidden piece of ${yours ? 'yours' : 'theirs'} within two squares.`] : []);
    if (type === 'mine') return [MS.walkingWards || (yours && MP.wardsMove) || quirks?.includes('dropGrate') || quirks?.includes('creeping') ? 'Moves only as the rule below says.' : 'Never moves.', yours && MP.wardsHold ? 'Destroys any piece that attacks it, a Hound of the Angles too.'
      : `Destroys any piece that attacks it, except ${articleOf(N('sapper'))} ${N('sapper')}, which clears it safely.`]
      .concat(MS.walkingWards ? [`The Gull Row Wards: it moves as a runner does, one square or any distance in a clear straight line, as often as ${yours ? 'you like' : 'they like'}. It never attacks. Any piece of ${yours ? 'yours' : 'theirs'} that has moved may be one.`]
        : yours && MP.wardsMove ? ['The Pedlar’s Barrow: it may be moved one square at a time, as often as you like. It never attacks.'] : [])
      .concat(MS.tripwire ? [`The Gamekeeper’s Tripwire: when it destroys an attacker, ${yours ? 'you learn which hidden horrors' : 'the horrors learn which hidden pieces of yours'} beside the attacker’s square are rank 4 or higher.`] : [])
      .concat(MS.falseColors ? [`The Wreckers’ False Light: it may wear any face, free of ${yours ? 'your' : 'their'} disguise count, and one may wear the ${yours ? 'Lullaby' : 'Volume'}’s. Any face ${yours ? 'of yours the horrors see' : 'of theirs you see'} as the fight starts may be one.`] : [])
      .concat(MS.coveredPit ? [`The Coal-Hole Cover: once a fight, when it destroys an attacker, on ${yours ? 'your' : 'their'} next turn it may trade places, unseen, with an unmoved hidden piece beside it.`] : []);
    const out = [];
    const dog = MS.pack && MS.pack.indexOf(type) >= 0;
    const its = yours ? 'your' : 'its';
    const r = I.rank;
    const light = MS.lightFeet && (r === 1 || type === 'sapper');
    out.push(I.far ? 'Moves any distance in a straight line, and can attack at the end of the run.' : dog || light || (r === 1 && MS.softShoes) ? 'Moves one or two squares in a line: up, down, left or right.' : 'Moves one square: up, down, left or right.');
    const below = r > 1 ? (r === 2 ? 'rank 1' : `ranks ${r - 1} and below`) : null;
    const tieRule = M => M.tiesWin || (type === 'warlord' && M.warlordTies) || (type === 'captain' && M.captainTies);
    const winsTies = tieRule(MS), losesTies = tieRule(MO);
    const tie = winsTies && losesTies ? `Ties with a ${r}: both fall (both sides win ties).` : winsTies ? `Wins against a ${r}.` : losesTies ? `Loses to a ${r} as well.` : `Ties with a ${r}: both fall.`;
    const TOP = Engine.TOP_RANK;
    const standardOverrides = !!MS.gildedStandard !== !!MO.gildedStandard;
    if (MS.gildedStandard || MO.gildedStandard) {
      const own = Engine.copies(MS, 'gildedStandard'), foe = Engine.copies(MO, 'gildedStandard');
      if (own) out.push(`The Old Post’s Standard: fights ${own === 1 ? 'one rank' : own + ' ranks'} higher.`);
      if (foe) out.push(`The opposing Old Post’s Standard raises each opposing mover by ${foe === 1 ? 'one rank' : foe + ' ranks'}.`);
      if (standardOverrides) out.push(own ? 'Loses ties, even with a rule that normally wins them.' : 'Wins ties against the side holding the Standard.');
    } else if (r === TOP) out.push(`Beats every rank below ${TOP}. ${tie}`);
    else out.push(`${below ? `Beats ${below}. ` : ''}${tie} Loses to ${r === TOP - 1 ? `a ${TOP}` : `rank ${r + 1} and above`}.`);
    if (type === 'warlord') out.push(MS.engineFive ? `${yours ? 'A machine: n' : 'N'}o 1 can destroy it, by attacking it or by falling to it. It moves only on odd-numbered turns, unless nothing of ${yours ? 'yours' : 'theirs'} but a ${yours ? Engine.TOP_RANK : name('enemy', 'warlord')} can move.` : `But ${articleOf(N('assassin'))} ${N('assassin')} that attacks it first destroys it.`);
    if (MS.engines && MS.engines.indexOf(type) >= 0 && type !== 'warlord') out.push(`${yours ? 'An engine: n' : 'N'}o 1 can destroy it, and a martyr does not take it down. It moves only on odd-numbered turns, unless nothing else of ${yours ? 'yours' : 'theirs'} can move.`);
    if (type === 'captain' && MO.assassinKillsCaptain) out.push(`But ${articleOf(N('assassin'))} ${N('assassin')} that attacks it first destroys it.`);
    if (type === 'assassin') out.push(MO.engineFive ? `It cannot hurt ${yours ? 'their' : 'your'} ${N('warlord')}: there is no eye to put out.` : `Attacking first, it destroys the ${N('warlord')}.`);
    if (type === 'assassin' && MS.assassinKillsCaptain) out.push(`Attacking first, it destroys ${articleOf(N('captain'))} ${N('captain')} too.`);
    if (type === 'sapper') out.push(yours || !MP.wardsHold ? `Clears ${articleOf(N('mine'))} ${N('mine')} safely. Every other piece that attacks one is destroyed.` : `Your traps hold it too.`);
    if (type === 'martyr') out.push(MO.engineFive ? `Whatever destroys it is destroyed too, except ${yours ? 'their' : 'your'} ${N('warlord')}.` : 'Whatever destroys it is destroyed too.');
    if (type === 'seer') out.push(MS.planchette ? `${yours ? 'With the Planchette, e' : 'E'}very attack of its that would lose draws back instead. Both pieces are still revealed.`
      : `${MS.extraWithdraw ? (MS.extraWithdraw === 1 ? 'Twice' : `${MS.extraWithdraw + 1} times`) + ' a fight' : 'Once a fight'}, if its attack would lose, it draws back instead. Both pieces are still revealed.`);
    if (type === 'sapper' && MS.catalogue) out.push(`${yours ? 'With the Annotated Catalogue, e' : 'E'}very attack of its that would lose draws back instead. Both pieces are still revealed.`);
    else if (type === 'sapper' && MS.sapperWithdraw) out.push('Once a fight, if its attack would lose, it draws back instead.');
    if (yours && MS.lanternBack) out.push(`Bull’s-eye Lantern: if its attack would lose, it draws back instead. The first draw-back each fight is free; each after it costs ${LANTERN_SANITY} sanity.`);
    if (!yours && MS.anyWithdraw) out.push(`${MS.anyWithdraw === 1 ? 'Once' : MS.anyWithdraw === 2 ? 'Twice' : MS.anyWithdraw + ' times'} a fight, shared by all the horrors (and besides a Listener’s own), an attack that would lose draws back instead.`);
    if (MS.formation && !standardOverrides) out.push(`Wins tied fights when another of ${its} pieces stands beside it, unless the other piece wins ties too.`);
    if (MO.formation && !standardOverrides) out.push(`Loses tied fights to ${yours ? 'a horror' : 'a piece of yours'} with another of ${yours ? 'its' : 'yours'} beside it, unless it wins ties too.`);
    if (dog && !standardOverrides) out.push(yours ? 'Wins tied fights when it attacks beside another of your dogs.' : `Wins tied fights when it attacks beside another of its ${MS.pack.map(t => plural('enemy', t)).join(' or ')}.`);
    if (MS.tunnel) out.push('Can tunnel under one square of shelving, water or rock (never an Eye) to the open square beyond.');
    if (yours && MS.underdogs && (r === 1 || r === 2)) out.push('Underdogs: attacking a horror that another of your pieces already stands beside, it fights as one rank higher.');
    if (!yours && MP.holdDown && I.mover) out.push('Held down: with two or more of your pieces beside it, it cannot step away; it may still attack.');
    if (type === 'sapper' && yours && MS.demolish) out.push(`Pick and shovel: ${MS.demolish === 1 ? 'once' : MS.demolish === 2 ? 'twice' : MS.demolish + ' times'} a fight, instead of moving, it may knock down a square of shelving, water or rock beside it, for the fight. It is revealed itself.`);
    if (MS.pincer && !standardOverrides) out.push(`The Netmender’s Pincers: wins a tied fight it starts when another of ${yours ? 'your pieces' : 'its pieces'} stands just beyond the ${yours ? 'horror' : 'piece'} it attacks, in the line of the attack.`);
    if (MO.pincer && !standardOverrides) out.push(`Loses a tied fight to ${yours ? 'a horror' : 'a piece of yours'} that attacks it with another of ${yours ? 'its' : 'yours'} standing just beyond it, in the line of the attack (the Netmender’s Pincers).`);
    if (r === 1 && MS.softShoes) out.push(`Soft Shoes: its two squares cross an empty square, and it can attack at the end. A two-square move marks it only as a runner or a 1.`);
    if (type === 'sapper' && MS.survey) out.push(`The Pilot’s Sounding Lead: once a fight, instead of moving, it may survey: ${yours ? 'you learn' : 'the horrors learn'} how many traps stand in each of ${yours ? 'their' : 'your'} two rows. It is revealed itself.`);
    if (type === 'runner' && MS.scoutReport) out.push(`The Runner’s Field Notes: for each one fielded, ${yours ? 'you pick a hidden horror in their' : 'they pick a hidden piece in your'} front row at placement, and learn as the fight starts whether it is rank 4 or higher.`);
    if (type === 'runner' && MS.lastDispatch) out.push(`The Missing Courier’s Dispatch: when it falls, on ${yours ? 'your' : 'their'} next turn ${yours ? 'you' : 'they'} may reveal a hidden ${yours ? 'horror' : 'piece of yours'} within two squares of where it fell${yours ? `, for ${SANITY.dispatch} sanity` : ''} (not its killer, not ${yours ? 'their' : 'your'} back row).`);
    if (type === 'sapper' && MS.fortify) out.push(`${MS.unionFortify ? 'Fortify' : 'Engineer’s Kit'}: ${times(Engine.copies(MS, 'fortify'))} a fight, instead of moving, it may raise a barricade on an empty square beside it, or clear shelving, water or a barricade beside it (never an Eye, never in either side’s rows). It is revealed itself.`);
    if (type === 'sapper' && MO.saltCircle) out.push(`Salt Circle: it alone takes ${yours ? 'their' : 'your'} ${yours ? 'Volume' : 'Lullaby'} on the circle’s first attack${MO.wardsHold ? ', and not even it, with St. Wren’s Candle Stubs' : ''}.`);
    if (type === 'sapper' && MS.prod) out.push(`Prodding Rod: instead of moving, it may prod ${yours ? 'a hidden horror' : 'a hidden piece of yours'} beside it: a trap is revealed, anything else is marked “not a trap”. It is revealed itself.`);
    if ((r === 1 || r === 2) && MS.conscription) out.push(`The Draft Wheel: every third piece of ${yours ? 'yours' : 'theirs'} that falls, the lowest-ranked fallen 1 or 2 stands up again, revealed, on ${yours ? 'your' : 'its'} back row.`);
    if (r >= 5 && MS.vengeance) out.push(`The Fallen Officer’s Sword: if it falls, one of ${yours ? 'your' : 'its'} pieces that stood beside it may move twice on ${yours ? 'your' : 'its'} next turn.`);
    if (MS.breakthrough) out.push(`The Storming Ladder: ${times(2 * (MS.breakthrough || 1)).toLowerCase()} a fight, after it destroys ${yours ? 'a horror' : 'a piece of yours'} by attacking, ${yours ? 'it gets a maneuver' : 'it may step one square'}, or stay.`);
    if (MS.chain) out.push(`The Signaller’s Flags: when a piece of ${yours ? 'yours' : 'theirs'} destroys ${yours ? 'a horror' : 'a piece of yours'} by attacking, ${yours ? 'a piece of yours gets a tactical action' : 'another that has not moved may move at once, and may attack only a revealed piece, never the Lullaby'}.`);
    if (!yours && MS.pinningFire) out.push('The Gatling Crank: with their pieces on two opposite sides of yours, that piece may only attack those two.');
    if (yours && MS.armyWithdraw) out.push(`The Regulars’ Manual: ${times(MS.armyWithdraw).toLowerCase()} a fight, shared, an attack that would lose draws back, unless a trap destroyed it.`);
    if (MS.counterintel) out.push(`The Informer’s Letters: once a fight, once it is revealed, it and an unmoved hidden piece of ${yours ? 'yours' : 'theirs'} within two squares may go face down, traded or not, unseen.`);
    if (MS.shellGame) out.push(`The Thimblerigger’s Cups: when it is revealed without a fight, on ${yours ? 'your' : 'their'} next turn it may trade places, unseen, with an unmoved hidden piece within two squares.`);
    if (r === 2 && MS.transmission) out.push(`The Last Telegram: when it falls to ${yours ? 'a horror' : 'a piece of yours'} (not a trap), ${yours ? 'you learn' : 'the horrors learn'} which hidden ${yours ? 'horrors' : 'pieces of yours'} beside its killer outrank the killer.`);
    const seen = {};
    for (const q of quirks || []) {
      if (seen[q] || !QUIRK_RULE[q]) continue;
      seen[q] = 1;
      out.push(QUIRK_RULE[q](1, yours));
    }
    return out;
  }
  function rulesLine(side, type) {
    const r = rules(side, type, { player: {}, enemy: {} }), I = Engine.INFO[type];
    if (!I.mover) return r[1];
    return (I.rank ? `Rank ${I.rank}. ` : '') + (r[2] || (I.far ? r[0] : r[1]));
  }
  function articleOf(word) { return /^[AEIOU]/.test(word) ? 'an' : 'a'; }

  // Short lore only: rules are independently described by the mechanical glossary.
  const BLURBS = {
    "warlord": {
      "player": "A former infantry officer and senior member of the Wrenhaven Grand Army post.",
      "enemy": "The quarrymen remember a gentle man who went into the deep cut after a lamp."
    },
    "captain": {
      "player": "A trained eagle kept by the veterans as the mascot of their post.",
      "enemy": "Obadiah’s coat has passed from curator to curator; it has never been empty."
    },
    "colonel": {
      "player": "A regimental drum major who leads the Grand Army's public parades.",
      "enemy": "Ansel Marrow’s bees still wear the beekeeper’s smock. Nobody told them he had gone below."
    },
    "major": {
      "player": "Responsible for the post's rolls, provisions and daily orders.",
      "enemy": "It sits beside the sleepless; the weight of its company is felt before it is seen."
    },
    "sapper": {
      "player": "An army engineer retained by the Antiquarian Society for its excavations.",
      "enemy": "It was a dog once, and it is still looking for its master."
    },
    "runner": {
      "player": "A young dispatch rider from the neighboring county.",
      "enemy": "Every lamp carried down the stair has fed it."
    },
    "seer": {
      "player": "An amateur photographer commissioned to document the expedition.",
      "enemy": "It stitched its own eyes shut. The needle is still in its collar."
    },
    "assassin": {
      "player": "An experienced rifleman recruited from the town's Grand Army post.",
      "enemy": "The half of a conversation that was never answered."
    },
    "martyr": {
      "player": "Entrusted with the colors of the Wrenhaven regiment.",
      "enemy": "A townsman in sodden Sunday clothes, who went down to the hymn and stayed."
    },
    "mine": {
      "player": "An explosive charge prepared by the post's engineers.",
      "enemy": "Paper-grained, with no shape of its own. It wears the likeness of a thing you would approach."
    },
    "banner": {
      "player": "The fourth verse of the Congregation's hymn, carried down with the expedition.",
      "enemy": "One of the forty-one volumes, torn in six; its missing pages are scattered through the depths."
    }
  };
  const CALLING_LORE = {
    "grandarmy": {
      "warlord": "A former infantry officer and senior member of the Wrenhaven Grand Army post.",
      "captain": "A trained eagle kept by the veterans as the mascot of their post.",
      "colonel": "A regimental drum major who leads the Grand Army's public parades.",
      "major": "Responsible for the post's rolls, provisions and daily orders.",
      "sapper": "An army engineer retained by the Antiquarian Society for its excavations.",
      "runner": "A young dispatch rider from the neighboring county.",
      "seer": "An amateur photographer commissioned to document the expedition.",
      "assassin": "An experienced rifleman recruited from the town's Grand Army post.",
      "martyr": "Entrusted with the colors of the Wrenhaven regiment.",
      "mine": "An explosive charge prepared by the post's engineers."
    },
    "dig": {
      "warlord": "A laborer hired by the Antiquarian Society to break ground beneath the library.",
      "captain": "Oversees the Society's excavations and keeps a record of the work.",
      "colonel": "A ganger responsible for a small crew of hired laborers.",
      "major": "A former quarryman accustomed to working in narrow shafts.",
      "sapper": "A member of the Society whose studies concern the earliest history of Wrenhaven.",
      "runner": "A small terrier brought along to explore the narrower passages.",
      "seer": "A jackdaw kept by one of the diggers and trained to return to his call.",
      "assassin": "A rat accustomed to the passages and burrows beneath the town.",
      "martyr": "A blasting specialist formerly employed at a nearby quarry.",
      "mine": "An excavation left open by the Society's digging crews."
    },
    "burglars": {
      "warlord": "A dealer in stolen goods with connections among the merchants of Boston.",
      "captain": "A professional safecracker hired for the expedition.",
      "colonel": "A heavy-handed member of the crew who collects debts along the waterfront.",
      "major": "An experienced pickpocket who makes a living in crowded streets.",
      "sapper": "A housebreaker familiar with the locks and fittings of older buildings.",
      "runner": "A boy employed to carry a light and run errands for the crew.",
      "seer": "Keeps watch while the others attend to their work.",
      "assassin": "A burglar accustomed to entering houses by their upper windows.",
      "martyr": "A hired accomplice who draws attention away from the rest of the crew.",
      "mine": "A length of wire and a small bell, rigged by the crew."
    },
    "order": {
      "warlord": "A senior servant of the Order entrusted with its affairs in Wrenhaven.",
      "captain": "An initiate of the Order brought home from Arkham by Obadiah Marrow.",
      "colonel": "Attends the Order's ceremonies and tends its incense.",
      "major": "A junior member instructed in the rites by the elders.",
      "sapper": "A member of the Order's third degree, entrusted with its books and ritual preparations.",
      "runner": "An animal kept by a member of the Order for use in its observances.",
      "seer": "A parrot taught to repeat the words used in the Order's ceremonies.",
      "assassin": "An agent entrusted with procuring materials for the Order's rites.",
      "martyr": "A devotee who has pledged their life to the service of the Order.",
      "mine": "A protective sign drawn according to the Order's instructions."
    },
    "kennel": {
      "warlord": "A large mastiff bred and trained by the town's ratcatcher.",
      "captain": "A tradesman employed by Wrenhaven's householders to clear their premises of vermin.",
      "colonel": "Looks after the kennel and trains its working dogs.",
      "major": "A keeper accustomed to tracking animals in the woods and marshes outside town.",
      "sapper": "Makes and sets traps for the ratcatcher's business.",
      "runner": "A small working dog bred to pursue rats in confined spaces.",
      "seer": "A caged bird brought along to test the air in the lower passages.",
      "assassin": "Prepares the baits and poisons used by the ratcatcher.",
      "martyr": "A ferocious dog kept apart from the rest of the kennel.",
      "mine": "A spring-operated iron trap of the sort used by local trappers."
    },
    "asylum": {
      "warlord": "A member of the asylum's staff responsible for the care of its patients.",
      "captain": "A physician from the hill asylum with a particular interest in disorders of sleep.",
      "colonel": "A warder accustomed to keeping order in the institution's more difficult wards.",
      "major": "Responsible for the asylum's nursing staff and domestic arrangements.",
      "sapper": "Dispenses the medicines prescribed by the asylum's physicians.",
      "runner": "A patient who has repeatedly attempted to leave the institution.",
      "seer": "A patient under observation for recurring episodes of sleepwalking.",
      "assassin": "A distressed patient brought along under the physician's supervision.",
      "martyr": "A nurse accustomed to tending patients through the night.",
      "mine": "A heavy ward door fitted with the asylum's usual iron lock."
    },
    "works": {
      "warlord": "The largest of the Works' experimental machines, built to carry heavy loads below the library.",
      "captain": "A mechanical figure assembled by the Works' clockmakers and fitters.",
      "colonel": "A steam-powered machine constructed for heavy industrial labor.",
      "major": "A tradesman employed in fastening the iron plates of the Works' machinery.",
      "sapper": "A skilled mechanic responsible for assembling and repairing the expedition's engines.",
      "runner": "A small machine designed to carry messages and light tools.",
      "seer": "An experimental automaton built in the Works' machine shop.",
      "assassin": "A miniature clockwork device intended for work in confined passages.",
      "martyr": "An experienced workman responsible for the safe firing of charges.",
      "mine": "A pressurized boiler adapted for use by the expedition."
    },
    "watch": {
      "warlord": "The officer responsible for Wrenhaven's night patrols.",
      "captain": "A senior member of the watch who supervises the men on their rounds.",
      "colonel": "An inspector familiar with the town's houses, businesses and public buildings.",
      "major": "A parish officer enlisted to assist the watch in maintaining order.",
      "sapper": "A tradesman employed by the watch to prepare timber barricades and traps.",
      "runner": "A local boy paid to carry messages between the watchmen.",
      "seer": "Responsible for lighting and maintaining the lamps along the watch's usual rounds.",
      "assassin": "A spring-operated device installed by the watch to guard a passage.",
      "martyr": "A stout iron post taken from the town's waterfront for use as a barrier.",
      "mine": "A trap assembled by the watch for its expedition below the library."
    }
  };
  const SPECIALIST_LORE = {
    "undertaker": "A Wrenhaven undertaker who keeps the parish burial accounts.",
    "falseColonel": "An impostor passing himself off as an officer of the Grand Army.",
    "fieldMarshal": "An experienced commander entrusted with organizing the expedition's pieces.",
    "livingMine": "A ward given motion through one of the Order's rites.",
    "hollowMan": "A figure brought back through an experiment with the rites.",
    "executioner": "A man employed to carry out sentences of death.",
    "locksmith": "A local locksmith engaged to open the library's older doors.",
    "lanternKeeper": "A keeper charged with maintaining the expedition's lamps.",
    "gateWarden": "A watchman assigned to guard entrances to the lower passages.",
    "standardBearer": "A piece entrusted with his company's standard.",
    "forlornHope": "A volunteer for the advance party, charged with leading the first assault.",
    "lancer": "A cavalryman carrying the weapon of his former regiment.",
    "vedette": "A mounted sentry accustomed to keeping watch ahead of the main force.",
    "colourGuard": "A piece assigned to protect the regimental colors.",
    "levy": "A townsman called up to reinforce the expedition.",
    "pioneerCharge": "An explosive charge prepared by the expedition's pioneers.",
    "signalPicket": "A sentry trained to relay signals to the rest of the company."
  };
  function unitLore(side, type, piece, expedition = party) {
    if (side === 'enemy' || piece?.admitted) return BLURBS[type]?.enemy || '';
    if (piece?.specialist && SPECIALIST_LORE[piece.specialist]) return SPECIALIST_LORE[piece.specialist];
    if (type === 'mine' && expedition === 'watch') {
      if (piece?.quirks?.includes('dropGrate')) return 'A movable iron grate prepared by the watch to close a passage.';
      if (piece?.quirks?.includes('bellSnare')) return 'A wire snare fitted with a bell to alert the watch to an intruder.';
    }
    return CALLING_LORE[expedition]?.[type] || BLURBS[type]?.player || '';
  }
  // The ordinary step and rank comparison are taught once in How to play.
  // The full dynamic rules remain authoritative; cards name only the exceptions.
  // Presentation only: rarity and curse mechanics remain independent of effect color.
  function quirkTone(id) {
    if (QUIRKS[id]?.curse || id === 'relapsing') return 'negative';
    if (MUTATIONS[id] || ['boiler', 'drowned', 'barnacled', 'hollow', 'saltbound', 'theReturned', 'consecrated', 'theVessel', 'joinedInPrayer'].includes(id)) return 'mixed';
    return QUIRKS[id] ? 'positive' : 'neutral';
  }
  function keywordTone(name, description = '') {
    if (name === 'Vulnerable' || name === 'Held down' || name === 'The Gatling Crank') return 'negative';
    const q = Object.keys(QUIRKS).find(id => QUIRKS[id].name === name);
    if (q) return quirkTone(q);
    if (['Haunted', 'Shaken', 'Broken'].includes(name)) return 'negative';
    if (['Engine', 'The Old Post’s Standard'].includes(name)) return 'mixed';
    // Some intrinsic rules describe the opponent's advantage, not this unit's.
    const bad = /(?:^|\. )Loses (?:tied fights|ties)|(?:^|\. )It cannot hurt|(?:^|\. )Your traps hold it too|(?:^|\. )The opposing Old Post’s Standard/.test(description);
    const good = /(?:^|\. )Wins (?:tied fights|ties)|(?:^|\. )Attacking first, it destroys|(?:^|\. )Clears /.test(description);
    return bad ? (good ? 'mixed' : 'negative') : 'neutral';
  }
  function unitKeywords(side, type, mods, quirks) {
    const lines = rules(side, type, mods, (quirks || []).filter(q => q === 'dropGrate' || q === 'creeping')).filter(x =>
      !/^Moves one square:|^Moves only as the rule below says|^Beats (?:every rank|rank)|^Ties with a |^Wins against a \d|^Loses to a \d/.test(x) || /both sides win ties/.test(x));
    const out = new Map();
    for (const line of lines) {
      let key;
      if (/^Never moves/.test(line)) key = 'Immobile';
      else if (/^If the horrors take it|^Take it and you win/.test(line)) key = 'Objective';
      else if (/^Destroys any piece/.test(line)) key = 'Trap';
      else if (/^Moves any distance/.test(line)) key = 'Runner';
      else if (/^Moves one or two/.test(line)) key = 'Long stride';
      else if (/^But .*attacks it first/.test(line)) key = 'Vulnerable';
      else if (/^Attacking first, it destroys|^It cannot hurt/.test(line)) key = 'Assassin';
      else if (/^Clears |^Your traps hold/.test(line)) key = 'Disarm';
      else if (/^Whatever destroys/.test(line)) key = 'Martyr';
      else if (/^A machine:|^An engine:|^No 1 can destroy/.test(line)) key = 'Engine';
      else if (/^Can tunnel/.test(line)) key = 'Tunneling';
      else if (/^Wins tied fights when another|^Loses tied fights to .*with another/.test(line)) key = 'Formation';
      else if (/^Wins tied fights when it attacks beside/.test(line)) key = 'Pack tactics';
      else if (/^Loses a tied fight .*Netmender’s Pincers/.test(line)) key = 'The Netmender’s Pincers';
      else if (/^The opposing Old Post’s Standard|^Loses ties, even|^Wins ties against/.test(line)) key = 'The Old Post’s Standard';
      else if (/^With the Planchette|^With the Annotated Catalogue|^Every attack of its|^Once a fight, if its attack|^Twice a fight, if its attack|^\d+ times a fight, if its attack|^Once a fight, shared by|^Twice a fight, shared by/.test(line)) key = 'Draw back';
      else if (/^Ties with a /.test(line)) key = 'Ties';
      else if (line.includes(':')) key = line.slice(0, line.indexOf(':'));
      else key = 'Special rule';
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(line);
    }
    // A special tie rule can be hidden inside the standard rank paragraph.
    const MS = mods?.[side] || (side === 'player' ? STARTS[party]?.mods : {}) || {};
    const MO = mods?.[side === 'player' ? 'enemy' : 'player'] || {};
    const wins = m => m.tiesWin || (type === 'warlord' && m.warlordTies) || (type === 'captain' && m.captainTies);
    if (Engine.INFO[type].mover && (wins(MS) || wins(MO)) && !MS.gildedStandard && !MO.gildedStandard)
      out.set('Ties', [wins(MS) && wins(MO) ? 'Both sides win ties; equal ranks both fall.' : wins(MS) ? 'Wins tied fights against equal ranks.' : 'Loses tied fights against equal ranks.']);
    return [...out].map(([name, descriptions]) => ({name, text: descriptions.join(' ')}));
  }

  const FIRST = ['Ada', 'Silas', 'Harriet', 'Ezra', 'Mabel', 'Jonas', 'Wilhelmina', 'Amos', 'Clara', 'Thaddeus', 'Ruth',
    'Obed', 'Agnes', 'Cyrus', 'Lavinia', 'Elias', 'Hester', 'Rufus', 'Ida', 'Barnaby', 'Prudence', 'Horace', 'Winifred', 'Ambrose'];
  const LAST = ['Whitlock', 'Crane', 'Pickering', 'Ashby', 'Thorne', 'Halloway', 'Greaves', 'Sutter', 'Vane', 'Blackwood',
    'Fenwick', 'Carver', 'Moody', 'Pryor', 'Hale', 'Lockridge', 'Merriwether', 'Quill', 'Abernathy', 'Sloane'];
  const DOGS = ['Pip', 'Jack', 'Biscuit', 'Tinker', 'Nell', 'Patch', 'Sexton', 'Bramble', 'Toby', 'Rags', 'Flint', 'Midge'];
  const SIGNS = ['The Square', 'The Compasses', 'The Monad', 'The Seal', 'The Pentacle', 'The Hexagram', 'The Knot', 'The Ring'];
  function unitName(type) { return NAMES.player[type]; }
  function personalName_unused(type, rng) {
    const P = STARTS[party] || {};
    const pick = list => list[Math.floor(rng() * list.length)];
    if (P.machines && P.machines.indexOf(type) >= 0) return pick(MACHINE_NAMES);
    if (P.animals && P.animals.indexOf(type) >= 0) return party === 'order' ? pick(FAMILIAR_NAMES) : pick(ANIMAL_NAMES);
    if (type === 'runner' && !P.names) return DOGS[Math.floor(rng() * DOGS.length)];
    if (type === 'mine') return party === 'order' || !P.names ? SIGNS[Math.floor(rng() * SIGNS.length)] : pick(['Stair', 'Cellar', 'Hall', 'North', 'Well', 'Vestry']) + ' ' + NAMES.player.mine;
    if (type === 'banner') return 'The Lullaby';
    return FIRST[Math.floor(rng() * FIRST.length)] + ' ' + LAST[Math.floor(rng() * LAST.length)];
  }

  /* ---------- Quirks (earned by kills, or by events) ---------- */
  /* Abilities: any new piece may come with one (rewards, recruits, the trader, events); kills no longer teach
   * them (pass 5.5). Each is a rule of its own, stated in one line. `tier` sets how rare it is; `fits(type)` which pieces it is
   * offered to; `runs(type)` which pieces the engine can run it on (every mover, unless it says otherwise). There is
   * no limit on how many a piece holds (the owner's decision of 1 December 2026: no caps), and a promotion keeps every
   * one its new role runs (Run.keepAbilities). Only your pieces carry them, so a hidden horror never breaks the
   * printed rules. */
  const I_ = t => Engine.INFO[t];
  /* How copies stack (docs/STACKING.md 2 and 13): every QUIRKS and RELICS record declares `stack`:
   *   kind 'add' (every value a count: n copies give n times one), 'mult' (each copy multiplies: the doublers) or
   *   'custom' (its own rule, printed by line); line(n) the sentence for n copies (n of 2 or more, the effective count);
   *   max the effective count past which a copy changes nothing (not offered then; for an ability, a number or a
   *   function of the piece's type); flags the mod keys that stay one switch at any count.
   * A count read by a rule goes through Engine.copies (a relic) or Engine.quirkN (an ability). */
  const COUNT_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const countWord = n => (n >= 0 && n < COUNT_WORD.length ? COUNT_WORD[n] : String(n));
  const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${countWord(n)} times`);
  // How far a revenge at level n reaches (Grudge's, Hollow's copies): past Ironclad up to x(n-1), and an engine (one
  // more to get through: Engine.outcome's revenge) with Ironclad up to x(n-2). Read for n of 2 or more.
  const revengeReach = n => `even an Ironclad piece (Ironclad up to x${n - 1}) or an engine (${n === 2 ? 'with no Ironclad' : `Ironclad up to x${n - 2}`})`;
  const timesCap = n => { const t = times(n); return t[0].toUpperCase() + t.slice(1); };
  const overTimes = n => times(n);
  // A doubler's factor for n copies, in words: 2 to the n (two, four, eight, 16 ...), stored no higher than Engine.MANY.
  const factorWord = n => countWord(2 ** Math.min(20, Math.max(0, n)));
  // "a 6, a 5 or a 4": the ranks from `hi` down to `lo`.
  const rankList = (hi, lo) => { const r = []; for (let k = hi; k >= lo; k--) r.push('a ' + k); return r.length > 1 ? r.slice(0, -1).join(', ') + ' or ' + r[r.length - 1] : r.join(''); };
  // least: the Flesh Catalogue never takes a mutation's price under this.
  const MUTATION = { price: 10, deep: 2, grief: 2, cut: 4, lidless: 1, hunger: 1, least: 4 };
  /* The Changed (docs/OCCULT_OVERHAUL.md, Milestone 2): a draft of recruits who came back up the stair altered, each a
   * printed role with mutations and rare abilities, priced in sanity by what it is (changedPrice). price is the old
   * card's, kept for an older save's shelf. */
  // The Dig's occult finds (docs/OCCULT_OVERHAUL.md section 8): a find uncovered on the shelves may hold a rite or a
  // mutation as well as its relic, waiting on the map (one of three, free).
  const DIG_FIND = { name: 'The Dig’s find', icon: 'i_find', odds: 0.25, text: 'Something else lay on the shelf with the find. Choose one of three, free.' };
  const CHANGED = { name: 'The Changed', icon: 'i_changed', price: 12, text: 'Came back up the stair altered: a recruit with mutations and rare abilities, paid in sanity.',
    base: 7.5, perRank: 1.5, perMutation: 3, perAbility: 2,
    stack: { kind: 'add', line: n => `${n} Changed recruits.` } };
  /* The mutations: changes of the flesh, never training. Each has a power and a drawback, printed together; a second
   * copy on one soldier adds nothing (stack max 1), and no doubler lifts a drawback. price: the Reading Room's (before the
   * deep floors' rise); grief: sanity its bearer's fall costs on top of the one grief every mutated soldier pays (Second
   * Heart's only on the fall it returns from); flesh: never offered to a machine (the Works' engines are built, not born:
   * the four oldest mutations keep their old rule, any mover); excludes: a mutation it cannot share a body with.
   * Milestone 2's eight (Phase Flesh to the Brood Within) follow the brief's first group. */
  const MUTATIONS = {
    gills: { name: 'Gills', icon: 'i_gills', price: 10, text: 'Steps onto water. It never draws back.' },
    manyJointed: { name: 'Many-jointed', icon: 'i_joints', price: 10, text: 'Moves and attacks one square diagonally. It must field on the front row.' },
    lidless: { name: 'Lidless', icon: 'i_lidless', price: 10, text: 'Forced sights pass it by. A clash or an action that spends its face still reveals it. It costs 1 sanity at the start of each fight it fields.' },
    paleHunger: { name: 'Pale Hunger', icon: 'i_hunger', price: 10, text: 'Recovers 1 sanity when its attack destroys a hidden horror. It starts revealed.' },
    phaseFlesh: { name: 'Phase Flesh', icon: 'i_phase', price: 10, flesh: true, excludes: ['stoneBones'],
      text: 'Steps through one of your movers beside it to the square beyond, as one step. No friend beside it ever lifts its rank.' },
    predatoryLimbs: { name: 'Predatory Limbs', icon: 'i_limbs', price: 10, flesh: true,
      text: 'Once a turn, after its attack destroys a horror, it gets another maneuver. It never draws back.' },
    secondHeart: { name: 'Second Heart', icon: 'i_heart', price: 12, flesh: true, grief: 2, griefOnce: true,
      text: 'The first time it falls in a fight, it stands up again on your back row. That first fall costs 2 sanity more.' },
    longArm: { name: 'The Long Arm', icon: 'i_long_arm', price: 10, flesh: true,
      text: 'Attacks a horror two squares away in a line, over one empty square, and takes its square if it wins. It never fields on your back row.' },
    stoneBones: { name: 'Stone Bones', icon: 'i_stone', price: 10, flesh: true, excludes: ['phaseFlesh'],
      text: 'Defends one rank higher. After a turn it attacks, it rests through your next turn; an extra move never stirs it.' },
    secondArm: { name: 'The Second Arm', icon: 'i_second_arm', price: 12, flesh: true, cost: 2,
      text: 'Once a fight, after it wins an attack, go again, for 2 sanity.' },
    unblinking: { name: 'The Unblinking', icon: 'i_unblinking', price: 10, flesh: true, cost: 1,
      text: 'Once a turn, when its Recon teaches you the first thing of a hidden horror, it keeps a Recon for another, which costs 1 sanity to draw.' },
    broodWithin: { name: 'The Brood Within', icon: 'i_brood', price: 10, flesh: true, grief: 2,
      text: 'The first time it falls in a fight, a 2 of the brood crawls out beside it, revealed, for that fight only. Its fall costs 2 sanity more.' },    // Milestone 3 (docs/OCCULT_OVERHAUL.md section 5): the rest of the brief's catalogue.
    borrowedSkin: { name: 'Borrowed Skin', icon: 'i_borrowed_skin', price: 10, flesh: true, excludes: ['emptyFlesh'], skin: 2,
      text: 'Once a fight, after its attack destroys a horror that moves, it slips out of sight wearing that horror’s rank as a disguise. When the disguise comes off, you lose 2 sanity.' },
    echoFlesh: { name: 'Echo Flesh', icon: 'i_echo_flesh', price: 10, flesh: true, grief: 1,
      text: 'The first time it falls in a fight, you learn whether each hidden horror around it outranks it, and the nearest piece of yours keeps a Recon. Its fall costs 1 sanity more.' },
    rootedFlesh: { name: 'Rooted Flesh', icon: 'i_rooted', price: 10, flesh: true, excludes: ['borrowedLimbs', 'predatoryLimbs'],
      text: 'After a turn of yours in which it did not move, it defends one rank higher until it moves again. Nothing but its own move shifts it. It never takes an extra move, except to attack.' },
    unseenMouth: { name: 'The Unseen Mouth', icon: 'i_unseen_mouth', price: 10, flesh: true, mouth: 3,
      text: 'Once a fight, when its attack destroys a horror of rank 5 or higher that you had identified, you recover 3 sanity. It starts revealed.' },
    impossibleAnatomy: { name: 'Impossible Anatomy', icon: 'i_impossible', price: 12, flesh: true, grief: 3, minRank: 4,
      text: 'No 1 striking first, Giant-killer or Dynamite can destroy it: only a higher rank. Its fall costs 3 sanity more.' },
    borrowedLimbs: { name: 'Borrowed Limbs', icon: 'i_borrowed_limbs', price: 10, flesh: true, excludes: ['rootedFlesh'],
      text: 'After its first move of a fight that is not an attack, it gets another maneuver. Taking it reveals it.' },
    emptyFlesh: { name: 'Empty Flesh', icon: 'i_empty_flesh', price: 10, flesh: true, excludes: ['borrowedSkin'],
      text: 'Once a fight, when the horrors or the house reveal it, it keeps a maneuver for this turn or your next. It never wears a disguise.' },
    theDeathless: { name: 'The Deathless', icon: 'i_deathless', price: 12, flesh: true, grief: 1, cost: 3,
      text: 'Once a fight, when something of yours stands it up again after it falls, it keeps a tactical action, which costs 3 sanity to draw. It does not rise by itself. Its fall costs 1 sanity more.' },
    hollowCarapace: { name: 'The Hollow Carapace', icon: 'i_carapace', price: 10, flesh: true,
      text: 'The first time in a fight a trap would destroy it, it survives where it stood, and the trap stands. It attacks one rank lower.' },
    joinedFlesh: { name: 'The Joined Flesh', icon: 'i_joined', price: 10, flesh: true,
      text: 'Fights one rank higher beside another mutated piece of yours, and one rank lower with none beside it.' },
    // The Register's new flesh (docs/ACCESSIONS.md, docs/UNLOCKS_AUDIT.md 5.6): each sealed until its deed is done.
    takenMantle: { name: 'The Taken Mantle', icon: 'i_mantle', price: 12, flesh: true, grief: 2,
      text: 'When its attack destroys a horror that moves and outranks it, it takes that horror’s rank for the rest of the fight. Its fall costs 2 sanity more.' },
    mirroredFlesh: { name: 'The Mirrored Flesh', icon: 'i_mirrored', price: 10, flesh: true,
      text: 'The first time in a fight it attacks a horror that moves, it fights at its rank turned (a 7 as a 1, a 6 as a 2, a 2 as a 6). After that clash it fights one rank lower for the rest of the fight.' },
    glassSkin: { name: 'The Glass Skin', icon: 'i_glass_skin', price: 10, flesh: true,
      text: 'When it beats a horror that moves, attacking or defending, every hidden horror of that rank beside it is revealed. It starts every fight revealed.' },
    manyMouths: { name: 'The Many Mouths', icon: 'i_many_mouths', price: 12, flesh: true, grief: 2,
      text: 'When its attack wins, the highest revealed horror beside it that moves and has a lower rank than its own falls too. It never draws back. Its fall costs 2 sanity more.' },
  };
  // Whether a mutation may join a soldier of this kind in this expedition, holding these: a mover; flesh, not one of the
  // Works' machines, for a flesh mutation; nothing it excludes; not one it holds already (a mutation never stacks).
  const mutationFits = (id, type, startId, quirks) => {
    const m = MUTATIONS[id];
    if (!m || !m.fits(type)) return false;
    if (m.flesh && startId && STARTS[startId] && (STARTS[startId].machines || []).includes(type)) return false;
    const q = quirks || [];
    return !q.includes(id) && !(m.excludes || []).some(x => q.includes(x)) && !q.some(x => MUTATIONS[x] && (MUTATIONS[x].excludes || []).includes(id));
  };
  // The engine's rules that ask whether a soldier is mutated (the Black Glass Chalice, js/catalog-relics.js) read these.
  if (Engine) Engine.MUTATION_IDS = Object.keys(MUTATIONS);
  // Whether an ability may be held by a piece of this kind (its fits, never a curse): the engine's rules that join
  // abilities mid-fight (the Many-Named Anatomy Chart, js/catalog-relics.js) read it. QUIRKS is read when it is called.
  if (Engine) Engine.quirkFits = (q, type) => !!(QUIRKS[q] && !QUIRKS[q].curse && QUIRKS[q].fits(type));
  for (const mutation of Object.values(MUTATIONS)) {
    Object.assign(mutation, { only: 'mutation', fits: t => I_(t).mover && (I_(t).rank || 0) >= (mutation.minRank || 0), stack: {
      kind: 'custom', max: 1, line: n => `${mutation.name} x${n}: ${mutation.text} Further copies add nothing.`,
    } });
  }
  const QUIRKS = {
    ...MUTATIONS,
    seatThief: { name: 'Wrenhaven Countermarch', tier: 3, tags: ['tempo', 'fort'], icon: 'q_seat_thief',
      text: 'When this piece kills an attacker in defense, it takes the attacker’s old square if it is safe and empty. Once a fight for each copy.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Wrenhaven Countermarch x${n}: take up to ${n} attackers’ squares a fight.` } },
    blooded: { name: 'Blooded', tier: 3, tags: ['elite'],
      text: 'After each successful attack, fight one rank higher for the rest of this fight.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Blooded x${n}: adds one rank per successful attack for each copy.` } },
    lastStand: { name: 'Last Stand', tier: 2, tags: ['fort'],
      text: 'Gain one defensive rank for every three pieces of yours that fall.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Last Stand x${n}: defends ${n} ranks higher for every three pieces of yours that fall.` } },
    patientHunter: { name: 'Patient Hunter', tier: 2, tags: ['flank'],
      text: 'Gain one rank on the next attack per two pieces the horrors lose while it stays still. Moving or attacking resets the wait.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Patient Hunter x${n}: adds one attacking rank per two horrors falling while waiting for each copy.` } },
    battleRhythm: { name: 'Battle Rhythm', tier: 3, tags: ['tempo'],
      text: 'Gain one rank per consecutive successful attack. Losing, tying, or withdrawing resets the streak.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Battle Rhythm x${n}: adds one rank per consecutive successful attack for each copy.` } },
    brotherhood: { name: 'Brotherhood', tier: 2, tags: ['attrition'],
      text: 'Fights one rank higher in its next attack or defence for each piece of yours beside it that falls.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Brotherhood x${n}: ${n} ranks higher for each piece of yours beside it that falls.` } },
    wakeStep: { name: 'Wake Step', only: 'specialist', tier: 3, tags: ['tempo'],
      text: 'When a piece of yours beside it falls, it keeps a maneuver for later.', fits: t => t === 'seer',
      stack: { kind: 'add', line: n => `Wake Step x${n}: keeps ${n} maneuvers for each piece of yours beside it that falls.` } },
    colonelsFace: { name: 'Colonel’s Face', only: 'specialist', tier: 3, tags: ['tempo'],
      text: 'Starts disguised as a 7 if your army fields one. When revealed, each striking 1 beside it fights one rank higher in its next attack.', fits: t => t === 'seer',
      stack: { kind: 'add', line: n => `Colonel’s Face x${n}: when revealed, each striking 1 beside it fights ${n} ranks higher in its next attack.` } },
    marshalOrder: { name: 'Marshal’s Order', only: 'specialist', tier: 3, tags: ['tempo'],
      text: 'After this piece wins an attack, a mover of yours beside it may take another move. Once a fight.', fits: t => t === 'captain',
      stack: { kind: 'add', line: n => `Marshal’s Order x${n}: a tactical action for a mover beside it after a winning attack, up to ${n} times a fight.` } },
    livingMine: { name: 'Living Mine', only: 'specialist', tier: 3, tags: ['tempo'],
      text: 'When it destroys an attacker, it keeps a maneuver for your turn.', fits: t => t === 'mine', runs: t => t === 'mine',
      stack: { kind: 'add', line: n => `Living Mine x${n}: keeps ${n} maneuvers for each attacker it destroys.` } },
    standardBearer: { name: 'Standard Bearer', only: 'specialist', tier: 3, tags: ['tempo'],
      text: 'While its abilities are revealed, your movers beside it attack one rank higher.', fits: t => t === 'major',
      stack: { kind: 'add', line: n => `Standard Bearer x${n}: your movers beside it attack ${n} ranks higher while its abilities are revealed.` } },
    condenser: { name: 'Condenser', only: 'works', tier: 2, tags: ['elite'],
      text: 'While stationary, this engine builds one additional steam.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Condenser x${n}: build ${n} additional steam while stationary.` } },
    steamTransmission: { name: 'Transmission', only: 'works', tier: 2, tags: ['elite'],
      text: 'Once a turn, it may pass one steam it cannot hold to an engine beside it with room for it.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Transmission x${n}: passes up to ${n} steam a turn to engines beside it.` } },
    flywheel: { name: 'Flywheel', only: 'works', tier: 2, tags: ['tempo'],
      text: 'At full steam, it may spend it all for a maneuver.',
      fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Flywheel x${n}: a maneuver for ${Math.max(1, 4 - n)} steam.` } },
    boilerAttachment: { name: 'Boiler Attachment', only: 'works', tier: 2, tags: ['elite'],
      text: 'Fight one rank higher per stored steam.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Boiler Attachment x${n}: gain ${n} ranks per stored steam.` } },
    // The Works' flagged fittings (the third addendum, section 7; js/expansions.js): fitted at the Workshop, never drawn.
    pressureChamber: { name: 'Pressure Chamber', only: 'works', track: 'workshop', tier: 2, tags: ['elite'], flag: 'pressureChamber',
      text: 'This engine holds one more steam: full steam is four.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Pressure Chamber x${n}: holds ${countWord(n)} more steam (full steam is ${3 + n}).` } },
    reinforcedPiston: { name: 'Reinforced Piston', only: 'works', track: 'workshop', tier: 2, tags: ['elite'], flag: 'reinforcedPiston',
      text: 'At full steam, this engine attacks one rank higher.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Reinforced Piston x${n}: attacks ${countWord(n)} rank${n === 1 ? '' : 's'} higher at full steam.` } },
    counterweight: { name: 'Counterweight', only: 'works', track: 'workshop', tier: 2, tags: ['fort'], flag: 'counterweight',
      text: 'While this engine holds steam, it defends one rank higher.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Counterweight x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher while it holds steam.` } },
    emergencyValve: { name: 'Emergency Valve', only: 'works', track: 'workshop', tier: 2, tags: ['attrition'], flag: 'emergencyValve',
      text: 'When an attack of this engine would lose, it vents two steam or more and draws back instead.',
      fits: t => I_(t).mover, stack: { kind: 'custom', max: 1, line: n => `Emergency Valve x${n}: draws back from a losing attack by venting two steam or more. Further copies add nothing.` } },
    auxiliaryDrive: { name: 'Auxiliary Drive', only: 'works', track: 'workshop', tier: 2, tags: ['tempo'], flag: 'auxiliaryDrive',
      text: 'On a turn this engine rests, holding two steam or more, it may still step one square.',
      fits: t => I_(t).mover, stack: { kind: 'custom', max: 1, line: n => `Auxiliary Drive x${n}: steps one square on a turn it rests, with two steam or more. Further copies add nothing.` } },
    salvageArm: { name: 'Salvage Arm', only: 'works', track: 'workshop', tier: 2, tags: ['attrition'], flag: 'salvageArm',
      text: 'Each trap this engine clears returns one part more when the fight is won.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Salvage Arm x${n}: each trap it clears returns ${n} part${n === 1 ? '' : 's'} more.` } },
    synchronizedGears: { name: 'Synchronized Gears', only: 'works', track: 'workshop', tier: 2, tags: ['tempo'], flag: 'synchronizedGears',
      text: 'Once a turn, after a steam-powered action of this engine (a full-steam attack, the Flywheel, Overdrive), each engine beside it gains one steam.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Synchronized Gears x${n}: once a turn, after a steam-powered action, each engine beside it gains ${n} steam.` } },
    hollowReturn: { name: 'Hollow Return', only: 'specialist', tier: 3, tags: ['attrition'],
      text: 'The first time it would fall in each fight, it returns on an empty back-row square if one is available.',
      fits: t => t === 'assassin', stack: { kind: 'add', line: n => `Hollow Return x${n}: returns to the back row up to ${n} times a fight.` } },
    executioner: { name: 'Executioner', only: 'specialist', tier: 3, tags: ['intel', 'elite'],
      text: 'Attacks horrors that are already revealed one rank higher.',
      fits: t => t === 'major', stack: { kind: 'add', line: n => `Executioner x${n}: attacks revealed horrors ${n} ranks higher.` } },
    lockstep: { name: 'Lockstep', tier: 3, only: 'specialist', tags: ['engineer', 'tempo'], icon: 'q_scavenger',
      text: 'Once a fight, when its first move of a turn clears a trap, it gets another tactical action.',
      fits: t => t === 'sapper', runs: t => t === 'sapper',
      stack: { kind: 'add', line: n => `Lockstep x${n}: when its first move of a turn clears a trap, it gets another tactical action, ${n} times a fight.` } },
    groundreader: { name: 'Groundreader', tier: 2, tags: ['intel', 'trap'], icon: 'q_groundreader',
      text: 'Once a fight, after it steps one square, learn how many traps are among the hidden horrors beside it.',
      fits: t => t === 'runner' || t === 'seer',
      stack: { kind: 'add', line: n => `Groundreader x${n}: counts the traps beside it after ${n} steps a fight.` } },
    scavenger: { name: 'Scavenger', tier: 1, tags: ['engineer', 'trap'], icon: 'q_scavenger',
      text: 'Earn 3 silver when this piece clears a trap and survives.',
      fits: t => t === 'sapper',
      stack: { kind: 'add', line: n => `Scavenger x${n}: earn ${3 * n} silver when it clears a trap and survives.` } },
    unshaken: { name: 'Unshaken', tier: 1, tags: ['attrition'], icon: 'q_unshaken',
      text: 'If this piece falls, its base sanity toll is 1 lower.',
      fits: t => I_(t).mover,
      stack: { kind: 'add', line: n => `Unshaken x${n}: reduce its base sanity toll by ${n}, to a minimum of zero.` } },

    relapsing: { name: 'Relapsing', only: 'asylum', icon: 'i_admission', text: 'Below half sanity, this horror rejoins the host for that fight.',
      fits: t => I_(t).mover, stack: { kind: 'custom', max: 1, line: n => `Relapsing x${n}: the horror rejoins its host below half sanity.` } },
    steady:   { name: 'Steady', tier: 1, tags: ['elite'], text: 'Wins tied fights.', fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Steady x${n}: wins tied fights, even against a piece that wins ties itself ${overTimes(n - 1)}.` } },
    sense:    { name: 'Forgery-sense', tier: 1, tags: ['engineer', 'probe'], text: 'Clears traps, as a 3 does.', fits: t => I_(t).mover && t !== 'sapper', stack: { kind: 'custom', line: n => `Forgery-sense x${n}: clears traps, as a 3 does, and ${n === 2 ? 'one barb' : `${countWord(n - 1)} barbs`} of a Barbed trap ${n === 2 ? 'does' : 'do'} not catch it.` } },
    quick:    { name: 'Light-footed', tier: 1, tags: ['tempo', 'deceive'], text: 'Can move two squares in a line. The horrors take it for a runner (in the Kennel, for a dog).', fits: t => I_(t).mover && !I_(t).far, stack: { kind: 'custom', max: 6, line: n => `Light-footed x${n}: can move up to ${countWord(n + 1)} squares in a line. The horrors take it for a runner.` } },
    wary:     { name: 'Wary', tier: 1, tags: ['probe'], text: 'Once a fight, if its attack would lose, it draws back instead. Both pieces are still revealed.', fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Wary x${n}: ${timesCap(n)} a fight, if its attack would lose, it draws back instead. Both pieces are still revealed.` } },
    fleet:    { name: 'Fleet', tier: 2, tags: ['tempo', 'flank'], text: 'Moves any distance in a straight line and can attack at the end, as a runner does. The horrors take it for a runner.', fits: t => I_(t).mover && !I_(t).far && I_(t).rank <= 5, stack: { kind: 'custom', line: n => `Fleet x${n}: runs as a runner does; ${times(n - 1)} a fight, after a run that does not attack, it may run again at once.` } },
    grudge:   { name: 'Grudge', tier: 2, tags: ['attrition'], text: 'Whatever destroys it is destroyed too.', fits: t => I_(t).mover && !I_(t).martyr, stack: { kind: 'custom', line: n => `Grudge x${n}: whatever destroys it is destroyed too, ${revengeReach(n)}.` } },
    rally:    { name: 'Rallying', tier: 2, tags: ['swarm', 'elite'], text: 'Your pieces standing beside it win tied fights.', fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Rallying x${n}: your pieces beside it win tied fights, even against a piece that wins ties itself ${overTimes(n - 1)}.` } },
    twofaced: { name: 'Two-faced', tier: 2, tags: ['deceive'], text: 'Starts every fight disguised as another of your ranks, free of your disguise count.', fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Two-faced x${n}: starts every fight disguised, free of your disguise count, and gives you ${n === 2 ? 'one more free disguise' : `${countWord(n - 1)} more free disguises`}.` } },
    creeping: { name: 'Creeping', tier: 1, tags: ['trap', 'fort'], text: 'Once a fight, it may move one square.', fits: t => t === 'mine', runs: t => t === 'mine', stack: { kind: 'add', line: n => `Creeping x${n}: ${timesCap(n)} a fight, it may move one square.` } },
    barbed:   { name: 'Barbed', tier: 2, tags: ['trap', 'fort'], text: 'A piece that clears it falls with it.', fits: t => t === 'mine', runs: t => t === 'mine', stack: { kind: 'add', line: n => `Barbed x${n}: ${n === 2 ? 'the first piece that clears it falls and it stands' : `the first ${countWord(n - 1)} pieces that clear it fall and it stands`}; the ${n === 2 ? 'second' : 'next'} clears it and falls with it.` } },
    slayer:   { name: 'Giant-killer', tier: 3, tags: ['elite'], text: `Attacking first, it destroys the 7, as a 1 does.`, fits: t => I_(t).mover && I_(t).rank >= 2 && I_(t).rank <= 4, stack: { kind: 'custom', max: t => Math.max(1, 8 - Engine.INFO[t].rank), line: n => `Giant-killer x${n}: attacking first, it destroys ${rankList(7, Math.max(2, 8 - n))}, as a 1 destroys the 7.` } },
    iron:     { name: 'Ironclad', tier: 3, tags: ['elite'], text: 'Only a higher rank can destroy it (an equal one ties): not a 1 striking first, a Giant-killer, or a piece that takes its killer with it.', fits: t => I_(t).mover && I_(t).rank >= 3 && I_(t).rank <= 6, stack: { kind: 'custom', line: n => `Ironclad x${n}: only a piece ${countWord(n)} ranks higher can destroy it; ${n === 2 ? 'one rank' : `one to ${countWord(n - 1)} ranks`} higher ties it. Not a 1 striking first, a Giant-killer, or a piece that takes its killer with it.` } },   // offered to 3s to 6s; a 6 promoted keeps it
    shade:    { name: 'Shade', tier: 3, tags: ['deceive'], text: 'After it destroys a piece, it is hidden again: the horrors forget what it is.', fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Shade x${n}: after it destroys a piece, attacking or attacked, it is hidden again: the horrors forget what it is${n > 2 ? `; and ${times(n - 2)} a fight, it is hidden again after one of its draw-backs` : ''}.` } },
    marked:   { name: 'Marked', text: 'The house knows its measure: it starts every fight revealed to the horrors.', curse: true, fits: () => true, runs: () => true, stack: { kind: 'custom', max: 3, line: n => `Marked x${n}: the house knows its measure and its ways: it starts every fight revealed, abilities and all${n > 2 ? ', and nothing hides it again' : ''}.` } },
    // Expedition-only (docs/EXPEDITIONS.md): never in the common pool (EARNABLE); each comes only by its own way.
    bellSnare: { name: 'Bell Snare', only: 'watch', icon: 'pp_watch_mine', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'When it destroys an attacker, learn which hidden horrors beside the attacker’s starting square are rank 4 or higher.',
      stack: { kind: 'add', max: 14, line: n => `Bell Snare x${n}: after it destroys an attacker, check for hidden rank 4 and higher horrors within ${countWord(n)} squares of where the attacker started.` } },
    dropGrate: { name: 'Drop Grate', only: 'watch', icon: 'pp_watch_grate', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'Once a fight, move it one square to an empty space. Moving reveals the trap.',
      stack: { kind: 'add', line: n => `Drop Grate x${n}: ${timesCap(n)} a fight, move it one square to an empty space. Moving reveals the trap.` } },
    // The Watch's flagged refits (the third addendum, section 8; js/expansions.js): fitted at the Trapworks, never drawn.
    reinforcedSpring: { name: 'Reinforced Spring', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'fort'], flag: 'reinforcedSpring', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'The first time in each fight a 3 would clear it, it holds: both stand, revealed.',
      stack: { kind: 'add', line: n => `Reinforced Spring x${n}: the first ${countWord(n)} clearance${n === 1 ? '' : 's'} a fight fail${n === 1 ? 's' : ''}; both stand, revealed.` } },
    ratchet: { name: 'Ratchet', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'tempo'], flag: 'ratchet', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'Each time it destroys an attacker, it keeps a maneuver for later in the fight.',
      stack: { kind: 'add', line: n => `Ratchet x${n}: each attacker it destroys keeps ${countWord(n)} maneuver${n === 1 ? '' : 's'}.` } },
    falseHousing: { name: 'False Housing', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'intel'], flag: 'falseHousing', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'The first time a rule (not a fight) would reveal it, it stays hidden.',
      stack: { kind: 'add', line: n => `False Housing x${n}: the first ${countWord(n)} time${n === 1 ? '' : 's'} a rule would reveal it, it stays hidden.` } },
    signalBell: { name: 'Signal Bell', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'intel'], flag: 'signalBell', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'When it destroys an attacker, learn which hidden horrors beside where the attacker started are rank 4 or higher (with a Bell Snare, one square further).',
      stack: { kind: 'add', max: 14, line: n => `Signal Bell x${n}: after it destroys an attacker, check for hidden rank 4 and higher horrors ${countWord(n)} square${n === 1 ? '' : 's'} further around where it started.` } },
    trapCounterweight: { name: 'Counterweight', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'fort'], flag: 'trapCounterweight', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'Your movers beside it defend one rank higher.',
      stack: { kind: 'add', line: n => `Counterweight x${n}: your movers beside it defend ${countWord(n)} rank${n === 1 ? '' : 's'} higher.` } },
    extendedSpool: { name: 'Extended Spool', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap'], flag: 'extendedSpool', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'While it stands, the wire may be drawn once more in the fight, to reconnect or move it.',
      stack: { kind: 'add', line: n => `Extended Spool x${n}: while it stands, the wire may be drawn ${countWord(n)} more time${n === 1 ? '' : 's'} a fight.` } },
    foldingMechanism: { name: 'Folding Mechanism', only: 'watch', track: 'trapworks', tier: 2, tags: ['trap', 'tempo'], flag: 'foldingMechanism', fits: t => t === 'mine', runs: t => t === 'mine',
      text: 'When it may move, it may step one square diagonally, once a fight.',
      stack: { kind: 'add', line: n => `Folding Mechanism x${n}: ${timesCap(n)} a fight, a diagonal step when it may move.` } },
    boiler:   { name: 'Boiler', tier: 2, only: 'works', tags: ['elite'], text: 'An engine: no 1 destroys it, no martyr takes it, it moves every other turn and builds steam.', fits: t => I_(t).mover, stack: { kind: 'custom', max: 1, line: n => `Boiler x${n}: an engine, as one Boiler makes it: no 1 destroys it, no martyr takes it, it rests and builds steam. More boilers add nothing.` } },
    drowned:  { name: 'Drowned', tier: 2, only: 'order', tags: ['attrition'], text: 'Starts every fight revealed. Once a fight, as it falls, it rises again on your back row.', fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Drowned x${n}: starts every fight revealed. ${timesCap(n)} a fight, as it falls, it rises again on your back row.` } },
    barnacled:{ name: 'Barnacled', tier: 2, only: 'order', tags: ['elite'], text: 'Wins tied fights. Moves only every other turn.', fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Barnacled x${n}: wins tied fights, even against a piece that wins ties itself ${overTimes(n - 1)}. Moves only every other turn.` } },
    hollow:   { name: 'Hollow', tier: 2, only: 'order', tags: ['attrition'], text: 'Never attacks. Whatever destroys it falls with it.', fits: t => I_(t).mover, stack: { kind: 'custom', line: n => `Hollow x${n}: never attacks. Whatever destroys it falls with it, ${revengeReach(n)}.` } },
    signaller: { name: 'Signaller', tier: 2, tags: ['probe', 'intel'], icon: 'r_transmission', text: 'When it is destroyed, the Last Telegram fires for it.', fits: t => t === 'runner' || t === 'seer', stack: { kind: 'add', max: 14, line: n => `Signaller x${n}: when it is destroyed, you learn for each hidden horror within ${countWord(n)} square${n === 1 ? '' : 's'} of its killer whether it outranks the killer.` } },
    decoy:     { name: 'Decoy', tier: 1, tags: ['deceive', 'trap'], icon: 'r_colors', runs: t => t === 'mine', text: 'Starts every fight disguised as one of your movers, free of your disguise count.', fits: t => t === 'mine', stack: { kind: 'add', line: n => `Decoy x${n}: starts every fight disguised as one of your movers, free of your count, and gives you ${n === 2 ? 'one more free disguise' : `${countWord(n - 1)} more free disguises`}.` } },
    recruiter: { name: 'Recruiter', tier: 2, tags: ['swarm', 'attrition'], icon: 'r_conscript', text: 'Once a fight, when it destroys a horror, your lowest fallen runner or seer stands up again, revealed, on your back row.', fits: t => t === 'sapper' || t === 'major', stack: { kind: 'add', line: n => `Recruiter x${n}: ${timesCap(n)} a fight, when it destroys a horror, your lowest fallen runner or seer stands up again, revealed, on your back row.` } },
    cartographer: { name: 'Cartographer', tier: 1, tags: ['intel', 'engineer'], icon: 'r_survey', text: 'When it clears a trap, you learn how many traps are left in that row and the row behind it.', fits: t => t === 'sapper', stack: { kind: 'add', max: 2, line: n => `Cartographer x${n}: when it clears a trap, you learn how many traps are left in that row${n > 1 ? ' and the row behind it' : ''}.` } },
    mason:     { name: 'Mason', tier: 2, tags: ['fort', 'engineer'], icon: 'r_kit', text: 'Once a fight, instead of moving, it may raise or clear one barricade. It is revealed.', fits: t => t === 'sapper', stack: { kind: 'add', line: n => `Mason x${n}: ${timesCap(n)} a fight, instead of moving, it raises or clears one barricade. It is revealed.` } },
    bodyguard: { name: 'Bodyguard', tier: 2, tags: ['elite', 'fort'], icon: 'r_elastic', text: 'Once a fight, while revealed, when a horror attacks a hidden piece of yours beside it, it steps in and fights instead.', fits: t => I_(t).mover && I_(t).rank >= 4 && I_(t).rank <= 7, stack: { kind: 'add', line: n => `Bodyguard x${n}: ${timesCap(n)} a fight, while it is revealed, it steps in for a hidden piece of yours beside it that a horror attacks.` } },
    warden:    { name: 'Warden', tier: 2, tags: ['intel', 'trap'], icon: 'r_tripwire', runs: t => t === 'mine', text: 'When it destroys a horror that attacked it, the Gamekeeper’s Tripwire fires for it.', fits: t => t === 'mine', stack: { kind: 'add', max: 14, line: n => `Warden x${n}: when it destroys a horror that attacked it, you learn for each hidden horror within ${countWord(n)} square${n === 1 ? '' : 's'} of where it came from whether it is rank 4 or higher.` } },
    // The action economy's new abilities (js/expansions.js, docs/ACTION_ECONOMY.md section 12): each offered only while
    // its flag is on (flag: its id; js/run.js earnable), so a descent without flags never meets one.
    quickstep: { name: 'Quickstep', tier: 1, tags: ['tempo'], icon: 'q_scavenger', flag: 'quickstep',
      text: 'Once a fight, after it moves without attacking, it gets another maneuver.',
      fits: t => I_(t).mover && I_(t).rank <= 3, stack: { kind: 'add', line: n => `Quickstep x${n}: ${timesCap(n)} a fight, after a move that does not attack, it gets another maneuver.` } },
    fieldScout: { name: 'Field Scout', tier: 1, tags: ['probe', 'intel'], icon: 'r_survey', flag: 'fieldScout',
      text: 'Once a turn, when it ends a move beside a hidden horror, it keeps a Recon for later: it compares itself with a hidden horror beside it, as a probe does.',
      fits: t => t === 'runner' || t === 'seer', stack: { kind: 'add', line: n => `Field Scout x${n}: keeps up to ${countWord(n)} Recon${n === 1 ? '' : 's'} at once, one a turn.` } },
    readiedBlade: { name: 'Readied Blade', tier: 2, tags: ['elite', 'tempo'], flag: 'readiedBlade',
      text: 'Each fight starts with it keeping a tactical action for later.',
      fits: t => I_(t).mover && I_(t).rank >= 4, stack: { kind: 'add', line: n => `Readied Blade x${n}: each fight starts with ${countWord(n)} attack${n === 1 ? '' : 's'} kept for later.` } },
    vanguard: { name: 'Vanguard', tier: 2, tags: ['tempo', 'flank'], flag: 'vanguard',
      text: 'Once a fight, after it moves toward the horrors without attacking, it gets another maneuver, then a tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 3 && I_(t).rank <= 6, stack: { kind: 'add', line: n => `Vanguard x${n}: ${timesCap(n)} a fight, a step more and then an attack after a move toward the horrors.` } },
    chainScout: { name: 'Chain Scout', tier: 2, tags: ['probe', 'intel'], icon: 'r_survey', flag: 'chainScout',
      text: 'Once a fight, after it makes a Recon (a probe, or a kept Recon drawn), it keeps another for later.',
      fits: t => t === 'runner' || t === 'seer', stack: { kind: 'add', line: n => `Chain Scout x${n}: ${timesCap(n)} a fight, a Recon keeps another.` } },
    opportunist: { name: 'Opportunist', tier: 2, tags: ['flank', 'tempo'], flag: 'opportunist',
      text: 'Once a turn, when an attack of yours draws back from a horror beside it, it gets a tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 2 && I_(t).rank <= 5, stack: { kind: 'add', line: n => `Opportunist x${n}: up to ${countWord(n)} attack${n === 1 ? '' : 's'} a turn after your draw-backs beside it.` } },
    // The base rule made an ability (the owner, 9 Dec 2026): js/expansions.js.
    exploitation: { name: 'Exploitation', tier: 1, tags: ['tempo', 'elite'], flag: 'exploitation',
      text: 'Once a turn, when it attacks and destroys a horror that was already revealed, another piece of yours gets a maneuver.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Exploitation x${n}: up to ${countWord(n)} maneuver${n === 1 ? '' : 's'} a turn, one for each revealed horror it destroys.` } },
    relentless: { name: 'Relentless', tier: 3, tags: ['elite', 'tempo'], flag: 'relentless',
      text: 'Once a fight, after it wins an attack, it gets another tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 5, stack: { kind: 'add', line: n => `Relentless x${n}: ${timesCap(n)} a fight, a won attack is followed by another.` } },
    commandingPresence: { name: 'Commanding Presence', tier: 3, tags: ['tempo', 'swarm'], flag: 'commandingPresence',
      text: 'Once a fight, after it moves or attacks, a lower-ranked piece beside it gets a tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 6, stack: { kind: 'add', line: n => `Commanding Presence x${n}: ${timesCap(n)} a fight, a lower rank beside it acts after it.` } },
    unseenHand: { name: 'Unseen Hand', tier: 1, tags: ['deceive', 'tempo'], flag: 'unseenHand',
      text: 'Once a fight, as a free action, it trades squares with a friend beside it. Both are seen to move.',
      fits: t => I_(t).mover && I_(t).rank <= 4, stack: { kind: 'add', line: n => `Unseen Hand x${n}: ${timesCap(n)} a fight, it trades squares with a friend beside it.` } },
    deathlessAdvance: { name: 'Deathless Advance', tier: 2, tags: ['attrition', 'tempo'], flag: 'deathlessAdvance',
      text: 'Once a fight, when it rises again (the Drowned, Hollow Return, the Raise, a Recruiter), it keeps a maneuver for later.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Deathless Advance x${n}: ${timesCap(n)} a fight, a rising keeps a maneuver.` } },
    perfectInstinct: { name: 'Perfect Instinct', tier: 2, tags: ['intel', 'probe'], flag: 'perfectInstinct',
      text: 'Once a fight, when it is revealed, it keeps a Recon for later.',
      fits: t => t === 'runner' || t === 'seer' || t === 'assassin', stack: { kind: 'add', line: n => `Perfect Instinct x${n}: ${timesCap(n)} a fight, being seen keeps a Recon.` } },
    // The Grand Army's veteran abilities (js/expansions.js): only: 'grandarmy', each offered under its flag.
    commissioned: { name: 'Commissioned', tier: 2, only: 'grandarmy', tags: ['tempo', 'elite'], flag: 'commissioned',
      text: 'Once a turn, when it wins an attack, a lower-ranked piece beside it gets a tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 4, stack: { kind: 'add', line: n => `Commissioned x${n}: up to ${countWord(n)} command${n === 1 ? '' : 's'} a turn, one for each won attack.` } },
    entrenched: { name: 'Entrenched', tier: 1, only: 'grandarmy', tags: ['fort', 'swarm'], flag: 'entrenched',
      text: 'Defends one rank higher while two or more friends stand beside it.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Entrenched x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher beside two or more friends.` } },
    seasoned: { name: 'Seasoned', tier: 2, only: 'grandarmy', tags: ['elite', 'fort'], flag: 'seasoned',
      text: 'Once a fight, when its attack would end in a tie that destroys both, it draws back instead. Both are revealed.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Seasoned x${n}: ${timesCap(n)} a fight, a tie that would destroy both draws it back instead.` } },
    regimentalColours: { name: 'Regimental Colours', tier: 2, only: 'grandarmy', tags: ['swarm', 'fort'], flag: 'regimentalColours',
      text: 'Your 1s, 2s and 3s beside it defend one rank higher.',
      fits: t => I_(t).mover && I_(t).rank >= 5, stack: { kind: 'add', line: n => `Regimental Colours x${n}: your 1s, 2s and 3s beside it defend ${countWord(n)} rank${n === 1 ? '' : 's'} higher.` } },
    leadFromFront: { name: 'Lead from the Front', tier: 3, only: 'grandarmy', tags: ['tempo', 'swarm'], flag: 'leadFromFront',
      text: 'Once a fight, when it wins an attack with a friend beside the horror, a piece beside it gets a tactical action.',
      fits: t => I_(t).mover && I_(t).rank >= 4, stack: { kind: 'add', line: n => `Lead from the Front x${n}: ${timesCap(n)} a fight, a supported win is followed by a friend’s attack.` } },
    // The Dig's engineering abilities (js/expansions.js): only: 'dig', each offered under its flag.
    shoring: { name: 'Shoring', tier: 1, only: 'dig', tags: ['fort', 'engineer'], flag: 'shoring',
      text: 'Defends one rank higher beside shelving your side knocked down or a burrow mouth.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Shoring x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher beside ground your side altered.` } },
    excavator: { name: 'Excavator', tier: 1, only: 'dig', tags: ['engineer', 'attrition'], flag: 'excavator',
      text: 'When a buried find is dug up in a fight it fought, recover 1 sanity.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Excavator x${n}: recover ${n} sanity for each find dug up in a fight it fought.` } },
    breachEngineer: { name: 'Breach Engineer', tier: 2, only: 'dig', tags: ['engineer', 'tempo'], flag: 'breachEngineer',
      text: 'Once a turn, when it clears a trap, a friend beside it gets a maneuver.',
      fits: t => t === 'sapper', stack: { kind: 'add', line: n => `Breach Engineer x${n}: up to ${countWord(n)} move${n === 1 ? '' : 's'} a turn, one for each trap cleared.` } },
    subterraneanHunter: { name: 'Subterranean Hunter', tier: 2, only: 'dig', tags: ['elite', 'flank'], flag: 'subterraneanHunter',
      text: 'Attacks one rank higher out of a tunnel or a burrow.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Subterranean Hunter x${n}: attacks ${countWord(n)} rank${n === 1 ? '' : 's'} higher out of a tunnel or burrow.` } },
    surveyor: { name: 'Surveyor', tier: 1, only: 'dig', tags: ['intel', 'engineer'], flag: 'surveyor',
      text: 'The first time each fight it goes through a burrow, it keeps a Recon for later.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Surveyor x${n}: its first ${countWord(n)} burrow passage${n === 1 ? '' : 's'} each fight keep a Recon.` } },
    // The Order's flagged tide-marks (js/expansions.js): only: 'order', each offered under its flag where the tide's marks
    // are (Binding, immersion: tideMarksFor).
    saltbound: { name: 'Saltbound', tier: 2, only: 'order', tags: ['fort'], track: 'tide', flag: 'saltbound',
      text: 'Defends one rank higher beside your flood. It can never draw back.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Saltbound x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher beside your flood; never draws back.` } },
    theReturned: { name: 'The Returned', tier: 2, only: 'order', tags: ['attrition', 'tempo'], track: 'tide', flag: 'theReturned',
      text: 'The first time it rises in a fight, it keeps a tactical action for later. Its fall costs 1 sanity more.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `The Returned x${n}: its first ${countWord(n)} rising${n === 1 ? '' : 's'} a fight keep a tactical action; its fall costs ${n} sanity more.` } },
    consecrated: { name: 'Consecrated', tier: 2, only: 'order', tags: ['elite'], track: 'tide', flag: 'consecrated',
      text: 'Once your side has read a rite in a fight, it fights one rank higher. It starts every fight revealed.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Consecrated x${n}: after a rite, it fights ${countWord(n)} rank${n === 1 ? '' : 's'} higher. It starts every fight revealed.` } },
    theVessel: { name: 'The Vessel', tier: 1, only: 'order', tags: ['attrition'], track: 'tide', flag: 'theVessel',
      text: 'The first time it falls in a fight, you recover 2 sanity. It is never raised.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `The Vessel x${n}: its first fall each fight returns ${2 * n} sanity. It is never raised.` } },
    joinedInPrayer: { name: 'Joined in Prayer', tier: 1, only: 'order', tags: ['fort', 'swarm'], track: 'tide', flag: 'joinedInPrayer',
      text: 'Defends one rank higher beside another tide-marked piece. With no friend beside it, it fights one rank lower.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Joined in Prayer x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher beside a tide-marked friend; alone, one rank lower.` } },
    // The Kennel's pack abilities (js/expansions.js): only: 'kennel', each offered under its flag (the runts and
    // newcomers draw them).
    burrower: { name: 'Burrower', tier: 1, only: 'kennel', tags: ['swarm', 'flank'], flag: 'burrower',
      text: 'It may pass through a square holding a pile of your dogs, to the square beyond, as one step.',
      fits: t => I_(t).mover, stack: { kind: 'custom', max: 1, line: n => `Burrower x${n}: passes through a pile of your dogs to the square beyond. Further copies add nothing.` } },
    packGuard: { name: 'Pack Guard', tier: 1, only: 'kennel', tags: ['swarm', 'fort'], flag: 'packGuard',
      text: 'Defends one rank higher while another dog stands beside it.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Pack Guard x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher beside another dog.` } },
    scentOfBlood: { name: 'Scent of Blood', tier: 2, only: 'kennel', tags: ['intel', 'elite'], flag: 'scentOfBlood',
      text: 'Attacks one rank higher against a horror you have identified (seen, other than at the start, or narrowed to one kind).',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Scent of Blood x${n}: attacks ${countWord(n)} rank${n === 1 ? '' : 's'} higher against an identified horror.` } },
    runt: { name: 'Runt', tier: 1, only: 'kennel', tags: ['swarm', 'fort'], flag: 'runt',
      text: 'Defends one rank higher against a higher rank while a friend stands beside it.',
      fits: t => I_(t).mover && I_(t).rank <= 3, stack: { kind: 'add', line: n => `Runt x${n}: defends ${countWord(n)} rank${n === 1 ? '' : 's'} higher against a higher rank, with a friend beside it.` } },
    denMother: { name: 'Den Mother', tier: 2, only: 'kennel', tags: ['swarm', 'attrition'], flag: 'denMother',
      text: 'Once a fight, when it falls, the next piece in the kennel comes out at once as well.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Den Mother x${n}: ${timesCap(n)} a fight, its fall calls one more out of the kennel.` } },
    packLeader: { name: 'Pack Leader', tier: 3, only: 'kennel', tags: ['swarm', 'tempo'], flag: 'packLeader',
      text: 'Once a fight, after it moves, each dog within two squares of it steps one square toward it.',
      fits: t => I_(t).mover && I_(t).rank >= 3, stack: { kind: 'add', line: n => `Pack Leader x${n}: ${timesCap(n)} a fight, the dogs near it close on it after it moves.` } },
    // The Asylum's clinical abilities (js/expansions.js): only: 'asylum', each offered under its flag.
    observation: { name: 'Observation', tier: 1, only: 'asylum', tags: ['intel', 'probe'], flag: 'observation',
      text: 'Attacks one rank higher against a horror you have learned anything of (seen in the fight, or a pencil mark).',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Observation x${n}: attacks ${countWord(n)} rank${n === 1 ? '' : 's'} higher against a horror you have learned anything of.` } },
    clinicalDetachment: { name: 'Clinical Detachment', tier: 1, only: 'asylum', tags: ['intel', 'attrition'], flag: 'clinicalDetachment',
      text: 'While it stands, the first horror sighted in a fight that would cost sanity costs none.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Clinical Detachment x${n}: while it stands, the first ${countWord(n)} sighting${n === 1 ? '' : 's'} a fight that would cost sanity cost none.` } },
    attendantsGrip: { name: 'Attendant’s Grip', tier: 2, only: 'asylum', tags: ['fort', 'swarm'], flag: 'attendantsGrip',
      text: 'It counts twice toward holding a horror down.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Attendant’s Grip x${n}: it counts ${countWord(n + 1)} times toward holding a horror down.` } },
    treatmentResponse: { name: 'Treatment Response', tier: 2, only: 'asylum', tags: ['tempo'], flag: 'treatmentResponse',
      text: 'Once a turn, after it destroys a held horror, it gets a maneuver.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Treatment Response x${n}: up to ${countWord(n)} move${n === 1 ? '' : 's'} a turn, one after each held horror it destroys.` } },
    specimenNotes: { name: 'Specimen Notes', tier: 1, only: 'asylum', tags: ['attrition'], flag: 'specimenNotes',
      text: 'When a fight is won, recover 1 sanity for each of your mutated pieces still standing.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Specimen Notes x${n}: a won fight returns ${n} sanity for each mutated piece standing.` } },
    compulsion: { name: 'Compulsion', tier: 1, only: 'asylum', tags: ['intel', 'probe'], flag: 'compulsion',
      text: 'Once a fight, when your side Restrains or Seizes a horror, it keeps a Recon for later.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Compulsion x${n}: ${timesCap(n)} a fight, a Restraint or Seize keeps it a Recon.` } },
    // The Burglars' abilities (js/expansions.js): only: 'burglars', each offered under its flag.
    catFooted: { name: 'Cat-footed', tier: 1, only: 'burglars', tags: ['deceive'], flag: 'catFooted',
      text: 'Once a fight, when anything but a fight would reveal it while it wears a disguise, the disguise falls instead and it stays hidden.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Cat-footed x${n}: ${timesCap(n)} a fight, a disguise falls in its place.` } },
    secondStory: { name: 'Second Story', tier: 2, only: 'burglars', tags: ['flank', 'tempo'], flag: 'secondStory',
      text: 'Once a fight, after it wins a backstab, it gets a maneuver.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Second Story x${n}: ${timesCap(n)} a fight, a won backstab is followed by a move.` } },
    insideMan: { name: 'Inside Man', tier: 2, only: 'burglars', tags: ['intel', 'elite'], flag: 'insideMan',
      text: 'Attacks one rank higher against a horror you have identified (seen, other than at the start, or narrowed to one kind).',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Inside Man x${n}: attacks ${countWord(n)} rank${n === 1 ? '' : 's'} higher against an identified horror.` } },
    cutpurse: { name: 'Cutpurse', tier: 1, only: 'burglars', tags: ['flank', 'attrition'], flag: 'cutpurse',
      text: 'Each horror it destroys by a backstab pays 4 silver when the fight is won.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `Cutpurse x${n}: each horror it destroys by a backstab pays ${4 * n} silver.` } },
    falseTrail: { name: 'False Trail', tier: 1, only: 'burglars', tags: ['deceive', 'intel'], flag: 'falseTrail',
      text: 'Once a fight, when it wins a fight while it wore a disguise, it keeps a Recon for later.',
      fits: t => I_(t).mover, stack: { kind: 'add', line: n => `False Trail x${n}: ${timesCap(n)} a fight, a win in disguise keeps a Recon.` } },
  };
  const WATCH_TRAPS = ['bellSnare', 'dropGrate'];
  const watchTrap = piece => piece?.type === 'mine' ? WATCH_TRAPS.find(id => piece.quirks?.includes(id)) : undefined;
  /* Named specialists (docs/ROGUELIKE.md 4.5): fixed combinations at recruit rooms and the trader's specialist slot. */
  const RECRUIT_ROOMS = {
    barracks: { specialty: 'Infantry', name: 'Abandoned Barracks', roles: ['major', 'colonel', 'captain', 'warlord'] },
    scouts: { specialty: 'Scouts', name: 'Forgotten Encampment', roles: ['runner', 'seer', 'assassin'] },
    workshop: { specialty: 'Engineers', name: 'Workshop', roles: ['sapper', 'mine'] },
    hospital: { specialty: 'Medics', name: 'Field Hospital', roles: ['seer', 'sapper', 'major'], abilities: ['wary', 'steady', 'iron'] },
    quarters: { specialty: 'Officers', name: 'Officers’ Quarters', roles: ['captain', 'colonel', 'warlord'] },
    smugglers: { specialty: 'Infiltrators', name: 'Smugglers’ Passage', roles: ['assassin', 'martyr', 'seer'] },
  };
  const SPECIALISTS = {
    undertaker: { label: 'Undertaker', type: 'seer', quirks: ['wakeStep'], exceptional: true },
    falseColonel: { label: 'False Colonel', type: 'seer', quirks: ['colonelsFace'], exceptional: true },
    fieldMarshal: { label: 'Field Marshal', type: 'captain', quirks: ['marshalOrder'], exceptional: true },
    livingMine: { label: 'Living Mine', type: 'mine', quirks: ['livingMine'], exceptional: true },
    hollowMan: { label: 'Hollow Man', type: 'assassin', quirks: ['hollowReturn'], exceptional: true },
    executioner: { label: 'Executioner', type: 'major', quirks: ['executioner'], exceptional: true },
    locksmith: { label: 'Locksmith', type: 'sapper', quirks: ['lockstep', 'scavenger'], exceptional: true },
    lanternKeeper: { label: 'Lantern Keeper', type: 'seer', quirks: ['groundreader', 'signaller', 'wary'], exceptional: true },
    gateWarden: { label: 'Gate Warden', type: 'mine', quirks: ['warden', 'decoy'], exceptional: true },
    standardBearer: { label: 'Standard Bearer', type: 'major', quirks: ['standardBearer', 'rally', 'bodyguard'], exceptional: true },
    forlornHope:   { label: 'Forlorn Hope', type: 'martyr', quirks: ['fleet'] },
    lancer:        { label: 'Lancer', types: ['major', 'colonel'], quirks: ['quick'] },
    vedette:       { label: 'Vedette', type: 'seer', quirks: ['fleet'] },
    colourGuard:   { label: 'Colour Guard', type: 'major', quirks: ['rally'] },
    levy:          { label: 'Levy', type: 'runner', quirks: ['marked'], strength0: true },
    pioneerCharge: { label: 'Pioneer Charge', type: 'mine', quirks: ['creeping'] },
    signalPicket:  { label: 'Signal Picket', type: 'runner', quirks: ['signaller'] },
  };
  // The Order's tide-marks (the Binding's mark): each with its price.
  const TIDE_MARKS = ['drowned', 'barnacled', 'hollow'];
  // The tide's marks a descent may draw: the three, and each flagged one whose flag is on (js/expansions.js).
  const tideMarksFor = flags => TIDE_MARKS.concat(['saltbound', 'theReturned', 'consecrated', 'theVessel', 'joinedInPrayer'].filter(q => flags && flags[q]));
  // Whether the engine can run ability q on a piece of this type (QUIRKS[q].runs, every mover by default).
  const abilityRuns = (q, type) => !!(QUIRKS[q] && I_(type) && (QUIRKS[q].runs ? QUIRKS[q].runs(type) : I_(type).mover));
  const EARNABLE = Object.keys(QUIRKS).filter(q => !QUIRKS[q].curse && !QUIRKS[q].only && !QUIRKS[q].flag);
  // The common pool for a run (js/run.js): EARNABLE, and each flagged ability whose flag the run holds.
  // An expedition's own flagged abilities (only: its id) join its pool too (party: run.startId). A track's own (the Order's
  // tide-marks, the Works' fittings: track) come only by their track.
  const earnableFor = (flags, party) => EARNABLE.concat(Object.keys(QUIRKS).filter(q => QUIRKS[q].flag && !QUIRKS[q].track && (!QUIRKS[q].only || QUIRKS[q].only === party) && !QUIRKS[q].curse && flags && flags[QUIRKS[q].flag]));
  // The curses are never doubled by the Copying Press (docs/STACKING.md 5.2): the engine learns which they are here.
  Engine.setUndoubled(Object.keys(QUIRKS).filter(q => QUIRKS[q].curse));
  // A flagged ability plays only while its side has its flag on (Engine.quirkN).
  if (Engine.setFlaggedQuirks) Engine.setFlaggedQuirks(Object.fromEntries(Object.keys(QUIRKS).filter(q => QUIRKS[q].flag).map(q => [q, QUIRKS[q].flag])));
  const TIER_NAME = { 1: 'Common', 2: 'Uncommon', 3: 'Rare' };

  /* ---------- Relics ---------- */
  const RELICS = {
    counterfeit_obituary: { name: 'The Mourner’s Duplicate Leaf', lore: 'The date is 1871. The same name is entered twice, once in ink and once in salt.', icon: 'r_counterfeit_obituary',
      rarity: 'rare', floorMin: 3, price: 120, tags: ['attrition', 'swarm'], mods: { counterfeitObituary: 1 },
      text: 'Once a fight for each copy, destroy a horror by attacking. A revealed copy of it joins you on the square your attacker left, if empty, for this fight.',
      works: 'Strong attackers and room to leave a new mover behind.',
      against: 'Traps and fights where opponents mostly draw back.',
      links: { with: ['u:captain', 'blood_on_bayonet'], against: [] },
      stack: { kind: 'add', line: n => `The Mourner’s Duplicate Leaf x${n}: create up to ${n} copies of destroyed horrors a fight.` } },
    lullaby_legs: { name: 'The Binder’s Fourth Clasp', lore: 'Three clasps hold the Lullaby shut. The fourth opens when the singing stops.', icon: 'r_lullaby_legs',
      rarity: 'rare', floorMin: 3, price: 110, tags: ['fort', 'deceive'], mods: { lullabyLegs: 1 },
      text: 'Once a fight for each copy, when a horror clears one of your traps, your book scuttles to a safe square beside it, farther from the attacker, and is revealed.',
      works: 'Trap screens with open ground around your Lullaby.',
      against: 'Packed back rows and attacks that can follow a revealed book.',
      links: { with: ['u:mine', 'iron_foundry'], against: [] },
      stack: { kind: 'add', line: n => `The Binder’s Fourth Clasp x${n}: your book may flee ${n} times a fight.` } },
    surveyors_chain: { name: "Surveyor’s Chain", lore: "A chain whose links have been measured against the town’s oldest walls.", icon: 'r_surveyors_chain', rarity: 'uncommon', price: 85,
      tags: ["intel","engineer"], mods: { surveyorsChain: 1 }, text: "Once a fight, clearing a trap of theirs tells you whether a hidden horror beside it is rank 4 or higher. If there is nothing to learn, the use is kept.",
      stack: { kind: 'add', line: n => `Surveyor’s Chain x${n}: ${n} times a fight, clearing a trap of theirs tells you whether a hidden horror beside it is rank 4 or higher.` },
      works: "Sappers and rewards for clearing traps.", against: "Fights with few enemy traps or useful hidden neighbours.", links: { with: ["u:sapper","salvagers_pact","q:scavenger"], against: [] } },
    empty_cartridge_box: { name: "The Empty Cartridge Box", lore: "There is room for one more cartridge. There always has been.", icon: 'r_empty_cartridge_box', action: true, rarity: 'common', price: 55,
      tags: ["tempo","swarm"], mods: { emptyCartridge: 1 }, text: "The first rank 1 or 2 of yours to fall each fight gives another 1 or 2 of yours a maneuver on your next turn.",
      stack: { kind: 'add', line: n => `The Empty Cartridge Box x${n}: the first ${n} of your 1s and 2s to fall each fight each give another 1 or 2 a maneuver on your next turn.` },
      works: "Low-rank movers and armies that can exploit an extra step.", against: "Armies with few spare rank 1 or 2 movers.", links: { with: ["u:runner","u:assassin","conscription"], against: [] } },
    second_muster: { name: "The Sergeant’s Roll-Call Board", lore: 'A board of names chalked for roll call. The first call counted the living; the second does not.', icon: 'r_second_muster', action: true, rarity: 'uncommon', price: 85,
      tags: ["swarm","attrition"], mods: { secondMuster: 1 }, text: "When your first fresh reserve arrives each fight, choose a mover of yours beside it before another piece of yours falls. It fights one rank higher in its next attack.",
      stack: { kind: 'add', line: n => `The Sergeant’s Roll-Call Board x${n}: the piece you choose beside your first fresh reserve keeps ${n} tactical action${n === 1 ? '' : 's'} for later.` },
      works: "Fresh reserve recruits and adjacent friendly movers.", against: "Armies without a way to bring fresh reserves into battle.", links: { with: ["reserve_battalion","second_line","final_muster"], against: [] } },
    clerks_carbon: { name: "The Clerk’s Carbon", lore: "A duplicate of a requisition that nobody remembers writing.", icon: 'r_clerks_carbon', rarity: 'rare', floorMin: 3, price: 120,
      tags: ["intel","flank"], run: { clerksCarbon: 1 }, text: "Once a floor, when your striking 1 destroys a revealed horror above rank 1 by attacking, you are offered training for one piece after the fight, for 23 silver (half the tutor’s fee).",
      stack: { kind: 'add', line: n => `The Clerk’s Carbon x${n}: ${n} times a floor, at 23 silver each.` },
      works: "Assassins and ways to reveal higher-ranked targets before attacking.", against: "Armies without assassins or reliable identification.", links: { with: ["u:assassin","executioners_contract","captured_orders"], against: [] } },
    tide_stained_psalter: { name: "Tide-stained Psalter", lore: "The prayers are written in the hands of those who have drowned.", icon: 'r_tide_stained_psalter', rarity: 'rare', floorMin: 3, price: 120,
      tags: ["attrition"], mods: { tidePsalter: 1 }, text: "The first time in a fight that a mover of yours that came back from falling wins an attack, recover 5 sanity. Fresh reserves do not count.",
      stack: { kind: 'add', line: n => `Tide-stained Psalter x${n}: a mover of yours that came back from falling restores ${5 * n} sanity with its first winning attack each fight.` },
      works: "Resurrection and revived movers able to win attacks.", against: "Armies without a way to raise fallen movers.", links: { with: ["q:drowned","conscription"], against: [] } },
    broken_spring: { name: "The Broken Spring", lore: "It failed at the stroke of midnight and has been ticking ever since.", icon: 'r_broken_spring', rarity: 'uncommon', price: 85,
      party: 'works', tags: ["engineer","tempo"], mods: { brokenSpring: 1 }, text: "Instead of using an earned full-steam bonus move, you may transfer one steam to another engine of yours within two squares.",
      stack: { kind: 'add', line: n => `The Broken Spring x${n}: transfer one steam instead of a full-steam bonus move to an engine within ${1+n} squares.` },
      works: "Multiple steam engines and abilities that build steam.", against: "A lone engine or no available full-steam bonus move.", links: { with: ["p:works","q:flywheel"], against: [] } },
    watchmans_chalk: { name: "The Watchman’s Chalk", lore: "A white mark on a door was once enough to keep the night outside.", icon: 'r_watchmans_chalk', action: true, rarity: 'common', price: 55,
      tags: ["fort","flank"], mods: { watchChalk: 1 }, text: "When a horror clears your trap, its square is marked until another piece of yours falls. The first mover of yours to enter it fights one rank higher in its next attack.",
      stack: { kind: 'add', line: n => `The Watchman’s Chalk x${n}: the first piece of yours to enter a cleared trap’s square gets ${n} tactical action${n === 1 ? '' : 's'}.` },
      works: "Friendly traps and movers close enough to reclaim their squares.", against: "Armies with few traps or no nearby follow-up movers.", links: { with: ["u:mine","covered_pit","u:major"], against: [] } },
    // A standard rule (the flag wireSegments, approved by the owner 7 Dec 2026): offered while it is on, as in every descent.
    spare_spool: { name: 'The Spare Spool', lore: 'Every watchman carries a second coil, and a third for the nights that need it.', icon: 'r_spare_spool', rarity: 'uncommon', price: 85,
      party: 'watch', flag: 'wireSegments', tags: ['trap', 'fort'], mods: { wireSegments: 1 },
      text: 'Once your wire is drawn, draw it once more each fight as a further segment between two other aligned traps. Every segment stands at once; each breaks alone when one of its traps falls.',
      howto: 'The Spare Spool (the Watch): once Draw the Wire (G) has drawn the wire, press G again to draw a further segment between two other traps on one row or column, once a fight for each copy. Both traps are shown. Every segment kills the horrors that cross it, follows its traps as they move, and breaks alone when one of them falls.',
      stack: { kind: 'add', line: n => `The Spare Spool x${n}: ${n} more segment${n === 1 ? '' : 's'} of wire each fight, each between another pair of aligned traps.` },
      works: 'Many traps sharing rows and columns, and Draw the Wire.', against: 'Few traps, or traps that never line up.', links: { with: ['p:watch', 'u:mine'], against: [] } },
    unposted_letter: { name: "The Unposted Letter", lore: "It is addressed to the man who will eventually read it.", icon: 'r_unposted_letter', rarity: 'uncommon', price: 85,
      tags: ["intel"], mods: { unpostedLetter: 1 }, text: "Once a fight, when a horror draws back from an attack, learn whether another hidden horror within two squares outranks it. If no useful comparison is available, keep the use.",
      stack: { kind: 'add', line: n => `The Unposted Letter x${n}: up to ${n} horror draw-backs a fight yield a useful rank comparison for another hidden horror within two squares.` },
      works: "Enemy withdrawals with another hidden mover nearby.", against: "Fights against enemies that rarely withdraw.", links: { with: ["deep_recon","captured_orders"], against: [] } },
    red_fuse: { name: 'The Red Fuse', lore: 'A coil of slow match dyed red, so the quarrymen could find it again in the dust.', icon: 'r_red_fuse', rarity: 'rare', price: 0, evolution: 'silver_dagger',
      tags: ['tempo', 'flank'], mods: { redFuse: 1 },
      text: 'The Quarrymen’s Dynamite evolution. When your striking 1 destroys a piece above rank 1 by attacking, it gets another tactical action: once a fight for each copy of the Dynamite.',
      stack: { kind: 'add', line: n => `The Red Fuse x${n}: ${n} tactical action${n === 1 ? '' : 's'} a fight for each copy of the Dynamite.` },
      works: 'The Quarrymen’s Dynamite and assassins.', against: 'Armies without assassins.',
      links: { with: ['silver_dagger', 'u:assassin'], against: [] } },
    black_powder: { name: 'The Black Powder', lore: 'A keg of blasting powder from the granite works, stencilled with a date and the word DRY.', icon: 'r_black_powder', action: true, rarity: 'rare', price: 0, evolution: 'silver_dagger',
      tags: ['swarm', 'flank'], mods: { blackPowder: 1 },
      text: 'The Quarrymen’s Dynamite evolution. When your striking 1 destroys a piece above rank 1 by attacking, your striking 1s beside it fight one rank higher in their next attack for each copy of the Dynamite.',
      stack: { kind: 'add', line: n => `The Black Powder x${n}: ${n} tactical action${n === 1 ? '' : 's'} a fight for each copy of the Dynamite.` },
      works: 'The Quarrymen’s Dynamite and groups of assassins.', against: 'Lone assassins.',
      links: { with: ['silver_dagger', 'u:assassin'], against: [] } },
    /* The revised catalog's evolutions, part E1 (docs/RELIC_CATALOG.md, Evolutions): branches of four base relics, offered
     * as the Quarrymen’s Dynamite’s are (a master's card from Floor III, js/run.js evolutionCard; EVOLUTIONS below), each behind its own
     * flag, never in a shop, a reward pool, the fence, the Antiquary or an event. A branch's own copies scale it; the base's
     * copies keep scaling the base (its sanity, radius, risings or uses), so nothing is counted twice. */
    book_of_pardons: { name: 'The Book of Pardons', lore: 'Sister Hester’s second ledger: the pardoned sign it themselves, and some sign it twice.', icon: 'r_book_of_pardons', rarity: 'rare', price: 0, evolution: 'mercy_ledger', flag: 'bookOfPardons',
      tags: ['probe', 'attrition'], mods: { bookOfPardons: 1 },
      text: 'Mercy Ledger evolution. The first time each piece of yours draws back from an attack in a fight, recover 1 more sanity. A piece that has drawn back in two different fights learns a compatible ability, and again at every second fight after.',
      stack: { kind: 'add', line: n => `The Book of Pardons x${n}: ${n} more sanity for each piece’s first draw-back in a fight, and ${n} abilit${n === 1 ? 'y' : 'ies'} at every second fight it draws back.` },
      works: 'Soldiers that probe and draw back, fight after fight.', against: 'Armies that never draw back.',
      links: { with: ['mercy_ledger', 'q:wary'], against: [] } },
    book_of_cowards: { name: 'The Book of Cowards', lore: 'The same ledger, kept by a less forgiving hand. Every name in it is underlined.', icon: 'r_book_of_cowards', rarity: 'rare', price: 0, evolution: 'mercy_ledger', flag: 'bookOfCowards',
      tags: ['probe', 'elite'], mods: { bookOfCowards: 1 },
      text: 'Mercy Ledger evolution. The first time each piece of yours draws back from an attack in a fight, it fights two ranks higher for the rest of the fight.',
      stack: { kind: 'add', line: n => `The Book of Cowards x${n}: ${2 * n} ranks higher for the rest of the fight after a piece’s first draw-back.` },
      works: 'Probing attacks that draw back, then return.', against: 'Armies that never draw back.',
      links: { with: ['mercy_ledger', 'q:wary'], against: [] } },
    listening_wire: { name: 'The Listening Wire', lore: 'The tripwire hums for a long while after it is struck, and the hum carries.', icon: 'r_listening_wire', rarity: 'rare', price: 0, evolution: 'tripwire', flag: 'listeningWire',
      tags: ['intel', 'trap'], mods: { listeningWire: 1 },
      text: 'The Gamekeeper’s Tripwire evolution. When one of your traps destroys a horror that attacked it, the two hidden horrors that move nearest the square it attacked from are revealed.',
      stack: { kind: 'add', line: n => `The Listening Wire x${n}: ${2 * n} hidden horrors revealed by each trap that destroys its attacker.` },
      works: 'Traps set where the horrors must come.', against: 'Hosts rich in 3s, which clear a trap without setting it off.',
      links: { with: ['tripwire', 'u:mine'], against: [] } },
    wiremans_purse: { name: 'The Wireman’s Purse', lore: 'Paid by the yard of wire, and by the man the wire caught.', icon: 'r_wiremans_purse', rarity: 'rare', price: 0, evolution: 'tripwire', flag: 'wiremansPurse',
      tags: ['trap', 'attrition'], mods: { wiremansPurse: 1 },
      text: 'The Gamekeeper’s Tripwire evolution. When one of your traps destroys a horror that attacked it, take 8 silver.',
      stack: { kind: 'add', line: n => `The Wireman’s Purse x${n}: ${8 * n} silver for each trap that destroys its attacker.` },
      works: 'Traps set where the horrors must come.', against: 'Hosts rich in 3s, which clear a trap without setting it off.',
      links: { with: ['tripwire', 'u:mine'], against: [] } },
    peoples_muster: { name: 'The Spare Slips', lore: 'Slips of names put back into the draft wheel. More come out than went in.', icon: 'r_peoples_muster', rarity: 'rare', price: 0, evolution: 'conscription', flag: 'peoplesMuster',
      tags: ['attrition', 'swarm'], mods: { peoplesMuster: 1 },
      text: 'The Draft Wheel evolution. Each time the Draft Wheel stands a piece up, the next lowest of your fallen 1s and 2s stands up with it, revealed, on your back row, where there is room.',
      stack: { kind: 'add', line: n => `The Spare Slips x${n}: ${n} more of your fallen 1s and 2s stand up with each piece the Draft Wheel stands up.` },
      works: 'Runners and martyrs spent early.', against: 'A full back row.',
      links: { with: ['conscription', 'u:runner', 'u:martyr'], against: [] } },
    chosen_muster: { name: 'The Picked Slips', lore: 'Slips written out again in a fair hand, each name underlined. The men they call come ready.', icon: 'r_chosen_muster', rarity: 'rare', price: 0, evolution: 'conscription', flag: 'chosenMuster',
      tags: ['attrition', 'tempo'], mods: { chosenMuster: 1 },
      text: 'The Draft Wheel evolution. Each piece the Draft Wheel stands up holds one more ability it can take, for the rest of the fight, and keeps a maneuver for later.',
      stack: { kind: 'add', line: n => `The Picked Slips x${n}: ${n} more abilit${n === 1 ? 'y' : 'ies'} and ${n} kept maneuver${n === 1 ? '' : 's'} for each piece the Draft Wheel stands up.` },
      works: 'Runners and martyrs spent early.', against: 'A full back row.',
      links: { with: ['conscription', 'u:runner', 'u:martyr'], against: [] } },
    wandering_bastion: { name: 'The Engineer’s Wheeled Gabion', lore: 'A wicker gabion on iron wheels, from the Society’s stores. It is found each morning a few feet from where it was left.', icon: 'r_wandering_bastion', rarity: 'rare', price: 0, evolution: 'engineers_kit', flag: 'wanderingBastion',
      tags: ['engineer', 'tempo'], mods: { wanderingBastion: 1 },
      text: 'Engineer’s Kit evolution. In each fight the Kit has as many uses again, and these come first and are free: raising or clearing with one leaves your turn’s move.',
      stack: { kind: 'add', line: n => `The Engineer’s Wheeled Gabion x${n}: ${n} free use${n === 1 ? '' : 's'} of the Kit for each of its own, in each fight.` },
      works: 'A 3 near the lanes you mean to shut, or to open.', against: 'An army with no 3 left.',
      links: { with: ['engineers_kit', 'u:sapper'], against: [] } },
    iron_bastion: { name: 'The Engineer’s Iron Mantlet', lore: 'An iron mantlet riveted to the barricade’s back. The men behind it stand straighter.', icon: 'r_iron_bastion', rarity: 'rare', price: 0, evolution: 'engineers_kit', flag: 'ironBastion',
      tags: ['engineer', 'fort'], mods: { ironBastion: 1 },
      text: 'Engineer’s Kit evolution. A piece of yours attacked while beside a barricade your Kit raised fights two ranks higher.',
      stack: { kind: 'add', line: n => `The Engineer’s Iron Mantlet x${n}: ${2 * n} ranks higher when attacked beside a barricade your Kit raised.` },
      works: 'Barricades raised beside the soldiers that hold a lane.', against: 'An army with no 3 left.',
      links: { with: ['engineers_kit', 'u:sapper'], against: [] } },
    /* The evolutions, part E2 (docs/RELIC_CATALOG.md, Evolutions): branches of the Funeral Bell, the Broken Spring (the
     * Works' alone), Crane's Duelist's Purse and Twin Graves, offered as part E1's are. Each plays only while its base is
     * held, and its own copies scale it. */
    toll_of_returning: { name: 'The Bell Tower’s Fee Box', lore: 'The sexton rings the dead home for a fee, and gives back half of it when they come.', icon: 'r_toll_of_returning', rarity: 'rare', price: 0, evolution: 'funeral_bell', flag: 'tollReturning',
      tags: ['attrition'], run: { tollReturning: 1 },
      text: 'Funeral Bell evolution. The first fallen piece of yours you raise for a price (Raise’s sanity, the Overhaul’s parts) in each fight costs half as much, the half given back rounded down.',
      stack: { kind: 'add', line: n => `The Bell Tower’s Fee Box x${n}: the first ${n} paid raising${n === 1 ? '' : 's'} in each fight cost${n === 1 ? 's' : ''} half.` },
      works: 'Raising the fallen for sanity or parts.', against: 'Armies that never raise their dead.',
      links: { with: ['funeral_bell', 'p:order', 'p:works'], against: [] } },
    march_of_dead: { name: 'The Funeral Bell’s Rope', lore: 'When the bell has no clapper, the dead ring it themselves, and those who hear it fall in.', icon: 'r_march_of_dead', rarity: 'legendary', price: 0, evolution: 'funeral_bell', flag: 'marchOfDead',
      tags: ['attrition', 'tempo'], mods: { marchOfDead: 1 },
      text: 'Funeral Bell evolution. When a fallen piece of yours returns, every piece of yours beside it keeps a maneuver for later and fights one rank higher in its next attack. The Bell’s maneuver goes to the pieces this does not reach.',
      stack: { kind: 'add', line: n => `The Funeral Bell’s Rope x${n}: each piece beside a returning piece keeps a maneuver and fights ${n} rank${n === 1 ? '' : 's'} higher in its next attack.` },
      works: 'Soldiers packed around the square the fallen return to.', against: 'Armies that never raise their dead.',
      links: { with: ['funeral_bell', 'p:order'], against: [] } },
    divided_current: { name: 'The Spring-Loaded Valve', lore: 'The Works’ boilers were piped together, one to the next, each joint held by a spring-loaded valve. None of them has run cold since.', icon: 'r_divided_current', rarity: 'rare', price: 0, evolution: 'broken_spring', flag: 'dividedCurrent', party: 'works',
      tags: ['engineer', 'tempo'], mods: { dividedCurrent: 1 },
      text: 'Broken Spring evolution. Each time the Spring passes a steam, one more steam goes to an engine of yours within its reach that has room, the emptiest first.',
      stack: { kind: 'add', line: n => `The Spring-Loaded Valve x${n}: ${n} more steam shared out each time the Spring passes one.` },
      works: 'Engines kept close together.', against: 'A lone engine.',
      links: { with: ['broken_spring', 'p:works'], against: [] } },
    central_furnace: { name: 'The Spring-Latched Firebox', lore: 'Every pipe in the Works runs, in the end, to one firebox, its door held by a spring latch. The stokers will not say which.', icon: 'r_central_furnace', rarity: 'legendary', price: 0, evolution: 'broken_spring', flag: 'centralFurnace', party: 'works',
      tags: ['engineer', 'tempo'], mods: { centralFurnace: 1 },
      text: 'Broken Spring evolution. As you arrange, choose an engine as your furnace (key R). As each turn of yours ends, the steam your engines within two squares of it build past full, and do not pass on, goes into it, up to its full.',
      howto: 'The Spring-Latched Firebox: as you arrange, select an engine and press R.',
      stack: { kind: 'add', line: n => `The Spring-Latched Firebox x${n}: ${n} furnace${n === 1 ? '' : 's'} chosen as you arrange.` },
      works: 'Engines left standing at full steam beside the furnace.', against: 'Engines always on the move.',
      links: { with: ['broken_spring', 'p:works'], against: [] } },
    gilded_duel: { name: 'Crane’s Gold-Stitched Purse', lore: 'The purse was re-stitched in gold thread after the fortieth duel. The thread has not been cut since.', icon: 'r_gilded_duel', rarity: 'rare', price: 0, evolution: 'duelists_purse', flag: 'gildedDuel',
      tags: ['flank', 'attrition'], run: { gildedDuel: 1 },
      text: 'Duelist’s Purse evolution. The Purse pays its bounty twice for each attack that destroys a higher printed rank.',
      stack: { kind: 'add', line: n => `Crane’s Gold-Stitched Purse x${n}: the Purse pays its bounty ${n + 1} times.` },
      works: 'Low ranks that bring down high ones.', against: 'Trades and defending victories.',
      links: { with: ['duelists_purse', 'u:assassin', 'q:slayer'], against: [] } },
    masters_duel: { name: 'Crane’s Blank Coin', lore: 'The faces on the coins are of the men Crane beat. The last coin is blank, for whoever beats him.', icon: 'r_masters_duel', rarity: 'rare', price: 0, evolution: 'duelists_purse', flag: 'mastersDuel',
      tags: ['elite'], run: { mastersDuel: 1 },
      text: 'Duelist’s Purse evolution. A piece of your army that has destroyed a higher printed rank three times in its own attacks, the Purse paying, learns a compatible ability, and again at every third.',
      stack: { kind: 'add', line: n => `Crane’s Blank Coin x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} at a piece’s every third victory over a higher rank.` },
      works: 'One low rank sent again and again against the high ones.', against: 'Victories spread across many soldiers.',
      links: { with: ['duelists_purse', 'officers_wager', 'u:assassin'], against: [] } },
    silent_graves: { name: 'The Bench by Twin Graves', lore: 'A bench beside the twin graves. Nobody speaks there, and those who sit a while go home calmer.', icon: 'r_silent_graves', rarity: 'rare', price: 0, evolution: 'twin_graves', flag: 'silentGraves',
      tags: ['attrition'], mods: { silentGraves: 1 },
      text: 'Twin Graves evolution. A tie in which your piece and a horror both fall (equal ranks, or a tie the Wrenhaven Spirit Level made) also restores 4 sanity.',
      stack: { kind: 'add', line: n => `The Bench by Twin Graves x${n}: ${4 * n} sanity for each such tie.` },
      works: 'Soldiers that meet horrors of their own rank.', against: 'Armies that outrank or are outranked by what they meet.',
      links: { with: ['twin_graves', 'great_leveller'], against: [] } },
    open_graves: { name: 'The Spade at Twin Graves', lore: 'A spade left leaning on the stone the mason never cut. In the morning the earth over that grave is always turned.', icon: 'r_open_graves', rarity: 'legendary', price: 0, evolution: 'twin_graves', flag: 'openGraves',
      tags: ['attrition'], mods: { openGraves: 1 },
      text: 'Twin Graves evolution. The first piece of yours to fall in a tie in each fight in which a horror falls too (equal ranks, or a tie the Wrenhaven Spirit Level made) comes back once the move is done, revealed, on your back row first, where there is room.',
      stack: { kind: 'add', line: n => `The Spade at Twin Graves x${n}: the first ${n} piece${n === 1 ? '' : 's'} to fall in such ties in each fight come${n === 1 ? 's' : ''} back.` },
      works: 'Soldiers that meet horrors of their own rank.', against: 'A full back row and full rows.',
      links: { with: ['twin_graves', 'great_leveller', 'funeral_bell'], against: [] } },
    officers_wager: { name: 'The Mess Wager Book', lore: 'Kept behind the bar of the officers’ mess: who would face whom, and at what odds. The winners are underlined.', icon: 'r_officers_wager', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['elite'], run: { officersWager: 1 }, text: 'Every third victory against a higher printed rank teaches the attacking piece a compatible ability.',
      stack: { kind: 'add', line: n => `The Mess Wager Book x${n}: teach ${n} compatible abilities for every three victories against higher ranks.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['duelists_purse'], against: [] } },
    executioners_contract: { name: 'The County Hangman’s Contract', lore: 'A contract of hire for the county’s hangman. The name is left blank, and the fee has been raised in pencil five times.', icon: 'r_executioners_contract', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['flank'], run: { executionersContract: 1 }, text: 'Every fifth time your striking 1 destroys a piece above rank 1 by attacking, you are offered a recruit draft with a striking 1 in it.',
      stack: { kind: 'add', line: n => `The County Hangman’s Contract x${n}: ${n} drafts for every five.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['silver_dagger'], against: [] } },
    salvagers_pact: { name: 'The Harbor-Master’s Grant', lore: 'A harbor-master’s grant of salvage on whatever the tide leaves at the quay, renewed each spring in the same hand.', icon: 'r_salvagers_pact', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['engineer'], run: { salvagersPact: 1 }, text: 'Every sixth trap cleared earns a bonus engineering relic draft.',
      stack: { kind: 'add', line: n => `The Harbor-Master’s Grant x${n}: earn ${n} engineering drafts for every six cleared traps.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['engineers_union'], against: [] } },
    nameless_army: { name: 'The Book of Aliases', lore: 'A Boston cracksman’s book of names, none of them his own. Three pages are blank but for a thumbprint.', icon: 'r_nameless_army', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['deceive'], run: { namelessArmy: 1 }, text: 'Win with three movers of yours still unrevealed to gain another copy of a held deception relic.',
      stack: { kind: 'add', line: n => `The Book of Aliases x${n}: gain ${n} extra copies of eligible deception relics after each qualifying victory.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['false_colors'], against: [] } },
    mercenary_charter: { name: 'The Shipping Office Articles', lore: 'Articles of hire from the shipping office on the quay, a line for each man taken on. Every third line carries a second signature.', icon: 'r_mercenary_charter', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['tempo'], run: { mercenaryCharter: 1 }, text: 'Every third recruit purchased earns a bonus specialist draft after your next victory.',
      stack: { kind: 'add', line: n => `The Shipping Office Articles x${n}: earn ${n} specialist drafts for every three recruits purchased.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['p:burglars'], against: [] } },
    benefactor: { name: 'The Subscribers’ Book', lore: 'The library’s list of its subscribers, every gift entered in a neat hand. The largest came from the lower end of Mercy Street.', icon: 'r_benefactor', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['tempo'], run: { benefactor: 1 }, text: 'Every 100 silver spent at the trader earns a bonus relic draft after your next victory.',
      stack: { kind: 'add', line: n => `The Subscribers’ Book x${n}: earn ${n} relic drafts for every 100 silver spent at the trader.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['p:burglars'], against: [] } },
    gilded_blade: { name: 'The Gilt-Collared Sword-Cane', lore: 'A sword-cane with a gilt collar. A notch is filed under the collar for each job, and a price scratched beside each notch.', icon: 'r_gilded_blade', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['flank'], run: { gildedBlade: 1 }, text: 'Successful assassinations earn progressively larger silver bounties during this descent.',
      stack: { kind: 'add', line: n => `The Gilt-Collared Sword-Cane x${n}: successive assassination bounties grow by ${3 * n} silver.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['silver_dagger'], against: [] } },
    quartermaster: { name: 'The Quartermaster’s Requisitions', lore: 'Every promotion at the post is entered here with the cost of a new coat. Each new coat came cheaper than the last.', icon: 'r_quartermaster', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['elite'], run: { quartermaster: 1 }, text: 'Each promotion makes your next purchased recruit 5 silver cheaper.',
      stack: { kind: 'add', line: n => `The Quartermaster’s Requisitions x${n}: each promotion banks ${5 * n} silver off your next purchased recruit.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['p:grandarmy'], against: [] } },
    black_market: { name: 'The Key to Tallow Court', lore: 'A key to a back room in Tallow Court, where the crew’s fence buys what the pawnbrokers will not touch.', icon: 'r_black_market', rarity: 'rare', floorMin: 3, price: 120, party: 'burglars',
      tags: ['deceive'], run: { blackMarket: 1 }, text: 'Every third relic fenced earns a rare relic draft after your next victory.',
      stack: { kind: 'add', line: n => `The Key to Tallow Court x${n}: earn ${n} rare relic drafts for every three relics fenced.` },
      works: 'An expedition that can repeatedly meet its terms.', against: 'A route or army that rarely meets its terms.',
      links: { with: ['p:burglars'], against: [] } },
    spearhead: { name: 'The Column Drill-Book', lore: 'A drill-book for the attack in column, thumbed soft at the page that puts a second man close behind the first.', icon: 'r_spearhead', action: true, rarity: 'uncommon', price: 85,
      tags: ['fort', 'flank'], mods: { spearhead: 1 }, text: 'An attacker fights one rank higher when supported by a piece of yours directly behind it.',
      stack: { kind: 'add', line: n => `The Column Drill-Book x${n}: the piece behind a winning attacker gets ${n} maneuver${n === 1 ? '' : 's'}.` },
      works: 'Friendly pieces that fight together.', against: 'Enemies that split the formation.',
      links: { with: ['u:major'], against: [] } },
    shield_wall: { name: 'A Capstone of the Sea-Wall', lore: 'A capstone from the town’s sea-wall, cut to lock against the stones on either side of it.', icon: 'r_shield_wall', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['fort', 'flank'], mods: { shieldWall: 1 }, text: 'A defender fights one rank higher in an unbroken line with pieces of yours on both sides.',
      stack: { kind: 'add', line: n => `A Capstone of the Sea-Wall x${n}: defenders in an unbroken line gain ${n} ranks.` },
      works: 'Friendly pieces that fight together.', against: 'Enemies that split the formation.',
      links: { with: ['u:captain'], against: [] } },
    killing_field: { name: 'The Beaters’ Rattle', lore: 'A wooden rattle from the shooting grounds on the cape. The beaters swung it to close the ring.', icon: 'r_killing_field', action: true, rarity: 'uncommon', price: 85,
      tags: ['fort', 'flank'], mods: { killingField: 1 }, text: 'Fight one rank higher when attacking a horror with three or more your pieces beside it.',
      stack: { kind: 'add', line: n => `The Beaters’ Rattle x${n}: a horror destroyed with three of your pieces around it gives those pieces ${n} tactical action${n === 1 ? '' : 's'}.` },
      works: 'Friendly pieces that fight together.', against: 'Enemies that split the formation.',
      links: { with: ['u:runner'], against: [] } },
    officers_guard: { name: 'The Orderly’s Armband', lore: 'A white armband worn by the post’s orderlies, who stood nearer their colonel than any other man.', icon: 'r_officers_guard', action: true, rarity: 'common', price: 55,
      tags: ['fort', 'flank'], mods: { officersGuard: 1 }, text: 'Your ranks 1 to 3 fight one rank higher beside a 6 or 7 of yours that an attack has revealed.',
      stack: { kind: 'add', line: n => `The Orderly’s Armband x${n}: a 1, 2 or 3 leaving your revealed 6 or 7 gets ${n} more maneuver${n === 1 ? '' : 's'}.` },
      works: 'Friendly pieces that fight together.', against: 'Enemies that split the formation.',
      links: { with: ['u:captain'], against: [] } },
    funeral_bell: { name: 'The Funeral Bell', lore: "A bell taken from the parish storehouse; it has no clapper.", icon: 'r_funeral_bell', action: true, rarity: 'uncommon', price: 85,
      tags: ['attrition'], mods: { funeralBell: 1 }, text: 'When a fallen piece of yours comes back during your turn, a piece of yours beside it gets a maneuver. Each copy adds one.',
      stack: { kind: 'add', line: n => `The Funeral Bell x${n}: a piece beside a returning piece gets ${n} maneuver${n === 1 ? '' : 's'}.` },
      works: 'Formations that can use extra moves.', against: 'Blocked routes and scattered pieces.',
      links: { with: ['breakthrough'], against: [] } },
    red_catalogue: { name: 'The Curator’s Red Catalogue', lore: 'An accession book with one entry for every resident of Wrenhaven.', icon: 'r_red_catalogue', action: true, rarity: 'uncommon', price: 85,
      tags: ['intel'], mods: { redCatalogue: 1 }, text: 'Every fourth horror revealed by an attack banks an extra movement for a subsequent turn.',
      stack: { kind: 'add', line: n => `The Curator’s Red Catalogue x${n}: each entry gives ${n} tactical action${n === 1 ? '' : 's'}.` },
      works: 'Formations that can use extra moves.', against: 'Blocked routes and scattered pieces.',
      links: { with: ['breakthrough'], against: [] } },
    ruthless_pursuit: { name: 'The Hue-and-Cry Rattle', lore: 'A watchman’s rattle from before the town had a constable. At its sound every man in the lane went after the one who ran.', icon: 'r_ruthless_pursuit', action: true, rarity: 'common', price: 55,
      tags: ['tempo'], mods: { ruthlessPursuit: 1 }, text: 'After a horror draws back from an attack, a piece of yours beside it gets a maneuver on your turn.',
      stack: { kind: 'add', line: n => `The Hue-and-Cry Rattle x${n}: up to ${n} maneuver${n === 1 ? '' : 's'} for your pieces beside a horror that drew back.` },
      works: 'Formations that can use extra moves.', against: 'Blocked routes and scattered pieces.',
      links: { with: ['breakthrough'], against: [] } },
    last_will: { name: 'The Half-Signed Will', lore: "The ink has dried, but the signature is still being written.", icon: 'r_last_will', action: true, rarity: 'uncommon', price: 85,
      tags: ['attrition'], mods: { lastWill: 1 },
      text: 'When a mover of yours falls, the nearest mover of yours still standing fights one rank higher in its next attack.',
      stack: { kind: 'add', line: n => `The Half-Signed Will x${n}: the nearest piece holds up to ${n} kept tactical action${n === 1 ? '' : 's'}.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:martyr'], against: [] } },
    martyrs_testament: { name: 'The Rally Drum', lore: 'A side drum, its head patched twice. Beaten after a hard win, it brought the youngest back into the line.', icon: 'r_martyrs_testament', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['attrition'], mods: { martyrsTestament: 1 },
      text: 'When a mover of yours destroys a higher printed rank, raise a fallen rank 1. Once a turn.',
      stack: { kind: 'add', line: n => `The Rally Drum x${n}: raise a fallen rank 1 after a qualifying win, up to ${n} times a turn.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:martyr'], against: [] } },
    hunting_ledger: { name: 'The Ratcatcher’s Hunting Ledger', lore: 'Its last page lists a creature with no place in the town’s natural history.', icon: 'r_hunting_ledger', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['intel'], mods: { huntingLedger: 1 },
      text: 'Your first attack on a horror that an attack has revealed fights one rank higher.',
      stack: { kind: 'add', line: n => `The Ratcatcher’s Hunting Ledger x${n}: ${n} ranks higher.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:runner'], against: [] } },
    anatomical_studies: { name: 'Dr. Fenwick’s Anatomical Studies', lore: 'The asylum’s plates show organs the surgeon could not name.', icon: 'r_anatomical_studies', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['intel'], mods: { anatomicalStudies: 1 },
      text: 'Your striking 1s attack revealed horrors one rank higher, besides striking the 7 as usual.',
      stack: { kind: 'add', line: n => `Anatomical Studies x${n}: ${n} ranks higher.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:assassin'], against: [] } },
    investigators_reward: { name: 'Inspector Hale’s Reward', lore: 'An unclaimed envelope from the watch’s oldest unsolved disappearance.', icon: 'r_investigators_reward', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['intel'], mods: { investigatorsReward: 1 },
      text: 'Each horror already revealed that you destroy by attacking pays 10 silver when you win the fight.',
      stack: { kind: 'add', line: n => `Inspector Hale’s Reward x${n}: ${10 * n} silver for each revealed horror destroyed.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:seer'], against: [] } },
    perfect_reading: { name: 'A Leaf of Obadiah’s Grammar', lore: 'A leaf cut from Obadiah’s grammar. Every word on it has been underlined once, in pencil.', icon: 'r_perfect_reading', action: true, rarity: 'rare', price: 120,
      tags: ['intel'], mods: { perfectReading: 1 },
      text: 'Your movers fight one rank higher while every horror still standing that moves is identified.',
      stack: { kind: 'add', line: n => `A Leaf of Obadiah’s Grammar x${n}: your movers fight ${n} ranks higher when every horror that moves is identified.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:seer'], against: [] } },
    blood_on_bayonet: { name: 'The Uncleaned Bayonet', lore: 'A bayonet from the post’s rack, put away without cleaning and never taken down since.', icon: 'r_blood_on_bayonet', action: true, rarity: 'uncommon', price: 85,
      tags: ['tempo'], mods: { bloodOnBayonet: 1 },
      text: 'After winning an attack, that piece fights one rank higher in its next attack this turn.',
      stack: { kind: 'add', line: n => `The Uncleaned Bayonet x${n}: a piece that wins an attack fights ${n} rank${n === 1 ? '' : 's'} higher in its next attack this turn, and gets another tactical action beside a horror.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['breakthrough'], against: [] } },
    never_relent: { name: 'The Skirmisher’s Greatcoat', lore: 'A grey greatcoat that takes on the colour of whatever wall it stands against.', icon: 'r_never_relent', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['tempo'], mods: { neverRelent: 1 },
      text: 'After a piece wins two attacks in one turn, it becomes hidden again.',
      stack: { kind: 'add', line: n => `The Skirmisher’s Greatcoat x${n}: hide the piece after every two attack wins, up to ${n} times a turn.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['forced_march'], against: [] } },
    rolling_advance: { name: 'The Post’s Standing Orders', lore: 'When a man goes forward, the man behind him fills his place. The line is underlined in red.', icon: 'r_rolling_advance', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['tempo'], mods: { rollingAdvance: 1 },
      text: 'After a winning attack, the mover directly behind it advances into the square it left, once a turn.',
      stack: { kind: 'add', line: n => `The Post’s Standing Orders x${n}: advance following movers after winning attacks, up to ${n} times a turn.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['breakthrough'], against: [] } },
    generals_whistle: { name: 'General Ashby’s Whistle', lore: 'The old post keeps its marching orders beside an empty display hook.', icon: 'r_generals_whistle', action: true, rarity: 'uncommon', price: 85,
      tags: ['tempo'], mods: { generalsWhistle: 1 },
      text: 'Every third attack of yours that wins gives back one spent Forward!.',
      stack: { kind: 'add', line: n => `General Ashby’s Whistle x${n}: every third attack you win gives back a spent Forward! and gives ${n} tactical action${n === 1 ? '' : 's'} to other pieces.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['forced_march'], against: [] } },
    the_opening: { name: 'The Pathfinder’s Tape', lore: 'A roll of white tape for marking a cleared path, taken from a surveyor’s chain-box.', icon: 'r_the_opening', action: true, rarity: 'common', price: 55,
      tags: ['tempo'], mods: { theOpening: 1 },
      text: 'When your 3 clears a trap with its first move, another mover of yours beside it may take an extra move. Once a fight.',
      stack: { kind: 'add', line: n => `The Pathfinder’s Tape x${n}: ${n} time${n === 1 ? '' : 's'} a fight, a piece beside the one that cleared a trap gets a maneuver, then a tactical action.` },
      works: 'Lineups that can set up its combat trigger.', against: 'Opponents that deny its combat trigger.',
      links: { with: ['u:sapper'], against: [] } },
    reserve_battalion: { name: 'The Post’s Reserve Roll', lore: 'A muster roll of men held back from the line, each name ticked once, when he was sent for.', icon: 'r_reserve_battalion', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['swarm', 'attrition'], mods: { reserveBattalion: 1 },
      text: 'Whenever a mover of yours falls, send in a reserve mover. Once a fight. The first eligible reserve enters on an empty back-row square.',
      stack: { kind: 'add', line: n => `The Post’s Reserve Roll x${n}: up to ${n} reserve arrivals a fight when a mover of yours falls.` },
      works: 'A roster with spare movers on the bench.', against: 'An empty bench or a blocked back row.',
      links: { with: ['u:runner'], against: [] } },
    second_line: { name: 'The Supernumeraries’ List', lore: 'The post’s list of drummers, buglers and spare hands, the men sent forward when the line thins.', icon: 'r_second_line', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['swarm', 'attrition'], mods: { secondLine: 1 },
      text: 'Whenever a mover of yours falls, send in a reserve rank 1 or 2. Once a fight. The first eligible reserve enters on an empty back-row square.',
      stack: { kind: 'add', line: n => `The Supernumeraries’ List x${n}: up to ${n} reserve arrivals a fight when a mover of yours falls, using a reserve rank 1 or 2.` },
      works: 'A roster with spare movers on the bench.', against: 'An empty bench or a blocked back row.',
      links: { with: ['u:assassin'], against: [] } },
    emergency_commission: { name: 'The Field Brevet', lore: 'A brevet rank written out in the field, on the back of a requisition, for whichever man is next.', icon: 'r_emergency_commission', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['swarm', 'attrition'], mods: { emergencyCommission: 1 },
      text: 'Whenever a rank 4 of yours or higher falls, send in a reserve officer. Once a fight. The first eligible reserve enters on an empty back-row square.',
      stack: { kind: 'add', line: n => `The Field Brevet x${n}: up to ${n} reserve arrivals a fight when a rank 4 of yours or higher falls, using a reserve officer.` },
      works: 'A roster with spare movers on the bench.', against: 'An empty bench or a blocked back row.',
      links: { with: ['u:captain'], against: [] } },
    final_muster: { name: 'The Volunteers’ Roll', lore: 'A short roll of volunteers for the last attempt. Every name on it was written by its own hand.', icon: 'r_final_muster', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['swarm', 'attrition'], mods: { finalMuster: 1 },
      text: 'At the end of your turn, if you have three or fewer movers left, send in a reserve mover. Once a fight. The first eligible reserve enters on an empty back-row square.',
      stack: { kind: 'add', line: n => `The Volunteers’ Roll x${n}: up to ${n} reserve arrivals a fight when your turn ends with three or fewer movers.` },
      works: 'A roster with spare movers on the bench.', against: 'An empty bench or a blocked back row.',
      links: { with: ['u:seer'], against: [] } },
    perfect_expedition: { name: 'The Unmarked Casualty Return', lore: 'A printed form for an expedition’s dead and missing, filed at the end of a descent with every column empty.', icon: 'r_perfect_expedition', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['attrition', 'fort'], run: { perfectExpedition: 1 },
      text: 'Win without a piece of yours falling to earn 12 more silver.',
      stack: { kind: 'add', line: n => `The Unmarked Casualty Return x${n}: earn ${12 * n} silver for a won fight where none of yours falls.` },
      works: 'Careful defence and combat withdrawals.', against: 'Armies that rely on sacrificing pieces.',
      links: { with: ['q:wary'], against: [] } },
    grand_hunt: { name: 'The Cape Hunt’s Game Book', lore: 'The bag of every shoot on the cape, entered by the head keeper. A full bag is ruled off in red.', icon: 'r_grand_hunt', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['attrition', 'elite'], run: { grandHunt: 1 },
      text: 'Win by destroying every horror that can move to earn 18 more silver.',
      stack: { kind: 'add', line: n => `The Cape Hunt’s Game Book x${n}: a victory by destroying every horror that can move pays ${18 * n} more silver.` },
      works: 'Strong fighting lineups and attack chains.', against: 'Quick captures of the enemy Volume.',
      links: { with: ['breakthrough'], against: [] } },
    peoples_army: { name: 'The Ropewalk Petition', lore: 'A petition from the men of Ropewalk Lane asking to serve, signed with more marks than names.', icon: 'r_peoples_army', action: true, rarity: 'uncommon', price: 85,
      tags: ['swarm', 'flank'], mods: { peoplesArmy: 1 },
      text: 'Each fight, your pieces get one maneuver for every three 1s and 2s of yours that start on the board.',
      stack: { kind: 'add', line: n => `The Ropewalk Petition x${n}: ${n} maneuver${n === 1 ? '' : 's'} for every three 1s and 2s.` },
      works: 'Low-ranked formations and mobile infantry.', against: 'Lineups heavy on officers.',
      links: { with: ['u:runner', 'u:assassin'], against: [] } },
    officers_commission: { name: 'Colonel Whitlock’s Commission', lore: 'A signature remains legible beneath forty years of sea stains.', icon: 'r_officers_commission', action: true, rarity: 'uncommon', price: 85,
      tags: ['elite', 'tempo'], mods: { officersCommission: 1 },
      text: 'Each rank 6 piece that starts on the board adds one use of Forward! a fight.',
      stack: { kind: 'add', line: n => `Colonel Whitlock’s Commission x${n}: gain ${n} uses of Forward! per deployed rank 6.` },
      works: 'Lineups with multiple captains and the Hobnailed Boots.', against: 'Lineups with few rank 6 pieces.',
      links: { with: ['u:captain', 'forced_march'], against: [] } },
    black_company: { name: 'The Costumier’s Trunk', lore: 'A theatrical costumier’s trunk from Candle Street, hired out by the night with no questions about the work.', icon: 'r_black_company', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['deceive', 'flank'], mods: { blackCompany: 1 },
      text: 'Each striking 1 of yours that starts on the board adds one free disguise.',
      stack: { kind: 'add', line: n => `The Costumier’s Trunk x${n}: ${n} free disguises for each striking 1.` },
      works: 'Assassins, the Plaster Mask and disguise effects.', against: 'Lineups that leave assassins in reserve.',
      links: { with: ['u:assassin'], against: [] } },
    fourth_regiment: { name: 'The Fourth’s Tankards', lore: 'Three pewter tankards engraved IV. The mess never filled them for fewer than three men.', icon: 'r_fourth_regiment', action: true, rarity: 'uncommon', price: 85,
      tags: ['elite', 'fort'], mods: { fourthRegiment: 1 },
      text: 'A rank 4 fights one rank higher while beside at least two other rank 4 of yours pieces revealed by an attack.',
      stack: { kind: 'add', line: n => `The Fourth’s Tankards x${n}: a rank 4 that wins an attack gives another 4 within two squares ${n} tactical action${n === 1 ? '' : 's'}.` },
      works: 'Rank 4 formations and Rallying.', against: 'Enemies that split up a formation.',
      links: { with: ['u:major'], against: [] } },
    engineers_union: { name: 'The Engineers’ Union Token', lore: 'A brass membership token from the men who refused to dig the final shaft.', icon: 'r_engineers_union', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['engineer', 'fort'], mods: { engineersUnion: 1 },
      text: 'Each 3 of yours that starts on the board adds one Fortify use a fight: a 3 may spend it, instead of moving, to change the ground beside it.',
      stack: { kind: 'add', line: n => `The Engineers’ Union Token x${n}: each 3 adds ${n} Fortify uses a fight.` },
      works: 'Sapper formations and Engineer’s Kit share the Fortify pool.', against: 'Small lineups with few sappers.',
      links: { with: ['u:sapper', 'engineers_kit', 'q:mason'], against: [] } },
    iron_foundry: { name: 'The Key-Shaped Casting Die', lore: 'A casting die from the Works, engraved with the shape of an unknown key.', icon: 'r_iron_foundry', rarity: 'rare', floorMin: 3, price: 120,
      tags: ['trap', 'fort'], mods: { ironFoundry: 1 },
      text: 'For every three traps you set out, you may place one in the middle deployment rows. Forward traps start revealed.',
      stack: { kind: 'add', line: n => `The Key-Shaped Casting Die x${n}: for every three traps you set out, you may place ${n} in the middle deployment rows. Forward traps start revealed.` },
      works: 'Trap-heavy lineups, Surveyor’s Pegs and the Gamekeeper’s Tripwire.', against: 'A small trap network cannot supply enough traps.',
      links: { with: ['u:mine', 'surveyors_pegs', 'tripwire'], against: [] } },

    surveyors_pegs: { name: 'Whitlock’s Surveyor’s Pegs', lore: 'Driven into the library’s foundations during the Society’s first survey.', icon: 'r_surveyors_pegs', rarity: 'uncommon', price: 95, tags: ['fort', 'trap'],
      text: 'During setup, place one of your fielded traps on an empty square in the middle rows. It starts revealed.',
      mods: { forwardTraps: 1 },
      works: 'The Watch’s traps can guard the middle rows from the first turn.', against: 'Revealed traps can be avoided or cleared by sappers.',
      links: { with: ['p:watch', 'u:mine'], against: [] },
      stack: { kind: 'add', line: n => `Surveyor’s Pegs x${n}: place up to ${n} fielded traps in the middle rows. They start revealed.` } },
    duelists_purse: { name: 'Crane’s Duelist’s Purse', lore: 'The coins bear the faces of men who never returned from their duels.', icon: 'r_duelists_purse', rarity: 'uncommon', price: 90, tags: ['flank', 'attrition'],
      text: 'Earn 4 silver whenever one of your pieces attacks and destroys a higher printed rank without falling.',
      run: { duelPurse: 4 },
      works: 'Burglars and Giant-killers can bring down much higher ranks on attack.', against: 'Trades and defending victories pay no bounty.',
      links: { with: ['u:assassin', 'q:slayer', 'silver_dagger'], against: [] },
      stack: { kind: 'add', line: n => `Duelist’s Purse x${n}: earn ${4 * n} silver whenever one of your pieces attacks and destroys a higher printed rank without falling.` } },
    mercy_ledger: { name: 'Sister Hester’s Mercy Ledger', lore: 'The names of the pardoned appear in a different hand each morning.', icon: 'r_mercy_ledger', rarity: 'rare', price: 125, floorMin: 2, tags: ['probe', 'attrition'],
      text: 'Recover 2 sanity the first time one of your pieces draws back from an attack each fight.',
      run: { retreatHeal: 2 },
      works: 'Seers, Wary pieces and the Bull’s-eye Lantern can all draw back from a losing attack.', against: 'No Retreat prevents the draw-back and the recovery.',
      links: { with: ['u:seer', 'q:wary', 'lantern'], against: [] },
      stack: { kind: 'add', line: n => `Mercy Ledger x${n}: recover ${2 * n} sanity on your first draw-back each fight.` } },
    gilded_standard: { name: 'The Old Post’s Standard', lore: "The old post’s standard, with a thread of gold not put there by its tailor.", icon: 'r_gilded_standard', rarity: 'legendary', price: 190, tags: ['elite', 'attrition'],
      text: 'Your movers fight one rank higher. The horrors win every tied fight, even against a rule that would give you the tie.',
      mods: { gildedStandard: 1 },
      works: 'The Twin Glass adds another rank. A Veteran can fight above the usual rank seven.', against: 'Overrides the Cannon-Bronze Star, the Netmender’s Pincers, Steady, Rally and the Grand Army’s formation.',
      links: { with: ['twin_glass', 'u:warlord'], against: ['iron_resolve', 'pincer', 'q:steady', 'q:rally', 'p:grandarmy'] },
      stack: { kind: 'add', line: n => `The Old Post’s Standard x${n}: your movers fight ${n} ranks higher. The horrors win every tie and override your tie-winning rules.` } },
    field_baton: { name: 'Colonel Vane’s Field Baton', lore: 'Recovered from the Grand Army post’s locked display case; it is warm to the touch.', icon: 'r_field_baton', rarity: 'legendary', price: 185, tags: ['elite', 'tempo'],
      text: 'When one of your roster pieces takes their book, it earns a promotion.',
      run: { capturePromote: 1 },
      works: 'A Terrier can reach the Volume from far away when a lane opens.', against: 'Summoned pieces and pieces at the top of their rank line cannot be promoted.',
      links: { with: ['u:runner'], against: [] },
      stack: { kind: 'add', line: n => `Colonel Vane’s Field Baton x${n}: a roster piece that takes their book earns up to ${n} promotions.` } },

    unburnt_margin: { name: 'The Unburnt Margin', lore: "The fire took the leaf but left the writing in its margin.", icon: 'r_unburnt_margin', rarity: 'rare', price: 125, floorMin: 3, tags: ['tempo'],
      text: 'There is room for one more reading in each fight. Each rite still costs the sanity printed on its page.',
      mods: { extraRite: 1 }, stack: { kind: 'add', line: n => `The Unburnt Margin x${n}: read ${n} more rites each fight.` },
      howto: 'The Unburnt Margin makes room for one additional rite reading per fight per copy, at its usual price.',
      works: 'Rites in your book.', against: 'All readings still cost their printed sanity.',
      links: { with: [], against: [] } },
    /* Each relic: tags (reward affinity, docs/ROGUELIKE.md 6), works and against (its "Works with" and "Works
     * against" lines, printed on every card), and links: what of yours each line means, as relic ids, 'q:' an
     * ability, 'u:' a kind of piece and 'p:' an expedition, so a card can say which of them you have. floorMin and
     * party say who may be offered it, order makes it a Standing Order (one held at a time), nerve holds it back
     * until VARIETY's Nerve is built (C.NERVE, true since the Nerve stage). A provision (rarity 'provision') is sold on the trader's shelf only. */
    pallid_mask:    { name: 'The Plaster Mask', lore: 'A plaster mask found in a drawer marked with a surname that has been scratched out.', icon: 'r_mask', rarity: 'start', price: 80, tags: ['deceive'],
      stack: { kind: 'custom', flags: ['maskDebt'], line: n => `The Plaster Mask x${n}: ${countWord(n)} free disguises a fight; each one more reveals one of your other pieces.` },
      text: 'Before each fight, any of your pieces may show the horrors a false rank. One disguise is free; each one more costs a truth: as the fight starts, one of your other pieces is revealed to the horrors.', mods: { masks: 1, maskDebt: true },
      works: 'The Spare Plaster Mask; Two-faced pieces; a trap dressed as an officer, to be attacked.', against: 'A piece that moves unlike its false rank shows the lie (the Burglars’ disguises hold); every disguise past the free ones shows one of yours.',
      howto: 'The Plaster Mask (every expedition starts with it): disguise as many pieces as you like before a fight. The free ones cost nothing (one, more with the Spare Plaster Mask or the Burglars); each one more shows the horrors one of your other pieces as the fight starts, chosen at random, never your Volume.',
      links: { with: ['many_faces', 'q:twofaced', 'u:mine'], against: [] } },
    many_faces:     { name: 'The Spare Plaster Mask', lore: "The plaster is still warm on the inside.", icon: 'r_mask2', rarity: 'uncommon', price: 95, tags: ['deceive'],
      stack: { kind: 'add', line: n => `The Spare Plaster Mask x${n}: ${countWord(n)} more free disguises a fight.` },
      text: 'One more free disguise a fight: a disguise it pays for reveals none of your pieces.', mods: { masks: 1 },
      works: 'The Plaster Mask; the Burglars’ crew, whose disguises survive moving; Two-faced pieces.', against: 'The count: you cannot show more of a rank than you field.',
      links: { with: ['pallid_mask', 'p:burglars', 'q:twofaced'], against: [] } },
    lantern:        { name: 'Bull’s-eye Lantern', lore: 'Its glass has been blackened by lamps burning on both sides of it. It shows more than you wished to see.', icon: 'r_lantern', rarity: 'uncommon', price: 100, tags: ['probe'],
      stack: { kind: 'custom', line: n => `Bull’s-eye Lantern x${n}: every losing attack draws back; the first ${countWord(n)} each fight are free, each after costs 2 sanity.` },
      text: 'Every attack of yours that would lose: your piece draws back instead of falling (a trade still trades). Both pieces are still revealed. The first each fight is free; each after it costs 2 sanity.', mods: { lanternBack: 1 },
      works: 'An officer sent to probe; Planchette; Wary pieces and seers, whose own draw-backs are spent first and show nothing.', against: 'A long probe: each draw-back after the first costs sanity, and a mind at zero cannot read its pencil marks.',
      howto: 'Bull’s-eye Lantern: every attack of yours that would lose draws back instead; one where both would fall (a tie, a martyr’s revenge) still trades. The first each fight is free; each after it costs 2 sanity. A piece’s own draw-backs (a seer’s, Wary, the Planchette, the Catalogue) are spent first and cost nothing. While you carry it you are not offered Steel: the Lantern already draws back every losing attack, for less.',
      links: { with: ['telescope', 'q:wary'], against: [] } },
    iron_resolve:   { name: 'The Cannon-Bronze Star', lore: 'A star cast from the bronze of a captured gun and pinned on every man of the post. The points are worn round where thumbs have turned it.', icon: 'r_medal', rarity: 'rare', price: 110, tags: ['elite'],
      stack: { kind: 'custom', line: n => `The Cannon-Bronze Star x${n}: ties go to you, even against a horror that wins ties itself ${overTimes(n - 1)} (Steady, a formation, a master's doctrine, a Medal).` },
      text: 'Ties go to you: when ranks are equal, only the horror dies.', mods: { tiesWin: 1 },
      works: 'Your 7 against theirs: a tie becomes a kill; officers traded one for one.', against: 'The Netmender’s Pincers, Steady and Rallying pieces and the Grand Army’s formation, which already win many of the same ties.',
      links: { with: ['u:warlord', 'u:captain'], against: ['pincer', 'q:steady', 'q:rally', 'p:grandarmy'] } },
    silver_dagger:  { name: 'The Quarrymen’s Dynamite', lore: 'Sticks of dynamite packed in sawdust and stencilled with the granite works on the cape. The quarrymen count them out and back.', icon: 'r_dynamite', rarity: 'common', price: 70, tags: ['swarm'],
      stack: { kind: 'custom', max: 5, line: n => `The Quarrymen’s Dynamite x${n}: your 1 that strikes first destroys the 7, ${rankList(6, Math.max(2, 7 - n))}.` },
      text: 'Your rank 1 that destroys the 7 by striking first also destroys a 6 the same way.', mods: { assassinKillsCaptain: 1 },
      works: 'Soft Shoes; the Last Telegram and Captured Orders, which tell where the officers stand.', against: 'An army with no 1 left to strike.',
      links: { with: ['soft_shoes', 'transmission', 'captured_orders', 'u:assassin'], against: [] } },
    dynamite:       { name: 'The Pedlar’s Barrow', lore: 'A pedlar’s barrow with a squeaking wheel. What is in it is never quite where it was left.', icon: 'r_chalk', rarity: 'common', price: 60, tags: ['fort', 'trap', 'deceive'],
      stack: { kind: 'custom', max: 7, line: n => `The Pedlar’s Barrow x${n}: your traps may step up to ${countWord(n)} squares in a line, as often as you like. They never attack.` },
      text: 'Your traps may be moved one square at a time, as often as you like. They never attack. The horrors will take a trap that walks for something that fights.', mods: { wardsMove: 1 },
      howto: 'The Pedlar’s Barrow: your traps may step one square at a time (choose the trap, then the square), as often as you like. They never attack, and they still destroy whatever attacks them.',
      works: 'The Gamekeeper’s Tripwire (a trap walked forward to be attacked); Creeping traps.', against: 'The Gull Row Wards, which already holds its step. The horrors know any piece of yours that has moved may be a trap.',
      links: { with: ['tripwire', 'q:creeping', 'u:mine'], against: ['walking_wards'] } },
    elder_sign:     { name: 'St. Wren’s Candle Stubs', lore: 'Candle stubs from St. Wren’s, set at the corners of a trap. A lit corner will not open for a Hound of the Angles.', icon: 'r_candle', rarity: 'common', price: 70, tags: ['fort', 'trap'],
      stack: { kind: 'custom', max: 3, line: n => `St. Wren’s Candle Stubs x${n}: your traps hold 3s and Forgery-sense pieces: nothing clears them${n > 2 ? '; and a trap that destroys an attacker goes face down again' : ''}.` },
      text: 'Your traps hold Hounds of the Angles too.', mods: { wardsHold: 1 },
      works: 'Traps where the Hounds come; the Gamekeeper’s Tripwire; Salt Circle (your Lullaby’s circle holds a 3 too).', against: 'Barbed traps, which already punish what clears them.',
      links: { with: ['tripwire', 'salt_circle', 'u:mine'], against: ['q:barbed'] } },
    funds:          { name: 'The Library’s Quarterly Draft', lore: 'A quarterly draft on the library’s account, signed in a curator’s hand.', icon: 'r_coin', rarity: 'provision', price: 50, tags: [],
      stack: { kind: 'add', line: n => `The Library’s Quarterly Draft x${n}: +${12 * n} silver after every fight you win.` },
      text: '+12 silver after every fight you win.', run: { silverPerWin: 12 },
      works: 'An early buy: it pays itself back in five won fights.', against: 'A late buy: its price rises with every floor.',
      links: { with: [], against: [] } },
    laudanum:       { name: 'Laudanum', lore: 'Tincture of opium from the chemist on Water Street, the dose marked on the label in pencil.', icon: 'r_vial', rarity: 'provision', price: 60, tags: [],
      stack: { kind: 'add', line: n => `Laudanum x${n}: recover ${3 * n} sanity whenever the roll call pays.` },
      text: 'Recover 3 sanity whenever the roll call pays.', run: { sanityPerWin: 3 },
      works: 'Careful fights; the roll call.', against: 'A descent that rests at every fire.',
      links: { with: ['p:order'], against: [] } },
    athame:         { name: 'The Ratcatcher’s Tally Stick', lore: 'A stick notched once for every tail. The parish pays by the notch, and asks no questions about the tails.', icon: 'r_dagger', rarity: 'provision', price: 55, tags: [],
      stack: { kind: 'add', line: n => `The Ratcatcher’s Tally Stick x${n}: ambushes pay ${10 * n} more silver.` },
      text: 'Ambushes pay 10 more silver.', run: { ambushSilver: 10 },
      works: 'Pieces that strike from hiding; the Kennel’s pack.', against: 'A careful descent that springs few ambushes.',
      links: { with: ['p:kennel'], against: [] } },
    witch_bottle:   { name: 'Witch Bottle', lore: "Nails, pins and a lock of hair, corked in glass.", icon: 'r_bottle', rarity: 'provision', price: 110, tags: [],
      stack: { kind: 'custom', line: n => `Witch Bottle x${n}: ${countWord(n)} lost fights do not end the descent. Each breaks a bottle, but under the Twin Glass a bottle cracks before it breaks.` },
      text: 'A lost fight does not end the descent: you fall back to the map, and the bottle breaks. Each bottle the shelf sells after it costs half as much again.', run: { secondChance: 1 },
      works: 'A descent that must risk its masters.', against: 'It breaks, and the next costs more.',
      links: { with: [], against: [] } },
    grimoire:       { name: 'Annotated Catalogue', lore: "The Society’s copy of the catalogue, with a second hand in its margins.", icon: 'r_tome', rarity: 'common', price: 70, tags: ['engineer', 'probe'],
      stack: { kind: 'custom', max: 3, line: n => `Annotated Catalogue x${n}: your 3s draw back from every attack that would lose or trade${n > 2 ? ', and the 3 that draws back goes face down' : ''}.` },
      text: 'Every attack of your rank 3 pieces that would lose draws back instead (a trade still trades). Both pieces are still revealed.', mods: { catalogue: 1 },
      howto: 'Annotated Catalogue: every attack of your 3s that would lose draws back instead; both pieces are still revealed. A trade still trades, and a 3’s own draw-back is kept for one.',
      works: 'Prodding Rod; 3s sent ahead to clear the way.', against: 'An army with few 3s.',
      links: { with: ['prodding_rod', 'u:sapper'], against: [] } },
    telescope:      { name: 'Planchette', lore: "A wooden planchette from a talking board of 1890.", icon: 'r_telescope', rarity: 'common', price: 55, tags: ['probe'],
      stack: { kind: 'custom', max: 3, line: n => `Planchette x${n}: your seers draw back from every attack that would lose or trade${n > 2 ? ', and the seer that draws back goes face down' : ''}.` },
      text: 'Every attack of your seers that would lose draws back instead (a trade still trades). Both pieces are still revealed.', mods: { planchette: 1 },
      howto: 'Planchette: every attack of your seers that would lose draws back instead; both pieces are still revealed. A trade still trades, and a seer’s own draw-back is kept for one.',
      works: 'Seers sent to probe the officers; Bull’s-eye Lantern.', against: 'An army with few seers.',
      links: { with: ['lantern', 'u:seer'], against: [] } },
    psalm:          { name: 'Hand Mirror', lore: 'The back is silvered, with a little Eye scratched into it. Held up to the wall, it makes the Eye close.', icon: 'r_mirror', rarity: 'common', price: 65, tags: ['deceive', 'engineer'], floorMin: 3,
      stack: { kind: 'custom', line: n => `Hand Mirror x${n}: Eyes cannot see your pieces or stare, and you may turn them: each Eye reveals ${n === 2 ? 'one hidden horror' : `${countWord(n - 1)} hidden horrors`} beside it a fight, for 2 sanity a sight.` },
      text: 'It shuts the Eye in the Wall: Eyes cannot see your pieces, and they do not stare. A revealed Cyclops does not stare either.', mods: { mirror: 1 },
      works: 'The floors with Eyes in the Wall, from Floor III; hidden officers that must cross an Eye’s sight.', against: 'A floor with no Eye, where it does nothing.',
      links: { with: [], against: [] } },
    torn_page:      { name: 'Leaf of the Forty-first Volume', lore: "A space ruled with no title in Obadiah’s list.", icon: 'r_page', rarity: 'rare', price: 80, tags: ['intel'],
      stack: { kind: 'custom', line: n => `Leaf x${n}: seeing horrors costs no sanity; ${countWord(n)} of your pieces and ${n === 2 ? 'one horror' : `${countWord(n - 1)} horrors`} start each fight revealed.` },
      text: 'Seeing horrors costs no sanity. But one of your pieces starts each fight revealed.', mods: { exposeOne: 1 }, run: { noRevealSanity: 1 },
      works: 'Long fights against many horrors; the Order’s raisings, with sanity spared for them.', against: 'Smelling Salts, which it makes useless; Marked pieces, which are exposed already.',
      links: { with: ['p:order'], against: ['smelling_salts', 'q:marked'] } },
    smelling_salts: { name: 'Smelling Salts', lore: 'A cut-glass phial of salts of hartshorn from the asylum’s dispensary.', icon: 'r_salts', rarity: 'provision', price: 50, tags: [],
      stack: { kind: 'add', max: 4, line: n => `Smelling Salts x${n}: seeing a horror costs ${countWord(n)} less sanity.` },
      text: 'Seeing a horror costs 1 less sanity.', run: { revealDiscount: 1 },
      works: 'The deeper floors, where seeing a horror costs most.', against: 'The Leaf of the Forty-first Volume, which already makes seeing free.',
      links: { with: [], against: ['torn_page'] } },
    /* Roguelike pass 2 (docs/ROGUELIKE.md 5): records with tags (reward affinity), works and against (printed on
     * the card), floorMin and party (who may be offered it), and howto (its line in How to play). The rules are
     * in js/rules.js under the mod's name. */
    transmission:   { name: 'The Last Telegram', lore: 'A telegraph form filled in by a runner in the stacks. It stops in the middle of a word.', icon: 'r_transmission', rarity: 'common', price: 60, tags: ['probe', 'intel'],
      stack: { kind: 'custom', max: 14, line: n => `The Last Telegram x${n}: when your 2 falls to a horror, you learn which hidden horrors within ${countWord(n)} squares of its killer outrank the killer.` },
      text: 'When your 2 is destroyed by a horror (not a trap), you learn for each hidden horror beside that horror whether it outranks it.',
      works: 'Runners and seers sent into a crowd; Captured Orders.', against: 'Masters walled in traps: a trap’s kill tells nothing.',
      howto: 'The Last Telegram: when your 2 falls to a horror, you learn which hidden horrors beside its killer outrank the killer.',
      links: { with: ['captured_orders', 'conscription', 'u:runner', 'u:seer'], against: [] },
      mods: { transmission: 1 } },
    tripwire:       { name: 'The Gamekeeper’s Tripwire', lore: 'Brass wire and a bell-crank from a gamekeeper’s cottage on the cape. It tells him which way the poacher went.', icon: 'r_tripwire', rarity: 'common', price: 60, tags: ['intel', 'fort', 'trap'],
      stack: { kind: 'custom', max: 14, line: n => `The Gamekeeper’s Tripwire x${n}: when your trap destroys an attacker, you learn which hidden horrors within ${countWord(n)} squares of the square it attacked from are rank 4 or higher.` },
      text: 'When one of your traps destroys a horror that attacked it, you learn for each hidden horror beside the square it attacked from whether it is rank 4 or higher.',
      works: 'Traps set forward; the Last Telegram; the Pedlar’s Barrow.', against: 'Hosts rich in 3s, which clear a trap without setting it off.',
      howto: 'The Gamekeeper’s Tripwire: when your trap destroys an attacker, you learn which hidden horrors beside the attacker’s square are rank 4 or higher. When a place in your lineup falls free, a trap goes in first; a lineup you lock without one stays as you left it.',
      links: { with: ['transmission', 'dynamite', 'u:mine'], against: [] },
      mods: { tripwire: 1 } },
    captured_orders: { name: 'Captured Orders', lore: "The post’s orders for a patrol that is not in the muster roll.", icon: 'r_orders', rarity: 'uncommon', price: 85, tags: ['intel', 'elite'],
      stack: { kind: 'custom', max: 14, line: n => `Captured Orders x${n}: when your attack destroys a horror, you learn which hidden horrors within ${countWord(n)} squares of it outrank it.` },
      text: 'When your piece wins an attack on a horror that has a rank, you learn for each hidden horror beside the square it fell on whether it outranks it.',
      works: 'Attacking into a crowd; the Last Telegram; the Quarrymen’s Dynamite.', against: 'Lone horrors: with none hidden beside the fallen one, nothing is learned.',
      howto: 'Captured Orders: when your attack destroys a horror, you learn which hidden horrors beside it outrank it.',
      links: { with: ['transmission', 'silver_dagger'], against: [] },
      mods: { capturedOrders: 1 } },
    prodding_rod:   { name: 'Prodding Rod', lore: 'A surveyor’s iron rod, for sounding a floor before a man trusts his weight to it.', icon: 'r_rod', rarity: 'common', price: 60, tags: ['engineer', 'probe', 'trap'],
      stack: { kind: 'custom', max: 7, line: n => `Prodding Rod x${n}: instead of moving, your 3 prods the first hidden horror up to ${countWord(n)} squares away in a straight line. A trap is revealed; anything else is marked "not a trap". Each prod is one of your turn’s actions and reveals your 3.` },
      text: 'Instead of moving, your 3 (or a piece with Forgery-sense) prods one hidden horror beside it: a trap is revealed, anything else is marked “not a trap”. Each prod is one of your turn’s actions and reveals your prodding piece to the horrors.',
      works: 'Masters walled in traps; Annotated Catalogue; the Dig’s tunnels.', against: 'A hurried fight: each prod is one of your turn’s actions and shows the horrors your 3.',
      howto: 'Prodding Rod: instead of moving, your 3 prods a hidden horror beside it, as often as you like. A trap is revealed; anything else is marked “not a trap”. Each prod is one of your turn’s actions (the first or the second, by a piece that has not acted) and reveals your 3.',
      links: { with: ['grimoire', 'p:dig', 'u:sapper', 'q:sense'], against: [] },
      mods: { prod: 1 } },
    soft_shoes:     { name: 'Soft Shoes', lore: "Found walled up beside the old service stair.", icon: 'r_shoes', rarity: 'common', price: 55, tags: ['deceive', 'tempo'],
      stack: { kind: 'custom', max: 6, line: n => `Soft Shoes x${n}: your 1s may move up to ${countWord(n + 1)} squares in a straight line. A move of up to ${countWord(n + 1)} squares then marks "a runner or a 1".` },
      text: 'Your 1s may move two squares in a straight line across an empty square. The horrors know it: a piece of yours that moved two squares may be a 1 or a runner.',
      works: 'The 1 that hunts the 7; the Quarrymen’s Dynamite; martyrs sent deep.', against: 'Light-footed 1s, which move two squares already.',
      howto: 'Soft Shoes: your 1s may move two squares in a line. A two-square move then marks “a runner or a 1”; a longer run still marks a runner.',
      links: { with: ['silver_dagger', 'u:assassin', 'u:martyr'], against: ['q:quick'] },
      mods: { softShoes: 1 } },
    pincer:         { name: 'The Netmender’s Pincers', lore: 'A smith’s pincers from Netmender’s Yard. What one jaw cannot hold, the other does.', icon: 'r_pincer', rarity: 'common', price: 60, tags: ['flank', 'swarm'],
      stack: { kind: 'custom', max: 6, line: n => `The Netmender’s Pincers x${n}: your attacker wins a tie when another of your pieces stands up to ${countWord(n)} squares beyond the horror, in the line of the attack, with nothing between.` },
      text: 'Your attacking piece wins a tied fight if another of your pieces stands on the square just beyond the horror, in the line of the attack.',
      works: 'Runners slipped behind the horror line; the Dig’s tunnels; the Kennel’s dogs.', against: 'The Cannon-Bronze Star and the Grand Army’s formation, which already win many of the same ties.',
      howto: 'The Netmender’s Pincers: your attacker wins a tie when another of your pieces stands just beyond the horror, in the line of the attack.',
      links: { with: ['p:dig', 'p:kennel'], against: ['iron_resolve', 'p:grandarmy'] },
      mods: { pincer: 1 } },
    forced_march:   { name: 'The Hobnailed Boots', lore: 'Boots resoled for the post’s long marches, the hobnails worn flat along one side.', icon: 'r_march', action: true, rarity: 'common', price: 60, tags: ['tempo'], party: 'grandarmy',
      stack: { kind: 'add', line: n => `The Hobnailed Boots x${n}: ${n} more Forward! a fight and ${2 * n} marches.` },
      text: 'One more Forward! a fight. Your Forward! may move the same piece twice if its first move is not an attack.',
      works: 'The Netmender’s Pincers; the Fallen Officer’s Sword; a revealed 7 two squares from its prey.', against: 'A trap in the path: a piece that marches into one is lost all the same.',
      howto: 'The Hobnailed Boots (the Grand Army; Q): one more Forward! a fight, and one piece may make both moves if its first does not attack: a maneuver, then another.',
      links: { with: ['pincer', 'vengeance'], against: [] },
      mods: { forward: 1, forcedMarch: 1 } },
    conscription:   { name: 'The Draft Wheel', lore: 'The wooden drum the town’s names were drawn from. It still turns, and names still come out of it.', icon: 'r_conscript', rarity: 'common', price: 55, tags: ['attrition', 'swarm'],
      stack: { kind: 'custom', line: n => `The Draft Wheel x${n}: every third piece of yours that falls, your ${countWord(n)} lowest fallen 1s or 2s stand up again, revealed, on your back row.` },
      text: 'Every third piece of yours that falls (the third, the sixth, the ninth…), your lowest-ranked fallen 1 or 2 stands up again, revealed, on the empty square of your back row nearest where it fell.',
      works: 'Runners and martyrs spent early; the Last Telegram (a returned 2 can fall again).', against: 'A full back row: with no empty square there, nobody stands up until one is free.',
      howto: 'The Draft Wheel: every third piece of yours that falls (the third, the sixth…), your lowest fallen 1 or 2 stands up again, face up, on your back row. Three falls pay for each rising.',
      links: { with: ['transmission', 'u:runner', 'u:martyr'], against: [] },
      mods: { conscription: 1 } },
    vengeance:      { name: 'The Fallen Officer’s Sword', lore: 'An officer’s sword with its knot cut. Whoever stood beside him picks it up.', icon: 'r_vengeance', action: true, rarity: 'uncommon', price: 85, tags: ['tempo', 'elite'],
      stack: { kind: 'custom', line: n => `The Fallen Officer’s Sword x${n}: when your 5, 6 or 7 falls, on your next turn a piece that stood beside it gets ${n} more tactical action${n === 1 ? '' : 's'} after it moves.` },
      text: 'When one of your 5s, 6s or 7s is destroyed, on your next turn a piece of yours that stood beside it gets another tactical action after it moves. Two falling before that turn still give one piece one more.',
      works: 'Officers that stand together; the Netmender’s Pincers; the Hobnailed Boots.', against: 'An officer that walks alone: with no piece of yours beside it, nobody avenges it.',
      howto: 'The Fallen Officer’s Sword: when your 5, 6 or 7 falls, on your next turn a piece that stood beside it gets another tactical action after it moves.',
      links: { with: ['pincer', 'forced_march'], against: [] },
      mods: { vengeance: 1 } },
    /* Roguelike pass 7 (docs/ROGUELIKE.md 9, 24, 32, 33, 36). The Lowell Mill Bell and the Regulars’ Manual are Standing Orders:
     * one at a time. The officer cap in the Lowell Mill Bell’s old line is not a rule (no caps, 1 Dec 2026). */
    pinning_fire:   { name: 'The Gatling Crank', lore: 'The crank from the Gatling gun the post kept on its green. The gun was melted down; the crank was not.', icon: 'r_pin', rarity: 'common', price: 65, tags: ['flank', 'swarm'],
      stack: { kind: 'custom', max: 4, line: n => {
        const k = Math.min(n, 4);
        const bit = ['', 'orthogonal pairs pin, and a side of two movers or fewer is spared', 'diagonal pairs pin too, and only a side\'s last mover is spared', 'diagonal pairs pin too, and nobody is spared', 'diagonal pairs pin too, nobody is spared, and a pinned piece may not attack its pinners'][k];
        return `The Gatling Crank x${n}: ${bit}.`;
      } },
      text: 'A horror with your pieces on two opposite sides of it is pinned: it may only attack those two pieces. A side whose only moves are those attacks may pass. A side with two movers or fewer cannot be pinned. Two passes in a row end the fight.',
      works: 'The Netmender’s Pincers; the Hobnailed Boots; cheap pieces set on either side of a revealed 7.', against: 'A side with two movers or fewer, which cannot be pinned.',
      howto: 'The Gatling Crank: a horror between two of your pieces, left and right or in front and behind, may only attack those two. A side that can do nothing else may pass. Two passes in a row end the fight. A side with two movers or fewer is spared.',
      links: { with: ['pincer', 'forced_march', 'u:martyr'], against: [] },
      mods: { pinningFire: 1 } },
    breakthrough:   { name: 'The Storming Ladder', lore: 'A scaling ladder with its top rungs splintered. Whoever reached the top did not stop there.', icon: 'r_break', action: true, rarity: 'uncommon', price: 85, tags: ['tempo', 'elite'],
      stack: { kind: 'add', line: n => `The Storming Ladder x${n}: ${countWord(2 * n)} times a fight, a piece that destroys a horror by attacking gets a maneuver.` },
      text: 'Twice a fight, after your piece destroys a horror by attacking, it gets a maneuver, or it may stay (Z). A piece that moves on stays revealed.',
      works: 'The Signaller’s Flags (the step comes first); the Netmender’s Pincers; a piece that should not stand where it struck.', against: 'Shade, which does not hide a piece that steps.',
      howto: 'The Storming Ladder: twice a fight, a piece that destroys a horror by attacking gets a maneuver, or it may stay (Z). A piece that moves on stays revealed. Held twice, the maneuver may also be stood down (X).',
      links: { with: ['chain_of_command', 'pincer'], against: ['q:shade'] },
      mods: { breakthrough: 1 } },
    chain_of_command: { name: 'The Signaller’s Flags', lore: 'A signaller’s flags, red and white, folded in their case. One wave, and the next man goes.', icon: 'r_chain', action: true, rarity: 'uncommon', price: 95, tags: ['tempo', 'flank'],
      stack: { kind: 'add', line: n => `The Signaller’s Flags x${n}: ${countWord(3 * n)} times a fight, a horror destroyed by attacking gives a piece of yours a tactical action.` },
      text: 'Three times a fight, when a piece of yours destroys a horror by attacking, another of your pieces that has not moved this turn may move at once. It may attack only a revealed horror, never a book.',
      works: 'The Missing Courier’s Dispatch; Captured Orders; the Storming Ladder, which steps first.', against: 'A turn in which every other piece has already moved.',
      howto: 'The Signaller’s Flags: three times a fight, a horror destroyed by attacking gives a piece of yours a tactical action. Your turn has no limit of actions.',
      links: { with: ['breakthrough', 'last_dispatch', 'captured_orders'], against: [] },
      mods: { chain: 1 } },
    human_wave:     { name: 'The Lowell Mill Bell', lore: 'A bell from the belfry of a Lowell mill. At its ring the whole street turns out.', icon: 'r_wave', rarity: 'rare', price: 110, tags: ['swarm'], order: true,
      stack: { kind: 'custom', max: 6, line: n => `The Lowell Mill Bell x${n}: two places beyond your usual line, open to your ${n + 1 >= 7 ? '1s through 7s' : n + 1 === 3 ? '1s, 2s and 3s' : n + 1 <= 2 ? '1s and 2s' : '1s through ' + (n + 1) + 's'}.` },
      text: 'Two places beyond your usual line. Every piece in those places is a 1 or a 2, never a trap.',
      works: 'The Draft Wheel; the Missing Courier’s Dispatch; the Gatling Crank.', against: 'A roster with no 1s or 2s: the extra places stay empty.',
      howto: 'The Lowell Mill Bell (a Standing Order): two places past your usual line, and only a 1 or a 2 may stand in them, never a trap. Another Standing Order replaces this one. The horrors answer every piece you field.',
      links: { with: ['conscription', 'pinning_fire', 'last_dispatch'], against: [] },
      mods: { humanWave: 1 } },
    professional_army: { name: 'The Regulars’ Manual', lore: 'A drill manual for regular troops, every page initialled by the same sergeant.', icon: 'r_army', rarity: 'uncommon', price: 80, tags: ['elite', 'attrition'], order: true,
      stack: { kind: 'add', line: n => `The Regulars’ Manual x${n}: field 10 or fewer, and ${countWord(3 * n)} times a fight a losing attack draws back.` },
      text: 'When you field 10 pieces or fewer besides your book, three times a fight a losing attack draws back instead, unless a trap destroyed it.',
      works: 'The Storming Ladder; the Fallen Officer’s Sword; a small field of strong pieces.', against: 'A lineup of 11 or more: the draw-backs do not apply, and the lineup says so.',
      howto: 'The Regulars’ Manual (a Standing Order): field 10 or fewer besides your Lullaby, and three times a fight a losing attack draws back, unless a trap destroyed the piece. At 11 or more it does nothing. Another Standing Order replaces this one.',
      links: { with: ['breakthrough', 'vengeance'], against: [] },
      mods: { professionalArmy: 1 } },
    /* Roguelike pass 5 (docs/ROGUELIKE.md 5): deception. Their rules are in js/rules.js (counterintel; Engine.trade)
     * and js/engine.js (falseColors in canMask) and js/deduce.js (opts.shownMay). */
    false_colors:   { name: 'The Wreckers’ False Light', lore: 'A lantern the wreckers hung on the cape to look like the harbor mouth. Ships steered for it.', icon: 'r_colors', rarity: 'uncommon', price: 90, tags: ['deceive', 'trap'],
      stack: { kind: 'custom', line: n => `The Wreckers’ False Light x${n}: your traps dress free, and up to ${countWord(n)} of them may wear your book’s face.` },
      text: 'Your traps may wear disguises free of your disguise count, and one of them may wear your book’s face. The horrors know it: to them, any face of yours they see as the fight starts may hide a trap.',
      works: 'The Plaster Mask; the Gamekeeper’s Tripwire (a trap dressed as a 1 is attacked); St. Wren’s Candle Stubs; the Pedlar’s Barrow; the Burglars.', against: 'Hosts rich in 3s, which clear a trap whatever face it wears; and the horrors doubt your true faces too.',
      howto: 'The Wreckers’ False Light: at placement (G) your traps may wear any face, free of your disguise count, and one may wear your Lullaby’s. The horrors know you hold it, so to them every face they see as the fight starts may be a trap: a trap dressed as a 1 invites an attack, one dressed as the Lullaby splits the hunt.',
      links: { with: ['pallid_mask', 'many_faces', 'tripwire', 'elder_sign', 'u:mine'], against: [] },
      mods: { falseColors: 1 } },
    counterintelligence: { name: 'The Informer’s Letters', lore: 'Two letters in one envelope, each swearing the other is a lie. The watch-house kept both.', icon: 'r_counter', rarity: 'uncommon', price: 85, tags: ['deceive'],
      stack: { kind: 'add', line: n => `The Informer’s Letters x${n}: ${times(n)} a fight, a revealed piece of yours and an unmoved hidden one within two squares go face down.` },
      text: 'Once a fight, free of your turn, a revealed piece of yours and an unmoved hidden piece of yours within two squares of it (counting steps) go face down, and you choose, unseen, whether they trade places. Neither may be a trap or your book. The horrors know the revealed rank is one of the two.',
      works: 'Masters that reveal your pieces; the Leaf; Marked pieces; the Burglars (their Sleight never touches a revealed piece; this does).', against: 'A front that has all moved: the partner must not have moved, and must wear no disguise.',
      howto: 'The Informer’s Letters (I): once a fight, free of your turn, choose a revealed piece of yours, then an unmoved hidden piece within two squares, then Trade or Feint. Both go face down; the horrors know only that the revealed rank is one of the two.',
      links: { with: ['torn_page', 'p:burglars', 'q:marked'], against: [] },
      mods: { counterintel: 1 } },
    covered_pit:    { name: 'The Coal-Hole Cover', lore: 'An iron coal-hole cover from Candle Street. Nobody can say which cellar lies under it.', icon: 'r_pit', rarity: 'uncommon', price: 85, tags: ['fort', 'trap', 'deceive'],
      stack: { kind: 'add', line: n => `The Coal-Hole Cover x${n}: ${times(n)} a fight, a trap that destroys an attacker may slip aside, unseen, on your next turn.` },
      text: 'Once a fight, when one of your traps destroys an attacker, on your next turn it may trade places, unseen, with an unmoved hidden piece of yours beside it (no trap, not your book, no disguise). The horrors know a trap is still among the pieces round that square.',
      works: 'The Gamekeeper’s Tripwire (the kill fires the wire, then the trap slips aside); the Pedlar’s Barrow; three or four traps fielded together.', against: 'A trap standing alone: with no unmoved piece beside it, it has nowhere to go.',
      howto: 'The Coal-Hole Cover (I): once a fight, when your trap destroys an attacker, on your next turn choose it, then an unmoved hidden piece beside it, then Trade or Feint. The horrors know only that a trap is still among the pieces round that square.',
      links: { with: ['tripwire', 'dynamite', 'u:mine'], against: [] },
      mods: { coveredPit: 1 } },
    elastic_defense: { name: 'The False-Bottomed Valise', lore: 'A Boston valise with a bottom that lifts out. What you are looking for is always in the other half.', icon: 'r_elastic', rarity: 'rare', price: 110, tags: ['deceive', 'fort'], party: 'burglars',
      stack: { kind: 'add', line: n => `The False-Bottomed Valise x${n}: ${times(n)} a fight, your hidden book may trade places, unseen, with an unmoved piece within two squares.` },
      text: 'Once a fight, while your book is hidden, it trades places unseen with an unmoved hidden piece of yours within two squares of it (counting steps, not diagonals; no trap, no disguise). The horrors know only that it may have moved.',
      works: 'The Burglars’ Sleight; the Coal-Hole Cover; a back line that stays still.', against: 'Salt Circle and the tide of the deep floors, which show your Lullaby: a revealed Lullaby cannot move. A back line that has all moved.',
      howto: 'The False-Bottomed Valise (the Burglars; I): once a fight, while your Lullaby is hidden, choose it, then an unmoved hidden piece within two squares, then Trade or Feint. The horrors’ notes on every unmoved piece of yours loosen, wherever it stood.',
      links: { with: ['p:burglars', 'covered_pit'], against: ['salt_circle'] },
      mods: { elasticDefense: 1 } },
    shell_game:     { name: 'The Thimblerigger’s Cups', lore: 'Three walnut cups and a pea from the fair on the green. The pea is never under the cup you watched.', icon: 'r_shell', rarity: 'legendary', price: 160, tags: ['deceive'],
      stack: { kind: 'custom', max: 13, line: n => `The Thimblerigger’s Cups x${n}: a piece revealed without a fight may trade with an unmoved hidden piece within ${countWord(n + 1)} squares.` },
      text: 'Whenever one of your pieces is revealed without a fight (as the fight starts, by an Eye, a master or a rule), on your next turn it may trade places, unseen and free of your turn, with an unmoved hidden piece of yours within two squares. Neither may be a trap or your book. The horrors know the revealed rank is still among the pieces near it.',
      works: 'Masters that reveal your pieces (the Vigil, the Watchman, the Follower); the Eyes; the Leaf; Marked pieces; the Informer’s Letters.', against: 'The Hand Mirror, which shuts the Eyes that would give it pieces to hide. A front that has all moved.',
      howto: 'The Thimblerigger’s Cups (I): whenever a piece of yours is revealed without a fight, on your next turn choose it, then an unmoved hidden piece within two squares, then Trade or Feint. A curse that shows your pieces becomes a way to move them.',
      links: { with: ['torn_page', 'counterintelligence', 'q:marked'], against: ['psalm'] },
      mods: { shellGame: 1 } },
    /* Roguelike pass 6 (docs/ROGUELIKE.md 5): intelligence and the reveal power-ups. Their rules are in js/rules.js
     * (survey, scout and scoutReport, lastDispatch and dispatch, eyes and turnedEye). The Missing Courier’s Dispatch and the Masonry Lens are
     * priced in sanity (C.SANITY.dispatch, C.SANITY.turnedEye), and neither has a count of uses (no caps). */
    deep_recon:     { name: 'The Pilot’s Sounding Lead', lore: 'A lead weight on a marked line, its base armed with tallow to bring up what lies below.', icon: 'r_survey', rarity: 'uncommon', price: 85, tags: ['intel', 'engineer'],
      stack: { kind: 'add', line: n => `The Pilot’s Sounding Lead x${n}: ${times(n)} a fight, instead of moving, a 3 counts the traps in each of their two rows.` },
      text: 'Once a fight, instead of moving, your 3 surveys: you learn how many traps stand among the hidden horrors in their front row, and how many in their back row. The surveying 3 is revealed.',
      works: 'Prodding Rod (count the traps, then prod the likeliest); the Dig’s tunnels; runners sent down a row the survey found clear.', against: 'An army with no 3 left; a late survey, once the horrors’ rows have emptied.',
      howto: 'The Pilot’s Sounding Lead (Y): once a fight, instead of moving, your 3 counts the traps among the hidden horrors in each of their two rows (“1 of these 6 is a trap”). It is one of your turn’s actions (the first or the second, by a 3 that has not acted) and shows your 3. The horrors know you hold it, and set fewer traps beside their book.',
      links: { with: ['prodding_rod', 'p:dig', 'u:sapper'], against: [] },
      mods: { survey: 1 } },
    scout_report:   { name: 'The Runner’s Field Notes', lore: 'A notebook of pencil sketches, the front rank drawn first and the rest left for later.', icon: 'r_report', rarity: 'common', price: 60, tags: ['intel', 'probe'],
      stack: { kind: 'add', line: n => `The Runner’s Field Notes x${n}: pick ${countWord(n)} horrors in their front row for each runner you field.` },
      text: 'As you place your pieces, pick one hidden horror in their front row for each runner you field. When the fight starts, you learn for each whether it is rank 4 or higher.',
      works: 'Many runners; the Quarrymen’s Dynamite and the 1 that hunts officers; the Missing Courier’s Dispatch (send runners where the notes point).', against: 'A lineup with no runner: it picks nothing.',
      howto: 'The Runner’s Field Notes (U at placement): pick one hidden horror in their front row for each runner you field. As the fight starts you learn which of them are rank 4 or higher; it never names a piece, and it stays on each card with a badge (≥4 or ≤3).',
      links: { with: ['silver_dagger', 'last_dispatch', 'u:runner'], against: [] },
      mods: { scoutReport: 1 } },
    last_dispatch:  { name: 'The Missing Courier’s Dispatch', lore: "A folded dispatch recovered from the coat of a missing courier.", icon: 'r_dispatch', rarity: 'rare', price: 110, tags: ['probe', 'attrition'], nerve: true,
      stack: { kind: 'add', line: n => `The Missing Courier’s Dispatch x${n}: when your runner falls, reveal up to ${countWord(n)} hidden horrors within two squares of it, 2 sanity each.` },
      text: 'When one of your runners is destroyed, on your next turn you may pay 2 sanity to reveal a hidden horror of your choice within two squares of where it fell, free of your turn. Never its killer, never one in their back row. Every runner that falls may send one.',
      works: 'Runners spent on purpose; the Draft Wheel (a runner that comes back can fall again); the Runner’s Field Notes; the Lowell Mill Bell.', against: 'The Mourner and the Mare (each reveal’s sanity teaches them a piece); Case files, whose sightings already cost sanity.',
      howto: 'The Missing Courier’s Dispatch (U): when your runner falls, on your next turn the hidden horrors within two squares of where it fell are lit (never its killer, never their back row); pick one and pay 2 sanity to reveal it, free of your turn. The chance lapses when that turn ends.',
      links: { with: ['conscription', 'scout_report', 'u:runner'], against: [] },
      mods: { lastDispatch: 1 } },
    turned_eye:     { name: 'The Masonry Lens', lore: "A little lens made to fit a socket in the masonry.", icon: 'r_eye', rarity: 'rare', price: 110, tags: ['intel', 'engineer'], floorMin: 3, nerve: true,
      stack: { kind: 'add', line: n => `The Masonry Lens x${n}: each Eye reveals ${countWord(n)} hidden horrors beside it before it closes, 2 sanity each.` },
      text: 'The Eyes in the Wall watch the horrors instead of you. From your first move, each Eye reveals the first hidden horror that stands beside it, then closes for the fight. Each sight costs 2 sanity, and a turned Eye never stares at you. Switch it on or off before each fight, as you place your pieces.',
      works: 'Floors with Eyes, from Floor III; Engineer’s Kit, to wall off every lane but one past an Eye; the Hand Mirror, for fights you switch it off.', against: 'The Mourner and the Mare (each sight’s sanity teaches them a piece); Case files’ sanity; the Thimblerigger’s Cups, which the Eyes starve.',
      howto: 'The Masonry Lens (E at placement): switch the Eyes to watch the horrors. After every move, each open Eye shows the first hidden horror beside it, for 2 sanity, and then closes for the fight. It starts switched off against the Mourner and the Mare. The horrors know: none of their officers starts beside an Eye.',
      links: { with: ['psalm', 'engineers_kit'], against: ['shell_game', 'p:asylum'] },
      mods: { turnedEye: 1 } },
    // The Probe made a relic (the owner, 9 Dec 2026: "once per turn, you may reveal the identity of an adjacent horror
    // without fighting it"). Its rule is in js/combat.js. No sanity price and no count of the fight: the turn is its limit,
    // a copy each. The horrors never hold it.
    spirit_trumpet: { name: 'The Spirit Trumpet', lore: 'A tin trumpet from a medium’s parlour, dented where it was dropped in fright. Held to a covered thing, it whispers what is underneath.', icon: 'r_spirit_trumpet', rarity: 'legendary', price: 190, tags: ['intel', 'probe'], flag: 'spiritTrumpet',
      stack: { kind: 'add', line: n => `The Spirit Trumpet x${n}: ${times(n)} a turn, free, reveal a hidden horror beside a piece of yours.` },
      text: 'Once a turn, free, reveal a hidden horror beside a piece of yours, without attacking it.',
      works: 'A piece walked along their lines; attacks made on what it reveals.', against: 'A fight where none of your pieces reaches theirs.',
      howto: 'The Spirit Trumpet: once a turn, on your turn, choose a hidden horror beside one of your pieces. It is revealed, and the trumpet takes no move or action.',
      links: { with: ['q:exploitation'], against: [] },
      mods: { spiritTrumpet: 1 } },
    /* The stacking pass (docs/STACKING.md 5): the two doublers. Each counts as 2 to its effective count, computed as
     * 2 ** min(20, k) and clamped to Engine.MANY (relicEffects). The Glass never counts itself or another Glass; the Press
     * is a relic, so the Glass counts it; the Press never copies a curse (Engine.setUndoubled). Neither doubles the
     * party doctrine. Rules twinGlass and copyingPress in js/rules.js only report them as a fight starts. */
    twin_glass:     { name: 'The Twin Glass', lore: "A stereoscope from the collection, returning whatever is set before it twice.", icon: 'r_twinglass', rarity: 'rare', price: 140, tags: [],
      stack: { kind: 'mult', line: n => `The Twin Glass x${n}: every other relic you carry counts as ${factorWord(n)}.` },
      text: 'Every other relic you carry counts as two.', mods: { twinGlass: 1 },
      works: 'Many relics, and many of one: a Lantern held twice counts four times.', against: 'An expedition that carries little.',
      howto: 'The Twin Glass: every relic you carry but the Glass counts twice: twice the free draw-backs, twice the reach, twice the uses. Two Glasses count four times, three eight. It doubles the Copying Press as well, and what a relic asks of you as well as what it gives (the Leaf shows two of your pieces), but never a price paid for each use, and never your expedition’s doctrine.',
      links: { with: ['copying_press'], against: [] } },
    copying_press:  { name: 'The Copying Press', lore: "An iron letter press, its screw wound down on a book of wet tissue.", icon: 'r_press', rarity: 'rare', price: 140, tags: ['elite'],
      stack: { kind: 'mult', line: n => `The Copying Press x${n}: each ability on your pieces counts as ${factorWord(n)}. The Marked curse is not copied.` },
      text: 'Each ability on your pieces counts as two.', mods: { copyingPress: 1 },
      works: 'Pieces with abilities: a Steady 7 is Steady twice, a Wary seer draws back twice.', against: 'Marked pieces: the house’s mark is not copied. An army with few abilities.',
      howto: 'The Copying Press: every ability on your pieces counts twice, as if each had learned it twice. Two Presses count four times, and under a Twin Glass one Press counts as two (four times). The Marked curse is not copied. The horrors know you carry it, but not what a hidden piece has learned.',
      links: { with: ['twin_glass', 'q:wary', 'q:steady'], against: ['q:marked'] } },
    /* Roguelike pass 6, the fortification stage (docs/ROGUELIKE.md 5): Engineer's Kit (the action fortify), Salt Circle
     * (a combat stage, saltCircle) and the Gull Row Wards (a movement rule, walkingWards), in js/rules.js. */
    engineers_kit:  { name: 'Engineer’s Kit', lore: "The Society’s tools, marked with the names of men who did not return.", icon: 'r_kit', rarity: 'uncommon', price: 85, tags: ['engineer', 'fort'],
      stack: { kind: 'add', line: n => `Engineer’s Kit x${n}: ${times(n)} a fight, instead of moving, a 3 raises or clears a barricade beside it.` },
      text: 'Once a fight, instead of moving, your 3 raises a barricade on an empty square beside it, or clears a square of shelving, water or barricade beside it. Never an Eye, never in either side’s two rows, and never a barricade that cuts the board in two. The 3 is revealed.',
      works: 'The Masonry Lens (wall off every lane but one past an Eye); Prodding Rod; the Dig’s tunnels, which pass under a barricade; a second 3.', against: 'An army with no 3 left; a board already wide open, where one square changes little.',
      howto: 'Engineer’s Kit (J): once a fight, instead of moving, your 3 raises a barricade on an empty square beside it, or clears shelving, water or a barricade beside it (the squares it may change are lit). Never an Eye, never in either side’s two rows, and never a barricade that would cut the board in two or leave a side no move. It is one of your turn’s actions (the first or the second, by a 3 that has not acted) and shows your 3.',
      links: { with: ['turned_eye', 'prodding_rod', 'p:dig', 'u:sapper'], against: [] },
      mods: { fortify: 1 } },
    salt_circle:    { name: 'Salt Circle', lore: "Salt swept from the niches of the old keepers.", icon: 'r_salt', rarity: 'uncommon', price: 85, tags: ['fort'],
      stack: { kind: 'add', line: n => `Salt Circle x${n}: the first ${countWord(n)} horrors to attack your book are destroyed, unless one is a 3.` },
      text: 'Once a fight, the first horror to attack your book is destroyed, unless it is a 3, which takes it as usual (with St. Wren’s Candle Stubs, a 3 is destroyed too). The attack reveals your book, and it stays revealed.',
      works: 'St. Wren’s Candle Stubs (no horror takes it on the first attack); the Wreckers’ False Light (a trap dressed as your Lullaby is feared too).', against: 'The False-Bottomed Valise (once the circle has shown your Lullaby, it cannot move); hosts rich in 3s, which the horrors send for it.',
      howto: 'Salt Circle: once a fight, the first horror to attack your Lullaby is destroyed instead of taking it, unless it is a 3 (with St. Wren’s Candle Stubs, a 3 too). The attack shows your Lullaby, and it stays shown. The horrors know: their 3s go looking for it, and the odds on screen count the circle.',
      links: { with: ['elder_sign', 'false_colors'], against: ['elastic_defense'] },
      mods: { saltCircle: 1 } },
    walking_wards:  { name: 'The Gull Row Wards', lore: 'Iron charms the women of Gull Row nail over their doors. In the morning they hang over other doors.', icon: 'r_wards', rarity: 'legendary', price: 160, tags: ['fort', 'trap'],
      stack: { kind: 'custom', max: 1, line: n => `The Gull Row Wards x${n}: your traps already run as runners do, as often as you like; another copy adds nothing.` },
      text: 'Your traps move as runners do: one square, or any distance in a clear straight line, as often as you like. They never attack, and still destroy whatever attacks them. The horrors know any piece of yours that has moved, or run, may be a trap.',
      works: 'The Gamekeeper’s Tripwire (a wire run to the front); the Coal-Hole Cover; Salt Circle; three or four traps fielded together.', against: 'The Pedlar’s Barrow, whose step it already holds. A lineup with no trap; and a draw still loses, so you need movers to win.',
      howto: 'The Gull Row Wards: your traps move as runners do (choose the trap, then any square in a clear straight line), as often as you like. They never attack, and still destroy whatever attacks them. The horrors know: any piece of yours that has moved may be a trap, and a long run no longer proves a runner.',
      links: { with: ['tripwire', 'covered_pit', 'salt_circle', 'u:mine'], against: ['dynamite'] },
      mods: { walkingWards: 1 } },
    /* ---------- The revised catalog (docs/RELIC_CATALOG.md; js/catalog-relics.js) ----------
     * Each has a flag of its own (`flag`, group 'catalog'): it is dealt and plays only while that flag is on. */
    // Batch A: ties and precise defeats.
    twin_graves: { name: 'Twin Graves', lore: 'Two stones and one inscription. The mason left the second name blank.', icon: 'r_twin_graves', rarity: 'common', price: 55, flag: 'twinGraves',
      tags: ['attrition'], mods: { twinGraves: 1 },
      text: 'When one of your pieces and a horror both fall in a tie (equal ranks, or a tie the Wrenhaven Spirit Level made), gain 6 silver.',
      stack: { kind: 'add', line: n => `Twin Graves x${n}: ${6 * n} silver for each such tie.` },
      works: 'Soldiers that meet horrors of their own rank.', against: 'Armies that outrank or are outranked by what they meet.',
      links: { with: ['great_leveller', 'stalemate_bell'], against: [] } },
    stalemate_bell: { name: 'The Town Common Bell', lore: 'It rang for every drawn match on the town common, until the common was ploughed for graves.', icon: 'r_stalemate_bell', rarity: 'common', price: 55, flag: 'stalemateBell',
      tags: ['attrition'], mods: { stalemateBell: 1 },
      text: 'Once a round, when one of your pieces fights a horror at equal ranks (a tie, a tie a rule won, or one the Wrenhaven Spirit Level made), recover 2 sanity. A revenge is no tie.',
      stack: { kind: 'add', line: n => `The Town Common Bell x${n}: ${2 * n} sanity, once a round.` },
      works: 'Soldiers that meet horrors of their own rank.', against: 'Armies that rarely fight at equal ranks.',
      links: { with: ['twin_graves', 'great_leveller'], against: [] } },
    martyrs_finger: { name: 'The Martyr’s Finger', lore: 'The reliquary card says only: it points at the one who did it.', icon: 'r_martyrs_finger', rarity: 'uncommon', price: 85, flag: 'martyrsFinger',
      tags: ['attrition', 'probe'], mods: { martyrsFinger: 1 },
      text: 'When one of your pieces loses a fight to a horror by exactly two ranks, the horror that beat it fights two ranks lower for the rest of the fight. Each horror only once.',
      stack: { kind: 'add', line: n => `The Martyr’s Finger x${n}: each horror up to ${n} times, two ranks lower each time.` },
      works: 'Soldiers two ranks under the horror they meet, and another to follow up.', against: 'The Wrenhaven Spirit Level, which makes a two-rank fight a tie.',
      links: { with: [], against: ['great_leveller'] } },
    great_leveller: { name: 'The Wrenhaven Spirit Level', lore: 'A surveyor’s level, brass and spirit. Wrenhaven used it to prove that all ground was equal.', icon: 'r_great_leveller', rarity: 'rare', floorMin: 3, price: 120, flag: 'greatLeveller',
      tags: ['attrition', 'swarm'], mods: { greatLeveller: 1 },
      text: 'A fight between your piece and a horror whose ranks differ by exactly two is a tie, either way. Rules that win ties may win it. A strike, a trap and a revenge are unchanged.',
      stack: { kind: 'add', line: n => n > 1 ? `The Wrenhaven Spirit Level x${n}: ranks 2 to ${n + 1} apart tie.` : 'The Wrenhaven Spirit Level: ranks exactly two apart tie.' },
      works: 'Low ranks facing high ones; Steady and the other tie-winners.', against: 'High ranks, whose sure wins two apart become ties.',
      links: { with: ['twin_graves', 'stalemate_bell', 'q:steady'], against: ['martyrs_finger'] } },
    // Batch B: the army and its development.
    cartographers_eye: { name: 'The Cartographer’s Eye', lore: 'A glass eye ground from a theodolite lens. It never closes, and it never forgets a street.', icon: 'r_cartographers_eye', rarity: 'common', price: 55, flag: 'cartographersEye',
      tags: ['intel'], mods: { cartographersEye: 1 },
      text: 'As each fight starts, two hidden horror movers are revealed (never a trap or their book). Each sighting costs its usual sanity.',
      stack: { kind: 'add', line: n => `The Cartographer’s Eye x${n}: ${2 * n} hidden horror movers revealed as each fight starts.` },
      works: 'A full purse of sanity, and an army that strikes what it can see.', against: 'A thin purse of sanity.',
      links: { with: [], against: [] } },
    beggars_crown: { name: 'The Almshouse Crown', lore: 'Tin, dented, crowned a king of the almshouse every winter.', icon: 'r_beggars_crown', rarity: 'common', price: 55, flag: 'beggarsCrown',
      tags: ['swarm'], run: { beggarsCrown: 1 },
      text: 'The first rank 1 you recruit on each floor learns one more ability.',
      stack: { kind: 'add', line: n => `The Almshouse Crown x${n}: the first rank 1 recruited on each floor learns ${n} more abilities.` },
      works: 'Recruiting rank 1s.', against: 'An army that recruits no rank 1.',
      links: { with: ['u:assassin', 'u:martyr', 'forgotten_regiment'], against: [] } },
    forgotten_regiment: { name: 'The Drummer Boys’ Sticks', lore: 'A bundle of drumsticks with a name pencilled on each, the pencil rubbed away.', icon: 'r_forgotten_regiment', rarity: 'common', price: 55, flag: 'forgottenRegiment',
      tags: ['swarm'], run: { forgottenRegiment: 1 },
      text: 'As each fight starts, recover 2 sanity for each rank 1 you field, at most 6.',
      stack: { kind: 'add', line: n => `The Drummer Boys’ Sticks x${n}: ${2 * n} sanity for each rank 1 fielded, at most ${6 * n}.` },
      works: 'Fielding rank 1s.', against: 'An army without rank 1s.',
      links: { with: ['u:assassin', 'u:martyr', 'beggars_crown'], against: [] } },
    borrowed_uniform: { name: 'The Borrowed Uniform', lore: 'The coat fits whoever comes back in it. Nobody asks whose it was.', icon: 'r_borrowed_uniform', rarity: 'common', price: 55, flag: 'borrowedUniform', needs: 'raise',
      tags: ['attrition'], mods: { borrowedUniform: 1 },
      text: 'The first of your pieces to rise again in each fight fights two ranks higher in its next clash, attacking or attacked.',
      stack: { kind: 'add', line: n => `The Borrowed Uniform x${n}: the first ${n} of yours to rise again in each fight.` },
      works: 'An army whose fallen rise again in the fight.', against: 'An army whose fallen stay down.',
      links: { with: ['p:order', 'gospel_of_rebirth'], against: [] } },
    cowards_medal: { name: 'The Coward’s Medal', lore: 'Struck for the men who came home. The ribbon is a white feather.', icon: 'r_cowards_medal', rarity: 'uncommon', price: 85, flag: 'cowardsMedal', needs: 'withdraw',
      tags: ['probe'], mods: { cowardsMedal: 1 },
      text: 'A piece that draws back from a losing attack in three different fights learns an ability, without a promotion.',
      stack: { kind: 'add', line: n => `The Coward’s Medal x${n}: ${n} abilities at the third fight.` },
      works: 'Draw-backs: a seer, Wary, the Bull’s-eye Lantern.', against: 'An army that never draws back.',
      links: { with: ['lantern', 'q:wary'], against: [] } },
    childrens_crusade: { name: 'The Orphanage Banner', lore: 'A banner the children carried out of the orphanage, singing. Some of them came back taller.', icon: 'r_childrens_crusade', rarity: 'uncommon', price: 85, flag: 'childrensCrusade', needs: 'rank1',
      tags: ['swarm'], mods: { childrensCrusade: 1 },
      text: 'When one of your rank 1s beats a horror by its rank (not a strike), it learns an ability once the fight is won. Each piece learns at most one this way in each fight.',
      stack: { kind: 'add', line: n => `The Orphanage Banner x${n}: ${n} abilities for each such piece.` },
      works: 'Rank 1s that fight above their rank.', against: 'An army without rank 1s.',
      links: { with: ['u:assassin', 'u:martyr', 'q:steady'], against: [] } },
    old_collar: { name: 'The Old Collar', lore: 'Brass tag, no name. The leather is worn through where a hand held it.', icon: 'r_old_collar', rarity: 'uncommon', price: 85, flag: 'oldCollar', party: 'kennel',
      tags: ['swarm'], run: { oldCollar: 1 },
      text: 'A dog of rank 1 or 2 that stands at the end of three won fights learns an ability, without a promotion.',
      stack: { kind: 'add', line: n => `The Old Collar x${n}: ${n} abilities at the third won fight.` },
      works: 'The Kennel’s small dogs, kept alive.', against: 'Small dogs that fall in their fights.',
      links: { with: ['p:kennel'], against: [] } },
    gospel_of_rebirth: { name: 'The Tide-Line Gospel', lore: 'The Order reads it at the tide-line. The last chapter is always wet.', icon: 'r_gospel_of_rebirth', rarity: 'rare', floorMin: 3, price: 120, flag: 'gospelOfRebirth', party: 'order',
      tags: ['attrition'], mods: { gospelOfRebirth: 1 },
      text: 'Each time one of your pieces rises again, it fights one rank higher for the rest of the fight, up to three ranks.',
      stack: { kind: 'add', line: n => `The Tide-Line Gospel x${n}: up to ${3 * n} ranks.` },
      works: 'The Order’s tide, raising the same soldiers again.', against: 'Fights in which nothing rises.',
      links: { with: ['p:order', 'borrowed_uniform'], against: [] } },
    // Batch C: traps and wire.
    travelling_snare: { name: 'The Travelling Snare', lore: 'A poacher’s gin with a wheel welded to it. The keeper never found where it went.', icon: 'r_travelling_snare', action: true, rarity: 'uncommon', price: 85, flag: 'travellingSnare', needs: 'traps',
      tags: ['trap', 'fort'], mods: { travellingSnare: 1 },
      text: 'When one of your traps destroys a horror and stands, it may step one square once more this fight. A trap that already walks keeps a maneuver for later instead.',
      stack: { kind: 'add', line: n => `The Travelling Snare x${n}: ${n} more step${n === 1 ? '' : 's'} (or kept maneuver${n === 1 ? '' : 's'}) each time.` },
      works: 'Traps where horrors attack them.', against: 'An army without traps.',
      links: { with: ['u:mine', 'covered_pit'], against: [] } },
    spool_black_wire: { name: 'Spool of Black Wire', lore: 'Telegraph wire, tarred black, enough to run from the Watch-house to the river.', icon: 'r_spool_black_wire', rarity: 'common', price: 55, flag: 'spoolBlackWire', party: 'watch', needs: 'wire',
      tags: ['trap', 'fort'], mods: { spoolBlackWire: 1 },
      text: 'Draw the Wire may be drawn twice more in each fight, to reconnect a cut wire or move a standing one.',
      stack: { kind: 'add', line: n => `Spool of Black Wire x${n}: ${2 * n} more draws of the wire in each fight.` },
      works: 'The Watch’s wire between traps that move.', against: 'Traps too far apart to wire.',
      links: { with: ['p:watch', 'watchmans_reel'], against: [] } },
    watchmans_reel: { name: 'The Watchman’s Reel', lore: 'An iron drum for paying out wire, the crank worn bright by one hand.', icon: 'r_watchmans_reel', rarity: 'uncommon', price: 85, flag: 'watchmansReel', party: 'watch', needs: 'wire',
      tags: ['trap'], mods: { watchmansReel: 1 },
      text: 'Every second time one of your traps moves, Draw the Wire may be drawn once more, up to two more in each fight.',
      stack: { kind: 'add', line: n => `The Watchman’s Reel x${n}: up to ${2 * n} more draws of the wire in each fight.` },
      works: 'The Watch’s traps on the move.', against: 'Traps that stand still.',
      links: { with: ['p:watch', 'spool_black_wire'], against: [] } },
    // Batch D: identification and what it pays.
    davids_stone: { name: 'The Slinger’s Pebble', lore: 'A smooth river pebble in a velvet box. The museum label says it was taken from a giant’s skull.', icon: 'r_davids_stone', rarity: 'common', price: 55, flag: 'davidsStone',
      tags: ['intel', 'probe'], mods: { davidsStone: 1 },
      text: 'The first time in each fight that one of your pieces loses to a horror three or more ranks above it, the two hidden horror movers nearest that fight are revealed. Each sighting costs its usual sanity.',
      stack: { kind: 'add', line: n => `The Slinger’s Pebble x${n}: the ${2 * n} hidden horror movers nearest the fight are revealed.` },
      works: 'Low ranks sent against the unknown.', against: 'An army that meets its equals.',
      links: { with: ['cartographers_eye', 'u:runner'], against: [] } },
    pavlovs_bell: { name: 'The Miskatonic Handbell', lore: 'A brass handbell from the physiology room at Miskatonic. Every horror in the stacks flinches when it rings.', icon: 'r_pavlovs_bell', rarity: 'common', price: 55, flag: 'pavlovsBell', needs: 'traps',
      tags: ['trap', 'intel'], mods: { pavlovsBell: 1 },
      text: 'The first horror each of your traps destroys reveals the hidden horror mover nearest that trap. At most two such sightings in each fight; each costs its usual sanity.',
      stack: { kind: 'add', line: n => `The Miskatonic Handbell x${n}: up to ${2 * n} sightings in each fight.` },
      works: 'Traps where horrors attack them.', against: 'An army without traps.',
      links: { with: ['u:mine', 'travelling_snare'], against: [] } },
    all_seeing_coin: { name: 'The Eye-Struck Penny', lore: 'A penny with an eye stamped where Liberty’s head should be. It turns up heads for whoever looks hardest.', icon: 'r_all_seeing_coin', rarity: 'common', price: 55, flag: 'allSeeingCoin',
      tags: ['intel'], mods: { allSeeingCoin: 1 },
      text: 'Every third horror you identify in a fight (revealed, or narrowed to one kind by your marks) pays 6 silver, at most 18 silver in each fight.',
      stack: { kind: 'add', line: n => `The Eye-Struck Penny x${n}: ${6 * n} silver every third, at most ${18 * n} in each fight.` },
      works: 'Scouting and pencil marks.', against: 'An army that fights what it cannot see.',
      links: { with: ['cartographers_eye', 'notes_dissection'], against: [] } },
    notes_dissection: { name: 'The Dissection Notebook', lore: 'An anatomist’s notebook. The drawings grow steadier toward the end, the hand less so.', icon: 'r_notes_dissection', rarity: 'common', price: 55, flag: 'notesDissection',
      tags: ['intel'], mods: { notesDissection: 1 },
      text: 'Every third horror you identify in a fight (revealed, or narrowed to one kind by your marks) restores 3 sanity.',
      stack: { kind: 'add', line: n => `The Dissection Notebook x${n}: ${3 * n} sanity every third.` },
      works: 'Scouting and pencil marks.', against: 'An army that fights what it cannot see.',
      links: { with: ['all_seeing_coin'], against: [] } },
    price_of_knowledge: { name: 'The Overdue Notice', lore: 'A notice from the library desk, made out to you. The fine has grown each time you look at it.', icon: 'r_price_of_knowledge', rarity: 'uncommon', price: 85, flag: 'priceOfKnowledge',
      tags: ['intel'], mods: { priceOfKnowledge: 1 },
      text: 'Each horror you identify in a fight (revealed, or narrowed to one kind by your marks) pays 5 silver and costs 1 sanity more.',
      stack: { kind: 'add', line: n => `The Overdue Notice x${n}: ${5 * n} silver and ${n} sanity for each.` },
      works: 'Scouting with a full purse of sanity.', against: 'A thin purse of sanity.',
      links: { with: ['all_seeing_coin'], against: [] } },
    the_witness: { name: 'The Unsigned Statement', lore: 'A sworn statement, unsigned. The witness says he would know the thing anywhere.', icon: 'r_the_witness', rarity: 'uncommon', price: 85, flag: 'theWitness',
      tags: ['probe', 'elite'], mods: { theWitness: 1 },
      text: 'When one of your pieces attacks a hidden horror and reveals it, that piece fights two ranks higher against that horror for the rest of the fight.',
      stack: { kind: 'add', line: n => `The Unsigned Statement x${n}: ${2 * n} ranks higher against the horror it showed.` },
      works: 'A soldier that probes and then returns to finish the job.', against: 'Probes that die in the attempt.',
      links: { with: ['q:wary', 'lantern'], against: [] } },
    empty_catalogue: { name: 'The Blank Accession Book', lore: 'Every entry is blank but the heading. Whatever is written there grows smaller.', icon: 'r_empty_catalogue', rarity: 'rare', floorMin: 3, price: 120, flag: 'emptyCatalogue',
      tags: ['intel', 'attrition'], mods: { emptyCatalogue: 1 },
      text: 'Each horror you identify (revealed, or narrowed to one kind by your marks) fights one rank lower for the rest of the fight. Each horror only once.',
      stack: { kind: 'add', line: n => `The Blank Accession Book x${n}: each horror identified fights ${n} ranks lower.` },
      works: 'Scouting before the attack.', against: 'An army that attacks blind.',
      links: { with: ['cartographers_eye', 'the_witness'], against: [] } },
    book_reads_back: { name: 'The Self-Annotating Octavo', lore: 'Open it and the margins fill with notes on you. Turn the page and they are about something else.', icon: 'r_book_reads_back', rarity: 'rare', floorMin: 3, price: 120, flag: 'bookReadsBack',
      tags: ['intel'], mods: { bookReadsBack: 1 },
      text: 'The first three of your pieces the horrors identify in each fight each reveal one of their hidden movers, chosen at random. Each sighting costs its usual sanity.',
      stack: { kind: 'add', line: n => `The Self-Annotating Octavo x${n}: the first ${3 * n} of yours identified.` },
      works: 'An army that shows itself in attacking.', against: 'An army that stays hidden.',
      links: { with: [], against: ['counterintelligence'] } },
    omniscient_eye: { name: 'The Many-Pupilled Glass Eye', lore: 'A glass eye with a pupil in every direction. It weeps if you put it away.', icon: 'r_omniscient_eye', rarity: 'rare', floorMin: 3, price: 120, flag: 'omniscientEye',
      tags: ['intel'], mods: { omniscientEye: 1 },
      text: 'In a fight, pay 10 sanity (key D) to reveal every hidden horror mover. Their sightings cost nothing more.',
      stack: { kind: 'custom', line: n => `The Many-Pupilled Glass Eye x${n}: one look costs ${Math.max(2, 12 - 2 * n)} sanity.` },
      works: 'A full purse of sanity, spent on one great look.', against: 'A thin purse of sanity.',
      links: { with: ['empty_catalogue'], against: [] } },
    forbidden_index: { name: 'The Library’s Shelf-List', lore: 'The library’s own list of what it keeps. Whoever reads it is entered in it.', icon: 'r_forbidden_index', rarity: 'common', price: 55, flag: 'forbiddenIndex',
      tags: ['intel'], mods: { forbiddenIndex: 1 },
      text: 'Before you arrange, three of the horrors’ movers are revealed; their sightings cost their usual sanity as the fight begins. As the fight starts, the horrors see three of your movers.',
      stack: { kind: 'add', line: n => `The Library’s Shelf-List x${n}: ${3 * n} of theirs revealed, ${3 * n} of yours seen.` },
      works: 'Arranging around what you know.', against: 'An army whose strength is its secrets.',
      links: { with: [], against: [] } },
    forgotten_face: { name: 'The Painted-Over Portrait', lore: 'A portrait whose sitter has been painted over in brown. You remember him, until you look.', icon: 'r_forgotten_face', rarity: 'common', price: 55, flag: 'forgottenFace',
      tags: ['deceive'], mods: { forgottenFace: 1 },
      text: 'Once in each fight (key A), one of your revealed pieces is hidden again, and the horrors forget what they had learned of it. What your army is made of stays known.',
      howto: 'The Painted-Over Portrait: in battle, press A and choose one of your shown soldiers. It is hidden again, and the horrors forget every mark they had of it: what it is, and what it is not. What your army is made of, and how it has moved, stay known.',
      stack: { kind: 'add', line: n => `The Painted-Over Portrait x${n}: ${n} pieces hidden again in each fight.` },
      works: 'A strong soldier shown in winning, hidden before the horrors answer.', against: 'An army never seen.',
      links: { with: ['q:shade'], against: [] } },
    anatomists_lens: { name: 'The Anatomist’s Lens', lore: 'A loupe on a brass arm, for looking closer at what lies still.', icon: 'r_anatomists_lens', rarity: 'uncommon', price: 85, flag: 'anatomistsLens',
      tags: ['intel', 'elite'], mods: { anatomistsLens: 1 },
      text: 'A piece that destroys a horror it already knew (revealed, or narrowed to one kind by your marks) in three different fights learns an ability, without a promotion.',
      stack: { kind: 'add', line: n => `The Anatomist’s Lens x${n}: ${n} abilities at the third fight.` },
      works: 'Scouting first, then sending the right soldier.', against: 'An army that attacks blind.',
      links: { with: ['cartographers_eye', 'the_witness'], against: [] } },
    // Batch E: rank.
    last_recruit: { name: 'The Boy’s Enlistment Card', lore: 'An enlistment card filled in after the casualty lists came. The boy lied about his age.', icon: 'r_last_recruit', rarity: 'common', price: 55, flag: 'lastRecruit', needs: 'reserve',
      tags: ['attrition'], mods: { lastRecruit: 1 },
      text: 'A reserve that joins a fight after one of yours falls fights two ranks higher in its first attack.',
      stack: { kind: 'add', line: n => `The Boy’s Enlistment Card x${n}: ${2 * n} ranks higher in a reserve’s first attack.` },
      works: 'An army with reserves waiting.', against: 'A fight with no reserve to call.',
      links: { with: ['reserve_battalion', 'second_line', 'emergency_commission', 'final_muster'], against: [] } },
    abandoned_face: { name: 'The Papier-Mache Mask', lore: 'A papier-mâché face found in a gutter, still warm. Whoever wore it ran out of patience.', icon: 'r_abandoned_face', rarity: 'common', price: 55, flag: 'abandonedFace',
      tags: ['deceive'], mods: { abandonedFace: 1 },
      text: 'When a piece’s disguise comes off, its next attack fights two ranks higher. Once for each piece in each fight.',
      stack: { kind: 'add', line: n => `The Papier-Mache Mask x${n}: ${2 * n} ranks higher in the next attack after a disguise comes off.` },
      works: 'Disguises worn into the fight.', against: 'An army that wears no disguise.',
      links: { with: ['pallid_mask', 'many_faces'], against: [] } },
    inverted_crown: { name: 'The Mummer’s Crown', lore: 'A tin crown, worn upside down by a mummer playing the king of fools. It fits the smallest heads best.', icon: 'r_inverted_crown', rarity: 'rare', floorMin: 3, price: 120, flag: 'invertedCrown',
      tags: ['swarm', 'flank'], mods: { invertedCrown: 1 },
      text: 'Your pieces of rank 1, 2 and 3 fight two ranks higher; those of rank 5, 6 and 7 fight two ranks lower. What a rank does by itself (a 1’s strike, a 3’s trap-clearing) is unchanged.',
      stack: { kind: 'add', line: n => `The Mummer’s Crown x${n}: ranks 1 to 3 fight ${2 * n} higher, ranks 5 to 7 ${2 * n} lower.` },
      works: 'An army of small ranks.', against: 'An army that rests on its officers.',
      links: { with: ['beggars_crown', 'childrens_crusade', 'forgotten_regiment'], against: [] } },
    pendulum: { name: 'The Stairwell Pendulum', lore: 'A clock weight on a chain, swinging over the stairwell. Nobody has wound it in sixty years.', icon: 'r_pendulum', rarity: 'rare', floorMin: 3, price: 120, flag: 'pendulum',
      tags: ['tempo'], mods: { pendulum: 1 },
      text: 'Your attacks swing with the turns: on your first turn, and every second turn after it, they fight two ranks higher; on the turns between, one rank lower. The swing is told as each of your turns begins. Extra actions never move it.',
      stack: { kind: 'custom', line: n => `The Stairwell Pendulum x${n}: ${2 * n} ranks higher on the swing, one lower on the back-swing.` },
      works: 'Attacks timed to the swing.', against: 'Fights that force your hand every turn.',
      links: { with: [], against: [] } },
    broken_hierarchy: { name: 'The Redrawn Order of Battle', lore: 'An organisation chart from the Grand Army office, every line cut and redrawn upward.', icon: 'r_broken_hierarchy', rarity: 'rare', floorMin: 3, price: 120, flag: 'brokenHierarchy',
      tags: ['flank', 'elite'], mods: { brokenHierarchy: 1 },
      text: 'Each of your pieces fights one rank higher for each piece of yours of a lower rank standing beside it, at most two ranks. Traps and your book never count.',
      stack: { kind: 'add', line: n => `The Redrawn Order of Battle x${n}: at most ${2 * n} ranks from the lower ranks beside it.` },
      works: 'Officers walking among their men.', against: 'An army spread thin.',
      links: { with: [], against: [] } },
    empty_barracks: { name: 'The Dormitory Key', lore: 'A dormitory key. Thirty beds, made with hospital corners, slept in by nobody.', icon: 'r_empty_barracks', rarity: 'rare', floorMin: 3, price: 120, flag: 'emptyBarracks',
      tags: ['elite'], mods: { emptyBarracks: 1 },
      text: 'As a fight starts, for every two places you could have filled and left empty, your pieces fight one rank higher, at most three ranks. Losses in the fight never add to it.',
      stack: { kind: 'add', line: n => `The Dormitory Key x${n}: ${n} rank${n === 1 ? '' : 's'} for every two empty places, at most ${3 * n}.` },
      works: 'A small, hard army.', against: 'A full field.',
      links: { with: [], against: [] } },
    blind_general: { name: 'The General’s Dark Spectacles', lore: 'Dark spectacles and a cane with a brass ferrule. He never asked what was in front of him.', icon: 'r_blind_general', rarity: 'rare', floorMin: 3, price: 120, flag: 'blindGeneral',
      tags: ['tempo', 'elite'], mods: { blindGeneral: 1 },
      text: 'Your attacks on horrors you have not identified fight two ranks higher. Against a horror you have identified, nothing.',
      stack: { kind: 'add', line: n => `The General’s Dark Spectacles x${n}: ${2 * n} ranks higher against a horror you have not identified.` },
      works: 'Charging in before the horrors are known.', against: 'Knowing every horror before you strike.',
      links: { with: [], against: ['cartographers_eye'] } },
    glass_coffin: { name: 'The Glass Coffin', lore: 'A display case from the natural history room. The specimen inside sat up when the lid was opened.', icon: 'r_glass_coffin', rarity: 'rare', floorMin: 3, price: 120, flag: 'glassCoffin',
      tags: ['elite'], mods: { glassCoffin: 1 },
      text: 'Every piece of yours starts each fight revealed to the horrors, and fights one rank higher while revealed.',
      stack: { kind: 'add', line: n => `The Glass Coffin x${n}: ${n} rank${n === 1 ? '' : 's'} higher while revealed.` },
      works: 'An army that hides nothing.', against: 'Disguises and hidden soldiers.',
      links: { with: [], against: ['pallid_mask'] } },
    bloodied_crown: { name: 'The Spiked Iron Crown', lore: 'A crown of iron spikes set inward. It has never been cleaned, and never needed to be.', icon: 'r_bloodied_crown', rarity: 'legendary', price: 190, flag: 'bloodiedCrown',
      tags: ['elite', 'attrition'], mods: { bloodiedCrown: 1 },
      text: 'Your pieces fight two ranks higher. Each piece of yours that falls costs 2 sanity more.',
      stack: { kind: 'add', line: n => `The Spiked Iron Crown x${n}: ${2 * n} ranks higher; each piece that falls costs ${2 * n} sanity more.` },
      works: 'Fights won without losses.', against: 'Fights of attrition.',
      links: { with: [], against: [] } },
    crown_of_delirium: { name: 'The Asylum Circlet', lore: 'A circlet of wire and asylum buttons. It whispers the rank you wish you had.', icon: 'r_crown_of_delirium', rarity: 'legendary', price: 190, flag: 'crownOfDelirium',
      tags: ['elite'], mods: { crownOfDelirium: 1 },
      text: 'Your pieces fight one rank higher for every fifth of your most sanity that is gone.',
      stack: { kind: 'add', line: n => `The Asylum Circlet x${n}: ${n} rank${n === 1 ? '' : 's'} for every fifth of your sanity gone.` },
      works: 'Spending sanity freely.', against: 'A full purse of sanity.',
      links: { with: ['omniscient_eye'], against: [] } },
    last_man_standing: { name: 'The Scratched Photograph', lore: 'A regimental photograph. Every face but one has been scratched out, one by one, over years.', icon: 'r_last_man_standing', rarity: 'legendary', price: 190, flag: 'lastManStanding',
      tags: ['attrition'], mods: { lastManStanding: 1 },
      text: 'Each piece of yours that falls in a fight makes the rest fight one rank higher for the rest of the fight. A piece counts once, however often it falls.',
      stack: { kind: 'add', line: n => `The Scratched Photograph x${n}: ${n} rank${n === 1 ? '' : 's'} for each piece that has fallen.` },
      works: 'Fights that cost you soldiers.', against: 'Clean fights.',
      links: { with: ['martyrs_finger'], against: [] } },
    second_law: { name: 'The Underlined Primer', lore: 'A physics primer, one law underlined until the page tore: nothing is gained without something lost.', icon: 'r_second_law', rarity: 'legendary', price: 190, flag: 'secondLaw',
      tags: ['attrition', 'elite'], mods: { secondLaw: 1 },
      text: 'Your pieces win a clash at equal ranks. But when one of yours beats a lower horror by rank, both are destroyed. A 1’s strike, a 3 clearing a trap and the other exceptions are unchanged.',
      stack: { kind: 'custom', max: 1, line: n => `The Underlined Primer x${n}: further copies add nothing.` },
      works: 'Meeting the horrors at their own rank.', against: 'Strong soldiers beating weak horrors.',
      links: { with: [], against: [] } },
    false_king: { name: 'The Paste Crown', lore: 'A paste crown and an ermine collar of rabbit fur. On the right head they fool everybody.', icon: 'r_false_king', rarity: 'legendary', price: 190, flag: 'falseKing', needs: 'rank1',
      tags: ['elite', 'deceive'], mods: { falseKing: 1 },
      text: 'As you arrange (key T), crown one of your rank 1 pieces. It starts the fight revealed, and fights as a 7. It keeps what its own rank does: a 1 still strikes a 7.',
      howto: 'The Paste Crown: as you arrange, select one of your rank 1 soldiers and press T to crown it (T again takes the crown off). It starts the fight shown to the horrors and fights as a 7 in every clash with a horror soldier; against a trap it is still a 1.',
      stack: { kind: 'add', line: n => `The Paste Crown x${n}: ${n} 1${n === 1 ? '' : 's'} crowned.` },
      works: 'A rank 1 in the line.', against: 'An army with no rank 1.',
      links: { with: ['childrens_crusade'], against: [] } },
    pact_of_equals: { name: 'The Foolscap Pact', lore: 'Two signatures on a sheet of foolscap, each in the other’s hand.', icon: 'r_pact_of_equals', rarity: 'rare', floorMin: 3, price: 120, flag: 'pactOfEquals',
      tags: ['attrition'], mods: { pactOfEquals: 1 },
      text: 'The first piece of yours in each fight that would fall in a tie (equal ranks, or a tie the Wrenhaven Spirit Level made) stands instead, and the horror alone falls. A martyr’s or a Grudge’s revenge is not a tie.',
      stack: { kind: 'add', line: n => `The Foolscap Pact x${n}: the first ${n} ties in each fight.` },
      works: 'Seeking equal ranks.', against: 'Fights decided by rank.',
      links: { with: ['great_leveller', 'stalemate_bell'], against: ['twin_graves'] } },
    last_among_men: { name: 'The Private’s Pay Book', lore: 'A private’s pay book, the last page stamped by every regiment in the Grand Army.', icon: 'r_last_among_men', rarity: 'uncommon', price: 85, flag: 'lastAmongMen', needs: 'rank1',
      tags: ['attrition', 'swarm'], mods: { lastAmongMen: 1 },
      text: 'The first rank 1 of yours that a clash would destroy in each fight stands instead. Where it alone would fall, both stand where they were; where both would, the horror alone falls.',
      stack: { kind: 'add', line: n => `The Private’s Pay Book x${n}: the first ${n} rank 1 pieces in each fight.` },
      works: 'Rank 1 soldiers in the front line.', against: 'An army with no rank 1.',
      links: { with: ['childrens_crusade'], against: [] } },
    immortal_coward: { name: 'The Deserter’s Discharge Paper', lore: 'A deserter’s discharge paper, renewed for every war the town has sent men to. The name on it is always the same.', icon: 'r_immortal_coward', rarity: 'legendary', price: 190, flag: 'immortalCoward',
      tags: ['probe'], mods: { immortalCoward: 1 },
      text: 'Each of your pieces draws back from its first losing attack in each fight. Each time one of yours draws back, for any reason, it fights one rank lower for the rest of the fight.',
      stack: { kind: 'add', line: n => `The Deserter’s Discharge Paper x${n}: each piece draws back from its first ${n} losing attacks.` },
      works: 'Attacking to learn.', against: 'Soldiers that must win the second time.',
      links: { with: ['cowards_medal', 'q:wary'], against: [] } },
    order_of_no_retreat: { name: 'The Nailed General Order', lore: 'A general order, nailed to the barracks door: Not one step back. The nail is still there.', icon: 'r_order_of_no_retreat', rarity: 'legendary', price: 190, flag: 'orderOfNoRetreat', party: 'grandarmy',
      tags: ['attrition'], mods: { orderOfNoRetreat: 1 },
      text: 'Nothing of yours draws back: no Steel, no Wary, no Lantern, no seer’s draw-back, so nothing the Mercy Ledger or any other draw-back gives. When a horror beats your attack by rank, it fights lower by your piece’s rank for the rest of the fight.',
      stack: { kind: 'add', line: n => `The Nailed General Order x${n}: a horror that beats your attack fights ${n === 1 ? 'lower by your piece’s rank' : `lower by ${n} times your piece’s rank`}.` },
      works: 'Officers spent against the horrors’ best.', against: 'An army that lives by drawing back.',
      links: { with: ['p:grandarmy', 'martyrs_finger'], against: ['cowards_medal', 'q:wary'] } },
    colours_old_regiment: { name: 'Colours of the Old Regiment', lore: 'A silk flag in rags, carried at the front of every parade. The old men stand straighter beside it.', icon: 'r_colours_old_regiment', rarity: 'uncommon', price: 85, flag: 'coloursOldRegiment', party: 'grandarmy',
      tags: ['flank', 'elite'], mods: { coloursOldRegiment: 1 },
      text: 'A piece beside one of your veterans (a piece with five or more kills) fights one rank higher.',
      stack: { kind: 'add', line: n => `Colours of the Old Regiment x${n}: ${n} rank${n === 1 ? '' : 's'} higher beside a veteran.` },
      works: 'Veterans in the line.', against: 'An army of recruits.',
      links: { with: ['p:grandarmy'], against: [] } },
    rat_kings_crown: { name: 'The Rat King’s Crown', lore: 'Seven tails knotted into a ring, dried hard as wood. Something in the cellar still wears the other half.', icon: 'r_rat_kings_crown', rarity: 'legendary', price: 190, flag: 'ratKingsCrown', party: 'kennel',
      tags: ['swarm'], mods: { ratKingsCrown: 1 },
      text: 'A dog on top of a pile fights one rank higher for each dog under it.',
      stack: { kind: 'add', line: n => `The Rat King’s Crown x${n}: ${n} rank${n === 1 ? '' : 's'} higher for each dog in its pile.` },
      works: 'Piling the pack.', against: 'Dogs spread across the board.',
      links: { with: ['p:kennel'], against: [] } },
    // Batch F: actions (docs/RELIC_CATALOG.md). A kept action waits in the bank and is drawn with J.
    thirteenth_hour: { name: 'The Thirteen-Hour Watch', lore: 'A pocket watch with a thirteenth hour painted between twelve and one. It stops there, and waits.', icon: 'r_thirteenth_hour', rarity: 'common', price: 55, flag: 'thirteenthHour', needs: 'withdraw',
      tags: ['probe', 'intel'], mods: { thirteenthHour: 1 },
      text: 'The first time a piece of yours draws back in each fight, it keeps a look (J): until your next turn ends, it may compare itself with a hidden horror beside it, as a probe does.',
      stack: { kind: 'add', line: n => `The Thirteen-Hour Watch x${n}: the first ${n} draw-back${n === 1 ? '' : 's'} in each fight.` },
      works: 'Drawing back to learn.', against: 'An army that never draws back.',
      links: { with: ['q:wary', 'cowards_medal'], against: ['order_of_no_retreat'] } },
    empty_sheath: { name: 'The Empty Sheath', lore: 'A cavalry scabbard, the sword long gone. It rattles when something it once knew is near.', icon: 'r_empty_sheath', rarity: 'common', price: 55, flag: 'emptySheath',
      tags: ['intel'], mods: { emptySheath: 1 },
      text: 'The first horror you knew (revealed, or narrowed to one kind) and destroy in each fight keeps a look (J) for the piece that destroyed it; if no hidden horror stands beside it, for a piece beside it that has one.',
      stack: { kind: 'add', line: n => `The Empty Sheath x${n}: the first ${n} known horror${n === 1 ? '' : 's'} destroyed in each fight.` },
      works: 'Hunting what you have identified.', against: 'Blind attacks.',
      links: { with: [], against: [] } },
    poachers_glove: { name: 'The Poacher’s Glove', lore: 'A gamekeeper’s glove, the thumb worn through from setting snares by feel.', icon: 'r_poachers_glove', rarity: 'common', price: 55, flag: 'poachersGlove', needs: 'traps',
      tags: ['trap', 'fort'], mods: { poachersGlove: 1 },
      text: 'As you arrange (key P), choose a trap of yours. As the fight starts it may step two squares more, one at a time, as a trap steps; where traps walk freely, it keeps two maneuvers for later (J) instead.',
      howto: 'The Poacher’s Glove: as you arrange, select one of your traps and press P to choose it (P again lets it go). As the fight starts it gains two steps of its own; where your traps walk freely, it keeps two maneuvers you draw with J.',
      stack: { kind: 'add', line: n => `The Poacher’s Glove x${n}: ${n} trap${n === 1 ? '' : 's'} chosen.` },
      works: 'Traps that move to meet the horrors.', against: 'An army with no traps.',
      links: { with: [], against: [] } },
    dead_mans_wire: { name: 'Dead Man’s Wire', lore: 'A length of piano wire with a wooden toggle at each end. One toggle is bitten through.', icon: 'r_dead_mans_wire', rarity: 'common', price: 55, flag: 'deadMansWire', needs: 'traps',
      tags: ['trap', 'attrition'], mods: { deadMansWire: 1 },
      text: 'The first piece of yours to fall beside a trap of yours in each fight gives that trap two steps (where traps walk freely, two maneuvers kept for it, J).',
      stack: { kind: 'add', line: n => `Dead Man’s Wire x${n}: the first ${n} piece${n === 1 ? '' : 's'} to fall beside a trap in each fight.` },
      works: 'Traps in the line, close to the fighting.', against: 'Traps left at the back.',
      links: { with: [], against: [] } },
    unbroken_line: { name: 'The Drill Sergeant’s Pace Stick', lore: 'A drill sergeant’s pace stick, brass-capped and notched for every man who closed the gap.', icon: 'r_unbroken_line', action: true, rarity: 'common', price: 55, flag: 'unbrokenLine', party: 'grandarmy',
      tags: ['flank', 'tempo'], mods: { unbrokenLine: 1 },
      text: 'The first time Steel draws a piece of yours back in each fight, one piece beside it keeps a maneuver for later (J): you choose which as you draw it.',
      stack: { kind: 'add', line: n => `The Drill Sergeant’s Pace Stick x${n}: the first ${n} draw-back${n === 1 ? '' : 's'} by Steel in each fight.` },
      works: 'Soldiers fighting side by side.', against: 'A thin, spread line.',
      links: { with: ['p:grandarmy'], against: ['order_of_no_retreat'] } },
    nesting_instinct: { name: 'The Kennel’s Nesting Box', lore: 'A nesting box from the kennel yard, packed with shredded newspaper. Something was born in it, and then more.', icon: 'r_nesting_instinct', rarity: 'common', price: 55, flag: 'nestingInstinct', party: 'kennel',
      tags: ['swarm', 'tempo'], mods: { nestingInstinct: 1 },
      text: 'A dog that comes out from under a fallen dog keeps a tactical action for later (J), until your next turn ends.',
      stack: { kind: 'add', line: n => `The Kennel’s Nesting Box x${n}: ${n} tactical action${n === 1 ? '' : 's'} kept by each dog that comes out.` },
      works: 'Piles in the front line.', against: 'Dogs spread across the board.',
      links: { with: ['p:kennel', 'rat_kings_crown'], against: [] } },
    false_retreat: { name: 'The Flat-Noted Bugle', lore: 'A bugle with a dented bell. It sounds the retreat a little flat, so the regiment knows not to believe it.', icon: 'r_false_retreat', rarity: 'uncommon', price: 85, flag: 'falseRetreat', needs: 'withdraw',
      tags: ['tempo', 'probe'], mods: { falseRetreat: 1 },
      text: 'A piece of yours that draws back fights two ranks higher in its next attack, and keeps its Battle Rhythm. The first in each fight also keeps a tactical action for later (J); a tactical action made with it keeps no other.',
      stack: { kind: 'add', line: n => `The Flat-Noted Bugle x${n}: ${2 * n} ranks higher after a draw-back; the first ${n} in each fight keep a tactical action.` },
      works: 'Drawing back and coming again.', against: 'An army that never draws back.',
      links: { with: ['q:wary', 'cowards_medal'], against: ['order_of_no_retreat'] } },
    locksmiths_hand: { name: 'The Locksmith’s Hand', lore: 'A burglar’s hand in plaster, cast at the gaol. Every finger is a pick of a different length.', icon: 'r_locksmiths_hand', action: true, rarity: 'uncommon', price: 85, flag: 'locksmithsHand', needs: 'traps',
      tags: ['trap', 'tempo'], mods: { locksmithsHand: 1 },
      text: 'Each step a trap of yours takes on your turn gives a piece of yours a tactical action (never a step made under it). Each copy adds one.',
      stack: { kind: 'add', line: n => `The Locksmith’s Hand x${n}: each step a trap of yours takes on your turn gives ${n} tactical action${n === 1 ? '' : 's'}.` },
      works: 'Traps that step.', against: 'Traps that never move.',
      links: { with: ['poachers_glove', 'dead_mans_wire'], against: [] } },
    common_man: { name: 'The Unranked Ration Card', lore: 'A ration card stamped NO RANK. It fed more men than the officers’ mess ever did.', icon: 'r_common_man', action: true, rarity: 'uncommon', price: 85, flag: 'commonMan', needs: 'rank1',
      tags: ['swarm', 'tempo'], mods: { commonMan: 1 },
      text: 'As each fight starts, each rank 1 piece you field keeps a maneuver for later (J).',
      stack: { kind: 'add', line: n => `The Unranked Ration Card x${n}: ${n} kept maneuver${n === 1 ? '' : 's'} for each rank 1.` },
      works: 'Many rank 1 soldiers.', against: 'An army with no rank 1.',
      links: { with: ['childrens_crusade'], against: [] } },
    black_communion: { name: 'The Black Glass Chalice', lore: 'A chalice of black glass. Whatever is poured into it comes out thicker.', icon: 'r_black_communion', rarity: 'uncommon', price: 85, flag: 'blackCommunion', needs: 'rites',
      tags: ['tempo'], mods: { blackCommunion: 1 },
      text: 'Each rite you read in a fight keeps a maneuver or a Recon for later (J) for one of your mutated pieces. The first in each fight may keep a tactical action instead.',
      stack: { kind: 'add', line: n => `The Black Glass Chalice x${n}: the first ${n} rite${n === 1 ? '' : 's'} in each fight may keep a tactical action.` },
      works: 'Rites and mutated soldiers together.', against: 'An army with no mutation.',
      links: { with: [], against: [] } },
    gnawed_whistle: { name: 'The Gnawed Whistle', lore: 'A dog whistle with teeth marks along its length. It makes no sound a person can hear.', icon: 'r_gnawed_whistle', rarity: 'uncommon', price: 85, flag: 'gnawedWhistle', party: 'kennel',
      tags: ['swarm', 'flank'], mods: { gnawedWhistle: 1 },
      text: 'When a dog of yours destroys a horror on your turn, another dog within two squares of the kill keeps a maneuver for later (J, until your next turn ends). Each copy adds one.',
      stack: { kind: 'add', line: n => `The Gnawed Whistle x${n}: the first ${n} kill${n === 1 ? '' : 's'} each turn.` },
      works: 'Dogs hunting close together.', against: 'Dogs spread across the board.',
      links: { with: ['p:kennel'], against: [] } },
    funeral_procession: { name: 'The Mourning Band', lore: 'A mourning band of black crape, pinned to an armband that has been passed down the ranks.', icon: 'r_funeral_procession', action: true, rarity: 'uncommon', price: 85, flag: 'funeralProcession',
      tags: ['attrition', 'flank'], mods: { funeralProcession: 1 },
      text: 'When a piece of yours falls, a piece beside its square keeps a maneuver for later (J, until your next turn ends). Each copy adds one.',
      stack: { kind: 'add', line: n => `The Mourning Band x${n}: ${n} time${n === 1 ? '' : 's'} a round.` },
      works: 'Holding a line under attack.', against: 'Clean fights.',
      links: { with: ['last_man_standing'], against: [] } },
    other_voice: { name: 'The Night-Ward Speaking Tube', lore: 'A speaking tube from the asylum’s night ward. Sometimes it answers before you speak.', icon: 'r_other_voice', action: true, rarity: 'uncommon', price: 85, flag: 'otherVoice',
      tags: ['tempo'], mods: { otherVoice: 1 },
      text: 'Once in each fight (key M), pay 6 sanity: a piece of yours gets a tactical action. Before your turn’s first move it follows that move.',
      howto: 'The Night-Ward Speaking Tube: on your turn, press M and pay 6 sanity. A piece of yours gets a tactical action; used before your turn’s first move, it follows that move.',
      stack: { kind: 'add', line: n => `The Night-Ward Speaking Tube x${n}: ${n} time${n === 1 ? '' : 's'} in each fight, 6 sanity each.` },
      works: 'A full purse of sanity.', against: 'Running low on sanity.',
      links: { with: ['crown_of_delirium'], against: [] } },
    generals_last_order: { name: 'The General’s Sealed Envelope', lore: 'A sealed envelope, to be opened on the general’s death. The seal is broken; the page inside says only: Forward.', icon: 'r_generals_last_order', action: true, rarity: 'uncommon', price: 85, flag: 'generalsLastOrder', party: 'grandarmy',
      tags: ['elite', 'attrition'], mods: { generalsLastOrder: 1 },
      text: 'When your highest-ranked piece falls (no other of yours outranks it), every other piece keeps a maneuver for later (J) and fights two ranks higher in its next attack.',
      stack: { kind: 'add', line: n => `The General’s Sealed Envelope x${n}: the first ${n} highest-ranked piece${n === 1 ? '' : 's'} to fall in each fight.` },
      works: 'An officer leading from the front.', against: 'Officers kept safe at the back.',
      links: { with: ['p:grandarmy', 'last_man_standing'], against: [] } },
    surveyors_compass: { name: 'Surveyor’s Compass', lore: 'A brass compass whose needle points down. The navvies trust it more than any map.', icon: 'r_surveyors_compass', action: true, rarity: 'uncommon', price: 85, flag: 'surveyorsCompass', party: 'dig',
      tags: ['tempo', 'engineer'], mods: { surveyorsCompass: 1 },
      text: 'A piece coming out of a tunnel, a shaft or a burrow for the first time in each fight keeps a tactical action for later (J).',
      stack: { kind: 'add', line: n => `Surveyor’s Compass x${n}: ${n} kept tactical action${n === 1 ? '' : 's'}.` },
      works: 'Fighting from under the ground.', against: 'An army that keeps above it.',
      links: { with: ['p:dig'], against: [] } },
    living_perimeter: { name: 'The Watch’s Pole Lantern', lore: 'A watchman’s lantern on a pole, hung on a wire that hums when anything crosses it.', icon: 'r_living_perimeter', action: true, rarity: 'uncommon', price: 85, flag: 'livingPerimeter', party: 'watch', needs: 'wire',
      tags: ['trap', 'fort'], mods: { livingPerimeter: 1 },
      text: 'A horror the wire destroys gives each trap holding the stretch of wire that destroyed it a maneuver kept for later (J, until your next turn ends). Each copy adds one.',
      stack: { kind: 'add', line: n => `The Watch’s Pole Lantern x${n}: ${n} time${n === 1 ? '' : 's'} a round.` },
      works: 'A wire across the horrors’ path.', against: 'No wire laid.',
      links: { with: ['p:watch'], against: [] } },
    moving_fortress: { name: 'The Siege Wheel', lore: 'A siege engine’s wheel, iron-shod, the spokes carved with the names of towns it took.', icon: 'r_moving_fortress', action: true, rarity: 'uncommon', price: 85, flag: 'movingFortress', party: 'watch', needs: 'traps',
      tags: ['trap', 'fort'], mods: { movingFortress: 1 },
      text: 'When a piece of yours steps, a trap beside the square it left keeps a maneuver for later (J, until your next turn ends). Each copy adds one.',
      stack: { kind: 'add', line: n => `The Siege Wheel x${n}: a trap beside the square a piece of yours left keeps ${n} maneuver${n === 1 ? '' : 's'}.` },
      works: 'Traps kept beside your soldiers.', against: 'Traps left alone.',
      links: { with: ['p:watch'], against: [] } },
    great_locomotive: { name: 'The Locomotive Builder’s Plate', lore: 'A builder’s plate from an engine that was never finished. It is warm to the touch.', icon: 'r_great_locomotive', rarity: 'legendary', price: 190, flag: 'greatLocomotive', party: 'works',
      tags: ['tempo', 'engineer'], mods: { greatLocomotive: 1 },
      text: 'On your turn (key R), while a train is coupled, its lead engine may take three steam from the engines behind it (the last first) for another tactical action of its own, as often as the steam allows.',
      howto: 'The Locomotive Builder’s Plate: on your turn, while a train is coupled and the engines behind its lead hold three steam between them, press R. The lead engine gets another tactical action; used before your turn’s first move, it follows that move.',
      stack: { kind: 'add', line: n => `The Locomotive Builder’s Plate x${n}: three steam from the engines behind buys the lead engine a tactical action, as often as the steam allows.` },
      works: 'A long train with steam to spare.', against: 'Engines that run alone.',
      links: { with: ['p:works'], against: [] } },
    // Batch G: what a fight leaves the army (docs/RELIC_CATALOG.md). Read by the run as a won fight ends.
    nameless_dead: { name: 'The Mass Grave Register', lore: 'A mass grave’s register, every line a blank. Someone has started filling in what each of them knew.', icon: 'r_nameless_dead', rarity: 'common', price: 55, flag: 'namelessDead',
      tags: ['attrition'], run: { namelessDead: 1 },
      text: 'The first piece of yours down as a won fight ends, each floor, leaves one of its abilities as a free lesson after the reward: a piece that can learn it takes it. The fallen keeps its own.',
      stack: { kind: 'add', line: n => `The Mass Grave Register x${n}: ${n} lesson${n === 1 ? '' : 's'} a floor.` },
      works: 'Soldiers with abilities in the front line.', against: 'Fights won without a fall.',
      links: { with: [], against: [] } },
    last_testament: { name: 'The Will on the Casualty List', lore: 'A will written on the back of a casualty list, witnessed by two names already crossed through.', icon: 'r_last_testament', rarity: 'uncommon', price: 85, flag: 'lastTestament',
      tags: ['attrition'], run: { lastTestament: 1 },
      text: 'Win a fight in which two or more of your pieces fell (each counted once), and a piece standing at its end learns an ability.',
      stack: { kind: 'add', line: n => `The Will on the Casualty List x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a fight.` },
      works: 'Costly wins.', against: 'Clean fights.',
      links: { with: ['last_man_standing'], against: [] } },
    inheritance_tax: { name: 'The Probate Stamps', lore: 'A brass-bound tin of probate stamps. The duty is assessed on the dead, and paid by the living.', icon: 'r_inheritance_tax', rarity: 'uncommon', price: 85, flag: 'inheritanceTax',
      tags: ['attrition'], run: { inheritanceTax: 1 },
      text: 'Win, and the first piece of yours down as the fight ends pays 3 silver for each of its ranks and 2 for each ability it holds, at most 24.',
      stack: { kind: 'add', line: n => `The Probate Stamps x${n}: paid ${n} time${n === 1 ? '' : 's'}, at most ${24 * n}.` },
      works: 'High-ranked soldiers falling in won fights.', against: 'Clean fights.',
      links: { with: [], against: [] } },
    cracked_mirror: { name: 'The Cracked Mirror', lore: 'A shaving mirror, cracked across. The face in the lower half is not quite the face in the upper.', icon: 'r_cracked_mirror', rarity: 'uncommon', price: 85, flag: 'crackedMirror',
      tags: ['elite'], run: { crackedMirror: 1 },
      text: 'Win a fight with less than half your most sanity left, and a piece standing at its end may take a mutation, free, once a floor.',
      stack: { kind: 'add', line: n => `The Cracked Mirror x${n}: ${n} mutation${n === 1 ? '' : 's'} a floor.` },
      works: 'Running on little sanity.', against: 'A full purse of sanity.',
      links: { with: ['crown_of_delirium', 'shattered_self'], against: [] } },
    madmans_testament: { name: 'The Three-Hand Confession', lore: 'A confession in three hands, each steadier than the last. The last is in a hand nobody recognises.', icon: 'r_madmans_testament', rarity: 'uncommon', price: 85, flag: 'madmansTestament',
      tags: ['elite'], run: { madmansTestament: 1 },
      text: 'The first time in the descent your sanity falls under three quarters of its most, under a half and under a quarter, a piece of yours learns an ability each time.',
      stack: { kind: 'add', line: n => `The Three-Hand Confession x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} at each mark.` },
      works: 'Spending sanity freely.', against: 'A full purse of sanity.',
      links: { with: ['crown_of_delirium'], against: [] } },
    unfinished_prayer: { name: 'The Unfinished Breviary', lore: 'A breviary that stops mid-sentence on every page. The sentences finish themselves when read aloud.', icon: 'r_unfinished_prayer', rarity: 'uncommon', price: 85, flag: 'unfinishedPrayer', needs: 'rites',
      tags: ['tempo'], run: { unfinishedPrayer: 1 },
      text: 'The first mutation one of your pieces takes each floor keeps one more reading of a rite: a fight that holds it has one more reading, which leaves the rite in your book. Each reading costs its sanity.',
      stack: { kind: 'add', line: n => `The Unfinished Breviary x${n}: ${n} reading${n === 1 ? '' : 's'} kept.` },
      works: 'Rites and mutations together.', against: 'An army with no rite.',
      links: { with: ['black_communion', 'shattered_self'], against: [] } },
    unfinished_duel: { name: 'The Duelling Pistol Case', lore: 'A pair of duelling pistols in a case lined with red baize. One has been fired; the other never will be.', icon: 'r_unfinished_duel', rarity: 'rare', floorMin: 3, price: 120, flag: 'unfinishedDuel',
      tags: ['elite'], mods: { unfinishedDuel: 1 }, run: { unfinishedDuel: 1 },
      text: 'Win a fight with two ties or more in it (equal ranks, or a tie the Wrenhaven Spirit Level made), and a piece of yours that tied, if it stands at the end, learns two abilities.',
      stack: { kind: 'add', line: n => `The Duelling Pistol Case x${n}: ${2 * n} abilities a fight.` },
      works: 'Seeking equal ranks.', against: 'Fights decided by rank.',
      links: { with: ['great_leveller', 'stalemate_bell', 'pact_of_equals'], against: [] } },
    humble_standard: { name: 'The Flour-Sack Flag', lore: 'A regimental flag sewn from flour sacks. It has never been carried by anyone above a corporal.', icon: 'r_humble_standard', rarity: 'rare', floorMin: 3, price: 120, flag: 'humbleStandard',
      tags: ['swarm'], run: { humbleStandard: 1 },
      text: 'Win with no piece of yours above rank 3 in the fight (a reserve that came on counts), and a free lesson follows the reward.',
      stack: { kind: 'add', line: n => `The Flour-Sack Flag x${n}: ${n} lesson${n === 1 ? '' : 's'} a fight.` },
      works: 'An army of low ranks.', against: 'Officers in the field.',
      links: { with: ['inverted_crown', 'common_man'], against: [] } },
    last_communion: { name: 'The Silver Pyx', lore: 'A single wafer in a silver pyx, kept back for whoever is left.', icon: 'r_last_communion', rarity: 'rare', floorMin: 3, price: 120, flag: 'lastCommunion',
      tags: ['elite', 'attrition'], run: { lastCommunion: 1 },
      text: 'Win with one mover of yours left standing, and it learns two abilities.',
      stack: { kind: 'add', line: n => `The Silver Pyx x${n}: ${2 * n} abilities.` },
      works: 'Winning by a thread.', against: 'Clean fights.',
      links: { with: ['last_man_standing'], against: [] } },
    ledger_departed: { name: 'The Sexton’s Burial Book', lore: 'A parish burial book kept by a sexton who never slept. The columns run on past the last page.', icon: 'r_ledger_departed', rarity: 'rare', floorMin: 3, price: 120, flag: 'ledgerDeparted',
      tags: ['attrition'], run: { ledgerDeparted: 1 },
      text: 'Every five of your pieces that fall over the descent (each counted once in each fight) add a relic reward after a won fight, at most one a floor.',
      stack: { kind: 'add', line: n => `The Sexton’s Burial Book x${n}: at most ${n} a floor.` },
      works: 'Long, costly fights.', against: 'Clean fights.',
      links: { with: ['last_testament'], against: [] } },
    well_of_madness: { name: 'The Hathorne Hill Well', lore: 'A bucket and rope from the well of the asylum on Hathorne Hill. Whatever is drawn up tastes of iron and laughter.', icon: 'r_well_of_madness', rarity: 'rare', floorMin: 3, price: 120, flag: 'wellOfMadness',
      tags: ['elite'], run: { wellOfMadness: 1 }, stack: { kind: 'custom', flags: [], line: n => `The Hathorne Hill Well x${n}: sanity still comes back at half; up to ${n} mutation${n === 1 ? '' : 's'} a fight.` },
      text: 'Every sanity you recover comes back at half. Every 10 sanity you spend of your own will (Steel, rites, sightings you pay for, the Reading Room) offers a mutation to a standing piece after a won fight, one a fight.',
      works: 'Spending sanity freely.', against: 'Resting to recover.',
      links: { with: ['shattered_self', 'crown_of_delirium'], against: [] } },
    shattered_self: { name: 'The Spliced Portrait', lore: 'A photograph cut into strips and pasted back in the wrong order. Every strip still smiles.', icon: 'r_shattered_self', rarity: 'rare', floorMin: 3, price: 120, flag: 'shatteredSelf',
      tags: ['elite'], run: { shatteredSelf: 1 },
      text: 'Each mutation one of your pieces takes also teaches it an ability.',
      stack: { kind: 'add', line: n => `The Spliced Portrait x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a mutation.` },
      works: 'Mutations from the Reading Room.', against: 'An army that never mutates.',
      links: { with: ['cracked_mirror', 'well_of_madness'], against: [] } },
    feast_of_victory: { name: 'The Victory Banquet Menu', lore: 'A banquet menu, every course crossed out but the first. The first course is the guests.', icon: 'r_feast_of_victory', rarity: 'legendary', price: 190, flag: 'feastOfVictory',
      tags: ['elite'], run: { feastOfVictory: 1 },
      text: 'Every win teaches a piece standing at its end an ability. Resting at a rest site restores no sanity; nothing else changes.',
      stack: { kind: 'add', line: n => `The Victory Banquet Menu x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a win.` },
      works: 'Winning often.', against: 'Leaning on rest sites.',
      links: { with: [], against: [] } },
    black_testament: { name: 'The Oilcloth Will', lore: 'A will bound in black oilcloth. It names no heirs; it simply lists who is left.', icon: 'r_black_testament', rarity: 'legendary', price: 190, flag: 'blackTestament',
      tags: ['attrition'], run: { blackTestament: 1 },
      text: 'The first piece of yours down as a won fight ends, each floor, passes each of its abilities (once each) to a piece standing that can take it. The fallen keeps its own.',
      stack: { kind: 'add', line: n => `The Oilcloth Will x${n}: ${n} piece${n === 1 ? '' : 's'} a floor.` },
      works: 'Soldiers with many abilities in the front line.', against: 'Fights won without a fall.',
      links: { with: ['nameless_dead'], against: [] } },
    // Batch G2 (docs/RELIC_CATALOG.md): the run's economy and what comes into your hands. A relic "taken" is one you
    // chose or bought (a reward, the trader, a find, an event: js/run.js acquireRelic); a copy a relic makes is not.
    philosophers_error: { name: 'The Cracked Alembic', lore: 'A cracked alembic still warm from a transmutation that worked, once, by mistake.', icon: 'r_philosophers_error', rarity: 'uncommon', price: 85, flag: 'philosophersError',
      tags: ['elite'], run: { philosophersError: 1 },
      text: 'Each rare relic you take (a reward, the trader, a find or an event) brings a common relic with it, drawn at random. What it brings brings nothing more.',
      stack: { kind: 'add', line: n => `The Cracked Alembic x${n}: ${n} common relic${n === 1 ? '' : 's'} with each rare.` },
      works: 'Rare relics.', against: 'A descent of commons.',
      links: { with: [], against: [] } },
    unfinished_portrait: { name: 'The Sitter’s Sketch', lore: 'A sitter’s sketch, the face roughed in and abandoned. Whoever sits for it next is finished instead.', icon: 'r_unfinished_portrait', rarity: 'rare', floorMin: 3, price: 120, flag: 'unfinishedPortrait',
      tags: ['elite'], run: { unfinishedPortrait: 1 },
      text: 'Pass a recruitment (a screen that offers pieces) and a piece of yours may learn an ability one of the offered pieces holds, instead.',
      stack: { kind: 'add', line: n => `The Sitter’s Sketch x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a pass.` },
      works: 'Keeping a small army.', against: 'Taking every recruit.',
      links: { with: [], against: [] } },
    book_of_names: { name: 'The Twice-Written Muster Book', lore: 'A muster book whose every name is written twice, the second time in a hand that is not the first.', icon: 'r_book_of_names', rarity: 'rare', floorMin: 3, price: 120, flag: 'bookOfNames',
      tags: ['elite'], run: { bookOfNames: 1 },
      text: 'Each piece you recruit may inherit an ability a piece of yours already holds; the one who held it keeps it.',
      stack: { kind: 'add', line: n => `The Twice-Written Muster Book x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a recruit.` },
      works: 'Recruiting often.', against: 'An army that takes no one new.',
      links: { with: [], against: ['last_page'] } },
    school_unpromoted: { name: 'The Schoolroom Slate', lore: 'A schoolroom slate with every pupil’s name and no grades. The lessons go on regardless.', icon: 'r_school_unpromoted', rarity: 'rare', floorMin: 3, price: 120, flag: 'schoolUnpromoted',
      tags: ['elite'], run: { schoolUnpromoted: 1 },
      text: 'A promotion a card offers (a reward or a veteran’s choice) may be taken as two abilities for that piece, at its own rank, instead.',
      stack: { kind: 'add', line: n => `The Schoolroom Slate x${n}: ${2 * n} abilities instead.` },
      works: 'Low ranks you want to keep.', against: 'Climbing the line of rank.',
      links: { with: [], against: [] } },
    unwritten_commission: { name: 'The Blank Commission', lore: 'A commission sealed and signed, the rank left blank. The quartermaster fills it in with whatever is to hand.', icon: 'r_unwritten_commission', rarity: 'rare', floorMin: 3, price: 120, flag: 'unwrittenCommission',
      tags: ['elite'], run: { unwrittenCommission: 1 },
      text: 'Each piece you recruit of rank 3 or higher joins one rank lower on the line of rank (a 3 joins as a seer) and learns a rare ability it can hold.',
      stack: { kind: 'custom', flags: [], line: n => `The Blank Commission x${n}: still one rank lower; ${n} rare abilit${n === 1 ? 'y' : 'ies'} a recruit.` },
      works: 'Recruiting high ranks.', against: 'Needing rank above all.',
      links: { with: [], against: [] } },
    obsessive_collector: { name: 'The Beetle Drawer', lore: 'A specimen drawer of beetles, all of one kind, pinned in rows. One pin is empty and labelled.', icon: 'r_obsessive_collector', rarity: 'rare', floorMin: 3, price: 120, flag: 'obsessiveCollector',
      tags: ['elite'], run: { obsessiveCollector: 1 },
      text: 'A relic reward may be taken as one more copy of a relic you hold of the same rarity instead.',
      stack: { kind: 'custom', max: 1, flags: [], line: n => `The Beetle Drawer x${n}: a second copy changes nothing.` },
      works: 'A relic you want many of.', against: 'Variety.',
      links: { with: ['broken_press', 'museum_one_object'], against: [] } },
    broken_press: { name: 'The Broken Press', lore: 'A letterpress whose platen cracked on the second impression. Every copy it printed after was different.', icon: 'r_broken_press', rarity: 'rare', floorMin: 3, price: 120, flag: 'brokenPress',
      tags: ['elite'], run: { brokenPress: 1 },
      text: 'Each relic you take that you already hold (a reward, the trader, a find or an event) teaches a piece of yours an ability.',
      stack: { kind: 'add', line: n => `The Broken Press x${n}: ${n} abilit${n === 1 ? 'y' : 'ies'} a copy.` },
      works: 'Stacking copies.', against: 'One of everything.',
      links: { with: ['obsessive_collector'], against: [] } },
    relic_eater: { name: 'The Tooth-Lidded Box', lore: 'A box with a hinged lid of human teeth. It is never full.', icon: 'r_relic_eater', rarity: 'rare', floorMin: 3, price: 120, flag: 'relicEater',
      tags: ['elite'], run: { relicEater: 1 },
      text: 'At a rest site, feed it a relic you hold (not the one you began with, nor a curse): the relic is gone, and a piece you choose learns three abilities. Once a night; the night stays yours.',
      stack: { kind: 'add', line: n => `The Tooth-Lidded Box x${n}: ${n} relic${n === 1 ? '' : 's'} a night.` },
      works: 'Relics you have outgrown.', against: 'Keeping everything.',
      links: { with: [], against: [] } },
    devils_commission: { name: 'The Recruiting Sergeant’s Handbill', lore: 'A recruiting sergeant’s handbill, signed in a thumbprint. The ink has not dried in a hundred years.', icon: 'r_devils_commission', rarity: 'rare', floorMin: 3, price: 120, flag: 'devilsCommission',
      tags: ['swarm'], run: { devilsCommission: 1 },
      text: 'After every won fight, one more recruitment follows the reward. Every piece you recruit costs 3 sanity; passing costs nothing.',
      stack: { kind: 'custom', flags: [], line: n => `The Recruiting Sergeant’s Handbill x${n}: ${n} more recruitment${n === 1 ? '' : 's'} a win; still 3 sanity a piece.` },
      works: 'A large army.', against: 'Little sanity to spare.',
      links: { with: ['book_of_names'], against: ['last_page'] } },
    monstrous_patron: { name: 'The Patron’s Engraved Card', lore: 'A calling card held out by something with too many joints. It is engraved with your name.', icon: 'r_monstrous_patron', rarity: 'rare', floorMin: 3, price: 120, flag: 'monstrousPatron',
      tags: ['elite'], run: { monstrousPatron: 1 },
      text: 'From Floor III, a won fight’s reward offers one more card: a rare relic. Each rare relic you take lowers your most sanity by 3 (never under 12).',
      stack: { kind: 'custom', flags: [], line: n => `The Patron’s Engraved Card x${n}: ${n} more rare card${n === 1 ? '' : 's'} a reward; still 3 a rare.` },
      works: 'Rare relics.', against: 'A thin purse of sanity.',
      links: { with: ['philosophers_error'], against: [] } },
    kings_ransom: { name: 'The Paper-Crowned Strongbox', lore: 'A strongbox of double eagles with a paper crown on the lid. The receipt is made out to a king nobody has heard of.', icon: 'r_kings_ransom', rarity: 'rare', floorMin: 3, price: 120, flag: 'kingsRansom',
      tags: ['elite'], run: { kingsRansom: 1 },
      text: 'Take 300 silver now. A won fight no longer pays its own silver; what relics, deeds and your expedition pay still comes. It cannot be sold.',
      stack: { kind: 'custom', flags: [], line: n => `The Paper-Crowned Strongbox x${n}: 300 silver for each copy as it comes; a won fight still pays none of its own.` },
      works: 'Buying early.', against: 'A long descent.',
      links: { with: [], against: [] } },
    unholy_treasury: { name: 'The Treasurer’s Scales', lore: 'A pair of scales with a coin in one pan and nothing visible in the other. They balance.', icon: 'r_unholy_treasury', rarity: 'legendary', price: 190, flag: 'unholyTreasury',
      tags: ['elite'], run: { unholyTreasury: 1 },
      text: 'At the trader, pay for a recruit, a relic or a provision with sanity, 1 for every 5 silver of its price. Not a provision that saves or gives back sanity; what you pay for in sanity cannot be sold.',
      stack: { kind: 'add', line: n => `The Treasurer’s Scales x${n}: 1 sanity for every ${5 * n} silver.` },
      works: 'Plenty of sanity.', against: 'Spending sanity in battle.',
      links: { with: [], against: [] } },
    unfinished_machine: { name: 'The Half-Drawn Mechanism', lore: 'Three gears of a mechanism no one has finished drawing. Turn one, and something somewhere is copied.', icon: 'r_unfinished_machine', rarity: 'legendary', price: 190, flag: 'unfinishedMachine',
      tags: ['engineer'], run: { unfinishedMachine: 1 },
      text: 'Every third different relic you take (a reward, the trader, a find or an event) makes another copy of a relic you hold, drawn at random; the copies it makes count for nothing.',
      stack: { kind: 'add', line: n => `The Half-Drawn Mechanism x${n}: ${n} cop${n === 1 ? 'y' : 'ies'} every third relic.` },
      works: 'Taking many different relics.', against: 'Few relics.',
      links: { with: [], against: [] } },
    museum_one_object: { name: 'The Museum’s Bell Jar', lore: 'A bell jar on a velvet plinth, labelled in copperplate. Every visitor sees a different exhibit inside.', icon: 'r_museum_one_object', rarity: 'legendary', price: 190, flag: 'museumOneObject',
      tags: ['elite'],
      text: 'Every three copies you hold of a relic count as four. Not the Twin Glass, the Copying Press, the Regimental History’s Last Page or itself.',
      stack: { kind: 'add', line: n => `The Museum’s Bell Jar x${n}: every three copies count as ${3 + n}.` },
      works: 'Many copies of one relic.', against: 'One of everything.',
      links: { with: ['obsessive_collector'], against: [] } },
    last_page: { name: 'The Regimental History’s Last Page', lore: 'A single leaf torn from the end of a regimental history. It ends mid-sentence, with a full stop.', icon: 'r_last_page', rarity: 'legendary', price: 190, flag: 'lastPage',
      tags: ['elite'],
      text: 'Every other relic you hold counts twice (not the Twin Glass, the Copying Press or the Museum’s Bell Jar). No piece joins you again, even once the page is gone.',
      stack: { kind: 'mult', line: n => `The Regimental History’s Last Page x${n}: every other relic counts ${2 ** Math.min(n, 20)} times.` },
      works: 'An army you are content with.', against: 'Recruiting.',
      links: { with: [], against: ['book_of_names', 'devils_commission'] } },
    // Batch H (docs/RELIC_CATALOG.md): the expedition's charges, temporary abilities, the closed door and the silence.
    blood_tithe: { name: 'The Garrison Collection Plate', lore: 'A collection plate from a garrison chapel, its felt stiff and dark. The regiment always paid.', icon: 'r_blood_tithe', rarity: 'uncommon', price: 85, flag: 'bloodTithe',
      tags: ['attrition'], mods: { bloodTithe: 1 },
      text: 'Every third piece of yours to fall in a fight gives back one spent use of an expedition action (your signature, Raise, Pick and shovel, Steel). With none spent, it waits for the next one spent.',
      stack: { kind: 'add', line: n => `The Garrison Collection Plate x${n}: ${n} spent use${n === 1 ? '' : 's'} back for every third to fall.` },
      works: 'Fights of attrition.', against: 'Fights without losses.',
      links: { with: [], against: [] } },
    lantern_inquiry: { name: 'The Coroner’s Lantern', lore: 'A bullseye lantern from the coroner’s office. Its shutter opens only for the guilty.', icon: 'r_lantern_inquiry', rarity: 'uncommon', price: 85, flag: 'lanternInquiry',
      tags: ['intel'], mods: { lanternInquiry: 1 },
      text: 'The first rank 7 horror you identify in each fight gives back one spent use of an expedition action (your signature, Raise, Pick and shovel, Steel). With none spent, it waits for the next one spent.',
      stack: { kind: 'add', line: n => `The Coroner’s Lantern x${n}: the first ${n} rank 7 horror${n === 1 ? '' : 's'} identified in each fight.` },
      works: 'Finding the horrors’ 7.', against: 'Hosts without a 7.',
      links: { with: [], against: [] } },
    gibbering_idol: { name: 'The Gibbering Idol', lore: 'A soapstone figure with too many mouths. It only speaks when no one else in the room is sane.', icon: 'r_gibbering_idol', rarity: 'uncommon', price: 85, flag: 'gibberingIdol', needs: 'rites',
      tags: ['tempo'], run: { gibberingIdol: 1 },
      text: 'The first rite you read in each fight while under a quarter of your sanity is paid back in full.',
      stack: { kind: 'add', line: n => `The Gibbering Idol x${n}: the first ${n} rite${n === 1 ? '' : 's'} in each fight.`, flags: [] },
      works: 'Rites read on little sanity.', against: 'A full purse.',
      links: { with: [], against: [] } },
    forbidden_muster: { name: 'The Two Extra Mess Tins', lore: 'Two mess tins too many, set at the end of the table and scratched with names nobody recognises. Both are emptied every night.', icon: 'r_forbidden_muster', rarity: 'rare', floorMin: 3, price: 120, flag: 'forbiddenMuster',
      tags: ['swarm'], run: { forbiddenMuster: 1 },
      text: 'Your expedition fields two more pieces. Each piece fielded past your usual line costs 4 sanity as the fight starts.',
      stack: { kind: 'add', line: n => `The Two Extra Mess Tins x${n}: ${2 * n} more places, 4 sanity each.`, flags: [] },
      works: 'A large roster.', against: 'A small army.',
      links: { with: [], against: ['empty_barracks'] } },
    assembly_misfits: { name: 'The Misfits’ Tintype', lore: 'A tintype in which no two men wear the same uniform, or stand at the same height.', icon: 'r_assembly_misfits', rarity: 'rare', floorMin: 3, price: 120, flag: 'assemblyMisfits',
      tags: ['elite'], run: { assemblyMisfits: 1 },
      text: 'If no two movers you field share a rank, each starts the fight with one more ability, for that fight only.',
      stack: { kind: 'add', line: n => `The Misfits’ Tintype x${n}: ${n} more abilit${n === 1 ? 'y' : 'ies'} each.`, flags: [] },
      works: 'One soldier of each rank.', against: 'A swarm.',
      links: { with: [], against: [] } },
    parliament_fools: { name: 'The Speaker’s Gavel', lore: 'A speaker’s gavel worn to a stub. Every motion carried; nobody remembers voting.', icon: 'r_parliament_fools', rarity: 'rare', floorMin: 3, price: 120, flag: 'parliamentFools', needs: 'low',
      tags: ['swarm'], mods: { parliamentFools: 1 },
      text: 'As you arrange, choose one of three common abilities (key L). For every three rank 1 and 2 movers you field, each of them it fits takes it, for that fight only.',
      howto: 'The Speaker’s Gavel: as you arrange, press L to change the motion. Every three rank 1 and 2 movers you field give each of them it fits one copy, for the fight.',
      stack: { kind: 'add', line: n => `The Speaker’s Gavel x${n}: ${n} cop${n === 1 ? 'y' : 'ies'} of the motion for every three.` },
      works: 'Many 1s and 2s.', against: 'An army of officers.',
      links: { with: [], against: [] } },
    door_closes: { name: 'The Barracks Door', lore: 'A barracks door with its handle on the outside only. It has been shut from the other side.', icon: 'r_door_closes', rarity: 'rare', floorMin: 3, price: 120, flag: 'doorThatCloses',
      tags: ['elite'], mods: { doorThatCloses: 1 },
      text: 'Every mover you field starts the fight with one more ability, for that fight only. No reserve or reinforcement enters while the fight lasts; the fallen may still rise.',
      stack: { kind: 'add', line: n => `The Barracks Door x${n}: ${n} more abilit${n === 1 ? 'y' : 'ies'} each.` },
      works: 'Everything fielded at once.', against: 'Reserves and reinforcements.',
      links: { with: [], against: [] } },
    contract_silence: { name: 'The Inkless Contract', lore: 'A contract signed in a hand that leaves no ink. Both parties agreed to say nothing.', icon: 'r_contract_silence', rarity: 'rare', floorMin: 3, price: 120, flag: 'contractOfSilence', needs: 'readable',
      tags: ['deceive'], mods: { contractOfSilence: 1, unreadable: 1 },
      text: 'The horrors learn nothing from your pieces’ movement. You take no look of your own: no Prodding Rod, survey, the Runner’s Field Notes, the Missing Courier’s Dispatch, Jemmy, the Many-Pupilled Glass Eye, Eyes on the horrors or kept look.',
      stack: { kind: 'custom', max: 1, line: n => `The Inkless Contract x${n}: one contract binds as much as ${n}.`, flags: ['unreadable'] },
      works: 'Hiding what you field.', against: 'Looking before you attack.',
      links: { with: [], against: [] } },
    // Batch H2: the fallen that rise, the reserve given up, the copy, the champion and the relic in the flesh.
    empty_uniform: { name: 'The Empty Uniform', lore: 'A greatcoat that stands up by itself in the barracks at night, buttoned to the throat.', icon: 'r_empty_uniform', rarity: 'rare', floorMin: 3, price: 120, flag: 'emptyUniform',
      tags: ['attrition'], mods: { emptyUniform: 1 },
      text: 'The first piece of yours beaten by exactly one rank in each fight comes back, revealed and with its abilities, on an empty square of your back row. With none empty, it comes back when one is, until your next turn ends.',
      stack: { kind: 'add', line: n => `The Empty Uniform x${n}: the first ${n} beaten by one rank in each fight.` },
      works: 'Close fights.', against: 'Fights lost by far.',
      links: { with: [], against: [] } },
    cursed_exchange: { name: 'The Pawnbroker’s Ticket', lore: 'A pawnbroker’s ticket for a soul, redeemable once. The broker keeps the other half.', icon: 'r_cursed_exchange', rarity: 'rare', floorMin: 3, price: 120, flag: 'cursedExchange',
      tags: ['attrition'], mods: { cursedExchange: 1 },
      text: 'Once in each fight (key F), give up a piece of your reserve of equal or higher rank, for good, and a fallen piece of yours rises, revealed, on your rows. You confirm before it is done.',
      howto: 'The Pawnbroker’s Ticket: on your turn, press F to choose the fallen soldier and the reserve soldier it costs; press it again to confirm. The reserve soldier leaves your roster for good.',
      stack: { kind: 'add', line: n => `The Pawnbroker’s Ticket x${n}: ${n} exchange${n === 1 ? '' : 's'} in each fight.` },
      works: 'A deep roster.', against: 'A small army.',
      links: { with: [], against: [] } },
    laughing_saint: { name: 'The Laughing Saint', lore: 'A plaster saint whose painted smile has widened over the years. It accepts offerings.', icon: 'r_laughing_saint', rarity: 'rare', floorMin: 3, price: 120, flag: 'laughingSaint',
      tags: ['attrition'], run: { laughingSaint: 1 },
      text: 'At a rest site, offer it a piece. Once in the descent, a loss that would leave you no sanity takes that piece instead, for good, and leaves you 5 sanity. Never a piece fighting, never your last.',
      stack: { kind: 'add', line: n => `The Laughing Saint x${n}: ${n} time${n === 1 ? '' : 's'} in the descent.`, flags: [] },
      works: 'Living on little sanity.', against: 'A full purse.',
      links: { with: [], against: [] } },
    mirror_battalion: { name: 'The Officers’ Pier Glass', lore: 'A tall pier glass from the officers’ mess. The regiment in it is always one man larger.', icon: 'r_mirror_battalion', rarity: 'legendary', price: 190, flag: 'mirrorBattalion',
      tags: ['elite'], mods: { mirrorBattalion: 1 },
      text: 'As you arrange, choose a piece (key Y). A copy of it, its rank and abilities, joins the fight on an empty square of your rows, if there is one. The copy learns nothing and is gone after the fight.',
      howto: 'The Officers’ Pier Glass: as you arrange, select a soldier and press Y. Its copy stands up as the fight starts.',
      stack: { kind: 'add', line: n => `The Officers’ Pier Glass x${n}: ${n} piece${n === 1 ? '' : 's'} copied.` },
      works: 'One soldier worth two.', against: 'A full board.',
      links: { with: [], against: [] } },
    company_of_one: { name: 'The Struck-Through Roll', lore: 'A regimental roll with every name struck through but one, and that one written over and over.', icon: 'r_company_of_one', rarity: 'legendary', price: 190, flag: 'companyOfOne',
      tags: ['elite'], mods: { companyOfOne: 1 },
      text: 'As you arrange, choose a champion (key I). For the fight it holds one ability it can hold from every piece that moves left in your reserve.',
      howto: 'The Struck-Through Roll: as you arrange, select a soldier and press I. As the fight starts it takes an ability from each mover you left behind.',
      stack: { kind: 'add', line: n => `The Struck-Through Roll x${n}: ${n} champion${n === 1 ? '' : 's'}.` },
      works: 'A deep reserve, a small field.', against: 'Fielding everyone.',
      links: { with: [], against: [] } },
    two_deaths: { name: 'The Twice-Signed Certificate', lore: 'A death certificate made out twice for the same man, both signed, a week apart.', icon: 'r_two_deaths', rarity: 'legendary', price: 190, flag: 'twoDeaths',
      tags: ['attrition'], mods: { twoDeaths: 1 },
      text: 'Each piece of yours comes back, revealed, on your rows after its first death in each fight, if there is an empty square. Its second death is a death.',
      stack: { kind: 'add', line: n => `The Twice-Signed Certificate x${n}: each piece comes back after its first ${n} deaths.` },
      works: 'Fights of attrition.', against: 'A full board.',
      links: { with: [], against: [] } },
    reliquary_flesh: { name: 'The Reliquary of Flesh', lore: 'A silver reliquary with a window onto something that is still warm.', icon: 'r_reliquary_flesh', rarity: 'legendary', price: 190, flag: 'reliquaryFlesh', needs: 'rankRelic',
      tags: ['elite'], mods: { reliquaryFlesh: 1 },
      text: 'As you arrange, lay a rank relic you hold on a piece (key Z). For the fight it counts twice for that piece, and not at all for the rest.',
      howto: 'The Reliquary of Flesh: as you arrange, select a soldier and press Z to lay one of your rank relics on it; press again for the next, or to take it off.',
      stack: { kind: 'add', line: n => `The Reliquary of Flesh x${n}: ${n} relic${n === 1 ? '' : 's'}, each on its own piece.` },
      works: 'One soldier to carry the army.', against: 'An army of equals.',
      links: { with: ['bloodied_crown', 'inverted_crown'], against: [] } },
    // Batch I1 (docs/RELIC_CATALOG.md): the Grand Army's veterans and the Kennel's pack. A "veteran" is a soldier of five
    // kills or more (as Colours of the Old Regiment prints it; Run.VETERAN_MARK); a "dog" is one of the pack (C.STARTS.kennel.animals).
    colonels_epaulettes: { name: 'The Colonel’s Epaulettes', lore: 'Gold bullion fringe, tarnished green at the knots. The colonel who wore them was never seen to sit down.', icon: 'r_colonels_epaulettes', rarity: 'uncommon', price: 85, flag: 'colonelsEpaulettes', party: 'grandarmy',
      tags: ['elite'], run: { colonelsEpaulettes: 1 },
      text: 'Each ability a veteran learns by its kills comes two kills earlier: at the 3rd, 13th and 23rd kill, not the 5th, 15th and 25th. None comes twice.',
      stack: { kind: 'add', line: n => `The Colonel’s Epaulettes x${n}: each ability ${2 * n} kills earlier, never before the 1st.` },
      works: 'Soldiers that kill early.', against: 'An army that never fights.',
      links: { with: ['p:grandarmy', 'colours_old_regiment'], against: [] } },
    broken_standard: { name: 'The Broken Colour-Staff', lore: 'Half a colour-staff, the finial still bright. The other half was left in a cellar with the man who carried it.', icon: 'r_broken_standard', rarity: 'rare', floorMin: 3, price: 120, flag: 'brokenStandard', party: 'grandarmy',
      tags: ['elite', 'attrition'], run: { brokenStandard: 1 },
      text: 'The first veteran of yours (five kills or more) down as a won fight ends, each floor, leaves two of its abilities: for each, you choose a piece that fought and stands to learn it. The veteran keeps its own.',
      stack: { kind: 'add', line: n => `The Broken Colour-Staff x${n}: the first ${n} veterans down each floor.` },
      works: 'Veterans in the front line.', against: 'Fights won without a fall.',
      links: { with: ['p:grandarmy', 'black_testament'], against: [] } },
    colonels_will: { name: 'The Colonel’s Will', lore: 'A will leaving everything to the regiment, witnessed by men who died before the ink did.', icon: 'r_colonels_will', rarity: 'legendary', price: 190, flag: 'colonelsWill', party: 'grandarmy',
      tags: ['elite'], run: { colonelsWill: 1 },
      text: 'Each ability a veteran learns by its kills is learned too by another piece of yours that can take it (the one holding fewest abilities). What it learns this way teaches no one else.',
      stack: { kind: 'add', line: n => `The Colonel’s Will x${n}: ${n} other pieces learn each ability.` },
      works: 'Veterans that keep killing.', against: 'An army with no veterans.',
      links: { with: ['p:grandarmy', 'colonels_epaulettes'], against: [] } },
    breeding_cage: { name: 'The Breeding Cage', lore: 'An iron cage under the ratcatcher’s cart. It is never opened, and it is never empty.', icon: 'r_breeding_cage', rarity: 'uncommon', price: 85, flag: 'breedingCage', party: 'kennel',
      tags: ['swarm', 'attrition'], mods: { breedingCage: 1 },
      text: 'Every third dog of yours to fall in a fight brings a Terrier onto your rows, revealed, for that fight only: the first in each fight. A dog counts once; a Terrier it brought never counts.',
      stack: { kind: 'add', line: n => `The Breeding Cage x${n}: the first ${n} Terriers in each fight.` },
      works: 'Dogs that trade themselves.', against: 'Fights in which few dogs fall.',
      links: { with: ['p:kennel'], against: [] } },
    endless_litter: { name: 'The Whelping Basket', lore: 'A whelping basket lined with old regimental blankets. The straw is always warm.', icon: 'r_endless_litter', rarity: 'rare', floorMin: 3, price: 120, flag: 'endlessLitter', party: 'kennel',
      tags: ['swarm'], run: { endlessLitter: 1 },
      text: 'Win a fight with three or more of your dogs standing, and a Terrier joins the pack for good.',
      stack: { kind: 'add', line: n => `The Whelping Basket x${n}: ${n} Terriers a win.` },
      works: 'A pack kept alive.', against: 'Dogs spent freely.',
      links: { with: ['p:kennel', 'old_collar'], against: [] } },
    alphas_death: { name: 'The Alpha’s Studded Collar', lore: 'A studded collar, cut through. The pack would not let anyone take it off him.', icon: 'r_alphas_death', rarity: 'rare', floorMin: 3, price: 120, flag: 'alphasDeath', party: 'kennel',
      tags: ['swarm', 'attrition'], run: { alphasDeath: 1 },
      text: 'The first time each floor that your highest-ranked dog in a fight is down as you win it, each other dog of yours that fought and stands learns one of its abilities. The fallen dog keeps its own.',
      stack: { kind: 'add', line: n => `The Alpha’s Studded Collar x${n}: the first ${n} times each floor.` },
      works: 'A Mastiff with abilities, leading the pack.', against: 'Fights won without a fall.',
      links: { with: ['p:kennel', 'old_collar'], against: [] } },
    // Batch I2 (docs/RELIC_CATALOG.md): the Dig's finds, its digging and its burrows. A square "dug out" is one Pick and
    // shovel knocks down; a "find" is one of the Dig's buried finds, hidden in the shelving as each fight begins.
    surveyors_journal: { name: 'The Surveyor’s Journal', lore: 'A field book swollen with damp, every page a section drawing of a wall that was not there the day before.', icon: 'r_surveyors_journal', rarity: 'common', price: 55, flag: 'surveyorsJournal', party: 'dig',
      tags: ['engineer', 'attrition'], run: { surveyorsJournal: 1 },
      text: 'Each buried find you uncover restores 3 sanity at once, whether or not the fight is won.',
      stack: { kind: 'add', line: n => `The Surveyor’s Journal x${n}: ${3 * n} sanity a find.` },
      works: 'Digging where the finds lie.', against: 'Fights with no finds dug.',
      links: { with: ['p:dig', 'q:excavator'], against: [] } },
    buried_hoard: { name: 'The Bricked-Up Tin Trunk', lore: 'A tin trunk of gold eagles bricked into a shelf of sermons. Whoever hid it meant to come back.', icon: 'r_buried_hoard', rarity: 'common', price: 55, flag: 'buriedHoard', party: 'dig',
      tags: ['engineer'], mods: { buriedHoard: 1 },
      text: 'The first three different squares you dig out in each fight pay 8 silver each. A square raised again and dug out again pays nothing more.',
      stack: { kind: 'add', line: n => `The Bricked-Up Tin Trunk x${n}: the first ${3 * n} squares in each fight.` },
      works: 'Pick and shovel used early.', against: 'Fights won without digging.',
      links: { with: ['p:dig', 'endless_pick'], against: [] } },
    endless_pick: { name: 'The Navvy’s Pick', lore: 'A navvy’s pick, its haft worn to the shape of a hand. The head never needs sharpening.', icon: 'r_endless_pick', rarity: 'uncommon', price: 85, flag: 'endlessPick', party: 'dig',
      tags: ['engineer', 'tempo'], mods: { endlessPick: 1 },
      text: 'Every second different square you dig out in a fight gives back a use of Pick and shovel. A square raised again and dug out again counts once.',
      stack: { kind: 'add', line: n => `The Navvy’s Pick x${n}: ${n} use${n === 1 ? '' : 's'} back, never more than you spent.` },
      works: 'A Dig that digs.', against: 'A fight with one square worth digging.',
      links: { with: ['p:dig', 'buried_hoard', 'moving_earth'], against: [] } },
    moving_earth: { name: 'The Pencilled Plan', lore: 'A surveyor’s plan of the stacks, the shelves drawn in pencil and rubbed out, again and again, in different places.', icon: 'r_moving_earth', rarity: 'uncommon', price: 85, flag: 'movingEarth', party: 'dig',
      tags: ['engineer', 'fort'], mods: { movingEarth: 1 },
      text: 'Each of the first two squares you dig out in each fight keeps a move of the earth: on a later turn, for no move or action, move a shelf of the middle rows to an empty square there. The board is never cut in two.',
      stack: { kind: 'add', line: n => `The Pencilled Plan x${n}: the first ${2 * n} squares in each fight.` },
      works: 'Walling a lane after opening another.', against: 'A board with no shelf left in the middle.',
      links: { with: ['p:dig', 'endless_pick', 'engineers_kit'], against: [] } },
    library_beneath: { name: 'The Undercroft Catalogue', lore: 'A second catalogue, older than the first, listing rooms the architects never drew.', icon: 'r_library_beneath', rarity: 'rare', floorMin: 3, price: 120, flag: 'libraryBeneath', party: 'dig',
      tags: ['engineer', 'tempo', 'flank'], mods: { libraryBeneath: 1 },
      text: 'Your burrow may be cut twice more in each fight: once the first two mouths are joined, two more make a second burrow of their own. A mouth leads only to the other mouth of its own burrow. Either side may step through.',
      stack: { kind: 'add', line: n => `The Undercroft Catalogue x${n}: ${n} more burrow${n === 1 ? '' : 's'}.` },
      works: 'Striking from two places under the floor.', against: 'A board too open to need a way round.',
      links: { with: ['p:dig', 'surveyors_compass'], against: [] } },
    archaeologists_folly: { name: 'The Archaeologist’s Monograph', lore: 'A monograph proving the library stands on an older one. Its author went down to check.', icon: 'r_archaeologists_folly', rarity: 'legendary', price: 190, flag: 'archaeologistsFolly', party: 'dig',
      tags: ['engineer', 'attrition'], run: { archaeologistsFolly: 1 },
      text: 'Twice as many finds are buried in each fight. Each find you keep as you win costs 3 sanity; one that would leave you none is left in the spoil.',
      stack: { kind: 'add', line: n => `The Archaeologist’s Monograph x${n}: ${n + 1} times the finds, 3 sanity each kept.` },
      works: 'A Dig that digs for relics.', against: 'A purse of sanity running low.',
      links: { with: ['p:dig', 'surveyors_journal'], against: [] } },
    // The Dig's artefacts (docs/EXPEDITION_AUDIT.md; js/fieldwork.js): old, odd rules, each with a price, drawn only from
    // its buried finds (js/run.js artefactFor), never offered on a reward screen, a trader's shelf or an event.
    smoked_mirror: { name: 'The Smoked Mirror', lore: 'A disc of polished black stone in a leather case. What it shows is darker than the room.', icon: 'r_smoked_mirror', rarity: 'uncommon', price: 85, party: 'dig', artefact: true,
      tags: ['intel'], mods: { smokedMirror: 1 },
      text: 'An artefact. For 6 sanity and no move or action: learn which row their book stands on.',
      stack: { kind: 'custom', max: 1, line: n => `The Smoked Mirror x${n}: their book’s row, for 6 sanity. Further copies add nothing.` },
      works: 'A purse of sanity to spend on the Volume.', against: 'A thin purse of sanity.',
      links: { with: ['p:dig'], against: [] } },
    miners_lamp: { name: 'The Miner’s Lamp', lore: 'A brass safety lamp, its gauze black with soot. The flame leans toward whatever is hiding.', icon: 'r_miners_lamp', rarity: 'uncommon', price: 85, party: 'dig', artefact: true,
      tags: ['intel'], mods: { minersLamp: 1 },
      text: 'An artefact. For no move or action, a piece of yours lifts a lamp and is revealed. Any piece, yours or a horror, that ends a move within two steps of a lamp is revealed. A lamp goes out if its bearer falls.',
      stack: { kind: 'add', line: n => `The Miner’s Lamp x${n}: a lamp lights ${n + 1} steps around it.` },
      works: 'A soldier holding a lane the horrors must cross.', against: 'An army that must stay hidden to win.',
      links: { with: ['p:dig'], against: [] } },
    curse_tablet: { name: 'The Lead Curse Tablet', lore: 'A sheet of lead, folded and nailed. The name scratched inside has been worn away by the hands that read it.', icon: 'r_curse_tablet', rarity: 'uncommon', price: 85, party: 'dig', artefact: true,
      tags: ['elite'], mods: { curseTablet: 1 },
      text: 'An artefact. For 3 sanity and no move or action: curse a horror. It fights one rank lower for the rest of the fight.',
      stack: { kind: 'add', line: n => `The Lead Curse Tablet x${n}: a cursed horror fights ${n} rank${n === 1 ? '' : 's'} lower.` },
      works: 'Cursing the horror your attack must beat.', against: 'A curse laid on a trap or the Volume.',
      links: { with: ['p:dig'], against: [] } },
    // Batch I4 (docs/RELIC_CATALOG.md): the Order of the Quiet Tide's sacrifices, floods and risings. A soldier "given up"
    // is one the Hymn sings away or a Martyr of yours fallen in its own attack; a horror "drowned" stepped onto your flood.
    salt_altar: { name: 'The Salt-Stained Altar', lore: 'A slab of chapel stone gone white with salt. Whatever was laid on it left the stain behind.', icon: 'r_salt_altar', rarity: 'common', price: 55, flag: 'saltAltar', party: 'order',
      tags: ['attrition'], mods: { saltAltar: 1 },
      text: 'The first piece you give up in each fight (sung away by the Hymn, or a Martyr fallen in its own attack) halves the sanity of the next rite you read in that fight, rounded down.',
      stack: { kind: 'add', line: n => `The Salt-Stained Altar x${n}: the first ${n} given up in each fight, a rite halved for each.` },
      works: 'The Hymn, and rites read after it.', against: 'Fights with no rite to read.',
      links: { with: ['p:order', 'flesh_of_many'], against: [] } },
    black_estuary: { name: 'The Inked Tide Chart', lore: 'A tide chart of the bay with one channel inked solid black. The tide tables for it are blank.', icon: 'r_black_estuary', rarity: 'common', price: 55, flag: 'blackEstuary', party: 'order',
      tags: ['attrition', 'trap'], mods: { blackEstuary: 1 },
      text: 'The first horror drowned in your flood in each fight gives back a use of Raise you spent. With none spent, it waits for the next one spent.',
      stack: { kind: 'add', line: n => `The Inked Tide Chart x${n}: the first ${n} horrors drowned in each fight.` },
      works: 'Floods laid where the horrors must walk.', against: 'Fights under half your sanity, when no flood is laid.',
      links: { with: ['p:order', 'drowned_kingdom'], against: [] } },
    drowned_rosary: { name: 'The Drowned Rosary', lore: 'Pearl beads strung on fishing line, found wound round a wrist in the shallows. It is always wet.', icon: 'r_drowned_rosary', rarity: 'uncommon', price: 85, flag: 'drownedRosary', party: 'order',
      tags: ['attrition'], mods: { drownedRosary: 1 },
      text: 'The second rising of a piece of yours in each fight (the same piece risen twice counts twice) gives back a use of Raise you spent. With none spent, it waits for the next one spent.',
      stack: { kind: 'add', line: n => `The Drowned Rosary x${n}: every second rising, the first ${n} times in each fight.` },
      works: 'Raising early and often.', against: 'Fights won with nothing fallen.',
      links: { with: ['p:order', 'gospel_returned', 'two_deaths'], against: [] } },
    gospel_returned: { name: 'The Seawater Gospel', lore: 'A gospel whose last chapter was added in seawater. The ink still moves when it is read.', icon: 'r_gospel_returned', rarity: 'rare', floorMin: 3, price: 120, flag: 'gospelReturned', party: 'order',
      tags: ['attrition', 'elite'], mods: { gospelReturned: 1 },
      text: 'The first time each piece of yours rises in a fight, it takes a mutation it lacks, for that fight. If it then wins a clash and stands as you win, the mutation is its own: the first in each fight.',
      stack: { kind: 'add', line: n => `The Seawater Gospel x${n}: the first ${n} mutations kept in each fight.` },
      works: 'Raising soldiers that go on fighting.', against: 'A raised soldier kept out of harm.',
      links: { with: ['p:order', 'drowned_rosary', 'gospel_of_rebirth'], against: [] } },
    flesh_of_many: { name: 'The Many-Named Anatomy Chart', lore: 'An anatomical drawing of one body labelled with several names, each in a different hand.', icon: 'r_flesh_of_many', rarity: 'legendary', price: 190, flag: 'fleshOfMany', party: 'order',
      tags: ['elite'], mods: { fleshOfMany: 1 },
      text: 'When the Hymn sings two pieces into one, the one sung away takes the other’s abilities too (those it can hold), for the fight: raised again, it holds both. What this gives is never sung on to another.',
      stack: { kind: 'custom', max: 1, line: n => `The Many-Named Anatomy Chart x${n}: one Flesh joins as much as ${n}.` },
      works: 'The Hymn, then Raise.', against: 'Soldiers with few abilities.',
      links: { with: ['p:order', 'salt_altar', 'drowned_rosary'], against: [] } },
    drowned_kingdom: { name: 'The Breakwater Crown', lore: 'A gilt crown pulled up in a net off the breakwater, with weed grown through it in the shape of a second crown.', icon: 'r_drowned_kingdom', rarity: 'legendary', price: 190, flag: 'drownedKingdom', party: 'order',
      tags: ['trap', 'fort'], mods: { drownedKingdom: 1 },
      text: 'Each horror drowned in your flood floods every empty square beside where it went under (never water, a piece, a flood or an Eye). A horror floods only once.',
      stack: { kind: 'add', line: n => `The Breakwater Crown x${n}: every empty square within ${n} steps.` },
      works: 'Floods laid in the horrors’ lanes.', against: 'Fights under half your sanity, when no flood is laid.',
      links: { with: ['p:order', 'black_estuary'], against: [] } },
    // Batch I3 (docs/RELIC_CATALOG.md): the Burglars' crew. A bribe is the Burglars' Buy (S, its price paid in silver); an
    // assassination is your assassin's won attack on a horror above rank 1 (as for the Red Fuse).
    boston_calling_card: { name: 'The Boston Calling Card', lore: 'A gentleman’s card left on the pillow of every house the crew robbed. The name engraved on it is never the same twice.', icon: 'r_boston_calling_card', rarity: 'common', price: 55, flag: 'bostonCallingCard', party: 'burglars',
      tags: ['deceive'], mods: { bostonCallingCard: 1 },
      text: 'The first attack of yours in each fight that wins as a backstab, or made in a disguise, gives back a disguise. In the fight, free of the turn, a hidden piece of yours that moves may put it on: a face your army could show.',
      stack: { kind: 'add', line: n => `The Boston Calling Card x${n}: the first ${n} such attacks in each fight each give back a disguise.` },
      works: 'Backstabs and soldiers in disguise.', against: 'An army that never attacks from hiding.',
      links: { with: ['p:burglars'], against: [] } },
    crooked_purse: { name: 'The Crooked Purse', lore: 'A purse with two necks. Whatever goes in one comes half out of the other.', icon: 'r_crooked_purse', rarity: 'uncommon', price: 85, flag: 'crookedPurse', party: 'burglars',
      tags: ['deceive'], mods: { crookedPurse: 1 },
      text: 'The first horror destroyed by a horror you bribed, in each fight, gives back half that bribe in silver.',
      stack: { kind: 'add', line: n => `The Crooked Purse x${n}: the first ${n} horrors so destroyed in each fight.` },
      works: 'Bribing a horror that fights.', against: 'Bribes that never meet a horror.',
      links: { with: ['p:burglars'], against: [] } },
    crooked_contract: { name: 'The Two-Handed Bill of Sale', lore: 'A bill of sale in two hands. The second clause cancels the first, and both are binding.', icon: 'r_crooked_contract', rarity: 'uncommon', price: 85, flag: 'crookedContract', party: 'burglars',
      tags: ['deceive'], run: { crookedContract: 1 },
      text: 'A relic bought at the trader takes a quarter off the next recruit you buy; a recruit bought takes a quarter off the next relic. Something bought at a discount gives none.',
      stack: { kind: 'add', max: 4, line: n => `The Two-Handed Bill of Sale x${n}: ${n >= 4 ? 'the next one is free' : n + ' quarters off the next one'}.` },
      works: 'Buying relics and recruits in turn.', against: 'A purse spent on one shelf.',
      links: { with: ['p:burglars'], against: [] } },
    black_auction: { name: 'The Unpriced Auction Catalogue', lore: 'A catalogue of lots with no prices and no addresses, delivered by a boy who will not give his name.', icon: 'r_black_auction', rarity: 'rare', floorMin: 3, price: 120, flag: 'blackAuction', party: 'burglars',
      tags: ['deceive'], run: { blackAuction: 1 },
      text: 'Each relic you sell to the fence offers a choice of relics one rarity lower (none for a common). A relic won this way can never be sold.',
      stack: { kind: 'add', line: n => `The Unpriced Auction Catalogue x${n}: ${n} choices for each relic sold.` },
      works: 'Selling relics you have outgrown.', against: 'A crew that keeps every relic.',
      links: { with: ['p:burglars', 'black_market'], against: [] } },
    stolen_inheritance: { name: 'The Stolen Signet', lore: 'A family signet worn on the wrong hand. It fits better every time it changes owner.', icon: 'r_stolen_inheritance', rarity: 'rare', floorMin: 3, price: 120, flag: 'stolenInheritance', party: 'burglars',
      tags: ['elite', 'deceive'], mods: { stolenInheritance: 1 },
      text: 'The first time in each fight that your striking 1 destroys, by attacking, a revealed horror above rank 1 that holds an ability, it may learn one of that horror’s abilities for good when the fight is won.',
      stack: { kind: 'add', line: n => `The Stolen Signet x${n}: the first ${n} times in each fight.` },
      works: 'Showing a horror before your assassin reaches it.', against: 'Horrors with no abilities.',
      links: { with: ['p:burglars', 'u:assassin'], against: [] } },
    price_of_loyalty: { name: 'The Turncoats’ Ledger', lore: 'A ledger of men bought twice: once for the night, once for good. The second price is in a different ink.', icon: 'r_price_of_loyalty', rarity: 'legendary', price: 190, flag: 'priceOfLoyalty', party: 'burglars',
      tags: ['deceive', 'elite'], run: { priceOfLoyalty: 1 },
      text: 'A horror you bribed that stands when a fight is won may join your roster for good, keeping the abilities it can hold, for 40 silver more.',
      stack: { kind: 'custom', max: 4, line: n => `The Turncoats’ Ledger x${n}: each joins for ${Math.max(10, 40 - 10 * (n - 1))} silver.` },
      works: 'Bribes that survive the fight.', against: 'Bribes spent in the front line.',
      links: { with: ['p:burglars'], against: [] } },
    // Batch I5: the Alienist's Asylum (docs/RELIC_CATALOG.md).
    unfinished_casebook: { name: 'The Unfinished Casebook', lore: 'Notes on a patient, broken off mid-sentence. The next page names two more.', icon: 'r_unfinished_casebook', rarity: 'common', price: 55, flag: 'unfinishedCasebook', party: 'asylum',
      tags: ['intel'], mods: { unfinishedCasebook: 1 },
      text: 'The first horror you restrain in each fight reveals the two hidden horrors that move nearest it.',
      stack: { kind: 'add', line: n => `The Unfinished Casebook x${n}: the first ${n === 1 ? 'horror' : n + ' horrors'} you restrain in each fight reveal two more each.` },
      works: 'Restraining a horror deep in their lines.', against: 'Horrors already shown.',
      links: { with: ['p:asylum'], against: [] } },
    admission_ledger: { name: 'The Admission Ledger', lore: 'Every patient entered twice: once as a danger, once as staff. The fees cancel out.', icon: 'r_admission_ledger', rarity: 'uncommon', price: 85, flag: 'admissionLedger', party: 'asylum',
      tags: ['attrition'], run: { admissionLedger: 1 },
      text: 'A horror admitted for good gives back the sanity it cost, and 2 more.',
      stack: { kind: 'add', line: n => `The Admission Ledger x${n}: the price back, and ${2 * n} sanity more.` },
      works: 'Admitting the horrors after a master.', against: 'A roster with no room for horrors.',
      links: { with: ['p:asylum'], against: [] } },
    leather_restraints: { name: 'The Leather Restraints', lore: 'Brown hide, brass buckles, the holes worn oval by the ones who pulled.', icon: 'r_leather_restraints', rarity: 'uncommon', price: 85, flag: 'leatherRestraints', party: 'asylum',
      tags: ['tempo'], mods: { leatherRestraints: 1 },
      text: 'One more Restraint in each fight.',
      stack: { kind: 'add', line: n => `The Leather Restraints x${n}: ${n} more Restraint${n === 1 ? '' : 's'} in each fight.` },
      works: 'Strapping down the horrors you have shown.', against: 'Horrors that stay hidden.',
      links: { with: ['p:asylum'], against: [] } },
    lucid_interval: { name: 'The Day-Room Clock', lore: 'The day-room clock, stopped at the hour in the afternoon when the alienist is almost himself. The staff time their questions by it.', icon: 'r_lucid_interval', rarity: 'uncommon', price: 85, flag: 'lucidInterval', party: 'asylum',
      tags: ['tempo'], mods: { lucidInterval: 1 },
      text: 'Under half your sanity, one more Seize in each fight.',
      stack: { kind: 'add', line: n => `The Day-Room Clock x${n}: ${n} more Seize${n === 1 ? '' : 's'} in each fight, under half your sanity.` },
      works: 'A purse run low on purpose.', against: 'A full purse of sanity.',
      links: { with: ['p:asylum'], against: [] } },
    doctors_thesis: { name: 'The Doctor’s Thesis', lore: 'A bound manuscript, a head mapped in ink on its cover. Every chapter is a patient; the last is unfinished.', icon: 'r_doctors_thesis', rarity: 'rare', floorMin: 3, price: 120, flag: 'doctorsThesis', party: 'asylum',
      tags: ['intel'], mods: { doctorsThesis: 1 },
      text: 'Every two horrors you identify take 2 sanity off your next Seize, Committal or Night Nurse’s Report.',
      stack: { kind: 'add', line: n => `The Doctor’s Thesis x${n}: every two horrors identified take ${2 * n} sanity off.` },
      works: 'Learning the horrors before you seize them.', against: 'A fight with nothing to seize or commit.',
      links: { with: ['p:asylum'], against: [] } },
    reversal_diagnosis: { name: 'The Clawed Case File', lore: 'A case file in a claw’s hand: the patient’s notes on the doctor. They are accurate.', icon: 'r_reversal_diagnosis', rarity: 'rare', floorMin: 3, price: 120, flag: 'reversalDiagnosis', party: 'asylum',
      tags: ['elite'], mods: { reversalDiagnosis: 1 },
      text: 'A former horror of yours restores 3 sanity at its first kill in each fight, and learns at every third kill.',
      stack: { kind: 'add', line: n => `The Clawed Case File x${n}: ${3 * n} sanity at its first kill in each fight; ${n === 1 ? 'an ability' : n + ' abilities'} at every third kill.` },
      works: 'Fielding the horrors you admitted.', against: 'A roster with no former horrors.',
      links: { with: ['p:asylum', 'admission_ledger'], against: [] } },
    collective_delusion: { name: 'The Night Nurse’s Report', lore: 'The night nurse’s report for the night the whole ward dreamed the same dream. In the morning nobody would leave their beds.', icon: 'r_collective_delusion', rarity: 'legendary', price: 190, flag: 'collectiveDelusion', party: 'asylum',
      tags: ['tempo', 'swarm'], mods: { collectiveDelusion: 1 },
      text: 'Under half your sanity, the first time in each fight (key W), pay 6 sanity to restrain every revealed horror with two of your pieces beside it.',
      howto: 'The Night Nurse’s Report: on your turn, under half your sanity, press W. Every shown horror with two of your soldiers beside it is strapped down, as the Restraint does.',
      stack: { kind: 'add', line: n => `The Night Nurse’s Report x${n}: the first ${n === 1 ? 'time' : n + ' times'} in each fight.` },
      works: 'Surrounding the horrors you have shown.', against: 'A thin line, a full purse.',
      links: { with: ['p:asylum', 'leather_restraints'], against: [] } },
    // Batch I6 (docs/RELIC_CATALOG.md): the Machinist's Works' gears, restorations and steam. A machine "restored" is
    // one the Overhaul stands up again; steam is an engine's.
    interchangeable_gear: { name: 'The Interchangeable Gear', lore: 'A brass cog with its teeth filed to fit any shaft in the shop. Nobody admits to filing them.', icon: 'r_interchangeable_gear', rarity: 'common', price: 55, flag: 'interchangeableGear', party: 'works',
      tags: ['engineer'], run: { interchangeableGear: 1 },
      text: 'At a rest site, each fitting you buy at the Workshop for its full parts makes the next fitting you buy there cost half its parts, rounded up. A fitting bought at half makes none cheaper.',
      stack: { kind: 'add', line: n => `The Interchangeable Gear x${n}: each fitting at full parts makes the next ${n} there cost half.` },
      works: 'Parts saved for a night at the Workshop.', against: 'Rest sites passed with no parts to spend.',
      links: { with: ['p:works'], against: [] } },
    salvagers_patent: { name: 'The Salvager’s Patent', lore: 'Letters patent for a process of reclamation, sealed in red wax gone soft as if it had been warmed by a hand.', icon: 'r_salvagers_patent', rarity: 'uncommon', price: 85, flag: 'salvagersPatent', party: 'works',
      tags: ['engineer', 'attrition'], mods: { salvagersPatent: 1 },
      text: 'A machine the Overhaul restores comes back with a steam, if it is an engine. Its first kill after that in each fight gives 2 parts as you win.',
      stack: { kind: 'add', line: n => `The Salvager’s Patent x${n}: ${n} steam on its return, ${2 * n} parts for its first kill.` },
      works: 'The Overhaul on an engine, sent straight back in.', against: 'Fights where nothing falls to be restored.',
      links: { with: ['p:works', 'patent_immortality'], against: [] } },
    coupling_pin: { name: 'The Coupling Pin', lore: 'A coupling pin as long as a forearm, warm to the touch hours after the train has stopped.', icon: 'r_coupling_pin', rarity: 'uncommon', price: 85, flag: 'couplingPin', party: 'works',
      tags: ['engineer', 'tempo'], mods: { couplingPin: 1 },
      text: 'When your train’s lead engine wins an attack, each engine coupled behind it that is not at full steam takes one steam. Each takes at most one in each turn of yours.',
      stack: { kind: 'add', line: n => `The Coupling Pin x${n}: each engine behind takes up to ${n} steam in each turn of yours, one a winning attack.` },
      works: 'A train whose lead attacks while the cars wait.', against: 'Armies too small to couple a train.',
      links: { with: ['p:works', 'great_locomotive'], against: [] } },
    factory_below: { name: 'The Foundry Plan', lore: 'A foundry plan for a shop under the shop, with three patterns pinned to it and a fourth torn away.', icon: 'r_factory_below', rarity: 'rare', floorMin: 3, price: 120, flag: 'factoryBelow', party: 'works',
      tags: ['engineer', 'swarm'], run: { factoryBelow: 1 },
      text: 'After a won fight, you may build one machine from three patterns, each a machine with its fittings, for the parts it names. It joins as any recruit does.',
      stack: { kind: 'add', line: n => `The Foundry Plan x${n}: ${n} card${n === 1 ? '' : 's'} of patterns after each won fight.` },
      works: 'Parts kept back after the Workshop.', against: 'A roster the Regimental History’s Last Page has closed.',
      links: { with: ['p:works'], against: [] } },
    patent_immortality: { name: 'The Patent Drawing of a Man', lore: 'A patent for a machine that cannot be scrapped. The drawing attached is of a man.', icon: 'r_patent_immortality', rarity: 'rare', floorMin: 3, price: 120, flag: 'patentImmortality', party: 'works',
      tags: ['engineer', 'attrition'], mods: { patentImmortality: 1 },
      text: 'A machine the Overhaul restores takes a Workshop fitting it lacks and can take, for that fight only: the first time each machine is restored in each fight.',
      stack: { kind: 'add', line: n => `The Patent Drawing of a Man x${n}: the first ${n} restorations of each machine in each fight.` },
      works: 'The Overhaul, and fittings that turn a fight.', against: 'Machines that already hold every fitting.',
      links: { with: ['p:works', 'salvagers_patent'], against: [] } },
    perpetual_engine: { name: 'The Model Engine Under Glass', lore: 'A model engine under a bell jar, running without fuel since the day the Tide Engine first woke. Nobody has lifted the jar.', icon: 'r_perpetual_engine', rarity: 'legendary', price: 190, flag: 'perpetualEngine', party: 'works',
      tags: ['engineer', 'tempo'], mods: { perpetualEngine: 1 },
      text: 'An engine of yours that wins an attack spends one steam, not all of it. A win at full steam still rolls on, and leaves the engine one short of full.',
      stack: { kind: 'custom', max: 1, line: n => `The Model Engine Under Glass x${n}: one engine-house keeps the steam as much as ${n}.` },
      works: 'Engines that attack again and again.', against: 'Engines kept back to build steam.',
      links: { with: ['p:works', 'coupling_pin'], against: [] } },
    // Batch I7: the Wrenhaven Watch's traps, wire and salvage (js/catalog-relics.js).
    invisible_labyrinth: { name: 'The Watch-House Map', lore: 'A watch-house map of the old quarter, every alley inked twice: once where it runs, and once where it ran the night the bells failed.', icon: 'r_invisible_labyrinth', rarity: 'common', price: 55, flag: 'invisibleLabyrinth', party: 'watch', needs: 'wire',
      tags: ['trap', 'fort'], mods: { invisibleLabyrinth: 1 },
      text: 'Two more traps in each fight: a piece of yours sets a Bell Snare on an empty dry square beside it, revealed, for one salvage. It costs no move.',
      stack: { kind: 'add', line: n => `The Watch-House Map x${n}: ${2 * n} more traps in each fight.` },
      works: 'Salvage kept for the fight.', against: 'An empty trap bag.',
      links: { with: ['p:watch', 'salvagers_hook'], against: [] } },
    salvagers_hook: { name: 'The Salvager’s Hook', lore: 'A mudlark’s iron hook, the shaft bound in wire. It brings up whatever the river was given, and some things it was not.', icon: 'r_salvagers_hook', rarity: 'uncommon', price: 85, flag: 'salvagersHook', party: 'watch', needs: 'wire',
      tags: ['trap', 'attrition'], mods: { salvagersHook: 1 },
      text: 'Every second different horror destroyed by your traps or your wire puts one salvage in your trap bag at once, to spend in that fight.',
      stack: { kind: 'add', line: n => `The Salvager’s Hook x${n}: ${n} salvage for every second horror.` },
      works: 'Traps and a wire where the horrors walk.', against: 'Traps kept far from the fighting.',
      links: { with: ['p:watch', 'invisible_labyrinth'], against: [] } },
    watch_never_ends: { name: 'The Watch-House Roster', lore: 'A watch-house roster with no last page. Each night a name is added to it in a hand nobody on the Watch can match.', icon: 'r_watch_never_ends', rarity: 'rare', floorMin: 3, price: 120, flag: 'watchNeverEnds', party: 'watch', needs: 'wire',
      tags: ['trap', 'fort'], mods: { watchNeverEnds: 1 },
      text: 'When a trap holding the wire, or a segment of it, falls, the other trap of that stretch draws it again at once to the nearest trap of yours it could be drawn to and is not yet joined to, and both are revealed. With none in reach, that stretch stays cut.',
      stack: { kind: 'custom', max: 1, line: n => `The Watch-House Roster x${n}: the wire is drawn again whenever it is cut. Further copies add nothing.` },
      works: 'Many traps in line with one another.', against: 'A lone pair of traps.',
      links: { with: ['p:watch'], against: [] } },
    wrenhaven_guillotine: { name: 'The Wrenhaven Guillotine', lore: 'The frame from the Gaol gate, its blade long gone. The Watch strung it with piano wire instead, and found it worked better.', icon: 'r_wrenhaven_guillotine', rarity: 'legendary', price: 190, flag: 'guillotine', party: 'watch', needs: 'wire',
      tags: ['trap', 'attrition'], mods: { guillotine: 1 },
      text: 'The first time in each fight, using your turn: the two traps holding a straight stretch of the wire (the wire or a segment) step one square aside together, and every horror on the squares that stretch ran across is cut down. Their book is never cut: it is revealed and stands.',
      stack: { kind: 'add', line: n => `The Wrenhaven Guillotine x${n}: the first ${n === 1 ? 'sweep' : n + ' sweeps'} in each fight.` },
      works: 'A wire drawn across the horrors’ line.', against: 'A wire with no room beside it.',
      links: { with: ['p:watch'], against: [] } },
    bell_without_end: { name: 'The Fever Ward Bell', lore: 'A handbell from the fever ward. Ring it once, and somewhere in the fog another answers.', icon: 'r_bell_without_end', rarity: 'legendary', price: 190, flag: 'bellWithoutEnd', party: 'watch', needs: 'traps',
      tags: ['trap', 'swarm'], mods: { bellWithoutEnd: 1 },
      text: 'When a trap of yours destroys a horror, a Bell Snare is set, revealed, on the empty square nearest it within two squares, for that fight only. A snare it set rings no further bell.',
      stack: { kind: 'add', line: n => `The Fever Ward Bell x${n}: ${n === 1 ? 'a Bell Snare' : n + ' Bell Snares'} for each horror a trap destroys.` },
      works: 'Traps the horrors will strike.', against: 'Traps the horrors walk around.',
      links: { with: ['p:watch'], against: [] } },    // The occult overhaul's mutation relics (docs/OCCULT_OVERHAUL.md section 5): rules of the game, no flag.
    flesh_catalogue: { name: 'The Flesh Catalogue', lore: 'A trade catalogue of the body, each part priced and numbered. Someone has been ordering from it.', icon: 'r_flesh_catalogue', rarity: 'uncommon', price: 85,
      tags: ['elite'], run: { mutationDiscount: 2 },
      text: 'Each mutation costs 2 sanity less in the Reading Room, never under 4.',
      stack: { kind: 'add', line: n => `The Flesh Catalogue x${n}: each mutation costs ${2 * n} sanity less, never under 4.` },
      works: 'Buying mutations in the Reading Room.', against: 'A descent that keeps its sanity.',
      links: { with: ['anatomists_notes', 'black_anatomy'], against: [] } },
    anatomists_notes: { name: 'The Anatomist’s Notes', lore: 'Three pages of notes on three different alterations, and a fourth page headed with a question.', icon: 'r_anatomists_notes', rarity: 'rare', floorMin: 2, price: 120,
      tags: ['elite'], run: { anatomistsNotes: 1 },
      text: 'For every three mutations your pieces take, choose a mutation for a piece, free. Once a floor.',
      stack: { kind: 'add', line: n => `The Anatomist’s Notes x${n}: a free mutation for every three taken, up to ${n} a floor.` },
      works: 'Many mutations, on many soldiers.', against: 'An army that stays as it was.',
      links: { with: ['flesh_catalogue', 'perfect_specimen'], against: [] } },
    black_anatomy: { name: 'The Black Anatomy', lore: 'An anatomy plate printed in black ink on black paper. It can be read only by touch.', icon: 'r_black_anatomy', rarity: 'rare', floorMin: 2, price: 120, needs: 'mutations',
      tags: ['elite'], mods: { blackAnatomy: 1 },
      text: 'A piece attacks one rank higher for every two mutations it holds.',
      stack: { kind: 'add', line: n => `The Black Anatomy x${n}: ${n} rank${n === 1 ? '' : 's'} higher in attack for every two mutations.` },
      works: 'One soldier altered many times.', against: 'Mutations spread one to a soldier.',
      links: { with: ['perfect_specimen', 'flesh_catalogue'], against: [] } },
    flesh_remembers: { name: 'The Flesh Remembers', lore: 'A jar of spirits labelled with the name of every soldier whose part is in it.', icon: 'r_flesh_remembers', rarity: 'rare', floorMin: 2, price: 120, needs: 'mutations',
      tags: ['elite', 'swarm'], run: { fleshRemembers: 1 },
      text: 'The first piece you recruit each floor may take a mutation one of your pieces holds. That piece keeps it.',
      stack: { kind: 'add', line: n => `The Flesh Remembers x${n}: the first ${n} pieces you recruit each floor may take a mutation.` },
      works: 'Recruiting, with a mutated army.', against: 'A small army that never grows.',
      links: { with: ['mindless_host', 'anatomists_notes'], against: [] } },
    mindless_host: { name: 'The Mindless Host', lore: 'A regimental roll in which every name has been scratched out and written again in the same hand.', icon: 'r_mindless_host', rarity: 'uncommon', price: 85, needs: 'mutations',
      tags: ['attrition'], run: { mindlessHost: 1 },
      text: 'A mutated piece’s fall costs 1 sanity less. Never a mutation’s own price, nor the ordinary toll.',
      stack: { kind: 'add', line: n => `The Mindless Host x${n}: a mutated piece’s fall costs ${n} sanity less, never its mutations’ own prices nor the ordinary toll.` },
      works: 'Many mutated soldiers who fall.', against: 'Soldiers that never fall.',
      links: { with: ['flesh_remembers'], against: [] } },
    perfect_specimen: { name: 'The Perfect Specimen', lore: 'A specimen jar with nothing in it, labelled in a careful hand: “Not yet.”', icon: 'r_perfect_specimen', action: true, rarity: 'rare', floorMin: 3, price: 120, needs: 'mutations',
      tags: ['elite', 'tempo'], mods: { perfectSpecimen: 1 },
      text: 'Each piece of yours with four mutations or more keeps a maneuver for later each fight.',
      stack: { kind: 'add', line: n => `The Perfect Specimen x${n}: a piece of four mutations keeps ${n} maneuver${n === 1 ? '' : 's'} each fight.` },
      works: 'One soldier altered many times.', against: 'Mutations spread one to a soldier.',
      links: { with: ['black_anatomy', 'anatomists_notes'], against: [] } },
    // The minds' relics (the occult overhaul, Milestone 5; docs/OCCULT_OVERHAUL.md section 7): a clear head or a breaking one.
    ordered_mind: { name: 'The Ordered Mind', lore: 'A copybook of drill in a fair hand, every line ruled and every page kept.', icon: 'r_ordered_mind', rarity: 'rare', floorMin: 2, price: 120,
      tags: ['elite', 'tempo'], mods: { orderedMind: 1 },
      text: 'While Lucid, the first time each fight an officer of yours (4 or higher) wins an attack, a piece beside it keeps a tactical action for later.',
      stack: { kind: 'add', line: n => `The Ordered Mind x${n}: while Lucid, the first ${n} officers’ won attacks each fight each leave a kept tactical action beside them.` },
      works: 'A clear head, and officers who lead from the front.', against: 'A mind already slipping.',
      links: { with: ['physicians_lantern'], against: ['broken_seal'] } },
    physicians_lantern: { name: 'The Physician’s Lantern', lore: 'A small brass lantern with a lens for looking into eyes. It has never been lit for anything else.', icon: 'r_physicians_lantern', rarity: 'uncommon', price: 85,
      tags: ['attrition'], run: { physiciansLantern: 1 },
      text: 'While Lucid as a won fight ends, recover 2 more sanity if the roll call pays.',
      stack: { kind: 'add', line: n => `The Physician’s Lantern x${n}: while Lucid, ${2 * n} more sanity when the roll call pays.` },
      works: 'Careful fights, a clear head kept.', against: 'Costly victories.',
      links: { with: ['ordered_mind'], against: ['edge_of_madness'] } },
    whispering_dark: { name: 'The Whispering Dark', lore: 'A shell held to the ear. What it says is not the sea.', icon: 'r_whispering_dark', rarity: 'uncommon', price: 85, needs: 'mutations',
      tags: ['tempo'], run: { whisperingDark: 1 },
      text: 'The first time in each fight your sanity falls under half, a piece of yours with a mutation keeps a maneuver for later.',
      stack: { kind: 'add', line: n => `The Whispering Dark x${n}: ${n} kept maneuver${n === 1 ? '' : 's'} for your mutated pieces, the first time each fight sanity falls under half.` },
      works: 'Mutated soldiers and a mind that spends itself.', against: 'A purse kept full.',
      links: { with: ['broken_seal'], against: ['physicians_lantern'] } },
    broken_seal: { name: 'The Broken Seal', lore: 'A wax seal cracked across, still on its ribbon. The letter is gone.', icon: 'r_broken_seal', rarity: 'rare', floorMin: 2, price: 120, needs: 'mutations',
      tags: ['elite'], mods: { brokenSeal: 1 },
      text: 'While Shaken or Broken, your pieces with a mutation attack one rank higher.',
      stack: { kind: 'add', line: n => `The Broken Seal x${n}: while Shaken or Broken, mutated pieces attack ${n} rank${n === 1 ? '' : 's'} higher.` },
      works: 'Mutated soldiers and a mind past its quarter.', against: 'A clear head.',
      links: { with: ['unquiet_champion', 'whispering_dark'], against: ['ordered_mind'] } },
    edge_of_madness: { name: 'The Edge of Madness', lore: 'A gambler’s token worn smooth on one side only.', icon: 'r_edge_of_madness', rarity: 'uncommon', price: 85,
      tags: ['attrition'], run: { edgeOfMadness: 1 },
      text: 'A won fight that ends with your sanity under a quarter of its limit earns 8 more silver.',
      stack: { kind: 'add', line: n => `The Edge of Madness x${n}: ${8 * n} more silver for a win ended under a quarter of your sanity.` },
      works: 'Fighting on with little left.', against: 'A full purse of sanity.',
      links: { with: ['broken_seal'], against: ['physicians_lantern'] } },
    dark_assembly: { name: 'The Dark Assembly', lore: 'An attendance book for a meeting held at no address. Every line is signed in the same hand.', icon: 'r_dark_assembly', rarity: 'rare', floorMin: 2, price: 120,
      tags: ['swarm'], run: { darkAssembly: 1 },
      text: 'As a fight begins with your sanity under half its limit, one of the Changed stands up face down on your rows, where there is room, for that fight only.',
      stack: { kind: 'add', line: n => `The Dark Assembly x${n}: ${n} of the Changed for the fight, as it begins under half your sanity.` },
      works: 'A small army and a mind that runs low.', against: 'A purse kept full.',
      links: { with: ['whispering_dark'], against: [] } },
    unquiet_champion: { name: 'The Unquiet Champion', lore: 'A champion’s sash with three badges sewn on and a fourth begun.', icon: 'r_unquiet_champion', rarity: 'rare', floorMin: 2, price: 120, needs: 'mutations',
      tags: ['elite', 'fort'], mods: { unquietChampion: 1 },
      text: 'While Shaken or Broken, a piece of yours with three mutations or more defends two ranks higher.',
      stack: { kind: 'add', line: n => `The Unquiet Champion x${n}: while Shaken or Broken, a piece of three mutations defends ${2 * n} ranks higher.` },
      works: 'One soldier altered many times, and a mind past its quarter.', against: 'Mutations spread one to a soldier.',
      links: { with: ['broken_seal', 'black_anatomy'], against: [] } },
    // The accessions (docs/ACCESSIONS.md, js/accessions.js): each sealed in the register until its deed is done (C.ACCESSIONS).
    // The masters' trophies: each master's own twist, turned to your side.
    curators_shelfmark: { name: 'The Curator’s Shelf-Mark', lore: 'A brass label-holder prised from a case in the Museum. The number in it has been changed in pencil, then changed back.', icon: 'r_curators_shelfmark', rarity: 'rare', price: 120,
      tags: ['deceive'], mods: { shelfMark: 1 },
      text: 'Once a fight, for 5 sanity and no move or action: your hidden pieces that have not moved, never your book, trade places among themselves at random, and the horrors forget what they knew of them.',
      stack: { kind: 'add', line: n => `The Curator’s Shelf-Mark x${n}: ${n} shuffles of your unmoved hidden pieces a fight, 5 sanity each.` },
      works: 'An army that sets up and waits, and horrors that have read it.', against: 'An army that moves early.',
      links: { with: [], against: [] } },
    watchmans_lamp: { name: 'The Watchman’s Lamp', lore: 'A dark-lantern with one shutter painted shut. When it opens, it opens all at once.', icon: 'r_watchmans_lamp', rarity: 'rare', price: 120,
      tags: ['intel'], mods: { watchLamp: 1 },
      text: 'Once a fight, for 4 sanity and no move or action: the square of nine on their side that hides the most horrors is revealed.',
      stack: { kind: 'add', line: n => `The Watchman’s Lamp x${n}: ${n} sweeps of the lamp a fight, 4 sanity each.` },
      works: 'A purse of sanity and an attack waiting on a crowded corner.', against: 'Horrors spread thin.',
      links: { with: [], against: [] } },
    restorers_thread: { name: 'The Restorer’s Thread', lore: 'A spool of grey linen thread with a curved needle through it. It has mended things that were not cloth.', icon: 'r_restorers_thread', rarity: 'rare', price: 120,
      tags: ['attrition'], mods: { restorersThread: 1 },
      text: 'At your third fall in a fight, your strongest fallen piece stands up again, hidden, on your back row.',
      stack: { kind: 'add', line: n => `The Restorer’s Thread x${n}: up to ${n} risings a fight, one at every third fall.` },
      works: 'Trading pieces freely in a long fight.', against: 'A fight won before three fall.',
      links: { with: [], against: [] } },
    followers_glass: { name: 'The Follower’s Glass', lore: 'A pocket mirror with the silvering scratched away in a thin line, as if something had walked across it.', icon: 'r_followers_glass', rarity: 'uncommon', price: 85,
      tags: ['intel'], mods: { followersGlass: 1 },
      text: 'Once a fight, for 3 sanity and no move or action: the horror that moved last is revealed.',
      stack: { kind: 'add', line: n => `The Follower’s Glass x${n}: ${n} looks a fight, 3 sanity each.` },
      works: 'Answering a horror that just came forward.', against: 'Horrors that wait.',
      links: { with: [], against: [] } },
    mothmothers_wick: { name: 'The Moth-Mother’s Wick', lore: 'A candle-end burnt down to the wire. Moths were found folded in the wax.', icon: 'r_mothmothers_wick', rarity: 'uncommon', price: 85,
      tags: ['intel', 'attrition'], mods: { mothWick: 1 },
      text: 'Where one of your pieces falls, a candle burns for the rest of the fight: a horror on its square or beside it is revealed, and so is one that later ends a move there.',
      stack: { kind: 'add', line: n => `The Moth-Mother’s Wick x${n}: each candle reveals horrors within ${n} step${n === 1 ? '' : 's'}.` },
      works: 'Holding ground where your pieces fell.', against: 'A fight with few falls.',
      links: { with: [], against: [] } },
    mourning_ring: { name: 'The Mourning Ring', lore: 'A jet ring with a lock of hair under glass. The hair is not the same colour twice.', icon: 'r_mourning_ring', rarity: 'rare', price: 120, floorMin: 2,
      tags: ['intel'], run: { mourningRing: 1 },
      text: 'In a fight, each time one change of sanity takes 4 or more from you, a hidden horror drawn at random is revealed.',
      stack: { kind: 'add', line: n => `The Mourning Ring x${n}: ${n} hidden horror${n === 1 ? '' : 's'} revealed at each heavy loss.` },
      works: 'Paying dear prices on purpose.', against: 'A full and quiet purse.',
      links: { with: [], against: [] } },
    // Ways to win.
    trespass_warrant: { name: 'The Trespass Warrant', lore: 'A warrant to enter, stamped by a court that sat once and never again.', icon: 'r_trespass_warrant', rarity: 'rare', price: 120,
      tags: ['flank'], run: { trespass: 1 },
      text: 'Every ordinary or elite fight dealt no objective holds the Breach, for both sides.',
      stack: { kind: 'custom', max: 1, line: n => `The Trespass Warrant x${n}: every fight with no objective holds the Breach. Further copies add nothing.` },
      works: 'Runners and a lane to their back row.', against: 'A back row of your own left open.',
      links: { with: [], against: [] } },
    broken_colours: { name: 'The Broken Colours', lore: 'A regimental flag cut from its pole. Whoever carried it last did not stop to roll it.', icon: 'r_broken_colours', rarity: 'uncommon', price: 85,
      tags: ['attrition'], mods: { brokenColours: 1 },
      text: 'In a fight that holds the Breaking, their army breaks one fall sooner.',
      stack: { kind: 'add', line: n => `The Broken Colours x${n}: their army breaks ${n} fall${n === 1 ? '' : 's'} sooner.` },
      works: 'Trading pieces where the Breaking stands.', against: 'Fights with no objective.',
      links: { with: [], against: [] } },
    // The battlefield conditions.
    stack_key: { name: 'The Stack Key', lore: 'A long iron key for the rolling stacks. The stacks move when it turns, whether or not it fits.', icon: 'r_stack_key', rarity: 'uncommon', price: 85,
      tags: ['tempo'], mods: { stackKey: 1 },
      text: 'Once a fight, for no move or action: the Shifting Shelves change now, and their count of rounds goes on as it was.',
      stack: { kind: 'add', line: n => `The Stack Key x${n}: the Shelves changed ${n} time${n === 1 ? '' : 's'} a fight at your word.` },
      works: 'Opening a lane the moment you need it.', against: 'Fights without the Shifting Shelves.',
      links: { with: [], against: [] } },
    copyists_gloves: { name: 'The Copyist’s Gloves', lore: 'White cotton gloves, the fingertips grey with ink that was never wet.', icon: 'r_copyists_gloves', rarity: 'common', price: 55,
      tags: ['deceive'], mods: { copyistsGloves: 1 },
      text: 'A piece of yours that reads the Forbidden Manuscript is not revealed.',
      stack: { kind: 'custom', max: 1, line: n => `The Copyist’s Gloves x${n}: your Manuscript reader stays hidden. Further copies add nothing.` },
      works: 'A hidden officer sent for the Manuscript.', against: 'Fights without the Manuscript.',
      links: { with: [], against: [] } },
    // Events and actions.
    sealed_muster_roll: { name: 'The Sealed Muster-Roll', lore: 'A roll of names under a wax seal no one has broken. It is heavier after every fight.', icon: 'r_sealed_muster_roll', rarity: 'common', price: 55,
      tags: ['deceive'], run: { musterRoll: 3 },
      text: 'When a fight ends won, 3 silver for each of your pieces the horrors never saw.',
      stack: { kind: 'add', line: n => `The Sealed Muster-Roll x${n}: ${3 * n} silver for each piece never seen.` },
      works: 'Winning with most of your army still hidden.', against: 'An army that shows itself.',
      links: { with: [], against: [] } },
    sounding_cane: { name: 'The Sounding Cane', lore: 'A blind man’s cane with a brass ferrule worn flat on one side, from tapping on doors.', icon: 'r_sounding_cane', rarity: 'uncommon', price: 85,
      tags: ['probe'], mods: { soundingCane: 1 },
      text: 'Once a fight, free, you may Probe: a mover of yours beside a hidden horror learns whether it ranks above, level with or below it, if it moves at all. The horrors learn the same of your piece.',
      stack: { kind: 'add', line: n => `The Sounding Cane x${n}: Probe ${times(n)} each fight.` },
      works: 'Probing before every attack you are unsure of.', against: 'An army that attacks blind.',
      links: { with: [], against: [] } },
    warded_tome: { name: 'The Warded Tome', lore: 'A book bound in boards with a hasp, and a ward pressed into the cover that the hasp does not need.', icon: 'r_warded_tome', rarity: 'rare', price: 120,
      tags: ['fort'], mods: { tomeWarded: 1 },
      text: 'A striking 1 that attacks your book falls, and your book stands.',
      stack: { kind: 'custom', max: 1, flags: ['tomeWarded'], line: n => `The Warded Tome x${n}: a striking 1 falls at your book. Further copies add nothing.` },
      works: 'A Volume left with few guards.', against: 'Horrors that send their 7 instead.',
      links: { with: [], against: [] } },
    // Feats.
    gallantry_medal: { name: 'The Medal for Gallantry', lore: 'A bronze cross on a faded ribbon. The citation was for holding a doorway.', icon: 'r_gallantry_medal', action: true, rarity: 'uncommon', price: 85,
      tags: ['elite'], mods: { gallantryMedal: 1 },
      text: 'Each Heroic Defence (one of yours of lower printed rank holds against a horror that attacked it) restores 2 sanity, and that piece keeps a maneuver for later.',
      stack: { kind: 'add', line: n => `The Medal for Gallantry x${n}: each Heroic Defence restores ${2 * n} sanity and keeps a maneuver.` },
      works: 'Low ranks that hold well: walls, cover, abilities that defend.', against: 'An army that never defends.',
      links: { with: [], against: [] } },
    reapers_ledger: { name: 'The Reaper’s Ledger', lore: 'A clerk’s ledger with two columns, and in the second only ticks.', icon: 'r_reapers_ledger', action: true, rarity: 'rare', price: 120,
      tags: ['tempo', 'attrition'], mods: { reapersLedger: 1 },
      text: 'When two or more horrors fall to one move or action of yours, another piece of yours gets a tactical action.',
      stack: { kind: 'add', line: n => `The Reaper’s Ledger x${n}: ${n} Command${n === 1 ? '' : 's'} when two fall at a stroke.` },
      works: 'Traps that take two, and clashes that end in both falling.', against: 'One clean kill at a time.',
      links: { with: [], against: [] } },
    parley_flag: { name: 'The Parley Flag', lore: 'A white flag gone grey, folded small. Someone always answers it.', icon: 'r_parley_flag', rarity: 'rare', price: 120,
      tags: ['probe', 'intel'], mods: { parleyFlag: 1 },
      text: 'Once a fight, for no move or action: reveal one of your hidden pieces, then learn how a hidden horror beside it compares with it (above, level or below), as a Probe does.',
      stack: { kind: 'add', line: n => `The Parley Flag x${n}: ${n} parleys a fight.` },
      works: 'A piece the horrors have nearly read already.', against: 'An army that must stay hidden.',
      links: { with: [], against: [] } },
    // The descent.
    quartermasters_chit: { name: 'The Quartermaster’s Chit', lore: 'A requisition slip signed in advance. The amount is left blank.', icon: 'r_quartermasters_chit', rarity: 'common', price: 55,
      tags: ['tempo'], run: { chit: 1 },
      text: 'The Quartermaster shows one more card.',
      stack: { kind: 'add', line: n => `The Quartermaster’s Chit x${n}: ${n} more card${n === 1 ? '' : 's'} at the Quartermaster.` },
      works: 'A route through the Quartermaster.', against: 'A floor without one.',
      links: { with: [], against: [] } },
    bell_rope: { name: 'The Bell-Rope', lore: 'A length of church bell-rope with the sally still on it. Pulling it makes no sound you can hear.', icon: 'r_bell_rope', rarity: 'common', price: 55,
      tags: ['attrition'], run: { bellRope: 1 },
      text: 'As you come down to each new floor, one Haunt leaves you.',
      stack: { kind: 'add', line: n => `The Bell-Rope x${n}: ${n} Haunt${n === 1 ? '' : 's'} leave${n === 1 ? 's' : ''} you on each new floor.` },
      works: 'A descent that lets the house follow it.', against: 'Few Haunts.',
      links: { with: [], against: [] } },
    gamblers_rosary: { name: 'The Gambler’s Rosary', lore: 'A rosary of dice, one bead short. Whoever owned it prayed to the odds.', icon: 'r_gamblers_rosary', rarity: 'common', price: 55,
      tags: ['elite'], run: { ambushSanity: 2 },
      text: 'Each ambush (a win your odds made unlikely) restores 2 sanity.',
      stack: { kind: 'add', line: n => `The Gambler’s Rosary x${n}: ${2 * n} sanity for each ambush.` },
      works: 'Attacking when the odds are against you.', against: 'Sure attacks only.',
      links: { with: [], against: [] } },
    burial_club_card: { name: 'The Burial Club Card', lore: 'A penny-a-week card, paid up. The club still pays, though the club is gone.', icon: 'r_burial_club_card', rarity: 'common', price: 55,
      tags: ['attrition'], run: { silverPerDeath: 4 },
      text: 'Each of your pieces that falls pays 4 silver.',
      stack: { kind: 'add', line: n => `The Burial Club Card x${n}: ${4 * n} silver for each piece that falls.` },
      works: 'An army that trades freely.', against: 'An army that loses little.',
      links: { with: [], against: [] } },
    // Sanity.
    hearth_stone: { name: 'The Hearth-Stone', lore: 'A smoke-blackened stone from a cottage fireplace. It is warm to the hand in a cold room.', icon: 'r_hearth_stone', rarity: 'uncommon', price: 85,
      tags: ['attrition'], run: { hearthStone: 1 },
      text: 'Each won fight gives back half the sanity the house took in it (the stare, the Eyes).',
      stack: { kind: 'custom', max: 2, line: n => n >= 2 ? `The Hearth-Stone x${n}: each won fight gives back all the house took. Further copies add nothing.` : 'The Hearth-Stone: half of what the house took, back after a won fight.' },
      works: 'Long fights on floors that stare.', against: 'Quick fights.',
      links: { with: [], against: [] } },
    plumb_line: { name: 'The Plumb-Line', lore: 'A lead bob on a waxed line. Held up, it hangs straight even on a ship.', icon: 'r_plumb_line', rarity: 'uncommon', price: 85,
      tags: ['attrition'], run: { plumbLine: 1 },
      text: 'While you are Steady as a fight begins, the first of your pieces to fall in it costs no sanity.',
      stack: { kind: 'add', line: n => `The Plumb-Line x${n}: while Steady at the start, your first ${n} fall${n === 1 ? '' : 's'} cost no sanity.` },
      works: 'A mind kept level.', against: 'A mind run high or low.',
      links: { with: [], against: [] } },
    // A cursed relic, taken only as a bargain (C.BARGAINS.boundThing): never sold, never eaten, never dealt.
    hand_of_glory: { name: 'The Hand of Glory', lore: 'A dried hand holding a candle in its fingers. While it burns, no one in the house wakes to look.', icon: 'r_hand_of_glory', rarity: 'legendary', price: 0, curse: true,
      tags: ['deceive'], mods: { handOfGlory: 1 }, run: { gloryCurse: 1 },
      text: 'Your pieces are revealed only by a clash, or by an act of yours that pays with a face; never by a rule, a twist or the horrors. Cursed: a night’s rest restores half.',
      stack: { kind: 'custom', max: 1, line: n => `The Hand of Glory x${n}: your pieces are revealed only by a clash. Further copies add nothing.` },
      works: 'An army that hides and strikes.', against: 'A mind that rests often.',
      links: { with: [], against: [] } },
    // The accessions, batch C (js/accessions.js; the map's in js/run.js): three more masters' twists turned to your side,
    // the signature told twice, and the elites on the map.
    lodgers_rentbook: { name: 'The Lodger’s Rent-Book', lore: 'A rent-book with every room let twice over. The tenants were never told.', icon: 'r_lodgers_rentbook', rarity: 'rare', price: 120,
      tags: ['deceive'], mods: { rentBook: 1 },
      text: 'For every 2 horrors their host loses, you may swap two of their pieces that stand side by side, as a free action. Kept until used.',
      stack: { kind: 'add', line: n => `The Lodger’s Rent-Book x${n}: ${n} swaps of their pieces for every 2 they lose.` },
      works: 'Pulling a known horror out of a lane, or a guard off a square you want.', against: 'A short fight.',
      links: { with: [], against: [] } },
    unpickers_needle: { name: 'The Unpicker’s Needle', lore: 'A seam-ripper with a bone handle. It has unpicked more than seams.', icon: 'r_unpickers_needle', rarity: 'rare', price: 120,
      tags: ['trap'], mods: { unpickersNeedle: 1 },
      text: 'While a horror that has moved stands beside a trap of yours they have seen, their move must be an attack, by any horror. With no attack, they move freely.',
      stack: { kind: 'custom', max: 2, line: n => `The Unpicker’s Needle x${n}: beside any piece of yours they have seen, their move must be an attack. Further copies add nothing.` },
      works: 'Traps that have already struck once.', against: 'Traps never found.',
      links: { with: [], against: [] } },
    mares_bridle: { name: 'The Mare’s Bridle', lore: 'A bridle of plaited hair, the bit worn smooth. Whatever wore it was ridden hard.', icon: 'r_mares_bridle', rarity: 'legendary', price: 190,
      tags: ['tempo'], mods: { maresBridle: 1 },
      text: 'For every 2 horrors their host loses, you may name, as a free action, a horror that has moved with an open square or one of yours beside it: their next move must be its move. If it cannot move, it is revealed and their turn is free. One a turn.',
      stack: { kind: 'add', line: n => `The Mare’s Bridle x${n}: ${n} horrors named for every 2 they lose, one a turn.` },
      works: 'Dragging a known horror onto your trap or your strongest piece.', against: 'Horrors that never move.',
      links: { with: [], against: [] } },
    twice_told_tale: { name: 'The Twice-Told Tale', lore: 'A chapbook whose last page is its first. Children are told not to finish it.', icon: 'r_twice_told_tale', rarity: 'legendary', price: 190,
      tags: ['tempo'], mods: { twiceTold: 1 },
      text: 'Once your signature is spent in a fight, it may be used once more, for 4 sanity.',
      stack: { kind: 'add', line: n => `The Twice-Told Tale x${n}: your signature ${n} times more a fight, 4 sanity each.` },
      works: 'An expedition built on its signature.', against: 'A thin purse of sanity.',
      links: { with: [], against: [] } },
    annotated_floorplan: { name: 'The Annotated Floor-Plan', lore: 'A surveyor’s plan with rooms pencilled in that the house does not have. Yet.', icon: 'r_annotated_floorplan', rarity: 'rare', price: 120,
      tags: ['tempo'], run: { floorPlan: 1 },
      text: 'On each new floor, you may turn one fight of its first two rows into an elite, or an elite into a fight.',
      stack: { kind: 'add', line: n => `The Annotated Floor-Plan x${n}: ${n} rooms of the first two rows changed on each new floor.` },
      works: 'Seeking elites for their spoils, or avoiding one.', against: 'A floor you are leaving.',
      links: { with: [], against: [] } },
    garrison_diary: { name: 'The Garrison Diary', lore: 'A diary kept by every officer of a garrison in turn. The entries agree on everything but the date.', icon: 'r_garrison_diary', rarity: 'uncommon', price: 85,
      tags: ['elite'], run: { garrisonDiary: 1 },
      text: 'Each elite fight you win leaves a lesson on the map: a piece may learn one of two abilities.',
      stack: { kind: 'add', line: n => `The Garrison Diary x${n}: ${n} lessons for each elite fight won.` },
      works: 'Elite fights.', against: 'A descent that avoids elites.',
      links: { with: [], against: [] } },
    /* ---------- The combo relics (js/combos.js, docs/COMBOS.md) ----------
     * The owner, 9 Dec 2026: "We want players to be able to combo, have huge turns where they move all of their pieces."
     * Sixteen of the eighteen became tactics (TACTICS below, docs/ENGINE_REWORK.md section 9.1); these two stay relics, the
     * exceptions that act on every move or every kill. `action: true` marks a relic whose rule is an extra action: the
     * draw weighs it up (C.ACTION_WEIGHT); `combo: true` one of these. */
    parade_mace: { name: 'The Parade Mace', lore: 'A silver-headed mace, spun and thrown at the head of the column. The whole regiment moves when it falls.', icon: 'r_parade_mace',
      rarity: 'legendary', price: 190, flag: 'paradeMace', combo: true, action: true, tags: ['tempo', 'swarm'], mods: { paradeMace: 1 },
      text: 'Every move you make is followed by a maneuver by another piece of yours. It goes on until you decline (Z).',
      stack: { kind: 'custom', max: 2, line: n => `The Parade Mace x${n}: every move you make is followed by a tactical action by another piece, until you decline.` },
      works: 'A large army.', against: 'An army of few pieces.', links: { with: [], against: [] } },
    butchers_bill: { name: 'The Butcher’s Bill', lore: 'The list of the dead after a battle, as the officers called it. This one is still being written.', icon: 'r_butchers_bill',
      rarity: 'legendary', price: 190, flag: 'butchersBill', combo: true, action: true, tags: ['tempo', 'attrition'], mods: { butchersBill: 1 },
      text: 'Every horror you destroy by attacking gives another piece of yours a tactical action. A kill it gives counts too.',
      stack: { kind: 'add', line: n => `The Butcher’s Bill x${n}: every horror you destroy by attacking gives ${n} tactical action${n === 1 ? '' : 's'} to other pieces.` },
      works: 'Strong attackers spread among the horrors.', against: 'Fights won by waiting.', links: { with: ['chain_of_command'], against: [] } },
  };
  /* ---------- Tactics (docs/ENGINE_REWORK.md section 4) ----------
   * The owner, 9 Dec 2026: "A tactic is like: If one of your 3s move: move another ... they're just like cards that
   * have prerequisites to be able to use." A tactic is a card you keep for the descent, in the HUD's row after your
   * relics (in a frame of its own: the owner, 10 Dec 2026, "We need to ensure tactics and relics are visually distinct
   * from one another"). It prints a prerequisite ("When ...") and an extra action, a maneuver or a tactical action,
   * given each time the prerequisite is met; its own action never sets it off again; using it never costs sanity.
   * run.tactics holds them, a copy repeated as relics are; each copy gives its own action (stack 'add').
   * Each is a flag of the group 'combo' (a base rule), its rule in js/combos.js under the flag's id (its mod), so a
   * tactic's mods are { <flag>: 1 } and its copies read through Engine.copies as a relic's do. The first sixteen were
   * the combo relics of 9 Dec 2026 (docs/COMBOS.md); a save that holds one holds the tactic (Run.sanitize).
   * build: the build it serves first (section 4.5): engine, champion, swarm, fortress, assassin, occultist. */
  const TACTICS = {
    relay_baton: { name: 'Relay', icon: 'r_relay_baton', rarity: 'common', flag: 'relayBaton', tags: ['tempo', 'swarm'], mods: { relayBaton: 1 }, build: 'engine',
      lore: 'Taught with a brass-capped baton at the garrison sports of 1869. It was dropped once, and the race was run again.',
      text: 'When your 2, 3 or 4 moves: another piece gets a maneuver.',
      stack: { kind: 'add', line: n => `Relay x${n}: when your 2, 3 or 4 moves, another piece gets ${n} maneuver${n === 1 ? '' : 's'}.` } },
    skirmish_drum: { name: 'Skirmish Line', icon: 'r_skirmish_drum', rarity: 'common', flag: 'skirmishDrum', tags: ['tempo', 'swarm'], mods: { skirmishDrum: 1 }, build: 'swarm',
      lore: 'The light drum of the men who go ahead of the line. It beats faster than a heart should.',
      text: 'When your 1 or 2 moves: another 1 or 2 gets a tactical action.',
      stack: { kind: 'add', line: n => `Skirmish Line x${n}: when your 1 or 2 moves, another 1 or 2 gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    seconds_card: { name: 'Second Blade', icon: 'r_seconds_card', rarity: 'common', flag: 'secondsCard', tags: ['tempo', 'probe'], mods: { secondsCard: 1 }, build: 'engine',
      lore: 'A calling card with one corner turned down: the second will stand in, should the first fall.',
      text: 'When an attack of yours loses or draws back: a piece beside that horror gets a tactical action.',
      stack: { kind: 'add', line: n => `Second Blade x${n}: when an attack of yours loses or draws back, a piece beside that horror gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    reveille_bugle: { name: 'Reveille', icon: 'r_reveille_bugle', rarity: 'common', flag: 'reveilleBugle', tags: ['tempo'], mods: { reveilleBugle: 1 }, build: 'swarm',
      lore: 'A dented bugle sounded the dawn for a regiment that marched down the stair. It still sounds it, below.',
      text: 'When a fight begins: each of your movers gets a maneuver, one after another (Z ends the march).',
      stack: { kind: 'add', line: n => `Reveille x${n}: on each of your first ${n} turn${n === 1 ? '' : 's'} of a fight, each of your movers gets a maneuver first.` } },
    regimental_fife: { name: 'Fall In', icon: 'r_regimental_fife', rarity: 'common', flag: 'regimentalFife', tags: ['tempo', 'fort'], mods: { regimentalFife: 1 }, build: 'swarm',
      lore: 'A boxwood fife with one hole stopped with wax. The tune it plays keeps the column closed up.',
      text: 'When a piece of yours moves without attacking: each piece that stood beside it gets a maneuver, one after another.',
      stack: { kind: 'add', line: n => `Fall In x${n}: the pieces beside a piece that moves each get a maneuver after it, ${n} march${n === 1 ? '' : 'es'} each time.` } },
    snare_flag: { name: 'Sound the Alarm', icon: 'r_snare_flag', rarity: 'common', flag: 'snareFlag', needs: 'traps', tags: ['trap', 'tempo'], mods: { snareFlag: 1 }, build: 'fortress',
      lore: 'A rag on a stick, planted where the snare was laid. Whoever sees it fall comes running.',
      text: 'When a trap of yours destroys a horror: a piece within two squares of it gets a tactical action (first thing next turn, if it was theirs).',
      stack: { kind: 'add', line: n => `Sound the Alarm x${n}: when a trap of yours destroys a horror, a piece within two squares of it gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    sabre_knot: { name: 'Follow Me In', icon: 'r_sabre_knot', rarity: 'uncommon', flag: 'sabreKnot', tags: ['tempo', 'elite'], mods: { sabreKnot: 1 }, build: 'champion',
      lore: 'A gold sword-knot cut from an officer’s hilt. Whoever wears it is expected to follow him in.',
      text: 'When your 6 or 7 destroys a horror: a lower rank gets a maneuver, then a tactical action.',
      stack: { kind: 'add', line: n => `Follow Me In x${n}: when your 6 or 7 destroys a horror, a lower rank gets ${n} maneuver${n === 1 ? '' : 's'}, each followed by a tactical action.` } },
    fencing_glove: { name: 'Riposte', icon: 'r_fencing_glove', rarity: 'uncommon', flag: 'fencingGlove', tags: ['tempo', 'fort'], mods: { fencingGlove: 1 }, build: 'fortress',
      lore: 'A padded glove, its palm worn through at the riposte.',
      text: 'When a horror attacks your 4 or 5 and falls: a lower rank within two squares gets a tactical action first thing next turn.',
      stack: { kind: 'add', line: n => `Riposte x${n}: when a horror attacks your 4 or 5 and falls, a lower rank within two squares gets ${n} tactical action${n === 1 ? '' : 's'} first thing next turn.` } },
    widows_pistol: { name: 'Avenge', icon: 'r_widows_pistol', rarity: 'uncommon', flag: 'widowsPistol', tags: ['tempo', 'attrition'], mods: { widowsPistol: 1 }, build: 'fortress',
      lore: 'A pepperbox small enough for a muff. Its owner carried it to every funeral and fired it once.',
      text: 'When a horror’s attack destroys a piece of yours: a piece beside that horror gets a tactical action first thing next turn.',
      stack: { kind: 'add', line: n => `Avenge x${n}: when a horror’s attack destroys a piece of yours, a piece beside it gets ${n} tactical action${n === 1 ? '' : 's'} first thing next turn.` } },
    cutlers_whetstone: { name: 'Press the Attack', icon: 'r_cutlers_whetstone', rarity: 'uncommon', flag: 'cutlersWhetstone', tags: ['tempo', 'elite'], mods: { cutlersWhetstone: 1 }, build: 'champion',
      lore: 'A grey stone worn into a saddle. The cutler said a blade on it never needed a second stroke.',
      text: 'When your 5 destroys a horror: it gets a tactical action, and another after each attack it wins with it.',
      stack: { kind: 'add', line: n => `Press the Attack x${n}: when your 5 destroys a horror, it gets ${n} tactical action${n === 1 ? '' : 's'}, and another after each attack it wins with one.` } },
    giants_tooth: { name: 'Giant-Killer', icon: 'r_giants_tooth', rarity: 'uncommon', flag: 'giantsTooth', tags: ['tempo', 'flank'], mods: { giantsTooth: 1 }, build: 'assassin',
      lore: 'A tooth the length of a hand, kept in a jeweller’s case. The jeweller would not say what it was pulled from.',
      text: 'When a piece of yours destroys a higher rank (a striking 1 counts): every other mover gets a maneuver, one after another.',
      stack: { kind: 'add', line: n => `Giant-Killer x${n}: when a piece of yours destroys a higher rank, every other mover gets a maneuver, ${n} march${n === 1 ? '' : 'es'} each time.` } },
    rearguard_flask: { name: 'Rearguard', icon: 'r_rearguard_flask', rarity: 'uncommon', flag: 'rearguardFlask', tags: ['tempo', 'attrition'], mods: { rearguardFlask: 1 }, build: 'champion',
      lore: 'A dented flask, still half full. The last men out always find it in a coat that is not theirs.',
      text: 'When your turn begins and six or fewer of your movers stand: a piece gets a tactical action.',
      stack: { kind: 'add', line: n => `Rearguard x${n}: when your turn begins with six movers or fewer, ${n === 1 ? 'a piece gets' : `${n} pieces each get`} a tactical action.` } },
    metronome: { name: 'Cadence', icon: 'r_metronome', rarity: 'rare', flag: 'metronome', tags: ['tempo'], mods: { metronome: 1 }, build: 'engine',
      lore: 'A metronome in a walnut case. Set it ticking and the room keeps step with it.',
      text: 'When you make your second attack of a turn, and every second one after: another piece gets a tactical action.',
      stack: { kind: 'add', line: n => `Cadence x${n}: every second attack in a turn gives ${n} tactical action${n === 1 ? '' : 's'} to other pieces.` } },
    gilded_finial: { name: 'Rally to the Colours', icon: 'r_gilded_finial', rarity: 'rare', flag: 'gildedFinial', tags: ['tempo', 'elite'], mods: { gildedFinial: 1 }, build: 'champion',
      lore: 'The brass spearhead from the top of a colour pole. The colour is gone; the men still close up around it.',
      text: 'When your 7 destroys a horror: each piece within two squares of it gets a tactical action, one after another.',
      stack: { kind: 'add', line: n => `Rally to the Colours x${n}: when your 7 destroys a horror, each piece within two squares of it gets a tactical action, ${n} march${n === 1 ? '' : 'es'} each time.` } },
    domino_box: { name: 'Dominoes', icon: 'r_domino_box', rarity: 'rare', flag: 'dominoBox', tags: ['tempo', 'elite'], mods: { dominoBox: 1 }, build: 'engine',
      lore: 'A box of bone dominoes, one tile missing. Stood on end in a row, they have never failed to fall.',
      text: 'When a piece of yours destroys a horror: the next rank down gets a tactical action; if it destroys one too, the next rank after it, and so on.',
      stack: { kind: 'add', line: n => `Dominoes x${n}: each kill starts ${n} row${n === 1 ? '' : 's'} of dominoes, each kill giving the next rank down a tactical action.` } },
    double_struck_medal: { name: 'Follow Through', icon: 'r_double_struck_medal', rarity: 'rare', flag: 'doubleStruck', tags: ['tempo'], mods: { doubleStruck: 1 }, build: 'engine',
      lore: 'A campaign medal struck twice by the mint, every letter doubled. Nobody sent it back.',
      text: 'When a piece of yours takes an extra action (not one this gave): another piece gets a tactical action.',
      stack: { kind: 'add', line: n => `Follow Through x${n}: every extra action you take is followed by ${n} tactical action${n === 1 ? '' : 's'} by another piece.` } },

    // The expeditions' starting tactics (docs/ENGINE_REWORK.md section 11): each expedition sets out with its own, and
    // only it is dealt more copies (party). The Watch's is Sound the Alarm, above.
    close_order: { name: 'Close Order', icon: 'r_shield_wall', rarity: 'common', flag: 'closeOrder', party: 'grandarmy', tags: ['tempo', 'swarm'], mods: { closeOrder: 1 }, build: 'swarm',
      lore: 'From the Post’s drill-book of 1868: no man more than an arm’s length from the next.',
      text: 'When a piece of yours takes a maneuver to a square beside another of yours: another piece gets a maneuver.',
      stack: { kind: 'add', line: n => `Close Order x${n}: when a piece of yours takes a maneuver to a square beside another of yours, another piece gets ${n} maneuver${n === 1 ? '' : 's'}.` } },
    into_gallery: { name: 'Into the Gallery', icon: 'r_endless_pick', rarity: 'common', flag: 'intoGallery', party: 'dig', tags: ['tempo', 'flank'], mods: { intoGallery: 1 }, build: 'assassin',
      lore: 'The Society’s navvies called every new cut a gallery, though nothing was ever hung in one.',
      text: 'When a piece of yours comes out of a tunnel: it gets a tactical action.',
      stack: { kind: 'add', line: n => `Into the Gallery x${n}: when a piece of yours comes out of a tunnel, it gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    slip_away: { name: 'Slip Away', icon: 'r_dagger', rarity: 'common', flag: 'slipAway', party: 'burglars', tags: ['tempo', 'flank'], mods: { slipAway: 1 }, build: 'assassin',
      lore: 'Chalked inside the door of the Crew’s van: in, done, gone.',
      text: 'When a piece of yours destroys a horror by attacking from behind: it gets a tactical action.',
      stack: { kind: 'add', line: n => `Slip Away x${n}: when a piece of yours destroys a horror by attacking from behind, it gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    tide_returns: { name: 'The Tide Returns', icon: 'r_open_graves', rarity: 'common', flag: 'tideReturns', party: 'order', tags: ['tempo', 'attrition'], mods: { tideReturns: 1 }, build: 'engine',
      lore: 'The Order counts no one lost who has not been lost twice.',
      text: 'When a piece of yours stands up again: it gets a tactical action.',
      stack: { kind: 'add', line: n => `The Tide Returns x${n}: when a piece of yours stands up again, it gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    run_them_down: { name: 'Run Them Down', icon: 'r_gnawed_whistle', rarity: 'common', flag: 'runThemDown', party: 'kennel', tags: ['tempo', 'swarm'], mods: { runThemDown: 1 }, build: 'swarm',
      lore: 'The ratcatcher never whistles twice. One dog runs, and the rest run after it.',
      text: 'When a dog of yours takes a maneuver: another dog gets a maneuver.',
      stack: { kind: 'add', line: n => `Run Them Down x${n}: when a dog of yours takes a maneuver, another dog gets ${n} maneuver${n === 1 ? '' : 's'}.` } },
    orderlies: { name: 'Orderlies', icon: 'r_leather_restraints', rarity: 'common', flag: 'orderlies', party: 'asylum', tags: ['tempo', 'fort'], mods: { orderlies: 1 }, build: 'fortress',
      lore: 'Two attendants to every patient: the Asylum’s first rule, and the only one it kept.',
      text: 'When a piece of yours holds a horror down: it gets a tactical action.',
      stack: { kind: 'add', line: n => `Orderlies x${n}: when a piece of yours holds a horror down, it gets ${n} tactical action${n === 1 ? '' : 's'}.` } },
    open_throttle: { name: 'Open the Throttle', icon: 'r_great_locomotive', rarity: 'common', flag: 'openThrottle', party: 'works', tags: ['tempo', 'elite'], mods: { openThrottle: 1 }, build: 'champion',
      lore: 'The Works’ engines are slow to wake, and slower to stop.',
      text: 'When an engine of yours at full steam destroys a horror by attacking: go again. Once a fight.',
      stack: { kind: 'add', line: n => `Open the Throttle x${n}: when an engine of yours at full steam destroys a horror by attacking, go again; ${n} times a fight.` } },
  };
  for (const [id, T] of Object.entries(TACTICS)) { T.id = id; T.tactic = true; T.action = true; T.combo = true; }
  /* Relics taken out of the game (docs/ROGUELIKE.md 5): a save that still holds one loses it on load and is paid its
   * price in silver (Run.sanitize). Their rules stay as engine mods for the masters' doctrines (warlordTies: the
   * Unpicker and the Mare; tomeWarded is kept for Salt Circle). */
  /* The owner, 9 Dec 2026, asked that relics "redundant, not fun, or boring" go: the passive silver and sanity trickles
   * that change nothing in a fight went with the action-economy pass (docs/COMBOS.md section 5). Held in a save, each is
   * paid back at its price. The owner brought six back the same day for the Burglars' and the Order's builds: the
   * Dissection Notebook, the Eye-Struck Penny, the Shipping Office Articles, the Subscribers' Book, the Sword-Cane and
   * Inspector Hale's Reward (now 10 silver). */
  const RETIRED_RELICS = { revolver: { name: 'Service Revolver', price: 60 }, salt: { name: 'Salt Line', price: 50 },
    letters_of_credit: { name: 'Letters of Credit from the Harbor Bank', price: 120 }, spare_wick: { name: 'The Lamplighter’s Spare Wick', price: 60 },
    counterseal: { name: 'The Counterseal of St. Wren’s Parish', price: 120 }, orders_never_delivered: { name: 'The Unopened Dispatch Case', price: 55 },
    narrow_defeat: { name: 'The Second-Prize Rosette', price: 55 }, familiar_face: { name: 'The Water Street Plates', price: 120 } };
  /* The evolutions (docs/RELIC_CATALOG.md, Evolutions): each base relic and its branches, in the order a card shows them.
   * The Quarrymen’s Dynamite’s two come first and are offered as they always were; the rest are flagged (js/run.js evolutionCard). */
  const EVOLUTIONS = {
    silver_dagger: ['red_fuse', 'black_powder'],
    mercy_ledger: ['book_of_pardons', 'book_of_cowards'],
    tripwire: ['listening_wire', 'wiremans_purse'],
    conscription: ['peoples_muster', 'chosen_muster'],
    engineers_kit: ['wandering_bastion', 'iron_bastion'],
    // Part E2. The Broken Spring's are the Works' alone (their records' party).
    funeral_bell: ['toll_of_returning', 'march_of_dead'],
    broken_spring: ['divided_current', 'central_furnace'],
    duelists_purse: ['gilded_duel', 'masters_duel'],
    twin_graves: ['silent_graves', 'open_graves'],
  };
  // What a relic's card calls it.
  const RARITY_WORD = { rare: 'Rare relic', uncommon: 'Uncommon relic', legendary: 'Legendary relic', provision: 'Provision' };
  const relicKind = r => RARITY_WORD[r.rarity] || 'Relic';
  /* What of yours a relic's "Works with" and "Works against" lines mean (its links), by name: `held` is
   * { relics, quirks, types, party }. Returns { with: [names], against: [names] }, and replaces: the Standing Order
   * of yours it would replace. */
  function relicLinks(id, held) {
    const R = RELICS[id], out = { with: [], against: [], replaces: null };
    if (!R) return out;
    held = held || {};
    const has = tok => {
      const [k, v] = tok.indexOf(':') > 0 ? tok.split(':') : ['r', tok];
      if (k === 'r') return (held.relics || []).indexOf(v) >= 0 && RELICS[v] ? RELICS[v].name : null;
      const a = w => (/^[AEIOU]/.test(w) ? 'an ' : 'a ') + w;
      if (k === 'q') return (held.quirks || []).indexOf(v) >= 0 && QUIRKS[v] ? `${a(QUIRKS[v].name)} piece` : null;
      if (k === 'u') { const n = (held.types || []).filter(t => t === v).length; return n ? (n === 1 ? a(NAMES.player[v]) : n + ' ' + plural('player', v)) : null; }
      if (k === 'p') return held.party === v && STARTS[v] ? `your doctrine, ${STARTS[v].doctrine.name}` : null;
      return null;
    };
    const L = R.links || {};
    for (const side of ['with', 'against']) for (const tok of L[side] || []) { const n = has(tok); if (n && tok !== id) out[side].push(n); }
    if (R.order) { const o = (held.relics || []).find(h => h !== id && RELICS[h] && RELICS[h].order); if (o) out.replaces = RELICS[o].name; }
    return out;
  }

  /* ---------- Copies (docs/STACKING.md 3) ----------
   * run.relics is a list in which a relic may repeat. relicCounts groups it ({ id: copies }, in the order first taken);
   * the Twin Glass counts every other relic 2 to the Glasses held times, and the Copying Press every ability on your
   * pieces 2 to its own effective count (it is a relic, so the Glass doubles it). Every factor is computed as
   * 2 ** min(20, k) and every product clamped to Engine.MANY, so nothing reaches Infinity. */
  const GLASS = 'twin_glass', PRESS = 'copying_press';
  const MANY = Engine.MANY;
  const clampMany = n => (n > MANY ? MANY : n);
  const factor = k => 2 ** Math.min(20, Math.max(0, k));
  // Each offer's weight is multiplied by STACK_FADE for every copy held (a relic, a provision, or an ability on the same piece).
  const STACK_FADE = 0.8;
  // A relic whose rule is an extra action (`action: true`: the combo relics, docs/COMBOS.md, and the older ones that give
  // moves) weighs this much in every relic draw, against 1 for the rest (the owner, 9 Dec 2026: "make them come earlier").
  const ACTION_WEIGHT = 2;
  /* Tactics' rarities and each floor's odds for a tactic card (docs/ENGINE_REWORK.md section 4.4: rarity widens, it
   * doesn't inflate; no legendary tactics yet). An elite's card reads a row down, a master's two (a rarity up). */
  const TACTIC_RARITIES = ['common', 'uncommon', 'rare'];
  const TACTIC_ODDS = [[70, 26, 4], [60, 32, 8], [50, 36, 14], [42, 38, 20], [36, 40, 24], [30, 40, 30], [24, 40, 36], [20, 40, 40]];
  /* A tactic's price in the shops (docs/ENGINE_REWORK.md section 8): one on the Antiquary's shelf for silver (the
   * Burglars' discount applies), one on the Reading Room's for sanity, a point more from Floor IV (deep), as rites and
   * mutations cost. */
  const TACTIC_PRICE = { silver: { common: 35, uncommon: 55, rare: 80 }, sanity: { common: 4, uncommon: 6, rare: 9 }, deep: 1 };
  function relicCounts(ids) {
    const out = {};
    for (const id of ids || []) out[id] = (out[id] || 0) + 1;
    return out;
  }
  function relicCount(ids, id) { let n = 0; for (const x of ids || []) if (x === id) n++; return n; }
  function relicMult(ids) { return clampMany(factor(relicCount(ids, GLASS))); }
  /* A relic's effective count: copies held times the Glass's factor (the Glass itself is never doubled). The catalog's
   * Museum’s Bell Jar adds one for every three copies held, and its Regimental History’s Last Page doubles (docs/RELIC_CATALOG.md, batch
   * G2): both count the copies held, never an effective count, and neither touches the multipliers (MULTIPLIERS), so
   * nothing multiplies itself. flags (a run's): either one gives nothing while its own flag is off; without flags (a
   * fight set up by hand) both play, as every relic named does. */
  const MUSEUM = 'museum_one_object', LAST_PAGE = 'last_page', MULTIPLIERS = [GLASS, PRESS, MUSEUM, LAST_PAGE];
  const flagOn = (flags, id) => !flags || !RELICS[id] || !RELICS[id].flag || !!flags[RELICS[id].flag];
  function effCount(ids, id, flags) {
    const n = relicCount(ids, id);
    if (id === GLASS) return n;
    if (!n || MULTIPLIERS.indexOf(id) >= 0) return clampMany(n * relicMult(ids));
    const museum = flagOn(flags, MUSEUM) ? relicCount(ids, MUSEUM) : 0, page = flagOn(flags, LAST_PAGE) ? relicCount(ids, LAST_PAGE) : 0;
    const k = n + museum * Math.floor(n / 3);
    return clampMany(clampMany(k * relicMult(ids)) * factor(page));
  }
  function abilityMult(ids) { return clampMany(factor(effCount(ids, PRESS))); }
  // A stack declaration's max for an item (an ability's may depend on the piece's type), or null.
  function stackMax(rec, type) {
    const m = rec && rec.stack && rec.stack.max;
    return typeof m === 'function' ? (type ? m(type) : null) : m == null ? null : m;
  }
  /* The run's mods and run flags from the party doctrine (added once, never doubled) and the relics, each relic's
   * values added as many times as its effective count (a `true` counts 1 a copy; a key in its stack.flags stays a
   * switch). Writes mods.relicMult and mods.abilityMult, both public. */
  /* What the relics held do. flags: the run's flags (Run.effects passes them; every one is a base rule, on unless a test
   * names it off): a relic with a flag of its own (the revised catalog) gives nothing while that flag is off. Without flags (a fight set up by hand, the bots'
   * sweeps) every relic named plays. */
  /* tactics (docs/ENGINE_REWORK.md section 4): run.tactics, each copy adding its mods once (no doubler doubles a
   * tactic), and none while its flag is off. */
  function relicEffects(ids, partyId, flags, tactics) {
    const mods = {}, run = {};
    // partyId: an expedition's id, or its record as a descent plays it (startOf: a variant laid over it).
    const P = partyId && (typeof partyId === 'object' ? partyId : STARTS[partyId]);
    if (P) {
      for (const [k, v] of Object.entries(P.mods || {})) mods[k] = typeof v === 'number' ? (mods[k] || 0) + v : v;
      for (const [k, v] of Object.entries(P.run || {})) run[k] = typeof v === 'number' ? (run[k] || 0) + v : v;
    }
    const num = x => (x === true ? 1 : typeof x === 'number' ? x : 0);
    const add = (into, vals, n, flags) => {
      for (const [k, v] of Object.entries(vals || {})) {
        if (flags.indexOf(k) >= 0 || (typeof v !== 'number' && v !== true)) into[k] = v;
        else into[k] = clampMany(num(into[k]) + clampMany(num(v) * n));
      }
    };
    for (const [id, held] of Object.entries(relicCounts(ids))) {
      const R = RELICS[id];
      if (!R || !held || (R.flag && flags && !flags[R.flag])) continue;
      const n = effCount(ids, id, flags), keep = (R.stack && R.stack.flags) || [];
      add(mods, R.mods, n, keep);
      add(run, R.run, n, keep);
    }
    for (const [id, held] of Object.entries(relicCounts(tactics))) {
      const T = TACTICS[id];
      if (!T || !held || (T.flag && flags && !flags[T.flag])) continue;
      add(mods, T.mods, held, []);
    }
    mods.relicMult = relicMult(ids || []);
    mods.abilityMult = abilityMult(ids || []);
    return { mods, run };
  }

  /* ---------- Numbers ---------- */
  // How dreadful each horror is to look upon (Wrenhaven's own 'horror' figures).
  const DREAD = { captain: 5, warlord: 4, colonel: 4, major: 4, sapper: 4, martyr: 3, assassin: 3, seer: 3, runner: 3, mine: 3, banner: 0 };
  // rest: a rest site's night; bossWin: a fallen master (10 until the variety pass bot stage, 5 since: HANDOFF.md); eye: an Eye's sighting; retrain: a sideways change at a rest site;
  // steel: Steel's price on Floors I-VI (Nerve, docs/VARIETY.md item 3); shaken: under this share of the limit, one
  // of your pieces starts every fight shown. A new floor raises the limit by maxPerFloor and restores nothing.
  // dispatch and turnedEye (roguelike pass 6): the price of each reveal by the Missing Courier’s Dispatch and of each sight of a turned
  // Eye, paid as Steel's is (not waived by the Leaf or Smelling Salts) and felt by the grief masters.
  // The sanity pass (docs/SANITY.md 3.5; every number a first guess, a lever): toll, a fall's price by printed kind (a 1
  // or 2 stays at or below the cheapest priced reveal, so attacking stays the cheapest way to learn); tollHalf, animals
  // and machines (STARTS[id].animals, .machines), rounded down; rout, added to each fall past ceil(field/4) and past
  // ceil(field/2) (never a trap's); rollCall, a won fight with no fall, or no more than a quarter; stare, each open Eye
  // (or shown Cyclops) a turn of yours ends beside; listener, added to each fall for each Listener of theirs standing;
  // wake, a master's waking by floor; bossSleep, a master destroyed before it woke (bossWin awake, or one with no wake);
  // maxSteady, the limit's rise after a floor with no rout (maxPerFloor after a routed one); lucid and lucidMin, the
  // Lucid line (a share of the limit, and never under this much); brokenShown, pieces face up in a fight begun at zero.
  // Reading Room prices and the two prices of each rite (docs/SANITY.md 7).
  const READING = { reroll: 2, deep: 1, hours: 10 };
  /* The Reading Rooms (docs/OCCULT_OVERHAUL.md, Milestone 2): half the rooms on a map are plain (a rite, a mutation or
   * the Changed, and a wildcard); the other half lean one way, named on the map. shelves: the room's own two, before
   * its wildcard. One shop, four leanings: the stock, the prices and the rerolls are the Reading Room's. */
  const READING_ROOMS = {
    anatomist: { name: 'Anatomist’s Chamber', text: 'Mutations and the Changed, paid in sanity.', shelves: ['mutation', 'changed'] },
    archive: { name: 'Forbidden Archive', text: 'Forbidden lore and rites, paid in sanity.', shelves: ['lore', 'rite'] },
    lectern: { name: 'Chained Lectern', text: 'Two shelves of rites, paid in sanity.', shelves: ['rite', 'rite'] },
    bargains: { name: 'Chamber of Bargains', text: 'Pacts and bargains with the floor’s master.', shelves: ['pact', 'bargain'] },
  };
  // A Changed recruit's price: its printed rank, and each mutation and ability past the first one of each.
  const changedPrice = rec => Math.round(CHANGED.base + CHANGED.perRank * (I_(rec.type).rank || 0) +
    CHANGED.perMutation * Math.max(0, rec.quirks.filter(q => MUTATIONS[q]).length - 1 - (rec.lineage || 0)) +
    CHANGED.perAbility * Math.max(0, rec.quirks.filter(q => !MUTATIONS[q]).length - 1));
  const WITNESS_PAGE = {
    name: 'The Witness Page', stake: 6,
    text: 'Take the rite now. Recover your stake if your witness attacks and is still standing when you win the next fight.',
    stack: { kind: 'add', line: n => `The Witness Page x${n}: each pledge has its own stake and witness.` },
  };
  const RITES = {
    lateHour: { name: 'The Late Hour', buy: 2, read: 3, kind: 'free', icon: 'i_rite_hour', text: "The tide waits for two additional losses before revealing either book." },
    misplacedBook: { name: 'The Misplaced Book', buy: 3, read: 4, kind: 'free', icon: 'i_rite_book', text: 'Once a fight: your book, unmoved and hidden, trades places with another unmoved hidden piece of yours.' },
    clearedAisle: { name: 'The Cleared Aisle', buy: 3, read: 3, kind: 'deploy', icon: 'i_rite_aisle', text: 'Read at placement. The horrors set up again with no traps in their front row.' },
    quietMind: { name: 'The Quiet Mind', buy: 4, read: 6, kind: 'free', icon: 'i_rite_quiet', text: 'Your falls pay no toll this fight. The rout, the Listeners and a mutation’s grief still charge.' },
    trueName: { name: 'The True Name', buy: 4, read: 5, kind: 'attack', icon: 'i_rite_name', text: 'Name a rank or trap. When you attack a hidden horror other than their book, a right guess destroys it outright. A wrong guess costs your attacker.' },
    exchangedFaces: { name: 'Exchanged Faces', buy: 3, read: 3, kind: 'free', icon: 'i_rite_faces', text: 'The horrors learn one of your hidden pieces, never your book or a Lidless one. You learn a hidden horror outside their back row.' },
    // The rites that buy an action (the flag riteActions, js/expansions.js): never offered without it.
    hastenedStep: { name: 'The Hastened Step', buy: 3, read: 2, kind: 'free', icon: 'i_rite_hour', flag: 'riteActions', text: 'Name a piece on the board: it keeps a maneuver for later in the fight.' },
    drawnBlade: { name: 'The Drawn Blade', buy: 4, read: 3, kind: 'free', icon: 'i_rite_name', flag: 'riteActions', text: 'Name a piece on the board: it keeps a tactical action for later in the fight.' },
    openedEye: { name: 'The Opened Eye', buy: 3, read: 2, kind: 'free', icon: 'i_rite_faces', flag: 'riteActions', text: 'Name a piece on the board: it keeps a Recon for later in the fight (it compares itself with a hidden horror beside it).' },
    /* The occult overhaul, Milestone 4 (docs/OCCULT_OVERHAUL.md section 6; js/rites.js): rites of three grades. An
     * ordinary rite is found from Floor I, a developed one from Floor II, a forbidden one from Floor III. */
    emptyGrave: { name: 'The Empty Grave', buy: 5, read: 6, kind: 'free', icon: 'i_rite_grave', text: 'A fallen piece of yours stands up again, face down, on your rows.' },
    borrowedStep: { name: 'The Borrowed Step', buy: 3, read: 3, kind: 'free', icon: 'i_rite_step', text: 'Name a piece on the board: it keeps a maneuver for later in the fight.' },
    unwrittenRank: { name: 'The Unwritten Rank', buy: 3, read: 4, kind: 'free', icon: 'i_rite_rank', text: 'Name a piece on the board: its next attack is fought two ranks higher.' },
    borrowedFace: { name: 'The Borrowed Face', buy: 3, read: 4, kind: 'free', icon: 'i_rite_faces', text: 'A revealed piece of yours is hidden again, and the horrors forget what they knew of it.' },
    severedThread: { name: 'The Severed Thread', buy: 2, read: 2, kind: 'free', icon: 'i_rite_thread', text: 'Two pieces of yours side by side trade squares, free of the turn’s move. Both are seen to move.' },
    witnessBelow: { name: 'The Witness Below', buy: 2, read: 3, kind: 'attack', icon: 'i_rite_name', text: 'Name a rank. Your next attack on a hidden horror (not their book) tells you if you were right: a right guess returns what you paid and 2 sanity more.' },
    warpedAisle: { name: 'The Warped Aisle', buy: 2, read: 3, kind: 'free', icon: 'i_rite_aisle', text: 'Name a piece on the board: once this fight, it may step across one square of water or wall to the empty square beyond.' },
    teethBeneath: { name: 'The Teeth Beneath', buy: 3, read: 3, kind: 'free', icon: 'i_rite_teeth', text: 'Name a trap of yours: it keeps two maneuvers for later in the fight.' },
    finalOffering: { name: 'The Final Offering', buy: 4, read: 3, kind: 'free', icon: 'i_rite_offering', grade: 'developed', text: 'Give up one piece on the board: another piece’s next attack is fought higher by the given piece’s rank. The fall is paid as any fall.' },
    summoning: { name: 'The Summoning', buy: 4, read: 5, kind: 'free', icon: 'i_rite_summon', grade: 'developed', text: 'A piece of your roster who is not in this fight enters on your back row.' },
    stolenSecond: { name: 'The Stolen Second', buy: 5, read: 5, kind: 'free', icon: 'i_rite_hour', grade: 'developed', text: 'Name a piece on the board: it keeps a tactical action for later in the fight.' },
    unfinishedGesture: { name: 'The Unfinished Gesture', buy: 4, read: 4, kind: 'free', icon: 'i_rite_gesture', grade: 'developed', text: 'Name a piece on the board: when its next attack wins, it gets another tactical action.' },
    borrowedEye: { name: 'The Borrowed Eye', buy: 4, read: 4, kind: 'free', icon: 'i_rite_eye', grade: 'developed', text: 'Name a piece on the board: it keeps two Recons for later in the fight, each at a different horror.' },
    procession: { name: 'The Procession of the Dead', buy: 4, read: 4, kind: 'free', icon: 'i_rite_grave', grade: 'developed', text: 'For the rest of this turn, each piece of yours that stands up again keeps a maneuver for this turn.' },
    circleOfAsh: { name: 'The Circle of Ash', buy: 4, read: 5, kind: 'free', icon: 'i_rite_ash', grade: 'developed', text: 'Name a piece on the board: it and your pieces beside it are warded until your next turn ends. No 1 striking first destroys a warded piece, and no martyr takes one with it.' },
    unholyMuster: { name: 'The Unholy Muster', buy: 8, read: 10, kind: 'free', icon: 'i_rite_muster', grade: 'forbidden', text: 'Up to three fallen pieces of yours with a mutation stand up again, face down, on your rows: the highest ranks first.' },
    hourWithoutEnd: { name: 'The Hour Without End', buy: 7, read: 8, kind: 'free', icon: 'i_rite_hour', grade: 'forbidden', text: 'Go again: another turn’s two actions, this turn, by any pieces.' },
    namelessPursuit: { name: 'The Nameless Pursuit', buy: 6, read: 6, kind: 'free', icon: 'i_rite_pursuit', grade: 'forbidden', text: 'Name a piece on the board: it is revealed, and keeps a maneuver followed by a tactical action, for later in the fight.' },
    unnaturalHost: { name: 'The Unnatural Host', buy: 6, read: 6, kind: 'free', icon: 'i_rite_host', grade: 'forbidden', text: 'Two revealed 1s of the host stand up on your rows for this fight only. They are never pieces of your roster.' },
    // The accessions (docs/ACCESSIONS.md; js/rites.js): each sealed until its deed is done.
    thinnedVeil: { name: 'The Thinned Veil', buy: 3, read: 3, kind: 'deploy', icon: 'i_rite_veil', text: 'Read at placement. As the fight begins, the two pieces of your front row nearest its centre step out onto the row ahead where it is open: never a runner, a trap or your book. Each reading again: one piece more.' },
    vigilsFrost: { name: 'The Vigil’s Frost', buy: 4, read: 5, kind: 'free', icon: 'i_rite_frost', grade: 'developed', text: 'A rank of theirs is drawn at random and named: its horrors cannot move or attack until two more horrors have fallen. They still defend. Read again: another rank, never all of them.' },
    climbersRope: { name: 'The Climber’s Rope', buy: 6, read: 8, kind: 'free', icon: 'i_rite_rope', grade: 'forbidden', text: 'When half the horrors of their host that move have fallen, their book is revealed. Read again: a quarter sooner.' },
    spentDream: { name: 'The Spent Dream', buy: 7, read: 9, kind: 'free', icon: 'i_rite_dream', grade: 'forbidden', text: 'After every 3 falls of yours from now, their highest revealed horror of rank 5 or more falls (among equals, the one nearest your back row, then the leftmost). Read again: one fall sooner, never under 1.' },
    headlessHost: { name: 'The Headless Host', buy: 6, read: 7, kind: 'free', icon: 'i_rite_headless', grade: 'forbidden', text: 'From now, when every horror of their host’s highest rank has fallen, you win as their turn ends.' },
  };
  /* The developed forms of the six first rites (docs/OCCULT_OVERHAUL.md section 6): Inscribed (form 1) and Forbidden
   * (form 2, from Floor III). Each form keeps the rite's whole effect and its risk, and adds its line. */
  const RITE_FORMS = {
    trueName: { 1: 'A right guess gives your surviving attacker a maneuver.', 2: 'A right guess also reveals each hidden horror that moves beside your attacker.' },
    clearedAisle: { 1: 'A 3 of yours keeps a maneuver for your first turn.', 2: 'That 3 also keeps a tactical action for later in the fight.' },
    misplacedBook: { 1: 'The strongest piece of yours beside your book’s new square keeps a maneuver for this turn.' },
    quietMind: { 1: 'The rout and the Listeners charge 1 less, once this fight.', 2: 'One mutation’s grief is also forgiven this fight.' },
    exchangedFaces: { 1: 'You keep a Recon for any piece of yours, for later in the fight.', 2: 'You also learn whether each hidden horror beside the revealed one outranks it.' },
    lateHour: { 1: 'When the tide first turns, you keep a maneuver for any piece of yours, for that turn.', 2: 'The tide waits for three additional losses instead of two.' },
  };
  const RITE_FORM_NAMES = { 1: 'Inscribed', 2: 'Forbidden' };
  // A form's extra purchase price in the Reading Room, in sanity.
  const RITE_FORM_PRICE = { 1: 3, 2: 6 };
  /* Each rite's classification (the brief's section 13; docs/OCCULT_OVERHAUL.md section 6): when it is read (in battle,
   * or at placement), whether it waits on an attack, what action it keeps (none, or an Act, a Move, a Step, a Strike,
   * an Advance, a Recon), what it leaves in play, what it names and how long it lasts. Every rite is a free supernatural
   * act: it spends none of the turn's moves, and each reading is one of the fight's readings (mods.rite), whatever it
   * keeps: a kept action never reads another rite. */
  const RITE_CLASS = {
    lateHour: ['battle', false, null, 'the tide waits', 'nothing', 'the fight'],
    misplacedBook: ['battle', false, null, null, 'your book and an unmoved hidden piece', 'at once'],
    clearedAisle: ['deploy', false, null, null, 'nothing', 'at once'],
    quietMind: ['battle', false, null, 'falls pay no toll', 'nothing', 'the fight'],
    trueName: ['battle', true, null, 'a name waits', 'a rank or a trap', 'the next attack on a hidden horror'],
    exchangedFaces: ['battle', false, null, null, 'a hidden horror outside their back row', 'at once'],
    hastenedStep: ['battle', false, 'Step', null, 'a piece on the board', 'the fight'],
    drawnBlade: ['battle', false, 'Strike', null, 'a piece on the board', 'the fight'],
    openedEye: ['battle', false, 'Recon', null, 'a piece on the board', 'the fight'],
    emptyGrave: ['battle', false, null, null, 'a fallen piece', 'at once'],
    borrowedStep: ['battle', false, 'Move', null, 'a piece on the board', 'the fight'],
    unwrittenRank: ['battle', false, null, 'a rank waits', 'a piece on the board', 'its next attack'],
    borrowedFace: ['battle', false, null, null, 'a revealed piece', 'at once'],
    severedThread: ['battle', false, null, null, 'two pieces side by side', 'at once'],
    witnessBelow: ['battle', true, null, 'a name waits', 'a rank', 'the next attack on a hidden horror'],
    warpedAisle: ['battle', false, null, 'a crossing waits', 'a piece on the board', 'the fight'],
    teethBeneath: ['battle', false, 'Step', null, 'a trap on the board', 'the fight'],
    finalOffering: ['battle', false, null, 'a rank waits', 'a piece given, and one lifted', 'the lifted piece’s next attack'],
    summoning: ['battle', false, null, null, 'a piece of the roster not fielded', 'at once'],
    stolenSecond: ['battle', false, 'Act', null, 'a piece on the board', 'the fight'],
    unfinishedGesture: ['battle', false, 'Strike', 'a gesture waits', 'a piece on the board', 'its next attack'],
    borrowedEye: ['battle', false, 'Recon', null, 'a piece on the board', 'the fight'],
    procession: ['battle', false, 'Step', 'the dead walk', 'nothing', 'this turn'],
    circleOfAsh: ['battle', false, null, 'a ward', 'a piece on the board and those beside it', 'to the end of your next turn'],
    unholyMuster: ['battle', false, null, null, 'nothing (the three highest fallen with a mutation)', 'at once'],
    hourWithoutEnd: ['battle', false, 'Go again', null, 'nothing (any pieces)', 'this turn'],
    namelessPursuit: ['battle', false, 'Advance', null, 'a piece on the board', 'the fight'],
    unnaturalHost: ['battle', false, null, 'two fresh 1s', 'nothing', 'the fight'],
    thinnedVeil: ['deploy', false, null, null, 'nothing (your front row nearest its centre)', 'at once'],
    vigilsFrost: ['battle', false, null, 'a rank frozen', 'nothing (a rank drawn at random)', 'until two more horrors fall'],
    climbersRope: ['battle', false, null, 'the rope waits', 'nothing', 'the fight'],
    spentDream: ['battle', false, null, 'the dream counts', 'nothing', 'the fight'],
    headlessHost: ['battle', false, null, 'a way to win', 'nothing', 'the fight'],
  };
  const RITE_GRADE_FLOOR = { ordinary: 1, developed: 2, forbidden: 3 };
  // The copperplate print each rite shows (js/skin.js draws the six first rites'): a later rite shows its kin's.
  const PRINT_KIN = { hastenedStep: 'lateHour', drawnBlade: 'trueName', openedEye: 'exchangedFaces', emptyGrave: 'quietMind', borrowedStep: 'clearedAisle',
    unwrittenRank: 'trueName', borrowedFace: 'exchangedFaces', severedThread: 'misplacedBook', witnessBelow: 'trueName', warpedAisle: 'clearedAisle',
    teethBeneath: 'clearedAisle', finalOffering: 'trueName', summoning: 'misplacedBook', stolenSecond: 'lateHour', unfinishedGesture: 'trueName',
    borrowedEye: 'exchangedFaces', procession: 'quietMind', circleOfAsh: 'quietMind', unholyMuster: 'quietMind', hourWithoutEnd: 'lateHour',
    namelessPursuit: 'clearedAisle', unnaturalHost: 'exchangedFaces', thinnedVeil: 'clearedAisle', vigilsFrost: 'lateHour', climbersRope: 'misplacedBook',
    spentDream: 'quietMind', headlessHost: 'trueName' };
  for (const [id, [when, attack, grants, ongoing, targets, lasts]] of Object.entries(RITE_CLASS)) {
    const rite = RITES[id];
    rite.grade = rite.grade || 'ordinary';
    rite.floorMin = RITE_GRADE_FLOOR[rite.grade];
    rite.forms = RITE_FORMS[id] ? Object.keys(RITE_FORMS[id]).length : 0;
    rite.print = PRINT_KIN[id] || id;
    rite.cls = { when, attack, free: true, baseline: false, grants, ongoing, targets, lasts, limit: 'one of the fight’s readings' };
  }
  // Whether a rite is offered in a run: every rite, and a flagged one only while its flag is on.
  const riteOffered = (flags, id) => !!RITES[id] && (!RITES[id].flag || !!(flags && flags[RITES[id].flag]));
  for (const rite of Object.values(RITES)) {
    rite.stack = { kind: 'add', line: n => `${n} copies of ${rite.name}: ${n} readings over the descent.` };
  }

  const LORE = {
    secondCatalogue: { name: 'The Second Catalogue', icon: 'i_lore_catalogue', limit: 6, max: 2, text: 'When your attack destroys a hidden horror, learn whether the square behind it holds a trap.' },
    grammarGrief: { name: 'The Grammar of Grief', icon: 'i_lore_grammar', limit: 5, max: 1, threshold: 3, text: 'The Mourner and the Mare learn only from a loss of 3 sanity or more.' },
    rollNames: { name: 'The Roll of Names', icon: 'i_lore_names', limit: 5, roll: 2, text: 'Recover 2 more sanity whenever the roll call pays.' },
    // The occult overhaul (docs/OCCULT_OVERHAUL.md section 5): each copy one mutation more on the Changed, unpriced.
    unnaturalLineage: { name: 'An Unnatural Lineage', icon: 'i_lore_lineage', limit: 6, lineage: 1, text: 'The Changed come with one more mutation that fits them, at no price.' },
    // The rites' lore (the occult overhaul, Milestone 4; docs/OCCULT_OVERHAUL.md section 6).
    firstLanguage: { name: 'The First Language', icon: 'i_lore_language', limit: 5, text: 'Each rite costs 1 sanity less to read, never under 1.' },
    endlessVerse: { name: 'The Endless Verse', icon: 'i_lore_verse', limit: 6, text: 'Every third rite you read in the descent, choose a rite, free. Once a floor.' },
    // The minds' lore (the occult overhaul, Milestone 5; docs/OCCULT_OVERHAUL.md section 7).
    clearFlame: { name: 'The Clear Flame', icon: 'i_lore_flame', limit: 4, text: 'While Lucid as a fight begins, one of your 2s keeps a Recon.' },
    lastThought: { name: 'The Last Thought', icon: 'i_lore_thought', limit: 4, text: 'While Shaken, the first sanity you pay of your own will in each fight returns 2 of it at once. It still costs at least 1.' },
    boundTestament: { name: 'The Bound Testament', icon: 'i_lore_testament', limit: 4, text: 'Rites in the Reading Room come in their Inscribed form (from Floor II) and their Forbidden form (from Floor III) more often.' },
    hollowScripture: { name: 'The Hollow Scripture', icon: 'i_lore_scripture', limit: 4, text: 'After you read a rite, the next of your pieces with a mutation to fight does so one rank higher.' },
    hereticsGospel: { name: 'The Heretic’s Gospel', icon: 'i_lore_gospel', limit: 5, text: 'Each master you destroy, choose a rite, free.' },
    bookOfReturning: { name: 'The Book of Returning', icon: 'i_lore_returning', limit: 4, text: 'A piece a rite stood up again costs 2 sanity less when it next falls. The rout and the Listeners still charge.' },
    finalChapter: { name: 'The Final Chapter', icon: 'i_lore_chapter', limit: 7, text: 'Once a fight, the third rite you read is read one form higher. A rite with no higher form returns 2 sanity instead.' },
    openVein: { name: 'The Doctrine of the Open Vein', icon: 'i_lore_vein', limit: 5, text: 'Once a fight, when you pay 5 sanity or more at once in a fight, a piece of yours with a mutation keeps a maneuver or a Recon.' },
    bookUnchanged: { name: 'The Book of the Unchanged', icon: 'i_lore_unchanged', limit: 4, text: 'Once a fight, when a piece of yours with no mutation destroys a horror, recover 2 sanity.' },
    geometryTeeth: { name: 'The Geometry of Teeth', icon: 'i_lore_teeth', limit: 4, needs: 'traps', text: 'Once a fight, when a trap of yours destroys a horror, that trap keeps a maneuver.' },
    // The accessions (docs/ACCESSIONS.md).
    grammarWaking: { name: 'The Grammar of Waking', icon: 'i_lore_waking', limit: 5, text: 'Each master you slay after it woke raises your sanity limit by 2.' },
    bookExchanges: { name: 'The Book of Exchanges', icon: 'i_lore_exchanges', limit: 5, text: 'Once a fight, after one of your pieces is revealed, it keeps a Swap.' },
    // The expeditions' own pages (docs/ACCESSIONS.md 4), each sealed with its gilt badges until its Terror 5 seal, and
    // shelved only for its own expedition.
    regimentalHistory: { name: 'The Regimental History', icon: 'i_lore_regiment', limit: 4, party: 'grandarmy', unlock: 'gilt:grandarmy', text: 'Field promotions come two horrors sooner: every eighth horror destroyed, not every tenth.' },
    siteNotebook: { name: 'The Site Notebook', icon: 'i_lore_site', limit: 4, party: 'dig', unlock: 'gilt:dig', text: 'Each fight buries one more find.' },
    fencesDaybook: { name: 'The Fence’s Daybook', icon: 'i_lore_fence', limit: 4, party: 'burglars', unlock: 'gilt:burglars', text: 'Each fight you win pays 10 more silver.' },
    tideTables: { name: 'The Tide Tables', icon: 'i_lore_tides', limit: 4, party: 'order', needs: 'raising', unlock: 'gilt:order', text: 'Raising a fallen piece costs 2 sanity less, never under 1.' },
    studBook: { name: 'The Stud Book', icon: 'i_lore_stud', limit: 4, party: 'kennel', unlock: 'gilt:kennel', text: 'Each litter is one Terrier larger.' },
    fenwickCasebook: { name: 'Dr. Fenwick’s Casebook', icon: 'i_lore_casebook', limit: 4, party: 'asylum', unlock: 'gilt:asylum', text: 'One more case file is open as each fight begins.' },
    patternBook: { name: 'The Pattern Book', icon: 'i_lore_pattern', limit: 4, party: 'works', unlock: 'gilt:works', text: 'Each fight you win pays 1 more part.' },
    nightRoster: { name: 'The Night Roster', icon: 'i_lore_roster', limit: 4, party: 'watch', unlock: 'gilt:watch', text: 'Each fight you win pays 1 more salvage.' },
  };
  // Each expedition's page, by its id.
  const GILT_LORE = { grandarmy: 'regimentalHistory', dig: 'siteNotebook', burglars: 'fencesDaybook', order: 'tideTables', kennel: 'studBook', asylum: 'fenwickCasebook', works: 'patternBook', watch: 'nightRoster' };
  const BARGAINS = {
    tradeOrdeal: { name: 'Trade the ordeal', icon: 'i_bargain_trade', price: 8, text: 'Redeal the master’s ordeal from its own deck.' },
    buySleep: { name: 'Buy its sleep', icon: 'i_bargain_sleep', price: 6, max: 1, turn: 20, text: 'Suppress the master’s opening burst when it wakes.' },
    sellFace: { name: 'Sell it a face', icon: 'i_bargain_face', price: -10, text: 'The master learns one of your hidden pieces at the start. If it cannot take a face, it takes 10 sanity.' },
    sellHour: { name: 'Sell it an hour', icon: 'i_bargain_hour', price: -8, turn: 10, min: 20, text: 'At half your starting field, the master reveals your last moved piece.' },
    // The four Terror reserves, kept as choices (the switches stay off). Each is this floor's master fight only.
    lightSleep: { name: 'Let it sleep light', icon: 'i_bargain_light', price: -8, text: 'This master’s recurring twists need one fewer loss, and its ordeals may trigger sooner.' },
    nameFaces: { name: 'Name two faces', icon: 'i_bargain_faces', price: -14, short: 10, text: 'This master learns two of your pieces at the start, never your book, a disguised piece or a Lidless one. Each face it cannot take costs 10 sanity.' },
    harshForm: { name: 'Take the harsh form', icon: 'i_bargain_harsh', price: -8, max: 1, text: 'This master’s ordeals take their harsh form.' },
    // The Hand of Glory's (docs/ACCESSIONS.md): sealed with it in the register.
    boundThing: { name: 'Take the bound thing', icon: 'i_bargain_bound', price: -8, max: 1, relic: 'hand_of_glory', unlock: 'hand_of_glory', text: 'Gain the Hand of Glory, a cursed relic: your pieces are revealed only by a clash, and a night’s rest restores half.' },
    dreadToll: { name: 'Pay the dread', icon: 'i_bargain_dread', price: -6, text: 'In this master’s fight, seeing a horror that already costs sanity costs 1 more.' },
  };
  const PACTS = {
    hungryShelf: { name: 'The Hungry Shelf', icon: 'i_pact_shelf', upkeep: 4, silver: 15, text: 'Earn 15 more silver for every won fight. The inn closes to you.' },
    longTable: { name: 'The Long Table', icon: 'i_pact_table', upkeep: 3, text: 'Field one more piece.' },
    borrowedHours: { name: 'Borrowed Hours', icon: 'i_pact_hours', upkeep: 3, text: 'On deep floors, the tide waits for one additional loss.' },
    // The occult overhaul, Milestone 5 (docs/OCCULT_OVERHAUL.md section 7): commitments a descent is built around. when:
    // from the next fight, after each master you defeat (never the last), from the next floor down, or in every Reading Room.
    endlessMuster: { name: 'The Endless Muster', icon: 'i_pact_muster', upkeep: 4, when: 'master', text: 'After each master you destroy, choose a recruit of three, free.' },
    choirBelow: { name: 'The Choir Below', icon: 'i_pact_choir', upkeep: 3, when: 'floor', text: 'As you come down to each new floor, choose a rite of three, free.' },
    fleshCovenant: { name: 'The Flesh Covenant', icon: 'i_pact_flesh', upkeep: 5, when: 'master', text: 'After each master you destroy, choose a mutation of three for a piece, free.' },
    namelessLegion: { name: 'The Nameless Legion', icon: 'i_pact_legion', upkeep: 4, when: 'room', text: 'The Reading Rooms offer the Changed more often, with one more recruit to choose from.' },
    borrowedRegiment: { name: 'The Borrowed Regiment', icon: 'i_pact_regiment', upkeep: 3, when: 'fight', text: 'As each fight begins, one of the Changed stands up face down on your rows, where there is room, for that fight only.' },
    hollowThrone: { name: 'The Hollow Throne', icon: 'i_pact_throne', upkeep: 5, when: 'fight', needs: 'mutations', text: 'Your officers (4 and higher) with a mutation fight one rank higher.' },
    debtOfBlood: { name: 'The Debt of Blood', icon: 'i_pact_blood', upkeep: 4, when: 'fight', raise: 3, text: 'One more raising each fight: a fallen piece stands up again, face down, on your back row, for 3 sanity.' },
    unseenPatron: { name: 'The Unseen Patron', icon: 'i_pact_patron', upkeep: 6, when: 'master', text: 'After each master you destroy, choose a relic of three, free.' },
    borrowedHourglass: { name: 'The Borrowed Hourglass', icon: 'i_pact_hourglass', upkeep: 4, when: 'fight', needs: 'rites', text: 'One more rite reading each fight.' },
    circleBelow: { name: 'The Circle Below', icon: 'i_pact_circle', upkeep: 3, when: 'fight', needs: 'traps', text: 'As each fight begins, your trap nearest the horrors keeps a maneuver.' },
    lastCovenant: { name: 'The Last Covenant', icon: 'i_pact_covenant', upkeep: 5, when: 'floor', text: 'As you come down to each new floor, choose a mutation of three for a piece, for that floor only. Its drawback stands.' },
    // The accessions (docs/ACCESSIONS.md): pacts that pay at an elite, a rest site and an unknown room.
    huntersCovenant: { name: 'The Hunter’s Covenant', icon: 'i_pact_hunter', upkeep: 5, when: 'elite', text: 'Each elite’s spoils show one more relic.' },
    nightSexton: { name: 'The Night-Sexton’s Bargain', icon: 'i_pact_sexton', upkeep: 4, when: 'rest', text: 'A rest site’s night may be spent twice.' },
    wanderersOath: { name: 'The Wanderer’s Oath', icon: 'i_pact_wanderer', upkeep: 2, when: 'event', text: 'An unknown room is a rare one more often, and the rare rooms may come again.' },
    marshalBelow: { name: 'The Marshal Below', icon: 'i_pact_marshal', upkeep: 3, when: 'fight', text: 'Your first kill in each fight gives another piece a tactical action (a Command).' },
  };
  for (const id of ['hungryShelf', 'longTable', 'borrowedHours']) PACTS[id].when = 'fight';
  // When a pact first pays (its card prints it). Its upkeep is paid as it is signed and at every stair after.
  const PACT_WHEN = { fight: 'From your next fight.', master: 'After each master you destroy.', floor: 'From the next floor down.', room: 'In every Reading Room.',
    elite: 'At each elite you destroy.', rest: 'At every rest site.', event: 'In every unknown room.' };
  const STACK_LINES = {
    secondCatalogue: n => `The Second Catalogue x${n}: read ${n} squares behind a hidden horror your attack destroys.`,
    grammarGrief: n => `The Grammar of Grief x${n}: the masters’ threshold remains 3 sanity.`,
    rollNames: n => `The Roll of Names x${n}: recover ${2 * n} more sanity on a roll call.`,
    unnaturalLineage: n => `An Unnatural Lineage x${n}: the Changed come with ${n === 1 ? 'one more mutation' : countWord(n) + ' more mutations'} that fit them, at no price.`,
    firstLanguage: n => `The First Language x${n}: each rite costs ${n} sanity less to read, never under 1.`,
    endlessVerse: n => `The Endless Verse x${n}: a free rite every third reading, up to ${n} a floor.`,
    boundTestament: n => `The Bound Testament x${n}: a rite in a developed form ${20 + 20 * n} times in a hundred from Floor II, Forbidden ${6 + 10 * n} of them from Floor III.`,
    hollowScripture: n => `The Hollow Scripture x${n}: ${n} ranks higher for the next mutated piece to fight after a reading.`,
    hereticsGospel: n => `The Heretic’s Gospel x${n}: ${n} free rites for each master destroyed.`,
    bookOfReturning: n => `The Book of Returning x${n}: ${2 * n} sanity less on a risen piece's next fall.`,
    finalChapter: n => `The Final Chapter x${n}: from the third rite read in a fight, ${n} readings a fight one form higher.`,
    openVein: n => `The Doctrine of the Open Vein x${n}: up to ${n} kept actions a fight, one for each payment of 5 or more.`,
    bookUnchanged: n => `The Book of the Unchanged x${n}: recover ${2 * n} sanity, once a fight.`,
    geometryTeeth: n => `The Geometry of Teeth x${n}: up to ${n} traps' kills a fight each keep a maneuver.`,
    tradeOrdeal: n => `Trade the ordeal x${n}: redeal ${n} times, excluding past ordeals.`,
    buySleep: n => `Buy its sleep x${n}: suppress the master’s opening burst.`,
    sellFace: n => `Sell it a face x${n}: the master takes up to ${n} faces, or 10 sanity for each it cannot take.`,
    sellHour: n => `Sell it an hour x${n}: the master reveals your last moved piece at half strength.`,
    lightSleep: n => `Let it sleep light x${n}: its recurring twists and ordeal may need fewer losses.`,
    nameFaces: n => `Name two faces x${n}: the master learns up to ${2 * n} of your pieces, or takes 10 sanity for each it cannot.`,
    harshForm: n => `Take the harsh form x${n}: the ordeal stays in its harsh form.`,
    dreadToll: n => `Pay the dread x${n}: in this master’s fight, a sighting that already costs sanity costs ${n} more.`,
    hungryShelf: n => `The Hungry Shelf x${n}: earn ${15 * n} more silver per win, with ${4 * n} sanity upkeep. The inn refuses you.`,
    longTable: n => `The Long Table x${n}: field ${n} more pieces, with ${3 * n} sanity upkeep.`,
    borrowedHours: n => `Borrowed Hours x${n}: delay the deep-floor tide by ${n} losses, with ${3 * n} sanity upkeep.`,
    endlessMuster: n => `The Endless Muster x${n}: ${n} recruit${n === 1 ? '' : 's'} free after each master, with ${4 * n} sanity upkeep.`,
    choirBelow: n => `The Choir Below x${n}: ${n} free rite${n === 1 ? '' : 's'} on each new floor, with ${3 * n} sanity upkeep.`,
    fleshCovenant: n => `The Flesh Covenant x${n}: ${n} free mutation${n === 1 ? '' : 's'} after each master, with ${5 * n} sanity upkeep.`,
    namelessLegion: n => `The Nameless Legion x${n}: the Changed offered more often, ${n} more to choose from, with ${4 * n} sanity upkeep.`,
    borrowedRegiment: n => `The Borrowed Regiment x${n}: ${n} of the Changed for each fight only, with ${3 * n} sanity upkeep.`,
    hollowThrone: n => `The Hollow Throne x${n}: mutated officers fight ${n} rank${n === 1 ? '' : 's'} higher, with ${5 * n} sanity upkeep.`,
    debtOfBlood: n => `The Debt of Blood x${n}: ${n} more raising${n === 1 ? '' : 's'} each fight, 3 sanity each, with ${4 * n} sanity upkeep.`,
    unseenPatron: n => `The Unseen Patron x${n}: ${n} free relic${n === 1 ? '' : 's'} after each master, with ${6 * n} sanity upkeep.`,
    borrowedHourglass: n => `The Borrowed Hourglass x${n}: ${n} more rite reading${n === 1 ? '' : 's'} each fight, with ${4 * n} sanity upkeep.`,
    circleBelow: n => `The Circle Below x${n}: your front trap keeps ${n} maneuver${n === 1 ? '' : 's'} each fight, with ${3 * n} sanity upkeep.`,
    lastCovenant: n => `The Last Covenant x${n}: ${n} mutation${n === 1 ? '' : 's'} lent for each floor, with ${5 * n} sanity upkeep.`,
    clearFlame: n => `The Clear Flame x${n}: while Lucid, ${n} Recon${n === 1 ? '' : 's'} for your 2s as each fight begins.`,
    lastThought: n => `The Last Thought x${n}: while Shaken, the first ${n} payment${n === 1 ? '' : 's'} of your own will each fight return 2 each.`,
    grammarWaking: n => `The Grammar of Waking x${n}: each master slain after it woke raises your sanity limit by ${2 * n}.`,
    bookExchanges: n => `The Book of Exchanges x${n}: up to ${n} Swap${n === 1 ? '' : 's'} a fight, one as each of your pieces is revealed.`,
    regimentalHistory: n => `The Regimental History x${n}: field promotions come ${2 * n} horrors sooner, never sooner than every one.`,
    siteNotebook: n => `The Site Notebook x${n}: each fight buries ${n} more find${n === 1 ? '' : 's'}.`,
    fencesDaybook: n => `The Fence’s Daybook x${n}: each fight you win pays ${10 * n} more silver.`,
    tideTables: n => `The Tide Tables x${n}: raising a fallen piece costs ${2 * n} sanity less, never under 1.`,
    studBook: n => `The Stud Book x${n}: each litter is ${n} Terrier${n === 1 ? '' : 's'} larger.`,
    fenwickCasebook: n => `Dr. Fenwick’s Casebook x${n}: ${n} more case file${n === 1 ? ' is' : 's are'} open as each fight begins.`,
    patternBook: n => `The Pattern Book x${n}: each fight you win pays ${n} more part${n === 1 ? '' : 's'}.`,
    nightRoster: n => `The Night Roster x${n}: each fight you win pays ${n} more salvage.`,
    boundThing: n => `Take the bound thing x${n}: the Hand of Glory. Further copies add nothing.`,
    huntersCovenant: n => `The Hunter’s Covenant x${n}: ${n} more relic${n === 1 ? '' : 's'} in each elite’s spoils, with ${5 * n} sanity upkeep.`,
    nightSexton: n => `The Night-Sexton’s Bargain x${n}: a rest site’s night spent ${n + 1} times, with ${4 * n} sanity upkeep.`,
    wanderersOath: n => `The Wanderer’s Oath x${n}: rare rooms ${n + 1} times as likely and met again, with ${2 * n} sanity upkeep.`,
    marshalBelow: n => `The Marshal Below x${n}: your first kill in each fight keeps ${n === 1 ? 'a Command' : countWord(n) + ' Commands'}, with ${3 * n} sanity upkeep.`,
  };
  for (const [id, item] of Object.entries({ ...LORE, ...BARGAINS, ...PACTS })) {
    item.stack = { kind: item.max ? 'custom' : 'add', max: item.max, line: STACK_LINES[id] };
  }

  const ADMIT = [8, 8, 8, 8, 12, 12, 12];
  const TRANSFER = 8, EVENSONG = 1, IMMERSE = 6;
  const ADMIT_ABILITY = 4;   // Admission keeps an ability (a flag): this much sanity more
  const SANITY = { committal: 4, treatment: 2, seize: 4, rest: 15, bossWin: 5, eye: 1, retrain: 4, steel: [3, 3, 4, 4, 5, 5], shaken: 0.25, maxPerFloor: 4, dispatch: 2, turnedEye: 2,
    toll: { warlord: 3, captain: 3, colonel: 2, major: 2, sapper: 2, runner: 1, seer: 1, assassin: 1, martyr: 1, mine: 0, banner: 0 },
    tollHalf: 0.5, rout: { quarter: 1, half: 2 }, rollCall: { clean: 6, few: 3 }, stare: 1, listener: 1, wake: [2, 2, 3, 3, 4, 4],
    bossSleep: 10, maxSteady: 6, lucid: 0.75, lucidMin: 24, brokenShown: 2, limitFloor: 12, haunt: 1,
    // Sanity for small armies (the occult overhaul's Milestone 1, docs/SANITY.md section 23): the rout's lines never
    // under 3 and 4 casualties; a small army that loses three quarters of its field has routed; every won fight but the
    // last master's returns `victory` apart from the roll call; the limited roll call is never under 2 casualties; the
    // Listeners add at most `listenerCap` to a fall.
    routMin: { quarter: 3, half: 4 }, nearRout: 0.75, victory: 2, rollFew: 2, listenerCap: 2 };
  // The inn (a trader's service): restore, its price, and the rise for every night already bought this descent, rounded
  // to 5 (30, 45, 70, 100, 150, 230), the Burglars' discount after the rise (docs/SANITY.md 3.4).
  const INN = { restore: 12, price: 30, rise: 1.5 };
  /* A fall's toll for a piece of `type` of the expedition `startId` (docs/SANITY.md 5.3), before the rout and the Listener:
   * the printed table, halved (rounded down) for an animal or a machine, or the expedition's own reading (the Asylum's
   * patients nothing and its staff double). */
  function tollOf(startId, type) {
    const base = SANITY.toll[type] || 0, P = startId && STARTS[startId];
    if (!P || !base) return base;
    const R = P.run && P.run.toll;
    if (R && Array.isArray(R.free) && R.free.indexOf(type) >= 0) return 0;
    if (R && R.staff) return base * R.staff;
    if ((P.animals || []).indexOf(type) >= 0 || (P.machines || []).indexOf(type) >= 0) return Math.floor(base * SANITY.tollHalf);
    return base;
  }
  /* The rout's lines for a field of n pieces (casualties counted once a soldier): past q each fall pays +rout.quarter,
   * past h +rout.half. Neither line falls under SANITY.routMin, so a small army's first three casualties pay no
   * surcharge and the severe line starts no earlier than the fifth; a large army keeps its quarter and half. few: the
   * roll call's limited-casualty line, a quarter but never under SANITY.rollFew. */
  const routLines = n => {
    const m = SANITY.routMin;
    return { q: Math.max(m.quarter, Math.ceil(n / 4)), h: Math.max(m.half, Math.ceil(n / 2)), few: Math.max(SANITY.rollFew, Math.ceil(n / 4)) };
  };
  function routOf(falls, n) { const L = routLines(n); return falls > L.h ? SANITY.rout.half : falls > L.q ? SANITY.rout.quarter : 0; }
  /* The Listeners' surcharge on one fall, with n of them standing: SANITY.listener each, never more than
   * SANITY.listenerCap a fall (the count is the public one the army column prints; no position is shown). */
  const listenerCharge = n => Math.min(SANITY.listenerCap, Math.max(0, n | 0) * SANITY.listener);
  /* A rout that costs the floor its steady ceiling and leaves a Haunt (if the fight is won): past the half line, or a
   * small army nearly destroyed (SANITY.nearRout of its field, never fewer than 2) where it never passes that line.
   * n: the casualties counted (soldiers, each once). */
  function routedBy(n, field) {
    if (!(field > 0)) return false;
    return n > routLines(field).h || n >= Math.max(2, Math.ceil(field * SANITY.nearRout));
  }
  /* The inn's price before any discount, after `nights` already bought this descent. */
  const innPrice = nights => Math.round(INN.price * Math.pow(INN.rise, Math.max(0, nights || 0)) / 5) * 5;
  const steelCost = act => SANITY.steel[Math.max(0, Math.min(SANITY.steel.length - 1, (act || 1) - 1))];
  // The Bull's-eye Lantern's price: sanity for each draw-back after the first in a fight (the no-caps pass).
  const LANTERN_SANITY = 2;
  // The deeper the floor, the worse it is to see them. Floors 1-2: only the Curator; 5-6: nearly everything.
  function revealCost(type, floor) {
    const R = SANITY.sightRamp;   // the sanity rebalance's ramp by floor (applySanity); unset, the shipped steps
    const ramp = Array.isArray(R) ? R[Math.max(0, Math.min(R.length - 1, (floor || 1) - 1))] : floor >= 5 ? 4 : floor >= 3 ? 3 : 2;
    return Math.max(0, (DREAD[type] || 0) - 6 + ramp);
  }
  /* Field limits and strength values. The scale tables only restore hosts from pre-preset saves. */
  const CAP = 13;
  const TRAP_STRENGTH = 1;
  const STRENGTH_RARE = 1;
  const DEPTH_S = 0;           // retired (docs/TERRORS.md 14): the old flat +2 is gone; Terror 4 scales the host instead
  const DISMISS_SILVER = 5;    // paid for a dismissed piece that has fought at least one fight
  // Each place of the 13 left empty lowers the horrors' budget by this much (docs/ROGUELIKE.md 4.6, the elite's lever:
  // pass 3's fixed-lineup fights put a 9-piece elite 38 points under the starting party on Floor II without it).
  const EMPTY_S = 1;
  // The host curve (docs/TERRORS.md 3.2a): softer on Floor I, steeper from Floor III. Never falls by floor.
  // Floor VI's masters copy the lineup (no boss ratio there).
  const SCALE_S = {
    fight: [0.78, 0.84, 0.94, 1.04, 1.14, 1.24],
    elite: [0.88, 0.94, 1.04, 1.13, 1.22, 1.30],
    boss:  [0.85, 0.94, 1.02, 1.10, 1.18],
  };
  const OVER_S = {
    fight: [2, 2, 3, 4, 5, 6],
    elite: [2, 3, 4, 5, 6, 7],
    boss:  [2, 3, 4, 5, 6],
  };
  const SILVER = { win: [14, 22], elite: [26, 36], boss: 40, ambush: 6 };
  const UNIT_PRICE = { runner: 25, assassin: 30, martyr: 30, mine: 35, seer: 40, sapper: 40, major: 50, colonel: 65, captain: 80, warlord: 120 };
  // The line of rank: a track's promotion (field promotions, the Works' rank refit) and the horrors' own raises
  // follow it, and a chosen promotion of a 2 (the seer) or higher too. Runners and 1s are not on it.
  const PROMOTE = { seer: 'sapper', sapper: 'major', major: 'colonel', colonel: 'captain', captain: 'warlord' };
  const PROMOTE_PRICE = 40;
  /* Callings (docs/VARIETY.md 13; docs/ROGUELIKE.md 4.4 and 6, roguelike pass 4). A promotion you choose (a Drill
   * card, camp Train, the trader's Training) may also raise a runner to a 3, or a 1 to either 2; where the next
   * rank has two roles it asks which. An animal or a machine takes up a calling only within its own kind
   * (STARTS[party].animals, .machines), so a Rat may become a Terrier and not a person; the line of rank (PROMOTE)
   * goes up to whatever stands above, whatever its kind. A track never takes up a calling: it follows PROMOTE alone. */
  const CALLINGS = { assassin: ['runner', 'seer'], martyr: ['runner', 'seer'], runner: ['sapper'] };
  // Retraining: sideways within a rank, keeping every ability its new role can run, within the piece's own kind.
  const RETRAIN = { runner: 'seer', seer: 'runner', assassin: 'martyr', martyr: 'assassin' };
  // Take silver, the way to decline a reward screen, by floor (docs/ROGUELIKE.md 4.4): 10 on I-II, 15, then 20.
  const TAKE_SILVER = [10, 10, 15, 15, 20, 20];
  // Teach (docs/ROGUELIKE.md 4.4): one of two abilities of tiers 1 to 2 for a piece the card names. The trader's
  // tutor charges TEACH_PRICE; an elite's screen shows a Teach card of tier 2 in place of one relic this often.
  const TEACH_TIERS = [1, 2];
  const TEACH_PRICE = 45;
  /* The Drill lane's draw (docs/ROGUELIKE.md 6): which shaping its card offers, by weight; and how much likelier a
   * Teach or a promotion card is to name a piece of your last lineup than one on the bench (a lesson for a piece that
   * never takes the field shapes nothing). Tuned in roguelike pass 4's bot stage (HANDOFF.md): Teach 4, Promote 4 and
   * Retrain 1 with every piece alike left the Drill lane taken on 8% of screens. */
  const DRILL_WEIGHTS = { teach: 5, promote: 3, retrain: 1 };
  const DRILL_FIELDED = 3;
  /* Rarity odds for a relic card (docs/ROGUELIKE.md 6), weights common / uncommon / rare / legendary, by floor
   * (index 0 is Floor I). A rarity with nothing left to offer falls to the next one down, then up (Run.relicDraw). */
  const RELIC_ODDS = {
    lane:  [[70, 26, 4, 0], [70, 26, 4, 0], [55, 33, 11, 1], [55, 33, 11, 1], [45, 37, 16, 2], [45, 37, 16, 2]],
    elite: [[0, 75, 25, 0], [0, 65, 25, 10], [0, 62, 28, 10], [0, 62, 35, 3], [0, 55, 40, 5], [0, 55, 40, 5]],
    master1: [[0, 50, 50, 0], [0, 50, 50, 0], [0, 50, 50, 0], [0, 50, 50, 0], [0, 50, 50, 0], [0, 50, 50, 0]],
  };
  /* The revised reward economy (the flag rewardEconomy, docs/REWARD_ECONOMY.md): rarity weights by floor, common /
   * uncommon / rare / legendary (index 0 is Floor I). 'ordinary' deals an elite's relic choice and the Antiquary's
   * shelf, 'master' a master's relic choice and an unknown encounter's curio. A 0 is a hard limit: under the flag no
   * draw on that floor deals that rarity by its odds, by pity or by an empty rarity's fallback (Run.relicDraw); only a
   * rarity a relic or a rule names (the fence's rare, the Patron’s Engraved Card’s) is dealt as named. */
  /* The elite's table (the owner, 9 Dec 2026: elites and masters "weighted toward higher rarity"): between the ordinary
   * table, which a relic win and the Antiquary deal by, and the master's. It opens no rarity the ordinary table closes
   * on a floor; it only weighs the open ones higher. */
  const ECONOMY_ODDS = {
    ordinary: [[80, 20, 0, 0], [65, 30, 5, 0], [50, 37, 12, 1], [40, 40, 18, 2], [30, 42, 24, 4], [20, 42, 32, 6]],
    elite: [[60, 40, 0, 0], [45, 45, 10, 0], [32, 45, 20, 3], [25, 43, 26, 6], [17, 39, 35, 9], [10, 34, 41, 15]],
    master: [[45, 55, 0, 0], [30, 60, 10, 0], [15, 50, 30, 5], [10, 45, 35, 10], [5, 35, 45, 15], [0, 25, 50, 25]],
  };
  /* The economy's screens: a relic win's, an elite's and a master's relic choice (take one of three, or silver), the
   * Antiquary's shelf by floor (five, six from Floor IV), and the curio: from Floor II, one unknown encounter in six
   * (seeded by the descent, the floor and the room) leaves a choice of two relics at the master's odds, shown after the
   * room. */
  const ECONOMY = { ordinaryChoice: 3, eliteChoice: 3, masterChoice: 3, antiquary: [5, 5, 5, 6, 6, 6], curioFrom: 2, curioEvery: 6, curioChoice: 2,
    curioTitle: 'Something Left Behind' };
  // A master's third card: a legendary this often, else a rare (Floors I to V; Floor VI's masters give no screen).
  const MASTER_LEGENDARY = [0, 0.25, 0.35, 0.35, 0.45, 0.45];
  const RARITIES = ['common', 'uncommon', 'rare', 'legendary'];
  // The relic cards of the reward screens (pity counts these only; the trader, finds and events do not).
  const REWARD_SOURCES = ['lane', 'elite', 'master1', 'master3'];
  // Rare pity (docs/ROGUELIKE.md 6): after this many reward relic cards below rare, the next one is rare.
  const PITY_RARE = 8;
  // Legendary pity: if none has been offered before this floor's master, that master deals one.
  const LEGEND_PITY_FLOOR = 3;
  // Once a legendary is taken, every legendary chance is this much of what it was for the rest of the descent.
  const LEGEND_TAKEN = 0.5;
  // One card on each screen is drawn with affinity: its weight times 1 + per for each tag it shares with what you
  // hold (relics and abilities, the doctrine's own tags left out), at most max.
  const AFFINITY = { per: 0.33, max: 2 };
  // The trader's three relics (never legendary): two commons, and one uncommon or rare, rare this often by floor.
  const TRADER_RARE = [0.3, 0.3, 0.3, 0.3, 0.4, 0.4];
  /* The Provisions shelf (docs/ROGUELIKE.md 6): the economy relics, sold by the trader only, PROVISION_SHELF of them
   * a visit. price is by floor (index 0 is Floor I), floorMin keeps one off the shelf until then. The Witch Bottle
   * comes once a descent at most. */
  const PROVISIONS = {
    funds: { price: [50, 60, 70, 80, 90, 100] },          // pays back less the later it is bought
    laudanum: { price: 60 },
    athame: { price: 55 },
    smelling_salts: { price: 50 },
    witch_bottle: { price: 110, floorMin: 3 },           // a lost fight ends the descent: never a Floor I default
  };
  const PROVISION_SHELF = 2;
  // Each Witch Bottle had this descent makes the next dearer by this factor (110, 165, 250, 370..., docs/STACKING.md 8.2).
  const BOTTLE_RISE = 1.5;
  // VARIETY's Nerve pass is built (Steel, no free refill): a relic marked nerve (the Missing Courier’s Dispatch, the Masonry Lens) may be dealt.
  const NERVE = true;

  /* ---------- The six floors ---------- */
  const ACTS = [
    { n: 1, name: 'The Marrow Collection', boards: ['d1a', 'd1b', 'd1c'], movers: { fight: 6, elite: 7 }, mines: 2,
      intro: "Marrow’s library was built in 1801. The accession books of the new expeditions lie on its old reading tables; the lower shelves still bear no titles." },
    { n: 2, name: 'The Bindery', boards: ['d2a', 'd2b', 'd2c'], movers: { fight: 7, elite: 8 }, mines: 2,
      intro: "The bindery has been closed for thirty years. Someone has set out fresh glue and leather on the benches, and laid this year’s order beside them." },
    { n: 3, name: 'The Drowned Chapel', boards: ['d3a', 'd3b', 'd3c'], movers: { fight: 8, elite: 10 }, mines: 3,
      intro: "No parish deed records this chapel. The hymn boards still bear the Congregation’s numbers; the seawater in the aisles is a mile from the bay." },
    { n: 4, name: 'The Salt Catacombs', boards: ['d4a', 'd4b', 'd4c'], movers: { fight: 9, elite: 11 }, mines: 3,
      intro: "The names of the old keepers are cut in the salt. Their dead have been set with their faces toward the floor, as if listening at a door." },
    { n: 5, name: 'The Tide Engine', boards: ['d5a', 'd5b', 'd5c'], movers: { fight: 10, elite: 11 }, mines: 3,
      intro: "The machinists have left chalk measurements on the iron bellows. None agrees with the next. The great brass gauge is marked in years, not pounds." },
    { n: 6, name: 'The Sleeper’s Vault', boards: ['d6a', 'd6b', 'd6c'], movers: { fight: 11, elite: 12 }, mines: 3,
      intro: "At the foot of the last stair you hear Wrenhaven, faintly, from under your feet. A warm breath passes through the passage and returns." },
  ];

  // What is different about each floor, in game terms.
  // The stare (docs/SANITY.md 6.1) on every floor with Eyes: one line, its price from SANITY.stare.
  const STARE_LINE = () => SANITY.stareMoved ? `Each turn an Eye stares at a piece of yours that moved beside it costs ${SANITY.stare} sanity.`
    : `Each turn an Eye stares at a piece of yours beside it costs ${SANITY.stare} sanity.`;
  const FLOOR_RULES = {
    1: ['Stacks of shelving split the middle of the board. Each fight deals one of three layouts.'],
    2: ['Presses stand in the middle, set differently from floor I.', 'Hounds of the Angles (3) are common: they clear your traps.'],
    3: ['Flooded aisles, and an Eye in the Wall: any piece of yours standing beside it is revealed to the horrors.', 'Seeing a horror now costs more sanity.', STARE_LINE()],
    4: ['Narrow galleries cut through the salt, watched by two Eyes in the Wall.', STARE_LINE()],
    5: ['Iron machinery and two Eyes.', 'In ordinary fights both books are revealed when either army loses half its starting field.', 'Seeing almost any horror now costs sanity.', STARE_LINE()],
    6: ['Three Eyes in the Wall.', 'In ordinary fights both books are revealed when either army loses half its starting field.', STARE_LINE()],
  };
  const ORD = n => n + (n === 2 ? 'nd' : n === 3 ? 'rd' : 'th');
  /* A master's doctrine: the rule changes its horrors fight by (engine mods, on the horror side).
   * The Sleeper takes the passive part of your expedition's own doctrine; never the actions
   * (disguises, Sleight, Forward!, raising), which the horrors cannot use. */
  const PASSIVE_DOCTRINE = ['formation', 'tunnel', 'engineFive', 'pack'];
  function bossDoctrine(bossId, partyId) {
    const b = BOSSES[bossId];
    if (!b || !b.doctrine) return {};
    if (b.doctrine !== 'party') return JSON.parse(JSON.stringify(b.doctrine));
    const P = STARTS[partyId] || STARTS.grandarmy, out = {};
    for (const k of PASSIVE_DOCTRINE) if (P.mods && P.mods[k]) out[k] = Array.isArray(P.mods[k]) ? P.mods[k].slice() : P.mods[k];
    return Object.keys(out).length ? out : { formation: true };
  }
  const list1 = k => (k.length > 1 ? k.slice(0, -1).join(', ') + ' and ' + k[k.length - 1] : k[0]);
  /* The horrors' doctrine in rules, one line each, from the mods they actually carry. */
  function doctrineLines(m) {
    if (!m) return [];
    const E = t => `${plural('enemy', t)} (${Engine.INFO[t].rank})`, Y = t => `${plural('player', t)} (${Engine.INFO[t].rank})`;
    const times = n => n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`;
    const out = [];
    if (m.tiesWin) out.push('It wins every tied fight: when ranks are equal, only your piece falls.');
    if (m.engineFive) out.push(`No 1 of yours can destroy its ${name('enemy', 'warlord')} (${Engine.TOP_RANK}), by attacking it or by falling to it. It moves only on odd-numbered turns, unless no horror but a ${name('enemy', 'warlord')} can move.`);
    if (m.formation) out.push('Its pieces win tied fights when another of its pieces stands beside them.');
    if (m.pack && m.pack.length) {
      const list = ts => { const k = ts.map(E); return k.length > 1 ? k.slice(0, -1).join(', ') + ' and ' + k[k.length - 1] : k[0]; };
      const walkers = m.pack.filter(t => !Engine.INFO[t].far);
      out.push(`Its ${list(m.pack)} win tied fights when they attack beside another of them.` + (walkers.length ? ` Its ${list(walkers)} move one or two squares in a line.` : ''));
    }
    if (m.tunnel) out.push('Its pieces can tunnel under one square of shelving, water or rock (never an Eye) to the open square beyond.');
    if (m.transmission) out.push(`The Last Telegram: when one of its 2s falls to a piece of yours, it learns which of your hidden pieces beside your piece outrank it.`);
    if (m.tripwire) out.push(`The Gamekeeper’s Tripwire: when one of its traps destroys a piece of yours, it learns which of your hidden pieces beside that piece’s square are rank 4 or higher.`);
    if (m.prod) out.push(`Prodding Rod: instead of moving, one of its ${E('sapper')} prods a hidden piece of yours beside it: a trap is revealed, anything else is marked “not a trap”. The prodder is revealed.`);
    if (m.softShoes) out.push(`Soft Shoes: its ${list1(Engine.TYPES.filter(t => Engine.INFO[t].mover && Engine.INFO[t].rank === 1).map(E))} may move two squares in a line. A two-square move of its marks a runner or a 1.`);
    if (m.pincer) out.push('The Netmender’s Pincers: its attacking piece wins a tied fight when another of its pieces stands just beyond yours, in the line of the attack.');
    if (m.forcedMarch) out.push(`The Hobnailed Boots: ${times(m.forward || 1).toLowerCase()} a fight, two of its moves come in one turn, and one piece may make both if the first is not an attack.`);
    if (m.conscription) out.push(`The Draft Wheel: every third piece of its that falls, its lowest-ranked fallen 1 or 2 stands up again, revealed, on its back row.`);
    if (m.vengeance) out.push(`The Fallen Officer’s Sword: when one of its 5s, 6s or 7s falls, one of its pieces that stood beside it may move twice on its next turn.`);
    if (m.capturedOrders) out.push(`Captured Orders: when it wins an attack, it learns which of your hidden pieces beside the fallen one outrank it.`);
    if (m.captainTies && m.warlordTies) out.push(`Its ${E('captain')} and its ${E('warlord')} win tied fights.`);
    else if (m.captainTies) out.push(`Its ${E('captain')} win tied fights.`);
    else if (m.warlordTies) out.push(`Its ${E('warlord')} win tied fights.`);
    if (m.assassinKillsCaptain) out.push(`Its ${E('assassin')} destroy your ${Y('captain')} when they attack first.`);
    if (m.anyWithdraw) out.push(`${times(m.anyWithdraw)} a fight, an attack of its that would lose draws back instead. Both pieces are still revealed.`);
    if (m.extraWithdraw) out.push(`Its ${E('seer')} can draw back from ${m.extraWithdraw + 1} losing attacks a fight, not one.`);
    if (m.sapperWithdraw) out.push(`Its ${E('sapper')} can draw back from one losing attack a fight.`);
    if (m.planchette) out.push(`Every losing attack of its ${E('seer')} draws back instead.`);
    if (m.catalogue) out.push(`Every losing attack of its ${E('sapper')} draws back instead.`);
    if (m.lanternBack) out.push('Every losing attack of its draws back instead.');
    if (m.maskDebt) out.push('Its disguises past the free ones each show you one of its pieces as the fight starts.');
    if (m.falseColors) out.push(`The Wreckers’ False Light: its ${plural('enemy', 'mine')} may wear any face, one its book’s: any face of its you see as the fight starts may be a trap.`);
    if (m.counterintel) out.push('The Informer’s Letters: once a fight, a revealed horror and an unmoved hidden one within two squares go face down, traded or not: one of the two is the revealed rank.');
    if (m.coveredPit) out.push('The Coal-Hole Cover: once a fight, when one of its traps destroys a piece of yours, on its next turn it may trade places with an unmoved hidden horror beside it: a trap is still among them.');
    if (m.elasticDefense) out.push('The False-Bottomed Valise: once a fight, while its book is hidden, it may trade places with an unmoved hidden horror within two squares.');
    if (m.shellGame) out.push('The Thimblerigger’s Cups: a horror revealed without a fight may, on its next turn, trade places with an unmoved hidden horror within two squares: the revealed rank is still among them.');
    if (m.survey) out.push(`The Pilot’s Sounding Lead: once a fight, instead of moving, one of its ${plural('enemy', 'sapper')} counts the traps in each of your two rows.`);
    if (m.scoutReport) out.push('The Runner’s Field Notes: for each of its runners, it learns as the fight starts whether a hidden piece in your front row is rank 4 or higher.');
    if (m.lastDispatch) out.push('The Missing Courier’s Dispatch: when one of its runners falls, on its next turn it may reveal a hidden piece of yours within two squares of where it fell (not its killer, not your back row).');
    if (m.turnedEye && m.eyesTurned) out.push('The Masonry Lens: the Eyes watch you, each until it has seen once.');
    if (m.fortify) out.push(`Engineer’s Kit: once a fight, instead of moving, one of its ${plural('enemy', 'sapper')} raises a barricade beside it, or clears shelving, water or a barricade.`);
    if (m.saltCircle) out.push(`Salt Circle: once a fight, the first piece of yours to attack its book is destroyed, unless it is a 3${m.wardsHold ? ' (not even a 3)' : ''}.`);
    if (m.walkingWards) out.push(`The Gull Row Wards: its ${plural('enemy', 'mine')} move as runners do, never attacking. Any horror that has moved may be one.`);
    if (m.tiesWin || m.formation || m.pack || m.captainTies || m.warlordTies || m.pincer) out.push('If your piece wins ties too, the tie stands: both fall.');
    return out;
  }
  /* Which horror kinds a doctrine changes, for marking the Ranks ladder. */
  function doctrineTypes(m) {
    if (!m) return [];
    if (m.tiesWin || m.formation || m.tunnel) return Engine.TYPES.filter(t => Engine.INFO[t].mover);
    const out = [];
    const add = t => { if (out.indexOf(t) < 0) out.push(t); };
    if (m.engineFive || m.warlordTies) add('warlord');
    if (m.captainTies) add('captain');
    if (m.pack) m.pack.forEach(add);
    if (m.assassinKillsCaptain) add('assassin');
    if (m.anyWithdraw) Engine.TYPES.filter(t => Engine.INFO[t].mover).forEach(add);
    if (m.lanternBack) Engine.TYPES.filter(t => Engine.INFO[t].mover).forEach(add);
    if (m.extraWithdraw || m.planchette) add('seer');
    if (m.sapperWithdraw || m.catalogue) add('sapper');
    return out;
  }

  /* A master's twist, told from the rules it actually runs with. Its doctrine (the horrors' mods) comes first.
   * wake (a master that wakes, docs/VARIETY.md item 2): { when, burst, twists, doctrine, asleep, need, left, awake,
   * turn } (wakeOf); its box then has two lines, Asleep and Awake, the Awake one with the live counter in it. */
  function twistSentence(t, maxTurns) {
    if (t.kind === 'mend') return `After every ${t.every} further losses in its army, one destroyed horror comes back, face down, in its rows.`;
    if (t.kind === 'vigil') return `After every ${t.every} further losses in its army, one of your hidden pieces is revealed to the horrors.`;
    if (t.kind === 'shuffle') return `After every ${t.every} further losses in its army, its hidden pieces swap places, and what you had worked out about them is gone.`;
    if (t.kind === 'lamp') return `After every ${t.every} further losses in its army, a lamp reveals the 3×3 of your side that hides the most pieces.`;
    if (t.kind === 'follow') return `After every ${t.every} further losses in its army, the piece you moved last is revealed to the horrors.`;
    if (t.kind === 'timer' || t.kind === 'climb') return 'When half your starting field is gone, your book is revealed.';
    if (t.kind === 'pursuit') return 'When half your starting field is gone, your last moved piece is revealed.';
    return null;
  }
  // relics (optional): yours, so a master that feels grief can say which of them feed it (roguelike pass 6).
  // ordeals (docs/ORDEALS.md 1.4): the master's ordeals, its headline, printed first; a master with one wakes with no
  // "Asleep" line (nothing runs asleep but the ordeal).
  function twistRules(boss, twists, maxTurns, doctrine, wake, relics, ordeals) {
    const out = ordealLines(ordeals).concat(doctrineLines(doctrine));
    if (boss.wall) out.push('Its book starts with traps (Counterfeits) around it. Bring a 3 to clear them.');
    if (boss.army.length) out.push('Its host copies the party you bring, and adds more.');
    if (wake) out.push(...wakeLines(wake, maxTurns, !!(ordeals && ordeals.length)));
    else for (const t of twists || []) { const x = twistSentence(t, maxTurns); if (x) out.push(x); }
    if (boss.grief) out.push('Each time you lose sanity, it learns one of your hidden pieces.');
    const feed = (relics || []).filter(id => id === 'last_dispatch' || id === 'turned_eye').map(id => id === 'last_dispatch' ? 'The Missing Courier’s Dispatch' : 'a turned Eye’s sight');
    if (boss.grief && feed.length) out.push(`${feed.join(' and ')} ${feed.length > 1 ? 'cost' : 'costs'} you sanity, so each use teaches it one of your pieces.`.replace(/^a/, 'A'));
    return out;
  }

  /* ---------- Masters that wake (docs/VARIETY.md item 2) ---------- */
  const WAKE_BURST = {
    shuffle: 'its hidden pieces swap places, and what you had worked out about them is gone',
    mend: 'one destroyed horror comes back, face down, in its rows',
    call: 'one of your hidden pieces is revealed to the horrors',
    call2: 'two of your hidden pieces are revealed to the horrors',
    lamp: 'a lamp reveals the 3×3 of your side that hides the most pieces',
    follow: 'the piece you moved last is revealed to the horrors',
  };
  // The twist that repeats what a burst did, so "at once…, then again every 3rd turn" reads as one rule.
  const BURST_TWIST = { shuffle: 'shuffle', mend: 'mend', call: 'vigil', lamp: 'lamp', follow: 'follow' };
  const NUM_WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const numWord = n => NUM_WORD[n] || String(n);
  /* What wakes a master, with its live counter in the words: "after four falls of its movers", then "when two more
   * of its movers fall". left: what is still to come (null before the fight, when the count is not yet known). */
  function wakeWhen(w, left) {
    if (left == null || left >= w.need) return 'when half its starting horrors are gone';
    return `when ${numWord(left)} more of its horrors ${left === 1 ? 'falls' : 'fall'}`;
  }
  function wakeHow(w) {
    return w ? 'It wakes when half its starting horrors are gone. Its book does not count.' : '';
  }
  function wakeCounter(w) {
    if (!w) return '';
    if (w.awake) return 'Awake';
    if (w.left == null) return 'Asleep';
    return w.left > 0 ? `${w.left} more ${w.left === 1 ? 'loss' : 'losses'} to wake` : 'Waking';
  }

  const lower1 = t => t.charAt(0).toLowerCase() + t.slice(1);
  /* The box's two lines: Asleep (the twists it has now) and Awake (its trigger with the counter, the burst and the
   * twists it will have). Once awake, one line: what it does now. */
  function wakeLines(w, maxTurns, ordeal) {
    const plain = t => lower1((twistSentence(t, maxTurns) || '').replace(/\.$/, ''));
    const doc = w.doctrine ? doctrineLines(w.doctrine).filter(l => !/^If your piece wins ties too/.test(l)) : [];
    if (w.awake) {
      const now = (w.twists || []).map(t => twistSentence(t, maxTurns)).filter(Boolean);
      return [`Awake since turn ${w.turn || '?'}: ${now.length ? now.join(' ') : 'its twists are done.'}`];
    }
    const asleep = (w.asleep || []).map(t => twistSentence(t, maxTurns)).filter(Boolean);
    // A twist that repeats the burst is told with it ("…, and again every 3rd turn"); the rest follow it.
    const again = (w.twists || []).filter(t => !w.quiet && BURST_TWIST[w.burst] === t.kind);
    const rest = (w.twists || []).filter(t => again.indexOf(t) < 0).map(plain).filter(Boolean);
    const awake = `${ordeal && !asleep.length ? 'Wakes' : 'Awake,'} ${wakeWhen(w, w.left)}: ${w.quiet ? 'its opening burst is suppressed' : `at once, ${WAKE_BURST[w.burst]}`}`
      + again.map(t => `, and again after every ${t.every} further losses`).join('')
      + (rest.length ? `; then ${rest.join('; and ')}` : '') + '.'
      + (doc.length ? ` Its horrors also: ${doc.map(lower1).join(' ')}` : '');
    if (ordeal && !asleep.length) return [awake];
    return [`Asleep: ${asleep.length ? asleep.join(' ') : 'no twist.'}`, awake];
  }
  /* A master's wake as its box reads it: from a game (its live count), or from the record alone (the map, before
   * the fight: the count is the whole need; g is null then). */
  function wakeOf(g, boss, plan) {
    // A game is what runs: one with no wake (a save from before masters woke) has none, whatever its master's record
    // says, so the box prints the twists it really has. The record is read only for the map, before a fight.
    if (g) {
      if (!g.wake) return null;
      const left = g.phase === 'deploy' ? null : Engine.wakeLeft(g);
      return Object.assign({}, g.wake, { when: { kind: 'armyHalf' }, need: Engine.wakeNeed(g), left, awake: !!g.awake, turn: g.wokeTurn || 0 });
    }
    const w = (plan && plan.wake) || (boss && boss.wake);
    if (!w) return null;
    return Object.assign({ side: 'enemy', asleep: (plan && plan.twists) || (boss && boss.twists) || [], doctrine: null }, JSON.parse(JSON.stringify(w)), { left: null, awake: false });
  }

  const ENCOUNTERS = [
    { act: 1, name: 'The Lower Stacks', text: 'A surveyor’s chalk marks end at the first shelf. Slow footsteps continue along the aisle.', core: 'captain sapper runner assassin mine' },
    { act: 1, name: 'The Long Tables', text: 'A specimen case lies open on the reading table. Something pale beats at the ceiling above it.', core: 'major sapper runner runner assassin' },
    { act: 1, name: 'The Card Catalogue', text: 'A drawer for every family in the town. Something is listening at yours.', core: 'major sapper runner seer mine' },
    { act: 1, name: 'The East Wing', text: 'The wing is longer than it was this morning. Your name is spoken, in an ordinary voice.', core: 'colonel sapper runner assassin assassin' },
    { act: 2, name: 'The Glue Pots', text: 'Someone has pencilled Prudence Marrow’s initials on a glue pot. Grey dust sifts down from wings.', core: 'major sapper runner runner assassin' },
    { act: 2, name: 'The Drying Hides', text: 'Hides hang to dry, some with the hair on. The shadows in the corners thicken.', core: 'colonel sapper sapper runner mine' },
    { act: 2, name: 'The Paper Press', text: 'The press is warm, and inked. Something with stitched eyes holds its breath.', core: 'major sapper runner seer seer' },
    { act: 2, name: 'The Finishing Room', text: 'An unfinished spine bears the seal of the town library. Gold leaf stirs although there is no draught.', core: 'captain sapper runner assassin assassin' },
    { act: 3, name: 'The Flooded Aisle', text: 'A heavy body drags through water. "Come down to the water," it says.', core: 'colonel sapper runner martyr martyr' },
    { act: 3, name: 'The Hymn Board', text: 'A hymn board bears a number but no hymn title. Pages are turned together, as at the giving out of a psalm.', core: 'major sapper assassin assassin martyr' },
    { act: 3, name: 'The Vestry', text: 'The vestry cupboard holds the Congregation’s old hymn cards, and something beats its wings at the candle-box.', core: 'colonel sapper runner runner seer' },
    { act: 4, patrol: true, name: 'The Breach Crew', text: 'Three sawyers test the wall with the backs of their blades. A guard watches the only door.', core: 'captain sapper sapper sapper mine' },
    { act: 4, name: 'The Ossuary', text: 'A loose bone rolls down the salt and clicks against a wall. Something clicks its tongue in answer.', core: 'captain sapper runner seer seer' },
    { act: 4, name: 'The Brine Seep', text: 'Somebody has taken a rubbing of the names cut in the salt. Brine drips onto the paper.', core: 'colonel sapper runner martyr martyr' },
    { act: 4, name: 'The Narrow Gallery', text: 'The Antiquarian Society’s pegs have been driven into the salt. Claws scrape past them, then cease.', core: 'major sapper sapper runner mine' },
    { act: 5, patrol: true, name: 'The Lantern Patrol', text: 'Scouts sweep the iron walkways while two officers follow in their wake.', core: 'captain colonel runner runner seer' },
    { act: 5, name: 'The Bellows', text: 'A machinist has left his measurements on the iron. Something very heavy sets its foot down, and the grating answers.', core: 'warlord captain sapper runner mine' },
    { act: 5, name: 'The Gauge Room', text: 'ELEVEN YEARS, ELEVEN YEARS, ELEVEN, scratched in the paint.', core: 'captain sapper seer assassin assassin' },
    { act: 5, name: 'The Grating', text: 'A little brass plate bears the year 1801. Warm air rises through the iron.', core: 'colonel sapper sapper runner runner' },
    { act: 6, patrol: true, name: 'The Silt Ambush', text: 'Two small figures wait apart in the silt. Something heavy draws you toward them.', core: 'warlord assassin assassin mine mine' },
    { act: 6, name: 'The Ribbed Passage', text: 'A floorboard creaks overhead, though nothing separates you from the stone.', core: 'captain captain sapper sapper runner' },
    { act: 6, name: 'The Mirror Pool', text: 'Black water, flat as slate. Your reflection is there before you, looking up.', core: 'colonel sapper assassin assassin martyr' },
    { act: 6, name: 'The Warm Silt', text: 'Somewhere close, a clock you once owned strikes the half. The town is very near.', core: 'warlord sapper runner seer seer' },
  ];
  const ELITES = [
    { act: 1, name: 'The Curator’s Desk', text: 'A tall figure turns the leaf of a book it is not holding, and raises its head to you.', core: 'captain colonel sapper runner assassin' },
    { act: 1, name: 'The Locked Case', text: 'Behind the glass, a lead casket crusted with barnacle. Something very large stands guard.', core: 'warlord major sapper runner mine' },
    { act: 2, name: 'The Binder’s Bench', text: 'Work left half done, on leather finer in the grain than any calf.', core: 'captain sapper sapper runner mine' },
    { act: 2, name: 'The Order Book', text: 'One volume a year, since 1801, for delivery at a high tide.', core: 'colonel sapper seer assassin assassin' },
    { act: 3, name: 'The Choir Stalls', text: '"Sing with us," says a voice you know, through a throat full of water.', core: 'captain sapper runner martyr martyr' },
    { act: 3, name: 'The Pulpit', text: 'A tide table is cut into the back of a pew. It takes no account of the moon.', core: 'captain colonel sapper assassin assassin' },
    { act: 4, name: 'The Roll of Members', text: 'THE CONGREGATION OF THE QUIET TIDE. The roll runs down the wall and across the floor.', core: 'captain sapper seer seer martyr' },
    { act: 4, name: 'The Deep Gallery', text: 'The air moves against your face, cold, as from a door opened below.', core: 'warlord sapper sapper runner mine' },
    { act: 5, name: 'The Furnace With No Fire', text: 'The salt of the fourth floor, the furnace of the fifth: an athanor that was never lit.', core: 'warlord captain captain sapper runner' },
    { act: 5, name: 'The Great Valve', text: 'A wheel-valve the size of a cartwheel, stencilled DO NOT CLOSE.', core: 'captain sapper sapper assassin mine' },
    { act: 6, name: 'The Lips of the Sleeper', text: 'The passage breathes out, slowly, and smells of a sickroom.', core: 'warlord captain sapper martyr martyr' },
    { act: 6, name: 'Obadiah’s Wall', text: 'A man has grown into the wall here, and his lips are moving.', core: 'captain colonel sapper seer assassin' },
  ];

  /* The masters of the floors. Each brings an ordeal from its deck (below; the asleep twists it once had are retired:
   * docs/ORDEALS.md 1.4), fights by a doctrine, and most wake (docs/VARIETY.md item 2):
   * wake = { when, burst, twists[, doctrine] }. when: { kind: 'turn', n } (on that turn), { kind: 'moversLost', n,
   * side? } (after n falls of its side's movers, or of yours with side 'player': a mended piece's second fall counts), { kind: 'fallen', type, n | half }
   * (when n, or half, of its pieces of that kind have fallen). burst, at once: 'shuffle' | 'mend' | 'call' | 'call2' |
   * 'lamp' | 'follow'. twists: what it has awake, counted from the turn it woke. The Climber and the Moth-Mother,
   * already the hardest, have none yet. A master gets a wake or (later) a keeper, never both. */
  const BOSSES = {
    curator: { act: 1, name: 'The Tall Curator', sprite: 'b_curator', doctrine: { formation: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'shuffle', twists: [{ kind: 'shuffle', every: 4 }] },
      text: 'It keeps every shelf in order, and its book is walled in with Counterfeits. Bring an Antiquarian, who knows a forgery.',
      army: () => ({ captain: 1, major: 1, sapper: 1, runner: 1, assassin: 1, mine: 2, banner: 1 }), wall: true },
    restorer: { act: 2, name: 'The Restorer', sprite: 'b_restorer', doctrine: { captainTies: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'mend', twists: [{ kind: 'mend', every: 3 }] },
      text: 'A brass thing that mends what breaks, and sews its own up first.',
      army: () => ({ warlord: 1, captain: 1, major: 1, sapper: 1, runner: 1, seer: 1, assassin: 1, mine: 1, banner: 1 }) },
    vigil: { act: 3, name: 'The Vigil', sprite: 'b_vigil', doctrine: { assassinKillsCaptain: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'call2', twists: [{ kind: 'vigil', every: 3 }] },
      text: 'It calls its singers, and its cold comes up through the water.',
      army: () => ({ warlord: 1, captain: 1, sapper: 1, runner: 1, seer: 1, assassin: 2, martyr: 4, mine: 2, banner: 1 }), keep: ['martyr'] },
    mourner: { act: 4, name: 'The Mourner', sprite: 'b_mourner', doctrine: { tiesWin: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'call', twists: [{ kind: 'vigil', every: 4 }] },
      text: 'She cannot see or hear. She feels grief: every time you lose sanity, she learns what one of your hidden pieces is.',
      army: () => ({ warlord: 1, captain: 1, colonel: 1, major: 1, sapper: 2, runner: 1, seer: 2, assassin: 1, martyr: 1, mine: 2, banner: 1 }), grief: true },
    climber: { act: 5, name: 'The Climber', sprite: 'b_climber', doctrine: { engineFive: true },
      text: 'It is going up, to the town, a floor at a time. When half your expedition falls, it opens your book to the horrors.',
      army: () => ({ warlord: 2, captain: 1, colonel: 1, sapper: 2, runner: 1, seer: 1, assassin: 2, martyr: 1, mine: 2, banner: 1 }),
      keep: ['warlord', 'colonel'], twists: [{ kind: 'climb' }] },
    sleeper: { act: 6, name: 'The Sleeper', sprite: 'b_sleeper', doctrine: 'party',
      wake: { when: { kind: 'armyHalf' }, burst: 'call2', twists: [{ kind: 'shuffle', every: 3 }, { kind: 'vigil', every: 3 }] },
      text: 'Wrenhaven is what it dreams. It dreams your party back at you, piece for piece and two more.',
      army: (fielded) => {
        const a = Object.assign({}, fielded);
        a.captain = (a.captain || 0) + 1;
        a.major = (a.major || 0) + 1;
        a.banner = 1; a.mine = Math.max(2, a.mine || 0);
        return a;
      } },
  };
  // Each floor has two masters; a descent meets one of them, dealt when it sets out.
  Object.assign(BOSSES, {
    watchman: { act: 1, name: 'The Watchman', sprite: 'b_watchman', alt: true, doctrine: { anyWithdraw: 2 },
      wake: { when: { kind: 'armyHalf' }, burst: 'lamp', twists: [{ kind: 'lamp', every: 3 }] },
      text: 'It keeps the stacks at night with a lamp on a pole, and it remembers where everything was.',
      army: () => ({ warlord: 1, major: 1, sapper: 1, runner: 2, seer: 1, assassin: 1, mine: 1, banner: 1 }) },
    lodger: { act: 2, name: 'The Lodger', sprite: 'b_lodger', alt: true, doctrine: { extraWithdraw: 1 },
      wake: { when: { kind: 'armyHalf' }, burst: 'mend', twists: [{ kind: 'shuffle', every: 4 }, { kind: 'mend', every: 6 }] },
      text: 'It has taken a room over the bindery and will not be put out. Its book is walled in with Counterfeits, and it moves your things about.',
      army: () => ({ captain: 1, colonel: 1, sapper: 2, runner: 1, seer: 1, assassin: 1, mine: 2, banner: 1 }), wall: true },
    follower: { act: 3, name: 'The Follower', sprite: 'b_follower', alt: true, doctrine: { sapperWithdraw: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'follow', twists: [{ kind: 'follow', every: 2 }] },
      text: 'It walks where you have walked, a step behind, and sees you in a glass.',
      army: () => ({ warlord: 1, captain: 1, colonel: 1, major: 1, sapper: 1, runner: 2, seer: 1, assassin: 2, martyr: 1, mine: 2, banner: 1 }) },
    unpicker: { act: 4, name: 'The Unpicker', sprite: 'b_unpicker', alt: true, doctrine: { warlordTies: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'shuffle', twists: [{ kind: 'vigil', every: 4 }, { kind: 'mend', every: 4 }] },
      text: 'It unpicks what was sewn and sews it again.',
      army: () => ({ warlord: 1, captain: 2, colonel: 1, sapper: 2, runner: 1, seer: 1, assassin: 2, martyr: 1, mine: 2, banner: 1 }) },
    mothmother: { act: 5, name: 'The Moth-Mother', sprite: 'b_mothmother', alt: true, doctrine: { pack: ['runner'] },
      text: 'Her moths come to every light. Her host is mostly Lamp-Moths.',
      army: () => ({ warlord: 1, colonel: 1, sapper: 1, runner: 5, seer: 1, assassin: 1, martyr: 1, mine: 2, banner: 1 }), keep: ['runner'] },
    mare: { act: 6, name: 'The Mare', sprite: 'b_mare', alt: true, doctrine: { captainTies: true, warlordTies: true },
      wake: { when: { kind: 'armyHalf' }, burst: 'lamp', twists: [{ kind: 'shuffle', every: 3 }, { kind: 'lamp', every: 5 }] },
      text: 'It sits on the Sleeper’s chest and rides its dream. It dreams your party back at you, piece for piece and one more, and it feels every loss of your sanity and learns one of your pieces by it.',
      army: (fielded) => {
        const a = Object.assign({}, fielded);
        a.captain = (a.captain || 0) + 1;
        a.banner = 1; a.mine = Math.max(2, a.mine || 0);
        return a;
      }, grief: true },
  });
  const MASTER_LORE = {
  "curator": "Obadiah Marrow was the first curator. All who held his office after him have gone into that black coat. The accession book is still open.",
  "watchman": "The old people remember a watchman who cried the hour in their dreams. He makes his rounds here now.",
  "restorer": "A brass figure from the bindery’s benches. Its manual has a second hand in it, which says that the visitor is what makes things broken.",
  "lodger": "Someone lay down in the house and never got up. The room above the bindery is still theirs.",
  "vigil": "The Congregation once kept the thing below by listening. Some of its singers never returned to the town; the hymn has not ended.",
  "follower": "The thing that walked behind the town’s sleepers has found its way into the chapel. It knows the sound of every step you have taken.",
  "mourner": "A widow’s book of condolences, dated 1871, was found in the salt. On the last page she has written that her husband is only further down.",
  "unpicker": "The figure has ragged edges, like cloth teased from a seam. Where its shadow falls, the stone begins to come apart.",
  "climber": "A surveyor’s notebook records two words: ‘Told it up.’ Whatever was meant by them is coming toward Wrenhaven.",
  "mothmother": "Every lamp carried down the stairs has fed her brood. The new expeditions bring more lamps than the old house has ever seen.",
  "sleeper": "The town goes on above, or seems to. Here at the foot of the stair, the streets and houses are as near as the next breath.",
  "mare": "The old remedy for the mare was iron beneath the pillow. There is no pillow here, and no waking to turn toward."
};
  for (const [id, lore] of Object.entries(MASTER_LORE)) BOSSES[id].lore = lore;
  // Each master's temperament (docs/AI.md 3.9, C.TEMPERS): fixed, so a master always plays in its own manner. The
  // Sleeper and the Mare take 'mirror': they dream your expedition's own way of fighting back at you (TEMPER_MIRROR).
  const BOSS_TEMPER = { curator: 'patient', watchman: 'searching', restorer: 'cunning', lodger: 'cunning', vigil: 'cunning', follower: 'hungry',
    mourner: 'patient', unpicker: 'patient', climber: 'patient', mothmother: 'hungry', sleeper: 'mirror', mare: 'mirror' };
  for (const id of Object.keys(BOSS_TEMPER)) if (BOSSES[id]) BOSSES[id].temper = BOSS_TEMPER[id];
  /* ---------- The masters' ordeals (docs/ORDEALS.md) ----------
   * Each master holds a deck of two or three ordeals (BOSSES[id].deck); one of its deck is dealt with the descent
   * (Run.dealOrdeals, on a stream of its own), and it is the master's one rule before it wakes: the asleep twists are
   * retired (docs/ORDEALS.md 1.4; the Climber exposes the Lullaby after half the player’s army is gone). Every
   * ordeal's line is made from the params that run it (VARIETY principle 3). built: its rule is in js/rules.js.
   * side: whose pieces it bends (the player's, for all of them). weight: 1 light, 2 medium, 3 heavy. ease: strength
   * points taken off the master's host (never shown; docs/ORDEALS.md 2.5: the design's first guesses, the weight).
   * pricesAs: the lineup is priced at fighting rank against the host (Run.unitStrength). sooner(params): the form a
   * loss sooner. harsh: the harsh form's params (a Terrors hook, not yet switched on). */
  const rankWords = r => `your ${list1(Engine.TYPES.filter(t => Engine.INFO[t].mover && Engine.INFO[t].rank === r).map(t => plural('player', t)))} (${r})`;
  const ranksWords = rs => (rs && rs.length ? list1(rs.map(rankWords)) : '');
  const GIVE_WAY = 'If this leaves you no move, it gives way for that move, and the horrors learn which of your pieces could not move.';
  function freezeLine(verb, k) {
    return `${k === 1 ? 'One of your ranks is' : `Up to ${numWord(k)} of your ranks are`} ${verb} and cannot move. The selection changes after losses in your army.`;
  }
  function freezeState(verb, Verb) {
    return g => {
      const f = g?.memo?.player?.frost;
      if (!g || g.phase === 'deploy' || !f) return 'The first ranks are drawn as the fight begins.';
      const now = f.now || [], next = f.next || [];
      return (now.length ? `${Verb}: ${ranksWords(now)}.` : `Nothing is ${verb}.`) +
        (next.length ? ` After a loss: ${ranksWords(next)}.` : '');
    };
  }
  // The words the stage 2 and 3 ordeals' lines are made of (each from the params that run it).
  const nth = n => n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th');
  const rankLower = k => (k === 1 ? 'one rank lower' : `${numWord(k)} ranks lower`);
  const rankHigher = k => (k === 1 ? 'one rank higher' : `${numWord(k)} ranks higher`);
  const ranksFrom = m => { const l = []; for (let r = m; r <= Engine.TOP_RANK; r++) l.push(r + 's'); return list1(l); };
  const aRank = m => { const l = []; for (let r = m; r <= Engine.TOP_RANK; r++) l.push(String(r)); return (m === 8 ? 'an ' : 'a ') + l.slice(0, -1).join(', ') + (l.length > 1 ? ' or ' : '') + l[l.length - 1]; };
  const INFO_RANK = t => Engine.INFO[t] ? Engine.INFO[t].rank : '';
  const cap1 = x => x.charAt(0).toUpperCase() + x.slice(1);
  // "your Colonel (7), your Captain (6) and your Hussar (5)": the turned pieces (Turncoats), in the party's words.
  const turnedWords = types => list1(types.map(t => `your ${short('player', t)}${Engine.INFO[t] && Engine.INFO[t].mover ? ` (${Engine.INFO[t].rank})` : ''}`));
  function brandLine(r) {
    if (r === 'mine') return 'Your traps are misfiled: a piece that attacks one clears it.';
    if (!r) return 'One rank of yours is misfiled: it fights as 1s, and loses its abilities and its rank’s work.';
    return `${cap1(rankWords(r))} are misfiled: they fight as 1s, and lose their abilities and their rank’s work.`;
  }
  const memoP = (g, k) => g && g.memo && g.memo.player && g.memo.player[k];
  function everyState(g, id, def, what, enemy = false) {
    const n = g?.mods?.player?.['ord_' + id]?.n || def;
    const progress = g?.memo?.player?.[id + 'Loss'] || 0;
    const left = Math.max(0, (progress + 1) * n - (g ? Engine.armyLoss(g, enemy ? 'enemy' : 'player') : 0));
    return `${what} after ${left} more ${left === 1 ? 'loss' : 'losses'} in ${enemy ? 'the host' : 'your army'}.`;
  }
  const ORDEALS = {
    outOfPlace: {
      name: 'Out of Place', built: true, icon: 'o_outOfPlace', weight: 2, groups: ['rankBend'], side: 'player', params: { k: 1 }, harsh: { k: 2 },
      line: p => `Your pieces fight ${rankLower((p && p.k) || 1)} on its two back rows, never below 1.`,
      state: () => 'On its two back rows your pieces fight lower.',
      howto: 'A fight is fought on the defender’s square: your piece attacking into its two back rows fights lower, and one of its pieces that comes out and attacks yours on open ground meets you at full rank. Your 3s still clear traps there, and your 1s still strike.',
    },
    wearyFeet: {
      name: 'Weary Feet', built: true, icon: 'o_wearyFeet', weight: 1, groups: ['gate'], side: 'player', params: { turns: 1 }, harsh: { turns: 2 },
      line: p => ((p && p.turns) || 1) > 1 ? 'A piece of yours that moved in either of your last two turns cannot move on this one, unless nothing else of yours can.'
        : 'A piece of yours that moved on your last turn cannot move on this one, unless nothing else of yours can.',
      state: g => { const r = memoP(g, 'rested'); return r && r.length ? `Resting: ${r.length} of your pieces (the hourglass).` : 'Nothing of yours is resting.'; },
      howto: 'Every piece of yours that moved, attacked or drew back on your turn rests on the next: it wears an iron hourglass, and both sides can see it. It still defends. Both pieces of a Forward! rest.',
    },
    oldHabits: {
      name: 'Old Habits', built: true, icon: 'o_oldHabits', weight: 1, side: 'player', params: { fights: 1 }, harsh: { fights: 3 },
      line: p => ((p && p.fights) || 1) > 1 ? 'A piece of yours set where a piece of the same rank (or a trap, or your book) stood at the start of any of your last three fights starts this fight revealed.'
        : 'A piece of yours set where a piece of the same rank (or a trap, or your book) stood at the start of your last fight starts this fight revealed.',
      state: g => g && g.phase === 'deploy' ? 'A pale numeral marks where each rank stood last fight.' : '',
      howto: 'Your last setup is kept as you leave deployment. In the master’s fight a pale numeral marks each square you used and what stood there; a piece of that rank (or a trap, or the Lullaby) set on it again starts face up, and wears no disguise. Both 2s count as rank 2, both 1s as rank 1.',
    },
    brand: {
      name: 'The Brand', built: true, icon: 'o_brand', weight: 2, groups: ['rankBend'], side: 'player', pricesAs: true,
      // Its rank is dealt with the descent (Run.ordealsFor: { rank }, and { also } in its harsh form).
      line: p => brandLine(p && p.rank),
      state: g => { const b = g && g.mods && g.mods.player.ord_brand; return b && b.rank === 'mine' ? 'Misfiled: your traps.' : b && b.rank ? `Misfiled: ${rankWords(b.rank)}.` : ''; },
      howto: 'The misfiled rank is dealt with the descent and printed from the floor’s first room, so a whole floor can be spent getting ready. A misfiled piece fights as 1: a 3 clears no trap, a runner steps one square, a seer has no draw-back, a 1 neither strikes nor drags its killer down, and its abilities sleep. Your doctrine and relics still work. Misfiled pieces are priced as 1s against the host.',
    },
    firstStitch: {
      name: 'The First Stitch', built: true, icon: 'o_firstStitch', weight: 2, side: 'enemy', params: { min: 5 }, harsh: { min: 1 },
      line: p => `Each of its ${((p && p.min) || 5) <= 1 ? 'movers' : ranksFrom((p && p.min) || 5)} is stitched once: the first fight that would destroy it leaves it standing, revealed. What happens to your piece is unchanged.`,
      state: g => { const k = g && g.memo && g.memo.enemy.struck; const n = k ? Object.keys(k).length : 0; return n ? `Struck: ${n} of its pieces (the cut thread). The rest still hold their stitch.` : 'No stitch is cut yet.'; },
      howto: 'Where only its officer would fall, nothing falls and your attacker stands its ground (both are shown). Where both would fall (a tie, a martyr’s or a Grudge piece’s revenge), only yours falls. A struck horror wears a cut violet thread, and the next blow finishes it. A mended horror comes back still struck.',
    },
    skinForSkin: {
      name: 'Skin for Skin', built: true, icon: 'o_skinForSkin', weight: 2, groups: ['rankBend'], side: 'player',
      line: () => 'A mover of yours that destroys one of its movers takes that mover’s rank for the rest of the fight.',
      state: g => { const k = g && g.memo && g.memo.player.skin; const n = k ? Object.keys(k).length : 0; return n ? `Skins worn: ${n}.` : 'No skin worn yet.'; },
      howto: 'A piece that wins a fight against a horror mover and stands takes the rank that horror fought at (its chalk numeral shows it). Clearing a trap, a tie and a trade give no skin. A skinned piece is never traded. Your 1 that strikes the Cyclops becomes a 7 and keeps its strike.',
    },
    glutton: {
      name: 'The Glutton', built: true, icon: 'o_glutton', weight: 2, groups: ['rankBend'], side: 'enemy', params: { k: 1 }, harsh: { k: 2 },
      line: p => `Each of its movers that destroys a piece of yours fights ${rankHigher((p && p.k) || 1)} for the rest of the fight.`,
      state: g => { const k = g && g.memo && g.memo.enemy.fed; const n = k ? Object.keys(k).length : 0; return n ? `Fed: ${n} of its pieces.` : 'None of its pieces has fed.'; },
      howto: 'A meal is any fight a horror mover wins and stands from, a strike included; traps, ties and draw-backs feed nothing. A fed horror is shown, and its chalk numeral says what it fights at now. A horror fed up to 7 can be struck by your 1.',
    },
    movingDay: {
      name: 'Moving Day', built: true, icon: 'o_movingDay', weight: 2, side: 'player', params: { n: 2 }, harsh: { n: 1 }, sooner: p => ({ n: Math.max(1, ((p && p.n) || 2) - 1) }),
      line: p => `After every ${(p && p.n) || 2} losses in your army, before your move, the horrors swap two pieces of yours that stand side by side.`,
      state: g => everyState(g, 'movingDay', 2, 'Moving day'),
      howto: 'The horrors choose the two from what they can see: where your pieces stand, which have moved, and what their marks think. Any two of yours that stand side by side may be swapped, traps and the Lullaby too. It is not a move: neither is marked as moved, and both keep what is known of them. A hand-cart marks the two until your move ends.',
    },
    wetPowder: {
      name: 'Wet Powder', built: true, icon: 'o_wetPowder', weight: 1, side: 'player', params: { min: 5 }, harsh: { min: 4 },
      line: p => { const m = (p && p.min) || 5; return `Your traps stop only horrors of rank ${m - 1} or lower; ${aRank(m)} that attacks one clears it, as a 3 does.`; },
      state: g => { const v = g && g.mods && g.mods.player.ord_wetPowder; const m = (v && v.min) || 5; return `Your traps stop only its ${m - 1}s and lower.`; },
      howto: 'Its officers walk through your traps as a 3 does. A Barbed trap still takes the one that clears it down. Its 3s still clear traps; St. Wren’s Candle Stubs still stops them.',
    },
    noRetreat: {
      name: 'No Retreat', built: true, icon: 'o_noRetreat', weight: 2, groups: ['gate'], side: 'player', params: {}, harsh: { forward: true },
      line: p => p && p.forward ? 'Your pieces may only move forward, except along your own back row.' : 'Your pieces may not move toward your own back row: forward and sideways only.',
      state: () => 'Forward and sideways only.',
      howto: 'Only the squares a piece may take light when you choose it. A runner still flies forward or sideways, and a piece on your back row may still slide along it.',
    },
    closeQuarters: {
      name: 'Close Quarters', built: true, icon: 'o_closeQuarters', weight: 2, side: 'player', params: { k: 1 }, harsh: { k: 2 },
      line: p => ((p && p.k) || 1) > 1 ? 'When two pieces one or two ranks apart fight (a 5 and a 4, or a 5 and a 3), both fall. A 1’s strike and Ironclad still hold.'
        : 'When two pieces one rank apart fight (a 5 and a 4), both fall. A 1’s strike and Ironclad still hold.',
      state: () => 'One rank apart, both fall.',
      howto: 'It holds for both sides, at the ranks the two fight at. A strike still wins, and an Ironclad piece of the higher rank keeps its fight. A draw-back that saves a trade (a seer’s own, Wary) still saves one; Steel, the Lantern and the Planchette save only losses.',
    },
    pretender: {
      name: 'The Pretender', built: true, icon: 'o_pretender', weight: 2, groups: ['rankBend'], side: 'player', pricesAs: true, params: { crowns: 1 }, harsh: { crowns: 2 },
      line: p => ((p && p.crowns) || 1) > 1 ? 'Your two highest ranks on the board fight as 1; when the last of one falls, the next rank down takes its crown.'
        : 'Your highest rank on the board fights as 1; when the last of it falls, the next rank down takes the crown.',
      state: g => { if (!g || !g.armies) return ''; const top = Engine.liveRanksPublic(g, 'player').slice(0, ((g.mods.player.ord_pretender || {}).crowns) || 1); return top.length ? `Crowned: ${ranksWords(top)}.` : ''; },
      howto: 'The crowned rank fights as 1 and keeps its work (a crowned 3 still clears traps). The horrors know which rank wears the crown, not which piece. Crowned pieces are priced as 1s against the host.',
    },
    heavyCoat: {
      name: 'The Heavy Coat', built: true, icon: 'o_heavyCoat', weight: 2, groups: ['rankBend'], side: 'player', pricesAs: true, params: { k: 1 }, harsh: { k: 2 },
      line: p => `Each piece of yours fights ${rankLower((p && p.k) || 1)} for every ability it holds (curses aside), never below 1.`,
      state: () => 'Each ability weighs a rank.',
      howto: 'Every copy of an ability counts, and the Copying Press counts as it says (as if each had learned it twice); a curse weighs nothing, and so does a trap’s. The horrors cannot see a hidden piece’s abilities, so they read it as plain until a fight shows it. Pieces are priced at the rank they fight at.',
    },
    undertow: {
      name: 'The Undertow', built: true, icon: 'o_undertow', weight: 2, groups: ['gate'], side: 'player', params: {}, harsh: { any: true },
      line: p => p && p.any ? 'While any piece of yours stands beside a horror, your move must be an attack, by any piece of yours.'
        : 'While a piece of yours that has moved stands beside a horror, your move must be an attack, by any piece of yours.',
      state: g => g && g.phase === 'battle' && Engine.undertowOn && Engine.undertowOn(g, 'player') ? 'The undertow: you must attack.' : 'You may move freely.',
      howto: 'A piece that has never moved does not compel. Your free actions (Steel, a trade, Forward!) stay open before the move. If you have no attack at all, it gives way, and the horrors learn that your hidden pieces beside theirs could not attack.',
    },
    ebb: {
      name: 'The Ebb', built: true, icon: 'o_ebb', weight: 2, groups: ['rankBend'], side: 'player', params: { n: 2 }, harsh: { n: 1 }, sooner: p => ({ n: Math.max(1, ((p && p.n) || 2) - 1) }),
      line: p => `After every ${(p && p.n) || 2} losses in your army, each mover of yours that has not yet fought sinks one rank, never below 1.`,
      state: g => everyState(g, 'ebb', 2, 'Ebb'),
      howto: 'A piece has fought once it attacked, was attacked, drew back, or met a trap; one fight keeps it safe all fight. An Eye’s sight is not a fight. A sunk piece wears a tide line and its chalk numeral.',
    },
    lesserHand: {
      name: 'The Lesser Hand', built: true, icon: 'o_lesserHand', weight: 2, side: 'player', params: { k: 4 }, harsh: { k: 3 },
      line: p => ((p && p.k) || 4) <= 3 ? 'A piece that attacks one three or more ranks above it wins: a 4 takes a 7, a 3 a 6, a 2 a 5, a 1 a 4. Ironclad still holds.'
        : 'A piece that attacks one four or more ranks above it wins: a 3 takes a 7, a 2 a 6, a 1 a 5. Ironclad still holds.',
      state: () => 'Attacking far up wins.',
      howto: 'It holds for both sides: her Moths fly at your officers, and your small pieces kill hers. Attacking down still wins. Ironclad and a Walking Engine refuse it, as they refuse a 1’s strike.',
    },
    candles: {
      name: 'Candles for the Dead', built: true, icon: 'o_candles', weight: 2, side: 'player', params: { radius: 1 }, harsh: { radius: 2 },
      line: p => ((p && p.radius) || 1) > 1 ? 'Where a horror falls she sets a candle that burns all fight: a piece of yours within two squares of it is revealed.'
        : 'Where a horror falls she sets a candle that burns all fight: a piece of yours on or beside it is revealed.',
      state: g => { const c = g && g.memo && g.memo.player.candles; return c && c.length ? `Candles burning: ${c.length}.` : 'No candle lit yet.'; },
      howto: 'A horror that falls attacking lights its candle where it stood. After every move the candles look, as the Eyes do; they cost no sanity. The Hand Mirror shuts them.',
    },
    familyLikeness: {
      name: 'Family Likeness', built: true, icon: 'o_familyLikeness', weight: 3, side: 'player', showdown: true, params: {}, harsh: { spread: 1 },
      line: p => p && p.spread ? 'When a piece of yours is revealed, every piece of yours of the same rank, or one rank either side, is revealed with it.'
        : 'When a piece of yours is revealed, every piece of yours of the same rank is revealed with it.',
      state: () => 'One revealed, its rank revealed.',
      howto: 'However it is shown (a fight, an Eye, a dream), its whole rank turns face up with it. Both 2s share a rank, and both 1s. Traps and the Lullaby never. The others’ abilities stay hidden; a piece raised later comes back face down.',
    },
    seenIsSpent: {
      name: 'Seen Is Spent', built: true, icon: 'o_seenIsSpent', weight: 3, side: 'player', showdown: true, params: { n: 3, min: 5 }, harsh: { n: 2, min: 4 }, sooner: p => Object.assign({}, p, { n: Math.max(1, ((p && p.n) || 3) - 1) }),
      line: p => `After every ${(p && p.n) || 3} losses in the host, your highest-ranked face-up piece of rank ${(p && p.min) || 5} or more falls (among equals, the one farthest forward).`,
      state: g => everyState(g, 'seenIsSpent', 3, 'Seen is Spent strikes', true),
      howto: 'Only a piece face up can be spent: a disguised piece is safe, and so is one a trade has hidden again. It falls with no killer, so nothing that needs one fires.',
    },
    rider: {
      name: 'The Rider', built: true, icon: 'o_rider', weight: 3, groups: ['gate'], side: 'player', showdown: true, params: { n: 2 }, harsh: { n: 1 }, sooner: p => ({ n: Math.max(1, ((p && p.n) || 2) - 1) }),
      line: p => `After every ${(p && p.n) || 2} losses in your army the horrors choose which of your moved pieces must move; you choose where.`,
      state: g => g && g.phase === 'battle' && Engine.riderNow && Engine.riderNow(g, 'player') ? 'Ridden: the ringed piece must move first.' : everyState(g, 'rider', 2, 'The rider chooses'),
      howto: 'It chooses from what the horrors can see: one of your pieces that has moved and has a free square or a horror beside it. The ringed piece makes your turn’s first move; if its only moves are attacks, it attacks. If it cannot move at all, the turn is free and the piece is shown.',
    },
    frost: {
      name: 'The Frost', built: true, icon: 'o_frost', weight: 2, ease: 2, groups: ['gate'], side: 'player',
      params: { ranks: 1 }, harsh: { ranks: 2 },
      line: p => freezeLine('frozen', (p && p.ranks) || 1), state: freezeState('frozen', 'Frozen'),
      howto: 'A frozen piece cannot move or attack while its rank is frozen; it defends as ever, keeps its abilities, and may still trade. Both 2s share a rank, and both 1s. The ranks come out of a bag of those you still have, so every rank is frozen once before any is frozen twice. A hidden piece of yours that moves while a rank is frozen tells the horrors it is not of that rank, and its card says so.',
    },
    lookingGlass: {
      name: 'The Looking-Glass', built: true, icon: 'o_lookingGlass', weight: 3, ease: 3, groups: ['rankBend'], side: 'player', pricesAs: true,
      line: () => 'Your ranks fight upside down: 7 as 1, 6 as 2, 5 as 3, 3 as 5, 2 as 6, 1 as 7. Each keeps its work.',
      state: () => 'Your ranks fight upside down.',
      howto: 'Your 4s are unchanged. Your 3s still clear traps, your runners still fly, your 1s strike a horror that fights at 7 and your martyrs still drag their killer down; your 7s, fighting as 1, have no strike. The horrors you meet are sized for the ranks your pieces fight at.',
    },
    turncoats: {
      // Run-level: the turned pieces join the host as the lineup is locked (Run.turncoatsNow, Run.hostFor); in the fight
      // they are pieces of the horrors' like any other (g.turned names them, in no view).
      name: 'Turncoats', built: true, icon: 'o_turncoats', weight: 2, side: 'enemy', params: { n: 3 }, harsh: { n: 5, abilities: true },
      line: p => `Your ${numWord((p && p.n) || 3)} strongest benched pieces fight for the horrors, ${p && p.abilities ? 'with' : 'without'} their abilities.`,
      state: g => {
        const l = g && g.turned && g.turned.list;
        if (!l) return '';
        return l.length ? `Turned: ${turnedWords(l.map(x => x.type))}.` : 'Nothing of yours on the bench turns.';
      },
      howto: 'The bench is ranked by strength (abilities aside), then by rank, the newest first. As the lineup is locked the turned pieces join the host on top of what your lineup buys; where its rows are full, each takes the place of its weakest mover. They fight as their kind fights for anyone (a turned 7 is a 7 of the horrors). They come back to your roster after the fight, and destroying one earns no kill. Field your heavies yourself, or bench 1s and 2s.',
    },
    turningGlass: {
      name: 'The Turning Glass', built: true, icon: 'o_turningGlass', weight: 3, ease: 3, groups: ['rankBend'], side: 'player', showdown: true,
      params: { n: 2 }, harsh: { n: 1 }, sooner: p => ({ n: Math.max(1, ((p && p.n) || 2) - 1) }),
      line: p => `After each ${p?.n || 2} losses in your army, the glass flips between printed and reversed ranks.`,
      state: g => g && Engine.glassTurned(g, 'player') ? 'Turned: your ranks fight upside down.' : 'Your ranks fight as printed.',
      howto: 'While the glass is turned it is the Looking-Glass: 7 as 1, 6 as 2, 5 as 3, 3 as 5, 2 as 6, 1 as 7, your 4s unchanged, and each rank keeps its work. The log says when it turns, before your move.',
    },
    pinning: {
      name: 'The Pinning', built: true, icon: 'o_pinning', weight: 3, ease: 3, groups: ['gate'], side: 'player', showdown: true,
      params: { ranks: 2 }, harsh: { ranks: 3 },
      line: p => freezeLine('pinned', (p && p.ranks) || 2), state: freezeState('pinned', 'Pinned'),
      howto: 'The Frost with more ranks frozen at once, drawn from the same kind of bag; it never pins every rank you have (with two left, one is pinned; with one, none). A pinned piece defends as ever and may still trade. A hidden piece of yours that moves while a rank is pinned tells the horrors it is not of that rank.',
    },
    drowningVault: {
      name: 'The Drowning Vault', built: true, icon: 'o_drowningVault', weight: 3, side: 'player', showdown: true, params: { at: [1 / 3, 2 / 3] }, harsh: { at: [1 / 4, 1 / 2] },
      line: p => p?.at?.[0] === 1 / 4 ? 'The sea floods both edges when your army loses a quarter and then half of its starting field.' :
        'The sea floods both edges when your army loses one third and then two thirds of its starting field.',
      state: g => {
        const v = g && Engine.vaultOf(g);
        if (!v) return '';
        if (v.next == null) return 'The sea has taken all it will.';
        const left = Math.max(0, v.next - Engine.armyLoss(g, 'player'));
        return `The sea advances after ${left} more ${left === 1 ? 'loss' : 'losses'} in your army.`;
      },
      howto: 'The first time it takes the two back rows, the second the rows before them, so the board narrows from both ends. Ripples mark the rows one loss before the sea comes in. Every piece standing there drowns, yours and theirs, traps too: it is shown and falls with no killer, so nothing that needs a killer fires. Each Volume floats to the nearest empty square of the next row toward the middle and is shown; it is not marked as moved. A piece that stands up again (a mend, a raise) uses the nearest dry row.',
    },
  };
  for (const id of Object.keys(ORDEALS)) Object.assign(ORDEALS[id], { id, groups: ORDEALS[id].groups || [], side: ORDEALS[id].side || 'player', ease: ORDEALS[id].ease != null ? ORDEALS[id].ease : ORDEALS[id].weight });
  // Never two of a group on a second draw (a Terrors hook): two rank bends, or two gates that would lapse as one.
  const ORDEAL_GROUPS = { rankBend: ['lookingGlass', 'turningGlass', 'brand', 'pretender', 'heavyCoat', 'skinForSkin', 'ebb', 'glutton', 'outOfPlace'],
    gate: ['frost', 'pinning', 'wearyFeet', 'noRetreat', 'undertow', 'rider'] };
  // Pairs never dealt together ('wall': any walled master; 'brand:sapper': the Brand on your 3s).
  const ORDEAL_EXCLUDE = [['familyLikeness', 'seenIsSpent'], ['brand:sapper', 'wall'], ['brand:mine', 'wall']];
  /* The ordeals' reserves (docs/TERRORS.md 15; once Terrors 3 and 5): Sealed Ordeals hides a master's ordeals (its deck
   * shown) until the battle begins, after the lineup is locked; Two Ordeals brings a second from its deck (or its
   * floor's pool), sealed too while Sealed Ordeals is on. Each is a reserve id (C.TERROR_RESERVES). */
  const ORDEAL_TERRORS = { seal: 'sealed', second: 'two' };
  const ordealLine = (o) => { const O = ORDEALS[o.id]; return O ? O.line(o.params || O.params || null) : ''; };
  // The ordeal's state for the fight bar ('' when it has none).
  const ordealState = (o, g) => { const O = ORDEALS[o.id]; return O && O.state ? O.state(g, o) : ''; };
  /* An ordeal's lines in a master's box and Fight rules: "Ordeal: The Frost. <its line>", and a gate's give-way line.
   * A sealed ordeal (a Terrors hook) names its deck instead. */
  function ordealLines(ordeals) {
    const out = [];
    for (const o of ordeals || []) {
      const O = ORDEALS[o.id];
      if (!O) continue;
      if (o.sealed) {
        const may = (o.deck || []).filter(id => ORDEALS[id] && ORDEALS[id].built).map(id => ORDEALS[id].name);
        out.push(may.length > 1 ? `Ordeal: sealed until the fight begins: ${may.slice(0, -1).join(', ')} or ${may[may.length - 1]}.`
          : may.length ? `Ordeal: sealed until the fight begins, though it can only be ${may[0]}.` : 'Ordeal: sealed until the fight begins.');
        continue;
      }
      out.push(`Ordeal: ${O.name}. ${ordealLine(o)}`);
    }
    if ((ordeals || []).some(o => !o.sealed && ORDEALS[o.id] && ORDEALS[o.id].groups.indexOf('gate') >= 0)) out.push(GIVE_WAY);
    return out;
  }
  const BOSS_BY_ACT = { 1: 'curator', 2: 'restorer', 3: 'vigil', 4: 'mourner', 5: 'climber', 6: 'sleeper' };
  // Each master's deck (docs/ORDEALS.md 2.1).
  const BOSS_DECKS = { curator: ['outOfPlace', 'wearyFeet'], watchman: ['oldHabits', 'brand'], restorer: ['firstStitch', 'skinForSkin'], lodger: ['glutton', 'movingDay'],
    vigil: ['frost', 'wetPowder'], follower: ['lookingGlass', 'noRetreat'], mourner: ['closeQuarters', 'pretender'], unpicker: ['lookingGlass', 'heavyCoat', 'undertow'],
    climber: ['ebb', 'turncoats'], mothmother: ['lesserHand', 'candles'], sleeper: ['turningGlass', 'familyLikeness', 'seenIsSpent'], mare: ['pinning', 'rider', 'drowningVault'] };
  for (const id of Object.keys(BOSS_DECKS)) if (BOSSES[id]) BOSSES[id].deck = BOSS_DECKS[id].slice();
  // A master's text (every master brings an ordeal since stage 4, so no text speaks of an asleep twist any more).
  const bossText = b => b.text;
  const BOSS_POOL = { 1: ['curator', 'watchman'], 2: ['restorer', 'lodger'], 3: ['vigil', 'follower'], 4: ['mourner', 'unpicker'], 5: ['climber', 'mothmother'], 6: ['sleeper', 'mare'] };

  /* Terrors (docs/TERRORS.md 15, which overrides sections 2 and 14; the owner, 8 Dec 2026: the first five felt weak and
   * outdated). Five rules, one added at each Terror and kept by the ones below; each bends what the game is about (who
   * strikes, what you carry down, how you set up, what stays dead, how the descent ends) rather than a number. A win at
   * Terror n with an expedition opens Terror n+1 for that expedition only. */
  const TERROR = {
    rest: 5, sanity: 6, scale: 1.1, over: 2, inn: 5,          // the reserves' numbers (Lean Nights, The Host Swells)
    tithe: { sanity: 8, silver: 40 },                         // The Tithe's prices at each stair
    unquiet: [1, 1, 1, 2, 2, 2],                              // The Unquiet Host: horrors that rise again, by floor
    remember: { elite: 1, boss: 3 },                          // They Remember: how many of your last setups each recalls
  };
  const TERRORS = [
    { n: 1, id: 'press', name: 'The Press', line: 'In every fight the horrors’ strongest piece fights with Relentless (once a fight, after it wins an attack, it attacks again). In an elite or master fight their two strongest do. The horrors also play Exploitation: once a turn, when one of theirs destroys a piece of yours that was already revealed, another of theirs may step one square.' },
    { n: 2, id: 'tithe', name: 'The Tithe', line: `At each stair down the house takes a tithe of your choosing: one of your relics, ${TERROR.tithe.sanity} sanity, ${TERROR.tithe.silver} silver, or a piece, who sits out the floor below.` },
    { n: 3, id: 'remember', name: 'They Remember', line: 'Old Habits stands in every elite and master fight: a piece of yours set where a piece of its rank (or a trap, or your book) stood at the start of your last fight starts revealed. A master remembers your last three. In every fight the horrors may Probe once: a horror beside a hidden piece of yours learns whether it ranks above, level with or below it, and you learn the same of that horror.' },
    { n: 4, id: 'unquiet', name: 'The Unquiet Host', line: 'In every fight the first horror to fall rises again, hidden, on their back row. From Floor IV, the first two.' },
    { n: 5, id: 'both', name: 'The Vault Keeps Both', line: 'On Floor VI both masters wait. When the first falls the second wakes at once, with no rest between; a piece that fell to the first cannot be fielded against the second, and both masters’ ordeals take their harsh form.' },
  ];
  // Reserves (docs/TERRORS.md 15). All off. A bot run may name them in opts.reserves. The first five were the Terrors
  // until 8 Dec 2026; the last four are in the game as Reading Room bargains (lightSleep, nameFaces, harshForm,
  // dreadToll), this floor's master only.
  const TERROR_RESERVES = {
    crowded: { on: false, name: 'Crowded Halls', line: 'Every floor holds one more elite fight.' },
    lean: { on: false, name: 'Lean Nights', line: `You go down with ${TERROR.sanity} less sanity, a night’s rest restores ${TERROR.rest} less, and the inn restores ${INN.restore - TERROR.inn}.` },
    sealed: { on: false, name: 'Sealed Ordeals', line: 'A master’s ordeal is hidden, its deck revealed, until the fight begins.' },
    swell: { on: false, name: 'The Host Swells', line: 'The horrors bring stronger hosts, masters included. A Floor VI master raises one copied piece a rank.' },
    two: { on: false, name: 'Two Ordeals', line: 'Every master brings a second ordeal, sealed as well while Sealed Ordeals is in force.' },
    lightSleepers: { on: false, name: 'Light Sleepers', line: 'Masters’ recurring twists and some ordeals trigger after fewer losses.' },
    knownFaces: { on: false, name: 'Known Faces', line: 'Every elite and master starts the fight knowing two of your pieces, never your book and never a disguised piece.' },
    dread: { on: false, name: 'Dread', line: 'Seeing a horror that already costs sanity costs 1 more.' },
    harsh: { on: false, name: 'Harsh Ordeals', line: 'Every master’s ordeal takes its harsh form.' },
  };
  // Held levers (docs/TERRORS.md 3.2d), switched off. Turned on only if a curve gate fails.
  const HELD_LEVERS = { floor1: false, restTaper: false, deepMines: false };
  // Rows of rooms before the master (docs/TERRORS.md 14): Floor I stays short.
  const FLOOR_ROWS = [3, 4, 4, 5, 5, 5];
  // One release: old callers still read DEPTHS. The lines are the Terrors'.
  const DEPTHS = TERRORS.map(t => t.line);

  // Each room names its core. Its floor contributes one seeded detachment, with
  // separate elite escorts where a more specialized host would fill the rows.
  const DETACHMENTS = [
    ['', 'seer', 'runner mine'],
    ['sapper seer', 'major runner mine', 'colonel runner assassin mine'],
    ['sapper runner martyr', 'major seer assassin mine', 'captain sapper runner martyr mine'],
    ['major runner assassin mine', 'colonel sapper seer martyr mine', 'warlord major sapper runner assassin mine'],
    ['captain major sapper seer mine', 'warlord colonel runner seer martyr mine', 'captain major sapper runner runner assassin mine'],
    ['colonel sapper runner seer assassin mine', 'warlord major runner seer assassin martyr mine', 'captain colonel sapper runner seer assassin mine mine'],
  ];
  const ELITE_DETACHMENTS = [
    ['sapper mine', 'seer sapper mine', 'runner sapper mine mine'],
    ['sapper seer mine', 'major sapper runner mine mine', 'colonel sapper runner assassin mine mine'],
    ['sapper runner martyr mine mine', 'major seer sapper assassin martyr mine', 'captain sapper runner martyr mine mine mine'],
    ['major sapper runner seer assassin mine', 'colonel sapper seer martyr mine mine', 'warlord major sapper runner assassin mine mine'],
    ['captain major sapper runner seer assassin mine', 'warlord colonel sapper seer martyr mine mine', 'captain major sapper runner runner assassin mine mine'],
    ['colonel sapper runner seer assassin martyr mine mine', 'warlord major sapper seer assassin martyr mine mine', 'captain colonel sapper runner runner seer assassin mine'],
  ];

  function enemyArmy(act, kind, enc, rng, capacity, swell = false) {
    const pool = (kind === 'elite' ? ELITE_DETACHMENTS : DETACHMENTS)[act - 1];
    const core = enc.core.split(' ');
    const detachment = pool[Math.floor(rng() * pool.length)];
    const pieces = core.concat(detachment ? detachment.split(' ') : []);
    const army = { banner: 1 };
    for (const type of pieces) army[type] = (army[type] || 0) + 1;
    if (swell) swellArmy(army, capacity, core);
    return army;
  }

  function swellArmy(army, capacity, keep = []) {
    if (Engine.armySize(army) < capacity) army.major = (army.major || 0) + 1;
    else {
      const from = ['runner', 'martyr', 'seer', 'assassin', 'sapper', 'major', 'colonel', 'captain']
        .find(type => (army[type] || 0) > keep.filter(t => t === type).length);
      if (!from) return;
      if (--army[from] === 0) delete army[from];
      const to = PROMOTE[from] || 'sapper';
      army[to] = (army[to] || 0) + 1;
    }
  }

  /* ---------- Starting parties ---------- */
  /* ---------- The expeditions ----------
   * Every rank keeps its Stratego role in every party; a party changes what its pieces are called,
   * how they look, one rule of the fight (its doctrine) and how it grows during a descent (its track). */
  const STARTS = {
    grandarmy: { name: 'The Grand Army Post', unlock: null, short: "Veterans of the town's Grand Army recently returned from the war.", cap: 13,
      text: 'The Wrenhaven post has sent its veterans below, in the hope that what was found beneath Marrow’s library might restore what they lost in the war.',
      names: { warlord: 'Colonel', captain: 'War Eagle', colonel: 'Drum Major', major: 'Orderly Sergeant', sapper: 'Engineer', runner: 'Courier', seer: 'Field Photographer', assassin: 'Sharpshooter', martyr: 'Color Bearer', mine: 'Torpedo' },
      doctrine: { name: 'Formation', text: 'Ties won beside a friend. A friend on a diagonal of the horror supports your attack too. Forward! once a fight. Before each fight, a secret order of the day. When a veteran (5 kills) destroys a horror, the horrors beside it falter: no attack on their next turn.' },
      signature: { id: 'steel', name: 'Steel', key: 'E', text: 'Once a fight, for sanity: a losing attack draws back.' },
      track: { name: 'Veterans', text: 'Kills 5, 15, 25: an ability. Every 10th kill: a rank, up to 6. The tenth time your veterans (5 kills) destroy a kind of horror, that kind starts revealed for the rest of the descent. Rest sites: a piece with 10 kills is mentioned in dispatches, and another piece learns one of its abilities.' },
      tags: ['tempo'],   // the doctrine's own tags add no reward affinity (docs/ROGUELIKE.md 6)
      mods: { formation: true, forward: 1, steel: 1 , orders: true, memory: true, diagSupport: true, morale: true }, run: { fieldPromote: 10, veterans: true, mentions: true },
      units: ['warlord', 'major', 'sapper', 'runner', 'assassin', 'mine'], relics: ['pallid_mask'], tactics: ['close_order'], silver: 40, sanity: 40 },
    dig: { name: 'The Antiquarian Society’s Dig', unlock: null, short: "Local antiquarians and hired navvies in search of what lies beneath the library.", cap: 13,
      text: 'The Antiquarian Society has hired navvies and terriers to investigate the source of the power discovered beneath the library.',
      names: { warlord: 'Navvy', captain: 'Foreman', colonel: 'Ganger', major: 'Pitman', sapper: 'Antiquarian', runner: 'Terrier', seer: 'Jackdaw', assassin: 'Rat', martyr: 'Exploder', mine: 'Open Shaft' },
      animals: ['runner', 'seer', 'assassin'],
      doctrine: { name: 'Tunnels', text: 'Tunnel under one square of shelving or water. Pick and shovel: twice a fight, a 3 digs out shelving beside it, and is revealed. Laying the walls: before each fight, move two walls. Burrow: a 3, instead of moving, opens a mouth on shelving or water beside it, or in the stone around the board, and is revealed. The second mouth joins the two. A piece that steps into one comes out beside the other. Either side may.' },
      signature: { id: 'shaft', name: 'The Shaft', key: 'G', text: 'Tunnel from one wall or water tile to another. Pick a piece beside the entrance, then a highlighted empty square at the far end. One of your turn’s actions, once a fight.' },
      track: { name: 'Finds', text: 'Two finds hide in the walls of every fight: dig them out and keep them if you win. One find in three is an artefact. A relic from 1 win in 3, and from every elite and master. Each floor has a dig site: a fight among more shelving, with four finds.' },
      mods: { tunnel: true, demolish: 2, shaft: true , layWalls: 2, burrow: true}, run: { finds: 0.34, findsSure: true , buried: 2, digSite: true },
      units: ['warlord', 'major', 'sapper', 'sapper', 'runner', 'assassin', 'mine'], relics: ['pallid_mask'], tactics: ['into_gallery'], silver: 50, sanity: 40 },
    burglars: { name: 'The Burglars’ Crew', unlock: { floor: 2 }, short: "A crew of Boston cracksmen, hired to steal.", cap: 11,
      text: 'Cracksmen off the Boston boats, paid by a private patron to bring back a volume said to hold some of the power discovered below.',
      names: { warlord: 'Fence', captain: 'Cracksman', colonel: 'Bruiser', major: 'Dipper', sapper: 'Housebreaker', runner: 'Linkboy', seer: 'Lookout', assassin: 'Cat-burglar', martyr: 'Stooge', mine: 'Bell-wire' },
      doctrine: { name: 'Every face a lie', text: 'Three free disguises, which hold when moving. Sleight once a fight. 1s and 3s step two. An attack from behind fights two ranks higher. Once a fight, 40 silver buys one hidden horror onto your side for the fight. You do not learn what it is. At 100 silver, twice. Not their book.' },
      signature: { id: 'jemmy', name: 'The Jemmy', key: 'G', text: 'Once a fight, free: learn a hidden horror beside you. They never learn which.' },
      track: { name: 'The take', text: 'Silver ×1.5. Traders 25% off, buy what you sell them, and keep one stolen relic under the counter.' },
      tags: ['deceive'],
      mods: { masks: 1, masksHold: true, sleight: 1, lightFeet: true, jemmy: true , backstab: true}, run: { silverMult: 1.5, discount: 0.25 , fence: true},
      units: ['warlord', 'sapper', 'runner', 'assassin', 'assassin'], relics: ['pallid_mask', 'many_faces'], tactics: ['slip_away'], silver: 70, sanity: 36 },
    order: { name: 'The Order of the Quiet Tide', unlock: { floor: 3 }, short: "Members of the Cult seeking endless power.", cap: 13,
      text: 'Hearers and Binders who walked out of the Order, certain that the discoveries beneath the library vindicate their old faith.',
      names: { warlord: 'Arm of the Tide', captain: 'Cultist', colonel: 'Thurifer', major: 'Acolyte', sapper: 'Binder', runner: 'Familiar', seer: 'Parrot', assassin: 'Snatcher', martyr: 'Offering', mine: 'Chalk Sign' },
      animals: ['runner', 'seer'],
      doctrine: { name: 'The tide gives back', text: 'Once a fight, 6 sanity: a fallen piece rises, face down, on your back row. Every second of yours that falls adds a raising. At or above half sanity, a piece of yours that falls leaves flood you can walk. The first horror to enter it falls, and the flood dries. Raising the piece dries its flood. While Lucid, each pool spreads one square at the end of your turn. Sanity spent on rites this fight still counts toward your flood.' },
      signature: { id: 'hymn', name: 'The Hymn', key: 'G', text: 'Once a fight, free: two of your pieces side by side become one, a rank above the higher, revealed. The other falls.' },
      track: { name: 'Rites and Bindings', text: 'Rites: +1 raise per elite, +2 per master. Rest sites: bind two pieces into one, marked by the tide.' },
      mods: { hymn: true , offerings: true, drowned: true, tidepool: true}, run: { raise: 1, raiseCost: 6, rites: true, riteElite: 1, riteMaster: 2, binding: true, tideDue: true },
      units: ['warlord', 'major', 'sapper', 'runner', 'assassin', 'martyr', 'martyr'], relics: ['pallid_mask'], tactics: ['tide_returns'], silver: 20, sanity: 44 },
    kennel: { name: 'The Ratcatcher’s Kennel', unlock: { floor: 4 }, short: "The town’s ratcatcher and his dogs, bound for Wrenhaven’s last unsearched cellar.", cap: 20,
      text: 'The ratcatcher, his trapper and his dogs have cleared every cellar in Wrenhaven but this one. The new trade in relics has made it worth their while.',
      names: { warlord: 'Mastiff', captain: 'Ratcatcher', colonel: 'Dog Warden', major: 'Gamekeeper', sapper: 'Trapper', runner: 'Terrier', seer: 'Canary', assassin: 'Poisoner', martyr: 'Mad Dog', mine: 'Gin Trap' },
      animals: ['warlord', 'runner', 'martyr'],
      doctrine: { name: 'The pack', text: 'Dogs step two and win ties beside a dog. Scent: as the fight begins, each dog on your front row learns how many traps the horrors set up in its file. Three around a horror drag it down. 13 set up; the rest come out as yours fall. At 12 dogs, up to three share a square; an attack kills only the top. At 16, five. The Whistle can pile them.' },
      signature: { id: 'whistle', name: 'The Whistle', key: 'G', text: 'Once a fight, instead of moving: every dog steps toward a square. They learn which are dogs.' },
      track: { name: 'Litters', text: 'After each master, a Terrier per 3 dogs. New 1s and 2s bring an ability.' },
      mods: { pack: ['warlord', 'runner', 'martyr'], scent: true, whistle: true , mob: true}, run: { litters: true, follows: 3, runts: true , underfoot: 0.5},
      units: ['warlord', 'major', 'sapper', 'runner', 'runner', 'runner', 'assassin', 'martyr', 'mine'], relics: ['pallid_mask'], tactics: ['run_them_down'], silver: 40, sanity: 40 },
    asylum: { name: 'The Alienist’s Asylum', unlock: { floor: 5 }, short: "An alienist, his attendants, and the patients who dreamt of the library.", cap: 12,
      text: 'The alienist from the hill asylum descends with his attendants and patients, hoping the discoveries below will explain the singing they all heard.',
      names: { warlord: 'Attendant', captain: 'Alienist', colonel: 'Warder', major: 'Matron', sapper: 'Apothecary', runner: 'Runaway', seer: 'Somnambulist', assassin: 'Crazed', martyr: 'Nurse', mine: 'Locked Door' },
      doctrine: { name: 'Unreadable', text: 'They learn nothing from your moves. A horror beside two of yours can only attack. Under half sanity, once a fight, move one horror, even into its own side (4 sanity; free while Shaken).' },
      signature: { id: 'restraint', name: 'The Restraint', key: 'G', text: 'Once a fight, free: a revealed horror cannot act until its army loses another piece. If it survives, you may commit it to fight for you (4 sanity) or let it go.' },
      track: { name: 'Case files and Treatment', text: 'Each master: one more horror revealed a fight (up to 3). +2 sanity per held horror destroyed. Sightings cost half.' },
      mods: { unreadable: true, holdDown: true, restraint: true, treatment: true , committal: true, seize: true}, run: { caseFiles: true, sightHalf: true, toll: { free: ['runner', 'seer', 'assassin'], staff: 2 } },
      units: ['warlord', 'major', 'sapper', 'runner', 'seer', 'assassin'], relics: ['pallid_mask'], tactics: ['orderlies'], silver: 40, sanity: 48 },
    works: { name: 'The Machinist’s Works', unlock: { win: true }, short: "Machinists of the Tide Engine, sending their own creations into the depths.", cap: 10,
      text: 'Machinists from the Tide Engine’s own shop descend with a walking engine, hoping to put the newly discovered power to industrial use.',
      names: { warlord: 'Walking Engine', captain: 'Clockwork Man', colonel: 'Steam Man', major: 'Riveter', sapper: 'Fitter', runner: 'Tin Runner', seer: 'Automaton', assassin: 'Clockwork Tick', martyr: 'Shotfirer', mine: 'Live Boiler' },
      machines: ['warlord', 'captain', 'colonel', 'runner', 'seer', 'assassin'],
      doctrine: { name: 'Walking Engines', text: '6s and 7s: immune to 1s and martyrs, move every other turn. One that waits builds a steam for each action of that turn; at 3, a winning attack gives it another tactical action. At four engines, couple a line of them into one train. It still moves every other turn. On the 7×7 battlefield, a quiet step of the front takes every car and can lead them around a corner. If one falls, the train splits.' },
      signature: { id: 'overhaul', name: 'Overhaul', key: 'G', text: 'Once a fight, 3 parts: a fallen machine returns, face down.' },
      track: { name: 'Parts and fittings', text: 'Parts per horror destroyed (2 for 5+). Rest sites: fit rank (up to 7), armour, gears, plating or a boiler, let something possess a machine (a mutation, for sanity too), or scrap a piece for 2 parts.' },
      mods: { engineFive: true, engines: ['warlord', 'captain'], overhaul: ['warlord', 'captain', 'colonel', 'runner', 'seer', 'assassin'] , steam: true, train: true}, run: { parts: true, heavy: true, workshop: true, overhaulCost: 3 },
      units: ['warlord', 'captain', 'sapper', 'runner', 'assassin'], relics: ['pallid_mask'], tactics: ['open_throttle'], silver: 40, sanity: 40 },
    watch: { name: 'The Wrenhaven Watch', unlock: { floor: 6 }, short: "Wrenhaven's night-watch, armed with their own traps.", cap: 13,
      text: 'The town watch and their sawyers descend to secure the passages before rival expeditions lay claim to the power beneath them.',
      names: { warlord: 'Watch Captain', captain: 'Sergeant', colonel: 'Inspector', major: 'Beadle', sapper: 'Sawyer', runner: 'Urchin', seer: 'Lamplighter', assassin: 'Spring-gun', martyr: 'Bollard', mine: 'Trap' },
      doctrine: { name: 'The line advances', text: 'Bell Snares mark nearby horrors when they kill. Drop Grates can move once a fight. Spend 1 salvage to lay a Bell Snare behind a step, or vault either trap to strike beyond. The strongroom: with two of your traps revealed beside your book, an attack on it fails and the attacker falls.' },
      signature: { id: 'drawWire', name: 'Draw the Wire', key: 'G', text: 'Once a fight, free: reveal two aligned traps and link them across open ground. The wire stretches with the traps, even diagonally, until either is destroyed. Horrors crossing it fall; yours cross freely.' },
      track: { name: 'Salvage', text: 'Start with 2 salvage. Gain 1 per trap the horrors clear in a fight you win. Spend it on portable traps or refits at rest. The cache: for every 6 salvage you hold as a fight begins, a hidden Bell Snare joins your setup rows for that fight, and the salvage is kept.' },
      mods: { layLine: true, drawWire: true, strongroom: true },
      run: { salvage: true, trapworks: true, cache: 6 }, trapParts: 2,
      units: ['mine', 'mine', 'warlord', 'sapper', 'runner', 'assassin'], relics: ['pallid_mask'], tactics: ['snare_flag'], silver: 40, sanity: 40 },
  };
  STARTS.library = STARTS.grandarmy;   // old saves
  /* The variants (docs/ACCESSIONS.md 4, docs/UNLOCKS_AUDIT.md 5.9): a second face of each expedition, sealed until its
   * Terror 3 seal (the Register's 'variant:<id>'), chosen on the wheel (V). A variant names only what it changes:
   * cap, units, silver and sanity replace; mods and run are laid over the expedition's (a false or a 0 takes a rule
   * away); doctrine, signature (null: none) and track replace the printed lines. It keeps its expedition's names, art
   * and Terror seals. `changes` is the one line the wheel prints. */
  const VARIANTS = {
    grandarmy: { id: 'colourParty', name: 'The Colour Party', short: 'The post’s colour guard, sent down without its colonel.',
      changes: 'Two 5s and no 7. The order of the day is dealt before each fight, never chosen.',
      units: ['colonel', 'colonel', 'major', 'sapper', 'runner', 'assassin', 'mine'], mods: { ordersDealt: true },
      doctrine: { name: 'Formation', text: 'Ties won beside a friend. A friend on a diagonal of the horror supports your attack too. Forward! once a fight. Before each fight, an order of the day is dealt you, secret from the horrors: you never choose it. When a veteran (5 kills) destroys a horror, the horrors beside it falter: no attack on their next turn.' } },
    dig: { id: 'excavation', name: 'The Excavation', short: 'The Society’s full excavation: no shaft sunk, but the ground of every fight is chosen.',
      changes: 'No Shaft. Until each fight begins, choose its ground from the floor’s three (Ground, in Actions).',
      mods: { shaft: false, groundPick: true }, signature: null },
    burglars: { id: 'longFirm', name: 'The Long Firm', short: 'A crew that buys its way in: every hand is hired, and every horror has a price.',
      changes: '150 silver. Every recruit card is a purchase, at the trader’s price. A horror bought costs half.',
      silver: 150, run: { longFirm: true },
      doctrine: { name: 'Every face a lie', text: 'Three free disguises, which hold when moving. Sleight once a fight. 1s and 3s step two. An attack from behind fights two ranks higher. Once a fight, 20 silver buys one hidden horror onto your side for the fight. You do not learn what it is. At 50 silver, twice. Not their book.' },
      track: { name: 'The take', text: 'Silver ×1.5. Traders 25% off, buy what you sell them, and keep one stolen relic under the counter. Every recruit is bought.' } },
    order: { id: 'hollowChoir', name: 'The Hollow Choir', short: 'The Order’s choir, who raise no one: their dead come back singing.',
      changes: 'No raising. Every piece of yours that falls rises once a fight, revealed, on your back row as your next turn ends.',
      run: { raise: 0, rites: false }, mods: { hollowChoir: true, offerings: false },
      doctrine: { name: 'The choir', text: 'Every piece of yours that falls rises once a fight, revealed, on your back row as your next turn ends (where the row is full, it stays down). At or above half sanity, a piece of yours that falls leaves flood you can walk. The first horror to enter it falls, and the flood dries. While Lucid, each pool spreads one square at the end of your turn.' },
      track: { name: 'Bindings', text: 'Rest sites: bind two pieces into one, marked by the tide.' } },
    kennel: { id: 'ratPit', name: 'The Rat Pit', short: 'The whole pit let loose: twenty-four set loose, none bigger than a 4.',
      changes: 'Fields 24, and no piece above a 4: none is offered, promoted or fitted past it.',
      cap: 24, units: ['major', 'major', 'sapper', 'runner', 'runner', 'runner', 'runner', 'assassin', 'martyr', 'martyr', 'mine'], run: { rankCeiling: 4 } },
    asylum: { id: 'bedlam', name: 'Bedlam', short: 'The wards thrown open: every patient wears another face.',
      changes: 'They read your moves again, but each hidden piece of yours starts every fight wearing the face of another of your kinds.',
      mods: { unreadable: false, bedlam: true, masksHold: true },
      doctrine: { name: 'Bedlam', text: 'Each hidden piece of yours starts every fight wearing the face of another kind your army fields: the face holds when it moves and comes off in a fight. A horror beside two of yours can only attack. Under half sanity, once a fight, move one horror, even into its own side (4 sanity; free while Shaken).' } },
    works: { id: 'foundry', name: 'The Foundry', short: 'The foundry floor: seven engines and the furnace roaring.',
      changes: 'Fields 7. Every machine is an engine. Steam builds twice as fast.',
      cap: 7, units: ['warlord', 'captain', 'colonel', 'runner', 'assassin'], mods: { engines: ['warlord', 'captain', 'colonel', 'runner', 'seer', 'assassin'], foundry: true },
      doctrine: { name: 'The Foundry', text: 'Every machine is an engine: immune to 1s and martyrs, it moves every other turn. One that waits builds two steam for each action of that turn; at 3, a winning attack gives it another tactical action. At four engines, couple a line of them into one train. It still moves every other turn. If one falls, the train splits.' } },
    watch: { id: 'lamplighters', name: 'The Lamplighters', short: 'The Watch’s lamplighters: no wire, but a lantern on every trap.',
      changes: 'No wire. The strongroom needs one revealed trap. The cache gives a Bell Snare for every 3 salvage.',
      mods: { drawWire: false, strongroomOne: true }, run: { cache: 3 }, signature: null,
      doctrine: { name: 'The line advances', text: 'Bell Snares mark nearby horrors when they kill. Drop Grates can move once a fight. Spend 1 salvage to lay a Bell Snare behind a step, or vault either trap to strike beyond. The strongroom: with one of your traps revealed beside your book, an attack on it fails and the attacker falls.' },
      track: { name: 'Salvage', text: 'Start with 2 salvage. Gain 1 per trap the horrors clear in a fight you win. Spend it on portable traps or refits at rest. The cache: for every 3 salvage you hold as a fight begins, a hidden Bell Snare joins your setup rows for that fight, and the salvage is kept.' } },
  };
  for (const [id, V] of Object.entries(VARIANTS)) STARTS[id].variant = Object.assign(V, { of: id });
  // An expedition as a descent plays it: its own record, or its variant laid over it (kept, so a run's effects read one object).
  const STARTS_OF = {};
  function startOf(id, variant) {
    const P = STARTS[id] || STARTS.grandarmy, V = variant && P.variant;
    if (!V) return P;
    if (STARTS_OF[id]) return STARTS_OF[id];
    return (STARTS_OF[id] = Object.assign({}, P, {
      variantOf: id, variantId: V.id, name: V.name, short: V.short, cap: V.cap || P.cap, units: V.units || P.units,
      silver: V.silver != null ? V.silver : P.silver, sanity: V.sanity != null ? V.sanity : P.sanity,
      doctrine: V.doctrine || P.doctrine, signature: 'signature' in V ? V.signature : P.signature, track: V.track || P.track,
      mods: Object.assign({}, P.mods, V.mods), run: Object.assign({}, P.run, V.run),
    }));
  }

  /* The party whose names are in use. The UI sets it when a descent starts or resumes. */
  const BASE_NAMES = Object.assign({}, NAMES.player), BASE_MARKS = Object.assign({}, MARKS.player);
  let party = 'grandarmy';
  function setParty(id) {
    party = STARTS[id] ? (id === 'library' ? 'grandarmy' : id) : 'grandarmy';
    const P = STARTS[party];
    Object.assign(NAMES.player, BASE_NAMES, P.names, { banner: 'Lullaby' });
    const used = new Set(Object.values(MARKS.enemy).length ? [] : []);
    for (const t of Object.keys(NAMES.player)) {
      const n = NAMES.player[t].toUpperCase().replace(/[^A-Z]/g, '');
      let m = n[0];
      for (const ch of n) if (!used.has(ch)) { m = ch; break; }
      used.add(m); MARKS.player[t] = m;
    }
    return party;
  }
  function partyOf() { return party; }
  const ANIMAL_NAMES = ['Pip', 'Jack', 'Biscuit', 'Tinker', 'Nell', 'Patch', 'Sexton', 'Bramble', 'Toby', 'Rags', 'Flint', 'Midge', 'Gyp', 'Nettle', 'Smut', 'Vic'];
  const FAMILIAR_NAMES = ['Nothing', 'Brother Soot', 'The Small One', 'Lent', 'Hush', 'Tallow'];
  const MACHINE_NAMES = ['No. 4', 'Brass Jenny', 'Old Thrift', 'The Sexton’s Engine', 'Jonah', 'No. 9'];

  const RECRUIT_WEIGHTS = {
    1: { runner: 3, assassin: 2, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.36, major: 0.72, colonel: 0.48 },
    2: { runner: 2.6, assassin: 1.8, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.54, major: 1.08, colonel: 0.72 },
    3: { runner: 2.4, assassin: 1.6, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.66, major: 1.32, colonel: 0.88, warlord: 0.15 },
    4: { runner: 2.2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.78, major: 1.56, colonel: 1.04, warlord: 0.25 },
    5: { runner: 2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.9, major: 1.8, colonel: 1.2, warlord: 0.35 },
    6: { runner: 2, assassin: 1.5, sapper: 2, seer: 1.5, martyr: 1.5, mine: 1, captain: 0.96, major: 1.92, colonel: 1.28, warlord: 0.45 },
  };

  /* ---------- Events ----------
   * Each option: { label, hint, when?(run, R), apply(run, R) -> result text }. R is the Run API. */
  const EVENTS = [
    // Rare rooms are drawn separately, never part of the ordinary fallback pool.
    { id: 'unclaimedDispatch', rare: true, title: 'The Unclaimed Dispatch',
      when: run => run.act >= 3 && run.army.filter(u => u.type === 'runner' || u.type === 'seer').length >= 2,
      text: "A dispatch bag has been hung from a nail in the stair. The envelope is addressed to Marrow’s successor. Inside is a list of the men who carried it, each signed for by the next.",
      options: [
        { label: 'Break the seal', hint: 'Spend 35 silver and 8 sanity. Gain the Curator’s Red Catalogue.',
          when: run => run.silver >= 35 && run.sanity > 8,
          apply: (run, R) => { R.silver(run, -35); R.sanity(run, -8); R.giveRelic(run, 'red_catalogue'); return 'The last courier has written directions in the margin. You know the hand from one of the cards upstairs.'; } },
        { label: 'Leave it for the next courier', hint: 'Recover 4 sanity.',
          apply: (run, R) => { R.sanity(run, 4); return 'You put the bag back on its nail.'; } },
      ] },
    { id: 'commissionLedger', rare: true, title: 'The Commission Ledger',
      when: run => run.act >= 4 && run.army.filter(u => I_(u.type).mover && I_(u.type).rank <= 3).length >= 3,
      text: "A ledger has been left on an upturned ammunition chest. The columns for pay and rank have been filled in; the column headed NEXT OF KIN has been ruled through.",
      options: [
        { label: 'Sign for the commission', hint: 'Spend 50 silver and 6 sanity. Gain the Mess Wager Book.',
          when: run => run.silver >= 50 && run.sanity > 6,
          apply: (run, R) => { R.silver(run, -50); R.sanity(run, -6); R.giveRelic(run, 'officers_wager'); return 'You sign beneath the last name. Someone has already entered the date.'; } },
        { label: 'Close the ledger', hint: 'Recover 4 sanity.',
          apply: (run, R) => { R.sanity(run, 4); return 'You leave the chest where it stands.'; } },
      ] },
    { id: 'watchLocker', title: 'The Watch Locker', icon: 'act_drawWire', when: run => run.startId === 'watch',
      text: "The initials of the watchman who signed out this locker are still on its slate. Three coils of wire hang inside. He never signed them back in, and something is pulling at the loose ends.",
      options: [
        { label: 'Cut the coils free', hint: 'Spend 4 sanity. Gain 3 salvage.', when: run => run.sanity >= 4,
          apply: (run, R) => { R.sanity(run, -4); run.trapParts = (run.trapParts || 0) + 3; return 'You cut through the wire, one strand at a time. The tugging stops.'; } },
        { label: 'Bolt the locker', hint: 'Recover 3 sanity.', apply: (run, R) => { R.sanity(run, 3); return 'You slide the bolt home. For a while, you can hear yourself think.'; } },
      ] },
    { id: 'watchGate', title: 'The Last Gate', icon: 'act_drawWire', when: run => run.startId === 'watch',
      text: "A Beadle has wedged himself against a gate. ‘The men from Boston went through,’ he says. ‘I was told to let nobody else pass.’ The hinge is coming out of the stone.",
      options: [
        { label: 'Brace the gate', recruits: true, hint: 'Spend 2 salvage. A Steady Beadle (4) joins.', when: run => (run.trapParts || 0) >= 2,
          apply: (run, R) => { run.trapParts -= 2; R.addUnit(run, 'major').quirks.push('steady'); return 'You run the wire through the hinge. The Beadle tests it once, then falls in beside you.'; } },
        { label: 'Relieve the Beadle', hint: 'Recover 4 sanity.', apply: (run, R) => { R.sanity(run, 4); return 'You take a turn at the gate while the Beadle rests. By the time you leave, the other side has gone quiet.'; } },
      ] },
    { id: 'fallenGallery', title: 'The Fallen Gallery', icon: 'i_find', when: run => run.startId === 'dig',
      text: "A run of shelving has come down across the passage. Under the spill of sermons is the corner of a crate, stencilled with the Society’s mark and a date forty years old.",
      options: [
        { label: 'Dig it out', hint: 'Spend 4 sanity. A find: keep one of two relics.', when: run => run.sanity > 4,
          apply: (run, R) => { R.sanity(run, -4); return R.queueFind(run, 'The Fallen Gallery') ? 'The navvies prise the lid. Straw, and under the straw, two things wrapped in newspaper.' : 'The crate holds nothing but a purse of old coin: 40 silver.'; } },
        { label: 'Shore it up', hint: 'Recover 3 sanity.', apply: (run, R) => { R.sanity(run, 3); return 'You prop the shelving back with a pick handle and go round.'; } },
      ] },
    { id: 'oldTrench', title: 'The Old Trench', icon: 'i_find', when: run => run.startId === 'dig',
      text: "A trench has been cut through the floor of the stacks, older than the library above it. A string runs along it from peg to peg, each peg labelled in a hand you do not know.",
      options: [
        { label: 'Follow the string', hint: 'Spend 20 silver. The next fight buries two more finds.', when: run => run.silver >= 20,
          apply: (run, R) => { R.silver(run, -20); run.extraFinds = (run.extraFinds || 0) + 2; return 'The navvies follow the string into the dark. They come back with a list of where to dig.'; } },
        { label: 'Pull up the pegs', hint: 'Gain 15 silver.', apply: (run, R) => { R.silver(run, 15); return 'The pegs are brass. The string goes slack, then taut again, from the other end.'; } },
      ] },
    { id: 'whelpingBox', title: 'The Whelping Box', icon: 'i_brood', when: run => run.startId === 'kennel',
      text: "A returns trolley has been lined with shredded catalogue cards. A stray has whelped in it. The pups’ eyes are not yet open, and the mother is fat on something from the floor below.",
      options: [
        { label: 'Take the pups', recruits: true, hint: 'Spend 6 sanity. Two Terriers join the pack.', when: run => run.sanity > 6,
          apply: (run, R) => { R.sanity(run, -6); R.addUnit(run, 'runner'); R.addUnit(run, 'runner'); return 'The Ratcatcher buttons two of them into his coat. The mother watches you go.'; } },
        { label: 'Leave them', hint: 'Recover 3 sanity.', apply: (run, R) => { R.sanity(run, 3); return 'You wheel the trolley into a quiet bay and leave it there.'; } },
      ] },
    { id: 'ratPit', title: 'The Rat-Pit', icon: 'i_hunger', when: run => run.startId === 'kennel',
      text: "A ring of planks in the stacks, a floor of sawdust, a tally chalked on the wall: the house’s own rat-pit, long out of use. The rats have come back to it, and they are not small.",
      options: [
        { label: 'Blood the young dogs', hint: 'Spend 4 sanity. The next litter is two Terriers larger.', when: run => run.sanity > 4,
          apply: (run, R) => { R.sanity(run, -4); run.litterBonus = (run.litterBonus || 0) + 2; return 'The young dogs come out of the pit slower than they went in, and they follow closer after.'; } },
        { label: 'Board it up', hint: 'Gain 15 silver.', apply: (run, R) => { R.silver(run, 15); return 'Under the sawdust, the stakes of the last night’s betting: 15 silver.'; } },
      ] },
    { id: 'lockedWard', title: 'The Locked Ward', icon: 'i_ward', when: run => run.startId === 'asylum',
      text: "Two patients stand behind the grille in the clothes they wore at the asylum. One asks whether Dr. Fenwick has sent for them. The key turns before you touch it.",
      options: [
        { label: 'Let them out', recruits: true, hint: 'Spend 8 sanity. A Runaway and a Crazed join, each with a mutation.', when: run => run.sanity >= 8,
          apply: (run, R) => { R.sanity(run, -8); R.mutatedRecruit(run, 'runner'); R.mutatedRecruit(run, 'assassin'); return 'The door opens on its own. Neither patient looks back.'; } },
        { label: 'Keep the keys', hint: 'Recover 4 sanity.', apply: (run, R) => { R.sanity(run, 4); return 'You pocket the key. It stops turning.'; } },
      ] },
    { id: 'nightPorter', title: 'The Night Porter’s File', icon: 'i_ward_file', when: run => run.startId === 'asylum',
      text: "The patient was admitted in Wrenhaven, discharged below. Tomorrow’s date is written in the margin of the case file, in ink not yet dry.",
      options: [
        { label: 'Read it', hint: 'Spend 5 sanity. Open one extra case file next fight.', when: run => run.sanity >= 5,
          apply: (run, R) => { R.sanity(run, -5); run.extraCaseFiles = (run.extraCaseFiles || 0) + 1; return 'One face makes perfect sense to you now.'; } },
        { label: 'Burn it', hint: 'Recover 3 sanity.', apply: (run, R) => { R.sanity(run, 3); return 'The ink blisters before the paper catches.'; } },
      ] },
    { id: 'springTide', title: 'The Spring Tide', icon: 'i_immersion', when: run => run.startId === 'order',
      text: "Water comes up through the flags without wetting the stone. Two leaves of Obadiah’s grammar float in it. A word comes to mind that you have never read.",
      options: Object.keys(RITES).map(id => ({
        show: (run, R) => R.springRites(run).includes(id),
        label: RITES[id].name, hint: 'Spend 10 sanity. Add this rite to the Tide-Book.', when: r => r.sanity >= 10 && !r.ritebook.includes(id),
        apply: (r, api) => { api.sanity(r, -10); r.ritebook.push(id); return 'The scrap goes blank. The words stay.'; },
      })).concat({ label: 'Wait for the ebb', hint: 'Recover 5 sanity.', apply: (r, api) => { api.sanity(r, 5); return 'The water draws back without taking your name.'; } }) },
    { id: 'unquietGrave', title: 'The Unquiet Grave', icon: 'i_unquiet', when: run => run.startId === 'order',
      text: "Someone has left a hymn card on a salt coffin. The fourth verse is legible. From beneath the lid comes the tapping of a finger, keeping time.",
      options: [
        { label: 'Raise the Offering', recruits: true, hint: 'Spend 8 sanity. A Drowned Offering joins.', when: run => run.sanity >= 8,
          apply: (run, R) => { R.sanity(run, -8); R.addUnit(run, 'martyr').quirks.push('drowned'); return 'The lid slides aside. The Offering steps over it without breaking the hymn.'; } },
        { label: 'Leave it to the tide', hint: 'Recover 3 sanity.', apply: (run, R) => { R.sanity(run, 3); return 'The knocking keeps time as you walk away.'; } },
      ] },
    // The three expeditions that had no room of their own (docs/ACCESSIONS.md 4), each sealed until its Terror 1 seal.
    { id: 'regimentalReunion', title: 'The Regimental Reunion', icon: 'i_steel', when: run => run.startId === 'grandarmy',
      text: "A mess table has been laid in the stacks, a place set for every man of the regiment and a card at each place. Most of the cards are in a hand you know. The old soldier at the head of the table keeps the place beside him for the youngest of you.",
      options: [
        { label: 'Let the old piece teach', hint: 'Spend 6 sanity. Your newest piece learns an ability one of your veterans knows.',
          when: (run, R) => run.sanity > 6 && !!R.reunion(run),
          apply: (run, R) => { R.sanity(run, -6); const t = R.reunion(run); t.u.quirks.push(t.q); return `Your ${label('player', t.from.type)} shows your ${label('player', t.u.type)} how it was done at the last war: it learns ${QUIRKS[t.q].name}.`; } },
        { label: 'Drink to the absent', hint: 'Recover 4 sanity.', apply: (run, R) => { R.sanity(run, 4); return 'You stand for the toast. Down the table, the cards stand too.'; } },
      ] },
    { id: 'lockedCase', title: 'The Locked Reading Case', icon: 'i_rite', when: run => run.startId === 'burglars',
      text: "A reading case stands alone in a bay of the stacks, its glass whole and its lock a good one. Under the glass a grimoire lies open at a rite. The house has chained the case to the floor, which tells you it is worth the trouble.",
      options: Object.keys(RITES).map(id => ({
        show: (run, R) => R.caseRites(run).includes(id),
        label: 'Lift ' + RITES[id].name, hint: 'Spend 30 silver. Add this rite to your book.', when: r => r.silver >= 30 && !r.ritebook.includes(id),
        apply: (r, api) => { api.silver(r, -30); r.ritebook.push(id); return 'The lock gives on the third pick. You copy the page by the light of the case and leave the book open where it was.'; },
      })).concat({ label: 'Leave the glass whole', hint: 'Recover 3 sanity.', apply: (r, api) => { api.sanity(r, 3); return 'You leave the case as you found it. The page turns over behind you.'; } }) },
    { id: 'seizedBoiler', title: 'The Seized Boiler', icon: 'i_gear', when: run => run.startId === 'works',
      text: "A boiler has seized in the stacks, its gauge stopped past any pressure a boiler survives. Its fittings are good brass, and still too hot to touch. Something inside is knocking to be let out.",
      options: [
        { label: 'Strip the fittings', hint: 'Spend 5 sanity. Gain 3 parts.', when: run => run.sanity > 5,
          apply: (run, R) => { R.sanity(run, -5); run.parts = (run.parts || 0) + 3; return 'The fitters work with their sleeves over their hands. The knocking follows the brass out.'; } },
        { label: 'Strip it to the plates', hint: 'Spend 10 sanity. Gain 7 parts.', when: run => run.sanity > 10,
          apply: (run, R) => { R.sanity(run, -10); run.parts = (run.parts || 0) + 7; return 'By the time the last plate comes away, there is nothing inside it. The knocking goes on in the stacks.'; } },
        { label: 'Bleed the valve', hint: 'Recover 4 sanity.', apply: (run, R) => { R.sanity(run, 4); return 'The steam comes out in a long breath, then a word, then nothing.'; } },
      ] },
    { id: 'catalogue', title: 'The Card Catalogue',
      text: "The drawers are marked with the surnames of Wrenhaven. The brass handle on your family’s drawer is bright from use. Nobody in your party will admit to having opened it.",
      options: [
        { label: 'Open your family’s drawer', hint: 'Lose 3 sanity and be Haunted. Gain a relic.', apply: (run, R) => { R.sanity(run, -3); R.haunt(run); const id = R.giveRandomRelic(run, 'common'); return `Inside, on a card in your own hand, a note of something you have not yet done. Behind the cards: ${R.relicName(id)}.`; } },
        { label: 'Leave it shut', hint: 'No cost or reward', apply: () => 'You leave it. You hear the drawer slide open behind you, and shut again.' },
      ] },
    { id: 'font', title: 'A Face in the Font',
      text: "At the font the water is still, though the tide is coming in. Your reflection has a stranger’s face in its hands. It holds it up for your inspection, as a shopkeeper might.",
      options: [
        { label: 'Drop 35 silver in the water', hint: 'Gain the Spare Plaster Mask', when: run => run.silver >= 35,
          apply: (run, R) => { R.silver(run, -35); R.giveRelic(run, 'many_faces'); return 'The coins go down without a sound. The face you lift out is warm, as if someone had just taken it off.'; } },
        { label: 'Turn away', hint: 'No cost or reward', apply: () => 'When you look back, the face in the water is still looking at where you were.' },
      ] },
    { id: 'orderbook', title: 'The Order Book',
      text: "In the bindery’s order book, one volume has been entered against the account of the Below every year since 1801. Beside this year’s entry someone has written ‘PAID’. One of your party has asked to examine it.",
      options: [
        // Another copy of the Catalogue, held or not (docs/STACKING.md 4.2); the Cultist's calling is its own choice.
        { label: 'Read it', hint: 'Lose 4 sanity and be Haunted. Gain the Annotated Catalogue.',
          when: run => run.army.some(u => u.type === 'sapper'),
          apply: (run, R) => { R.sanity(run, -4); R.haunt(run); R.giveRelic(run, 'grimoire'); return 'Their notes in the margins will be useful. Their handwriting has changed.'; } },
        // A 3 becomes a 6, keeping every ability the 6 can run (R.becomes, as a promotion).
        { label: 'Let them take up its calling', hint: 'Lose 8 sanity, a rank 3 becomes a rank 6',
          when: (run, R) => run.army.some(u => u.type === 'sapper') && (!R || !R.rankFits || R.rankFits(run, 'captain')),
          apply: (run, R) => { R.sanity(run, -8); const u = run.army.find(x => x.type === 'sapper'); const r = R.becomes(run, u, 'captain'); return `Your ${name('player', 'sapper')} reads until the tide turns, and ties a cord at the wrist: now a ${label('player', u.type)}.${R.changedText(r)}`; } },
        { label: 'Burn it', hint: 'Recover 6 sanity', apply: (run, R) => { R.sanity(run, 6); return 'It burns slowly, page by page, as if it had time. You sleep well, after.'; } },
      ] },
    { id: 'congregant', title: 'A Woman on the Stair',
      text: "A woman in Sunday black sits on the stair. ‘They tell me gentlemen are buying things from the house now,’ she says. ‘We used to come down so that the town might stay.’ She resumes her hymn.",
      options: [
        { label: 'Take her with you', recruits: true, hint: 'A rank 1 martyr joins', apply: (run, R) => { const u = R.addUnit(run, 'martyr'); return `The ${label('player', u.type)} takes your arm, and does not stop humming.`; } },
        { label: 'Send her up to the town', hint: 'Recover 3 sanity', apply: (run, R) => { R.sanity(run, 3); return 'She goes up without a word. The humming goes up with her, a long way.'; } },
      ] },
    { id: 'niche', title: 'The Empty Niche',
      text: "Somebody has left two coins at the foot of an empty burial niche. Your shoulders would fit exactly between its sides. For the first time since coming down, you feel as though you could sleep.",
      options: [
        // Any piece may be marked again, each Mark it carries making it a fifth less likely; none past its third (docs/STACKING.md 4.3).
        { label: 'Lie down a while', hint: 'Recover 12 sanity, but one piece becomes Marked', apply: (run, R) => { R.sanity(run, 12); const u = R.weightedUnit(run, x => { const n = x.quirks.filter(q => q === 'marked').length; return n >= stackMax(QUIRKS.marked) ? 0 : Math.pow(STACK_FADE, n); }); if (u) { u.quirks.push('marked'); return `You wake rested. Your ${label('player', u.type)} has been measured too, and the house remembers.`; } return 'You wake rested.'; } },
        { label: 'Take the coins left in it', hint: 'Gain 45 silver, lose 6 sanity', apply: (run, R) => { R.silver(run, 45); R.sanity(run, -6); return 'Obols, for the ferry. Whoever left them meant to come back.'; } },
        { label: 'Walk on', hint: 'No cost or reward', apply: () => 'You do not look back at it. That is a kind of courage.' },
      ] },
    { id: 'rival', title: 'The Other Party’s Camp',
      text: "A little camp has been made in an alcove. A letter on the table promises the expedition’s patron a specimen by Thursday. The tea is cold; the lamps are burning; nobody is there to deliver it.",
      options: [
        { label: 'Take their supplies', hint: 'Gain 25 silver', apply: (run, R) => { R.silver(run, 25); return 'Tinned beef, lamp oil, and a little money in a tobacco tin.'; } },
        { label: 'Search the bedrolls', hint: 'Even odds: gain a relic, or lose 4 sanity and be Haunted.', apply: (run, R) => {
          if (R.rand(run) < 0.5) { const id = R.giveRandomRelic(run, 'common'); return `Under a pillow: ${R.relicName(id)}.`; }
          R.sanity(run, -4); R.haunt(run); return 'One of the bedrolls is not empty after all.'; } },
      ] },
    { id: 'kennel', title: 'The Kennel Door',
      text: "There is a scratching behind a low door, then silence. A brass tag in the dust bears the ratcatcher’s address in Wrenhaven. One of your runners refuses to leave the door.",
      when: run => run.army.some(u => u.type === 'runner'),
      options: [
        { label: 'Open it', hint: 'Lose 5 sanity; a runner learns an ability', when: run => run.army.some(u => u.type === 'runner'), apply: (run, R) => { R.sanity(run, -5); const u = run.army.find(x => x.type === 'runner'); const q = R.giveQuirk(run, u); return q ? `You find your ${label('player', u.type)} at dawn, standing over something that was all corners. It has learned: ${R.quirkName(q)}.` : `You find your ${label('player', u.type)} at dawn, shaking but whole.`; } },
        { label: 'Leave it shut', hint: 'Lose one runner', when: run => run.army.some(u => u.type === 'runner'), apply: (run, R) => { const u = run.army.find(x => x.type === 'runner'); R.removeUnit(run, u.uid); return `Your ${label('player', u.type)} is under the door before you can catch the collar. It does not come back.`; } },
      ] },
    { id: 'hearer', title: 'The Order’s Hearer',
      text: "A young Hearer has a leaf folded inside his coat. ‘The elders will pay you to bring things up,’ he says, ‘but this they would rather have forgotten. It is from the forty-first.’",
      options: [
        { label: 'Take the leaf', hint: 'Gain the Leaf of the Forty-first Volume',
          apply: (run, R) => { R.giveRelic(run, 'torn_page'); return 'You understand the horrors a little better now. They understand you, too.'; } },
        { label: 'Decline', hint: 'Recover 2 sanity', apply: (run, R) => { R.sanity(run, 2); return 'He seems disappointed, in a patient way, as if he will ask again on a lower floor.'; } },
      ] },
    { id: 'defector', title: 'A Binder in the Dark',
      text: "A Binder in a plum-black robe waits at a turn in the stair. ‘The Order pays in years,’ he says. ‘The new gentlemen pay in silver. I would rather have silver.’",
      options: [
        { label: 'Pay 40 silver', recruits: true, hint: 'A rank 6 joins', when: (run, R) => run.silver >= 40 && (!R || !R.rankFits || R.rankFits(run, 'captain')), apply: (run, R) => { R.silver(run, -40); const u = R.addUnit(run, 'captain'); return `The ${label('player', u.type)} counts the coins twice, and falls in behind you.`; } },
        { label: 'Walk past', hint: 'No cost or reward', apply: () => 'He watches you go, and then, after a while, follows at a distance.' },
      ] },
    { id: 'mirrorpool', title: 'The Mirror Pool',
      text: "A coat has been left beside a pool of black water. A calling card in its pocket bears the name of a Wrenhaven dealer. In the water your reflection offers you a little looking-glass.",
      options: [
        { label: 'Reach in and take it', hint: 'Lose 4 sanity, gain the Hand Mirror',
          apply: (run, R) => { R.sanity(run, -4); R.giveRelic(run, 'psalm'); return 'The water is warm. Your reflection lets go of the mirror a moment after you take it.'; } },
        { label: 'Cover the pool with your coat', hint: 'Recover 4 sanity', apply: (run, R) => { R.sanity(run, 4); return 'Under the coat, something taps twice on the underside of the water.'; } },
      ] },
  ];

  /* ---------- Rules in force (docs/ROGUELIKE.md 3.9) ----------
   * Both sides' rules for one fight, from the same records the engine reads: your doctrine and track, each relic
   * that bends a fight (with its uses left once the fight is on, for the few that still count: Forward!), the Asylum's Case files; the horrors' master
   * twists or doctrine, and the floor's own rules. ctx = { g, startId, relics, boss (a BOSSES entry), act }.
   * Returns { yours: [{ name, text, icon }], theirs: [...] }. */
  /* What a relic of yours stands at in this fight, for its Rules in force line (roguelike pass 6): The Masonry Lens’ switch
   * and the Eyes it has closed, the Runner’s Field Notes’ picks, the Missing Courier’s Dispatch’s chance. '' when there is nothing to add. */
  function relicState(id, g) {
    if (!g || !g.mods) return '';
    const pm = g.mods.player;
    if (id === 'turned_eye') {
      if (!(g.eyes || []).length) return ' (No Eye on this board.)';
      if (!pm.eyesTurned) return ' (Switched off this fight: the Eyes watch you.)';
      const open = Engine.openEyes(g).length;
      return ` (Switched on: ${open} of ${g.eyes.length} Eye${g.eyes.length > 1 ? 's' : ''} still open.)`;
    }
    // Salt Circle: once it has held, the Lullaby is shown for the rest of the fight.
    if (id === 'salt_circle') return g.phase !== 'deploy' && g.uses && g.uses.player && g.uses.player.saltCircle === 0 ? ' (The circle has held: your book is revealed.)' : '';
    if (id === 'professional_army' && !Engine.copies(pm, 'armyWithdraw')) return ' (Field 10 or fewer for its draw-backs.)';
    if (id === 'peoples_army') return ` (This lineup adds ${pm.peoplesSteps || 0} maneuvers.)`;
    if (id === 'officers_commission') return ` (This lineup adds ${pm.commissionOrders || 0} Forward! uses.)`;
    if (id === 'black_company') return ` (This lineup adds ${pm.companyMasks || 0} free disguises.)`;
    if (id === 'engineers_union' && pm.unionFortify != null) {
      const left = g.phase !== 'deploy' && g.uses?.player?.fortify;
      return ` (This lineup adds ${pm.unionFortify} Fortify uses${left !== false && left != null ? `. ${left} total left` : ''}.)`;
    }
    if (id === 'iron_foundry' && pm.foundryTraps != null) return ` (This lineup adds ${pm.foundryTraps} forward placements.)`;
    if (id === 'scout_report') {
      const room = Engine.scoutRoom ? Engine.scoutRoom(g, 'player') : 0, n = Engine.scoutPicks ? Engine.scoutPicks(g, 'player').length : 0;
      return g.phase === 'deploy' ? ` (${n} of ${room} picked.)` : '';
    }
    return '';
  }
  const TERMS = {
  "Forward!": "Spend a Forward! charge before your first move of the turn: after that move, a different piece of yours gets a tactical action.",
  "Fortify": "Instead of moving, spend a use to raise a barricade beside the piece or clear the ground beside it.",
  "Haunted": "Lose sanity on entering rooms until sleep or a fallen master lifts a Haunt.",
  "Shaken": "Below a quarter of maximum sanity, one piece starts each fight revealed.",
  "Broken": "At zero sanity, pieces start revealed and further falls reveal more; Steel and pencil marks are unavailable.",
  "Lullaby": "Your objective. If the horrors capture it, you lose.",
  "Volume": "The horrors’ objective. Capture it to win.",
  "Draw back": "An attack that would lose is withdrawn if a draw-back rule is available. Both combatants are revealed.",
  "Disguise": "Show the horrors a false rank, subject to the disguise rules.",
  "Reinforcements": "Committed pieces that enter during a fight through a rule, unlike ordinary reserves.",
  "Ordeal": "A master’s special fight rule; see its exact conditions in Rules in force."
};
  function glossaryEntries() {
    const byName = new Map(Object.entries(TERMS));
    for (const book of [QUIRKS, RELICS, RITES, MUTATIONS, LORE, PACTS, BARGAINS])
      for (const item of Object.values(book)) if (item.name && item.text && !byName.has(item.name)) byName.set(item.name, item.text);
    const aliases = { 'Colonel Vane’s Field Baton': 'field_baton', 'Mercy Ledger': 'mercy_ledger', 'Surveyor’s Pegs': 'surveyors_pegs',
      'The Lamplighter’s Spare Wick': 'spare_wick', 'Duelist’s Purse': 'duelists_purse', 'Counterseal': 'counterseal',
      'The Curator’s Red Catalogue': 'red_catalogue', 'The Ratcatcher’s Hunting Ledger': 'hunting_ledger', 'Anatomical Studies': 'anatomical_studies',
      'The Investigator’s Reward': 'investigators_reward', 'General Ashby’s Whistle': 'generals_whistle',
      'Letters of Credit': 'letters_of_credit', 'Colonel Whitlock’s Commission': 'officers_commission',
      'The Key-Shaped Casting Die': 'iron_foundry', 'The Engineers’ Union Token': 'engineers_union' };
    for (const [name, id] of Object.entries(aliases)) if (RELICS[id]) byName.set(name, RELICS[id].text);
    return [...byName].sort((a, b) => b[0].length - a[0].length);
  }
  /* The action economy's flagged revisions (js/revisions.js, docs/ACTION_ECONOMY.md section 3): a run that holds a
   * relic's flag reads its revised text. applyRevisions(flags) sets every revised relic's text for the run in play (the
   * screen has one run at a time) and puts back the printed text of the rest; RELICS[id].baseText keeps the original. */
  /* The global sanity rebalance (the rule sanityRebalance, a base rule, docs/SANITY.md section 22): while a run that holds
   * it is in play, these levers replace the shipped ones in SANITY (and its neighbours); otherwise the shipped values
   * stand, put back exactly. The stare's own change (only a piece that moved this turn is stared at) is the rule's,
   * read from the side's flag in js/rules.js. */
  const SANITY_REBALANCE = {
    // stareMoved: the stare's printed line (the rule reads the flag); sightRamp: what a sighting adds on Floors I-VI
    // (shipped 2, 2, 3, 3, 4, 4), so the dearer sights come on V and VI, after the Eyes' floors have taught the stare.
    // stairRestore: from this floor down, a new floor restores what it adds to the limit (shipped: nothing restored).
    sanity: { stareMoved: true, sightRamp: [2, 2, 2, 2, 3, 4], stairRestore: 4 },
    // The floors' printed lines that follow the ramp: III loses its "costs more" line, V takes it, VI takes "almost any".
    floors: lines => {
      const out = {};
      for (const [act, l] of Object.entries(lines)) out[act] = l.filter(x => !/^Seeing (a|almost any) horror now costs/.test(x));
      out[5].splice(out[5].length - 1, 0, 'Seeing a horror now costs more sanity.');
      out[6].splice(out[6].length - 1, 0, 'Seeing almost any horror now costs sanity.');
      return out;
    },
  };
  const SANITY_SHIPPED = {};
  const copyOf = v => (v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);
  function applySanity(on) {
    for (const [k, v] of Object.entries(SANITY_REBALANCE.sanity)) {
      if (!(k in SANITY_SHIPPED)) SANITY_SHIPPED[k] = { had: k in SANITY, v: copyOf(SANITY[k]) };
      const was = SANITY_SHIPPED[k];
      if (on) SANITY[k] = copyOf(v);
      else if (was.had) SANITY[k] = copyOf(was.v);
      else delete SANITY[k];
    }
    // The floors' printed lines follow the rules in force (changed in place: the screens hold the arrays). The stare's
    // line is the last of each floor with Eyes.
    if (!FLOOR_SHIPPED) FLOOR_SHIPPED = JSON.parse(JSON.stringify(FLOOR_RULES));
    const want = on ? SANITY_REBALANCE.floors(JSON.parse(JSON.stringify(FLOOR_SHIPPED))) : FLOOR_SHIPPED;
    for (const act of Object.keys(FLOOR_RULES)) FLOOR_RULES[act].splice(0, FLOOR_RULES[act].length, ...want[act].map(x => (/^Each turn an Eye stares/.test(x) ? STARE_LINE() : x)));
  }
  let FLOOR_SHIPPED = null;
  function applyRevisions(flags) {
    const on = flags && typeof flags === 'object' ? flags : {};
    applySanity(!!on.sanityRebalance);
    for (const [fid, f] of Object.entries(Engine.REVISIONS || {})) {
      const r = RELICS[f.relic];
      if (!r) continue;
      if (r.baseText === undefined) r.baseText = r.text;
      r.text = on[fid] ? f.text : r.baseText;
      r.revised = !!on[fid];
    }
    // The flagged ability revisions and conversions (js/revisions.js, js/expansions.js): a revision that replaces the
    // ability's rank prints its own text; a conversion that adds an opening prints it after the ability's ("As well:").
    for (const [fid, f] of Object.entries(Engine.XFLAGS || {})) {
      const q = f.group === 'ability' && QUIRKS[fid];
      if (!q || q.flag === fid) continue;
      if (q.baseText === undefined) q.baseText = q.text;
      q.text = on[fid] ? (f.replaces ? f.text : q.baseText + ' ' + f.text) : q.baseText;
      q.revised = !!on[fid];
    }
  }
  // A stack line without its leading "Name xN: ", as a sentence (the entry's name already says it).
  const lineBody = l => { const t = l.replace(/^[^:]*x\d+: /, ''); return t[0].toUpperCase() + t.slice(1); };
  function rulesInForce(ctx) {
    const g = ctx.g, P = ctx.startId ? startOf(ctx.startId, ctx.variant) : null, yours = [], theirs = [];   // a variant prints its own lines
    const left = (key) => {
      const R = Engine.RULES[key] || Engine.ACTIONS[key];
      const u = g && g.phase !== 'deploy' && g.uses && g.uses.player;
      return R && u && key in u ? ` (${u[key]} left)` : '';
    };
    if (P && P.doctrine) yours.push({ name: P.doctrine.name, text: P.doctrine.text, kind: 'doctrine' });
    if (P && P.track) yours.push({ name: P.track.name, text: P.track.text, kind: 'track' });
    // The expedition's signature (docs/EXPEDITIONS.md); Steel says its own state below.
    if (P && P.signature && P.signature.id !== 'steel') yours.push({ name: P.signature.name, text: `${P.signature.text} (${P.signature.key})${left(P.signature.id)}`, icon: RULE_ICON[P.signature.id], kind: 'doctrine' });
    // One entry a relic, however many copies are held; with more than one, its name carries the effective count and
    // its text is the card's line for that count (docs/STACKING.md 10).
    for (const id of Object.keys(relicCounts(ctx.relics))) {
      const r0 = RELICS[id];
      if (!r0 || !r0.mods) continue;
      const n = effCount(ctx.relics, id);
      const r = n > 1 && r0.stack && r0.stack.line ? Object.assign({}, r0, { name: `${r0.name} x${n}`, text: lineBody(r0.stack.line(n)) }) : r0;
      const key = Object.keys(r.mods).find(k => Engine.RULES[k] || Engine.ACTIONS[k]);
      // A relic that adds to another rule's uses (the Hobnailed Boots: Forward!) says whose uses are left.
      const l = key ? left(key) : '', other = key && RULE_NAMES[key] && RULE_NAMES[key] !== r0.name ? RULE_NAMES[key] + ' ' : '';
      // The Lantern has no count: once the fight is on, it says whether this fight's free draw-back is spent.
      // The Lantern's free draw-backs: one a copy (docs/STACKING.md 8.1); "k of n free spent" while some are left.
      const lb = id === 'lantern' && g && g.phase !== 'deploy' && g.memo && g.memo.player && g.memo.player.lanternBack;
      const lbN = lb ? Math.max(1, Engine.copies(g.mods.player, 'lanternBack')) : 1;
      const lamp = !lb ? '' : (lb.used || 0) >= lbN ? (lbN > 1 ? ' (the free draw-backs are spent)' : ' (the free draw-back is spent)') : ` (${lb.used} of ${lbN} free spent)`;
      yours.push({ name: r.name, text: r.text + (l && other ? l.replace(' left)', ` ${other.trim()} left)`) : l) + lamp + relicState(id, g), icon: r.icon, kind: 'relic' });
    }
    // Your tactics: one entry a tactic, its copies in its name and its line for that count.
    for (const [id, n] of Object.entries(relicCounts(ctx.tactics))) {
      const T = TACTICS[id];
      if (!T) continue;
      const t = n > 1 && T.stack && T.stack.line ? { name: `${T.name} x${n}`, text: lineBody(T.stack.line(n)) } : T;
      yours.push({ name: t.name, text: t.text, icon: T.icon, kind: 'tactic' });
    }
    const files = g && g.mods && g.mods.player.caseFiles;
    if (files) yours.push({ name: 'Case files', text: `${Math.min(3, files)} hidden horror${Math.min(3, files) > 1 ? 's are' : ' is'} known from the first move.`, icon: 'i_eye', kind: 'track' });
    // Nerve (docs/VARIETY.md item 3): Steel while it is held, and Shaken when the fight began with sanity low.
    const pm = g && g.mods ? g.mods.player : {};
    if (pm.steel) {
      // Pressing it takes its use, but it is not spent until this turn's attack (or the turn's end): say which.
      const armed = g.phase === 'battle' && Engine.steeled(g, 'player');
      const used = !armed && g.phase !== 'deploy' && g.uses && g.uses.player && !(g.uses.player.steel > 0);
      yours.push({ name: 'Steel', text: `Once a fight (E), for ${steelCost(ctx.act)} sanity: this turn’s attack, if it would lose, draws back instead; both are revealed.${armed ? ' (Steeled for this turn.)' : used ? ' (Spent.)' : ''}`, icon: RULE_ICON.steel, kind: 'nerve' });
    }
    if (pm.shaken) yours.push({ name: 'Shaken', text: 'Your sanity is under a quarter: one of your pieces starts this fight revealed.', icon: 'i_seen', kind: 'nerve' });
    const m = g && g.mods ? g.mods.enemy : {};
    // A master's ordeals first (docs/ORDEALS.md 2.3), each with its plaque and its live state, then its other rules.
    const ords = (g && g.ordeals) || ctx.ordeals || [];
    for (const o of ords) {
      const O = ORDEALS[o.id];
      if (!O) continue;
      if (o.sealed) { theirs.push({ name: 'Ordeal', text: ordealLines([o])[0].replace(/^Ordeal: /, ''), icon: 'o_sealed', kind: 'ordeal' }); continue; }
      const st = g ? ordealState(o, g) : '';
      theirs.push({ name: `Ordeal: ${O.name}`, text: ordealLine(o) + (st ? ` (${st})` : ''), icon: O.icon, kind: 'ordeal' });
      if (O.groups.indexOf('gate') >= 0) theirs.push({ name: `Ordeal: ${O.name}`, text: GIVE_WAY, icon: O.icon, kind: 'ordeal' });
    }
    // The ordeals' own lines are above, with their plaques: the master's other rules follow.
    const told = ordealLines(ords);
    const lines = ctx.boss ? twistRules(ctx.boss, g ? g.twists : [], g ? g.maxTurns : 60, m, wakeOf(g, ctx.boss), ctx.relics, ords).filter(t => told.indexOf(t) < 0) : doctrineLines(m);
    for (const t of lines) theirs.push({ name: ctx.boss ? ctx.boss.name : 'Their doctrine', text: t, kind: 'doctrine' });
    for (const t of FLOOR_RULES[ctx.act] || []) theirs.push({ name: 'The floor', text: t, kind: 'floor' });
    return { yours, theirs };
  }

  /* The report's line when an armed Steel goes unused (Run.act and Run.useAction set ev.steelSpent): the attack won
   * without it, it traded (Steel never saves a trade), another rule drew it back first (by: that rule's id), or no
   * attack came before the turn ended. */
  const STEEL_BY = { planchette: 'the Planchette', catalogue: 'the Annotated Catalogue', wary: 'Wary', withdraw: 'the seer’s own draw-back', sapperWithdraw: 'the 3s’ own draw-back' };
  function steelSpentText(why, by) {
    if (why === 'won') return 'Steel spent: the attack won and did not need it.';
    if (why === 'trade') return 'Steel spent: a trade still trades.';
    if (why === 'other') return `Steel spent: ${STEEL_BY[by] || 'another draw-back'} drew the attack back first.`;
    return 'Steel lapses with the turn: no attack came.';
  }

  /* ---------- How a firing is shown (docs/ROGUELIKE.md 3.9) ----------
   * Each report line is { text, kind, cls, icon, rule }. kind ranks a sentence for the one-line report: a reveal
   * first, then a fact, then the rest; the line shows the first and "+n more", and the move's full list opens
   * beside the board. */
  const REPORT_RANK = { reveal: 0, fact: 1, other: 2 };
  function orderReport(items) {
    return (items || []).map((it, i) => [it, i])
      .sort((a, b) => ((REPORT_RANK[a[0].kind] ?? 2) - (REPORT_RANK[b[0].kind] ?? 2)) || a[1] - b[1]).map(x => x[0]);
  }
  // What each rule's firing tells, for the order of the report.
  const FIRED_KIND = { surveyorsChain: 'fact', unpostedLetter: 'fact', lockstep: 'other', groundreader: 'fact', forwardTraps: 'reveal',  wake: 'other', nameFaces: 'reveal', forcedMarch: 'other', conscription: 'other', vengeance: 'other', prod: 'reveal', transmission: 'fact', tripwire: 'fact', capturedOrders: 'fact', signaller: 'fact', warden: 'fact', bellSnare: 'fact', cartographer: 'fact', recruiter: 'other', bodyguard: 'other', mason: 'other', decoy: 'reveal', withdraw: 'reveal', anyWithdraw: 'reveal', sapperWithdraw: 'reveal', planchette: 'reveal', catalogue: 'reveal', lanternBack: 'reveal', maskDebt: 'reveal', wary: 'reveal', marked: 'reveal', exposeOne: 'reveal', caseFiles: 'reveal', shade: 'fact', sleight: 'fact', forward: 'other', raise: 'other', steel: 'reveal', shaken: 'reveal', counterintel: 'fact', falseColors: 'reveal', coveredPit: 'fact', elasticDefense: 'fact', shellGame: 'fact', survey: 'fact', scoutReport: 'fact', lastDispatch: 'reveal', spiritTrumpet: 'reveal', turnedEye: 'reveal', fortify: 'other', saltCircle: 'reveal', walkingWards: 'other', barbed: 'reveal', litCorners: 'fact', fleet: 'other', standDown: 'other', twinGlass: 'other', copyingPress: 'other', frost: 'fact', pinning: 'fact', turningGlass: 'other', wearyFeet: 'fact', noRetreat: 'fact', undertow: 'fact', rider: 'other', oldHabits: 'reveal', familyLikeness: 'reveal', candles: 'reveal', seenIsSpent: 'other', stare: 'other', fear: 'reveal', movingDay: 'other', firstStitch: 'other', glutton: 'other', skinForSkin: 'other', ebb: 'other', pretender: 'other', drowningVault: 'other', turncoats: 'other' };
  // The Missing Courier’s Dispatch readied by a fall (data.kind 'ready') tells nothing yet; its reveal (kind 'dispatch') leads.
  const firedKind = e => (e.data && (e.data.tooDeep || e.data.refused || e.data.kind === 'ready')) ? 'other' : FIRED_KIND[e.rule] || 'other';
  // The icon a firing carries when no relic of the holder's is behind it.
  const RULE_ICON = { counterfeitObituary: 'r_counterfeit_obituary', lullabyLegs: 'r_lullaby_legs', seatThief: 'q_seat_thief', surveyorsChain: 'r_surveyors_chain', emptyCartridge: 'r_empty_cartridge_box', secondMuster: 'r_second_muster', clerksCarbon: 'r_clerks_carbon', tidePsalter: 'r_tide_stained_psalter', brokenSpring: 'r_broken_spring', watchChalk: 'r_watchmans_chalk', unpostedLetter: 'r_unposted_letter',  flywheel: 'i_gear', redCatalogue: 'r_red_catalogue', ruthlessPursuit: 'r_ruthless_pursuit', peoplesArmy: 'r_peoples_army', lockstep: 'q_scavenger',
    gildedStandard: 'r_gilded_standard',
    forwardTraps: 'r_surveyors_pegs', groundreader: 'q_groundreader', duelPurse: 'r_duelists_purse', retreatHeal: 'r_mercy_ledger', scavenger: 'q_scavenger',
    forward: 'act_forward', steel: 'act_steel', orders: 'act_orders',
    lay: 'act_lay', demolish: 'act_demolish', shaft: 'act_shaft',
    sleight: 'act_sleight', jemmy: 'act_jemmy', raise: 'act_raise', hymn: 'act_hymn',
    whistle: 'act_whistle', restraint: 'act_restraint', overhaul: 'act_overhaul', drawWire: 'act_drawWire', layLine: 'act_layLine', authorise: 'act_restraint', declineCommittal: 'act_restraint',
    wake: 'i_wake', forcedMarch: 'r_march', conscription: 'r_conscript', vengeance: 'r_vengeance', prod: 'r_rod', softShoes: 'r_shoes', pincer: 'r_pincer', transmission: 'r_transmission', tripwire: 'r_tripwire', capturedOrders: 'r_orders', anyWithdraw: 'r_lantern', lanternBack: 'r_lantern', planchette: 'r_telescope', catalogue: 'r_tome', maskDebt: 'r_mask', exposeOne: 'r_page', caseFiles: 'i_eye', shade: 'i_star', wary: 'i_star', marked: 'i_seen', shaken: 'i_seen', counterintel: 'r_counter', falseColors: 'r_colors', coveredPit: 'r_pit', elasticDefense: 'r_elastic', shellGame: 'r_shell', survey: 'r_survey', scoutReport: 'r_report', scout: 'r_report', lastDispatch: 'r_dispatch', dispatch: 'r_dispatch', spiritTrumpet: 'r_spirit_trumpet', turnedEye: 'r_eye', eyes: 'r_eye', fortify: 'r_kit', saltCircle: 'r_salt', walkingWards: 'r_wards', treatment: 'i_sanity', kennel: 'i_star', steam: 'i_gear', mob: 'i_skull', committal: 'i_seen', offerings: 'i_rite', drowned: 'i_rite', barbed: 'i_star', litCorners: 'r_candle', fleet: 'i_star', standDown: 'i_star', twinGlass: 'r_twinglass', copyingPress: 'r_press', frost: 'o_frost', pinning: 'o_pinning', lookingGlass: 'o_lookingGlass', turningGlass: 'o_turningGlass', outOfPlace: 'o_outOfPlace', wearyFeet: 'o_wearyFeet', oldHabits: 'o_oldHabits', brand: 'o_brand', firstStitch: 'o_firstStitch', skinForSkin: 'o_skinForSkin', glutton: 'o_glutton', movingDay: 'o_movingDay', wetPowder: 'o_wetPowder', noRetreat: 'o_noRetreat', closeQuarters: 'o_closeQuarters', pretender: 'o_pretender', heavyCoat: 'o_heavyCoat', undertow: 'o_undertow', ebb: 'o_ebb', lesserHand: 'o_lesserHand', candles: 'o_candles', familyLikeness: 'o_familyLikeness', seenIsSpent: 'o_seenIsSpent', rider: 'o_rider', drowningVault: 'o_drowningVault',     turncoats: 'o_turncoats', stare: 'i_stare', fear: 'i_fear', signaller: 'r_transmission', warden: 'r_tripwire', bellSnare: 'pp_watch_mine', dropGrate: 'pp_watch_grate', decoy: 'r_colors', recruiter: 'r_conscript', cartographer: 'r_survey', mason: 'r_kit', bodyguard: 'r_elastic' };
  /* A firing's icon: the relic of the holder's that carries the rule (by its mod), else the rule's own. */
  function ruleIcon(rule, side, relics) {
    const R = Engine.RULES[rule] || Engine.ACTIONS[rule];
    const key = R && (R.mod || R.id);
    // relics: the ids of your relics and tactics (a tactic's rule shows its card's icon too).
    if (side === 'player' && key) for (const id of relics || []) { const r = RELICS[id] || TACTICS[id]; if (r && r.mods && r.mods[key] != null) return r.icon; }
    return RULE_ICON[rule] || null;
  }
  /* Where a side's rule comes from, by its engine mod: the party's doctrine or a relic for yours, a master's
   * doctrine for theirs. ctx = { relics, startId, bossId }. Returns a name, or null when none is known. */
  function modSource(side, key, ctx) {
    ctx = ctx || {};
    if (side === 'player') {
      const P = STARTS[ctx.startId];
      if (P && P.mods && P.mods[key] != null) return P.doctrine.name;
      for (const id of (ctx.relics || []).concat(ctx.tactics || [])) { const r = RELICS[id] || TACTICS[id]; if (r && r.mods && r.mods[key] != null) return r.name; }
      return null;
    }
    const B = ctx.bossId && BOSSES[ctx.bossId];
    if (B && bossDoctrine(ctx.bossId, ctx.startId)[key] != null) return `${B.name}’s doctrine`;
    return null;
  }
  /* What decided a clash beyond rank (Engine.explain's `by`), one rules-first sentence each, as `observer` reads
   * it. ctx = { attSide, result, attType, defType, observer, relics, startId, bossId }. The tie rules belong to the side that won,
   * the exceptions to the attacker, the protections to the defender. */
  const BY_OWNER = { lesserHand: 'att', brand: 'def', wetPowder: 'def', underdogs: 'att', backstab: 'att', support: 'att', exception: 'att', slayer: 'att', sense: 'att', assassinKillsCaptain: 'att', iron: 'def', tomeWarded: 'def', wardsHold: 'def', barbed: 'def', engineFive: 'def', saltCircle: 'def', strongroom: 'def' };
  const BY_TIE = ['hold', 'barnacled', 'formation', 'rally', 'pack', 'pincer', 'steady', 'tiesWin', 'captainTies', 'warlordTies'];
  function clashBy(by, ctx) {
    ctx = ctx || {};
    const def = ctx.attSide === 'player' ? 'enemy' : 'player';
    const out = [];
    for (const id of by || []) {
      // A tie won and then undone by a piece that takes its killer down (both fell): the tie went to the side
      // whose piece was not the martyr (by type; a Grudge may not say which).
      const undone = ctx.result === 'both' && BY_TIE.indexOf(id) >= 0;
      const M = t => !!(t && Engine.INFO[t] && Engine.INFO[t].martyr);
      const tieSide = !undone ? (ctx.result === 'attacker' || ctx.result === 'capture' ? ctx.attSide : def)
        : M(ctx.attType) && !M(ctx.defType) ? def : M(ctx.defType) && !M(ctx.attType) ? ctx.attSide : null;
      // Ironclad held more than once (docs/STACKING.md 7.3) may also make a tie of a fight where a piece outranks it by
      // too little: the Ironclad piece is then the lower rank, and the lower may be the attacker.
      const rk = t => (t && Engine.INFO[t] ? Engine.INFO[t].rank : 0), struck = ['exception', 'slayer', 'assassinKillsCaptain'].some(x => (by || []).indexOf(x) >= 0);
      const ironEven = id === 'iron' && !struck && rk(ctx.attType) !== rk(ctx.defType);
      const side = ironEven ? (rk(ctx.attType) < rk(ctx.defType) ? ctx.attSide : def)
        : BY_TIE.indexOf(id) >= 0 ? tieSide : BY_OWNER[id] === 'att' ? ctx.attSide : BY_OWNER[id] === 'def' ? def : null;
      const w = side ? (side === ctx.observer ? 'your' : 'their') : 'the';
      const src = side && modSource(side, id, ctx);
      const named = d => src || d;
      const S = {
        trueName: () => ctx.result === 'attacker' ? 'The name was true.' : 'The name was wrong.',
        exception: () => `The exception: a 1 that attacks the 7 strikes it down.`,
        gildedStandard: () => 'The Old Post’s Standard: the bearer’s side loses the tie.',
        formation: () => `${named('Formation')}: ${w} piece with a friend beside it won the tie.`,
        rally: () => `Rallying: ${w} piece beside a Rallying piece won the tie.`,
        combatGrowth: () => 'Temporary rank bonuses decided the clash.',
        pincer: () => `${named('The Netmender’s Pincers')}: ${w} piece won the tie, with a friend just beyond the piece it fought.`,
        pack: () => `${named('The pack')}: ${w} dog beside another dog won the tie.`,
        steady: () => `Steady: ${w} piece won the tie.`,
        tiesWin: () => `${named('Ties win')}: ${w} piece won the tie.`,
        captainTies: () => `${named('Ties win')}: ${w} 6 won the tie.`,
        warlordTies: () => `${named('Ties win')}: ${w} 7 won the tie.`,
        iron: () => ironEven ? `Ironclad: ${w} piece is not outranked by enough, and the fight is even.` : `Ironclad: ${w} piece falls to no exception.`,
        slayer: () => `Giant-killer: ${w} piece struck the ${rk(ctx.defType) || 7} down.`,
        grudge: () => `Grudge: the piece that fell took its killer down with it.`,
        barbed: () => ctx.result === 'defender' || ctx.result === 'withdrew' ? `Barbed: a barb of ${w} trap held; the piece that cleared it fell, and the trap stands.` : `Barbed: ${w} trap took the 3 down with it.`,
        engineFive: () => `${named('The Walking Engine')}: ${w} 7 has no eye for a 1 to put out.`,
        tomeWarded: () => `${named('Warded book')}: the 1 is stopped dead at ${w} book.`,
        wardsHold: () => `${named('St. Wren’s Candle Stubs')}: ${w} trap holds against the 3.`,
        strongroom: () => `${named('The strongroom')}: two revealed traps guard ${w} ${side === 'player' ? 'Lullaby' : 'Volume'}; the attacker falls.`,
        saltCircle: () => `${named('Salt Circle')}: the circle round ${w} ${side === 'player' ? 'Lullaby' : 'Volume'} destroys the first that attacks it.`,
        sense: () => `Forgery-sense: ${w} piece cleared the trap.`,
        assassinKillsCaptain: () => `${named('The 1 strikes first')}: ${w} 1 struck the ${rk(ctx.defType) || 6} down.`,
        underdogs: () => `Underdogs: ${w} small piece, flanked, fought a rank higher.`,
        backstab: () => `Backstab: ${w} piece struck from behind, two ranks higher.`,
        // Combat rules (docs/COMBAT.md): a supported attack.
        support: () => `Supported attack: ${w} piece had a friend beside the piece it attacked, and fought a rank higher.`,
        hold: () => `Hold the line: ${w} unmoved piece won the tie.`,
        barnacled: () => `Barnacled: ${w} piece won the tie.`,
        hollow: () => `Hollow: the piece that fell took its killer down with it.`,
        // The ordeals' combat stages (docs/ORDEALS.md 3.6 to 3.21).
        brand: () => `The Brand: ${w} misfiled trap gives way to anything that attacks it.`,
        closeQuarters: () => `Close quarters: one rank apart, both fall.`,
        lesserHand: () => `The lesser hand: ${w} piece attacked one far above it, and wins.`,
        wetPowder: () => `Wet powder: ${w} trap does not stop a horror of that rank.`,
        firstStitch: () => ctx.result === 'held' ? `The First Stitch: the officer is stitched, and stands; nothing falls.` : `The First Stitch: the officer is stitched, and stands.`,
      };
      if (S[id]) out.push(S[id]().replace(/^./, c => c.toUpperCase()).replace(/\.$/, undone ? ', but fell with its killer all the same.' : '.'));
    }
    return out;
  }

  /* One rules-first sentence for each rule firing (an ev.fired entry, docs/ROGUELIKE.md 3.9), as `observer` reads
   * it: FIRED[rule](entry, observer, g). g (the game) names the pieces, which every entry only names when the
   * observer has seen them; at most 100 characters, so it fits the one-line report. firedText adds the one line
   * every rule shares ("chained too deep"). */
  const RULE_NAMES = { counterfeitObituary: 'The Mourner’s Duplicate Leaf', lullabyLegs: 'The Binder’s Fourth Clasp', seatThief: 'Wrenhaven Countermarch', surveyorsChain: "Surveyor’s Chain", emptyCartridge: "The Empty Cartridge Box", secondMuster: "The Sergeant’s Roll-Call Board", clerksCarbon: "The Clerk’s Carbon", tidePsalter: "Tide-stained Psalter", brokenSpring: "The Broken Spring", watchChalk: "The Watchman’s Chalk", unpostedLetter: "The Unposted Letter",  catalogBattle: 'Catalog effects', reservePayoff: 'Reserve arrivals', hollowReturn: 'Hollow Return', theOpening: 'The Pathfinder’s Tape', funeralBell: 'The Funeral Bell', redFuse: 'The Red Fuse', blackPowder: 'The Black Powder', marshalOrder: 'Marshal’s Order', specialistStep: 'Specialist step', flywheel: 'Flywheel', redCatalogue: 'Consult the Catalogue', ruthlessPursuit: 'Pursue', combatGrowth: 'Combat rank bonus', peoplesArmy: 'Reposition', lockstep: 'Lockstep', gildedStandard: 'The Old Post’s Standard', forwardTraps: 'Surveyor’s Pegs', groundreader: 'Groundreader', duelPurse: 'Duelist’s Purse', retreatHeal: 'Mercy Ledger', scavenger: 'Scavenger',  wake: 'It wakes', forcedMarch: 'The Hobnailed Boots', conscription: 'The Draft Wheel', vengeance: 'The Fallen Officer’s Sword', prod: 'Prodding Rod', softShoes: 'Soft Shoes', pincer: 'The Netmender’s Pincers', transmission: 'The Last Telegram', tripwire: 'The Gamekeeper’s Tripwire', capturedOrders: 'Captured Orders', withdraw: 'Draw back', anyWithdraw: 'Draw back', sapperWithdraw: 'Draw back', planchette: 'Planchette', catalogue: 'Annotated Catalogue', lanternBack: 'Bull’s-eye Lantern', maskDebt: 'The Plaster Mask', wary: 'Wary', shade: 'Shade', marked: 'Marked', exposeOne: 'The Leaf', caseFiles: 'Case files', forward: 'Forward!', sleight: 'Sleight', raise: 'Raise', steel: 'Steel', shaken: 'Shaken', trade: 'A trade', counterintel: 'The Informer’s Letters', falseColors: 'The Wreckers’ False Light', coveredPit: 'The Coal-Hole Cover', elasticDefense: 'The False-Bottomed Valise', shellGame: 'The Thimblerigger’s Cups', survey: 'The Pilot’s Sounding Lead', scoutReport: 'The Runner’s Field Notes', scout: 'The Runner’s Field Notes', lastDispatch: 'The Missing Courier’s Dispatch', dispatch: 'The Missing Courier’s Dispatch', spiritTrumpet: 'The Spirit Trumpet', turnedEye: 'The Masonry Lens', eyes: 'The Masonry Lens', fortify: 'Engineer’s Kit', saltCircle: 'Salt Circle', walkingWards: 'The Gull Row Wards', demolish: 'Pick and shovel', shaft: 'The Shaft', jemmy: 'The Jemmy', hymn: 'The Hymn', whistle: 'The Whistle', restraint: 'The Restraint', treatment: 'Treatment', overhaul: 'Overhaul', drawWire: 'Draw the Wire', layLine: 'The line advances', kennel: 'The kennel', lightFeet: 'Light feet', underdogs: 'Underdogs', orders: 'Orders of the day', lay: 'Laying the walls', steam: 'Full steam', mob: 'The Mob', committal: 'Committal', offerings: 'Offerings', drowned: 'Drowned', backstab: 'Backstab', barbed: 'Barbed', litCorners: 'St. Wren’s Candle Stubs', fleet: 'Fleet', standDown: 'Stand down', twinGlass: 'The Twin Glass', copyingPress: 'The Copying Press', frost: 'The Frost', pinning: 'The Pinning', lookingGlass: 'The Looking-Glass', turningGlass: 'The Turning Glass', outOfPlace: 'Out of Place', wearyFeet: 'Weary Feet', oldHabits: 'Old Habits', brand: 'The Brand', firstStitch: 'The First Stitch', skinForSkin: 'Skin for Skin', glutton: 'The Glutton', movingDay: 'Moving Day', wetPowder: 'Wet Powder', noRetreat: 'No Retreat', closeQuarters: 'Close Quarters', pretender: 'The Pretender', heavyCoat: 'The Heavy Coat', undertow: 'The Undertow', ebb: 'The Ebb', lesserHand: 'The Lesser Hand', candles: 'Candles for the Dead', familyLikeness: 'Family Likeness', seenIsSpent: 'Seen Is Spent', rider: 'The Rider', drowningVault: 'The Drowning Vault', turncoats: 'Turncoats', stare: 'The stare', fear: 'Fear' };
  // The action economy (js/grants.js) and its flagged revisions (js/revisions.js).
  Object.assign(RULE_NAMES, { authorise: 'Authorise committal', declineCommittal: 'Decline committal' });
  Object.assign(RULE_NAMES, { grantFirst: 'Take another first', declineAll: 'Decline all', drawBanked: 'Draw a kept action', bank: 'A kept action',
    xForcedMarch: 'The Hobnailed Boots', xBlackPowder: 'The Black Powder', xBayonet: 'The Uncleaned Bayonet', xWhistle: 'General Ashby’s Whistle',
    xRedCatalogue: 'The Curator’s Red Catalogue', xKillingField: 'The Beaters’ Rattle', xSpearhead: 'The Column Drill-Book', xOfficersGuard: 'The Orderly’s Armband',
    xFourthRegiment: 'The Fourth’s Tankards', xLastWill: 'The Half-Signed Will', xPerfectReading: 'A Leaf of Obadiah’s Grammar', generalsWhistle: 'General Ashby’s Whistle',
    chain: RULE_NAMES.chain || 'The Signaller’s Flags', breakthrough: RULE_NAMES.breakthrough || 'The Storming Ladder', spearhead: 'The Column Drill-Book', killingField: 'The Beaters’ Rattle',
    officersGuard: 'The Orderly’s Armband', fourthRegiment: 'The Fourth’s Tankards', lastWill: 'The Half-Signed Will', perfectReading: 'A Leaf of Obadiah’s Grammar', bayonet: 'The Uncleaned Bayonet' });
  // The coach's one explanation of each rule, the first time it fires (tip('rule_' + id)). Side-neutral.
  for (const [id, rite] of Object.entries(RITES)) {
    RULE_NAMES[id] = rite.name;
    RULE_ICON[id] = rite.icon;
  }
  for (const [id, mutation] of Object.entries(MUTATIONS)) {
    RULE_NAMES[id] = mutation.name;
    RULE_ICON[id] = mutation.icon;
  }
  RULE_NAMES.secondCatalogue = LORE.secondCatalogue.name;
  RULE_ICON.secondCatalogue = LORE.secondCatalogue.icon;
  RULE_NAMES.sellFace = BARGAINS.sellFace.name;
  RULE_ICON.sellFace = BARGAINS.sellFace.icon;
  RULE_NAMES.nameFaces = BARGAINS.nameFaces.name;
  RULE_ICON.nameFaces = BARGAINS.nameFaces.icon;
  Object.assign(RULE_NAMES, {
    pinningFire: 'The Gatling Crank', breakthrough: 'The Storming Ladder', chain: 'The Signaller’s Flags',
    humanWave: 'The Lowell Mill Bell', professionalArmy: 'The Regulars’ Manual', armyWithdraw: 'The Regulars’ Manual', stay: 'Stay',
    seize: 'Seize', tidepool: 'Flood', buyoff: 'Buy', memory: 'Veterans’ memory', burrow: 'Burrow', couple: 'Couple', train: 'The train',
    falter: 'Morale', volley: 'Volley', smokedMirror: 'The Smoked Mirror', minersLamp: 'The Miner’s Lamp', curseTablet: 'The Lead Curse Tablet', cache: 'The cache', strongroom: 'The strongroom', scent: 'Scent',
    signaller: 'Signaller', warden: 'Warden', bellSnare: 'Bell Snare', dropGrate: 'Drop Grate', decoy: 'Decoy', recruiter: 'Recruiter', cartographer: 'Cartographer', mason: 'Mason', bodyguard: 'Bodyguard',
  });
  Object.assign(RULE_ICON, {
    pinningFire: 'r_pin', breakthrough: 'r_break', chain: 'r_chain', humanWave: 'r_wave', professionalArmy: 'r_army', armyWithdraw: 'r_army', stay: 'r_break',
    seize: 'i_sanity', tidepool: 'i_rite', buyoff: 'i_silver', memory: 'i_star', burrow: 'act_burrow', couple: 'i_gear', train: 'i_gear',
    falter: 'i_fear', volley: 'i_star', smokedMirror: 'r_smoked_mirror', minersLamp: 'r_miners_lamp', curseTablet: 'r_curse_tablet', cache: 'pp_watch_mine', strongroom: 'pp_watch_mine', scent: 'pp_kennel_runner',
  });
  const RULE_TIPS = {
    counterfeitObituary: RELICS.counterfeit_obituary.text,
    lullabyLegs: RELICS.lullaby_legs.text,
    seatThief: QUIRKS.seatThief.text,
    peoplesArmy: 'Step a mover of yours one square into an empty space without ending the turn.',
    gildedStandard: 'The Old Post’s Standard adds one fighting rank for each copy to each of your movers. Compare the adjusted ranks. Any tie goes to the horrors, even if your faction or an ability normally wins it.',
    pinningFire: 'The Gatling Crank: a piece with pieces of the other side on two opposite sides of it may only attack those two. A side that can do nothing else may pass. Two passes in a row end the fight, scored by each side’s share of opening strength still standing. A side with two movers or fewer is spared; at two copies only its last mover is, and at three nobody is. At four copies a pinned piece may not attack its pinners. Diagonal pairs pin from the second copy.',
    breakthrough: 'The Storming Ladder: after a piece destroys a horror by attacking, it gets a maneuver, or stays. A piece that moves on stays revealed. Twice a fight at one copy, and twice that again for each copy. The Signaller’s Flags, if you hold it, comes after the step.',
    chain: 'The Signaller’s Flags: when a piece destroys a horror by attacking, a piece of its side gets a tactical action. Three a fight at one copy; each copy adds three. Your turn has no limit of actions.',
    humanWave: 'The Lowell Mill Bell, a Standing Order: two places past your usual line, open to your 1s and 2s (and one rank higher for each copy past the first), never a trap. The two places stay two. Taking another Standing Order replaces this one.',
    professionalArmy: 'The Regulars’ Manual, a Standing Order: field 10 or fewer besides your book, and three times a fight (three more for each copy) a losing attack draws back, unless a trap destroyed the piece. At 11 or more it does nothing, and the lineup says so. Taking another Standing Order replaces this one.',
    armyWithdraw: 'The Regulars’ Manual: a losing attack draws back, from the pool the small field brought, unless a trap destroyed the piece. Both pieces are still revealed.',
    stay: 'Stay (Z): the piece does not take the Storming Ladder’s step. The Signaller’s Flags’ move from that kill still comes, if it has one; then the turn goes on to any action it has left, or passes.',
    nameFaces: 'Name two faces: at the start of this master’s fight it learns two of your pieces for each copy, never your book, a disguised piece or a Lidless one. You see which. Each face it cannot take costs 10 sanity.',
    wake: 'A waking master stirs once half of its starting horrors are gone, rounded up. Traps count; its book does not. The counter shows how many more losses it takes. The wake changes its twists for the rest of the fight.',
    withdraw: 'Drawn back instead of lost. A seer (rank 2) can do that once a fight, and some abilities and relics give more draw-backs: both pieces are still revealed, so it can attack where you dare not send anyone else.',
    sapperWithdraw: 'Draw back (rank 3): every rank 3 piece of the side that holds this can draw back from one attack that goes wrong each fight, as a rank 2 seer does. Both pieces are still revealed.',
    wary: 'Wary: a piece with this ability draws back from one attack that goes wrong each fight, instead of being lost. Both pieces are still revealed.',
    anyWithdraw: 'A shared draw-back: an attack of the side’s that goes wrong is drawn back instead of lost, as many times a fight as its doctrine says. Both pieces are still revealed. The count left shows in its rules.',
    planchette: 'Planchette: every attack of the holder’s seers that would lose draws back instead, all fight. A trade (both would fall) still trades. Both pieces are still revealed.',
    catalogue: 'Annotated Catalogue: every attack of the holder’s 3s that would lose draws back instead, all fight. A trade (both would fall) still trades. Both pieces are still revealed.',
    lanternBack: 'Bull’s-eye Lantern: every attack that would lose draws back instead; a trade (both would fall) still trades. The first each fight is free; each after it costs its holder 2 sanity in a descent.',
    maskDebt: 'The Plaster Mask: disguises past the free ones are paid for as the fight starts, one piece of the holder’s revealed to the other side for each, chosen at random, never a book.',
    shade: 'Shade: a piece with this ability, after it destroys a piece by attacking, turns face down again, and the other side forgets what it was. Its pencil marks are wiped back to what movement shows.',
    marked: 'Marked: a cursed piece starts every fight revealed, so the other side knows what it is from the first move. A cleansing rite at a trader lifts the curse.',
    exposeOne: 'The Leaf of the Forty-first Volume: one random piece of its holder’s starts every fight revealed. Seeing horrors costs its holder no sanity.',
    caseFiles: 'Case files: the Asylum knows one hidden horror for every master it has destroyed, up to three, from the first move of every fight. The horrors know which of theirs are known.',
    forward: 'Forward!: once a fight, press it before your first move of the turn: after that move, a different piece of yours gets a tactical action.',
    sleight: 'Sleight: two hidden pieces that have not moved trade places, unseen. The other side is told a trade happened, not which pieces: its pencil marks keep only what is true of all the pieces that could have traded.',
    raise: 'Raise: a fallen piece stands up again, face down, on the back row. Free of the turn; the Order pays in sanity.',
    steel: 'Steel (E): once a fight, pay sanity (3 on Floors I and II, 4 on III and IV, 5 on V and VI) before you attack. If this turn’s attack would lose, your piece draws back instead, and both pieces are still revealed; a trade still trades. It is spent on the attack whatever happens, or at the end of the turn: a wasted Steel is the bet. At zero sanity you cannot steel yourself.',
    shaken: 'Shaken: with sanity under a quarter of its limit, one of your pieces (never your book) starts every fight revealed. Rest to steady your nerve.',
    stare: 'The stare: at the end of each of your turns, each open Eye in the Wall with a piece of yours beside it costs 1 sanity, and so does each revealed Cyclops. One an Eye, not one a piece. The Hand Mirror shuts both; an Eye you have turned never stares at you.',
    fear: 'Fear: at zero sanity (Broken) two of your pieces start the fight revealed, and each further loss of sanity in a fight reveals one more, never your book. Any sanity regained lifts it.',
    transmission: 'The Last Telegram: a 2 that falls to a ranked piece sends word of the pieces round its killer: each hidden one beside it outranks the killer, or does not. It never names a piece, it is always true, and it stays on each piece’s card, with a badge on the board (≥5: rank 5 or higher). Every time a 2 falls so.',
    tripwire: 'The Gamekeeper’s Tripwire: a trap that destroys an attacker tells which hidden pieces beside the attacker’s square are rank 4 or higher. A 3 clears a trap without setting the wire off. What it told stays on each piece’s card, with a badge on the board. Every time a trap kills so.',
    prod: 'Prodding Rod: instead of moving, a 3 (or a piece with Forgery-sense) prods a hidden piece beside it. A trap is turned revealed; anything else is marked “not a trap” on its card. The prodder is revealed, and the prod is one of the turn’s actions (the first or the second, by a piece that has not acted). As often as you like: each prod is an action and a face revealed.',
    softShoes: 'Soft Shoes: the holder’s 1s may move two squares in a straight line across an empty square. Both sides know it, so a two-square move marks “a runner or a 1” in the pencil marks; a longer run still marks a runner.',
    pincer: 'The Netmender’s Pincers: an attacker wins a tied fight when another of its side’s pieces stands on the square just beyond the defender, in the line of the attack. Hammer and anvil: slip a cheap piece behind a horror, then strike from the other side.',
    forcedMarch: 'The Hobnailed Boots: one more Forward! a fight, and a Forward! whose first move is not an attack may give its second move to the same piece: step up, then strike, with no reply between. Both sides see it.',
    conscription: 'The Draft Wheel: every third piece of a side’s that falls (the third, the sixth…), its lowest-ranked fallen 1 or 2 stands up again, revealed, on the empty square of its back row nearest where it fell. With the back row full, the rising waits for a later fall.',
    vengeance: 'The Fallen Officer’s Sword: when a 5, 6 or 7 falls, one piece that stood beside it may move twice on its side’s next turn: its first move arms the second. The chance lapses when that turn ends, and two officers falling still give one.',
    counterintel: 'The Informer’s Letters (I): once a fight, free of the turn, a revealed piece and an unmoved hidden piece of its side within two squares go face down, and its holder chooses, unseen, whether they trade places. The other side knows only that the revealed rank is one of the two (both cards say so), and keeps everything else it knew of either. Neither may be a trap or their book.',
    falseColors: 'The Wreckers’ False Light: the holder’s traps wear disguises free of its count (G at placement), and one may wear its book’s face. Both sides know it, so every face its side shows as the fight starts may hide a trap: the pencil marks say “this face, or a trap”. Only a fight, a 3 or a count that does not add up breaks such a face.',
    coveredPit: 'The Coal-Hole Cover (I): once a fight, when a trap destroys an attacker, on its side’s next turn it may trade places, unseen, with an unmoved hidden piece beside it, or feint. The other side keeps only that a trap is still among the pieces round that square, and what it knew of all of them.',
    elasticDefense: 'The False-Bottomed Valise (I, the Burglars): once a fight, while the holder’s book is hidden, it may trade places, unseen, with an unmoved hidden piece within two squares, or feint. The other side’s notes on every unmoved piece loosen to what is true of all of them, so the move tells nothing of where the book stood.',
    shellGame: 'The Thimblerigger’s Cups (I): whenever a piece is revealed without a fight (as the fight starts, by an Eye, a master or a rule), on its side’s next turn it may trade places, unseen, with an unmoved hidden piece within two squares, or feint. The other side keeps only that the revealed rank is among the pieces near it.',
    survey: 'The Pilot’s Sounding Lead (Y): once a fight, instead of moving, a 3 surveys the other side’s two rows: for each row, how many of the hidden pieces standing there are traps (“1 of these 6 is a trap”). It never names a piece; the count stays on each card. The 3 is revealed, and the survey is one of the turn’s actions (the first or the second, by a 3 that has not acted).',
    scoutReport: 'The Runner’s Field Notes: at placement (U), one hidden piece in the other side’s front row is picked for each runner fielded; as the fight starts, each is told to be rank 4 or higher, or not. It never names a piece, and it stays on the card with a badge (≥4, ≤3).',
    lastDispatch: 'The Missing Courier’s Dispatch (U): when a runner falls, on its side’s next turn one hidden piece within two squares of where it fell may be revealed (never its killer, never one in the back row, where the book stands), free of the turn. In a descent each costs you 2 sanity; the chance lapses when that turn ends.',
    spiritTrumpet: 'The Spirit Trumpet: once a turn a copy, free, on its side’s turn, a hidden piece of the other side beside a piece of its side is revealed. Any piece of its side may stand beside it, a trap or the book too, and nothing is learned of that piece.',
    turnedEye: 'The Masonry Lens: switched on at placement (E), the Eyes in the Wall watch the horrors instead of you. After every move, each open Eye reveals the first hidden horror beside it, for 2 sanity, and closes for the fight. The horrors know, and keep their hidden pieces off an open Eye.',
    fortify: 'Engineer’s Kit (J): once a fight, instead of moving, a 3 raises a barricade on an empty square beside it (nothing can enter it but a tunnel, which passes under), or clears a square of shelving, water or barricade. Never an Eye, never in either side’s rows, and never one that cuts the board in two. The 3 is revealed, and the work is one of the turn’s actions (the first or the second, by a 3 that has not acted).',
    saltCircle: 'Salt Circle: once a fight, the first piece to attack the holder’s book is destroyed, unless it is a 3 (with St. Wren’s Candle Stubs, a 3 too). The attack reveals the book, and it stays revealed. Both sides know while the circle stands, and the odds on screen count it.',
    walkingWards: 'The Gull Row Wards: the holder’s traps move as runners do, one square or any distance in a clear straight line, never attacking. To the other side a trap’s run looks like any move, so its pencil marks keep “or a trap” on every piece that has moved, and a long run no longer proves a runner.',
    layLine: 'The line advances (the Watch): with portable traps in the bag (from Salvage), a mover may step one square and leave a trap on the square it left. Your movers may vault a trap of yours to attack the piece beyond; the fight is by rank. Take their book and you win.',
    drawWire: 'Draw the Wire (G, the Watch): once a fight, free, choose two of your traps on one row or column with open ground between them. Both are revealed. Empty traversable squares along the line kill horrors that cross them. The wire stays attached as the traps move, even diagonally or across terrain, and breaks if either falls. Yours cross freely.',
    barbed: 'Barbed: a trap with two barbs or more that bite stands when a piece clears it, and the piece that cleared it falls; each barb that holds is spent. With one barb, the piece that clears it falls with it. Each copy of Forgery-sense past the first blunts one barb.',
    litCorners: 'St. Wren’s Candle Stubs held three times: a trap that destroys a piece attacking it goes face down again, and the other side forgets what it was.',
    fleet: 'Fleet held twice or more: once a fight for each copy past the first, after a run of two squares or more that does not attack, the piece may run again at once. Stand down (X) refuses it.',
    twinGlass: 'The Twin Glass: every other relic its holder carries counts twice (two Glasses four times, three eight), the Copying Press among them. Twice the uses, twice the reach, twice the free draw-backs; a price paid for each use stays the same. It says so as each fight starts.',
    copyingPress: 'The Copying Press: every ability on its holder’s pieces counts twice (two Presses four times; under a Twin Glass, four times), as if each had learned it twice. The Marked curse is not copied. It says so as each fight starts.',
    standDown: 'Stand down (X): an extra action that a stacked relic or ability gives (the Fallen Officer’s Sword held twice from its second extra action, Fleet’s run again) may be refused. The piece holds, and the turn goes on to any action it has left, or passes.',
    capturedOrders: 'Captured Orders: an attack that wins reads the line round the fallen piece: each hidden piece beside it outranks the fallen one, or does not. A trade or a trap’s kill tells nothing. What it told stays on each card, with a badge on the board. Every won attack reads it.',
    burrow: 'Burrow: instead of moving, a 3 opens a mouth on shelving or water beside it, or in the stone around the board, and is revealed; the digging is one of the turn’s actions. The second mouth joins the two. A piece that steps into one comes out beside the other. Past a shelf, the way it was walking; from the stone, onto the board. Either side may. An Eye or a barricade cannot be a mouth. One mouth goes nowhere.',
  };
  const FIRED = (() => {
    const pc = (g, id) => (g && id ? Engine.byId(g, id) : null);
    const nm = (g, id) => { const p = pc(g, id); return p ? short(p.owner, p.type) : 'piece'; };
    const whose = (side, observer) => (side === observer ? 'your' : 'their');
    return {
      counterfeitObituary: () => 'The Mourner’s Duplicate Leaf: a copy of the fallen mover joins the other side.',
      lullabyLegs: () => 'The Binder’s Fourth Clasp: the book scuttles away and is revealed.',
      seatThief: () => 'Wrenhaven Countermarch: the defender takes its attacker’s square.',
      surveyorsChain: (e, o, g) => 'Surveyor’s Chain: ' + (e.data.square && g ? String.fromCharCode(97 + e.data.square[1]) + (g.rows - e.data.square[0]) + ': ' : '') + (e.data.high ? 'rank 4 or higher.' : 'below rank 4.'),
      emptyCartridge: e => e.data.kind === 'bank' ? 'The Empty Cartridge Box: a maneuver is kept for the next turn.' : 'The Empty Cartridge Box: a piece made a maneuver.',
      secondMuster: e => e.data.kind === 'ready' ? 'The Sergeant’s Roll-Call Board: a reserve has arrived; choose a neighbouring piece.' : 'The Sergeant’s Roll-Call Board: a piece gains '+e.data.rank+' rank for its next attack.',
      clerksCarbon: () => 'The Clerk’s Carbon: discounted training unlocked if you win.',
      tidePsalter: e => 'Tide-stained Psalter: restored ' + (e.data.amount || 0) + ' sanity.',
      brokenSpring: () => 'The Broken Spring: one steam transferred instead of a bonus move.',
      watchChalk: e => e.data.kind === 'mark' ? 'The Watchman’s Chalk: the cleared trap square is marked.' : 'The Watchman’s Chalk: a piece gains '+e.data.rank+' rank for its next attack.',
      unpostedLetter: (e, o, g) => 'The Unposted Letter: ' + (e.data.square && g ? String.fromCharCode(97 + e.data.square[1]) + (g.rows - e.data.square[0]) + ' ' : 'the hidden horror ') + (e.data.high ? 'outranks the withdrawn horror.' : 'does not outrank the withdrawn horror.'),
      redFuse: () => 'The Red Fuse: the 1 gets another tactical action.',
      blackPowder: () => 'The Black Powder: the 1s beside it fight higher in their next attack.',
      specialistStep: () => 'A specialist made a maneuver.',
      marshalOrder: () => 'Marshal’s Order: a mover of yours beside the marshal may move.',
      officersWager: e => `The Mess Wager Book: your piece learned ${QUIRKS[e.data.q]?.name || 'an ability'}.`,
      gildedBlade: e => `The Gilt-Collared Sword-Cane: ${e.data.amount || 0} silver.`,
      flywheel: () => 'Flywheel: the engine spent steam to step.',
      funeralBell: () => 'The Funeral Bell: a mover beside the returning piece gets a maneuver.',
      redCatalogue: () => 'The Curator’s Red Catalogue: two different pieces of yours may move this turn.',
      ruthlessPursuit: () => 'The Hue-and-Cry Rattle: a nearby mover made a maneuver.',
      catalogBattle: e => ({
        lastWill: 'The Half-Signed Will: a mover of yours carries a fallen companion’s resolve.',
        martyrsTestament: 'The Rally Drum: a fallen rank 1 stood up.',
        rollingAdvance: 'The Post’s Standing Orders: a supporting mover stepped forward.',
        neverRelent: 'The Skirmisher’s Greatcoat: the attacker went back into hiding.',
      })[e.data.kind] || 'An army progression rule took effect.',
      theOpening: () => 'The Pathfinder’s Tape: a piece of yours beside the trap’s square gets a maneuver, then a tactical action.',
      reservePayoff: () => 'A reserve mover entered on its back row.',
      hollowReturn: () => 'Hollow Return: the fallen piece stood up on its back row.',
      // The occult overhaul's mutations (js/occult.js).
      secondHeart: () => 'Second Heart: the fallen piece stood up again on its back row.',
      broodWithin: () => 'The Brood Within: a small thing of the brood crawls out.',
      peoplesArmy: () => 'The Ropewalk Petition: a piece made a maneuver.',
      // The action economy (js/grants.js, js/revisions.js).
      grantFirst: () => 'Another earned action is taken first.',
      declineAll: e => `Every earned action is passed up${e.data && e.data.n > 1 ? ` (${e.data.n})` : ''}.`,
      drawBanked: e => `A kept action is drawn: ${(RULE_NAMES[e.data && e.data.src] || 'a relic')}.`,
      xForcedMarch: () => 'The Hobnailed Boots: the piece may march on.',
      xBlackPowder: () => 'The Black Powder: another 1 gets a tactical action.',
      xBayonet: () => 'The Uncleaned Bayonet: the piece may strike again.',
      xWhistle: () => 'General Ashby’s Whistle: a piece that has not moved may act at once.',
      xRedCatalogue: e => `The Curator’s Red Catalogue: ${e.data && e.data.n > 1 ? e.data.n + ' entries' : 'an entry'} taken.`,
      xKillingField: () => 'The Beaters’ Rattle: another piece around the fallen horror may strike.',
      xSpearhead: () => 'The Column Drill-Book: the piece behind may follow.',
      xOfficersGuard: () => 'The Orderly’s Armband: the piece gets a maneuver.',
      xFourthRegiment: () => 'The Fourth’s Tankards: another rank 4 may act at once.',
      xLastWill: () => 'The Half-Signed Will: the nearest piece keeps a tactical action for later.',
      xPerfectReading: () => 'A Leaf of Obadiah’s Grammar: another piece may move.',
      lockstep: () => 'Lockstep: the 3 gets another tactical action.',
      secondCatalogue: () => 'The Second Catalogue reads the squares behind the fallen horror.',
      sellFace: e => e.data.short ? 'The master takes sanity for the face it could not find.' : 'The master collects the face it bought.',
    nameFaces: e => e.data.short ? 'The master takes sanity for a face it could not learn.' : 'The master learns a piece it was named.',
      paleHunger: e => e.data.feed ? 'Pale Hunger feeds. You recover 1 sanity.' : 'Pale Hunger starts revealed.',
      lidless: () => 'Lidless passes unseen through the Eye’s sight.',
      lateHour: e => `The Late Hour makes the tide wait for ${e.data.form >= 2 ? 'three' : 'two'} more losses.`,
      misplacedBook: () => 'The Misplaced Book trades your book unseen.',
      clearedAisle: e => 'The Cleared Aisle keeps traps off the horrors’ front row.' + (e.data.form && e.ids.length ? ' A 3 keeps a step.' : ''),
      quietMind: () => 'The Quiet Mind lifts the toll of falls.',
      trueName: e => e.data.kind === 'form' ? 'The True Name was true: your attacker gets a maneuver.' : e.data.kind === 'shown' ? 'The True Name, Forbidden: the horrors beside your attacker are revealed.' : `The True Name: ${e.data.rank === 'mine' ? 'trap' : 'rank ' + e.data.rank}.`,
      exchangedFaces: e => e.ids.length === 2 ? 'Exchanged Faces reveals one piece to each side.' : 'Exchanged Faces reveals your piece. The other face stays hidden.',
      hastenedStep: () => 'The Hastened Step: a piece keeps a maneuver.',
      drawnBlade: () => 'The Drawn Blade: a piece keeps a tactical action.',
      openedEye: () => 'The Opened Eye: a piece keeps a Recon.',
      emptyGrave: () => 'The Empty Grave: a fallen piece stands up again.',
      borrowedStep: () => 'The Borrowed Step: a piece keeps a maneuver.',
      unwrittenRank: () => 'The Unwritten Rank: a piece’s next attack is fought two ranks higher.',
      borrowedFace: () => 'The Borrowed Face: a piece is hidden again, and the horrors forget it.',
      severedThread: () => 'The Severed Thread: two pieces trade squares.',
      witnessBelow: e => e.data.kind === 'witness' ? (e.data.right ? `The Witness Below was right.${e.data.back ? ` (+${e.data.back} sanity)` : ''}` : 'The Witness Below was wrong.') : 'The Witness Below names a rank.',
      warpedAisle: () => 'The Warped Aisle: a piece may cross one square of water or wall.',
      teethBeneath: () => 'The Teeth Beneath: a trap keeps two maneuvers.',
      finalOffering: e => `The Final Offering: a piece is given, and another’s next attack is fought ${e.data.rank} higher.`,
      summoning: () => 'The Summoning: a piece of your roster enters on your back row.',
      stolenSecond: () => 'The Stolen Second: a piece keeps a tactical action.',
      unfinishedGesture: e => e.data.kind === 'again' ? 'The Unfinished Gesture: it attacks again.' : 'The Unfinished Gesture waits on a piece’s next attack.',
      borrowedEye: () => 'The Borrowed Eye: a piece keeps two Recons.',
      procession: () => 'The Procession of the Dead: this turn the dead walk.',
      processionWalks: () => 'The Procession: a piece that stood up keeps a maneuver.',
      circleOfAsh: e => `The Circle of Ash wards ${e.ids.length === 1 ? 'a piece' : e.ids.length + ' pieces'}.`,
      unholyMuster: e => `The Unholy Muster: ${e.ids.length === 1 ? 'a fallen piece stands' : e.ids.length + ' fallen pieces stand'} up again.`,
      hourWithoutEnd: () => 'The Hour Without End: go again.',
      namelessPursuit: () => 'The Nameless Pursuit: a revealed piece keeps a maneuver, then a tactical action.',
      unnaturalHost: () => 'The Unnatural Host: two 1s stand up for this fight.',
      riteResolved: () => 'A rite resolves.',
      geometryTeeth: () => 'The Geometry of Teeth: the trap keeps a maneuver.',
      // The accessions' rites (js/rites.js; the Thinned Veil's step in js/run.js).
      thinnedVeil: e => e.data.kind === 'stepped' ? (e.ids.length ? `The Thinned Veil: ${e.ids.length === 1 ? 'a piece steps' : e.ids.length + ' pieces step'} out of your front row.` : 'The Thinned Veil: no piece of your front row could step out.')
        : `The Thinned Veil: as the fight begins, ${e.data.n} pieces of your front row step out.`,
      vigilsFrost: (e, o) => `The Vigil’s Frost: ${e.side === o ? 'their' : 'your'} ${e.data.rank}s cannot move or attack until two more ${e.side === o ? 'horrors' : 'of yours'} fall.`,
      vigilsFrostGate: (e, o) => e.data.kind === 'lapse' ? `The Vigil’s Frost gives way: nothing else of ${e.side === o ? 'yours' : 'theirs'} could move.` : 'The Vigil’s Frost holds.',
      climbersRope: e => e.data.kind === 'climbed' ? 'The Climber’s Rope: half their host has fallen, and their book is revealed.' : 'The Climber’s Rope waits on their falls.',
      spentDream: (e, o) => e.data.kind === 'spent' ? `The Spent Dream: ${e.side === o ? 'their' : 'your'} ${short(e.side === 'player' ? 'enemy' : 'player', e.data.type)} falls.`
        : e.data.kind === 'none' ? 'The Spent Dream finds no revealed horror of rank 5 or more.' : `The Spent Dream: after every ${e.data.every === 1 ? 'fall' : e.data.every + ' falls'} of yours, their highest revealed horror falls.`,
      headlessHost: e => e.data.kind === 'headlessWin' ? 'The Headless Host: every horror of their highest rank has fallen.' : 'The Headless Host: when every horror of their highest rank has fallen, you win as their turn ends.',
      finalChapter: e => e.data.kind === 'form' ? 'The Final Chapter: the rite is read one form higher.' : 'The Final Chapter returns 2 sanity.',
      bookUnchanged: e => `The Book of the Unchanged: +${e.data.back} sanity.`,
      orderedMind: () => 'The Ordered Mind: a piece beside the officer keeps an act.',
      clearFlame: e => `The Clear Flame: your ${e.ids.length === 1 ? '2 keeps' : '2s each keep'} ${e.data.n > 1 ? e.data.n + ' Recons' : 'a Recon'}.`,
      circleBelow: e => `The Circle Below: a trap of yours keeps ${e.data.n > 1 ? e.data.n + ' maneuvers' : 'a maneuver'}.`,
      whisperingDark: () => 'The Whispering Dark: your pieces with a mutation keep a maneuver.',
      hostOfTheFight: e => `${e.ids.length === 1 ? 'One of the Changed stands' : e.ids.length + ' of the Changed stand'} with you for this fight.`,
      stare: (e, o) => e.data.kind === 'cyclops' ? `The Cyclops stares at ${e.side === o ? 'your piece' : 'their piece'} beside it.${e.side === o ? ` (−${SANITY.stare} sanity)` : ''}`
        : `An Eye in the Wall stares at ${e.side === o ? 'your piece' : 'their piece'} beside it.${e.side === o ? ` (−${SANITY.stare} sanity)` : ''}`,
      fear: (e, o) => `${e.side === o ? 'Your' : 'Their'} fear shows: ${e.side === o ? 'your' : 'their'} ${short(e.side, e.data.type)}.`,
      withdraw: (e, o, g) => `${whose(e.side, o) === 'your' ? 'Your' : 'Their'} ${nm(g, e.ids[0])} would have lost, and draws back.` +
        (e.data.pool ? ` (${e.data.left} shared draw-back${e.data.left === 1 ? '' : 's'} left.)` : ''),
      shade: (e, o, g) => e.side === o ? `Shade: your ${nm(g, e.ids[0])} slips back into the dark. The horrors forget it.` : 'Shade: their piece slips back into the dark. What you saw of it is forgotten.',
      marked: (e, o, g) => `${e.side === o ? 'Your' : 'Their'} ${nm(g, e.ids[0])} is Marked: ${e.side === o ? 'the horrors know' : 'you know'} what it is.`,
      exposeOne: (e, o, g) => e.data && e.data.kind === 'leafSees' ? (e.side === o ? `The Leaf shows you their ${short(e.side === 'player' ? 'enemy' : 'player', e.data.type)}.` : `The Leaf shows them your ${short(e.side === 'player' ? 'enemy' : 'player', e.data.type)}.`)
        : `The Leaf betrays ${whose(e.side, o)} ${nm(g, e.ids[0])}: ${e.side === o ? 'the horrors know' : 'you know'} what it is.`,
      demolish: (e, o, g) => `${e.side === o ? 'Your' : 'Their'} ${nm(g, e.ids[0])} knocks down the shelving on ${g ? Engine.squareName(g, e.data.at[0], e.data.at[1]) : 'its side'}: the way is open.`,
      shaft: (e, o, g) => e.side === o ? `The Shaft: your ${nm(g, e.ids[0])} drops under the floor and comes up on ${g ? Engine.squareName(g, e.data.to[0], e.data.to[1]) : 'the far side'}.` : 'The Shaft: one of their pieces drops under the floor and comes up elsewhere.',
      burrow: (e, o, g) => {
        const at = g && e.data && e.data.at ? Engine.mouthName(g, e.data.at[0], e.data.at[1]) : 'the wall';
        return e.data && e.data.kind === 'join'
          ? (e.side === o ? `Burrow: the second mouth is on ${at}. The two are joined. Either side may.` : `Burrow: the mouths are joined. Either side may.`)
          : (e.side === o ? `Burrow: your ${nm(g, e.ids[0])} opens a mouth on ${at}. It waits for the second.` : `Burrow: they open a mouth on ${at}.`);
      },
      jemmy: (e, o, g) => e.data.kind === 'peek' ? `The Jemmy: your ${nm(g, e.ids[0])} peeks. The horror beside it is ${typeWord('enemy', e.data.type)}.` : e.side === o ? 'The Jemmy: the horrors know a lock was picked, not where.' : 'The Jemmy: somewhere a lock is picked. They know one of yours, and not which.',
      hymn: (e, o, g) => `The Hymn: ${e.side === o ? 'your' : 'their'} ${short(e.side, e.data.gone)} is sung into ${e.side === o ? 'your' : 'their'} ${short(e.side, e.data.from)}, which rises: ${typeWord(e.side, e.data.to)} for this fight.`,
      whistle: (e, o) => `The Whistle: ${e.data.n} ${e.data.n === 1 ? 'dog comes' : 'dogs come'} to heel.`,
      seize: (e, o) => e.side === o ? 'You seize one horror and move it yourself.' : 'They seize one of yours and move it.',
      tidepool: (e, o) => e.data.kind === 'spread' ? (e.side === o ? 'Your flood spreads.' : 'Their flood spreads.') : (e.side === o ? 'Your fallen piece leaves flood.' : 'Their fallen piece leaves flood.'),
      buyoff: (e, o) => e.side === o ? 'Bought: a hidden horror crosses to your side. You do not know what it is.' : 'They buy one of your hidden pieces. It fights for them, and you still know it.',
      memory: (e, o) => e.data.kind === 'remember' ? `A veteran marks ${typeWord(e.side === 'player' ? 'enemy' : 'player', e.data.type)}: ${!e.data.of ? e.data.n : e.data.total > e.data.of ? 'a kind already remembered' : `${e.data.total} of ${e.data.of}${e.data.total === e.data.of ? ', and from the next fight every one starts revealed' : ''}`}.` : `${e.data.n} horror${e.data.n === 1 ? '' : 's'} of a remembered kind start revealed.`,
      train: (e, o) => e.side === o ? `Your engines couple: a train of ${e.data.n}.` : `Their engines couple: a train of ${e.data.n}.`,
      restraint: (e, o, g) => `The Restraint: ${e.side === o ? 'their' : 'your'} ${nm(g, e.ids[0])} is strapped down until its army loses another piece.`,
      treatment: (e, o, g) => `Treatment: the ${nm(g, e.ids[0])} was held when it fell. ${e.side === o ? `You recover ${SANITY.treatment} sanity.` : ''}`,
      overhaul: (e, o, g) => `Overhaul: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} is rebuilt, face down, on the back row.`,
      drawWire: (e, o, g) => e.data.kind === 'wireKill'
        ? `Draw the Wire: the ${nm(g, e.ids[0])} caught the wire and fell.`
        : 'Draw the Wire: the two traps are linked.',
      layLine: (e, o) => `The line advances: ${e.side === o ? 'you leave' : 'they leave'} a trap behind.`,
      orders: (e, o) => e.data.order === 'hold' ? `${e.side === o ? 'Your' : 'Their'} order of the day shows: Hold the line.` : `${e.side === o ? 'Your' : 'Their'} order of the day: Advance (one more Forward!).`,
      falter: (e, o, g) => e.side === o
        ? `Morale: your veteran ${nm(g, e.ids[0])} wins, and ${e.data.n === 1 ? 'the horror beside it falters' : `${e.data.n} horrors beside it falter`}: no attack on their next turn.`
        : `Morale: ${e.data.n === 1 ? 'one of yours falters' : `${e.data.n} of yours falter`}: no attack on your next turn.`,
      volley: (e, o, g) => e.side === o
        ? `Volley: your order of the day shows. A piece beside the ${nm(g, e.ids[e.ids.length - 1])} may attack it at once.`
        : `Volley: their order of the day shows. They may attack your ${nm(g, e.ids[e.ids.length - 1])} again at once.`,
      smokedMirror: (e, o, g) => {
        const d = g ? Math.abs(e.data.row - Engine.backRow(g, e.side === 'player' ? 'enemy' : 'player')) : 0;
        return `The Smoked Mirror: their book stands on ${d === 0 ? 'their back row' : d === 1 && g.deployRows === 2 ? 'their front row' : `the ${['', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh'][d] || (d + 1) + 'th'} row from their side`}, one of the ${e.data.n} there.`;
      },
      minersLamp: (e, o, g) => e.data.kind === 'lamp'
        ? `The Miner’s Lamp: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} lifts a lamp, and is revealed.`
        : `The Miner’s Lamp: the ${nm(g, e.ids[0])} steps into the light, and is revealed.`,
      scent: (e, o, g) => {
        const fs = (e.data && e.data.files) || [], file = c => 'file ' + 'abcdefghij'[c];
        const line = fs.map(f => `${f.n === 0 ? 'no trap' : f.n === 1 ? 'one trap' : countWord(f.n) + ' traps'} in ${file(f.c)}`).join(', ');
        return `Scent: your dogs nose across the middle: ${line || 'nothing'}.`;
      },
      cache: e => `The cache: ${e.data.n === 1 ? 'a hidden Bell Snare joins' : e.data.n + ' hidden Bell Snares join'} your setup rows for this fight.`,
      curseTablet: (e, o, g) => `The Lead Curse Tablet: ${e.side === o ? 'the' : 'your'} ${nm(g, e.ids[0])} is cursed, and fights ${e.data.k > 1 ? e.data.k + ' ranks' : 'one rank'} lower for the rest of the fight.`,
      steam: (e, o, g) => `Full steam: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} rolls on, with another tactical action.`,
      mob: (e, o, g) => `The Mob: ${e.data.n} small dogs drag ${e.side === o ? 'the' : 'your'} ${nm(g, e.ids[0])} down.`,
      // Committal's word (the committalConsent flag): an offer, and one no word answered.
      committal: (e, o, g) => e.data && e.data.kind === 'committalAsk' ? (e.side === o ? `Committal waits: authorise it and the strapped-down ${nm(g, e.ids[0])} is yours (−${SANITY.committal} sanity), or decline it.` : `Committal waits on their word: your ${nm(g, e.ids[0])} stays strapped down.`)
        : e.data && e.data.kind === 'committalLapse' ? (e.side === o ? 'Committal: no word was given, and the horror stays theirs.' : 'Committal: their offer lapses.')
        : e.side === o ? `Committal: the ${nm(g, e.ids[0])} is yours for the rest of the fight. (−${SANITY.committal} sanity)` : `Committal: your ${nm(g, e.ids[0])} turns against you.`,
      authorise: (e, o, g) => e.side === o ? `Committal: the ${nm(g, e.ids[0])} is yours for the rest of the fight. (−${SANITY.committal} sanity)` : `Committal: your ${nm(g, e.ids[0])} turns against you.`,
      declineCommittal: (e, o, g) => e.side === o ? `Committal declined: the ${nm(g, e.ids[0])} stays theirs, and nothing is paid.` : `Committal declined: your ${nm(g, e.ids[0])} is let go.`,
      offerings: (e, o) => `Offerings: the tide takes ${e.side === o ? 'yours' : 'theirs'}, and gives back one more raising.`,
      drowned: (e, o, g) => e.data.kind === 'rose' ? `Drowned: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} rises again on the back row.` : `Drowned: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} is plain to see.`,
      kennel: (e, o, g) => `${e.side === 'player' && g?.mods?.player?.pack ? 'The kennel' : 'Reinforcements'}: ${e.data.n === 1 ? `a ${nm(g, e.ids[0])} comes` : `${e.data.n} more come`} out to take the fallen one’s place.`,
      caseFiles: (e, o, g) => { const p = pc(g, e.ids[0]); return e.side === o ? `Case files: you know the ${nm(g, e.ids[0])}${p && g ? ' on ' + Engine.squareName(g, p.r, p.c) : ''}.` : `Case files: they know your ${nm(g, e.ids[0])}.`; },
      // One extra move this turn, after the first (under two actions a turn, beside the turn's two actions).
      forward: (e, o) => e.side === o ? (e.data && e.data.march ? 'Forward!: if your first move does not attack, the same piece gets another maneuver.'
        : 'Forward!: after your first move, a different piece of yours gets a tactical action.')
        : (e.data && e.data.march ? 'Forward!: one extra move for them this turn; one piece may make both if its first is not an attack.' : 'Forward!: one extra move for them this turn, by a different piece.'),
      sleight: (e, o) => e.side === o ? 'Sleight of hand: two of your pieces trade places, unseen.' : 'Sleight of hand: two of their unmoved pieces may have traded places.',
      raise: (e, o, g) => `${e.side === o ? 'Your' : 'Their'} fallen ${nm(g, e.ids[0])} rises again, face down, on the back row.`,
    };
  })();
  // The action economy's prototypes and new abilities (js/revisions.js, js/expansions.js): one line for each kind of
  // grant, said for the side it belongs to. A kept action (the bank) is the owner's news only.
  // The two actions (js/grants.js twoActions): your side's extra actions are maneuvers or tactical actions; the horrors' keep their own words.
  const xk = (y, two, classic) => y === 'your' ? two : classic;
  const X_KINDS = {
    getaway: y => `Clean Getaway: ${y} 1 ${xk(y, 'gets a maneuver', 'may step away')}.`,
    chase: y => `The Chase: another of ${y} dogs ${xk(y, 'gets a maneuver', 'may run')}.`,
    alarm: y => `Sound the Alarm: ${y} nearest piece keeps a tactical action for later.`,
    salvage: () => 'Recover the Line: a salvage part comes back.',
    door: y => `Death Is a Door: ${y} risen piece keeps a maneuver.`,
    overdrive: y => `Overdrive: ${y} engine vents its steam, and will act again.`,
    rhythm: y => `Battle Rhythm: ${y} piece ${xk(y, 'gets a tactical action', 'may attack again')}.`,
    oath: y => `Brotherhood: ${y} sworn piece keeps a tactical action for later.`,
    steelStep: y => `Steel: ${y} piece ${xk(y, 'gets a maneuver', 'may step back in good order')}.`,
    press: y => `Press the Advantage: ${y} first piece ${xk(y, 'gets a tactical action', 'may attack')}.`,
    readied: y => `Readied Blade: ${y} piece keeps a tactical action for later.`,
    quickstep: y => `Quickstep: ${y} piece ${xk(y, 'gets a maneuver', 'may step once more')}.`,
    vanguard: y => `Vanguard: ${y} piece ${xk(y, 'gets a maneuver, then a tactical action', 'may step and attack')}.`,
    relentless: y => `Relentless: ${y} piece ${xk(y, 'gets a tactical action', 'may attack again')}.`,
    presence: y => `Commanding Presence: a lower rank beside ${y} officer ${xk(y, 'gets a tactical action', 'may act')}.`,
    fieldScout: y => `Field Scout: ${y} scout keeps a Recon for later.`,
    chainScout: y => `Chain Scout: ${y} scout keeps another Recon.`,
    // The occult overhaul's mutations (js/occult.js).
    predatoryLimbs: y => `Predatory Limbs: ${y} piece ${xk(y, 'gets a maneuver', 'may step once more')}.`,
    secondArm: y => `The Second Arm: ${y === 'your' ? 'you go' : 'they go'} again, for ${MUTATIONS.secondArm.cost} sanity.`,
    unblinking: y => `The Unblinking: ${y} piece keeps a Recon for another horror, for ${MUTATIONS.unblinking.cost} sanity.`,
    opportunist: y => `Opportunist: ${y} piece gets a tactical action.`,
    deathless: y => `Deathless Advance: ${y} risen piece keeps a maneuver.`,
    instinct: y => `Perfect Instinct: ${y} piece keeps a Recon for later.`,
    ambush: y => `Patient Hunter: ${y} hunter keeps a tactical action for later.`,
    sureFooting: y => `Sure footing: ${y} piece ${xk(y, 'gets a maneuver', 'may step on')}, on ground it read.`,
    rally: y => `Standard Bearer: ${y} piece ${xk(y, 'gets a tactical action', 'may move or attack')}.`,
    counterblow: y => `Bodyguard: ${y} guard keeps a tactical action for later.`,
    lastSignal: y => `Signaller: ${y} nearest piece keeps a Recon.`,
    gateHolds: y => `Warden: ${y} piece keeps a tactical action for later.`,
    fallIn: y => `Recruiter: ${y} recruit keeps a maneuver.`,
    unmasking: y => `Colonel’s Face: ${y} 1s keep a tactical action for later.`,
    return: y => `Hollow Return: ${y} returned piece keeps a tactical action for later.`,
    commissioned: y => `Commissioned: a lower rank beside ${y} veteran ${xk(y, 'gets a tactical action', 'may act')}.`,
    leadFromFront: y => `Lead from the Front: a piece beside ${y} leader ${xk(y, 'gets a tactical action', 'may attack')}.`,
    breach: y => `Breach Engineer: a friend beside ${y} engineer ${xk(y, 'gets a maneuver', 'may move')}.`,
    surveyor: y => `Surveyor: ${y} surveyor keeps a Recon.`,
    sleightStep: y => `Sleight: ${y} traded pair keeps a maneuver.`,
    bribeMove: y => `Bribery: ${y} bought horror keeps a maneuver.`,
    cutpurse: y => `Cutpurse: ${y} burglar lifts a purse.`,
    falseTrail: y => `False Trail: ${y} burglar keeps a Recon.`,
    secondStory: y => `Second Story: ${y} burglar ${xk(y, 'gets a maneuver', 'may move on')}.`,
    consecrated: y => `Consecrated: ${y} consecrated pieces stand revealed.`,
    returned: y => `The Returned: ${y} risen piece keeps a tactical action for later.`,
    packLeader: y => `Pack Leader: ${y} dogs close on their leader.`,
    insight: y => `Clinical Insight: ${y} nearest piece keeps a maneuver.`,
    compulsion: y => `Compulsion: ${y} piece keeps a Recon.`,
    treatmentResponse: y => `Treatment Response: ${y} piece ${xk(y, 'gets a maneuver', 'may move on')}.`,
    gears: y => `Synchronized Gears: ${y} engines beside it take on steam.`,
    grate: y => `Drop Grate: ${y} grates keep their steps.`,
    advanceLine: y => `Advance the Line: ${y} vaulted trap keeps a maneuver.`,
    ratchet: y => `Ratchet: ${y} trap keeps a maneuver.`,
    gillsStep: y => `Gills: ${y} piece ${xk(y, 'gets a maneuver', 'may step on')} from the water.`,
    jointedStrike: y => `Many-jointed: ${y} piece ${xk(y, 'gets a tactical action', 'may strike on the diagonal')}.`,
    lidless: y => `Lidless: ${y} piece keeps a Recon.`,
    hunger: y => `Pale Hunger: ${y} piece ${xk(y, 'gets a maneuver, then a tactical action', 'may step and attack')}.`,
  };
  const xFired = (e, o) => { const f = X_KINDS[e.data && e.data.kind]; return f ? f(e.side === o ? 'your' : 'their') : 'An earned action.'; };
  for (const id of ['xExpeditions', 'xGrandArmy', 'xAbilities', 'overdrive', 'xNewAbilities', 'xConversions', 'xGrandArmyVeterans', 'xDig', 'xBurglars', 'xOrder', 'xKennel', 'xAsylum', 'xWorks', 'xWatch', 'xMutations', 'occultFlesh']) FIRED[id] = xFired;
  FIRED.seasoned = (e, o, g) => `Seasoned: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} would have fallen with the piece it fought, and draws back.`;
  Object.assign(RULE_NAMES, { xExpeditions: 'An expedition’s rule', xGrandArmy: 'The Grand Army', xAbilities: 'An ability', overdrive: 'Overdrive',
    xNewAbilities: 'An ability', xConversions: 'An ability', xGrandArmyVeterans: 'A veteran', xDig: 'The Dig', xBurglars: 'The Burglars', xOrder: 'The tide', xKennel: 'The pack', packLeader: 'Pack Leader', xAsylum: 'The Asylum', xWorks: 'The Works', emergencyValve: 'Emergency Valve', xWatch: 'The Watch', reinforcedSpring: 'Reinforced Spring', xMutations: 'A mutation', occultFlesh: 'A mutation', secondHeart: 'Second Heart', broodWithin: 'The Brood Within', hastenedStep: 'The Hastened Step', drawnBlade: 'The Drawn Blade', openedEye: 'The Opened Eye', seasoned: 'Seasoned' });
  // The occult overhaul's rites and their lore (js/rites.js): each rite's own name, and the rules that resolve them.
  for (const id of Object.keys(RITES)) if (!RULE_NAMES[id]) RULE_NAMES[id] = RITES[id].name;
  Object.assign(RULE_NAMES, { riteResolved: 'A rite', processionWalks: 'The Procession of the Dead', geometryTeeth: 'The Geometry of Teeth',
    finalChapter: 'The Final Chapter', bookUnchanged: 'The Book of the Unchanged', openVein: 'The Doctrine of the Open Vein',
    // The pacts and the minds (docs/OCCULT_OVERHAUL.md section 7).
    orderedMind: 'The Ordered Mind', clearFlame: 'The Clear Flame', circleBelow: 'The Circle Below', whisperingDark: 'The Whispering Dark',
    hostOfTheFight: 'The Changed of a fight', hollowThrone: 'The Hollow Throne', brokenSeal: 'The Broken Seal', unquietChampion: 'The Unquiet Champion' });
  FIRED.reinforcedSpring = (e, o) => `Reinforced Spring: ${e.side === o ? 'your' : 'their'} trap holds against the clearance.`;
  // The occult overhaul's Milestone 3 (js/occult.js): the rest of the mutation catalogue and its relics.
  const yo = (e, o) => (e.side === o ? 'your' : 'their');
  Object.assign(FIRED, {
    borrowedLimbs: (e, o) => e.data.kind === 'limbsShown' ? `Borrowed Limbs: ${yo(e, o)} piece is revealed by the step it took.` : `Borrowed Limbs: ${yo(e, o)} piece may step once more, and be revealed.`,
    borrowedSkin: (e, o) => e.data.kind === 'torn' ? `Borrowed Skin: the borrowed face comes off ${yo(e, o)} piece${e.data.cost ? `: ${e.data.cost} sanity` : ''}.` : `Borrowed Skin: ${yo(e, o)} piece slips out of sight wearing the rank it killed.`,
    echoFlesh: (e, o) => `Echo Flesh: ${yo(e, o)} fallen piece tells whether ${e.data.heard === 1 ? 'the horror around it outranks' : (e.data.heard || 'no') + ' horrors around it outrank'} it${e.data.kept ? ', and a piece beside keeps a Recon' : ''}.`,
    unseenMouth: (e, o) => e.data.kind === 'mouthShown' ? `The Unseen Mouth: ${yo(e, o)} piece starts revealed.` : `The Unseen Mouth: ${yo(e, o)} piece feeds on a horror it knew.`,
    emptyFlesh: (e, o) => `Empty Flesh: ${yo(e, o)} revealed piece keeps a maneuver.`,
    theDeathless: (e, o) => `The Deathless: ${yo(e, o)} risen piece keeps a tactical action, for ${MUTATIONS.theDeathless.cost} sanity.`,
    hollowCarapace: (e, o) => `The Hollow Carapace: ${yo(e, o)} piece survives the trap.`,
    perfectSpecimen: (e, o) => `The Perfect Specimen: ${yo(e, o)} altered pieces keep a maneuver.`,
  });
  Object.assign(RULE_NAMES, { borrowedLimbs: 'Borrowed Limbs', borrowedSkin: 'Borrowed Skin', echoFlesh: 'Echo Flesh', unseenMouth: 'The Unseen Mouth', emptyFlesh: 'Empty Flesh',
    theDeathless: 'The Deathless', hollowCarapace: 'The Hollow Carapace', blackAnatomy: 'The Black Anatomy', perfectSpecimen: 'The Perfect Specimen' });
  // The Register's new flesh (js/occult.js). Every piece named is one the clash or the rule has shown.
  Object.assign(FIRED, {
    takenMantle: (e, o) => `The Taken Mantle: ${yo(e, o)} piece takes the rank of the ${e.data.rank} it destroyed, for the rest of the fight.`,
    mirroredFlesh: (e, o) => `The Mirrored Flesh: ${yo(e, o)} piece fought as a ${e.data.turned}, and fights one rank lower for the rest of the fight.`,
    glassSkin: (e, o) => e.data.kind === 'glassShown' ? `The Glass Skin: ${yo(e, o)} piece starts revealed.`
      : `The Glass Skin: ${e.data.n === 1 ? 'a hidden horror' : e.data.n + ' hidden horrors'} of rank ${e.data.rank} beside ${yo(e, o)} piece ${e.data.n === 1 ? 'is' : 'are'} revealed.`,
    manyMouths: (e, o, g) => `The Many Mouths: ${yo(e, o)} piece devours ${e.side === o ? 'a' : 'your'} revealed ${nm(g, e.ids[1])} beside it.`,
  });
  // The variants' fight rules (js/accessions.js).
  Object.assign(FIRED, {
    hollowChoir: (e, o) => e.data.kind === 'choirWaits' ? `The Hollow Choir: ${e.side === o ? 'your' : 'their'} fallen will rise as ${e.side === o ? 'your' : 'their'} next turn ends.`
      : `The Hollow Choir: ${e.data.n === 1 ? 'a fallen piece rises' : e.data.n + ' fallen pieces rise'}, revealed, on ${e.side === o ? 'your' : 'their'} back row.`,
    bedlam: (e, o) => `Bedlam: ${e.data.n === 1 ? 'one of your pieces wears' : e.data.n + ' of your pieces wear'} the face of another kind.`,
  });
  Object.assign(RULE_NAMES, { hollowChoir: 'The Hollow Choir', bedlam: 'Bedlam' });
  Object.assign(RULE_ICON, { hollowChoir: 'i_rite', bedlam: 'i_mask' });
  Object.assign(RULE_NAMES, { takenMantle: 'The Taken Mantle', mirroredFlesh: 'The Mirrored Flesh', glassSkin: 'The Glass Skin', manyMouths: 'The Many Mouths' });
  Object.assign(FIRED_KIND, { glassSkin: 'reveal' });
  Object.assign(RULE_ICON, { takenMantle: 'i_mantle', mirroredFlesh: 'i_mirrored', glassSkin: 'i_glass_skin', manyMouths: 'i_many_mouths' });
  FIRED.emergencyValve = (e, o) => `Emergency Valve: ${e.side === o ? 'your' : 'their'} engine vents its steam and draws back.`;
  FIRED.anyWithdraw = FIRED.sapperWithdraw = FIRED.wary = FIRED.planchette = FIRED.catalogue = FIRED.armyWithdraw = FIRED.withdraw;
  FIRED.pinningFire = (e, o) => e.side === o ? 'The Gatling Crank: a horror is held between two of your pieces.' : 'The Gatling Crank: one of your pieces is held between two of theirs.';
  FIRED.breakthrough = (e, o) => e.side === o ? 'The Storming Ladder: your piece gets a maneuver, or stays.' : 'The Storming Ladder: their piece may step one square.';
  FIRED.chain = (e, o) => e.side === o ? 'The Signaller’s Flags: another of your pieces may move.' : 'The Signaller’s Flags: another of their pieces may move.';
  FIRED.stay = (e, o) => e.data && e.data.chained ? (e.side === o ? 'Stay: the step is declined, and a piece of yours may still move.' : 'Stay: their step is declined.') : (e.side === o ? 'Stay: your piece holds.' : 'Stay: their piece holds.');
  // The ordeals (docs/ORDEALS.md): a gate that gives way (D-lapse), and the Turning Glass as it turns.
  const giveWayText = (verb, mine) => mine ? `The ${verb} gives way: none of your pieces could move, so this move is free of it. The horrors learn which of your hidden pieces could not move.`
    : `The ${verb} gives way: none of their pieces could move, so this move is free of it.`;
  FIRED.frost = (e, o) => giveWayText('frost', e.side === o);
  // The ordeals of stages 2 and 3 (docs/ORDEALS.md 3.3 to 3.27). e.side is the side that holds the ordeal.
  // A piece's short name on the fight's state (the FIRED table's own helper is local to its closure).
  const nm = (g, id) => { const p = g && id ? Engine.byId(g, id) : null; return p ? short(p.owner, p.type) : 'piece'; };
  const yt = (e, o) => (e.side === o ? 'your' : 'their'), Yt = (e, o) => (e.side === o ? 'Your' : 'Their');
  const ofSide = (e, o) => (e.side === o ? 'yours' : 'theirs');
  FIRED.wearyFeet = (e, o) => giveWayText('weariness', e.side === o);
  FIRED.noRetreat = (e, o) => giveWayText('line of no retreat', e.side === o);
  FIRED.undertow = (e, o) => e.side === o ? 'The undertow gives way: none of your pieces could attack, so this move is free of it. The horrors learn which of your hidden pieces beside theirs could not attack.'
    : 'The undertow gives way: none of their pieces could attack, so this move is free of it.';
  FIRED.rider = (e, o, g) => e.data && e.data.kind === 'lapse' ? `The rider gives way: the ridden piece could not move, and is revealed. ${e.side === o ? 'Your' : 'Their'} turn is free of it.`
    : `The rider chooses ${yt(e, o)} ${nm(g, e.ids[0])}${e.side === o ? '' : ''}: it must make ${yt(e, o)} next move.`;
  FIRED.pretender = (e, o) => `The crown passes: ${e.side === o ? 'your' : 'their'} ${e.data.to}s now fight as 1s.`;
  FIRED.glutton = (e, o, g) => `The Glutton: ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} feeds, and fights ${e.data.n === 1 ? 'one rank' : `${numWord(e.data.n)} ranks`} higher.`;
  FIRED.skinForSkin = (e, o, g) => `Skin for Skin: ${yt(e, o)} ${nm(g, e.ids[0])} takes the skin of the ${nm(g, e.ids[1])}, and fights as ${e.data.to}.`;
  FIRED.ebb = (e, o) => `The Ebb: ${e.data.n} of ${yt(e, o)} pieces that have not fought sink one rank.`;
  FIRED.firstStitch = (e, o, g) => `The First Stitch: ${e.side === o ? 'your' : 'its'} ${nm(g, e.ids[0])} is stitched, and stands${e.data.held ? '; nothing falls' : ''}. The stitch is cut.`;
  FIRED.movingDay = (e, o, g) => `Moving day: the horrors swap ${e.side === o ? 'your' : 'their'} ${nm(g, e.ids[0])} and ${nm(g, e.ids[1])}.`;
  FIRED.seenIsSpent = (e, o) => `Seen is spent: ${yt(e, o)} ${short(e.side, e.data.type)} falls.`;
  FIRED.oldHabits = (e, o, g) => `Old habits: ${yt(e, o)} ${nm(g, e.ids[0])} stands where its rank stood last fight, and starts revealed.`;
  FIRED.familyLikeness = (e, o) => `Family likeness: ${yt(e, o)} other ${e.data.rank}s are revealed with it (${e.ids.length - 1}).`;
  FIRED.candles = (e, o, g) => e.data && e.data.kind === 'lit' ? `The candles reveal ${e.ids.length === 1 ? `${yt(e, o)} ${nm(g, e.ids[0])}` : `${e.ids.length} of ${ofSide(e, o)}`}.`
    : 'A candle is set where the horror fell. It burns all fight.';
  FIRED.pinning = (e, o) => giveWayText('pinning', e.side === o);
  // The Drowning Vault: the rows marked (kind 'rising'), then the sea (kind 'flood': e.ids the drowned, then the floated).
  FIRED.drowningVault = (e, o, g) => {
    const d = e.data || {};
    if (d.kind === 'rising') return `The sea is rising: the rippled rows drown at ${d.at} losses.`;
    const own = side => e.ids.filter(id => { const p = g && Engine.byId(g, id); return p && p.owner === side && p.type !== 'banner'; }).length;
    const mine = own(o), theirs = own(Engine.opponent(o));
    const drown = d.drowned ? ` ${mine ? `${mine} of yours` : ''}${mine && theirs ? ' and ' : ''}${theirs ? `${theirs} of theirs` : ''} drown${mine + theirs === 1 ? 's' : ''}.` : ' Nothing stood there.';
    return `The sea comes in.${drown}${d.floated ? ` ${d.floated > 1 ? 'The books float' : 'A book floats'} forward, revealed.` : ''}`;
  };
  // Turncoats: as the battle begins (e.data.types: the turned pieces' kinds).
  // The Terrors in the fight (docs/TERRORS.md 15, js/terrors.js). e.side holds the rule: the horrors'.
  FIRED.unquiet = (e, o) => { const t = (e.data && e.data.types) || []; const who = e.side === o ? 'your' : 'their';
    return `The Unquiet Host: ${list1(t.map(x => `${who} fallen ${short(e.side, x)}`))} ${t.length > 1 ? 'rise' : 'rises'} again, face down, on ${who} back row.`; };
  RULE_NAMES.unquiet = 'The Unquiet Host'; RULE_ICON.unquiet = 'i_skull'; FIRED_KIND.unquiet = 'other';
  FIRED.turncoats = (e, o) => { const t = (e.data && e.data.types) || []; return `Turncoats: ${list1(t.map(x => `${e.side === o ? 'their' : 'your'} ${short(e.side === o ? Engine.opponent(o) : o, x)}`))} ${t.length > 1 ? 'fight' : 'fights'} for the horrors.`; };
  FIRED.turningGlass = (e, o) => e.data && e.data.kind === 'righted' ? `The glass turns back: ${e.side === o ? 'your' : 'their'} ranks fight as printed.`
    : `The glass turns: ${e.side === o ? 'your' : 'their'} ranks fight upside down, 7 as 1 and 1 as 7.`;
  // Steel: the press (e.data.kind 'steel') and the draw-back it buys (kind 'withdraw': e.ids [attacker, defender]).
  FIRED.steel = (e, o, g) => {
    const mine = e.side === o;
    if (e.data && e.data.kind === 'steel') return mine ? 'Steel: you steel yourself. This turn’s attack, if it would lose, draws back.' : 'Steel: they steel themselves for this turn’s attack.';
    const a = g && e.ids[0] ? Engine.byId(g, e.ids[0]) : null, an = a ? short(a.owner, a.type) : 'piece';
    return `Steel: ${mine ? 'your' : 'their'} ${an} would have lost, and draws back.`;
  };
  // Shaken: e.ids [the piece shown]; e.data { type }.
  FIRED.shaken = (e, o) => e.side === o ? `Shaken: your nerve fails; the horrors know your ${short(e.side, e.data.type)}.`
    : `Shaken: their nerve fails; you know their ${short(e.side, e.data.type)}.`;
  // The Bull's-eye Lantern: e.ids [attacker, defender]; e.data { n (draw-backs this fight), paid (a sanity price) }.
  FIRED.lanternBack = (e, o, g) => {
    const d = e.data || {}, mine = e.side === o, w = mine ? 'your' : 'their';
    const a = g && e.ids[0] ? Engine.byId(g, e.ids[0]) : null, an = a ? short(a.owner, a.type) : 'piece';
    if (!d.paid) return `Lantern: ${w} ${an} would have lost, and draws back (free).`;
    return `Lantern: ${w} ${an} draws back, for ${LANTERN_SANITY} sanity.`;
  };
  // The Plaster Mask’s price: e.ids [the piece shown]; e.data { type }.
  FIRED.maskDebt = (e, o) => e.side === o ? `The Plaster Mask: a disguise paid for: the horrors know your ${short(e.side, e.data.type)}.`
    : `The Plaster Mask: a disguise paid for: you know their ${short(e.side, e.data.type)}.`;
  /* The tempo relics. A piece of the other side's is named only when the observer has seen it. */
  const seenName = (g, id, o) => { const p = g && id ? Engine.byId(g, id) : null; return p && (p.owner === o || p.revealed) ? short(p.owner, p.type) : 'piece'; };
  // The Hobnailed Boots: e.ids [the mover]; e.data { same, bonus }.
  FIRED.forcedMarch = (e, o, g) => {
    const w = e.side === o ? 'your' : 'their', n = seenName(g, e.ids[0], o), d = e.data || {};
    if (d.same && d.bonus) return `The Hobnailed Boots: a second Forward!, and ${w} ${n} makes both moves.`;
    if (d.same) return `The Hobnailed Boots: ${w} ${n} makes both moves of the Forward!.`;
    return `The Hobnailed Boots: ${e.side === o ? 'your' : 'their'} second Forward! this fight.`;
  };
  // The Draft Wheel: e.ids [the piece that stands up]; e.data { type, at }. It is face up, so both sides name it.
  FIRED.conscription = (e, o, g) => {
    const sq = g && e.data && e.data.at ? ', on ' + Engine.squareName(g, e.data.at[0], e.data.at[1]) : '';
    return `The Draft Wheel: ${e.side === o ? 'your' : 'their'} fallen ${short(e.side, e.data.type)} stands up again, revealed${sq}.`;
  };
  // A report line is one line of 100 characters at most: the first of its wordings that fits (a long relic name, a long
  // piece name), else the shortest.
  const oneLine = (...vs) => vs.find(v => v.length <= 100) || vs[vs.length - 1];
  // The Fallen Officer’s Sword: kind 'vengeance' (an officer fell: e.ids [fallen, then the pieces beside it]) or 'avenge' (e.ids [avenger]).
  FIRED.vengeance = (e, o, g) => {
    const d = e.data || {}, mine = e.side === o;
    if (d.kind === 'avenge') return mine ? `The Fallen Officer’s Sword: your ${seenName(g, e.ids[0], o)} gets another tactical action${d.chain ? ` (${d.left} more)` : ''}.` : `The Fallen Officer’s Sword: their ${seenName(g, e.ids[0], o)} moves again this turn.`;
    // The fullest wording that fits the one-line report: the count kept before the turn's wording.
    const fell = short(e.side, d.fell), nw = NUM_W[d.n] || d.n;
    const whos = d.n === 1 ? ['the piece', 'the one', 'one'] : [`one of the ${nw}`, `one of ${nw}`, 'one'];
    const ends = mine ? ['next turn'] : ['on their turn', 'next turn'];
    return oneLine(...whos.flatMap(w => ends.map(t => `The Fallen Officer’s Sword: ${mine ? 'your' : 'their'} ${fell} falls; ${w} beside it may move twice ${t}.`)));
  };
  /* Prodding Rod: e.ids [prodder, target]; e.data { trap, by, sense }. The prodder is revealed, so both sides
   * may name it; the target is named only by its square. */
  FIRED.prod = (e, o, g) => {
    const p = g && Engine.byId(g, e.ids[1]), at = p && g ? ' on ' + Engine.squareName(g, p.r, p.c) : '';
    const holder = e.side === o, by = short(e.side, e.data.by) + (e.data.sense ? ' (Forgery-sense)' : '');
    const what = e.data.trap ? 'a trap, now revealed' : 'not a trap';
    return holder ? `Prodding Rod: your ${by} prods the horror${at}: ${what}.` : `Prodding Rod: their ${by} prods your piece${at}: ${what}.`;
  };
  /* A comparison (the Last Telegram, the Gamekeeper’s Tripwire, Captured Orders): its holder is told how many of the hidden pieces
   * beside a square stand on each side of the line, never which; the other side is told only that it was asked.
   * e.data: { at, n, hi, ref, rank }; the reference piece (the killer, or the fallen) is always the other side's. */
  const NUM_W = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];
  function compareText(e, o) {
    const d = e.data, nW = NUM_W[d.n] || String(d.n), holder = e.side === o;
    const refSide = e.side === 'player' ? 'enemy' : 'player';
    const outranks = d.rank != null && d.at === d.rank + 1;
    const yes = one => (outranks ? (one ? 'outranks it' : 'outrank it') : `${one ? 'is' : 'are'} rank ${d.at} or higher`);
    const refName = short(refSide, d.ref) + (d.rank != null && !['tripwire', 'bellSnare'].includes(e.rule) ? ` (${d.rank})` : '');
    const ref = e.rule === 'transmission' ? `the ${refName}` : `the fallen ${refName}`;
    const N = RULE_NAMES[e.rule];
    // Held more than once, a comparison reaches further (docs/STACKING.md 7.6): "within 3 squares of", not "beside".
    const beside = d.radius > 1 ? `within ${d.radius} of` : 'beside';
    if (!holder) {
      const theirRef = 'your ' + refName;   // their own piece, the one that fell or killed: no more need be said
      return d.n === 1 ? oneLine(`${N}: they learn if your piece ${beside} ${theirRef} ${yes(true)}.`, `${N}: they learn if your piece ${beside} ${theirRef} ${yes(true).replace('rank ', '')}.`)
        : oneLine(`${N}: they learn which of the ${d.n} ${beside} ${theirRef} ${yes(false)}.`, `${N}: they learn which of ${d.n} ${beside} ${theirRef} ${yes(false).replace('rank ', '')}.`);
    }
    const them = e.side === 'player' ? 'horror' : 'piece';   // what the holder calls the other side's pieces
    // "one of the three horrors beside the Hive (5) outranks it": how many stand above the line, never which.
    const no1 = outranks ? 'does not outrank it' : `is not rank ${d.at} or higher`;
    // A long name drops "fallen", then the word for the pieces, then "rank" (the line stays one line).
    const near = ref.replace('the fallen ', 'the '), says = s => s.replace('rank ', '');
    if (d.n === 1) return oneLine(`${N}: the ${them} ${beside} ${ref} ${d.hi ? yes(true) : no1}.`, `${N}: the ${them} ${beside} ${near} ${d.hi ? yes(true) : no1}.`,
      `${N}: the ${them} ${beside} ${near} ${says(d.hi ? yes(true) : no1)}.`);
    const head = d.hi === d.n ? (d.n === 2 ? `both ${them}s` : `all ${nW} ${them}s`)
      : d.hi === 0 ? (d.n === 2 ? `neither ${them}` : `none of the ${nW} ${them}s`) : `${NUM_W[d.hi]} of the ${nW} ${them}s`;
    const bare = head.replace(/ (horror|piece)s?$/, '');
    return oneLine(`${N}: ${head} ${beside} ${ref} ${yes(d.hi === 1 || d.hi === 0)}.`, `${N}: ${head} ${beside} ${near} ${yes(d.hi === 1 || d.hi === 0)}.`,
      `${N}: ${bare} ${beside} ${near} ${yes(d.hi === 1 || d.hi === 0)}.`, `${N}: ${bare} ${beside} ${near} ${says(yes(d.hi === 1 || d.hi === 0))}.`);
  }
  FIRED.forwardTraps = (e, o, g) => `${g?.mods[e.side]?.foundryTraps ? 'Forward deployment' : 'Surveyor’s Pegs'}: ${e.ids.length} forward ${e.ids.length === 1 ? 'trap starts' : 'traps start'} revealed.`;
  FIRED.groundreader = e => `Groundreader: ${e.data.n} of the ${e.data.total} hidden horrors beside it ${e.data.n === 1 ? 'is a trap' : 'are traps'}.`;
  FIRED.duelPurse = e => `Duelist’s Purse: +${e.data.amount} silver.`;
  // The revised catalog (js/catalog-relics.js): its rules' names, icons and report lines.
  Object.assign(RULE_NAMES, { twinGraves: 'Twin Graves', stalemateBell: 'The Town Common Bell', narrowDefeat: 'The Second-Prize Rosette', martyrsFinger: 'The Martyr’s Finger',
    greatLeveller: 'The Wrenhaven Spirit Level', cartographersEye: 'The Cartographer’s Eye', forgottenRegiment: 'The Drummer Boys’ Sticks', borrowedUniform: 'The Borrowed Uniform',
    gospelOfRebirth: 'The Tide-Line Gospel', childrensCrusade: 'The Orphanage Banner', cowardsMedal: 'The Coward’s Medal', travellingSnare: 'The Travelling Snare',
    watchmansReel: 'The Watchman’s Reel' });
  Object.assign(RULE_ICON, { twinGraves: 'r_twin_graves', stalemateBell: 'r_stalemate_bell', narrowDefeat: 'r_narrow_defeat', martyrsFinger: 'r_martyrs_finger',
    greatLeveller: 'r_great_leveller', cartographersEye: 'r_cartographers_eye', forgottenRegiment: 'r_forgotten_regiment', borrowedUniform: 'r_borrowed_uniform',
    gospelOfRebirth: 'r_gospel_of_rebirth', childrensCrusade: 'r_childrens_crusade', cowardsMedal: 'r_cowards_medal', travellingSnare: 'r_travelling_snare',
    watchmansReel: 'r_watchmans_reel' });
  // Every catalog relic's rule is named by its relic and drawn with its icon (its rule id is its flag).
  for (const R of Object.values(RELICS)) if (R.flag) { if (!RULE_NAMES[R.flag]) RULE_NAMES[R.flag] = R.name; if (!RULE_ICON[R.flag]) RULE_ICON[R.flag] = R.icon; }
  // A catalog rule's report line, by default: its name and what it paid.
  const catalogPaid = name => e => {
    const d = e.data || {}, out = [];
    if (d.silver) out.push(`+${d.silver} silver`);
    if (d.sanity) out.push(`restored ${d.sanity} sanity`);
    if (d.toll) out.push(`${d.toll} sanity spent`);
    return `${name}${out.length ? ': ' + out.join(', ') : ''}.`;
  };
  for (const R of Object.values(RELICS)) if (R.flag && !FIRED[R.flag]) FIRED[R.flag] = catalogPaid(R.name);
  /* The combo relics' report lines (js/combos.js): e.data.kind names the firing. A line is the holder's ("your");
   * the other side reads it with their words. */
  const COMBO_LINES = {
    relay: () => 'another piece of yours gets a maneuver (Z declines).',
    drum: () => 'another 1 or 2 of yours gets a tactical action (Z declines).',
    second: () => 'a piece of yours beside that horror gets a tactical action (Z declines).',
    reveille: d => `your ${d.n === 1 ? 'mover gets a maneuver' : (NUM_W[d.n] || d.n) + ' movers each get a maneuver'} (Z ends the march).`,
    fife: d => `${d.n === 1 ? 'the piece beside it gets a maneuver' : (NUM_W[d.n] || d.n) + ' pieces beside it each get a maneuver'} after it (Z ends it).`,
    giant: d => `${d.n === 1 ? 'your other mover gets a maneuver' : 'your ' + (NUM_W[d.n] || d.n) + ' other movers each get a maneuver'} (Z ends it).`,
    finial: d => `${d.n === 1 ? 'a piece within two squares gets' : (NUM_W[d.n] || d.n) + ' pieces within two squares each get'} a tactical action (Z ends it).`,
    march: () => 'the march goes on: the next piece may go (Z ends it).',
    owed: (d, e) => ({ snareFlag: 'a piece near the trap gets a tactical action first thing on your next turn.',
      fencingGlove: 'your piece holds; a lower rank near it gets a tactical action first thing on your next turn.',
      widowsPistol: 'a piece beside that horror gets a tactical action first thing on your next turn.' })[e.rule] || 'a tactical action waits for your next turn.',
    counter: d => `${d.n > 1 ? (NUM_W[d.n] || d.n) + ' pieces of yours each get' : 'a piece of yours gets'} a tactical action now (Z declines).`,
    sabre: () => 'a lower rank of yours gets a maneuver, then a tactical action.',
    whet: () => 'your 5 gets a tactical action (Z declines).',
    again: () => 'your 5 wins again, and gets another tactical action.',
    rearguard: d => `your turn begins with ${d.n === 1 ? 'a tactical action' : (NUM_W[d.n] || d.n) + ' tactical actions'} (Z declines).`,
    tick: d => `attack ${d.beats} this turn; ${d.n === 1 ? 'a piece of yours gets' : (NUM_W[d.n] || d.n) + ' pieces of yours each get'} a tactical action.`,
    domino: d => `a ${d.rank} of yours gets a tactical action (Z declines).`,
    falls: d => `another domino falls: a ${d.rank} of yours gets a tactical action.`,
    echo: () => 'another piece of yours gets a tactical action (Z declines).',
    parade: () => 'another piece of yours gets an extra action (Z ends the parade).',
    bill: d => `${d.n === 1 ? 'a piece of yours gets' : (NUM_W[d.n] || d.n) + ' pieces of yours each get'} a tactical action.`,
    followUp: () => 'the next extra action is ready (Z declines).',
    closeOrder: () => 'another piece of yours gets a maneuver (Z declines).',
    gallery: d => `${d.n === 1 ? 'it gets a tactical action' : (NUM_W[d.n] || d.n) + ' tactical actions for the pieces that came out'} (Z declines).`,
    slipAway: () => 'it gets a tactical action (Z declines).',
    tide: d => `${d.n === 1 ? 'the piece that stood up again gets a tactical action' : (NUM_W[d.n] || d.n) + ' tactical actions for the pieces that stood up again'} (Z declines).`,
    pack: () => 'another dog of yours gets a maneuver (Z declines).',
    orderlies: d => `it held ${d.n === 1 ? 'a horror' : (NUM_W[d.n] || d.n) + ' horrors'} down and gets ${d.n === 1 ? 'a tactical action' : (NUM_W[d.n] || d.n) + ' tactical actions'} (Z declines).`,
    openThrottle: () => 'go again: another turn’s two actions, this turn.',
  };
  const theirWords = t => t.replace(/ \((Z|Decline)[^)]*\)/g, '').replace(/ of yours/g, ' of theirs').replace(/\byour\b/g, 'their').replace(/\bhorror\b/g, 'piece');
  for (const R of Object.values(RELICS).concat(Object.values(TACTICS))) if (R.flag && R.combo) {
    const name = R.name;
    FIRED[R.flag] = (e, o) => {
      const d = e.data || {}, say = COMBO_LINES[d.kind];
      if (!say) return `${name}.`;
      const t = say(d, e);
      return `${name}: ${e.side === o ? t : theirWords(t)}`;
    };
  }
  Object.assign(FIRED, {
    twinGraves: e => `Twin Graves: +${e.data.silver || 0} silver.`,
    stalemateBell: e => `The Town Common Bell: restored ${e.data.sanity || 0} sanity.`,
    narrowDefeat: e => `The Second-Prize Rosette: +${e.data.silver || 0} silver.`,
    martyrsFinger: (e, o) => `The Martyr’s Finger: ${e.side === o ? 'the horror that won' : 'your piece that won'} fights two ranks lower for the rest of the fight.`,
    cartographersEye: e => `The Cartographer’s Eye: ${e.data.n === 1 ? 'a hidden horror is' : (e.data.n || 0) + ' hidden horrors are'} revealed.`,
    forgottenRegiment: e => `The Drummer Boys’ Sticks: restored ${e.data.sanity || 0} sanity.`,
    childrensCrusade: () => 'The Orphanage Banner: this piece learns an ability if the fight is won.',
    cowardsMedal: () => 'The Coward’s Medal: this fight counts toward the medal.',
    travellingSnare: e => e.data.kind === 'kept' ? 'The Travelling Snare: the trap keeps a maneuver.' : `The Travelling Snare: the trap may step ${e.data.n > 1 ? e.data.n + ' more times' : 'once more'}.`,
    watchmansReel: () => 'The Watchman’s Reel: the wire may be drawn once more.',
    davidsStone: e => `The Slinger’s Pebble: ${e.data.n === 1 ? 'a hidden horror is' : (e.data.n || 0) + ' hidden horrors are'} revealed.`,
    pavlovsBell: () => 'The Miskatonic Handbell: the nearest hidden horror is revealed.',
    theWitness: (e, o) => e.side === o ? 'The Unsigned Statement: your piece fights two ranks higher against the horror it showed.' : 'The Unsigned Statement: their piece fights higher against the horror it showed.',
    emptyCatalogue: (e, o) => `The Blank Accession Book: ${e.ids.length === 1 ? 'a horror identified fights' : e.ids.length + ' horrors identified fight'} lower for the rest of the fight.`,
    bookReadsBack: e => `The Self-Annotating Octavo: ${e.data.n === 1 ? 'a hidden horror is' : (e.data.n || 0) + ' hidden horrors are'} revealed.`,
    omniscientEye: e => `The Many-Pupilled Glass Eye: ${e.data.n || 0} hidden horror${e.data.n === 1 ? ' is' : 's are'} revealed.`,
    forbiddenIndex: (e, o) => e.data.kind === 'indexShown' ? `The Library’s Shelf-List: ${e.data.n} of the horrors’ movers were revealed before you arranged.` : `The Library’s Shelf-List: the horrors see ${e.data.n} of your movers.`,
    forgottenFace: () => 'The Painted-Over Portrait: your piece is hidden again, and the horrors forget it.',
    anatomistsLens: () => 'The Anatomist’s Lens: this fight counts toward the lens.',
    lastRecruit: () => 'The Boy’s Enlistment Card: the reserve fights two ranks higher in its first attack.',
    abandonedFace: e => `The Papier-Mache Mask: ${e.ids.length === 1 ? 'the unmasked piece fights' : e.ids.length + ' unmasked pieces fight'} two ranks higher in the next attack.`,
    pendulum: e => e.data.up ? `The Stairwell Pendulum swings: your attacks this turn fight ${e.data.n || 2} ranks higher.` : 'The Stairwell Pendulum swings back: your attacks this turn fight one rank lower.',
    emptyBarracks: e => `The Dormitory Key: ${e.data.slots} empty places; your pieces fight ${e.data.ranks} rank${e.data.ranks === 1 ? '' : 's'} higher.`,
    glassCoffin: (e, o) => e.side === o ? 'The Glass Coffin: your pieces start revealed.' : 'The Glass Coffin: their pieces start revealed.',
    bloodiedCrown: e => `The Spiked Iron Crown: ${e.data.toll || 0} sanity spent.`,
    lastManStanding: (e, o) => e.side === o ? `The Scratched Photograph: your pieces fight ${e.data.n} rank${e.data.n === 1 ? '' : 's'} higher.` : 'The Scratched Photograph: their pieces fight higher.',
    falseKing: (e, o) => e.side === o ? 'The Paste Crown: your crowned piece is revealed, and fights as a 7.' : 'The Paste Crown: their crowned piece is revealed, and fights as a 7.',
    pactOfEquals: (e, o) => e.side === o ? 'The Foolscap Pact: your piece stands; the horror alone falls.' : 'The Foolscap Pact: their piece stands.',
    lastAmongMen: (e, o) => e.side === o ? (e.data.held ? 'The Private’s Pay Book: your rank 1 stands, and nothing falls.' : 'The Private’s Pay Book: your rank 1 stands; the horror alone falls.') : 'The Private’s Pay Book: their rank 1 stands.',
    immortalCoward: () => 'The Deserter’s Discharge Paper: your piece draws back, one rank lower for the rest of the fight.',
    orderOfNoRetreat: e => `The Nailed General Order: the horror that won fights ${e.data.lower} rank${e.data.lower === 1 ? '' : 's'} lower for the rest of the fight.`,
    // Batch F: what each kept action is (drawn with J).
    thirteenthHour: () => 'The Thirteen-Hour Watch: the piece that drew back keeps a look (J) until your next turn ends.',
    emptySheath: () => 'The Empty Sheath: your piece keeps a look (J).',
    poachersGlove: e => e.data.kind === 'kept' ? 'The Poacher’s Glove: the chosen trap keeps two maneuvers (J).' : 'The Poacher’s Glove: the chosen trap may step twice more.',
    deadMansWire: e => e.data.kind === 'kept' ? 'Dead Man’s Wire: the trap beside the fallen keeps two maneuvers (J).' : 'Dead Man’s Wire: the trap beside the fallen may step twice.',
    unbrokenLine: () => 'The Drill Sergeant’s Pace Stick: a piece beside the one drawn back keeps a maneuver (J).',
    nestingInstinct: e => `The Kennel’s Nesting Box: ${e.ids.length === 1 ? 'the dog that came out keeps' : e.ids.length + ' dogs that came out keep'} an attack on a horror you know (J).`,
    falseRetreat: e => e.data.kind === 'strike' ? 'The Flat-Noted Bugle: your piece fights two ranks higher in its next attack, and keeps a tactical action (J).' : 'The Flat-Noted Bugle: your piece fights two ranks higher in its next attack.',
    locksmithsHand: () => 'The Locksmith’s Hand: the trap’s step gives a piece of yours a tactical action.',
    commonMan: e => `The Unranked Ration Card: ${e.data.n === 1 ? 'your rank 1 keeps' : (e.data.n || 0) + ' rank 1 pieces keep'} a maneuver (J).`,
    blackCommunion: e => e.data.kind === 'strike' ? 'The Black Glass Chalice: a mutated piece keeps a maneuver, a Recon or a tactical action (J).' : 'The Black Glass Chalice: a mutated piece keeps a maneuver or a Recon (J).',
    gnawedWhistle: () => 'The Gnawed Whistle: a dog near the kill keeps a maneuver (J).',
    funeralProcession: () => 'The Mourning Band: a piece beside the fallen keeps a maneuver (J).',
    otherVoice: (e, o) => e.side === o ? 'The Night-Ward Speaking Tube: a piece of yours gets a tactical action.' : 'The Night-Ward Speaking Tube: a piece of theirs gets a tactical action.',
    generalsLastOrder: e => `The General’s Sealed Envelope: ${e.data.n === 1 ? 'your last piece keeps' : (e.data.n || 0) + ' pieces keep'} a maneuver (J) and fight${e.data.n === 1 ? 's' : ''} two ranks higher in the next clash.`,
    surveyorsCompass: () => 'Surveyor’s Compass: the piece out of the ground keeps a tactical action (J).',
    livingPerimeter: e => `The Watch’s Pole Lantern: ${e.data.n === 1 ? 'the trap holding the wire keeps' : 'both traps holding the wire keep'} a maneuver (J).`,
    movingFortress: () => 'The Siege Wheel: a trap beside the square your piece left keeps a maneuver (J).',
    greatLocomotive: (e, o) => e.side === o ? 'The Locomotive Builder’s Plate: the lead engine takes three steam for another tactical action.' : 'The Locomotive Builder’s Plate: their lead engine takes three steam for one more move or attack.',
    // Batch H.
    bloodTithe: e => chargeLine('The Garrison Collection Plate', e),
    lanternInquiry: e => chargeLine('The Coroner’s Lantern', e),
    gibberingIdol: e => `The Gibbering Idol: the rite is paid back (${e.data.back || 0} sanity).`,
    forbiddenMuster: e => `The Two Extra Mess Tins: ${e.data.n} piece${e.data.n === 1 ? '' : 's'} past your line; ${e.data.toll || 0} sanity spent.`,
    assemblyMisfits: e => `The Misfits’ Tintype: ${e.data.n === 1 ? 'your piece takes' : (e.data.n || 0) + ' pieces each take'} one more ability for this fight.`,
    parliamentFools: e => `The Speaker’s Gavel: ${e.ids.length === 1 ? 'your piece takes' : e.ids.length + ' pieces take'} ${(QUIRKS[e.data.q] && QUIRKS[e.data.q].name) || 'the motion'}${e.data.n > 1 ? ' x' + e.data.n : ''} for this fight.`,
    emptyUniform: (e, o) => e.data.kind === 'owed' ? 'The Empty Uniform: no square is free on your back row; your piece comes back when one is.' : (e.side === o ? 'The Empty Uniform: your piece comes back, revealed, on your back row.' : 'The Empty Uniform: their piece comes back, revealed.'),
    twoDeaths: (e, o) => e.side === o ? 'The Twice-Signed Certificate: your piece comes back, revealed. Its next death is a death.' : 'The Twice-Signed Certificate: their piece comes back, revealed.',
    saltAltar: e => e.data.kind === 'halved' ? `The Salt-Stained Altar: the rite costs half (${e.data.cost} sanity).` : (e.data.kind === 'hymn' ? 'The Salt-Stained Altar: the one sung away is given up; your next rite costs half.' : 'The Salt-Stained Altar: your Martyr is given up; your next rite costs half.'),
    blackEstuary: e => e.data.kind === 'owed' ? 'The Inked Tide Chart: a horror drowned; a use of Raise comes back when you next spend one.' : 'The Inked Tide Chart: a horror drowned; a use of Raise comes back.',
    drownedRosary: e => e.data.kind === 'owed' ? 'The Drowned Rosary: a second rising; a use of Raise comes back when you next spend one.' : 'The Drowned Rosary: a use of Raise comes back.',
    gospelReturned: e => `The Seawater Gospel: your piece rises ${QUIRKS[e.data.q] ? 'with ' + QUIRKS[e.data.q].name : 'changed'}, for this fight.`,
    fleshOfMany: e => `The Many-Named Anatomy Chart: the one sung away takes ${e.data.n === 1 ? 'an ability' : (e.data.n || 0) + ' abilities'} of the other, for this fight.`,
    drownedKingdom: (e, o) => `The Breakwater Crown: ${e.side === o ? 'your' : 'their'} flood takes ${(e.data.at || []).length} more square${(e.data.at || []).length === 1 ? '' : 's'}.`,
    breedingCage: (e, o) => e.side === o ? 'The Breeding Cage: a Terrier comes out onto your rows, revealed, for this fight.' : 'The Breeding Cage: a dog of theirs comes out, revealed.',
    surveyorsJournal: e => `The Surveyor’s Journal: +${e.data.sanity || 0} sanity for the find.`,
    buriedHoard: e => `The Bricked-Up Tin Trunk: +${e.data.silver || 0} silver from the square dug out.`,
    endlessPick: e => `The Navvy’s Pick: ${e.data.n === 1 ? 'a use' : (e.data.n || 0) + ' uses'} of Pick and shovel back.`,
    movingEarth: (e, o, g) => e.data.kind === 'kept' ? 'The Pencilled Plan: a move of the earth is kept for a later turn.'
      : `${e.side === o ? 'The Pencilled Plan: your' : 'The earth moves: their'} shelf moves from ${g ? Engine.squareName(g, e.data.from[0], e.data.from[1]) : 'its place'} to ${g ? Engine.squareName(g, e.data.to[0], e.data.to[1]) : 'another'}.`,
    bostonCallingCard: e => e.data.kind === 'face' ? `The Boston Calling Card: your piece puts on the face of ${e.data.face && Engine.INFO[e.data.face] ? 'a ' + label('player', e.data.face) : 'another piece'}.` : 'The Boston Calling Card: a disguise comes back to you, to put on in this fight.',
    crookedPurse: e => `The Crooked Purse: half the bribe comes back (+${e.data.silver || 0} silver).`,
    stolenInheritance: () => 'The Stolen Signet: your 1 may take one of its abilities when the fight is won.',
    unfinishedCasebook: (e, o) => `The Unfinished Casebook: ${e.side === o ? 'your' : 'their'} restraint reveals ${e.data.n === 1 ? 'one more horror' : (e.data.n || 0) + ' more horrors'}.`,
    doctorsThesis: e => e.data.kind === 'spent' ? `The Doctor’s Thesis: ${e.data.cut || 0} sanity off the price.` : `The Doctor’s Thesis: ${e.data.credit || 0} sanity off your next Seize, Committal or Night Nurse’s Report.`,
    reversalDiagnosis: e => `The Clawed Case File: your former horror’s first kill (+${e.data.sanity || 0} sanity).`,
    collectiveDelusion: (e, o) => `The Night Nurse’s Report: ${e.data.n === 1 ? 'a horror' : (e.data.n || 0) + ' horrors'} of ${e.side === o ? 'theirs' : 'yours'} strapped down until ${e.side === o ? 'their' : 'your'} army loses another piece.`,
    salvagersPatent: e => e.data && e.data.kind === 'parts' ? `The Salvager’s Patent: ${e.data.parts || 0} parts for the restored machine’s kill, as you win.` : `The Salvager’s Patent: the restored engine comes back with ${e.data && e.data.n > 1 ? e.data.n + ' steam' : 'a steam'}.`,
    couplingPin: e => `The Coupling Pin: ${e.data && e.data.n > 1 ? e.data.n + ' engines' : 'an engine'} behind the lead take${e.data && e.data.n > 1 ? '' : 's'} a steam.`,
    patentImmortality: e => `The Patent Drawing of a Man: the restored machine is fitted with ${e.data && QUIRKS[e.data.q] ? QUIRKS[e.data.q].name : 'a fitting'}, for this fight.`,
    perpetualEngine: e => `The Model Engine Under Glass: your engine keeps ${e.data && e.data.n > 1 ? e.data.n + ' steam' : 'a steam'}.`,
    // Batch I7: the Watch.
    invisibleLabyrinth: (e, o) => e.side === o ? 'The Watch-House Map: your piece sets a Bell Snare beside it, for a salvage.' : 'The Watch-House Map: a piece of theirs sets a Bell Snare beside it.',
    salvagersHook: e => `The Salvager’s Hook: +${(e.data && e.data.n) || 1} salvage in your trap bag, to spend in this fight.`,
    watchNeverEnds: (e, o) => e.side === o ? 'The Watch-House Roster: the wire is drawn again, to another trap of yours.' : 'The Watch-House Roster: their wire is drawn again, to another trap.',
    guillotine: (e, o) => {
      const d = e.data || {}, cut = d.cut || 0, whose = e.side === o ? 'your' : 'their';
      return `The Wrenhaven Guillotine: ${whose} wire sweeps aside${cut ? ` and cuts down ${cut === 1 ? 'a horror' : cut + ' horrors'}` : ''}${d.shown ? '; their book is revealed and stands' : ''}.`;
    },
    bellWithoutEnd: (e, o) => {
      const k = (e.data && e.data.n) || 1, what = k === 1 ? 'a Bell Snare' : k + ' Bell Snares';
      return e.side === o ? `The Fever Ward Bell: ${what} set near your trap, for this fight.` : `The Fever Ward Bell: ${what} set near their trap.`;
    },
    cursedExchange: (e, o) => e.side === o ? 'The Pawnbroker’s Ticket: your fallen piece rises; the reserve piece is gone for good.' : 'The Pawnbroker’s Ticket: their fallen piece rises.',
    mirrorBattalion: e => `The Officers’ Pier Glass: ${e.data.n === 1 ? 'a copy of your piece stands' : (e.data.n || 0) + ' copies stand'} with you for this fight.`,
    companyOfOne: e => `The Struck-Through Roll: ${e.data.n === 1 ? 'your champion holds' : (e.data.n || 0) + ' champions hold'} an ability from each piece left behind, this fight.`,
    bookOfPardons: e => e.data.kind === 'sanity' ? `The Book of Pardons: +${e.data.sanity || 0} sanity for a piece’s first draw-back.` : 'The Book of Pardons: a piece’s first draw-back is written down.',
    bookOfCowards: e => `The Book of Cowards: your piece fights ${e.data.ranks || 2} ranks higher for the rest of the fight.`,
    listeningWire: e => `The Listening Wire: ${e.data.n === 1 ? 'a hidden horror is' : (e.data.n || 0) + ' hidden horrors are'} revealed near the trap.`,
    wiremansPurse: e => `The Wireman’s Purse: +${e.data.silver || 0} silver for the trap’s kill.`,
    peoplesMuster: e => `The Spare Slips: your ${label('player', e.data.type)} stands up with the conscript.`,
    chosenMuster: e => `The Picked Slips: your ${label('player', e.data.type)} stands up holding ${e.data.n === 1 ? 'one more ability' : (e.data.n || 0) + ' more abilities'} for this fight, and keeps a maneuver.`,
    ironBastion: e => `The Engineer’s Iron Mantlet: your piece fights ${e.data.ranks || 2} ranks higher beside the barricade.`,
    tollReturning: e => `The Bell Tower’s Fee Box: half the raising’s price comes back (+${e.data.back || 0} ${e.data.kind === 'parts' ? 'parts' : 'sanity'}).`,
    marchOfDead: e => `The Funeral Bell’s Rope: ${e.data.n === 1 ? 'a piece' : (e.data.n || 0) + ' pieces'} beside the returning piece fall${e.data.n === 1 ? 's' : ''} in: a step kept, a rank higher in the next attack.`,
    dividedCurrent: e => `The Spring-Loaded Valve: ${e.data.n === 1 ? 'one more steam goes' : (e.data.n || 0) + ' more steam go'} to the engines nearby.`,
    centralFurnace: e => `The Spring-Latched Firebox: ${e.data.n === 1 ? 'one steam' : (e.data.n || 0) + ' steam'} built past full goes into the furnace.`,
    gildedDuel: e => `Crane’s Gold-Stitched Purse: the Purse pays again (+${e.data.amount || 0} silver).`,
    mastersDuel: e => `Crane’s Blank Coin: your piece learns ${e.data.q && QUIRKS[e.data.q] ? QUIRKS[e.data.q].name : 'an ability'} from its victories.`,
    silentGraves: e => `The Bench by Twin Graves: +${e.data.sanity || 0} sanity for the tie.`,
    openGraves: e => `The Spade at Twin Graves: ${e.ids && e.ids.length > 1 ? e.ids.length + ' pieces come' : 'your piece comes'} back from the tie.`,
    reliquaryFlesh: e => `The Reliquary of Flesh: ${(e.data.keys || []).map(k => RULE_NAMES[k] || k).join(', ')} laid on ${e.ids.length === 1 ? 'one piece' : e.ids.length + ' pieces'} for this fight.`,
    doorThatCloses: e => `The Barracks Door: ${e.data.n ? (e.data.n === 1 ? 'your piece takes' : e.data.n + ' pieces each take') + ' one more ability for this fight, and' : ''} no reserve or reinforcement enters.`,
  });
  // A charge given back (the Garrison Collection Plate, the Coroner’s Lantern): which action's use came back, or that it waits.
  function chargeLine(name, e) {
    const d = e.data || {}, given = (d.given || []).map(id => RULE_NAMES[id] || id);
    if (!given.length) return `${name}: no use is spent yet; the next one spent comes back.`;
    return `${name}: a use of ${given.join(', ')} comes back${d.owed ? `; ${d.owed} more wait${d.owed === 1 ? 's' : ''} for the next spent` : ''}.`;
  }
  FIRED.scavenger = e => `Scavenger: +${e.data.amount} silver.`;
  FIRED.retreatHeal = e => `Mercy Ledger: +${e.data.amount} sanity.`;
  FIRED.transmission = FIRED.tripwire = FIRED.capturedOrders = FIRED.signaller = FIRED.warden = FIRED.bellSnare = compareText;
  FIRED.recruiter = (e, o, g) => {
    const d = e.data || {}, mine = e.side === o;
    return mine ? `Recruiter: your ${short(e.side, d.type)} rises again on your back row.`
      : `Recruiter: their ${short(e.side, d.type)} rises again on its back row.`;
  };
  FIRED.cartographer = (e, o) => {
    const d = e.data || {}, mine = e.side === o;
  return mine ? `Cartographer: ${d.n ?? 0} trap${d.n === 1 ? '' : 's'} left in the row${d.rows > 1 ? 's surveyed' : ''}.`
      : `Cartographer: they learn how many traps are left in that row.`;
  };
  FIRED.bodyguard = (e, o, g) => {
    const mine = e.side === o;
    return mine ? `Bodyguard: your ${seenName(g, e.ids[0], o)} steps in.`
      : `Bodyguard: their ${seenName(g, e.ids[0], o)} steps in.`;
  };
  FIRED.mason = FIRED.fortify;
  FIRED.decoy = (e, o) => e.side === o ? 'Decoy: your trap starts disguised as a mover.'
    : 'Decoy: a trap of theirs may be dressed as a mover.';
  /* The stacking pass (docs/STACKING.md): the second and third copies' own firings. */
  // The Planchette and the Catalogue: a draw-back (as every draw-back), or at three copies the piece goes face down.
  FIRED.planchette = FIRED.catalogue = (e, o, g) => {
    if (!(e.data && e.data.kind === 'rehide')) return FIRED.withdraw(e, o, g);
    const N = RULE_NAMES[e.rule];
    return e.side === o ? `${N}: your ${short(e.side, e.data.type)} goes face down again. The horrors forget it.`
      : `${N}: their ${short(e.side, e.data.type)} goes face down again. What you saw of it is forgotten.`;
  };
  // Barbed: e.ids [the trap, the piece that cleared it]; e.data { left: barbs left, drew }.
  FIRED.barbed = (e, o, g) => {
    const d = e.data || {}, mine = e.side === o, who = seenName(g, e.ids[1], o);
    const left = d.left ? ` (${d.left} barb${d.left === 1 ? '' : 's'} left)` : '';
    if (d.drew) return mine ? `Barbed: a barb holds; their ${who} draws back, and your trap stands${left}.` : `Barbed: a barb holds; your ${who} draws back, and their trap stands.`;
    return mine ? `Barbed: a barb holds: their ${who} falls, and your trap stands${left}.` : `Barbed: a barb holds: your ${who} falls, and their trap stands.`;
  };
  FIRED.litCorners = (e, o) => e.side === o ? 'St. Wren’s Candle Stubs: your trap goes face down again. The horrors forget it.'
    : 'St. Wren’s Candle Stubs: their trap goes face down again. What you saw of it is forgotten.';
  FIRED.fleet = (e, o, g) => e.side === o ? `Fleet: your ${seenName(g, e.ids[0], o)} may run again at once.` : `Fleet: their ${seenName(g, e.ids[0], o)} runs again.`;
  // The doublers (docs/STACKING.md 5.3): e.data { n: the factor this fight }.
  FIRED.twinGlass = (e, o) => e.side === o ? `The Twin Glass: every relic you carry counts as ${countWord((e.data && e.data.n) || 2)} this fight.`
    : `The horrors’ glass: every relic of theirs counts as ${countWord((e.data && e.data.n) || 2)}.`;
  FIRED.copyingPress = (e, o) => e.side === o ? `The Copying Press: every ability on your pieces counts as ${countWord((e.data && e.data.n) || 2)}.`
    : `The horrors’ press: every ability on their pieces counts as ${countWord((e.data && e.data.n) || 2)}.`;
  // Under two actions a turn the turn may go on after it (its action left, said by the report when it ends instead).
  FIRED.standDown = (e, o, g) => {
    const goesOn = !!(g && g.mods && g.mods[e.side] && g.mods[e.side].coord);
    return `Stand down: ${e.side === o ? 'your' : 'their'} piece holds${goesOn ? '.' : ', and the turn passes.'}`;
  };
  /* The trades (roguelike pass 5): e.ids [the revealed piece, its partner]; e.data { src, shown: the revealed rank's
   * type }. The sentence never says whether they traded: the holder's screen says so in its own words. */
  FIRED.counterintel = (e, o) => {
    const t = (e.data && e.data.shown && e.data.shown[0]) || null, I = t && Engine.INFO[t];
    const n = t ? `${short(e.side, t)}${I && I.mover ? ` (${I.rank})` : ''}` : 'piece';
    return e.side === o ? `The Informer’s Letters: your ${n} and a piece near it go face down, unseen.`
      : `The Informer’s Letters: their ${n} and a piece near it go face down; one is it.`;
  };
  // The Coal-Hole Cover, the False-Bottomed Valise, the Thimblerigger’s Cups: e.ids the public set the other side's notes were rewritten over;
  // e.data { src, shown: the revealed type, if any, n }. Never whether they traded, nor where the Volume stood.
  FIRED.coveredPit = (e, o) => e.side === o ? 'The Coal-Hole Cover: your trap and a piece beside it go face down, unseen.'
    : 'The Coal-Hole Cover: their trap goes face down; a trap is still among the pieces round it.';
  FIRED.elasticDefense = (e, o) => e.side === o ? `The False-Bottomed Valise: your ${short(e.side, 'banner')} may have changed places, unseen.`
    : `The False-Bottomed Valise: their ${short(e.side, 'banner')} may have moved to another unmoved square.`;
  FIRED.shellGame = (e, o) => {
    const t = (e.data && e.data.shown && e.data.shown[0]) || null, I = t && Engine.INFO[t];
    const n = t ? `${short(e.side, t)}${I && I.mover ? ` (${I.rank})` : ''}` : 'piece';
    return e.side === o ? `The Thimblerigger’s Cups: your ${n} and a piece near it go face down, unseen.`
      : oneLine(`The Thimblerigger’s Cups: their ${n} goes face down; it is among the pieces near it.`,
        `The Thimblerigger’s Cups: their ${n} goes face down among the pieces near it.`);
  };
  /* Roguelike pass 6. The Pilot’s Sounding Lead: e.ids [the surveyor]; e.data { by, front: { n, of }, back: { n, of } }. */
  const trapsIn = (x, owner) => !x || !x.of ? 'no hidden piece' : `${x.n ? NUM_W[x.n] || x.n : 'no'} ${x.n === 1 ? 'trap' : 'traps'} among ${x.of} hidden`;
  FIRED.survey = (e, o) => {
    const d = e.data || {}, by = short(e.side, d.by || 'sapper');
    return e.side === o ? `The Pilot’s Sounding Lead: your ${by} surveys: ${trapsIn(d.front)} in their front row, ${trapsIn(d.back)} in their back row.`
      : `The Pilot’s Sounding Lead: their ${by} counts the traps in your two rows.`;
  };
  // The Runner’s Field Notes: e.ids the pieces picked; e.data { n, hi, at: 4, of: runners fielded }.
  FIRED.scoutReport = (e, o, g) => {
    const d = e.data || {}, them = e.side === 'player' ? 'horror' : 'piece';
    if (e.side !== o) return d.n === 1 ? 'The Runner’s Field Notes: they learn whether one piece in your front row is rank 4 or higher.' : `The Runner’s Field Notes: they learn which of ${d.n} pieces in your front row are rank 4 or higher.`;
    if (d.n === 1) { const p = g && Engine.byId(g, e.ids[0]); return `The Runner’s Field Notes: the ${them} you picked${p && g ? ' on ' + Engine.squareName(g, p.r, p.c) : ''} ${d.hi ? 'is' : 'is not'} rank 4 or higher.`; }
    const nW = NUM_W[d.n] || d.n, head = d.hi === d.n ? (d.n === 2 ? 'both' : `all ${nW}`) : d.hi === 0 ? (d.n === 2 ? 'neither' : 'none') : `${NUM_W[d.hi] || d.hi}`;
    return `The Runner’s Field Notes: of the ${nW} ${them}s you picked, ${head} ${d.hi === 1 || d.hi === 0 ? 'is' : 'are'} rank 4 or higher.`;
  };
  // The Missing Courier’s Dispatch: kind 'ready' (e.ids [the fallen runner]; e.data { at, now }) or 'dispatch' (e.ids [the piece shown]; { type, at }).
  FIRED.lastDispatch = (e, o, g) => {
    const d = e.data || {}, mine = e.side === o, foe = e.side === 'player' ? 'enemy' : 'player';
    if (d.kind === 'ready') return mine ? `The Missing Courier’s Dispatch: your ${short(e.side, 'runner')} falls; ${d.now ? 'this turn' : 'on your next turn'} its word may reveal a horror near where it fell (U, ${SANITY.dispatch} sanity).`
      : `The Missing Courier’s Dispatch: their ${short(e.side, 'runner')} falls; on their next turn its word may show them a piece of yours near it.`;
    if (d.kind === 'blocked') return 'The Missing Courier’s Dispatch: the fallen runner’s word finds no face.';
    const p = g && Engine.byId(g, e.ids[0]), sq = p && g ? ' on ' + Engine.squareName(g, p.r, p.c) : '';
    return mine ? `The Missing Courier’s Dispatch: your fallen ${short(e.side, 'runner')}’s word reveals the ${short(foe, d.type)}${sq}.`
      : `The Missing Courier’s Dispatch: their fallen runner’s word shows them your ${short(foe, d.type)}${sq}.`;
  };
  // The Spirit Trumpet: e.ids [the piece revealed]; e.data { type }, or { kind: 'blocked' } for a piece no rule reveals.
  FIRED.spiritTrumpet = (e, o, g) => {
    const d = e.data || {}, foe = e.side === 'player' ? 'enemy' : 'player';
    if (d.kind === 'blocked') return 'The Spirit Trumpet: the hidden horror stays silent, and stays hidden.';
    const p = g && Engine.byId(g, e.ids[0]), sq = p && g ? ' on ' + Engine.squareName(g, p.r, p.c) : '';
    return e.side === o ? `The Spirit Trumpet reveals the ${short(foe, d.type)}${sq}.` : `The Spirit Trumpet reveals your ${short(foe, d.type)}${sq}.`;
  };
  // The Masonry Lens: e.ids [the piece seen]; e.data { at: the Eye's square, type }.
  FIRED.turnedEye = (e, o, g) => {
    const d = e.data || {}, foe = e.side === 'player' ? 'enemy' : 'player', sq = g && d.at ? ' on ' + Engine.squareName(g, d.at[0], d.at[1]) : '';
    return e.side === o ? `The Masonry Lens: the Eye${sq} sees the ${short(foe, d.type)} beside it, and closes.` : `The Masonry Lens: the Eye${sq} sees your ${short(foe, d.type)} beside it, and closes.`;
  };
  /* Roguelike pass 6, the fortification stage. Engineer's Kit: e.ids [the 3]; e.data { raise, at, by, barricade }. */
  FIRED.fortify = (e, o, g) => {
    const d = e.data || {}, by = short(e.side, d.by || 'sapper'), sq = g && d.at ? Engine.squareName(g, d.at[0], d.at[1]) : 'a square';
    const what = d.raise ? `raises a barricade on ${sq}` : d.barricade ? `clears the barricade on ${sq}` : `clears a way through ${sq}`;
    return `${g?.mods[e.side]?.unionFortify ? 'Fortify' : 'Engineer’s Kit'}: ${e.side === o ? 'your' : 'their'} ${by} ${what}.${d.free ? ' The Engineer’s Wheeled Gabion: the move is left.' : ''}`;
  };
  // Salt Circle: e.ids [the attacker, the Volume]; e.data { att, drew }.
  FIRED.saltCircle = (e, o) => {
    const d = e.data || {}, foe = e.side === 'player' ? 'enemy' : 'player', att = short(foe, d.att), vol = short(e.side, 'banner');
    if (e.side === o) return d.drew ? `Salt Circle: the ${att} draws back from the circle round your ${vol}. It is revealed.` : `Salt Circle: the ${att} that attacks your ${vol} is destroyed. Your ${vol} is revealed.`;
    return d.drew ? `Salt Circle: your ${att} draws back from the circle round their ${vol}.` : `Salt Circle: the circle round their ${vol} destroys your ${att}.`;
  };
  // The Gull Row Wards (told to its holder only): e.ids [the trap]; e.data { span, from, to }.
  FIRED.walkingWards = (e, o, g) => {
    const d = e.data || {}, sq = g && d.to ? ' to ' + Engine.squareName(g, d.to[0], d.to[1]) : '';
    return `The Gull Row Wards: your trap runs ${NUM_W[d.span] || d.span} squares${sq}. To the horrors it was a move like any other.`;
  };
  /* The holder's own words for a trade it has just made (its screen knows which pieces): a, b the types before. */
  function tradeReport(src, a, b, swap) {
    const N = t => short('player', t), I = Engine.INFO[a], rank = I && I.mover ? ` (${I.rank})` : '';
    const name = RULE_NAMES[src] || 'Trade';
    if (src === 'coveredPit') return swap ? `The Coal-Hole Cover: your trap and ${N(b)} trade places, face down. The horrors know a trap is still among the pieces round it.`
      : `The Coal-Hole Cover: your trap and ${N(b)} go face down, untraded. The horrors cannot tell.`;
    if (src === 'elasticDefense') return swap ? `The False-Bottomed Valise: your ${N('banner')} and ${N(b)} trade places, unseen. The horrors know only that it may have moved.`
      : `The False-Bottomed Valise: your ${N('banner')} stays where it stood, and the horrors cannot tell.`;
    if (src === 'shellGame') return swap ? `The Thimblerigger’s Cups: your ${N(a)}${rank} and ${N(b)} trade places, face down. The horrors know your ${N(a)} is among the pieces near it.`
      : `The Thimblerigger’s Cups: your ${N(a)}${rank} and ${N(b)} go face down, untraded. The horrors cannot tell.`;
    return swap ? `${name}: your ${N(a)} and ${N(b)} trade places, face down. The horrors know one of the two is your ${I && I.rank || N(a)}.`
      : `${name}: your ${N(a)}${rank} and ${N(b)} go face down, untraded. The horrors cannot tell.`;
  }
  // What the Trade screen asks for: first the piece (a), then its partner (b), for each source.
  const TRADE_HINT = {
    counterintel: { a: 'a revealed piece of yours to hide again', b: 'an unmoved hidden piece of yours within two squares (no trap, not your book, no disguise)' },
    coveredPit: { a: 'your trap that has just taken a piece', b: 'an unmoved hidden piece of yours beside it (no trap, not your book, no disguise)' },
    elasticDefense: { a: 'your book', b: 'an unmoved hidden piece of yours within two squares (no trap, no disguise)' },
    shellGame: { a: 'a piece of yours revealed without a fight', b: 'an unmoved hidden piece of yours within two squares (no trap, not your book, no disguise)' },
  };
  // The Wreckers’ False Light: e.ids [the trap, its attacker]; e.data { face, att, held: the trap took it, drew: the attacker drew
  // back from it (a draw-back rule), and the trap stands }.
  FIRED.falseColors = (e, o) => {
    const d = e.data || {}, mine = e.side === o, foe = e.side === 'player' ? 'enemy' : 'player';
    const face = short(e.side, d.face), att = short(foe, d.att);
    if (d.drew) return mine ? `The Wreckers’ False Light: the ${att} draws back from your trap dressed as ${articleOf(face)} ${face}. The trap stands.`
      : `The Wreckers’ False Light: their ${face} is a trap; your ${att} draws back from it, and the trap stands.`;
    if (mine) return d.held ? `The Wreckers’ False Light: your trap dressed as ${articleOf(face)} ${face} takes the ${att}.` : `The Wreckers’ False Light: the ${att} clears your trap dressed as ${articleOf(face)} ${face}.`;
    return d.held ? `The Wreckers’ False Light: their ${face} was a trap, and takes your ${att}.` : `The Wreckers’ False Light: their ${face} was a trap; your ${att} clears it.`;
  };
  // The master wakes: the report line says so; the burst's own lines (a shuffle, a mend, a reveal) follow it.
  const WAKE_SHORT = { shuffle: 'its hidden pieces swap places', mend: 'a fallen horror comes back', call: 'one of your pieces is revealed',
    call2: 'two of your pieces are revealed', lamp: 'a lamp goes round your side', follow: 'your last mover is revealed' };
  FIRED.wake = e => `The master wakes, and at once ${WAKE_SHORT[e.data.burst] || 'its rules change'}.`;
  function firedText(entry, observer, g) {
    const n = RULE_NAMES[entry.rule] || entry.rule;
    if (entry.data && entry.data.tooDeep) return `${n}: no effect, chained too deep.`;
    const f = FIRED[entry.rule];
    let t = f ? f(entry, observer, g) : `${n}.`;
    if (entry.data && entry.data.refused) t = `${n}: no effect (${entry.data.refused}).`;
    return t;
  }

  /* What a side knows of a piece and why, for its details card: each fact (s.factWhy) as "Rule: not a trap or the
   * book", each zone it is in as "Rule: 1 of these 4 is a 3". owner: whose piece it is (the names it is told in). */
  function listOr(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' or ' + words[words.length - 1]; }
  function typeWord(owner, t) {
    const I = Engine.INFO[t];
    return t === 'banner' ? `the ${name(owner, t)}` : `${/^[AEIOU]/.test(name(owner, t)) ? 'an' : 'a'} ${short(owner, t)}${I.mover ? ` (${I.rank})` : ''}`;
  }
  function factLine(owner, why) {
    const out = (why.out || []).filter(t => Engine.INFO[t]);
    const n = RULE_NAMES[why.rule] || (why.rule ? why.rule : 'Seen');
    // A rule that rules out all but one kind (the Jemmy's peek) names the one.
    if (out.length === Engine.TYPES.length - 1) { const t = Engine.TYPES.find(x => out.indexOf(x) < 0); return `${n}: it is ${typeWord(owner, t)}.`; }
    // A comparison ("The Gamekeeper’s Tripwire: rank 4 or higher"), said against the piece it was drawn from where it is "outranks".
    const c = why.cmp;
    if (c && c.at) {
      const R = c.ref && Engine.INFO[c.ref] && Engine.INFO[c.ref].mover ? Engine.INFO[c.ref].rank : null;
      // Combat rules (docs/COMBAT.md, the Probe): c.statics, a comparison that never rules out a piece that never moves.
      const st = c.statics ? ', or a piece that never moves' : '';
      if (R != null && c.at === R + 1) return `${n}: ${c.high ? 'outranks' : 'does not outrank'} the ${short(owner, c.ref)} (${R})${st}.`;
      if (c.high) return `${n}: rank ${c.at} or higher${st}.`;
      return c.at > 1 ? `${n}: rank ${c.at - 1} or lower, or a piece that never moves.` : `${n}: a piece that never moves.`;
    }
    const movers = Engine.TYPES.filter(t => Engine.INFO[t].mover);
    // "rank k or higher" when the facts strike off every kind below k and nothing else that moves.
    const kept = movers.filter(t => out.indexOf(t) < 0);
    const low = kept.length ? Math.min(...kept.map(t => Engine.INFO[t].rank)) : 0;
    if (kept.length && kept.length < movers.length && movers.every(t => (Engine.INFO[t].rank < low) === (out.indexOf(t) >= 0)))
      return `${n}: rank ${low} or higher${out.some(t => !Engine.INFO[t].mover) ? '' : ', or a piece that never moves'}.`;
    return `${n}: not ${listOr(out.map(t => typeWord(owner, t)))}.`;
  }
  /* The badge a piece's comparisons earn on the board: "≥4", "≤3", "4–5" (rank bounds every comparison agrees
   * on), or '' when nothing it was told is a comparison. whys: s.factWhy[observer][id]. */
  /* What an ordeal's gate showed of a piece (s.ruledWhy; docs/ORDEALS.md 3.11 "Honest"): "Moved while your Captains (6)
   * were frozen: not a 6", or a give-way's "The frost gave way: it could not move: not a 2, a 3 or a 4". */
  function ruledLine(owner, why) {
    const out = (why.out || []).filter(t => Engine.INFO[t]);
    const ranks = [];
    for (const t of out) if (Engine.INFO[t].mover && ranks.indexOf(Engine.INFO[t].rank) < 0) ranks.push(Engine.INFO[t].rank);
    ranks.sort((a, b) => b - a);
    const verb = why.rule === 'pinning' ? 'pinned' : 'frozen', d = why.data || {};
    const allMovers = Engine.TYPES.every(t => !Engine.INFO[t].mover || out.indexOf(t) >= 0);
    const nots = allMovers ? 'not a mover' : `not ${listOr(ranks.map(r => 'a ' + r))}`;
    const gateName = { pinning: 'pinning', frost: 'frost', wearyFeet: 'weariness', noRetreat: 'line of no retreat', undertow: 'undertow', rider: 'rider' }[why.rule] || 'ordeal';
    if (d.lapse) return `The ${gateName} gave way, and it could not ${why.rule === 'undertow' ? 'attack' : 'move'}: ${nots}.`;
    if (d.ranks && d.ranks.length) return `Moved while ${ranksWords(d.ranks)} were ${verb}: ${nots}.`;
    return `${RULE_NAMES[why.rule] || 'A trade'}: ${nots}.`;
  }
  function factBadge(whys) {
    let lo = null, hi = null;
    for (const w of whys || []) {
      const c = w.cmp;
      if (!c || !c.at) continue;
      if (c.high) lo = lo == null ? c.at : Math.max(lo, c.at);
      else hi = hi == null ? c.at - 1 : Math.min(hi, c.at - 1);
    }
    if (lo != null && hi != null) return lo === hi ? String(lo) : lo < hi ? `${lo}–${hi}` : '';
    if (lo != null) return `≥${lo}`;
    if (hi != null) return hi >= 1 ? `≤${hi}` : '';
    return '';
  }
  function zoneLine(owner, z) {
    const n = RULE_NAMES[z.why] || (z.why || 'Seen');
    if (z.atLeast) return z.ids.length === 2 && z.n === 1 ? `${n}: one of these two, or both, ${z.n === 1 ? 'is' : 'are'} ${typeWord(owner, z.type)}.`
      : `${n}: at least ${z.n} of these ${z.ids.length} ${z.n === 1 ? 'is' : 'are'} ${z.n === 1 ? typeWord(owner, z.type) : plural(owner, z.type)}.`;
    if (z.n === 0) return z.ids.length === 1 ? `${n}: it is not ${typeWord(owner, z.type)}.` : `${n}: none of these ${z.ids.length} is ${typeWord(owner, z.type)}.`;
    return `${n}: ${z.n} of these ${z.ids.length} ${z.n === 1 ? 'is' : 'are'} ${z.n === 1 ? typeWord(owner, z.type) : plural(owner, z.type)}.`;
  }

  /* ---------- The horrors' skill (docs/AI.md 2.2; the one table of AI numbers is docs/AI.md "As built") ----------
   * skill = floor (I 0 ... VI 5) + kind (fight 0, elite 1, master 2) + the Terror hook, clamped to 0-9. Each row is how
   * the horrors play at that skill: temp (the softness of their choice; lower is sharper), noise (the jitter on each
   * move's score), the layers on (docs/AI.md 2.1) and the layer numbers. Rows 0-9 are built (the moths pass, P3, made
   * 0-2; sound play, P5, the rest); each row's layers hold the row before's, and its temperature never rises. Words are
   * rules-first and name no number. A quick fight (a preset) plays AI_QUICK. */
  const AI_FLOOR = [0, 1, 2, 3, 4, 5], AI_KIND = { fight: 0, elite: 1, boss: 2 }, AI_QUICK = 4;
  const L0 = ['base', 'moth', 'guardFlat', 'setup', 'temper'], L1 = L0.concat(['guard', 'hunt']), L2 = L1.concat(['seven', 'clock', 'twists', 'answers']),
    L3 = L2.concat(['bluff', 'memory']), L4 = L3.concat(['endgame']);
  // search: the look-ahead (docs/AI.md 3.11, js/search.js, pass P7). when: what makes it run ('attacks': an attack in
  // the one-ply top three; 'volume': a piece of yours near their Volume; 'endgame': few turns or movers left; 'all');
  // then playouts (the count that is the budget), the fewest sampled worlds, plies after the candidate move, the
  // candidates' width (plus the forced quiet and guard moves), successive halving, the playouts' own temperature and
  // the clock's guard in ms (a safety net only; Node and the bots run without it). Measured 2 Dec 2026: at 4x CPU
  // throttle in Chromium a Floor VI master's think has a p95 of about 0.45 s at skill 7 and 0.8 s at skill 9.
  const SEARCH = (when, playouts, minWorlds, plies, width, halving, playTemp, guardMs) => ({ when, playouts, minWorlds, plies, width, halving, playTemp, guardMs });
  // combat: what a row adds where the fight plays the combat rules (every descent; js/ai.js profileFor), classic play
  // keeping the row as it was. Rows 1-3 (9 Dec 2026): the endgame and a small search when your pieces come near their
  // book or the endgame begins. Without the Probe and Exploitation the smart bot won 70% of Floor II fights at skill 1
  // (45% with them); with these, 50% (HANDOFF.md, "The horrors look ahead from Floor II").
  const LOW_SEARCH = when => SEARCH(when, 8, 2, 3, 3, false, 0.3, 400);
  const AI_SKILL = [
    { skill: 0, name: 'Wary', temp: 0.45, noise: 0.35, layers: L0, probeMargin: 0.6, reserveN: 1, sevenLoss: 1.6, search: null,
      say: 'They scout with care before they strike.' },
    { skill: 1, name: 'Watchful', temp: 0.40, noise: 0.30, layers: L1, probeMargin: 0.45, reserveN: 1, sevenLoss: 1.6, search: null,
      combat: { layers: ['endgame'], search: LOW_SEARCH(['volume', 'endgame']) },
      say: 'They guard their book and take what they know.' },
    { skill: 2, name: 'Shrewd', temp: 0.35, noise: 0.25, layers: L2, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0, search: null,
      combat: { layers: ['endgame'], search: LOW_SEARCH(['volume', 'endgame']) },
      say: 'They count the turns and fear your 1.' },
    { skill: 3, name: 'Cunning', temp: 0.30, noise: 0.20, layers: L3, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['attacks'], 8, 2, 3, 3, false, 0.3, 400), combat: { layers: ['endgame'], search: LOW_SEARCH(['attacks', 'volume', 'endgame']) },
      say: 'They bluff, remember where your book stood, and look ahead before they strike.' },
    { skill: 4, name: 'Seasoned', temp: 0.25, noise: 0.15, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['attacks', 'volume', 'endgame'], 12, 2, 3, 4, false, 0.25, 400),
      say: 'They look ahead before they strike, remember where your book stood and hunt it down at the end.' },
    { skill: 5, name: 'Keen', temp: 0.20, noise: 0.10, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['all'], 16, 2, 3, 4, false, 0.25, 1600),
      say: 'They weigh every move.' },
    { skill: 6, name: 'Cold', temp: 0.15, noise: 0.05, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['all'], 20, 3, 3, 5, true, 0.25, 1600),
      say: 'They weigh every move.' },
    { skill: 7, name: 'Relentless', temp: 0.10, noise: 0, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['all'], 24, 3, 3, 6, true, 0.2, 1600),
      say: 'They weigh every move, and seldom err.' },
    { skill: 8, name: 'Merciless', temp: 0.08, noise: 0, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['all'], 28, 3, 3, 6, true, 0.2, 1600),
      say: 'They weigh every move, and seldom err.' },
    { skill: 9, name: 'Dreadful', temp: 0.05, noise: 0, layers: L4, probeMargin: 0.3, reserveN: 1, sevenLoss: 2.0,
      search: SEARCH(['all'], 32, 4, 3, 6, true, 0.2, 1600),
      say: 'They weigh every move, and seldom err.' },
  ];
  // A master adds this line (docs/AI.md 4): masters from skill 2 read their own twists and wake.
  const AI_MASTER_SAY = 'This master knows its own twists.';

  /* The horrors' temperaments (docs/AI.md 3.9; js/ai.js TEMPER holds their weights in play). A temperament is a weight
   * set drawn once a fight (Run.aiTemper, on the fight's own seed), not a script: every rank keeps its Stratego role.
   * w: the chance of each on Floors I-VI for ordinary fights and elites, shared out among those the skill allows
   * (minSkill); the two used last in the descent are drawn ×TEMPER_MEMO. Masters keep their own (BOSSES[id].temper).
   * name, glyph (js/skin.js --sk-temper-*), say (Fight rules), line (the end card), one clause each. */
  const TEMPERS = {
    hungry:    { name: 'Hungry', w: [0.40, 0.30, 0.26, 0.24, 0.22, 0.20], minSkill: 0,
      say: 'They come down one lane in strength, an officer at its head.', line: 'They came down one lane in strength.' },
    patient:   { name: 'Patient', w: [0.40, 0.30, 0.26, 0.24, 0.24, 0.24], minSkill: 0,
      say: 'They keep to their own half and punish whatever crosses to it, until the turns run short.', line: 'They kept to their own half and waited for you.' },
    searching: { name: 'Searching', w: [0.20, 0.26, 0.24, 0.24, 0.24, 0.24], minSkill: 1,
      say: 'They probe with cheap pieces, and their officers strike only what they have learned.', line: 'They probed with cheap pieces and sent their officers only at what they knew.' },
    cunning:   { name: 'Cunning', w: [0, 0.14, 0.24, 0.28, 0.30, 0.32], minSkill: 2,
      say: 'They leave a middling piece out as bait, with something strong behind it.', line: 'They left a piece out as bait, with something strong behind it.' },
  };
  const TEMPER_MEMO = 0.4;
  // The mirror (the Sleeper, the Mare): each expedition's doctrine answered by a temperament (docs/AI.md 3.9). Formation
  // and every face a lie are searched out; the pack and the tunnels are waited for; the tide and the engines are met head on;
  // the unreadable are baited.
  const TEMPER_MIRROR = { grandarmy: 'searching', kennel: 'patient', dig: 'patient', burglars: 'searching', order: 'hungry', asylum: 'cunning', works: 'hungry', watch: 'patient' };
  const MIRROR = { name: 'Mirror', say: 'It dreams your own way of fighting back at you:', line: 'It dreamed your own way of fighting back at you:' };
  // The phase lines (docs/AI.md 3.9), each said once a fight in the report when the horrors turn to it.
  const TEMPER_PHASE = { hunting: 'The horrors begin to hunt.', holding: 'The horrors hold what they have.' };
  /* ---------- Combat rules: intention clues (js/ai.js AI.clueDue and AI.publicClue; js/run.js sets ev.clue) ----------
   * On a public schedule (the horrors' first decision at or after every third turn of theirs, and only when the clue
   * changed since the last said) the report says one line: what their movement looks like and, for a press alone, on
   * which side of the board, never what it means or what to do. The clue is read from public facts (their temperament,
   * the public count of their 6s and 7s, a press's target from their marks of your pieces), never from whether an
   * intention is in force or when one ended. {where} is the side as you see the board; 'wide' names no place (the line
   * is said without it). [AI agent, reviews 6 and 7 Dec 2026: the side is public only for a press; the clue's round
   * and words follow public facts alone] */
  const INTENT_WHERE = { left: 'on your left', centre: 'before you', right: 'on your right', wide: '' };
  const INTENT_CLUES = {
    press: ['Something gathers {where}.', 'The dark leans in {where}.', 'Shapes crowd together {where}.'],
    probe: ['Something feels its way forward {where}.', 'A thin shape tests the shelves {where}.', 'Something reaches out {where}, and draws back.'],
    hold: ['Something settles and waits {where}.', 'The far shelves go still {where}.'],
    bait: ['Something steps out alone {where}.', 'A lone shape wanders into the open {where}.'],
  };
  // One line for a clue ({ type, side }), picked by a hash of the seed (no die of the run's), or null.
  function clueLine(clue, seed) {
    const lines = clue && INTENT_CLUES[clue.type];
    if (!lines || !lines.length) return null;
    let h = 0x811c9dc5;
    const key = String(seed == null ? 0 : seed) + '|' + clue.type + '|' + (clue.side || '');
    for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    const where = Object.prototype.hasOwnProperty.call(INTENT_WHERE, clue.side) ? INTENT_WHERE[clue.side] : INTENT_WHERE.centre;
    return where ? lines[h % lines.length].replace('{where}', where) : lines[h % lines.length].replace(/ ?\{where\}/, '');
  }
  /* ---------- end: intention clues ---------- */
  /* The planner's words (docs/AI.md 3.10; js/ai.js ANSWERS holds the numbers): one clause for each rule of yours the
   * horrors answer, said on the end card. Each key is a rule's mod in js/engine.js (test/tempers.test.js checks). */
  const ANSWER_LINES = {
    shellGame: 'They struck your revealed pieces before the Thimblerigger’s Cups could hide them, and trusted less what a fight taught.',
    counterintel: 'They struck your revealed pieces before the Informer’s Letters could hide them, and trusted less what a fight taught.',
    falseColors: 'They sent a cheap piece at a face from the start before an officer, for the Wreckers’ False Light.',
    masks: 'They sent a cheap piece at a face from the start before an officer, for your disguises.',
    lanternBack: 'They guarded their book closer against the Lantern’s free probes, and left no bait for it.',
    elasticDefense: 'They read less into still pieces, and struck at your book from further off, for the False-Bottomed Valise.',
    unreadable: 'They learned what they could by fighting, since your moves told them nothing.',
    conscription: 'They counted your 1s and 2s cheaper, for the Draft Wheel stands them up again.',
    overhaul: 'They counted your machines cheaper while Overhaul could rebuild one.',
    steel: 'They guarded their book closer while Steel was in hand.',
    shaft: 'They guarded their book more closely against The Shaft.',
  };
  /* The temperament as Fight rules says it: its name and clause (a mirror master names what it dreams). */
  function temperSay(t, mirror) {
    const T = TEMPERS[t];
    if (!T) return '';
    return mirror ? `${MIRROR.name}. ${MIRROR.say} ${T.name.toLowerCase()}. ${T.say}` : `${T.name}. ${T.say}`;
  }

  /* The Volume library (docs/AI.md 3.5; js/ai.js chooseHorrorSetup): each layout's weight on Floors I-VI, the chance its
   * traps stand beside the Volume (null: the layout always sets them there or never), the gates (minSkill, minFloor,
   * minTraps; wall: a wall master may draw it), its name and the end card's line. The weights are shared out among the
   * layouts a board and an army allow. Your own default lineup and Shuffle draw from the same library (Run.lockLineup). */
  const HORROR_LAYOUTS = {
    keep:   { name: 'Keep', w: [0.30, 0.27, 0.24, 0.21, 0.18, 0.15], trap: 0.35,
      line: 'Their book stood on the back row.' },
    corner: { name: 'Corner', w: [0.16, 0.16, 0.16, 0.16, 0.16, 0.16], trap: 0.45, wall: true,
      line: 'Their book stood in a back corner.' },
    lake:   { name: 'Lake shadow', w: [0.22, 0.22, 0.22, 0.22, 0.22, 0.22], trap: 0.45, wall: true,
      line: 'Their book stood in the front row, behind the water.' },
    open:   { name: 'Open guard', w: [0.10, 0.10, 0.10, 0.10, 0.10, 0.10], trap: null, minSkill: 1,
      line: 'Their book stood on the back row with no trap beside it; the traps guarded a decoy.' },
    twin:   { name: 'Twin nests', w: [0.15, 0.15, 0.15, 0.15, 0.15, 0.15], trap: null, minSkill: 1, minTraps: 2,
      line: 'Their traps made two nests; their book stood in one of them.' },
    buried: { name: 'Buried', w: [0.10, 0.10, 0.10, 0.10, 0.10, 0.10], trap: null, minSkill: 1, minFloor: 4, wall: true,
      line: 'Their book stood walled in by traps.' },
  };
  function aiSkillOf(act, kind, bonus) {
    const k = AI_FLOOR[Math.max(0, Math.min(AI_FLOOR.length - 1, (act || 1) - 1))] + (AI_KIND[kind] || 0) + (bonus || 0);
    return Math.max(0, Math.min(9, k));
  }
  /* The profile the AI plays (js/ai.js and js/search.js read only this object, never C): the row for the skill, an
   * elite a little sharper (temp less 0.05, and one more world at the least in its search). */
  function aiProfileOf(skill, kind) {
    const row = AI_SKILL[Math.max(0, Math.min(AI_SKILL.length - 1, skill | 0))];
    // An elite's search also keeps one more world at the least (docs/AI.md 2.2).
    const searchOf = S => (S ? Object.assign({}, S, kind === 'elite' ? { minWorlds: S.minWorlds + 1 } : {}) : null);
    return Object.assign({}, row, { skill: skill | 0, row: row.skill, kind: kind || 'fight', layers: row.layers.slice(),
      temp: Math.max(0.02, row.temp - (kind === 'elite' ? 0.05 : 0)), search: searchOf(row.search),
      combat: row.combat ? { layers: row.combat.layers.slice(), search: searchOf(row.combat.search) } : null });
  }
  /* Combat rules (docs/COMBAT.md): the rules every fight plays (js/combat.js). Their tips join RULE_TIPS, so the Tips
   * page explains them with the rest; How to play's Rules page explains the turn itself. */
  Object.assign(RULE_TIPS, {
    coord: 'Two actions a turn: each turn two different pieces act, in either order. One action is a maneuver, a move that does not attack; the other may be a move, an attack or an action (a prod, a survey and the like), by a piece that has not acted. End turn (F) gives up the second. Extra moves your relics and abilities give have no limit on your turn; the horrors’ turn holds four moves at most.',
    endTurn: 'End turn (F): end your turn after its first action.',
    exploit: 'Exploitation (The Press): once a turn, when a horror destroys a piece of yours that was already revealed, another horror may step one square without attacking. The horrors play it from Terror 1.',
    decline: 'Decline (Z): pass up an offered follow-up move.',
    probe: 'Probe (O): once a fight, free. A piece of yours beside a hidden horror learns whether that horror, if it moves at all, ranks above, level with or below it. A trap or a book answers as a mover in its place would, so a probe never tells them apart. The horrors learn the same of your piece. The Sounding Cane gives it to you; the horrors probe once a fight from Terror 3, They Remember.',
    support: 'Supported attack: when you attack a piece that already has another of your movers beside it, you fight one rank higher. Never against a trap or a book. A mover counts once both sides know it as one: revealed, or hidden and moved where your traps cannot walk.',
    swap: 'Tactical swap (C): two of your movers side by side trade squares, in plain view, as the turn\u2019s maneuver. The pair you swapped on your last turn cannot swap straight back.',
    forwardDeploy: 'Forward ranks: the horrors may set up to three movers in the first row past their own, never where your first move could reach them.',
    pressure: 'Pressure: rounds in which nothing falls, nothing is revealed and no ground is gained close in on both books: a warning after 4, then each side learns a group of four that holds the other\u2019s book after 6, a group of two after 9, and both books are revealed after 12. Each time a group is given, every disguise on both sides falls first.',
    manuscript: 'The Forbidden Manuscript: a battlefield condition. A marked square in the middle: the first piece to end a move on it reads it and is revealed, and another piece of its side gets a maneuver. Decline (Z) passes it up.',
    shelves: 'The Shifting Shelves: a battlefield condition. Two marked passages open and close every four rounds; they turn red the round before. A passage with a piece on it waits.',
  });
  // Exploitation the ability (js/expansions.js) is named, drawn and told as the rule it was.
  Object.assign(RULE_NAMES, { exploitation: 'Exploitation' });
  Object.assign(FIRED_KIND, { exploitation: 'other' });
  Object.assign(RULE_ICON, { exploitation: 'r_march' });
  FIRED.exploitation = (e, o) => (e.side === o ? 'Exploitation: another of your pieces gets a maneuver (Z declines).' : 'Exploitation: they press on, one square.');
  Object.assign(RULE_NAMES, { coord: 'Two actions a turn', endTurn: 'End turn', exploit: 'Exploitation', decline: 'Decline', probe: 'Probe',
    support: 'Supported attack', swap: 'Tactical swap', forwardDeploy: 'Forward ranks', pressure: 'Pressure', manuscript: 'The Forbidden Manuscript', shelves: 'The Shifting Shelves', intent: 'Horror intentions' });
  Object.assign(FIRED_KIND, { probe: 'fact', pressure: 'fact', manuscript: 'reveal', exploit: 'other', shelves: 'other', swap: 'other', endTurn: 'other', decline: 'other' });
  Object.assign(RULE_ICON, { coord: 'r_orders', endTurn: 'i_star', exploit: 'r_march', decline: 'i_star', probe: 'r_telescope', support: 'r_pincer',
    swap: 'r_shell', forwardDeploy: 'r_march', pressure: 'i_seen', manuscript: 'r_tome', shelves: 'r_kit', intent: 'i_eye' });
  (() => {
    const whose = (side, o) => (side === o ? 'your' : 'their');
    const CMP_WORD = { above: 'above', equal: 'level with', below: 'below' };
    Object.assign(FIRED, {
      // Said whether chosen (F) or forced (no piece could take the turn's other action): your own reads for both.
      endTurn: (e, o) => (e.side === o ? 'Your turn ends.' : 'They end the turn.'),
      decline: (e, o) => (e.side === o ? 'You pass up the follow-up.' : 'They pass up the follow-up.'),
      probe: (e, o) => {
        const w = CMP_WORD[e.data && e.data.answer];
        if (e.side !== o) return 'Probe: one of their pieces felt out one of yours; each learns how its rank compares.';
        return w ? `Probe: if the hidden horror moves at all, it ranks ${w} your piece.` : 'Probe: your piece feels out the hidden horror.';
      },
      swap: (e, o) => `Tactical swap: two of ${whose(e.side, o)} pieces trade squares.`,
      exploit: (e, o) => (e.side === o ? 'Exploitation: another piece gets a maneuver (Z declines).' : 'Exploitation: they press on, one square.'),
      manuscript: (e, o) => {
        const k = e.data && e.data.kind;
        if (k === 'manuscriptPlaced') return 'The Forbidden Manuscript lies in the middle: the first piece to stand on it reads it.';
        if (k === 'followUp') return e.side === o ? 'The Forbidden Manuscript: another of your pieces gets a maneuver (Z declines).' : 'The Forbidden Manuscript: another of their pieces gets a maneuver.';
        return `The Forbidden Manuscript: ${whose(e.side, o)} piece reads it and is revealed.`;
      },
      shelves: e => {
        const k = e.data && e.data.kind;
        if (k === 'shelvesPlaced') return 'The Shifting Shelves: two passages open and close every four rounds.';
        if (k === 'shelvesWarn') return 'The Shifting Shelves move next round.';
        return 'The Shifting Shelves move.';
      },
      pressure: e => {
        const st = e.data && e.data.stage;
        const faces = e.data && e.data.faces ? ' Every disguise falls.' : '';
        if (st === 1) return 'Pressure: four quiet rounds. Two more, and every disguise on both sides falls before each side learns a group that holds the other’s book.';
        if (st === 2) return 'Pressure: each side learns a group of four that holds the other’s book.' + faces;
        if (st === 3) return 'Pressure: the groups narrow to two.' + faces;
        if (st === 4) return 'Pressure: both books are revealed.';
        return 'Pressure.';
      },
    });
  })();

  /* Combat rules (the objectives, js/combat.js): an ordinary or elite fight may carry one, a second way to win. */
  Object.assign(RULE_TIPS, {
    breach: 'The Breach: an objective. A side wins when one of its pieces stands on the other side’s back row through that side’s whole turn: still there when its own turn comes back. Each arrival is said to both sides. A piece beaten there, or gone from the row, does not count.',
    // The Breaking (id 'rout'): never called a rout on the screen, which is the sanity owed after heavy losses (routLines).
    rout: 'The Breaking: an objective. An army whose movers fall to a third of those it set up (rounded down, at least 1) breaks, and the other side wins at once. Pieces waiting in a kennel count until they come out; a raised or returning piece counts again. Each side’s line is said at the start, and again when a side is one fall from it.',
  });
  Object.assign(RULE_NAMES, { breach: 'The Breach', rout: 'The Breaking' });
  Object.assign(FIRED_KIND, { breach: 'other', rout: 'other' });
  Object.assign(RULE_ICON, { breach: 'r_break', rout: 'r_army' });
  (() => {
    const other = side => (side === 'player' ? 'enemy' : 'player');
    Object.assign(FIRED, {
      breach: (e, o) => {
        const d = e.data || {}, mine = d.side === o;
        if (d.kind === 'breachLine') return 'The Breach: a piece that stands on the other side’s back row through a whole turn of theirs wins the fight.';
        if (d.kind === 'breachWin') return mine ? 'The Breach: your piece held their back row through their turn.' : 'The Breach: their piece held your back row through your turn.';
        return mine ? 'The Breach: your piece stands on their back row. If it still stands there when your turn comes back, you win.' : 'The Breach: one of theirs stands on your back row. Beat it this turn, or they win.';
      },
      rout: (e, o) => {
        const d = e.data || {}, t = d.t || {};
        if (d.kind === 'routLine') return `The Breaking: an army that falls to a third of its movers breaks. Yours breaks at ${t[o]} left, theirs at ${t[other(o)]}.`;
        if (d.kind === 'routNear') return d.side === o ? `The Breaking: one more fall and your army breaks (${d.n} movers left).` : `The Breaking: one more fall and their army breaks (${d.n} movers left).`;
        if (d.side === 'both') return 'The Breaking: both armies break at once.' + (d.winner === o ? ' Your stroke broke them: the fight is yours.' : d.winner === other(o) ? ' Their stroke broke them: the fight is theirs.' : '');
        return d.side === o ? 'The Breaking: your army breaks.' : 'The Breaking: their army breaks.';
      },
    });
  })();
  /* The accessions in the fight (js/accessions.js; docs/ACCESSIONS.md): names, icons, tips and what each says. */
  Object.assign(RULE_NAMES, {
    shelfMark: 'The Curator’s Shelf-Mark', watchLamp: 'The Watchman’s Lamp', restorersThread: 'The Restorer’s Thread', followersGlass: 'The Follower’s Glass',
    mothWick: 'The Moth-Mother’s Wick', soundingCane: 'The Sounding Cane', gallantryMedal: 'The Medal for Gallantry', reapersLedger: 'The Reaper’s Ledger',
    marshalBelow: 'The Marshal Below', parleyFlag: 'The Parley Flag', stackKey: 'The Stack Key', bookExchanges: 'The Book of Exchanges', mourningRing: 'The Mourning Ring',
    vigilsFrostGate: 'The Vigil’s Frost', climbersRopeWatch: 'The Climber’s Rope', spentDreamWatch: 'The Spent Dream',
    rentBook: 'The Lodger’s Rent-Book', rentBookEarned: 'The Lodger’s Rent-Book', bridle: 'The Mare’s Bridle', bridleEarned: 'The Mare’s Bridle',
    bridleGate: 'The Mare’s Bridle', needleGate: 'The Unpicker’s Needle', twiceTold: 'The Twice-Told Tale',
  });
  Object.assign(RULE_ICON, {
    shelfMark: 'r_curators_shelfmark', watchLamp: 'r_watchmans_lamp', restorersThread: 'r_restorers_thread', followersGlass: 'r_followers_glass',
    mothWick: 'r_mothmothers_wick', soundingCane: 'r_sounding_cane', gallantryMedal: 'r_gallantry_medal', reapersLedger: 'r_reapers_ledger',
    marshalBelow: 'i_pact_marshal', parleyFlag: 'r_parley_flag', stackKey: 'r_stack_key', bookExchanges: 'i_lore_exchanges', mourningRing: 'r_mourning_ring',
    vigilsFrostGate: 'i_rite_frost', climbersRopeWatch: 'i_rite_rope', spentDreamWatch: 'i_rite_dream',
    rentBook: 'r_lodgers_rentbook', rentBookEarned: 'r_lodgers_rentbook', bridle: 'r_mares_bridle', bridleEarned: 'r_mares_bridle',
    bridleGate: 'r_mares_bridle', needleGate: 'r_unpickers_needle', twiceTold: 'r_twice_told_tale',
  });
  Object.assign(RULE_TIPS, {
    shelfMark: RELICS.curators_shelfmark.text, watchLamp: RELICS.watchmans_lamp.text, restorersThread: RELICS.restorers_thread.text,
    followersGlass: RELICS.followers_glass.text, mothWick: RELICS.mothmothers_wick.text, soundingCane: RELICS.sounding_cane.text,
    gallantryMedal: RELICS.gallantry_medal.text, reapersLedger: RELICS.reapers_ledger.text, parleyFlag: RELICS.parley_flag.text,
    stackKey: RELICS.stack_key.text, mourningRing: RELICS.mourning_ring.text, marshalBelow: PACTS.marshalBelow.text, bookExchanges: LORE.bookExchanges.text,
    rentBook: RELICS.lodgers_rentbook.text, bridle: RELICS.mares_bridle.text, bridleGate: RELICS.mares_bridle.text, needleGate: RELICS.unpickers_needle.text,
    twiceTold: RELICS.twice_told_tale.text,
  });
  Object.assign(FIRED_KIND, {
    shelfMark: 'other', watchLamp: 'reveal', restorersThread: 'other', followersGlass: 'reveal', mothWick: 'reveal', soundingCane: 'other',
    gallantryMedal: 'other', reapersLedger: 'other', marshalBelow: 'other', parleyFlag: 'reveal', stackKey: 'other', bookExchanges: 'other', mourningRing: 'reveal',
     climbersRope: 'reveal', spentDream: 'other', vigilsFrost: 'other', headlessHost: 'other', thinnedVeil: 'other',
    rentBook: 'other', rentBookEarned: 'other', bridle: 'other', bridleEarned: 'other', bridleGate: 'reveal', needleGate: 'fact', twiceTold: 'other',
  });
  (() => {
    const CMP = { above: 'above', equal: 'level with', below: 'below' };
    const nm = (g, id) => { const p = g && id ? Engine.byId(g, id) : null; return p ? short(p.owner, p.type) : 'piece'; };
    const yours = (e, o) => (e.side === o ? 'your' : 'their');
    // A piece as the observer knows it: its rank when it is the observer's or shown, else only that it is hidden.
    const seen = (g, id, o) => { const p = g && id ? Engine.byId(g, id) : null; return !p ? 'piece' : p.owner === o || p.revealed ? short(p.owner, p.type) : 'hidden piece'; };
    Object.assign(FIRED, {
      shelfMark: (e, o) => e.side === o ? `The Curator’s Shelf-Mark: your ${e.data.n} unmoved hidden pieces trade places, and the horrors forget them.` : 'The Curator’s Shelf-Mark: their unmoved hidden pieces trade places.',
      watchLamp: (e, o) => `The Watchman’s Lamp: ${e.data.n === 1 ? 'one hidden piece' : countWord(e.data.n) + ' hidden pieces'} of ${e.side === o ? 'theirs' : 'yours'} revealed.`,
      restorersThread: (e, o, g) => `The Restorer’s Thread: ${yours(e, o)} ${nm(g, e.ids[0])} stands up again on the back row, hidden.`,
      followersGlass: (e, o, g) => `The Follower’s Glass: the ${nm(g, e.ids[0])} that moved last is revealed.`,
      mothWick: (e, o, g) => e.data.kind === 'candle'
        ? (e.ids.length ? `The Moth-Mother’s Wick: a candle burns where ${yours(e, o)} piece fell, and reveals ${e.ids.length === 1 ? 'the ' + nm(g, e.ids[0]) : countWord(e.ids.length) + ' pieces'} near it.` : `The Moth-Mother’s Wick: a candle burns where ${yours(e, o)} piece fell.`)
        : `The Moth-Mother’s Wick: the ${nm(g, e.ids[0])} comes into the candlelight, and is revealed.`,
      soundingCane: () => 'The Sounding Cane: you may Probe this fight.',
      gallantryMedal: (e, o, g) => e.side === o ? `The Medal for Gallantry: your ${nm(g, e.ids[0])} held, and keeps a maneuver.` : `The Medal for Gallantry: their ${nm(g, e.ids[0])} held.`,
      reapersLedger: (e, o) => e.side === o ? `The Reaper’s Ledger: ${countWord(e.data.n)} fell at a stroke. Another piece gets a tactical action.` : 'The Reaper’s Ledger: another of their pieces gets a tactical action.',
      marshalBelow: (e, o) => e.side === o ? 'The Marshal Below: your first kill. Another piece gets a tactical action.' : 'The Marshal Below: another of their pieces gets a tactical action.',
      parleyFlag: (e, o, g) => {
        const w = CMP[e.data && e.data.answer];
        if (e.side !== o) return `The Parley Flag: their ${nm(g, e.ids[0])} reveals itself to feel out one of yours.`;
        return w ? `The Parley Flag: your ${nm(g, e.ids[0])} is revealed; if the hidden horror moves at all, it ranks ${w} it.` : `The Parley Flag: your ${nm(g, e.ids[0])} is revealed.`;
      },
      stackKey: (e, o) => `The Stack Key: ${e.side === o ? 'you turn' : 'they turn'} the key, and the Shifting Shelves change.`,
      bookExchanges: (e, o, g) => `The Book of Exchanges: ${yours(e, o)} ${nm(g, e.ids[0])} is revealed, and keeps a Swap.`,
      mourningRing: (e, o, g) => `The Mourning Ring: grief reveals a hidden ${nm(g, e.ids[0])}.`,
      // Batch C (js/accessions.js).
      rentBook: (e, o, g) => e.side === o ? `The Lodger’s Rent-Book: you swap their ${seen(g, e.ids[0], o)} and ${seen(g, e.ids[1], o)}.` : `The Lodger’s Rent-Book: they swap your ${seen(g, e.ids[0], o)} and ${seen(g, e.ids[1], o)}.`,
      rentBookEarned: e => `The Lodger’s Rent-Book: ${e.data.n === 1 ? 'a swap' : e.data.n + ' swaps'} of their pieces kept.`,
      bridle: (e, o, g) => e.side === o ? `The Mare’s Bridle: their next move must be their ${seen(g, e.ids[0], o)}’s.` : `The Mare’s Bridle: your next move must be your ${seen(g, e.ids[0], o)}’s.`,
      bridleEarned: e => `The Mare’s Bridle: ${e.data.n === 1 ? 'a horror' : e.data.n + ' horrors'} to name kept.`,
      bridleGate: (e, o, g) => e.data && e.data.kind === 'lapse' ? `The bridle gives way: the named piece could not move, and is revealed. ${e.side === o ? 'Your' : 'Their'} turn is free of it.` : 'The Mare’s Bridle holds.',
      needleGate: (e, o) => e.data && e.data.kind === 'lapse' ? `The Unpicker’s Needle gives way: ${e.side === o ? 'none of yours' : 'none of theirs'} could attack.` : 'The Unpicker’s Needle holds.',
      twiceTold: () => 'The Twice-Told Tale: your signature may be used once more, for its sanity.',
    });
  })();
  /* A fight's end reason in words, for the reasons the objectives add (the end card): null for any other reason. */
  const END_REASONS = {
    breach: w => (w === 'player' ? 'One of your pieces held their back row through a whole turn of theirs.' : 'One of theirs held your back row through a whole turn of yours.'),
    rout: w => (w === 'player' ? 'Their army fell to a third of its movers, and broke.' : w === 'enemy' ? 'Your army fell to a third of its movers, and broke.' : 'Both armies broke at once.'),
    // The Headless Host (a rite; js/rites.js).
    headless: w => (w === 'player' ? 'Every horror of their highest rank fell, and the host lost its head.' : 'Every piece of your highest rank fell, and your army lost its head.'),
  };
  const endReason = (reason, winner) => (END_REASONS[reason] ? END_REASONS[reason](winner) : null);

  /* ---------- Combat rules: gratification (js/ui.js, "Gratification") ----------
   * The short words that show beside a square for a moment, and the end card's accolades: what happened in the fight
   * worth remembering, in words only (no rating, no advice, no reward). js/ui.js keeps the fight's record of what the
   * player saw and hands it here: rec = { won, master, objective ('breach' | 'rout' | null), flawless, rounds,
   * upsets: [{ mine, theirs }] (ranks as said: '2', 'trap'), best (the longest chain), first: { by: 'yours' | 'theirs',
   * round } }. At most four lines, the rarest first; none when there is nothing to say. */
  const GRAT_WORDS = {
    upset: 'Upset', firstBlood: 'First blood', supported: 'Supported', combo: n => `Combo ${n}`,
    heldLine: 'Held the line', theyBreak: 'They break', masterFelled: 'Master felled', flawless: 'Flawless',
  };
  function accoladeLines(rec) {
    if (!rec) return [];
    const out = [], rounds = rec.rounds > 0 ? ` in ${rec.rounds} round${rec.rounds === 1 ? '' : 's'}` : '';
    if (rec.won && rec.master) out.push(`Master felled${rounds}`);
    if (rec.won && rec.objective === 'breach') out.push(`Won by the Breach${rounds}`);
    if (rec.won && rec.objective === 'rout') out.push(`Won by the Breaking${rounds}`);
    if (rec.won && rec.flawless) out.push('Flawless: none of yours fell');
    const ups = rec.upsets || [];
    if (ups.length === 1) out.push(ups[0].mine === 'trap' ? `Your trap held their ${ups[0].theirs}` : `An upset: your ${ups[0].mine} over their ${ups[0].theirs}`);
    else if (ups.length > 1) out.push(`${ups.length} upsets won`);
    // The chain counts your actions in a turn (docs/ENGINE_REWORK.md section 6): a plain turn is 2, so 3 is the first worth a line.
    if (rec.best >= 3) out.push(`Longest chain: ${rec.best}`);
    if (rec.first && rec.first.by) out.push(`First blood: ${rec.first.by === 'yours' ? 'yours' : 'theirs'}${rec.first.round ? `, round ${rec.first.round}` : ''}`);
    return out.slice(0, 4);
  }

  /* The line the floor card and the Fight rules print: the say of the highest row reached, and a master's own. */
  function aiSay(skill, kind) {
    const say = AI_SKILL[Math.max(0, Math.min(AI_SKILL.length - 1, skill | 0))].say;
    return kind === 'boss' && (skill | 0) >= 2 ? say + ' ' + AI_MASTER_SAY : say;
  }
  /* The floor card's line (docs/AI.md 4): how its ordinary fights play, and that elites and the master play sharper. */
  function aiFloorSay(act) {
    return `How they play here. ${aiSay(aiSkillOf(act, 'fight'))} Elites play a step sharper, the master two steps.`;
  }

  /* ---------- The accessions register (docs/ACCESSIONS.md; docs/UNLOCKS_AUDIT.md 4) ----------
   * An accession is content sealed until its deed is done once, in any descent, won or lost (meta.accessions). Sealed,
   * it is in no pool, so a descent with nothing accessioned plays as it did; open, it is one more card that may be dealt,
   * held, stacked and doubled like any other. family: the table it is in; id: its record; deed: the words printed on
   * the sealed entry (a goal, never advice); done(d): whether a descent's deeds did it (d: Run.deedsOf, with the seals
   * of the meta). An expedition's own accession is dealt only in that expedition's descents (its record's `only`). */
  const at = (k, n = 1) => d => (d[k] || 0) >= n;
  const sealed = (id, t) => d => (d['seal:' + id] == null ? -1 : d['seal:' + id]) >= t;
  const ACCESSIONS = {
    // The masters' trophies: slay that master.
    curators_shelfmark: { family: 'relic', id: 'curators_shelfmark', deed: 'Slay the Curator.', done: at('slay:curator') },
    watchmans_lamp: { family: 'relic', id: 'watchmans_lamp', deed: 'Slay the Watchman.', done: at('slay:watchman') },
    restorers_thread: { family: 'relic', id: 'restorers_thread', deed: 'Slay the Restorer.', done: at('slay:restorer') },
    lodgers_rentbook: { family: 'relic', id: 'lodgers_rentbook', deed: 'Slay the Lodger.', done: at('slay:lodger') },
    vigilsFrost: { family: 'rite', id: 'vigilsFrost', deed: 'Slay the Vigil.', done: at('slay:vigil') },
    followers_glass: { family: 'relic', id: 'followers_glass', deed: 'Slay the Follower.', done: at('slay:follower') },
    mourning_ring: { family: 'relic', id: 'mourning_ring', deed: 'Slay the Mourner.', done: at('slay:mourner') },
    unpickers_needle: { family: 'relic', id: 'unpickers_needle', deed: 'Slay the Unpicker.', done: at('slay:unpicker') },
    climbersRope: { family: 'rite', id: 'climbersRope', deed: 'Slay the Climber.', done: at('slay:climber') },
    mothmothers_wick: { family: 'relic', id: 'mothmothers_wick', deed: 'Slay the Moth-Mother.', done: at('slay:mothmother') },
    spentDream: { family: 'rite', id: 'spentDream', deed: 'Slay the Sleeper.', done: at('slay:sleeper') },
    mares_bridle: { family: 'relic', id: 'mares_bridle', deed: 'Slay the Mare.', done: at('slay:mare') },
    // Ways to win.
    trespass_warrant: { family: 'relic', id: 'trespass_warrant', deed: 'Win a fight by the Breach.', done: at('winBy:breach') },
    broken_colours: { family: 'relic', id: 'broken_colours', deed: 'Win a fight by the Rout.', done: at('winBy:rout') },
    headlessHost: { family: 'rite', id: 'headlessHost', deed: 'Win a fight in which a 1 of yours struck down their 7.', done: at('oneStruckSeven') },
    // The battlefield conditions.
    stack_key: { family: 'relic', id: 'stack_key', deed: 'Win a fight in which the Shifting Shelves changed twice.', done: at('shelvesTwice') },
    copyists_gloves: { family: 'relic', id: 'copyists_gloves', deed: 'Read the Forbidden Manuscript in three fights of one descent.', done: at('manuscript', 3) },
    // Events and actions.
    sealed_muster_roll: { family: 'relic', id: 'sealed_muster_roll', deed: 'Win a fight with five of your pieces still unseen.', done: at('unseenFive') },
    twice_told_tale: { family: 'relic', id: 'twice_told_tale', deed: 'Slay a master in a fight in which you used your signature.', done: at('signatureMaster') },
    sounding_cane: { family: 'relic', id: 'sounding_cane', deed: 'Win a fight in which a horror you probed, took a Recon of, or revealed with the Spirit Trumpet then fell to you.', done: at('probedFell') },
    warded_tome: { family: 'relic', id: 'warded_tome', deed: 'Win a fight in which one of their 1s fell to a trap of yours.', done: at('trapTookOne') },
    // Feats, information and setup.
    gallantry_medal: { family: 'relic', id: 'gallantry_medal', deed: 'Make three Heroic Defences in one descent.', done: at('heroic', 3) },
    reapers_ledger: { family: 'relic', id: 'reapers_ledger', deed: 'Fell two horrors at a stroke.', done: at('stroke') },
    parley_flag: { family: 'relic', id: 'parley_flag', deed: 'Win a fight in which every piece you fielded was revealed.', done: at('allShown') },
    thinnedVeil: { family: 'rite', id: 'thinnedVeil', deed: 'Win a fight by the Breach within ten rounds.', done: at('breachTen') },
    // New flesh.
    takenMantle: { family: 'mutation', id: 'takenMantle', deed: 'Slay the Restorer.', done: at('slay:restorer') },
    mirroredFlesh: { family: 'mutation', id: 'mirroredFlesh', deed: 'Slay a master under the Looking-Glass or the Turning Glass.', done: at('masterGlass') },
    glassSkin: { family: 'mutation', id: 'glassSkin', deed: 'Win a fight under Family Likeness.', done: at('familyWin') },
    manyMouths: { family: 'mutation', id: 'manyMouths', deed: 'Fell two horrors at a stroke.', done: at('stroke') },
    // The descent.
    annotated_floorplan: { family: 'relic', id: 'annotated_floorplan', deed: 'Win four elite fights in one descent.', done: at('eliteWon', 4) },
    quartermasters_chit: { family: 'relic', id: 'quartermasters_chit', deed: 'Visit the Quartermaster in a descent.', done: at('quartermaster') },
    garrison_diary: { family: 'relic', id: 'garrison_diary', deed: 'Win an elite fight on four floors of one descent.', done: at('eliteFloors', 4) },
    bell_rope: { family: 'relic', id: 'bell_rope', deed: 'Reach Floor IV carrying three Haunts.', done: at('hauntsDeep') },
    gamblers_rosary: { family: 'relic', id: 'gamblers_rosary', deed: 'Make three ambushes in one fight.', done: at('ambushThree') },
    burial_club_card: { family: 'relic', id: 'burial_club_card', deed: 'Win a fight in which five of your pieces fell.', done: at('fiveFellWon') },
    // Sanity, pacts and lore.
    hearth_stone: { family: 'relic', id: 'hearth_stone', deed: 'Win a fight in which the house took 8 sanity or more.', done: at('houseEight') },
    plumb_line: { family: 'relic', id: 'plumb_line', deed: 'Begin ten fights of one descent Steady.', done: at('steadyStart', 10) },
    grammarWaking: { family: 'lore', id: 'grammarWaking', deed: 'Slay three masters in one descent after they woke.', done: at('wokeSlain', 3) },
    huntersCovenant: { family: 'pact', id: 'huntersCovenant', deed: 'Come back up at Terror 1 with any expedition.', done: sealed('any', 1) },
    nightSexton: { family: 'pact', id: 'nightSexton', deed: 'Rest at six rest sites in one descent.', done: at('rested', 6) },
    wanderersOath: { family: 'pact', id: 'wanderersOath', deed: 'Meet a rare room.', done: at('rareRoom') },
    bookExchanges: { family: 'lore', id: 'bookExchanges', deed: 'Win a fight in which you made three tactical swaps.', done: at('swapsThree') },
    marshalBelow: { family: 'pact', id: 'marshalBelow', deed: 'Win a fight in which you took three earned actions in one turn.', done: at('earnedTurn') },
    hand_of_glory: { family: 'relic', id: 'hand_of_glory', deed: 'Strike four bargains in one descent.', done: at('bargains', 4) },
  };
  // The expeditions' accessions (docs/ACCESSIONS.md 4): a variant at each one's Terror 3 seal, an event of its own at
  // its Terror 1 seal (the three that had none), and its badges in gilt with a page of its lore at its Terror 5 seal.
  const SEAL_PARTIES = ['grandarmy', 'dig', 'burglars', 'order', 'kennel', 'asylum', 'works', 'watch'];
  const PARTY_WORD = { grandarmy: 'the Grand Army', dig: 'the Dig', burglars: 'the Burglars', order: 'the Order', kennel: 'the Kennel', asylum: 'the Asylum', works: 'the Works', watch: 'the Watch' };
  for (const id of SEAL_PARTIES) {
    ACCESSIONS['variant:' + id] = { family: 'variant', id, party: id, deed: `Come back up at Terror 3 with ${PARTY_WORD[id]}.`, done: sealed(id, 3) };
    ACCESSIONS['gilt:' + id] = { family: 'badge', id, party: id, deed: `Come back up at Terror 5 with ${PARTY_WORD[id]}.`, done: sealed(id, 5) };
  }
  for (const [id, ev] of [['grandarmy', 'regimentalReunion'], ['burglars', 'lockedCase'], ['works', 'seizedBoiler']])
    ACCESSIONS['event:' + ev] = { family: 'event', id: ev, party: id, deed: `Come back up at Terror 1 with ${PARTY_WORD[id]}.`, done: sealed(id, 1) };
  /* The skins (docs/SKINS.md; js/skins.js paints them): an expedition's figures, or the horrors', in another matter.
   * Each is an accession of its own, sealed until its deed; worn by choice (the wheel's Skin, the horrors' in Settings),
   * it changes how the pieces look and nothing else. party: whose figures it paints ('horrors': theirs). An
   * expedition's deed is done with that expedition (d['party:<id>'], Run.metaAfterEnd); the horrors' over every descent. */
  const SKINS = {
    bronze: { short: 'Bronze', name: 'The Bronze Memorial', party: 'grandarmy', text: 'The regiment as the town cast it for the square outside the Post: bronze, green in the folds, bright where the mourners touch it.', deed: 'With the Grand Army, one piece destroys 12 horrors in one descent.', done: d => at('killsOne', 12)(d) },
    ghost: { short: 'Ghost', name: 'The Ghost Regiment', party: 'grandarmy', text: 'The muster that went down and did not come up, still answering the roll: pale blue, thin as breath, never quite still.', deed: 'With the Grand Army, slay a master in a fight in which five of yours fell.', done: at('fiveFellMaster') },
    terracotta: { short: 'Terracotta', name: 'The Terracotta Host', party: 'dig', text: 'The Society’s finest find: an army of fired clay, every face different, a little of the old paint still in the cracks.', deed: 'With the Dig, dig out 10 finds in one descent.', done: at('dug', 10) },
    amber: { short: 'Amber', name: 'Sealed in Amber', party: 'dig', text: 'Each of them kept whole in a drop of amber, as the best specimens are, a light travelling over the glaze.', deed: 'With the Dig, slay a master without one of yours falling.', done: at('cleanMaster') },
    shadow: { short: 'Shadow', name: 'The Shadow Play', party: 'burglars', text: 'Cut-paper silhouettes on a lamplit wall, only a rim of gold to show where one ends. Nobody saw a thing.', deed: 'With the Burglars, slay a master with five of yours never seen.', done: at('unseenMaster') },
    engraving: { short: 'Engraving', name: 'The Engraver’s Plate', party: 'burglars', text: 'The crew as the plate for a banknote: green ink, cut line by line, good enough to spend.', deed: 'With the Burglars, hold 500 silver at once.', done: at('silverHeld', 500) },
    drowned: { short: 'Drowned', name: 'The Drowned', party: 'order', text: 'The faithful as the tide gave them back: sea-green, barnacled, the water still running off them.', deed: 'With the Order, raise 10 of the fallen in one descent.', done: at('raised', 10) },
    glass: { short: 'Glass', name: 'The Chapel Window', party: 'order', text: 'The Order in the east window of the drowned chapel: jewel glass in lead, lit from behind by something that is not the sun.', deed: 'With the Order, read 12 rites in one descent.', done: at('ritesRead', 12) },
    plague: { short: 'Plague', name: 'The Plague Year', party: 'kennel', text: 'The Kennel in the year the rats won: sallow, swollen, and never without its flies.', deed: 'With the Kennel, own 30 pieces at once.', done: at('armyMax', 30) },
    stuffed: { short: 'Taxidermy', name: 'The Taxidermist’s Case', party: 'kennel', text: 'Every dog and catcher stuffed and mounted for the Society’s hall, sewn up the middle with pale thread.', deed: 'With the Kennel, destroy 40 horrors in one descent.', done: at('killsDescent', 40) },
    inkblot: { short: 'Inkblot', name: 'The Inkblot Test', party: 'asylum', text: 'Dr. Fenwick’s cards: each of them folded in black ink, and a different fold each time you look. What do you see?', deed: 'With the Asylum, slay a master while Shaken.', done: at('shakenMaster') },
    porcelain: { short: 'Porcelain', name: 'The Porcelain Ward', party: 'asylum', text: 'The ward as the Asylum’s doll-maker glazed them: white and delft blue, cracked straight across.', deed: 'With the Asylum, admit four horrors to your army in one descent.', done: at('admitted', 4) },
    blueprint: { short: 'Blueprint', name: 'The Blueprint', party: 'works', text: 'The Works as the Machinist drew it before a rivet was cast: white line on blue, ruled and right.', deed: 'With the Works, earn 30 parts in one descent.', done: at('partsEarned', 30) },
    molten: { short: 'Pour', name: 'The Pour', party: 'works', text: 'Straight from the foundry: a black crust over metal still bright in every seam, breathing sparks.', deed: 'With the Works, fit a Walking Engine.', done: at('walkingEngine') },
    gaslight: { short: 'Gaslight', name: 'Gaslight', party: 'watch', text: 'The night patrol under the one lamp on the corner: lit from the left, the rest of them lost in the dark.', deed: 'With the Watch, let your traps destroy 5 horrors in one fight you win.', done: at('trapKills', 5) },
    silver: { short: 'Silver print', name: 'The Silver Print', party: 'watch', text: 'The Watch’s photograph from the station wall: grey, grained, scratched, flickering like a film.', deed: 'With the Watch, hold 12 salvage at once.', done: at('salvageHeld', 12) },
    pale: { short: 'Pale', name: 'The Pale Congregation', party: 'horrors', text: 'Every horror as it was laid out in the crypt: bone and ash, all of them alike.', deed: 'Slay all twelve masters, over any number of descents.', done: d => (d.mastersEver || 0) >= Object.keys(BOSSES).length },
    ink: { short: 'Ink', name: 'The Ink Below', party: 'horrors', text: 'What is under the Vault, written out: living ink with a red sheen, dripping where it stands.', deed: 'Come back up 25 times.', done: at('winsEver', 25) },
  };
  for (const [id, K] of Object.entries(SKINS)) {
    K.id = id;
    const done = K.done, party = K.party;
    ACCESSIONS['skin:' + id] = { family: 'skin', id, party: party === 'horrors' ? undefined : party, deed: K.deed, done: party === 'horrors' ? done : d => !!d['party:' + party] && done(d) };
  }
  for (const [k, A] of Object.entries(ACCESSIONS)) A.key = k;
  // The record an accession seals ({} where it is no record of a table: a badge).
  function accessionRecord(A) {
    if (!A) return null;
    if (A.family === 'relic') return RELICS[A.id] || null;
    if (A.family === 'rite') return RITES[A.id] || null;
    if (A.family === 'mutation') return MUTATIONS[A.id] || null;
    if (A.family === 'pact') return PACTS[A.id] || null;
    if (A.family === 'lore') return LORE[A.id] || null;
    if (A.family === 'event') return EVENTS.find(e => e.id === A.id) || null;
    if (A.family === 'variant') return (STARTS[A.id] && STARTS[A.id].variant) || null;
    // the gilt badges come with a page of the expedition's own lore
    if (A.family === 'badge') return LORE[GILT_LORE[A.id]] || null;
    if (A.family === 'skin') return SKINS[A.id] || null;
    return null;
  }
  const accessionName = A => { const r = accessionRecord(A); if (A.family === 'badge') { const w = PARTY_WORD[A.id].replace(/^the /, 'The '); return `${w}${/s$/.test(w) ? '’' : '’s'} gilt badges`; } return r ? (r.name || r.title || A.id) : A.id; };
  // Each record names its accession (rec.unlock), read by the draws (Run.unlockOpen).
  for (const A of Object.values(ACCESSIONS)) { const r = accessionRecord(A); if (r && !r.unlock) r.unlock = A.key; }
  /* Which accessions a descent's deeds open: d, the deeds (run.deeds and the seals); open, those already open. */
  const accessionsDone = (d, open) => Object.values(ACCESSIONS).filter(A => !(open && open[A.key]) && A.done(d || {})).map(A => A.key);

  return {
    ACCESSIONS, accessionRecord, accessionName, accessionsDone, SKINS, SEAL_PARTIES, PARTY_WORD, VARIANTS, startOf, GILT_LORE,
    applyRevisions, NAMES, MARKS, setParty, partyOf, name, short, plural, label, rules, rulesLine, unitKeywords, unitLore, quirkTone, keywordTone, glossaryEntries, BLURBS, unitName, QUIRKS, WATCH_TRAPS, watchTrap, SPECIALISTS, TIDE_MARKS, tideMarksFor, abilityRuns, EARNABLE, earnableFor, RELICS, TACTICS, TACTIC_RARITIES, TACTIC_ODDS, TACTIC_PRICE, RETIRED_RELICS, EVOLUTIONS, ACTION_WEIGHT, relicEffects,
    relicCounts, relicCount, relicMult, effCount, abilityMult, stackMax, STACK_FADE, GLASS, PRESS, MUSEUM, LAST_PAGE, MULTIPLIERS, BOTTLE_RISE,
    WAKE_BURST, wakeWhen, wakeHow, wakeCounter, wakeLines, wakeOf, twistSentence,
    ADMIT, ADMIT_ABILITY, TRANSFER, EVENSONG, IMMERSE, LORE, BARGAINS, PACTS, PACT_WHEN, DIG_FIND, READING, READING_ROOMS, changedPrice, WITNESS_PAGE, RITES, RITE_FORMS, RITE_FORM_NAMES, RITE_FORM_PRICE, riteOffered, MUTATION, MUTATIONS, mutationFits, CHANGED, SANITY, INN, innPrice, tollOf, routLines, routOf, steelCost, steelSpentText, LANTERN_SANITY, DREAD, revealCost, CAP, TRAP_STRENGTH, STRENGTH_RARE, DEPTH_S, DISMISS_SILVER, EMPTY_S, SCALE_S, OVER_S, SILVER, UNIT_PRICE, PROMOTE, PROMOTE_PRICE, CALLINGS, RETRAIN, TAKE_SILVER, TEACH_TIERS, TEACH_PRICE, DRILL_WEIGHTS, DRILL_FIELDED, RELIC_ODDS, ECONOMY_ODDS, ECONOMY, MASTER_LEGENDARY, RARITIES, REWARD_SOURCES, PITY_RARE, LEGEND_PITY_FLOOR, LEGEND_TAKEN, AFFINITY, TRADER_RARE, PROVISIONS, PROVISION_SHELF, NERVE, relicLinks, ACTS, FLOOR_RULES, twistRules, bossDoctrine, doctrineLines, doctrineTypes, ENCOUNTERS, ELITES, BOSSES, BOSS_BY_ACT, BOSS_POOL, DEPTHS, SANITY_REBALANCE, applySanity, listenerCharge, routedBy,
    enemyArmy, swellArmy, STARTS, RECRUIT_WEIGHTS, RECRUIT_ROOMS, EVENTS, TIER_NAME, FIRED, RULE_NAMES, firedText,
    ORDEALS, ORDEAL_GROUPS, ORDEAL_EXCLUDE, ORDEAL_TERRORS, turnedWords, ordealLine, ordealState, ordealLines, bossText, GIVE_WAY, rankWords,
    TERRORS, TERROR, TERROR_RESERVES, HELD_LEVERS, FLOOR_ROWS,
    AI_SKILL, AI_FLOOR, AI_KIND, AI_QUICK, AI_MASTER_SAY, HORROR_LAYOUTS, aiSkillOf, aiProfileOf, aiSay, aiFloorSay,
    TEMPERS, TEMPER_MEMO, TEMPER_MIRROR, MIRROR, TEMPER_PHASE, ANSWER_LINES, temperSay,
    INTENT_CLUES, INTENT_WHERE, clueLine,   // Combat rules: intention clues
    GRAT_WORDS, accoladeLines,   // Combat rules: gratification
    orderReport, firedKind, RULE_ICON, ruleIcon, modSource, clashBy, RULE_TIPS, factLine, zoneLine, factBadge, ruledLine, relicKind, rulesInForce, lineBody, tradeReport, TRADE_HINT, END_REASONS, endReason,
  };
});
