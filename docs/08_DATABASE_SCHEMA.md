# 08 — Database Schema

**Project:** SOLAR EXTINCTION · **Version:** 0.1 · **Date:** 2026-12-07

## 1. Database principles

- PostgreSQL is the durable source of truth for accounts, campaigns, inventory, economy, structures, objectives and save metadata.
- Redis is ephemeral: presence, room routing, short locks, cache and rate limits. It is not the only copy of durable state.
- Solar cell state should not be stored as tens of thousands of row updates per shot. Use packed sector snapshots plus an append-only event journal, with sparse updates for active cells.
- Every currency/upgrade/resource transaction has a unique ID and is idempotent.
- Schema and world configuration are versioned; snapshots include the version they were created against.

## 2. Core tables

### Identity and provider configuration

| Table | Key columns | Notes |
|---|---|---|
| `accounts` | `id UUID PK`, `email_hash`, `auth_provider`, `created_at`, `status` | Do not store plaintext passwords when using external identity provider. |
| `profiles` | `account_id PK/FK`, `display_name`, `locale`, `created_at` | Public profile fields only. |
| `user_settings` | `account_id FK`, `settings_json JSONB`, `version` | Controls, accessibility, graphics and sound settings. |
| `ai_provider_credentials` | `id UUID PK`, `account_id FK`, `provider`, `label`, `secret_ciphertext`, `secret_ref`, `endpoint`, `created_at`, `last_tested_at`, `status` | Encrypted server-side; never return ciphertext/secret to client. |
| `ai_role_assignments` | `id UUID PK`, `account_id FK`, `role`, `provider_credential_id FK`, `model_id`, `config_json`, `budget_json` | Per-user agent role/model mapping. |

### Campaign and session

| Table | Key columns | Notes |
|---|---|---|
| `campaigns` | `id UUID PK`, `owner_account_id FK`, `world_seed`, `world_config_version`, `status`, `created_at`, `updated_at` | Persistent world / run state. |
| `campaign_members` | `campaign_id FK`, `account_id FK nullable`, `agent_id nullable`, `role`, `joined_at`, `left_at`, `permissions_json` | Human or AI participant. Unique active membership constraints. |
| `game_sessions` | `id UUID PK`, `campaign_id FK`, `room_code`, `status`, `host_account_id FK`, `max_slots`, `world_version`, `created_at`, `ended_at` | Host is room moderator, not simulation authority. |
| `session_events` | `id UUID PK`, `campaign_id FK`, `session_id FK`, `event_seq`, `event_type`, `payload JSONB`, `created_at` | Append-only compact journal; unique `(campaign_id,event_seq)`. |
| `campaign_snapshots` | `id UUID PK`, `campaign_id FK`, `world_version`, `schema_version`, `object_uri`, `sha256`, `created_at` | Durable compressed world checkpoints. |

### Players and inventory

| Table | Key columns | Notes |
|---|---|---|
| `players` | `id UUID PK`, `campaign_id FK`, `account_id FK nullable`, `agent_id nullable`, `character_json`, `health`, `heat`, `safe_checkpoint_json`, `state_version` | Player actor state; high-frequency position usually session cache/snapshot. |
| `inventories` | `id UUID PK`, `player_id FK`, `items_json JSONB`, `capacity`, `version` | Inventory slots / carry capacity. |
| `equipment_loadouts` | `id UUID PK`, `player_id FK`, `slots_json JSONB`, `active_slot`, `version` | Personal weapon/equipment configuration. |
| `upgrades` | `id UUID PK`, `scope`, `upgrade_key`, `level`, `owner_id`, `purchased_at` | Scope = personal or crew. |

### Economy

| Table | Key columns | Notes |
|---|---|---|
| `currency_accounts` | `id UUID PK`, `campaign_id FK`, `owner_type`, `owner_id`, `currency_type`, `balance`, `version` | Personal or crew wallet. |
| `currency_ledger` | `id UUID PK`, `campaign_id FK`, `wallet_id FK`, `event_key UNIQUE`, `delta`, `reason`, `actor_type`, `actor_id`, `metadata JSONB`, `created_at` | Append-only debit/credit record. No direct balance edit without ledger transaction. |
| `purchase_transactions` | `id UUID PK`, `wallet_id FK`, `purchase_key UNIQUE`, `item_id`, `cost`, `result_json`, `created_at` | Atomic purchase and idempotent replay. |

### Solar world

| Table | Key columns | Notes |
|---|---|---|
| `solar_regions` | `id INT PK`, `campaign_id FK`, `region_key`, `sector_count`, `config_json` | Region grouping / biome data. |
| `solar_sector_snapshots` | `id UUID PK`, `campaign_id FK`, `sector_id`, `cell_count`, `cooled_count`, `heat_remaining`, `bitset_uri` or `bitset BYTEA`, `world_version`, `completed_at` | Packed permanent cell states and summary. |
| `solar_cell_events` | `id UUID PK`, `campaign_id FK`, `event_key UNIQUE`, `cell_id`, `old_heat`, `new_heat`, `weapon_id`, `actor_id`, `created_at` | Journal only when needed; batch cell updates per event. |
| `sector_rewards` | `id UUID PK`, `campaign_id FK`, `sector_id`, `reward_event_key UNIQUE`, `paid_amount`, `paid_at` | Prevents duplicate completion reward. |

