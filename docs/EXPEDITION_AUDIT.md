# The eight expeditions: an audit (8 December 2026)

The question: are any expeditions short of content, uniqueness or special features beside the others? The owner
asked for every suggestion and fix to be built (8 December 2026); section 6 says what was built and how it measured.
Section 4 is the list of suggestions as written, made with the principles in
`docs/FACTION_CONTENT.md` section 1: a new kind is better than a new number, don't stamp one mechanic on every faction,
and don't add to a faction only for symmetry.

Sources: `C.STARTS` (js/content.js), the faction relics (`party:`) and faction-only abilities (`only:`), the faction
rules of pass 2 and 3 (js/expansions.js) and the prototypes (js/revisions.js), the rest site (`renderCamp`, js/ui.js),
the trader (`openShop`, js/run.js), `C.EVENTS`, and the bot measurements in `docs/combat-results/` (REPORT.md, 6 Dec,
quick bot, single fights; LAB.md, the Battle Laboratory). Art is even: every expedition has its ten pieces and its
rank badge.

## 1. The count

| | Grand Army | Dig | Burglars | Order | Kennel | Asylum | Works | Watch |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Field | 13 | 13 | 11 | 13 | 20 | 12 | 10 | 13 |
| Opens | start | start | Floor II | Floor III | Floor IV | Floor V | a win | Floor VI |
| Rules in the fight (doctrine and signature) | 5: Formation, Forward!, Orders of the day, Steel, remembered kinds | 6: tunnels, Pick and shovel, laying the walls, buried finds, the burrow, the Shaft | 6: disguises, Sleight, light feet, backstab, the bought horror, the Jemmy | 5: the Raise, Offerings, the flood, the Hymn, tide-marks | 6: the pack, Underdogs, the Mob, the kennel's reserve, piled dogs, the Whistle | 5: Unreadable, held down, Seize, the Restraint, Committal | 4: engines, steam, the train, Overhaul | 5: Bell Snares, Drop Grates, laying behind, the vault, Draw the Wire and its segments |
| Pass 2 and 3 rules of its own | 1 | 3 | 2 | 1 | 1 | 4 | 0 | 5 |
| Abilities only it holds | 5 | 5 | 5 | 8 | 6 | 7 | 12 | 9 |
| Relics only it is offered (+ prototypes) | 8 + 2 | 7 + 1 | 8 + 2 | 7 + 1 | 7 + 1 | 7 + 0 | 10 + 1 | 10 + 2 |
| Rest-site options of its own | none | none | none | 2: the Binding, Immersion | 1: Litters | 1: Transference | 2: the Workshop, Scrap | 1: the Trapworks |
| Trader options of its own | none | none | 3: a quarter off, selling, the stolen relic | none | none | none | none | none |
| Events only it sees | none | none | none | 2 | none | 2 | none | 2 |
| Ties to the occult layer | none | none | none | the Tide-Book, rite forms, Immersion, the Spring Tide, the flood counting rites | none | Seize (low sanity), Transference, the Locked Ward, Specimen Notes | shut out: six of its ten roles are machines, which take no flesh mutation | none |
| Second pass (a feature of its own kind) | Orders of the day | the walls, buried finds | backstab, the fence | Offerings, tide-marks | the Mob | Committal | steam | **none** |
| Third pass (what it has a lot of) | remembered kinds | the burrow | the bought horror | the flood | piled dogs | Seize | the train | **none** |
| Fight wins, classic / combat rules (REPORT.md) | 0.50 / 0.50 | 0.61 / 0.48 | 0.22 / 0.22 | 0.69 / 0.48 | 0.43 / 0.46 | 0.28 / 0.28 | 0.39 / 0.35 | 0.37 / 0.17 (0.13 on later code) |

Read across the rows: the Order is served at every layer; the Works and the Watch have the most to unlock and fit; the
Grand Army and the Dig have nothing of their own outside a fight (no rest-site option, trader option or event), and the
Watch skipped both design passes.

## 2. What the counts hide: base rules that blurred an expedition

The combat rules (6-7 Dec, docs/COMBAT.md) and the action economy (7 Dec) are played by every army, the horrors
included. Four expeditions lost part of what set them apart:

1. **The Grand Army's command.** Every army now takes two actions a turn and attacks a rank higher with support
   (COMBAT.md sections 2 and 7), and generic abilities give anyone command and strike actions (Commanding Presence,
   Vanguard, Relentless, js/expansions.js). Forward! is one extra move among many, and Formation's tie wins fell
   (0.50 to 0.46 a fight). Two of its five own abilities (Entrenched, Regimental Colours) are "+1 rank", the kind
   FACTION_CONTENT.md 1.2 warns against.
2. **The Kennel's Underdogs.** Underdogs is +1 for a 1 or 2 when another piece of yours is beside the target; support is
   +1 for any mover when another known mover is beside the target, for both sides. REPORT.md section 8: "every army, the
   horrors included, now has a +1 like the one that set the Kennel apart."
