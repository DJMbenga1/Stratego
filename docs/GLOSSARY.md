# Glossary: the game's words

The text pass (owner, 9 Dec 2026): "consolidating and using universal language for all aspects of the game to keep it
consistent and understandable", flavour text "smaller and a different font than ability text", and less text, above
all in How to play and Fight rules. How to play "should really only discuss the basic rules, and not get into
specifics": basic combat, and how to use relics, rites, mutations and the rest.

This page is the word list every player-facing text uses. How to play's **Glossary** tab prints the same list
(`GLOSSARY` in `js/ui.js`). A new rule, relic, ability, rite or line of interface text uses these words and no others for
these things.

## 1. One word for one thing

| Use | For | Not |
| --- | --- | --- |
| **piece** | anything on the board, yours or theirs, a trap and a book too | soldier, unit, figure |
| **horror** / **the horrors** | a piece of theirs / their side | enemy, foe, opponent |
| **mover** | a piece that can move: not a trap, not a book | |
| **book** | the piece each side must keep; taking the other side's wins the fight. Yours is named the Lullaby on the board, theirs the Volume; rules say **your book**, **their book** or **a book** | banner, flag |
| **trap** | a piece that never moves and destroys any attacker but a 3 | mine, bomb |
| **runner** | a 2 that runs any distance in a straight line | scout |
| **rank** | 1 to 7; the higher rank wins. A bonus is "fights one rank higher" | strength, level |
| **attack** | moving onto a piece of the other side | strike (except the Strike action), charge |
| **clash** | an attack, seen from either piece in it: attacking or attacked | |
| **striking 1** | a 1 attacking a 7, which it destroys; attacked, a 1 falls to anything. A 3 is "a 3" or "your 3" | assassin, sapper, miner |
| **beside** | on one of the four squares next to a piece, never diagonal; "within two squares" counts steps | adjacent, nearby, neighbouring |
| **of yours** / **your** | a piece on your side | friendly, ally, allied |
| **friend** | a piece of the same side as the one named, in a rule either side may hold ("a friend beside it") | ally, comrade |
| **destroy** / **fall** | what a winner does / what happens to the loser | defeat, kill, slay, beat, take |
| **kills** | the count of horrors one of your pieces has destroyed | |
| **revealed** / **hidden** | face up, both sides see its rank / face down | shown, exposed, identified, uncovered, face up (in rules) |
| **learn** | one side finds out something of a hidden piece; the other side is not told, the piece stays hidden | see, spot, discover |
| **draw back** | a losing attacker goes back to its square instead of falling; both pieces are revealed | withdraw, retreat |
| **turn** | one side's two actions | move (for the whole turn) |
| **round** | your turn and theirs | |
| **maneuver** | a move that does not attack (a runner's runs): one of the turn's two actions, and the one kind of extra move | step, free step, move one square, Step, Move |
| **tactical action** | the turn's other action: a move, an attack, or an action button (a survey and the like); the other kind of extra action | turn action, Strike, Act, Command, "may attack at once" |
| **extra action** | another maneuver or another tactical action a relic, ability, rite or rule gives on top of the two; it **gets** one ("a piece of yours gets a tactical action"). An Advance is a maneuver, then a tactical action | extra move, bonus move |
| **go again** | another turn's two actions (a maneuver and a tactical action) in the same turn, by any pieces; "once a turn" does not start over | extra turn, another turn, take another turn |
| **chain** / **link** | how many actions you took this turn / each one of them; a plain turn is a chain of 2. For show: nothing reads it | combo (for the count) |
| **keeps** ... **for later (J)** | an extra action kept in the fight, taken on your turn with J: a kept maneuver, a kept tactical action, a kept Recon | banked step, free step |
| **fight** | one battle on one board | battle, combat, skirmish (except "Quick skirmish", the menu's single fight) |
| **once a fight** / **once a turn** / **a copy** | how often | once per fight, per turn, per copy |
| **setup** | placing your pieces before the fight; **Arrange** is the screen | deployment, placement |
| **lineup** / **field** / **bench** | who takes the field / the board's places for them / the rest of your roster | |

## 2. The descent

| Use | For | Not |
| --- | --- | --- |
| **descent** | one run, six floors | run, expedition (for the run) |
| **expedition** | the party you descend with: the Grand Army, the Dig… | faction, class |
| **floor** | one level of the descent, I to VI | act, level |
| **room** | one stop on a floor's map | node |
| **master** | the floor's last fight | boss |
| **elite fight** | a harder fight that pays a relic | |
| **rest site** | a room to rest, train or study | camp |
| **the trader** | the Antiquary's shop | shop, merchant |
| **relic** | an object your expedition carries; always on | item, artefact (the Dig's artefacts are their own thing) |
| **tactic** | a card your expedition keeps: "When (a prerequisite): (an extra action)." Each time it is met, the action is given; its own action never sets it off again; using it costs nothing | combo, trigger, order |
| **drill** | at a rest site, once a night and free, a tactic's step for the descent: sharpened (its maneuvers become tactical actions), widened (each rank it names reaches one further each side), or, for a tactic that can take neither, a copy | upgrade, level up, train (a tactic) |
| **ability** | a rule one piece carries: common, uncommon or rare | quirk, trait, perk |
| **mutation** | an ability of the flesh, bought with sanity | |
| **rite** | read in a fight for sanity | spell |
| **pact** | signed for a gift, paid in sanity at the times it names | |
| **copy** | each one of a relic, tactic or ability you hold; copies stack | stack, charge |
| **sanity** | the purse you keep: spent on Steel, rites and mutations, lost when your pieces fall | nerve, madness |
| **silver** | money | gold, coin |
| **Lucid / Steady / Shaken / Broken** | your mind, from three quarters of your limit down to zero | |
| **Terror** | a harder setting, opened by winning a descent | difficulty, ascension |

## 3. How text is written

- **Rules first, flavour after.** A card's rule comes first in the reading font. Its flavour (a relic's, a piece's, a
  master's or a floor's lore) comes after it, smaller, in the flavour face (VT323, `--lore`) and a muted ink: class
  `unit-lore`. Flavour never holds a rule.
- **Short.** One rule, one sentence where it can be. Specifics live on the card that has them (the relic, the ability,
  the ordeal's plaque), never repeated in How to play.
- **How to play is the basics**: how a fight is won, a turn, an attack, the ranks and their exceptions, learning what a
  horror is, and how to use what you gain (relics, abilities, rites, mutations, pacts, sanity). Nothing about one relic
  or one ordeal.
- **Fight rules (T) is this fight**: what is in force here that is not the usual rules: your expedition and relics,
  their master, ordeal and floor, the Terror, the fight's condition or objective, and what this fight costs your mind.
  The usual turn rules are named in one row, each name opening its rule.
- **Keys** are written after the action in brackets: Steel (E), End turn (F).
- **Pieces are "it"**, never he or she; called by role and rank, never a personal name.
- **Numbers** are digits for ranks, counts and prices: rank 4, 2 sanity, 40 silver.
