# Item Engine 2.0

Delay is retired from new matches and Mastery exercises. Saved matches and replays still show it when it was used.

Singleplayer, Pass & Play and online refills use the following base chances per draw when all items are eligible and inventory weights are equal.

| Round | Repair Pack | Unstable Battery |
| --- | ---: | ---: |
| 2 | 14% | 5% |
| 3–4 | 19.2% | 6.7% |
| 5 onward | 23.1% | 10% |

Round 1 uses opening hands. Inventory rules still affect individual draws. Campaign missions use their original kits and refill rates.

## Item Engine 2.0 release notes

## New modules

| Module | Effect | Conditions |
| --- | --- | --- |
| Equilibrium | Shuffle a new half-Clear, half-Surge mix of the same size. Each type has an equal chance to receive the extra pulse at odd sizes. | At least two pulses. Clears private scans. |
| Generator | Insert one Clear and one Surge at two distinct, uniformly chosen hidden positions. Existing pulses retain their relative order. | At least two free slots in the 10-pulse queue. Clears scans and keeps the current round and inventory. |
| Spectrum | Privately show the Clear and Surge counts across the next three pulses. | At least three pulses and more than one possible count under the public totals and private clues. |
| Delay | Move the next pulse to the back. | At least two pulses. Retains the queue mix, round and items, and remaps private clues to their new slots. |

Equilibrium, Generator, Delay and Discard work before Inverter or Amplifier. Inverter clears private scans and locks further scanning until the pulse is routed. Amplifier can follow a queue edit. Spectrum and Spyglass can combine a three-pulse count and a known head. Discard removes a public result from any overlapping clue, shifts the remaining clues and privately reveals the new head. Delay preserves a scanned head as a known tail. An overlapping Spectrum clue follows its original slots. The game can infer probabilities or a known head from those clues. Routing ends the active scan state.

Equilibrium and Generator can be used in either order. Their order changes the fresh mix and how much original order survives. Generator and Delay can also be used in either order. Jammer still pairs only with one Shield, Inverter or recovery module in either order. Shield, either recovery item, and Steal work alongside the new modules within the existing limits. The recovery modules are mutually exclusive. Every item type can be activated once per turn, even with an unlimited item setting. The queue cap and finite stock limit extensions. Generator never awards a refill.

The host checks eligibility and sends the new public queue counts. Only the active owner of a scan gets its result. History and Replay store changes to public composition and show the module used. Private scan values stay out of both. A fresh room uses the same release on both browsers. Older local records and presets still load.

## Refill probabilities

These are the exact percentages for a draw with all items eligible and equal inventory weights. Opening hands retain the original pool and no-repeat set selection. The four additions are **refill-only**, including in custom matches. Campaign openings and refills use the original scripted kits and original weights.

| Item | Original main | First proposal | Item Engine 2.0 launch | Current |
| --- | ---: | ---: | ---: | ---: |
| Spyglass | 14% | 10% | 11% | 12% |
| Discard | 12% | 9% | 10% | 11% |
| Jammer | 11% | 8% | 9% | 9% |
| Inverter | 12% | 9% | 9% | 9% |
| Steal | 12% | 9% | 10% | 10% |
| Shield | 9% | 7% | 8% | 8% |
| Amplifier | 12% | 9% | 10% | 11% |
| Repair Pack | 13% | 10% | 10% | 11% |
| Unstable Battery | 5% | 5% | 5% | 5% |
| Equilibrium | 0% | 5% | 5% | 4% |
| Generator | 0% | 4% | 3% | 2% |
| Spectrum | 0% | 7% | 6% | 5% |
| Delay | 0% | 8% | 4% | 3% |

Battery rolls independently at 1 in 20 while eligible. The rest are weighted draws from 95 base tickets. Multiply each eligible item's tickets by 1 if held, 2 if last dealt and currently absent, or 3 if neither. A normal item cannot appear twice in the same refill or exceed two copies in hand. Battery is ineligible while held, and neither recovery item is drawn for one-power presets. For example, with only Shield held and no recently dealt items, Shield gets 8 of 269 tickets. With Battery eligible that is about 2.83% per draw, down from 8%. The first proposal gave the new modules 24% combined base availability. Delay was used in 5% of its Classic deals and the richer pool shortened games, so the launch distribution reduced the four modules to 18%. Following player feedback, that revision reduced their combined base share to 14%, redistributing one percentage point each to Spyglass, Discard, Amplifier and Repair Pack. The two-item refill, campaign pool, opening hands, inventory weighting and item effects remain unchanged. The simulation reports below describe the earlier distributions, not this later adjustment.

## Initial PR comparison

[Follow-up AI review, independent validation and limitations](item-ai-review.md)

Compared against main at `3e79f39` using seed `87041`. Each preset and release used 1,200 Hard mirror games and 1,200 difficulty-pair games, for 9,600 matches overall. The five personalities rotate, and each seed is played with swapped seats. The Full preset changes to variable composition and starts at eight power with four items. A comeback is a win after trailing by at least two power. Turn and round figures count routed pulses and opened rounds, including the final partial round.

