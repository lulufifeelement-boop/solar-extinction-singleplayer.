# 01 — Game Design Document (GDD)

**Project:** SOLAR EXTINCTION  
**Document version:** 0.1 · **Date:** 2026-12-07  
**Status:** Pre-production baseline  
**Reference:** *Put Out The Sun* (BchaoStudio), used for public-facing mechanic research only.

## 1. Product vision

SOLAR EXTINCTION is an original browser-based 3D incremental simulation / automation game in which a crew of space-industry operators gradually cools and extinguishes a star. The player begins with a simple handheld water tool and manual ice gathering, then builds a resource network, deploys vehicles and automated cooling units, opens remote outposts and coordinates a crew of up to six human or AI-controlled operators.

The fantasy is not simply “shoot water at a sun”. It is the visible conversion of a small manual job into a sprawling industrial operation. A player should be able to point at a region of the star and see the evidence of their work: a permanently darkened surface, completed sectors, a growing factory and a more capable cooling fleet.

The project must remain independently authored. It may use the broad genre, loop and public mechanics of the reference as research, but it must create new character design, setting details, names, UI, geometry, textures, animations, audio and code. SOLAR EXTINCTION must not reuse protected game files or attempt to reproduce non-public implementation.

## 2. Design pillars

1. **Visible, persistent progress.** Every cooling action changes a permanent world state. The cooled surface is both a reward and a navigational record.
2. **Manual work becomes automation.** Early player labour is meaningful, but the long-term goal is to create reliable systems that do work without constant supervision.
3. **Every system feeds another system.** Ice, water, energy, credits, heat safety, machines and transport are interconnected, with understandable bottlenecks.
4. **Co-op is additive, not mandatory.** Solo play must be completable. Up to six players can divide work without making any role essential to unlock basic progress.
5. **Humans and agents use the same rules.** An AI player observes and acts through the same validated game-state/action layer as a human; no secret resources, impossible movement or privileged commands.
6. **Readable 3D at browser performance.** The solar scale should feel enormous, while the actual simulation remains bounded and measurable.

## 3. Product definition

| Attribute | Project target |
|---|---|
| Genre | 3D incremental simulation, light factory automation, exploration, co-op |
| Primary platform | Desktop browser |
| Supported browsers | Chrome, Edge, Firefox, Safari (current and previous major where feasible) |
| Additional platform | Tablet / mobile browser with adaptive controls; not the visual baseline |
| Players | 1–6 humans, with optional AI crew members |
| Session structure | Persistent campaign world; short sessions supported by save-anytime and reconnect |
| Target completion | 3–5 hours solo campaign, 2.5–4 hours with a coordinated 4–6 person crew (PROJECT TARGET, tune by telemetry) |
| Camera | First-person default, optional third-person vehicle / accessibility view |
| Monetization | Not specified in this document; avoid pay-to-win progression assumptions |
| Accessibility | Remappable controls, subtitles, colour-safe sector states, scalable HUD, reduced motion and simplified interaction modes |

## 4. Player fantasy and roles

The player is a licensed operator in a small orbital industrial crew. The default playable character is an original pressure-suited technician with a modular arm rig, helmet silhouette and tool harness. The design must not reproduce the reference's alien silhouette.

Role selection is a soft specialization, not a hard class lock:

- **Surface Operator:** efficient direct cooling, sector cleanup and heat survival.
- **Ice Miner:** faster manual extraction, carry capacity and deposit handling.
- **Systems Engineer:** placement range, build speed, machine diagnostics and routing.
- **Pilot:** vehicle handling, travel efficiency and remote delivery bonuses.
- **Coordinator:** improved map/telemetry tools and shared task assignment.

A player may respec at the base for a modest in-game cost. Every role can operate every core tool. AI agents can be assigned a role profile but remain constrained by ordinary inventory, money, range, cooldown and physics.

## 5. Core gameplay loops

### 5.1 Moment-to-moment loop (30 seconds–3 minutes)

