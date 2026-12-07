# The relic catalog: audit and expansion

The owner's revised relic catalog of 7 December 2026 (about 153 relic concepts, 16 evolution branches, a reward
economy, the action and casualty terms) is a plan for several passes. This page is the audit of that plan against the
repository, the order it is built in, and what each batch built. The catalog's own text is the design; this page
records how the game answers it and every change made on the way.

Everything here is **behind a flag**, as the action economy is (docs/ACTION_ECONOMY.md section 3): each new relic has a
flag of its own in the group `catalog` (`js/catalog-relics.js`, `Engine.XFLAGS`), is dealt only while its flag is on, and plays
only while its flag is on (a held catalog relic whose flag is off gives nothing: `Content.relicEffects` reads the run's
flags). A descent with no flag plays exactly as before. Settings, Experimental rules, has **New relics from the catalog**
(every catalog flag, and the grant system they lean on) beside Off, Earned actions and Every revised rule.

## 1. What the repository held

**Relics.** 105 records: the start relic, 5 provisions and 99 dealt as cards (18 common, 19 uncommon, 58 rare, 4
legendary). The catalog's long-term target (about 60 common, 55 uncommon, 35 rare, 20 legendary, counting what exists)
asks for many more commons and uncommons and **fewer rares than the game already has** (58 against 35). Adding the
catalog's 54 rare concepts would take the rare pool past 100. So:

- Commons and uncommons are built first (the catalog says so too).
- A new rare or legendary is built only where it changes how a fight is played (Great Leveller, the Gospel of Rebirth),
  never as filler.
- Whether some of today's 58 rares should be dealt as uncommons is the owner's call, after play: the catalog forbids
  changing a rarity without reviewing how the relic performs, and nothing here does.

**Infrastructure the catalog asks for, and what was there.**

