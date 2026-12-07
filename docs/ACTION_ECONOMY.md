# The action economy

The owner's three addenda of 7 December 2026 (action generation, build diversity, the eight expeditions) asked for power
that comes from **opportunities** as well as from ranks: extra moves, steps, attacks and reconnaissance, earned by
officers, terrain, deception, sacrifice, packs, deduction, steam and traps, each expedition by its own road. This page is
the design, the audit that came before it, what was built, how it is switched, and what is left.

Pieces are called by their role and rank, 7 down to 1. Everything new is **behind a feature flag** (section 3), off in
the shipped game until the owner approves it, so a descent plays exactly as before unless a flag is switched on.

## 1. The audit: one slot for every extra move

What the code did before this work (js/engine.js "Extra moves", js/combat.js "the queue", js/rules.js).

- **One slot.** `s.extra[side]` held at most one extra move: `{ armed | primed, lock, noAttack, noHidden, oneStep,
  noVolume, openTarget, src, counted, left, standDown, stay, ifEmpty, ownerOnly, optional, bonus, freeAfterStep, by,
  thenChain }`. `armExtra` wrote it; `armRefusal` refused when the fight was over, it was not the side's turn, an
  `ifEmpty` source found the slot taken, the turn had made three moves (four under two actions a turn; Chain of
  Command's copies add more), or no legal move existed under the lock. `rawMoves` filtered every move through the armed
  slot's lock.
- **A queue only for the combat rules.** Exploitation's step and the Forbidden Manuscript's move waited in
  `s.memo[side].xQueue` behind the slot (`popQueue`, `expArmQueued`), armed after the slot emptied in the same turn, and
  were said as "offered and passed up" when they found no move. No relic or doctrine used it.
- **Blanket suppression.** Most sources refused to grant when the slot was taken (`s.extra[side]`) or when the move
  that triggered them was itself an extra move (`ctx.extra`), so two earned actions never met:

| Source | Grants | Suppressed by an armed or primed slot | Suppressed when the trigger was an extra move | Notes |
| --- | --- | --- | --- | --- |
| Forward! (Grand Army) | a primed move by a different piece after the next move | yes (canUse) | first move only | its primed follow-up was **silently overwritten** when that first move earned another extra move (a Breakthrough step) |
| Forced March | same piece may follow after a non-attacking step | through Forward! | through Forward! | rides on Forward! |
| Breakthrough | the killer steps one square, or Stay (Z) | no: armed by `killed`, first of the move | no | Chain of Command waits behind it (`thenChain`) |
| Chain of Command | another unmoved piece moves; attacks only revealed, never the Volume | no | no | deferred to Breakthrough by a pairwise check |
| Vengeance | the avenger moves twice | yes (`avengeArms`) | counted chain only | Fleet stood aside for it by a pairwise check |
| Full Steam (Works) | the engine moves again after a full-steam win | yes (`armed` only) | no | the Broken Spring could only replace it |
| Marshal's Order | an adjacent friend moves | yes (`ifEmpty`) | yes | |
| Lockstep | the sapper moves again after a first-move trap clear | yes | yes | |
| Fleet x2+ | the runner runs again | yes | its own only | Vengeance check |
| Flywheel | a paid free step | yes (canUse) | n/a (action) | |
| Wake Step, Living Mine | banked free steps | yes (canUse) | n/a (action) | the trap's free step zeroed its Creeping charges |
| The Opening | an adjacent friend moves after a first-move trap clear | yes (`ifEmpty`) | yes | |
| The Funeral Bell | an adjacent friend steps after a return | yes (`ifEmpty`) | no | |
| The Red Fuse | the assassin moves again | yes (`ifEmpty`) | yes | |
| The Red Catalogue | a banked primed move | yes, and first move only | n/a (action) | |
| Ruthless Pursuit | a free step after an enemy draw-back | yes (canUse) | n/a (action) | |
| The People's Army | free steps a fight | yes (canUse) | n/a (action) | |
| The Empty Cartridge Box | a banked step next turn | yes, and before any move | n/a (action) | |
| Rolling Advance | the piece behind follows into the square | no | no | automatic |
| The General's Whistle | refreshes spent Forward! uses | no | no | does nothing without Forward! |
| Wrenhaven Countermarch | a winning defender takes the attacker's square | no | no | automatic |

- **Silent overwrites.** Two sources arming in one move overwrote each other where neither checked: the primed
  Forward! lost to any extra armed by the move it was waiting on.
- **The move cap.** Three moves a turn (four with two actions), shared by every source, so stacked tempo relics capped
  each other long before any loop could form.
- **Free actions** (`fx.shift`: Ruthless Pursuit, People's Army, the specialists' steps, Flywheel, the Shaft, the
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
  | Recon | learn of a hidden horror (with the flag a Prod or Deep Reconnaissance may spend an armed Act or Command) |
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
  under itself (no self-triggering, unless a counted chain such as Vengeance), when it is marked `duringExtra: 'never'`,
  past its own ceiling, or past the turn's. Banked free actions ask `Engine.grantOpen` and may be taken while a grant
  waits. The pairwise exceptions (Breakthrough's `thenChain` waiting for Chain of Command; Fleet standing aside for
  Vengeance) are not consulted under the flag.
- **The bank** (js/revisions.js). A grant earned when it cannot be taken at once (on the other side's turn, or for a
  soldier that must wait) is kept in `s.memo[side].bank`, seen by its owner alone, for the rest of the fight or until its
  soldier falls. Draw (J) takes one: a kept free Step is taken at once (a shift, no move of the turn's); any other, drawn
  before the turn's first move, primes and is armed after that move (in the classic rules a turn's one move would
  otherwise be spent on it); after a move it is armed at once.

## 3. The relic revisions (js/revisions.js), each behind its own flag

The flag ids are the keys; a run holds a flag in `run.flags` (`Run.setFlags`), every fight puts it on the player's mods
as `xf_<id>`, and the relic's printed text swaps to the revision while the run holds it (`Content.applyRevisions`).

| Flag | Relic | Was | Now | Limits (copies raise them) |
| --- | --- | --- | --- | --- |
| `forcedMarch` | Forced March | Forward!'s second move may go to the same piece after a step | March (an action), before the first move: if that move is not an attack, the same soldier moves again, no attack; Forward! keeps its lock | twice a fight a copy |
| `chainCommand` | Chain of Command | a soldier that has not moved, revealed only, may move; attacks only revealed horrors | a Strike: any soldier that has not moved, hidden or not, must attack a revealed horror (never the Volume) | three a fight a copy |
| `blackPowder` | The Black Powder | assassins beside an assassination fight higher | one of them strikes at once | once a fight a copy, times the Silver Dagger |
| `bayonet` | Blood on the Bayonet | the winner fights higher on its next attack this turn | as before (the ledger fixed for everyone), and the winner strikes again if a horror stands beside it | once a turn a copy |
| `generalsWhistle` | The General's Whistle | every third win gives back a spent Forward! (the Grand Army only) | every third win: a soldier that has not moved may act at once (any expedition); the Forward! still comes back | one Act a copy |
| `theOpening` | The Opening | a soldier beside the trap-clearer moves | an Advance: it moves, then may attack | once a fight a copy |
| `redCatalogue` | The Red Catalogue | every fourth horror revealed in combat banks a primed move by a different piece | every third different horror identified (revealed by any means, or narrowed to one kind by what the side knows; deduped by piece) is an entry; spent at any point of the turn for an Act | one Act an entry a copy |
| `killingField` | The Killing Field | +1 rank against a horror with three of yours around it | destroying such a horror: another of those soldiers strikes | once a turn a copy |
| `spearhead` | The Spearhead | +1 rank with a friend directly behind | a winning attack so supported: the friend behind follows (Move) | once a turn a copy |
| `officersGuard` | The Officer's Guard | ranks 1-3 beside a revealed 6 or 7 fight higher | a 1-3 that moves away from such an officer without attacking takes one more Step | once a turn a copy |
| `fourthRegiment` | The Fourth Regiment | a 4 with two revealed 4s beside it fights higher | a 4's winning attack: another 4 within two squares acts | once a turn a copy |
| `lastWill` | The Last Will | the nearest mover to a fallen soldier fights higher | it keeps a Strike (the bank) | one held a copy |
| `secondMuster` | The Second Muster | the chosen neighbour of the first reserve fights higher | it keeps a Strike a copy | once a fight |
| `brokenSpring` | The Broken Spring | transfer one steam instead of the roll-on | transfer and still roll on | once a roll |
| `watchChalk` | The Watchman's Chalk | the first soldier on the chalk mark fights higher | it strikes at once (or keeps the Strike, if it entered on the horrors' turn) | one a copy |
| `perfectReading` | The Perfect Reading | +1 rank while every horror mover is revealed in combat | while every horror mover is identified (seen, or narrowed to one kind), the first move of each turn is followed by another soldier's Move | one a copy |
| `grandHunt` | The Grand Hunt | 18 silver for destroying every horror mover | 18 silver for winning by the Volume or an objective | 18 a copy |
| `perfectExpedition` | The Perfect Expedition | 12 silver for no fall at all | 18 for no fall, 12 for one | as much again a copy |

Every arming is optional (Stand down X, or Decline Z with the grants flag). A rank the revision replaces is switched off
in the engine's growth while the flag is on. `test/revisions.test.js` checks each one on and off.

## 4. The abilities

- **Blooded** stays the vertical road: rank by wins.
- **Battle Rhythm** (`battleRhythm`) duplicated it (rank by wins in a row). Flagged: a soldier that wins two attacks in a
  row may strike again at once (once a turn a copy); no rank.
- **Brotherhood** (`brotherhood`): when a friend beside it falls it keeps a Strike (one held a copy); no rank.
- Preserved as they are: Giant-killer, Ironclad, Grudge, Shade, Steady, Rallying, Forgery-sense, Barbed, Light-footed,
  Fleet, Marshal's Order, Lockstep, Wake Step, the Living Mine (its own free step no longer spends Creeping's charge).
