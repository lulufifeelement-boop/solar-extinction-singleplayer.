# 04 — Software Architecture

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Architecture decision

### Recommended stack

| Layer | Selection | Reason |
|---|---|---|
| Language | TypeScript, strict mode | Shared contracts across browser, server, agent APIs and test tools |
| Web shell / UI | React + Vite | Menus, HUD overlays, settings, inventory and accessible controls |
| 3D runtime | Babylon.js | Integrated scene, camera, materials, GUI support, physics adapters, WebGL/WebGPU paths and established asset pipeline |
| Graphics | WebGL2 baseline; WebGPU progressive enhancement | WebGL2 provides broader browser support; WebGPU can be enabled when feature checks and driver tests pass |
| Physics | Rapier WASM as default evaluation target; Havok plugin option | Deterministic-enough kinematic/collision layer with browser support; final choice must be validated in spike |
| Backend | Node.js LTS + TypeScript | Reuses types and supports WebSocket services |
| Realtime | WebSocket, room/session service using Colyseus or custom authoritative gateway | State replication, reconnect and room membership |
| Database | PostgreSQL | Transactions, relational persistence, ledger correctness and JSONB for versioned config |
| Cache / ephemeral coordination | Redis | Room lookup, presence, rate limits, job queues and short-lived sessions |
| Object storage | S3-compatible | Snapshots, logs, exported replays and versioned assets |
| Voice | WebRTC via LiveKit or mediasoup | SFU-based voice rooms, configurable mute/push-to-talk |
| AI model integration | Server-side provider adapters | Keys stay off clients and provider switching is isolated |
| Browser automation | Playwright | E2E testing and visual AI control through normal browser input |
| Observability | OpenTelemetry + structured logs + metrics | Performance, errors, server tick and AI action audit |

### Why Babylon.js

The project has a continuously rendered 3D world, physics interactions, shader-driven solar surface, large instanced machinery and a substantial 2D HUD. Babylon.js offers an integrated real-time engine and material/scene infrastructure. Three.js remains a viable alternative where the team prefers a smaller low-level library, but it would require more custom integration around engine behaviours. The final choice must pass a 2-week technical spike on a low-end target machine before production lock.

## 2. Logical system topology

```text
Browser (React + Babylon.js)
  ├─ UI / HUD / Accessibility
  ├─ Input & Local Prediction
  ├─ 3D Renderer / Audio / VFX
  ├─ Solar Cell Atlas Renderer
  ├─ Client State Cache
  └─ Network Client (WebSocket + HTTPS)
          │
          ▼
API Gateway / Auth
  ├─ Account & Profile Service
  ├─ Session / Room Service
  ├─ Authoritative Game Simulation
  │    ├─ Player / Heat / Weapon
  │    ├─ Solar Cell / Sector
  │    ├─ Ice / Water / Factory Graph
  │    ├─ Vehicle / Fleet / Outpost
  │    ├─ Economy / Objective
  │    └─ Save / Event Journal
  ├─ AI Agent Orchestrator
  ├─ Provider Credential Vault
  ├─ Voice Signalling / SFU Adapter
  └─ Leaderboard / Analytics
          │
          ├─ PostgreSQL
          ├─ Redis
          ├─ Object Storage
          └─ External AI Providers / Local Ollama Bridge
```

The browser is not the source of truth for rewards, resource quantities, purchases or world persistence. The server validates every state-changing action.

## 3. Client application modules

Recommended monorepo packages:

```text
apps/
  web-client/             # React app + Babylon world host
  game-server/            # Authoritative room and simulation server
  api-gateway/            # Auth, REST and WebSocket routing
  ai-orchestrator/        # Agent scheduling and provider calls
  voice-service/          # WebRTC signalling / SFU configuration
packages/
  contracts/              # DTOs, schema validation and protocol versions
  simulation-core/        # Shared pure math / deterministic utility functions
  solar-grid/             # Geodesic grid generation and cell index
  economy/                # Reward and purchase rules
  factory-graph/          # Belt/pipe graph primitives
  browser-agent-sdk/       # Structured tools for AI agents
  provider-adapters/       # OpenAI, Gemini, Anthropic, Ollama, compatible APIs
  ui-kit/                 # Design system and accessible components
  telemetry/              # Events, metrics and structured logging
  test-fixtures/           # Deterministic worlds and scripted scenarios
```

