# 09 — QA and Acceptance Criteria

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Quality strategy

Testing is continuous and gate-based. The game is not accepted because the browser displays a 3D scene or an AI agent describes an action. Every core state transition must be observable, server-confirmed and reproducible in automated tests.

Test layers:
- Unit tests for deterministic math, economy, cooling, inventory and validators.
- Property tests for cell grid, resource networks and idempotent transactions.
- Integration tests for database, save journal, WebSocket, voice token and provider adapters.
- Browser E2E tests in Playwright.
- Multiplayer tests with synthetic clients and network emulation.
- Performance profiling with deterministic stress worlds.
- Manual exploratory tests for camera, input, readability and accessibility.

## 2. Functional acceptance tests

### Player and survival

| ID | Scenario | Pass criteria |
|---|---|---|
| QA-001 | Start a new campaign | Unique campaign and session are created; default inventory and initial objectives are correct |
| QA-002 | Move on spherical surface | Player remains attached to surface, crosses cell/sector seams without camera flip or collision escape |
| QA-003 | Sprint and jump | Speed and jump remain within server limits; no client teleport or tunnelling |
| QA-004 | Heat warning | UI/audio warning fires at configured thresholds; heat damage and death are server-authoritative |
| QA-005 | Recover from heat death | Player respawns at safe checkpoint; permanent solar progress, upgrades and crew factory remain intact |
| QA-006 | Teammate cools player | Water is consumed and heat reduces on server; teammate reward is not created unless design explicitly allows it |

### Solar surface and weapons

| ID | Scenario | Pass criteria |
|---|---|---|
| QA-010 | Hit a hot cell | Server validates range/LOS/tool; cell heat decreases and water is consumed |
| QA-011 | Hit an already cooled cell | No additional cooling reward; no negative heat; no exploit via repeated firing |
| QA-012 | Large-area weapon | Correct neighbour cells update; cell list and resource cost match server weapon profile |
| QA-013 | Sector completion | Bonus paid exactly once, even after retries, reconnect or simultaneous hits |
| QA-014 | Surface persistence | Reload campaign and verify cooled state matches saved bitset/journal |
| QA-015 | Grid determinism | Same world seed/config generates identical cell IDs and sector mapping on server and client |

### Resource chain and automation

| ID | Scenario | Pass criteria |
|---|---|---|
| QA-020 | Mine ice manually | Valid strikes decrement node health; one chunk is created at threshold; no duplicate chunk on retry |
| QA-021 | Collect/deposit ice | Carry capacity enforced; deposit transfers units exactly once |
| QA-022 | Melt ice | Well produces water at configured rate, respecting input/output capacity |
| QA-023 | Pipe connection | Device receives water only through valid connected graph; disconnect halts input and shows cause |
| QA-024 | Conveyor | Chunks move through straight/curve/merge/split/lift network without duplication or loss |
| QA-025 | Jam handling | A blocked output sets BLOCKED/JAMMED state and clears when the cause is removed |
| QA-026 | Ice starvation fallback | Drone fleet stops or uses allowed local reserve; no phantom water appears |
| QA-027 | Turret target selection | Turret avoids fully cooled cells and avoids duplicate reward for already reserved targets |
| QA-028 | Demolish machine | Stored resources are returned to a valid buffer; refund and graph cleanup are correct |

### Economy, vehicles and outposts

| ID | Scenario | Pass criteria |
|---|---|---|
| QA-030 | Purchase upgrade | Wallet debit and item grant are atomic; retry returns same transaction result |
| QA-031 | Concurrent purchase | No negative balance or duplicate purchase under simultaneous clicks |
| QA-032 | Vehicle cooling | New cells earn reward; previously cooled cells earn zero; water draw matches tool/vehicle profile |
| QA-033 | Vehicle disconnect | Driver ghost is stopped; vehicle enters safe idle and is reclaimable |
| QA-034 | Outpost unlock | Correct crew wallet is charged; outpost and local node/well initialize once |
| QA-035 | Campaign completion | All required cells/sector flags and finale trigger are committed before results screen |

## 3. Mandatory AI E2E test

`AI-E2E-001` must complete the 13-step sequence defined in `05_AI_INTEGRATION_SPEC.md`: launch browser, create campaign, move, use starter weapon, cool a cell, receive credits, buy an upgrade, mine/deposit ice, refill water, operate vehicle, build/connect automation, save, restart browser and resume.

Required evidence package:
- Playwright trace and screenshots.
- Agent structured plan/action log.
- Server action validation log.
- Before/after database snapshot IDs.
- Cell-state and economy-ledger diff.
- Provider/model/cost report with secrets redacted.

Pass only when all 13 outcomes are persisted and verified. A mocked backend or scripted “success” response does not count as a pass.

## 4. Browser compatibility matrix

