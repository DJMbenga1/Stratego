# The combat rules

Every fight plays these rules (the owner's decision, 6 December 2026). This page says what they are, rules first, then
how a fight shows them, what the horrors know of them, what was measured, and how tests and bots play the classic
rules instead.

Pieces are called by their role and their rank, 7 down to 1. "The Volume" is a side's book: the horrors' Volume, your
Lullaby on the screen. The code is in section 19.

## 1. What every fight plays

| Rule | id | Side | Key |
| --- | --- | --- | --- |
| Two actions a turn | `coord` | both | End turn F |
| Supported attacks | `support` | both | |
| The tactical swap | `swap` | both | C |
| Forward ranks | `forwardDeploy` | the horrors | |
| Anti-stall pressure | `pressure` | both | |
| Horror intentions | `intent` | the horrors | |
| The Forbidden Manuscript (a battlefield condition) | `manuscript` | both, when dealt | Decline Z |
| The Shifting Shelves (a battlefield condition) | `shelves` | both, when dealt | |
| The Breach (an objective) | `breach` | both, when dealt | |
| The Breaking (an objective) | `rout` | both, when dealt | |
| Exploitation (section 4) | `exploit` | the horrors, from Terror 1 (The Press) | |
| The Probe (section 6) | `probe` | the horrors, from Terror 3 (They Remember); you with the Sounding Cane | O |

- **Every fight** plays the first six: every fight of a descent, masters' included, and a single fight outside a
  descent.
- **An ordinary or elite fight** is also dealt, from the encounter's own hash (no die of the run's is drawn):
  - a battlefield condition: none, the Manuscript or the Shelves, a third each, so about two fights in three have one;
  - an objective: none in about two fights in three, otherwise the Breach or the Breaking, evenly.
  - The two are dealt apart, so a fight may have both.
- **A master's fight** has neither. It has its ordeals instead.
- **Every rule is public.** Each is a side mod of its own id, set on both sides alike (forward ranks and intentions on
  the horrors only). Both views print them, the horrors' sampled worlds carry them, and a save keeps them. Their
  state lives in the game's memo, which both sides see, so nothing hidden is ever kept there.
- **Where a player reads them:** How to play (H), its Rules page (the basics) and its Glossary; Fight rules (T), under "This
  fight" (the condition first, then the objective, then the usual rules named in one row); and the fight's plaques before it starts.

## 2. The turn: two actions

- Each turn a side takes **two actions, by two different pieces**, in either order:
  - a **maneuver**: a move that does not attack;
  - a **tactical action**: a move, an attack or a turn action (section 3).
- A first move that does not attack counts as the maneuver, so the second may still attack. A first attack, or a
  first turn action, is the tactical action, so the second must be a move that does not attack (or a swap).
- So a turn is two quiet moves, a quiet move and an attack, or an attack and a quiet move. Never two attacks, unless
  an extra move gives one (section 5).
- **End turn (F)** gives up the rest of the turn: the second action, an extra move that is armed, and anything queued.
  It is offered only once the side has acted this turn (a move, a swap or a turn action). A turn is never passed with
  no move.
- End turn is no pass. It never counts toward "two passes in a row" (section 14).
- **A turn that passes with an action left** (the side has acted, and no legal move is left for the other action) is
  said as End turn is: "They end the turn.", and on your own side "Your turn ends.". A chosen End turn reads the same.
  Whether a piece could still have acted may turn on hidden kinds (a mover boxed in by hidden traps), so the report
  never tells the two apart.
