# Competitive Balance Engine 3.0

## What changed

- **Opening inventories.** On ordinary starts above one power with at least two items, a deal that gives only one seat access to Shield or Amplifier can draw one extra pair of kits. The extra deal replaces the first only if both seats then have equal access to those tools. The same procedure serves both seats, and the existing distinct-kit, recent-kit and Classic scan restrictions apply to both draws. One-item kits retain their full opening variety.
- **First turn.** Online and Pass & Play offer **Alternate after completed matches**. The first match selects a random starter. Each completed rematch starts with the other seat, including after the online host restores its checkpoint. The initial round and history record identify the actual first seat. Manual and random starts remain available.
- **Variable composition.** The closest counts to half receive five tickets each, including both counts on odd queue sizes. The nearest counts to one-third and two-thirds receive four each unless they already received five. Other mixed counts receive one. The weights are symmetric and pulse order is shuffled. Balanced keeps its existing rule. Campaign keeps its original composition, scripted kits and refill rates.

### Exact ordinary Variable odds

Read the weights from one Surge through one fewer than the queue size. Divide each weight by the total for its probability. Ordinary round settings use 2–8 pulses. The 9- and 10-pulse rows document the rule up to the queue capacity.

| Pulses | Surge-count weights | Total |
| ---: | --- | ---: |
| 2 | 5 | 5 |
| 3 | 5, 5 | 10 |
| 4 | 4, 5, 4 | 13 |
| 5 | 1, 5, 5, 1 | 12 |
| 6 | 1, 4, 5, 4, 1 | 15 |
| 7 | 1, 4, 5, 5, 4, 1 | 20 |
| 8 | 1, 1, 4, 5, 4, 1, 1 | 17 |
| 9 | 1, 1, 4, 5, 5, 4, 1, 1 | 22 |
| 10 | 1, 1, 4, 1, 5, 1, 4, 1, 1 | 19 |

For six pulses the resulting probabilities are **6.67%, 26.67%, 33.33%, 26.67%, 6.67%**. Within a round, the visible counts and any private scans still determine the odds of the next pulse.

Refills retain the four-slot capacity, existing eligibility and duplicate rules, item odds and [late-round recovery schedule](item-engine.md). Repair Pack and Unstable Battery start at 14% and 5% in round 2, reach 19.2% and 6.7% in rounds 3–4, and reach 23.1% and 10% from round 5 before inventory adjustments.

## Reproduce the experiments

Run the dependency-free headless tool from this checkout with Node.js 24. Each pair runs the same engine and game seed twice with swapped competitors. Each profile uses all five personalities and each same- and mixed-difficulty matchup. The eight profiles cover 1–10 power, zero to four opening items and refills, automatic and fixed sizes, and turn limits of one, two, three and unlimited. Classic uses its standard six power, two-item opening and auto queue. Full uses eight power, four items, an eight-pulse queue and unlimited usage in this experiment.

```sh
git worktree add --detach ../dead-relay-baseline 4d88e53
node competitive-balance.mjs 25000 20301018 8 ../dead-relay-baseline > baseline.json
node competitive-balance.mjs 25000 3719376191 8 ../dead-relay-baseline > validation-before.json
node competitive-balance.mjs 25000 3719376191 8 > validation-after.json
node --test test.mjs
```

The initial baseline contains 50,000 matches. Two further 50,000-match runs on the baseline seed tested the Variable adjustment by itself and then alongside the opening adjustment. The comparison below uses a separate seed with 50,000 matches per revision and 6,250 per profile. The JSON includes the configuration, item counts, ordered combinations, duration histogram, paired first-seat and difficulty outcomes, per-personality results and decision timings. All three difficulty mirrors use identical policies with independent decision streams. Confidence intervals cluster the two legs of each seed pair.

## Validation

### Initiative, skill and openings

First-seat results use equal-difficulty games. The three skill columns give the stronger AI's win rate by matchup. The last column is the share of equal-difficulty starting kits containing neither Shield nor Amplifier.