1. Identify a hot solar cell or a sector close to completion.
2. Check water, weapon charge, heat and route to safety.
3. Aim and apply cooling.
4. Observe water/steam effects and cell-state change.
5. Receive credit for newly removed heat; avoid wasting water on already cooled cells.
6. Finish the sector, collect the completion bonus, or retreat to refill.

### 5.2 Session loop (5–20 minutes)

1. Review the crew's water and ice network.
2. Mine ice manually or repair a production bottleneck.
3. Move ice into a well, melt it into water, then buffer it.
4. Refill the capsule, hand tools and automated devices.
5. Buy an upgrade or build one new machine.
6. Send a player or vehicle to a new surface sector and continue cooling.

### 5.3 Campaign loop (30–90 minutes)

1. Complete local sectors to earn credits.
2. Improve personal tool, suit and movement.
3. Build a stable ice → water → cooling supply chain.
4. Unlock vehicle and automated systems.
5. Open remote outposts and extend coverage to the far hemisphere / poles.
6. Upgrade fleet and production to support large-scale cooling.
7. Complete the star and enter the finale.

## 6. Progression phases

| Phase | Player capability | Main bottleneck | Unlock / exit criterion |
|---|---|---|---|
| 0. Orientation | Walk, aim, use starter tool, read heat/water HUD | Tiny water reserve and heat exposure | Complete a training cell, return to base |
| 1. First contract | Starter and low-tier tools, pickaxe, capsule refill | Manual ice supply and low throughput | Purchase first weapon upgrade and establish repeatable refill |
| 2. Small industry | Ice Breaker, conveyor, well buffer | Belt routing and storage capacity | Maintain water reserve above target for 5 minutes |
| 3. Surface mobility | Water Bike / Water Car, stronger sprayers | Travel time and vehicle refill | Complete a remote sector using a vehicle |
| 4. Automated cooling | Turrets, drones, launcher systems | Water network starvation and target allocation | Sustain automation without player-fed ice for 10 minutes |
| 5. Outpost network | Five remote stations, local resource loops | Inter-station logistics, capital investment | Bring each station online and connect it to the campaign state |
| 6. Industrial endgame | Heavy weapons, fleet, large-area cooling | Power, water distribution and remaining hot sectors | Reach 99% cooled and prepare final operation |
| 7. Finale | Global cooling event and end sequence | Coordinated final remaining hot regions | Cool all required cells and complete final interaction |

All progression prices, thresholds and timings are new project balance values; they are not extracted from the reference.

## 7. World and locations

### 7.1 Main orbital base

A small industrial asteroid in a stable orbit provides the safe hub. It contains:

- Arrival / capsule docking bay.
- Ice mountain and extraction face.
- Ice breaker and conveyor build zone.
- Well, melting plant, tanks and distribution manifold.
- Workshop / store and upgrade terminal.
- Vehicle garage and launch pad.
- Solar overview table and mission board.
- Player spawn, medical/recovery station and save point.
- AI configuration terminal and multiplayer room panel.

The base is a persistent 3D location with modular construction slots, not an unlimited free-build sandbox. The build area should be large enough for meaningful factory layouts but bounded for performance and readable pathing.

### 7.2 Solar surface

A large spherical star is represented by a stable cell atlas. The surface has several visual climate bands and sector landmarks to assist navigation. The visible Sun is enormous, with a distant base and capsule providing scale. Cooled cells become dark, glassy/charred and low-emission; hot cells retain moving plasma, bright fissures and heat haze.

### 7.3 Five outposts

The reference explicitly describes five additional outposts, each with its own ice mountain and well. For SOLAR EXTINCTION, use five original orbital stations distributed at distinct longitudes/latitudes: Far Meridian, Dusk Array, North Crown, South Crown and Terminator Relay. The names are project inventions. Each has a local well, capsule pad, compact build grid, station tank and local ice node. Outposts extend resource and travel options but do not require a separate disconnected campaign save.

