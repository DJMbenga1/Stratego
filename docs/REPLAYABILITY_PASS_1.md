# Replayability and design audit — pass 1

Baseline: ece9e6e12fb805cd1c1c0a6bd3305d48cff85747 (4 December 2026). This is a source inspection, not a completed human playtest or a new statistical balance study. Earlier results in POLISH_AUDIT.md and POWER_PAYOFF.md used earlier board rules. Do not extrapolate their win rates to the new roster economy.

## Findings and scope

- The recruitment overhaul is substantially present in STARTS, recruitDraft, battleRewardOptions and setupFight (js/content.js, js/run.js). Initial rosters contain 5–9 non-book pieces; rewards offer recruit, relic and drill/refit lanes. The roster can grow beyond field capacity; reserves matter. Standard hosts are core + seeded floor detachment, independent of the player. Floor VI mirror masters, Turncoats, relapse and Terror are explicit exceptions. Do not remove these incidentally.
- Six floors; 20 normal encounter cores, 12 elite cores, 12 masters and eight expeditions. Enemy AI already has four temperaments, six Volume layouts, memory, skill gates and public counterplay. Do not add a second AI system.
- Four mutations, six rites, three pacts, specialist recruits, progressive rewards, rare/legendary relics, stacking and Dynamite evolutions already exist. More independent catalogs alone will not create satisfying scaling.
- Sixteen pre-existing events are sampled uniformly from eligible unseen events, then eligible repeats. There was no explicit rare-event category. This branch adds a small separate gate.
- Preserve hidden ranks, printed versus combat rank distinction, legal movement, deterministic seeds, save integrity, action budgets, per-fight returns, and the existing expedition unlocks. No blanket nerf to stacking. Do not increase a standard host because the player recruited a powerful soldier.

## 1. Synergy matrix: actual mechanics to validate

Legend: enabler -> payoff -> growth; listed interactions are candidates, not proof that engine hooks compose correctly. Owner feedback: keep build discovery organic. The added player-facing synergy references were reverted; preserve pre-existing catalog links and do not add build recommendations to the UI. This matrix is for internal design and testing.

| Build | Early enabler | Mid/late payoff | Growth, tradeoff, validation |
| --- | --- | --- | --- |
| Reconnaissance / hunter | Scout Report, Tripwire, Last Dispatch, Asylum case files | Hunting Ledger, Familiar Face, Red Catalogue, Inspector Hale's Reward, Perfect Reading | Information becomes rank, tempo or silver. Separate comparisons/positive identification from actual combat reveals; no false triggers. |
| Assassination company | Rank 1 assassins, Dynamite, Burglars' mobility | Red Fuse or Black Powder, Executioner's Contract, Gilded Blade, Anatomical Studies | Extra actions or adjacent strength feed further assassinations and recruit drafts. Do not let a boosted attack bypass traps or the Volume restrictions. Test both evolution branches independently. |
| Veteran spearhead | Grand Army Formation, Forward!, Blooded, Battle Rhythm | Spearhead, Officer's Guard, Officer's Wager, Chain of Command, Blood on the Bayonet | Growth through kills and support; preserve risks of exposed officers and rank-1 counters. Test same-turn rank bonuses only with legal extra attacks. |
| Funeral procession | Martyrs, Last Will, Brotherhood | Martyr's Testament, Funeral Bell, Order's raising, Hollow Return | Falls provide rank; returns can yield steps. A return must not be counted as a new permanent recruit or trigger an unbounded recursion. Sanity is the check. |
| Sapper expedition | Dig's walls and burrows, Annotated Catalogue, Forgery-sense | Engineers' Union, Salvager's Pact, Engineer's Kit, Mason | Breaches create route and economy; account for turn cost and enemy use of tunnels. Salvager rewards enemy trap clears, not deployment of own traps. |
| Wire and counterfeits | Watch's Bell Snare/Drop Grate, Tripwire, trap placement | Iron Foundry, Surveyor's Pegs, moving wards, Lit Corners | Selective forward placements, corridors and concealed alternate route; not every forward trap should be used. Test Hound counters and wire endpoint destruction. |
| Reserve tide | Kennel queue or unusually deep roster | Reserve Battalion, Second Line, Emergency Commission, Final Muster | Distinct arrival conditions compete for available reserves and back squares; not automatic synergy. Track eligible reserves and unused charges. |
| Deception / fencing | Burglars' masks, Jemmy, discounted trader | Nameless Army, False Colors, Black Market, Mercenary's Charter | Hidden movers and purchases create new drafts. A paid reveal or mask must still update deduction truthfully. |
| Engine works | Parts, steam, waiting, Overhaul | Repair specialists, Copying Press on suitable abilities, Funeral Bell on return | Heavy pieces trade frequency for powerful turns. Test the steam threshold and train break, not just raw rank. |
| Bargained mind | Lidless, Pale Hunger, Quiet Mind, Hungry Shelf, Borrowed Hours | Sanity economy supporting rites, raising and controlled risk | Pale Hunger needs an actual hidden kill and starts exposed; Quiet Mind removes fall toll only, not all sanity losses. Mutations still have liabilities. |
| Relic multiplication | Twin Glass, Copying Press | Any compatible additive trigger, especially recruitment or economy | Extreme runs are welcome; test legal action bounds, event termination and copy semantics. Do not assume doubling applies to curses or capped mutations. |