| Profile | First-seat win with 95% interval | Medium vs. Easy | Hard vs. Medium | Hard vs. Easy | Neither opening tool |
| --- | --- | ---: | ---: | ---: | ---: |
| Classic Balanced | 52.2% [50.2, 54.2] → 53.4% [51.5, 55.4] | 70.5 → 69.5% | 57.2 → 57.0% | 72.9 → 72.5% | 34.9 → 27.5% |
| Classic Variable | 51.8% [49.9, 53.8] → 52.7% [50.8, 54.7] | 71.0 → 68.7% | 56.1 → 57.2% | 76.0 → 73.9% | 35.8 → 28.9% |
| Full Balanced | 53.3% [51.4, 55.2] → 53.1% [51.2, 55.0] | 83.8 → 84.0% | 58.4 → 58.4% | 86.9 → 86.9% | 6.5 → 0.9% |
| Full Variable | 52.5% [50.6, 54.4] → 52.3% [50.4, 54.2] | 83.0 → 82.9% | 60.0 → 60.8% | 87.7 → 85.7% | 5.8 → 0.7% |
| Quick Variable | 53.3% [51.2, 55.5] → 53.7% [51.5, 55.9] | 60.1 → 58.9% | 55.7 → 56.2% | 63.2 → 63.0% | 66.6 → 66.6% |
| Lean Balanced | 52.3% [50.3, 54.2] → 50.7% [48.7, 52.7] | 67.5 → 66.8% | 57.5 → 55.7% | 73.4 → 74.0% | 20.4 → 9.1% |
| Low power Variable | 67.5% [65.2, 69.9] → 67.5% [65.2, 69.9] | 50.0 → 50.0% | 50.0 → 50.0% | 50.0 → 50.0% | — |
| Stock only Balanced | 52.5% [50.4, 54.6] → 54.1% [52.0, 56.1] | 57.8 → 57.9% | 52.7 → 52.9% | 58.7 → 58.2% | 35.3 → 27.3% |

The first-seat changes were mixed and the intervals overlap. Pre-change Classic and Full opening kits differed materially in observed wins, with a 38–56% range across common Full Variable kits on the baseline seed. The bounded re-deal reduced kits lacking either tool across all five eligible profiles. Such kits in Classic Variable won 46.1% before and 48.2% after, with mixes of first and second seat games. That association depends on the other seat's kit, the public composition and how the bots use the tools. Kit values vary across profiles and policies.

The one-power empty opening largely comes down to the first mixed queue. It retains its strong initiative edge and negligible skill separation. Alternate equalises the number of starts across a completed two-game set. The per-game first-seat edge still applies. The difficulty gaps remained distinct in standard configurations, with declines against Easy in Classic Variable and little overall change between Hard and Medium. Across all configurations and robots Hard's win rate against Medium ranged from 54.8% to 58.2% after the change.

### Duration, comebacks and choices

A turn is a routed pulse. A comeback is a win after trailing by at least two power. The alternative-action measure counts routed turns with at least one decision where the AI's top two scored legal options were within 0.15 evaluation units, before the AI's decision noise. It is a proxy for decision variety, and the scoring scale is specific to these policies.

| Profile | Mean turns | Median / p90 / p95 / p99 before | Median / p90 / p95 / p99 after | Comebacks | Close alternatives |
| --- | ---: | --- | --- | ---: | ---: |
| Classic Balanced | 21.39 → 21.63 | 20 / 30 / 35 / 43 | 21 / 31 / 35 / 43 | 32.4 → 33.2% | 31.6 → 31.7% |
| Classic Variable | 23.41 → 23.63 | 22 / 35 / 40 / 52 | 22 / 36 / 40 / 51 | 33.3 → 33.0% | 33.1 → 33.0% |
| Full Balanced | 31.89 → 32.02 | 30 / 46 / 52 / 66 | 30 / 46 / 52 / 66 | 40.4 → 41.1% | 43.7 → 43.6% |
| Full Variable | 31.72 → 31.96 | 29 / 48 / 56 / 71 | 30 / 48 / 55 / 72 | 39.1 → 40.2% | 43.9 → 43.9% |
| Quick Variable | 9.27 → 9.26 | 8 / 15 / 17 / 22 | 8 / 15 / 17 / 23 | 6.1 → 6.0% | 15.1 → 15.1% |
| Lean Balanced | 33.11 → 33.15 | 33 / 42 / 45 / 51 | 33 / 42 / 45 / 52 | 42.6 → 43.1% | 21.8 → 21.7% |
| Low power Variable | 1.33 → 1.33 | 1 / 2 / 2 / 2 | 1 / 2 / 2 / 2 | 0 → 0% | 0 → 0% |
| Stock only Balanced | 11.93 → 12.01 | 12 / 16 / 17 / 18 | 12 / 16 / 17 / 19 | 12.8 → 13.1% | 14.8 → 14.4% |

