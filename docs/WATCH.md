# Wrenhaven Watch (eighth expedition) — design proposal

Status: **proposal only** (not in `STARTS` yet). Owner approval before build (`docs/FACTION_CONTENT.md`).

## One-line pitch

**The town’s night watch:** a thin line of **sentries who never leave their post** and **traps that punish anyone who walks forward.** Learn by attacking, but the Watch wants the horrors to trip wires and bark their shins on iron.

## Visual identity (how they read beside the other seven)

| Faction | Silhouette / palette | Watch contrast |
| --- | --- | --- |
| Grand Army | Navy brass, parade kit | Watch is **civic slate-grey**, not military blue |
| Burglars | Green capes, jemmy | Watch is **upright and lantern-lit**, not crouched |
| Kennel | Dogs, snares | Watch traps are **street iron** (grates, bollards), not countryside gin |
| Dig | Spades, leather dust | Watch **does not break ground**; it **closes lanes** |
| Order | Mauve robes | Watch is **Protestant municipal**, lanterns and maces |
| Asylum | Restraints, linen | Watch **pins the board**, not the horror’s wrists |
| Works | Walking machines | Watch is **flesh-and-iron posts**, slow humans + fixed traps |

**Palette:** `lead` / `navy`-as-slate coats (`#505a6e`, `#32394c`), **warm lamp amber** (`#f2b85c`, `#fff1c4` core), **cast iron** boots and trap jaws (`#1a1c22`, `#363a42`). Lamp light is the accent — not violet (horrors) or moss (success).

**Rank silhouettes (sketched in `js/art-watch-draft.js`, preview `tools/watch-preview.html`):**

| Role | Name (proposed) | Sprite read |
| --- | --- | --- |
| 7 | **Captain of the Watch** | `fig.watchman` — long coat, hook lantern (same family as floor Watchman boss, yours not violet) |
| 6 | **Sergeant** | Watchman + **rattle** raised (`item.lamppole83` recoloured) |
| 5 | **Inspector** | **Bellman** coat (`enc.bellman276`) in slate, no parade eagles |
| 4 | **Beadle** | **`fig.watcher`** — hunched lantern on pole, civic creep |
| 3 | **Sawyer** | **`item.snare` + wire coil** at belt; no spade |
| 2 | **Street Urchin** | **`fig.shutboy109`** in lead/grey, lamp in off hand |
| 3* | **Lamplighter** (seer) | **`enc.daw271`** or hand lantern on pole |
| 1 | **Spring-gun** (assassin) | Low crouch, **`enc.cat275`** silhouette with tripwire spool |
| martyr | **Bollard** | **Iron post + chain** — reads immovable at a glance |
| mine | **Man-trap** | **Sewer grate / bear jaw** — flat, urban, not torpedo or bell-wire |

\*Seer stays rank 3 in rules; name is flavor.

Draft pixels: `dw_*` in `js/art-watch-draft.js`. Port recipes: `watch` in `tools/port-wrenhaven.js` `PARTIES`.

## Field and army weight

- **Cap: 14** — one more than default 13 so the player can **field three traps** without giving up the middle.
- **Starting weight 25–27** like everyone else: e.g. **2 traps**, heavy 5–6 line, two 3s, three 2s, rest 4s/1s — fewer specialists than Kennel, more traps than GA.

## Themes (one or two, per `EXPEDITIONS.md`)

1. **Traps as the main weapon** — relics and track reward tripwires, barbed, covered pits, elastic swaps; sappers clear, everyone else dies on grates.
2. **The unmoved post** — pieces that **have not moved** anchor the line (ties, alarms, ledger marks). Moving is for runners and the one signature burst, not the whole army.

Avoid duplicating **Grand Army Hold the line** (unmoved wins ties when attacked): Watch ties should require **a trap beside you** or **you are a trap/sentry type**, not any buddy.

## Doctrine (proposed name: **On the beat**)

Short rules text:

