> Working report for docs/UNLOCKS_AUDIT.md (8 Dec 2026), kept as written. Line numbers refer to commit 9001a4d. Scratch scripts it names were not kept.

# Audit: the Terrors (8 Dec 2026)

Read-only audit of the five shipped Terrors, the reserves and their bargains, against everything built since 3 Dec
2026 (action economy, occult overhaul, the Watch, per-expedition fields, 7x7 boards, the sanity rebalance and
foundation, the reward economy, the horrors' grants, the preset hosts). `node --test test/terror.test.js` passes
(10/10). The scripts behind every number are in a scratch folder (not kept) (`ordeals5.js`, `sealleak.js`, `swell.js`,
`masterhost.js`, `crowd.js`); none writes to the repo.

## 0. Summary

| Terror | Still a decision-changer? | What changed under it since 3 Dec |
|---|---|---|
| 1 Crowded Halls | Routing, yes, but it now **pays more than it costs** for a skilled player | Elites are the routine relic source under the reward economy (relic choice + development screen + silver); the Dig gets a second relic, the Order a raise. 92.6% of floors still have an elite-free route |
| 2 Lean Nights | Yes, but it changed meaning: it is now **a tax on the occult purse** | Sanity is spent in the Reading Room / Tide-Book; Bargains sell sanity back; the Asylum's doctrine likes low sanity; the Lucid buffer narrows (Burglars by a third) |
| 3 Sealed Ordeals | Yes in principle (it opens only at Start fight, after lineup and arrangement) but **it leaks** | The host preview shows the ordeal's ease and Turncoats' pieces; under Terror 5 the printed candidate lists give the pair away in 75% of master fights |
| 4 The Host Swells | **Barely.** It is now one more 4 (or one promotion) on a fixed preset host | Hosts are presets that ignore your field (no budget scaling any more). +24% on Floor I fights, +3-5% on the deep masters; on Floor VI it turns the copy's assassin into a 3 |
| 5 Two Ordeals | Yes, but **dull and self-cancelling** | 10 of 12 masters have two-card decks, so the pair is fixed per master; the second ordeal's hidden `ease` undoes Terror 4 on every Floor I-V master |

Net: the ladder is softest exactly where the owner wants it hardest (Terror 4-5, deep floors), and Terror 1 is close to
a buff. No gate is measured (HANDOFF.md:106).

## 1. Each Terror against the later systems

### 1.1 Crowded Halls (run.js:1285-1308, called at run.js:1345)
- **Reward economy.** An ordinary victory no longer deals a relic card (docs/REWARD_ECONOMY.md rule 1); an elite adds a
  relic choice (rule 2) on top of its development screen and silver (C.SILVER.elite 26-36). So the extra elite is
  the cheapest extra relic on the map. Expedition riders stack on it: the Dig's `findsSure` (run.js:5028, a relic from
  every elite), the Order's `riteElite` (run.js:5035, +1 raise), the Burglars' `silverMult` 1.5 (run.js:4981), the
  Works' parts (more officers in ELITE_DETACHMENTS), the Grand Army's kills.
- **Risk side.** Elites fight one AI skill step higher, with the horrors' grants (Relentless on the strongest,
  expansions.js:909-921) and bigger ELITE_DETACHMENTS (content.js:3770-3777). Real, but optional:
- **Routing (measured, 300 seeds x 6 floors):** a route that avoids every elite exists on 99.6% of floors at T0 and
  still 92.6% at T1. Max elites on one route 1.36 -> 1.72; min 0.00 -> 0.07. So it adds an option far more often than
  a threat.
- **Side effects (unintended?).** The extra elite takes a fight before the Reading Rooms, the Quartermaster and the
  dig site are placed (run.js:1345 runs before run.js:1361-1371). Of 1,800 floors the extra elite took a square that
  at T0 became a Reading Room 493 times (the room moved), the Quartermaster 69 times. Quartermaster per descent
  0.88 -> 0.71; Reading Rooms 1.18 -> 1.14 a floor. It almost never takes a camp (2) or shop (5).
- **Verdict.** Not a debuff for anyone who wins elites; strongest buff for the Dig and the Order.