Instrument: per fight count offered/taken/fielded, eligible triggers, actual activations, unused charges, silver/parts/sanity earned/spent, new recruits, winning route and turns. Sample matched seeds per expedition and Terror. Separate full simulations from static validation and human enjoyment.

## 2. Expedition identity

| Expedition | Promise | Two intended builds | Failure mode to avoid |
| --- | --- | --- | --- |
| Grand Army | A few experienced men become an army worth following | Veteran spearhead; defensive colour guard | Same strategy as a generic high-rank army; free promotions remove meaningful unit choices |
| Dig | Terrain is a resource | Breach-and-salvage; mobile sapper corridors | Spending turns digging without tactical or economic payoff |
| Burglars | Take what you need without showing your hand | Assassination crew; concealed commerce | High silver makes every decision trivial; deception merely cosmetic |
| Order | Turn loss into supernatural strength | Funeral procession; lucid pool control | Raising ignores sanity; fusion is always better than keeping two soldiers |
| Kennel | The pack matters more than individual rank | Swarm flank; reserve flood | Board congestion; reserve relics that cannot enter |
| Asylum | Know the horror and turn it against itself | Case-file hunter; low-sanity restraint | Control makes all masters helpless; high-sanity play is irrelevant |
| Works | Assemble and operate a machine | Steam assault; repair/parts engine | Waiting is dull and engine-heavy roster has no movement choices |
| Watch | Control where a horror can safely walk | Wire corridor; moving-grate assault | Every placement the same; immobile traps block the player's own options |

Keep identity asymmetrical. No requirement that all factions have equally many bespoke upgrades; every faction should have at least two credible routes through the same common content. First measure the existing doctrine triggers before inventing a new resource.

## 3. Enemy encounter design

Implemented here: each of the 32 named standard/elite encounters gets a 1.5× preference for an existing AI temperament. This is a tendency, not a forced solution. Skill gates, recent-temper suppression, the Asylum answer, deterministic fight seed and existing host composition are preserved. A placed or already-drawn fight retains its temperament. Masters retain their own.

Next: encounter-specific detachment libraries, not another AI. Each should have three tested variants with one signature, adequate counterplay and a comparable threat budget. Preserve the actual enemy composition shown on arrival.

| Encounter | Signature | Suggested next tactical variation |
| --- | --- | --- |
| Lower Stacks | Officer + trap, patient | Protected lane and decoy nests, alternate trap position |
| Long Tables | Fast moth probes, hungry | Runner wave with a slower officer behind |
| Drying Hides | Two hounds, patient | Trap-clear pressure through either flank |
| Paper Press | Two seers, searching | Expendable probes before officer advances |
| Hymn Board | Two assassins and martyr, cunning | Bait an exposed high rank; counter via low ranks |
| Ossuary | Twin seers with officer, searching | Deduction pressure and careful lane scouting |
| Narrow Gallery | Two hounds and trap, patient | Choke defense; allow two viable approaches |
| Bellows | Heavy ranks 6/7, hungry | Slow armoured front with weak exposed flank |
| Gauge Room | Two assassins, cunning | Officer bait and late objective pressure |
| Ribbed Passage | Double captains and hounds, hungry | Twin officer advances; weaker protected reserve |
| Mirror Pool | Multiple rank 1s, cunning | Ambush-heavy host; not a copy of the player's army |
| Warm Silt | 7 with twin seers, searching | Strong guardian plus scouting wing |