3. **The Works' rhythm.** Engines move every other turn; with two actions a turn the other pieces act twice for each
   engine turn, steam roll-ons fell (0.31 to 0.13 a smart descent), and the smart bot's descents ended earlier (floor
   4.0 to 2.0, a small sample).
4. **The Asylum's Unreadable.** The Probe reads rank by contact, and the horrors probe the Asylum most (0.46 a fight
   against 0.28 overall).

## 3. Verdict, most in need first

1. **The Grand Army: needs the most.** It is the expedition a new player meets first and the one the base rules
   diluted most. Every rule of its own is a tweak to fight resolution or an extra move, the kinds the base game now
   hands to everyone. Its track happens inside fights; it has no rest-site option, trader option or event, and the
   fewest abilities of its own (tied with the Dig and the Burglars). It does not need more volume: it needs one thing
   of a kind no other army has.
2. **The Dig: needs its treasure.** Its ground is the richest in any fight (six rules), but "treasure", half its
   theme, pays out as ordinary relics from the common pool. Nothing of its own happens outside a fight.
3. **The Watch: needs design, not volume.** It has the most relics and the second-most abilities, a rest option and two
   events. But it came after the 2 and 3 December passes and has neither a feature of its own kind nor a power that
   grows with what it gathers (traps, salvage). FACTION_CONTENT.md never says what part of the game it owns, and its
   idea bank is empty. It is also the weakest in measured fights (0.17, 0.13 on later code; before the Volume's guard,
   the Battle Laboratory's trap build lost seven fights in eight by the Volume taken).
4. **The Kennel: needs Underdogs to be its own again.** Its fight is full (the Mob, piled dogs, the reserve, the
   Whistle) and its run is fine (Litters, the pack follows, runts). Underdogs is the one rule the base game copied. No
   events.
5. **The Works: content is full; the rhythm and the occult are not.** Twelve abilities, eleven relics and a Workshop
   with a dozen fittings make it the deepest upgrade path, so it needs no more parts. Two actions a turn blunt its slow
   engines, and the occult overhaul mostly passes it by, since its machines take no flesh mutation.
6. **The Order: leave alone.** It is served at every layer (sixteen branches of its own in js/run.js, two rest options, two
   events, the Tide-Book). It is the bar the others are measured against. Its one problem is balance: it lost the most to the
   combat rules (0.69 to 0.48), winning slowly by attrition.
7. **The Asylum: leave alone.** Six fight rules, four rules of its own from passes 2 and 3, Transference, two events,
   and the low-sanity half of the occult. Its only gap, no prototype in js/revisions.js, was filled by pass 2.
8. **The Burglars: leave alone.** The owner called them full (FACTION_CONTENT.md 4.3), and the trader is their place.
   Their low measured wins (0.22) say little: the bots never use the Jemmy, Sleight or the bought horror.

## 4. Suggestions (for the owner to choose)

Each is marked with its kind, checked against FACTION_CONTENT.md section 3. Numbers are first guesses.

**The Grand Army**
- **Morale** (an unused kind: pieces that falter or rally). For example, *Rally*: when a piece of yours falls, the
  pieces beside it may make one free step back toward your line, or a horror that destroyed a piece of yours beside a
  veteran is shaken and cannot attack next turn. Morale is the one unused kind that belongs to soldiers.
- **Formation set apart from support**: the Grand Army's support counts diagonally as well (public positions, so the
  odds, the horrors' estimate and the pencil marks still agree).
- **Orders of the day of new kinds** (idea bank 4.1): *Volley*, *Dig in*, *Skirmish*, so command is a choice before the
  fight, not one more extra move.
- **Mentioned in dispatches** (idea bank 4.1): its first rest-site option, a careers layer out of the fight: a piece
  with 8 kills teaches the piece beside it.

**The Dig**
- **Artefacts** (idea bank 4.2): finds draw from a table of Dig-only relics, odd and each with a price (the mirror that
  shows the Volume's row for 6 sanity, the lamp that lights two squares).
- **The dig site** (the map, an unused kind): a room only the Dig sees, a board almost all shelving, with four finds.
- One or two events that pay in finds.

**The Watch**
- **A power for what it gathers** (the third pass, salvage): for example, with 6 salvage or more as a fight starts, lay
  one hidden Bell Snare anywhere in your half before it (a setup choice, as the walls are the Dig's).
- **The Volume itself** (an unused kind; the Volume's guard already touches it): a decoy, a trap dressed as the Volume
  until it is attacked. Hidden, never lying: the horrors' marks keep both as possibles.
- A balance look before more content, and a line in FACTION_CONTENT.md 1.1 saying what it owns, with an idea bank.

**The Kennel**
- **Replace Underdogs** with something of a kind support does not cover. Options: *Scent* (the horrors' setup, an
  unused kind): before the fight, each dog on your front row learns whether the square across the middle from it holds
  a trap, a reveal with its own printed limit; or retire Underdogs and let the Mob carry the 1s and 2s.
- One or two events that pay in litters (idea bank 4.8).

**The Works**
- **A machine's answer to the occult**: rites or pacts that act on engines, or the Workshop offering one "haunted"
  fitting with a price, so the occult layer has something for an army of machines.
- **The rhythm under two actions**: an engine that waits builds steam for each of your actions, not each turn, so the
  wait pays as it did before two actions. Measure first.

**Across the expeditions**
- **Teach the playbot the signatures.** The bots never use the Whistle, the Hymn, the Restraint, the Jemmy, the Shaft,
  Overhaul, Draw the Wire, Sleight or Seize (REPORT.md section 9), so every measured gap above compares doctrines, not
  how the expeditions really play. Balance them after that.
- Not built for anyone, so even across the eight: masters that answer an expedition, variants as unlocks, and
  achievements (idea bank 4.8).

## 5. Out-of-date lines found on the way (all fixed)

- FACTION_CONTENT.md 1.6 says boards are 8×8; they are 7×7 (CLAUDE.md).
- FACTION_CONTENT.md 1.1 names what seven expeditions own; the Watch is missing.
- WATCH.md says the Watch fields 14; `C.STARTS.watch.cap` and EXPEDITIONS.md say 13.
- EXPEDITIONS.md's last paragraph says pass 2 is "off until the owner switches them on"; every flag is now a base rule.

## 6. Built (8 December 2026)

The owner: "build the suggestions and make the fixes as well". Every suggestion of section 4 is built as a base rule
(no flag but `steamActs`, which the classic rules turn off); the fight's side of the new rules is in `js/fieldwork.js`,
the run's in `js/run.js`; `test/expedition-audit.test.js` holds them. docs/EXPEDITIONS.md (its last section),
docs/WATCH.md and docs/FACTION_CONTENT.md (the kinds table) describe them.

| Expedition | Built | Kind (section 3 of FACTION_CONTENT.md) |
| --- | --- | --- |
| Grand Army | morale (a veteran's kill: the horrors beside it falter, no attack next turn); Formation's diagonal support; Volley, an order of the day; Mentioned in dispatches at rest sites | freezing (a new reason), teaching between pieces (new) |
| Dig | three artefacts from its finds alone (the Smoked Mirror, the Miner's Lamp, the Lead Curse Tablet; a price per use, never a count); a dig site each floor; the Fallen Gallery and the Old Trench | private knowledge, showing pieces of both sides (new) |
| Watch | the strongroom; the cache | guarding the Volume, pieces for one fight |
| Kennel | Scent in place of Underdogs; the Whelping Box and the Rat-Pit | private knowledge (of the setup) |
| Works | Possession at the Workshop; steam for every action waited | the occult for machines (new) |

Not built: *Dig in* and *Skirmish* as orders of the day. Dig in would be a defence a rank higher (Entrenched has it)
and Skirmish one more extra move, the two kinds the Grand Army had too many of; Volley is a strike, which it lacked.

**The playbot uses the signatures** (tools/playbot/players.js `sigCall`, `sigTell`). Each one held and open is weighed
on the search's own worlds, with a price for the sanity it costs and for each piece of yours it shows; the Jemmy and
the Smoked Mirror only tell, so they go by a rule. While a wire stands, the look-ahead plays the horrors on the game's
own AI: the frozen reference scorer predates the wire and walked its horrors into it (measured: the Watch fell from 10
wins in 12 to 7 until that was fixed).

**Measured** (the smart bot, Floor III fights, the same 12 seeds each, `--cfg '{"signatures":false}'` for the column
without):

| Expedition | Wins with its signature | Without | Used |
| --- | --- | --- | --- |
| Grand Army | 11 | 11 | Steel 6, Forward! 10 |
| Dig | 10 | 9 | the Shaft 12 |
| Burglars | 8 | 7 | the Jemmy 12, Sleight 12 |
| Order | 12 | 12 | the Hymn 12 |
| Kennel | 11 | 11 | the Whistle 12 |
| Asylum | 10 | 11 | the Restraint 9 (Committal authorised 7) |
| Works | 7 | 7 | Overhaul 0 (a lone fight holds no parts) |
| Watch | 10 | 10 | Draw the Wire 8, in 5 fights |

Twelve fights a side tell a gap of three or more, not of one, so the signatures move no expedition's fights much in the
bot's hands; the Works and the Burglars are the hardest of the eight at Floor III here. **Steam for every action**: in the
same twelve Works fights, 7 roll-ons at full steam against none without it, and 7 wins either way. The next balance
look should be whole descents (`batch.js --mode descent`), where Overhaul, the cache, the artefacts and the events act.

