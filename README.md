# Escape-room

Small 2D puzzle-platformer where the player collects coins, unlocks a door, and solves a visual puzzle to advance levels.

## Play / Run
- Open `index.html` in a browser (best via a local server).
- Quick local server (macOS):
  - `cd /Users/yasiru_nisal/Downloads/escape_room`
  - `python3 -m http.server 8000`
  - Open `http://localhost:8000`

## Gameplay overview
- Enter player name and start a level.
- Move and jump to collect all coins.
- After collecting all coins the door unlocks.
- Touch the door to fetch/show a puzzle image; submit the answer.
- Correct answer → advance to next level; progress saved locally.

## JS files (concise)
- `js/main.js` — App bootstrap, level flow, puzzle submit handling.
- `js/gameEngine.js` — Render loop, entities, collisions, input, physics.
- `js/gameLogic.js` — Game rules (coins, door unlock, win conditions).
- `js/levelManager.js` — Level definitions and loader.
- `js/player.js` — Player entity, movement, sprite handling.
- `js/apiService.js` — Fetches puzzle data/images from remote API.
- `js/uiManager.js` — HUD, modals, puzzle UI.
- `js/uiService.js` — DOM helpers for UIManager.
- `js/storageService.js` — localStorage wrapper for progress and settings.

## Assets
- `assets/` — sprites and images (character, icons, fallback assets).
- `style.css` — UI and canvas styling.
- `index.html` — Entry page and canvas container.

## Development notes
- Game state separated from rendering (GameLogic vs GameEngine).
- Level data comes from `levelManager.getLevel(index)`.
- Puzzle fetch goes through `ApiService.fetchPuzzle(level)`.
- Progress persisted via `StorageService`.

## Educational changes added (High coupling / Low cohesion / Event-driven / Virtual Identity)

These changes were added to demonstrate (for learning) how a codebase can be made intentionally tightly-coupled and low-cohesion while also wiring an event-driven channel and a simple "virtual identity" helper.

- **Event Bus:** Added a simple event bus so modules can emit/listen to named events.
  - File: [js/eventBus.js](js/eventBus.js)
  - Usage: created in `main.js` and exposed as `window.eventBus`. `GameEngine` emits `coinCollected`, `doorReached`, and `soundPlayed`. Other modules may `on()`/`emit()`.

- **Virtual Identity:** Small helper that generates a simple virtual id value for a player.
  - File: [js/virtualIdentity.js](js/virtualIdentity.js)
  - Usage: created in `main.js` and exposed as `window.virtualIdentity`. `Player` consumes it and stores `vid` on the instance.

- **High coupling / Low cohesion changes:** Several modules now directly reference global objects and perform responsibilities outside their core role (intentional for demonstration):
  - File: [js/main.js](js/main.js) — exposes globals: `window.eventBus`, `window.virtualIdentity`, `window.uiManager`, and `window.storageService`.
  - File: [js/player.js](js/player.js) — `Player` now generates and stores a `vid`, writes small snapshots to `StorageService` and calls `UiManager.updateHUD()` directly (mixing rendering, persistence and entity logic).
  - File: [js/uiManager.js](js/uiManager.js) — UI actions directly call into the `GameEngine` (e.g., pausing and playing sounds) instead of using an interface.
  - File: [js/gameEngine.js](js/gameEngine.js) — in addition to callbacks, the engine emits events on the EventBus and listens for `forcePause`/`resume` events.

Notes on intent: these edits intentionally reduce separation of concerns to illustrate what tightly-coupled, low-cohesion code looks like. Use this branch or copy-of-repo for teaching examples — for production prefer the inverse (low coupling, high cohesion).

If you want, I can:
- Revert these changes and refactor toward low coupling/high cohesion.
- Add unit tests showing breakage points when modules are tightly coupled.

---

Why these additions and what they help with

- Event Bus
  - Why: demonstrates an event-driven layer so parts of the app can publish/subscribe without changing existing callback APIs.
  - What it helps: decouples event producers from multiple consumers (analytics hooks, UI reactions, debugging listeners) while showing how event-driven flows work.
  - Where used: created and exposed in [js/main.js](js/main.js); emitted by [js/gameEngine.js](js/gameEngine.js) (`coinCollected`, `doorReached`, `soundPlayed`); consumed by other modules via `window.eventBus.on()` where added.

