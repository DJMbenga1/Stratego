# Narrative, interface and build polish audit

## Scope

This pass preserves the owner's eight expedition blurbs, prices, unlocks, effects, rank caps, enemy presets, event eligibility, reward probabilities and board rules. Wrenhaven itself is unchanged.

1. Sixteen existing event introductions revised around concrete objects, dialogue and the trade in recovered relics. Choice effects remain explicit; generic role hints do not incorrectly call every recruit a Cultist or Terrier.
2. Twelve master introductions separated from mechanical rules, based on the original lore wherever possible.
3. Combat reports foreground the clash outcome; contributing rule explanations remain separate in the expandable report. No hidden ranks are exposed and no permanent history is added.
4. Catalog-backed glossary covers relics, quirks, rites, mutations, pacts, bargains and named rules in offers, reading, held relics, Rules in force, event outcomes and reports. Unit keywords retain effective stacks. Retitled relic aliases preserve older terminology; ambiguous horror names are excluded from automatic matching. Training offers have independent inspection targets.
5. Corrected earlier invented horror origins against the original lore of record; distinguish Congregation from Order. No canonical sequel ending or exact new year invented.
6. Six floor introductions and twelve encounter descriptions revised; encounter hosts remain unchanged.
7. Hierarchy: compact master introduction, expandable floor history and enemy tactics, full master rules available; held relic stacks foreground current effects, with base details expandable. Standard movement and rank comparisons remain out of unit cards.
8. Build review below. No unsupported numerical changes.
9. Shared lore reference: WRENHAVEN_LORE.md.

## Relic and ability design review

Review by trigger, payoff, opportunity cost, counterplay, build role and overlap. Hypotheses, not a new balance simulation.

| Cluster | Risk or opportunity | Next targeted evaluation |
| --- | --- | --- |
| The Engineers’ Union Token, Engineer's Kit, Mason | Shared Fortify pool; excess uses can outlast useful terrain. | Count legal and used charges, expose remaining charges; preserve connectivity. |
| The Key-Shaped Casting Die, Surveyor's Pegs | Forward traps reveal themselves; maximal placement can be a liability. | Compare selective choke placements, concealed deployments and maximal placements. Preserve optional placement. |
| The Post’s Reserve Roll, the Supernumeraries’ List, the Field Brevet, the Volunteers’ Roll | Shared infrastructure, different triggers; no benefit without eligible reserves or a free square. | Test offers when roster equals field cap and show eligible reserves. Preserve Kennel identity. |
| The Skirmisher’s Greatcoat, the Uncleaned Bayonet, the Signaller’s Flags, the Storming Ladder | Multiple attacks in one turn require enablers; short-lived bonuses can expire. | Track activation with and without action engines before changing thresholds. |
| A Leaf of Obadiah’s Grammar, the Ratcatcher’s Hunting Ledger, the Water Street Plates, Anatomical Studies | Reveal payoffs may be weak in rushes and exceptionally strong with intel builds. | Track identified versus revealed targets, bonus attacks and win-time. |
| Scavenger, Cartographer, Forgery-sense, Groundreader | Trap dependence and opportunity cost. | Measure trap clears, rewards and actionable deductions by floor and role. |
| Grudge, Martyr, Hollow, Hollow Return, Drowned | Sacrifice/revival should enable memorable builds; Hollow prevents attacks. | Track attack options and sanity expense, not just victory rate. |
| Steady, Rallying, Formation, Iron Resolve | Tie rules overlap; stacked copies can matter when both sides win ties. | Explain effective stacks and competing rules. Avoid assuming copies are useless. |
| Fleet, Light-footed, Soft Shoes | Distinct mobility ranges, eligible units and information leakage. | Test premature objective captures on 7x7. |
| Twin Glass, Copying Press | Rare multipliers create build-defining interactions. | Test combinations; do not cap stacking by default. |
| The Gilt-Collared Sword-Cane, the Subscribers’ Book, Letters of Credit, the Shipping Office Articles, the Quartermaster’s Requisitions | Economy relics can arrive too late to pay back. | Record floor acquired, time to payout, remaining shops and incremental income. |
| The Old Post’s Standard | Rank gain plus lost ties changes the arithmetic, not simply a buff. | Retain explicit downside; test low-rank, elite and tie-focused builds. |

### Existing evidence

docs/POWER_PAYOFF.md reports 108 fixed-seed battles under earlier board rules. Developed rosters won 16/36 versus opening rosters 8/36 but averaged 52.9 versus 28.1 turns. Sapper builds went from 8/18 to 9/18 with the Engineers’ Union Token. Trap builds went from 8/18 to 3/18 with the Key-Shaped Casting Die under maximal forward placement. This does not establish current 7x7 balance or human enjoyment. Test selective placement before tuning.

### Proposed measurement (not performed)

Matched seeds across eight expeditions, floors I/III/V/VI, normal, elite and master, with opening, developed and specialized armies. Track offers, takes, activations, charges used, triggered effects, victory, turns, sanity and casualties. Compare comparable prices and rarities within the same build. Review human play before numerical changes. No new telemetry is claimed.

## Deployment and limitations

Run 47461244675 failed at test/draw.test.js: a static assertion required assignment to extra rather than appending stack notes after the new lore. Commit 5f788b7 repairs the assertion without removing the stack/replacement requirement. Do not bypass tests. Browser smoke tests require Playwright/Chromium and were skipped by that Pages run. Full CI and interactive browser verification remain necessary.
