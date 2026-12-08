# 05 — AI Integration Specification

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Goal

AI integration is a real game-control feature, not a chat window that narrates imaginary actions. An AI agent must be able to observe the same public game state as a human, choose a legal action, execute it through the game's command validators, inspect the result and continue. The game must expose two complementary control surfaces:

- **Visual browser control:** screenshot + mouse/keyboard/gamepad input through Playwright or a compatible computer-use tool.
- **Structured game control:** versioned REST/WebSocket/MCP-style actions and observations.

Both routes enter the same authoritative action pipeline. Neither may write directly to database records, award credits, teleport players or bypass inventory/range/cooldown checks.

## 2. AI Provider Manager

### 2.1 Supported provider adapters

- OpenAI API.
- Google Gemini API.
- Anthropic Claude API.
- Ollama local runtime.
- OpenAI-compatible endpoints.
- Future provider adapters behind the common interface.

### 2.2 Provider interface

```ts
interface AIProviderAdapter {
  id: string;
  displayName: string;
  capabilities(): Promise<ProviderCapabilities>;
  validateConnection(config: ProviderConfig): Promise<ConnectionTestResult>;
  listModels(config: ProviderConfig): Promise<ModelDescriptor[]>;
  generate(request: ModelRequest, config: ProviderConfig): Promise<ModelResponse>;
  stream?(request: ModelRequest, config: ProviderConfig): AsyncIterable<ModelChunk>;
  estimateCost?(request: ModelRequest, model: string): Promise<CostEstimate>;
}
```

Agent planning should use a structured output schema (goal, observations referenced, proposed actions, expected outcome, budget and stop condition). Raw free-form text is not an executable command.

### 2.3 Provider configuration UX

Settings screen fields:
- Provider type and display label.
- API endpoint (where applicable).
- API key / local connection credential.
- Test connection button.
- Available model selector.
- Context and output limits.
- Per-minute and per-session budget.
- Timeout and retry policy.
- Privacy / prompt retention setting.
- Assigned agent roles.

Show provider health as Connected, Degraded, Rate limited, Invalid credentials or Offline. Never show full API keys after storage; show only a masked suffix.

### 2.4 Secret handling

- Store remote API keys encrypted server-side using a KMS-backed envelope key.
- The browser submits a key only over TLS to a credential endpoint; it is not returned on read.
- Do not place keys in localStorage, sessionStorage, game state, URL params, crash dumps, client telemetry or browser logs.
- Redact credentials from server logs and provider error bodies.
- Ollama may run locally. A local agent bridge authenticates to the game session and makes calls to the loopback/local host; it must not expose the Ollama port to the public internet by default.
- Provide delete/rotate controls and per-provider permission scopes.

## 3. Agent roles

| Agent role | Responsibilities | Main observations | Allowed actions |
|---|---|---|---|
| AI Player | General-purpose autonomous player | Player status, nearby objects, objective, map | All normal player actions within permissions |
| AI Miner | Maintain ice supply | Ice node state, inventory, belt input/output, well buffer | Move, mine, collect, deposit, repair accessible machine |
| AI Engineer | Design and repair factory | Machine graph, throughput, build area, resources | Build/rotate/connect/demolish within build permissions |
| AI Driver | Drive vehicles and deliver cooling | Vehicle state, route, target sectors, water | Enter/exit, drive, aim, fire, refill, land |
| AI Strategist | Recommend progress and upgrades | Credits, unlocks, bottlenecks, campaign map | Read-only by default; purchase only when explicitly granted |
| AI Coordinator | Divide tasks among human/AI crew | Crew state, assignments, objectives, resources | Assign tasks and issue high-level requests; no privileged direct mutation |

Agents may run as a team but must have separate budgets and clear ownership to avoid two agents issuing conflicting actions to the same player or machine.

## 4. Agent loop