- Convertible, not built (docs/POWER_AUDIT.md): Patient Hunter, Standard Bearer, Colonel's Face, Cartographer, Signaller,
  Warden, Bodyguard. The new abilities the addendum lists (Quickstep, Field Scout, Readied Blade, Vanguard, Chain Scout,
  Opportunist, Relentless, Commanding Presence, Unseen Hand, Deathless Advance, Perfect Instinct) wait, as asked, until
  the architecture has been played: each maps to a grant type (Quickstep a Step, Field Scout a Recon, Readied Blade a
  kept Strike, Vanguard an Advance, Chain Scout a Recon after a Recon, Opportunist a Strike after a draw-back, Relentless
  a Strike after a win, Commanding Presence a Command, Unseen Hand a Swap, Deathless Advance a Step on rising, Perfect
  Instinct a Recon when identified).

## 5. The fixes (section 8 of the first addendum)

| Problem | What was done |
| --- | --- |
| Single-slot suppression; blanket bonus-action prohibition | the pending list and per-source policy (section 2), under `grants` |
| Hardcoded pairwise exceptions | Breakthrough/Chain and Fleet/Vengeance not consulted under `grants` |
| Premature turn end after recon | with `grants`, Prod and Deep Reconnaissance may spend an armed Act or Command, and the turn goes on to the grants still waiting (`useAction`) |
| Expiry and resource consumption | a refused grant spends nothing (`applyGroup` skips spend, count and memo when the arm is refused); the bank lasts the fight; per-turn counts read the turn key |
| Move versus `fx.shift` | documented: a shift (free step) fires `moved`, not `afterMove`, keeps steam and is no move of the turn's; Flywheel's shift is marked so the engine builds no steam that turn |
| Forced movement | Rolling Advance and Wrenhaven Countermarch stay automatic shifts; they trigger nothing that needs `afterMove` |
| Steam timing; resting engines | the roll-on waits behind an armed grant with `grants` instead of being lost; a resting engine's rest applies to extra moves (the filter runs on the move list) |
| A dragged engine counted as unmoved | `expeditionFixes`: it builds no steam that turn and its steam is spent |
| Per-soldier bonuses overwritten by another soldier's attack | Blood on the Bayonet's ledger is per soldier, for everyone (an old save's one-slot ledger is still read) |
| The Living Mine spent Creeping's charge | fixed for everyone (a trap's own free step keeps it) |
| Perfect Reading: revealed versus inferred | the revision counts identification by deduction (`s.facts`, one kind left) |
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
  Not built: optional veteran promotions (keep rank and ability instead), several milestones a battle, the abilities
  Commissioned, Entrenched, Seasoned, Regimental Colours, Lead from the Front.
