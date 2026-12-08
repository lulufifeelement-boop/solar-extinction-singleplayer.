# Test Results — Art Pass 0.4

Date: 8 December 2026.

## Automated verification

| Test | Result |
|---|---|
| `node --check src/main.js` | PASS |
| `node --check sw.js` | PASS |
| `python -m json.tool PROJECT_MANIFEST.json` | PASS |
| Desktop PBR atlases | PASS: each 4096×2048 |
| Adaptive PBR atlases | PASS: each 2048×1024 |
| Individual material maps | PASS: 1024×1024 per Base Color / Normal / ORM map |
| PBR sampler initialization in Chromium | PASS: albedo / normal / ORM samplers initialize with synthetic test textures and no JavaScript errors |
| WebGL2 scene boot | PASS |
| Local AI action loop | PASS: 10 action results `completed` |
| Cooling sector | PASS: 1 of 162 cells set to zero heat |
| Resource loop | PASS: ice extraction, deposit, refill, cooling and upgrade purchase |
| Save / fresh-page resume | PASS |
| Player movement and station interaction | PASS |
| JavaScript page errors | 0 in smoke test |
| Geodesic topology | PASS: V=162, E=480, F=320, Euler=2; 12 pentagons + 150 hexagons |

## Test implementation note

The browser smoke test sets a dedicated test-only flag that skips expensive 3D drawing while keeping the actual simulation, AI action validation, resource state, UI panels and local save logic active. This prevents SwiftShader render speed from dominating deterministic gameplay tests. The separate PBR test boots the WebGL2 renderer and initializes the PBR shader/sampler path with small synthetic data-URI textures. All 24 individual 1K maps and all six full-size atlas PNGs are checked on disk for dimensions and PNG integrity. Full atlas upload and visual comparison are not part of the automated browser test.

## Visual QA capture

- `screenshots/art-pass-geometry-v04.png` shows the current high-detail geometry in a 1440×900 Chromium capture using the procedural fallback material path.
- `assets/materials/material_contact_sheet.jpg` shows the eight high-resolution Base Color material tiles.
- The 4K PBR atlases are available in `assets/materials/`; a full-scene screenshot using the complete maps was not captured in the sandbox because localhost navigation is blocked and the software renderer exceeded the execution limit when large atlases were embedded as data URIs.

## Hardware and production tests not yet passed

- Stable 60 FPS on physical desktop GPUs and low-end devices.
- Runtime visual comparison using the full 4K atlases on physical Chrome / Edge / Firefox / Safari hardware.
- Final DCC-authored `.blend`, `.fbx` or `.glb` models and skeletal animation bake pipeline.
- Complete weapon gameplay for the 11 geometry variants.
- Drivable vehicles, vehicle physics and transport missions.
- Authoritative backend, multiplayer, voice, external AI providers and REST/WebSocket/MCP endpoints.
