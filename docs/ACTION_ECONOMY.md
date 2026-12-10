# The action economy

The owner's three addenda of 7 December 2026 (action generation, build diversity, the eight expeditions) asked for power
that comes from **opportunities** as well as from ranks: extra moves, steps, attacks and reconnaissance, earned by
officers, terrain, deception, sacrifice, packs, deduction, steam and traps, each expedition by its own road. This page is
the design, the audit that came before it, what was built, how it is switched, and what is left.

Pieces are called by their role and rank, 7 down to 1. Everything new was built **behind a feature flag** (section 3).
Since 7 December 2026 every flag is a base rule of the game (the owner: "I want everything implemented into the game as
the base rules that all other features will be built upon"): `Engine.standardFlags` is every flag, every descent plays
them, and Settings has no Experimental rules. A flag survives as a switch a test uses to compare with the classic rules
(`flags: ['classic']`, or `'-id'` for one).

## 1. The audit: one slot for every extra move

What the code did before this work (js/engine.js "Extra moves", js/combat.js "the queue", js/rules.js).

- **One slot.** `s.extra[side]` held at most one extra move: `{ armed | primed, lock, noAttack, noHidden, oneStep,
  noVolume, openTarget, src, counted, left, standDown, stay, ifEmpty, ownerOnly, optional, bonus, freeAfterStep, by,
  thenChain }`. `armExtra` wrote it; `armRefusal` refused when the fight was over, it was not the side's turn, an
  `ifEmpty` source found the slot taken, the turn had made three moves (four under two actions a turn; the Signaller’s
  Flags’ copies add more), or no legal move existed under the lock. `rawMoves` filtered every move through the armed
  slot's lock.
- **A queue only for the combat rules.** Exploitation's step and the Forbidden Manuscript's move waited in
  `s.memo[side].xQueue` behind the slot (`popQueue`, `expArmQueued`), armed after the slot emptied in the same turn, and
  were said as "offered and passed up" when they found no move. No relic or doctrine used it.
- **Blanket suppression.** Most sources refused to grant when the slot was taken (`s.extra[side]`) or when the move
  that triggered them was itself an extra move (`ctx.extra`), so two earned actions never met:

| Source | Grants | Suppressed by an armed or primed slot | Suppressed when the trigger was an extra move | Notes |
| --- | --- | --- | --- | --- |
| Forward! (Grand Army) | a primed move by a different piece after the next move | yes (canUse) | first move only | its primed follow-up was **silently overwritten** when that first move earned another extra move (the Storming Ladder step) |
| The Hobnailed Boots | same piece may follow after a non-attacking step | through Forward! | through Forward! | rides on Forward! |
| The Storming Ladder | the killer steps one square, or Stay (Z) | no: armed by `killed`, first of the move | no | The Signaller’s Flags waits behind it (`thenChain`) |
| The Signaller’s Flags | another unmoved piece moves; attacks only revealed, never the Volume | no | no | deferred to the Storming Ladder by a pairwise check |
| The Fallen Officer’s Sword | the avenger moves twice | yes (`avengeArms`) | counted chain only | Fleet stood aside for it by a pairwise check |
| Full Steam (Works) | the engine moves again after a full-steam win | yes (`armed` only) | no | the Broken Spring could only replace it |
| Marshal's Order | an adjacent friend moves | yes (`ifEmpty`) | yes | |
| Lockstep | the sapper moves again after a first-move trap clear | yes | yes | |
| Fleet x2+ | the runner runs again | yes | its own only | The Fallen Officer’s Sword check |
| Flywheel | a paid free step | yes (canUse) | n/a (action) | |
| Wake Step, Living Mine | banked free steps | yes (canUse) | n/a (action) | the trap's free step zeroed its Creeping charges |
| The Pathfinder’s Tape | an adjacent friend moves after a first-move trap clear | yes (`ifEmpty`) | yes | |
| The Funeral Bell | an adjacent friend steps after a return | yes (`ifEmpty`) | no | |
| The Red Fuse | the assassin moves again | yes (`ifEmpty`) | yes | |
| The Curator’s Red Catalogue | a banked primed move | yes, and first move only | n/a (action) | |
| The Hue-and-Cry Rattle | a free step after an enemy draw-back | yes (canUse) | n/a (action) | |
| The Ropewalk Petition | free steps a fight | yes (canUse) | n/a (action) | |
| The Empty Cartridge Box | a banked step next turn | yes, and before any move | n/a (action) | |
| The Post’s Standing Orders | the piece behind follows into the square | no | no | automatic |
| General Ashby’s Whistle | refreshes spent Forward! uses | no | no | does nothing without Forward! |
| Wrenhaven Countermarch | a winning defender takes the attacker's square | no | no | automatic |

- **Silent overwrites.** Two sources arming in one move overwrote each other where neither checked: the primed
  Forward! lost to any extra armed by the move it was waiting on.
- **The move cap.** Three moves a turn (four with two actions), shared by every source, so stacked tempo relics capped
  each other long before any loop could form. Since the owner's word of 7 December 2026 the cap binds the horrors
  alone (section 10).
- **Free actions** (`fx.shift`: The Hue-and-Cry Rattle, the Ropewalk Petition, the specialists' steps, Flywheel, the Shaft, the
  Whistle) move a piece without `applyMove`: no `afterMove`, no movedThisTurn entry (except the Empty Cartridge's own),
  no steam spent, and the Watch's wire is sprung by `shiftPiece` itself.

## 2. The grant system (js/grants.js)

Everything here is switched by the **`grants`** flag; without it every source answers its old test and every fixture
plays as before (the whole suite says so).

- **A grant** is an extra action a side has earned this turn: `{ src, type, lock, oneStep, noAttack, attackOnly,
  openTarget, noVolume, optional, standDown, then }`. Its **type** says what it lets a soldier do:

  | Type | What it allows |
  | --- | --- |
  | Step | one square, no attack |
  | Move | a move, no attack |
  | Strike | an attack only (`attackOnly`: the engine offers no other move under it) |
  | Act | a move or an attack |
  | Recon | learn of a hidden horror (with the flag a Prod or the Pilot’s Sounding Lead may spend an armed Act or Command) |
  | Swap | two soldiers side by side trade squares |
  | Command | another soldier moves or attacks |
  | Advance | a move, then an attack by the same soldier (`then`: the engine arms the attack after the move) |

- **The registry.** Every source of extra actions declares itself (`Engine.defineGrant(src, { type, origin, what,
  duringExtra, selfChain, declinable, triggers, banked, automatic })`): what it grants, who may take it, whether a move
  made under another grant may trigger it, whether it may chain itself. `test/grants.test.js` checks that every source
  the rules arm is in it.
- **The pending list.** The engine still has one slot, `s.extra[side]`, for the grant being taken (so every move filter,
  view and save reads it as before). With the flag a grant that arrives while the slot is taken no longer refuses or
  overwrites: it joins `s.memo[side].xQueue` (the list the combat rules already used) and is armed, in order, when the
  slot frees, in the same turn. Forward!'s primed second move is kept when its first move earns another grant (it was
  silently overwritten before).
- **Choosing.** Take another first (U) arms a waiting grant and puts the armed one back at the head of the list. Decline
  (Z) passes up any armed grant with the flag. Decline all (Y) passes up every grant and ends what is left of the turn.
- **Per-effect policy instead of blanket suppression.** Each rule asks `Engine.grantBlocked(s, side, src, ctx, legacy)`:
  without the flag it answers the rule's own old test; with it a source is refused only when the trigger was a move made
  under itself (no self-triggering, unless a counted chain such as the Fallen Officer’s Sword), when it is marked `duringExtra: 'never'`,
  past its own ceiling, or past the turn's. Banked free actions ask `Engine.grantOpen` and may be taken while a grant
  waits. The pairwise exceptions (the Storming Ladder’s `thenChain` waiting for the Signaller’s Flags; Fleet standing aside for
  the Fallen Officer’s Sword) are not consulted under the flag.
- **The bank** (js/revisions.js). A grant earned when it cannot be taken at once (on the other side's turn, or for a
  soldier that must wait) is kept in `s.memo[side].bank`, seen by its owner alone, for the rest of the fight or until its
  soldier falls. Draw (J) takes one: a kept free Step is taken at once (a shift, no move of the turn's); any other, drawn
  before the turn's first move, primes and is armed after that move (in the classic rules a turn's one move would
  otherwise be spent on it); after a move it is armed at once. A source that keeps one action a copy at once (Readied
  Blade, Unseen Hand, Colonel's Face, Drop Grate, the Ratchet, the flagged Muster and Chalk) keeps one counted entry
  (`n`), and a draw gives up one copy: a count the doublers saturate (`Engine.MANY`) is a number, never a list that
  long. An order armed once a copy (General Ashby’s Whistle, a Leaf of Obadiah’s Grammar) stops at the side's living pieces, since
  each needs a soldier that has not moved.

## 3. The relic revisions (js/revisions.js), each behind its own flag

The flag ids are the keys; a run holds a flag in `run.flags` (`Run.setFlags`), every fight puts it on the player's mods
as `xf_<id>`, and the relic's printed text swaps to the revision while the run holds it (`Content.applyRevisions`).

| Flag | Relic | Was | Now | Limits (copies raise them) |
| --- | --- | --- | --- | --- |
| `forcedMarch` | The Hobnailed Boots | Forward!'s second move may go to the same piece after a step | March (an action), before the first move: if that move is not an attack, the same soldier moves again, no attack; Forward! keeps its lock | twice a fight a copy |
| `chainCommand` | The Signaller’s Flags | a soldier that has not moved, revealed only, may move; attacks only revealed horrors | a Strike: any soldier that has not moved, hidden or not, must attack a revealed horror (never the Volume) | three a fight a copy |
| `blackPowder` | The Black Powder | assassins beside an assassination fight higher | one of them strikes at once | once a fight a copy, times the Silver Dagger |
| `bayonet` | The Uncleaned Bayonet | the winner fights higher on its next attack this turn | as before (the ledger fixed for everyone), and the winner strikes again if a horror stands beside it | once a turn a copy |
| `generalsWhistle` | General Ashby’s Whistle | every third win gives back a spent Forward! (the Grand Army only) | every third win: a soldier that has not moved may act at once (any expedition); the Forward! still comes back | one Act a copy |
| `theOpening` | The Pathfinder’s Tape | a soldier beside the trap-clearer moves | an Advance: it moves, then may attack | once a fight a copy |
| `redCatalogue` | The Curator’s Red Catalogue | every fourth horror revealed in combat banks a primed move by a different piece | every third different horror identified (revealed by any means, or narrowed to one kind by what the side knows; deduped by piece) is an entry; spent at any point of the turn for an Act | one Act an entry a copy |
| `killingField` | The Beaters’ Rattle | +1 rank against a horror with three of yours around it | destroying such a horror: another of those soldiers strikes | once a turn a copy |
| `spearhead` | The Column Drill-Book | +1 rank with a friend directly behind | a winning attack so supported: the friend behind follows (Move) | once a turn a copy |
| `officersGuard` | The Orderly’s Armband | ranks 1-3 beside a revealed 6 or 7 fight higher | a 1-3 that moves away from such an officer without attacking takes one more Step | once a turn a copy |
| `fourthRegiment` | The Fourth’s Tankards | a 4 with two revealed 4s beside it fights higher | a 4's winning attack: another 4 within two squares acts | once a turn a copy |
| `lastWill` | The Half-Signed Will | the nearest mover to a fallen soldier fights higher | it keeps a Strike (the bank) | one held a copy |
| `secondMuster` | The Sergeant’s Roll-Call Board | the chosen neighbour of the first reserve fights higher | it keeps a Strike a copy | once a fight |
| `brokenSpring` | The Broken Spring | transfer one steam instead of the roll-on | transfer and still roll on | once a roll |
| `watchChalk` | The Watchman's Chalk | the first soldier on the chalk mark fights higher | it strikes at once (or keeps the Strike, if it entered on the horrors' turn) | one a copy |
| `perfectReading` | A Leaf of Obadiah’s Grammar | +1 rank while every horror mover is revealed in combat | while every horror mover is identified (seen, or narrowed to one kind), the first move of each turn is followed by another soldier's Move | one a copy |
| `grandHunt` | The Cape Hunt’s Game Book | 18 silver for destroying every horror mover | 18 silver for winning by the Volume or an objective | 18 a copy |
| `perfectExpedition` | The Unmarked Casualty Return | 12 silver for no fall at all | 18 for no fall, 12 for one | as much again a copy |

Every arming is optional (Stand down X, or Decline Z with the grants flag). A rank the revision replaces is switched off
in the engine's growth while the flag is on. `test/revisions.test.js` checks each one on and off.

## 4. The abilities

- **Blooded** stays the vertical road: rank by wins.
- **Battle Rhythm** (`battleRhythm`) duplicated it (rank by wins in a row). Flagged: a soldier that wins two attacks in a
  row may strike again at once (once a turn a copy); no rank.
- **Brotherhood** (`brotherhood`): when a friend beside it falls it keeps a Strike (one held a copy); no rank.
- Preserved as they are: Giant-killer, Ironclad, Grudge, Shade, Steady, Rallying, Forgery-sense, Barbed, Light-footed,
  Fleet, Marshal's Order, Lockstep, Wake Step, the Living Mine (its own free step no longer spends Creeping's charge).