| Catalog requirement | State before this work | What this work does |
| --- | --- | --- |
| Unified action grants (types, sources, pending list, provenance, ceilings, the bank) | built (`js/grants.js`, `js/revisions.js`), behind `grants` | used as it is; no catalog relic adds a pairwise exception |
| Combat outcome categories (genuine tie, converted tie, mutual destruction, revenge, exact rank differences) | `decide` returned only a result and the stages that decided it | `decide` records an authoritative snapshot of the clash (section 3) |
| Rest-of-fight and next-engagement rank marks | per-piece `combatMark` for named rules only | two catalog marks the growth reads (section 3) |
| Per-soldier development counters across fights | `u.kills`, `u.fights` | `u.dev`, a record per soldier the catalog relics write (section 3) |
| Faction-only relics | `R.party` read by `relicOpen`, never used | used by the faction relics (`party`) |
| Mechanic eligibility (never offer a relic the army cannot use) | none | `R.needs`, read by `relicOpen` (section 3) |
| Relic flags | flags for revisions and abilities only | group `catalog`; `relicOpen` and `relicEffects` read them |
| Revised reward economy (no relic for an ordinary win, elites a relic, Antiquary shops, the two rarity tables) | **not built**: every win deals a relic card by `C.RELIC_ODDS` | **not built yet**: the next infrastructure batch (section 5) |
| Evolutions | one architecture: the Dynamite's two branches on a master's screen | unchanged; the catalog's 16 branches wait for their base relics' revisions |
| Temporary abilities (Company of One, Assembly of Misfits) | none (a held ability is permanent) | not built yet |
| Explicit permanent sacrifice (Cursed Exchange, Laughing Saint) | none | not built yet |
| Several wires (Widow's Web) and the sweep (Guillotine) | one wire, `wireRedraw` under its flag | not built yet |

## 2. The overlap audit

Every concept of the catalog against what exists. **Built** names the batch; **Planned** means no overlap blocks it;
**Overlap** names what it must stay apart from; **Name** marks a name too close to an existing one, kept unless the owner
renames it. Section 5 of the catalog (consolidated and dropped proposals) is followed as written: none of those names
exists in the repository except the established Funeral Bell, which is kept.

### Universal, common

| Concept | Status | Notes |
| --- | --- | --- |
| The Thirteenth Hour | Planned (actions) | a Recon on the first draw-back; apart from Opportunist (another's Strike) and Mercy Ledger (sanity) |
| Orders Never Delivered | Planned | |
| Twin Graves | **Built, batch A** | |
| The Stalemate Bell | **Built, batch A** | |
| A Narrow Defeat | **Built, batch A** | |
| David's Stone | Planned | positive identification, apart from Final Transmission's comparisons |
| The Poacher's Glove | Planned (needs a placement pick) | overlap: Creeping, Drop Grate; a chosen trap needs a placement choice like Scout Report's |
| Pavlov's Bell | Planned | apart from Tripwire, Bell Snare, Warden (comparisons) |
| The All-Seeing Coin | Planned | needs the identification count (the Red Catalogue's, deduped by piece) |
| The Cartographer's Eye | **Built, batch B** | Name: the sappers' **Cartographer** ability; apart from Scout Report |
| Notes from the Dissection | Planned | identification count |
| The Beggar's Crown | **Built, batch B** | |
| The Forgotten Regiment | **Built, batch B** | |
| The Last Recruit | Planned | apart from the Second Muster (the reserve's neighbour) |
| The Borrowed Uniform | **Built, batch B** | apart from the Tide-stained Psalter (sanity) and Deathless Advance (a step) |
| The Abandoned Face | Planned | apart from Colonel's Face (nearby assassins) |
| The Empty Sheath | Planned (actions) | |
| The Nameless Dead | Planned | Name: The Nameless Army; needs the training offer to carry an inherited lesson |
| The Forbidden Index | Planned | apart from the Exchanged Faces rite (one each) |
| The Forgotten Face | Planned | apart from Shade, Counterintelligence, Shell Game |
| Dead Man's Wire | Planned | |

### Universal, uncommon

| Concept | Status | Notes |
| --- | --- | --- |
| The Coward's Medal | **Built, batch B** | |
| The False Retreat | Planned (actions) | |
| The Martyr's Finger | **Built, batch A** | |
| The Last Testament | Planned | apart from the Officer's Wager |
| Blood Tithe | Planned | faction charges are `s.uses`; "spent" is the fight's starting count less what is left |
| The Travelling Snare | **Built, batch C** | Overlap: the Watch's Ratchet refit (a step per kill, one trap); this is every trap's, a relic |
| The Locksmith's Hand | Planned | |
| The Anatomist's Lens | Planned | |
| The Lantern of Inquiry | Planned | |
| The Common Man | Planned (actions) | apart from the People's Army (a shared pool) |
| The Children's Crusade | **Built, batch B** | apart from the Officer's Wager (every third win over a higher rank) |
| The Last Among Men | Planned | |
| The Cracked Mirror | Planned | needs a mutation offer outside the Reading Room |
| The Gibbering Idol | Planned | |
| The Madman's Testament | Planned | |
| The Unfinished Prayer | Planned | apart from the Unburnt Margin |
| The Black Communion | Planned (actions) | |
| The Inheritance Tax | Planned | |
| The Witness | Planned | Name: the Reading Room's Witness Page |
| The Price of Knowledge | Planned | |
| The Philosopher's Error | Planned | |

### Universal, rare and legendary

Every rare and legendary concept is **Planned** unless named here. They wait for the commons and uncommons, and for the
infrastructure section 1 lists as not built (temporary abilities, permanent sacrifice, the reward economy).

| Concept | Status | Notes |
| --- | --- | --- |
| The Great Leveller | **Built, batch A** | a combat stage (section 3) |
| Pact of Equals | Planned | Overlap: Seasoned (a veteran's tie draws back) |
| The Empty Uniform | Planned | apart from Hollow Return and Drowned |
| The Empty Barracks | Planned | apart from Professional Army (draw-backs) |
| The Contract of Silence | Planned | never offered to the Asylum (its doctrine already reads as unreadable movement) |
| The Forbidden Muster | Planned | apart from Human Wave (1s and 2s, a Standing Order) |
| The Mirror Battalion | Planned | Overlap: the Mourner's Duplicate Leaf (a copy of a defeated horror) |
| The Bloodied Crown | Planned | Overlap: the Gilded Standard (every mover higher, with a drawback); kept apart by its price |
| The Crown of Delirium, The Last Page, The Company of One, The Black Testament | first batch, not built yet | the Last Page needs every relic's personal form audited; the Company of One needs temporary abilities |

### Faction relics

Every faction concept is **Planned** except those below. A faction relic carries `party` and is dealt only to it.

| Concept | Expedition | Status | Notes |
| --- | --- | --- | --- |
| The Old Collar | Kennel | **Built, batch B** | |
| The Gospel of Rebirth | Order | **Built, batch B** | |
| Spool of Black Wire | Watch | **Built, batch C** | Overlap: the Extended Spool refit (one redraw while its trap stands); this is the relic, two a fight |
| The Watchman's Reel | Watch | **Built, batch C** | Name: The Watchman's Chalk |
| The Unbroken Line | Grand Army | Planned | overlap: `steelStep` (Steel's own step); this is a friend's |
| Colours of the Old Regiment | Grand Army | Planned | Overlap and Name: the Regimental Colours ability |
| The Order of No Retreat | Grand Army | Planned | Name: the No Retreat ordeal |
| The Surveyor's Journal | Dig | Planned | Overlap: the Excavator ability (a sanity a find) |
| Surveyor's Compass | Dig | Planned | Name: Surveyor's Chain, Whitlock's Surveyor's Pegs, the Surveyor ability |
| The Black Auction | Burglars | Planned | Overlap: the Black Market (rare, every third relic fenced) |
| The Salvager's Patent | Works | Planned | Name: the Salvager's Pact |
| The Breeding Cage, The Endless Litter | Kennel | Planned | Overlap: Den Mother and the Kennel's litters |

### Evolutions

The 16 branches extend the Dynamite's architecture (a master's screen, the base relic held with no branch yet). They
wait: several name a **revised** base relic the repository does not have (Mercy Ledger's movement, Funeral Bell's
revision), and Twin Graves' branches wait for Twin Graves to be played. None is dealt by an ordinary draw.

## 3. Infrastructure built

- **Catalog flags** (`js/catalog-relics.js`): `Engine.defineFlag(id, { group: 'catalog', relic })` for each relic; the relic's
  record carries `flag`. `Run.setFlags` takes `group:catalog` to switch on the group with `grants`.
- **Dealing and playing.** `relicOpen` deals a flagged relic only while its flag is on, a `party` relic only to its
  expedition, and a relic with `needs` only when the army can use it (`Run.needsMet`: `traps`, `wire`, `raise`, `rank1`,
  `withdraw`). `Content.relicEffects(ids, party, flags)` leaves out a flagged relic whose flag is off.
- **The clash record.** `decide` writes, for the game's own fights only (`explain`, never the horrors' search), what the
  clash was: the two ranks fought at (`ra`, `rd`, after every growth), and a `kind`: `rank` (decided by the ranks),
  `tie` (equal ranks, both fall), `tieWon` (equal ranks, a tie claim decided it), `levelled` (the Great Leveller made it
  a tie), `revenge` (a martyr, a Grudge or a Hollow took its killer), `strike` (a 1, a Giant-killer or Dynamite),
  `trap`, `capture`, `iron`, `close` (Close Quarters' "both", which is not a tie) or `other`. It is passed to the rules
  with `attackResolved` (`ctx.clash`) and never stored on the event, so no view or save holds it.
- **Catalog rank marks.** `combatMark.finger` (the Martyr's Finger, on the horror: negative, the rest of the fight),
  `combatMark.rebirth` (the Gospel of Rebirth, the rest of the fight) and `combatMark.uniform` (the Borrowed Uniform, the
  next clash, attacking or attacked, which spends it), each read by the growth as a named step. A piece's marks are
  public (`VIEW_PUBLIC`), as Blooded's wins are: they say what happened in the open, never a hidden rank.
- **The level stage.** `decide` runs a combat stage `level` (registered only by the Great Leveller) after the plain
  comparison and every growth, before the strikes, Ironclad, the tie claims and the revenges.
- **The Settings option.** Experimental rules has **New relics from the catalog** (`group:catalog`: every catalog
  flag and `grants`). Every revised rule (`all`) holds them too.
- **Soldier development.** `u.dev[key]` on a roster soldier: counts and the fights they came from, written after a fight
  (`Run.catalogAfterFight`), so a milestone needs new fights (the Coward's Medal counts distinct fights).
- **Payouts.** A catalog rule's entry carries `data.silver` or `data.sanity`; the run pays it (`Run.act`), and the entry
  is rewritten to what was actually paid (sanity stops at its limit).

## 4. The batches built

### Batch A: ties and precise defeats

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| Twin Graves (`twin_graves`) | common | 6 silver when one of your soldiers and a horror both fall in an ordinary tie (equal ranks, or a tie the Great Leveller made). | 6 more a copy |
| The Stalemate Bell (`stalemate_bell`) | common | Once a round, 2 sanity when one of yours fights a horror at equal ranks: a tie, a tie won by a rule, or one the Great Leveller made. A martyr's or a Grudge's revenge is no tie. | 2 more a copy |
| A Narrow Defeat (`narrow_defeat`) | common | 6 silver when one of yours loses an ordinary fight by exactly one rank, twice a fight. | twice more a fight a copy |
| The Martyr's Finger (`martyrs_finger`) | uncommon | When one of yours loses an ordinary fight by exactly two ranks, the horror that beat it fights two ranks lower for the rest of the fight; each horror once. | each horror once more a copy |
| The Great Leveller (`great_leveller`) | rare | A fight between your soldier and a horror whose ranks differ by exactly two is a tie, and the rules that win ties may win it. Strikes, traps and revenges are untouched. | each copy widens it by one: x2 two or three apart |

Decisions:
- **What counts as a loss.** A soldier that draws back from a fight it would lose (Wary, the Lantern, Steel) still lost
  the fight: A Narrow Defeat pays and the Martyr's Finger marks. Both read the snapshot's ranks, never ranks recounted
  after the fight.
- **Defending counts.** Each relic reads a clash your soldier fought, attacking or attacked.
- **The Great Leveller and its neighbours.** It runs after the plain comparison and every growth, before Ironclad, the
  tie claims and the revenges: a strike (a 1 on the 7, a Giant-killer, Dynamite) wins as before; Ironclad, which only
  changes a win, has nothing to change; Steady, Rallying, a formation, Pincer and the Flanders Medal may win the tie;
  the Gilded Standard gives the tie to the horrors, as it gives every tie; support and Underdogs are growths and are
  counted before the difference is read. A levelled tie that both survive is not possible (a tie destroys both, or a
  claim decides it). The record keeps the difference it levelled.
- **The Leveller and the Finger** never meet on one fight: a difference of two is a tie under the Leveller, not a loss.
- **The Leveller and the revenges.** A fight the revenges decide (a martyr, a Grudge or a Hollow on the losing side) is
  left to them: both fall as before, and the record says `revenge`, so the Stalemate Bell and Twin Graves do not count it.
- **The record's ties.** A tie Ironclad makes (`iron`) or Close Quarters' "both" (`close`) is a converted tie, not a
  genuine one: neither Twin Graves nor the Stalemate Bell counts it.
- **Copies past the printed limit.** The Narrow Defeat's two a fight, the Finger's once a horror and the Reel's two
  redraws each grow with copies; nothing else limits them (the owner's no-caps rule).

### Batch B: the army and its development

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Cartographer's Eye (`cartographers_eye`) | common | As each fight starts, two hidden horror movers are revealed (never a trap or the Volume); each sighting costs its usual sanity. | two more a copy |
| The Beggar's Crown (`beggars_crown`) | common | The first rank 1 you recruit on each floor learns one more ability. | one more ability a copy |
| The Forgotten Regiment (`forgotten_regiment`) | common | As each fight starts, recover 2 sanity for each rank 1 you field, at most 6. | the cap and each payment add up |
| The Borrowed Uniform (`borrowed_uniform`) | common | The first of yours to rise again in each fight fights two ranks higher in its next fight. | each copy, one more riser |
| The Coward's Medal (`cowards_medal`) | uncommon | A soldier that draws back from a losing attack in three different fights learns an ability, without a promotion. | the ability a copy |
| The Children's Crusade (`childrens_crusade`) | uncommon | When your rank 1 wins an ordinary fight by its rank, it learns an ability once the fight is won (once a fight for each soldier). | one more ability a copy |
| The Old Collar (`old_collar`, the Kennel) | uncommon | A dog of rank 1 or 2 that stands at the end of three won fights learns an ability, without a promotion. | the ability a copy |
| The Gospel of Rebirth (`gospel_of_rebirth`, the Order) | rare | Each time one of yours rises again, it fights one rank higher for the rest of the fight, up to three. | three more a copy |

### Batch C: traps and wire

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| The Travelling Snare (`travelling_snare`) | uncommon | When one of your traps destroys a horror and stands, it may move one square once more this fight (a trap that walks freely keeps a free step instead, once a round). | one more a copy |
| Spool of Black Wire (`spool_black_wire`, the Watch) | common | Draw the Wire may be drawn twice more in each fight, to reconnect a cut wire or move a standing one. | two more a copy |
| The Watchman's Reel (`watchmans_reel`, the Watch) | uncommon | Every second time one of your traps moves, Draw the Wire may be drawn once more, twice a fight. | twice more a fight a copy |

### Batch D: identification and what it pays

**Identified** (the catalog's terms): a horror shown by a fight, a rule or an act (never one known as the fight began,
`seen: 'start'`), or narrowed to a single kind by its side's pencil facts (the Red Catalogue's test). Each relic keeps the
horrors it has counted in its own memo, by piece, so a horror hidden and shown again is counted once a fight. The rules
read identifications after every move (either side's), after every action, and as each turn ends.

| Relic | Rarity | Rule (as printed) | Copies |
| --- | --- | --- | --- |
| Orders Never Delivered (`orders_never_delivered`) | common | 6 silver for a draw-back from a horror already shown, the first two in each fight. | two more a copy |
| David’s Stone (`davids_stone`) | common | The first defeat by three ranks or more in each fight shows the two hidden movers nearest it. | two more movers a copy |
| Pavlov’s Bell (`pavlovs_bell`) | common | Each trap’s first kill shows the hidden mover nearest it, at most two a fight. | two more a copy |
| The All-Seeing Coin (`all_seeing_coin`) | common | Every third horror identified pays 6 silver, at most 18 a fight. | both add up |
| Notes from the Dissection (`notes_dissection`) | common | Every third horror identified restores 3 sanity. | 3 more a copy |
| The Forbidden Index (`forbidden_index`) | common | Three horror movers shown before you arrange; the horrors see three of yours as the fight starts. | three more each a copy |
| The Forgotten Face (`forgotten_face`) | common | Once in each fight (A), one of your shown soldiers is hidden again and forgotten. | one more a copy |
| The Price of Knowledge (`price_of_knowledge`) | uncommon | Each horror identified pays 5 silver and costs 1 sanity. | both add up |
| The Witness (`the_witness`) | uncommon | A soldier whose attack shows a hidden horror fights two ranks higher against that horror for the rest of the fight. | two more ranks a copy |
| The Anatomist’s Lens (`anatomists_lens`) | uncommon | Destroying a horror it already knew in three fights teaches a soldier an ability. | one more ability a copy |
| The Empty Catalogue (`empty_catalogue`) | rare | Each horror identified fights one rank lower for the rest of the fight, once a horror. | one more rank a copy |
| The Book That Reads Back (`book_reads_back`) | rare | The first three of yours the horrors identify in each fight each show one of their hidden movers. | three more a copy |
| The Omniscient Eye (`omniscient_eye`) | rare | Pay 10 sanity (D) to show every hidden horror mover; their sightings cost nothing more. | the price falls by 2 a copy, to 2 |

Decisions:
- **The sightings' price.** A horror a relic shows costs its usual sighting sanity (as the Cartographer's Eye's do), except
  the Omniscient Eye's, whose price replaces them. The Forbidden Index's horrors are shown before you arrange (the
  horrors are placed first, on the fight's own seed, so locking a lineup again shows the same three) and paid for as the
  fight begins.
- **The Witness** credits an attack: the soldier that attacked a hidden horror and showed it (it drew back, or the horror
  fell). A horror shown by a rule, or by attacking you, has no witness.
- **Counts that grow with copies.** The Forgotten Face's once a fight, the Book's three and the Bell's two grow with copies,
  as batch A's counts do. The Omniscient Eye has no count: once it has looked there is nothing left to show.
- **What the horrors may read.** A relic's memo is public, as the Red Catalogue's is: the horrors could read which of their
  pieces you have identified. Their search does not read it.

### Tests and what they do not prove

`test/catalog-relics.test.js` checks the clash record (and that no event, view or save holds it), the flags (dealt and
played only while on; `group:catalog` and `all`), expedition and `needs` eligibility, and each relic: firing and not
firing, its copies, the Leveller's precedence (strikes, traps and revenges stand; Steady wins a levelled tie; the Gilded
Standard gives it away), the after-fight lessons and their counts through a save. The baseline before this work was the
whole suite green (1248 tests and the stack sweep). Automated tests say the rules do what they print; they do not say any
of it is fun or balanced: that needs play with the flags on.

`test/fixtures/victory-classic.json` was regenerated (`node test/fixtures/mk-victory.js`): its hashes are of the whole
game's JSON, which now holds the catalog's thirteen mod defaults (0). Before regenerating, every one of its 50 seeded
fights and 10 built positions was replayed with those keys left out of the JSON and matched the old record exactly
(winner, reason, turns, plies and every state's hash), so no fight plays differently.

## 5. What is next

In order (the catalog's section 6):

1. **The reward economy** under its own flag: ordinary wins without a relic card, elites a relic choice, masters by the
   master table, the Antiquary (five or six relics), the two rarity tables with the hard floor limits, and the
   seeded reward simulations of the catalog's section 11.
2. **Action relics** (the grant system is in): The Thirteenth Hour, The Empty Sheath, The Common Man, The False Retreat,
   The Black Communion, The Funeral Procession, The Other Voice, then the faction ones (The Unbroken Line, Surveyor's
   Compass, The Nesting Instinct, The Gnawed Whistle, The Moving Fortress, The Living Perimeter, The Great Locomotive).
3. The rest of the first batch: The Nameless Dead, Blood Tithe, The Cracked Mirror, The Poacher's Glove (with its
   placement pick), The Unfinished Portrait, The Book of Names, The School of the Unpromoted, then the legendaries.
4. Temporary abilities and permanent sacrifice, then the inheritance and multi-wire effects, then the evolutions.