| Preset | Release | First-seat wins | Comebacks | Pulses/match | Rounds/match | Pulses/round |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Classic | Main | 49.7% | 38.1% | 22.88 | 4.80 | 4.77 |
| Classic | Item Engine 2.0 | 50.6% | 34.5% | 21.83 | 4.57 | 4.78 |
| Full Variable | Main | 57.3% | 54.2% | 34.93 | 5.42 | 6.45 |
| Full Variable | Item Engine 2.0 | 51.0% | 46.3% | 30.71 | 4.61 | 6.66 |

| Preset | Release | Hard beats Easy | Medium beats Easy | Hard beats Medium |
| --- | --- | ---: | ---: | ---: |
| Classic | Main | 77.0% | 71.8% | 58.8% |
| Classic | Item Engine 2.0 | 69.8% | 62.8% | 58.0% |
| Full Variable | Main | 93.0% | 87.8% | 72.0% |
| Full Variable | Item Engine 2.0 | 76.3% | 76.8% | 56.5% |

| Item | Classic main dealt / used | Classic 2.0 dealt / used | Full Variable main dealt / used | Full Variable 2.0 dealt / used |
| --- | ---: | ---: | ---: | ---: |
| Spyglass | 3135 / 3050 | 2390 / 2340 | 6595 / 6313 | 4212 / 4123 |
| Discard | 2892 / 2798 | 2451 / 2403 | 5900 / 5498 | 3943 / 3822 |
| Jammer | 3040 / 2919 | 2433 / 2362 | 5745 / 5382 | 3742 / 3604 |
| Inverter | 2757 / 1772 | 2237 / 1526 | 5710 / 4575 | 3693 / 3177 |
| Steal | 2222 / 1969 | 1772 / 1679 | 4547 / 4172 | 2596 / 2479 |
| Shield | 2595 / 2530 | 2242 / 2200 | 5276 / 5052 | 3565 / 3496 |
| Amplifier | 3018 / 2822 | 2490 / 2357 | 6009 / 5572 | 3946 / 3744 |
| Repair Pack | 2426 / 2340 | 1743 / 1706 | 4954 / 4685 | 2583 / 2509 |
| Unstable Battery | 899 / 765 | 783 / 681 | 1796 / 1553 | 1216 / 1094 |
| Equilibrium | — | 832 / 202 | — | 1372 / 490 |
| Generator | — | 626 / 254 | — | 882 / 389 |
| Spectrum | — | 951 / 241 | — | 1491 / 527 |
| Delay | — | 706 / 44 | — | 1141 / 105 |

In Classic, the AI used 41 of its 44 Delays in combination, most often with Discard (25) or Spyglass (14). Generator and Equilibrium shared 14 routed turns, with Generator averaging 0.50 net opposing power lost on turns with any partner versus 0.42 when used alone. In Full Variable, Equilibrium and Amplifier shared 70 turns, about 0.3% of routed turns. Equilibrium averaged 0.57 net opposing power lost when paired versus 0.43 solo. These are observational figures from the simulator and reflect the AI's selection of favourable situations. The sample showed no widely dominant new combination. Longer human games, alternate strategies and the narrower gaps between AI tiers remain playtest questions.

There were zero rejected actions or unfinished games. A separate sweep of 1,400 campaign matches at 35 seeds per mission and policy reproduced the main-branch results exactly. The campaign pool, rules, AI choices with original hands and progression are preserved.

Reproduce with `node item-balance.mjs 600 87041` on the initial PR revision `1532305`. To run against the baseline, export main at `3e79f39` to a scratch folder, copy only this branch’s `ai/simulation.mjs` into the baseline’s `ai/` directory to collect the same counts, and pass the scratch folder as the third argument. The production engine and AI stay with their original release.

## Screenshots

Captured during gameplay using an authored test hand so each effect was available on demand.

| Module | Model | Activation |
| --- | --- | --- |
| Equilibrium | [Inventory model](../assets/equilibrium.png) | [Opposed indicators settling](items-v2/equilibrium.jpg) |
| Generator | [Inventory model](../assets/generator.png) | [Twin emitters rising](items-v2/generator.jpg) |
| Spectrum | [Inventory model](../assets/spectrum.png) | [Three optical channels sweeping](items-v2/spectrum.jpg) |
| Delay | [Inventory model](../assets/delay.png) | [Timing rotor cycling](items-v2/delay.jpg) |

## Verification

All 69 regression tests passed. The difficulty regression uses 260 matched seeds per robot and comparison. The original 65-seed sample placed Hard at 49.4% against Medium. The larger sample measured 54.1%, with every robot above 52%. Edge and WebKit covered the five facilities, all graphics tiers, compatibility mode and reduced motion. A browser replay reproduced the recorded edit, and two independent browser contexts synchronized guest and host queue edits with private Spectrum labels, using the production relay client against a local relay fixture. The suite also exercised 60 activations per new 3D model across different tiers, including cancellation and transform restoration.

## Further item research

No additional module is recommended in this release. A next-turn route lock overlapped with Jammer and denied the opponent decisions. A second private scan competed with Spectrum and Spyglass. Borrowing an item from the next refill risked stalling rounds and duplicated the hand-pressure role of Steal.
