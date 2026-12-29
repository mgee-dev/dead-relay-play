# Multiplayer Experience Engine 1.0

## Playing together

The host creates a room and shares its code. Once paired, both players see the same rules and can mark themselves ready. The host starts once both are ready. Saving a different rule invalidates both confirmations. **Local settings** controls each player's pacing and reaction preferences.

A room can play a single match or a best of three, five or seven. In a series, the first player to a majority wins. With **Alternate**, the first starter is random and subsequent starts change seats. Between matches, return to the same lobby and confirm readiness. The active series keeps its rules until it finishes or the host explicitly starts a new series. Pass & Play uses the same series scoring and keeps both players’ session statistics on the device.

Results show the current match, the series, and session totals in separate sections. Match history, replays, personal decision analysis and lifetime totals use their existing stores. Session totals cover completed matches in the current room. A comeback means a winner trailed by at least two power while both grids still had power. The largest swing is the logged route or item that changed the power difference the most. The reaction menu uses a fixed vocabulary with a four-second limit per sender. **Receive reactions** can be turned off locally.

## Lifecycle and recovery

- The host owns the room configuration, readiness, match state, series score and session totals. The public room data contains settings, ready flags and completed result summaries. Each active match snapshot remains specific to the receiving seat.
- **Lobby → Match → Result → Lobby** uses the existing authoritative revision sequence. The same recovery ticket confirms the room ID in the lobby and match ID during play and results. The host's checkpoint stores rules, readiness and aggregate counters alongside its match and transport state. The guest stores the redacted match view. A guest can retry a pending readiness or return command at the same lobby epoch after reconciliation.
- The 30-minute wait and 10-minute recovery window retain their existing meanings. Protocol 8 adds the room snapshot and rejects incompatible bootstrap versions. Update both devices before opening a new room. Existing history, presets, lifetime totals and progression use their original formats.
- The click handler acknowledges input and disables further gameplay while a command or presentation is in flight. The host commits the action, advances the revision and publishes before presentation. The guest reconciles by action ID and revision. Rendering reads an independent frame of the accepted state. The transport callback can acknowledge an installed frame while local animation runs.
- Cinematic is the default and keeps the original full-length presentation. A one-time settings migration restores older Standard preferences to Cinematic; subsequent choices and existing Rapid preferences are retained. Cinematic retains up to eight waiting visual frames to preserve ordinary action sequences, and brings the scene into view for local mobile item animations as before. Standard runs the same item, pulse and round beats at 1.6× and Rapid at 3.2×; both keep the two-frame backlog. Very long backlogs remain bounded, and recovery and backgrounding cancel obsolete cues. Reduced motion and compatibility rendering use the same authoritative state.

## Reproduce the performance comparison

Use Node.js 24 and an existing Playwright installation with Edge. WebKit is optional for mobile-sized runs. Set `DR_PLAYWRIGHT` to the installed Playwright module path if it is outside Node's resolution path. The benchmark serves both browser contexts locally and routes every relay request into an in-memory mock with a 20 ms delay. It fixes a queue fixture to compare the same six routes per match, and collects timings, frame intervals, Chromium runtime counters and relay traffic as JSON.

```sh
git worktree add --detach ../dead-relay-original 85f62a8
node tools/multiplayer-benchmark.cjs ../dead-relay-original Standard edge 4
node tools/multiplayer-benchmark.cjs . Cinematic edge 4
node tools/multiplayer-benchmark.cjs . Standard edge 6
node tools/multiplayer-benchmark.cjs . Rapid edge 10
node tools/multiplayer-benchmark.cjs . Rapid webkit 4
node --test test.mjs
```

Set `DR_REDUCED=1` for a reduced-motion run or `DR_WEBGL=1` for the Edge Three.js smoke test. Windows PowerShell uses `$env:DR_REDUCED = '1'` and `$env:DR_WEBGL = '1'`. The benchmark disables visual grain and audio in its fixture and uses the Low compatibility renderer by default.

## Measured results