1. Request `observe_game` and obtain a versioned observation.
2. Compress state into a bounded context: objective, player status, nearby targets, resource bottleneck, recent outcomes.
3. LLM generates a structured plan with a limited number of steps.
4. A deterministic policy validator checks legal action schemas, permissions, distance, resource cost and budget.
5. Agent executor sends one action at a time (or a small safe batch).
6. Server returns accepted/rejected/completed and resulting state version.
7. Agent compares expected result to observation; if mismatch, re-observe and replan.
8. Log action ID, model/provider, input/output token estimates, cost estimate, result and error code without logging secrets.

LLMs must not issue per-frame movement. Low-level movement, aim smoothing, obstacle avoidance and route following are deterministic controllers. The LLM selects target and behaviour, not every input frame.

## 5. Structured agent interface

Base endpoint prefix: `/api/v1/agent`.
Authentication: short-lived session-scoped agent token with a role scope and permissions. All requests carry `agentId`, `sessionId`, `requestId`, `expectedWorldVersion` and optional idempotency key.

### 5.1 Observation endpoints

| Tool / endpoint | Request | Response |
|---|---|---|
| `observe_game` / `POST /observe` | scope, detail level, optional radius | world version, objective, player, crew, nearby entities, map/sector summary |
| `get_player_status` / `GET /players/{id}` | playerId | health, heat, position, inventory, selected tool, water and cooldowns |
| `get_nearby_objects` / `POST /nearby` | radius, filters, max items | visible objects with IDs, distance, state and interaction options |
| `inspect_solar_surface` / `POST /solar/inspect` | point/vector, radius or sectorId | hot/cooled cell counts, heat map summary, reachable cells, current assignment |
| `get_factory_status` / `GET /factory/status` | stationId / networkId | input/output buffers, throughput, machine faults and resource availability |
| `get_vehicle_status` / `GET /vehicles/{id}` | vehicleId | fuel/water, position, driver, control state and damage |

### 5.2 Action endpoints

| Tool / endpoint | Required parameters | Validation / result |
|---|---|---|
| `move_player` / `POST /actions/move` | movement vector, duration <= 2 s, mode | Speed/heat/collision/permissions; returns final authoritative position |
| `aim_weapon` / `POST /actions/aim` | normalized direction, tool slot | Tool equipped, aim bounds, range; returns accepted aim state |
| `fire_weapon` / `POST /actions/fire` | weaponId, aim or target, optional charge | Ownership, cooldown, water/ammo, range/LOS; returns cells hit and resource consumed |
| `switch_weapon` / `POST /actions/switch-tool` | inventory slot / weaponId | Inventory ownership; returns selected tool |
| `interact` / `POST /actions/interact` | targetId, interactionId | Range, target state, player state; returns result and new version |
| `collect_ice` / `POST /actions/collect` | chunkId | Reach, free carry capacity, chunk availability |
| `transport_ice` / `POST /actions/deposit` | chunkId, intakeId | Correct resource connection and capacity; returns transferred RU |
| `refill_water` / `POST /actions/refill` | sourceId, targetTankId, requestedLitres | Connection, range, source capacity and throughput |
| `purchase_upgrade` / `POST /actions/purchase` | upgradeId, walletScope | Credits, prerequisites, shared/personal ownership; transaction result |
| `drive_vehicle` / `POST /actions/drive` | vehicleId, control vector, duration <= 2 s | Driver ownership, water state, movement and hazard validation |
| `build_conveyor` / `POST /actions/build` | blueprintId, position, rotation, port connections | Cost, footprint, build permissions, collision and graph validity |
| `place_turret` / `POST /actions/place` | blueprintId, pose, network port | Cost, legal build zone, pipe graph and target arc |
| `assign_task` / `POST /actions/assign` | agent/player, objective, priority | Membership, role and conflict checks |

### 5.3 Common response contract

```json
{
  "requestId": "req_123",
  "actionId": "act_456",
  "status": "completed",
  "worldVersion": 818,
  "result": { "cellsChanged": 4, "waterConsumedL": 2.4, "creditsAwarded": 37 },
  "error": null
}
```

For rejection, `status` is `rejected` and `error` contains a stable code such as `OUT_OF_RANGE`, `INSUFFICIENT_WATER`, `COOLDOWN_ACTIVE`, `NOT_OWNER`, `INVALID_BUILD_FOOTPRINT`, `STALE_WORLD_VERSION` or `RATE_LIMITED`. Human-readable text is additional, never the only contract.