- A move is still one square, up, down, left or right; runners still run a straight line.
- Your turn has no cap of moves: extra moves run as long as their sources give them, each within its own printed
  limits (the owner, 7 December 2026: "the AI needs a limit for amount of extra actions they can make per turn, but
  the player should not"). The horrors' turn holds eight moves at most under the grant system, a base rule of every
  descent (section 20); under the classic rules, four (three, as before, and one more for the second action). A counted
  the Fallen Officer’s Sword chain still goes past it, as its card says.
- The horrors play the same turn. Their two decisions are made one after the other, each from their own view.

## 3. Turn actions, gates, and when a turn passes

**Turn actions.** An action made instead of moving: Prod (K, the Prodding Rod), Survey (Y, the Prodding Rod),
Fortify (J, Engineer's Kit), Pick and shovel (J, the Dig), Burrow (L), and the signatures the Shaft and the Whistle
(G).
- Each is the turn's tactical action. It may open the turn, as in the classic rules, or follow the maneuver, made by
  a piece that has not acted this turn. Never after the tactical action.
- The pieces it is made by or on (the prodder, the surveying 3, the dogs the Whistle stepped) take no other action
  that turn.
- An armed extra move comes first: no turn action is offered while one waits.

**What takes no action.** The Probe, End turn, Decline, Stand down, Stay, Steel and the free signatures (the Jemmy, the
Hymn, the Restraint, Overhaul, Draw the Wire), Sleight and the other trades, Raise, a rite, the Runner’s Field Notes' dispatch and the
like. Forward! and the Curator’s Red Catalogue are free too: each primes a follow-up that arms after the turn's next move, and
is used first, as before. Forward! gives one extra move, so under two actions a turn its turn has three moves. The
Asylum's seize moves a horror outside the two actions; it is no action of either side.

**The tactical swap (C)** counts as the maneuver (section 8).

**Gates.** The ordeals and relics that say which moves are allowed hold for both actions:
- the Frost and the Pinning: a frozen rank neither moves nor attacks;
- Weary Feet: a piece that moved on your last turn rests this one (both pieces of a two-action turn rest the next);
- No Retreat: forward and sideways only;
- the Undertow: while a piece of yours that has moved stands beside a horror, your move must be an attack;
- the Rider: the ridden piece makes the turn's first move.

The second action is a move the gates allow. The gates give way only when they alone leave the side no move, as in the
classic rules, never because the first action used a piece, so what a give-way tells the other side stays true. While
the Undertow or the Rider says what the move must be, the turn actions are shut.

**When a turn passes:**
- after its second action;
- after its first, when no legal move is left for a second (for example under the Undertow after an attack: the
  second may not attack, and the gate allows nothing else); this is said as End turn (section 2);
- on End turn;
- when a pinned side that has already acted passes (B): that ends its turn as End turn does, and is no pass of the
  count.

A side that has acted this turn is never stuck: with no move left, its turn passes. A side with no legal move as its
turn begins has lost (section 14).

## 4. Exploitation (Decline Z)

No longer a base rule (the owner, 9 Dec 2026): the horrors play it from Terror 1, The Press (`Run.terrorCombat`), and a
piece of yours plays it as an ability, Exploitation (`js/expansions.js`, its own rule `exploitation`): once a turn for
each copy, when that piece destroys a horror that was already revealed, another piece of yours may step one square,
without attacking (Decline Z passes it up). The rule as the horrors play it:

- Once a turn, when a piece of a side wins an attack on a piece that was already face up (truly shown, not a disguise
  it wore), **another piece of that side may step one square without attacking**.
- It is an extra move: it uses neither of the turn's actions, and it waits behind any other extra move (section 5).
- **Decline (Z)** passes it up. The turn then goes on to the next extra move queued, then to the action left, or
  passes.
- A seized move (the Asylum moving a horror) never arms it.
- The report says "Exploitation: another soldier may step one square (Z declines)." (theirs: "Exploitation: they
  press on, one square.").
- **A step with no legal move** when its turn in the queue comes is still said as offered, and then as passed up in
  Decline's words ("They pass up the follow-up.", your own "You pass up the follow-up."). Whether a piece could step
  may turn on hidden kinds, so the report reads the same either way.

## 5. Extra moves and the queue

- Extra moves come from relics, doctrines and these rules: Forward!, the Fallen Officer’s Sword, the Storming Ladder, the Signaller’s Flags, Fleet,
  Steam (the Works), and here Exploitation's step and the Manuscript's move.
- An extra move is no action of the turn. A move made under it spends it and leaves the turn's actions as they were.
  Refusing or losing one (Stand down X, Stay Z, Broken Spring, Decline Z, or a lapse when nothing under its lock can
  move) leaves them as they were too.
- The established extra moves keep their order and their own rules. An extra move of these rules never overwrites or
  preempts one: it waits in a queue and is armed once no other extra move is armed or primed, in the same turn.
- One that finds no legal move under its lock is dropped, and said as offered and passed up (Decline's words), since
  whether a piece could move may turn on hidden kinds. One past the turn's move limit is dropped unsaid: the moves
  made are public.
- After an extra move is spent, refused or lost, the turn goes on to the next one queued (if it has a move), then to
  the action left, and otherwise passes.
- End turn clears the armed extra move and the queue at once.

## 6. The Probe (O), and the Spirit Trumpet

No longer a base rule (the owner, 9 Dec 2026): the horrors play it from Terror 3, They Remember (`Run.terrorCombat`),
and you only with the Sounding Cane, one Probe a fight for each copy (`js/accessions.js`). In its place you may find
**the Spirit Trumpet** (O), a legendary relic: once a turn for each copy, free, a hidden horror beside a piece of yours
is revealed, without attacking it (`spiritTrumpet` in `js/combat.js`; `s.memo[side].trumpet` counts the turn's uses).
The horrors never hold it. The Probe as it plays:

- **Once a fight, free** (it takes no action), on its side's turn: a mover beside a hidden piece of the other side
  learns how that piece's rank compares with its own: **above, level with, or below**.
- The ranks compared are the printed ranks, 7 to 1, not the ranks an ordeal or an ability makes them fight at.
- **A trap or the Volume answers too**, as a mover in its place would: the answer is drawn from the prober's own pencil
  marks for that piece, so it says nothing the prober could not already expect. Every answer stays true, and a probe
  never rules out a piece that never moves. The card says so: a 4's probe answered "above" reads "rank 5 or higher,
  or a piece that never moves", and the board badge ≥5?.
- One draw of the rules' dice is made whatever the target is, so the dice never depend on its hidden kind.
- **Both sides learn**, for the two pieces touched: the other side learns that the prober is a mover and, when its
  own piece is a mover, the same comparison seen from its side. The Asylum's pieces give nothing back (unreadable),
  and a prober already shown gives nothing new.
- A disguised piece does not probe (its true rank against its face would show), nor a bought horror whose kind its
  side does not know.

## 7. Supported attacks

- An attack on a piece that **already has another of the attacker's movers beside it** fights **one rank higher**.
- Only a mover attacking a mover: never against a trap or the Volume. Never through a strike (a 1 that strikes the 7
  first wins already). It lasts for that clash only.
- The supporter is a piece of the attacker's side, not the attacker, orthogonally beside the defender's square, that
  **both sides know as a mover, by public facts alone** (`Engine.knownMover`):
  - shown face up as a mover: its true kind, not a disguise, not a piece shown as the fight began (to the other side
    it looks the same as a disguise), and not a bought piece only the side that sold it knows;
  - or hidden and seen to move, where its side's traps cannot walk (no Gull Row Wards, no Pedlar’s Barrow) and its
    movement can be read (not the Asylum's).
- So a moved hidden piece counts even when it is in fact a trap that creeps by an ability of its own (Creeping), as
  the pencil marks read it. A trap or the Volume known as one never supports.
- It adds to the Burglars' backstab (from behind, two ranks) and to Underdogs (a flanked 1 or 2, one rank; an engine
  rule no expedition holds since 8 December 2026, when the Kennel's Scent took its place). The Grand Army's support
  counts a friend on the defender's diagonals too (Formation, `mods.diagSupport`).
- The Watch's strongroom is no growth: with two of its traps truly shown beside its Lullaby, an attack on the Lullaby
  fails and the attacker falls (`Engine.strongroomed`, public facts only; `fightFlags` bit 8).
- It reads public facts only, so the clash, the odds on screen and the horrors' estimate (js/ai.js `fightFlags`) count
  it alike, on every view. The clash names it.

## 8. The tactical swap (C)

- **Two movers of a side, side by side, trade squares** in plain view. Neither attacks. Both stay as hidden as they
  were; the other side sees which two traded, and its notes follow each piece.
- It is the turn's maneuver: an attack may still follow it, by another piece. Never by a piece that took the turn's
  other action, and not while an extra move is armed.
- **Each must be able to make that one-square step onto the other's square** were it empty. So a piece that is
  resting (a Works engine on its off turn), held, held down, frozen, pinned, kept back by No Retreat or another gate,
  piled (the Kennel) or in a Works train cannot swap. Neither can a trap or the Volume.
- Both are seen to move one square: each is marked as moved, and a disguise comes off as it would on that step (a face
  of a kind that never moves, or one a gate would have held).
- **No swapping straight back.** The pair a side swapped on its own last turn may not trade squares again at once. An
  undone swap would be a free pass, and two sides could stall a fight with it (Stratego's two-squares rule is the same
  idea). The pair may swap again a turn later, and either piece may swap with another at once.

## 9. The horrors' forward ranks

- The horrors may set **up to three movers on the first row past their own zone**. You may not.
- Never the Volume, a trap, a runner or the 7; never a piece with a role in their setup (a decoy, a sentinel kept still
  on purpose, the bait, the piece behind the bait) or one beside their Volume.
- **Their safety rules.** A square is taken only where no piece of yours could attack it on your first move, wherever
  it stood in your zone: every kind you field and a runner are tried on every square, under your public rules (runs,
  two-square steps, tunnels, Forward! with the Hobnailed Boots, walls moved at placement, forward traps). And only if their
  Volume is no more exposed than before.
- The shape follows their temperament: a **spear** (hungry: three officers at the head of their lane), an **outpost**
  (patient: one sturdy piece at the centre), **pickets** (searching, or no temperament: two cheap pieces wide apart),
  a **lure** (cunning: two middling pieces near the centre).
- Drawn once, on the setup's own stream.

## 10. Anti-stall pressure

- Counted at the end of each round (as the horrors' turn ends), from the opening position.
- **A round makes progress** when, by public facts alone:
  - fewer pieces stand than ever before in the fight (a raising does not undo the low);
  - a piece is shown for the first time;
  - or a side's piece stands nearer the other side's back row than any of its pieces stood before.
- Any other round is **quiet**. The stages, by the quiet count:

| Quiet rounds | Stage |
| --- | --- |
| 4 | A warning, which names what comes next. |
| 6 | Every disguise on both sides falls; then each side learns a group of four of the other's pieces that holds its Volume. |
| 9 | Every disguise worn since falls; the groups narrow to two. |
| 12 | Both Volumes are shown. |

- Each stage is given once. **Progress resets the count, never what was given**: the next stage needs its full count
  again.
- **A group** holds the Volume and pieces the watching side cannot tell from it by anything it sees or knows: hidden,
  on the board, seen to move exactly as the Volume was (an Asylum piece always looks unmoved), and still possibly the
  Volume by the watcher's own pencil marks. A narrower group never falls outside a wider one. The others are drawn
  evenly, so a group tells nothing beyond what the watcher already believed.
- Disguises fall first so that no face, true or false, is in play when a group is drawn.
- **The warning comes a stage ahead.** The count stands beside the turn ("Quiet n", with four pips). Pointing at it
  names the next stage and the count it comes at; with Deduction help on, how many quiet rounds are left. Each stage
  has its line in the report.
- Seeing a Volume costs no sanity, so pressure never costs sanity.

## 11. The horrors' intentions and their clue

- **An intention** is a plan the horrors keep for several turns instead of deciding afresh each move:
  - press: a lane at one of your pieces (up to 8 turns);
  - probe: cheap movers feel out a piece (6);
  - hold: two movers stay near their Volume (8);
  - bait: a middling piece out alone, a 6 or 7 behind it (8).
- It ends at its time. A press or probe also ends when its target is shown, falls or changes sides; a hold when
  their Volume is lost; a bait two rounds after it falls. A piece of it that falls or changes sides gives its place to
  the next mover the same rule takes; with none left, a press, probe or bait ends. Progress ends nothing.
- It is kept on their own plan, never in a view, and a save keeps it.
- **The clue.** On a public schedule the report may say one line of what their movement looks like, never what it
  means or what to do ("Something gathers on your left.").
- **When:** at their first decision at or after every third turn of theirs (their public turn count: 0, 3, 6, ...),
  and only when the clue differs from the last one said (`AI.clueDue`).
- **What it says reads no hidden kind** (`AI.publicClue`): the kind of intention their temperament forms (hungry a
  press, searching a probe, patient a hold, cunning a bait; no temperament a probe). The temperament is drawn for the
  fight from its own seed (a master keeps its own) and is not shown on the screen (test/tempers.test.js), so the
  clue's kind is a hint of it. A cunning host's bait turns to a probe once the public count leaves it no 6 or 7 (its
  army less the 6s and 7s shown fallen).
- Only a press names a side: on your left, before you, or on your right, the third of the board where the piece of
  yours a press of theirs would take now stands (`AI.pressTarget`: the one their marks of your pieces hold likeliest
  to be your Volume). Hold, probe and bait name no place.
- The clue never reads the intention in force (whether there is one, which piece it went for, when it ended) nor their
  own pieces' squares: all of those turn on their hidden kinds.

## 12. Battlefield conditions

Dealt to about two ordinary or elite fights in three (section 1), never to a master's fight. Each is marked on the board
from placement and named on the fight's plaque before it starts.

### The Forbidden Manuscript

- **Where it stands:** one open square of the middle rows that both sides can walk to. It is as near one side's front
  row as the other's (counted in steps around shelving), off both sides' forward rows where the board allows, and
  then the nearest the centre. One draw of the rules' dice settles a tie. Its mark is a violet book sealed in red wax.
- **Reading it:** the first piece to end a move there reads it, once, whatever it is: a trap that walks reads it too,
  since a square that ignored one would tell the other side it is a trap. That piece is shown to both sides, and the
  side may move again at once with another piece (an attack allowed). The move is an extra move, queued behind any
  other (section 5). **Decline (Z)** passes it up, and one with no legal move is said as offered and passed up
  (section 4). Then the Manuscript is spent, and its mark shows it read.
- A seized move never reads it. A horror that reads it is shown, and a sighting costs sanity as ever.

### The Shifting Shelves

- **Two squares of the middle rows are passages:** one shelved and one open, in different columns, never an Eye.
- **Every four rounds they change:** open ones shelve and shelved ones open. The first change comes as round 5 begins.
  Each is said a round before, and the passages turn red; pointing at one says when it changes.
- **The board stays in one piece.** A passage is chosen only where its change leaves every open square able to reach
  every other: a shelved one opens onto the board, never into a pocket; the open one shelves without cutting the
  board; and the two together too.
- When they change, they change together if the board stays in one piece after; otherwise the first that can change
  alone does, and the other waits.
- A passage with a piece, a flood pool or a burrow mouth on it waits that time.
- A passage another rule has changed since (Engineer's Kit, a flood, the Dig's pick) is left alone from then on. The
  Dig tunnels under a shelved passage as under any shelving.

## 13. Objectives

- An objective is a second way to win, besides taking the Volume. It holds for both sides alike.
- **How it is dealt:** to about one ordinary or elite fight in three, never to a master's fight (section 1).
- **How it is announced:** on the fight's plaque before it starts (pointing at it explains it), in Fight rules (T),
  and in the report as the fight starts.
- **Public only:** both read only squares, owners and the public counts, never a hidden kind, and every word they say
  is said to both sides.

### The Breach

- **A side wins** when a piece of its stands on the other side's back row (that side's last row) as its own turn ends,
  and still stands there, alive and still its own, when the other side's turn ends.
- Any piece counts, a mover in practice. Its kind may be hidden; where it stands never is.
- Shelving and an Eye cannot be stood on. Neither can the Volume's square: attacking the Volume takes it, which wins
  anyway. A trap's square is reached only by beating the trap.
- A piece beaten there, gone from the row, or turned to the other side does not count.
- **Said to both sides** the moment a piece arrives ("One of theirs stands on your back row. Beat it this turn, or
  they win."), and when it wins. Both back rows carry a mark at their edge, and a piece standing on one is marked.
- Only the side whose turn comes back is asked, so both never win at once. When two passes in a row would end the
  fight as a turn ends, a piece that stood through that turn wins first.

### The Breaking

Its id is `rout`. On the screen it is always "The Breaking": "the rout" is the sanity owed after heavy losses.

- **Each side's line** is a third of the movers it set up, rounded down, and at least 1. It is counted once as the
  fight starts and never moves, so no raising lifts it.
- **The count** is public: the side's army of each mover kind less its fallen pieces of that kind (they lie face up),
  plus every piece still waiting in its kennel, each until it comes out. A raised, returned or reinforcing piece
  counts again once it stands on its side.
- **A side whose movers fall to its line breaks**, and the other side wins at once, after the move or action that did
  it. A side never breaks before something of its has fallen.
- **A double break.** One stroke that breaks both (a clash both lose): the side whose move or action struck it wins.
  A rule's doing with no side acting is a draw, and a drawn fight ends a descent.
- **Said** as the fight starts (both lines), when a side is one fall from its line, and when one breaks. Both counts
  stand beside the turn, in amber one fall away.

### The end card

A fight won or lost by an objective gives its own reason (`C.END_REASONS`):
- the Breach: "One of your soldiers held their back row through a whole turn of theirs." or "One of theirs held your
  back row through a whole turn of yours.";
- the Breaking: "Their army fell to a third of its movers, and broke.", "Your army fell to a third of its movers, and
  broke." or "Both armies broke at once.".

A won objective is also an accolade ("Won by the Breach in 9 rounds").

A fight ended because the two sides could not reach each other (`apart`, section 14; no objective) says "Neither side
could reach the other for 12 rounds." and then, as two passes do, which side has more of its strength still standing
(js/ui.js `endTitle`).

## 14. How a fight is won: the victory registry

Every way a fight ends is one entry of `Engine.defineVictory({ id, order, mod?, at, check, announce? })` (js/engine.js).
- **When each is asked.** `at: 'move'`: after every move, free ones included, and after every action. `at: 'turnEnd'`:
  as a turn ends, before anything of its end runs ('ending'), and once the turn has passed ('begun').
- **In order.** The first that answers ends the fight. A win held through a mod (the objectives) is asked only while a
  side holds it. Its `announce` (the threats it tells both sides of) runs after every check that leaves the fight on.

| id | Asked | Order | Wins |
| --- | --- | --- | --- |
| `banner` | after a move | 10 | the Volume taken: the attacker's side |
| `movers` | after a move | 20 | a side has no mover left: the other side (neither has one: a draw) |
| `rout` | after a move | 30 | the Breaking (section 13) |
| `breach` | at a turn's end | 5 | the Breach (section 13) |
| `turns` | at a turn's end | 10 | two passes in a row (the Pass, which only a pinned side may take; the Gatling Crank gave it until the relic audit retired it): the larger share of opening strength still standing, higher ranks weighing more; equal shares a draw |
| `stuck` | at a turn's end | 40 | the side whose turn begins has no legal move: the other side wins |
| `apart` | at a turn's end | 50 | no mover of either side has been able to reach the other side for 12 rounds running (`APART_ROUNDS`): scored as two passes are |

- **The classic wins** are the Volume, no movers, the two passes and stuck. They moved into the registry with their
  results, reasons and order as they always were (section 18).
- **Apart** was added in the final review (7 December 2026), for a fight that could not end: a master's fight ran past
  its 850th round on a board the Drowning Vault's floods had cut in two. It is asked once a turn has passed, last.
  - The sides are apart when no mover of either side can reach a square the other side stands on or can reach, by
    every way it moves (steps and runs; tunnels, Gills and Many-jointed where held). A standing burrow, or a piece off
    the board that may yet stand up, keeps them together.
  - The count starts when they are first apart and starts over whenever they can meet again (the Shaft, a pick, the
    Shelves, a trade). Nothing is said before the end.
  - It needs no mod, so it holds under the classic rules too. It can fire only on a board no mover can cross: among
    the descent's boards, the Drowning Vault's two floods split d4a, d4c, d6a and d6c (and the medium board).
- There is no turn limit. A free action that leaves its own side with no move at all still ends the fight, as it
  always has.
- A lost or drawn fight ends the descent.

## 15. On the screen

### Pacing by significance

Each event plays for as long as it matters, slow enough to follow (owner, 7 Dec 2026: the motion was "way too fast",
and the horrors' turn above all must be slow and clear). The times are at **Normal**; **Fast** halves them,
**Cinematic** makes them half as long again, and **Instant** plays none of it (results at once). The setting is
Presentation speed (Settings); none of it changes the game, only how long it is shown.

| Tier | What happened | Time |
| --- | --- | --- |
| quiet | a move or an action that shows nothing new | yours 200 ms, +40 a square, at most 360; theirs 420 ms, +60 a square, at most 700 |
| attack | a clash the ranks on view foretold | 650 ms |
| reveal | a horror shown for the first time | 850 ms |
| upset | a lower rank wins, a trap bites, a draw-back or a stitch | 1000 ms |
| combo | two or more rules acting in one turn | 1050 ms |
| master | a master's fall | 1500 ms (a 1000 ms clash, then the board ringed before the end card) |

- The clash keeps its steps, scaled to its tier, and has a deadline: a step that would run past it is cut and the rest
  drawn at once. A longer tier holds its reveal longer rather than stretching every step.
- Your own turn is never held up: the board opens as soon as your action has played. All the waiting is in theirs.
- A clash's rank steps and what decided it (Significance, below) add their own time to its scene, and an event's beats
  after its motion lengthen its presentation: the horrors' next action waits for them (`paceAt`), and a fight's end
  card waits for the last blow's.

### The horrors' turn, staged

The horrors' turn plays one action at a time, each named before it moves (`horrorsThink`, `foeCue`, `endFoeTurn`):

1. **Hand-over.** After your last action has played, a beat (350 ms), then a violet plaque on the board's head says
   "The horrors' turn" and the turn plate turns violet.
2. **Cue.** For each action: the plaque names it ("Their maneuver", "Their tactical action", "Their extra move",
   "They end the turn"), the turn plate lights that slot, and violet brackets close on the piece that will act, with
   amber brackets on the square it attacks. It holds 420 ms before the piece moves.
3. **The action plays** at its tier's time (their quiet moves are the slowest, so the eye can follow them), then a hold
   of 450 ms before the next cue.
4. **Settle.** When their turn is over, 300 ms, then a brass plaque says "Your turn" and the board opens.

At Normal a quiet turn of theirs takes about 3.5 s from your last click to your turn; Fast halves it, Instant plays
none of it (their think only). Their think overlaps the staging: it only adds where it runs longer. A click or a key
skips the rest (below). Your own actions get a short brass plaque ("Your maneuver", "Your tactical action").

### The turn plate

Under the fight's name, the turn plate says whose turn it is ("Your turn", brass; "Their turn", violet) and shows the
turn's two actions as slots: **Maneuver** (an arrow: a move that does not attack) and **Tactical** (a blade: a move, an
attack or a turn action). An extra move (Forward! and the like) adds a third slot while it is armed. A slot is open,
lit while it plays, then filled once used; a slot given up with End turn is struck through. The plate keeps your turn's
slots, filled, until the hand-over plaque, so you see the turn you just played before theirs begins. Under the classic
rules (one move a turn) the plate shows no slots.

On the board, the square where each of their actions ended carries a small violet tag with that slot's icon, and the
report line and its list carry the same icon, so a glance says which of their two actions did what.

### Skipping, looking and queueing

- **Skip with a click.** While the board is not yours, a click or a key skips the rest of the turn's presentation: the
  clash ends, slides land, highlights and words go, and their remaining actions play as soon as their thinks are
  done. Every event is still told, in order, with its report line. A key that opens something to read (Fight rules,
  How to play, the menu, the report) opens it, and skips only during a clash.
- **Look during their turn.** Pointing at a piece shows its card, as at any time.
- **Queue a quiet move.** A piece of yours pressed during their turn is chosen for when the board comes back. An empty
  square pressed after it is queued (a brass ring) and played as the board opens, only if that piece may still make
  that very quiet move. An attack is never queued: a horror pressed during their turn is only looked at.

### Highlights and the chain

- The squares a rule acted on light for 900 ms (a brass ring).
- A rare moment lights for 1.5 s in violet and brass: a master's fall (the whole board is ringed), your supported
  attack over a higher rank, or a probe of yours on the horror whose fall won the fight.
- **The chain:** each action you take in a turn is a link (docs/ENGINE_REWORK.md section 6.1): every move, and every
  action that is the turn's own, a kept action's, a Recon or a trade, or that moves a piece of yours. A plain turn is
  a chain of 2. From 3 it shows on a plaque at the board's top-left corner, "Chain n", on the event that makes it, and
  the squares ring amber and brass, a little longer (1.2 s); at 4 it grows again, on an amber plaque; at 5 and more on
  a violet one, with a few sparks. Only your turns count. It is for show: nothing in the rules reads it.
- **Go again** (docs/ENGINE_REWORK.md section 6.1): another turn's two actions in the same turn, by any pieces. The
  turn plate shows it as a slot of its own (a double chevron, "Go again", "x2" for two) and its plate as it is given.

### Significance: what an event did, in beats

The owner's presentation pass (7 Dec 2026): the faster combat rules resolved so quickly that a player could not see
what their army did. The simulation is not slowed; the screen tells each event in beats, cause before consequence,
each as long as it matters, read only from the event's own record (`js/ui.js`, "Significance"):

1. **The clash's ranks.** Once both ranks are up, each step that raised or lowered one (Supported attack +1, the
   Column Drill-Book +1, the Lesser Hand -2...) ticks that side's number with its name on a card under it, quicker as they
   come (300 ms, falling to 170). A relic of yours behind a step lights on the bar above as it is named, and your
   chain climbs with each of your steps. Then a tag for what decided it beyond rank (the strike, Ironclad, a tie won),
   then the result. The ranks are recorded by the engine for the game on the screen only (`Engine.present`,
   `ev.attack.ranks`: base, rank and named steps); the horrors' search never pays for it.
2. **The rules that acted.** Each rule's name rises over the soldier it acted through, on a catalogue card (brass-rimmed
   for one that shows a horror, fells a piece or gives a move; violet for theirs; violet and brass for a rare one: a
   raising, a doubler, a legendary relic). Minor names on one soldier share a card; at most four cards an event.
   A relic of yours lights on the bar as it acts: found by its rule's engine mod, by the mod a shared rule's entry
   names (the catalogue's and the reserve's: such a card carries the relic's own name, the Post’s Reserve Roll's for
   instance, not the shared rule's), by the relic a revision's flag names (with every new rule on, the
   Column Drill-Book, the Curator’s Red Catalogue, the Half-Signed Will and the Uncleaned Bayonet act under their
   revisions' own rules), by the grant a kept action came from (a step drawn with J is named by
   the relic that kept it, the Unranked Ration Card), or by its rule's icon (the Duelist's Purse,
   the Book of Cowards). A rule a relic took in by a merge (docs/RELIC_AUDIT.md) acts under the relic that holds it
   now (`C.MERGED_RULES`): the Planchette's under the Bull's-eye Lantern, the survey under the Prodding Rod. A relic that gives an action more uses lights whenever the action is used: the Leather
   Restraints, the Undercroft Catalogue and the Engineer’s Wheeled Gabion by the action's own count without them;
   Engineer's Kit and the Spare Spool as listed. A relic of yours that bends a horror's rank (the Blank Accession Book)
   lights with that step, and one that decides a clash no one won (the Wrenhaven Spirit Level's tie) with its tag,
   unless the horrors hold the same rule. The relics that act as a fight begins (the Cartographer’s Eye, the Unranked
   Ration Card) light one after another as it starts; the Ratcatcher’s Tally Stick lights with the Ambush card; a trap
   of yours that walks lights the relic that lets it. A relic that only shapes the setup (a free disguise, a setup
   square, an Eye kept blind) or pays after the fight has no moment in it and does not light.
3. **An extra action given** has its own plate where the turn banner sits, amber for yours and blood-red for theirs,
   with what gave it: never read as a turn.
4. **A feat**: an assassination (a strike that fells), a heroic defence (your lower rank holds against their attack),
   against the odds (your win over a horror two or more ranks higher), two or more at a stroke, the fallen risen
   (again within a turn: Risen Again, xn). A title card across the board, on the row above (so the soldier stays in
   sight), its sound, a burst at the square and a restrained shake; the first of each kind in a fight. A later one is
   a word beside its square, so nothing is said the same way twice. The Order's raise (its signature action) is told
   as any action is: the Raise named over the risen soldier, then Risen.
5. **An omen**, the big words the fight always had, now in the sequence after the feat and on a plainer plaque of the
   same kind: Ambush! over the square, with what it paid (+6 silver), amber; The tide turns and It shifts over the
   middle of the board, violet. Each with its old sound, one card at a time; nothing is written over the whole screen
   any more. A master's waking still says its shift on its own banner.
6. **Words** (Gratification) never repeat a beat: no Upset under a feat, no Supported when the clash named the support,
   no word for the chain (its plaque says it). A card clears any word or name under it as it lands, and the clash's
   own fading word (Held, Destroyed), so nothing is read under a card.

What a horror hides stays hidden: a name rises only over a soldier you may see (yours, one of theirs face up, or
fallen); their rank steps show only for a piece you see, and a step by a rule only they see (the Watchman's Chalk, the
Sergeant’s Roll-Call Board, the Half-Signed Will) is a plain "Combat rank bonus"; an extra move of theirs is named only by a rule you saw.

Sounds: each rank step ticks (rising with its place), a rule's name (three weights), the verdict, the chain's bell
(rising with the count), the extra move, and one for each feat. Impact stays restrained: the board shakes 3 px at
contact and 2 at the result (4 and 3 for a feat), and 2 to 3 px for a feat's card.

**Skipping and speed.** At Instant (and with reduced motion) no beat is drawn; the chain, an extra move, the first
feat and each omen still sound once. A click or a key while the board is not yours ends the scene and clears every beat; an action
of yours clears the last one's beats still to come (the chain stays). Cinematic plays every beat and motion half as
long again.

### Gratification

Purely presentational, quick and skippable, read from what you saw, never taking a click.
- **Particles** over the board, on one canvas: scraps of paper and ink where a piece falls, brass sparks for your win
  over a higher rank, dust where a long route ends, violet motes on a piece a rule shows, torn pages for their Volume
  taken, and more for a master's fall. As many and as long as the event's tier says.
- **Words** beside a square, on a catalogue card: Upset, First blood, Supported, Held the line (the Breach won), They
  break, Master felled, Flawless, and a feat seen before in the fight. One a square (the rarer wins), never over the chosen piece's plates,
  gone in about a second. None for routine events.
- **Sounds**, synthesized: your upset, first blood (yours or theirs), a supported attack, a probe's answer, a swap, a
  decline, each pressure stage, the Manuscript read, the Shelves shifting, a Breach arrival, the Breaking near, a
  combo (rising with its count), a master's fall, a flawless win and the fight's end. At most three for one event,
  and never more than three ringing at once.
- **Accolades** on the end card (the Reckoning, docs/ART_DIRECTION.md): at most four lines of what happened worth remembering, the rarest first (a master
  felled, a won objective, flawless, your upsets, the longest chain from 3, first blood). Words only: no rating, no advice,
  no reward. The fight's record is kept beside the save, so a reload tells the same.

**Settings.** Particles and words follow **Presentation speed** (fewer and shorter at Fast, none at Instant or with
reduced motion) and go with a skip. Sounds follow **Sound**. docs/ART_DIRECTION.md (Motion) has the look.

### Presentation audit (main game)

Measured 6 December 2026, before the slower pacing and the staged turn of 7 December (above), after the combat rules joined every fight (the horrors take up to two actions a turn). The
question: where does the time go between your input and the next moment you can act?

**Method.** `node tools/pace-audit.js --turns 10 --fights 2 --anim full,quick,off --file` serves the game over http
(the horrors think on their worker) and also opens it from the file (no worker: they think in 10 ms slices on the
page). It plays descent fights in Chromium by clicking the board as a player would: a piece, then a lit square (an
attack about half the time), a second action when the turn allows one, End turn otherwise. The page records its own
timing points when asked (`window.__pace`, `paceMark` in js/ui.js): every event told, every think, every clash, every
moment the board opens again. The script only reads them. Three setups: a Floor I fight (skill 0), a Floor VI fight
with skill 9 forced (the deepest search), and the Floor I fight under the classic rules (`combat: {}`), 20 player
turns each.

**Caveat.** The machine had 4 cores at a load average of 10 to 15 (other agents' test suites), and headless Chromium
draws without a GPU, so animations and timers ran late: a clash designed for 493 ms took about a second. Read the
measured figures for proportions, not as what a quiet machine shows.

**The timeline, designed (full speed).** Quick halves the motion; Off plays none of it. Before, the fixed 35 ms was
not scaled, and Off kept it.

| Step | Before | After |
| --- | --- | --- |
| Your quiet move | 157 ms slide (one square) | 60 ms, +10 a square, at most 100 |
| Wait before the horrors may play, after your last action | your slide + 35 ms (192); 200 after an action button; 250 after Prod, Survey, Fortify or a signature | what is left of your last event's presentation (at most 100 when quiet) |
| Their quiet move | 197 ms (one square, with a 40 ms cue) | 80 ms, +10 a square, at most 100 |
| Between their two actions | their slide + 35 (232), their second think overlapping it | their first action's own time (80-100 when quiet), the think overlapping it |
| A clash, either side | 367 to 503 ms whatever it showed; word and shards to about 700 | by what it showed: 150, 230, 360, 420, or 500 for a master's fall; each with a deadline |
| A master's wake read, then their move | 150 | 60 |
| A reload on their turn | 150 | 150 (a look at the board) |
| Their think | overlapped with the presentation; only its excess adds | the same |

**Measured before and after.** Median / p90 ms, on the worker unless said. Both builds ran side by side, at the same
time, on the same machine, with the same engine, horrors and seeds; only js/ui.js, css/style.css and js/skin.js
differ. A single figure is one case.

| Case | Before | After |
| --- | --- | --- |
| Floor I, full speed: your first action an attack, the board open again | 1404 | 291 |
| Floor I, full speed: your last action, the board open again (hand-over) | 600 / 1221 | 241 / 632 |
| ... of which, to their first action | 259 / 432 | 97 / 214 |
| ... of which, their first action to their second | 290 / 361 | 113 / 188 |
| ... one think of theirs (wall time) | 88 / 140 | 57 / 113 |
| ... a clash, either side | 1124 / 1287 | 228 / 524 |
| Floor I, full speed, from the file (sliced think): hand-over | 591 / 1076 | 246 / 576 |
| Floor I, Quick: hand-over | 343 / 761 | 180 / 406 |
| Floor I, Off: hand-over | 108 / 174 | 90 / 142 |
| Floor I, classic rules (one move a turn), full speed: hand-over | 276 / 363 | 108 / 210 |
| Floor VI, skill 9, full speed: hand-over | 3332 / 3825 | 3018 / 3854 |
| ... one think of theirs (wall time) | 1624 / 1788 | 1509 / 1732 |
| Floor VI, skill 9, Off: hand-over | 650 / 1067 | 584 / 1075 |

What the numbers say:
- At Floor I the wait after your last action fell by about 60% at full speed and by about half at Quick. With Off it
  was already the horrors' think and little else.
- A clash now lasts close to its tier's time. Before, a clash took a second or more on this machine.
- At Floor VI with skill 9 the wait is the horrors' search: two decisions of about 1.5 s each at full speed, one after
  the other (the second cannot start before the first is played). The total fell by about a tenth.
- With animation on, the same search took 2.5 to 4 times as long on the worker as with Off (A/B runs on the same
  build: 0.86 to 1.3 s a decision against 0.34 to 0.36 s). With the CSS animations alone switched off it took 0.6 s.
  Without a GPU the idle animations (the pieces' breathing, the brackets, the motes) compete with the worker for four
  busy cores. Not changed: on a machine with a GPU they should cost far less. If it shows there too, pausing the idle
  animations while the horrors think is the lever.

**Again, with the beats (7 December 2026, later).** The same question once the Significance pass (above) was in:
does a busy turn drag? `node tools/pace-audit.js --turns 12 --fights 3 --setup "Floor I fight, combat"` on the build
before the pass (`--root`, a worktree of it) and on this one, one after the other on the same seeds; this build also at
Cinematic and Fast. Median / p90 / max ms, on the worker, at Normal unless said.

| Case (Floor I, combat rules) | Before the beats | With the beats |
| --- | --- | --- |
| Your last action, the board open again (hand-over) | 3554 / 3680 / 5477 | 3555 / 3683 / 5954 |
| ... their first action to their second | 1299 / 1307 / 1926 | 1299 / 1418 / 2401 |
| Your attack, the board open again | 861 | 860 |
| Hand-over at Fast | | 1790 / 1852 / 3013 |
| Hand-over at Cinematic | | 5320 / 5505 / 8915 |

The bot that plays the audit attacks seldom (two clashes in 29 turns), so the busy turns were also staged and timed
directly: your click to the board open again, the median of three.

| Staged turn | Fast, before / with | Normal, before / with | Cinematic |
| --- | --- | --- | --- |
| A supported 4 in the Column Drill-Book’s line takes a 4 (two named steps, Exploitation, a chain of 3, an extra move) | 428 / 678 | 902 / 1497 | 2140 |
| Your 1 strikes their 7 (the strike's tag, the Assassination card) | 595 / 763 | 1242 / 1697 | 2312 |
| An ambush that turns the tide and shifts their hidden horrors (three omen cards) | 523 / 527 | 1039 / 1164 | 1620 |

What it says: 26 of the 29 hand-overs took the same time to the millisecond; the beats cost time only where they have
something to tell, and the busiest turn grew by half a second. What holds your board is the clash's named steps (about
0.3 s each at Normal, falling as they come); the names, the plates, a feat and the omens after it play while the board
is already yours again, and hold only the hand-over to the horrors. Nothing was trimmed: Fast takes about half of
Normal, and Instant none of it.

**Tried and dropped.** Yielding the page's own sliced think (file://) through a `MessageChannel` instead of
`setTimeout(0)`, which browsers hold to 4 ms a step after five. A chain of messages kept the page from painting and
its hover timers from firing during a long think, so the slices still yield through `setTimeout(0)`.

**Left as it was.**
- The horrors' search is most of the wait in deep fights. Shortening it means a smaller search budget (`C.AI_SKILL`
  playouts, js/search.js), which changes their strength: the horrors' side, not the presentation's.
- A first think over http includes loading the worker (it is warmed after the fight's first paint).
- Not measured with CPU throttling or on a phone.

## 16. What the horrors know, and how they play these rules

**What they know.** Nothing hidden. They decide from their own view of the fight (`Engine.viewFor(g, 'enemy')`): the
squares, the public counts and memo, what they have seen, and their own pencil marks. Their look-ahead plays in worlds
drawn from those marks, which carry the rules and their public state. Every rule here reads only public facts, and
every word it says is said to both sides.

**How they play them** (docs/AI.md 3.8 and its "As built" table; js/ai.js, the "Combat rules" blocks):
- Two actions a turn. A turn's first decision draws on the stream it always did; the second on a stream of its own.
  They end a turn only when no move left scores above standing still, and never while a move of their hunt still
  closes on your Volume.
- They decline a follow-up (Exploitation's step, the Manuscript's move) on the same test. They probe where the answer
  is worth most, less what the probe tells you of their prober. They swap only when a swap beats their best move (and
  standing still, when End turn is open) by a margin: 0.25, and 0.25 more for each swap of theirs in their last six
  turns (`XP.swap`, `swapsLately`, counted from their own record of the turns they swapped on).
- Supported attacks: their estimate counts a supporter as the engine does, by public facts alone (`fightFlags` reads
  `Engine.knownMover`).
- Forward ranks in the shape of their temperament (section 9); intentions, with the clue (section 11).
- Pressure: they read the quiet count and the groups as you do. A group of two, a piece of yours that is your Volume at
  0.9 or more by their marks, or turn 40 starts their hunt; the hunter walks round or through your guards, and under
  two actions the other action is its escort.
- The objectives: they guard each square of their back row by what could arrive there next turn, try to remove a
  piece of yours standing there, and weigh every stroke against both lines of the Breaking.
- The Manuscript is worth an extra move to them; a passage of the Shelves that closes within a round is no road.

docs/ENDGAME_AUDIT.md measures how fights end under these rules: how long a side takes to finish once it knows the
other's Volume, the standstills, and the hunter before and after its fixes (section 11 there).

## 17. Measurements

docs/combat-results/REPORT.md measures the combat rules against the classic rules with the playtest bots (6 December
2026: 432 matched single fights with the quick bot, the same again on later code, 288 by army stage, 32 smart-bot
fights, 24 smart and 240 quick descents). In short:
- Fights take about half the rounds (32.8 to 18.1) but as many decisions (65.2 to 71.8). A second action is used on
  86% of the bot's turns and 88% of the horrors'.
- Fewer clashes and fewer falls on both sides; more is learned without fighting (horrors named by deduction 1.33 to
  1.54; the Probe gives 0.22 identifications a fight).
- About 13% less sanity is spent in a fight (22.4 to 19.5), mostly because turn-paid drains (stares) come half as
  often.
- The quick bot wins less (44% to 37%), most of it in fights with an objective, which its one-ply scorer does not
  know. Descents show no clear change.
- The horrors spend about a third more CPU a fight.

docs/combat-results/PER_RULE.md takes the rules one at a time: each alone, and the game's own less each one (7
December 2026, 7,680 quick-bot fights, 384 jobs under 20 arms). In short:
- The horrors' pursuit alone (their combat-rules play, which any rule turns on: the placebo arm) costs the quick bot
  7 points of wins (0.53 to 0.46). Less the placebo, the game's own set costs it 2 points, within noise.
- Less the placebo, only the Breach clearly costs wins (12 points, in every fight of its arm): the quick bot's scorer
  does not know it.
- Coordinated turns are what shortens fights (about 12 rounds fewer), and they carry the sanity saving (2.25 less a
  fight: fewer turns, fewer stares).
- Exploitation barely registers: 0.29 follow-ups a fight to the bot, and nothing measured moves.
- The Probe is the one rule that adds deduction on its own (0.12 more horrors named a fight).
- Support changes no measured outcome, but it costs the horrors the most thinking time of any rule alone (5.5 ms more
  a decision).
- The rules add up: on wins every interaction tested lies within 2 points.

Both reports were measured before the final review's fixes (PER_RULE.md at commit fe23e5e, REPORT.md earlier):
support by public facts, the Manuscript read by any piece and declinable, the public clue, and the `apart` end. Their
support, Manuscript and intention numbers describe those rules as they stood then.

**Bot numbers say nothing about enjoyment.** They count what two programs did. Only people playing can say whether a
fight under these rules is more fun, tenser or clearer.

## 18. The classic rules

- **For tests and bots only.** `Run.newRun({ combat: {} })` sets `run.combat`, and `Run.combatOf(run, f)` then names
  the rules exactly: `{}` is the classic rules (one move a turn, nothing of this page but the `apart` end of section
  14), and `{ coord: 1 }` that rule alone, with no condition and no objective. With `run.combat` unset, a fight plays
  the game's own: every rule, plus the fight's dealt condition and objective. A player's game never sets it.
- `Engine.createGame` with no `cfg.combat` plays the classic rules, as the engine's own tests make games.
- The bots: `node tools/playbot/batch.js ... --classic` (or `--cfg '{"combat":{"coord":1}}'` for named rules), and
  `tools/playbot/compare.js --arms classic,combat` (also `only:<rule>` and `default-<rule>` for PER_RULE.md).
- **The fixtures that pin classic play** (all in `npm test`):
  - test/ai-combat.test.js with test/fixtures/ai-combat-classic.json: whole fights under the classic rules play
    exactly as recorded before the combat work, position by position, and the horrors' setups, actions, scores,
    moves and searches equal the AI committed before it (`git show 131dd7f`);
  - test/victory.test.js with test/fixtures/victory-classic.json: seeded whole fights and built positions end exactly
    as they did before the wins moved into the registry;
  - test/combat.test.js: each rule on its own, and the classic rules untouched in a game made without them;
  - test/coord-actions.test.js: without two actions a turn, every turn action is offered as it was;
  - test/combat-compare.test.js: a classic fight's record holds no combat rule and one move a turn;
  - test/ai-fast.test.js: the horrors' fast scorer against its reference (test/fixtures/ai-ref.js), on the classic
    rules.

## 19. Where things live

| Piece | File |
| --- | --- |
| The rules, the conditions and the objectives: two actions a turn, End turn, Decline, Exploitation, the Probe, the Spirit Trumpet, the swap, pressure, the Manuscript, the Shelves, the Breach, the Breaking (`Engine.COMBAT_RULES`, `Engine.OBJECTIVES`) | `js/combat.js` |
| The turn's hooks, the queue and its lapsed follow-ups (`expArmQueued`), a forced pass said as End turn (`coordPassSaid`), supported attacks (`supported`, `knownMover`), forward squares, the swap's step, the victory registry (`Engine.defineVictory`, `checkEnd`, `apart`: `apartNow`, `APART_ROUNDS`) | `js/engine.js`, the "Combat rules" blocks |
| Turn actions as the turn's tactical action (`Engine.turnActionOpen`) | `js/rules.js` |
| Which rules a fight plays (`Run.combatOf`, `conditionOf`, `objectiveOf`), the intention clue's event | `js/run.js` |
| Names, tips, report lines, end reasons, clue words, gratification words and accolades (`RULE_NAMES`, `RULE_TIPS`, `FIRED`, `END_REASONS`, `INTENT_CLUES`, `GRAT_WORDS`, `accoladeLines`) | `js/content.js` |
| The horrors' play (`chooseEndTurn`, `chooseDecline`, `chooseProbe`, `chooseSwap`, `fightFlags`, forward ranks, intentions, the clue: `publicClue`, `pressTarget`, `clueDue`, `OBJ`) | `js/ai.js`, `js/search.js` |
| The fight screen: buttons, marks, counts, plaques, How to play, Fight rules, pace, gratification | `js/ui.js`, `css/style.css`, `js/skin.js`, `js/audio.js` |
| Tests | `test/combat.test.js`, `test/coord-actions.test.js`, `test/victory.test.js`, `test/ai-combat.test.js`, `test/ai-endgame.test.js`, `test/combat-compare.test.js`, `test/ui-combat.test.js`, `test/ui-objectives.test.js`, `test/ui-pace.test.js`, `test/ui-interaction.test.js`, `test/ui-gratification.test.js`; `test/combat-kit.js` builds fights for them |
| Measurements | `docs/combat-results/`, `tools/playbot/compare.js`, `tools/playbot/compare-report.js`, `tools/pace-audit.js` |

## 20. Earned actions (the action economy, a base rule)

Under the grant system (the `grants` rule, docs/ACTION_ECONOMY.md, a base rule of every descent) the queue of section 5 holds every source's extra action, not only
Exploitation's and the Manuscript's: a grant that arrives while another is armed waits on the list, in order, in the same
turn; Decline (Z) passes up any armed grant, Take another first (U) reorders, Decline all (Y) passes them all up. A
horrors' turn holds eight moves at most, sixteen extra actions and six from any one source; yours has no ceiling.
Under the classic rules (the flag named off, for a test that compares) this page is the whole of the combat rules.

Pass 2 (docs/ACTION_ECONOMY.md section 12) adds, each under its own flag: a kept action (the bank, J) for every
ability that keeps one, merged when two rules keep one on the same event; a diagonal-only Strike (Many-jointed); two
new outcomes of an attack, both the draw-back family of section 5: the Works' Emergency Valve (a losing attack of an
engine that held two steam or more draws back, the steam vented) and the Watch's Reinforced Spring (a sapper's
clearance of the trap is 'held': both stand, shown; where both would fall, the sapper alone falls). A flagged ability
plays only while its side's flag is on: held with the flag off, it is no ability at all.