- Convertible, built in pass 2 (section 12.1), each under its own flag: Patient Hunter, Standard Bearer, Colonel's Face,
  Groundreader, Cartographer, Signaller, Warden, Mason, Bodyguard, Recruiter, Hollow Return. The new abilities the
  addendum lists are built too, each with its grant type: Quickstep a Step, Field Scout a Recon, Readied Blade a kept
  Strike, Vanguard an Advance, Chain Scout a Recon after a Recon, Opportunist a Strike after a draw-back, Relentless a
  Strike after a win, Commanding Presence a Command, Unseen Hand a Swap, Deathless Advance a Step on rising, Perfect
  Instinct a Recon when identified.

## 5. The fixes (section 8 of the first addendum)

| Problem | What was done |
| --- | --- |
| Single-slot suppression; blanket bonus-action prohibition | the pending list and per-source policy (section 2), under `grants` |
| Hardcoded pairwise exceptions | The Storming Ladder/Chain and Fleet/the Fallen Officer’s Sword not consulted under `grants` |
| Premature turn end after recon | with `grants`, Prod and the Pilot’s Sounding Lead may spend an armed Act or Command, and the turn goes on to the grants still waiting (`useAction`) |
| Expiry and resource consumption | a refused grant spends nothing (`applyGroup` skips spend, count and memo when the arm is refused); the bank lasts the fight; per-turn counts read the turn key |
| Move versus `fx.shift` | documented: a shift (free step) fires `moved`, not `afterMove`, keeps steam and is no move of the turn's; Flywheel's shift is marked so the engine builds no steam that turn |
| Forced movement | The Post’s Standing Orders and Wrenhaven Countermarch stay automatic shifts; they trigger nothing that needs `afterMove` |
| Steam timing; resting engines | the roll-on waits behind an armed grant with `grants` instead of being lost; a resting engine's rest applies to extra moves (the filter runs on the move list) |
| A dragged engine counted as unmoved | `expeditionFixes`: it builds no steam that turn and its steam is spent |
| Per-soldier bonuses overwritten by another soldier's attack | The Uncleaned Bayonet’s ledger is per soldier, for everyone (an old save's one-slot ledger is still read) |
| The Living Mine spent Creeping's charge | fixed for everyone (a trap's own free step keeps it) |
| A Leaf of Obadiah’s Grammar: revealed versus inferred | the revision counts identification by deduction (`s.facts`, one kind left) |
| Ordeal triggers, master awakening, per-turn sanity | unchanged: they count turns and falls, not actions, so extra actions do not speed them; a master's wake by turn number is not hastened |
| Tide-reveal versus anti-stall | unchanged: pressure counts rounds with no fall or show; extra actions that destroy or show reset it, as moves do |
| Reserve and resurrection loops | bounded by each rule's own count (copies a turn) and the event depth (a nested event past depth 1 is said, not applied) |
| Twin Glass and Copying Press | copies fold into each count; the ceilings below hold whatever the count (tested with `Engine.MANY`) |
| Hidden-information leakage | the bank, the Catalogue's entries and owner-only waiting grants are removed from the other side's view; a lock on a hidden soldier is blinded as before |
| The Watch's wire anchors | unchanged (no revision touches them) |

## 6. The expeditions

Each expedition's audit and its prototype (flag group `faction`), by its own road:

- **The Grand Army** (officers, formations). Forward! with `grants` is a genuine extra action kept against any other
  grant. `steelStep`: Steel's draw-back is an orderly withdrawal: the attacker may step one square at once.
  `pressAdvantage`: when a Forward!'s second move wins an attack, the soldier that made the first may strike. Steel and
  the Lantern overlap (both draw back a losing attack); the fight keeps both, and Steel's step is what sets it apart.
  Pass 2 (section 12.2): optional veteran promotions and every milestone a fight counted (`veteranChoice`), and the
  abilities Commissioned, Entrenched, Seasoned, Regimental Colours, Lead from the Front.
- **The Dig** (terrain, tunnels). `openPassage`: a 3 that knocks down shelving keeps a free step. Pass 2: demolition and
  the burrow as maneuvers (`digManeuvers`), the Shaft's step or strike on surfacing (`shaftStrike`), a kept move when the
  burrow opens (`burrowRun`), and the abilities Shoring, Excavator, Breach Engineer, Subterranean Hunter, Surveyor.
- **The Burglars** (deception, assassination). `jemmyStep`: the Jemmy's peeker keeps a free step. `cleanGetaway`: a 1
  that wins steps away at once, once a turn. Pass 2: Sleight's kept move (`sleightStep`), a bribed horror's kept
  move (`bribeMove`), and the abilities Cat-footed, Second Story, Inside Man, Cutpurse, False Trail. Checked: an identity exchange (Sleight, trades)
  never resets an action spent this turn (`movedThisTurn` holds piece ids, and a trade moves faces, not ids).
- **The Order** (sacrifice, resurrection). The engine's Raise already takes any fallen piece as its target; the run
  screen's Raise raises the one `Run.raiseTarget` picks, and under `raiseChoice` any other fallen soldier you choose. `deathDoor`: a piece the Raise stands up keeps a free step. Checked: the Hymn's
  fused piece takes both pieces' abilities once (no charges are copied), the Barnacled rest applies to extra moves, and
  the Hollow cannot attack by any grant (its move list has no attacks, and every grant filters that list). Pass 2: the
  tide-marks Saltbound, The Returned, Consecrated, The Vessel, Joined in Prayer (drawn only by the Binding).
- **The Kennel** (packs, surrounding). `theChase`: when a dog wins, another dog within two squares may run (Move), once
  a turn. Underdogs and the combat rules' support both reward a friend beside the target: kept, as Underdogs is the
  Kennel's own. The Mob stays a turn-end rule. Pass 2: the Whistle as a collective maneuver with a preview
  (`whistleManeuver`; a pile moves whole with its top dog), and the abilities Burrower, Pack Guard, Scent of Blood, Runt,
  Den Mother, Pack Leader.
- **The Asylum** (recon, deduction). The Curator’s Red Catalogue and a Leaf of Obadiah’s Grammar revisions are its natural engine (the lab's
  recon build plays the Asylum). Pass 2: a Committal record for each Restraint (`committalRecords`), Seize's sanity through the
  action costs (`expeditionFixes`), Clinical Insight, Admission keeping an ability for 4 sanity more (`admissionAbility`),
  and the abilities Observation, Clinical Detachment, Attendant's Grip, Treatment Response, Specimen Notes (the
  mutation-sanity ability), Compulsion.
- **The Works** (steam). With `grants` the roll-on is an independent extra action that waits behind any other and the
  Flywheel's paid step may be taken while a grant waits; the Broken Spring revision transfers and still rolls on;
  `expeditionFixes` makes a dragged engine count as moved. `overdrive`: once a fight an engine at full steam vents it all
  and acts again after the next move. Pass 2: the fittings Pressure Chamber, Reinforced Piston, Counterweight, Emergency
  Valve, Auxiliary Drive, Salvage Arm, Synchronized Gears, and a variable steam capacity (`Engine.steamCap`).
- **The Watch** (traps, wire). The wire anchors are untouched. `soundAlarm`: a trap or wire kill gives the nearest
  soldier a kept Strike (three a fight). `recoverLine`: every third trap or wire kill returns one salvage part (two a
  fight); salvage is the existing trap bag, so one pool. Kill attribution: a kill counts as the trap's when the killer is
  a trap or the wire sprang. Pass 2: Draw the Wire again (`wireRedraw`), Advance the Line, Drop Grate's own steps (`grateSteps`), the
  Volume's guard, and seven refits.

## 7. On the screen

No dialog per grant (the owner's "little on the screen"). The hint under the board says the armed grant on one line:
its source, its kind, who may take it, and how to pass it up; the grants waiting are named after it ("Then: ..."). The
actions panel shows Take another first, Decline all, Draw and the prototypes' actions only while they may be used, with
the keys the engine gives them. Every flag is a base rule (7 Dec 2026), so there is no setting for them: every
descent plays them, and a descent saved without one takes it as it loads.

## 8. The power audit

`node tools/power-audit.js` writes docs/POWER_AUDIT.md: every relic, ability, mutation and rite by its primary and
secondary dimension of the ten (printed rank, effective strength, horizontal development, army size, action generation,
information, battlefield control, mobility, survivability, economy) and its verdict (preserve, migrate, convertible,
redundant, weak, contradictory, overpowered), with reasons. The redundancies it names: Battle Rhythm with Blooded, the
Curator’s Red Catalogue’s primed move with Forward!, the Netmender’s Pincers and Underdogs with the combat rules' support (kept, each the core of a
build), Steel with the Lantern. Thin dimensions: printed rank and horizontal development lead no ability, and mobility
leads no relic.

**Mutations and rites.** The four mutations each carry their drawback already (Gills never draws back; Many-jointed
fields on the front row; Lidless costs a sanity a fight; Pale Hunger starts face up). Their action forms are built in pass 2
(section 12.3), each under its own flag and each keeping its drawback. The rites trade sanity for one fight's rule (2 to
4) and none was changed (no global sanity rebalance); three new rites that buy an action, priced per reading, join them
under `riteActions`.

## 9. Build diversity and the Battle Laboratory

`node tools/playbot/lab.js --seeds 16 --floor 3` fights seventeen builds, each on the same seeds with no flag and with
every flag, and writes docs/combat-results/LAB.md (victory rate, turns, player moves a turn, attacks, grants fired,
grants passed up, kept actions taken, casualties, decisions and actions). Twelve hold relics (swarm, elite, champion,
mobile traps, action engine, sacrifice, recon, mutations, formations, assassination, economic, hybrid); five, added in
pass 2, hold abilities instead (`cfg.quirks`): the eleven new abilities, eight conversions, six Works fittings, four
Watch refits, and the four mutations whose forms are flagged. With the flags off a held flagged ability is no ability
at all (section 12.5), so each pair still differs only by the flags. The builds are controls only: nothing in the game
deals rewards by archetype or shows one, and no encounter scales against a build.

What the first run says (8 seeds, the naive playbot; direction, not size): the flags raise the grants fired in every
build and never lower a win rate; the economic (Works) build gained most (one win in eight to four), the sacrifice and
formation builds one more each; the action-engine build won as often in fewer turns and fewer clicks; builds that do not
lean on actions (swarm, elite, hybrid) are unchanged, so the action economy is not mandatory. The trap build (the Watch)
lost every fight both ways, seven of eight by the Volume taken: walking traps leave the Volume's guard. That is the
archetype-protection finding to act on next (the playbot's placement, or a Watch rule that keeps a trap beside the
Volume); the action economy does not cause it.

**The larger run (pass 2).** 16 seeds at Floor III (docs/combat-results/LAB.md) and 12 at Floor V
(docs/combat-results/LAB-floor5.md, `--seeds 12 --floor 5`), the naive playbot, no error in either. Direction, not size:
one fight is 6 points at Floor III and 8 at Floor V.

- With every flag on, the flags themselves cost nothing: the Grand Army with no ability held wins 7 of 12 at Floor V
  either way, and at Floor III no relic build loses a win.
- The trap build gains most from `volumeGuard`: 4 wins in 16 off, 8 on at Floor III; 1 in 12 off, 3 on at Floor V.
- The Works builds (relics, or fittings) gain at both floors (Floor III 6 of 16 to 9 and 8; Floor V 1 of 12 to 3), and so
  does the recon build at Floor V (1 to 3). The conversions and the mutation forms change no result: they fire (1.8 and
  4.3 grants a fight at Floor III) without winning or losing a fight.