### 1.2 Lean Nights (run.js:408, 6274-6275; content.js:3737, 3740)
- -6 limit and sanity at set-out, rest 15 -> 10, inn 12 -> 7. Text and code agree (README.md:186 too).
- **Sanity as the purse.** A mutation is 10, rites read for 2-10, pacts upkeep 3-6 a stair. Over a descent (start -6,
  ~1 rest a floor -5, an inn night -5) Lean Nights removes roughly 35-40 sanity, about three or four occult purchases.
  So at Terror 2+ the occult layer shrinks: fewer mutations, rites and pacts, i.e. less build variety at the higher
  Terrors. It no longer does the job it was designed for ("sanity never bites at Terror 0"; the rebalance's stair
  restore from Floor IV and the +2 victory now refill what it was meant to starve).
- **The Chamber of Bargains refunds it.** Bargains pay sanity for harder masters (sellFace +10, nameFaces +14,
  lightSleep +8, sellHour +8, harshForm +8, dreadToll +6; content.js:2904-2912). Under Lean Nights they become the
  natural way to buy the Terror back. A good tension (keep it), but it means T2's tax is optional for anyone who meets
  a Chamber of Bargains.
- **Minds.** Lucid needs 75% of the limit and at least 24 (content.js:2985, run.js:4443). Lucid buffer at set-out
  (sanity you may spend and stay Lucid): Grand Army/Dig/Kennel/Works/Watch 10 -> 8; Order 11 -> 9; Asylum 12 -> 10;
  **Burglars 9 -> 6** (30 limit, lucidMin binds at 80%). Lucid content (mutation drafts, the Changed, the Order's
  spreading pools, the Asylum's composure run.js:2340, the Clear Flame) gets harder; Shaken content (the Last Thought,
  edgeOfMadness, the Dark Assembly under half, the Asylum's free Seize) gets easier. At Terror 2+ the Shaken builds are
  quietly favoured.
- **The Order** (content.js:3838): raise 6 sanity, rites, flood at half sanity (engine.js:493). The tide credit
  (Engine.floodHigh, g.tideCredit) protects rite spending only; the raise and the lower rest do not. Hardest hit, as the
  design intended.
- **The Asylum** (content.js:3855): Seize needs under half sanity and is free while Shaken (run.js:3826-3830).
  Lean Nights (less recovery) puts it in its doctrine's window sooner, so T2 is soft or even helpful for it
  (TERRORS.md's "48, so it has a buffer" is the wrong reason now). Against it: admitted pieces relapse under half
  (run.js:1944).

### 1.3 Sealed Ordeals (ORDEAL_TERRORS.seal; run.js:586-602, opened run.js:2721)
- The seal opens at beginFight, after the lineup and the arrangement (`canEditLineup`/`editLineup`, run.js:2468-2469, go back only while
  the fight is in deploy). So editing the lineup does not defeat it: the rule still matters.
- **Leak 1: the ease shows in the host column.** The host is built with the true ordeal's `ease` (run.js:2170-2179),
  and the lineup screen shows it (`previewGame` -> `hostFor`, run.js:2464-2467; ui.js:218-221). Measured at Terror 3:
  - Curator: Out of Place `major 2` / Weary Feet `colonel 1, major 1`;
  - Follower: Looking-Glass `major 3` / No Retreat `colonel 1, major 2`;
  - Vigil: Frost `major 1` / Wet Powder `colonel 1`;
  - Unpicker: Looking-Glass `colonel 2, major 1` / Heavy Coat or Undertow `colonel 3`.
  The printed master armies are fixed, so a returning player can read the sealed ordeal off the column on 4 of the 10
  Floor I-V masters.
- **Leak 2: Turncoats.** `withTurncoats` (run.js:2027) adds the turned bench to the host while sealed; the column
  grows as you bench pieces (the lineup tip even says "Turncoats can change with your lineup", ui.js:103). HANDOFF.md:1382
  left this to "the Terrors pass", which never decided it.
- **Leak 3 (Terror 5): the second's list names the first.** The sealed second's candidates are computed from the true
  first (run.js:600, `secondCands(run, act, bossId, d.id, [])`). Seen at Terror 5: Mare second "Pinning or Rider" ->
  first is the Drowning Vault; Sleeper second "Family Likeness or Seen Is Spent" -> first is the Turning Glass;
  Unpicker second "Looking-Glass or Heavy Coat" -> first is the Undertow.
- **Two-card decks.** At Terror 5 both cards of a two-card deck are dealt, so the seal hides nothing. Over 400 seeds,
  1,805 of 2,400 master fights (75%) had their pair fully determined by the printed lines (more once earlier floors'
  opened ordeals are subtracted).
- Minor: a sealed first lists ordeals already dealt on an earlier floor (run.js:589 does not drop them; the Unpicker
  names the Looking-Glass the Follower already showed). A sealed second with one candidate prints no name
  (content.js:3715) though that name is certain.

### 1.4 The Host Swells (content.js:3779-3800; run.js:2164-2180, 2096-2101)
- Hosts are now presets (encounter core + floor detachment, content.js:3762-3787; docs/ARMY_FOUNDATION.md "The
  ordinary composition has no input from the army"). `budget`/`C.TERROR.scale`/`.over` (run.js:1929-1937) are used only
  by `freezeLegacyHost` for old saves. The live rule is `swellArmy`: +1 major if the host has room, else one escort
  promoted.
- **Measured (strength by Engine.STRENGTH, all encounters x detachments):**

  | Floor | fight | elite | masters |
  |---|---|---|---|
  | I | +23.8% | +14.9% | Curator +19.0%, Watchman +14.8% |
  | II | +16.7% | +14.1% | Restorer +12.1%, Lodger +13.8% |
  | III | +14.0% | +11.1% | Vigil +4.5%, Follower +4.3% |
  | IV | +12.1% | +10.8% | Mourner +4.2%, Unpicker +3.8% |
  | V | +9.6% | +6.8% | Climber +3.6%, Moth-Mother +2.6% |
  | VI | +7.9% | +3.3% | copy: one piece |

  Front-loaded: it hardens Floors I-II (where the section 14 targets want 5-10% to end a descent) and is near nothing on
  the deep masters (full at 14 squares, so only a promotion).
- **No field scaling.** The same +1 major meets the Works' 10, the Burglars' 11 and the Kennel's 20 (13 set up plus
  reserves), and never answers the Lowell Mill Bell's two places or a no-caps late build. Against stacked late builds
  Terror 4 does nothing.
- **Floor VI copy.** `copyArmy` (run.js:2097-2101) turns the lowest of martyr/assassin/runner/seer into a sapper. With
  an assassin in your lineup the Sleeper's and the Mare's copied assassin becomes a 3: two ranks (not "a rank",
  content.js:3742) and the copy loses its answer to your 7. It can make the Floor VI wall softer for a 7-led lineup.
- **Terror 5 cancels it on masters** (next section).

### 1.5 Two Ordeals (ORDEAL_TERRORS.second; run.js:515-540)
- **No illegal pairs.** 400 seeds x 6 floors: every master fight got two different, built ordeals, and `ordealPairOk`
  held every time. Seconds came from the pool only when the Looking-Glass was taken by the Unpicker (Follower then gets
  Wet Powder, 19/400).
- **Dull.** Ten of the twelve masters have two-card decks, so Terror 5 means "every master brings its whole deck":
  the Curator always Out of Place + Weary Feet, the Watchman Old Habits + Brand, the Vigil Frost + Wet Powder, the
  Climber Ebb + Turncoats, and so on. The ordeal deal's variety is gone at the top Terror for those ten.
- **Self-cancelling.** The second ordeal's `ease` is applied too (`ordealEase` sums both, run.js:1926, 2170). Mean
  master host strength T0 / T4 / T5 (120 seeds): Curator 9.0 / 10.9 / 9.5; Lodger 12.5 / 14.5 / 12.5; Restorer 14.5 /
  16.5 / 14.5; Follower 21.0 / 22.0 / 19.7; Vigil 20.4 / 21.5 / 20.0; Mourner 22.0 / 23.0 / 21.0; Unpicker 24.2 / 25.3 /
  23.2 (Watchman and Climber hold, having no officer to demote). At Terror 5 most masters field a weaker host than at
  Terror 0.
- **Bargains.** `harshForm` and `lightSleep` act on both ordeals at Terror 5 (run.js:594-597) while their text says
  "its ordeal" (content.js:2909, 2911). `tradeOrdeal` is never offered at Terror 5 for a two-card deck (both used,
  run.js:1440-1452): silently one bargain fewer.

## 2. Every expedition at every Terror (replaces TERRORS.md section 2's seven-row table)

Ratings: + helps, 0 neutral, - hurts, -- hurts hard.

| Expedition (field, start sanity) | T1 Crowded Halls | T2 Lean Nights | T3 Sealed | T4 Host Swells | T5 Two Ordeals |
|---|---|---|---|---|---|
| Grand Army (13, 40) | + kills feed veterans and promotions; a relic | - Steel (3-5 sanity) is its signature | - leans on its 7: Pretender, Looking-Glass, Frost unseen | - 6-piece opening meets +24% on Floor I | - Mourner always Close Quarters + Pretender against its 7 |
| Dig (13, 40) | **++** two relics per elite (findsSure) | 0 no sanity in the kit | - walls laid blind; walled-master pairs excluded already | - | - Brand on 3s (its Antiquarians) |
| Burglars (11, 36) | + elite silver x1.5 buys horrors; risky with 5 pieces | **--** 30 limit, Lucid buffer 9 -> 6; the inn discount helps | 0 masks hold; Old Habits/Family Likeness unseen | **--** 5 pieces, 11 places | - Family Likeness with masks |
| Order (13, 44) | + a raise per elite | **--** raise, rites and flood all run on sanity | - Drowning Vault vs back-row raises | 0 raises refill losses | - |
| Kennel (20, 40) | 0 litters come from masters only | - animals pay half toll; whelping vs a 10-point rest | 0 | **0** one 4 against a pack of 20 | - Climber always Ebb + Turncoats (its unfought reserve sinks) |
| Asylum (12, 48) | 0 more strong horrors to hold | **0/+** low sanity opens Seize, free when Shaken; relapses hurt | 0 Unreadable untouched | - | - Family Likeness |
| Works (10, 40) | + parts from more officers | - workshop vs a 10-point rest | -- engines are 6s/7s: Pretender, Frost, Pinning, Looking-Glass, Heavy Coat (fittings are abilities) | **--** smallest field, 5 pieces | -- two rank or gate ordeals against two engines |
| Watch (13, 40) | 0/+ salvage if elites clear traps | **0** no sanity in the kit | -- traps placed blind vs Wet Powder, Brand on traps, Drowning Vault | - one more 4 under Wet Powder | -- Vigil always Frost + Wet Powder; Watchman always Brand |

Unusually hard: Burglars (T2, T4), Works (T3-T5), Watch (T3, T5), Order (T2). Barely touched: Kennel (T4 nothing,
T2 light), Dig (T1 a buff, T2 nothing), Asylum (T2 neutral or a help). TERRORS.md's gate (each doctrine and track
fires at Terror 5 at 70% of its Terror 0 rate) is unmeasured; the bot still never uses the signatures
(docs/EXPEDITION_AUDIT.md section 4), so it could not measure it.

## 3. Correctness: bugs and text/code mismatches

| # | Where | What | Severity |
|---|---|---|---|
| 1 | ui.js:3304 | End card says "Terror n+1 opens for ..." on every win below Terror 5, even when nothing opened (won at a lower Terror than your best, or under a carried Depth). Compare `Run.terrorOpen` before and after `metaAfterEnd`. `.replace(/^The /, 'The ')` is a no-op | Medium (wrong text) |
| 2 | run.js:392 vs 405-406 | `terrorSet`/`reserves` are set after `generateMap`, so Floor I's map ignores `terrorSet`: `--terror-only 1` (batch.js:32, sim.js:515-520) measures T1 without Floor I's extra elite (50/50 seeds), and `terror:5, terrorSet:[2]` gets an extra elite on Floor I (50/50). Move the two lines above `generateMap` | Medium (bot data) |
| 3 | run.js:2170-2179, 2027; ui.js:218-221 | Sealed ordeal readable from the lineup's host column (ease differs within the Curator's, Follower's, Vigil's, Unpicker's decks; Turncoats' pieces shown). HANDOFF.md:1382 left it open | Medium (Terror 3 rule) |
| 4 | run.js:600 | The sealed second's candidates are computed from the true first, which names the first (Mare, Sleeper, Unpicker). Use the union over every possible first | Medium |
| 5 | content.js:3742; run.js:2097-2101 | "raises one copied piece a rank": the code makes a martyr or assassin (rank 1) a 3 and removes the copy's assassin; can soften the Floor VI master | Medium |
| 6 | run.js:1926, 2170 | At Terror 5 the second ordeal's ease cancels Terror 4 on Floor I-V masters (numbers in 1.5) | Medium (design) |
| 7 | content.js:2909, 2911; run.js:594-597 | Let it sleep light and Take the harsh form act on both ordeals at Terror 5; text says "its ordeal" | Low |
| 8 | ui.js:6953 | "Each floor down, the horrors field more against the strength you bring": hosts are presets now and ignore your strength | Low (How to play) |
| 9 | ui.js:6957-6958 | How to play's Ordeals: "You see it coming ... from the floor's first room", "one is dealt": silent on Terror 3's seal and Terror 5's second | Low |
| 10 | docs/TERRORS.md:466; HANDOFF.md:28 | "a tenth more strength" / "at Terror 4 the host is a tenth stronger, `C.TERROR`": now +1 major or a promotion; `C.TERROR.scale`/`.over` (content.js:3737) only reach legacy saves | Low (docs) |
| 11 | docs/TERRORS.md:36-143 | Section 2 still lists Light Sleepers/Known Faces as T3/T5 and a seven-expedition table with no Watch; section 14 overrides it, but nothing marks the table as stale | Low (docs) |
| 12 | HANDOFF.md:110 | "the Climber's fight is 5 turns shorter a copy": the Climber has no timer now (content.js:3402-3405 `climb`), and `masterPlan` returns no `maxTurns` (run.js:632-643; run.js:2152 always falls back) | Low |
| 13 | ui.js:4237 | `ALL_EXPEDITIONS_OPEN = true` (7 Dec, "temporary playtesting switch"): the end card's "Unlocked:" line can never show (ui.js:3299, 3306, 6624); the Watch's Floor VI unlock and the Works' win unlock never bite; every card shows seals. Not in HANDOFF; flip before release | Medium (release) |
| 14 | run.js:4669-4671 | `aiTerrorBonus` reads `run.terror`, not `hasTerror`, so it ignores `terrorSet` (latent; no Terror carries `aiSkill`) | Low |
| 15 | content.js:3740 | "and the inn restores 7" is hard-coded; derive from `C.INN.restore - C.TERROR.inn` | Low |
| 16 | run.js:1345 vs 1361-1371 | Crowded Halls runs before Reading Rooms / Quartermaster / dig site: Quartermaster 0.88 -> 0.71 a descent | Low (side effect) |
| 17 | run.js:589 | A sealed first lists ordeals already dealt (and shown) on an earlier floor | Low |

