# Gameplay Expansion Engine 1.0

## Rulesets and variants

Classic remains the default. The match form keeps ordinary controls together and folds the inventory editor and saved rulesets into **Advanced rules and saved rulesets**. Saved rulesets support up to 24 records, with descriptions, rename, duplicate, reset, delete, JSON export and versioned `DRR1.` share codes. The editor validates an import before applying it. An online host's selected rules, capacity and eligible refill shares are visible in the lobby. Changing rules clears readiness. The rules stay fixed through an active series.

Capacity is 1–6. Opening and refill quantities are 0–4 before Adaptive modifiers. A custom weight of zero removes the module. The editor displays normalised base shares among equally weighted eligible modules. Inventory history, duplicate limits and remaining stock affect the eligible distribution at the time of a draw. Custom pools use their explicit weights and opening eligibility. Ordinary matches keep their existing recovery ramp and opening constraints. One-power rules exclude both recovery modules from eligible supply.

| Variant | Entry points | Rules |
| --- | --- | --- |
| Classic | Singleplayer, Online, Pass & Play | Existing core rules. Advanced settings apply only when selected. |
| Resource Draft | Online, Pass & Play | Each player picks up to the starting inventory limit. Pick order is A–B–B–A. The public market has one copy per module when it can fill both kits, or two otherwise. Each player can take one copy of a given module. Draft picks and the current picker recover in the same room. |
| Limited Stock | Singleplayer, Online, Pass & Play | Opening kits and refills draw from a finite shared inventory. The default six-power pool has 24 copies. Enabled modules get one plus their weight divided by 18, rounded up. Refills alternate first delivery by round. Players see the total reserve. The per-module reserve stays with the authority. The queue continues when supply runs out. |
| Adaptive Grid | Singleplayer, Online, Pass & Play | Round conditions repeat Stable, Lean, Surplus. They change the refill limit by zero, minus one or plus one respectively. The HUD announces the next condition and its refill count before the round. Capacity and duplicate rules still apply. |
| Mirror | Singleplayer, Online, Pass & Play | A randomly generated opening kit is copied to both grids. Decisions and refills proceed independently. |
| Strategic Puzzle | Workshop, two players on one device | Both players receive the same deterministic scenario. A device handoff separates attempts. Scores and individual timelines appear together after the second attempt. |

Protocol 9 carries the draft checkpoint and public variant fields. Both players should refresh before opening a new room. The host keeps pulse order, private scans and hidden inventory in its own state. Draft picks and Mirror opening equivalence are public parts of their respective rules. Completed ordinary matches and variants continue to use the existing history and replay systems. The relevant round log includes Stock or Adaptive state, and the draft order is available retrospectively.

## Expert, Workshop and progression

Expert uses up to four item-planning steps with a 420-outcome allocation and a three-route public forecast. It can use the conditional raw pulse probability it legitimately observed before activating Inverter. The five existing personalities receive a modest Expert-only emphasis on their established item preferences. Easy, Medium and Hard retain their ordinary policies. AI supports Stock, Adaptive, Mirror and valid custom pools. Draft requires two humans. Strategic Puzzle reserves its two competitive attempts for players sharing a device.

Workshop edits power, both inventories, authored or seeded queues, starting seat, shields and active modifiers, environment, and objectives. The supplied training grid sends each route to the operator. A puzzle uses its starting queue and gives the operator at most 16 actions. The editor rejects malformed definitions and obvious impossible objectives. It does not attempt exhaustive puzzle solving. Collections, a 24-entry library, JSON and bounded `DRS1.` codes are local. Successful personal solutions keep a bounded replay of the best score and a fastest-time record. The two-player comparison can review both traces on its result screen.

Successful Workshop scores use 1,000 plus 20 per remaining operator power plus unused actions. Unsuccessful attempts score zero. Equal scores tie. Workshop solutions never count as official Mastery stars, lifetime matches or ordinary victories. Progression reads official Campaign and Mastery progress separately, then tracks verified achievements, robot records, series wins, streaks and up to 32 distinct Workshop results. Amber, Oxide and Copper accents are optional and visual.

Analytics uses retained completed match records. It includes mode and variant filters, ruleset and local-room comparisons, starter results, series, duration distributions, a recent win-rate trend, observed item use and direct power changes on activation. New records add deal counts and round-opening inventory totals. Availability and inventory sample sizes reflect the records with that telemetry. Item figures describe observed usage, including when the AI or player chose to use a module. They do not estimate an item's independent causal effect.

