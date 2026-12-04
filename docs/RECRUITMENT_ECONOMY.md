# Recruitment and victory spoils

Milestone 2 turns every eligible victory into a draft of three distinct soldiers. Take one recruit, take the offered training for an existing soldier, or pass. A draft has a tactical utility candidate, another mover and an open role. Drafts improve with depth, and elites and masters guarantee an enhanced candidate. Master drafts guarantee a rare or legendary candidate. Published specialist roles supply legendary identities and continue to use existing combat abilities.

A recruit's ability package sets its rarity independently of its printed rank. Later drafts favor multiple compatible abilities, with extra weight for abilities with related tags. Existing eligibility, stacking, Watch trap kits and Kennel Runts still apply. Recruit rooms offer three candidates with a specialist. Traders, rest sites and unknown rooms keep their existing roles.

Relic spoils are a separate choice after the draft. They appear after 40% of ordinary victories, every elite and every non-final master. A master offers a rare or legendary relic and a second relic to choose between. Relic pity, duplicate weighting and legendary rotation still apply. The Dig keeps its own find screen, and the Works can spend Parts on its refits during spoils. Silver from a win is paid up front. Ordinary victories pay 14–22, elites 26–36 and masters pay 40 before faction and other modifiers. Passing on new relic spoils pays 5, 7 or 10 silver by floor. Existing saves already waiting on a reward retain their original choice and payout.

The first draft or relic choice survives a reload. Master progression happens once after both stages are resolved. The final master ends the descent. The draft shows owned army size, occupied lineup places and capacity. Newly recruited soldiers join the roster and can be selected in the lineup editor.

## Playbot comparison

Each policy played 32 Terror 0 descents with smart play, look-ahead disabled, and seeds 1–4 for each expedition. Room generation and reward picks diverge between revisions. For the training policy, the same bot preferred the draft's training option whenever it already had at least seven pieces fielded. Recruitment outside victory drafts and faction growth could still expand its army.

| Policy | Fights played | Wins | Mean final roster | Mean final relic copies | Mean final silver |
| --- | ---: | ---: | ---: | ---: | ---: |
| Milestone 1 | 130 | 0/32 | 10.3 | 2.1 | 110 |
| Milestone 2 | 159 | 3/32 | 12.0 | 5.8 | 88 |
| Milestone 2, training preference | 116 | 0/32 | 8.2 | 3.3 | 101 |

The standard bot recruited in 119 of 124 drafts and trained in five. Those recruits included 35 common, 36 uncommon, 36 rare and 12 legendary soldiers. The training policy trained in 67 of 84 drafts and reached Floor V in one run. The standard bot reached Floor VI in four runs. The opening win rate was 46 of 68 fights in Milestone 2, compared with 49 of 67 in Milestone 1. Later progression improved in this sample while early wins did not. Because the new sample reached deeper floors, total held relics measure both reward cadence and survival. The higher relic count and low voluntary training rate are balance points for human review.

## Verification

The focused rule tests cover draft diversity and rarity across all expeditions, compatible abilities, the training alternative, separate spoils, save reloads, legacy payouts, and delayed master advancement. Browser checks exercise recruitment, saving and resuming the spoils stage, and completing the master reward.

The full suite run passed 814 tests, flagged two fixtures for the new reward flow, and skipped 17 browser tests in its default environment. Both corrected fixtures passed on rerun. The master reward reload and relic spoils browser checks also passed separately, and the standalone build succeeded.