Checked and fine: `meta.terrors` keyed `library` -> `grandarmy` (run.js:463, 476; ui.js:83 skips it); the Watch reads
`carriedAll` like any later expedition; `metaAfterEnd` is pure and a loss restores the meta (ui.js:3305); migration
of old Depth (ui.js:77-93, run.js:195-199, 308-315) and `sanitize` clamps; Lean Nights only in `newRun`; the set-out
sheet's keys (ui.js:6729-6736, 7647-7656, 8395-8400); seals and tag (ui.js:4228-4235, skin.js:952-954); no Terror
reads or edits `C.STARTS[...].mods`; Terror 3 + 5 both sealed lines render (two "Sealed ordeal" chips); the Floor VI
copy still applies (run.js:2162).

## 4. Improvement ideas, ranked by value / effort

### High value, low effort
1. **Fix the seal (bugs 3, 4, 17).** While sealed: build the host with the deck's lowest ease (or make each deck's
   eases equal) so the column cannot tell them apart; for Turncoats either keep the turned pieces out of the column
   with an honest line ("A sealed ordeal may take up to 3 of your bench") or exclude Turncoats from sealing; list a
   sealed second's candidates as the union over all possible firsts; drop ordeals dealt on earlier floors.
2. **Terror 5 draws its second from the floor's other master's deck first** (swap the order in `secondCands`,
   run.js:515-521). 2x2 = 4 pairs per master instead of 1, sealing regains bite, the Trade bargain comes back. Keep
   `ordealPairOk`; the wall/Brand exclusions already cover it.