## Balance validation

Node.js 24 can reproduce the baseline and variant comparisons. Run benchmarks from the expansion checkout and keep the old checkout alongside it.

```sh
git worktree add --detach ../dead-relay-pre-expansion 7df3490
node competitive-balance.mjs 25000 20301018 6 ../dead-relay-pre-expansion > baseline.json
node competitive-balance.mjs 25000 20301018 6 > ordinary-after.json
node tools/expansion-balance.mjs 25000 3171732571 6 > variants.json
node tools/expansion-setup.mjs ../dead-relay-pre-expansion 5000
node --test test.mjs
```

The 50,000 ordinary baseline matches and equivalent revised run matched exactly after excluding wall-clock timing. A separate 50,000-attempt validation uses independent seeds, rotates the five personalities, and swaps seats across two legs of each seed. Draft simulations use legal public picks from a seeded simple policy, then use the same AI as the other duels. Puzzle validation applies the same policy to both copies of each seeded challenge. These results describe the tested bots and scenarios. Human balance and unusual builds need playtesting.

| Profile | Attempts | First-player wins at equal difficulty | Median / p95 / longest routes | Items dealt / used per duel | Decisions with at least one scored item alternative |
| --- | ---: | ---: | --- | --- | ---: |
| Limited Stock | 8,334 | 51.5% | 21 / 30 / 41 | 17.5 / 15.1 | 62.2% |
| Adaptive Grid | 8,334 | 52.2% | 22 / 40 / 73 | 18.2 / 16.1 | 58.5% |
| Mirror | 8,334 | 53.5% | 22 / 40 / 79 | 18.9 / 16.8 | 59.8% |
| Resource Draft | 8,334 | 51.5% | 16 / 29 / 54 | 15.6 / 13.3 | 61.4% |
| Six-slot custom pool | 8,332 | 51.4% | 29 / 50 / 101 | 31.4 / 26.6 | 65.8% |
| Strategic Puzzle copies | 8,332 | — | — | — | — |

All 50,000 attempts completed, with zero invalid actions or mismatched paired puzzle scores. The fixed puzzle policy solved 6,912 of 8,332 attempts. In a same-seed comparison, reducing Stock from its initial larger reserve and contesting single draft copies reduced the measured starter edge from 53.8% and 53.3% to 51.5% in both. The final Stock reserve emptied in 4.5% of matches and averaged 6.5 remaining copies. Mirror removes opening-kit inequality, while first initiative and later random outcomes still matter.

Expert won 49.2% of 5,200 head-to-head tests against Hard across the five duel profiles. The current sample does not establish a strength advantage over Hard. Expert beat Medium 55.0–61.8% by profile. Hard beat Medium 56.8–63.4%, and Medium beat Easy 66.0–77.6%. The wider hypothetical next-round search was rejected after more than doubling cost on the tuning sample with no aggregate win-rate gain. Expert mean decision time was 0.33–0.40 ms in the four variant duels, with p95 at most 1.1 ms. The six-slot custom setting took 0.71 ms mean and 3.2 ms p95. These are development-machine measurements during worker runs.

## Performance and browser verification

Use the existing local browser benchmark with Edge and an installed Playwright module. Run both revisions from this checkout, with the same options. `DR_REDUCED=1` enables reduced motion in the fixture. Each revision runs four ordinary two-client matches through the same local mock relay. It records input feedback, action downtime, rematch time, guest refresh recovery, frame intervals, Chromium counters, relay traffic and browser storage. The separate setup benchmark measures match-authority initialisation without rendering.

```sh
node tools/multiplayer-benchmark.cjs ../dead-relay-pre-expansion Standard edge 4
node tools/multiplayer-benchmark.cjs . Standard edge 4
```

The setup microbenchmark took the median of seven 5,000-match blocks. It measured 32.9 µs for original Classic, 29.0 µs for revised Classic, 37.3 µs for Stock, and 9.0 µs for Mirror. Mirror draws one kit and copies it. Draft setup has human input between the room and match phases.