Avoid handcrafted exact square coordinates: derive placements from the existing legal layout generator, keep randomized hidden identities and test every board variant. The player should learn a room's *problem*, not memorize its answer.

## 4. Master encounters: keep the good mechanics, sharpen decisions

| Master | Existing identity | Test/improvement |
| --- | --- | --- |
| Tall Curator | Trap wall; clearing first trap wakes shuffle | Teach a player to identify or flank the keep; preserve at least one route without perfect sapper synergy. |
| Watchman | Withdrawals; periodic lamp after turn 20 | Measure whether rushing or setting a safe lane are both credible. |
| Restorer | Warlord death wakes mending | Offer a reason to postpone the apparent best kill; verify revival cannot repeatedly undo earned progress. |
| Lodger | Trap wall; wakes after four losses | Pressure objective versus attrition, not another Curator fight. |
| Vigil | Martyr-heavy host; half fallen wakes reinforcements | Killing singers versus bypassing them should be a choice; test low-sanity Order. |
| Follower | Pursuit and follow twist | Bait pursuit into a bad lane; keep board escape routes. |
| Mourner | Grief reveals allied pieces; three player losses wake | Make sanity loss predictable and defense viable; avoid double penalties from a single action without clear feedback. |
| Unpicker | Mending and reinforcements after losses | Prioritize a path to the Volume rather than grinding infinite replacements. |
| Climber | 40-turn objective deadline, engine immunity | Ensure movement and breach builds shine, while ordinary rosters retain a legal path. |
| Moth-Mother | Runner pack, hungry | Force flank/spacing choices; avoid simply increasing the swarm count. |
| Sleeper | Mirrors fielded army and doctrine; timed wake | Test whether recruiting powerful units still feels rewarding despite copy. Prefer a future fixed final host if mirror undermines progression, but do not silently remove signature. |
| Mare | Mirror and grief, officer death wakes lamp | Differentiate via concealment/sanity planning rather than higher copy count. |

Every ordeal should present a readable rule before commitment and at least two tactical responses. Review the master fight preview for wake condition and remaining turn count, without revealing hidden deployment.

## 5. Decision audit

1. Recruit vs relic vs drill: do not force equal values. Early missing sapper or mover should make recruitment valuable; once the field is full, specialize or build reserves. Track empty field slots, role coverage, bench count and first floor of full lineup. Expose the actual availability of reserve slots before a choice.
2. Promote vs retain calling: higher printed rank can lose a rank-specific role. Test assassin-to-seer and runner-to-sapper against the actual retained/replaced quirks. Show what is lost, not just new rank.
3. Rest vs study vs refit: evaluate opportunity cost by sanity and upcoming master. Rites must provide a deliberate plan rather than heal being always optimal.
4. Buy vs save: early economy relics can pay out; late economy relics can become dead offers. Record remaining trader visits and payoff horizon, not an arbitrary global price cut.
5. Risk vs route: elites yield featured recruits and relics, but skipping one should sometimes be strategically correct. Audit seeds with and without recruit rooms; every route need not provide the same reward count.
6. Defeat information: preserve per-fight recovery of ordinary casualties; do not introduce unconditional permadeath. If a player spends a scout, the deduction gained must remain visible and actionable.
7. Rare discoveries: eligibility should arise from the run the player actually built, rather than a universal random reward. Costs explicit, no requirement to accept.

## 6. New relic design candidates (not yet implemented)

These are original proposed mechanics, not aliases for an existing relic. Implement only after the new baseline is measured. Each needs unique art, effect text, stack behavior, rule report, AI honesty regression, and focused tests. Start with one at a time.

