# Hidden-Rank Roguelike: Market Check & Pitch

Nov 30, 2026 · @Jeff

## Verdict: build the Stratego one

Neither game has a definitive roguelike yet, but the two lanes look very different. Bluffing roguelikes are filling up fast. Hidden-rank (Stratego-style) roguelikes are empty apart from one game-jam entry.

| Game | Based on | What it is | Size / status |
| --- | --- | --- | --- |
| [Liar's Dice](https://store.steampowered.com/app/3274940/Liars_Dice/) (Micester) | Liar's Dice | Bluffing roguelike about hidden dice and wagers | $2.99, Nov 2024, 1 review |
| [Liar's Table](https://store.steampowered.com/app/4781070/) | Bluff cards | Card roguelike: play real or fake cards; a challenge reveals the liar | Steam |
| [A Table of Liars](https://store.steampowered.com/app/5303300) | Poker | Single-player poker roguelike, 100 dealers with tells | Steam |
| Demon Bluff | Lying cards | Roguelike card game where your cards lie | itch.io, 4.8/5 from 105 ratings |
| [Liar's Bar](https://store.steampowered.com/app/3097560/Liars_Bar/) | Liar's Dice + Liar's Deck | Multiplayer party game, not a roguelike | Early Access, Oct 2024 |
| [Zombego](https://itch.io/jam/holistic3d-game-jam-2025/rate/3830150) | Stratego | Stratego rules with zombie pieces | 2025 game-jam entry, not a roguelike |

Why Stratego is the one to go for:

- **Empty lane.** Four or more bluffing roguelikes already exist; the only Stratego-like is a jam game.
- **Board-game roguelikes sell.** [Gambonanza](https://en.wikipedia.org/wiki/Gambonanza), a chess roguelike, sold over 200,000 units in two weeks after its May 1, 2026 launch. Mancalero (Mancala) launched on Steam in September 2026.
- **It goes against the trend.** Hit tactics roguelikes like [Shogun Showdown](https://en.wikipedia.org/wiki/Shogun_Showdown) and Chess of the Hidden Gates show every enemy's next move. A game built on not knowing what the enemy is would stand out. It's also the main design risk (see Risks).
- **Liar's Dice has an AI problem.** Bluffing against a computer feels hollow unless opponents have learnable habits, and the existing games are already competing on that.

Caveat: Steam and itch.io are huge. A small project could exist that these searches missed, but nothing with traction turned up.

## The pitch

**A tactics roguelike where you never know what you're fighting until you touch it.** Every enemy piece starts face-down. You learn what each one is by scouting, by deduction, or by attacking and finding out the hard way. Your own army is hidden from the enemy too, so bluffing is a weapon: a weak piece that moves like a general can freeze an entire flank.

The Balatro-style hook is that the rank comparison everyone understands from Stratego (higher beats lower, the spy kills the marshal, bombs stop everything except miners) becomes a system that relics and upgrades bend. A run is about building an army whose surprises beat the enemy's surprises.

Working titles:

- **Face Down**
- **Contact** (you only learn the truth on contact)
- **Unknown Ranks**
- **The Veiled Host** (for a Lovecraftian take)

## Core loop

Keep fights small and fast, around 3–6 minutes, on a 6×6 to 8×8 board with 8–14 pieces a side. A full Stratego game is 40 pieces and up to 90 minutes, far too slow for a roguelike.

**A fight**

1. **Deploy.** Place your pieces in your back rows. The enemy's layout is hidden, but its *composition* is partly known ("this camp has 1 bomb, 2 scouts, ? and ?").
2. **Probe.** Spend cheap pieces and abilities to reveal enemy ranks. Every revealed piece narrows what the rest can be.
3. **Strike.** Attack when you're confident. Contact reveals both pieces; the lower rank dies.
4. **Win** by taking the enemy's objective piece (the flag) or wiping out its movers.

**A run**

1. A branching map of 12–15 nodes: fights, elites, shops, recruit camps, events, a boss at the end of each of three acts.
2. After a fight you pick one reward: a new piece, a rank promotion, or a relic.
3. Pieces that die in a fight are gone for the rest of the run. Losing your general mid-run is a real crisis, not a reset.

**Between runs**

Unlock new piece types, starting armies and boss variants, Balatro-style: more options, not raw power.

## Key systems

The core idea: **information is the resource.** Most of these systems are about getting it, hiding it, or betting on it.

1. **Deduction layer.** Every hidden enemy shows the set of ranks it could still be, like pencil marks in Sudoku. Known composition, movement (only scouts move far) and earlier fights cross ranks off automatically. This makes "I think that's a bomb" a logical deduction rather than a coin flip, and it's the thing no other tactics roguelike does.
2. **Scouting tools.** Ways to buy information at a cost: a scout charge that reveals what it hits, a lantern relic that shows ranks in a small radius once per fight, interrogating a captured piece to learn one neighbor.
3. **Bluffing that the AI believes.** Your pieces can carry disguises that show a false rank to the enemy. The enemy AI keeps its own deduction model of *your* army and acts on it: it retreats from a piece it believes is your marshal. That fixes the hollow-AI problem Liar's Dice has, because a Stratego AI naturally holds beliefs you can manipulate.
4. **Ambush payoffs.** The jackpot moment: when a piece wins a fight the enemy thought it would lose, trigger bonuses (gold, morale, a free reveal). Builds lean into surprise the way Balatro builds lean into a hand type.
5. **A persistent army.** Survivors earn veterancy and promotions. The dead stay dead. Pieces can pick up quirks ("Bomb-sniffer", "Never retreats") that make your army feel like a cast, not a stack of numbers.
6. **Rule-bending relics.** "Spies kill anything from behind." "Ties go to you." "Bombs may move once per fight." "Scouts reveal every piece they pass." Each one breaks a Stratego rule players already know, which makes it land instantly.
7. **Boss generals.** Each has a signature setup and a twist: one walls its flag with bombs, one mirrors your army's ranks, one reshuffles its hidden pieces every few turns. Players learn to recognize them across runs.

## Theme options

The hidden-identity mechanic fits several themes. A Lovecraftian one fits best, because "you don't know what it is until it's too late" is the genre's core idea.

| Theme | Your army | The enemy | How the hidden ranks feel |
| --- | --- | --- | --- |
| **Lovecraftian (recommended)** | A cult or an expedition of investigators | Veiled things in the fog | Revealing a horror costs sanity; some ranks are worse to *see* than to fight |
| Masquerade intrigue | Courtiers and agents | Rival houses at a masked ball | Everyone's a bluff; assassins hide as servants |
| Classic war | A small company | Enemy regiments | Clean and readable; closest to Stratego |
| Heist / noir | A crew | Guards and informants | Undercover cops hiding in the opposition |

Lovecraftian twists worth testing: a **sanity** meter that drops whenever you reveal a high-rank horror, so information itself has a price. Some enemy pieces **change rank when observed**. And your own pieces can be **replaced in secret**, so you're not fully sure of your own army either.

This also shares tone and an art direction with Wrenhaven, so you could reuse assets and ideas between the two.

## Risks

| Risk | Why it matters | Mitigation |
| --- | --- | --- |
| Hidden info + permadeath feels unfair | Losing your best piece to a bomb you couldn't have known about makes players quit | Never hide composition, only placement; the deduction layer guarantees you can reason about every risk |
| Fights drag | Stratego endgames can be slow piece-hunts | Small boards, a turn limit, and a win on wiping out the enemy's movers |
| The AI is weak or obviously cheats | A bluffing game falls apart if the AI "knows" your pieces | AI plays only from its own belief model of your army; show that model to players after a fight ("it thought your 3 was a 9") |
| Too much to read | Ranks + candidate sets + relics + quirks overwhelms | Start with 6 rank types; add new ones slowly across unlocks |
| Trademark | "Stratego" is a registered trademark | Use the mechanics under your own name and rank names; don't use the word in marketing beyond "inspired by". (Not legal advice.) |

## Build plan

Build it as a single-page browser prototype first. That's vibecode-friendly, and the game is all grid logic with no physics or real-time action. Each milestone answers one question before the next one starts.

1. **One fight, no roguelike.** A 6×6 board, 8 pieces a side, 5 ranks plus bomb and flag, a basic AI. *Question: is probing and striking fun on its own?*
2. **Deduction layer.** Candidate sets on every hidden piece, updated automatically. *Question: does deducing feel clever, or like homework?*
3. **AI with beliefs + one disguise.** The enemy tracks what it thinks your pieces are; you get one piece that can fake its rank. *Question: does fooling the AI feel good?*
4. **A short run.** A 6-node map, rewards after each fight, permadeath for pieces, one boss. *Question: do you want another run right away?*
5. **Content pass.** Around 20 relics, 10 piece types, 3 bosses, ambush payoffs. *Question: do builds feel different from each other?*
6. **Theme and juice.** Commit to a theme, then art, sound and reveal animations. The flip-and-reveal moment is the game's equivalent of Balatro's score counter, so it deserves the most polish.

If milestone 1 isn't fun with plain squares and numbers, no amount of theme will save it, so stop and rethink there.

## Sources

- [Liar's Dice on Steam](https://store.steampowered.com/app/3274940/Liars_Dice/)
- [Liar's Table on Steam](https://store.steampowered.com/app/4781070/)
- [A Table of Liars on Steam](https://store.steampowered.com/app/5303300)
- [Liar's Bar on Steam](https://store.steampowered.com/app/3097560/Liars_Bar/)
- [Zombego, Holistic3D Game Jam 2025](https://itch.io/jam/holistic3d-game-jam-2025/rate/3830150)
- [Gambonanza (Wikipedia)](https://en.wikipedia.org/wiki/Gambonanza)
- [Mancalero demo on itch.io](https://archiusdev.itch.io/mancalero)
- [Shogun Showdown (Wikipedia)](https://en.wikipedia.org/wiki/Shogun_Showdown)
- [Chess of the Hidden Gates press release](https://www.openpr.com/news/4659395/a-roguelike-demo-worth-playing-at-steam-next-fest-october-2026)
