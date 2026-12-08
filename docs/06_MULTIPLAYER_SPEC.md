# 06 — Multiplayer Specification

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Scope

Support one to six players in a persistent campaign room. A room may contain humans and AI-controlled crew members, subject to owner settings. Drop-in is allowed while the session is active. The server, not the room creator's browser, owns campaign state.

## 2. Room lifecycle

States: `CREATED → LOBBY → STARTING → ACTIVE → PAUSED_EMPTY → COMPLETED → ARCHIVED`.

- **Create:** authenticated user selects campaign settings, privacy, AI slot policy and room name.
- **Invite:** server issues a short-lived invite code/link scoped to the room.
- **Join:** validate invite, capacity, version compatibility and ban/mute status.
- **Drop-in:** new player spawns at safe base/capsule after loading a snapshot; current world continues.
- **Leave:** persist current state, release driver/machine ownership and clean up voice membership.
- **Empty room:** session remains available for a configurable 10-minute grace period, then commits a checkpoint and pauses.
- **Complete:** final results state is stored; post-win sandbox mode remains available.

A host is room owner/moderator for invitation and settings, not the simulation authority. The host may leave without migrating authority because the server owns all critical state.

## 3. Authority and replication

### 3.1 Server authoritative

Server validates and owns:
- player positions / movement envelopes;
- heat, health, deaths and respawns;
- weapon hit and water consumption;
- solar-cell heat and completion;
- reward ledger and purchases;
- ice inventory, machine buffers and water flow;
- build placement, connections and demolition;
- vehicle ownership, fuel/water and movement;
- outpost unlocks, objectives and campaign completion.

### 3.2 Client prediction

Client may predict local player movement and tool muzzle/stream effects. On server correction, reconcile with a short smoothing window unless the correction is a collision or exploit prevention requiring immediate snap. Never predict a credit balance as final before server confirmation.

### 3.3 Network targets

| Item | Target |
|---|---:|
| Simulation movement tick | 20–30 Hz |
| State snapshots | 10–20 Hz |
| Input command cadence | 20–30 Hz while moving, event-based otherwise |
| Factory updates | Event-based / 5–10 Hz aggregate |
| Solar cell delta broadcast | Batched 5–10 Hz, immediate sector completion event |
| Reconnect grace | 120 s default |
| Max room size | 6 human/AI slots combined by default |

Use interest management: send full detail for nearby players/machines, summary state for distant sectors, and global totals for the rest. A player should not receive dozens of redundant updates for cells outside the active view unless required by the map.

## 4. Ownership and contested actions

- A player controls their own character and currently occupied vehicle.
- Shared vehicles may be transferred at a safe stop; no two drivers can control one vehicle simultaneously.
- Factory machines are owned by the crew; build and demolition permissions are room-level settings.
- One player may reserve a machine interaction for a short duration; expired reservations release automatically.
- Sector target assignments are advisory locks. They reduce duplicate automation but do not prevent manual assistance.
- Concurrent purchases use database transactions and wallet version checks.

## 5. Shared and personal economy

### Personal
- Weapons and weapon-specific upgrades.
- Individual cosmetic items.
- Optional respec cost.

### Shared crew account
- Suit baseline / team survival improvements.
- Base well, storage, pipe, conveyor and factory upgrades.
- Outposts, shared vehicles, turret/drone fleet.
- Crew-wide objective rewards.

The wallet ledger is server-authoritative. The UI explicitly labels the wallet scope before spending. A user must not mistake a shared purchase for a personal item. AI purchase actions require explicit permissions and are logged with `actorType=AI`.

## 6. Co-op task design

The game must support parallel roles:
- one player cools the surface;
- one mines ice and manages the well;
- one engineer builds/repairs the factory;
- one pilot transports water and reaches remote sectors;
- remaining crew members work on weapons, turrets or objectives.

No critical objective can require two simultaneous human button presses. Any dual-operator vehicle can be driven by one player with optional second-seat gunner, or AI fills an empty seat only when allowed.

## 7. Drop-in and reconnect

Reconnect algorithm:
1. Client authenticates and requests resume token.
2. Room service confirms membership and session state.
3. Server sends schema version, snapshot ID and current world version.
4. Client loads base state and applies all journal events after snapshot checkpoint.
5. Client sends `resume.ack` with applied version.
6. Server sends a delta or new snapshot if version differs.
7. Character returns at a safe checkpoint; if still in a vehicle, the vehicle is released to safe idle rather than continuing uncontrolled.

On network loss, server maintains a short ghost state, stops continuous fire after a 1-second input timeout, brakes vehicles and moves AI-controlled autonomous machinery according to normal rules. On grace expiry, player slot becomes open; campaign progress remains intact.

## 8. Voice

Use WebRTC SFU. Room membership and voice membership are synchronized through server-issued short-lived tokens. Features:
- push-to-talk default, open-mic optional;
- per-user mute and volume;
- device selection;
- input/output test;
- voice activity indicator;
- spatial audio optional and disabled by default until tested;
- no raw audio stored by game backend by default.

Voice failure must not block game join. This is a practical lesson from the reference's published early patch notes about microphone initialization and join failures; SOLAR EXTINCTION should isolate voice service failure from core session startup.

## 9. Moderation and privacy

- Room owner can invite, remove and block users.
- All members can mute locally; server-level moderation is available to room owner.
- Chat and display names are untrusted text; sanitize rendering and disable executable markup.
- Keep voice data ephemeral unless explicit recording consent and legal review are implemented.
- Provide room-level AI permissions; do not let an external AI provider access voice or private chat unless user explicitly enables it.

## 10. Multiplayer QA targets

- Six clients join the same room and see the same sector/currency/structure state.
- Two players fire at the same cell; reward is not duplicated and cell does not go below zero heat.
- Two players attempt same purchase; at most one transaction succeeds when wallet balance permits one.
- Host leaves; all others continue with no host authority transfer.
- A vehicle driver disconnects; vehicle enters safe idle and can be reclaimed.
- A reconnecting player catches up from snapshot + journal without losing a confirmed action.
- Network conditions tested at 50 ms, 150 ms and 300 ms RTT plus 1–5% packet loss.
- Voice failure does not prevent game session start or reconnect.