- **The Dig** (terrain, tunnels). `openPassage`: a 3 that knocks down shelving keeps a free step. Not built: demolition
  and burrow as maneuvers under the coordinated rules (they are tactical now), the Shaft's step or strike on surfacing,
  the abilities Shoring, Excavator, Breach Engineer, Subterranean Hunter, Surveyor.
- **The Burglars** (deception, assassination). `jemmyStep`: the Jemmy's peeker keeps a free step. `cleanGetaway`: a 1
  that wins steps away at once, once a turn. Not built: Sleight's optional move, a bribed horror's immediate move, the
  abilities Cat-footed, Second Story, Inside Man, Cutpurse, False Trail. Checked: an identity exchange (Sleight, trades)
  never resets an action spent this turn (`movedThisTurn` holds piece ids, and a trade moves faces, not ids).
- **The Order** (sacrifice, resurrection). The engine's Raise already takes any fallen piece as its target; the run
  screen's Raise button still raises the one `Run.raiseTarget` picks (not built: a choice of which piece on the screen). `deathDoor`: a piece the Raise stands up keeps a free step. Checked: the Hymn's
  fused piece takes both pieces' abilities once (no charges are copied), the Barnacled rest applies to extra moves, and
  the Hollow cannot attack by any grant (its move list has no attacks, and every grant filters that list). Not built:
  the tide-marks Saltbound, The Returned, Consecrated, The Vessel, Joined in Prayer.
