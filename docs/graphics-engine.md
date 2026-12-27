# Graphics Engine 2.0

Graphics quality is set under **Settings → Display**. High is the default. The old Low performance setting and the old disabled Graphics setting both migrate to Low. Ultra is opt-in. Shadows, Camera, Reduced motion, and Compatibility mode remain available independently.

| Preset | Render scale at desktop / phone widths | Materials | Shadows and atmosphere |
| --- | --- | --- | --- |
| Low | 0.52 / 0.56 | 64 px brushed-colour tile | Soft contact shadows, simplified lighting, fewer sparks |
| High | 0.84 / 0.90 | 256 px colour, roughness and bump tiles | 1024 px optional filtered shadows, light haze and local reflections |
| Ultra | 1.00 / 1.00 | 512 px tiles, stronger environment reflections | 1536 px optional filtered shadows, more detailed machinery, stronger haze, more pulse segments and AgX tone mapping |

The scale is applied to CSS pixels. Sustained slow frames lower the scale within the preset’s limits. The renderer restores resolution gradually. Shadow maps are reused between updates, with extra refreshes on Ultra. High and Ultra selected at startup request antialiasing. The renderer suspends its frame loop when the page is hidden. Reduced motion keeps the camera and idle poses still.

## Rendering and assets

- [Scene and lighting](../scene.js) owns the renderer, camera, stage layout, contact shadows, and local light responses. Rendering starts on demand in 3D and can fall back to compatibility mode if WebGL is unavailable or lost.
- [Surfaces](../surfaces.js) generates seeded brushed-metal colour, roughness and bump tiles. One set is shared per preset. High and Ultra use a prefiltered local reflection texture built once from painted light panels. Exposure and colour use native tone mapping without a full-screen bloom or ambient occlusion pass.
- [Chamber](../room.js) uses instanced plate, frame and rail geometry. The [relay console](../console-model.js) adds a recessed readout, protected switches, a wound assembly and a rotating support. The readout indicators and electrical lighting respond to the same pulse frame as the directional effect.
- [Robots](../robot-models.js) preserve their silhouettes and motion profiles. [Mechanical fittings](../robot-fittings.js) add articulated neck drives, robot-specific optics, fasteners and cable routes. Repeated static fittings share instance batches. The old robot releases its geometry and materials when swapped.
- [Pulse rendering](../pulse-scene.js) keeps shared, bounded buffers for trails and sparks. The barrier uses a view-dependent rim and a travelling surface ripple. The existing timing and result data continue to drive the scene, including in replay.
- [Compatibility](../motion.js) uses the same models baked at a fixed High viewpoint. Each robot has a 561 × 646 chamber image, a portrait, and a 15-frame WebP sheet from a 340 × 255 crop at (110, 43). The browser loads the displayed robot on demand. Reduced motion uses only the still. The idle timer pauses when the page is hidden.

The compatibility assets use local procedural art. To reproduce them, render the scene at a fixed 624 × 718 CSS stage in High with the camera disabled, freeze adaptive scale during capture, and sample an idle cycle at 15 evenly spaced phases. Pack the five-column sheet in row order. Use `pulsePath()` on the capture camera to verify the normalized console and grid anchors if the camera changes. The current source is at 0.563 of image height and the local and rival grids are at 0.887 and 0.472 respectively.

## Captures

| Layout | Original | Graphics Engine 2.0 |
| --- | --- | --- |
| Desktop | [Original desktop](graphics/before-desktop.jpg) | [High desktop](graphics/after-desktop.jpg) |
| Phone | [Original phone](graphics/before-phone.jpg) | [High phone](graphics/after-phone.jpg) |

[Clear travelling to the far grid](graphics/clear-flight.jpg) and [an amplified Surge blocked at the local grid](graphics/shield-impact.jpg) were captured in the actual Three.js renderer.

## Performance and verification

The baseline was main at `6b65305`. Both builds used a fresh local page, the same Echo match, 1440 × 920 or 390 × 844 viewport, camera motion off, and a 4.2-second settled sample. Headless Edge used WebGL on a Windows desktop with an Intel Arc 140V GPU. The phone viewport used the same desktop hardware. CPU time is the 95th percentile of rendering submission, and FPS counts rendered frames. Initial and detailed load are measured from navigation. High and Ultra now paint the chamber while detailed shaders and reflections prepare.

| Build / view | FPS | CPU p95 | Draw calls | Triangles | Initial / detailed load |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original Low / desktop | 15.2 | 4.5 ms | 93 | 7,954 | 0.90 s |
| 2.0 Low / desktop | 15.2 | 5.8 ms | 108 | 10,902 | 1.21 s |
| Original standard / desktop | 30.0 | 6.2 ms | 95 | 7,958 | 1.04 s |
| 2.0 High / desktop | 30.0 | 6.7 ms | 112 | 10,924 | 1.24 / 3.29 s |
| 2.0 Ultra / desktop | 29.9 | 7.4 ms | 113 | 11,044 | 1.25 / 5.16 s |
| Original Low / phone | 15.0 | 4.7 ms | 95 | 7,978 | 0.40 s |
| 2.0 Low / phone | 15.0 | 4.2 ms | 108 | 10,902 | 0.48 s |
| Original standard / phone | 29.7 | 6.0 ms | 97 | 7,982 | 0.43 s |
| 2.0 High / phone | 30.2 | 7.1 ms | 112 | 10,924 | 0.52 / 0.81 s |
| 2.0 Ultra / phone | 30.0 | 7.7 ms | 113 | 11,044 | 0.52 / 0.92 s |

The observed uncompressed local resources for a fresh 3D session grew from about 1.06 MB to 1.09 MB. The complete compatibility artwork grew from 552 KB to 613 KB, with only the active artwork fetched. Echo’s initial reduced-motion chamber artwork went from about 150 KB for the old still and idle sheet to 39 KB for the new still alone.

Desktop High used 12.2 MiB of reported JS heap during the sample, compared with 10.3 MiB on the original standard setting. The warmed desktop renderer stayed at 48 geometries and 11 textures across repeated robot switches and replays. Before the detailed materials loaded, the counts were 42 geometries and 7 textures. Browser resource counts cover loaded graphics objects. Hardware iPhone and iPad timings, GPU memory, and long-session heap behaviour remain unmeasured.

All 50 regression tests passed. Browser checks exercised all five robots, all presets, persisted settings, transparent item icons, reduced-motion loads, replays, and a switch from WebGL to compatibility mode. Phone and tablet layouts ran in WebKit and the desktop layout ran in Edge. A live relay match completed between an Edge host and a WebKit guest with matching match records.