Across the validation grid, 26.8% of seats that ever trailed by two converted the match before, compared with 27.0% after. All validation matches completed without illegal actions. Fewer than 0.4% of seat-level refill opportunities began with a full hand. Full Kit deliberately fills the hand when possible. Recent repeats averaged 26.7% of delivered items in Full Variable, 13.8% in Classic Variable and 6.2% in Quick Variable. A repeat is an item delivered again from that seat’s previous refill. In Full Variable, 68.9% of round transitions delivered different quantities to the two seats, with a mean difference of 0.98 items (baseline 69.1% and 0.98). A four-item refill largely tops off whatever spaces each player made by spending. The measured disparities stayed steady, so the existing refill selection stays in place.

A further 50,000-game check held recovery at its round-two rates through the match by returning a fixed `{ repairWeight: 14, batteryEvery: 20 }` from `recoveryRefill` in a scratch copy of the revised engine and using the same validation seed. The live recovery ramp increases Classic Variable’s mean from 22.28 to 23.63 turns and p99 from 44 to 51. Its comeback rate rises from 31.1% to 33.0%. In Full Variable, the mean rises from 30.23 to 31.96, p99 from 61 to 72 and comebacks from 39.1% to 40.2%. The longest revised validation game took 108 routes. The ramp extends the upper tail and provides additional comeback opportunities, so the release retains it.

### Items and combinations

Totals cover all eight profiles and both difficulty groups. Dealt counts are initial and refill grants. Uses also include held items acquired by Steal. The table records behaviour under the same AI policies across both revisions.

| Item | Dealt before / after | Used before / after |
| --- | ---: | ---: |
| Spyglass | 97,311 / 96,113 | 90,012 / 88,884 |
| Discard | 92,356 / 91,344 | 83,763 / 82,865 |
| Jammer | 87,051 / 85,692 | 81,728 / 80,372 |
| Inverter | 84,616 / 83,082 | 69,446 / 68,047 |
| Steal | 56,462 / 56,893 | 47,806 / 48,389 |
| Shield | 82,435 / 86,139 | 78,303 / 82,024 |
| Amplifier | 96,493 / 99,468 | 90,383 / 93,329 |
| Repair Pack | 98,794 / 99,493 | 91,064 / 91,740 |
| Unstable Battery | 38,155 / 38,434 | 30,809 / 31,130 |
| Equilibrium | 24,083 / 24,077 | 14,366 / 14,345 |
| Generator | 12,736 / 12,866 | 9,000 / 9,178 |
| Spectrum | 28,829 / 29,135 | 15,370 / 15,635 |

The observed Spyglass → Amplifier and Discard → Amplifier sequences averaged 1.94 and 1.93 net power of advantage per routed turn. Those are selected, usually high-certainty attacks. Jammer → Shield retained control in 99.3% of its 4,597 routed uses and averaged a much smaller 0.38 immediate power advantage. It trades two items for initiative and future protection. Amplifier → Repair Pack averaged 2.04 immediate power advantage with an eligible healing target. Immediate power includes both grids and excludes future protection, information and replenishment. Equilibrium and Spectrum were used less often per grant, but they answer narrower queue states. Generator showed regular use despite being the rarest grant. In Full Variable, Repair Pack was the clear top-scored option in 45.0% of decisions where the bot scored it, followed by Shield at 30.9% and Unstable Battery at 27.7%. A clear lead requires more than 0.15 evaluation units over the second choice. Across the full grid the revised runs recorded 78,538 Shield blocks. The data supports keeping the current effects and restrictions. The audit is observational, and rare human lines or optimal play require live playtests.

### Performance and compatibility

A warmed-up desktop Node setup benchmark across two- to four-item starts measured about 0.013 ms before and 0.017 ms after per match setup. The new work is limited to one retry during opening. Mean time per decision in the instrumented validation runs was 0.064 ms for each revision. The seeded Campaign comparison matched the existing baseline across 2,400 runs. The automated suite exercises saved records, replay, probability math and online recovery. Controlled desktop Edge and mobile-sized WebKit tests exercised both relay seats, checkpoint recovery, private scans, match history and alternating rematches. The browser tests used a local mock relay and emulated viewport sizes. Network conditions on the public relay, physical devices and human balance remain to be measured.