- **The Kennel** (packs, surrounding). `theChase`: when a dog wins, another dog within two squares may run (Move), once
  a turn. Underdogs and the combat rules' support both reward a friend beside the target: kept, as Underdogs is the
  Kennel's own. The Mob stays a turn-end rule. Not built: the Whistle as a limited collective maneuver with a preview,
  the pile occupancy rework, the abilities Burrower, Pack Guard, Scent of Blood, Runt, Den Mother, Pack Leader.
- **The Asylum** (recon, deduction). The Red Catalogue and Perfect Reading revisions are its natural engine (the lab's
  recon build plays the Asylum). Not built: independent Committal records for several Restraints, Seize's sanity through
  the action costs, Clinical Insight, Admission keeping an ability for sanity, the abilities Observation, Clinical
  Detachment, Attendant's Grip, Treatment Response, Compulsion.
- **The Works** (steam). With `grants` the roll-on is an independent extra action that waits behind any other and the
  Flywheel's paid step may be taken while a grant waits; the Broken Spring revision transfers and still rolls on;
  `expeditionFixes` makes a dragged engine count as moved. `overdrive`: once a fight an engine at full steam vents it all
  and acts again after the next move. Not built: the fittings Pressure Chamber, Reinforced Piston, Counterweight,
  Emergency Valve, Auxiliary Drive, Salvage Arm, Synchronized Gears, and a variable steam capacity.
- **The Watch** (traps, wire). The wire anchors are untouched. `soundAlarm`: a trap or wire kill gives the nearest
  soldier a kept Strike (three a fight). `recoverLine`: every third trap or wire kill returns one salvage part (two a
  fight); salvage is the existing trap bag, so one pool. Kill attribution: a kill counts as the trap's when the killer is
  a trap or the wire sprang. Not built: Draw the Wire's reconnection, Advance the Line, the refits.

## 7. On the screen