### Client responsibilities

- Render world and UI; read pointer/keyboard/touch/controller input.
- Predict movement and immediate tool animation for responsiveness.
- Send action intent to the server.
- Interpolate snapshots and reconcile authoritative corrections.
- Render solar-cell data from compact deltas/atlas updates.
- Manage local asset cache and progressive loading.
- Never mint credits, cool a cell authoritatively or confirm a purchase.

### Server responsibilities

- Own world state and player action validation.
- Compute heat, weapon impact, resource usage, rewards and machine throughput.
- Manage room membership, ownership, disconnect/reconnect and save barriers.
- Run objectives and automation target selection.
- Issue versioned events and snapshots.
- Log AI actions and reject invalid tool calls.

## 4. Simulation scheduling

Project target scheduling:

| System | Frequency | Notes |
|---|---:|---|
| Authoritative player movement / collision | 30 Hz | Can be 20 Hz on low-load servers; interpolate client-side |
| Player heat and health | 10 Hz | Use fixed timestep and server timestamps |
| Weapon hit validation | On input / projectile tick | Rate-limited; never dependent on render frames |
| Solar heat decay / moisture | 10 Hz or event-driven | Batch cell changes per region |
| Factory flow | 5–10 Hz or event-driven | Do not tick idle graph nodes unnecessarily |
| Vehicle movement | 20–30 Hz | Server snapshots; local interpolation |
| AI planner | 0.5–2 s cadence | High-level decisions, not frame-by-frame steering |
| Network snapshots | 10–20 Hz | Delta compression and interest management |
| Save checkpoint | Every 30 s plus important transaction | Critical events immediately journaled |

The authoritative simulation uses a fixed timestep. Wall-clock time must not alter a reward calculation. Large world updates are processed in bounded batches to prevent one factory graph or weapon blast from stalling the server loop.

## 5. Rendering and performance plan

### 5.1 Solar surface

- Static sphere geometry with shader-driven heat/material atlas.
- Store cell heat/state in GPU textures or structured buffers.
- Update only dirty atlas tiles when cells change.
- Use chunked sector overlays for close-up boundaries; hide them at distance.
- Use precomputed cell lookup tables (direction vector → cell ID) for hit mapping, with a CPU fallback and GPU validation path.
- Avoid one mesh/material/draw call per cell.

### 5.2 Instancing and LOD

- Use thin instances/GPU instancing for pipes, belt segments, ice chunks, lights and repeated factory modules.
- LOD0 close machinery; LOD1 simplified mechanisms; LOD2 silhouette-only; LOD3 impostor/icon for distant outposts/fleet.
- Occlusion culling for base interiors where it is reliable; frustum culling always.
- Pool particles, sound emitters, decals and transient physical chunk visuals.
- Far-side drones and turrets should update as simulation values, not full-resolution physics actors.

### 5.3 Graphics settings

Presets: Low, Balanced, High, Ultra, Custom. Settings include render scale, shadows, particle density, volumetrics, reflections, solar shader quality, antialiasing and view distance. Provide a persistent FPS limiter and adaptive resolution. WebGPU is opt-in/auto-detected but all gameplay features must work on WebGL2.

### 5.4 Budget targets (PROJECT TARGET)

| Metric | Baseline target |
|---|---:|
| Desktop 1080p recommended device | 60 FPS target |
| Minimum accepted sustained FPS | 45 FPS on minimum supported test rig |
| Client frame time at 60 FPS | 16.7 ms average; 1% lows tracked |
| Main thread UI / gameplay frame | < 6 ms average outside asset loading |
| Draw calls | < 500 in typical base scene; < 700 stress target |
| Visible transparent particle quads | < 20,000 at High; lower on Balanced |
| Initial compressed download | < 250 MB before optional high-res packs |
| Memory | Aim < 1.5 GB tab memory on desktop; reduce on mobile |

