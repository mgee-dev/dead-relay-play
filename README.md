# Dead Relay

[Play on GitHub Pages](https://mgee-dev.github.io/dead-relay-play/)

Route a hidden pulse to either signal grid. A Surge drains one power from the receiving grid. A Clear in your local buffer keeps control. Otherwise control passes to the other operator. Keep your grid online as the rival grid runs out of power.

Choose Singleplayer for a computer opponent, or Pass & Play for two people sharing one screen. Pass the device when prompted and tap Show my turn. Use How to Play to see the item guide.

For Online 1v1, choose Host with relay, set the rules and select Create room. Share the 12-character code privately. On a second device choose Online 1v1, enter the code and select Join game. The host can start a rematch after the game ends. After both players connect, the same browser tabs can recover from an interruption or refresh for up to 10 minutes after the last verified contact. Use Leave to end the room.

The host browser runs the game and holds both hands and the pulse order. Only the guest's view is sent to the second browser. Play with a trusted friend because the host controls the match. No account is required. Settings and recent starting hands stay in local browser storage.

Online matches use only the HTTPS relay. The browsers encrypt the game packets with AES-GCM and pass them through the public Piping Server at ppng.io. This third-party service can see network metadata and may be unavailable. There is no paid account or automatic billing. The waiting room expires after 30 minutes if nobody joins. Temporary relay failures are retried while the room can recover. Local modes do not connect to the relay. See the [Online Engine guide](docs/online-engine.md) for recovery behaviour, privacy and verification.

GitHub Pages serves the root of main. No build step is needed. For local development serve the repository root with any static HTTP server. Three.js is bundled under the MIT licence in three/LICENSE.

Run `node --test test.mjs` with Node 22.18 or later. The relay tests use an in-memory transport and do not contact the public service.

Run `node balance.mjs` for seeded, seat-swapped AI comparisons. See the [AI engine guide](docs/ai-engine.md) for tournament options, calibration results and known limitations.

## Match history

Detailed records are stored in this browser, separately from existing lifetime totals, settings and presets. New completions include a chronological action log, power progression and match rules. The history keeps up to 50 completed matches and approximately 2 MiB (one million UTF-16 characters), evicting older records first. If a record cannot be saved, it remains available in the current tab for review or export. Delete or export records from Match History. Detailed streaks and progression use retained records only and exclude Pass & Play from personal wins and losses.

The host sends the completed record to the guest over the existing encrypted relay only after the result. Records never include hands, queued pulse order or private scan results. Both devices need the updated game to receive a detailed online record. Stay in the room until the Match Log button becomes available on the guest.

## Watch a replay

Choose **Watch Replay** from the result, Match History or a completed Match Log. The replay reconstructs the recorded grid state and effects locally. Use the timeline to seek to a recorded event, and switch perspectives to swap the near and far grids. Pause cancels an effect in progress at the last committed event. Earlier aggregate-only results have no replay. Replay pacing follows the speed setting because original action timing and private hands or scans were never recorded.

## Robotic opponents

Singleplayer offers Echo, Bastion, Flux, Cipher and Apex at every difficulty. Their tactics only use public pulse counts, visible grid state and their own legal scans. Echo remains the default. Random Opponent draws from all five robots for every new match and rematch, so the same robot may appear twice. A specifically selected opponent stays the same on rematch.

Saved presets can include a robot or Random Opponent. Older presets and singleplayer records use Echo. Earlier solo lifetime totals belong to Echo, the original model and AI. New matches record the resolved robot for history filters and replays.

Three.js constructs the active robot in the existing chamber and disposes of the previous model on a switch. The other renderer loads the selected robot's WebP chamber image and cropped idle sheet. Reduced motion holds a still pose. The preview portraits and compatibility frames were rendered from the procedural models.

## Graphics

See the [Graphics Engine guide](docs/graphics-engine.md) for quality settings, compatibility rendering, and before-and-after captures.

See the [item animation guide](docs/item-animations.md) for activation timings, captures and browser measurements.

See the [round transition guide](docs/round-transitions.md) for settings, captures and browser measurements.

See the [Environment Engine guide](docs/environment-engine.md) for selection, compatibility rendering, and room benchmarks.

See the [campaign guide](docs/campaign-engine.md) for chapter progression, local saves, captures and balance measurements.

[Item Engine 2.0 probabilities, balance and screenshots](docs/item-engine.md)

Explore [Mastery challenges, tutorials and decision analysis](docs/mastery-engine.md).