3. **The second ordeal brings no ease** (or half): `ordealEase` over the first only at Terror 5. Terror 5 then
   really is harder than Terror 4.
4. **Fix the end card line, the terrorSet order, the Host Swells line** (bugs 1, 2, 5, 8-12, 15). One small pass.
5. **Crowded Halls pays its price: Thin Pickings on the extra elite.** "Every floor holds one more elite fight; an
   elite's spoils show two relics, not three." Uses `economySpoils`; no cap (a choice of two is still a choice).
   Alternatively place the extra elite in the row every route crosses (the last middle row) so it cannot be routed
   round. Either makes T1 a real trade instead of free relics.

### High value, medium effort
6. **The Host Swells grows with depth and uses the horrors' grants.** Replace "+1 major" with: one more piece from
   the floor's next detachment on Floors I-II, two on III-IV, three on V-VI (still honest, still a preset), **and** every
   ordinary fight's strongest horror fights with Relentless (today only elites and masters, expansions.js:909-921).
   Scales with the floor, uses the grant registry, visible on the board. On Floor VI promote by `C.PROMOTE` (seer ->
   sapper, sapper -> major ...) or add a major, never turn the copy's assassin.
7. **They Watch Closer folded into Terror 4 or 5** ("... and the horrors think a floor deeper"): `aiSkill: 1` on the
   `C.TERRORS` entry; the hook is built (run.js:4667-4671, switch it to `hasTerror`). Only buys thought, never facts.
   Needs AI.md's skill-8 phone check for the Floor VI master.