## 6. REST, WebSocket and MCP

- **REST:** observations, setup, model/provider configuration, purchases and idempotent discrete actions.
- **WebSocket:** low-latency status deltas, action results, assignment notifications and optional streamed events.
- **MCP adapter:** exposes the same functions as tools for compatible clients. MCP is an adapter only; it does not own game state and must call the same authenticated API.
- **Visual control:** Playwright controls the browser UI through keyboard, mouse, pointer lock and screenshots. It remains usable even if an agent provider does not support structured tool calls.

Do not expose database queries, arbitrary SQL, shell commands, debug teleport, free-currency or hidden world inspection endpoints to normal agents.

## 7. Browser visual agent contract

The UI must be automation-friendly without exposing hidden state:
- Stable `data-testid` and accessible labels for menus, shop, inventory, map and interaction prompts.
- Deterministic key bindings and visible control legend.
- Optional high-contrast “agent assist” UI mode that increases prompt clarity but does not reveal hidden targets.
- A screenshot capture endpoint or standard Playwright screenshot route.
- State panel can expose the same values already visible to a human (e.g. heat, water, visible object labels) but must not reveal occluded enemies/resources or backend-only state.

Example Playwright sequence: launch test URL → authenticate with test account → create/join room → screenshot → click Start → acquire pointer lock → press configured keys → take screenshot → verify visual HUD change. The agent cannot bypass the UI with browser devtools access to internal server objects.

## 8. Model selection and orchestration

Each agent role has an independent `providerId`, `modelId`, temperature/effort settings, output schema, timeout and budget. A fallback chain can be configured, but fallback must respect the same data residency and cost controls. Provider failure must not block deterministic safety actions such as stop firing or return to capsule.

Recommended division of labour:
- LLM: goal choice, priority, plan, diagnosis, explanation.
- Deterministic controller: route, movement, aim smoothing, target validation, retry and hazard avoidance.
- Game server: authoritative legality, physics, resource consumption and state mutation.

## 9. AI safety and anti-cheat

- Agents have no special game privileges.
- Enforce per-agent action rate, model token/cost budget and allowed zones.
- Enforce the same cooldown, inventory, currency, heat and movement restrictions as human players.
- Keep an append-only action audit record.
- Require explicit user opt-in for AI to spend credits or demolish structures.
- Add an emergency stop that cancels future actions and stops continuous firing/vehicle input.
- For a provider outage, leave the player in safe idle; do not continue uncontrolled actions.
- Prompt injection from names, machine labels, chat or world text must be treated as untrusted data and never as policy instructions.

## 10. Mandatory autonomous player acceptance scenario

The production game must pass this end-to-end sequence with no human gameplay input after starting the agent:

1. Launch the browser and open SOLAR EXTINCTION.
2. Authenticate with a test profile and create a new campaign.
3. Move the character from spawn to the starter weapon area.
4. Equip the starter cooling tool.
5. Aim at an accessible hot solar cell and apply cooling.
6. Verify server-confirmed cell change and credit award.
7. Open the store and buy one affordable upgrade.
8. Travel to the ice node, mine ice and collect the chunk.
9. Carry/deposit the ice at the well and refill the water tank.
10. Spawn and operate a vehicle; cool at least one new cell.
11. Place a legal conveyor segment or another initial automation device and connect it to a valid intake/output.
12. Trigger save and verify server committed state.
13. Close/restart the browser, resume the campaign and confirm currency, cell state, inventory, machine placement and vehicle ownership persisted.

**Pass rule:** every step must have server-confirmed outcomes in logs and a final state comparison. A text response saying the action happened is not evidence. The test is a future acceptance requirement; it has not been run because the game is not yet implemented.

## 11. AI metrics

Track success per objective, action rejection rate, average steps per task, recovery from unexpected state, model latency, token and cost use, water/credit efficiency, death rate, unsafe-action prevention and human override frequency. The goal is reliable completion, not conversational fluency.
