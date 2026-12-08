# 07 — Asset Specification

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Asset principles

All shipped assets must be original, commissioned, generated with appropriate rights, or properly licensed. Public screenshots are for visual study only. Do not extract models, meshes, textures, sounds, logos, UI icons, animations or other protected files from Put Out The Sun.

Primary interchange: glTF 2.0 / GLB for static and skinned 3D assets. Textures: KTX2 / Basis Universal. Source files remain in DCC format (e.g. Blender). Version and licensing metadata must be recorded for every imported external asset.

## 2. World and environment assets

| Asset ID | Asset | Variants / notes | Priority |
|---|---|---|---|
| ENV-001 | Solar sphere base mesh | LOD0–LOD3; seam-free UV / cell atlas coordinates | P0 |
| ENV-002 | Geodesic cell overlay | Static topology, sector boundary masks, map overlay | P0 |
| ENV-003 | Hot plasma material | Main and polar variants, animated shader parameters | P0 |
| ENV-004 | Wet transition material | Temporary heat/water response | P0 |
| ENV-005 | Cooled crust material | Persistent dark basalt/glass state | P0 |
| ENV-006 | Solar fissure/decal set | Small, medium, large procedural variants | P1 |
| ENV-007 | Star atmosphere rim / corona | Performance-scalable shader and mesh | P1 |
| ENV-008 | Space backdrop | Starfield, nebula silhouettes, no recognizable copyrighted imagery | P1 |
| ENV-009 | Main asteroid base | Exterior modular kit + collision | P0 |
| ENV-010 | Base interior / workshop | Shop, mission board, control room | P1 |
| ENV-011 | Ice mountain | Breakable surface pieces and resource-node variants | P0 |
| ENV-012 | Outpost station kit | 5 layouts using modular components | P1 |
| ENV-013 | Capsule pads | Main base + outpost pad | P0 |
| ENV-014 | Surface navigation landmarks | Cooled towers, markers, beacon structures | P1 |

## 3. Character assets

| Asset ID | Asset | Requirements |
|---|---|---|
| CHAR-001 | Player technician base mesh | Original non-reference silhouette; 1P arms + optional full body |
| CHAR-002 | Helmet and suit variants | Palette, visor, utility attachments |
| CHAR-003 | First-person hands / arms rig | Separate hand poses for every tool and interaction |
| CHAR-004 | Crew colour palette | 6 high-contrast variants; colour-safe icon overlay |
| CHAR-005 | AI crew visual indicator | Subtle nameplate/role badge; must not imply privileged status |
| CHAR-006 | Death / respawn visual states | Thermal distress, fall, safe return |

### Animation list

- Idle / look, walk, sprint, jump, fall, land, surface stumble.
- Tool draw, holster, aim, fire loop, recoil, reload, refill.
- Pickaxe strike, ice pickup, carry idle, deposit.
- Build preview / place, rotate, repair, demolish.
- Console use, shop interaction, map gesture.
- Vehicle enter/exit, steering, spray/fire, emergency stop.
- Heat warning, distress, death, respawn, emote.

Animation clips should have root-motion settings documented. Movement should be code-driven; avoid mixing root motion with network authority unless the motion is specifically a short server-approved animation.

## 4. Weapons and equipment

Each item requires:
- first-person view model;
- optional world/drop model;
- icon and inventory thumbnail;
- material variants;
- muzzle/nozzle socket;
- reload/refill interaction points;
- fire, idle, aim, cooldown and empty states;
- audio events;
- collision proxy;
- LOD and memory budget.

Core asset list:

1. Starter mist wand.
2. Compact sidearm sprayer.
3. Pressure lance.
4. Backpack water rig.
5. Quad nozzle rig.
6. Longline hose cannon.
7. Splash mortar.
8. Tidal wave projector.
9. Ice mass driver.
10. Cryo charge and large cryo charge.
11. Plumbed flux rail.
12. Focused thermal ray.
13. Vortex water jet.
14. Pickaxe and ice breaker tools.
15. Jetpack and heat shield modules.

## 5. Factory and machine assets