8. **Lean Nights re-aimed through the sanity classes.** Instead of cutting rest and inn by hand, cut every
   `recovery`-class gain by a share (one place: `sanity()`/`sanityParts`), and/or "a night's rest lifts one Haunt, not
   all" (Haunts are paid per room, so routing becomes the decision). Keeps the purse for the Reading Room's choices
   (build variety survives) while losses and Haunts bite harder, which is what CLAUDE.md says the purse is for.
9. **Vault Keeps Both as Terror 5's Floor VI** (TERRORS.md reserve): when the first Floor VI master falls, the other
   takes the field. Makes Terror 5 "really hard" where the owner wants the wall, without touching Floors I-V.

### Medium value
10. **Ordeals in elite rooms** (ORDEALS.md 2.6 hook 4): from Terror 1 or 4, an elite brings one ordeal from its
    floor's pool (no seal). Elites become distinct fights; the honesty harness already covers every ordeal.
11. **A reason to climb.** Gate each expedition's variant (FACTION_CONTENT.md: Colour Party, Excavation, Hollow
    Choir, Rat Pit, Bedlam, Foundry; two to design for the Burglars and the Watch) behind its Terror 3 seal, and a
    one-page lore leaf or a gilt rank badge behind Terror 5. Off the fight screen, so "little on the screen" holds.
