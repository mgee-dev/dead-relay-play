# Cinematic item activations

All nine modules have a dedicated sequence. Live matches and replays share an activation clock. The first beat starts at the selected module or the acting grid’s side of the stage. The next beat shows the module’s work on the relay or grid. The final beat updates the interface and leaves any active protection or relay state visible.

| Item | What plays |
| --- | --- |
| Spyglass | The optical assembly rises and extends before scanning across the relay. The acting player sees the result at confirmation. |
| Discard | The module docks, the rotor turns, the old signal breaks up, and the scan passes over the relay again. |
| Shield | A transfer to the acting grid forms a protective barrier. Cyan edge markers stay until a Surge consumes protection. |
| Amplifier | The internal coils light and feed the relay as its rotor accelerates. Amber indicators stay until routing. |
| Inverter | Two opposing streams cross at the relay. Violet markers stay until routing. The streams are independent of the queued pulse. |
| Jammer | An interference wave crosses the chamber and the relay indicators briefly dip. The affected grid keeps a separate interference marker until routing. |
| Repair Pack | The lid lifts to expose a cell. The power display updates as the transfer reaches the acting grid. |
| Unstable Battery | Both branches share the same electrical build-up. The resolved branch sends a stable transfer or collapses locally. The power display updates at the resolution beat. |
| Steal | A sealed module travels from the rival grid to the recipient. Only the recipient can see the acquired item and its identity appears at the transfer’s end. Replays keep the module sealed because records store the action without stolen inventory details. |

Activations run for 760 to 1,070 ms at normal speed. Reduced motion shows the result and updates the interface without the moving sequence. Replay pause, seek, and perspective changes cancel pending visual work and repaint the currently selected state. Clients play committed relay updates as they arrive, so their animation start times can differ by network latency.

## Rendering

[The activation clock](../item-visual.js) drives both the [Three.js renderer](../item-scene.js) and the [compatibility canvas](../item-canvas.js). [Shared trajectories](../item-kinetics.js) place the module, beams and grid effects in board space. Low simplifies the light and particle work. High and Ultra add local point lighting and denser signals, with a fixed vertex buffer for all effects. The scene reuses local item geometry and materials. Compatibility uses the existing module art. The item clock receives a private scan or transferred item only from the receiving client’s view, and supplies that result to the renderer after the reveal point. Replay shows the public outcomes recorded in the event log.

## Captures

- [Spyglass scanning the relay](items/spyglass.jpg)
- [Shield forming around the local grid](items/shield.jpg)
- [Unstable Battery charging with power still at 4/6](items/battery-charge.jpg)
- [The same Battery’s successful arrival with power at 6/6](items/battery-arrival.jpg)

## Verification

Measured in Edge at 1360 × 860 on the same Windows desktop, with the same High preset and item fixtures. CPU p95 measures submission around the Three.js render call, excluding the browser’s 2D compositing and GPU completion.

| Build | Activations | Measured frames | CPU p95 | Peak draws | Peak triangles |
| --- | ---: | ---: | ---: | ---: | ---: |
| Graphics Engine 2.0, `0ec8027` | 9 | 516 | 7.1 ms | 120 | 11,294 |
| Cinematic items, final stress run | 27 | 751 | 7.2 ms | 134 | 11,392 |

The updated renderer held at 44 geometries and 11 textures after each of three cycles through all nine modules on the same page. Each cycle returned to the same menu scene. This checks retained renderer objects rather than total GPU memory. Physical phone performance and long-session GPU memory were outside the measurements.

All 53 automated regression tests passed. Edge completed all nine items at every graphics tier. WebKit completed the gallery in phone-sized compatibility mode with and without reduced motion. Browser checks also covered valid combinations, both Battery outcomes, replay cancellation and speed changes, Pass & Play, local singleplayer and online host and guest views.
