# Stack Decision — v0.2

## Why the vertical slice uses native WebGL2

The production GDD recommends a modular TypeScript application, React for the shell/UI, Three.js or Babylon.js for scene management, and a Node.js server for authoritative gameplay. The v0.2 implementation intentionally does not pull npm packages or runtime libraries from a CDN. This environment could not resolve the npm registry during implementation, so the first playable slice uses native JavaScript and WebGL2.

This decision reduces setup friction and makes the delivered prototype self-contained. It is an implementation choice for this milestone, not a claim that a hand-written renderer is the best long-term engine for a six-player automation game.

## Production target stack

| Layer | Production direction | Rationale |
|---|---|---|
| Build and language | Vite + TypeScript | Typed action contracts, modular builds, worker support |
| UI shell | React | Menus, inventory, settings, AI provider config |
| 3D | Three.js or Babylon.js after a benchmark spike | Mature scene graph, materials, post-processing, loader ecosystem |
| Physics | Rapier 3D WASM or Babylon Havok integration after prototype comparison | Deterministic collision and vehicle simulation |
| Client networking | WebSocket client | Ordered game commands and replicated state deltas |
| Server | Node.js + TypeScript | Authoritative tick loop, session orchestration and AI gateway |
| Persistence | PostgreSQL | Accounts, world snapshots, inventory and sessions |
| Voice | WebRTC | Peer audio with room signaling |
| Browser automation | Playwright | Acceptance tests and visual-agent control path |
| AI adapters | Provider-neutral server module | Secrets stay server-side; model changes do not modify gameplay logic |

## Migration seams in v0.2

The existing prototype separates the main simulation from drawing only informally. Before expanding content:

1. Extract math and geodesic topology into `core/` pure TypeScript modules.
2. Extract player movement, heat, water, mining, credits and solar-cell rules into `simulation/`.
3. Define versioned JSON schemas for observations and actions.
4. Keep `window.SolarExtinctionAgent` as a development adapter over the same typed action service; do not let the production browser call an unrestricted debug API.
5. Replace localStorage with a snapshot API and event journal. The client may cache an optimistic local copy but the server must own authoritative values.
6. Replace procedural primitive meshes with authored asset bundles, while preserving the game-state contract.

## Engine decision gate

Before committing to Three.js or Babylon.js, create a benchmark scene with the target 40,962-cell solar mesh, 1,000 instanced production pieces, 6 networked avatars, water/steam effects, and dynamic lighting. Compare draw calls, CPU frame time, GPU frame time, memory, mobile fallback and ease of partial geometry updates. Choose one engine from measured performance, not brand preference.
