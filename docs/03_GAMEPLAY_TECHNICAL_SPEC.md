# 03 — Gameplay Technical Specification

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07  
**Label convention:** all numerical balance values below are **PROJECT PROPOSAL** unless explicitly marked as a reference screenshot observation.

## 1. Simulation principles

1. Server simulation is authoritative for movement validation, collisions, heat, water, cell cooling, rewards, purchases, inventory and construction.
2. Client prediction is permitted for responsive movement and tool visuals, but server-confirmed state is final.
3. Rendering is a projection of simulation state. Particle effects do not determine rewards or persistence.
4. Permanent solar progress is monotonic: cell heat never rises after reaching COOLED in campaign mode.
5. Every economic action is transactional and idempotent.
6. Every machine has explicit input, output, buffer, operating state and failure reason.
7. Every AI action is routed through the same command validators as a human action.

## 2. Solar world and cell model

### 2.1 Coordinate frame

Let the star centre be `C = (0,0,0)` and project radius be `R = 500 m`. A surface point is represented by a unit vector `n`, world position `P = C + R*n`, local north/east tangents and a stable cell identifier. All movement and interactions use the local tangent frame; camera up is `n`.

### 2.2 Cell topology proposal

Use an icosahedral geodesic sphere and its dual polygon mesh. The default resolution parameter is frequency `f=64`. A frequency-64 icosphere has `V = 10*f*f+2 = 40,962` vertices and `F = 20*f*f = 81,920` triangular faces. The dual polygon mesh therefore has 40,962 cells: 12 pentagons and 40,950 hexagons, assuming the standard closed icosahedral triangulation. The generator must assert Euler consistency and stable IDs. Do not equate this project topology with the reference game's original mesh.

Each cell record:

```ts
interface SolarCellState {
  cellId: number;
  heatQ: number;          // 0..1000 fixed-point
  moistureQ: number;      // 0..1000 transient
  state: 'HOT'|'WETTING'|'COOLED';
  cooledAt?: number;      // server tick / epoch
  sectorId: number;
  lastRewardEventId?: string;
}
```

### 2.3 Cooling state machine

- `HOT`: `heatQ > 0`, moisture may be zero.
- `WETTING`: a water event has raised moisture; the heat is decreasing.
- `COOLED`: `heatQ == 0` and the cell is permanently complete.

Transition logic:

`HOT -> WETTING` when valid water impact reaches cell and server confirms positive resource consumption.  
`WETTING -> HOT` if moisture expires before cell heat reaches zero.  
`WETTING -> COOLED` when heat reaches zero.  
`COOLED` is terminal in standard campaign mode.

The initial `heatQ` may vary by solar biome (e.g. 850–1000). Water consumption maps to heat reduction through a weapon profile: `rawCoolingQ = waterLitres * potencyQPerL`. The weapon profile distributes `rawCoolingQ` across affected cells using normalized weights (weights sum to 1); direct-hit tools put most of the weight on the impact cell, while area weapons distribute it among neighbours. Each cell reduction is clamped by its remaining `heatQ`. A projectile payload may specify an explicit equivalent water mass. A wetting state stores only temporary surface moisture/visual data; the removed heat is permanent. If the water event ends before the cell reaches zero, the cell may remain WETTING briefly and return to HOT when moisture reaches zero. No reward is generated for a cell already at zero.

### 2.4 Hit processing

1. Client submits aim vector and fire intent.
2. Server checks actor state, tool ownership, cooldown, ammo/water, range, line of sight and rate limit.
3. Server simulates a ray or projectile against authoritative collision proxies.
4. Impact point is converted to a cell ID using deterministic spherical indexing.
5. Weapon profile produces a list of target cell IDs and per-cell potency weights.
6. Server consumes water/ammo, reduces heat and writes cell delta events.
7. Newly removed heat generates a reward ledger entry; a sector-complete bonus is issued once.
8. Server broadcasts compact cell updates and a reward event.
9. Client updates the solar-cell texture atlas and plays pooled effects.

### 2.5 Data representation and rendering

Do not instantiate a separate high-detail mesh for each cell. Store cell heat/state in compact GPU-compatible buffers or texture atlases. Recommended representation:

- `R16UI`/`R32UI` texture or buffer for heat values and flags.
- Static cell ID / neighbour tables generated at build time.
- Packed bitset for COOLED cells in persistence.
- Sparse list of non-default moisture / transient states.
- Server event stream containing `(cellId, heatQ, state, eventVersion)` deltas.

