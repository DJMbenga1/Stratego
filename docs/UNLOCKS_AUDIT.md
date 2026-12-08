# The unlocks audit: features nothing uses yet, content to unlock, and the Terrors

8 December 2026. The owner asked for two audits: "audit for new relics, mutations, rites, etc. that use features that
haven't been used yet. These will be unlockable features in the game", and "audit the terrors and see if there's any
way to improve them". This file is both audits and a proposal.

**Status (8 December 2026): built.** The owner took all of it ("Add and fix it all. We can add the unlock system for
future use but I want everything unlocked for me right now"), and asked for new Terrors in place of the old five. The
fix pass, the Register (`docs/ACCESSIONS.md`, with `ALL_ACCESSIONS_OPEN` dealing every entry for now), the new Terror
ladder (`docs/TERRORS.md` section 15) and all 47 accessions are in the game; `docs/ACCESSIONS.md` section 6 lists where
each batch lives. Names and numbers below are the proposal's; where the build changed one, the code and
`docs/ACCESSIONS.md` are right.

The working reports behind it, with every file and line reference, are kept in
`docs/design-support/unlocks-audit/` (`fight.md`, `run.md`, `terrors.md`). File and line references, here and there,
refer to commit 9001a4d; `js/ui.js` has moved since (the sound commit 14bab9d), so search for the named function.

## 0. Summary

1. **The game has no way to unlock content.** `meta.unlocked` exists, but its two keys (`deep`, `win`) are written
   and never read. Expeditions have unlock conditions, but a temporary playtesting switch opens them all
   (`ALL_EXPEDITIONS_OPEN = true`, js/ui.js:4237). The Terrors are the only meta progression that works. Section 4
   designs an unlock register ("Accessions") that plugs into the existing draw sites with one gate each. With nothing
   unlocked, every descent plays exactly as it does today.
2. **Many features have no player content.** The game has 290 relics, 128 abilities, 22 mutations, 28 rites, 14 pacts,
   16 lore pages and 8 bargains. Even so, a lot of working machinery serves only the horrors or a single expedition
   (section 2). Examples:
   - the victory registry and the objectives (the Breach, the Breaking);
   - both battlefield conditions (the Forbidden Manuscript, the Shifting Shelves);
   - the `fightEnd` event;
   - every gate, rank transform and combat stage the ordeals use;
   - seven masters' twists (the lamp, the follow, the shuffle, the mend, the climb, the wake, the choosers);
   - the Probe count;
   - two feats (A Heroic Defence, n at a Stroke);
   - the map, the Quartermaster, the stair, the elite room as a trigger;
   - ten of the sixteen sanity classes, and the Steady mind;
   - three pact triggers;
   - two dormant relic hooks (`ambushSanity`, `silverPerDeath`) and the relic `curse` field.
3. **47 numbered proposals, each built on one of those gaps** (section 5):
   - twelve **masters' trophies** (1-12): each master's own machinery turned to your side, unlocked by slaying it;
   - 32 relics, mutations, rites, pacts, lore pages and mind relics on the other gaps (13-44);
   - three for the expeditions (45-47): a variant for each of the eight, unlocked by its Terror 3 seal; events for
     the three that have none; and Terror 5's gilt badges.
4. **The Terrors are softest where the owner wants them hardest** (section 6):
   - Terror 1 now pays more than it costs.
   - Terror 2 has become a tax on the occult purse.
   - Terror 3 leaks the sealed ordeal through the host column.
   - Terror 4 is one more 4, and it fades by Floor V.
   - Terror 5 deals the same pair every time for ten masters, and its second ordeal makes the master's host weaker.
   
   Seventeen bugs and mismatches are listed. Section 6.4 proposes a fix pass (no balance decisions), a pass that makes
   each Terror bite as it was meant to, and Terror seals as the reason to climb.
5. **Two bugs found on the way** need fixing whatever is chosen (section 3):
   - 27 expedition-only abilities can never be offered, because `run.start` is never set.
   - The expedition unlock switch is still open.

## 1. How it was audited

Three read-only audits, one each for the fight engine, the descent and meta layers, and the Terrors:
- Load `js/engine.js` and `js/content.js` in Node and list every registered rule (315), action (67), grant source
  (137), flag (295) and engine mod (265).
- Trace each rule's gate (`mod`, `quirk`, `always`) back to whatever sets it: relics (and their `party`), `C.STARTS`,
  masters' doctrines, `ord_*` ordeals, and the mods `fightGame` sets.
- Match every `fx.<helper>(` call to its rule.
- Map every `effects(run).run.<key>` reader to its function.
- Confirm each "nothing uses it" claim with a grep.

The Terrors audit generated maps (300 seeds × 6 floors) and computed host strengths for every encounter
(`Engine.STRENGTH`). Those are counts made from the code, not bot play. No playbot stage was run, because the owner
playtests balance himself (HANDOFF.md).

"Player content" below means anything open to every expedition: relics, abilities, mutations, rites, pacts, lore, mind
relics and bargains. "Expedition-only" means a doctrine, signature, track or `party:` item. "Horror-only" means the
masters, the ordeals, the horrors' grants and the Terrors.

## 2. What nothing uses yet

### 2.1 In the fight

| Feature | Where | Who uses it | Verdict |
|---|---|---|---|
| **The victory registry** (`Engine.defineVictory`) | engine.js:3832 | the seven built wins only; no content adds or changes a win | unused by content |
| **The Breach, the Breaking** | combat.js:591-745 | only the Cape Hunt's Game Book, which pays silver for a win by one (revisions.js:436) | thin |
| **The Forbidden Manuscript, the Shifting Shelves** | combat.js:442-589 | nothing | unused by content |
| Anti-stall stages, Exploitation | combat.js:173-440 | nothing changes them | unused by content |
| **`fightEnd` event** | engine.js:3353 | 0 of 315 rules listen | unused |
| `armyReduced` event | engine.js:4108 | fired only for a waiting Committal or a due wake | not general |
| `acted` on Probe, Swap, Steel or "your signature" | engine.js:1629 | only each expedition's own relics react to its own signature | gap for general content |
| **Gates** (`gate`), compulsion (`holdsTurn`, `lapse`), movement evidence (`learns`, `s.ruled`) | engine.js:812-833 | Frost, Pinning, Weary Feet, No Retreat, Undertow, Rider | horror-only |
| **Rank transforms** (`rank`: flip, crown, coat, ebb, brand; `byFight`) | RANK_RULES | Looking-Glass, Turning Glass, Pretender, Heavy Coat, Ebb, Brand, Out of Place, Skin for Skin | horror-only (players have two plain rank rules) |
| Kin reveals (`alsoReveals`) | KIN_RULES | Family Likeness | horror-only |
| Combat stages `close`, `exception`, `iron` | engine.js:2687 | Close Quarters, Lesser Hand, Wet Powder | horror-only |
| **Masters' twists**: `lampSweep`, `followOne` (`s.lastMoved`), `shuffleHidden`, `mendOne`, `climb`, `wakeUp`, the choosers (`CHOOSERS`) | engine.js:2238, 4119-4300 | the masters | horror-only |
| `callOne` on the horrors' pieces | engine.js:4261 | players use it only on their own side (Exchanged Faces) | horror-only |
| fx `flood`, `wake` | engine.js:1031, 1062 | the Drowning Vault, the masters | horror-only |
| fx `falter`, `hold`, `convert`, `borrow`, `fuse`, `pool`, `pile`, `steam`, `bump`, `place`, `mask`, `slay` of a horror | engine.js:982-1063 | one expedition each | expedition-only, by design |
| fx `skin`, `lend`, `unzone`, `barb`, `terrain` | | one player source each | thin |
| **The Probe's count** (`m.probe` is already a count) | combat.js:251 | base 1 only | lever unused |
| Support, swap, exploit, coord, pressure mods | engine.js:124-258 | base only (the Grand Army's diagonal support) | levers unused |
| `tomeWarded` (the Volume kills an attacking 1) | engine.js:2828 | **no setter anywhere** | dormant |
| `underdogs` | engine.js:2783 | no setter since the Kennel gave it up | dormant, keep retired |
| `forwardDeploy` (movers on the first middle row) | engine.js:1819 | the horrors only, by design | horror-only |
| `positional` hook, `call` hook | | one user each | thin |
| Grant `swap` | grants.js | one source (Unseen Hand) | thin |
| Grant `command` | grants.js | relics and abilities; **no mutation, rite, pact, lore page or mind relic** | gap |
| Grant origins `pact`, `lore` | grants.js | one source each | thin |
| **Feats**: A Heroic Defence, n at a Stroke | ui.js:2733 `sigFeats` | nothing keys on them; feats live only in the interface | unused |
| Against the Odds (two or more ranks) | ui.js:2733 | relics fire on any higher rank; none on the 2+ gap | unused threshold |
| The horrors' side mods from player content | run.js:2414 | only `bossDoctrine` writes them | plumbing gap |

### 2.2 In the descent

| Feature | Where | Who uses it | Verdict |
|---|---|---|---|
| **The map** (`generateMap`, room weights, links) | run.js:1309 | only Crowded Halls and the Dig's dig site change it | unused by content |
| The Quartermaster | run.js:1364-1371 | nothing | unused by content |
| The elite room as a trigger | | the Order's `riteElite`, the horrors' Relentless | thin |
| Unknown and rare rooms | run.js:6615 | one relic (`spare_wick`) | thin |
| **The stair** (a new floor) | | pacts only | thin |
| Rest site Train, Study, Retrain, Dismiss; the trader's services | run.js:6125, 6539 | nothing changes them (Rest: the Feast of Victory) | unused by content |
| **Sanity classes** `toll`, `rout`, `listener`, `sight`, `house`, `master`, `mutation`, `limit`, `due`, `loss` | run.js:692 | nothing keys on them (the accounts are reports) | unused |
| The Steady mind | run.js:4438 | Lucid and Shaken have payoffs; Steady has none | unused |
| Haunts | run.js:1252 | only ever a cost | thin |
| Pact triggers (`C.PACT_WHEN`) | content.js:2934 | fight 8, master 3, floor 2, room 1; none on a rest site, trader, elite or unknown room | thin |
| Boons (`run.boons`) | run.js:140, 3160, 3177 | recruit, relic, covenant, inherit: one source each; no lore, pact or lesson boon | thin |
| **`ambushSanity`, `silverPerDeath`** | run.js:3695, 3706 | read, **never set** | dormant |
| **The relic `curse` field** (unsellable, uneatable) | run.js:889, 6235, 6286 | no relic has it | dormant |
| Another expedition's run track from a relic | content.js:2718 merges `run:` | no relic sets any track key | unused, and should stay so (section 5.9) |
| Rite forms | content.js:2815 | 6 of 28 rites; 1 deploy rite, 2 attack rites | thin |
| Expedition events | content.js EVENTS | none for the Grand Army, the Burglars or the Works | gap |
| Evolutions | run.js:5515 | delivered only by a master's card from Floor III | thin |
| **`meta.unlocked`** | ui.js:71, 3301; run.js:481 | written, never read | dormant |

The kinds `docs/FACTION_CONTENT.md` section 3 lists as "still unused" are still unused: trading information with the
horrors, timing, the Volume itself, the map, and the horrors' setup. Morale is now the Grand Army's (falter).

## 3. Bugs found on the way (outside the Terrors)

| # | Where | What | Severity |
|---|---|---|---|
| B1 | run.js:1074, 1212, 1513, 3038, 3072, 3284, 5656, 6557 | Every `C.earnableFor(run.flags, run.start)` passes `run.start`, which nothing sets (`newRun` sets `run.startId`). So no expedition-only ability is ever offered: Grand Army 5, Dig 5, Burglars 5, Kennel 6, Asylum 6. Checked in Node: a Kennel run's pool is 40 abilities with `run.start` and 46 with `run.startId` (burrower, packGuard, scentOfBlood, runt, denMother, packLeader). Tests miss it because they pass a party themselves (test/expansions.test.js:295). The fix (`run.startId`, or one `earnable(run)` helper) moves seeded reward draws, so recorded fixtures may need retaking. | **High** |
| B2 | ui.js:4237 | `ALL_EXPEDITIONS_OPEN = true`, added 7 Dec as "temporary". The Works' and the Watch's unlocks never bite, and the end card's "Unlocked:" line can never show. Not in HANDOFF.md. | Medium (release) |
| B3 | ui.js:3305 | A lost descent restores the whole meta (`Object.assign(meta, beforeMeta)`). Anything a lost descent unlocked would be thrown away (section 4 needs this changed). | Medium (blocks unlocks) |
| B4 | content.js:3858 | The Asylum's run-side `treatment: true` is never read; Treatment's sanity follows the fight mod's firings (`treat`, run.js:4427). Harmless, but misleading. | Low |
| B5 | revisions.js:436 | `huntPays` lists a reason `'objective'` that nothing produces | Low |
| B6 | content.js:3168 | The Sleeper copies your passive doctrine (`PASSIVE_DOCTRINE`), against FACTION_CONTENT.md principle 8 ("the horrors never hold expedition content"). Not a bug, but the principle and the master disagree; one of them should say so. | Note |

## 4. The unlock register: Accessions

### 4.1 What it is

The descent recovers things from under Wrenhaven, and the library enters them in its **accessions register**. An
unlockable is an **accession**. It is **sealed** until its **deed** is done once, in any descent, won or lost. From then
on it is in the pools of every new descent (an expedition's own accession only in that expedition's).

The rules, from the owner's standing words and the design notes already in the repo (docs/VARIETY.md:45 and
791-794; FACTION_CONTENT.md 4.8):
1. **An accession adds to a pool; it never makes a descent easier by default.** It is one more card that may be dealt.
   No accession is a flat bonus.
2. **Nothing accessioned means every descent is what it was.** Locked content is not in any pool, so every seeded
   fixture, test and bot run plays exactly as today. (Compare docs/STACKING.md: "With one copy of everything and no
   doubler, every fight is what it was.")
3. **A deed is something done, never a grind.** "Slay the Watchman", "win a fight by the Breach", "come back up at
   Terror 3 with the Kennel". Never "kill 500 horrors".
4. **The deed is printed on the sealed entry.** That is a goal, not advice: it says what opens the entry, never what
   works.
5. **Nothing is said in a fight.** The register is its own page off the title (like How to play). The end card names
   what a descent accessioned, the way it names an expedition unlocked (`run.newlyOpen`, ui.js:3306). "Little on the
   screen" holds.
6. **No caps:** an accession, once open, is held, stacked and doubled like any other relic or ability (it declares
   `stack`).

### 4.2 How it plugs in

| Part | Change |
|---|---|
| Data | `C.ACCESSIONS = { key: { deed, check(ev) } }`; any content record may carry `unlock: 'key'` |
| The meta | `meta.unlocked` (exists, empty) holds the open keys; it needs no migration (`meta.v` stays 2) |
| A descent | `Run.newRun({ unlocks })` copies them into `run.unlocks`, so a seed stays a pure function of its options; `unlockOpen(run, rec) = !rec.unlock \|\| !!(run.unlocks \|\| {})[rec.unlock]` |
| The draw | `relicOpen` (run.js:970) gains `&& unlockOpen(run, R)`. That one line covers `relicPool`, `relicDraw`, the artefacts, the machine's copies, the collection and the engineer's drafts. The other families gate at their own draw sites: `readingDraw` (lore, pacts, rites, bargains), `riteDraft`, the six mutation sites, `eventPool`, `recruitDraft`, `pickSpecialist`, `evolutionBranches`, `provisionPool`, and one `earnable(run)` helper for the abilities (which also fixes B1). |
| Deeds | Counted in `run.deeds` during the descent (Run.endFight, the master's fall, the descent's end). Written by `metaAfterEnd` at the end, **won or lost**; B3 must change so a loss keeps `meta.unlocked` |
| Screens | The end card's "Accessioned: ..." line; a register page off the title, listing open and sealed entries with their deeds |
| Bots and tests | The default is none open. `unlocks: 'all'` for the Battle Laboratory and the power audit, so new content is measured |
| Playtesting | `ALL_ACCESSIONS_OPEN`, beside the expedition switch, if the owner wants to try everything at once |

### 4.3 Deed kinds

| Kind | Example | Reads |
|---|---|---|
| A master slain | "Slay the Follower" | which master fell (`run.bosses[act]` at the fall; `run.mastersSlain` is only a count) |
| A Terror seal | "Come back up at Terror 3 with the Kennel" | `metaAfterEnd` |
| A fight won a way | "Win a fight by the Breach" | the end reason (`C.END_REASONS`) |
| A feat | "Make three Heroic Defences in one descent" | the engine's feats (needs E3, section 5.10) |
| A descent shape | "Win four elite fights in one descent" | `run.stats` |
| Sanity | "Begin ten fights of one descent Steady" | `mindOf` at each fight's start |

## 5. Proposed accessions, each on a feature nothing uses

Each entry gives its family and rarity, its text as the player would read it, the feature it uses, how copies stack,
the deed that accessions it, and a note. Effort: **S** is data plus a rule, **M** reuses machinery that exists, and
**L** needs new engine plumbing (section 5.10).

### 5.1 The masters' trophies (deed: slay that master)

Each master's own twist or ordeal, turned to your side. This is the clearest use of the horror-only machinery, and it
gives every master a reason to be sought out. Reveal trophies follow the owner's rule: a power-up with printed limits
and a price per use.

1. **The Curator's Shelf-Mark** (relic, rare; M; `shuffleHidden`)
   - Text: "Once a fight, for 5 sanity, as your tactical action: your hidden pieces that have not moved trade places
     among themselves at random, and the horrors forget what they knew of them."
   - Stack: add, one more use a copy, 5 sanity each.
   - Note: only unmoved pieces trade. A moved piece is a known mover, and swapping it with an unmoved one would make
     the horrors' movement marks lie. Forgetting widens marks; it never makes them wrong. If the Volume moves, that is
     the fight's one Volume relocation (as for the Misplaced Book).
2. **The Watchman's Lamp** (relic, rare; M; `lampSweep`)
   - Text: "Once a fight, for 4 sanity, as your tactical action: the 3×3 of theirs that hides the most is shown."
   - Stack: add, one more use a copy.
3. **The Restorer's Thread** (relic, rare; M; `mendOne`)
   - Text: "Once a fight, when three of yours have fallen, one of them, your choice, returns hidden to an empty square of
     your back row."
   - Stack: add, one more return a copy, at the next three losses.
   - Note: the horrors know which kinds fell, so the returned piece is one of them. That is a zone, and it stays
     honest. It differs from the Second Heart (the first fall, face up) and Raise (the Order's).
4. **The Lodger's Rent-Book** (relic, rare; L; Moving Day turned, `CHOOSERS`)
   - Text: "After every 2 losses in their host, you swap two of their pieces that stand side by side."
   - Stack: add, one more swap a copy, at the same moment.
   - Note: their notes follow each piece, as in a tactical swap. It pulls a guard off their Volume or a 7 out of a
     lane.
5. **The Vigil's Frost** (rite, developed; L; the Frost: `gate`, `learns`, `ordealDraw`)
   - Text: "Read as the fight begins: one rank of theirs on the board, drawn at random, is frozen and cannot move until
     two of theirs have fallen."
   - Stack: add.
   - Note: a frozen rank lets you read their movement ("that one moved, so it is not a 5"). The rule prints that, and
     the rite's price limits it (learn mainly by attacking). Needs the foe-side mods path (E1).
6. **The Follower's Glass** (relic, uncommon; M; `followOne`)
   - Text: "Once a fight, for 3 sanity, as a free action: the horror that moved last is shown."
   - Stack: add.
7. **The Mourning Ring** (mind relic, rare; M; the Mourner's grief, `callOne` on the horrors, the `loss` class)
   - Text: "In a fight, each time one change takes 4 or more sanity from you, a hidden horror, drawn at random, is
     shown."
   - Stack: add, one more shown a copy.
   - Note: the reveal's price is the loss itself.
8. **The Unpicker's Needle** (relic, rare; L; the Undertow turned: `gate`, `holdsTurn`)
   - Text: "While a horror that has moved stands beside one of your traps, their move must be an attack, by any piece of
     theirs."
   - Stack: custom. A second copy adds "or beside a shown piece of yours".
   - Note: makes traps lure. Gates give way when nothing legal is left. It is not Seize (the Asylum takes a move; this
     forces an attack).
9. **The Climber's Rope** (rite, forbidden; M; `climb`)
   - Text: "Read: when half their movers have fallen, their Volume is shown."
   - Price: read 8.
   - Stack: add, a quarter sooner a copy.
   - Note: the steepest reveal in the list, so it is a forbidden rite (one of the fight's readings, from Floor III).
10. **The Moth-Mother's Wick** (relic, uncommon; M; Candles turned)
    - Text: "Where one of yours falls, a candle burns all fight: a horror on it or beside it is shown."
    - Stack: custom. A second copy adds "or two squares away".
    - Note: the reveal is paid for with your own falls.
11. **The Spent Dream** (rite, forbidden; L; Seen Is Spent turned, `slay` of a horror)
    - Text: "Read: after every 3 losses in your army, their highest-ranked shown horror of rank 5 or more falls."
    - Price: read 9.
    - Stack: add, one loss sooner a copy, never below 1.
    - Note: destroying without a fight is the Kennel's kind (the Mob), but this is a different shape (attrition paid
      for in your losses), and it is a rite, not a doctrine.
12. **The Mare's Bridle** (relic, legendary; L; the Rider turned, `CHOOSERS`, `holdsTurn`)
    - Text: "After every 2 losses in their host, you choose which of their moved pieces must move; they choose where."
    - Stack: add, one more choice a copy.
    - Note: the Asylum's Seize takes a whole move; this only names the piece.

### 5.2 Ways to win (the victory registry, the objectives)

13. **The Trespass Warrant** (relic, rare; S; the Breach, `conditionOf`)
    - Text: "Every ordinary or elite fight dealt no objective holds the Breach, for both sides." (A master's fight
      never holds an objective.)
    - Stack: custom. A second copy deals the Breaking too.
    - Deed: win a fight by the Breach.
    - Note: objectives hold for both sides alike, so this is a risk the player takes on. It changes what you field
      (runners).
14. **The Broken Colours** (relic, uncommon; S; the Breaking's line)
    - Text: "In a fight that holds the Breaking, their line is one higher."
    - Stack: add, one more a copy.
    - Deed: win a fight by the Breaking.
    - Note: public. Their line is counted once as the fight starts, as now.
15. **The Headless Host** (rite, forbidden; M; a new `defineVictory` entry)
    - Text: "Read: until the fight ends, if every horror of their highest printed rank has fallen, you win as their
      turn ends."
    - Price: read 7.
    - Deed: win a fight in which your 1 struck down their 7.
    - Note: their host's kinds are public (the army column) and the fallen lie face up, so the win reads public facts
      only.

### 5.3 The battlefield conditions

16. **The Stack Key** (relic, uncommon; S; the Shifting Shelves)
    - Text: "Once a fight, as your tactical action, the Shifting Shelves change now; their count of rounds goes on."
    - Stack: add.
    - Deed: win a fight in which the Shelves changed twice.
    - Note: the Shelves' rule that the board stays in one piece holds; a change that would cut the board waits, and so
      does the action.
17. **The Copyist's Gloves** (relic, common; S; the Forbidden Manuscript)
    - Text: "A piece of yours that reads the Forbidden Manuscript is not shown."
    - Stack: custom, max 1 (nothing more could happen).
    - Deed: read the Manuscript in three fights of one descent.
    - Note: hides information; never lies.

### 5.4 Events and actions nothing listens to

18. **The Sealed Muster-Roll** (relic, common; S; the `fightEnd` event)
    - Text: "When a fight ends won, 3 silver for each of your pieces the horrors never saw."
    - Stack: add.
    - Deed: win a fight with five pieces the horrors never saw.
19. **The Twice-Told Tale** (relic, legendary; M; `acted` on the signature)
    - Text: "Your signature may be used a second time each fight, for 4 sanity."
    - Stack: add, one more use a copy, 4 sanity each.
    - Deed: slay a master after using your signature in its fight.
    - Note: an exception to "once a fight", as the owner allows ("I like exceptions"), priced per use. Each
      expedition's signature differs, so nothing is stamped on all of them.
20. **The Sounding Cane** (relic, uncommon; S; the Probe count, `m.probe`)
    - Text: "You may Probe once more each fight."
    - Stack: add.
    - Deed: win a fight in which your Probe was answered "above" and that horror then fell to you.
    - Note: every Probe answer stays honest (COMBAT.md 6).
21. **The Warded Tome** (relic, rare; S; `tomeWarded`, a mod with no setter)
    - Text: "An assassin that attacks your Volume falls, and your Volume stands."
    - Stack: custom, max 1.
    - Deed: win a fight in which one of their 1s fell to a trap of yours.
    - Note: no engine work; the mod is read today at engine.js:2828. Check the horrors' search reads it as it reads
      Salt Circle. Its clash already has a name and a line ("Warded book", content.js:4356).

### 5.5 Feats, information and setup

22. **The Medal for Gallantry** (relic, uncommon; M; A Heroic Defence, E3)
    - Text: "Each Heroic Defence (one of yours of lower printed rank holds against a horror that attacked it) restores 2
      sanity and grants that piece a Step."
    - Stack: add, 2 more sanity a copy.
    - Deed: make three Heroic Defences in one descent.
23. **The Reaper's Ledger** (relic, rare; M; n at a Stroke, E3)
    - Text: "When two or more horrors fall to one action of yours, a Command."
    - Stack: add, one more Command a copy.
    - Deed: fell two horrors at a stroke.
24. **The Parley Flag** (relic, rare; M; trading information with the horrors, a kind no content has)
    - Text: "Once a fight, as your tactical action: show them one of your hidden pieces, then learn how a hidden horror
      beside it compares with it: above, level with, or below."
    - Stack: add.
    - Deed: win a fight in which every piece you fielded was shown.
    - Note: the answer is drawn as the Probe's is, from your own marks, so it stays honest.
25. **The Thinned Veil** (rite, ordinary, deploy; M; `forwardDeploy` for your side)
    - Text: "Read at placement: up to two of your movers may set up on the first middle row."
    - Price: read 3.
    - Stack: add, one more mover a copy (`FORWARD_MAX` grows with it; no cap).
    - Deed: win a fight by the Breach within ten rounds.
    - Note: an exception to setting up two rows deep, which the owner allows. The second deploy rite (there is one
      today).

### 5.6 New flesh (mutations)

26. **The Taken Mantle** (mutation, 12; M; Skin for Skin turned, `rank` plus memo)
    - Power: "When it destroys a horror mover of higher rank, it takes that rank for the rest of the fight."
    - Drawback: "Its falls cost 2 sanity more."
    - Stack: custom, max 1, as every new mutation.
    - Deed: slay the Restorer.
    - Note: growth, but not Blooded's "+1 a kill": it jumps to the victim's rank.
27. **The Mirrored Flesh** (mutation, 10; M; the Looking-Glass turned)
    - Power: "Once a fight, as it attacks, it may fight at its rank turned (7 as 1, 2 as 6)."
    - Drawback: "After that clash it is shown and fights one rank lower for the rest of the fight."
    - Deed: slay a master under the Looking-Glass or the Turning Glass.
28. **The Glass Skin** (mutation, 10; M; Family Likeness turned, `alsoReveals`)
    - Power: "When it beats a horror, every hidden horror of that rank beside it is shown."
    - Drawback: "It starts every fight shown."
    - Deed: win a fight under Family Likeness.
29. **The Many Mouths** (mutation, 12; M; `slay` plus n at a Stroke)
    - Power: "When it wins an attack, a shown horror beside the beaten one, of lower rank than it, falls too."
    - Drawback: "It never draws back, and its falls cost 2 sanity more."
    - Deed: fell two horrors at a stroke.

### 5.7 The descent: the map, rooms, the stair

30. **The Annotated Floor-Plan** (relic, rare; M; the map)
    - Text: "On each new floor, turn one fight of its first two rows into an elite, or an elite into a fight."
    - Stack: add, one more room a copy.
    - Deed: win four elite fights in one descent.
    - Note: the first content that edits the map. It answers Crowded Halls both ways.
31. **The Quartermaster's Chit** (relic, common; S; the Quartermaster)
    - Text: "The Quartermaster shows one more card."
    - Stack: add.
    - Deed: visit the Quartermaster on three floors of one descent.
32. **The Garrison Diary** (relic, uncommon; M; the elite as a trigger, a new `lesson` boon)
    - Text: "Each elite won leaves a lesson on the map: one soldier may learn one of two abilities."
    - Stack: add, one more lesson a copy.
    - Deed: win an elite on every floor of one descent.
    - Note: a new boon kind needs `boonOk`, `boonChoices`, `claimBoon` and its screen.
33. **The Bell-Rope** (relic, common; S; the stair, Haunts)
    - Text: "On each new floor, one Haunt leaves you."
    - Stack: add.
    - Deed: reach Floor IV carrying three Haunts.
34. **The Gambler's Rosary** (relic, common; S; `ambushSanity`, set by nothing today)
    - Text: "Each ambush (a win your odds made unlikely) restores 2 sanity."
    - Stack: add.
    - Deed: three ambushes in one fight.
35. **The Burial Club Card** (relic, common; S; `silverPerDeath`, set by nothing today)
    - Text: "Each of your pieces that falls pays 4 silver."
    - Stack: add.
    - Deed: lose five pieces in one won fight.

### 5.8 Sanity, pacts and lore

36. **The Hearth-Stone** (relic, uncommon; S; the `house` class)
    - Text: "Each won fight gives back half the sanity the house took in it (the stare, the Eyes)."
    - Stack: custom, all of it at two copies.
    - Deed: win a fight in which the house took 8 or more.
37. **The Plumb-Line** (mind relic, uncommon; S; the Steady mind, which has no payoff)
    - Text: "While you are Steady as a fight begins, the first of yours to fall in it costs no sanity."
    - Stack: add, one more fall a copy.
    - Deed: begin ten fights of one descent Steady.
38. **The Grammar of Waking** (lore; S; the `master` class, the limit raised)
    - Text: "Each master's wake you live through raises your sanity limit by 2."
    - Deed: slay three masters in one descent after they woke.
    - Note: lore usually cuts the limit; `max.raised` already exists in the accounts.
39. **The Hunter's Covenant** (pact, a new `when: 'elite'`; S)
    - Text: "Upkeep 5 at each elite fight. Each elite's spoils show one more relic."
    - Deed: come back up at Terror 1 with any expedition.
40. **The Night-Sexton's Bargain** (pact, a new `when: 'rest'`; M)
    - Text: "Upkeep 4 at each rest site. A rest site's night may be spent twice."
    - Deed: rest at six rest sites in one descent.
    - Note: two of Rest, Train, Study, the Binding, the Workshop and the rest.
41. **The Wanderer's Oath** (pact, a new `when: 'event'`; S)
    - Text: "Upkeep 2 at each unknown room. Every event shows one more choice, from the rare events."
    - Deed: meet both rare events.
42. **The Book of Exchanges** (lore; S; the `swap` grant, the `lore` origin)
    - Text: "Once a fight, after one of yours is shown, a Swap for it."
    - Deed: win a fight in which you made three tactical swaps.
43. **The Marshal Below** (pact, `when: 'fight'`; S; a `command` from an occult source)
    - Text: "Upkeep 3 at each fight. Your first kill in each fight grants a Command."
    - Deed: win a fight using three earned actions in one turn.
44. **The Hand of Glory** (cursed relic, legendary; M; the `curse` field)
    - Text: "Your pieces are shown only by a clash, never by a rule or an action. Cursed: a night's rest restores half."
    - Where it comes from: a new Chamber of Bargains bargain, "Take the bound thing" (+8 sanity and the relic).
    - Deed: buy four bargains in one descent.
    - Note: it can't be sold or eaten (run.js:6235, 6286 already say so). A second cursed relic is the obvious
      follow-up.

### 5.9 The expeditions: variants by Terror seal

45. **One variant for each expedition, accessioned by its Terror 3 seal.** Six are already sketched in
    FACTION_CONTENT.md 4:
    - the Colour Party (Grand Army);
    - the Excavation (Dig);
    - the Hollow Choir (Order);
    - the Rat Pit (Kennel);
    - Bedlam (Asylum; its honesty needs checking: it may hide, never lie);
    - the Foundry (Works).

    Two are new:
    - **The Long Firm** (Burglars): five pieces and 150 silver; every recruit card is a purchase; buy-off costs half.
    - **The Lamplighters** (Watch): no wire; the strongroom needs one shown trap; the cache is twice as large.

    On the wheel, a variant is a second face of the expedition's card, chosen with a key. It keeps its Terrors
    separately or shares them (the owner's choice).
46. **Events for the three expeditions that have none** (accessioned by each one's Terror 1 seal):
    - the Grand Army: a regimental reunion, where a veteran teaches a recruit for sanity;
    - the Burglars: a locked reading case, where silver steals a rite;
    - the Works: a seized boiler, where parts are bought with sanity.
47. **A Terror 5 seal** gives the expedition's rank badges in gilt (a cosmetic, off the fight screen) and one lore
    page of its own.

**Not proposed, and why:**
- **Relics that grant another expedition's track** (the fence, the Binding, litters for anyone). `C.relicEffects` would
  make them one line each, but they stamp one expedition's mechanic on every other (CLAUDE.md, FACTION_CONTENT.md
  principle 2).
- **Moving the Volume.** A Volume that steps would make the horrors' "it moved, so it is not the Volume" mark lie.
  The Misplaced Book rite trades its place honestly already.
- **Reviving `underdogs`.** "+1 rank" is already crowded.
- **Porting holds, fuse, piles, steam or pools** to general content. Each is one expedition's identity.
- **More rank-bending ordeals turned** (the Brand, the Ebb, the Heavy Coat, the Pretender as a rite). The list
  already turns two (the Looking-Glass, Skin for Skin); the rest stay in reserve.

### 5.10 Engine and run work the list needs

| # | What | For |
|---|---|---|
| E1 | **Foe-side mods from player content**: a relic or rite may carry `foeMods`, merged into the horrors' side mods in `fightGame` (run.js:2414). The engine already applies gates and rank rules to whichever side holds the mod (`gateOk`, engine.js:2179). Check that the horrors' move generation and search read their own gates. | 5, 8, 11, 12 |
| E2 | The masters' twist functions callable for the player's side (`shuffleHidden`, `lampSweep`, `followOne`, `callOne` on the horrors, `mendOne`), and the choosers turned (the player picks their piece in the signature picker, `SIGS`) | 1-4, 6, 7, 12 |
| E3 | **Feats in the engine**: move `sigFeats`' conditions (ui.js:2733) into the engine and fire a `feat` event. The interface then reads it instead of computing its own | 22, 23, 29, deeds |
| E4 | `forwardDeploy` for the player, with `FORWARD_MAX` from the count of copies | 25 |
| E5 | New `C.PACT_WHEN` triggers: `elite`, `rest`, `event` | 39-41 |
| E6 | A `lesson` boon kind | 32 |
| E7 | Map editing on a new floor (a choice screen, `run.boons`-style) | 30 |
| E8 | The accessions register (section 4.2) and `run.deeds` | all |

**A suggested order:**
1. E8 and B1-B3, with S-sized items that need no engine work: 13, 14, 16-18, 20, 21, 31, 33-37, 39, 41-43. These prove
   the register end to end.
2. The trophies that reuse existing functions (E2): 1-3, 6, 7, 9, 10.
3. E1 and the turned ordeals: 4, 5, 8, 11, 12.
4. E3 and the feat content.
5. The variants, one expedition per session.

## 6. The Terrors

### 6.1 Verdict by Terror

| Terror | Still changes a decision? | What has happened since 3 Dec |
|---|---|---|
| 1 Crowded Halls | Routing, yes, but it now **pays more than it costs** | Under the reward economy an ordinary win deals no relic and an elite does (plus development and silver), so the extra elite is the cheapest relic on the map. The Dig takes a sure find, a second relic, from every elite (run.js:5028), the Order a raise (run.js:5035), the Burglars 1.5× silver. A route with no elite at all exists on 99.6% of floors at Terror 0 and on 92.6% at Terror 1 (300 seeds × 6 floors). |
| 2 Lean Nights | Yes, but it changed meaning: **a tax on the occult purse** | Sanity now buys mutations, rites and pacts. Lean Nights takes about 35-40 sanity a descent (three or four purchases), so build variety shrinks as Terrors rise. The Chamber of Bargains sells it back (+6 to +14 a bargain). It hits the Order hardest (raise, rites and flood all run on sanity; the tide credit covers only rites). It is neutral or helpful for the Asylum, whose Seize opens under half sanity and is free while Shaken. |
| 3 Sealed Ordeals | Yes (it opens at Start fight, after the lineup), but **it leaks** | The host is built with the true ordeal's ease, and the lineup's column shows it. The Curator, Follower, Vigil and Unpicker field a different host for each card of their deck, so a returning player reads the sealed ordeal off the column. Turncoats' pieces show while sealed. At Terror 5 the second's printed list is computed from the true first, which names it (the Mare, the Sleeper, the Unpicker). |
| 4 The Host Swells | **Barely** | Hosts are fixed presets now (the budget code reaches only old saves), so the rule is one more 4, or a promotion when the host is full. It adds +24% strength to Floor I fights, about +10% by Floor V, and +3-5% to the deep masters. It ignores field size (the Works' 10, the Kennel's 20, the Lowell Mill Bell). On Floor VI it turns the copy's 1 into a 3: two ranks, not the printed "a rank", and it takes away the copy's answer to your 7. |
| 5 Two Ordeals | Safe, but **dull and self-cancelling** | No illegal or excluded pair was dealt in 2,400 master fights. But ten of twelve masters have two-card decks, so Terror 5 means "the whole deck" (the Vigil is always Frost and Wet Powder; the Climber always the Ebb and Turncoats), and the seal hides nothing for them: 75% of Terror 5 master fights have their pair fixed by the printed lines. The second ordeal's ease applies too, so most masters field a **weaker** host at Terror 5 than at Terror 4, and several weaker than at Terror 0 (the Follower 21.0 / 22.0 / 19.7 at Terrors 0 / 4 / 5). |

Net: the ladder is softest exactly where the owner asked for "Floor VI the wall, Terror 5 really hard"
(TERRORS.md 14).

### 6.2 Every expedition at every Terror

This replaces TERRORS.md section 2's table, which predates the Watch and the later doctrines. Key: + helps, 0 neutral,
- hurts, -- hurts hard.

| Expedition (field, start sanity) | T1 | T2 | T3 | T4 | T5 |
|---|---|---|---|---|---|
| Grand Army (13, 40) | + kills feed veterans; a relic | - Steel is its signature | - leans on its 7: Pretender, Looking-Glass, Frost unseen | - 6-piece opening meets +24% on Floor I | - the Mourner always Close Quarters and Pretender |
| Dig (13, 40) | **++** two relics each elite (the spoils and a sure find) | 0 nothing in its kit spends sanity | - walls laid blind | - | - the Brand on its 3s |
| Burglars (11, 36) | + 1.5× silver buys horrors | **--** 30 limit; Lucid room falls from 9 to 6 | 0 masks hold | **--** 5 pieces on 11 places | - Family Likeness with masks |
| Order (13, 44) | + a raise each elite | **--** raise, rites and flood run on sanity | - the Drowning Vault against back-row raises | 0 raises refill losses | - |
| Kennel (20, 40) | 0 litters come from masters | - whelping against a rest 5 smaller | 0 | **0** one 4 against twenty | - the Climber always the Ebb and Turncoats |
| Asylum (12, 48) | 0 | **0/+** low sanity opens Seize | 0 Unreadable untouched | - | - Family Likeness |
| Works (10, 40) | + parts from more officers | - the Workshop against a smaller rest | **--** engines are 6s and 7s against rank bends and freezes | **--** the smallest field | **--** two rank or gate ordeals against two engines |
| Watch (13, 40) | 0/+ salvage | **0** nothing in its kit spends sanity | **--** traps set blind against Wet Powder and the Brand | - one more 4 under Wet Powder | **--** the Vigil always Wet Powder; the Watchman always the Brand |

Hit unusually hard: the Burglars (T2, T4), the Works (T3-T5), the Watch (T3, T5), the Order (T2). Barely touched: the
Kennel, the Dig and the Asylum. TERRORS.md's gate (each doctrine and track fires at Terror 5 at 70% of its Terror 0
rate) is unmeasured, and the bot still never uses the signatures, so it could not measure it yet.

### 6.3 Bugs and mismatches

| # | Where | What | Severity |
|---|---|---|---|
| T1 | ui.js:3304 | The end card says "Terror n+1 opens" on every win below Terror 5, even when nothing opened (a win below your best, or under a carried Depth). Compare `Run.terrorOpen` before and after. (`.replace(/^The /, 'The ')` there does nothing.) | Medium |
| T2 | run.js:392 vs 404-405 | `terrorSet` and `reserves` are set after Floor I's map is generated. A bot measuring Terror 1 alone (`terrorSet: [1]`) gets no extra elite on Floor I, and `terror: 5, terrorSet: [2]` wrongly gets one. Move the two lines above `generateMap`. | Medium (bot data) |
| T3 | run.js:2170-2179, 2027; ui.js:218-221 | The sealed ordeal reads off the lineup's host column (its ease, and Turncoats' pieces). HANDOFF.md:1382 left Turncoats to "the Terrors pass", which never decided it. | Medium |
| T4 | run.js:600 | The sealed second's candidates are computed from the true first, which names the first | Medium |
| T5 | content.js:3742; run.js:2097-2101 | "raises one copied piece a rank": the code makes a 1 a 3 and takes the copy's assassin away | Medium |
| T6 | run.js:1926, 2170 | The second ordeal's ease cancels Terror 4 on Floor I-V masters | Medium (design) |
| T7 | content.js:2909, 2911; run.js:594-597 | Let it sleep light and Take the harsh form act on both ordeals at Terror 5; their text says "its ordeal". The Trade bargain is silently never offered for a two-card deck at Terror 5. | Low |
| T8 | ui.js:6953 | How to play: "the horrors field more against the strength you bring". Hosts are presets now. | Low |
| T9 | ui.js:6957-6958 | How to play's Ordeals ("You see it coming", "one is dealt") says nothing of the seal or the second | Low |
| T10 | TERRORS.md:466; HANDOFF.md:28 | Still "a tenth more strength" | Low (docs) |
| T11 | TERRORS.md section 2 | Lists Light Sleepers and Known Faces as Terrors 3 and 5, with no Watch; section 14 overrides it, but nothing marks it stale | Low (docs) |
| T12 | HANDOFF.md:110 | "the Climber's fight is 5 turns shorter": the Climber has no timer now, and `masterPlan` returns no `maxTurns` | Low (docs) |
| T13 | run.js:4669-4671 | `aiTerrorBonus` reads `run.terror`, not `hasTerror`, so it ignores `terrorSet` (latent: no Terror carries `aiSkill`) | Low |
| T14 | content.js:3740 | "the inn restores 7" is hard-coded; derive it from `C.INN.restore - C.TERROR.inn` | Low |
| T15 | run.js:1345 vs 1361-1371 | Crowded Halls runs before the Reading Rooms, the Quartermaster and the dig site are placed, so it takes their rooms: the Quartermaster falls from 0.88 to 0.71 a descent | Low |
| T16 | run.js:589 | A sealed first lists ordeals already shown on an earlier floor | Low |
| T17 | content.js:3715 | A sealed second with one candidate prints no name, though the name is certain | Low |

Checked and fine:
- `library` counts as the Grand Army in the meta.
- The Watch reads a carried Depth like any other expedition.
- Old saves migrate and clamp.
- Lean Nights is paid only at set-out.
- The set-out sheet's keys, seals and tag work.
- No Terror touches `C.STARTS`.
- Terrors 3 and 5 together render both sealed lines.
- The Floor VI copy is still dealt.

### 6.4 Improvements

**A. The fix pass (no balance decision: each fix makes the code do what its text says; one session).** T1-T5 and
T7-T17:
- While sealed, build the host with the deck's lowest ease, so the column cannot tell the cards apart.
- Keep Turncoats' pieces out of the column while sealed, with an honest line ("A sealed ordeal may take up to 3 of
  your bench").
- Print a sealed second's candidates as the union over every possible first.
- Drop ordeals already shown.
- Make the Floor VI copy rise along `C.PROMOTE`, never turning the assassin.
- Run Crowded Halls after the rooms are placed.
- Derive the texts from the numbers.

Six tests would hold these in place:
- the sealed column is equal across the deck;
- no Turncoats piece shows while sealed;
- the second's list does not depend on the first;
- the Terror 5 host is at least the Terror 4 host;
- `terrorSet: [1]` has Floor I's extra elite;
- the end card names a Terror only when one opened.

**B. Make each Terror bite as it was meant to (the owner's call).** Terrors are additive, so these revise each rule
rather than replace it:

| Terror | Proposal | Why |
|---|---|---|
| 1 | **Crowded Halls: every floor holds one more elite, and every elite brings an ordeal from its floor's pool, shown on the map** (ORDEALS.md 2.6 hook 4; only ordeals that name no master) | Elites become different fights, not a free relic. You still choose your route, now knowing what each elite will do. It uses 26 ordeals that already have honesty tests. Alternative: the extra elite's spoils show two relics, not three. |
| 2 | **Lean Nights: you go down with 6 less sanity, a night's rest restores 5 less and lifts one Haunt, not all; and you go down with less of what your expedition lives on** (the Works 3 parts, the Watch 2 salvage, the Burglars 30 silver, the Kennel one runt, the Dig one find's worth, the Order one raise, the Grand Army one veteran's first lesson, the Asylum one case file) | Haunts are what CLAUDE.md says must be paid as you descend. The per-expedition line evens out who it hits (today the Order and the Burglars bleed while the Dig, the Watch and the Asylum shrug). |
| 3 | Sealed Ordeals as now, with the fix pass | It works once it stops leaking |
| 4 | **The Host Swells grows with the floor**: one more piece from the floor's next detachment on Floors I-II, two on III-IV, three on V-VI; **and every ordinary fight's strongest horror fights with Relentless** (the horrors' grants, today only in elites and masters, expansions.js:909-921) | Today it is front-loaded and near nothing deep. This scales where the curve wants it, uses the action economy the horrors already have, and shows on the board. |
| 5 | **Two Ordeals: the second comes from the floor's other master's deck first, and brings no ease** | Four pairs a master instead of one, so the seal bites again and Trade comes back; Terror 5 is then harder than Terror 4 |
| 5 (optional) | **The Vault Keeps Both** at Terror 5 (a TERRORS.md reserve): when the first Floor VI master falls, the other takes the field | "Floor VI the wall, Terror 5 really hard", without touching Floors I-V |
| 4 or 5 (optional) | **They Watch Closer**: the horrors think one floor deeper (`aiSkill: 1`; the hook is built, run.js:4667-4671) | Buys thought, never facts. It needs AI.md's skill-8 phone check first. |

**C. A reason to climb.** Today a seal opens only the next Terror. With the register (section 4):
- Terror 1 seals open the expedition's events (46) and the Hunter's Covenant (39);
- Terror 3 seals open its variant (45);
- Terror 5 seals open the gilt badges and the lore page (47).

Each expedition has its own ladder of things to win.

**D. Not recommended:**
- Open Eyes: the stare is paid on arrival now, so one more Eye is position, not pressure.
- The Tide Comes Early: it touches only stalls.
- Twin Doctrines: it overlaps the ordeals.
- Raising the horrors' extra-action ceilings: they are rarely reached.

### 6.5 Measuring

The section 14 gates remain unmeasured. The owner playtests balance, and no bot stage runs unless he asks
(HANDOFF.md). If he does, measure the fix pass first: it moves balance only where the seal leaked (T3, T4) and where
the Floor VI copy did more than its text (T5).

## 7. Decisions for the owner

1. Build the accessions register (section 4)? And should the Terror seals feed it (6.4 C)?
2. Which accessions to build first. The suggested first batch is in section 5.10.
3. The fix pass for the Terrors (6.4 A), and B1-B3: none of these is a balance decision. B1 moves the seeded reward
   draws.
4. Which of the Terror revisions to take (6.4 B), and whether to add the Vault Keeps Both or They Watch Closer.
5. Whether a variant keeps its own Terrors (5.9, item 45). Built: it shares its expedition's ladder and seals.
6. When to close `ALL_EXPEDITIONS_OPEN` (B2).