### 7.4 Exploration and movement

The player moves over the star's curved surface using local tangent-plane locomotion and a gravity vector pointing toward the sphere centre. Surface navigation must support polar movement and seam-free cell addressing. Vehicles use the same planetary frame and cannot fall through the sphere or drift into space from ordinary bumps.

## 8. Character and survival

The player has health, heat, water capacity (for carried tools), equipment slots and a movement stamina/boost resource. Heat is the primary surface hazard. The player receives warning stages before damage and death. Safe zones are the base, capsule interior and explicitly cooled staging pads. A teammate can spray an overheated player to reduce heat.

Death is a recoverable failure, not a campaign reset. The player respawns at the capsule/base with a short recovery penalty, a dropped temporary tool pack if carrying unbanked items, and a clear route back to the crew. Do not delete permanent solar progress, purchased upgrades or shared factory assets because of one death.

## 9. Economy and rewards

Two wallet scopes:

- **Personal credits:** weapon purchases, optional cosmetic utility items and personal skill respec.
- **Crew credits:** upgrades to suit baseline, well, base capacity, outposts, shared vehicles and automated infrastructure.

Every reward transaction is server-authoritative and idempotent. Credits are earned for newly removed solar heat. Re-spraying a cooled cell pays zero. A sector completion bonus is paid once per sector per campaign. Crew-size scaling must keep solo and six-player runs within a fair expected completion range; design formula is defined in the gameplay spec.

### Starter economy target (PROJECT PROPOSAL)

| Item | Proposed cost | Unlock rationale |
|---|---:|---|
| Pocket Squirter analogue | 180 Cr | First meaningful range/flow upgrade |
| Pressure Lance | 650 Cr | Reliable mid-range single target |
| Backpack Pump | 2,400 Cr | Longer surface work cycle |
| First ice breaker | 4,000 Crew Cr | Begins automation |
| First 1,000 L tank | 6,000 Crew Cr | Reduces refill interruption |
| Water Bike | 18,000 Crew Cr | Surface reconnaissance |
| First outpost | Free after orientation milestone | Expansion milestone |

These are initial test prices, not final balance.

## 10. Arsenal and tools — design-facing list

Weapon names from the reference are recorded as research identifiers, not proposed final names. SOLAR EXTINCTION should use new names and visual silhouettes.

| Reference item | SOLAR EXTINCTION role | Player fantasy |
|---|---|---|
| Spit | Starter nozzle | Tiny, funny, low-flow first drop |
| Pocket Squirter | Compact pistol | Precise tap for partially hot cells |
| Gusher | Pressure sprayer | Reliable continuous beam |
| Backpack Pump | High-capacity hose | Sustained surface work |
| Hydra Quad | Multi-nozzle rig | Wide fan coverage |
| Hose Cannon | Long-range hose | Safe standoff from hot areas |
| Splash Launcher | Indirect splash weapon | Arc shot into clusters |
| Riptide | Charged wave projector | Sweep a wide surface lane |
| Gravity Sling | Ice mass launcher | Use a physical ice payload as cooling mass |
| H-Bomb / Mega H-Bomb | Consumable cryo charge | Large burst with friendly-fire and resource trade-offs |
| HYDRO RAIL | Plumbed long-range rail tool | Water-fed precision / long-range strike |
| Hydro Laser / Maelstrom | Late-game beam / vortex tools | High-throughput specialized late-game cooling |

Full project parameters appear in `03_GAMEPLAY_TECHNICAL_SPEC.md`.

## 11. Resource and automation fantasy

Ice is the physical source resource. A player can mine a chunk, carry it or load it into logistics. Ice breakers create consistent output. Conveyors, mergers, splitters and lifts move chunks to a well. A melter converts stored ice into water; tanks buffer it. Pumps and pipes supply capsules, turrets, vehicles and fleet units. Machine starvation is visible and diagnosable.