- The new-abilities build loses: Floor III 8 of 16 to 6, Floor V 7 of 12 to 1. One ability at a time at Floor V names the
  cause: eight of the eleven change nothing (7 of 12), Vanguard costs one, Quickstep two, and Unseen Hand five (2 of
  12). The trace shows why: the playbot takes every kept action as soon as it opens, so it swaps on its first turn,
  puts its runner on the front row, and then throws it at a horror. That is the playbot's policy, not a rule at fault
  (holding Unseen Hand without the swap's "seen to move" loses the same); a player chooses when to swap. Read it as: the
  three need judgment, and the naive playbot has none.
- Other changes are of one or two fights (Floor V formations 7 of 12 to 5, elite 8 to 7), within the noise.

The reward mix (the second addendum's support, complement and wildcard draws) is in the game in part, unchanged by
this work: every relic card on a reward screen, the master's card and the Dig's first find are drawn with affinity
(`relicDraw` with `affinity`: a relic weighs 1 + 0.33 for each tag it shares with what you hold, up to 2, and a little
more when its formation matches the pieces you field), which is the support draw; the trader's first two relics and
the Dig's second find are drawn plain, which is the wildcard. The complement draw (a relic of a kind you do not hold yet) is built in
pass 2 under `complementDraw` (section 12.4); without the flag every seeded draw is what it was. No card names an archetype.

Earned power versus exploits: every chain is finite (section 10); the self-trigger ban stopped the doubled Bayonet at one
strike; nothing in the lab reached the turn's ceiling.

## 10. Safety

- No source is triggered by a move made under itself, unless it is a counted chain (the Fallen Officer’s Sword).
- One grant per rule per event (the engine's event scope); a nested event past depth 1 is said, not applied.
- **Your turn has no ceiling.** The owner, 7 December 2026: "the AI needs a limit for amount of extra actions they can
  make per turn, but the player should not. Do not limit the players fun or ability to make a broken build." Your side
  has no move cap (classic or flagged), no ceiling of grants and no emergency guard (`Engine.uncapped`); each of your
  sources stops at its own printed limits (twice a fight, once a turn, a counted chain) and never triggers itself, so a
  chain ends when its sources do. Your turn needs your hand for every move, so it cannot run on by itself; the bots'
  fights stop at their own ply limits.
- The horrors' turn: a source grants them at most six times a turn (`SOURCE_CEILING`), at most sixteen grants a turn
  (`GRANT_CEILING`), at most eight moves (`ACTION_CEILING`; four without the flag, three in the classic turn), and the
  emergency guard (`EMERGENCY_MOVES`, 48) ends a runaway horrors' turn whatever is pending.
- Information rewards are deduped by piece (the Catalogue); a kept action dies with its soldier.
- The horrors' ceilings end their turn, never the fight.

## 11. What is left

- Every flag is a base rule since 7 December 2026 (the owner: "I want everything implemented into the game as the base
  rules that all other features will be built upon"); none waits for approval.
- Balance: the larger lab run (section 9) gives direction, not size; the gates are unmeasured.

The wire segments, the Committal authorise-or-decline step and the global sanity rebalance, listed here before, are built
behind their own flags in pass 3 (section 13).

## 12. Pass 2: the rest, behind flags

Everything section 11 listed as not built, each item behind its own flag (group in brackets), off until the owner
approves it. A fight with no flag on is the same fight, byte for byte (the classic-wins fixture checks it).

### 12.1 The abilities (`ability`)

The eleven new abilities and the eleven conversions above. A kept action (the bank, key J) dies with its soldier, and a
count kept for one soldier follows the soldier through Sleight's identity trade. Two rules that keep actions on the same
event both keep them: the engine merges bank writes against what each rule read (`mergeBank`).

### 12.2 The expeditions (`faction`, and each expedition's `ability`)

- **The Grand Army**: `veteranChoice` (promote, or keep the rank and learn an ability; every milestone in a fight counts);
  Commissioned, Entrenched, Seasoned, Regimental Colours, Lead from the Front (veteran abilities).
- **The Dig**: `digManeuvers`, `shaftStrike`, `burrowRun`; Shoring, Excavator, Breach Engineer, Subterranean Hunter,
  Surveyor.
- **The Burglars**: `sleightStep` (one kept move shared by the two soldiers traded), `bribeMove`; Cat-footed (a rule's
  look takes the disguise instead), Second Story, Inside Man, Cutpurse (silver for each backstab kill), False Trail. A
  backstab is recorded only when one is struck.
- **The Order**: `raiseChoice` (the Raise screen's Another button); the tide-marks Saltbound (defends higher beside your
  flood, never draws back), The Returned (its first rising keeps an attack; its fall costs a sanity more), Consecrated
  (starts revealed; fights one rank higher once your side has read a rite), The Vessel (its first fall gives back 2
  sanity; it is never raised), Joined in Prayer. The tide-marks come only by the Binding, never as a common ability.
- **The Kennel**: `whistleManeuver` (the Whistle keeps the turn; a first click shows the steps); Burrower (through a pile
  as one step), Pack Guard, Scent of Blood, Runt, Den Mother (when it falls, the kennel sends out one more), Pack Leader.
- **The Asylum**: `committalRecords`, `clinicalInsight` (a horror identified for the first time keeps a free step; those
  known at the start never count), `admissionAbility`; Observation, Clinical Detachment, Attendant's Grip, Treatment
  Response, Specimen Notes, Compulsion.
- **The Works**: seven fittings at the Workshop under their flags (`Run.fittingsFor`), an engine's alone: Pressure Chamber
  (full steam is four: `Engine.steamCap` replaces the fixed three in the steam rule, the Broken Spring, Overdrive, the
  badge and the full-steam attack), Reinforced Piston, Counterweight, Emergency Valve (a draw-back paid with two steam or
  more), Auxiliary Drive (a step on a resting turn), Salvage Arm (parts for traps cleared), Synchronized Gears (steam to
  the engines beside after a steam-powered action, once a turn). Fittings are never drawn as common abilities.
- **The Watch**: `wireRedraw` (once the wire's own use is spent, it is drawn again once a fight: to reconnect a cut wire
  or move a standing one; one wire at a time), `advanceLine` (a won vault keeps the vaulted trap a free step, once a
  turn), `grateSteps` (a Drop Grate keeps free steps of its own instead of moving as Creeping does; a kept step no longer
  spends a Creeping charge, and a grate's step shows it), `volumeGuard` (a trap beside your Volume steps only to another
  square beside it: the lab's trap build lost seven fights in eight by the Volume taken; with the guard it wins twice as
  often, section 9). Seven refits at the Trapworks
  (`Run.trapFittingsFor`): Reinforced Spring (a sapper's clearance holds, once a fight a copy; the fight's result is
  'held'), Ratchet, False Housing, Signal Bell (the Bell Snare's check, one square further a copy), Counterweight (movers
  beside it defend higher), Extended Spool (one more redraw while it stands), Folding Mechanism (a diagonal step when the
  trap may move). The trap army's defeat was audited: a side with only traps left has no mover and loses as before, and
  no trap step or vault can take the Volume (a trap never attacks).

### 12.3 Mutations and rites (`mutation`, `rite`)

Each mutation keeps its drawback; its action form is its own flag. `gillsStep`: after it moves onto water without
attacking, a step more (once a fight). `manyJointedStrike`: after it moves without attacking, an attack on the diagonal
(once a fight; the grant allows only diagonal attacks). `lidlessWatch`: ending a move beside a hidden horror keeps a Recon
(once a fight). `paleHungerAdvance`: after its attack destroys a hidden horror, a step and then an attack (once a fight).

`riteActions` adds three rites, offered (the Spring Tide, the Reading Room) only under the flag, each read for its own
sanity per use, each naming a soldier on the board: The Hastened Step (2 sanity: a kept free step), The Drawn Blade (3:
a kept attack), The Opened Eye (2: a kept Recon). The other rites and every price are unchanged.

### 12.4 The reward mix and the horrors (`reward`, `horrors`)

`complementDraw`: the trader's second common relic and the Dig's second find are drawn as complements: a relic none of
whose tags you hold weighs as much as affinity can make one (`C.AFFINITY.max`), any other weighs 1. With the support
card (affinity) and the plain card, a screen holds the three of the addendum, and no card names an archetype.

`horrorGrants`: in an elite or master fight the strongest horror fights with Relentless, and a master's next keeps an
attack for later (Readied Blade), those two abilities' flags on for the horrors' side alone; their grants follow the
pending list as yours do. The horrors' chooser draws what they
keep (`chooseBanked` in js/ai.js): a kept Recon whenever it can look, a kept attack when its soldier stands beside a
shown piece it beats; kept steps stay kept. The playtest bot keeps its own bank policy (tools/playbot/sim.js). The bank
stays hidden from the other side.

### 12.5 Fixes found on the way

- Two rules keeping actions on one event no longer overwrite each other's (the bank write merges).
- Unflagged state is untouched: the backstab record, the rites-read count and a converted horror's former abilities are
  kept only under their flags (the classic-wins fixture had drifted with the backstab record).
- A kept free step of a trap no longer spends its Creeping charge.
- Fittings and tide-marks no longer leak into the common ability pool when their flags are on.
- A flagged ability plays only under its flag: the engine reads no copy of it while its side's flag is off
  (`Engine.quirkN`; content.js names them from `QUIRKS[q].flag`). The game offers one only under its flag, but a held
  ability had played regardless (the lab's flags-off arm found Quickstep playing). The horrors' grants switch on the
  flags of the abilities they hand out, on their side only.
- The list of legal moves reads the Volume's guard as the engine does: under `volumeGuard` a guarded trap had looked free
  to the list and was refused on the move (the lab's trap build, "Illegal move").
- The horrors' kept-action choice reads the view alone (the honesty test found it asking the full state).

### 12.6 Every flag

| Flag | Group | Expedition | Name | What it does |
|---|---|---|---|---|
| `grants` | core | any | Earned actions wait their turn | Extra moves no longer cancel one another: one earned while another waits joins a list and comes after it, in the same turn. Any of them may be declined. Your turn has no limit of moves; the horrors’ turn holds eight at most. |
| `forcedMarch` | relic | any | The Hobnailed Boots: march on | One more Forward! a fight. Twice a fight, before your turn’s first move, you may call a march: if that move is not an attack, the same soldier moves again at once, no attack. Each copy adds two marches. |
| `chainCommand` | relic | any | The Signaller’s Flags: a strike | Three times a fight, when one of your soldiers destroys a horror by attacking, another soldier that has not moved this turn may attack a revealed horror at once (never the Volume). Each copy adds three. |
| `blackPowder` | relic | any | The Black Powder: a second blade | When your assassin destroys a horror above rank 1, another assassin beside it may attack at once. Once a fight for each copy (times the Silver Dagger’s copies). |
| `bayonet` | relic | any | The Uncleaned Bayonet: strike again | A soldier that wins an attack fights one rank higher on its next attack this turn, and may attack again at once if a horror stands beside it. Once a turn for each copy; each copy adds one rank. |
| `generalsWhistle` | relic | any | General Ashby’s Whistle: a sounded order | Every third attack you win, a soldier that has not moved this turn may move or attack at once, and a spent Forward! comes back. Each copy gives one more. |
| `theOpening` | relic | any | The Pathfinder’s Tape: through the breach | When one of your soldiers clears a trap, a soldier beside it may move and then attack. Once a fight for each copy. |
| `redCatalogue` | relic | any | The Curator’s Red Catalogue: entries taken | Every third different horror you identify (seen, or narrowed to one kind by what you know) is an entry: at any point of your turn, spend one so a soldier that has not moved this turn moves or attacks. Each copy adds one action an entry. |
| `killingField` | relic | any | The Beaters’ Rattle: closing in | When you destroy a horror with three or more of your pieces around it (the attacker counts), another of those soldiers may attack at once. Once a turn for each copy. |
| `spearhead` | relic | any | The Column Drill-Book: the column follows | When one of your soldiers wins an attack with a friendly soldier directly behind it, that soldier may follow: one move, no attack. Once a turn for each copy. |
| `officersGuard` | relic | any | The Orderly’s Armband: sent forward | When one of your ranks 1–3 moves without attacking from beside a friendly 6 or 7 revealed in combat, it may step one square more. Once a turn for each copy. |
| `fourthRegiment` | relic | any | The Fourth’s Tankards: the regiment answers | When one of your rank 4s wins an attack, another rank 4 within two squares may move or attack at once. Once a turn for each copy. |
| `lastWill` | relic | any | The Half-Signed Will: an errand for the fallen | When one of your soldiers falls, the nearest friendly soldier keeps an attack for later: on any of your turns this fight it may attack at once. It holds one for each copy. |
| `secondMuster` | relic | any | The Sergeant’s Roll-Call Board: the new arrivals fall in | When your first fresh reserve arrives each fight, choose a friendly soldier beside it before another of yours falls. It keeps an attack for later: on any of your turns this fight it may attack at once. Each copy adds one. |
| `brokenSpring` | relic | any | The Broken Spring: a shared boiler | When an engine rolls on at full steam, it may also pass one steam to another friendly engine within two squares, and still roll on. Each copy adds a square of reach. |
| `watchChalk` | relic | any | The Watchman’s Chalk: the marked door | When a horror clears one of your traps, its square is marked until another of your pieces falls. The first friendly soldier to enter it may attack at once (or later, if it entered on the horrors’ turn). Each copy adds one. |
| `perfectReading` | relic | any | A Leaf of Obadiah’s Grammar: the board laid bare | While every surviving horror that moves is identified (seen, or narrowed to one kind by what you know), the first move of each of your turns is followed by a move, no attack, by another soldier. Each copy adds one. |
| `grandHunt` | relic | any | The Cape Hunt’s Game Book: the quarry taken | Win a fight by taking the Volume or meeting its objective and earn 18 silver (each copy adds 18). Wiping out every horror earns nothing more. |
| `perfectExpedition` | relic | any | The Unmarked Casualty Return: few graves | Win a fight losing at most one piece and earn 12 silver; losing none, 18 (each copy adds as much again). |
| `steelStep` | faction | Grand Army | Steel: an orderly withdrawal | When Steel draws your attacker back from a loss, it may step one square at once, without attacking. |
| `pressAdvantage` | faction | Grand Army | Press the Advantage | When the second move of a Forward! wins an attack, the soldier that made the first move may attack at once. |
| `openPassage` | faction | Dig | Open Passage | When a 3 knocks down shelving, water or rock, it keeps a free step for later in the fight: one square, no attack. |
| `jemmyStep` | faction | Burglars | The Jemmy: in and out | The piece that picks a lock with the Jemmy keeps a free step for later in the fight: one square, no attack. |
| `cleanGetaway` | faction | Burglars | Clean Getaway | Once a turn, when one of your 1s wins an attack, it may step one square at once, without attacking. |
| `deathDoor` | faction | Order | Death Is a Door | A piece you Raise keeps a free step for later in the fight: one square, no attack. |
| `theChase` | faction | Kennel | The Chase | Once a turn, when one of your dogs wins an attack, another dog within two squares may move at once, without attacking. |
| `overdrive` | faction | Works | Overdrive | Once a fight, before your turn’s first move, an engine at full steam may vent it all: after that move, the engine moves or attacks again. |
| `soundAlarm` | faction | Watch | Sound the Alarm | When a trap or the wire destroys a horror, the soldier nearest it keeps an attack for later in the fight. Three a fight. |
| `recoverLine` | faction | Watch | Recover the Line | Every third horror your traps or wire destroy returns one salvage part for a portable trap. Two a fight. |
| `battleRhythm` | ability | any | Battle Rhythm: the second wind | After it wins two attacks in a row, it may attack again at once. Once a turn for each copy. |
| `brotherhood` | ability | any | Brotherhood: an oath kept | When a friend beside it falls, it keeps an attack for later in the fight. It holds one for each copy. |
| `expeditionFixes` | faction | any | Expedition corrections | Corrections the audit found: an engine dragged in a train has moved (it builds no steam that turn and its steam is spent), and Seize’s price is a loss of sanity the report and the grieving masters count. |
| `quickstep` | ability | any | Quickstep | Once a fight, after this soldier moves without attacking, it may step one square more at once, without attacking. Each copy adds one. |
| `fieldScout` | ability | any | Field Scout | Once a turn, when this soldier ends a move beside a hidden horror, it keeps a Recon for later in the fight: it compares itself with a hidden horror beside it, as a probe does. It holds one for each copy. |
| `readiedBlade` | ability | any | Readied Blade | Each fight starts with this soldier keeping an attack for later. Each copy keeps one more. |
| `vanguard` | ability | any | Vanguard | Once a fight, after this soldier moves toward the horrors without attacking, it may step one square more and then attack. Each copy adds one. |
| `chainScout` | ability | any | Chain Scout | Once a fight, after this soldier makes a Recon (a probe, or a kept Recon drawn), it keeps another for later. Each copy adds one. |
| `opportunist` | ability | any | Opportunist | Once a turn, when an attack of yours draws back from a horror beside this soldier, this soldier may attack at once. Each copy adds one a turn. |
| `relentless` | ability | any | Relentless | Once a fight, after this soldier wins an attack, it may attack again at once. Each copy adds one. |
| `commandingPresence` | ability | any | Commanding Presence | Once a fight, after this officer moves or attacks, a lower-ranked soldier beside it may move or attack at once. Each copy adds one. |
| `unseenHand` | ability | any | Unseen Hand | Once a fight, as a free action on your turn, this soldier trades squares with a friend beside it. Both are seen to move. Each copy adds one. |
| `deathlessAdvance` | ability | any | Deathless Advance | Once a fight, when this soldier rises again (the Drowned, Hollow Return, the Raise, a Recruiter), it keeps a free step for later: one square, no attack. Each copy adds one. |
| `perfectInstinct` | ability | any | Perfect Instinct | Once a fight, when this soldier is revealed, it keeps a Recon for later in the fight. Each copy adds one. |
| `patientHunter` | ability | any | Patient Hunter: the ambush | While it stays still, every two pieces the horrors lose keep it an attack for later. It holds one for each copy. Moving or attacking resets the wait. |
| `standardBearer` | ability | any | Standard Bearer: the rally | While its abilities are revealed, once a turn, when a soldier beside it wins an attack, another soldier beside it may move or attack at once. Each copy adds one a turn. |
| `colonelsFace` | ability | any | Colonel’s Face: the unmasking | Start disguised as a rank 7 if your army fields one. When exposed, each assassin beside it keeps an attack for later (one for each copy). |
| `groundreader` | ability | any | Groundreader: sure footing | As well: when its reading finds no trap beside it on your turn, it may step one square more at once, without attacking. |
| `cartographer` | ability | any | Cartographer: the clear row | As well: when its count finds no trap left, on your turn, the 3 may step one square more at once, without attacking. |
| `signaller` | ability | any | Signaller: the last signal | As well: when it is destroyed, the soldier nearest it keeps a Recon for later. |
| `warden` | ability | any | Warden: the gate holds | As well: when it destroys a horror that attacked it, a soldier beside it keeps an attack for later. |
| `mason` | ability | any | Mason: quick work | Its barricade work no longer takes the turn: after it, you still make your move (under coordinated turns it is the maneuver). |
| `bodyguard` | ability | any | Bodyguard: the counterblow | As well: when it steps in and wins, it keeps an attack for later. |
| `recruiter` | ability | any | Recruiter: fall in | As well: the runner or seer it stands up keeps a free step for later. |
| `hollowReturn` | ability | any | Hollow Return: the return | As well: when it returns, it keeps an attack for later. |
| `veteranChoice` | faction | Grand Army | Veterans: a choice | A field promotion is yours to take or refuse: promote the soldier, or keep its rank and teach it an ability. Every promotion a soldier earns in one fight is counted. |
| `commissioned` | ability | Grand Army | Commissioned | A veteran ability: once a turn, when it wins an attack, a lower-ranked soldier beside it may move or attack at once. |
| `entrenched` | ability | Grand Army | Entrenched | A veteran ability: it defends one rank higher while two or more friends stand beside it. |
| `seasoned` | ability | Grand Army | Seasoned | A veteran ability: once a fight, its attack that would end in a tie destroying both draws back instead. |
| `regimentalColours` | ability | Grand Army | Regimental Colours | A veteran ability: your 1s, 2s and 3s beside it defend one rank higher. |
| `leadFromFront` | ability | Grand Army | Lead from the Front | A veteran ability: once a fight, when it wins with a friend beside the horror, a soldier beside it may attack at once. |
| `digManeuvers` | faction | Dig | Engineering maneuvers | Knocking shelving down and opening a burrow mouth no longer take the turn: after either, you still make your move (under coordinated turns each is the maneuver). |
| `shaftStrike` | faction | Dig | The Shaft: up and at them | The soldier the Shaft brings up may step one square or attack at once. |
| `burrowRun` | faction | Dig | The burrow run | When the second burrow mouth opens, the soldier nearest it keeps a move for later. |
| `shoring` | ability | Dig | Shoring | An engineering ability: defends one rank higher beside ground your side altered. |
| `excavator` | ability | Dig | Excavator | An engineering ability: a find dug up in a fight it fought returns 1 sanity. |
| `breachEngineer` | ability | Dig | Breach Engineer | An engineering ability: a trap it clears lets a friend beside it move at once. |
| `subterraneanHunter` | ability | Dig | Subterranean Hunter | An engineering ability: attacks one rank higher out of a tunnel or burrow. |
| `surveyor` | ability | Dig | Surveyor | An engineering ability: its first burrow passage each fight keeps a Recon. |
| `sleightStep` | faction | Burglars | Sleight: a quiet step | After Sleight, one of the two soldiers it traded keeps a move for later in the fight, without attacking; drawing it spends the other’s. Once a fight. |
| `bribeMove` | faction | Burglars | Bribery: the first errand | A horror you buy keeps a move for later in the fight, without attacking. |
| `catFooted` | ability | Burglars | Cat-footed | A burglar’s ability: once a fight, when anything but a fight would show it while it wears a disguise, the disguise falls instead and it stays hidden. |
| `secondStory` | ability | Burglars | Second Story | A burglar’s ability: once a fight, after it wins a backstab, it may move at once, without attacking. |
| `insideMan` | ability | Burglars | Inside Man | A burglar’s ability: attacks one rank higher against a horror you have identified (seen, other than at the start, or narrowed to one kind). |
| `cutpurse` | ability | Burglars | Cutpurse | A burglar’s ability: each horror it destroys by a backstab pays 4 silver when the fight is won. |
| `falseTrail` | ability | Burglars | False Trail | A burglar’s ability: once a fight, when it wins a fight while it wore a disguise, it keeps a Recon for later. |
| `raiseChoice` | faction | Order | Raise: the chosen dead | The Raise stands up your strongest fallen soldier by default; you may choose another fallen soldier instead. |
| `saltbound` | ability | Order | Saltbound | A tide-mark: defends one rank higher beside your flood. It can never draw back. |
| `theReturned` | ability | Order | The Returned | A tide-mark: the first time it rises in a fight, it keeps an attack for later. Its fall costs 1 sanity more. |
| `consecrated` | ability | Order | Consecrated | A tide-mark: once your side has read a rite in a fight, it fights one rank higher. It starts every fight revealed. |
| `theVessel` | ability | Order | The Vessel | A tide-mark: the first time it falls in a fight, you recover 2 sanity. It is never raised. |
| `joinedInPrayer` | ability | Order | Joined in Prayer | A tide-mark: defends one rank higher beside another tide-marked soldier; with no friend beside it, it fights one rank lower. |
| `whistleManeuver` | faction | Kennel | The Whistle: a maneuver | The Whistle no longer takes the turn: after the dogs step, you still make your move (under coordinated turns it is the maneuver). Choose a square once to see the steps, again to whistle. |
| `burrower` | ability | Kennel | Burrower | A pack ability: it may pass through a square holding a pile of your dogs, to the square beyond, as one step. |
| `packGuard` | ability | Kennel | Pack Guard | A pack ability: defends one rank higher while another dog stands beside it. |
| `scentOfBlood` | ability | Kennel | Scent of Blood | A pack ability: attacks one rank higher against a horror you have identified. |
| `runt` | ability | Kennel | Runt | A pack ability: defends one rank higher against a higher rank while a friend stands beside it. |
| `denMother` | ability | Kennel | Den Mother | A pack ability: once a fight, when it falls, the next piece in the kennel comes out at once as well. |
| `packLeader` | ability | Kennel | Pack Leader | A pack ability: once a fight, after it moves, each dog within two squares of it steps one square toward it. |
| `sanityRebalance` | core, standard | any | The sanity rebalance | An Eye, or a shown Cyclops, stares only at a piece of yours that moved this turn and stands beside it: a piece left beside it is not paid for again. Seeing a horror costs on Floors III and IV what it costs on I and II, on V what it cost on III, and on VI as before. From Floor IV down, each new floor restores what it adds to your limit. Each floor’s printed lines say so. |
| `committalConsent` | faction, standard | Asylum | Committal: your word | A strapped-down horror whose loss has come does not turn at once: it stays strapped down while you authorise its committal (L), paying its sanity, or decline it (R), paying nothing. An offer not answered by the end of your next turn is declined. |
| `committalRecords` | faction | Asylum | Committal: a record for each | Each horror the Restraint straps down keeps its own record: a second Restraint never overwrites the first, and each commits when its loss comes. |
| `clinicalInsight` | faction | Asylum | Clinical Insight | Once a turn, when your reconnaissance identifies a horror you had never identified, the soldier nearest it keeps a free step for later. Horrors known as the fight starts never count. |
| `admissionAbility` | faction | Asylum | Admission: what it knew | Admitting a horror, you may pay 4 sanity more for it to keep one ability: one it held, or one your study of its kind finds. |
| `observation` | ability | Asylum | Observation | A clinical ability: attacks one rank higher against a horror you have learned anything of (seen in the fight, or a pencil mark). |
| `clinicalDetachment` | ability | Asylum | Clinical Detachment | A clinical ability: while it stands, the first horror sighted in a fight that would cost sanity costs none. |
| `attendantsGrip` | ability | Asylum | Attendant’s Grip | A clinical ability: it counts twice toward holding a horror down. |
| `treatmentResponse` | ability | Asylum | Treatment Response | A clinical ability: once a turn, after it destroys a held horror, it may move at once, without attacking. |
| `specimenNotes` | ability | Asylum | Specimen Notes | A clinical ability: when a fight is won, recover 1 sanity for each of your mutated soldiers still standing. |
| `compulsion` | ability | Asylum | Compulsion | A clinical ability: once a fight, when your side Restrains or Seizes a horror, it keeps a Recon for later. |
| `pressureChamber` | ability | Works | Pressure Chamber | A fitting: the engine holds one more steam (full steam is four). |
| `reinforcedPiston` | ability | Works | Reinforced Piston | A fitting: at full steam the engine attacks one rank higher. |
| `counterweight` | ability | Works | Counterweight | A fitting: while the engine holds steam (it has stood still), it defends one rank higher. |
| `emergencyValve` | ability | Works | Emergency Valve | A fitting: when the engine’s attack would lose, it may vent two steam or more and draw back instead. |
| `auxiliaryDrive` | ability | Works | Auxiliary Drive | A fitting: on a turn it rests, the engine holding two steam or more may still step one square. |
| `salvageArm` | ability | Works | Salvage Arm | A fitting: each trap the engine clears returns one part more when the fight is won. |
| `synchronizedGears` | ability | Works | Synchronized Gears | A fitting: once a turn, after a steam-powered action of the engine (a full-steam attack, the Flywheel, Overdrive), each engine beside it gains one steam. |
| `wireRedraw` | faction | Watch | Draw the Wire: again | Once Draw the Wire is spent, the wire may be drawn once more in the fight: to reconnect it after an anchor falls, or to move a standing wire to new anchors. One wire at a time. Each Extended Spool on a living trap adds one more. |
| `advanceLine` | faction | Watch | Advance the Line | Once a turn, after a vault attack wins, the vaulted trap keeps a free step for later in the fight. |
| `grateSteps` | faction | Watch | Drop Grate: its own steps | A Drop Grate no longer moves as Creeping does: each copy keeps a free step for the fight instead, and a step shows the trap. Creeping is unchanged. |
| `volumeGuard` | faction | Watch | The Volume’s guard | A trap beside your Volume holds its post: it steps only to another square beside the Volume. |
| `reinforcedSpring` | ability | Watch | Reinforced Spring | A refit: the first time in a fight a sapper would clear this trap, the trap holds: both stand, shown. Each copy, once more. |
| `ratchet` | ability | Watch | Ratchet | A refit: each time this trap destroys an attacker, it keeps a free step for later in the fight. |
| `falseHousing` | ability | Watch | False Housing | A refit: the first time a rule (not a fight) would show this hidden trap, it stays hidden. Each copy, once more a fight. |
| `signalBell` | ability | Watch | Signal Bell | A refit: when this trap destroys an attacker, learn which hidden horrors near where the attacker started are rank 4 or higher, one square further for each copy (with a Bell Snare, its reach grows). |
| `trapCounterweight` | ability | Watch | Counterweight (trap) | A refit: your movers beside this trap defend one rank higher. |
| `extendedSpool` | ability | Watch | Extended Spool | A refit: while this trap stands, the wire may be drawn once more in the fight (to reconnect or move it). |
| `foldingMechanism` | ability | Watch | Folding Mechanism | A refit: when this trap may move, it may step one square diagonally, once a fight a copy. |
| `wireSegments` | relic, standard | Watch | The Spare Spool | A Watch relic: once the wire is drawn, each copy of the Spare Spool draws it once more in the fight between another pair of aligned traps. Every segment stands at once and breaks alone when one of its traps falls. |
| `gillsStep` | mutation | any | Gills: through the water | Once a fight, after a soldier with Gills moves onto water without attacking, it may step one square more at once, without attacking. |
| `manyJointedStrike` | mutation | any | Many-jointed: the diagonal Strike | Once a fight, after a Many-jointed soldier moves without attacking, it may attack one square diagonally at once. |
| `lidlessWatch` | mutation | any | Lidless: the unblinking eye | Once a fight, when a Lidless soldier ends a move beside a hidden horror, it keeps a Recon for later in the fight. |
| `paleHungerAdvance` | mutation | any | Pale Hunger: the hunt goes on | Once a fight, after the attack of a soldier with Pale Hunger destroys a hidden horror, it may step one square and then attack. |
| `riteActions` | rite | any | Rites that buy actions | Three rites join the Tide-Book and the Reading Room: The Hastened Step (a soldier keeps a free step), The Drawn Blade (a soldier keeps an attack), The Opened Eye (a soldier keeps a Recon). Each reading costs its sanity. Two of each since the occult audit (docs/OCCULT_AUDIT.md). |
| `complementDraw` | reward | any | The complement draw | The trader’s second common relic and the Dig’s second find lean toward relics of a kind you do not hold yet (another dimension of power). The other cards are drawn as before. |
| `horrorGrants` | horrors | any | The horrors earn actions | In an elite or master fight the strongest horror fights with Relentless, and a master’s next keeps an attack for later (Readied Blade). Their earned actions wait their turn as yours do, and they draw what they keep. |

## 13. Pass 3: the wire's segments, Committal's word, the sanity rebalance

The three items section 11 had left, built on the owner's word of 7 December 2026 ("Add these"), each behind its own
flag. The same day the owner made all three defaults ("add them all as defaults"): they are the first **standard
rules**, flags marked `standard` that `Run.setFlags` puts on every descent. Later that day every flag became a standard
rule (`Engine.standardFlags` is every flag); the `standard` mark still names these three. A test or the bot names one
off with `{ id: 0 }` or `'-id'` (kept through a save as 0), or every one with `'classic'`. The banked action (J) and the
bot's kept-action policy read the flags but these three (`Engine.experimentalOn`, `Run.experimentalOf`), which bank no
action. Quick fights carry no flags.

### 13.1 The Spare Spool (`wireSegments`, relic, the Watch)

An uncommon Watch relic, the "approved relic" the addendum asked for. It is offered only while its flag is on: a relic
that names a flag (`flag: 'wireSegments'`) is open only to a run holding it (`Run.relicOpen`). Once the wire is drawn,
Draw the Wire (G) draws a further segment between two other traps on one row or column, once a fight for each copy
(`stack: add`; a held copy is offered a fifth less often, as every relic). Both anchors are shown. Every segment
stands at once, kills a horror that crosses it, follows its own traps and breaks alone when one of them falls
(`memo.wireSegs`; `Engine.wireLinks` lists the standing links, `wireCells` their union). If the first wire is cut, a
segment's use draws it again first. The board draws every segment. Under `wireRedraw` the redraw still moves the first
wire only. Its key (`mods.wireSegments`) has no default, so a game without the rule keeps the same state, byte for
byte (`test/victory.test.js`; `test/stack.test.js` exempts a flagged relic's keys). Tests: `test/expansions.test.js`
(the Spare Spool, its offer).

### 13.2 Committal's word (`committalConsent`, faction, the Asylum)

The addendum's idea: a Committal waits for your word. When a strapped-down horror's loss comes, it does not turn; it
stays strapped down (held, `Engine.heldNow`) while you choose. **Authorise committal** (L) converts it and pays its
sanity (`C.SANITY.committal`); it is refused, as Steel is, when it would leave you no sanity (`Run.authoriseWhy`).
**Decline committal** (R) pays nothing; the horror stays theirs. An offer not answered by the end of your next whole
turn lapses, declined (`memo.committalAsk`, the deadline counted in your moves, so an offer made during your own turn
is not lapsed by that turn's end). The offer and the lapse cost nothing: every point Committal takes is one you chose to
spend. With `committalRecords` on as well, each record asks on its own. The bot authorises while it keeps a fifth of
its limit after paying (`cfg.committalReserve`). Tests: `test/expansions.test.js`, `test/expeditions.test.js`.

**Fixed on the way:** under `committalRecords` a Committal never fired in play: the loss check read only the single
slot (`memo.committal`), so the records waited for ever. It now reads both (`resolveArmyLoss`).

### 13.3 The sanity rebalance (`sanityRebalance`, core)

The global rebalance the addendum had excluded. It is written in docs/SANITY.md section 22: the stare is paid on
arrival (only a piece that moved this turn), the dearer sightings come on V and VI instead of III and V, and from Floor
IV down the stair restores what it adds to the limit. Its levers are one table (`C.SANITY_REBALANCE`), put in force
with the run's flags and put back exactly without them. Tests: `test/sanity.test.js`.

### 13.4 Sanity for small armies (the occult overhaul's Milestone 1; a rule of the game, no flag)

The sanity foundation the occult brief (7 Dec 2026, `docs/OCCULT_OVERHAUL.md`) asked for before any action-generating
occult effect: the rout's lines for small fields, casualties counted once a soldier, the near-destruction rout, the
victory's own 2 sanity, the limited roll call at two, the Listeners' cap, a sighting paid once a fight and Broken's fear
once a turn (the turn the grant system keeps, `s.moves`: an earned action never moves it). Built as the flag
`sanityFoundation`, then folded into the game with no flag (the owner, 7 Dec 2026: "I don't want flags"); its numbers
are in `C.SANITY`. Written in docs/SANITY.md section 23, with the sanity accounts (every
change by class, asked and got) it rests on. Tests: `test/occult-sanity.test.js`.
## 14. Pass 4: the combo relics (`combo`, relic)

The owner, 9 Dec 2026: "We want players to be able to combo, have huge turns where they move all of their pieces."
Eighteen relics whose rule is an extra action on a trigger of its own, each a flag of the group `combo` and a source in
the grant registry (`js/combos.js`): the Relay Baton, the Skirmishers' Side Drum, the Duelling Second's Card, the
Reveille Bugle, the Regimental Fife, the Snare-Setter's Flag, the Sabre Knot, the Fencing Master's Glove, the Widow's
Pocket Pistol, the Cutler's Whetstone, the Giant's Tooth, the Rearguard's Flask, the Bandmaster's Metronome, the Gilded
Finial, the Domino Box, the Double-Struck Medal, the Parade Mace and the Butcher's Bill. A new event, `turnBegun`, arms
the attacks earned on the horrors' turn first thing on yours. Every relic that gives a move is `action: true` and
weighs `C.ACTION_WEIGHT` (2) in every draw; the older ones left Floor III (the weight retired in the engine rework's
phase 4, when most of them became tactics: docs/ENGINE_REWORK.md section 9.6). `docs/COMBOS.md` holds the table, the honesty
of the rank-reading triggers and the relics retired with the pass (six of the twelve brought back by the owner).

## 15. Pass 5: the two actions (`twoActions`, core)

The owner, 9 Dec 2026: "Instead of relics providing "move 1 square" we should be using move or tactical action, to
universalize the language and mechanic ... We should also generally remove once per turn limits on relics." Asked how
far, the owner chose: keep the word maneuver; two kinds only; no limit on how often a piece acts, with only a true loop
stopped; one language for relics, abilities, mutations, rites and the expeditions' actions, the once-a-turn limits off
the relics alone.

### 15.1 Two kinds of extra action

Every extra action your side is given is one of the turn's own two (`GRANT_TYPES.maneuver`, `GRANT_TYPES.tactical`):

| Was | Is |
| --- | --- |
| Step (one square, no attack) | a **maneuver**: a move that does not attack; a runner runs |
| Move with no attack | a maneuver |
| Move that may attack (the Deathless) | a **tactical action**: a move, an attack, or an action |
| Strike (attack only, often one named horror) | a tactical action |
| Act, Command | a tactical action |
| Advance (a step, then an attack) | a maneuver, then a tactical action |
| Recon, Swap | unchanged |

`Engine.actionKind(extra)` names the kind; `asTwo` (js/grants.js) shapes the extra as it is armed (`armExtra`,
`armRefusal`, the pending list): `oneStep`, `attackOnly`, `noAttack`, `noVolume`, `openTarget`, `knownTarget`,
`targetId`, `diagonalOnly` and `noHidden` go, the lock (which pieces may take it) stays, a maneuver keeps `noAttack`.
What a source gives still depends on its trigger (a piece beside, a lower rank, the 5 that won): only what the piece may
do with it is the turn's own.

A kept step (the bank, J) is a kept maneuver: `Engine.maneuverSquares(v, p)` is the piece's own moves that do not attack
(no burrow, tunnel, vault, pile or laid trap), so a runner's kept step is a run; `shiftPiece` moves it as a move is
moved for the free steps of `MANEUVER_SHIFTS` (the bank, the Empty Cartridge Box, the Ruthless Pursuit, the
Specialist's Step, the People's Army, the Flywheel): the wire on its path, its distance (`far`, `movedFar`) and a mask
a run breaks. A trap keeps its one square, as traps walk.

### 15.2 No once-a-turn limits on relics

A relic that gave an extra action once a turn gives it every time its trigger comes, and asks for no piece "that has
not moved this turn": the Relay Baton, the Side Drum, the Parade Mace, the Bandmaster's Metronome, the Signaller's Flags,
General Ashby's Whistle, the Perfect Reading, the Locksmith's Hand, the Bayonet, the Beaters' Rattle, the Column
Drill-Book, the Orderly's Armband, the Fourth Regiment's Colours, the Funeral Bell and the rest (`perTurn`, `capped`,
`spentThisTurn`, `moved` read false under the rule). Where a limit came off, each copy gives its own action
(`armEach`, `each`, `keptTwo`, a march per copy), so a copy still adds.

Kept as they were: the Spirit Trumpet once a turn (the owner's reveal rule, 9 Dec 2026), the Mare's Bridle one a turn,
and the counts of relics that give no action (the Town Common Bell, the Rally Drum, the Skirmisher's Greatcoat, the
Post's Standing Orders, the Coupling Pin; each copy adds one). Abilities, mutations and rites keep their own limits,
in the new words. The horrors never play the rule: their extra moves are the classic ones (Exploitation one square),
under their ceiling (`ACTION_CEILING`).

### 15.3 Only a loop is stopped

Your turn has no cap (`Engine.uncapped`). A grant is refused (`armRefusal`: 'a loop') when its source already granted
from this very board (every piece's square and whether it is revealed) at an earlier move of the turn: nothing has
happened since, so the turn would go round. Copies granted at once share their move and stand. A relic still never sets
itself off with the action it gave where it never did (the Relay Baton and the Side Drum chain only in the classic
rules: `selfChain: 'classic'`).

The simulations (the tests and the bots, run in Node) arm no extra past 40 moves of one turn (`Engine.SIM_GUARD`), so a
bot's turn ends; in a browser there is no such guard.

### 15.4 Words

Every card says "gets a maneuver", "gets a tactical action", "keeps a maneuver for later (J)"; the Glossary has
Maneuver, Tactical action, Extra action and Kept action, How to play a bullet on extra actions, and your extra slot is
labelled with the kind it holds. The report lines read the kind for your side and the classic words for the horrors'.
The flag `twoActions` is of the core group and in `Engine.standardFlags()`; hand-built tests without it keep the
classic rules to compare with. Tests: `test/two-actions.test.js`.