These are targets for the first performance gate, not guarantees. They must be validated on named browser/device configurations.

## 6. Network protocol

Transport: HTTPS REST for account, profile, room discovery and snapshots; WebSocket for session commands/events; WebRTC for voice. All messages carry:
- protocol version;
- session ID;
- sequence number;
- client timestamp (diagnostic only);
- server world version / expected version when needed;
- idempotency key for mutating transactions.

Example envelope:

```json
{
  "v": 1,
  "type": "action.request",
  "sessionId": "sess_...",
  "seq": 1042,
  "idempotencyKey": "act_...",
  "expectedWorldVersion": 817,
  "payload": { "action": "fire_weapon", "weaponId": "WPN_MIST_WAND", "aim": [0.1, 0.4, -0.9] }
}
```

Server responds with `action.accepted`, `action.rejected` or `action.completed` including a stable reason code and resulting world version. Clients must handle out-of-order events and replay the latest snapshot on reconnect.

## 7. Persistence and save architecture

- PostgreSQL stores normalized account, profile, campaign, player, economy and structure metadata.
- High-frequency cell changes are appended to a compact journal and periodically compacted into compressed sector snapshots.
- Large save snapshots are stored in object storage with an integrity hash.
- Transactional outbox publishes events after commit.
- Save schema has a monotonically increasing version; migrations must be reversible where possible.
- Auto-save snapshot every 30 s, and immediate journal commit for rewards, purchases, cell completion, building/demolition, outpost activation and session exit.

A save is not considered committed until the transaction and outbox event are durable. The UI shows “saving” and a timestamp; never display a false “saved” state before server confirmation.

## 8. Backend services

- **Auth:** account identity, refresh tokens, session revocation.
- **Profile:** display name, controls, accessibility, cosmetics.
- **Room:** creation, join token, player slots, role settings and privacy.
- **Simulation:** authoritative campaign world and tick loop.
- **Economy:** credit ledger, purchase transactions, reward idempotency.
- **Factory:** networks, machine states, throughput and diagnostics.
- **Solar:** cell grid, sector state, cooling events and map queries.
- **AI orchestration:** provider config, tool grants, planner tasks, action log and budgets.
- **Voice:** token issuance, voice room membership and mute state.
- **Analytics:** aggregate game telemetry with privacy minimization.

## 9. Security and abuse prevention

- Validate every action server-side using the same game rules for humans and AI.
- Rate-limit fire, movement, purchase, build and observation requests.
- Reject impossible movement, range, water, price and inventory states.
- Keep provider API keys in a server-side secrets vault; never deliver them to browser JavaScript.
- Use short-lived signed session tokens and scoped room permissions.
- Sanitize display names and text fields; do not execute user-supplied code.
- Use CSRF protection for cookie-backed account operations, strict CORS and secure cookie flags.
- Keep AI logs free of credentials and avoid storing prompt content beyond configured retention.
- Separate sandbox/debug commands from standard campaign service and save namespace.

## 10. Browser compatibility plan

Test current and previous major versions of Chrome, Edge and Firefox on Windows/macOS/Linux where applicable, plus Safari on supported macOS/iPadOS. WebGL2 is the minimum graphics path. WebGPU is an enhancement only. Feature-detect pointer lock, gamepad, WebAudio, WebRTC and compression APIs. On mobile Safari, test memory pressure, tab suspension, touch input and context loss recovery. A lost WebGL context must recover to a reloadable world state without loss of server progress.

## 11. Deployment model

- Static client via CDN with content-hashed bundles.
- API gateway and room servers in containers, horizontally scaled by active sessions.
- PostgreSQL primary with backups / point-in-time recovery.
- Redis for presence / room routing; not a durable source of truth.
- Object storage for snapshots and build artifacts.
- Secrets manager/KMS for AI provider credentials and signing secrets.
- Staging environment with load-test rooms and synthetic bots before production.

Do not begin full content production until the Babylon/physics/network spike demonstrates a stable 60 FPS target and a save/reconnect round trip.