Render the full star with a base sphere mesh and shader-driven cell overlay. Close-up geometry can add a few visual fissures or decals, but authoritative state remains cell data. Cell boundaries should be subtle and only emphasized by map/sector mode or nearby HUD inspection.

### 2.6 Sectors

Group adjacent cells into sectors (project proposal: 256–512 cells each, tuned to camera scale and objective pacing). A sector exposes:
- `totalCells`, `cooledCells`, `heatRemaining`, `percentComplete`;
- one-time `completionRewardClaimed`;
- region multiplier and sector objective flags.

The sector map and cell graph must have deterministic IDs across browser sessions and server restarts.

## 3. Heat, survival and damage

### 3.1 Player heat

`playerHeat` range: 0–100. Project proposal for initial tuning:

| Condition | Heat change |
|---|---:|
| Hot solar surface standing | +7.5 units/s |
| Moving through recently cooled but still warm cells | +3 units/s |
| Standing on fully cooled cell | 0 units/s |
| Capsule interior | −30 units/s |
| Base safe zone | −50 units/s |
| Teammate spray hit | −18 units/s plus short grace |
| Suit heat shield level | reduces hot-surface gain by 10% per level, capped at 40% |

Warnings: 65 = warning UI, 80 = critical audio and screen edge cue, 95 = damage begins, 100 = death. At 95+, apply 12 health damage/s until heat decreases or death. The player gets at least 2 seconds of clear warning after reaching 80 in the default difficulty.

### 3.2 Damage and death

Health target 100. Hazard damage and explosion damage are separate types. Friendly fire from large cryo/kinetic events is configurable per room, default low but non-zero for dangerous late-game tools. On death:
- actor enters ragdoll/short fall animation;
- server moves player to `RESPAWNING` state;
- permanent cells, crew credits and factory state remain unchanged;
- temporary carried ice may drop into a reclaimable crate for 90 s;
- respawn after 8 s at capsule/base;
- reconnecting dead players recover the state from the server snapshot.

### 3.3 Heat protection

Suit upgrades have four tiers. Heat gain multiplier targets `[1.0, 0.88, 0.76, 0.64]`. Jetpack/boost fuel is separate from thermal protection. Heat damage must not be bypassed by client-side movement or camera position.

## 4. Player locomotion and interaction

Project movement tuning:

| Parameter | Target |
|---|---:|
| Walk speed | 5.5 m/s |
| Sprint speed | 8.5 m/s |
| Ground acceleration | 18 m/s² |
| Jump initial tangent impulse | 6.0 m/s |
| Jetpack vertical/tangent boost | 7.0 m/s max |
| Interaction reach | 3.0 m |
| Tool reach | Per weapon profile |
| Capsule interaction radius | 2.5 m |

Movement is computed in the tangent plane; gravity is `g = -g0*n` on surface. Apply slope/curvature correction so a player walking over a sphere maintains contact. Use a swept capsule for collision; avoid tunnelling at sprint speed. Interaction requests include target ID and expected state version; server rejects stale or out-of-range commands.

## 5. Water, ice and economy

### 5.1 Units and conversion

- 1 resource unit (RU) = 10 L of water-equivalent.
- 1 ice chunk = 1 RU after melting (project baseline).
- A well accepts solid ice and produces water at its melt rate, constrained by tank space and input buffer.
- Pipe network has finite throughput and pressure loss; device draw cannot exceed the connected network budget.

### 5.2 Ice nodes

Each ice mountain is a resource node with health/remaining mass and regeneration mode. Project default:
- Manual pickaxe cycle: 0.9 s per strike, 3 strikes per chunk on baseline tool.
- Each chunk: 1 RU.
- Player carry capacity: 4 chunks; miner role upgrade +2.
- Ice Breaker: 1 chunk per 6 s, consumes 1 power unit/s.
- Depleted ice face regenerates slowly; a local station node should recover over 10–15 minutes to prevent hard softlocks. This is a SOLAR balancing choice, not a confirmed reference mechanic.

### 5.3 Well and water network

- Starter well tank: 1,000 L.
- Starter melt rate: 20 L/s.
- Starter pump throughput: 30 L/s.
- Pipe segment baseline: 25 L/s, upgraded trunk 80 L/s.
- Device request priority: player capsule > active player tool refill > station storage > turrets > drone fleet > cosmetic/test devices.
- Starvation state is exposed to each connected machine. Device must stop firing when water is unavailable and resume automatically when supply returns.

### 5.4 Economy formula

Let `deltaHeat` be heat removed in normalized cell units. Project proposal:

`credits = floor(deltaHeat * 0.08 * weaponRewardMult * regionMult * crewMult)`