| Four-match Edge sample | Before | After |
| --- | ---: | ---: |
| Input feedback mean / p95 | 11.9 / 16.6 ms | 12.0 / 14.8 ms |
| Action unlock mean / p95 | 526 / 565 ms | 496 / 579 ms |
| Rematch preparation mean | 485 ms | 456 ms |
| Guest refresh recovery, one attempt | 3,911 ms | 422 ms |
| Frame interval p95 | 17.0 ms | 17.1 ms |
| Cumulative layout / script time | 55 / 160 ms | 37 / 77 ms |
| Gameplay HUD retained | 20 / 24 actions | 20 / 24 actions |
| Initial resource transfer | 515 KB | 610 KB |
| Ciphertext sent across the mock relay | 57.0 KB | 56.7 KB |
| Host heap after forced collection, first match / last result | 3.00 / 3.61 MB | 3.15 / 3.80 MB |
| Host tracked DOM nodes, first match / last result | 616 / 663 | 126 / 173 |
| Host local storage at last result | 22.9 KB | 26.2 KB |
| Host session storage at last result | 8.8 KB | 9.5 KB |

The modal now releases its setup fields when the match starts. Additional code and saved analytics increase initial transfer and retained storage. The HUD retention count is unchanged. One recovery sample is sensitive to mock relay retry timing and should not be treated as a general speedup. Separately, the final six-match mixed-variant browser fixture resumed the draft in 4.0 s in Edge and 3.9 s in WebKit.

Controlled Edge and phone-sized WebKit sessions played an alternating best-of-three Resource Draft, followed by Stock, Adaptive and Mirror. Both browsers tested lobby refresh, an interrupted draft pick sequence, active Adaptive recovery, readiness invalidation, series locking and guest information boundaries. Tablet-sized WebKit completed a local draft with reduced motion, and the interface fit both phone orientations. Workshop authoring, a completed solve, timeline playback, paired Strategic Puzzle, the ruleset editor and Expert Stock were exercised locally in Edge and WebKit. Both browser runs used Compatibility mode. Physical devices and the public relay remain outside the measured sample.

All 129 regression tests passed. The seeded campaign comparison matched all 2,400 samples. The original Campaign, official Mastery, core balance, pacing preferences, existing account-free hosting and legacy saved data remain in place. Scenario validation checks supported structure and readily identifiable impossible cases. It cannot prove solutions for arbitrary authored content. Bounded local history limits analytic lookback, and Expert's practical advantage remains a playtest question.

[Desktop draft](expansion/desktop-draft.png) · [Mobile rules editor](expansion/mobile-rules.png)

## PR #22 review corrections

Decision Analysis accepts the same six-slot inventory limit as custom rulesets. The existing version 1 notebook remains readable, including historical records of retired modules. Completed notes still require the corresponding match and local seat. Online refreshes restore the local seat's accepted notes from its tab checkpoint, and a pending guest note is promoted only after the host confirms that action. Both sets of notes stay in the owning browser. Earlier decisions that were dropped at capture have no observation to recover.

The regression fixtures cover capacities 1–6, persistence and refresh for both online seats, and a pressure alternative that uses the sixth slot. Controlled two-client Edge and WebKit runs also completed a six-slot match after a host refresh and an interrupted guest action, then opened Decision Analysis on both clients.

### Expert investigation

The default three-module turn limit makes Expert's fourth item-planning step unavailable in ordinary matches. A deeper public route forecast also extends a model that cannot predict the rival's concealed modules. The initial screen varied route depth, confidence, resource weighting, terminal scoring, item branching and the model of an unknown Steal. Greater depth alone provided no consistent gain.

Each validation batch ran 3,600 seeds with both seat assignments, cycling through all five robots and six profiles (Classic, Full Variable, Stock, Adaptive, Mirror and six-slot Custom). The starting grid stayed fixed while the AI seats swapped. Seeds advance by `0x9e3779b1` per pair. The initial screen used seed `2381934287`.

| Expert policy against unchanged Hard | 3394875281 | 1406863789 | 1680249079 |
| --- | ---: | ---: | ---: |
| Original | 49.57% | 50.29% | 49.71% |
| Lower confidence in routes when rival holds modules | 49.85% | 50.51% | |
| Hard-style settings with Expert's own Inverter inference | 50.51% | 51.07% | |
| Three-route forecast only when rival has no modules | | 51.14% | 50.56% |

The conditional forecast gained 0.85 percentage points in each of its two trials. Almost all of its extra wins came from the starting seat. In the final paired holdout, its approximate 95% interval for the change was −0.22 to +1.92 percentage points. Mean decision time was 0.224 ms versus 0.223 ms for the original. The tested policies completed every validation match without illegal actions. This is insufficient evidence of a meaningful general advantage, so the PR retains Expert's existing policy and the existing Classic rules.

All 130 regression tests passed after the review corrections.