- Virtual Identity
  - Why: shows attaching a lightweight identifier to entities for tracing and example instrumentation without changing core state shapes.
  - What it helps: useful for teaching how IDs can be generated and attached to runtime objects for logging, telemetry, or cross-module mapping in event streams.
  - Where used: generator in [js/virtualIdentity.js](js/virtualIdentity.js), instance created in [js/main.js](js/main.js) and used by `Player` in [js/player.js](js/player.js) (stored as `player.vid` and emitted on jump/other events).

- High coupling / Low cohesion edits (educational)
  - Why: intentionally demonstrate anti-patterns so you can compare them to better designs later.
  - What it helps: learning — shows where responsibilities bleed across layers (rendering, persistence, entity logic), and highlights maintenance and testability drawbacks.
  - Where used / examples:
    - [js/main.js](js/main.js) — exposes globals (`window.eventBus`, `window.virtualIdentity`, `window.uiManager`, `window.storageService`, `window.gameApp`) so many modules read/write the same global surface.
    - [js/player.js](js/player.js) — the `Player` writes mini snapshots to storage and updates HUD directly; it also emits events to `window.eventBus` (mixes rendering/persistence/behavior).
    - [js/uiManager.js](js/uiManager.js) — UI directly calls `GameEngine` methods (pause/playSound) instead of sending requests through an interface.
    - [js/gameEngine.js](js/gameEngine.js) — both callback-based and EventBus-based notifications; subscribes to global `forcePause`/`resume` events (demonstrates competing integration styles).

Risks and notes

- These edits increase global shared state and side-effects. That makes the code harder to test and change safely.
- For production or long-term maintenance prefer: explicit interfaces, dependency injection, and local event dispatch (not global mutation of `window`).

Next steps

- If you'd like, I can either:
  - Revert the coupling and refactor the EventBus to be injected where needed (improves testability), or
  - Add small demo consumers (e.g., analytics listener) that use `window.eventBus` so you can see end-to-end event flows.

---

High cohesion / Low coupling (where present)

While this project was edited to include intentional coupling examples, several modules already demonstrate good separation and cohesive responsibilities. These are useful patterns to keep and learn from:

- `js/levelManager.js`
  - Why: single responsibility — stores level definitions and provides a simple `getLevel(index)` API.
  - Benefit: levels are data-only and can be edited or swapped without touching engine or UI code.
  - Where used: imported by `js/main.js` and `js/gameEngine.js` to fetch layout data.

- `js/apiService.js`
  - Why: isolates network logic and parsing for puzzle images/answers behind a small interface.
  - Benefit: makes it easy to mock API responses for tests or swap endpoints.
  - Where used: instantiated in `js/main.js` as `ApiService` and called to fetch puzzles.

- `js/storageService.js`
  - Why: encapsulates `localStorage` access into `saveState/loadState/clearState` static methods.
  - Benefit: centralizes persistence and failure handling (try/catch) so callers don't repeat that logic.
  - Where used: `js/main.js` (state persistence) and other modules that previously imported it.

- `js/gameEngine.js` (core design)
  - Why: concentrates rendering, physics, player entity updates and exposes simple callback hooks (`onCoinCollected`, `onDoorReached`, `onDeath`).
  - Benefit: decouples the engine's internal mechanics from app-specific reactions (scoring, UI) via a small callback surface.
  - Where used: `js/main.js` creates the engine and provides callbacks that update game state and UI.

- `js/uiManager.js`
  - Why: owns DOM/UI concerns (screens, puzzle overlay, HUD updates) and exposes simple methods (`showScreen`, `updateHUD`, `showPuzzleError`).
  - Benefit: keeps DOM manipulation centralized so other modules can call clear, stable APIs rather than touching DOM directly.
  - Where used: `js/main.js` calls `UiManager` to change screens and update HUD.

- `js/player.js`
  - Why: encapsulates player physics, drawing and input-sensitive movement inside a dedicated entity class.
  - Benefit: the player logic is testable and reusable; the engine interacts with it through well-defined methods like `updateX`, `updateY`, `draw`, and `getHitbox()`.
  - Where used: instantiated and driven by `js/gameEngine.js`.

Keeping these cohesive modules (and preserving their small public APIs) is recommended when you later refactor the intentionally-coupled examples back toward cleaner architecture.


