# The Relic Lab

The owner (9 December 2026): "Would it be possible to create a sound lab style thing where i can evaluate the name rarity
and effect of every relic in the game and provide feedback for them."

`tools/relic-lab/index.html` (on the site: `/tools/relic-lab/`) shows every relic in `Content.RELICS` with its art, name,
rarity, rule and flavour, and asks three things of each: is the **name** good (or rename it, with a suggestion), which
**rarity** should it be, and what of its **effect** (good, too weak, too strong, unclear, not fun, cut it), with a note
for anything else. It reads the game's own files (the rules, the content and the art, loaded as `index.html` loads them,
with every flag a base rule), so it never holds a copy that can drift: a relic changed in the game is changed in the lab.

## Using it

- **Relics**: every relic as a card, filtered by search, rarity, expedition, kind (drawn as rewards, gives moves, combo,
  sealed in the Register, offered only on a condition, evolutions, artefacts, provisions, starting, cursed) and review
  state. **All good** marks a relic's name, rarity and effect at once. **More** opens its line for two copies, the How
  to play text where it has one, and the design notes the game no longer prints (works with, works against, tags).
- **One at a time**: the relics shown, one by one. Keys: Left and Right move; G marks all good and moves on; R renames;
  1 to 4 set the rarity (common to legendary); E moves to the note; Esc closes.
- **Overview**: how many relics there are of each rarity, shared and each expedition's own, those that come another way,
  and the odds each rarity is dealt on each floor (`C.ECONOMY_ODDS`). A number opens those relics.
- **Your feedback**: everything reviewed, as text to copy or download: first the changes asked, then the relics found
  good. "Only what changed since the last copy" sends a second batch without the first.

Reviews are kept in the browser (`localStorage`, `reliclab.reviews`), with the relic's name, rarity and rule as they were
when it was reviewed: a relic changed since is marked "Changed since your review" and listed by that filter.

## Rounds

When the owner sends feedback back, each relic's change is made in the game (its record in `js/content.js`,
`js/catalog-relics.js`, `js/combos.js` or wherever it lives, its tests and the docs that name it), and the relic is
recorded in `tools/relic-lab/rounds.js` (`{ round, said, done }`): the lab shows it on the card ("Round 1: you said ...
Done: ...") and lists it under the filter "Changed after your feedback", for the next round to look at.

Round 1 (9 Dec 2026) came before any card was reviewed: the owner asked for an overall pass first, every extra move a
maneuver or a tactical action and no once-a-turn limits on relics (docs/ACTION_ECONOMY.md section 15). The 63 relics
whose text changed are recorded, each with what changed.

## Claude's questions

The owner, 9 Dec 2026: "You should just send me relics or tactics you're unsure of power wise." Those cards are listed
in `tools/relic-lab/rounds.js` as `Lab.ASKED` (`{ card id: 'the question' }`): the lab prints the question on the card
("Claude asks: ...") and the Review filter "Claude is unsure of its power" lists them. The Kind filter "Tactics" shows
the tactics (cards of their own since phase 2 of the engine rework, docs/ENGINE_REWORK.md). The first questions (10 Dec
2026) are three of the expeditions' starting tactics: Orderlies, Open the Throttle and Slip Away.

## The relic audit

Phase 5 of the engine rework (docs/ENGINE_REWORK.md section 9.7): Claude's verdict on every relic, keep, rework, merge
or retire, is in `tools/relic-lab/audit.js` (`Lab.AUDIT`, and the new relics in `Lab.NEW`). The lab prints it on each
card ("Audit: Rework. ... The card: ...") and the Review filter lists the relics by verdict; `node tools/relic-audit.js`
writes the same verdicts as docs/RELIC_AUDIT.md. The owner can overrule any of them in a round like the others.