`crewMult = min(1.0 + 0.10*(crewSize-1), 1.50)`.

Sector completion bonus is paid once: `sectorBonus = baseSectorReward * regionMult`, with base reward based on sector cell count and difficulty. A server-side ledger enforces idempotency by `reward_event_id`. Rewards should scale with actual newly removed heat, not number of render frames or particles.

## 6. Weapon specification

All rows below are initial **PROJECT PROPOSALS**; weapon names are original aliases. Ranges, costs and water use require playtest.

| Weapon ID / role | Cost | Range | Water / ammo | Cadence | Cooling potency (PROJECT) | Effective area |
|---|---:|---:|---:|---:|---:|---|
| WPN_MIST_WAND (starter spit) | 0 | 14 m | 1.2 L/s | Continuous | 25 Q/L (30 Q/s) | 1 cell, pinpoint |
| WPN_SPRITZ_SIDEARM | 180 Cr | 20 m | 2.5 L/s | Continuous | 30 Q/L (75 Q/s) | 1 cell, tight cone |
| WPN_PRESSURE_LANCE | 650 Cr | 26 m | 4 L/s | Continuous | 35 Q/L (140 Q/s) | 1–2 cells |
| WPN_HYDRO_RIG | 2,400 Cr | 30 m | 7 L/s | Continuous | 28 Q/L (196 Q/s) | 2–3 cells, backpack tank |
| WPN_QUAD_NOZZLE | 11,000 Cr | 28 m | 13 L/s | Continuous | 18 Q/L (234 Q/s) | 5-cell fan; total throughput shared across cells |
| WPN_LONGLINE_CANNON | 35,000 Cr | 45 m | 9 L/s | Continuous | 40 Q/L (360 Q/s) | 1–2 cells, tether / hose stability |
| WPN_AQUA_MORTAR | 90,000 Cr | 38 m | 28 L/shot | 3.5 s | 60 Q/L = 1,680 Q per shot | 12-cell splash, weighted by impact distance |
| WPN_TIDAL_PULSE | 280,000 Cr | 35 m | 70 L/charge | 8 s charge/cooldown | 35 Q/L = 2,450 Q per charge | Up to 30 cells in a ground-following wave |
| WPN_MASS_DRIVER | 650,000 Cr | 60 m lock | 100 RU ice payload (1,000 L equivalent) | 10 s reload | 25,000 Q per payload | Up to 50 cells; physical ice impact |
| WPN_CRYO_CHARGE | 1,200,000 Cr | 25 m throw | 1 charge | 15 s recharge | 9,000 Q per charge | Up to 20 cells; friendly-fire setting applies |
| WPN_APEX_CHARGE | 8,000,000 Cr | 30 m throw | 1 charge | 45 s | 70,000 Q per charge | Up to 80 cells; strong warning and ally damage |
| BLD_FLUX_RAIL (plumbed) | 3,500,000 Crew Cr | 120 m | 6 L/s | Continuous | 45 Q/L (270 Q/s) | 1–3 cells; requires pipe connection |
| WPN_THERMAL_RAY | 5,000,000 Cr | 65 m | 10 L/s + power | Continuous | 60 Q/L (600 Q/s) | 1 cell, focused beam |
| WPN_VORTEX_JET | 7,500,000 Cr | 32 m | 25 L/s | 6 s burst | 22 Q/L (550 Q/s) | Up to 8 cells, rotating fan |

### 6.1 Weapon upgrades

- Pressure: increases cooling potency and stream stability, not just visual force.
- Nozzle width: increases area while reducing per-cell intensity if total water is fixed.
- Tank size: increases carried volume; does not increase network production.
- Efficiency: reduces water per unit of removed heat.
- Range: changes maximum reliable hit distance and projectile falloff.
- Charge capacity: supports large weapons without bypassing server cooldown.

All upgrades must have diminishing returns and display exact before/after numbers. A weapon cannot produce credits from a cell that is already COOLED.

## 7. Mining and resource handling

### 7.1 Manual mining

1. Aim at an ice face and request strike.
2. Server checks tool, range, line of sight and mining cooldown.
3. Ice node health is reduced.
4. At zero health, spawn a chunk entity with unique ID and 1 RU payload.
5. Player pickup changes ownership into inventory; carry weight/slot limits apply.
6. Deposit interaction transfers payload to a valid intake and removes it from inventory.

### 7.2 Logistics movement

Ice chunks are physical visual entities but resource movement is simulated as discrete packets on a server-side graph. When a chunk enters a conveyor, it is assigned to the next valid node/edge slot. Client interpolates position. A belt must not create unlimited physical debris; use a fixed number of visible chunk proxies and count payload in the network.