- Your **traps may set up on the front row** (one row further forward than default deploy).
- A piece of yours **wins a tie when attacked** if it has **not moved** and **a trap of yours is beside it** (orthogonal).
- Your **traps start with Tripwire** for fights you bring them (faction-only; not global Tripwire relic — or stack with it if held).

Engine sketch: `mods.beatFront: true` (deploy rule), `mods.wardTies: true` + `fightOpts` tie check with unmoved + adjacent friendly `mine`, `mods.tripwire: 1` scoped to `startId === 'watch'` via relicEffects merge only for Watch (or `only` quirk on traps).

Honesty: public unmoved state + trap adjacency; tripwire facts unchanged.

## Signature (proposed: **The Rattle**, key G)

Once a fight, **free of the turn:** choose a revealed horror (not the Volume) beside **any unmoved piece of yours**. It **cannot move** on its **next** turn (may still attack). The horrors are told a rattle sounded, not which piece rang.

Different from **Asylum Restraint** (three turns, straps one piece) — this is **one turn**, **area-ish** (any unmoved sentry), **free**, no committal fantasy.

## Track (proposed: **The ward ledger**)

- Each fight, **each of your unmoved traps or martyrs** (Bollard) earns **one mark** (shown on the run).
- Every **3 marks** (spend at rest or auto on threshold): choose — **+1 trap** in the next fight’s deploy pool (temporary mine token), **teach one trap Barbed**, or **+5 silver** (bribe the clerk).
- Horrors destroyed **by your traps** add a mark as well (rewards actually springing traps).

Grows the expedition without unlimited trap count (marks spend down).

## Second feature (placement — unused kind: **horror setup reading** lite)

**Beating the rounds** (deploy, key W, once): **swap two traps** on your half, or swap one trap with one **unmoved** non-trap on the back two rows. Does not move officers into the front row. Teaches setup without Dig’s wall cuts.

## Content bank (S = supplements, C = branches)

| Kind | Idea | Tag |
| --- | --- | --- |
| Relic S | **Clerk’s Ledger** — Covered Pit trades may use unmoved traps as partners | trap |
| Relic S | **Resin lantern** — Lit Corners also on your front-row traps | fort |
| Relic C | **Broken curfew** — Walking Wards, but only traps that have never moved | trap |
| Unit S | **Gatekeeper** (4, Steady fixed) at Watch trader after 2 trap kills in one descent | — |
| Quirk S | **Posted** (`only: 'watch'`) — unmoved: Wary draw-back once a fight | — |
| Rest S | **Night in the box** — one piece (yours) cannot move next fight; +2 marks | — |
| Variant C | **The Paving variant** — cap 16, only one 6/7, but four traps in the start list | — |
| Unlock | `{ floor: 6 }` or win with 3+ traps in final lineup | — |

Check `docs/FACTION_CONTENT.md` §3 before adding “fights one rank higher” or plain unmoved ties.

## Masters and terors

- **Masters** that **ignore traps** or **move through unmoved pins** are the natural ordeal answers (Terror 2+), not expedition mods on horrors.
- **TEMPER_MIRROR** entry: `watch: 'patient'` (sits back, lets you trip yourself).

## Tests / build checklist (when approved)

1. `defineRule` / `MOD_DEFAULTS` comments for `beatFront`, `wardTies`, `rattle`, `beatRounds`.
2. `test/expeditions.test.js` never-misleading fights for Watch.
3. `EXPEDITIONS.md` row, wheel `short`, `partyOpen` unlock.
4. Re-run `node tools/port-wrenhaven.js` with Wrenhaven checkout; replace `dw_*` drafts with `pp_watch_*`.
5. `npm test`, push branch + `main`.

## Open questions for the owner

1. **Name on wheel:** “Wrenhaven Watch” vs “The Watch” vs “The Night Watch”?
2. Should **Bollard (martyr)** be a **person chained to a post** or a **literal post** (no human face)?
3. Is **front-row traps** too strong with Burglars’ disguised traps, or is that cross-faction synergy desired?
4. Signature: prefer **The Rattle** (freeze one horror) vs **Spring the line** (once a fight, one trap moves one square and returns unmoved)?