No dialog per grant (the owner's "little on the screen"). The hint under the board says the armed grant on one line:
its source, its kind, who may take it, and how to pass it up; the grants waiting are named after it ("Then: ..."). The
actions panel shows Take another first, Decline all, Draw and the prototypes' actions only while they may be used, with
the keys the engine gives them. Settings has **Experimental rules**: Off, Earned actions wait their turn (`grants`), or
Every revised relic, ability and expedition rule (`all`); a new descent takes it, a descent in play from its next fight.

## 8. The power audit

`node tools/power-audit.js` writes docs/POWER_AUDIT.md: every relic, ability, mutation and rite by its primary and
secondary dimension of the ten (printed rank, effective strength, horizontal development, army size, action generation,
information, battlefield control, mobility, survivability, economy) and its verdict (preserve, migrate, convertible,
redundant, weak, contradictory, overpowered), with reasons. The redundancies it names: Battle Rhythm with Blooded, the
Red Catalogue's primed move with Forward!, Pincer and Underdogs with the combat rules' support (kept, each the core of a
build), Steel with the Lantern. Thin dimensions: printed rank and horizontal development lead no ability, and mobility
leads no relic.

**Mutations and rites.** The four mutations each carry their drawback already (Gills never draws back; Many-jointed
fields on the front row; Lidless costs a sanity a fight; Pale Hunger starts face up). Their action forms (Gills a step
through water, Many-jointed a diagonal Strike) are written here, not built: the Dig owns water and the owner asked for no
blanket mechanic. The rites trade sanity for one fight's rule (2 to 4): none grants an action, and none was changed, as
the addendum asked (no global sanity rebalance). A rite that bought an action would be priced per use, as the relics'
uses are, and is left for the sanity overhaul to price.

## 9. Build diversity and the Battle Laboratory

`node tools/playbot/lab.js --seeds 8 --floor 3` fights twelve builds (swarm, elite, champion, mobile traps, action engine,
sacrifice, recon, mutations, formations, assassination, economic, hybrid), each on the same seeds with no flag and with
every flag, and writes docs/combat-results/LAB.md (victory rate, turns, player moves a turn, attacks, grants fired,
grants passed up, kept actions taken, casualties, decisions and actions). The builds are controls only: nothing in the
game deals rewards by archetype or shows one, and no encounter scales against a build.

What the first run says (8 seeds, the naive playbot; direction, not size): the flags raise the grants fired in every
build and never lower a win rate; the economic (Works) build gained most (one win in eight to four), the sacrifice and
formation builds one more each; the action-engine build won as often in fewer turns and fewer clicks; builds that do not
lean on actions (swarm, elite, hybrid) are unchanged, so the action economy is not mandatory. The trap build (the Watch)
lost every fight both ways, seven of eight by the Volume taken: walking traps leave the Volume's guard. That is the
archetype-protection finding to act on next (the playbot's placement, or a Watch rule that keeps a trap beside the
Volume); the action economy does not cause it.

The reward mix (the second addendum's support, complement and wildcard draws) is in the game in part, unchanged by
this work: every relic card on a reward screen, the master's card and the Dig's first find are drawn with affinity
(`relicDraw` with `affinity`: a relic weighs 1 + 0.33 for each tag it shares with what you hold, up to 2, and a little
more when its formation matches the pieces you field), which is the support draw; the trader's first two relics and
the Dig's second find are drawn plain, which is the wildcard. A complement draw (a relic for a power dimension you do
not have yet, from the power audit's dimensions) is not built: it would change every seeded draw, so it waits for the
owner. No card names an archetype.

Earned power versus exploits: every chain is finite (section 10); the self-trigger ban stopped the doubled Bayonet at one
strike; nothing in the lab reached the turn's ceiling.

## 10. Safety

- No source is triggered by a move made under itself, unless it is a counted chain (Vengeance).
- One grant per rule per event (the engine's event scope); a nested event past depth 1 is said, not applied.
- A source grants at most six times a turn (`SOURCE_CEILING`), a side at most sixteen grants a turn
  (`GRANT_CEILING`), a turn holds at most eight moves (`ACTION_CEILING`), separate from the emergency guard
  (`EMERGENCY_MOVES`, 48) that ends a runaway turn whatever is pending.
- Information rewards are deduped by piece (the Catalogue); a kept action dies with its soldier.
- The other side always gets its turn: every ceiling ends the turn, never the fight.

## 11. What is left

- The owner's approval of each flag (all are off in the shipped game).
- The horrors do not hold grants; their search reads the player's armed grant through the legal moves, but not the
  pending list or the bank (owner-only by design).
- The complement draw of section 9 (a reward weighed toward a power dimension you lack).
- The "not built" items of sections 4 and 6, the convertible abilities, the mutation action forms, the trap build's
  defeat, and a larger lab (the smart playbot, more seeds, every floor).