### Resources, machines and vehicles

| Table | Key columns | Notes |
|---|---|---|
| `resource_nodes` | `id UUID PK`, `campaign_id FK`, `node_type`, `station_id`, `position_json`, `remaining_units`, `regen_config`, `version` | Ice mountains, wells and other nodes. |
| `resource_chunks` | `id UUID PK`, `campaign_id FK`, `resource_type`, `units`, `carrier_player_id`, `machine_id`, `state`, `version` | Durable only when chunk is in inventory/transport; transient visual chunks may be omitted. |
| `structures` | `id UUID PK`, `campaign_id FK`, `blueprint_id`, `position_json`, `rotation`, `state`, `owner_scope`, `state_json`, `version` | All placed machines/buildings. |
| `structure_connections` | `id UUID PK`, `campaign_id FK`, `from_structure_id FK`, `from_port`, `to_structure_id FK`, `to_port`, `network_type` | Separate ice, water and power networks. |
| `vehicles` | `id UUID PK`, `campaign_id FK`, `vehicle_type`, `station_id`, `owner_scope`, `position_json`, `water_l`, `fuel`, `state`, `version` | Shared vehicle and emplacement state. |
| `outposts` | `id UUID PK`, `campaign_id FK`, `outpost_index`, `station_state`, `unlock_cost`, `activated_at`, `config_json` | Five project outposts. Unique `(campaign_id,outpost_index)`. |

### Objectives and AI audit

| Table | Key columns | Notes |
|---|---|---|
| `objectives` | `id UUID PK`, `campaign_id FK`, `objective_key`, `status`, `progress_json`, `completed_at` | Objective state / prerequisites. |
| `agent_runs` | `id UUID PK`, `campaign_id FK`, `agent_id`, `role`, `provider`, `model`, `status`, `budget_json`, `started_at`, `ended_at` | AI execution session. |
| `agent_actions` | `id UUID PK`, `agent_run_id FK`, `request_key UNIQUE`, `action_name`, `request_json`, `result_json`, `status`, `world_version`, `created_at` | Audit validated agent actions; redact secrets. |

## 3. Relationship overview

```text
accounts ── profiles
   │       ├── user_settings
   │       ├── ai_provider_credentials ── ai_role_assignments
   │       └── campaign_members ── campaigns ── game_sessions
   │                                  ├── players ── inventories / equipment_loadouts
   │                                  ├── currency_accounts ── currency_ledger
   │                                  ├── solar_sector_snapshots / solar_cell_events
   │                                  ├── resource_nodes / resource_chunks
   │                                  ├── structures ── structure_connections
   │                                  ├── vehicles / outposts
   │                                  ├── objectives
   │                                  ├── session_events / campaign_snapshots
   │                                  └── agent_runs ── agent_actions
```

## 4. Transactions and consistency

### Reward transaction

1. Compute `event_key` from authoritative fire/projectile action plus cell IDs and simulation version.
2. Insert `solar_cell_events` with unique key.
3. Lock affected sector state or use optimistic version check.
4. Update heat/COOLED state.
5. Insert currency ledger credit using unique reward key.
6. If sector transitions to completed, insert unique `sector_rewards` row and credit bonus.
7. Commit transaction and publish outbox event.

A retry must return the original result, not pay again.

### Purchase transaction

Use one database transaction: lock wallet row or validate wallet version, verify prerequisites, insert unique purchase record, debit ledger, grant upgrade/item, bump state version, insert session event and commit. Rollback completely on any failure.

### Save checkpoint

Write snapshot object first, verify hash, then commit snapshot row and world version. Keep prior valid snapshot until new checkpoint is marked complete. Journal events after snapshot remain replayable.

## 5. Indexes and constraints

- Index `campaign_members(account_id, left_at)` for membership lookup.
- Unique `currency_ledger(event_key)` and `purchase_transactions(purchase_key)`.
- Unique `session_events(campaign_id,event_seq)`.
- Unique `solar_cell_events(campaign_id,event_key)`.
- Unique `sector_rewards(campaign_id,sector_id)`.
- Spatial index optional for structures/vehicles if PostGIS is adopted; otherwise use station/sector partition plus bounding-box cache.
- Foreign keys on campaign-bound data with controlled deletion; campaigns are soft-archived before physical cleanup.
- Check constraints on non-negative balances, water levels, health/heat ranges and valid enum states.

## 6. Retention and privacy

- Retain account and campaign data according to product policy; provide account export/delete workflows where legally required.
- AI action audit should store structured actions and outcomes, not full provider prompts by default.
- Provider credentials are encrypted and access-logged.
- Voice packets are not stored by the game database by default.
- Operational metrics are aggregated and de-identified where practical.
