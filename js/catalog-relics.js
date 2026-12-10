/* None of Us May Wake: the revised relic catalog (docs/RELIC_CATALOG.md), built in batches.
 *
 * Every relic here has a flag of its own in the group 'catalog', a base rule on in every descent (js/grants.js
 * standardFlags). A relic is dealt only while its flag is on (js/run.js relicOpen) and plays only while its flag is on
 * (js/content.js relicEffects reads the run's flags), so a descent under the classic rules (flags 'classic', for a test
 * that compares) never meets one and plays as before.
 *
 * The rules read the clash record (Engine.explain's clash: the ranks the two fought at after every growth, and what
 * decided it), passed with attackResolved as ctx.clash and kept nowhere else: no view or save holds it. A payout is an
 * entry's data.silver or data.sanity, which the run pays (js/run.js act) and rewrites to what was paid. A soldier's
 * development is counted after the fight (js/run.js catalogAfterFight) from what a rule wrote in the fight's memo. */
(function (root, factory) {
  const install = factory();
  if (typeof module === 'object' && module.exports) module.exports = install;
  else install(root.FD.Engine);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  return function install(Engine) {
    if (Engine.CATALOG_RELICS) return Engine;
    const { INFO, defineRule, defineFlag, defineGrant, copies } = Engine;

    /* ---------- The flags ----------
     * One a relic: its id is the relic's rule (and mod) id, its record names the relic. */
    const CATALOG_RELICS = {};
    function catalog(id, relic, name, text, batch) {
      defineFlag(id, { group: 'catalog', name, relic, batch, text });
      CATALOG_RELICS[relic] = id;
    }
    /* The revised reward economy (the catalog's section 8, docs/REWARD_ECONOMY.md): the descent's relic screens, read by
     * js/run.js (relicDraw, economySpoils, relicOffers, openEvent). Its group is its own: 'group:catalog' leaves it off,
     * 'all' and Settings' "New relics and the revised rewards" switch it on. */
    defineFlag('rewardEconomy', { group: 'reward', name: 'The revised reward economy',
      text: 'An ordinary victory develops the army and deals no relic card. An elite’s victory adds a choice of three relics after its reward, and a master’s a choice of three by its own odds. The trader is the Antiquary, with five relics on its shelf (six from Floor IV). From Floor II an unknown encounter sometimes leaves a choice of two relics. No floor deals a rarity its odds hold at nothing: no rare on Floor I, no legendary before Floor III.' });
    // Batch A: ties and precise defeats.
    catalog('twinGraves', 'twin_graves', 'Twin Graves', 'A tie in which your piece and a horror both fall pays 6 silver.', 'A');
    catalog('stalemateBell', 'stalemate_bell', 'The Town Common Bell', 'Once a round, a fight at equal ranks restores 2 sanity.', 'A');
    catalog('martyrsFinger', 'martyrs_finger', 'The Martyr’s Finger', 'A horror that beats your piece by exactly two ranks fights two ranks lower for the rest of the fight.', 'A');
    catalog('greatLeveller', 'great_leveller', 'The Wrenhaven Spirit Level', 'Ranks exactly two apart tie.', 'A');
    // Batch B: the army and its development.
    catalog('cartographersEye', 'cartographers_eye', 'The Cartographer’s Eye', 'Two hidden horror movers are revealed as each fight starts.', 'B');
    catalog('beggarsCrown', 'beggars_crown', 'The Almshouse Crown', 'The first rank 1 you recruit on each floor learns one more ability.', 'B');
    catalog('forgottenRegiment', 'forgotten_regiment', 'The Drummer Boys’ Sticks', 'Each rank 1 you field restores 2 sanity as the fight starts, at most 6.', 'B');
    catalog('borrowedUniform', 'borrowed_uniform', 'The Borrowed Uniform', 'The first of yours to rise again in a fight fights two ranks higher in its next clash.', 'B');
    catalog('cowardsMedal', 'cowards_medal', 'The Coward’s Medal', 'Drawing back from losing attacks in three fights teaches an ability.', 'B');
    catalog('childrensCrusade', 'childrens_crusade', 'The Orphanage Banner', 'A rank 1 that wins by its rank learns an ability when the fight is won.', 'B');
    catalog('oldCollar', 'old_collar', 'The Old Collar', 'A Kennel dog of rank 1 or 2 standing at the end of three won fights learns an ability.', 'B');
    catalog('gospelOfRebirth', 'gospel_of_rebirth', 'The Tide-Line Gospel', 'Each rise again adds a rank for the rest of the fight, up to three.', 'B');
    // Batch C: traps and wire.
    catalog('travellingSnare', 'travelling_snare', 'Travelling Snare', 'A trap that destroys a horror and stands may step once more (where traps walk, keeps a maneuver).', 'C');
    catalog('spoolBlackWire', 'spool_black_wire', 'Spool of Black Wire', 'The Watch’s wire may be drawn twice more in each fight.', 'C');
    catalog('watchmansReel', 'watchmans_reel', 'The Watchman’s Reel', 'Every second move of your traps lets the wire be drawn once more, up to twice.', 'C');
    defineGrant('travellingSnare', { type: 'step', origin: 'tactic', what: 'the walking trap that destroyed a horror', banked: true });
    // Batch D: identification and what it pays.
    catalog('davidsStone', 'davids_stone', 'The Slinger’s Pebble', 'The first of yours beaten by three ranks or more in each fight reveals two hidden horrors near it.', 'D');
    catalog('pavlovsBell', 'pavlovs_bell', 'The Miskatonic Handbell', 'Each trap’s first kill reveals the nearest hidden horror mover, the first two in each fight.', 'D');
    catalog('allSeeingCoin', 'all_seeing_coin', 'The Eye-Struck Penny', 'Every third horror identified pays 6 silver, at most 18 a fight.', 'D');
    catalog('notesDissection', 'notes_dissection', 'The Dissection Notebook', 'Each horror you destroy restores 1 sanity, and each you identify 1 more.', 'D');
    catalog('priceOfKnowledge', 'price_of_knowledge', 'The Overdue Notice', 'Each horror identified pays 5 silver and costs 1 sanity more.', 'D');
    catalog('theWitness', 'the_witness', 'The Unsigned Statement', 'A piece whose attack reveals a hidden horror fights two ranks higher against it for the rest of the fight.', 'D');
    catalog('emptyCatalogue', 'empty_catalogue', 'The Blank Accession Book', 'Each horror identified fights one rank lower for the rest of the fight.', 'D');
    catalog('bookReadsBack', 'book_reads_back', 'The Self-Annotating Octavo', 'The first three of yours the horrors identify in each fight each reveal a hidden horror mover.', 'D');
    catalog('omniscientEye', 'omniscient_eye', 'The Many-Pupilled Glass Eye', 'Pay 10 sanity to reveal every hidden horror mover.', 'D');
    catalog('forbiddenIndex', 'forbidden_index', 'The Library’s Shelf-List', 'Three horror movers are revealed before you arrange; the horrors see three of your movers.', 'D');
    catalog('forgottenFace', 'forgotten_face', 'The Painted-Over Portrait', 'One of your revealed pieces may be hidden again in each fight, and the horrors forget what they knew of it.', 'D');
    catalog('anatomistsLens', 'anatomists_lens', 'The Anatomist’s Lens', 'A piece that destroys a horror it knew in three fights learns an ability.', 'D');

    // Batch E: rank.
    catalog('lastRecruit', 'last_recruit', 'The Boy’s Enlistment Card', 'A reserve called up after a loss fights two ranks higher in its first attack.', 'E');
    catalog('abandonedFace', 'abandoned_face', 'The Papier-Mache Mask', 'A piece whose disguise comes off fights two ranks higher in its next attack.', 'E');
    catalog('invertedCrown', 'inverted_crown', 'The Mummer’s Crown', 'Your 1s, 2s and 3s fight two ranks higher; your 5s, 6s and 7s two ranks lower.', 'E');
    catalog('pendulum', 'pendulum', 'The Stairwell Pendulum', 'Your attacks swing: two ranks higher on one turn, one rank lower on the next.', 'E');
    catalog('brokenHierarchy', 'broken_hierarchy', 'The Redrawn Order of Battle', 'A piece fights one rank higher for each lower-ranked piece of yours beside it, at most two.', 'E');
    catalog('emptyBarracks', 'empty_barracks', 'The Dormitory Key', 'For every two places you leave empty as a fight starts, your pieces fight one rank higher, at most three.', 'E');
    catalog('blindGeneral', 'blind_general', 'The General’s Dark Spectacles', 'Your attacks on horrors you have not identified fight two ranks higher.', 'E');
    catalog('glassCoffin', 'glass_coffin', 'The Glass Coffin', 'Your pieces start revealed, and fight one rank higher while revealed.', 'E');
    catalog('bloodiedCrown', 'bloodied_crown', 'The Spiked Iron Crown', 'Your pieces fight two ranks higher; each of yours that falls costs 2 sanity more.', 'E');
    catalog('crownOfDelirium', 'crown_of_delirium', 'The Asylum Circlet', 'Your pieces fight one rank higher for every fifth of your sanity that is gone.', 'E');
    catalog('lastManStanding', 'last_man_standing', 'The Scratched Photograph', 'Each piece of yours that falls makes the rest fight one rank higher for the rest of the fight.', 'E');
    catalog('secondLaw', 'second_law', 'The Underlined Primer', 'Your pieces win at equal ranks, but a win by rank over a lower horror destroys both.', 'E');
    catalog('falseKing', 'false_king', 'The Paste Crown', 'Crown a rank 1 as you arrange: it starts revealed, and fights as a 7.', 'E');
    catalog('pactOfEquals', 'pact_of_equals', 'The Foolscap Pact', 'The first of yours that would fall in a tie in each fight stands, and the horror alone falls.', 'E');
    catalog('lastAmongMen', 'last_among_men', 'The Private’s Pay Book', 'The first rank 1 of yours that would fall in a clash in each fight stands instead.', 'E');
    catalog('immortalCoward', 'immortal_coward', 'The Deserter’s Discharge Paper', 'Each piece draws back from its first losing attack in each fight; each draw-back makes it fight one rank lower.', 'E');
    catalog('orderOfNoRetreat', 'order_of_no_retreat', 'The Nailed General Order', 'Nothing of yours draws back. A horror that beats your attack fights lower by your piece’s rank.', 'E');
    catalog('coloursOldRegiment', 'colours_old_regiment', 'Colours of the Old Regiment', 'Pieces beside a veteran fight one rank higher.', 'E');
    catalog('ratKingsCrown', 'rat_kings_crown', 'The Rat King’s Crown', 'A dog fights one rank higher for each other dog in its pile.', 'E');

    // Batch F: actions (kept in the bank and drawn with J, or armed at once; js/revisions.js drawBanked).
    catalog('thirteenthHour', 'thirteenth_hour', 'The Thirteen-Hour Watch', 'The first draw-back of yours in each fight keeps a look for that piece until your next turn ends.', 'F');
    catalog('emptySheath', 'empty_sheath', 'The Empty Sheath', 'The first horror you knew and destroy in each fight keeps a look for the piece that destroyed it.', 'F');
    catalog('poachersGlove', 'poachers_glove', 'The Poacher’s Glove', 'Choose a trap as you arrange: it may step twice more in each fight.', 'F');
    catalog('deadMansWire', 'dead_mans_wire', 'Dead Man’s Wire', 'The first of yours to fall beside a trap in each fight gives that trap two more steps.', 'F');
    catalog('unbrokenLine', 'unbroken_line', 'Unbroken Line', 'The first draw-back by Steel in each fight keeps a maneuver for a piece beside it.', 'F');
    catalog('nestingInstinct', 'nesting_instinct', 'The Kennel’s Nesting Box', 'A dog that comes out from under a fallen dog keeps a tactical action.', 'F');
    catalog('falseRetreat', 'false_retreat', 'The Flat-Noted Bugle', 'A piece that draws back fights two ranks higher in its next attack; the first in each fight keeps a tactical action too.', 'F');
    catalog('locksmithsHand', 'locksmiths_hand', 'Clockwork', 'Each step of a trap of yours on your turn gives a piece a tactical action.', 'F');
    catalog('commonMan', 'common_man', 'The Common Man', 'Each rank 1 you field keeps a maneuver for itself.', 'F');
    catalog('blackCommunion', 'black_communion', 'The Black Glass Chalice', 'Each rite you read in a fight keeps a maneuver or a Recon for one of your mutated pieces.', 'F');
    catalog('gnawedWhistle', 'gnawed_whistle', 'The Gnawed Whistle', 'A dog that destroys a horror lets another dog near the kill keep a maneuver.', 'F');
    catalog('funeralProcession', 'funeral_procession', 'The Mourning Band', 'When one of yours falls, a piece beside it keeps a maneuver.', 'F');
    catalog('otherVoice', 'other_voice', 'The Night-Ward Speaking Tube', 'Once in each fight, pay 6 sanity: a piece gets a tactical action.', 'F');
    catalog('generalsLastOrder', 'generals_last_order', 'Last Order', 'When your highest-ranked piece falls, every other piece keeps a maneuver and fights two ranks higher in its next attack.', 'F');
    catalog('surveyorsCompass', 'surveyors_compass', 'Surveyor’s Compass', 'A piece coming out of a tunnel or a burrow for the first time in each fight keeps a tactical action.', 'F');
    catalog('livingPerimeter', 'living_perimeter', 'Live Wire', 'A horror the wire destroys gives each trap holding that stretch a kept maneuver.', 'F');
    catalog('movingFortress', 'moving_fortress', 'Moving Fortress', 'When a piece of yours steps, a trap beside where it stood keeps a maneuver.', 'F');
    catalog('greatLocomotive', 'great_locomotive', 'The Locomotive Builder’s Plate', 'The train’s lead engine may take three steam from the engines behind it for another tactical action.', 'F');

    // Batch G: what a fight leaves the army (the run's: js/run.js catalogDevelop, gainMutation, madmansTestament).
    catalog('namelessDead', 'nameless_dead', 'The Mass Grave Register', 'The first piece of yours down as a won fight ends, each floor, leaves one of its abilities as a free lesson.', 'G');
    catalog('lastTestament', 'last_testament', 'The Will on the Casualty List', 'Win a fight in which two of your pieces fell, and a standing piece learns an ability.', 'G');
    catalog('inheritanceTax', 'inheritance_tax', 'The Probate Stamps', 'Win, and your first piece down pays 3 silver a rank and 2 an ability, at most 24.', 'G');
    catalog('crackedMirror', 'cracked_mirror', 'The Cracked Mirror', 'Win under half your sanity, and a standing piece may take a mutation, once a floor.', 'G');
    catalog('madmansTestament', 'madmans_testament', 'The Three-Hand Confession', 'The first time sanity falls under three quarters, a half and a quarter, a piece learns an ability.', 'G');
    catalog('unfinishedPrayer', 'unfinished_prayer', 'The Unfinished Breviary', 'The first mutation you take each floor keeps one more reading of a rite.', 'G');
    catalog('unfinishedDuel', 'unfinished_duel', 'The Duelling Pistol Case', 'Win a fight with two ties or more, and a piece that tied learns two abilities.', 'G');
    catalog('humbleStandard', 'humble_standard', 'The Flour-Sack Flag', 'Win with no piece fielded above rank 3 for a free lesson.', 'G');
    catalog('lastCommunion', 'last_communion', 'The Silver Pyx', 'Win with one mover left standing, and it learns two abilities.', 'G');
    catalog('ledgerDeparted', 'ledger_departed', 'The Sexton’s Burial Book', 'Every five of your pieces that fall over the descent add a relic reward.', 'G');
    catalog('wellOfMadness', 'well_of_madness', 'The Hathorne Hill Well', 'Sanity comes back at half; every 10 you spend offers a mutation.', 'G');
    catalog('shatteredSelf', 'shattered_self', 'The Spliced Portrait', 'Each mutation a piece takes teaches it an ability.', 'G');
    catalog('feastOfVictory', 'feast_of_victory', 'The Victory Banquet Menu', 'Every win teaches a standing piece an ability; rest sites restore no sanity.', 'G');
    catalog('blackTestament', 'black_testament', 'The Oilcloth Will', 'The first piece down as a won fight ends, each floor, passes its abilities to the pieces standing.', 'G');
    catalog('philosophersError', 'philosophers_error', 'The Cracked Alembic', 'Each rare relic taken brings a common relic with it.', 'G');
    catalog('unfinishedPortrait', 'unfinished_portrait', 'The Sitter’s Sketch', 'Pass a recruitment, and a piece may learn an ability an offered piece holds.', 'G');
    catalog('bookOfNames', 'book_of_names', 'The Twice-Written Muster Book', 'Each recruit may inherit an ability a piece of yours holds.', 'G');
    catalog('schoolUnpromoted', 'school_unpromoted', 'The Schoolroom Slate', 'A promotion a card offers may be taken as two abilities instead.', 'G');
    catalog('unwrittenCommission', 'unwritten_commission', 'The Blank Commission', 'Recruits of rank 3 or higher join a rank lower with a rare ability.', 'G');
    catalog('obsessiveCollector', 'obsessive_collector', 'The Beetle Drawer', 'A relic reward may be taken as another copy of a relic held.', 'G');
    catalog('brokenPress', 'broken_press', 'The Broken Press', 'Each relic taken that you already hold teaches a piece an ability.', 'G');
    catalog('relicEater', 'relic_eater', 'The Tooth-Lidded Box', 'At a rest site, a relic eaten teaches a piece three abilities.', 'G');
    catalog('devilsCommission', 'devils_commission', 'The Recruiting Sergeant’s Handbill', 'One more recruitment after every win; every recruit costs 3 sanity.', 'G');
    catalog('monstrousPatron', 'monstrous_patron', 'The Patron’s Engraved Card', 'One more rare relic card a reward from Floor III; each rare taken costs 3 of your most sanity.', 'G');
    catalog('kingsRansom', 'kings_ransom', 'The Paper-Crowned Strongbox', '300 silver now; won fights pay no silver of their own.', 'G');
    catalog('unholyTreasury', 'unholy_treasury', 'The Treasurer’s Scales', 'Pay the trader in sanity, 1 for every 5 silver.', 'G');
    catalog('unfinishedMachine', 'unfinished_machine', 'The Half-Drawn Mechanism', 'Every third different relic taken copies a relic you hold.', 'G');
    catalog('museumOneObject', 'museum_one_object', 'The Museum’s Bell Jar', 'Every three copies of a relic count as four.', 'G');
    catalog('lastPage', 'last_page', 'The Regimental History’s Last Page', 'Every other relic counts twice; no piece joins you again.', 'G');
    // Batch H: the expedition's charges, temporary abilities, the closed door and the silence.
    catalog('bloodTithe', 'blood_tithe', 'The Garrison Collection Plate', 'Every third of yours to fall in a fight gives back a spent use of an expedition action.', 'H');
    catalog('lanternInquiry', 'lantern_inquiry', 'The Coroner’s Lantern', 'The first rank 7 horror you identify in each fight gives back a spent use of an expedition action.', 'H');
    catalog('gibberingIdol', 'gibbering_idol', 'The Gibbering Idol', 'The first rite read in each fight under a quarter of your sanity is paid back.', 'H');
    catalog('forbiddenMuster', 'forbidden_muster', 'The Two Extra Mess Tins', 'Field two more pieces; each past your usual line costs 4 sanity as the fight starts.', 'H');
    catalog('assemblyMisfits', 'assembly_misfits', 'The Misfits’ Tintype', 'If no two movers you field share a rank, each takes one more ability for the fight.', 'H');
    catalog('parliamentFools', 'parliament_fools', 'The Speaker’s Gavel', 'For every three rank 1 and 2 movers you field, they take a common ability you choose, for the fight.', 'H');
    catalog('doorThatCloses', 'door_closes', 'The Barracks Door', 'Every mover you field takes one more ability for the fight; no reserve or reinforcement enters.', 'H');
    catalog('contractOfSilence', 'contract_silence', 'The Inkless Contract', 'The horrors learn nothing from your movement, and you take no look.', 'H');
    // Batch H2: the fallen that rise, the reserve given up, the copy, the champion and the relic in the flesh.
    catalog('emptyUniform', 'empty_uniform', 'The Empty Uniform', 'The first piece of yours to fall in each fight comes back on your back row, revealed.', 'H2');
    catalog('cursedExchange', 'cursed_exchange', 'The Pawnbroker’s Ticket', 'Give up a reserve piece of equal or higher rank for good to raise a fallen piece, once in each fight.', 'H2');
    catalog('laughingSaint', 'laughing_saint', 'The Laughing Saint', 'Once in the descent, a loss that would take your last sanity takes the piece you offered instead, and gives 5.', 'H2');
    catalog('mirrorBattalion', 'mirror_battalion', 'The Officers’ Pier Glass', 'Choose a piece as you arrange: a copy of it joins the fight.', 'H2');
    catalog('companyOfOne', 'company_of_one', 'The Struck-Through Roll', 'Choose a champion as you arrange: it holds an ability from every mover left in reserve, for the fight.', 'H2');
    catalog('twoDeaths', 'two_deaths', 'The Twice-Signed Certificate', 'Each piece of yours comes back after its first death in each fight, where there is room.', 'H2');
    catalog('reliquaryFlesh', 'reliquary_flesh', 'The Reliquary of Flesh', 'Lay a rank relic on one piece as you arrange: twice as strong for it, nothing for the rest.', 'H2');
    // Batch I1: the faction relics of the Grand Army (its veterans) and the Kennel (its pack).
    catalog('colonelsEpaulettes', 'colonels_epaulettes', 'The Colonel’s Epaulettes', 'A veteran’s abilities come two kills earlier: the 3rd, 13th and 23rd.', 'I1');
    catalog('brokenStandard', 'broken_standard', 'The Broken Colour-Staff', 'The first veteran down as a won fight ends, each floor, leaves two of its abilities to pieces that fought, as you choose.', 'I1');
    catalog('colonelsWill', 'colonels_will', 'The Colonel’s Will', 'Each ability a veteran learns by its kills is learned by another piece too.', 'I1');
    catalog('breedingCage', 'breeding_cage', 'The Breeding Cage', 'The third dog of yours to fall in a fight brings a Terrier onto your rows for the fight.', 'I1');
    catalog('endlessLitter', 'endless_litter', 'The Whelping Basket', 'Win with three dogs standing, and a Terrier joins the pack.', 'I1');
    catalog('alphasDeath', 'alphas_death', 'The Alpha’s Studded Collar', 'The first time each floor your highest dog is down as a won fight ends, each dog standing learns one of its abilities.', 'I1');
    // Batch I2: the faction relics of the Dig (its finds, its digging and its burrows).
    catalog('surveyorsJournal', 'surveyors_journal', 'The Surveyor’s Journal', 'Each buried find you uncover restores 3 sanity.', 'I2');
    catalog('buriedHoard', 'buried_hoard', 'The Bricked-Up Tin Trunk', 'The first three squares you dig out in each fight pay 8 silver each.', 'I2');
    catalog('endlessPick', 'endless_pick', 'The Navvy’s Pick', 'Every second square you dig out gives back a use of Pick and shovel.', 'I2');
    catalog('movingEarth', 'moving_earth', 'The Pencilled Plan', 'The first two squares you dig out in each fight each let you move a shelf elsewhere, for nothing.', 'I2');
    catalog('libraryBeneath', 'library_beneath', 'The Undercroft Catalogue', 'A second burrow of two more mouths, apart from the first.', 'I2');
    catalog('archaeologistsFolly', 'archaeologists_folly', 'The Archaeologist’s Monograph', 'Twice the buried finds in each fight; each find you keep costs 3 sanity.', 'I2');
    // Batch I4: the faction relics of the Order of the Quiet Tide (its sacrifices, floods and risings).
    catalog('saltAltar', 'salt_altar', 'The Salt-Stained Altar', 'The first piece you give up in each fight halves the next rite you read.', 'I4');
    catalog('blackEstuary', 'black_estuary', 'The Inked Tide Chart', 'The first horror drowned in your flood in each fight gives back a use of Raise.', 'I4');
    catalog('drownedRosary', 'drowned_rosary', 'The Drowned Rosary', 'Every second rising of a piece of yours gives back a use of Raise.', 'I4');
    catalog('gospelReturned', 'gospel_returned', 'The Seawater Gospel', 'A piece rising for the first time in a fight takes a mutation; win a clash and stand, and it keeps it.', 'I4');
    catalog('fleshOfMany', 'flesh_of_many', 'The Many-Named Anatomy Chart', 'The one the Hymn sings away takes the other’s abilities too, for the fight.', 'I4');
    catalog('drownedKingdom', 'drowned_kingdom', 'The Breakwater Crown', 'Each horror drowned in your flood floods the empty squares beside it.', 'I4');
    // Batch I3: the faction relics of the Burglars' crew.
    catalog('bostonCallingCard', 'boston_calling_card', 'The Boston Calling Card', 'The first backstab or attack in a disguise that wins in each fight gives back a disguise to put on in the fight.', 'I3');
    catalog('crookedPurse', 'crooked_purse', 'The Crooked Purse', 'Each horror destroyed by one you bribed gives back half the bribe.', 'I3');
    catalog('crookedContract', 'crooked_contract', 'The Two-Handed Bill of Sale', 'A relic bought takes a quarter off the next recruit; a recruit bought, off the next relic.', 'I3');
    catalog('blackAuction', 'black_auction', 'The Unpriced Auction Catalogue', 'A relic sold to the fence offers a relic one rarity lower, never to be sold.', 'I3');
    catalog('stolenInheritance', 'stolen_inheritance', 'The Stolen Signet', 'The first time in each fight your striking 1 destroys a revealed horror, it learns one of that horror’s abilities.', 'I3');
    catalog('priceOfLoyalty', 'price_of_loyalty', 'The Turncoats’ Ledger', 'A horror you bribed that stands as a fight is won may join you for good, for silver.', 'I3');
    // Batch I5: the Alienist's Asylum (party asylum).
    catalog('unfinishedCasebook', 'unfinished_casebook', 'The Unfinished Casebook', 'The first horror you restrain in each fight reveals the two hidden horrors that move nearest it.', 'I5');
    catalog('admissionLedger', 'admission_ledger', 'The Admission Ledger', 'A horror admitted for good gives back the sanity it cost, and 2 more.', 'I5');
    catalog('leatherRestraints', 'leather_restraints', 'The Leather Restraints', 'One more Restraint in each fight.', 'I5');
    catalog('lucidInterval', 'lucid_interval', 'The Day-Room Clock', 'Under half your sanity, one more Seize in each fight.', 'I5');
    catalog('doctorsThesis', 'doctors_thesis', 'The Doctor’s Thesis', 'Every two horrors you identify take 2 sanity off your next Seize, Committal or Night Nurse’s Report.', 'I5');
    catalog('reversalDiagnosis', 'reversal_diagnosis', 'The Clawed Case File', 'A former horror of yours restores 3 sanity at its first kill in each fight, and learns at every third kill.', 'I5');
    catalog('collectiveDelusion', 'collective_delusion', 'The Night Nurse’s Report', 'Under half your sanity, the first time in each fight, pay 6 sanity to restrain every revealed horror with two of your pieces beside it.', 'I5');
    // The evolutions, part E1: branches of the Mercy Ledger, the Gamekeeper’s Tripwire, the Draft Wheel and the Engineer's Kit, offered only as a
    // master's evolution card while the base is held (js/run.js evolutionCard, Content.EVOLUTIONS).
    catalog('bookOfPardons', 'book_of_pardons', 'The Book of Pardons', 'Each piece’s first draw-back in a fight restores a sanity; two fights of them teach it an ability.', 'E1');
    catalog('bookOfCowards', 'book_of_cowards', 'The Book of Cowards', 'Each piece’s first draw-back in a fight makes it fight two ranks higher for the rest of the fight.', 'E1');
    catalog('listeningWire', 'listening_wire', 'The Listening Wire', 'A trap that destroys its attacker reveals the two hidden horrors nearest.', 'E1');
    catalog('wiremansPurse', 'wiremans_purse', 'The Wireman’s Purse', 'A trap that destroys its attacker pays 8 silver.', 'E1');
    catalog('peoplesMuster', 'peoples_muster', 'The Spare Slips', 'Each conscript stands up with the next lowest of your fallen 1s and 2s.', 'E1');
    catalog('chosenMuster', 'chosen_muster', 'The Picked Slips', 'Each conscript stands up with one more ability for the fight and a kept maneuver.', 'E1');
    catalog('wanderingBastion', 'wandering_bastion', 'The Engineer’s Wheeled Gabion', 'The Engineer’s Kit has as many uses again, free, that leave the turn’s move.', 'E1');
    catalog('ironBastion', 'iron_bastion', 'The Engineer’s Iron Mantlet', 'A piece attacked beside a barricade your Kit raised fights two ranks higher.', 'E1');
    // Batch I6: the faction relics of the Machinist's Works (its gears, its restorations and its steam).
    catalog('interchangeableGear', 'interchangeable_gear', 'The Interchangeable Gear', 'A fitting bought at the Workshop makes the next one there cost half its parts.', 'I6');
    catalog('salvagersPatent', 'salvagers_patent', 'The Salvager’s Patent', 'A machine the Overhaul restores starts with a steam; its first kill in a fight gives two parts.', 'I6');
    catalog('couplingPin', 'coupling_pin', 'The Coupling Pin', 'When the train’s lead engine wins an attack, each engine behind it takes a steam.', 'I6');
    catalog('factoryBelow', 'factory_below', 'The Foundry Plan', 'After a won fight, build a machine from one of three patterns, for parts.', 'I6');
    catalog('patentImmortality', 'patent_immortality', 'The Patent Drawing of a Man', 'A machine the Overhaul restores takes a fitting it lacks, for the fight.', 'I6');
    catalog('perpetualEngine', 'perpetual_engine', 'The Model Engine Under Glass', 'An engine that wins an attack spends one steam, not all of it.', 'I6');
    // The evolutions, part E2: branches of the Funeral Bell, the Broken Spring (the Works'), the Duelist's Purse and Twin
    // Graves, offered as part E1's are.
    catalog('tollReturning', 'toll_of_returning', 'The Bell Tower’s Fee Box', 'The first paid raising in each fight costs half.', 'E2');
    catalog('marchOfDead', 'march_of_dead', 'The Funeral Bell’s Rope', 'A returning piece gives every piece beside it a kept maneuver and a rank for its next attack.', 'E2');
    catalog('dividedCurrent', 'divided_current', 'The Spring-Loaded Valve', 'Each steam the Broken Spring passes sends one more to an engine within its reach.', 'E2');
    catalog('centralFurnace', 'central_furnace', 'The Spring-Latched Firebox', 'The steam engines near your chosen furnace build past full goes into it.', 'E2');
    catalog('gildedDuel', 'gilded_duel', 'Crane’s Gold-Stitched Purse', 'The Duelist’s Purse pays its bounty twice.', 'E2');
    catalog('mastersDuel', 'masters_duel', 'Crane’s Blank Coin', 'A piece’s every third victory over a higher rank, the Purse paying, teaches it an ability.', 'E2');
    catalog('silentGraves', 'silent_graves', 'The Bench by Twin Graves', 'A tie in which your piece and a horror both fall restores 4 sanity.', 'E2');
    catalog('openGraves', 'open_graves', 'The Spade at Twin Graves', 'The first piece of yours to fall in such a tie in each fight comes back.', 'E2');
    // Batch I7: the faction relics of the Wrenhaven Watch (its traps, its wire and its salvage).
    catalog('invisibleLabyrinth', 'invisible_labyrinth', 'The Watch-House Map', 'Two more traps in each fight, set beside a piece without a move, a salvage each.', 'I7');
    catalog('salvagersHook', 'salvagers_hook', 'The Salvager’s Hook', 'Every second horror your traps or wire destroy puts a salvage in the bag at once.', 'I7');
    catalog('watchNeverEnds', 'watch_never_ends', 'The Watch-House Roster', 'When a trap holding the wire or a segment falls, the other draws that stretch to the nearest trap it can reach.', 'I7');
    catalog('guillotine', 'wrenhaven_guillotine', 'The Wrenhaven Guillotine', 'The first time in each fight, a stretch of the wire sweeps a square aside and cuts down the horrors it crossed.', 'I7');
    catalog('bellWithoutEnd', 'bell_without_end', 'The Fever Ward Bell', 'A trap that destroys a horror sets a Bell Snare near it, for the fight.', 'I7');
    defineGrant('thirteenthHour', { type: 'recon', origin: 'relic', what: 'the piece that drew back', banked: true });
    defineGrant('emptySheath', { type: 'recon', origin: 'relic', what: 'the piece that destroyed a horror it knew', banked: true });
    defineGrant('unbrokenLine', { type: 'step', origin: 'tactic', what: 'a piece beside the one Steel drew back', banked: true });
    defineGrant('nestingInstinct', { type: 'strike', origin: 'relic', what: 'the dog that came out of the pile', banked: true });
    defineGrant('falseRetreat', { type: 'strike', origin: 'relic', what: 'the piece that drew back', banked: true });
    defineGrant('locksmithsHand', { type: 'act', origin: 'tactic', what: 'any piece, after a trap stepped' });
    defineGrant('commonMan', { type: 'step', origin: 'tactic', what: 'each rank 1 fielded', banked: true });
    defineGrant('blackCommunion', { type: 'step', origin: 'relic', what: 'a mutated piece, after a rite', banked: true });
    defineGrant('gnawedWhistle', { type: 'step', origin: 'relic', what: 'a dog near the kill', banked: true });
    defineGrant('funeralProcession', { type: 'step', origin: 'relic', what: 'a piece beside the fallen', banked: true });
    defineGrant('otherVoice', { type: 'act', origin: 'relic', what: 'any piece' });
    defineGrant('generalsLastOrder', { type: 'step', origin: 'tactic', what: 'every other piece', banked: true });
    defineGrant('surveyorsCompass', { type: 'act', origin: 'relic', what: 'the piece that came out of a tunnel or burrow', banked: true });
    defineGrant('livingPerimeter', { type: 'step', origin: 'tactic', what: 'each trap holding the wire', banked: true });
    defineGrant('movingFortress', { type: 'step', origin: 'tactic', what: 'a trap beside where the piece stood', banked: true });
    defineGrant('greatLocomotive', { type: 'act', origin: 'relic', what: 'the lead engine' });
    defineGrant('poachersGlove', { type: 'step', origin: 'relic', what: 'the chosen trap, where traps walk freely', banked: true });
    defineGrant('deadMansWire', { type: 'step', origin: 'relic', what: 'the trap, where traps walk freely', banked: true });
    defineGrant('chosenMuster', { type: 'step', origin: 'relic', what: 'the piece the Draft Wheel stood up', banked: true });

    /* ---------- The clash, from one side ----------
     * A clash your soldier fought with a horror, attacking or attacked: { me, foe, attacking, kind, mine, theirs (the
     * ranks each fought at), res (the result the ranks gave: a draw-back reads the fight it drew back from), lost, won }.
     * Null for any other clash (two of yours, a trap, the Volume, a clash with no record). */
    function clashOf(ctx, side) {
      const a = ctx.attacker, d = ctx.defender, k = ctx.clash;
      if (!a || !d || !k) return null;
      const attacking = a.owner === side;
      const me = attacking ? a : d, foe = attacking ? d : a;
      if (me.owner !== side || foe.owner === side || !INFO[me.type] || !INFO[me.type].mover) return null;
      const res = ctx.result === 'withdrew' ? ctx.would : ctx.result;
      if (!res || res === 'held') return null;
      const mine = attacking ? k.ra : k.rd, theirs = attacking ? k.rd : k.ra;
      const lost = attacking ? res === 'defender' : res === 'attacker';
      const won = attacking ? res === 'attacker' : res === 'defender';
      return { me, foe, attacking, kind: k.kind, mine, theirs, res, lost, won };
    }
    // An ordinary defeat by exactly n ranks: the ranks decided it (no strike, trap, revenge, Ironclad or tie claim).
    const lostBy = (c, n) => !!c && c.kind === 'rank' && c.lost && c.theirs - c.mine === n;
    const memoOf = (s, side) => (s.memo && s.memo[side]) || {};
    const n = (s, side, id) => copies(s.mods && s.mods[side], id);
    // The two actions (js/grants.js twoActions; the owner, 9 Dec 2026): a relic that gives an action is never once a turn
    // or once a round. Where its copies counted its turns, each copy gives one more each time it fires (perRound).
    const two = (s, side) => !!(Engine.twoActionsOn && Engine.twoActionsOn(s, side));
    const capped = (s, side, used, k) => !two(s, side) && used >= k;

    /* ---------- Batch A ---------- */
    defineRule({
      id: 'twinGraves', seen: 'owner',
      on: { attackResolved(s, ctx, side) {
        const c = clashOf(ctx, side);
        if (!c || ctx.result !== 'both' || (c.kind !== 'tie' && c.kind !== 'levelled')) return;
        return { ids: [c.me.id], data: { silver: 6 * n(s, side, 'twinGraves') } };
      } },
    });
    defineRule({
      id: 'stalemateBell', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || (c.kind !== 'tie' && c.kind !== 'tieWon' && c.kind !== 'levelled')) return;
        // Once a round: the round is the game's turnCount (it turns over after the horrors move).
        if (memoOf(s, side).stalemateBell === s.turnCount) return;
        fx.memo(side, 'stalemateBell', s.turnCount);
        return { ids: [c.me.id], data: { sanity: 2 * n(s, side, 'stalemateBell') } };
      } },
    });
    defineRule({
      id: 'narrowDefeat', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!lostBy(c, 1)) return;
        const used = memoOf(s, side).narrowDefeat || 0;
        if (used >= 2 * n(s, side, 'narrowDefeat')) return;
        fx.memo(side, 'narrowDefeat', used + 1);
        return { ids: [c.me.id], data: { silver: 6 } };
      } },
    });
    defineRule({
      id: 'martyrsFinger', seen: 'all', mark: { key: 'finger', when: 'any' },
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!lostBy(c, 2) || !c.foe.alive) return;
        // Each horror once a copy: the count follows the horror's piece (memo, public: the horror's rank is lowered in
        // the open, as its mark is).
        const marked = memoOf(s, side).martyrsFinger || {}, times = marked[c.foe.id] || 0;
        if (times >= n(s, side, 'martyrsFinger')) return;
        fx.memo(side, 'martyrsFinger', Object.assign({}, marked, { [c.foe.id]: times + 1 }));
        fx.combatMark(c.foe.id, { finger: ((c.foe.combatMark && c.foe.combatMark.finger) || 0) - 2 });
        return { ids: [c.foe.id], data: { lower: 2 } };
      } },
    });
    // The Wrenhaven Spirit Level: a stage of decide, after the plain comparison and every growth, before the strikes, Ironclad,
    // the tie claims and the revenges. Two movers whose ranks differ by exactly two (two or three with two copies, and
    // so on) tie; a strike that has already won is left alone.
    defineRule({
      id: 'greatLeveller', seen: 'all',
      combat: { stage: 'level', apply(r, att, def, o, k) {
        if (k.strike || r === 'both' || !INFO[att].mover || !INFO[def].mover) return r;
        // A revenge is left to the revenges (a martyr, a Grudge, a Hollow on the losing side): both fall by it as before.
        const lostType = r === 'attacker' ? def : att, lostN = (r === 'attacker' ? o.defN : o.attN) || {};
        const lostQ = (r === 'attacker' ? o.defQuirks : o.attQuirks) || [];
        if (INFO[lostType].martyr || lostN.grudge || lostN.hollow || lostQ.indexOf('grudge') >= 0 || lostQ.indexOf('hollow') >= 0) return r;
        const c = Math.max(copies(o.attMods, 'greatLeveller'), copies(o.defMods, 'greatLeveller'));
        const diff = Math.abs(k.ra - k.rd);
        return diff >= 2 && diff <= 1 + c ? 'both' : r;
      } },
    });

    /* ---------- Batch B ---------- */
    defineRule({
      id: 'cartographersEye', seen: 'all',
      on: { fightStart(s, ctx, side, fx) {
        // Three a copy (the relic audit, docs/RELIC_AUDIT.md).
        const want = 3 * n(s, side, 'cartographersEye');
        const going = fx.pending();
        const pool = s.pieces.filter(p => p.owner !== side && p.alive && !p.revealed && INFO[p.type] && INFO[p.type].mover && going.indexOf(p.id) < 0);
        const ids = [];
        while (ids.length < want && pool.length) {
          const p = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(p.id, 'rule')) ids.push(p.id);
        }
        if (ids.length) return { ids, data: { n: ids.length } };
      } },
    });
    defineRule({
      id: 'borrowedUniform', seen: 'owner', mark: { key: 'uniform', when: 'any' },
      // The first `copies` of yours to rise again in a fight: two ranks higher in the next clash (the growth reads the
      // mark; the clash spends it).
      rises(s, p) {
        if (!INFO[p.type] || !INFO[p.type].mover) return;
        const m = s.memo[p.owner] || (s.memo[p.owner] = {});
        if ((m.borrowedUniform || 0) >= n(s, p.owner, 'borrowedUniform')) return;
        m.borrowedUniform = (m.borrowedUniform || 0) + 1;
        p.combatMark = Object.assign({}, p.combatMark, { uniform: 2 });
      },
      on: { attackResolved(s, ctx, side, fx) {
        for (const p of [ctx.attacker, ctx.defender]) if (p && p.owner === side && p.combatMark && p.combatMark.uniform) fx.combatMark(p.id, { uniform: 0 });
      } },
    });
    defineRule({
      id: 'gospelOfRebirth', seen: 'owner', mark: { key: 'rebirth', when: 'any' },
      rises(s, p) {
        if (!INFO[p.type] || !INFO[p.type].mover) return;
        const most = 3 * n(s, p.owner, 'gospelOfRebirth');
        const was = (p.combatMark && p.combatMark.rebirth) || 0;
        if (was < most) p.combatMark = Object.assign({}, p.combatMark, { rebirth: was + 1 });
      },
    });
    // The Orphanage Banner and the Coward's Medal write what a soldier did in the fight (memo, by piece); the run
    // teaches the ability after the fight (js/run.js catalogAfterFight).
    defineRule({
      id: 'childrensCrusade', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || !c.won || INFO[c.me.type].rank !== 1 || (c.kind !== 'rank' && c.kind !== 'tieWon')) return;
        const was = memoOf(s, side).childrensCrusade || {};
        if (was[c.me.id]) return;
        fx.memo(side, 'childrensCrusade', Object.assign({}, was, { [c.me.id]: 1 }));
        return { ids: [c.me.id], data: { kind: 'won' } };
      } },
    });
    defineRule({
      id: 'cowardsMedal', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'withdrew' || !INFO[p.type].mover) return;
        const was = memoOf(s, side).cowardsMedal || {};
        if (was[p.id]) return;
        fx.memo(side, 'cowardsMedal', Object.assign({}, was, { [p.id]: 1 }));
        return { ids: [p.id], data: { kind: 'withdrew' } };
      } },
    });

    /* ---------- Batch C ---------- */
    defineRule({
      id: 'travellingSnare', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const t = ctx.defender, a = ctx.attacker;
        if (!t || t.owner !== side || t.type !== 'mine' || ctx.result !== 'defender' || !a || a.owner === side) return;
        const k = n(s, side, 'travellingSnare');
        if (!Engine.trapsWalk(s.mods[side])) {
          fx.count(t.id, 'moveOnce', k);
          return { ids: [t.id], data: { kind: 'step', n: k } };
        }
        // A trap that walks freely keeps a free step instead, once a round.
        if (!two(s, side) && memoOf(s, side).travellingSnare === s.turnCount) return;
        fx.memo(side, 'travellingSnare', s.turnCount);
        const bank = ((s.memo[side] && s.memo[side].bank) || []).concat([Object.assign({ src: 'travellingSnare', type: 'step', by: t.id, free: true }, k > 1 ? { n: k } : {})]);
        fx.memo(side, 'bank', bank);
        return { ids: [t.id], data: { kind: 'kept', n: k } };
      } },
    });
    defineRule({
      id: 'watchmansReel', seen: 'owner',
      on: { moved(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || p.type !== 'mine' || ctx.side !== side || !s.mods[side].layLine) return;
        const was = memoOf(s, side).watchmansReel || { moves: 0, earned: 0 };
        const moves = was.moves + 1, gain = moves % 2 === 0 && was.earned < 2 * n(s, side, 'watchmansReel') ? 1 : 0;
        fx.memo(side, 'watchmansReel', { moves, earned: was.earned + gain });
        if (gain) return { ids: [p.id], data: { kind: 'redraw' } };
      } },
    });
    // Draw the Wire's redraws (js/expansions.js wireRedraws): two a Spool, and what the Reel earned.
    Engine.wireExtra = (v, side) => {
      const m = v.mods && v.mods[side];
      if (!m) return 0;
      const reel = (v.memo && v.memo[side] && v.memo[side].watchmansReel) || null;
      return 2 * copies(m, 'spoolBlackWire') + (m.watchmansReel && reel ? reel.earned || 0 : 0);
    };

    /* ---------- Batch D: identification ----------
     * Identified (the catalog's terms): a horror physically shown by a fight, a rule or an act (never one known as the
     * fight began, seen 'start'), or one its side's pencil facts have narrowed to a single kind (Cross-Reference’s
     * test). A rule that pays for identifications keeps the pieces it has counted in its own memo (by id), so a horror
     * hidden again and shown again, or seen and then deduced, is counted once a fight. */
    const { TYPES, opponent, byId } = Engine;
    function identified(s, side, q) {
      if (q.revealed) return q.seen !== 'start';
      const out = (s.facts && s.facts[side] && s.facts[side][q.id]) || [];
      if (!out.length) return false;
      let left = 0;
      for (const t of TYPES) if (out.indexOf(t) < 0 && ++left > 1) return false;
      return left === 1;
    }
    Engine.catalogIdentified = identified;
    const isMover = q => !!(q && INFO[q.type] && INFO[q.type].mover);
    // The other side's movers this side has identified and the rule's memo has not counted: [ids], in board order.
    function freshIds(s, side, key) {
      const was = (memoOf(s, side)[key] && memoOf(s, side)[key].ids) || [];
      return s.pieces.filter(q => q.owner !== side && isMover(q) && was.indexOf(q.id) < 0 && identified(s, side, q)).map(q => q.id);
    }
    // When identifications are read: after every move (either side's), after every action, and as each turn ends.
    const IDENT_EVENTS = ['afterMove', 'acted', 'turnEnd'];
    const onIdent = fn => IDENT_EVENTS.reduce((o, e) => Object.assign(o, { [e]: (s, ctx, side, fx) => s.phase === 'battle' ? fn(s, side, fx) : undefined }), {});
    // A count of identifications, paid on every third (the Eye-Struck Penny, the Dissection Notebook).
    function everyThird(s, side, fx, key, pay) {
      const fresh = freshIds(s, side, key);
      if (!fresh.length) return;
      const old = memoOf(s, side)[key] || { ids: [], paid: 0 };
      const ids = old.ids.concat(fresh), thirds = Math.floor(ids.length / 3) - Math.floor(old.ids.length / 3);
      const out = thirds ? pay(thirds, old.paid || 0) : null;
      fx.memo(side, key, { ids, paid: (old.paid || 0) + ((out && out.amount) || 0) });
      return out && out.entry;
    }
    // The hidden horror movers nearest a square (the Volume and traps never: they are no movers), nearest first, ties by
    // the rules' own dice.
    function nearestHidden(s, side, at, n, fx, skip) {
      const pool = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q) && (!skip || skip.indexOf(q.id) < 0))
        .map(q => ({ q, d: Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]), t: fx.rand() }))
        .sort((a, b) => a.d - b.d || a.t - b.t);
      const ids = [];
      for (const { q } of pool) { if (ids.length >= n) break; if (fx.reveal(q.id, 'rule')) ids.push(q.id); }
      return ids;
    }

    defineRule({
      id: 'ordersNeverDelivered', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'withdrew' || !ctx.defWasRevealed) return;
        const used = memoOf(s, side).ordersNeverDelivered || 0;
        if (used >= 2 * n(s, side, 'ordersNeverDelivered')) return;
        fx.memo(side, 'ordersNeverDelivered', used + 1);
        return { ids: [p.id], data: { silver: 6 } };
      } },
    });
    defineRule({
      id: 'davidsStone', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || c.kind !== 'rank' || !c.lost || c.theirs - c.mine < 3 || memoOf(s, side).davidsStone) return;
        fx.memo(side, 'davidsStone', 1);
        const at = c.attacking ? [c.foe.r, c.foe.c] : [c.me.r, c.me.c];
        const ids = nearestHidden(s, side, at, 2 * n(s, side, 'davidsStone'), fx, fx.pending());
        return { ids: [c.me.id].concat(ids), data: { n: ids.length } };
      } },
    });
    defineRule({
      id: 'pavlovsBell', seen: 'all',
      on: { attackResolved(s, ctx, side, fx) {
        const t = ctx.defender, a = ctx.attacker;
        if (!t || t.owner !== side || t.type !== 'mine' || ctx.result !== 'defender' || !a || a.owner === side) return;
        const was = memoOf(s, side).pavlovsBell || { traps: [], n: 0 };
        if (was.traps.indexOf(t.id) >= 0 || was.n >= 2 * n(s, side, 'pavlovsBell')) return;
        const ids = nearestHidden(s, side, [t.r, t.c], 1, fx, fx.pending());
        fx.memo(side, 'pavlovsBell', { traps: was.traps.concat([t.id]), n: was.n + (ids.length ? 1 : 0) });
        if (ids.length) return { ids: [t.id].concat(ids), data: { n: 1 } };
      } },
    });
    defineRule({
      id: 'allSeeingCoin', seen: 'owner',
      on: onIdent((s, side, fx) => everyThird(s, side, fx, 'allSeeingCoin', (thirds, paid) => {
        const k = n(s, side, 'allSeeingCoin'), amount = Math.max(0, Math.min(6 * k * thirds, 18 * k - paid));
        return amount ? { amount, entry: { ids: [], data: { silver: amount } } } : null;
      })),
    });
    /* The Dissection Notebook (the relic audit's rework, docs/RELIC_AUDIT.md): each horror the side destroys restores 1
     * sanity a copy, and each it identifies 1 more (a horror destroyed in a clash is identified too: 2). Paid at once. */
    defineRule({
      id: 'notesDissection', seen: 'owner', each: 'piece',
      on: Object.assign(onIdent((s, side, fx) => {
        const fresh = freshIds(s, side, 'notesDissection');
        if (!fresh.length) return;
        const old = memoOf(s, side).notesDissection || { ids: [] };
        fx.memo(side, 'notesDissection', { ids: old.ids.concat(fresh) });
        return { ids: [], data: { sanity: fresh.length * n(s, side, 'notesDissection'), identified: fresh.length } };
      }), {
        killed(s, ctx, side) {
          const p = ctx.piece, killer = ctx.killer;
          if (s.phase !== 'battle' || !p || p.owner === side || p.type === 'banner' || ctx.cause === 'hymn') return;
          if (killer && killer.owner !== side) return;
          return { ids: [p.id], data: { sanity: n(s, side, 'notesDissection'), destroyed: 1 } };
        },
      }),
    });
    defineRule({
      id: 'priceOfKnowledge', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const fresh = freshIds(s, side, 'priceOfKnowledge');
        if (!fresh.length) return;
        const old = memoOf(s, side).priceOfKnowledge || { ids: [] }, k = n(s, side, 'priceOfKnowledge');
        fx.memo(side, 'priceOfKnowledge', { ids: old.ids.concat(fresh) });
        return { ids: fresh, data: { silver: 5 * k * fresh.length, toll: k * fresh.length } };
      }),
    });
    // The Unsigned Statement: the soldier whose attack showed a hidden horror (it stands, or rises again) fights two ranks higher a
    // copy against that horror for the rest of the fight (combatMark.witness: { horror id: 1 }, read by its growth).
    defineRule({
      id: 'theWitness', seen: 'owner',
      growth(s, p, foe, offense, mods) {
        const w = p.combatMark && p.combatMark.witness;
        return w && foe && w[foe.id] ? 2 * copies(mods, 'theWitness') : 0;
      },
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, foe = ctx.defender;
        if (!p || p.owner !== side || ctx.side !== side || !foe || foe.owner === side || ctx.defWasRevealed || !isMover(p) || !isMover(foe) || !foe.alive) return;
        const w = (p.combatMark && p.combatMark.witness) || {};
        if (w[foe.id]) return;
        fx.combatMark(p.id, { witness: Object.assign({}, w, { [foe.id]: 1 }) });
        return { ids: [p.id, foe.id], data: { kind: 'witness' } };
      } },
    });
    // The Blank Accession Book: each horror identified fights one rank lower a copy for the rest of the fight, once a horror
    // (combatMark.emptyCatalogue, on the horror; a horror hidden and shown again is not lowered again).
    defineRule({
      id: 'emptyCatalogue', seen: 'all', mark: { key: 'emptyCatalogue', when: 'any' },
      on: onIdent((s, side, fx) => {
        const fresh = freshIds(s, side, 'emptyCatalogue').filter(id => byId(s, id).alive);
        if (!fresh.length) return;
        const old = memoOf(s, side).emptyCatalogue || { ids: [] }, k = n(s, side, 'emptyCatalogue');
        fx.memo(side, 'emptyCatalogue', { ids: old.ids.concat(fresh) });
        for (const id of fresh) { const q = byId(s, id); fx.combatMark(id, { emptyCatalogue: ((q.combatMark && q.combatMark.emptyCatalogue) || 0) - k }); }
        return { ids: fresh, data: { lower: k } };
      }),
    });
    // The Self-Annotating Octavo: the first three of yours (a copy) the horrors newly identify in a fight each show one of
    // their hidden movers, chosen by the rules' dice. Counted by your piece: one hidden and found out again counts once.
    defineRule({
      id: 'bookReadsBack', seen: 'all',
      on: onIdent((s, side, fx) => {
        const o = opponent(side), old = memoOf(s, side).bookReadsBack || { ids: [] }, most = 3 * n(s, side, 'bookReadsBack');
        if (old.ids.length >= most) return;
        const mine = s.pieces.filter(q => q.owner === side && isMover(q) && old.ids.indexOf(q.id) < 0 && identified(s, o, q)).map(q => q.id).slice(0, most - old.ids.length);
        if (!mine.length) return;
        fx.memo(side, 'bookReadsBack', { ids: old.ids.concat(mine) });
        const shown = [], going = fx.pending();
        const pool = s.pieces.filter(q => q.owner === o && q.alive && !q.revealed && isMover(q) && going.indexOf(q.id) < 0);
        for (let i = 0; i < mine.length && pool.length; i++) {
          const q = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(q.id, 'rule')) shown.push(q.id);
        }
        if (shown.length) return { ids: shown, data: { n: shown.length } };
      }),
    });
    // The Library’s Shelf-List: the horrors see three of your movers (a copy) as the fight starts; the run shows you three of
    // theirs before you arrange (js/run.js lockLineup).
    defineRule({
      id: 'forbiddenIndex', seen: 'all',
      on: { deploy(s, ctx, side, fx) {
        if (side !== 'player') return;
        const pool = s.pieces.filter(q => q.owner === side && q.alive && !q.revealed && isMover(q)), ids = [];
        const want = 3 * n(s, side, 'forbiddenIndex');
        while (ids.length < want && pool.length) {
          const q = pool.splice(Math.floor(fx.rand() * pool.length), 1)[0];
          if (fx.reveal(q.id, 'rule')) ids.push(q.id);
        }
        if (ids.length) return { ids, data: { kind: 'indexRead', n: ids.length } };
      } },
    });
    // How many of the other side's movers a side has not seen, from public facts alone: the movers its army began with,
    // less those shown (standing or fallen).
    function hiddenMoversLeft(v, side) {
      const o = opponent(side), army = (v.armies && v.armies[o]) || {};
      let total = 0;
      for (const t of Object.keys(army)) if (INFO[t] && INFO[t].mover) total += army[t];
      const seen = v.pieces.filter(q => q.owner === o && q.type && (q.revealed || !q.alive) && isMover(q)).length;
      return Math.min(total - seen, v.pieces.filter(q => q.owner === o && q.alive && !q.revealed).length);
    }
    // The Many-Pupilled Glass Eye (key D): 10 sanity a use (the run's price, js/run.js useAction), and every hidden horror mover is
    // shown, free of its sighting price. No count: it has nothing left to show once used, until a horror is hidden again.
    Engine.defineAction({
      id: 'omniscientEye', key: 'D', kind: 'free', held: m => !!m.omniscientEye,
      // Offered while the horrors' public army holds more movers than you have seen (a view never shows a hidden type).
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].omniscientEye && hiddenMoversLeft(v, side) > 0,
      targets: () => [null],
      apply(s, side, t, fx) {
        const ids = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q)).map(q => q.id).filter(id => fx.reveal(id, 'act'));
        if (!ids.length) return false;
        return { rule: 'omniscientEye', ids, data: { kind: 'omniscient', n: ids.length } };
      },
    });
    defineRule({ id: 'omniscientEye', seen: 'all' });
    // The Painted-Over Portrait (key A): one of your shown soldiers is hidden again, and the horrors forget every pencil fact
    // they hold of it. Once in each fight a copy (the memo's count, public). What the army is made of, and how a piece
    // has moved, stay as they were.
    Engine.defineAction({
      id: 'forgottenFace', key: 'A', kind: 'free', held: m => !!m.forgottenFace,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].forgottenFace && ((v.memo[side] && v.memo[side].forgottenFace) || 0) < copies(v.mods[side], 'forgottenFace')
        && v.pieces.some(q => q.owner === side && q.alive && q.revealed && isMover(q)),
      targets: (v, side) => v.pieces.filter(q => q.owner === side && q.alive && q.revealed && isMover(q)).map(q => q.id),
      apply(s, side, id, fx) {
        const q = byId(s, id);
        fx.hide(id);   // hidden, and every pencil fact of it forgotten (js/engine.js forget)
        fx.memo(side, 'forgottenFace', ((s.memo[side] && s.memo[side].forgottenFace) || 0) + 1);
        return { rule: 'forgottenFace', ids: [q.id], data: { kind: 'forgotten' } };
      },
    });
    defineRule({ id: 'forgottenFace', seen: 'all' });
    // The Anatomist's Lens: the fight's record of soldiers that destroyed a horror they knew before they attacked (shown,
    // or narrowed to one kind by your facts); the run counts the fights (js/run.js catalogAfterFight).
    defineRule({
      id: 'anatomistsLens', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, foe = ctx.defender;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'attacker' || !foe || foe.owner === side || !isMover(foe)) return;
        if (!ctx.defWasRevealed && !(memoOf(s, side).lensKnown || []).includes(foe.id)) return;
        const was = memoOf(s, side).anatomistsLens || {};
        if (was[p.id]) return;
        fx.memo(side, 'anatomistsLens', Object.assign({}, was, { [p.id]: 1 }));
        return { ids: [p.id], data: { kind: 'known' } };
      } },
    });
    // What the Lens knew before each attack: the horrors narrowed to one kind, kept as each move begins to be read (after
    // every move and action, as the identifications are).
    defineRule({
      id: 'anatomistsLensKnown', mod: 'anatomistsLens', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const old = memoOf(s, side).lensKnown || [];
        const now = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q) && identified(s, side, q) && old.indexOf(q.id) < 0).map(q => q.id);
        if (now.length) fx.memo(side, 'lensKnown', old.concat(now));
      }),
    });

    /* ---------- Batch E: rank ----------
     * Each is a growth (fightPair reads it for every clash, so the clash, the odds on screen and the horrors' search
     * agree) or a mark a rule sets on a piece (combatMark). A growth counts only against a mover (decide): a trap, the
     * Volume and a strike are as they were. */
    Engine.PRIVATE_MEMO.push('lensKnown', 'anatomistsLens', 'allSeeingCoin', 'notesDissection', 'priceOfKnowledge', 'abandonedFace');
    const nOf = (mods, id) => copies(mods, id);
    const rankOfType = t => (t && INFO[t] && INFO[t].mover ? INFO[t].rank : 0);
    // The Boy’s Enlistment Card: a reserve called up (after a loss: js/rules.js reservePayoff) fights two ranks higher a copy in
    // its first attack, which spends it.
    defineRule({
      id: 'lastRecruit', seen: 'owner', mark: { key: 'lastRecruit', when: 'attack' },
      on: {
        reserveEntered(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || ctx.side !== side || !isMover(p)) return;
          fx.combatMark(p.id, { lastRecruit: 2 * n(s, side, 'lastRecruit') });
          return { ids: [p.id], data: { kind: 'recruit' } };
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p && p.owner === side && p.combatMark && p.combatMark.lastRecruit) fx.combatMark(p.id, { lastRecruit: 0 });
        },
      },
    });
    // The Papier-Mache Mask: the soldiers of yours that wore a disguise (memo.abandonedFace.faces, kept from the horrors'
    // view), and, as each one's comes off (shown, or broken), its next attack two ranks higher a copy, once a soldier.
    function faceCheck(s, side, fx) {
      const old = memoOf(s, side).abandonedFace || { faces: [], done: [] };
      const masked = s.pieces.filter(q => q.owner === side && q.alive && q.mask && old.faces.indexOf(q.id) < 0).map(q => q.id);
      const bare = s.pieces.filter(q => q.owner === side && q.alive && !q.mask && isMover(q) && old.faces.indexOf(q.id) >= 0 && old.done.indexOf(q.id) < 0).map(q => q.id);
      if (!masked.length && !bare.length) return;
      fx.memo(side, 'abandonedFace', { faces: old.faces.concat(masked), done: old.done.concat(bare) });
      for (const id of bare) fx.combatMark(id, { abandonedFace: 2 * n(s, side, 'abandonedFace') });
      if (bare.length) return { ids: bare, data: { kind: 'bare' } };
    }
    defineRule({
      id: 'abandonedFace', seen: 'owner', mark: { key: 'abandonedFace', when: 'attack' },
      on: Object.assign(onIdent(faceCheck), {
        fightStart: (s, ctx, side, fx) => faceCheck(s, side, fx),
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p && p.owner === side && p.combatMark && p.combatMark.abandonedFace) fx.combatMark(p.id, { abandonedFace: 0 });
        },
      }),
    });
    // The Mummer’s Crown: printed ranks 1 to 3 fight two higher a copy, 5 to 7 two lower; a 4 as it is.
    defineRule({
      id: 'invertedCrown', seen: 'all',
      growth(s, p, foe, offense, mods, type) {
        const r = rankOfType(type || p.type), k = nOf(mods, 'invertedCrown');
        return !r ? 0 : r <= 3 ? 2 * k : r >= 5 ? -2 * k : 0;
      },
    });
    // The Stairwell Pendulum: on the odd rounds (s.turnCount, which extra actions never turn) your attacks fight two ranks higher a
    // copy; on the even ones one rank lower. Its swing is said as each of your turns begins.
    const swingUp = turn => (turn || 1) % 2 === 1;
    defineRule({
      id: 'pendulum', seen: 'all',
      growth(s, p, foe, offense, mods) { return !offense ? 0 : swingUp(s.turnCount) ? 2 * nOf(mods, 'pendulum') : -1; },
      on: {
        fightStart(s, ctx, side) { if (side === 'player') return { ids: [], data: { kind: 'swing', up: swingUp(s.turnCount), n: 2 * n(s, side, 'pendulum') } }; },
        // The horrors' turn has ended: the round turns over after this, so the next turn of yours is the next round.
        turnEnd(s, ctx, side) { if (side === 'player' && ctx.side !== side && s.phase === 'battle') return { ids: [], data: { kind: 'swing', up: swingUp(s.turnCount + 1), n: 2 * n(s, side, 'pendulum') } }; },
      },
    });
    // The Redrawn Order of Battle: one rank higher for each friendly mover of a lower printed rank beside it (a piled dog is not
    // beside anything: it stands on no square), at most two a copy.
    defineRule({
      id: 'brokenHierarchy', seen: 'all',
      growth(s, p, foe, offense, mods, type, hyp) {
        const mine = rankOfType(type || p.type);
        if (!mine) return 0;
        const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c];
        let lower = 0;
        for (const [dr, dc] of Engine.DIRS) {
          const q = Engine.pieceAt(s, r + dr, c + dc);
          if (q && q.owner === p.owner && q.id !== p.id && q.id !== hyp.gone && q.alive && rankOfType(q.type) && rankOfType(q.type) < mine) lower++;
        }
        return Math.min(lower, 2 * nOf(mods, 'brokenHierarchy'));
      },
    });
    // The Dormitory Key: the places left empty as the fight starts (the run counts them: js/run.js catalogStart, into
    // memo.emptyBarracks), one rank a copy for every two, at most three a copy. A loss never adds to it.
    defineRule({
      id: 'emptyBarracks', seen: 'all',
      growth(s, p, foe, offense, mods, type) {
        const slots = (s.memo && s.memo[p.owner] && s.memo[p.owner].emptyBarracks) || 0;
        return rankOfType(type || p.type) && slots ? nOf(mods, 'emptyBarracks') * Math.min(3, Math.floor(slots / 2)) : 0;
      },
    });
    // The General’s Dark Spectacles: an attack on a horror its side has not identified (not shown, or shown with a false face, and
    // not narrowed to one kind by its facts) fights two ranks higher a copy.
    const knownTo = (s, side, q) => (q.revealed && !q.mask) || identified(s, side, q);
    defineRule({
      id: 'blindGeneral', seen: 'all',
      growth(s, p, foe, offense, mods) { return offense && foe && foe.owner !== p.owner && !knownTo(s, p.owner, foe) ? 2 * nOf(mods, 'blindGeneral') : 0; },
    });
    // The Glass Coffin: every mover of yours is shown as you finish arranging, and fights one rank higher a copy while shown.
    defineRule({
      id: 'glassCoffin', seen: 'all',
      growth(s, p, foe, offense, mods, type) { return rankOfType(type || p.type) && p.revealed && !p.mask ? nOf(mods, 'glassCoffin') : 0; },
      on: { deploy(s, ctx, side, fx) {
        const ids = s.pieces.filter(q => q.owner === side && q.alive && !q.revealed && isMover(q)).map(q => q.id).filter(id => fx.reveal(id, 'rule'));
        if (ids.length) return { ids, data: { kind: 'glass', n: ids.length } };
      } },
    });
    // The Spiked Iron Crown: two ranks higher a copy, and each piece of yours that falls (never the Volume) tolls 2 sanity a
    // copy more (the run pays: js/run.js catalogPay).
    defineRule({
      id: 'bloodiedCrown', seen: 'owner',
      growth(s, p, foe, offense, mods, type) { return rankOfType(type || p.type) ? 2 * nOf(mods, 'bloodiedCrown') : 0; },
      on: { killed(s, ctx, side) {
        const p = ctx.piece;
        if (!p || p.owner !== side || p.type === 'banner' || s.phase !== 'battle') return;
        return { ids: [p.id], data: { toll: 2 * n(s, side, 'bloodiedCrown') } };
      } },
    });
    // The Asylum Circlet: one rank a copy for every fifth of the most sanity that is gone (s.sanity: the player's purse,
    // which the horrors' view never holds, so their search counts none of it).
    defineRule({
      id: 'crownOfDelirium', seen: 'all',
      growth(s, p, foe, offense, mods, type) {
        const sn = s.sanity;
        if (!sn || !(sn.max > 0) || !rankOfType(type || p.type)) return 0;
        return nOf(mods, 'crownOfDelirium') * Math.floor(Math.max(0, sn.max - sn.n) * 5 / sn.max);
      },
    });
    // The Scratched Photograph: each distinct mover of yours that has fallen in this fight (memo.lastManStanding, by piece:
    // one raised and fallen again counts once) makes the rest fight one rank higher a copy.
    defineRule({
      id: 'lastManStanding', seen: 'all',
      growth(s, p, foe, offense, mods, type) {
        const fell = s.memo && s.memo[p.owner] && s.memo[p.owner].lastManStanding;
        return fell && fell.length && rankOfType(type || p.type) ? nOf(mods, 'lastManStanding') * fell.length : 0;
      },
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || !isMover(p) || s.phase !== 'battle') return;
        const fell = memoOf(s, side).lastManStanding || [];
        if (fell.indexOf(p.id) >= 0) return;
        fx.memo(side, 'lastManStanding', fell.concat([p.id]));
        return { ids: [p.id], data: { kind: 'fell', n: fell.length + 1 } };
      } },
    });
    // The Underlined Primer: a stage after the tie claims. A clash of two movers that no strike decided: at equal ranks the
    // holder's soldier wins; a win by rank over a lower horror destroys both (clashKind: 'law', no tie).
    defineRule({
      id: 'secondLaw', seen: 'all',
      combat: { stage: 'law', apply(r, att, def, o, k) {
        if (k.strike || !INFO[att].mover || !INFO[def].mover) return r;
        const a = !!(o.attMods && o.attMods.secondLaw), d = !!(o.defMods && o.defMods.secondLaw);
        if (a === d) return r;
        const mine = a ? 'attacker' : 'defender', my = a ? k.ra : k.rd, their = a ? k.rd : k.ra;
        if (my === their) return mine;
        return r === mine && my > their ? 'both' : r;
      } },
    });
    // The Paste Crown (key T, as you arrange): crown a rank 1 of yours, one a copy. As the fight starts each crowned soldier
    // is shown and fights as a 7 (its printed rank's work is kept: a 1 still strikes, a martyr still takes its killer).
    // memo.falseKing: { ids } (public: a crowned soldier is shown).
    const kings = (v, side) => (v.memo && v.memo[side] && v.memo[side].falseKing && v.memo[side].falseKing.ids) || [];
    Engine.defineAction({
      id: 'falseKing', key: 'T', kind: 'deploy', held: m => !!m.falseKing,
      canUse: (v, side) => v.phase === 'deploy' && !!v.mods[side].falseKing,
      targets: (v, side) => v.pieces.filter(q => q.owner === side && q.alive && q.type && INFO[q.type].mover && INFO[q.type].rank === 1).map(q => q.id),
      apply(s, side, id) {
        const was = kings(s, side), k = copies(s.mods[side], 'falseKing');
        const ids = was.indexOf(id) >= 0 ? was.filter(x => x !== id) : was.concat([id]).slice(-k);
        s.memo[side].falseKing = { ids, crowned: false };
        return true;
      },
    });
    defineRule({
      id: 'falseKing', seen: 'all',
      growth(s, p, foe, offense, mods, type) {
        const m = s.memo && s.memo[p.owner] && s.memo[p.owner].falseKing;
        return m && m.crowned && m.ids.indexOf(p.id) >= 0 ? Math.max(0, 7 - rankOfType(type || p.type)) : 0;
      },
      on: { fightStart(s, ctx, side, fx) {
        const ids = kings(s, side).filter(id => { const q = byId(s, id); return q && q.alive && q.owner === side && rankOfType(q.type) === 1; });
        fx.memo(side, 'falseKing', { ids, crowned: true });
        for (const id of ids) fx.reveal(id, 'rule');
        if (ids.length) return { ids, data: { kind: 'crowned', n: ids.length } };
      } },
    });
    // The Foolscap Pact: a stage after the Underlined Primer. The first of yours a copy in each fight that would fall in a tie of
    // two movers at equal ranks (or one the Wrenhaven Spirit Level made) stands, and the horror alone falls. A revenge (a martyr, a
    // Grudge) comes after and is its own, the Underlined Primer’s "both" is no tie, and a strike is left alone.
    defineRule({
      id: 'pactOfEquals', seen: 'all',
      flag: { name: 'pact', of: (s, p) => isMover(p) && (memoOf(s, p.owner).pactOfEquals || 0) < n(s, p.owner, 'pactOfEquals') },
      combat: {
        stage: 'law',
        active: o => !!((o.attFlags && o.attFlags.pact) || (o.defFlags && o.defFlags.pact)),
        apply(r, att, def, o, k) {
          if (r !== 'both' || k.strike || !INFO[att].mover || !INFO[def].mover || (k.ra !== k.rd && !k.levelled)) return r;
          if (o.attFlags && o.attFlags.pact) return 'attacker';
          if (o.defFlags && o.defFlags.pact) return 'defender';
          return r;
        },
      },
      on: { attackResolved(s, ctx, side, fx) {
        if (!ctx.by || ctx.by.indexOf('pactOfEquals') < 0) return;
        const q = [ctx.attacker, ctx.defender].find(x => x && x.owner === side);
        if (!q || ctx.result === 'both') return;
        fx.memo(side, 'pactOfEquals', (memoOf(s, side).pactOfEquals || 0) + 1);
        return { ids: [q.id], data: { kind: 'pact' } };
      } },
    });
    // The Private’s Pay Book: a stage after the First Stitch. The first rank 1 of yours a copy in each fight that a clash would
    // destroy stands: where it alone would fall nothing falls and nobody moves ('held'); where both would, the other alone.
    defineRule({
      id: 'lastAmongMen', seen: 'all',
      flag: { name: 'lastAmong', of: (s, p) => rankOfType(p.type) === 1 && (memoOf(s, p.owner).lastAmongMen || 0) < n(s, p.owner, 'lastAmongMen') },
      combat: {
        stage: 'stitch',
        active: o => !!((o.attFlags && o.attFlags.lastAmong) || (o.defFlags && o.defFlags.lastAmong)),
        apply(r, att, def, o) {
          if (o.defFlags && o.defFlags.lastAmong && rankOfType(def) === 1) {
            if (r === 'attacker') return 'held';
            if (r === 'both') return 'defender';
          }
          if (o.attFlags && o.attFlags.lastAmong && rankOfType(att) === 1) {
            if (r === 'defender') return 'held';
            if (r === 'both') return 'attacker';
          }
          return r;
        },
      },
      on: { attackResolved(s, ctx, side, fx) {
        if (!ctx.by || ctx.by.indexOf('lastAmongMen') < 0) return;
        const q = [ctx.attacker, ctx.defender].find(x => x && x.owner === side && rankOfType(x.type) === 1);
        if (!q) return;
        fx.memo(side, 'lastAmongMen', (memoOf(s, side).lastAmongMen || 0) + 1);
        return { ids: [q.id], data: { kind: 'stood', held: ctx.result === 'held' } };
      } },
    });
    // The Deserter’s Discharge Paper: each mover's own draw-back a copy (a withdraw rule: the withdraw rescue spends it and reports
    // it here), and each draw-back of yours, whatever gave it, one rank lower for the rest of the fight (combatMark.coward).
    defineRule({
      id: 'immortalCoward', seen: 'all', mark: { key: 'coward', when: 'any' },
      withdraws: (s, p) => (isMover(p) ? copies(s.mods[p.owner], 'immortalCoward') : 0),
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.result !== 'withdrew' || !isMover(p)) return;
        fx.combatMark(p.id, { coward: ((p.combatMark && p.combatMark.coward) || 0) - 1 });
      } },
    });
    // The Nailed General Order: nothing of its side draws back (js/engine.js: the rescues are never asked, and no piece is
    // given a draw-back; Steel is not offered). A horror that beats your attack by rank (no strike, trap or revenge) fights
    // lower by your soldier's printed rank, a copy, for the rest of the fight (combatMark.noRetreat, on the horror).
    defineRule({
      id: 'orderOfNoRetreat', seen: 'all', mark: { key: 'noRetreat', when: 'any' },
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || !c.attacking || !c.lost || c.kind !== 'rank' || !c.foe.alive) return;
        const by = rankOfType(c.me.type) * n(s, side, 'orderOfNoRetreat');
        if (!by) return;
        fx.combatMark(c.foe.id, { noRetreat: ((c.foe.combatMark && c.foe.combatMark.noRetreat) || 0) - by });
        return { ids: [c.foe.id], data: { lower: by } };
      } },
    });
    // Colours of the Old Regiment (the Grand Army): a soldier beside a veteran (combatMark.veteran: a soldier of five kills or
    // more, marked by the run as the fight starts, js/run.js catalogStart) fights one rank higher a copy.
    defineRule({
      id: 'coloursOldRegiment', seen: 'all',
      growth(s, p, foe, offense, mods, type, hyp) {
        if (!rankOfType(type || p.type)) return 0;
        const [r, c] = (offense ? hyp.attAt : hyp.defAt) || [p.r, p.c];
        for (const [dr, dc] of Engine.DIRS) {
          const q = Engine.pieceAt(s, r + dr, c + dc);
          if (q && q.owner === p.owner && q.id !== p.id && q.id !== hyp.gone && q.alive && q.combatMark && q.combatMark.veteran) return nOf(mods, 'coloursOldRegiment');
        }
        return 0;
      },
    });
    // The Rat King's Crown (the Kennel): the dog on top of a pile fights one rank higher a copy for each dog under it.
    defineRule({
      id: 'ratKingsCrown', seen: 'all',
      growth(s, p, foe, offense, mods) {
        const under = (p.under && p.under.length) || p.pile || 0;
        return under ? under * nOf(mods, 'ratKingsCrown') : 0;
      },
    });

    /* ---------- Batch F: actions ----------
     * Most keep their action in the bank (memo.bank, drawn with J: js/revisions.js drawBanked): a free step is taken at
     * once, a look (recon) compares the soldier with a hidden horror beside it, a kept attack or move is armed as the turn's
     * extra move, locked to its soldier. A kept action with `until` lapses as that turn of yours ends (its rule clears it).
     * One that arms at once (the Locksmith's Hand, the Night-Ward Speaking Tube, the Locomotive Builder’s Plate) asks the grant system first. */
    const untilOf = (s, side) => (s.turn === side ? s.turnCount : s.turnCount + 1);
    // The turn a kept action lapses after: your next (s.turnCount counts rounds, and a round ends with the horrors' turn).
    // A turn of yours is mostly one move, so what is kept on it waits for the next.
    const nextTurn = s => s.turnCount + 1;
    function keep(s, side, fx, entries) {
      if (entries.length) fx.memo(side, 'bank', (memoOf(s, side).bank || []).concat(entries));
    }
    /* The two actions: a kept maneuver goes where its piece may move (no square named, no place to close on), and a relic
     * that was once a round a copy keeps one more for each copy (n) each time it fires. */
    const keptTwo = (s, side, k, e) => {
      if (!two(s, side)) return e;
      const out = Object.assign({}, e);
      delete out.to; delete out.toward;
      if (k > 1) out.n = k;
      return out;
    };
    // As a turn of yours ends: the kept actions of this source whose time is out lapse.
    function lapse(s, ctx, side, fx, src) {
      if (ctx.side !== side) return;
      const b = memoOf(s, side).bank || [], left = b.filter(x => x.src !== src || x.until == null || x.until > s.turnCount);
      if (left.length !== b.length) fx.memo(side, 'bank', left);
    }
    const besideOf = (s, r, c, side, pred) => Engine.DIRS.map(([dr, dc]) => Engine.pieceAt(s, r + dr, c + dc)).filter(q => q && q.owner === side && q.alive && (!pred || pred(q)));
    const hiddenBeside = (s, q) => besideOf(s, q.r, q.c, opponent(q.owner), x => !x.revealed).length > 0;
    let groupSeq = 0;
    const groupOf = (s, src) => src + ':' + s.turnCount + ':' + (++groupSeq);
    // An extra move armed now: before the turn's first move it waits for that move (primed), as a drawn kept action does.
    const firstOfTurn = (v, side) => !((v.movedThisTurn && v.movedThisTurn[side]) || []).length && !(Engine.coordActs && Engine.coordActs(v, side).length);
    const slotTaken = (v, side) => !!(v.extra && v.extra[side] && (v.extra[side].armed || v.extra[side].primed));
    function armNow(s, side, extra) {
      if (firstOfTurn(s, side) && !slotTaken(s, side)) { s.extra[side] = { primed: true, src: extra.src, type: extra.type, after: extra }; return true; }
      return Engine.armExtra(s, side, extra);
    }
    // Traps: a trap's kept steps are its own steps (moveOnce), or, where traps walk freely, free steps kept in the bank.
    function trapSteps(s, side, fx, trap, k, src) {
      if (!Engine.trapsWalk(s.mods[side])) { fx.count(trap.id, 'moveOnce', k); return 'steps'; }
      keep(s, side, fx, [Object.assign({ src, type: 'step', by: trap.id, free: true }, k > 1 ? { n: k } : {})]);
      return 'kept';
    }

    // The Thirteen-Hour Watch: the first draw-back a copy in each fight keeps a look for that soldier, until your next turn ends.
    defineRule({
      id: 'thirteenthHour', seen: 'owner',
      on: {
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (!p || p.owner !== side || ctx.result !== 'withdrew' || !isMover(p)) return;
          const used = memoOf(s, side).thirteenthHour || 0;
          if (used >= n(s, side, 'thirteenthHour')) return;
          fx.memo(side, 'thirteenthHour', used + 1);
          keep(s, side, fx, [{ src: 'thirteenthHour', type: 'recon', by: p.id, until: nextTurn(s) }]);
          return { ids: [p.id], data: { kind: 'look' } };
        },
        turnEnd: (s, ctx, side, fx) => lapse(s, ctx, side, fx, 'thirteenthHour'),
      },
    });
    // The Empty Sheath: the first horror a copy in each fight that you knew (shown, or narrowed to one kind) before your
    // attack destroyed it keeps a look for the attacker, or, if no hidden horror stands beside it, for a soldier beside it
    // that has one.
    defineRule({
      id: 'emptySheath', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker, foe = ctx.defender;
        if (!p || p.owner !== side || ctx.side !== side || ctx.result !== 'attacker' || !foe || foe.owner === side || !isMover(foe)) return;
        if (!ctx.defWasRevealed && (memoOf(s, side).sheathKnown || []).indexOf(foe.id) < 0) return;
        const used = memoOf(s, side).emptySheath || 0;
        if (used >= n(s, side, 'emptySheath')) return;
        fx.memo(side, 'emptySheath', used + 1);
        // The attacker stands on the horror's square now.
        const at = { r: foe.r, c: foe.c, owner: side };
        const by = hiddenBeside(s, at) ? p : besideOf(s, foe.r, foe.c, side, q => q.id !== p.id && isMover(q) && hiddenBeside(s, q))[0] || p;
        keep(s, side, fx, [{ src: 'emptySheath', type: 'recon', by: by.id }]);
        return { ids: [by.id], data: { kind: 'look' } };
      } },
    });
    defineRule({
      id: 'emptySheathKnown', mod: 'emptySheath', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const old = memoOf(s, side).sheathKnown || [];
        const now = s.pieces.filter(q => q.owner !== side && q.alive && !q.revealed && isMover(q) && identified(s, side, q) && old.indexOf(q.id) < 0).map(q => q.id);
        if (now.length) fx.memo(side, 'sheathKnown', old.concat(now));
      }),
    });
    // The Poacher's Glove (key P, as you arrange): choose a trap of yours, one a copy. As the fight starts each chosen trap
    // may step twice more (or, where traps walk freely, keeps two free steps). memo.poachersGlove: { ids } (yours alone).
    const gloved = (v, side) => (v.memo && v.memo[side] && v.memo[side].poachersGlove && v.memo[side].poachersGlove.ids) || [];
    Engine.defineAction({
      id: 'poachersGlove', key: 'P', kind: 'deploy', held: m => !!m.poachersGlove,
      canUse: (v, side) => v.phase === 'deploy' && !!v.mods[side].poachersGlove,
      targets: (v, side) => v.pieces.filter(q => q.owner === side && q.alive && q.type === 'mine').map(q => q.id),
      apply(s, side, id) {
        const was = gloved(s, side), k = copies(s.mods[side], 'poachersGlove');
        s.memo[side].poachersGlove = { ids: was.indexOf(id) >= 0 ? was.filter(x => x !== id) : was.concat([id]).slice(-k) };
        return true;
      },
    });
    defineRule({
      id: 'poachersGlove', seen: 'owner',
      on: { fightStart(s, ctx, side, fx) {
        const ids = gloved(s, side).filter(id => { const q = byId(s, id); return q && q.alive && q.type === 'mine'; });
        if (!ids.length) return;
        let how = null;
        for (const id of ids) how = trapSteps(s, side, fx, byId(s, id), 2, 'poachersGlove');
        return { ids, data: { kind: how, n: 2 } };
      } },
    });
    Engine.PRIVATE_MEMO.push('poachersGlove', 'sheathKnown');
    // Dead Man's Wire: the first of yours a copy in each fight that falls beside a trap of yours gives that trap two steps.
    defineRule({
      id: 'deadMansWire', seen: 'owner', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || p.type === 'mine' || p.type === 'banner' || s.phase !== 'battle' || p.r < 0) return;
        const used = memoOf(s, side).deadMansWire || 0;
        if (used >= n(s, side, 'deadMansWire')) return;
        const trap = besideOf(s, p.r, p.c, side, q => q.type === 'mine')[0];
        if (!trap) return;
        fx.memo(side, 'deadMansWire', used + 1);
        return { ids: [trap.id], data: { kind: trapSteps(s, side, fx, trap, 2, 'deadMansWire'), n: 2 } };
      } },
    });
    // Unbroken Line (the Grand Army): the first draw-back by Steel a copy in each fight keeps a free step for one
    // soldier beside the one drawn back (a choice: drawing one drops the others).
    defineRule({
      id: 'unbrokenLine', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (!p || p.owner !== side || ctx.result !== 'withdrew' || ctx.rescuedBy !== 'steel') return;
        const used = memoOf(s, side).unbrokenLine || 0;
        if (used >= n(s, side, 'unbrokenLine')) return;
        const near = besideOf(s, p.r, p.c, side, q => q.id !== p.id && isMover(q));
        if (!near.length) return;
        fx.memo(side, 'unbrokenLine', used + 1);
        const group = groupOf(s, 'unbrokenLine');
        keep(s, side, fx, near.map(q => ({ src: 'unbrokenLine', type: 'step', by: q.id, free: true, group })));
        return { ids: near.map(q => q.id), data: { kind: 'step' } };
      } },
    });
    // The Kennel’s Nesting Box (the Kennel): a dog that comes out from under a fallen dog keeps an attack on a horror you
    // know (shown, or narrowed to one kind), one a copy, until your next turn ends.
    defineRule({
      id: 'nestingInstinct', seen: 'owner',
      on: Object.assign(onIdent((s, side, fx) => {
        const old = memoOf(s, side).nestingInstinct || { piled: [], out: [] };
        const piled = s.pieces.filter(q => q.owner === side && q.alive && q.piled).map(q => q.id);
        const out = s.pieces.filter(q => q.owner === side && q.alive && !q.piled && q.r >= 0 && old.piled.indexOf(q.id) >= 0 && old.out.indexOf(q.id) < 0 && isMover(q)).map(q => q.id);
        if (!out.length && piled.join() === old.piled.join()) return;
        fx.memo(side, 'nestingInstinct', { piled, out: old.out.concat(out) });
        const k = n(s, side, 'nestingInstinct');
        keep(s, side, fx, out.map(id => Object.assign({ src: 'nestingInstinct', type: 'strike', by: id, attackOnly: true, knownTarget: true, noVolume: true, until: nextTurn(s) }, k > 1 ? { n: k } : {})));
        if (out.length) return { ids: out, data: { kind: 'strike' } };
      }), {
        fightStart(s, ctx, side, fx) { fx.memo(side, 'nestingInstinct', { piled: s.pieces.filter(q => q.owner === side && q.alive && q.piled).map(q => q.id), out: [] }); },
        turnEnd(s, ctx, side, fx) { lapse(s, ctx, side, fx, 'nestingInstinct'); },
      }),
    });
    // The Flat-Noted Bugle: every draw-back of yours makes that soldier fight two ranks higher a copy in its next attack
    // (combatMark.falseRetreat, spent by it), and keeps its Battle Rhythm (js/rules.js combatGrowth). The first a copy in
    // each fight also keeps an attack on a horror you know, which cannot itself give another.
    defineRule({
      id: 'falseRetreat', seen: 'owner', mark: { key: 'falseRetreat', when: 'attack' },
      on: {
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (!p || p.owner !== side || !isMover(p)) return;
          if (ctx.result !== 'withdrew') { if (p.combatMark && p.combatMark.falseRetreat) fx.combatMark(p.id, { falseRetreat: 0 }); return; }
          fx.combatMark(p.id, { falseRetreat: 2 * n(s, side, 'falseRetreat') });
          // An attack made under the kept one gives no other (the event's spent extra move names its source).
          const evx = Engine.currentEvent ? Engine.currentEvent(s) : null;
          const used = memoOf(s, side).falseRetreat || 0;
          if (used >= n(s, side, 'falseRetreat') || (evx && evx.extraMove === 'falseRetreat')) return { ids: [p.id], data: { kind: 'rank' } };
          fx.memo(side, 'falseRetreat', used + 1);
          keep(s, side, fx, [{ src: 'falseRetreat', type: 'strike', by: p.id, attackOnly: true, knownTarget: true, noVolume: true }]);
          return { ids: [p.id], data: { kind: 'strike' } };
        },
      },
    });
    // The Locksmith's Hand: the first step a copy each turn of a trap of yours (its own step, never one already free)
    // arms one more move or attack by any soldier: the turn has its move back.
    defineRule({
      id: 'locksmithsHand', seen: 'owner',
      on: { moved(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || ctx.side !== side || p.type !== 'mine' || s.phase !== 'battle' || (ctx.how && ctx.how !== 'step')) return;
        const m = memoOf(s, side).locksmithsHand, turn = s.turnCount, used = m && m.turn === turn ? m.n : 0;
        // The two actions: no once a turn, but never set off by a step made under its own action.
        const under = Engine.currentEvent && Engine.currentEvent(s);
        if (two(s, side) && under && under.extraMove === 'locksmithsHand') return;
        if (capped(s, side, used, n(s, side, 'locksmithsHand')) || Engine.grantBlocked(s, side, 'locksmithsHand', ctx, slotTaken(s, side))) return;
        fx.memo(side, 'locksmithsHand', { turn, n: used + 1 });
        for (let i = 0, k = two(s, side) ? n(s, side, 'locksmithsHand') : 1; i < k; i++) fx.arm(side, { src: 'locksmithsHand', type: 'act' });
        return { ids: [p.id], data: { kind: 'move' } };
      } },
    });
    // The Common Man: each rank 1 fielded keeps a free step for itself (one a copy) as the fight starts.
    defineRule({
      id: 'commonMan', seen: 'owner',
      on: { fightStart(s, ctx, side, fx) {
        const k = n(s, side, 'commonMan');
        const ones = s.pieces.filter(q => q.owner === side && q.alive && !q.piled && Engine.INFO[q.type] && Engine.INFO[q.type].mover && Engine.rankNamed(s, side, rankOfType(q.type), 1, 1, 'commonMan'));
        keep(s, side, fx, ones.map(q => Object.assign({ src: 'commonMan', type: 'step', by: q.id, free: true }, k > 1 ? { n: k } : {})));
        if (ones.length) return { ids: ones.map(q => q.id), data: { kind: 'step', n: ones.length } };
      } },
    });
    // The Black Glass Chalice: each rite read in battle keeps, for one mutated soldier of yours (a choice among them), a free
    // step or a look; the first a copy in each fight may be an attack on a horror you know instead.
    const mutated = q => !!(q.quirks && Engine.MUTATION_IDS && q.quirks.some(x => Engine.MUTATION_IDS.indexOf(x) >= 0));
    defineRule({
      id: 'blackCommunion', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        if (ctx.side !== side || ctx.action !== 'rite' || s.phase !== 'battle') return;
        const who = s.pieces.filter(q => q.owner === side && q.alive && !q.piled && q.r >= 0 && isMover(q) && mutated(q));
        if (!who.length) return;
        const used = memoOf(s, side).blackCommunion || 0, strike = used < n(s, side, 'blackCommunion');
        if (strike) fx.memo(side, 'blackCommunion', used + 1);
        const group = groupOf(s, 'blackCommunion'), out = [];
        for (const q of who) {
          out.push({ src: 'blackCommunion', type: 'step', by: q.id, free: true, group }, { src: 'blackCommunion', type: 'recon', by: q.id, group });
          if (strike) out.push({ src: 'blackCommunion', type: 'strike', by: q.id, attackOnly: true, knownTarget: true, noVolume: true, group });
        }
        keep(s, side, fx, out);
        return { ids: who.map(q => q.id), data: { kind: strike ? 'strike' : 'step' } };
      } },
    });
    // The Gnawed Whistle (the Kennel): the first dog a copy each turn of yours to destroy a horror lets another dog within
    // two squares (a choice among them) step one square nearer the kill, free, until your next turn ends.
    defineRule({
      id: 'gnawedWhistle', seen: 'owner',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, k = ctx.killer;
          if (!p || p.owner === side || !k || k.owner !== side || s.turn !== side || !isMover(k)) return;
          const m = memoOf(s, side).gnawedWhistle, used = m && m.turn === s.turnCount ? m.n : 0;
          if (capped(s, side, used, n(s, side, 'gnawedWhistle'))) return;
          const at = [p.r, p.c];
          const dogs = s.pieces.filter(q => q.owner === side && q.alive && !q.piled && q.r >= 0 && q.id !== k.id && isMover(q) && Math.abs(q.r - at[0]) + Math.abs(q.c - at[1]) <= 2);
          if (!dogs.length) return;
          fx.memo(side, 'gnawedWhistle', { turn: s.turnCount, n: used + 1 });
          const group = groupOf(s, 'gnawedWhistle');
          keep(s, side, fx, dogs.map(q => keptTwo(s, side, n(s, side, 'gnawedWhistle'), { src: 'gnawedWhistle', type: 'step', by: q.id, free: true, toward: at, group, until: nextTurn(s) })));
          return { ids: dogs.map(q => q.id), data: { kind: 'step' } };
        },
        turnEnd: (s, ctx, side, fx) => lapse(s, ctx, side, fx, 'gnawedWhistle'),
      },
    });
    // The Mourning Band: when a soldier of yours falls, one soldier beside its square (a choice) may step into it,
    // free, once a round a copy, until your next turn ends.
    defineRule({
      id: 'funeralProcession', seen: 'owner', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !isMover(p) || s.phase !== 'battle' || p.r < 0) return;
          const round = untilOf(s, side), m = memoOf(s, side).funeralProcession, used = m && m.round === round ? m.n : 0;
          if (capped(s, side, used, n(s, side, 'funeralProcession'))) return;
          const near = besideOf(s, p.r, p.c, side, q => q.id !== p.id && isMover(q) && !q.piled);
          if (!near.length) return;
          fx.memo(side, 'funeralProcession', { round, n: used + 1 });
          const group = groupOf(s, 'funeralProcession');
          keep(s, side, fx, near.map(q => keptTwo(s, side, n(s, side, 'funeralProcession'), { src: 'funeralProcession', type: 'step', by: q.id, free: true, to: [p.r, p.c], group, until: nextTurn(s) })));
          return { ids: near.map(q => q.id), data: { kind: 'step' } };
        },
        turnEnd: (s, ctx, side, fx) => lapse(s, ctx, side, fx, 'funeralProcession'),
      },
    });
    // The Night-Ward Speaking Tube (key M): once in each fight a copy, pay 6 sanity (the run's price, js/run.js useAction) for one more
    // move or attack by any soldier, armed at once (before your turn's first move, after it).
    Engine.defineAction({
      id: 'otherVoice', key: 'M', kind: 'free', held: m => !!m.otherVoice,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].otherVoice && ((v.memo[side] && v.memo[side].otherVoice) || 0) < copies(v.mods[side], 'otherVoice')
        && Engine.grantOpen(v, side, 'otherVoice', !slotTaken(v, side)),
      targets: () => [null],
      apply(s, side, t, fx) {
        if (!armNow(s, side, { src: 'otherVoice', type: 'act' })) return false;
        fx.memo(side, 'otherVoice', ((s.memo[side] && s.memo[side].otherVoice) || 0) + 1);
        return { rule: 'otherVoice', ids: [], data: { kind: 'voice' } };
      },
    });
    defineRule({ id: 'otherVoice', seen: 'all' });
    // Last Order (the Grand Army): when your highest-ranked mover falls (no other of yours standing outranks
    // it), once in each fight a copy, every other mover of yours keeps a free step and fights two ranks higher in its next
    // clash (combatMark.lastOrder, spent by that clash, attacking or attacked).
    defineRule({
      id: 'generalsLastOrder', seen: 'owner', each: 'piece', mark: { key: 'lastOrder', when: 'any' },
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !isMover(p) || s.phase !== 'battle') return;
          const used = memoOf(s, side).generalsLastOrder || 0;
          if (used >= n(s, side, 'generalsLastOrder')) return;
          const rest = s.pieces.filter(q => q.owner === side && q.alive && q.id !== p.id && isMover(q));
          if (rest.some(q => rankOfType(q.type) > rankOfType(p.type)) || !rest.length) return;
          fx.memo(side, 'generalsLastOrder', used + 1);
          for (const q of rest) fx.combatMark(q.id, { lastOrder: 2 });
          keep(s, side, fx, rest.filter(q => !q.piled && q.r >= 0).map(q => ({ src: 'generalsLastOrder', type: 'step', by: q.id, free: true })));
          return { ids: rest.map(q => q.id), data: { kind: 'order', n: rest.length } };
        },
        attackResolved(s, ctx, side, fx) {
          for (const q of [ctx.attacker, ctx.defender]) if (q && q.owner === side && q.combatMark && q.combatMark.lastOrder) fx.combatMark(q.id, { lastOrder: 0 });
        },
      },
    });
    // Surveyor's Compass (the Dig): a soldier that comes out of a tunnel, a shaft or a burrow for the first time in a
    // fight keeps one more move or attack (one a copy), drawn with J.
    defineRule({
      id: 'surveyorsCompass', seen: 'owner',
      on: { moved(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || ['tunnel', 'burrow', 'shaft'].indexOf(ctx.how) < 0 || !isMover(p)) return;
        const was = memoOf(s, side).surveyorsCompass || [];
        if (was.indexOf(p.id) >= 0) return;
        fx.memo(side, 'surveyorsCompass', was.concat([p.id]));
        const k = n(s, side, 'surveyorsCompass');
        keep(s, side, fx, [Object.assign({ src: 'surveyorsCompass', type: 'act', by: p.id }, k > 1 ? { n: k } : {})]);
        return { ids: [p.id], data: { kind: 'act' } };
      } },
    });
    // Live Wire (the Watch): a horror the wire destroys keeps a free step for each trap holding the wire (its
    // anchors), once a round a copy, until your next turn ends. With segments (the Spare Spool, memo.wireSegs), the
    // traps holding the link that ran across the square where it fell; if none did, every link's.
    const perimeterAnchors = (s, side, ctx) => {
      const mem = memoOf(s, side), w = mem.wire;
      if (!(Array.isArray(mem.wireSegs) && mem.wireSegs.length)) return w ? [w.a, w.b].map(id => byId(s, id)).filter(q => q && q.alive && q.owner === side) : [];
      const links = Engine.wireLinks(s, side), p = ctx.piece, at = ctx.to || (p && [p.r, p.c]);
      const across = ([a, b]) => !!at && (a.r === b.r ? at[0] === a.r && at[1] > Math.min(a.c, b.c) && at[1] < Math.max(a.c, b.c)
        : a.c === b.c && at[1] === a.c && at[0] > Math.min(a.r, b.r) && at[0] < Math.max(a.r, b.r));
      const hit = links.filter(across), out = [];
      for (const [a, b] of hit.length ? hit : links) for (const q of [a, b]) if (out.indexOf(q) < 0) out.push(q);
      return out;
    };
    defineRule({
      id: 'livingPerimeter', seen: 'owner', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner === side || ctx.cause !== 'wire') return;
          const anchors = perimeterAnchors(s, side, ctx);
          if (!anchors.length) return;
          const round = untilOf(s, side), m = memoOf(s, side).livingPerimeter, used = m && m.round === round ? m.n : 0;
          if (capped(s, side, used, n(s, side, 'livingPerimeter'))) return;
          fx.memo(side, 'livingPerimeter', { round, n: used + 1 });
          keep(s, side, fx, anchors.map(q => keptTwo(s, side, n(s, side, 'livingPerimeter'), { src: 'livingPerimeter', type: 'step', by: q.id, free: true, until: nextTurn(s) })));
          return { ids: anchors.map(q => q.id), data: { kind: 'step', n: anchors.length } };
        },
        turnEnd: (s, ctx, side, fx) => lapse(s, ctx, side, fx, 'livingPerimeter'),
      },
    });
    // Moving Fortress (the Watch): once a turn a copy, when a soldier of yours takes an ordinary step, one trap beside
    // the square it left (a choice) may step too, free, until your next turn ends. A trap's step never moves another.
    defineRule({
      id: 'movingFortress', seen: 'owner',
      on: {
        moved(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || ctx.side !== side || !isMover(p) || (ctx.how && ctx.how !== 'step') || !ctx.from || s.phase !== 'battle') return;
          const m = memoOf(s, side).movingFortress, used = m && m.turn === s.turnCount ? m.n : 0;
          if (capped(s, side, used, n(s, side, 'movingFortress'))) return;
          const traps = besideOf(s, ctx.from[0], ctx.from[1], side, q => q.type === 'mine');
          if (!traps.length) return;
          fx.memo(side, 'movingFortress', { turn: s.turnCount, n: used + 1 });
          const group = groupOf(s, 'movingFortress');
          keep(s, side, fx, traps.map(q => keptTwo(s, side, n(s, side, 'movingFortress'), { src: 'movingFortress', type: 'step', by: q.id, free: true, group, until: nextTurn(s) })));
          return { ids: traps.map(q => q.id), data: { kind: 'step' } };
        },
        turnEnd: (s, ctx, side, fx) => lapse(s, ctx, side, fx, 'movingFortress'),
      },
    });
    // The Locomotive Builder’s Plate (the Works, key R): once a turn a copy, while a train is coupled, its lead engine takes three
    // steam from the engines behind it (the last car first) for one more move or attack of its own.
    const trainOf = (v, side) => { const t = v.memo && v.memo[side] && v.memo[side].train; return t && t.ids && t.ids.length > 1 ? t.ids : null; };
    const trailingSteam = (v, ids) => ids.slice(1).reduce((t, id) => { const q = byId(v, id); return t + (q && q.alive ? q.steam || 0 : 0); }, 0);
    Engine.defineAction({
      id: 'greatLocomotive', key: 'R', kind: 'free', held: m => !!m.greatLocomotive,
      canUse(v, side) {
        const ids = trainOf(v, side), m = v.memo && v.memo[side] && v.memo[side].greatLocomotive;
        const lead = ids && byId(v, ids[0]);
        return v.phase === 'battle' && v.turn === side && !!v.mods[side].greatLocomotive && !!lead && lead.alive && trailingSteam(v, ids) >= 3
          && (two(v, side) || (m && m.turn === v.turnCount ? m.n : 0) < copies(v.mods[side], 'greatLocomotive')) && Engine.grantOpen(v, side, 'greatLocomotive', !slotTaken(v, side));
      },
      targets: () => [null],
      apply(s, side, t, fx) {
        const ids = trainOf(s, side);
        if (!ids) return false;
        if (!armNow(s, side, { src: 'greatLocomotive', type: 'act', lock: { only: ids[0] } })) return false;
        let owed = 3;
        for (const id of ids.slice(1).reverse()) {
          const q = byId(s, id);
          if (!q || !q.alive || !q.steam || !owed) continue;
          const take = Math.min(owed, q.steam);
          fx.steam(id, q.steam - take);
          owed -= take;
        }
        const m = s.memo[side].greatLocomotive;
        fx.memo(side, 'greatLocomotive', { turn: s.turnCount, n: (m && m.turn === s.turnCount ? m.n : 0) + 1 });
        return { rule: 'greatLocomotive', ids: [ids[0]], data: { kind: 'act' } };
      },
    });
    defineRule({ id: 'greatLocomotive', seen: 'all' });

    /* ---------- Batch G: the one rule a fight keeps for the run ----------
     * The Duelling Pistol Case counts the fight's ties (equal ranks, won or not, and the Wrenhaven Spirit Level’s), and the soldiers of
     * yours in them; the run reads the count as a won fight ends (js/run.js catalogDevelop). */
    defineRule({
      id: 'unfinishedDuel', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const c = clashOf(ctx, side);
        if (!c || (c.kind !== 'tie' && c.kind !== 'tieWon' && c.kind !== 'levelled')) return;
        const m = memoOf(s, side).unfinishedDuel || { n: 0, ids: [] };
        fx.memo(side, 'unfinishedDuel', { n: m.n + 1, ids: m.ids.indexOf(c.me.id) >= 0 ? m.ids : m.ids.concat([c.me.id]) });
        if (m.n + 1 === 2) return { ids: [c.me.id], data: { n: 2 } };
      } },
    });

    // What a piece's catalog marks add to its rank as the board shows it (attack-only marks too): the marks of the rules
    // above, summed. The board's own badge reads this, never the clash.
    /* ---------- Batch H: the expedition's charges ----------
     * A charge is a use of an expedition action (its signature, Raise, Pick and shovel, Steel): spent while the side holds
     * fewer than the fight gave it. A charge given back restores one spent use, never past what the fight gave; with none
     * spent it is owed (the rule's memo, yours alone) and restores the next use spent, as that action resolves ('acted').
     * The side's own signature comes first, Steel (offered in every descent) last. */
    const CHARGES = ['shaft', 'jemmy', 'hymn', 'whistle', 'restraint', 'overhaul', 'drawWire', 'raise', 'demolish', 'steel'];
    function giveCharges(s, side, fx, k) {
      const given = [];
      for (const id of CHARGES) {
        const A = Engine.ACTIONS[id];
        if (!A || !A.uses || given.length >= k) continue;
        const full = Math.max(0, A.uses(s.mods[side], s, side) || 0);
        let gap = full - ((s.uses[side] && s.uses[side][id]) || 0);
        while (gap > 0 && given.length < k) { fx.gain(side, id, 1); given.push(id); gap--; }
      }
      return given;
    }
    Engine.giveCharges = giveCharges;
    function payCharges(s, side, fx, k, owedKey, ids) {
      const given = giveCharges(s, side, fx, k), owed = k - given.length;
      if (owed) fx.memo(side, owedKey, (memoOf(s, side)[owedKey] || 0) + owed);
      return { ids, data: { kind: given.length ? 'given' : 'owed', given, owed } };
    }
    function owedCharges(s, ctx, side, fx, owedKey) {
      const owed = memoOf(s, side)[owedKey] || 0;
      if (!owed || ctx.side !== side || s.phase !== 'battle') return;
      const given = giveCharges(s, side, fx, owed);
      if (!given.length) return;
      fx.memo(side, owedKey, owed - given.length || null);
      return { ids: [], data: { kind: 'given', given, owed: owed - given.length } };
    }
    // The Garrison Collection Plate: every third different mover of yours to fall in a fight gives back a charge a copy.
    defineRule({
      id: 'bloodTithe', seen: 'owner',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece;
          if (!p || p.owner !== side || !isMover(p) || p.temp || s.phase !== 'battle') return;
          const was = (memoOf(s, side).bloodTithe || { ids: [] }).ids;
          if (was.indexOf(p.id) >= 0) return;
          const ids = was.concat([p.id]);
          fx.memo(side, 'bloodTithe', { ids });
          if (ids.length % 3) return;
          return payCharges(s, side, fx, n(s, side, 'bloodTithe'), 'titheOwed', [p.id]);
        },
        acted: (s, ctx, side, fx) => owedCharges(s, ctx, side, fx, 'titheOwed'),
      },
    });
    // The Coroner’s Lantern: the first rank 7 horror (the highest printed rank: never the highest the horrors field,
    // which would tell you what they hold) you identify in each fight, a copy each, gives back a charge.
    function lanternLook(s, side, fx) {
      const k = n(s, side, 'lanternInquiry'), was = (memoOf(s, side).lanternInquiry || { ids: [] }).ids;
      if (was.length >= k) return;
      const fresh = s.pieces.filter(q => q.owner !== side && isMover(q) && INFO[q.type].rank === 7 && was.indexOf(q.id) < 0 && identified(s, side, q))
        .map(q => q.id).slice(0, k - was.length);
      if (!fresh.length) return;
      fx.memo(side, 'lanternInquiry', { ids: was.concat(fresh) });
      return payCharges(s, side, fx, fresh.length, 'lanternOwed', fresh);
    }
    defineRule({
      id: 'lanternInquiry', seen: 'owner',
      on: {
        afterMove: (s, ctx, side, fx) => s.phase === 'battle' ? lanternLook(s, side, fx) : undefined,
        turnEnd: (s, ctx, side, fx) => s.phase === 'battle' ? lanternLook(s, side, fx) : undefined,
        acted: (s, ctx, side, fx) => s.phase === 'battle' ? lanternLook(s, side, fx) || owedCharges(s, ctx, side, fx, 'lanternOwed') : undefined,
      },
    });

    /* ---------- Batch H: the silence and the closed door ----------
     * The Inkless Contract holds the Asylum's unreadable movement (its mods; js/engine.js viewFor and gateFacts) and
     * shuts every look you could choose to take: the Prodding Rod, a survey, the Runner’s Field Notes, the Missing Courier’s Dispatch, the
     * Jemmy, the Many-Pupilled Glass Eye, the Eyes turned on the horrors and every kept look (js/revisions.js drawable, js/grants.js
     * reconInGrant). What shows of itself (a fight, a rule) still shows. The Barracks Door shuts every fresh piece
     * (js/engine.js enter, js/rules.js kennelOut); its abilities are the run's (js/run.js lendAbilities). */
    const LOOKS = ['prod', 'survey', 'scout', 'dispatch', 'jemmy', 'omniscientEye', 'eyes'];
    Engine.reconBarred = (v, side) => !!(v.mods && v.mods[side] && v.mods[side].contractOfSilence);
    Engine.barAction((v, side, id) => LOOKS.indexOf(id) >= 0 && Engine.reconBarred(v, side));
    Engine.CONTRACT_LOOKS = LOOKS;

    /* ---------- Batch H: the Speaker’s Gavel ----------
     * Its motion (key L, as you arrange): one of three common abilities the run offers (memo.parliament.offers, drawn on
     * the fight's seed, yours alone) cycles; the first stands until you choose. The run lends it as the fight starts
     * (js/run.js lendAbilities): a copy for every three rank 1 and 2 movers fielded, to each it fits. */
    Engine.defineAction({
      id: 'parliamentFools', key: 'L', kind: 'deploy', held: m => !!m.parliamentFools,
      canUse: (v, side) => v.phase === 'deploy' && !!v.mods[side].parliamentFools && !!(v.memo[side] && v.memo[side].parliament && v.memo[side].parliament.offers.length),
      targets: (v, side) => v.memo[side].parliament.offers.slice(),
      apply(s, side, q) { s.memo[side].parliament = Object.assign({}, s.memo[side].parliament, { pick: q }); return true; },
    });
    Engine.PRIVATE_MEMO.push('parliament', 'lent', 'bloodTithe', 'titheOwed', 'lanternInquiry', 'lanternOwed');

    /* ---------- Batch H2: the fallen that rise ----------
     * A permanent soldier is one with a unit (a roster soldier); a copy (the Officers’ Pier Glass’, p.temp) or a piece with no
     * unit never rises by these. Each rises by its own id (js/engine.js enter), so the Barracks Door never shuts it. */
    const permanent = p => !!(p && p.unit && !p.temp && isMover(p));
    const backFree = (s, side) => Engine.entryFree(s, side).filter(q => q.r === Engine.backRow(s, side));
    // The Empty Uniform (the relic audit's rework): the first soldier of yours to fall in each fight (a soldier a copy),
    // by any cause, comes back shown on an empty square of your back row, its abilities kept. With no square, it is owed
    // until your next turn ends (memo.uniformOwed, yours alone) and comes back when a square is free.
    function uniformBack(s, side, fx, id) {
      const sq = backFree(s, side)[0];
      if (!sq) return null;
      fx.enter(side, id, { at: [sq.r, sq.c], revealed: true });
      return { ids: [id], data: { kind: 'back' } };
    }
    defineRule({
      id: 'emptyUniform', seen: 'all', each: 'piece',
      on: {
        killed(s, ctx, side, fx) {
          const p = ctx.piece, m = memoOf(s, side);
          if (!p || p.owner !== side || s.phase !== 'battle' || !permanent(p) || ctx.cause === 'hymn') return;
          if ((m.emptyUniform || 0) >= n(s, side, 'emptyUniform')) return;
          fx.memo(side, 'emptyUniform', (m.emptyUniform || 0) + 1);
          const back = uniformBack(s, side, fx, p.id);
          if (back) return back;
          fx.memo(side, 'uniformOwed', (m.uniformOwed || []).concat([{ id: p.id, until: s.turnCount + 1 }]));
          return { ids: [p.id], data: { kind: 'owed' }, seen: 'owner' };
        },
        afterMove: (s, ctx, side, fx) => uniformLater(s, ctx, side, fx, false),
        turnEnd: (s, ctx, side, fx) => uniformLater(s, ctx, side, fx, true),
      },
    });
    function uniformLater(s, ctx, side, fx, ending) {
      const owed = memoOf(s, side).uniformOwed;
      if (!owed || !owed.length || ctx.side !== side || s.phase !== 'battle') return;
      const left = [], ids = [];
      let room = backFree(s, side);
      for (const o of owed) {
        const p = byId(s, o.id);
        if (!p || p.alive) continue;
        if (room.length) { const sq = room.shift(); fx.enter(side, o.id, { at: [sq.r, sq.c], revealed: true }); ids.push(o.id); }
        else if (!(ending && s.turnCount >= o.until)) left.push(o);
      }
      fx.memo(side, 'uniformOwed', left.length ? left : null);
      if (ids.length) return { ids, data: { kind: 'back' } };
    }
    // The Twice-Signed Certificate: each permanent soldier of yours comes back (shown, on your rows, the back row first) after its first
    // death in each fight, a death a copy, where there is room; a later death is a death.
    defineRule({
      id: 'twoDeaths', seen: 'all', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!permanent(p) || p.owner !== side || s.phase !== 'battle') return;
        const deaths = memoOf(s, side).twoDeaths || {}, was = deaths[p.id] || 0;
        if (was >= n(s, side, 'twoDeaths')) return;
        fx.memo(side, 'twoDeaths', Object.assign({}, deaths, { [p.id]: was + 1 }));
        if (!Engine.entryFree(s, side).length) return;
        fx.enter(side, p.id, { revealed: true });
        return { ids: [p.id], data: { kind: 'back' } };
      } },
    });
    /* The Pawnbroker’s Ticket (key F): once in each fight a copy, give up a soldier of your reserve (the roster's movers not
     * fielded: memo.exchange.roster, yours alone, set by the run) of equal or higher printed rank, for good, and a fallen
     * soldier of yours rises shown on your rows. The run takes the reserve soldier off the roster (js/run.js useAction);
     * the interface asks you to confirm first. Target { at: the fallen piece, give: the reserve unit }. */
    const exchangeRoster = (v, side) => (v.memo && v.memo[side] && v.memo[side].exchange && v.memo[side].exchange.roster) || [];
    Engine.defineAction({
      id: 'cursedExchange', key: 'F', kind: 'free', uses: m => m.cursedExchange || 0,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && (v.uses[side].cursedExchange || 0) > 0 && exchangeRoster(v, side).length > 0 && Engine.entryFree(v, side).length > 0,
      targets(v, side) {
        const out = [], roster = exchangeRoster(v, side);
        for (const p of v.pieces.filter(q => q.owner === side && !q.alive && q.unit && !q.temp && isMover(q)))
          for (const u of roster) if (INFO[u.type].rank >= INFO[p.type].rank) out.push({ at: p.id, give: u.unit });
        return out;
      },
      apply(s, side, t, fx) {
        const m = s.memo[side].exchange;
        fx.enter(side, t.at, { revealed: true });
        fx.spend(side, 'cursedExchange');
        fx.memo(side, 'exchange', Object.assign({}, m, { roster: m.roster.filter(u => u.unit !== t.give), given: (m.given || []).concat([t.give]) }));
        return { rule: 'cursedExchange', ids: [t.at], data: { kind: 'exchange' } };
      },
    });
    defineRule({ id: 'cursedExchange', seen: 'all' });

    /* ---------- Batch H2: chosen as you arrange ----------
     * The Officers’ Pier Glass (key Y) and the Struck-Through Roll (key I): a soldier of yours chosen as you arrange, one a copy
     * (memo.mirrorBattalion / memo.companyOfOne: { ids }, yours alone). The run makes the copy and lends the champion's
     * abilities as the fight starts (js/run.js lendAbilities). The Reliquary of Flesh (key Z): a rank relic you hold laid
     * on the selected soldier, one pair a copy, each relic once (memo.reliquary: { pairs: [{ at, key }], on }, yours
     * alone); from the fight's start that relic counts twice for the soldier and not at all for the rest. */
    function chooser(id, key, pick) {
      const chosen = (v, side) => (v.memo && v.memo[side] && v.memo[side][id] && v.memo[side][id].ids) || [];
      Engine.defineAction({
        id, key, kind: 'deploy', held: m => !!m[id],
        canUse: (v, side) => v.phase === 'deploy' && !!v.mods[side][id],
        targets: (v, side) => v.pieces.filter(q => q.owner === side && q.alive && pick(q, v, side)).map(q => q.id),
        apply(s, side, pid) {
          const was = chosen(s, side), k = copies(s.mods[side], id);
          s.memo[side][id] = { ids: was.indexOf(pid) >= 0 ? was.filter(x => x !== pid) : was.concat([pid]).slice(-k) };
          return true;
        },
      });
      return chosen;
    }
    Engine.mirrorChosen = chooser('mirrorBattalion', 'Y', q => isMover(q) && !q.temp);
    Engine.championsOf = chooser('companyOfOne', 'I', q => isMover(q) && !q.temp);
    // The relics a reliquary may hold: the catalog's rank relics (a growth rule read from the side's count), held.
    const RELIQUARY_KEYS = ['invertedCrown', 'pendulum', 'brokenHierarchy', 'blindGeneral', 'glassCoffin', 'bloodiedCrown', 'crownOfDelirium',
      'lastManStanding', 'coloursOldRegiment', 'ratKingsCrown', 'theWitness', 'emptyCatalogue', 'emptyBarracks'];
    Engine.RELIQUARY_KEYS = RELIQUARY_KEYS;
    const reliquaryOf = (v, side) => (v.memo && v.memo[side] && v.memo[side].reliquary) || { pairs: [] };
    Engine.reliquaryOf = reliquaryOf;
    Engine.reliquaryHeld = (v, side) => RELIQUARY_KEYS.filter(k => (v.mods[side][k] || 0) > 0);
    Engine.defineAction({
      id: 'reliquaryFlesh', key: 'Z', kind: 'deploy', held: m => !!m.reliquaryFlesh,
      canUse: (v, side) => v.phase === 'deploy' && !!v.mods[side].reliquaryFlesh && Engine.reliquaryHeld(v, side).length > 0,
      // { at, key }: key null takes the relic off that soldier.
      targets(v, side) {
        const out = [], keys = Engine.reliquaryHeld(v, side);
        for (const q of v.pieces.filter(x => x.owner === side && x.alive && isMover(x))) { for (const key of keys) out.push({ at: q.id, key }); out.push({ at: q.id, key: null }); }
        return out;
      },
      apply(s, side, t) {
        const k = copies(s.mods[side], 'reliquaryFlesh');
        let pairs = reliquaryOf(s, side).pairs.filter(x => x.at !== t.at && x.key !== t.key);
        if (t.key) pairs = pairs.concat([{ at: t.at, key: t.key }]).slice(-k);
        s.memo[side].reliquary = { pairs, on: false };
        return true;
      },
    });
    defineRule({
      id: 'reliquaryFlesh', seen: 'owner',
      on: { fightStart(s, ctx, side, fx) {
        const pairs = reliquaryOf(s, side).pairs.filter(x => { const q = byId(s, x.at); return q && q.alive && (s.mods[side][x.key] || 0) > 0; });
        if (!pairs.length) return;
        fx.memo(side, 'reliquary', { pairs, on: true });
        return { ids: pairs.map(x => x.at), data: { kind: 'laid', keys: pairs.map(x => x.key) } };
      } },
    });
    // The side's mods for one piece under a reliquary, cached by the side's mods and the pairs: the laid relic's count
    // doubled for its soldier, nothing for the rest.
    const RQ_CACHE = new WeakMap();
    Engine.PIECE_MODS.hook = (s, p, m, rq) => {
      if (!rq.pairs || !rq.pairs.length) return m;
      let c = RQ_CACHE.get(m);
      if (!c || c.pairs !== JSON.stringify(rq.pairs)) RQ_CACHE.set(m, c = { pairs: JSON.stringify(rq.pairs), by: {} });
      const key = rq.pairs.some(x => x.at === p.id) ? p.id : '';
      if (!c.by[key]) {
        const o = Object.assign({}, m);
        for (const x of rq.pairs) o[x.key] = x.at === p.id ? Math.min(Engine.MANY, 2 * (m[x.key] || 0)) : 0;
        c.by[key] = o;
      }
      return c.by[key];
    };
    Engine.PRIVATE_MEMO.push('uniformOwed', 'uniformMark', 'exchange', 'mirrorBattalion', 'companyOfOne', 'reliquary');

    /* ---------- Batch I1: the Kennel's pack in the fight ----------
     * The Breeding Cage: every third different dog of yours to fall in a fight (a dog of the pack, mods.pack: a roster
     * soldier, never a piece the fight made, p.temp) brings a Terrier onto your rows, shown, for that fight only (p.temp,
     * no unit: it never joins the roster), the first a copy in each fight. A dog raised and fallen again counts once.
     * A Terrier it brings is a fresh piece: the Barracks Door shuts it out, as it shuts every reinforcement (the dog
     * still counts). With no empty square on your rows, that third dog brings none. */
    defineRule({
      id: 'breedingCage', seen: 'all', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, pack = s.mods[side] && s.mods[side].pack;
        if (!p || p.owner !== side || s.phase !== 'battle' || !p.unit || p.temp || !Array.isArray(pack) || pack.indexOf(p.type) < 0) return;
        const m = memoOf(s, side).breedingCage || { ids: [], made: 0 };
        if (m.ids.indexOf(p.id) >= 0) return;
        const ids = m.ids.concat([p.id]);
        const due = ids.length % 3 === 0 && m.made < n(s, side, 'breedingCage') && !s.mods[side].doorThatCloses && Engine.entryFree(s, side).length > 0;
        fx.memo(side, 'breedingCage', { ids, made: m.made + (due ? 1 : 0) });
        if (!due) return;
        const id = (side === 'player' ? 'p' : 'e') + 'bc' + m.made;
        fx.enter(side, { type: 'runner', temp: true, id }, { revealed: true });
        return { ids: [id], data: { kind: 'terrier' } };
      } },
    });
    Engine.PRIVATE_MEMO.push('breedingCage');

    /* ---------- Batch I2: the Dig's digging in the fight ----------
     * A square dug out is one Pick and shovel knocked down (the action 'demolish', read as it resolves: 'acted'). Each
     * rule keeps the squares it has counted (memo, yours alone), so a square raised again and dug out again counts once:
     * the same obstacle rebuilt is never a new one. The Surveyor's Journal and the Archaeologist’s Monograph read the run's
     * buried finds (js/run.js digAt, endFight), which no side's view holds. */
    const dugSquare = (ctx, side) => ctx && ctx.side === side && ctx.action === 'demolish' && ctx.target ? [ctx.target.r, ctx.target.c] : null;
    const counted = (list, at) => (list || []).some(x => x[0] === at[0] && x[1] === at[1]);
    // The Bricked-Up Tin Trunk's rule, held by the Navvy's Pick since the relic audit (docs/RELIC_AUDIT.md): every different
    // square dug out in each fight pays 8 silver a copy, with no count of the fight.
    defineRule({
      id: 'buriedHoard', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        const at = dugSquare(ctx, side), m = memoOf(s, side).buriedHoard || { sq: [] };
        if (!at || s.phase !== 'battle' || counted(m.sq, at)) return;
        fx.memo(side, 'buriedHoard', { sq: m.sq.concat([at]) });
        return { ids: [ctx.target.by], data: { silver: Math.min(Engine.MANY, 8 * n(s, side, 'buriedHoard')), at } };
      } },
    });
    // The Navvy’s Pick (the relic audit's rework): every second square dug out (the second, the fourth…) gives back a use
    // of Pick and shovel a copy, never past what the fight gave (the one just spent is always there to give back).
    defineRule({
      id: 'endlessPick', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        const at = dugSquare(ctx, side), m = memoOf(s, side).endlessPick || { sq: [] };
        if (!at || s.phase !== 'battle') return;
        const sq = m.sq.concat([at]);
        fx.memo(side, 'endlessPick', { sq });
        if (sq.length % 2) return;
        const A = Engine.ACTIONS.demolish, full = Math.max(0, (A && A.uses(s.mods[side], s, side)) || 0);
        const gap = full - ((s.uses[side] && s.uses[side].demolish) || 0), k = Math.min(gap, n(s, side, 'endlessPick'));
        if (k <= 0) return;
        fx.gain(side, 'demolish', k);
        return { ids: [ctx.target.by], data: { kind: 'given', n: k } };
      } },
    });
    /* The Pencilled Plan: each of the first two squares dug out in each fight, a copy, keeps a move of the earth (memo, yours
     * alone): on any later turn of yours, for nothing (no move, no action of the turn's), a shelf of the middle rows moves
     * to an empty square of the middle rows, as Laying the walls moves one at placement. Never an Eye, a barricade, a
     * burrow's mouth or flood; never onto a piece, a mouth once cut or flood; never so the board is cut in two or either
     * side is left nothing to do (Engine.barricadeOk). The shelf in its new place is in plain sight. Target { from, to }. */
    const earthOf = (v, side) => (v.memo && v.memo[side] && v.memo[side].movingEarth) || { n: 0, banked: 0 };
    defineRule({
      id: 'movingEarth', seen: 'all',
      on: { acted(s, ctx, side, fx) {
        const at = dugSquare(ctx, side), m = earthOf(s, side);
        if (!at || s.phase !== 'battle' || m.n >= 2 * n(s, side, 'movingEarth')) return;
        fx.memo(side, 'movingEarth', { n: m.n + 1, banked: m.banked + 1 });
        return { ids: [ctx.target.by], data: { kind: 'kept' }, seen: 'owner' };
      } },
    });
    const midEarth = (v, r) => r >= v.deployRows && r < v.rows - v.deployRows;
    const onList = (list, r, c) => (list || []).some(x => x[0] === r && x[1] === c);
    Engine.defineAction({
      id: 'movingEarth', key: 'V', kind: 'free', held: m => !!m.movingEarth,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && earthOf(v, side).banked > 0,
      targets(v, side) {
        const from = [], to = [], bars = Engine.barricades(v), out = [];
        for (let r = 0; r < v.rows; r++) for (let c = 0; c < v.cols; c++) {
          if (!midEarth(v, r) || onList(v.eyes, r, c) || onList(v.burrow, r, c) || (Engine.poolAt && Engine.poolAt(v, r, c))) continue;
          if (Engine.isLake(v, r, c)) { if (!onList(bars, r, c)) from.push([r, c]); }
          else if (!Engine.pieceAt(v, r, c)) to.push([r, c]);
        }
        for (const f of from) {
          const grid = v.lakeGrid.slice();
          grid[f[0] * v.cols + f[1]] = 0;
          const w = Object.assign({}, v, { lakeGrid: grid });
          for (const t of to) if (Engine.barricadeOk(w, side, t[0], t[1])) out.push({ from: f, to: t });
        }
        return out;
      },
      apply(s, side, t, fx) {
        const m = earthOf(s, side);
        fx.terrain(t.from[0], t.from[1], 0);
        fx.terrain(t.to[0], t.to[1], 1);
        fx.memo(side, 'movingEarth', { n: m.n, banked: m.banked - 1 });
        return { ids: [], data: { kind: 'moved', from: t.from.slice(), to: t.to.slice() } };
      },
    });
    Engine.earthOf = earthOf;
    Engine.PRIVATE_MEMO.push('buriedHoard', 'endlessPick', 'movingEarth');
    /* ---------- Batch I3: the Burglars' crew in the fight ----------
     * The Boston Calling Card: the first attack of yours in each fight (a copy each) that wins as a backstab or made in a
     * disguise gives a disguise back (memo, yours alone). It is put on in the fight, free of the turn: a hidden soldier of
     * yours that moves, wears no face and was never bought, takes a face the army could show (Engine.canMask's count: no
     * more of a rank than the army holds; never the Volume or its own rank; never a piece a rule will not let wear one).
     * A face is that of a soldier that moves, and, where faces do not hold (masksHold), one that could have moved as the
     * piece has. The horrors see the face as they see every face; what they knew of the piece stays theirs. */
    const FACES = TYPES.filter(t => INFO[t] && INFO[t].mover).sort((a, b) => INFO[b].rank - INFO[a].rank || (a < b ? -1 : 1));
    const cardOf = (s, side) => memoOf(s, side).bostonCallingCard || { got: 0, faces: 0 };
    defineRule({
      id: 'bostonCallingCard', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !p || p.owner !== side || p.borrowed || ctx.attackResult !== 'attacker' || !(ctx.backstab || ctx.wasMask)) return;
        const m = cardOf(s, side);
        if (m.got >= n(s, side, 'bostonCallingCard')) return;
        fx.memo(side, 'bostonCallingCard', { got: m.got + 1, faces: m.faces + 1 });
        return { ids: [p.id], data: { kind: 'card' } };
      } },
    });
    function faceTargets(v, side) {
      const out = [], m = v.mods[side] || {};
      const pieces = v.pieces.filter(q => q.owner === side && q.alive && q.r >= 0 && !q.piled && !q.revealed && !q.mask && !q.borrowed && isMover(q))
        .sort((a, b) => (a.id < b.id ? -1 : 1));
      for (const p of pieces) {
        if (Engine.unmaskable(v, p)) continue;
        for (const t of FACES) {
          if (t === p.type || !(v.armies[side][t] > 0) || Engine.maskRoom(v, p, t) <= 0) continue;
          if (!m.masksHold && (p.far || 0) > Engine.stepReach(m, t)) continue;
          out.push({ at: p.id, face: t });
        }
      }
      return out;
    }
    Engine.callingCardFaces = (v, side) => cardOf(v, side).faces;
    Engine.defineAction({
      id: 'bostonCallingCard', key: 'C', kind: 'free', held: m => !!m.bostonCallingCard,
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].bostonCallingCard && cardOf(v, side).faces > 0 && faceTargets(v, side).length > 0,
      // { at: your hidden soldier, face: the rank it will show }
      targets: faceTargets,
      apply(s, side, t, fx) {
        const m = cardOf(s, side);
        if (!(m.faces > 0)) return false;
        fx.mask(t.at, t.face);
        fx.memo(side, 'bostonCallingCard', Object.assign({}, m, { faces: m.faces - 1 }));
        return { rule: 'bostonCallingCard', ids: [t.at], data: { kind: 'face', face: t.face } };
      },
    });
    /* The Crooked Purse (the relic audit's rework): every horror destroyed by a horror you bribed pays back half that
     * bribe's price, a copy each (memo.bribes, by the bought piece: written by the run as the bribe is paid, yours
     * alone); no limit a fight. A bribe the run did not pay for (none recorded) gives nothing back. */
    defineRule({
      id: 'crookedPurse', seen: 'owner', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const k = ctx.killer, v = ctx.piece, m = memoOf(s, side);
        if (!k || !v || k.owner !== side || !k.borrowed || v.owner === side) return;
        const paid = (m.bribes && m.bribes[k.id]) || 0;
        if (!(paid > 0)) return;
        fx.memo(side, 'crookedPurse', (m.crookedPurse || 0) + 1);
        return { ids: [k.id], data: { kind: 'refund', silver: Math.floor(paid / 2) * n(s, side, 'crookedPurse') } };
      } },
    });
    /* The Stolen Signet: the first assassinations in each fight (a copy each) of a horror already shown (an assassin
     * of the roster, never a copy or a bought piece, attacks a shown horror above rank 1 and wins: the Red Fuse's
     * assassination), of a horror holding an ability, are written down (memo, yours alone): the assassin and that
     * horror's abilities, which its fight has just made public. When the fight is won the run offers the assassin one of
     * them it can learn, for good (js/run.js catalogDevelop). */
    defineRule({
      id: 'stolenInheritance', seen: 'owner',
      on: { afterMove(s, ctx, side, fx) {
        const p = ctx.mover;
        if (ctx.side !== side || !p || p.owner !== side || p.type !== 'assassin' || !p.unit || p.temp || p.borrowed) return;
        if (ctx.attackResult !== 'attacker' || !ctx.defWasRevealed || !(INFO[ctx.defeated] && INFO[ctx.defeated].rank > 1)) return;
        const foe = byId(s, ctx.defenderId), qs = foe ? [...new Set(foe.quirks || [])] : [];
        const list = memoOf(s, side).stolenInheritance || [];
        if (!qs.length || list.length >= n(s, side, 'stolenInheritance')) return;
        fx.memo(side, 'stolenInheritance', list.concat([{ unit: p.unit, quirks: qs }]));
        return { ids: [p.id], data: { kind: 'stolen' } };
      } },
    });
    Engine.PRIVATE_MEMO.push('bostonCallingCard', 'crookedPurse', 'bribes', 'stolenInheritance');

    /* ---------- Batch I4: the Order of the Quiet Tide ----------
     * A use of Raise given back (the Inked Tide Chart, the Drowned Rosary) is one spent: never past what the fight gave
     * (mods.raise, as the Garrison Collection Plate’s charges); with none spent it is owed (the rule's memo, yours alone) and comes back as
     * the next Raise is used. A horror "drowned" is one that stepped onto a flood of yours (killed, cause 'tide'). */
    const raiseGap = (s, side) => Math.max(0, ((s.mods[side] && s.mods[side].raise) || 0) - ((s.uses[side] && s.uses[side].raise) || 0));
    function raiseBack(s, side, fx, k, owedKey) {
      const given = Math.min(k, raiseGap(s, side)), owed = k - given;
      if (given) fx.gain(side, 'raise', given);
      if (owed) fx.memo(side, owedKey, (memoOf(s, side)[owedKey] || 0) + owed);
      return { given, owed };
    }
    function raiseOwed(s, ctx, side, fx, owedKey) {
      if (ctx.side !== side || ctx.action !== 'raise' || s.phase !== 'battle') return;
      const owed = memoOf(s, side)[owedKey] || 0, given = Math.min(owed, raiseGap(s, side));
      if (!given) return;
      fx.gain(side, 'raise', given);
      fx.memo(side, owedKey, owed - given || null);
      return { ids: [], data: { kind: 'given', n: given, owed: owed - given } };
    }
    const drownedHorror = (s, ctx, side) => s.phase === 'battle' && ctx.cause === 'tide' && !!ctx.piece && ctx.piece.owner !== side;
    /* The Salt-Stained Altar: a soldier given up is one of yours you give by your own act: the one the Hymn sings away,
     * or a Martyr of yours that falls in an attack it made (never an ordinary fall). The first of them in each fight, a
     * copy each, banks a halving for the next rite read (memo.saltAltar.n; the run halves the rite and counts what it
     * spent: js/run.js riteCost). */
    defineRule({
      id: 'saltAltar', seen: 'owner',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece;
        if (!p || p.owner !== side || s.phase !== 'battle' || p.temp) return;
        const why = ctx.cause === 'hymn' ? 'hymn' : p.type === 'martyr' && ctx.cause === 'fight' && ctx.attacked === false ? 'martyr' : null;
        if (!why) return;
        const m = memoOf(s, side).saltAltar || { n: 0 };
        if (m.n >= n(s, side, 'saltAltar')) return;
        fx.memo(side, 'saltAltar', { n: m.n + 1 });
        return { ids: [p.id], data: { kind: why } };
      } },
    });
    // The Inked Tide Chart's rule, held by the Drowned Rosary since the relic audit (docs/RELIC_AUDIT.md): every horror
    // drowned in your flood gives back a use of Raise a copy.
    defineRule({
      id: 'blackEstuary', seen: 'owner',
      on: {
        killed(s, ctx, side, fx) {
          if (!drownedHorror(s, ctx, side)) return;
          const was = memoOf(s, side).blackEstuary || 0, k = n(s, side, 'blackEstuary');
          fx.memo(side, 'blackEstuary', was + 1);
          const r = raiseBack(s, side, fx, k, 'estuaryOwed');
          return { ids: [ctx.piece.id], data: { kind: r.given ? 'given' : 'owed', n: k } };
        },
        acted: (s, ctx, side, fx) => raiseOwed(s, ctx, side, fx, 'estuaryOwed'),
      },
    });
    /* The rising rules (the Drowned Rosary, the Seawater Gospel) read every soldier of yours that stands up again by
     * its id (Engine's rises hook: the Raise, the Drowned, the Twice-Signed Certificate, the Pawnbroker’s Ticket ...). The hook runs inside
     * the rising, with no effects of its own, so what it does is done there (as the Borrowed Uniform's mark is) and told
     * after the move, action or turn's end that raised (memo.orderNews, yours alone). */
    const orderNews = (s, side, item) => { const m = s.memo[side] || (s.memo[side] = {}); m.orderNews = (m.orderNews || []).concat([item]); };
    function tellNews(s, side, fx, rule) {
      const all = memoOf(s, side).orderNews || [], mine = all.filter(x => x.rule === rule);
      if (!mine.length) return;
      const rest = all.filter(x => x.rule !== rule);
      fx.memo(side, 'orderNews', rest.length ? rest : null);
      return mine.map(x => ({ ids: x.ids, data: x.data }));
    }
    const newsOn = rule => ({
      afterMove: (s, ctx, side, fx) => tellNews(s, side, fx, rule),
      turnEnd: (s, ctx, side, fx) => tellNews(s, side, fx, rule),
    });
    /* The Drowned Rosary (the relic audit's rework): every second soldier of yours to rise in a fight (the second, the
     * fourth…) gives back a use of Raise a copy (or owes it). A soldier raised again counts again. Two risings give back
     * at most one Raise a copy, so no raising pays for itself without end. */
    defineRule({
      id: 'drownedRosary', seen: 'owner',
      rises(s, p) {
        if (!isMover(p) || p.temp || s.phase !== 'battle') return;
        const side = p.owner, m = s.memo[side] || (s.memo[side] = {});
        const r = Object.assign({ risen: 0, paid: 0 }, m.drownedRosary);
        r.risen++;
        if (r.risen % 2 === 0) {
          const k = n(s, side, 'drownedRosary');
          r.paid += k;
          const now = Math.max(0, Math.min(k, raiseGap(s, side)));
          if (now) {
            s.uses[side].raise = (s.uses[side].raise || 0) + now;
            orderNews(s, side, { rule: 'drownedRosary', ids: [p.id], data: { kind: 'given', n: now } });
          }
          if (k > now) {
            m.rosaryOwed = (m.rosaryOwed || 0) + k - now;
            orderNews(s, side, { rule: 'drownedRosary', ids: [p.id], data: { kind: 'owed', n: k - now } });
          }
        }
        m.drownedRosary = r;
      },
      on: Object.assign(newsOn('drownedRosary'), {
        acted(s, ctx, side, fx) {
          const told = tellNews(s, side, fx, 'drownedRosary') || [];
          const paid = raiseOwed(s, ctx, side, fx, 'rosaryOwed');
          return told.concat(paid ? [paid] : []);
        },
      }),
    });
    /* The Seawater Gospel: the first rising of each roster soldier of yours in a fight gives it, for that fight, a
     * mutation it does not hold (drawn on the rules' dice; its piece's abilities, never its unit's). A clash it then
     * wins marks it (memo.returned, yours alone); the run makes the mutation its own if it stands at the end of a won
     * fight, the first `copies` of them (js/run.js returnedAfterFight). Until then it is the fight's only: no relic that
     * reads a mutation taken counts it. */
    defineRule({
      id: 'gospelReturned', seen: 'owner',
      rises(s, p) {
        if (!isMover(p) || p.temp || !p.unit || s.phase !== 'battle' || !Engine.MUTATION_IDS) return;
        const side = p.owner, m = s.memo[side] || (s.memo[side] = {}), was = m.returned || {};
        if (was[p.id]) return;
        const open = Engine.MUTATION_IDS.filter(q => (p.quirks || []).indexOf(q) < 0 && (!Engine.quirkFits || Engine.quirkFits(q, p.type)));
        const q = open.length ? open[Math.floor(Engine.ruleRand(s) * open.length)] : null;
        if (q) p.quirks = (p.quirks || []).concat([q]);
        m.returned = Object.assign({}, was, { [p.id]: { q, won: 0 } });
        if (q) orderNews(s, side, { rule: 'gospelReturned', ids: [p.id], data: { kind: 'mutated', q } });
      },
      on: Object.assign(newsOn('gospelReturned'), {
        acted: (s, ctx, side, fx) => tellNews(s, side, fx, 'gospelReturned'),
        attackResolved(s, ctx, side, fx) {
          const c = clashOf(ctx, side);
          if (!c || !c.won || ctx.result === 'withdrew') return;
          const was = memoOf(s, side).returned || {}, r = was[c.me.id];
          if (!r || !r.q || r.won) return;
          fx.memo(side, 'returned', Object.assign({}, was, { [c.me.id]: Object.assign({}, r, { won: 1 }) }));
        },
      }),
    });
    /* The Many-Named Anatomy Chart: the Hymn already gives the one that stays both pieces' abilities (js/rules.js hymn); under the
     * Flesh the one sung away takes, for the fight, every ability the other held that it lacks, those it can hold
     * (Engine.quirkFits): raised again, it holds both. What the Anatomy Chart lends (memo.fleshOfMany, by piece, yours alone) is
     * never sung on: a later Hymn takes back from the one that stays the lent copies the base carried in, never lends
     * them again, and replaces the vessel's earlier lending rather than adding to it, so the same two sung again stay
     * as they were and no ability grows from Hymn to Hymn. */
    const minus = (list, out) => { const r = list.slice(); for (const x of out) { const i = r.indexOf(x); if (i >= 0) r.splice(i, 1); } return r; };
    defineRule({
      id: 'fleshOfMany', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        if (ctx.side !== side || ctx.action !== 'hymn' || !ctx.target || s.phase !== 'battle') return;
        const a = byId(s, ctx.target.by), b = byId(s, ctx.target.at);
        if (!a || !b || !a.alive || b.alive) return;
        const lent = memoOf(s, side).fleshOfMany || {};
        const back = lent[b.id] || [], bOwn = minus(b.quirks || [], back);
        // What the one that stays held before the Hymn (its abilities less the vessel's, just carried in), less what the
        // Flesh lent it, less what the vessel holds of its own: the vessel takes what it lacks.
        const give = minus(minus(minus(a.quirks || [], b.quirks || []), lent[a.id] || []), bOwn).filter(q => !Engine.quirkFits || Engine.quirkFits(q, b.type));
        if (!give.length && !back.length) return;
        fx.lend(b.id, give, back);
        if (back.length) fx.lend(a.id, [], back);
        fx.memo(side, 'fleshOfMany', Object.assign({}, lent, { [b.id]: give }));
        if (give.length) return { ids: [a.id, b.id], data: { kind: 'joined', n: give.length } };
      } },
    });
    /* The Breakwater Crown: each different horror drowned in your flood floods the empty squares within `copies` of where
     * it went under (orthogonal steps; legal ground only: no water, piece, flood or Eye). A flood it makes is an
     * ordinary flood of yours; it spreads again only by a new horror drowned. */
    defineRule({
      id: 'drownedKingdom', seen: 'all',
      on: { killed(s, ctx, side, fx) {
        if (!drownedHorror(s, ctx, side) || !fx.pool) return;
        const p = ctx.piece, was = memoOf(s, side).drownedKingdom || [];
        if (was.indexOf(p.id) >= 0) return;
        fx.memo(side, 'drownedKingdom', was.concat([p.id]));
        const at = ctx.to || [p.r, p.c], k = Math.min(n(s, side, 'drownedKingdom'), s.rows + s.cols), ring = [];
        for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
          const d = Math.abs(r - at[0]) + Math.abs(c - at[1]);
          if (d < 1 || d > k || Engine.isLake(s, r, c) || Engine.pieceAt(s, r, c) || Engine.poolAt(s, r, c)) continue;
          if ((s.eyes || []).some(([er, ec]) => er === r && ec === c)) continue;
          ring.push([r, c]);
        }
        if (!ring.length) return;
        for (const [r, c] of ring) fx.pool(r, c);
        return { ids: [p.id], data: { kind: 'flooded', at: ring } };
      } },
    });
    Engine.PRIVATE_MEMO.push('saltAltar', 'blackEstuary', 'estuaryOwed', 'drownedRosary', 'rosaryOwed', 'orderNews', 'returned', 'fleshOfMany');

    /* ---------- Batch I5: the Alienist's Asylum ----------
     * The Restraint and the Night Nurse’s Report strap a horror down by one hand (js/rules.js Engine.restrainOne). The
     * Unfinished Casebook reads either inside the action itself, so the horrors it shows are known when the action is
     * read (Clinical Insight, js/expansions.js, and every rule that counts identifications). */
    // The Unfinished Casebook: the first horror restrained in each fight (the first n, a copy each) shows the two hidden
    // horror movers nearest it (nearest first, ties by the rules' own dice: nearestHidden, as the Slinger’s Pebble’s).
    function casebook(s, side, held, fx, action) {
      const k = n(s, side, 'unfinishedCasebook'), used = memoOf(s, side).casebook || 0;
      if (!k || used >= k || !held.length) return null;
      const take = held.slice(0, k - used), ids = [];
      fx.memo(side, 'casebook', used + take.length);
      for (const id of take) {
        const h = byId(s, id);
        if (h) for (const x of nearestHidden(s, side, [h.r, h.c], 2, fx, fx.pending())) ids.push(x);
      }
      if (ids.length) fx.memo(side, 'casebookShown', { turn: s.turnCount, action });
      return { rule: 'unfinishedCasebook', ids: take.concat(ids), data: { kind: 'shown', n: ids.length } };
    }
    Engine.casebookRead = (s, side, action) => { const m = memoOf(s, side).casebookShown; return !!(m && m.turn === s.turnCount && m.action === action); };
    defineRule({ id: 'unfinishedCasebook', seen: 'all' });
    {
      const R0 = Engine.ACTIONS.restraint, apply0 = R0.apply;
      R0.apply = function (s, side, id, fx) {
        const out = apply0.call(this, s, side, id, fx);
        if (!out) return out;
        const cb = casebook(s, side, [id], fx, 'restraint');
        return cb ? [out, cb] : out;
      };
    }
    /* The Night Nurse’s Report (key W): under half your sanity, the first use in each fight a copy (a counted action, as
     * the Pawnbroker’s Ticket is), 6 sanity (the run's price, js/run.js useAction) restrains every shown horror that moves
     * with two or more of your movers beside it, not one already held: each as the Restraint would, for as long. It is
     * one action: Compulsion (read on the Restraint and the Seize) gives nothing for it. */
    const delusionTargets = (v, side) => v.pieces.filter(q => q.owner !== side && q.alive && q.revealed && isMover(q) && !Engine.heldNow(v, q) &&
      Engine.DIRS.filter(([dr, dc]) => { const x = Engine.inBounds(v, q.r + dr, q.c + dc) && Engine.pieceAt(v, q.r + dr, q.c + dc); return !!(x && x.owner === side && x.alive && isMover(x)); }).length >= 2)
      .map(q => q.id).sort();
    Engine.delusionTargets = delusionTargets;
    Engine.defineAction({
      id: 'collectiveDelusion', key: 'W', kind: 'free', uses: m => copies(m, 'collectiveDelusion'),
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && Engine.mindLow(v) && (v.uses[side].collectiveDelusion || 0) > 0 && delusionTargets(v, side).length > 0,
      targets: () => [null],
      apply(s, side, t, fx) {
        const ids = delusionTargets(s, side);
        if (!ids.length) return false;
        const records = {};
        for (const id of ids) Engine.restrainOne(s, side, id, fx, records);
        fx.spend(side, 'collectiveDelusion');
        const out = [{ rule: 'collectiveDelusion', ids, data: { kind: 'restrained', n: ids.length, losses: Engine.RESTRAINT_LOSSES } }];
        const cb = casebook(s, side, ids, fx, 'collectiveDelusion');
        return cb ? out.concat([cb]) : out;
      },
    });
    defineRule({ id: 'collectiveDelusion', seen: 'all' });
    // The Doctor's Thesis: every two horrors newly identified (a horror counted once) write 2 sanity of credit a copy (the
    // memo, yours alone); the run takes it off the next manipulation it charges (the Seize, Committal, the Night Nurse’s Report) and
    // spends what it takes (js/run.js thesisTake).
    defineRule({
      id: 'doctorsThesis', seen: 'owner',
      on: onIdent((s, side, fx) => {
        const k = n(s, side, 'doctorsThesis'), fresh = k ? freshIds(s, side, 'doctorsThesis') : [];
        if (!fresh.length) return;
        const old = memoOf(s, side).doctorsThesis || { ids: [], credit: 0 };
        const ids = old.ids.concat(fresh), pairs = Math.floor(ids.length / 2) - Math.floor(old.ids.length / 2);
        const credit = Math.min(Engine.MANY, (old.credit || 0) + 2 * k * pairs);
        fx.memo(side, 'doctorsThesis', { ids, credit });
        if (pairs) return { ids: [], data: { kind: 'credit', credit } };
      }),
    });
    // The Clawed Case File: a former horror of yours (a soldier admitted for good: memo.reversal.former, its units,
    // written by the run as the fight starts) restores 3 sanity a copy at its first kill in each fight; every kill it
    // makes is counted (memo.reversal.kills) for the run's development after the fight (js/run.js catalogAfterFight).
    defineRule({
      id: 'reversalDiagnosis', seen: 'owner',
      on: { killed(s, ctx, side, fx) {
        const k = ctx.killer, p = ctx.piece, m = memoOf(s, side).reversal;
        if (!k || k.owner !== side || !p || p.owner === side || s.phase !== 'battle' || !m || !k.unit || (m.former || []).indexOf(k.unit) < 0) return;
        const was = (m.kills && m.kills[k.id]) || 0;
        fx.memo(side, 'reversal', Object.assign({}, m, { kills: Object.assign({}, m.kills, { [k.id]: was + 1 }) }));
        if (!was) return { ids: [k.id], data: { kind: 'first', sanity: Math.min(Engine.MANY, 3 * n(s, side, 'reversalDiagnosis')) } };
      } },
    });
    Engine.PRIVATE_MEMO.push('casebook', 'casebookShown', 'doctorsThesis', 'reversal');

    /* ---------- The evolutions, part E1 ----------
     * Branches of four base relics (Content.EVOLUTIONS), each played only while its base is held (a branch is dealt only
     * then, and the rules below read the base's own trigger). A branch's copies scale it; the base's copies keep scaling the
     * base, so nothing counts twice. The Draft Wheel’s branches live in its own rule (js/rules.js) and the Engineer’s
     * Wheeled Gabion in the Kit's action (fortify), since they change what those do. */
    // A draw-back of yours from your own attack, the Mercy Ledger's trigger (js/run.js pays the Ledger's sanity).
    const drewBack = (ctx, side) => { const p = ctx.attacker; return p && p.owner === side && ctx.result === 'withdrew' && isMover(p) && p.alive ? p : null; };
    // The Book of Pardons: each soldier's first draw-back in a fight restores 1 sanity a copy, and is written down (memo,
    // yours alone) for the run: a soldier written down in two fights learns an ability (js/run.js catalogAfterFight).
    defineRule({
      id: 'bookOfPardons', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = drewBack(ctx, side);
        if (!p) return;
        const was = memoOf(s, side).bookOfPardons || {};
        if (was[p.id]) return;
        fx.memo(side, 'bookOfPardons', Object.assign({}, was, { [p.id]: 1 }));
        return { ids: [p.id], data: { kind: 'sanity', sanity: n(s, side, 'bookOfPardons') } };
      } },
    });
    // The Book of Cowards: each soldier's first draw-back in a fight makes it fight two ranks higher a copy for the rest of
    // the fight (combatMark.cowardsBook, its own).
    defineRule({
      id: 'bookOfCowards', seen: 'owner', mark: { key: 'cowardsBook', when: 'any' },
      on: { attackResolved(s, ctx, side, fx) {
        const p = drewBack(ctx, side);
        if (!p || (p.combatMark && p.combatMark.cowardsBook)) return;
        const ranks = 2 * n(s, side, 'bookOfCowards');
        fx.combatMark(p.id, { cowardsBook: ranks });
        return { ids: [p.id], data: { ranks } };
      } },
    });
    // The Gamekeeper’s Tripwire’s trigger: a trap of yours destroys a horror that attacked it (js/rules.js tripwire), with the Gamekeeper’s Tripwire held.
    function trapKill(s, ctx, side) {
      const p = ctx.piece, k = ctx.killer;
      if (!p || p.owner === side || !k || k.owner !== side || k.type !== 'mine' || ctx.attacked || !ctx.from) return null;
      return copies(s.mods[side], 'tripwire') ? { p, k } : null;
    }
    // The Listening Wire: the two hidden horror movers a copy nearest the square the horror attacked from are shown.
    defineRule({
      id: 'listeningWire', seen: 'all',
      on: { killed(s, ctx, side, fx) {
        const t = trapKill(s, ctx, side);
        if (!t) return;
        const ids = nearestHidden(s, side, ctx.from, 2 * n(s, side, 'listeningWire'), fx, fx.pending().concat([t.p.id]));
        if (ids.length) return { ids: [t.k.id].concat(ids), data: { n: ids.length } };
      } },
    });
    // The Wireman's Purse: 8 silver a copy for each such kill.
    defineRule({
      id: 'wiremansPurse', seen: 'owner',
      on: { killed(s, ctx, side) {
        const t = trapKill(s, ctx, side);
        if (t) return { ids: [t.k.id], data: { silver: 8 * n(s, side, 'wiremansPurse') } };
      } },
    });
    // The Spare Slips and the Picked Slips: their entries, written by the Draft Wheel (js/rules.js).
    defineRule({ id: 'peoplesMuster', seen: 'all' });
    defineRule({ id: 'chosenMuster', seen: 'owner' });
    // The Engineer’s Iron Mantlet: a soldier of yours attacked while beside a barricade your Kit raised (memo.fortify.raised, still
    // standing; public) fights two ranks higher a copy.
    defineRule({
      id: 'ironBastion', seen: 'all',
      growth(s, p, foe, offense, mods, type, hyp) {
        if (offense || !rankOfType(type || p.type)) return 0;
        const [r, c] = (hyp && hyp.defAt) || [p.r, p.c];
        const m = s.memo && s.memo[p.owner] && s.memo[p.owner].fortify;
        const near = ((m && m.raised) || []).some(([br, bc]) => Math.abs(br - r) + Math.abs(bc - c) === 1 && Engine.isLake(s, br, bc));
        return near ? 2 * nOf(mods, 'ironBastion') : 0;
      },
    });
    Engine.PRIVATE_MEMO.push('bookOfPardons', 'chosenMuster');

    /* ---------- Batch I6: the Machinist's Works ----------
     * A machine "restored" is one the Overhaul (the Works' signature, key G) stands up again: the acted event names it.
     * Its steam is the engine's (Engine.steamCap): a machine that is no engine has none to keep. */
    const restoredBy = (s, ctx, side) => {
      if (ctx.side !== side || ctx.action !== 'overhaul' || s.phase !== 'battle') return null;
      const p = byId(s, ctx.target);
      return p && p.alive && p.owner === side ? p : null;
    };
    const engineOf = (s, p) => !!(p && Engine.isEngine(s.mods[p.owner], p.type, p.quirks));
    /* The Salvager's Patent: a machine restored begins with a steam a copy (an engine; up to full), and its first kill
     * in each fight gives two parts a copy, which the run adds as the fight is won (js/run.js; memo.salvagersPatent,
     * yours alone). */
    defineRule({
      id: 'salvagersPatent', seen: 'owner',
      on: {
        acted(s, ctx, side, fx) {
          const p = restoredBy(s, ctx, side);
          if (!p) return;
          const m = memoOf(s, side).salvagersPatent || { restored: [], paid: [], parts: 0 };
          if (m.restored.indexOf(p.id) < 0) fx.memo(side, 'salvagersPatent', Object.assign({}, m, { restored: m.restored.concat([p.id]) }));
          if (!engineOf(s, p)) return;
          const want = Math.min(Engine.steamCap(s, p), n(s, side, 'salvagersPatent'));
          if ((p.steam || 0) >= want) return;
          fx.steam(p.id, want);
          return { ids: [p.id], data: { kind: 'steam', n: want } };
        },
        killed(s, ctx, side, fx) {
          const k = ctx.killer, p = ctx.piece;
          if (!k || !p || k.owner !== side || p.owner === side || s.phase !== 'battle') return;
          const m = memoOf(s, side).salvagersPatent;
          if (!m || m.restored.indexOf(k.id) < 0 || m.paid.indexOf(k.id) >= 0) return;
          const parts = 2 * n(s, side, 'salvagersPatent');
          fx.memo(side, 'salvagersPatent', Object.assign({}, m, { paid: m.paid.concat([k.id]), parts: Math.min(Engine.MANY, (m.parts || 0) + parts) }));
          return { ids: [k.id], data: { kind: 'parts', parts } };
        },
      },
    });
    /* The Coupling Pin: the train's lead engine (memo.train's first) wins an attack; each engine behind it with room
     * takes one steam. Once a winning attack; each engine takes at most a steam a copy in each turn of yours
     * (memo.couplingPin, yours alone). A steam given is no attack and no move: nothing it gives gives again. */
    defineRule({
      id: 'couplingPin', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const lead = ctx.attacker, ids = trainOf(s, side);
        if (ctx.side !== side || !lead || !ids || ids[0] !== lead.id || (ctx.result !== 'attacker' && ctx.result !== 'capture') || s.phase !== 'battle') return;
        const k = n(s, side, 'couplingPin'), m = memoOf(s, side).couplingPin;
        const got = Object.assign({}, m && m.turn === s.turnCount ? m.got : {}), out = [];
        for (const id of ids.slice(1)) {
          const q = byId(s, id);
          if (!q || !q.alive || q.r < 0 || !engineOf(s, q) || (got[id] || 0) >= k || (q.steam || 0) >= Engine.steamCap(s, q)) continue;
          fx.steam(id, (q.steam || 0) + 1);
          got[id] = (got[id] || 0) + 1;
          out.push(id);
        }
        if (!out.length) return;
        fx.memo(side, 'couplingPin', { turn: s.turnCount, got });
        return { ids: out, data: { kind: 'steam', n: out.length } };
      } },
    });
    /* The Patent Drawing of a Man: a machine restored takes, for the fight, a fitting it does not hold and can (the
     * Workshop's: armour, gears, plating, a boiler for a machine that is no engine; the steam fittings for an engine;
     * a flagged fitting only while its flag is on), drawn on the rules' dice; the first restoration of each machine in
     * each fight a copy (memo.patentImmortality, yours alone). It is the piece's for the fight (fx.lend), never the
     * soldier's: nothing it gives outlasts the fight or counts as learned. */
    const PATENT_PLAIN = ['steady', 'quick', 'iron'];
    const PATENT_STEAM = ['condenser', 'steamTransmission', 'flywheel', 'boilerAttachment', 'pressureChamber', 'reinforcedPiston', 'counterweight', 'emergencyValve', 'auxiliaryDrive', 'salvageArm', 'synchronizedGears'];
    Engine.patentFittings = (s, p) => {
      const m = s.mods[p.owner] || {}, eng = engineOf(s, p);
      const pool = PATENT_PLAIN.concat(eng ? PATENT_STEAM : ['boiler']);
      return pool.filter(q => {
        const xf = Engine.flaggedQuirk(q);
        return (!xf || m[xf]) && Engine.quirkFits && Engine.quirkFits(q, p.type) && !(p.quirks || []).includes(q);
      });
    };
    defineRule({
      id: 'patentImmortality', seen: 'owner',
      on: { acted(s, ctx, side, fx) {
        const p = restoredBy(s, ctx, side);
        if (!p || p.temp || !p.unit) return;
        const m = memoOf(s, side).patentImmortality || {}, was = m[p.id] || 0;
        if (was >= n(s, side, 'patentImmortality')) return;
        fx.memo(side, 'patentImmortality', Object.assign({}, m, { [p.id]: was + 1 }));
        const open = Engine.patentFittings(s, p);
        if (!open.length) return;
        const q = open[Math.floor(Engine.ruleRand(s) * open.length)];
        fx.lend(p.id, [q]);
        // Named on the piece's card as lent for this fight (memo.lent, yours alone, as batch H's lent abilities are).
        const lent = memoOf(s, side).lent || {};
        fx.memo(side, 'lent', Object.assign({}, lent, { [p.id]: (lent[p.id] || []).concat([q]) }));
        return { ids: [p.id], data: { kind: 'fitted', q } };
      } },
    });
    /* The Model Engine Under Glass: an engine of yours that wins an attack keeps its steam but one (the attack spends it all
     * otherwise). The roll-on at full steam is read as the engine strikes, so a win at full steam leaves it one short
     * of full: the threshold comes back only as steam is built again (a turn it waits), never by the attack it gave.
     * One engine-house is all there is: a second copy adds nothing (stack max 1). */
    defineRule({
      id: 'perpetualEngine', seen: 'owner',
      on: { attackResolved(s, ctx, side, fx) {
        const p = ctx.attacker;
        if (ctx.side !== side || !p || p.owner !== side || (ctx.result !== 'attacker' && ctx.result !== 'capture') || !engineOf(s, p) || s.phase !== 'battle') return;
        const kept = (ctx.steamHeld || 0) - 1;
        if (kept <= 0) return;
        fx.steam(p.id, kept);
        return { ids: [p.id], data: { kind: 'kept', n: kept } };
      } },
    });
    Engine.PRIVATE_MEMO.push('salvagersPatent', 'couplingPin', 'patentImmortality');

    /* ---------- The evolutions, part E2 ----------
     * Branches of four more base relics (Content.EVOLUTIONS): the Funeral Bell, the Broken Spring (the Works' alone), the
     * Duelist's Purse and Twin Graves. Each plays only while its base is held (a branch is dealt only then, and each rule
     * below reads the base's count), and its own copies scale it. The Bell Tower’s Fee Box and the two Duels are the run's
     * (js/run.js raise, useAction and playerMove); the Spring-Loaded Valve lives in the Spring's action and the Spring-Latched
     * Firebox in the steam rule (js/rules.js), since they change what those do. */
    const marchTurn = s => s.turnCount + ':' + s.turn;
    // The Funeral Bell’s Rope: the soldiers beside a piece of yours that has just returned which it reaches now, each at
    // most a copy's times a turn (yours or the horrors'; memo.marchOfDead, yours alone). Read by the Funeral Bell
    // (js/rules.js) before either rule's effects apply, so the Bell's step goes only to the soldiers the Rope leaves.
    function marchCovers(s, side, p) {
      const m = s.mods && s.mods[side], k = copies(m, 'marchOfDead');
      if (!k || !copies(m, 'funeralBell') || s.phase !== 'battle' || !p || p.owner !== side || !p.alive || p.r == null) return [];
      const memo = memoOf(s, side).marchOfDead, got = memo && memo.turn === marchTurn(s) ? memo.got : {};
      return besideOf(s, p.r, p.c, side, q => isMover(q) && !q.piled && q.id !== p.id).filter(q => two(s, side) || (got[q.id] || 0) < k).map(q => q.id);
    }
    Engine.marchCovers = marchCovers;
    // Each soldier it reaches keeps a free step (the bank, drawn with J on your turn) and fights one rank higher in its next
    // attack (combatMark.marchOfDead, spent by that attack). Any legitimate return of a fallen piece of yours sets it off
    // (js/engine.js fires 'entered' for a fallen piece raised by its id): Raise, an Overhaul, the Twice-Signed Certificate, the Spade at Twin Graves.
    defineRule({
      id: 'marchOfDead', seen: 'owner', each: 'piece', mark: { key: 'marchOfDead', when: 'attack' },
      on: {
        entered(s, ctx, side, fx) {
          const p = ctx.piece;
          if (ctx.side !== side) return;
          const ids = marchCovers(s, side, p);
          if (!ids.length) return;
          const memo = memoOf(s, side).marchOfDead, key = marchTurn(s);
          const got = Object.assign({}, memo && memo.turn === key ? memo.got : {});
          for (const id of ids) {
            got[id] = (got[id] || 0) + 1;
            const q = byId(s, id);
            fx.combatMark(id, { marchOfDead: ((q.combatMark && q.combatMark.marchOfDead) || 0) + 1 });
          }
          fx.memo(side, 'marchOfDead', { turn: key, got });
          keep(s, side, fx, ids.map(id => ({ src: 'marchOfDead', type: 'step', by: id, free: true })));
          return { ids: [p.id].concat(ids), data: { kind: 'march', n: ids.length } };
        },
        attackResolved(s, ctx, side, fx) {
          const p = ctx.attacker;
          if (p && p.owner === side && p.combatMark && p.combatMark.marchOfDead) fx.combatMark(p.id, { marchOfDead: 0 });
        },
      },
    });
    defineGrant('marchOfDead', { type: 'step', origin: 'relic', what: 'a piece beside the returned piece', banked: true });
    // The Spring-Loaded Valve’s entry, written by the Broken Spring's action (js/rules.js).
    defineRule({ id: 'dividedCurrent', seen: 'all' });
    // The Spring-Latched Firebox: the engines chosen as you arrange (R; memo.centralFurnace, yours alone), a copy each. The steam
    // rule (js/rules.js) fills them as each turn of yours ends, and writes the entry.
    Engine.furnacesOf = chooser('centralFurnace', 'R', (q, v, side) => Engine.isEngine(v.mods[side], q.type, q.quirks));
    defineRule({ id: 'centralFurnace', seen: 'owner' });
    // Twin Graves' tie: your soldier and a horror both fall in a tie the ranks made (equal ranks) or the Wrenhaven Spirit Level
    // made, with Twin Graves held. A tie someone survives (a rescue, the First Stitch) is not one.
    function graveTie(s, ctx, side) {
      const c = clashOf(ctx, side);
      if (!c || ctx.result !== 'both' || (c.kind !== 'tie' && c.kind !== 'levelled') || !n(s, side, 'twinGraves')) return null;
      return c;
    }
    // The Bench by Twin Graves: 4 sanity a copy for each such tie (paid by the descent's purse, js/run.js catalogPay).
    defineRule({
      id: 'silentGraves', seen: 'owner',
      on: { attackResolved(s, ctx, side) {
        const c = graveTie(s, ctx, side);
        if (c) return { ids: [c.me.id], data: { sanity: 4 * n(s, side, 'silentGraves') } };
      } },
    });
    // The Spade at Twin Graves: the soldier of yours that falls in such a tie is marked as the clash resolves (memo.graveMark,
    // yours alone); once the move is done (every casualty resolved, every other rising had its turn: the Twice-Signed Certificate,
    // Drowned, Hollow Return), the first a copy in each fight that still lies dead comes back shown, on your back row
    // first, then your other rows, the first free square in order (no draw). A use is spent only by a return; with no
    // room the mark lapses. Its return is a fallen piece raised, so the Funeral Bell and its Rope may follow it.
    function gravesOpen(s, ctx, side, fx) {
      const m = memoOf(s, side), marks = m.graveMark;
      if (!marks || !marks.length) return;
      fx.memo(side, 'graveMark', null);
      const k = n(s, side, 'openGraves');
      const back = backFree(s, side), rest = Engine.entryFree(s, side).filter(q => !back.some(b => b.r === q.r && b.c === q.c));
      const room = back.concat(rest), ids = [];
      let used = m.openGraves || 0;
      for (const id of marks) {
        const p = byId(s, id);
        if (!p || p.alive || used >= k || !room.length) continue;
        const sq = room.shift();
        fx.enter(side, id, { at: [sq.r, sq.c], revealed: true });
        used++;
        ids.push(id);
      }
      if (!ids.length) return;
      fx.memo(side, 'openGraves', used);
      return { ids, data: { kind: 'back', n: ids.length } };
    }
    defineRule({
      id: 'openGraves', seen: 'all',
      on: {
        attackResolved(s, ctx, side, fx) {
          const c = graveTie(s, ctx, side), m = memoOf(s, side);
          if (!c || !isMover(c.me) || c.me.temp || (m.openGraves || 0) >= n(s, side, 'openGraves')) return;
          fx.memo(side, 'graveMark', (m.graveMark || []).concat([c.me.id]));
        },
        afterMove: gravesOpen,
        // A clash no move closes (none today) is settled as the turn ends.
        turnEnd: gravesOpen,
      },
    });
    Engine.PRIVATE_MEMO.push('marchOfDead', 'centralFurnace', 'graveMark');

    /* ---------- Batch I7: the Wrenhaven Watch's traps, wire and salvage ----------
     * The trap bag is the fight's salvage (memo.trapBag, set by the run as the fight begins while the line advances:
     * mods.layLine); the wire is memo.wire { a, b }, the two traps it runs between (js/rules.js drawWire), cut by the
     * engine as either falls. A trap is a piece of type 'mine' (the Watch's Bell Snares and Drop Grates). */
    const sqGap = (a, r, c) => Math.abs(a.r - r) + Math.abs(a.c - c);
    const bagOf = (v, side) => { const b = v.memo && v.memo[side] && v.memo[side].trapBag; return Number.isSafeInteger(b) ? b : 0; };
    const dryEmpty = (v, r, c) => Engine.inBounds(v, r, c) && !Engine.isLake(v, r, c) && !Engine.pieceAt(v, r, c);
    const SIDES4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    /* The Watch-House Map (key B): two traps more a copy in each fight, set without a move. A soldier of yours (a mover
     * standing on dry ground, as one that lays a trap behind it) sets a Bell Snare on an empty dry square beside it,
     * shown as a laid trap is, for one salvage from the bag. A free action: the turn and its move are kept. It is a
     * portable trap as a laid one is, so the Barracks Door lets it through (it shuts out reserves and reinforcements,
     * never the line's own traps), and the run pays a salvage for it when the horrors clear it. */
    Engine.defineAction({
      id: 'invisibleLabyrinth', key: 'B', kind: 'free', uses: m => 2 * copies(m, 'invisibleLabyrinth'),
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && !!v.mods[side].layLine && (v.uses[side].invisibleLabyrinth || 0) > 0 && bagOf(v, side) > 0,
      // { by: the soldier, r, c: the square the trap is set on }
      targets(v, side) {
        const out = [];
        for (const p of v.pieces) {
          if (p.owner !== side || !p.alive || !isMover(p) || p.piled || !Engine.inBounds(v, p.r, p.c) || Engine.isLake(v, p.r, p.c)) continue;
          for (const [dr, dc] of SIDES4) if (dryEmpty(v, p.r + dr, p.c + dc)) out.push({ by: p.id, r: p.r + dr, c: p.c + dc });
        }
        return out;
      },
      apply(s, side, t, fx) {
        const k = memoOf(s, side).invisibleLabyrinth || 0, id = (side === 'player' ? 'p' : 'e') + 'il' + k;
        fx.enter(side, { type: 'mine', quirks: ['bellSnare'], id }, { at: [t.r, t.c], revealed: true, past: true });
        fx.memo(side, 'invisibleLabyrinth', k + 1);
        fx.bump(side, 'trapBag', -1);
        fx.spend(side, 'invisibleLabyrinth');
        return { ids: [t.by, id], data: { kind: 'set', at: [t.r, t.c] } };
      },
    });
    defineRule({ id: 'invisibleLabyrinth', seen: 'all' });
    /* The Salvager's Hook: every second different horror your traps or wire destroy (a trap of yours its killer, or the
     * wire: the cause 'wire', the Guillotine's sweep with it) puts a salvage a copy in the bag at once, to spend in that
     * fight. The horrors counted are kept by id (memo.salvagersHook, yours alone), so one horror counts once, however many
     * traps or wires it met. A salvage gained in the fight and not spent is not the run's (js/run.js counts only what
     * the bag spent below the run's own), as for every salvage the bag gains. */
    defineRule({
      id: 'salvagersHook', seen: 'owner', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, k = ctx.killer;
        if (!p || p.owner === side || s.phase !== 'battle' || !s.mods[side].layLine) return;
        if (!(k && k.owner === side && k.type === 'mine') && ctx.cause !== 'wire') return;
        const was = (memoOf(s, side).salvagersHook || { ids: [] }).ids;
        if (was.indexOf(p.id) >= 0) return;
        const ids = was.concat([p.id]);
        fx.memo(side, 'salvagersHook', { ids });
        if (ids.length % 2 || !Number.isSafeInteger(memoOf(s, side).trapBag)) return;
        const gain = n(s, side, 'salvagersHook');
        fx.bump(side, 'trapBag', gain);
        return { ids: [p.id], data: { kind: 'salvage', n: gain } };
      } },
    });
    /* The wire's links as they stand: the wire itself (memo.wire) and the segments the Spare Spool draws beside it
     * (memo.wireSegs, a standard rule since 7 Dec 2026: js/expansions.js wireSegments), each { a, b, seg }. */
    const wireRecord = mem => [mem && mem.wire ? { a: mem.wire.a, b: mem.wire.b, seg: 0 } : null]
      .concat(mem && Array.isArray(mem.wireSegs) ? mem.wireSegs.map(w => ({ a: w.a, b: w.b, seg: 1 })) : []).filter(Boolean);
    /* The Watch-House Roster: the wire's links as last drawn (memo.neverEnds, a list of { a, b, seg }, yours alone,
     * kept as Draw the Wire resolves: the 'acted' event): the wire and each segment the Spare Spool added. When a trap
     * holding a link falls (the engine has cut that link as it fell), the other, still standing, draws it again at once
     * to another trap of yours it can be drawn to by Draw the Wire's own test (Engine.wireBetween: in one row or column,
     * no water between, open ground) and that it is not already linked to: the nearest, then the first in board order.
     * Both are shown, as Draw the Wire shows them. The wire comes back as the wire (not while another wire stands, as
     * before the segments), a segment as a segment, so the count of links never grows; it spends no draw. A trap holding
     * two links redraws each. With none in reach, that link stays cut. As often as it is cut; a second copy adds nothing
     * (stack max 1). */
    defineRule({
      id: 'watchNeverEnds', seen: 'all', each: 'piece',
      on: {
        acted(s, ctx, side, fx) {
          if (ctx.side !== side || ctx.action !== 'drawWire') return;
          const rec = wireRecord(memoOf(s, side));
          if (rec.length) fx.memo(side, 'neverEnds', rec);
        },
        killed(s, ctx, side, fx) {
          const p = ctx.piece, mem = memoOf(s, side), was = mem.neverEnds;
          if (!p || p.owner !== side || p.type !== 'mine' || !was || s.phase !== 'battle' || !s.mods[side].layLine) return;
          // A record kept before the segments ({ a, b }, a save in a fight) reads as the wire alone.
          const rec = (Array.isArray(was) ? was : [Object.assign({ seg: 0 }, was)]).filter(w => w && w.a && w.b);
          const cut = rec.filter(w => w.a === p.id || w.b === p.id);
          if (!cut.length) return;
          let wire = mem.wire || null;
          const segs = Array.isArray(mem.wireSegs) ? mem.wireSegs.slice() : [], made = [], ids = [];
          const pairs = [wire].concat(segs).filter(Boolean);
          const linked = (x, y) => pairs.some(w => (w.a === x && w.b === y) || (w.a === y && w.b === x));
          for (const w of cut) {
            if (!w.seg && wire) continue;
            const keep = byId(s, w.a === p.id ? w.b : w.a);
            const to = keep && keep.alive && keep.owner === side && !keep.piled ? s.pieces
              .filter(q => q.owner === side && q.alive && q.type === 'mine' && q.id !== keep.id && !q.piled && !linked(keep.id, q.id) && Engine.wireBetween(s, keep, q).length > 0)
              .sort((x, y) => sqGap(keep, x.r, x.c) - sqGap(keep, y.r, y.c) || x.r - y.r || x.c - y.c)[0] : null;
            if (!to) continue;
            const link = { a: keep.id, b: to.id };
            if (w.seg) segs.push(link); else wire = link;
            pairs.push(link);
            made.push(Object.assign({}, link, { seg: w.seg ? 1 : 0 }));
            for (const id of [keep.id, to.id]) if (ids.indexOf(id) < 0) ids.push(id);
          }
          const left = rec.filter(w => w.a !== p.id && w.b !== p.id).concat(made);
          fx.memo(side, 'neverEnds', left.length ? left : null);
          if (!made.length) return;
          if (wire !== (mem.wire || null)) fx.memo(side, 'wire', wire);
          if (made.some(w => w.seg)) fx.memo(side, 'wireSegs', segs);
          for (const id of ids) if (!byId(s, id).revealed) fx.reveal(id, 'act');
          return { ids, data: { kind: 'rewired' } };
        },
      },
    });
    /* The Wrenhaven Guillotine (key N): the first time a copy in each fight, using the turn, the two traps holding one
     * link of the wire (the wire itself or a segment the Spare Spool drew) step one square together, at right angles to
     * it, onto empty dry squares (both or neither), and every horror standing on the squares that link ran across is cut
     * down (the wire's cause, no killer). The link must lie in one row or column, as it is drawn, and cross at least one
     * horror: the choice reads only what your view shows (the squares and who stands on them). You choose the link by
     * one of its traps and the square it steps to; where two links in one line share that trap and that square, the one
     * drawn first sweeps (the other is still chosen by its other trap). Never the Volume: one the wire crosses is shown
     * and stands, so the sweep never tells by silence what a hidden piece is. The horrors fall before the traps step, so
     * a rule that reads where the wire ran (Live Wire) reads the link that cut them. The traps' ordinary
     * moves sweep nothing, as ever. */
    function sweepsOf(v, side) {
      const out = [];
      for (const [a, b] of Engine.wireLinks(v, side)) {
        if (a.r !== b.r && a.c !== b.c) continue;
        const cells = [];
        if (a.r === b.r) for (let c = Math.min(a.c, b.c) + 1; c < Math.max(a.c, b.c); c++) cells.push([a.r, c]);
        else for (let r = Math.min(a.r, b.r) + 1; r < Math.max(a.r, b.r); r++) cells.push([r, a.c]);
        const foes = cells.map(([r, c]) => Engine.pieceAt(v, r, c)).filter(q => q && q.alive && q.owner !== side);
        out.push({ a, b, foes, dirs: a.r === b.r ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]] });
      }
      return out;
    }
    const sweepRoom = (v, w, dr, dc) => dryEmpty(v, w.a.r + dr, w.a.c + dc) && dryEmpty(v, w.b.r + dr, w.b.c + dc);
    Engine.defineAction({
      id: 'guillotine', key: 'N', kind: 'turn', uses: m => copies(m, 'guillotine'),
      canUse: (v, side) => v.phase === 'battle' && v.turn === side && (v.uses[side].guillotine || 0) > 0 && sweepsOf(v, side).length > 0,
      // { by: a trap holding a link of the wire, r, c: the square it steps to } (the other steps the same way)
      targets(v, side) {
        const out = [], seen = new Set();
        for (const w of sweepsOf(v, side)) {
          if (!w.foes.length) continue;
          for (const [dr, dc] of w.dirs) {
            if (!sweepRoom(v, w, dr, dc)) continue;
            for (const q of [w.a, w.b]) {
              const k = `${q.id}:${q.r + dr}:${q.c + dc}`;
              if (seen.has(k)) continue;
              seen.add(k);
              out.push({ by: q.id, r: q.r + dr, c: q.c + dc });
            }
          }
        }
        return out;
      },
      apply(s, side, t, fx) {
        const by = byId(s, t.by), dr = t.r - by.r, dc = t.c - by.c;
        const w = sweepsOf(s, side).find(x => (x.a.id === t.by || x.b.id === t.by) && x.foes.length &&
          x.dirs.some(([r, c]) => r === dr && c === dc) && sweepRoom(s, x, dr, dc));
        const cut = [], shown = [], [ar, ac, br, bc] = [w.a.r + dr, w.a.c + dc, w.b.r + dr, w.b.c + dc];
        for (const q of w.foes) {
          if (q.type === 'banner') { if (!q.revealed) fx.reveal(q.id, 'act'); shown.push(q.id); }
          else { fx.slay(q.id, null, 'wire'); cut.push(q.id); }
        }
        fx.place(w.a.id, ar, ac);
        fx.place(w.b.id, br, bc);
        fx.spend(side, 'guillotine');
        return { ids: [w.a.id, w.b.id].concat(cut, shown), data: { kind: 'sweep', cut: cut.length, shown: shown.length } };
      },
    });
    defineRule({ id: 'guillotine', seen: 'all' });
    /* The Fever Ward Bell: a trap of yours that destroys a horror (the trap its killer: a horror that struck it and
     * fell) sets a Bell Snare a copy on the empty dry squares nearest it, within two squares (the nearest, then board
     * order), shown, for this fight only (p.temp, no unit: it never joins the roster, and the run pays no salvage for
     * it). A snare it set is a trap as any other (it holds the wire, it strikes, the Gamekeeper’s Tripwire reads it), but its own kills
     * ring no bell, so nothing it makes makes more. It is a fresh piece: the Barracks Door shuts it out, as it shuts
     * the Breeding Cage's Terrier. */
    defineRule({
      id: 'bellWithoutEnd', seen: 'all', each: 'piece',
      on: { killed(s, ctx, side, fx) {
        const p = ctx.piece, k = ctx.killer;
        if (!p || p.owner === side || !k || k.owner !== side || k.type !== 'mine' || k.temp || s.phase !== 'battle' || s.mods[side].doorThatCloses) return;
        const near = [];
        for (let r = k.r - 2; r <= k.r + 2; r++) for (let c = k.c - 2; c <= k.c + 2; c++) if (sqGap(k, r, c) <= 2 && dryEmpty(s, r, c)) near.push([r, c]);
        near.sort((x, y) => sqGap(k, x[0], x[1]) - sqGap(k, y[0], y[1]) || x[0] - y[0] || x[1] - y[1]);
        const at = near.slice(0, n(s, side, 'bellWithoutEnd'));
        if (!at.length) return;
        const made = memoOf(s, side).bellWithoutEnd || 0;
        const ids = at.map((_, i) => (side === 'player' ? 'p' : 'e') + 'bw' + (made + i));
        at.forEach((sq, i) => fx.enter(side, { type: 'mine', quirks: ['bellSnare'], temp: true, id: ids[i] }, { at: sq, revealed: true }));
        fx.memo(side, 'bellWithoutEnd', made + at.length);
        return { ids: [k.id].concat(ids), data: { kind: 'snare', n: ids.length } };
      } },
    });
    Engine.PRIVATE_MEMO.push('invisibleLabyrinth', 'salvagersHook', 'neverEnds', 'bellWithoutEnd');

    const MARK_KEYS = ['finger', 'uniform', 'rebirth', 'emptyCatalogue', 'lastRecruit', 'abandonedFace', 'coward', 'noRetreat', 'falseRetreat', 'lastOrder', 'cowardsBook', 'marchOfDead'];
    Engine.catalogMarks = p => { const m = p && p.combatMark; let t = 0; if (m) for (const k of MARK_KEYS) t += m[k] || 0; return t; };
    Engine.crowned = (v, p) => { const m = v && v.memo && v.memo[p.owner] && v.memo[p.owner].falseKing; return !!(m && m.ids && m.ids.indexOf(p.id) >= 0); };
    Engine.CATALOG_RELICS = CATALOG_RELICS;
    Engine.catalogClashOf = clashOf;
    return Engine;
  };
});
