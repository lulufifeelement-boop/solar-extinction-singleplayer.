# SOLAR EXTINCTION — Cross-platform Single Player v0.5

## Target
A single-player browser build that runs on desktop Chrome/Edge/Firefox/Safari and current Android/iOS browsers. No account, backend or network multiplayer is required.

## Controls
- Desktop: WASD, Shift, Space, mouse look, left mouse fire, E interact; B/V/M/J open panels.
- Touch: left virtual joystick to move; drag the right-hand region to rotate the camera; FIRE is held to spray; RUN is held to sprint; ↑ jumps; E interacts.

## Mobile performance
The renderer detects coarse pointers and limits the drawing buffer scale to 0.78 (software renderers use a lower scale). Mobile devices load the compact WebP texture atlases. Desktop devices keep the higher-quality texture path.

## PWA / offline
`manifest.webmanifest` allows installation as a standalone app. `sw.js` caches the application shell and best-effort caches mobile texture atlases. The game state is stored in browser local storage. Offline use is available after the first successful load and service-worker installation; some browsers require the app to be opened online once.

## Installation
- Android Chrome: open the hosted HTTPS URL, select Install app / Add to Home screen.
- iPhone Safari: Share → Add to Home Screen.
- Desktop: use the install icon or browser menu.

## Scope boundary
This release is single-player and local-only. There is no multiplayer server, cloud save, remote AI provider, or account system. Saves are local to the browser profile/device.

## Validation
- `tests/mobile_smoke_test.py`: touch HUD visibility, virtual-stick input, structured movement and camera drag.
- `tests/browser_smoke_test.py`: WebGL boot, local agent loop, shop, save/resume and interaction.
- `tests/topology_test.py`: geodesic sphere topology.
- `tests/pbr_texture_test.py`: PBR texture assets.
