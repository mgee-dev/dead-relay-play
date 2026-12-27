# Item Engine 2.0 AI follow-up

## Findings and changes

- The old item search spent a shared node budget in branch order. Scans and randomized queue edits added more possible outcomes, so early branches could receive combo search while later branches got only an immediate route. Medium and Hard now budget a complete follow-up layer across each possible observation before deepening. Easy and campaign decisions use their previous search.
- The old planner treated most held items as fixed value and only credited replenishment after the last pulse. Medium and Hard now account for duplicates, open inventory slots and distance to refill. Their grid evaluation includes a simple endurance estimate. Hard also searches two future public routes and considers an available module on its own retained turn. Opponent options are estimated from public hand size and queue counts. No opponent hand, private scan or queue order enters the planner.
- Spectrum and Equilibrium had a search-depth problem as well as a legitimate cost in inventory space. Generator now weighs the benefit of preserving a favourable round against delaying replenishment. Delay remains situational. The AI skips rotation without private evidence because it cannot improve the public odds, and skips a perfectly balanced even Equilibrium without private evidence. The game still accepts both actions under its existing rules.

## Independent validation

Main is `3e79f39`. Initial PR is `1532305`. The pooled results below use seeds `418901` and `971027`, separate from tuning seed `87041`. Each release and preset ran 5,400 Hard mirror games and 5,400 difficulty-pair games. The sets rotate through all five robot personalities and swap seats for each seed. No rejected actions or unfinished matches occurred across the 64,800 pooled games.

| Preset | Revision | Hard beats Easy | Medium beats Easy | Hard beats Medium | First-seat wins | Comebacks | Pulses/game | Rounds/game |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Classic | Main | 76.2% | 69.1% | 59.4% | 51.5% | 35.2% | 22.46 | 4.74 |
| Classic | Initial PR | 70.1% | 63.7% | 56.9% | 52.7% | 32.4% | 21.41 | 4.51 |
| Classic | Revised | 72.2% | 67.4% | 54.4% | 51.1% | 31.1% | 19.99 | 4.30 |
| Full Variable | Main | 93.8% | 84.2% | 70.0% | 53.0% | 52.0% | 34.76 | 5.38 |
| Full Variable | Initial PR | 77.7% | 75.9% | 58.3% | 51.5% | 47.4% | 31.24 | 4.68 |
| Full Variable | Revised | 82.8% | 77.9% | 57.8% | 52.5% | 46.4% | 28.47 | 4.29 |

A separate same-pool head-to-head at seed `418901` held the game rules constant. Revised Hard beat initial PR Hard **52.6% in Classic** and **56.8% in Full Variable**. Revised Medium beat initial PR Medium **53.8%** and **53.3%**, respectively. These add 14,400 games with zero rejected actions and zero unfinished games. Medium and Hard both improved against Easy, but Hard's lead over Medium narrowed. In Full Variable, the revised first-seat rate was 53.1% on the first validation seed and 51.4% on the second. The original tuning seed measured 54.4% after the revision, compared with 57.3% on main and 51.0% in the initial PR. The first-seat improvement over main was partially retained and varied by seed.

A comeback is a win after trailing by at least two power. From main to the initial PR, Full Variable fell from 1.49 to 1.43 trailing seats per game and from 34.8% to 33.1% wins per trailing seat. After the revision those figures were 1.41 and 32.9%. Classic moved from 1.26 to 1.23 to 1.20 trailing seats per game, with conversion at 27.8%, 26.4% and 25.9%. Shorter games offer fewer opportunities and conversion also fell slightly. The move from main changed item availability and the space of legal strategies together. The same-pool comparison shows the AI itself also affects match length. These figures do not isolate individual drop rates or predict human outcomes.

## Usage and combinations

Share of dealt items used in Hard mirror matches. Main predates the four queue modules.

| Item | Classic main | Classic initial | Classic revised | Full main | Full initial | Full revised |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Spyglass | 97.5% | 98.0% | 96.8% | 95.8% | 98.1% | 97.2% |
| Discard | 97.1% | 97.6% | 96.3% | 94.1% | 97.2% | 96.1% |
| Jammer | 96.7% | 96.7% | 95.8% | 94.4% | 96.9% | 95.4% |
| Inverter | 66.6% | 70.0% | 78.5% | 81.1% | 86.9% | 85.9% |
| Steal | 88.9% | 94.4% | 91.3% | 91.9% | 95.8% | 93.3% |
| Shield | 97.8% | 98.2% | 97.0% | 96.0% | 98.0% | 97.0% |
| Amplifier | 93.3% | 94.0% | 92.7% | 93.0% | 94.7% | 94.0% |
| Repair Pack | 96.6% | 96.4% | 95.2% | 94.5% | 97.0% | 94.9% |
| Unstable Battery | 85.5% | 85.3% | 86.6% | 87.0% | 89.1% | 88.2% |
| Equilibrium | — | 24.0% | 50.2% | — | 36.0% | 64.4% |
| Generator | — | 38.8% | 67.3% | — | 44.3% | 71.4% |
| Spectrum | — | 25.8% | 44.3% | — | 33.2% | 49.5% |
| Delay | — | 7.0% | 27.1% | — | 10.6% | 29.5% |

Delay always followed or accompanied another item in revised mirror games. Spyglass and Discard were its most frequent partners. In revised Full Variable, paired Spectrum and Equilibrium turns averaged 0.59 and 0.62 net opposing power lost, compared with 0.35 and 0.46 on solo-use turns. Paired Generator averaged 0.39 against 0.50 solo. Its value includes changing when supplies arrive, which immediate damage misses. These are observations conditional on the AI choosing a combination. They are not causal estimates or rankings of the items.

## Runtime and preservation

| Seed 418901 | Main p95 | Initial PR p95 | Revised p95 |
| --- | ---: | ---: | ---: |
| Classic Easy / Medium / Hard | 0.006 / 0.012 / 0.017 ms | 0.018 / 0.035 / 0.094 ms | 0.031 / 0.065 / 0.303 ms |
| Full Variable Easy / Medium / Hard | 0.007 / 0.016 / 0.038 ms | 0.017 / 0.039 / 0.111 ms | 0.040 / 0.101 / 0.654 ms |

These are Node timings on the development machine. Differences due to machine load are visible even on Easy, for which the policy is unchanged. The revised Full Variable Hard p99 was 1.13 ms. Mobile-device latency and human balance remain unmeasured.

All 71 regression tests passed. The campaign sweep at seed `831757` used 240 seeds per mission and operator policy, with identical result files across 9,600 matches per revision. The item pool, legal combinations, 10-pulse cap, UI, animations, online state and persisted formats retain their existing behaviour. Any subsequent change to refill odds, game rules or campaign difficulty requires approval.

Run `node item-balance.mjs 1800 418901` and `node item-balance.mjs 900 971027` from the revised checkout. For earlier revisions, export each commit to a scratch directory, copy in the revised `ai/simulation.mjs` to collect the same metrics and pass the scratch directory as the third argument. For the same-pool comparison, pass `.` as the third argument and the initial PR directory as the fourth. Run campaign verification with `node campaign-balance.mjs 240 831757` in each checkout.
