# Cinematic round transitions

The opening takes about 2.44 seconds and can be skipped. Later transitions take about 1.46 seconds, or 1.23 seconds when there is no inventory delivery. **Settings → Accessibility & performance → Cinematic round transitions** controls the feature. Disabling it or enabling Reduced motion shows the committed round immediately.

The relay dims and slows, then charges before displaying the new Clear and Surge counts. Delivery hatches open on both sides. Visible new modules travel into the receiving player's table slots, and the rival's additions travel in sealed trays. Carried modules stay on the table. Inventory counts and controls update after the delivery. Pass & Play uses sealed trays while the device waits for the next player to reveal their hand.

The [round cue](../round-cues.js) receives the committed counts and a view-specific inventory comparison. It does not read pulse order or the other grid's hand. [The shared clock](../round-visual.js) advances the reveal, delivery and ready beats. [Three.js](../round-scene.js) reuses models, trays and a bounded line buffer. The [compatibility renderer](../round-canvas.js) draws the hatches and trajectories with the existing module art. Echo inspects the relay, Bastion settles into position, Flux makes two-axis corrections, Cipher sweeps its sensor, and Apex makes a measured correction.

The existing relay messages carry the committed round, so no animation event changes the match. Both viewers can finish at different times. Host action processing stays queued through its transition. Replay uses the counts in the public round event. Version-one records contain no round inventories, so replay plays the relay sequence without a delivery. Pausing, seeking, or swapping perspective clears the current effect immediately.

## Sequential captures

- [Chamber reset](rounds/reset.jpg)
- [Signal count revealed and modules in transit](rounds/delivery.jpg)
- [Inventory arrived and controls ready](rounds/ready.jpg)

## Performance and verification

The comparison used Edge on the same Windows desktop and the same 1360 × 870 viewport, four-item opening, and High preset. The baseline at `9b0776f` shows steady frames at the start of a match. The new build samples the first 1.5 seconds of the introduction. CPU timing is rendering submission and excludes GPU completion.

| High preset | Rendered FPS | CPU p95 | Peak draw calls | Peak triangles |
| --- | ---: | ---: | ---: | ---: |
| Main branch | 30.0 | 2.6 ms | 132 | 11,844 |
| Cinematic introduction | 30.0 | 3.6 ms | 139 | 11,736 |

A separate WebGL stress test rendered and reset the delivery sequence 120 times. Its warmed renderer held at two geometries and zero textures. The regression test also checked that the delivery objects return to identical rest transforms across 120 transitions. No physical phone frame-time or GPU-memory measurements were made.

All 56 regression tests passed. Browser verification included all five robotic opponents, the three presets, no-item and full-inventory setups, mobile-sized WebKit compatibility, reduced motion, the saved setting, skip, Pass & Play, replay pause and seek, and both perspectives in an online relay match.
