# None of Us May Wake

*Long, long, the water at the stair, / And short the step we take, / And fall, and fall, and fall asleep, / That none of us may wake.* (the Congregation's hymn)

A Stratego-style roguelike. Both sides set their pieces face down; you know what the horrors brought, never where each one stands. Attack to find out what a piece is, keep them guessing about yours, and win fight after fight down six floors. Lose one fight and the descent is over.

The setting, the floors and the horrors are those of [Wrenhaven](https://github.com/DJMbenga1/Wrenhaven), the author's other game, and so is the art (ported from Wrenhaven's 32×32 "Plate" tileset). The original pitch is in [`docs/DESIGN.md`](docs/DESIGN.md).

## Play

**Play in the browser:** https://djmbenga1.github.io/Stratego/ (GitHub Pages, rebuilt from `main` on every push).

Or open `index.html` in a browser. There's no build step and no dependencies. Fonts load from Google Fonts and fall back to system fonts offline. A descent saves in the browser, so you can close the tab and resume later.

```sh
npm test         # rules, deduction, AI, floors, twists and full-run tests (Node 18+)
npm run sim      # AI vs AI single fights: win rates, endings, length
npm run runsim   # whole descents played by the AI with sensible choices
npm run build    # bundle into one file: dist/none-of-us-may-wake.html
node tools/port-wrenhaven.js ../wrenhaven   # re-port the art from a Wrenhaven checkout
node tools/playbot/batch.js --mode descent --kind smart --runs 40 --out smart.json   # playtest bot (see tools/playbot)
node tools/playbot/analyze.js smart=smart.json                                      # summarise its runs
```

## How a fight works

- **Win** by taking the horrors' Volume or destroying every horror that can move. Lose your Lullaby, or every piece that can move, and you lose. At the turn limit (60) the side with the larger share of its strength still standing wins (each side is measured against what it brought, higher ranks weighing more, so a crowd of small pieces hiding at the back does not win); equal shares are a draw. **A lost or drawn fight ends the descent.**
- **Move** one piece one square a turn, up, down, left or right. Scouts (rank 2 runners) go any distance in a straight line. Traps and books never move.
- **Attack** by moving onto an enemy piece. Both turn face up; the higher rank wins, equal ranks both fall.
- **Seven ranks**, Stratego's ten folded down: 7 down to 1, plus traps and the book.
- **The exceptions:** a 1 that attacks the enemy 7 destroys it; a 3 clears traps, and anything else that attacks a trap is destroyed; the martyr (rank 1) takes its killer with it; the seer (rank 2) can draw back from one losing attack a fight.
- **Finding out** what a piece is: attack it. A piece that moves can't be a trap or a book; one that runs is a scout. Some relics teach a **comparison** when a piece falls (Final Transmission, Tripwire, Captured Orders: "rank 4 or higher", "outranks the fallen Sitter"): it never names a piece, it is always true, and it stays on the horror's card with its reason and as a badge on the board (≥4, ≤3). Deep Reconnaissance counts the traps in each of their rows, and Scout Report compares horrors you pick at placement with rank 4. The Asylum's Case files reveal pieces outright, Prodding Rod turns up a trap beside your 3, and two power-ups show a horror at a sanity price each, with no count: Last Dispatch (a runner that falls) and Turned Eye (the Eyes in the Wall watch the horrors). None of them can show the Volume. Pencil marks on every hidden horror show what it could still be.
- **Fight rules** (T) opens a window listing both sides' rules for the fight (your doctrine, track and relics; the horrors' doctrine, twists and floor).
- **Bluffing:** the horrors reason from what you have shown them. A disguise shows them a false rank until that piece fights or moves in a way the false rank can't. A Borrowed Face (every expedition starts with it) lets you disguise as many pieces as you like: one is free (more with A Second Face or the Burglars), and each one more shows the horrors one of your other pieces, at random (never the Volume), as the fight starts.
- Pieces that fall in a fight are back for the next one.

The screen stays quiet: no tips pop up in play. How to play (H) has the rules and a Tips page that explains every rule, relic and room. Both armies stand beside the board in every fight, rank by rank (yours on the left, theirs on the right, a horror grey until you find it, the fallen crossed out), and How to play is one key away. The line above the board says what just happened, the most important first; when a move did more it ends “+n more” (point at it, tap it or press L for the whole move). What you know of a piece, and which rule told you, stays on its card, and the end card counts every rule that fired.

| Rank | Horrors | What it does |
| --- | --- | --- |
| 7 | Cyclops | Beats everything below 7; a 1 that attacks it first destroys it |
| 6 | Tall Curator | Beats 5 and below |
| 5 | Hive | Beats 4 and below |
| 4 | Sitter | Beats 3 and below |
| 3 | Hound of the Angles | Clears your traps |
| 2 | Lamp-Moth | Runs any distance in a straight line |
| 2 | Listener | Draws back from one losing attack a fight |
| 1 | Whisperer | Destroys your 7 if it attacks first |
| 1 | Drowned | Takes its killer down with it |
| Trap | Counterfeit | Destroys any attacker but a 3 |
| Book | Volume | Take it to win |

## The expeditions

Every party plays the same ranks, but each calls them by its own names, looks like itself, changes one rule of the fight (its doctrine) and grows its own way during a descent (its track).

| Expedition | Unlocked by | Doctrine | Track |
| --- | --- | --- | --- |
| The Grand Army Post | start | Formation: a piece with a friend beside it wins ties. "Forward!": once a fight, two pieces move in one turn (Forced March, its own relic, adds a second and lets one piece make both moves) | Field promotions: every third horror a seer, 3, 4 or 5 destroys raises it a rank, up to 6 |
| The Antiquarian Society's Dig | start | Tunnels: step under one square of shelving or water to the square beyond | Finds: one won fight in three turns up a relic |
| The Burglars' Crew | reaching Floor II | One more free disguise, and disguises survive moving; once a fight two unmoved pieces trade places unseen (never a trap or the Lullaby) | The take: half again the silver, and traders charge less |
| The Order of the Quiet Tide | reaching Floor III | The tide gives back: spend sanity to raise a fallen piece, face down, once a fight | Rites: each master destroyed adds a raising |
| The Ratcatcher's Kennel | reaching Floor IV | The pack: dogs move two squares, and win ties attacking beside another dog | Litters: at a rest site two dogs whelp a new terrier |
| The Alienist's Asylum | reaching Floor V | Unreadable: the horrors learn nothing from how your pieces move | Case files: each master destroyed reveals one more hidden horror at the start of every fight, up to 3 |
| The Machinist's Works | coming back up from the Vault | The Walking Engine: your 7 can't be destroyed by a 1, but moves only every other turn (unless it is your last mover) | Refits: parts from destroyed horrors raise a rank or fit armour or gears |

## The descent

Six floors, each on an 8×8 board set up two rows deep, with three layouts per floor dealt for each fight. Between fights: elite fights (for a relic), traders, rest sites, recruits and events. Each floor ends at its master, one of two dealt per descent. Every master's horrors fight by a **doctrine** of their own, as your expedition does (first line of its box; ✦ in their army column), and each has a **twist**:

| Floor | Ground | One master: doctrine; twist | Or the other: doctrine; twist |
| --- | --- | --- | --- |
| I The Marrow Collection | shelving | **The Tall Curator**: a horror with another beside it wins ties; traps around its Volume | **The Watchman**: twice a fight a losing attack of its draws back; every 5th turn its lamp reveals a 3×3 of your side |
| II The Bindery | presses; Hounds common | **The Restorer**: its 6s win ties; every 5th turn a destroyed horror comes back | **The Lodger**: its Listeners draw back twice; walled in, and its hidden pieces swap every 5th turn |
| III The Drowned Chapel | flooded, one Eye | **The Vigil**: its 1s destroy your 6s attacking first; every 4th turn one of your pieces is revealed | **The Follower**: its 3s draw back once; every 3rd turn your last mover is revealed |
| IV The Salt Catacombs | galleries, two Eyes | **The Mourner**: it wins every tie; learns one of your pieces whenever you lose sanity | **The Unpicker**: its 7 wins ties; every 5th turn one of yours is revealed and one of its own returns |
| V The Tide Engine | iron, two Eyes, the tide | **The Climber**: no 1 destroys its 7, which moves every other turn; take its Volume within 40 turns or lose | **The Moth-Mother**: its Moths win ties attacking beside another Moth; every 3rd turn her lamp reveals a 3×3 of yours |
| VI The Sleeper's Vault | flesh, three Eyes, the tide | **The Sleeper**: fights by your expedition's own rule; copies your party plus two, shifting and dreaming yours true | **The Mare**: its 6s and 7s win ties; copies your party plus one, and feels your sanity |

**Most masters wake.** Their box has two lines, **Asleep** (what it does now) and **Awake** (what wakes it, with a live counter beside the turn), and when the trigger is met, after either side's move, the fight stops on its banner: something happens at once and its twists change for the rest of the fight, counted from that turn. A turn trigger comes whatever you do (the Watchman, the Sleeper); the Mourner wakes on your own losses, which the horrors can force; the rest wake on their own falls, so you choose when to set them off: get into place first, or force it early while your army is whole. A movers trigger counts falls as they happen: a mended or raised piece that falls again counts again. The Climber and the Moth-Mother, already the hardest, do not wake yet.

| Master | Wakes | At once | Awake |
| --- | --- | --- | --- |
| The Tall Curator | when the first of its Counterfeits falls | its hidden pieces swap | they swap every 4th turn |
| The Watchman | on turn 20 | the lamp goes round | the lamp every 3rd turn |
| The Restorer | when the first of its Cyclopes falls | a fallen horror returns | it mends every 3rd turn |
| The Lodger | after 4 falls of its movers | a fallen horror returns | it shuffles every 4th turn and mends every 6th |
| The Vigil | when half its Drowned have fallen | two of your pieces are revealed | the hymn every 3rd turn |
| The Follower | after 4 falls of its movers | your last mover is revealed | it follows every 2nd turn |
| The Mourner | after 3 falls of **your** movers | one of your pieces is revealed | one every 4th turn |
| The Unpicker | after 3 falls of its movers | its hidden pieces swap | one of yours revealed and one of its own returns, every 4th turn |
| The Sleeper | on turn 15 | two of your pieces are dreamed true | it shifts and dreams one true every 3rd turn |
| The Mare | when the first of its Tall Curators falls | its eyes open: a 3×3 of yours is revealed | it shifts every 3rd turn and looks every 5th |

From depth 3 the awake twists, like the asleep ones, come a turn sooner.

### Nerve

**Sanity** drains when you see horrors (more the deeper you go) and when you spend it. **A new floor no longer refills it**: the limit rises by 4 and nothing comes back. Rest sites (15), the trader's inn, a fallen master (5), Laudanum and some events give it back (Smelling Salts and the Leaf make sights cheaper or free), so a rest competes with training, and the parties' different starting sanity (36 to 48) is a real trait.

- **Steel** (E, once a fight, free of the turn): pay 3 sanity on Floors I-II, 4 on III-IV, 5 on V-VI. If this turn's attack would lose, your piece draws back instead, and both pieces are still revealed; a trade still trades. It is spent on that attack whatever happens, or when the turn ends without one: a wasted Steel is the bet. It needs more sanity than it costs. While you carry the **Bull's-eye Lantern** you are not offered Steel: the Lantern already draws back every losing attack, the first free and each after it for 2 sanity.
- **Shaken:** with sanity under a quarter of the limit as a fight is set up, one of your pieces (never the Volume) starts the fight face up.
- **At zero** your pencil marks stop making sense, and Steel is gone, until you rest.
- The Mourner and the Mare learn one of your pieces each time you lose sanity, Steel's price included.

**The Eye in the Wall** reveals any piece of yours that stands beside it. **The tide** turns at turn 35 of ordinary fights on floors V and VI: both books are revealed. **Depth:** come back up from the Vault and a deeper descent opens, with one more rule against you, five in all.

## Building your army

The roguelike heart of a descent is the army you put together on the way down. New pieces come from fight rewards, recruits, the trader, events and litters, and **any new piece may bring an ability**:

| Ability | Tier | What it does |
| --- | --- | --- |
| Steady | common | Wins tied fights |
| Forgery-sense | common | Clears traps, as a 3 does |
| Light-footed | common | Moves two squares (the horrors take it for a runner) |
| Wary | common | Once a fight, a losing attack draws back instead |
| Creeping (traps) | common | Once a fight, it may move one square |
| Fleet | uncommon | Runs any distance in a line, as a runner does |
| Grudge | uncommon | Whatever destroys it is destroyed too |
| Rallying | uncommon | Your pieces beside it win tied fights |
| Two-faced | uncommon | Starts every fight disguised as another of your ranks |
| Barbed (traps) | uncommon | A piece that clears it falls with it |
| Giant-killer | rare | Attacking first, it destroys the 7, as a 1 does |
| Ironclad | rare | Only a higher rank can destroy it, never an exception |
| Shade | rare | After a kill it is hidden again; the horrors forget it |

Fight rewards bring an ability 35% of the time, recruits 60%, the trader 45% (it costs more), events and litters 30%. Elites always offer a piece with an uncommon or rare ability, masters a rare one. Kills do not teach abilities: every ability is a reward you choose. The trader stocks a light piece, a middle one, a heavy one, a trap and a **specialist** (a piece with an ability for certain, uncommon or rarer from Floor III), so a swarm of fast pieces, a few heavy ones or a wall of traps can each be built on purpose. Only your pieces carry abilities, so a hidden horror never breaks the printed rules, and pieces are called by their role, never a personal name.

### Spoils and the rest sites

**A won fight offers three cards, one from each lane**: **Recruit** (a new piece, its ability named), **Relic** (a new rule) or **Drill** (shape a piece you have: **Teach** it one of two common or uncommon abilities, **promote** it, or **retrain** it sideways; for the Works, its refits; a Teach, promotion or Retrain card names a piece of your last lineup three times as often as one on the bench, and offers a lesson more often than a promotion). Or decline the lot and **take silver**: 10 on Floors I-II, 15 on III-IV, 20 on V-VI. No card prints a price or a weight. An **elite** offers two relics, uncommon or better, and a piece with an uncommon or rare ability; three times in ten a lesson (an uncommon ability) takes one relic's place. A **master** of Floors I-V offers an uncommon or rare relic, a piece with a rare ability and a rare or legendary relic; the **Floor VI master** gives no spoils, for the descent is won, and the score screen counts what your rules did over the descent. Relic cards are drawn by rarity, the deeper the rarer, and a rarity with nothing left falls to the next.

**How relic cards are dealt.** One draw deals every relic card (the spoils, the trader, the Dig's finds, events), each from its own table. After **8 relic cards on reward screens with no rare** among them, the next one is rare. A rare you have been offered comes back only once every other rare you could hold has been, and legendaries rotate the same way; at most one legendary goes on a screen; if none has been offered by Floor III's master, that master offers one. **Relics and abilities stack:** a relic you hold, or an ability a piece already has, may be offered and taken again, and each copy adds to the first. Each copy you hold makes that relic (or that ability, on that piece) a fifth less likely to be offered, and once you hold a legendary every other legendary is offered half as often; a copy that would change nothing is not offered. One card on each screen **leans toward what you hold** (×1.33 for each tag it shares with your relics and abilities, at most ×2; your doctrine's own kind is left out: tempo for the Grand Army, deceit for the Burglars). What a relic works with or against is yours to find out; a card says only when taking it replaces a Standing Order. A relic your doctrine already gives counts as one copy held, the Hand Mirror waits for Floor III, and a Standing Order (from pass 7) replaces the one you hold. **The Dig's finds** turn up two relics after a won fight, before the spoils: keep one, or leave both.

**Promotions you choose take up a calling**: a 1 rises to either 2, a runner becomes a 3, and the rest go up a rank; where two roles stand above a piece, the card or the trainer's list asks which. **Retraining** moves a 2 or a 1 sideways (runner and seer, the two 1s) and keeps its abilities. A calling or a retraining keeps an animal or a machine its kind (the Dig's Rat may become a Terrier or a Jackdaw, never a person); the line of rank goes up to whatever stands above, whatever its kind (the Kennel's Ratcatcher may be trained into its Mastiff). An ability never stops a piece rising or moving: it keeps every ability its new role can use (an Ironclad 6 becomes an Ironclad 7, a Fleet 5 a Fleet 6, a Light-footed 1 a Light-footed runner), and one its new role cannot use becomes another of the same rarity, which the screen tells you. A track's promotion never takes a calling (field promotions leave a runner a runner).

After a master you go straight down to the next floor: no free pieces follow you. **A rest site** gives one night: Rest, Train (with its calling), Study (Teach, one of two abilities) or, for the Kennel, Litters. Before you sleep you may also **retrain** one piece for 4 sanity and dismiss as you like; neither costs the night. The trader adds **a tutor** (45 silver, one lesson a piece a visit) beside its Training. Its three relics are two commons and one uncommon or rare (rare 30%, 40% on Floors V-VI), never legendary, and its **Provisions shelf** shows two of the things that pay in silver or sanity rather than change a rule: Library Stipend (dearer each floor), Laudanum, Ratcatcher's Bounty, Smelling Salts and, from Floor III, the Witch Bottle (110 silver; each lost fight it saves breaks one bottle, and each bottle after the first costs half as much again: 165, 250, 370). A provision you hold may be sold again, a fifth less often a copy, and the shelf never shows one twice. Provisions are never a reward card.

### Who takes the field

**Up to 13 pieces of any kind, plus your Volume, on every floor.** Thirteen movers, or nine movers and four traps, or fewer than thirteen: the cap never grows, and every expedition starts with exactly thirteen. **No caps:** your roster has no limit, and a piece may hold any number of abilities (the owner's decision of 1 December 2026: if players want to break the game, they may). You may **dismiss** a piece if you wish, never because you must: at a rest site, at the trader, or on a screen that offers pieces (a piece that has fought goes with 5 silver, and a piece a card on that screen names stays). **The horrors answer the strength you field**: every piece has a hidden weight, and stronger pieces bring more horrors, or stronger ones. A lineup that fields a 7 meets a horror 1 kept back for it, and three 7s meet two (the Floor VI masters copy your own lineup instead). The horrors have no limit either: a strong enough lineup meets any number of their 7s. Every place you leave empty takes a little off their answer. You never count these weights; you see the horrors' army as your lineup would meet it. The lineup you lock stays from fight to fight; **new pieces wait on the bench**, so the horrors change only when you change it, and when a place falls free the first trap goes in. A promotion a track gives (the Grand Army's field promotions, the Works' refits) is never answered; one you choose is. Ironclad is offered to ranks 3 to 6 only, and Light-footed never to a Fleet piece (it would add nothing), but no ability is refused for a count.

**Every fight is set up in two steps.** First the **lineup**: the board is empty, your lineup and your bench stand in two rows of chips under the bar, and the bar reads "Pieces 13/13 · every place filled · Horrors: one 7, three officers, seven others". Tap a chip (or walk the chips with the arrows and press Enter) to move it across; with all 13 places full, tap a bench piece and then the lineup piece it replaces. The horrors' army column shows, rank by rank, the army this lineup meets (their kinds and counts, never their squares), and the line above the board says what each change did ("The horrors bring one more Listener"). **Lock lineup** (F) places the horrors, who never see your pieces; then you **arrange** yours as before, and **Start fight** (F). The **Army** tab marks each piece in the lineup or on the bench, and where you may dismiss (a rest site, the trader, a screen that offers pieces) it has a **Dismiss a piece** button (D); so do those screens, beside the way to turn the offer down. The list it opens asks before it sends a piece away, and shows twenty pieces at a time (Earlier [ and More ] turn the page), so every piece keeps a key however big the roster grows.

## Relics and events

39 relics in Wrenhaven's world: the Borrowed Face you start with (disguises), 33 rules dealt as cards (14 common, 10 uncommon, 7 rare and 2 legendary, Shell Game and Walking Wards; more come in later passes) such as the Bull's-eye Lantern (every attack that would lose draws back; each after the first costs 2 sanity), the Hand Mirror (shuts the Eyes) and the Flanders Medal (wins ties), and 5 provisions on the trader's shelf, such as the Witch Bottle (survive a lost fight; it breaks). Any relic may be held more than once. Each card says what it works with and against, and which of those you have. The Service Revolver and the Salt Line are retired (a save that held one is paid its price in silver); their rules live on in the masters' doctrines. Ten events drawn from the house.

The first of the roguelike modifiers (`docs/ROGUELIKE.md`, pass 2) teach without naming a piece:
| Relic | Rarity | Rule |
| --- | --- | --- |
| Final Transmission | common | When your 2 falls to a horror (not a trap), you learn for each hidden horror beside the killer whether it outranks it. |
| Tripwire | common | When your trap destroys an attacker, you learn for each hidden horror beside the attacker's square whether it is rank 4 or higher. When a place in your lineup falls free, a trap goes in first; a lineup you lock without one stays as you left it. |
| Captured Orders | uncommon | When your attack destroys a horror, you learn for each hidden horror beside it whether it outranks it. |
| Prodding Rod | common | Instead of moving (key K), as often as you like, your 3 (or a piece with Forgery-sense) prods one hidden horror beside it: a trap is revealed, anything else is marked "not a trap". The prodder is revealed, and the turn passes. |
| Soft Shoes | common | Your 1s may move two squares in a straight line across an empty square. Both sides know it: a two-square move marks "a runner or a 1"; a longer run still marks a runner. |
| Pincer | common | Your attacking piece wins a tied fight if another of your pieces stands on the square just beyond the horror, in the line of the attack. The odds on screen count it. |
| Forced March | common, the Grand Army only | One more Forward! a fight. Your Forward! may move the same piece twice if its first move is not an attack: step, then strike. |
| Conscription | common | Every third piece of yours that falls (the third, the sixth…), your lowest-ranked fallen 1 or 2 stands up again, face up, on the empty square of your back row nearest where it fell. |
| Vengeance | uncommon | When one of your 5s, 6s or 7s is destroyed, on your next turn one of your pieces that stood beside it may move twice (the pieces are lit). A second officer falling before then only adds its neighbours; held more than once, the avenger moves once more a copy. |

Prodding Rod, Soft Shoes and Pincer are tools: Prodding Rod is the first action that costs the turn; Soft Shoes and Pincer are public rules the horrors read as you do (their pencil marks on you stay exact, their odds count your anvil). Forced March, Conscription and Vengeance are tempo: every extra move is an ordinary one-square move both sides watch, and the horrors count a double move two squares off as a threat.

Deception (`docs/ROGUELIKE.md`, pass 5) hides what the horrors have seen, and never lies to their pencil marks (or yours, when a master holds it):
| Relic | Rarity | Rule |
| --- | --- | --- |
| False Colors | uncommon | Your traps may wear disguises free of your disguise count (G at placement), and one may wear your Lullaby's face. The horrors know it: to them every face of yours they see as the fight starts may be a trap ("this face, or a trap" in their marks). When a dressed trap is attacked, the line above the board says which face it was. |
| Counterintelligence | uncommon | Once a fight, free of your turn (key I, or the button): choose a revealed piece of yours, then an unmoved hidden piece within two squares of it, counting steps (never a trap, your Lullaby or a disguised piece), then **Trade them** (I) or **Feint** (V). Both go face down either way; the horrors know only that one of the two, or both, is the revealed rank, and keep everything else they knew of either. |
| Covered Pit | uncommon | Once a fight, when one of your traps destroys an attacker, on your next turn (I) it may trade places, unseen, with an unmoved hidden piece beside it (no trap, no Lullaby, no disguise), or feint. The horrors know only that a trap is still among the trap's square and the pieces round it they see as unmoved. The chance lapses when your turn ends unused; a 3 that clears the trap gives none. |
| Elastic Defense | rare, the Burglars only | Once a fight, while your Lullaby is hidden (I): it trades places, unseen, with an unmoved hidden piece of yours within two squares (counting steps; no trap, no disguise), or feints. The horrors' notes on every piece of yours they see as unmoved loosen to what was true of all of them, wherever the Lullaby stood, so the move tells them nothing of its square. The one Volume relocation a fight; a Lullaby the tide has shown stays put. |
| Shell Game | legendary | Whenever a piece of yours is revealed without a fight (as the fight starts, by an Eye, a master's twist or a rule; never the tide), on your next turn (I) it may trade places, unseen and free of your turn, with an unmoved hidden piece of yours within two squares (neither a trap nor your Lullaby), or feint. No count: every such reveal readies one. The horrors know the revealed rank is still among the pieces near it. The Hand Mirror works against it: shut Eyes show nothing to hide. |

**How a trade keeps the marks true.** Every unseen trade (the Burglars' Sleight, Counterintelligence, Covered Pit, Elastic Defense and Shell Game) goes through one rule: the other side's notes on every piece that could have traded (the pair where it is public; every unmoved piece round the trap, near the revealed piece, or anywhere for the Lullaby, where it is not) become what was true of all of them, plus a note that at least so many of them are the rank it had seen; a long run seen on one of them is forgotten unless all made one. A trap trades only by Covered Pit and the Volume only by Elastic Defense, once a fight, and each always lands on a square that never moved, so "a piece that moved is not a trap" stays true on both squares. A feint changes nothing but the faces, and the other side cannot tell it from a trade. Where two relics offer the same pair, the one with no count is used (Shell Game before Counterintelligence). Between Forward!'s two moves a trade never touches the piece that has moved or one the second move's lock names (a rank never moves twice where the rule says another piece), and no trade is offered that would leave the second move nothing to do; any other action that does so lets the second move lapse, and the turn passes. A Shell Game chance readied in your own turn (an Eye seeing the runner of Forward!'s first move) waits for the next turn and leaves this turn's chance standing. The horrors (and the bot) never trade onto a square an open Eye watches.

Where the line would leave one kind above it (above a 6 there is only the 7), it is drawn at the piece's own rank ("rank 6 or higher"); a 7's line tells nothing and does not fire. None of them has a count of uses (no caps, the owner's decision of 1 December 2026); a master may carry the same rules.

Intelligence and the reveal power-ups (`docs/ROGUELIKE.md`, pass 6). The first two never name a piece; the last two show one outright, each at its own price (sanity, paid as Steel's is: the Leaf and Smelling Salts waive only the sighting's ordinary cost), and none can show the Volume:
| Relic | Rarity | Rule |
| --- | --- | --- |
| Deep Reconnaissance | uncommon | Once a fight, instead of moving (key Y), your 3 surveys: you learn how many traps stand among the hidden horrors of their front row, and how many in their back row ("1 of these 6 is a trap", on each card). The 3 is revealed and the turn passes. The horrors know you hold it, and set fewer traps beside their Volume. |
| Scout Report | common | At placement (key U), pick one hidden horror in their front row for each runner you field; as the fight starts you learn for each whether it is rank 4 or higher (a badge, ≥4 or ≤3). The plan's "up to three" is gone (no caps): your runners are the price. |
| Last Dispatch | rare | When your runner is destroyed, on your next turn (key U) you may pay 2 sanity to reveal a hidden horror of your choice within two squares of where it fell, free of the turn: never its killer, never one in their back row (where the Volume stands). Every runner that falls may send one; the chance lapses when that turn ends, and it needs more sanity than it costs. |
| Turned Eye | rare, from Floor III | Switch it on or off as you place your pieces (key E): switched on, the Eyes in the Wall watch the horrors instead of you. After every move, from your first, each open Eye shows the first hidden horror beside it, for 2 sanity, and closes for the fight. It starts switched off against the Mourner and the Mare. The horrors know it: none of their officers starts beside an Eye, and their hidden pieces keep off an open one. |


Fortification and engineering (`docs/ROGUELIKE.md`, pass 6). The ground, the Lullaby and the traps: each is public, so the horrors' marks and odds count it.

| Relic | Rarity | Rule |
| --- | --- | --- |
| Engineer's Kit | uncommon | Once a fight, instead of moving (key J), your 3 raises a barricade on an empty square beside it, or clears a square of shelving, water or barricade beside it. Never an Eye, never in either side's two rows, and never a barricade that cuts the board in two (every open square must still reach every other) or leaves a side no move. The 3 is revealed and the turn passes. A barricade is ground like any other: nothing stands on it, a tunnel passes under, and it is drawn as planks piled across the square. The horrors' AI weighs a square by how far it puts their pieces from your Lullaby and yours from their back row. |
| Salt Circle | uncommon | Once a fight, the first horror to attack your Lullaby is destroyed, unless it is a 3, which takes it as usual (with Lit Corners, a 3 too). The attack shows your Lullaby, and no trade can hide or move it after (Elastic Defense's card and the circle's say so). The circle's charge is a public counter: the odds on screen and the horrors' AI both count it, and the horrors value their 3s more while it stands. A ring on your Lullaby shows it standing. |
| Walking Wards | legendary | Your traps move as runners do: one square, or any distance in a clear straight line, as often as you like. They never attack, and still destroy whatever attacks them. The horrors' marks keep "or a trap" on every piece of yours that has moved (and a long run no longer proves a runner). Chalk in the Pocket already walks a trap one square at a time with no count (the no-caps pass), so the plan's "three steps a trap" would have been weaker than the common relic it extends; Walking Wards runs them instead, and its card says Chalk adds nothing beside it. |

**Traps that walk are still traps to the marks.** Deduce takes `staticSteps` from the other side's public mods (`Engine.staticSteps`: any number of moves where its traps walk), so a piece that has moved keeps "or a trap" in the pencil marks. This mends Chalk in the Pocket's marks, which used to rule a walked trap out and then relax.

**The grief masters feel the price.** The Mourner and the Mare learn one of your hidden pieces for every loss of sanity, so each Last Dispatch and each turned Eye's sight shows them one of yours, as Steel does; both cards and Rules in force say so. Under the owner's no-caps rule the plan's counts are gone (twice a fight for Last Dispatch, two sights a fight for Turned Eye, three picks for Scout Report): each sight is priced instead, and the measurement is in HANDOFF.md. Deep Reconnaissance stays once a fight, a once-a-fight action.

**No counts on relics** (the owner's decision of 1 December 2026: "Relics as long as it's balanced"). Every relic's count was measured with the forced-hold bot (HANDOFF.md has the table). Where the count never bound a fight, it is gone: Final Transmission, Tripwire, Captured Orders, Prodding Rod (each prod still costs the turn and shows your 3), the **Planchette** (every losing attack of a seer draws back; a trade still trades, and the seer's own draw-back is kept for one), the **Annotated Catalogue** (the same for your 3s) and **Chalk in the Pocket** (a trap steps one square at a time, as often as you like). Where none at all broke a fight, a price per use replaces the count: the **Bull's-eye Lantern** draws back every attack that would lose (a trade, a martyr's revenge or a tie, still trades), the first each fight free and each after it costing 2 sanity; **A Borrowed Face** lets you wear as many disguises as you like, the free ones (one; A Second Face and the Burglars add more) costing nothing and each one more showing one of your other pieces as the fight starts (never one that gives a disguise away by the count, never one shown anyway; a Two-faced piece's face is free); **Conscription** stands a 1 or 2 up at every third fall. The once-a-fight actions keep their count, as the owner said: Forward! (Forced March adds a second), Sleight, Raise, Steel, Deep Reconnaissance, Counterintelligence, Covered Pit and Elastic Defense. Shell Game's plan count (twice a fight) is gone: every reveal without a fight readies it. The masters' doctrines keep theirs (the Watchman's two shared draw-backs, the Lodger's seers, the Follower's 3s).

**How copies add** (`docs/STACKING.md`; the stacking pass, rules stage). With one copy of everything every fight is what it was; each copy past the first does what its card's line says, for both sides through one engine path:
- **Uses.** A once-a-fight relic or ability is used once more a fight for each copy: Counterintelligence, Covered Pit (the traps ready to slip are kept in a list), Elastic Defense (the Lullaby may move once a copy), Deep Reconnaissance (a new survey replaces the older counts), Engineer's Kit, Salt Circle, Wary, Creeping. Scout Report picks that many horrors for each runner; Last Dispatch shows that many horrors from one runner's word; each turned Eye shows that many before it closes (Turned Eye's copies, and the Hand Mirror's past the first). The **Bull's-eye Lantern**'s first n draw-backs a fight are free; a price per use never falls. **Forced March** adds a Forward! a copy; **Conscription** stands up that many 1s and 2s at each third fall, on different back-row squares; **False Colors** lets that many traps wear the Lullaby's face while it is hidden; **Two-faced** gives the side one more free disguise for each copy past the first.
- **Reach.** A square a copy: Final Transmission, Tripwire and Captured Orders compare every hidden horror within n squares ("within 2 of" in the report); the Prodding Rod prods the first piece in a line within n; Soft Shoes' 1s step 1 + n; the Pincer's anvil may stand up to n beyond the horror with nothing between; Shell Game's partner may stand 1 + n off; Chalk in the Pocket's traps step up to n squares (the horrors' marks read such a step as "a runner or a trap"); Light-footed moves 1 + n.
- **Ladders.** Lit Corners: 1 holds 3s, 2 holds Forgery-sense too (nothing clears), 3 turns a trap that destroys an attacker face down again. The Annotated Catalogue and the Planchette: 1 draws back from a loss, 2 from a trade too, 3 turns the piece that drew back face down. The Hand Mirror: 1 shuts the Eyes, 2 lets you turn them (E at placement); the Eyes never see a Mirror holder's pieces, whoever turned them. The Leaf: n of your pieces start exposed (the first as ever, the others never your Lullaby) and n - 1 hidden horrors off their back row are shown, two of theirs always left hidden. Shade: 1 after a kill by attacking, 2 after destroying an attacker as well, each copy past 2 once a fight after one of its draw-backs. Marked: 1 starts revealed, 2 its abilities are shown too, 3 nothing hides it again (no Shade, no trade, no ladder).
- **Contests.** Ties go to the strongest single claim (a Medal, a master's ties, Steady, the strongest Rallying neighbour, a formation, the pack, the Pincer): Steady x2 beats a piece that wins ties once, two different claims do not add, and equal claims trade. Ironclad x n: a lower rank's strike breaks it only above level n (a 1's strike, Dynamite's included, is level 1; Giant-killer's is its copies), and a higher rank must outrank it by n, by fewer it ties; an equal rank's Giant-killer strike that Ironclad holds against leaves a tie. Grudge x n takes its killer down when n is above the killer's Ironclad (one more for the Walking Engine). Dynamite x n lets a 1 striking first destroy ranks 7 - n and up (down to the 2s); Giant-killer x n ranks 8 - n and up. Barbed x n: each barb past the first stands the trap and drops the clearer (a barb spent), the last takes the clearer down with it; each copy of Forgery-sense past the first blunts one barb.
- **Extra moves.** Vengeance x n: the avenger moves 1 + n times, past three moves a turn (bounded by the board and the other side's pieces); Fleet x n: n - 1 times a fight, after a run that does not attack, the piece may run again at once. A Vengeance move that is owed comes first: Fleet's run again waits for a later run (the Vengeance move itself, inside three moves a turn). From the second such move (and every Fleet run again) you may **Stand down** (X): the piece holds, and the turn passes; standing down a Fleet run again is told to you only (the horrors see the turn pass). The horrors' program stands down when no move under the lock scores above standing still, and uses each counted trade source once a turn at most (a policy, not a rule). Counts saturate where nothing more could happen: no side stores more uses than it has moves in a fight.
- **The sweep.** `test/stack-sweep.test.js` (in `npm test`) plays every relic and every ability twenty times on both sides, and everything twenty times under two Twin Glasses and two Copying Presses; `npm run sweep` plays the full grid (n = 1, 2, 5, 20, either side, every fitting piece, every floor, doublers on and off; `SHARE=k/m` splits it).
- **Two rare relics double** (the stacking pass, doublers stage):
  - **The Twin Glass** (rare, 140 silver; a stereoscope): every other relic you carry counts twice, the start relic, provisions, Standing Orders and the Copying Press among them. Two Glasses count four times, three eight (2 to the Glasses held; a Glass never counts itself or another Glass). It doubles what a relic asks as well as what it gives (the Leaf shows two of your pieces), never a price paid for each use, and never your expedition's doctrine. A Witch Bottle under a Glass cracks before it breaks: once under one Glass, once for each count past the first under more.
  - **The Copying Press** (rare, 140 silver; a letter-copying press): every ability on your pieces counts twice, as if learned twice; two Presses four times. The Glass counts the Press, so one of each counts abilities four times, and G Glasses with P Presses count them 2 to the P x 2^G. The Marked curse is never copied. The horrors know you carry it (the factor is public), not what a hidden piece has learned.
  - Each says once, as a fight starts, what it gives this fight ("The Twin Glass: every relic you carry counts as four this fight."). Every count is stored no higher than 2^20.
- **On the screen.** A relic or ability held more than once shows its count on a small brass plaque, "x2" in the pixel font, on its icon in the relic bar (one button a relic, however many you hold), on the army tab's relic cards and on an ability's chip; the plaque is violet when the Glass or the Press raised the count, and above 999 it prints x999 under a bar. A held relic's card says both counts ("Held 2. The Twin Glass doubles them: counts as 4.") and what that count does; a card that offers a relic you hold says "You hold 2. A third:" and what the third would make. Rules in force lists each relic once with its counted number.

## Code

| File | What it does |
| --- | --- |
| `js/engine.js` | Rules: the 8×8 boards, moves (tunnels, the pack, the resting engine), combat with relic, quirk and doctrine rules, withdrawals, disguises, Forward!, sleight, raising, the Eye in the Wall, the tide, the masters' twists, per-side views |
| `js/deduce.js` | Candidate sets and odds for hidden pieces |
| `js/ai.js` | Setup and move choice from a view, never the true state |
| `js/content.js` | Names, relics, quirks, floors, encounters, masters, starting parties, events |
| `js/run.js` | The descent: map, rooms, party, sanity, rewards, trader, rest sites, events, and the fight controller |
| `js/sprites.js` | Pixel-art renderer and palette |
| `js/art-units.js`, `js/art-icons.js` | Your party, the face-down tile, relic, map and interface icons |
| `js/art-wrenhaven.js` | Generated by `tools/port-wrenhaven.js` from Wrenhaven's tileset: the horrors, the Eye, the masters, the terrier and every floor's tiles |
| `js/audio.js` | Synthesized sound effects |
| `js/ui.js`, `css/style.css` | Screens, HUD, input, animation |
| `tools/sprite-sheet.html` | Every sprite at 1×, 2× and 3× |
| `tools/playbot/` | Playtest bots: a look-ahead player that samples boards from the deduction odds (it chooses who takes the field from the horrors' army each lineup meets, weighs Prodding Rod's prods, Forward! and Steel in its search, weighs every trade (Counterintelligence, Covered Pit, Elastic Defense, Shell Game) in its search as a trade and as a feint, played out on its sampled boards where the horrors' notes are rewritten as in the real fight, takes every Covered Pit and Shell Game chance and keeps a once-a-fight trade for a turn it gains by, dresses every trap under False Colors (one as the Lullaby, one sent forward as a 1), picks Scout Report's horrors nearest the middle, surveys while their rows' traps are in doubt, switches Turned Eye on, and sends Last Dispatch's word while it keeps a fifth of its sanity and never to a master that feels grief (it steels only an attack its notes give under half to win, and keeps a reserve of sanity), plays out a waking master's wake in its look-ahead, goes for the likeliest Volume as the turn limit nears, prices every reward on one scale, relics by a tag scorer that reads each card's Works with and Works against lines and pieces, lessons, promotions and retrainings by short rollouts of the lineup they would field against the horrors it meets, and plays to each relic's strengths), a naive player, a batch runner on all cores, a summariser (with fielding and styles), and `lineups.js`, which plays each army style of `docs/ROGUELIKE.md` 4.6 as a fixed lineup |
| `test/` | Unit tests, full-run autoplay tests, simulators |

The game logic files load as plain scripts in the browser and as CommonJS modules in Node, so the same code is tested and played.