Controlled development-machine samples. Times are milliseconds. Input acknowledgement is the first frame marked busy after a click. Unlock time includes relay acknowledgement and all local presentation. Round-changing routes include replenishment. Rematch preparation includes simulated clicks to confirm both players and start the match. Reload recovery is one guest sample per run. Browser scheduling and the mock relay account for some run-to-run variation.

| Edge run | Routes | Input mean / p95 | Route unlock mean / p95 | Clear turn mean | Round change mean | Rematch mean | Guest reload | Frame interval median / p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 24 | 13 / 31 | 1,829 / 3,151 | 1,327 | 2,835 | 748 | 5,764 | 16.7 / 17.4 |
| Cinematic | 24 | 14 / 30 | 1,687 / 2,741 | 1,261 | 2,573 | 1,910 | 4,486 | 16.7 / 17.4 |
| Standard | 36 | 14 / 30 | 983 / 1,826 | 710 | 1,560 | 1,628 | 4,202 | 16.7 / 17.5 |
| Rapid | 60 | 10 / 13 | 496 / 827 | 366 | 776 | 628 | 3,932 | 16.7 / 17.0 |
| WebKit Rapid with reduced motion | 24 | 21 / 43 | 326 / 473 | 316 | 359 | 869 | 4,068 | 17 / 40 |

- The gameplay HUD root stayed mounted in 30 of 36 Standard routes and 50 of 60 Rapid routes. The six and ten replacements respectively were result screens. The original replaced the root in all 24 routes. Power pips, action controls and focus can stay in place through ordinary pulses and round deliveries.
- Chromium's cumulative layout time from the first committed match to the last result was about 56 ms per match on the original and 44 ms per match in Standard. The approximate style-recalculation figures were 180 and 134 ms per match. Script execution was 243 and 186 ms per match. These whole-session counters include the lobby, mock traffic and checkpoint handling.
- Initial asset and module transfers in the desktop benchmark were about 545 KB on the original and 588 KB in Standard. The longest individual resource duration was 1.64 s and 1.48 s respectively. Those are fixture samples including startup and caching. The revision adds a small set of local modules and reuses the existing visuals.
- Original relay traffic averaged 12.8 KB of ciphertext per completed match in the short fixture. Cinematic and Standard averaged 17.6 KB and 15.7 KB respectively, including lobby and recovery messages. Rapid averaged 13.7 KB over ten matches. A richer interruption fixture with identical play sequences sent about 62.5 KB on the original and 53.6 KB in revised Edge. Initial, lobby, result and recovery snapshots include the room record. Ordinary action frames reuse the installed room record. Traffic depends on session activity, retry timing and history sizes.
- After forced GC, the Rapid host's JavaScript heap went from 3.12 MB at the first active match to 4.02 MB after ten results. Its listener count went from 51 to 49. The original four-match run went from 3.03 MB to 3.57 MB and 58 to 56 listeners. The additional room UI and saved history carry a memory cost. Longer sessions and GPU memory on physical devices need further observation.

## Verification scope

All 119 regression tests passed. The suite covers invalid and duplicate actions, private observations, protocol checkpoints, readiness epochs, all series lengths, session deduplication, interrupted presentation and archived records. A seeded comparison of 3,200 matches per revision across eight configurations and five personalities matched exactly after excluding wall-clock timings. Match rules, item tables and the AI use the same production files as the original. Run `node competitive-balance.mjs 1600 31088713 2` against each engine as described in the [balance report](competitive-balance.md) and compare every result field except `actionMs`.

Controlled Edge and mobile-sized WebKit sessions ran a seven-match series to 4–3 with different local pacing preferences, 28 ms mock relay delay, two client refreshes, lobby returns, locked rules and retained session counters. Separate longer-form matches exercised interruptions during scans, routes and round replenishment, checkpoint recovery on both seats, privacy and replay transfer. The phone viewport was 390 × 844 and the tablet viewport was 820 × 1180. Tablet-sized Pass & Play completed an alternating best-of-three under reduced motion. A separate Edge smoke test completed an online match using the actual Three.js renderer. The browser checks emulate device dimensions and network conditions. Public-relay reliability, physical device performance and multi-hour sessions remain open measurements.

[Desktop series result](multiplayer/desktop-series.png) · [Mobile lobby](multiplayer/mobile-lobby.png)
