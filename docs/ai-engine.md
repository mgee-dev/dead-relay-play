# AI Engine 2.0

`game.js` builds a read-only planning input from public pulse counts, both grids’ power and shields, turn modifiers, the opponent’s hand size, and the active grid’s own hand and scan. The evaluator receives copies of the hand and used items. It resolves its chosen action through the same `act()` and item validator as human players.

- [Actions](../ai/actions.js) enumerates routes and legal items, and describes the possible consequences of each item.
- [Probability](../ai/probability.js) weighs outcomes from the queue counts or the active grid’s scan. Discard models the change in composition before it reveals the next pulse.
- [Evaluation](../ai/evaluate.js) compares expected power, terminal outcomes, control, shields, item stock and refill capacity. Medium and Hard also estimate the next grid’s best public routing decision. Steal models the future value of an unknown item until the actual action resolves.
- [Personalities](../ai/personality.js) configure item preferences, value of protection, self-routing risk, initiative and variation. Echo is the neutral profile. Bastion favours protection and recovery, Flux favours inversion and takes more routing risks, Cipher favours confirmed information, and Apex favours amplification and keeping control.
- [Difficulty](../ai/difficulty.js) configures depth, the total number of expanded item outcomes per decision, counterplay weighting, resource weighting and variation. The seeded choice source affects decision variation only.

| Difficulty | Items used per turn | Item search depth | Maximum item outcomes |
| --- | ---: | ---: | ---: |
| Easy | 1 | 1 | 16 |
| Medium | 2 | 2 | 24 |
| Hard | Match limit | 3 | 64 |

All levels respect the match’s item limit. Items are reconsidered after each actual outcome. Each root candidate gets an independent share of the budget. Leaves compare both possible routes against the available pulse outcomes.

## Run benchmarks

Run with Node 22.18 or later from the repository root. No browser, network service or additional package is required.

```sh
node balance.mjs --suite original --pairs 400
node balance.mjs --suite baseline --pairs 400
node balance.mjs --suite round-robin --pairs 140 --seed 981774 --format csv
node balance.mjs --suite ladder --preset full --pairs 220 --seed 60921 --settings '{"pulseDistribution":"variable","itemLimit":"unlimited"}'
node balance.mjs --left flux:hard --right echo:medium:legacy --preset quick --pairs 260
node --test test.mjs
```

`original` compares the frozen legacy tiers within each robot. `baseline` pairs each 2.0 variant with its legacy equivalent. `ladder` compares the 2.0 tiers within each robot. `round-robin` covers all 105 distinct pairings among the 15 variants. Each pair runs two games with the competitors swapped. The default seed is 20261223 and the default sample is 100 pairs per row. Each pair shares an initial queue and deal. Later deals can diverge as decisions consume a different number of random draws. Timing varies between runs.

Presets are `classic`, `quick`, `full` and `no-items`. Settings overrides accept `max` from 1 to 12, `startItems` and `refill` from 0 to 4, `roundSize` from 2 to 8, `itemLimit` from 1 to 3 or `"unlimited"`, `firstTurn` as `"one"`, `"two"` or `"random"`, and `pulseDistribution` as `"balanced"` or `"variable"`. Use JSON `null` for automatic refill or round size.

Each row reports the left variant’s wins, losses, draws and win rate, first-turn results, average routed turns, actions and rounds, per-variant item counts, rejected decisions and decision latency. Confidence intervals use the wider of a cluster-based normal interval and a Wilson interval calculated with the pair count. Legacy probes count rejected internal item candidates, while rejected decisions count invalid submissions to the game or a missing decision. A run stops an unfinished game after 1,000 actions and counts it as a draw. Benchmarks use isolated state and fresh opening histories.

## Calibration results

The frozen original AI served as the initial benchmark. The first 2.0 build won only 49.4% at Hard against Medium in Classic, averaged across the five robots. The revised model evaluates the next grid’s choice between both routing destinations, accounts for spare refill capacity and adds a clearer difference in decision variability. An initial tournament also exposed excessive variance in Flux, which led to a smaller variation multiplier and a more selective Inverter preference.

| Configuration | Games | Medium over Easy | Hard over Medium | Starter win rate | Mean routes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original tiers, Classic | 12,000 | 79.9% | 57.9% | 51.9% | 20.0 |
| 2.0 tiers, Classic | 10,500 | 66.6% | 59.9% | 52.8% | 21.5 |
| 2.0 tiers, Quick | 7,800 | 61.5% | 56.6% | 53.5% | 9.1 |
| 2.0 tiers, Full kit with variable pulses and unlimited items | 6,600 | 82.1% | 71.9% | 54.2% | 30.8 |
| 2.0 tiers, No items with variable pulses and random starter | 6,000 | 55.1% | 53.1% | 51.3% | 19.8 |
| 2.0 tiers, one power, two pulses, one item per turn | 2,700 | 61.1% | 51.7% | 66.9% | 2.1 |

The 12,000-game Classic baseline comparison gave 2.0 win rates of 69.6% for Easy, 56.7% for Medium and 55.7% for Hard against their legacy equivalents. The 29,400-game Classic round robin put same-tier win rates averaged across each robot’s four peers between 46.6% and 52.8%. Hard Flux used Inverter about 0.81 times per match against same-tier peers, compared with 0.68 to 0.70 for the others. Hard Cipher logged the most Discards and Hard Apex the most Amplifiers. Results for individual pairings and their intervals are available from the benchmark.

The final 2.0 runs covered 75,000 games with zero rejected decisions and zero unfinished games. The highest per-variant 95th-percentile decision time in the Classic tournament was about 0.034 ms in Node. A four-item Hard fixture in desktop Edge and phone-sized WebKit took about 0.15 ms and 0.20 ms respectively at the 95th percentile of batch means. These measurements used a desktop computer. Browser gameplay checks covered all three tiers in desktop 3D and phone compatibility mode, including saved results and replay.

## Limits

The search approximates future item value and a short public forecast. It has no opponent modelling beyond the next routing choice, and it can miss a valuable sequence outside its search budget. Difficulty gaps narrow with no items. The starter advantage is pronounced in one-power, two-pulse matches. The measured win rates describe simulated opponents under the tested settings. Human difficulty and physical phone latency remain unmeasured.