| Asset ID | Asset family | Required sub-assets / states |
|---|---|---|
| MACH-001 | Straight conveyor | 1m / 2m / 4m segments, endpoint sockets |
| MACH-002 | Curved conveyor | 15°/30°/45° curve variants |
| MACH-003 | Merger / splitter | Clear port markings and animated belt routing |
| MACH-004 | Lift | Vertical and diagonal lift modules |
| MACH-005 | Ice breaker | Intake teeth, break animation, output port |
| MACH-006 | Balloon catapult | Load, inflate, aim, launch states |
| MACH-007 | Trebuchet | Loading arm, release mechanism, projectile socket |
| MACH-008 | Ice launcher | High arc and launch support |
| MACH-009 | Well / melter | Intake hopper, tank gauge, water outlet |
| MACH-010 | Reservoir | Multiple capacities, transparent level window |
| MACH-011 | Pipe network kit | Straight, elbow, tee, valve, pump, connector |
| MACH-012 | Water turret | Base, pivot, barrel, water feed connector |
| MACH-013 | Drone dock / drone | Refill, flight, spray, return, idle |
| MACH-014 | Tanker | Original flying/crawler vehicle with tank |
| MACH-015 | Comet tug | Capture arm, tow system and release effect |
| MACH-016 | Control / telemetry panel | Flow graphs, state icons, maintenance alerts |

Machine states must have animated cues: idle, working, starved, jammed, blocked, damaged and maintenance. One base model may use material/animation state variants; do not produce separate full meshes for every state unless justified.

## 6. Vehicle assets

- Water Bike: chassis, water tank, wheel/hover rigs, spray nozzle, rider socket.
- Water Car: chassis, wheels, cabin, tank, spray mount, optional passenger seat.
- Fire Truck: cab, tank body, heavy nozzle, wheel rig, hose/pipe coupling.
- Ice Tank: stationary base emplacement, traverse platform, barrel, shell/effect socket.
- Water Ship: hull, wings/lift surfaces, landing gear, cockpit, water tank, belly nozzle, engine VFX.
- Capsule: shell, hatch, landing feet, cockpit, tank, docking connectors and launch effect.

Each vehicle needs collision proxies separated from render meshes, LODs, damage state, interaction prompts and a low-cost network representation for distant vehicles.

## 7. Effects and particle libraries

- Water jet droplets and mist.
- Impact splash variants by material / surface angle.
- Steam burst and long plume.
- Solar heat haze and corona.
- Cooling material transition / crackle.
- Ice crack, fracture, chips and chunk break.
- Conveyor dust / metal impact.
- Turret firing, drone spray, tanker discharge.
- Ballistic ice impact.
- Cryo charge flash, shockwave and debris.
- Outpost activation / fast travel.
- Finale star shutdown and result transition.

Every effect needs low/medium/high particle budgets and an option to disable motion-heavy layers.

## 8. UI assets

- HUD icons: health, heat, water, weapon charge, crew, credits, ice, well, power, objective.
- State icons: hot, wetting, cooled, starved, blocked, disconnected, jammed, full.
- Map icons: capsule, base, outpost, player, AI crew, vehicle, turret, drone, target sector.
- Store category icons, weapon thumbnails, upgrade nodes, objective markers.
- Build ghost material and invalid placement overlays.
- Six player colour marks with non-colour shape differences.

SVG is preferred for scalable icons. Do not use rasterized text in UI art.

## 9. Audio inventory

| Category | Required cues |
|---|---|
| Player | footsteps on metal/ice/cooled crust, suit movement, breath/heat warning, pickup/deposit |
| Weapons | draw, idle loop, fire, empty, reload/refill, impact, charged release |
| Environment | solar rumble, corona, base ambience, ice mountain creaks, space ambience |
| Factory | conveyor, merger, lift, crusher, pump, water flow, jam alarm, full tank |
| Vehicles | engine/hover, movement, collision, spray, brake, enter/exit |
| UI | hover, select, cancel, purchase, error, objective, sector complete, save status |
| Co-op | join/leave cue, task notification, optional proximity voice treatment |
| Finale | original musical sting and star shutdown soundscape |

## 10. Technical budgets and naming

- Static environment GLB: target under 10 MB per modular kit bundle before compression.
- Character GLB: target under 8 MB plus texture set; optimize bone count.
- 2K textures for main hero surfaces; 1K or atlas textures for repeated machinery; 512px for small icons/props.
- Use texture atlases and trim sheets for pipes, belts and repeated structural elements.
- KTX2 for GPU-friendly texture compression; include fallback if browser cannot decode selected format.
- LOD0/1/2/3 for large repeated assets; billboards/impostors only for distant small silhouettes.
- Naming: `CATEGORY_ASSETNAME_VARIANT_LOD##_v###`.
- Each asset manifest entry records source file, author, license, modified date, dependencies, collision, material slots and import settings.

## 11. Asset acceptance

- No missing textures/materials after reload in target browsers.
- No scale or axis errors after GLB round trip.
- Collision fits intended gameplay, not visual mesh complexity.
- LOD changes preserve silhouette and machine state readability.
- Every interactive machine has a distinct intake/output and state indicator.
- Visuals remain comprehensible with VFX density set to Low.
- Licensing metadata exists for every non-original dependency.