Automation should feel like a factory puzzle, not a menu toggle. The player must choose placement, routing, throughput and buffer sizes. A well-designed line should operate for a long time without manual intervention, but failures (blocked belt, empty ice face, disconnected pipe, full tank, power limit) must be legible and recoverable.

## 12. Failure conditions and victory

### Failure / setback conditions

- Player overheats and respawns.
- A machine stalls due to a missing input, blocked output or broken connection.
- Water supply runs dry and automated cooling pauses.
- A vehicle runs out of water and must return to a refill point.
- A player disconnects; their avatar enters safe idle and is reclaimed after a grace period.

There is no global game-over from ordinary resource starvation. The crew can repair, refill or rebuild.

### Victory

Victory requires all required solar cells to reach the final cooled state, all critical sector completion events to be committed, and the crew to trigger the final stabilization console at the main base. The finale shows the star transitioning from active plasma to a stable dark remnant, then provides a results screen: time, total water used, credits earned, cells completed, automation contribution, outposts activated, crew size and optional AI contributions.

Post-win free play is supported. Players can keep building and exploring with a visible “campaign complete” state. The final state is saved and cannot accidentally revert after a refresh.

## 13. Game modes

- **Solo campaign:** 1 human with optional AI crew.
- **Co-op campaign:** 2–6 humans, optional AI fillers only if room settings allow.
- **AI laboratory:** private room to test agents; standard gameplay rules and logs.
- **Sandbox / creative test mode:** developer-only or explicit separate mode; unlimited inventory and commands must not contaminate ranked campaign saves.

## 14. UX screen inventory

| Screen | Core information / actions |
|---|---|
| Main menu | Continue, new campaign, join room, settings, credits |
| New campaign | World seed (optional), difficulty modifiers, AI crew toggle, privacy |
| Room lobby | Invite code, friends, player slots, role preferences, ready state |
| Character setup | Suit colours, approved cosmetics, accessibility presets |
| Base HUD | Health/heat, water, currency, selected tool, objective, compass |
| Surface HUD | Heat warning, water/charge, reticle, sector ID/progress, distance to capsule |
| Inventory | Tools, consumables, carry slots, loadout |
| Store | Categories, price, requirements, comparison and buy confirmation |
| Upgrades | Personal vs crew tabs, tree prerequisites, before/after stats |
| Solar map | Globe, sector states, outposts, player/vehicle positions, automated target assignments |
| Mission board | Primary/optional objectives, sector progress, rewards |
| Factory panel | Ice / water / power flows, buffers, stalled machines and connection graph |
| Vehicle bay | Spawn, ownership, water state, delivery pad and vehicle recall |
| AI management | Provider status, role-to-model assignment, permissions, budget, action log |
| Settings | Graphics, controls, sound, language, accessibility, network diagnostics |
| Save / session | Save status, session ID, reconnect, leave confirmation |
| Results / finale | Campaign stats, crew stats, shareable summary, post-win continue |

## 15. Accessibility and onboarding

- Every critical state must use more than colour: icon, pattern or label for HOT / COOLING / COOLED.
- Heat warning must include a sound cue and a text/icon cue.
- Adjustable FOV, mouse sensitivity, camera shake, motion blur and chromatic aberration (off by default if accessibility impact is high).
- Remappable keyboard, mouse and controller inputs; touch controls for mobile.
- Captions for warnings and machine state changes.
- Intro tutorial must teach cooling, heat, refill, credit reward, ice mining and the first conveyor before opening the full build menu.
- Tooltips should distinguish “no effect” from “no reward”: spraying an already cooled cell may still produce an effect, but no progression payout; ideally show a low-saturation blocked indicator before firing.

## 16. Content boundaries

The first release should deliver the complete progression loop and finale rather than a large empty universe. Avoid adding large numbers of unique locations before the core factory, co-op and save systems are stable. New weapon tiers, outpost variants and cosmetic sun themes can be data-driven additions after the campaign is accepted.