### 7.3 Melting and storage

A well or melter processes ice packets into water. Water tanks have `capacityL`, `currentL`, `inflowRate`, `outflowRate` and `networkId`. Water cannot be duplicated by parallel requests; updates use a server transaction and monotonic version.

## 8. Automation system catalogue

| Machine | Input | Output | Primary state | Project purpose |
|---|---|---|---|---|
| Conveyor belt | Ice chunks | Ice chunks | Running / blocked / no input | Linear and curved transport |
| Merger | 2–4 belt inputs | 1 belt output | Fair merge / input starvation | Combine production lines |
| Splitter | 1 belt input | 2–4 outputs | Ratio config / blocked branch | Distribute chunks |
| Lift | Ground belt | Elevated belt | Running / jammed | Vertical transport |
| Ice Breaker | Ice node + power | Chunks | Mining / depleted / jammed | Automated extraction |
| Balloon Catapult | Ice chunk + power | Launched chunk | Loading / aim / launch / cooldown | Long-range ballistic logistics |
| Trebuchet | Ice payload + power | Launched payload | Loading / draw / launch | High-throughput remote delivery |
| Launcher | Ice payload | Ice payload in flight | Ready / cooldown | Specialized long-range transport |
| Well / Melter | Ice chunks + power | Water | Melting / full / starved | Converts ice to water |
| Reservoir | Water | Water buffer | Filling / draining / full | Smooth supply |
| Water Turret | Water + target arc | Solar cooling | Ready / firing / starved | Fixed automated cooling |
| Water Drone | Water at station / base | Solar cooling | Refill / route / spray / return | Mobile autonomous unit |
| Tanker | Water reservoir | Solar cooling | Dispatch / route / spray / return | Large mobile automated cooling |
| Comet Tug | Ice comet target | Comet payload / impact | Acquire / tow / release | Late-game cooling with external mass |

### 8.1 Initial machine costs and throughput (PROJECT PROPOSAL)

| Machine | Initial Crew Cr cost | Throughput / buffer target |
|---|---:|---|
| Conveyor segment | 60 / segment | 2 chunks/s per lane |
| Curve segment | 90 / segment | 2 chunks/s per lane |
| Merger / splitter | 350 | Up to 4 inputs / 4 outputs; 8 chunks/s combined |
| Lift | 600 | 1.5 chunks/s |
| Ice Breaker | 2,500 | 1 chunk / 6 s |
| Balloon Catapult | 1,500 | 1 chunk / 8 s; range 60 m |
| Trebuchet | 5,000 | 1 payload / 12 s; range 120 m |
| Ice Launcher | 8,000 | 1 payload / 6 s; configurable target arc |
| Well / Ice Machine / Melter | 4,000 | 20 L/s melt rate; 1,000 L starter tank |
| Reservoir | 1,200 | 2,000 L buffer; 40 L/s max transfer |
| Pipe segment | 25 / segment | 25 L/s; trunk upgrade 80 L/s |
| Water Turret | 3,000 | 6 L/s; automatic target selection within its arc |
| Water Drone + dock | 12,000 | 200 L onboard; 15 L/s spray; return-to-refill loop |
| Tanker | 50,000 | 1,200 L onboard; 20 L/s spray; scheduled route |
| Comet Tug | 250,000 | 1 comet payload per 60 s; no well draw while using comet mass |

These rates are simplified targets for playtesting. Network throughput must be the minimum of source rate, pipe capacity, machine rate and destination acceptance. Do not sum rates through a shared bottleneck as if each branch had an independent source.

### 8.2 Build and connection rules

- Build uses a grid-snapped footprint plus free rotation at 15° increments.
- Validate terrain slope, clearance, collision, service access and connection points before placement.
- Belts must connect endpoint-to-endpoint within tolerance; merge/split nodes have named ports.
- Pipes use a separate graph from solid conveyors.
- A machine may be placed only if required ports can be connected or left explicitly unconnected for later assembly.
- Demolition refunds a configured fraction of build cost if the machine is undamaged and empty; it returns any stored resources to a safe buffer.
- Moving a device is a deconstruct/rebuild transaction unless a “portable” flag exists.
- Player sees a ghost preview with green valid, amber warning and red invalid states, plus exact cost and expected throughput.

### 8.3 Machine state machine

Every machine uses `OFFLINE`, `READY`, `RUNNING`, `STARVED`, `BLOCKED`, `JAMMED`, `DAMAGED`, `MAINTENANCE`. The state includes `reasonCode`, input/output buffer fill and next predicted cycle time. An idle machine with no input is not automatically an error; warnings are based on configured target throughput.