| Relic | Proposed effect (one copy) | Counterplay / constraints |
| --- | --- | --- |
| Surveyor's Chain | Once per fight, clearing a trap marks the adjacent hidden enemy nearest the cleared square as above or below rank 4; if no candidate, keep the charge. | Truthful comparison, never the Volume; stacks add charges. Distinct from prodding or automatic full reveal. |
| The Empty Cartridge Box | First friendly rank-1/2 to fall in each fight leaves an unspent charge; on your next turn a different rank-1/2 may spend it to move one extra empty square. | No attack, no same-turn loop, no permanent loss assumption; copies add eligible falls, obey action limit. |
| The Second Muster | First reserve that arrives each fight gives the adjacent friendly mover of your choice one rank on its next attack. | No arrival means no effect; actual reserve entry only, not any resurrection. Copies add rank, not arrivals. |
| The Clerk's Carbon | Once per floor, a successful assassination against an already identified enemy produces a discounted targeted drill choice after victory. | No reward from ambiguous comparisons; ordinary fight rewards unchanged. Copies grant extra qualifying activations, not infinite rerolls. |
| Tide-stained Psalter | The first attack win by each resurrected friendly mover per fight recovers 5 sanity. | Revival not a free heal by itself; no proc on surrender or enemy return; each distinct friendly piece can trigger once per fight regardless of repeated returns. Copies add 5 sanity per activation; recovery respects the sanity maximum. Provisional, pending playtesting. |
| The Broken Spring | After a machine spends full steam and wins, it may transfer one steam to a nearby machine instead of taking its bonus step. | Choice, not additional free turn; works only on legal recipients. Copies expand eligible recipient range, not steam creation. |
| The Watchman's Chalk | When a friendly trap is cleared, its square is marked until your next turn; the first friendly mover entering it gets one rank on its next attack. | Trap must actually be cleared; no rank for merely deploying or moving traps. Copies add rank, with expiry. |
| The Unposted Letter | First time per fight an enemy withdraws from a friendly attack, learn a truthful comparison for one other nearby hidden enemy instead of taking a movement bonus. | No objective revelation; choice costs movement benefit if available. Copies add comparisons within radius. |

Avoid adding blanket +rank effects just to inflate power. The highest-priority additions are Second Muster, Tide-stained Psalter and Clerk's Carbon because they reward specific assembled builds using existing systems.

## 7. Rare discoveries

Implemented: two conditional Unknown rooms, each with a costed choice and a free recovery choice.

- The Unclaimed Dispatch, floor III+, requires two rank-2 scouting roles. Spend 35 silver and 8 sanity for Red Catalogue; leave it for +4 sanity.
- The Commission Ledger, floor IV+, requires three low-rank movers. Spend 50 silver and 6 sanity for Officer's Wager; leave it for +4 sanity.

The rare gate uses a separate stable hash of run seed, floor, node and number of resolved/drawn events; approximately 3% of eligible Unknown room visits. At most one rare room per descent, even through ordinary repeat fallback. The rare choice is a direct named relic acquisition, not a change to normal rarity/pity or rotation. These provisional costs and gate are design choices; no human playtest has validated them. Do not increase ordinary event frequency.

Further designs (not implemented):
- The Empty Carriage (floor III+): offer a rare specialist at a substantial silver cost or leave with supplies; favor neglected support roles rather than guaranteed warlord.
- A Letter from the Post (Grand Army, established veteran): accept a deliberately awkward side-grade for a soldier with a rare compatible ability; never lose the unit automatically.
- The Brass Cradle (Works, floor V+): exchange parts for a unique refit, or leave with sanity. Use existing refit validation.
- The Fifth Hymnal (Order with a rite): trade one unspent reading for a distinct mutation choice; never delete the entire ritebook.
- The Cellar Map (Dig or Watch, trap-clearing build): a rare marked detour to a named preset elite with an explicit reward. No new map branch until architecture supports it.

## Validation and next work

The branch adds focused tests to the existing npm-test-listed test/tempers.test.js: encounter names and preserved cores, seed-based rare gate and repeat exclusion, and exact reward costs/decline behavior. Tests need execution; this audit did not run a local checkout. Existing Pages publishing is not a substitute for full gameplay review.

1. Run npm test and a browser smoke test, then review changed tempo distributions on matched seeds; check that the existing memo and Asylum tests remain green.
2. Compare 8 expeditions × opening/early/mid/late lineup × normal/elite/master; run paired seeds on main and this branch. Record wins, turns, trigger activation and sanity, not just host strength.
3. Implement the proposed encounter detachments and new relics one at a time only after the comparison. Use individual commits with tests. Check named specialists, quests and unusual events for interaction with the roster changes.
4. Human test the opening through floor III with Grand Army, Dig and Burglars, then the other expeditions. Ask players what build they were pursuing without prompting them with a build name. If they cannot describe it, fix visibility and payoff before adding more content.


## Owner-approved implementation scope
Only the eight relics and the two rare rooms are implemented in this branch. Encounter temperament reweighting and new synergy hints were removed. No other audit proposals are approved. Clerk training costs 23 silver (45/2 rounded up); rare offers use the separate 3% eligible-room gate. All new relics use unique sprites and explicit effects; no combination recipes are added.
