# Environment Engine 1.0

New match configurations default to **Random Environment**. Each of the five rooms has an equal 20% chance. The host or local game draws independently when a match or completed rematch starts, so repeats are possible. Picking a room fixes it for that configuration. Saved custom presets preserve the selection, including Random. Presets and histories made before room selection was added retain the DR / 07 setting they originally used.

| Room | What distinguishes it |
| --- | --- |
| [DR / 07](environments/dr07.jpg) | Original pressure door, service conduits and warm task lighting |
| [Reactor 09](environments/reactor.jpg) | Twin coolant stacks, turning blowers and amber service lights |
| [Orbital Station](environments/orbital.jpg) | Moving observation shutters and a ringed planet beyond the gantry |
| [Cryogenic Laboratory](environments/cryogenic.jpg) | Frosted containment columns, insulated pipes and low condensation |
| [Abyssal Facility](environments/abyssal.jpg) | Reinforced portholes, deep-water silhouettes and drifting exterior particles |

[The room catalogue](../environments.js) keeps the chosen configuration separate from the resolved room identifier. The normal match lifecycle resolves it before starting the game. The online view distributes this identifier to both players, and completed history stores it for viewing and replay. Existing records and messages without an identifier use DR / 07.

[The chamber builder](../chambers.js) mounts only the active location and disposes its geometry, material registrations and textures on a switch. The render loop shares the table, console, stations, robot rig and directional effects. It supplies quality and the current introduction phase to the active room. Hidden tabs and reduced motion use the existing render-loop controls. Low reduces atmosphere and secondary geometry. Ultra adds more exterior or atmospheric detail.

Compatibility mode loads a still of the requested room and robot. Animated play adds only that pair’s cropped WebP atlas. Reduced motion fetches only the still. The artwork is baked from the actual renderer. The four new rooms use a fixed 624 × 718 CSS stage at High and a 561 × 646 output, with 12 frames of the 340 × 255 robot crop at (110, 43) in a four-column sheet. DR / 07 keeps its existing stills and 15-frame sheets. The four rooms add about 1.65 MB of stored WebP art across all 20 robot pairings and four previews. For Echo, the new rooms load roughly 30–37 KB for a still or 75–104 KB with idle animation. Selection previews are about 4–6 KB each.

## Measurements

Edge on Windows, with a 1100 × 790 stage and High graphics. The measurements use Echo, the same camera and no transient effects. CPU is the 95th percentile of elapsed time inside the render submission call. The first-frame column is measured after the room is selected in an already-running renderer. Heap is the browser's reported JavaScript heap and can vary with garbage collection. Hardware phone and GPU-memory measurements were outside this run.

| Room | FPS | CPU p95 | Draw calls | Triangles | First frame | JS heap | Geometries / textures |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Main branch DR / 07 | 30.0 | 2.7 ms | 112 | 10,924 | 31 ms | 9.8 MiB | 42 / 11 |
| Engine DR / 07 | 30.1 | 3.3 ms | 112 | 10,924 | 37 ms | 10.7 MiB | 42 / 11 |
| Reactor 09 | 29.9 | 3.7 ms | 124 | 8,510 | 23 ms | 14.3 MiB | 36 / 12 |
| Orbital Station | 29.9 | 2.8 ms | 101 | 6,998 | 48 ms | 16.1 MiB | 36 / 12 |
| Cryogenic Laboratory | 30.0 | 2.9 ms | 108 | 8,202 | 23 ms | 11.5 MiB | 37 / 13 |
| Abyssal Facility | 29.9 | 2.6 ms | 107 | 8,240 | 49 ms | 14.2 MiB | 39 / 12 |

The measured desktop renderer kept the same resource counts for each chamber across 20 switches. The new 3D rooms use the shared renderer and procedurally drawn textures. Compatibility fetches only the active robot and location pair, as checked in mobile-sized WebKit.

All 59 regression tests passed. Browser checks rendered all 25 chamber and robot pairings and played item, pulse and round effects in each location. They also covered Low and Ultra on a phone-width layout, matching WebKit stills and idle sheets, reduced motion, Random and fixed rematches, saved presets, current and legacy replays, and a live relay match with matching host and guest environments. Graphify was updated. Context Mode was unavailable.
