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

(See the sections below; filled in as the work lands.)