| Browser | Graphics baseline | Input tests | Required checks |
|---|---|---|---|
| Chrome current | WebGL2; WebGPU optional | Mouse, keyboard, gamepad | Context loss, pointer lock, audio resume, WebSocket |
| Edge current | WebGL2; WebGPU optional | Mouse, keyboard, gamepad | Same as Chrome plus Windows graphics drivers |
| Firefox current | WebGL2 | Mouse, keyboard, gamepad | Shader compatibility, texture formats, performance |
| Safari macOS current | WebGL2; WebGPU only if validated | Mouse, keyboard, gamepad | Memory pressure, audio policies, tab suspension |
| Safari iPadOS current | WebGL2 | Touch, keyboard optional | Thermal throttling, touch HUD, orientation and context loss |
| Android Chrome current | WebGL2 | Touch/controller optional | Reduced quality preset, memory pressure |

The supported browser policy should name exact versions at release; “all browsers” is not a testable requirement.

## 5. Performance acceptance

Test devices must be explicitly named in QA setup. Proposed device classes:
- Recommended: 6-core desktop CPU, 16 GB RAM, discrete GPU equivalent to mainstream mid-range 2022–2024 class.
- Minimum: 4-core CPU, 8 GB RAM, integrated graphics equivalent to a recent office laptop.
- Mobile/tablet: recent mid-range device with at least 6 GB RAM; reduced-quality preset.

Test scenes:
1. Quiet base with 50 machines.
2. Busy base with 200 visible machine instances and 1000 simulated chunks/packets.
3. Surface with 1000 nearby cooled-cell boundaries.
4. Large-area weapon blast changing 500 cells in a short interval.
5. Six players, six vehicles and autonomous fleet.
6. Five outposts with distant machinery represented by LOD.

Pass target: 60 FPS on recommended desktop at 1080p Balanced/High in normal play; 45 FPS minimum sustained on minimum test rig; no persistent main-thread stalls over 100 ms outside asset load; no unbounded memory or particle growth; no save loss after context loss/reload.

## 6. Multiplayer acceptance

- Six clients join the same room and see the same server world version.
- A player joins during active cooling and receives current cell/snapshot state.
- Two players hit the same cell simultaneously; total heat removal never exceeds remaining heat and reward is bounded by actual removed heat.
- Two players purchase the same crew upgrade simultaneously; only one transaction succeeds.
- Host disconnects; session remains authoritative and other players continue.
- Vehicle driver disconnects; movement input times out and vehicle stops.
- Reconnect within grace period restores inventory, position checkpoint and assignment.
- Network degradation at 150–300 ms RTT does not cause currency or cell divergence.
- Voice service unavailable: core game remains joinable and playable.

## 7. Security acceptance

- Altering browser state or local storage cannot add credits, inventory or cooled cells.
- Replaying a purchase/fire/deposit request cannot duplicate effects.
- Agent cannot request hidden/occluded object state beyond observation policy.
- Agent cannot move faster than human role limits or build outside valid zones.
- API key does not appear in client bundle, browser logs, network responses, crash telemetry or server error logs.
- Provider error strings are redacted before storage/display.
- Malicious display names / chat content cannot inject executable markup or alter agent system policies.

## 8. Accessibility acceptance

- All core UI flows are keyboard navigable.
- Screen reader labels exist for menus and critical HUD status.
- HOT / WETTING / COOLED remain distinguishable in colour-blind simulation and greyscale.
- Controls can be remapped and sensitivity adjusted.
- Warnings have both visual and audio/text presentation.
- Reduced motion disables excessive shake, blur and aggressive screen transitions.

## 9. Release gates

| Gate | Exit criteria |
|---|---|
| G0 Documentation baseline | All required design/architecture documents reviewed and open questions assigned |
| G1 Technical spike | Browser 3D, curved locomotion, shader cell atlas, network round trip and snapshot persistence proven |
| G2 Vertical slice | One player cools a cell, gets credits, mines ice, refills and saves/resumes |
| G3 Factory alpha | Conveyor, well, turret and one drone operate with real resource flow |
| G4 Co-op alpha | 1–6 player server-authoritative room and reconnect pass |
| G5 AI alpha | Structured actions and visual Playwright route complete E2E scenario |
| G6 Content complete | All campaign phases, five outposts, vehicles, weapons and finale integrated |
| G7 Release candidate | Browser, performance, security, accessibility, save migration and multiplayer gates pass |

## 10. Defect severity

- **Blocker:** data corruption, currency duplication, exploit bypass, crash, broken join/save, inability to complete campaign.
- **Critical:** primary loop broken, cell state divergence, AI control permanently stuck, severe multiplayer desync.
- **Major:** key machine/vehicle unusable, progression softlock, sustained performance below minimum target.
- **Minor:** local visual bug, non-blocking UI issue, audio imbalance.
- **Trivial:** cosmetic polish issue.

No release candidate is accepted with unresolved Blocker or Critical defects.
