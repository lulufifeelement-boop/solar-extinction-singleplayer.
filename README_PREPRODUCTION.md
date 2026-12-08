# SOLAR EXTINCTION — Pre-production Documentation Pack (historical)

> Historical v0.1 research baseline. The project now also contains a playable WebGL2 vertical slice and the v0.4 art pass. See the current [`README.md`](README.md), [`docs/ART_ASSET_CATALOG.html`](docs/ART_ASSET_CATALOG.html), and [`docs/ART_ASSET_SPEC_V0.4.md`](docs/ART_ASSET_SPEC_V0.4.md).

**Version:** 0.1 (research baseline)  
**Date:** 2026-12-07  
**Status:** Pre-production documentation. No game code is included.

## Purpose

This pack converts publicly available information about **Put Out The Sun** by BchaoStudio into a source-traceable design and engineering baseline for an original browser 3D game, **SOLAR EXTINCTION**. It is not a reconstruction of proprietary source code, assets, shaders, models, audio, or internal implementation. The reference is used to understand publicly observable mechanics and design patterns only.

## Documents

| File | Purpose |
|---|---|
| `docs/01_GAME_DESIGN_DOCUMENT.md` | Vision, loops, progression, economy, world, player experience |
| `docs/02_VISUAL_DESIGN_DOCUMENT.md` | Original visual direction, camera, materials, lighting, VFX and UX language |
| `docs/03_GAMEPLAY_TECHNICAL_SPEC.md` | Simulation rules, solar cells, heat, water, weapons, mining, automation, vehicles |
| `docs/04_SOFTWARE_ARCHITECTURE.md` | Browser and server architecture, rendering, physics, deployment and performance |
| `docs/05_AI_INTEGRATION_SPEC.md` | Provider manager, agent roles, browser play, game-state API and MCP contract |
| `docs/06_MULTIPLAYER_SPEC.md` | Rooms, authority, replication, economy, reconnect and voice |
| `docs/07_ASSET_SPECIFICATION.md` | Original 3D, animation, texture, audio and VFX inventory |
| `docs/08_DATABASE_SCHEMA.md` | Proposed PostgreSQL entities, relations, events and persistence |
| `docs/09_QA_ACCEPTANCE_CRITERIA.md` | Functional, browser, performance, network and AI acceptance tests |
| `docs/10_DEVELOPMENT_ROADMAP.md` | Dependencies, milestones, team profile, estimates and release gates |
| `research/REFERENCE_RESEARCH.md` | What is confirmed about the reference and the state of research |
| `research/IMAGE_CATALOG.md` | Public screenshot register and image-atlas references |
| `research/VIDEO_RESEARCH.md` | Video sources, what was and was not observable |
| `research/ASSUMPTIONS_AND_OPEN_QUESTIONS.md` | Confidence register and unresolved questions |
| `research/SOURCES.md` | Source register with public URLs and source-quality notes |
| `assets/reference/visual_atlas.html` | Browser-openable contact sheet; images load from their public hosts |

## Reading order

1. `research/REFERENCE_RESEARCH.md`
2. `research/ASSUMPTIONS_AND_OPEN_QUESTIONS.md`
3. `docs/01_GAME_DESIGN_DOCUMENT.md`
4. `docs/03_GAMEPLAY_TECHNICAL_SPEC.md`
5. `docs/04_SOFTWARE_ARCHITECTURE.md`
6. AI, multiplayer, database, assets, QA and roadmap documents.

## Confidence labels

- **CONFIRMED** — directly stated by an official BchaoStudio/Steam source or directly visible in a public game screenshot.
- **LIKELY** — supported by multiple public observations or a third-party guide, but not confirmed by an authoritative specification.
- **NOT ESTABLISHED** — no reliable public evidence found. A design proposal may be supplied separately.
- **PROJECT PROPOSAL** — an intentional SOLAR EXTINCTION design parameter, not a claim about the reference game.

## Non-goals of this pack

- It does not claim that the original game's source code or internal architecture has been reverse-engineered.
- It does not contain copied game assets. The HTML atlas links to public screenshot hosts for analysis; it does not redistribute binary image files.
- It does not claim that a finished game, multiplayer server, AI agent or browser automation test has been implemented. These are acceptance requirements for future development.
- It does not treat unknown original values as facts. All suggested balance numbers are explicitly project proposals.

## Build and handoff

The package is self-contained except for the remote images in `visual_atlas.html`, which require an internet connection to their public hosts. No attached user image was visible in the conversation file inventory, so the atlas does not claim to include that image. The video analysis records the limitation that the public video pages could be identified, but a frame-by-frame review could not be completed in this environment.
