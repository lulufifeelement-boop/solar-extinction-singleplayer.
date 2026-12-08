# 10 — Development Roadmap

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Production estimate

This is a full 3D browser game with server-authoritative simulation, persistent world, co-op, AI tools, original art and a complete campaign finale. It is not a small web toy. A credible estimate is **44–60 calendar weeks** for a focused team, depending on team size, art outsourcing, multiplayer scope and the results of the technical spike. This is a planning estimate, not a delivery promise.

Indicative staffing:
- 1 Game Director / Product Owner.
- 1 Game Designer / Technical Designer.
- 2–3 Gameplay / 3D Engineers.
- 1 Backend / Realtime Engineer.
- 1 UI Engineer / UX Designer.
- 1 Technical Artist / 3D Artist.
- 1 QA / Automation Engineer.
- Part-time audio, concept art, accessibility and security support.

A smaller team can deliver the same product, but calendar time expands and some content must be staged. Multiplayer and AI integration cannot safely be treated as final-week add-ons.

## 2. Milestones

| Phase | Duration | Main work | Deliverable / exit |
|---|---:|---|---|
| P0. Pre-production lock | 2–3 weeks | Resolve open design questions, threat model, game economy, technical design review | Approved GDD/spec and risk register |
| P1. Browser engine spike | 3–4 weeks | Babylon scene, WebGL2/WebGPU path, geodesic solar shader, curved movement, Rapier evaluation, one WS round trip | Performance and architecture decision report |
| P2. Vertical slice | 5–7 weeks | One base area, one solar region, one starter weapon, heat/water, one ice node, well, save/resume | Complete 10-minute manual loop in browser |
| P3. Core campaign systems | 7–9 weeks | Cell/sector state, weapon tier data, credits, shop, upgrades, objectives, capsule and death/recovery | First complete single-player progression skeleton |
| P4. Factory and world expansion | 6–8 weeks | Conveyors, merger/splitter, lifts, breaker, melting, water graph, turret/drone, outposts | Stable autonomous water supply and 5 outpost framework |
| P5. Vehicles and late game | 4–6 weeks | Water Bike/Car/Truck, Water Ship, Ice Tank emplacement, jetpack, heavy tools and finale | Complete campaign path from first drop to victory |
| P6. Multiplayer | 6–8 weeks (overlap possible) | Server rooms, six slots, ownership, snapshot/reconnect, shared economy, voice | Co-op acceptance suite passes |
| P7. AI integration | 5–7 weeks (overlap possible) | Provider manager, structured tools, Playwright visual control, agent roles and audit | 13-step AI E2E scenario passes |
| P8. Polish / beta / release | 6–8 weeks | Optimization, accessibility, compatibility, security review, content polish, save migration | Release candidate accepted |

Phases overlap only where interfaces are stable. The vertical slice must be proved before scaling the world or art production.

## 3. Critical path

1. Stable cell indexing and solar-cell state model.
2. Server authoritative hit and reward transaction.
3. Save journal + snapshot + deterministic resume.
4. Browser rendering and curved-surface locomotion.
5. Resource network simulation and factory graph.
6. Multiplayer replication of the same state model.
7. AI actions routed through the same validated action pipeline.

If solar-cell IDs, save schema or action contracts change late, they affect nearly every subsystem. Freeze their interfaces early and version all migrations.

## 4. High-risk items

| Risk | Probability / impact | Mitigation |
|---|---|---|
| 3D performance with large star and factory | High / High | Cell atlas, GPU instancing, LOD, technical spike and stress tests before content scale |
| Curved-surface movement feels wrong | Medium / High | Standalone physics prototype and controller tests around poles/seams |
| Factory graph complexity creates server spikes | High / High | Event-driven flow, bounded graph size, fixed tick budgets, deterministic load tests |
| Save corruption during hot updates | Medium / Critical | Journal + validated snapshots, schema versioning, backup/restore drills |
| Multiplayer divergence | High / High | Authoritative server, idempotency, state versioning, network simulation tests |
| AI model latency/cost | High / Medium | Planner cadence limits, deterministic microcontrollers, budget/timeouts/fallback |
| Provider API key exposure | Medium / Critical | Server-side vault, security tests, key redaction and least privilege |
| Browser feature divergence | Medium / High | WebGL2 baseline, cross-browser QA and WebGPU enhancement only |
| Content scope grows before loop is fun | High / Medium | Milestone gates and feature freeze before alpha |
| Visual comparison drifts into copying | Medium / High | Independent art bible, legal review and asset provenance register |

## 5. Minimum vertical slice scope

Do not start with the full five-outpost universe. The first accepted slice needs:
- one small asteroid base;
- one capsule landing area;
- one spherical solar region containing a subset of cells;
- one player controller and one starter cooling tool;
- heat and water limits;
- server-authoritative cell cooling and reward;
- one pickaxe and one ice resource node;
- one well/melter and refill;
- one store purchase;
- save/resume after browser restart;
- one AI agent using structured actions;
- Playwright visual smoke test.

This proves the central technical loop. Do not spend weeks on cinematic art before it works.

## 6. Staffing and ownership map

| Workstream | Accountable role | Dependencies |
|---|---|---|
| Game rules / balance | Game Director + Game Designer | Research and telemetry |
| Solar grid / shaders | Gameplay Engineer + Technical Artist | P1 engine spike |
| Movement / weapons | Gameplay Engineer | Physics and server contracts |
| Economy / saves | Backend Engineer | Database and event model |
| Factory simulation | Gameplay + Backend Engineer | Resource graph spec |
| React UI / HUD | UI Engineer | Design system and contracts |
| Art / animation / VFX | 3D Artist / Technical Artist | Visual design and asset schema |
| Multiplayer | Backend / Realtime Engineer | Session protocol and authority |
| AI integration | AI Engineer / Backend Engineer | Agent tool schema and credential vault |
| QA / Playwright | QA Engineer | Stable test hooks and deterministic fixtures |
| Security review | Security support / Backend Lead | Provider manager and API threat model |

## 7. Definition of done

A feature is done only when:
- design contract and edge cases are documented;
- implementation uses typed, versioned interfaces;
- server validators and permissions exist for state-changing operations;
- unit/integration/E2E tests pass;
- telemetry and error reason codes are present;
- UI has loading/error/disabled/success states;
- keyboard/accessibility behaviour is checked;
- performance cost is measured;
- save migration impact is considered;
- no placeholder button or fake action remains in the acceptance scope.

## 8. Product launch gates

Before public release:
1. Every campaign phase and victory state is playable.
2. No critical progression path is a stub or disconnected UI.
3. Solo play works without a second player.
4. Six-player co-op passes reconnect and concurrent-state tests.
5. AI Player completes the 13-step acceptance scenario on a real deployed browser build.
6. All supported browsers run the WebGL2 baseline.
7. The save system survives browser close, tab crash and server restart.
8. Server authority prevents credit/resource duplication and hidden-state access.
9. A visual and asset-rights audit confirms all shipped assets are original or licensed.
10. A release rollback and database restore have been rehearsed.
