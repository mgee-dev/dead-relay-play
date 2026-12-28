# Mastery Engine 1.0

Open **Mastery** from the main menu to play any of the 30 challenges, revisit any of the 14 lessons, look up an item or manage local progression. Exercises run in a separate training state. They use the ordinary item and routing engine and animations and are excluded from match history, lifetime statistics and Campaign.

## Catalogue

| Category | Beginner to expert |
| --- | --- |
| Probability and conditional information | Carrier odds · Check the carrier · Inside the window · Shifted evidence · Expected load |
| Item combinations | Reverse the load · Hold under load · Pull from stock · Scan overlap · Reshape then read |
| Resource management | Reserve the guard · Last reserve · Spend the useful slot · Make room · Preserve the reserve |
| Queue manipulation | Remove the head · Fill to ten · Balance eight · Capacity check · Carry the scan |
| Turn and initiative | Keep the carrier · Pass with purpose · Own the follow-up · Price of initiative · One module, two threats |
| Advanced strategy | Decisions and outcomes · Clean finish · Protect initiative · Shielded target · Proof of control |

Each exercise identifies its starting information, difficulty and objective. Decision exercises award the first star for the primary answer and one star for each further correct answer. Training drills award the first star for their primary condition, with two optional conditions for the other stars. A route is judged from its **pre-route** probability and the known costs. A drill can verify a deterministic module effect such as adding one of each pulse. It gives no bonus for a favourable reveal or Battery roll. The tests verify a three-star solution for every challenge and tutorial exercise at both ends of the random input range.

Retries are unlimited. Only a new personal best changes the challenge total, up to 90 stars. Lessons have separate completion flags. Each of the six milestones names the two challenges that must earn three stars. Mastery has no effect on power, drops, AI, or Campaign. Progress uses a validated local version-one save, with JSON export, import and confirmed replacement or reset.

The reference uses the game's item descriptions, rarity labels, refill weights and chain rules. It explains the eligibility and inventory weighting behind each base rate. Its paired-order lists show possible sequences. Actual activation still depends on the grid, clues, queue and remaining item limit.

## Retrospective analysis

Select **Review decisions** on a finished match, or expand **Decision analysis** in Replay. Turning points and before/after comparisons come from the public replay. Jump to a major hit, shield block, combination, significant public odds change or match outcome.

The analysis notebook records a small snapshot immediately before a local action and keeps the row only after that action is accepted. A guest's authoritative acknowledgement may include the public log ordinal that ties the action to the replay. The guest's observation stays in its own browser. The opponent's hand, private scans and queue order never enter the notebook. Notes are excluded from shared match records, relay snapshots and history exports. The replay only shows them for the original recorded seat.

The displayed route probabilities use the composition, scans, shields and modifiers recorded before the action. Hypothetical sequences start with the raw pulse orders consistent with that observation and carry their probabilities forward separately from the information shown on the live console. The live display still determines item eligibility.

| Module | Evidence carried through a hypothetical use |
| --- | --- |
| Spyglass, Spectrum | Condition on each possible displayed head result or three-slot count. |
| Discard | Remove the head and condition on both the removal and the replacement scan. |
| Inverter, Amplifier | Inverter changes the resolved head type while preserving raw order and probability. Amplifier changes damage only. |
| Generator | Insert one of each type in distinct random slots and weight the resulting orders by how often they occur. The original relative order still matters. |
| Equilibrium | Replace the queue with a fresh shuffle conditional on the new mix. Odd totals branch evenly between the two possible extra pulses. |

Archived decision reviews can also reconstruct the queue rotation from Delay.

With three Surges and one Clear and a Spyglass-confirmed Clear head, Inverter makes the resolved head a certain Surge. Amplifier then gives **2.0 expected rival power loss** against an unshielded rival with at least two power. A later step of the same recorded turn can use the actor’s pre-inversion note when it is available and the queue has not changed. Plans must be legal in every branch where play continues. Terminal branches contribute their item effects and never route another pulse. Shield and remaining power cap the expected damage.

The review compares immediate consequences of fixed sequences. It cannot rank whole-match strategies, predict opposing actions or infer evidence that was never recorded. The revealed outcome cannot change a decision assessment. Older matches, Pass & Play and unobserved actions remain playable with public markers and an explicit analysis limitation. A browser refresh can leave earlier observations from the interrupted match unavailable. A guest playing with an older host may have no usable private notes.

The notebook is independent of the existing match history, capped at 24 records, 240 observations per record and 300,000 UTF-16 code units. The oldest retained notebooks are evicted first. Individual history removal and confirmed history clearing also remove the matching notebook data. Match History exports contain the existing public form only. If storage is unavailable, the most recent notebook can still be reviewed in the current tab.

## Screenshots

- [Challenge catalogue](mastery/challenges.jpg) and [mission briefing](mastery/briefing.jpg)
- [Tutorial index](mastery/tutorial.jpg) and [training console](mastery/training.jpg)
- [Item encyclopaedia on a phone layout](mastery/reference-phone.jpg)
- [Mastery progress](mastery/progress.jpg)
- [Decision analysis in replay](mastery/analysis.jpg)

The analysis capture uses a controlled fixture to reach a completed match quickly. The screenshots show the running browser interface.

## Verification and performance

Run `node --test test.mjs` and `node mastery-benchmark.mjs`. The benchmark uses 2,500 samples in Node on the development machine, with a ten-pulse observation, a private clue and four held items. Snapshot capture measured 0.014 ms p95. Selected-event review measured 0.380 ms p95, and an eight-pulse Generator review measured 0.732 ms p95. Replay analysis runs only when its panel is open and memoises a reviewed event. The encoder stored a 241-character sample observation. Sixty observations used about 29.8 KB in the first test record, and 20 such records used about 595 KB up to the configured cap. These are local measurements, with no physical-device latency measurement.

All 94 regression tests passed. A separate sweep of 2,400 seeded Campaign matches reproduced the pre-Mastery results exactly. The regression suite checks fixture solvability, scoring before outcomes, odds, real item eligibility, progress validation, notebook privacy and replay compatibility. Edge desktop and phone-sized WebKit exercised the training panel, progress backup/restore and replay. The phone used Compatibility mode and reduced motion. An isolated two-browser relay match verified that the host and guest recorded only their own accepted actions while the completed record contained no private decision data. The relay and mobile dimensions were controlled test fixtures.