### 8.4 Automated targeting

Turrets/drones choose target cells by a deterministic policy:
1. sector assigned by crew command;
2. highest remaining heat density within reachable radius;
3. proximity to sector completion bonus threshold;
4. avoid already cooled cells and avoid firing into a cell another unit has reserved;
5. limit repeated target oscillation with a short reservation timeout.

## 9. Vehicles and mobility

These are project tuning values, not reference stats.

| Vehicle | Type | Cost | Water / energy | Max speed | Handling / role |
|---|---|---:|---:|---:|---|
| Water Bike | Surface vehicle | 18,000 Crew Cr | 300 L | 13 m/s | Very agile scout and quick sector work |
| Water Car | Surface vehicle | 45,000 Crew Cr | 600 L | 9 m/s | Stable two-seat utility / small cargo |
| Fire Truck | Surface vehicle | 120,000 Crew Cr | 1,800 L | 6 m/s | Heavy, broad turn; high-volume sustained cooling |
| Ice Tank | Fixed base emplacement | 250,000 Crew Cr | 120 L tank; 30 L per shell | N/A | Traversing turret; long-range crater strike from base |
| Water Ship | Flying vehicle | 600,000 Crew Cr | 900 L | 18 m/s cruise | 3D pitch/yaw with landing assist; base-to-surface transport and spray |
| Jetpack | Player equipment | 12,000 Personal Cr | 100 boost units | 7 m/s vertical boost | Short bursts, fuel recovery; local mobility |
| Capsule | Shared transport module | 60,000 Crew Cr (initial module) | 800 L tank | Route-controlled | Assisted flight/landing; player and tool water shuttle |

Vehicle controls use WASD + mouse, water trigger toggle, fire action and exit. A vehicle earns credits only for newly cooled cells. An empty vehicle can be driven to a refill point or recalled to base if the room setting permits. Vehicles have ownership locks only while actively driven; shared crew vehicles can be handed off safely.

## 10. Outposts and unlocks

Five outposts form one shared campaign map. Project proposal for initial unlock cost schedule: Outpost 1 = free once the orientation milestone is completed; Outpost 2 = 25k Crew Cr; Outpost 3 = 90k; Outpost 4 = 250k; Outpost 5 = 600k. Actual values must be tuned against average income and travel time. Each station has:
- local ice resource node;
- 1 well/melter and buffer tank;
- capsule pad and safe-zone volume;
- small modular factory area;
- map beacon and fast-travel destination;
- local solar target assignment.

Stations should not become independent worlds with duplicate progress. A campaign's solar-cell state is global and persistent.

## 11. Store and upgrades

Upgrade categories:
- Personal: weapon, pressure, tank, suit heat protection, movement, mining speed, carry capacity.
- Crew: well throughput, total storage, pipe pressure, conveyor speed, outpost access, vehicle fleet, drone count and automation efficiency.
- Optional non-gameplay: suit visuals, vehicle paint, solar visual variants.

The purchase transaction must validate currency, requirements and inventory slot; subtract currency and grant item atomically; emit ledger event; broadcast new version. Double-click or retry cannot double-charge or duplicate the item.

## 12. Objective system

Example objective chain:
1. Cool 3 starter cells.
2. Refill the capsule from the well.
3. Mine and deposit 5 ice chunks.
4. Build a conveyor segment and connect it to the well.
5. Keep well buffer above 500 L for 2 minutes.
6. Open a first remote outpost.
7. Run a turret for 5 minutes without starvation.
8. Complete a designated sector with a vehicle.
9. Assign a drone fleet route.
10. Cool all required sectors and initiate finale.

Objectives are server state with prerequisites, progress counters and idempotent completion rewards.

## 13. Persistence requirements

Persist: per-cell heat/cool state, sector rewards, currency ledger, inventory, upgrades, player position (safe checkpoint only), structures, connections, machine buffers, resource nodes, vehicles, outposts, objectives, AI assignments and versioned world config. Persist events every critical transaction; checkpoint snapshots every 30 seconds and at session leave. See `08_DATABASE_SCHEMA.md`.

## 14. Tuning and telemetry

Record anonymous gameplay metrics: cooling per tool minute, water per newly cooled heat, heat deaths, average time between refills, mining labour share, machine uptime, network bottleneck duration, credits per minute, time to each unlock, sector completion distribution and AI action error rate. Balance changes must be data-driven and schema-versioned. Never log raw API keys, private voice streams or sensitive user content.
