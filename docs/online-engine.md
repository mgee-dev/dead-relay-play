# Online Engine 2.0

## Play and recovery

Host and join with the usual 12-character room code. The host has 30 minutes for the first join. An invalid code is rejected locally. If a valid-looking code receives no answer, the join screen explains that the room may be unavailable or the other browser may need a refresh. The relay stores no lobby list that can distinguish these cases for a joining player.

Once paired, both players can recover in their original tabs from a network interruption or refresh for up to 10 minutes after the last verified contact. Return to the tab when you can. The terminal shows Connecting, Connected, Waiting for opponent, Reconnecting, Synchronising lobby, Synchronising match or Connection lost. Gameplay controls pause on a detected interruption. Both players can prepare another match from the [persistent lobby](multiplayer-experience.md) once the completed log finishes transferring. Leave intentionally ends the room.

A refresh restores the host's locally saved authoritative state. The guest restores its last view and receives a fresh authoritative snapshot. If an animation was interrupted, the recovered view shows the committed result. Closing the tab, clearing or blocking tab storage, switching devices, losing the host's checkpoint or exceeding the recovery window can end the match. Recovery during the initial pairing is limited. The host remains the only authority and the guest cannot take over for a missing host.

## Transport and privacy

The application still runs on GitHub Pages and uses the existing public HTTPS Piping Server. No account, service subscription, or server-side database was added. The encrypted bootstrap establishes an independently derived session from a browser-generated recovery capability. The room code and the recovery capability stay out of URLs. The room code should only be shared with the intended guest. The recovery capability stays in the original tab's session storage and expires after 10 minutes without authenticated traffic. When Web Locks are available, the browser prevents two tabs from claiming the same saved seat simultaneously.

Encrypted frames are numbered separately in each direction and authenticated for their relay path. A separate receipt confirms the receiver processed a frame. Interrupted requests retry with timeouts, bounded backoff and jitter. A sender repeats the same numbered frame until receipt, while the receiver accepts the next number only. A new frame also confirms the previous receipt is no longer needed. Heartbeats are idle-only. The host checks each guest command's match ID, revision, action ID, turn, inventory and normal action rules. The last guest result and the game snapshot are checkpointed before a receipt. A resumed connection exchanges the current view. The guest cannot submit an authoritative state. History and lifetime totals still deduplicate by completed match ID.

The host's queue, hand and private scan data stay in its own tab. The guest receives only the guest view, including its own currently visible scan. Match logs include only the existing retrospective fields and transfer only after completion. The relay can see IP addresses, encrypted payload sizes and timing. The design assumes both players trust the other device and share the room code privately. A malicious host controls its own copy of the game. A script with access to the game's browser origin or possession of the live recovery capability falls outside this protection.

## Final reliability review

The 16-frame FIFO reserves space for gameplay and recovery. Background traffic can use up to 12 slots, ordinary gameplay up to 15, and recovery or leave can use the final slot. Identical queued frames share their delivery result. The wire keeps a numbered frame in order through retry or refresh. Redundant focus-triggered sync requests and recovery requests from the transport were removed. Heartbeats run only when the wire is idle.

A relay heartbeat or receipt alone cannot unlock play after reconnecting. The guest requests a fresh tagged snapshot, validates and installs the host's match ID and revision, then sends confirmation. The host checks that confirmation against its current revision and sends a final ready message. The guest only resumes for its current tag, and the host waits for delivery of the ready message. A new interruption abandons the previous tag. During ordinary play the host also waits for delivery of its latest authoritative update before it can act again.

A failed guest send starts reconciliation while retaining the original action ID. An acknowledged or superseded move clears the pending state. The guest resends an unresolved move at the same revision only after synchronising. Failed required updates and stalled confirmation produce a connection-loss message within the recovery window. An optional history transfer that cannot be queued releases the rematch lock and reports the unavailable log. Busy state follows transport, synchronisation, pending actions and animation together. This revision uses protocol version 9, including the draft checkpoint and public variant state. Both browsers should refresh for a new room after deployment. Older online recovery checkpoints expire at the upgrade, while saved match records, statistics and presets remain available.

## Verification and trade-offs

- All 79 regression tests passed. The relay checks cover a lost write response after delivery, repeated host and guest interruptions, ordering, duplicate and stale commands, refresh before delivery and after application, invalid and expired credentials, oversized responses, and cleanup. Review tests also cover saturated queues, failed admissions, interrupted tags, action reconciliation and busy-state release. The complete suite also covers gameplay, private clues, online history, replay and lifetime records.
- Controlled desktop Edge and WebKit tests used two isolated browser contexts and an in-memory relay. They completed full matches, interrupted Spectrum and pulse routing, recovered at a round boundary, refreshed both roles, and rematched. They verified private scan isolation, replay access, and that each completion counted once. WebKit used phone- and tablet-sized viewports. The desktop test also combined browser lifecycle suspension with a controlled interruption. Both runs withheld a tagged snapshot through a second outage, forced a failed move admission, then verified host rejection released the guest’s busy state.
- The tests model the relay's live rendezvous behaviour. Public-relay uptime, real cellular handoffs and physical iPhone or iPad backgrounding remain unmeasured.

The original Online Engine 2.0 transport benchmark below predates the final recovery confirmation. The table uses the median of three Node runs with a 15 ms delay per matched local HTTP exchange. Each run sent 20 move/state exchanges. The bench is transport-only and excludes animations and internet latency. The final fault drops a confirmed HTTP write response after the payload is delivered.

| Measure | Previous relay | Online Engine 2.0 |
| --- | ---: | ---: |
| Join | 220 ms | 301 ms |
| Median move and state response | 46 ms | 49 ms |
| Completed exchanges before fault | 20 / 20 | 20 / 20 |
| HTTP requests through 20 exchanges | 86 | 178 |
| Encrypted bytes sent | 2,194 | 4,297 |
| Next exchange after lossy write | Closed in 3 / 3 trials | Recovered in 3 / 3 trials, 48 ms median |

The extra bootstrap and receipts roughly double HTTP traffic in this short synthetic run. Retries use the same frame, and idle intervals avoid constant short polling. These changes improve recovery within the existing relay's limits. They cannot provide server-backed availability while the host is unavailable for longer than the recovery window.

Run `node --test test.mjs` for the regression suite and `node online-benchmark.mjs` for the transport comparison. To measure the previous version, export commit `7102e39` and pass its directory to the benchmark script.
