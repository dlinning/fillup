# Fillup — Implementation Plan

## Goal Description

Build **Fillup**, an installable, offline-capable web app / PWA puzzle game inspired by Sudoku, Nonograms, and **Aquarium** puzzles (as illustrated in [mockup.png](file:///Users/doug/Desktop/code-repos/fillup/mockup.png)).

Key requirements:
- **Core rules (Standard Aquarium)**:
  - Each row and column displays a clue indicating how many cells in that line must be filled with water.
  - The board is partitioned into bordered polyomino containers (regions).
  - Filling a cell `(r, c)` inside a container fills **every cell in that container at row `r` and below** (`r' >= r`), simulating horizontal water levels across communicating vessels (including arch/U-shaped containers).
- **Daily Puzzle (size 7 only, once per day)**:
  - Deterministic daily seed generated from the current Central time (`America/Chicago`) **midnight + 1 second ISO datetime string** (e.g. `2026-12-25T00:00:01-06:00` in CST, `YYYY-MM-DDT00:00:01-05:00` in CDT) for grid size `7`.
  - Players get **one tracked attempt** per day: if paused/reloaded mid-game, that single in-progress daily attempt resumes; once completed, it is locked and recorded locally as that day's **Daily Score** (moves and mistakes).
  - Players can still play **unlimited random or custom-seed puzzles** any time the same day without affecting their Daily Score.
- **Infinite seed-based puzzles (no campaign levels)**:
  - Seeds encode the grid size (e.g. `7-K9M2PX`, supporting sizes **5×5 through 10×10**, default `7`).
  - The same seed always generates the exact same puzzle with a **guaranteed valid solution** (preferring unique solutions when fast).
  - Shareable URL support via `?seed=7-K9M2PX`.
- **Mistakes & moves (no lives limit)**:
  - No game-over; players can always continue.
  - Invalid actions flash red, increment the **mistakes** counter, and auto-revert so the board stays clean and solvable.
  - Track **moves** and **mistakes** (no elapsed timer).
  - Save completed puzzles (`seed`, `size`, `moves`, `mistakes`, `completedAt`) and in-progress board state locally in `localStorage`.
- **Clean, modifiable UI (no persistent instructions banner)**:
  - Replace the top instruction strip from `mockup.png` with a collapsible **How to Play (`?`)** modal.
  - Render the board with **CSS Grid + layered SVG container outlines** and CSS custom properties so graphics, colors, and effects are easy to customize later.
- **Static hosting & PWA**:
  - Vite + TypeScript (strict), vanilla DOM (zero heavy runtime frameworks).
  - Web App Manifest + Service Worker (`vite-plugin-pwa`) for offline play.
  - Configured with relative base path (`./`) and a GitHub Actions workflow for GitHub Pages deployment.

---

## User Review Required

> [!IMPORTANT]
> **Action counting convention**: Every player **Fill** or **Mark X** attempt increments `moves` by `1`. Wrong attempts increment **both** `mistakes` and `moves` by `1`, flash red, and auto-revert. Auto-marked `X`s on completed rows/columns and unmarking an `X` do **not** add moves.

> [!NOTE]
> **Visual & layout direction (outline-boxed first)**: Start with a clean, minimalist, outline-boxed wireframe UI driven by CSS variables in `src/styles/theme.css` so layout and styling are easy to iterate on later. Game-grid **containers** are rendered with smooth, slightly rounded outer corners (true SVG corner-arc paths computed from cell neighbor connectivity) and subtle inner dashed cell dividers to clearly show connected-ness.

> [!NOTE]
> **Daily Puzzle rollover**: Rolls over at `00:00:01` Central time (`America/Chicago`, yielding `YYYY-MM-DDT00:00:01-06:00` in CST or `-05:00` in CDT). Because DST transitions occur at 02:00 AM local time, `00:00:01` is unambiguous on every calendar day of the year.

> [!NOTE]
> **Solvability & multiple solutions**: Every generated puzzle is **guaranteed to have at least 1 valid solution** (generation directly constructs a valid solution first and computes clues from it, with an optional lightweight uniqueness check and difficulty estimate). To ensure multi-solution puzzles are always fair:
> - If a puzzle is unique, moves are checked against `puzzle.solution` in O(1).
> - If a puzzle allows multiple solutions, moves are validated by checking whether the board remains **consistent with at least one valid solution** using the bitmask solver, and victory accepts **any** valid solution matching all clues and container water-level rules.

---

## Architecture & Module Layout

```mermaid
flowchart TD
    UI["App Shell & Modals\n(src/ui/app.ts, modals.ts)"] --> Store["Local Storage\n(src/storage/localStore.ts)"]
    UI --> Renderer["Board Renderer\nCSS Grid + SVG Overlay\n(src/ui/boardRenderer.ts)"]
    UI --> Engine["Game Controller\n(src/core/game.ts)"]
    Engine --> Rules["Aquarium Rules\n(src/core/rules.ts)"]
    Engine --> Gen["Seeded Generator\n(src/core/generator.ts)"]
    Gen --> PRNG["Seed Codec & PRNG\n(src/core/prng.ts)"]
    Gen --> Solver["Bitmask Solver\n(src/core/solver.ts)"]
    Solver --> Rules
```

### Planned Directory Structure

```text
fillup/
├── .github/workflows/deploy.yml   # GitHub Pages static deployment
├── .prettierrc.json               # Prettier config (tabs, double quotes, es5 commas)
├── .prettierignore                # Excluded build/generated paths
├── index.html                     # App entry HTML + PWA meta tags
├── package.json
├── tsconfig.json
├── vite.config.ts                 # base: './' + vite-plugin-pwa config
├── public/
│   ├── icon.svg                   # Simple vector water-container app icon
│   ├── icon-192.png               # PWA icon (192x192)
│   └── icon-512.png               # PWA icon (512x512)
├── src/
│   ├── main.ts                    # Bootstrap, URL seed check, mount app
│   ├── core/                      # Pure TypeScript (zero DOM dependencies)
│   │   ├── types.ts               # Core data types & constants
│   │   ├── prng.ts                # cyrb128 + sfc32 PRNG, seed encode/parse
│   │   ├── prng.test.ts           # Seed parsing, formatting & determinism
│   │   ├── daily.ts               # Central midnight+1s ISO date & daily seed
│   │   ├── daily.test.ts          # DST (CST/CDT), TZ independence & seed tests
│   │   ├── rules.ts               # Region helpers, fill physics, line counts
│   │   ├── rules.test.ts          # Fill physics (incl. arch containers) & lines
│   │   ├── solver.ts              # Bitmask propagation + consistency solver
│   │   ├── solver.test.ts         # Solver tests + mockup.png puzzle fixture
│   │   ├── generator.ts           # Region partitioning + guaranteed-solvable gen
│   │   ├── generator.test.ts      # Determinism, validity & timing (5–10)
│   │   ├── game.ts                # Stateful session logic (moves/mistakes/win)
│   │   └── game.test.ts           # Move/mistake counts, revert & completion
│   ├── storage/
│   │   └── localStore.ts          # Safe localStorage for history/active/prefs
│   ├── ui/
│   │   ├── icons.ts               # Clean inline SVG UI icons
│   │   ├── boardRenderer.ts       # Decoupled CSS Grid + rounded SVG containers
│   │   ├── modals.ts              # Seed picker, History, How-to-Play, Settings, Win
│   │   └── app.ts                 # Top-level view wiring & event handlers
│   └── styles/
│       ├── theme.css              # Design tokens (outline boxes, radii, water vars)
│       ├── base.css               # Outline-boxed layout, header, controls, modals
│       └── board.css              # Grid, clues, rounded containers, water & error FX
```

---

## Proposed Changes

### 1. Project Scaffolding & PWA / GitHub Pages Configuration

#### [NEW] [package.json](file:///Users/doug/Desktop/code-repos/fillup/package.json)
- Dependencies: none at runtime (pure TypeScript + DOM).
- Dev dependencies: `vite`, `typescript`, `vite-plugin-pwa`, `vitest`, `prettier`.
- Scripts:
  - `dev`: `vite`
  - `build`: `tsc --noEmit && vite build`
  - `preview`: `vite preview`
  - `test`: `vitest run`
  - `typecheck`: `tsc --noEmit`
  - `format`: `prettier --write .`
  - `format:check`: `prettier --check .`

#### [NEW] [.prettierrc.json](file:///Users/doug/Desktop/code-repos/fillup/.prettierrc.json)
- Configures Prettier formatting rules across TypeScript, HTML, CSS, JSON, and Markdown:
  - `useTabs: true`
  - `singleQuote: false`
  - `trailingComma: "es5"`

#### [NEW] [.prettierignore](file:///Users/doug/Desktop/code-repos/fillup/.prettierignore)
- Excludes build artifacts and lockfiles (e.g. `dist`, `node_modules`, `package-lock.json`).

#### [NEW] [tsconfig.json](file:///Users/doug/Desktop/code-repos/fillup/tsconfig.json)
- Strict TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`, `target: ES2022`, `moduleResolution: bundler`, `noEmit: true`).

#### [NEW] [vite.config.ts](file:///Users/doug/Desktop/code-repos/fillup/vite.config.ts)
- `base: './'` so assets resolve cleanly under any GitHub Pages subpath (e.g. `https://<user>.github.io/fillup/`) or custom domain.
- `VitePWA` plugin configured with:
  - `registerType: 'autoUpdate'`
  - Relative `manifest` (`start_url: './'`, `scope: './'`, `display: 'standalone'`, `theme_color`, `background_color`, icons `192×192` and `512×512` + `any maskable`).
  - Workbox precaching for all built JS/CSS/HTML/SVG/PNG assets so puzzles play offline.

#### [NEW] [.github/workflows/deploy.yml](file:///Users/doug/Desktop/code-repos/fillup/.github/workflows/deploy.yml)
- Standard GitHub Pages workflow triggered on pushes to `main` (and `workflow_dispatch`): checkout → setup Node 24 → `npm ci` → `npm run format:check` → `npm test` → `npm run build` → upload `dist/` → deploy via `actions/deploy-pages@v4`.

#### [NEW] [index.html](file:///Users/doug/Desktop/code-repos/fillup/index.html)
- Clean HTML shell with viewport meta (mobile-friendly, `viewport-fit=cover`), theme color, apple-touch-icon, and `#app` mount root.

#### [NEW] `public/icon.svg`, `public/icon-192.png`, `public/icon-512.png`
- Simple minimalist geometric water-container icon in blue/white tones (generated deterministically during build/setup so icons exist locally as static assets).

---

### 2. Core Puzzle Engine (`src/core/`)

All files in `src/core/` are pure TypeScript with no DOM or storage dependencies.

#### [NEW] [src/core/types.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/types.ts)
Defines:
- `GRID_SIZES = [5, 6, 7, 8, 9, 10] as const` (default `7`)
- `GENERATOR_VERSION = 1`
- `CellCoord`, `RegionId`
- `RegionData`: `{ id: number; cells: CellCoord[]; rows: number[]; cellsByRow: Map<number, CellCoord[]> }`
- `Puzzle`:
  - `seed: string` (canonical, e.g. `7-K9M2PX`)
  - `size: number`
  - `regionGrid: number[][]` (`size × size` region IDs)
  - `regions: RegionData[]`
  - `rowClues: number[]`
  - `colClues: number[]`
  - `solution: boolean[][]` (`true` = water, `false` = empty — one guaranteed valid solution)
  - `solutionLevels: number[]` (number of bottom rows filled per region for `solution`)
  - `isUnique: boolean` (`true` if solver proved exactly 1 solution)
  - `difficulty`: `{ propagationSolved: boolean; backtracks: number; score: number }` (optional metadata, lightweight heuristic)
- `CellState = 'unknown' | 'water' | 'marked'`
- `InputMode = 'fill' | 'mark'`
- `ActionResult`:
  - `{ kind: 'noop' }`
  - `{ kind: 'filled'; cells: CellCoord[]; autoMarked: CellCoord[]; solved: boolean }`
  - `{ kind: 'marked'; cell: CellCoord; value: boolean }`
  - `{ kind: 'mistake'; attempt: 'fill' | 'mark'; cells: CellCoord[] }`
- `CompletionRecord`, `SavedActiveGame`, `DailyRecord` (`dateKey`, `startIso`, `seed`, `status: 'in_progress' | 'completed'`, `board`, `moves`, `mistakes`, `completedAt?`), `GameSettings`.

#### [NEW] [src/core/prng.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/prng.ts)
- Deterministic string hashing (`cyrb128`) + fast PRNG (`sfc32`).
- Unambiguous seed alphabet: `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no `0/O/1/I`).
- `generateRandomSeed(size: number): string` → e.g. `7-K9M2PX` (6-char code = >1 billion unique puzzles per grid size).
- `parseSeedInput(raw: string, fallbackSize: number): { seed: string; size: number; code: string }`:
  - Trims and uppercases input.
  - If input matches `/^(5|6|7|8|9|10)-([A-Z0-9_-]+)$/`, extracts `size` and `code`.
  - Otherwise treats the cleaned string as `code` and combines it with `fallbackSize` (`${fallbackSize}-${code}`).
  - Rejects empty input or unsupported size prefixes cleanly with a validation error for the seed modal UI.
- Hash seed input string includes `v${GENERATOR_VERSION}:${seed}` so puzzle generation determinism is explicit and versioned.

#### [NEW] [src/core/daily.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/daily.ts)
Pure, zero-dependency helpers using standard `Intl.DateTimeFormat`:
- `DAILY_PUZZLE_SIZE = 7`
- `DAILY_TIME_ZONE = 'America/Chicago'`
- `getDailyDateKey(now: Date = new Date()): string`: returns `YYYY-MM-DD` in `America/Chicago` regardless of the user's local browser timezone.
- `getDailyStartIso(dateKey: string): string`: computes the `America/Chicago` UTC offset at `00:00:01` (probing `06:00:01 UTC` via `timeZoneName: 'longOffset'`, which corresponds to `00:00:01 CST` or `01:00:01 CDT` — both strictly before the 02:00 AM DST transition, yielding `-06:00` or `-05:00`) and returns `${dateKey}T00:00:01${offset}`.
- `getDailyPuzzleInfo(now: Date = new Date()): { dateKey: string; startIso: string; seed: string; size: 7 }`: derives a canonical size-7 seed (`7-<6-char code>`) deterministically by hashing `startIso` through `createRng` and encoding with our unambiguous seed alphabet.

#### [NEW] [src/core/rules.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/rules.ts)
- `buildRegions(regionGrid: number[][]): RegionData[]` — validates connectivity/bounds and computes sorted unique rows per region (`rows`).
- `getCellsAtOrBelowRow(region: RegionData, row: number): CellCoord[]` — returns every cell `(r', c')` in `region` where `r' >= row` (implements **Standard Aquarium** communicating-vessels physics).
- `computeLineCounts(board: CellState[][], size: number): { rows: number[]; cols: number[] }` — counts filled `'water'` cells in each row and column.
- `getAutoMarkCells(board: CellState[][], rowClues: number[], colClues: number[]): CellCoord[]` — returns all `'unknown'` cells in rows or columns whose water count has reached their clue.
- `isValidCompletedBoard(board: CellState[][], regions: RegionData[], rowClues: number[], colClues: number[]): boolean` — verifies **any** valid solution (every row/column matches its clue, and every container satisfies the horizontal water-level rule).
- `isBoardSolved(board: CellState[][], puzzle: Puzzle): boolean` — uses O(1) match against `puzzle.solution` when `puzzle.isUnique`, otherwise delegates to `isValidCompletedBoard`.

#### [NEW] [src/core/solver.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/solver.ts)
Represents each container `R` with `h = R.rows.length` distinct rows as a domain of `h + 1` possible fill-levels (`0..h` bottom rows filled), stored in a **bitmask** (since `h <= 10`, fits in 11 bits!).
- Precomputes `rowContribution[R][level]` and `colContribution[R][level]`.
- **Constraint propagation loop** (repeats to fixed point):
  - For each row `r` and column `c`, computes `minSum` and `maxSum` across all regions intersecting that line.
  - Prunes any level `k` of region `R` where `minOthers + w > target` or `maxOthers + w < target`.
  - If any region's domain becomes `0`, returns contradiction immediately.
- **Uniqueness & consistency search (`solveAquarium`, `hasConsistentSolution`)**:
  - `solveAquarium(regions, rowClues, colClues, options)`: runs propagation; if all domains are singletons, records a solution; otherwise branches on the undecided region with the smallest domain size (MRV heuristic), stopping early at `limit` (default `2`) solutions. Tracks `propagationSolved`, `backtracks`, and a lightweight `score`.
  - `hasConsistentSolution(regions, rowClues, colClues, board)`: restricts each region's bitmask domain to levels compatible with all current `'water'` and `'marked'` cells on `board`, then checks whether at least 1 solution still exists (used for fair mistake detection when `puzzle.isUnique === false`).

#### [NEW] [src/core/generator.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/generator.ts)
Deterministic pipeline driven solely by `createRng(seedKey)`:
1. **Partition grid into containers (`generateRegionGrid`)**:
   - Targets varied region sizes appropriate for `size` (mix of singletons/pairs, 3–5 cell containers, occasional 6–8 cell shapes — L, T, U, strips, 2×2 — matching the interesting feel of `mockup.png`).
   - Uses frontier-based randomized expansion from distributed seed cells, capped by per-region max target size, followed by absorbing any tiny leftover gaps (or allowing up to ~1–2 singletons per puzzle).
   - Post-validates that all cells are assigned and every region is orthogonally connected.
2. **Sample target water levels & clues**:
   - Picks a random level for each container with a slight bias against extreme trivial states (rejecting solutions whose global fill ratio falls outside `[0.30, 0.72]` or that have excessive all-full/all-empty lines).
   - Computes `rowClues` and `colClues` directly from the chosen container levels.
3. **Check solvability & prefer quality (multiple solutions allowed)**:
   - Because clues are computed from a constructed valid assignment, **1 valid solution is always guaranteed**.
   - Runs `solveAquarium(..., { limit: 2 })` on each candidate to record `isUnique` and lightweight `difficulty` (`propagationSolved`, `backtracks`, `score`).
   - Tries a small deterministic candidate budget (e.g. up to 12 tries per layout, up to 4 layouts) to favor unique or propagation-solvable puzzles, while gracefully accepting the best guaranteed-solvable puzzle (including multi-solution puzzles) if the budget ends so generation stays instant on every grid size (5×5–10×10).
   - Returns the `Puzzle`.

#### [NEW] [src/core/game.ts](file:///Users/doug/Desktop/code-repos/fillup/src/core/game.ts)
Pure game state controller:
- `createGameSession(puzzle: Puzzle, saved?: SavedActiveGame): GameSession`
- `applyFill(session, row, col): ActionResult`:
  - If already `'water'`, return `{ kind: 'noop' }`.
  - Compute `targetCells = getCellsAtOrBelowRow(region, row)`.
  - Validate move:
    - If `puzzle.isUnique`: invalid if **any** cell in `targetCells` has `solution === false`.
    - Else: temporarily apply `'water'` to `targetCells` on a copy and check `hasConsistentSolution(...)`.
  - If invalid: increment **both** `session.moves` and `session.mistakes`, and return `{ kind: 'mistake', attempt: 'fill', cells: targetCells }` **without mutating the board** (so the UI flashes red and auto-reverts cleanly).
  - Otherwise, fill all non-`'water'` cells in `targetCells` (overwriting `'unknown'` or `'marked'` cells if needed), increment `session.moves`, optionally compute `autoMarked` if `autoMarkCompleted` is enabled, check `isBoardSolved`, and return `{ kind: 'filled', cells, autoMarked, solved }`.
- `applyMark(session, row, col): ActionResult`:
  - If cell is `'water'`, return `{ kind: 'noop' }`.
  - If cell is `'marked'`, unmark back to `'unknown'` (no move/mistake penalty) and return `{ kind: 'marked', cell, value: false }`.
  - If cell is `'unknown'`:
    - Validate move (`solution[row][col] === true` if unique, else check `!hasConsistentSolution` with cell marked).
    - If invalid: increment **both** `session.moves` and `session.mistakes`, and return `{ kind: 'mistake', attempt: 'mark', cells: [{ row, col }] }` **without mutating the board**.
    - Else mark as `'marked'`, increment `session.moves`, and return `{ kind: 'marked', cell, value: true }`.
- Helper for restoring/serializing `SavedActiveGame`.

---

### 3. Storage Layer (`src/storage/`)

#### [NEW] [src/storage/localStore.ts](file:///Users/doug/Desktop/code-repos/fillup/src/storage/localStore.ts)
Safe, versioned `localStorage` wrapper (`try/catch` around all reads/writes):
- Keys:
  - `fillup:v1:history` — array of `CompletionRecord` (capped safely, e.g. last 500 entries, keeping best records discoverable).
  - `fillup:v1:active` — `SavedActiveGame` for **free-play** puzzles (`seed`, `board`, `moves`, `mistakes`, `updatedAt`).
  - `fillup:v1:daily` — map of `dateKey` (`YYYY-MM-DD`) → `DailyRecord` (tracks today's single attempt independently from free play, plus all past Daily Scores).
  - `fillup:v1:settings` — `{ defaultSize: number; autoMarkCompleted: boolean; doubleTapToFill: boolean }`.
- Exposes helpers: `loadHistory`, `recordCompletion`, `getBestForSeed`, `getAggregateStats`, `loadActiveGame`, `saveActiveGame`, `clearActiveGame`, `loadDailyRecord`, `saveDailyRecord`, `listDailyScores`, `loadSettings`, `saveSettings`.

---

### 4. UI & Rendering Layer (`src/ui/` and `src/styles/`)

#### [NEW] [src/ui/boardRenderer.ts](file:///Users/doug/Desktop/code-repos/fillup/src/ui/boardRenderer.ts)
Decoupled renderer using **CSS Grid + layered inline SVG**:
- **Top & left clue headers**: Each clue displays its target number inside an SVG circular progress ring that fills proportionally (`filledCount / clue`), switching to a solid green circle when `filledCount === clue` (including `0`).
- **Interactive CSS Grid cells**:
  - `size × size` `<button class="cell">` grid with `role="gridcell"`, `aria-label`, keyboard arrow navigation + `Space`/`Enter` action + `F`/`X` mode switch shortcuts.
  - Water fill visual via CSS layer inside each cell with smooth rising transition (`transform`/`height` transition + optional subtle CSS wave/surface line & soft bubble styling — all controlled by CSS vars in `theme.css`).
  - Mark `X` rendered via crisp CSS/SVG icon.
  - Error flash animation: adds transient `.cell-mistake-fill` or `.cell-mistake-mark` class with brief shake + red flash (~500ms) that cleanly removes itself, leaving the board reverted.
- **SVG container outline overlay (`pointer-events: none`)**:
  - Computes each container's closed boundary loop(s) from `puzzle.regionGrid` neighbor masks (`sameTop`, `sameRight`, `sameBottom`, `sameLeft`), emitting SVG `<path>` elements with **rounded convex and concave corners** (via `Q` curves, controlled by `--container-radius`) so connected-ness reads clearly even in an outline-boxed wireframe style.
  - **Internal grid dividers**: subtle dashed lines along edges shared by two cells of the same container.
  - **Clip-compatible water layer**: cells inside a container clip cleanly to the same rounded outer corners (no water poking past curved borders!).
- **Container hover highlight**: subtly highlights the hovered cell's water-level zone (`r' >= r` in Fill mode) or single cell (in Mark mode) so players immediately see what a tap will fill!
- Supports both **Fill / Mark mode toggle** AND **right-click** (`contextmenu` prevented on board cells) to perform the opposite action on desktop, plus optional **double-tap to fill** when enabled in Settings.

#### [NEW] [src/ui/modals.ts](file:///Users/doug/Desktop/code-repos/fillup/src/ui/modals.ts)
Lightweight accessible `<dialog>`-based modals:
1. **Seed modal**: Enter any seed (e.g. `7-K9M2PX`), pick grid size for a random seed, copy current seed, or copy shareable URL (`?seed=...`). Shows inline validation error for invalid seed formats.
2. **History / Stats modal**: Two tabs — **Daily Scores** (chronological list of completed daily puzzles with moves, mistakes, and daily streak) and **Free Play** (aggregate stats + completed seeds; click any seed to replay it).
3. **How to Play (`?`) modal**: Concise visual rules with mini SVG diagrams (match row/column numbers, water fills from the bottom across the container, use Fill / Mark X toggle or right-click, no lives limit, plus one size-7 Daily Puzzle per day). Replaces the permanent instruction banner from `mockup.png`.
4. **Settings modal**:
   - Default grid size for new random puzzles (5×5 – 10×10)
   - Auto-mark `X` on completed rows/columns (default: ON)
   - Double-tap to fill in Mark mode (default: OFF)
   - Restart current puzzle (disabled when viewing a completed Daily Puzzle) / Clear local history
5. **Victory modal**: Appears on completion with mode badge (`Daily • YYYY-MM-DD` or `Free Play`), seed, size, **moves**, **mistakes**, personal best comparison for free-play seeds (or `"Daily Score Recorded"` confirmation for Daily), **Copy Result / Share Seed**, and **New Random Puzzle** CTA.

#### [NEW] [src/ui/app.ts](file:///Users/doug/Desktop/code-repos/fillup/src/ui/app.ts)
Wires together:
- **Compact top bar** (no instruction strip): Title/logo, prominent **Daily** button/chip (shows active/completed checkmark + date, disabled from replaying once completed — clicking shows today's Daily Score summary & a "Play Random" button), clickable Seed chip (`7-K9M2PX`), New Puzzle button, `?` How to Play, History icon, Settings icon.
- **Mode switching**: Switching between **Daily** and **Free Play** keeps both `fillup:v1:daily[today]` and `fillup:v1:active` saved independently so players can bounce back and forth without losing progress.
- **Reset protection**: The **Reset** button clears only Free Play puzzles; during an active Daily attempt it is disabled/hidden so players get strictly one attempt at the Daily Puzzle.
- **Compact HUD bar**: `Moves` and `Mistakes` counters.
- **Board card**: `BoardRenderer` + subtle `7×7` size label (like `mockup.png`).
- **Bottom action bar**: Segmented **Fill** / **Mark X** mode toggle + quick **New Puzzle** / **Reset** icons.
- Handles `URLSearchParams` (`?seed=...`) on load, updates URL hash/query cleanly when switching seeds (`history.replaceState`), and persists active game after every action.

#### [NEW] [src/styles/theme.css](file:///Users/doug/Desktop/code-repos/fillup/src/styles/theme.css), `base.css`, `board.css`
- Clean **outline-boxed** wireframe layout first: crisp 1px structural boxes for top bar, HUD counters, board frame, bottom controls, and modals — neutral palette with clear accent colors for water fill, mistake red, and completed clue green.
- All visual tokens (box outlines, container wall stroke & corner radius, dashed divider color, water fill, X mark color, mistake red, clue complete green, spacing, animation timings) centralized in `src/styles/theme.css` so graphics can be styled/upgraded later without touching logic.
- Responsive layout: fits comfortably on portrait mobile viewports (e.g. 375×667) without horizontal scrolling and scales cleanly on desktop.

#### [NEW] [src/main.ts](file:///Users/doug/Desktop/code-repos/fillup/src/main.ts)
- Reads initial seed from `?seed=` query param (if present), else resumes `loadActiveGame()` from `localStorage`, else generates a fresh random seed using `settings.defaultSize`.
- Mounts app and registers PWA service worker update listener.

---

## Verification Plan

### Automated Tests (co-located `src/**/*.test.ts`)
Run with `npm run format:check`, `npm test` (`vitest run`), and `npm run build` (`tsc --noEmit && vite build`):
1. **`src/core/prng.test.ts`**:
   - Same seed string always yields identical PRNG sequence.
   - `parseSeedInput` handles valid size-encoded seeds (`7-K9M2PX`), lowercase/whitespace normalization, bare codes with fallback size, and rejects empty/invalid size prefixes.
   - `generateRandomSeed` always produces valid size-prefixed unambiguous codes.
2. **`src/core/daily.test.ts`**:
   - `getDailyDateKey` resolves correct `America/Chicago` calendar day around midnight UTC and across timezones.
   - `getDailyStartIso` returns `-06:00` in CST (e.g. `2026-12-25T00:00:01-06:00`) and `-05:00` in CDT (e.g. `2026-07-04T00:00:01-05:00`), including DST transition dates (`2026-03-08` → `-06:00`, `2026-11-01` → `-05:00`).
   - `getDailyPuzzleInfo` is deterministic for the same day, always produces `size === 7`, and changes between consecutive days.
3. **`src/core/rules.test.ts`**:
   - Standard Aquarium fill physics on rectangular, L-shaped, and arch/U-shaped containers (filling one arm at row `r` fills the other arm at row `r` and all rows `>= r`, leaving rows `< r` empty).
   - Progressive bottom-up pouring works cleanly.
   - Line counting, auto-mark X detection for completed rows/columns (including clue `0`), and `isValidCompletedBoard`.
4. **`src/core/solver.test.ts`**:
   - Encodes the exact **7×7 puzzle from [mockup.png](file:///Users/doug/Desktop/code-repos/fillup/mockup.png)** and verifies the solver finds the exact unique solution.
   - Verifies detection of multiple-solution (ambiguous) and unsatisfiable boards.
   - Verifies `hasConsistentSolution` accepts moves belonging to alternative valid solutions on a multi-solution puzzle and rejects inconsistent moves.
5. **`src/core/generator.test.ts`**:
   - Same seed generates identical puzzles across repeated calls.
   - Different seeds produce distinct puzzles.
   - Smoke-tests multiple seeds across **all sizes 5×5 through 10×10**: every cell belongs to a connected region, row/column clue sums match, stored `solution` satisfies all clues and Aquarium physics, and generation completes quickly.
6. **`src/core/game.test.ts`**:
   - Valid fill increments `moves` and leaves `mistakes` unchanged.
   - Invalid fill (too high) increments **both** `moves` and `mistakes`, leaves board unchanged (auto-revert), and reports `kind: 'mistake'`.
   - Invalid mark X on a water cell increments **both** `moves` and `mistakes`, leaves board unchanged, and reports `kind: 'mistake'`.
   - Unmarking X and auto-X marks do not increment `moves`.
   - Multi-solution puzzle accepts valid moves from alternative solutions without flagging mistakes and recognizes any valid completed board as solved.
   - Re-loading a saved active game restores board state, moves, and mistakes accurately.

### Manual Verification
1. Run `npm run dev` and inspect on both desktop viewport and mobile viewport (375×667):
   - Verify no instruction banner appears on the main screen; verify `?` modal explains rules clearly.
   - Verify container borders, internal dashed lines, spouts, and water fill animation align cleanly across all sizes (5×5 to 10×10).
   - Verify Fill / Mark X toggle, right-click opposite action on desktop, keyboard navigation, and optional double-tap setting.
   - Test mistakes: mark a water cell as X → flashes red, mistakes counter +1, reverts; fill a container too high → flashes red, mistakes counter +1, reverts; confirm game continues indefinitely past 3+ mistakes.
   - Test seeds: copy seed, open `?seed=...` in a fresh tab / incognito, confirm exact same puzzle loads.
   - Complete a puzzle → verify Victory modal records moves/mistakes → verify History modal shows the entry and persists after page reload.
2. Run `npm run build && npm run preview` and verify production bundle + PWA manifest + service worker registration succeed cleanly with relative paths (`./`).