12. **Per-expedition Lean Nights**: each expedition goes down with less of what it lives on (6 sanity; the Works 3
    parts; the Watch 2 salvage; the Burglars 30 silver; the Kennel one runt). Evens out who T2 hits (today the Order
    and Burglars bleed while the Dig, Watch and Asylum shrug).
13. **Masters that answer an expedition** (FACTION_CONTENT.md 4.8) as Terror 5 flavour: the second ordeal is drawn
    from a short list aimed at the expedition (Wet Powder for trap builds, the Ebb for the Kennel), using ORDEALS.md's
    18 reserve ordeals. High effort per ordeal.

### Low value or later
14. Open Eyes (one more Eye from Floor II): the stare is now paid on arrival, so it is a positional decision, not a
    drain; medium effort (board generation).
15. Tide Comes Early: low effort, low value (only stalls).
16. Twin Doctrines: medium effort, overlaps the ordeals.
17. Raising the horrors' extra-action cap at a Terror (Engine.uncapped is the player's only): rarely reached.

## 5. Tests worth adding
- The sealed host column equals across the deck's ordeals (Curator, Follower, Vigil, Unpicker), and no Turncoats piece
  in the column while sealed.
- The sealed second's printed list does not depend on which first was dealt.
- At Terror 5 the master's host is at least its Terror 4 host.
- `newRun({ terror: 0, bot: true, terrorSet: [1] })` has Floor I's extra elite.
- The end card names a newly open Terror only when one opened.
- The Floor VI copy at Terror 4 keeps every assassin the lineup had.
