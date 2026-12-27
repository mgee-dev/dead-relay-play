# The Relay Restoration Protocol

Campaign Engine 1.0 adds five chapters and 20 missions using the ordinary signal-routing engine. Every mission has a fixed location, robot, difficulty and starting kit. The briefing shows both starting power levels, public starting inventories, starter, round settings and all objectives. Later rounds use normal replenishment. Terminal transmissions and records are optional to read. Skipping the existing match introduction starts play immediately.

Winning restores a mission and opens the next one. The two optional objectives award one star each on a win. The best rating is retained across retries and replays, up to 60 stars. Each chapter unlocks its recovered record. Continue Campaign selects the first unrestored mission.

Progress stays in the browser. The version-one save stores attempts, best results and the last selected mission. Unlocks and records are derived from the completed missions. Export JSON keeps a portable copy. Import validates the save and asks before replacing local progress. Reset clears campaign progress. Completed match history remains separately available. Campaign match records include the chapter, mission and public starting kits, and are filterable in Match History. Replay uses the recorded power, starting kits, opponent and location. Campaign matches have their own progress totals and are excluded from ordinary lifetime and detailed statistics.

## Interface captures

- [Campaign map](campaign/campaign.jpg)
- [Mission briefing](campaign/briefing.jpg)
- [Chapter progression](campaign/chapter-progression.jpg)
- [Final mission result](campaign/completion.jpg)
- [Phone layout](campaign/phone.jpg)

The late-chapter captures use an imported test save and controlled browser outcomes so the progression and ending can be reproduced quickly. The in-game rules and mission data remain the same in normal play.

## Mission balance

Run `node campaign-balance.mjs 480 817013` to reproduce the final offline sweep. The harness uses the existing seeded match simulator, with actual mission power, kit and queue settings. Both operator policies use the Hard evaluator. The objective-aware sample adds small preferences only for legal actions that help with the mission goals. The robot on the rival grid always uses the mission’s assigned difficulty and personality.

The first sweep used 240 seeds per mission and strategy. It surfaced a steep inspection exercise and a particularly punitive late Flux mission. The final sweep used a fresh set of 480 seeds per mission and strategy, for 19,200 matches. All 20 missions produced a three-star win. There were no rejected actions or unfinished matches in the final sweep.

| Mission | Standard wins | Objective-aware wins | Objective-aware 3 stars |
| --- | ---: | ---: | ---: |
| Dead Carrier | 78.8% | 77.1% | 42.5% |
| Inspection | 88.3% | 88.1% | 72.1% |
| Fuse | 90.4% | 90.4% | 90.4% |
| Quiet Line | 78.1% | 70.0% | 27.5% |
| Reserve | 53.8% | 54.0% | 54.0% |
| Interlock | 69.8% | 69.2% | 69.2% |
| Ration | 59.4% | 56.0% | 56.0% |
| Bypass | 77.7% | 78.1% | 68.8% |
| Checksum | 68.3% | 60.4% | 60.4% |
| Counterphase | 62.3% | 50.6% | 50.6% |
| Blind Copy | 61.7% | 61.9% | 52.1% |
| Handover | 49.2% | 49.6% | 49.6% |
| Backwash | 79.0% | 77.1% | 77.1% |
| Pressure | 45.8% | 45.8% | 45.8% |
| Dark Water | 67.7% | 59.8% | 28.3% |
| Second Echo | 54.4% | 55.2% | 43.5% |
| Quorum | 63.3% | 64.2% | 63.3% |
| Dry Run | 70.8% | 73.8% | 73.8% |
| Long Pass | 61.0% | 53.3% | 45.0% |
| Final Transmission | 44.4% | 42.3% | 42.3% |

The percentages describe these automated policies. Human players may prioritise options differently, and short or item-free queues remain more sensitive to individual pulses.

## Verification

The regression suite covers mission starts, seeded completion, unlocks, rating rules, retries, corrupt data, save portability, history metadata and statistics isolation. Browser checks cover desktop, phone and tablet, all graphics tiers, compatibility rendering, reduced motion, the authored first-mission setup, loss and retry, chapter progression, completed campaign screens, and campaign replay. Ordinary Singleplayer remains available directly from the main menu.
