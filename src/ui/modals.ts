import { formatTimeUntilNextDaily } from "../core/daily";
import {
	GRID_SIZES,
	type CompletionRecord,
	type DailyRecord,
	type GameSettings,
	type GridSize,
	type PlayMode,
	type ThemePreference,
} from "../core/types";
import {
	computeDailyStreak,
	getStatsForRecords,
	listDailyScores,
	listLevelHistory,
	listRandomHistory,
} from "../storage/localStore";
import { icons } from "./icons";

function createDialog(
	title: string,
	className: string = ""
): HTMLDialogElement {
	const dialog = document.createElement("dialog");
	dialog.className = `modal ${className}`.trim();
	dialog.innerHTML = `
		<div class="modal-header">
			<h2 class="modal-title">${title}</h2>
			<button type="button" class="icon-btn modal-close" aria-label="Close">
				${icons.close}
			</button>
		</div>
		<div class="modal-body"></div>
	`;

	const closeBtn = dialog.querySelector<HTMLButtonElement>(".modal-close")!;
	closeBtn.addEventListener("click", () => dialog.close());
	dialog.addEventListener("click", (e) => {
		if (e.target === dialog) {
			dialog.close();
		}
	});
	dialog.addEventListener("close", () => dialog.remove());

	document.body.appendChild(dialog);
	return dialog;
}

function escapeHtml(text: string): string {
	const div = document.createElement("div");
	div.textContent = text;
	return div.innerHTML;
}

export function openHowToPlayModal(): void {
	const dialog = createDialog("How to Play", "modal-help");
	const body = dialog.querySelector(".modal-body")!;
	body.innerHTML = `
		<div class="help-rules">
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<rect x="8" y="10" width="48" height="44" rx="10" fill="#f1faee" stroke="#1d3557" stroke-width="3"/>
						<path d="M10 34 H54 V44 A8 8 0 0 1 46 52 H18 A8 8 0 0 1 10 44 Z" fill="#457b9d"/>
						<line x1="10" y1="32" x2="54" y2="32" stroke="#1d3557" stroke-width="2" stroke-dasharray="4 4" opacity="0.35"/>
						<text x="32" y="25" text-anchor="middle" font-size="12" font-weight="700" fill="#1d3557">2</text>
					</svg>
				</div>
				<div>
					<strong>Match the numbers</strong>
					<p>Each row and column number tells how many cells in that line must be filled with water.</p>
				</div>
			</div>
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<path d="M10 14 Q10 10 14 10 H24 Q28 10 28 14 V34 H36 V14 Q36 10 40 10 H50 Q54 10 54 14 V50 Q54 54 50 54 H14 Q10 54 10 50 Z" fill="#f1faee" stroke="#1d3557" stroke-width="3"/>
						<path d="M12 36 H52 V50 Q52 52 50 52 H14 Q12 52 12 50 Z" fill="#457b9d"/>
					</svg>
				</div>
				<div>
					<strong>Water settles flat</strong>
					<p>Filling a cell pours water into every cell of that container at the same row and below — even across connected arms.</p>
				</div>
			</div>
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<rect x="10" y="10" width="44" height="44" rx="10" fill="#f1faee" stroke="#1d3557" stroke-width="3"/>
						<line x1="22" y1="22" x2="42" y2="42" stroke="#457b9d" stroke-width="4" stroke-linecap="round"/>
						<line x1="42" y1="22" x2="22" y2="42" stroke="#457b9d" stroke-width="4" stroke-linecap="round"/>
					</svg>
				</div>
				<div>
					<strong>Mark X &amp; Fill</strong>
					<p>Click or tap once to mark <strong>X</strong>, drag to mark multiple cells with <strong>X</strong>, and double-click or double-tap to pour water.</p>
				</div>
			</div>
		</div>
	`;
	dialog.showModal();
}

export interface SeedModalOptions {
	currentSeed: string;
	currentSize: GridSize;
	onLoadSeed: (seed: string) => void;
	onRandomSeed: (size: GridSize) => void;
	onCopyText: (text: string, label: string) => void;
}

export interface HistoryModalOptions {
	todayKey: string;
	currentLevel: number;
	onReplaySeed: (seed: string) => void;
}

export function openHistoryModal(opts: HistoryModalOptions): void {
	const dialog = createDialog("History & Scores", "modal-history");
	const body = dialog.querySelector(".modal-body")!;
	const dailyScores = listDailyScores();
	const streak = computeDailyStreak(opts.todayKey);
	const levelHistory = listLevelHistory();
	const levelStats = getStatsForRecords(levelHistory);
	const randomHistory = listRandomHistory();
	const randomStats = getStatsForRecords(randomHistory);

	const renderDailyRow = (r: DailyRecord): string => `
		<div class="history-row">
			<div>
				<div class="history-primary">${escapeHtml(r.dateKey)}</div>
				<div class="history-sub">${escapeHtml(r.seed)}</div>
			</div>
			<div class="history-metrics">
				<span>${r.moves} moves</span>
				<span class="${r.mistakes === 0 ? "metric-perfect" : "metric-mistake"}">${r.mistakes} ${r.mistakes === 1 ? "mistake" : "mistakes"}</span>
			</div>
		</div>
	`;

	const renderLevelRow = (r: CompletionRecord): string => `
		<div class="history-row">
			<div>
				<div class="history-primary">Level ${r.level ?? "?"}</div>
				<div class="history-sub">${r.size}×${r.size} · ${new Date(r.completedAt).toLocaleDateString()}</div>
			</div>
			<div class="history-metrics">
				<span>${r.moves} moves</span>
				<span class="${r.mistakes === 0 ? "metric-perfect" : "metric-mistake"}">${r.mistakes} ${r.mistakes === 1 ? "mistake" : "mistakes"}</span>
			</div>
		</div>
	`;

	const renderRandomRow = (r: CompletionRecord): string => `
		<button type="button" class="history-row history-row-btn" data-replay-seed="${escapeHtml(r.seed)}">
			<div>
				<div class="history-primary">${escapeHtml(r.seed)}</div>
				<div class="history-sub">${r.size}×${r.size} · ${new Date(r.completedAt).toLocaleDateString()}</div>
			</div>
			<div class="history-metrics">
				<span>${r.moves} moves</span>
				<span class="${r.mistakes === 0 ? "metric-perfect" : "metric-mistake"}">${r.mistakes} ${r.mistakes === 1 ? "mistake" : "mistakes"}</span>
			</div>
		</button>
	`;

	let dailyListHtml = `<p class="empty-note">No daily scores yet. Complete today's Daily Puzzle to log your first score.</p>`;
	if (dailyScores.length > 0) {
		dailyListHtml = dailyScores.map(renderDailyRow).join("");
	}

	let levelListHtml = `<p class="empty-note">No levels completed yet.</p>`;
	if (levelHistory.length > 0) {
		levelListHtml = levelHistory.slice(0, 50).map(renderLevelRow).join("");
	}

	let randomListHtml = `<p class="empty-note">No random puzzles completed yet.</p>`;
	if (randomHistory.length > 0) {
		randomListHtml = randomHistory.slice(0, 50).map(renderRandomRow).join("");
	}

	body.innerHTML = `
		<div class="tabs" role="tablist">
			<button type="button" class="tab is-active" role="tab" aria-selected="true" data-tab="levels">Levels</button>
			<button type="button" class="tab" role="tab" aria-selected="false" data-tab="daily">Daily</button>
			<button type="button" class="tab" role="tab" aria-selected="false" data-tab="random">Random</button>
		</div>
		<div class="tab-panel" data-panel="levels">
			<div class="stats-grid">
				<div class="stat-box"><div class="stat-value">${levelStats.totalPlayed}</div><div class="stat-label">Completed</div></div>
				<div class="stat-box"><div class="stat-value">${opts.currentLevel}</div><div class="stat-label">Current Level</div></div>
				<div class="stat-box"><div class="stat-value">${levelStats.avgMoves}</div><div class="stat-label">Avg Moves</div></div>
			</div>
			<div class="history-list">
				${levelListHtml}
			</div>
		</div>
		<div class="tab-panel" data-panel="daily" hidden>
			<div class="stats-grid">
				<div class="stat-box"><div class="stat-value">${dailyScores.length}</div><div class="stat-label">Completed</div></div>
				<div class="stat-box"><div class="stat-value">${streak}</div><div class="stat-label">Day Streak</div></div>
			</div>
			<div class="history-list">
				${dailyListHtml}
			</div>
		</div>
		<div class="tab-panel" data-panel="random" hidden>
			<div class="stats-grid">
				<div class="stat-box"><div class="stat-value">${randomStats.totalPlayed}</div><div class="stat-label">Solved</div></div>
				<div class="stat-box"><div class="stat-value">${randomStats.perfectWins}</div><div class="stat-label">0 Mistakes</div></div>
				<div class="stat-box"><div class="stat-value">${randomStats.avgMoves}</div><div class="stat-label">Avg Moves</div></div>
			</div>
			<div class="history-list">
				${randomListHtml}
			</div>
		</div>
	`;

	const tabs = body.querySelectorAll<HTMLButtonElement>(".tab");
	const panels = body.querySelectorAll<HTMLElement>(".tab-panel");
	tabs.forEach((tab) => {
		tab.addEventListener("click", () => {
			const target = tab.dataset.tab;
			tabs.forEach((t) => {
				const active = t.dataset.tab === target;
				t.classList.toggle("is-active", active);
				t.setAttribute("aria-selected", String(active));
			});
			panels.forEach((p) => {
				p.hidden = p.dataset.panel !== target;
			});
		});
	});

	body
		.querySelectorAll<HTMLButtonElement>("[data-replay-seed]")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				const seed = btn.dataset.replaySeed;
				if (!seed) {
					return;
				}
				dialog.close();
				opts.onReplaySeed(seed);
			});
		});

	dialog.showModal();
}

export interface SettingsModalOptions {
	settings: GameSettings;
	resolvedTheme: ThemePreference;
	onChange: (next: GameSettings) => void;
	onClearHistory: () => void;
}

export function openSettingsModal(opts: SettingsModalOptions): void {
	const dialog = createDialog("Settings", "modal-settings");
	const body = dialog.querySelector(".modal-body")!;
	const current: GameSettings = { ...opts.settings };
	const activeTheme: ThemePreference = current.theme ?? opts.resolvedTheme;

	body.innerHTML = `
		<div class="modal-section">
			<div class="field-label">Theme</div>
			<div class="theme-pills">
				<button type="button" class="size-pill${activeTheme === "light" ? " is-active" : ""}" data-theme-choice="light">Light</button>
				<button type="button" class="size-pill${activeTheme === "dark" ? " is-active" : ""}" data-theme-choice="dark">Dark</button>
			</div>
		</div>
		<div class="modal-section">
			<div class="field-label">Random Puzzle Size</div>
			<div class="size-pills">
				${GRID_SIZES.map(
					(s) =>
						`<button type="button" class="size-pill${s === current.defaultSize ? " is-active" : ""}" data-default-size="${s}">${s}×${s}</button>`
				).join("")}
			</div>
		</div>
		<label class="toggle-row">
			<div>
				<strong>Auto-X Remaining</strong>
				<p>Mark remaining cells when a row or column hits its target number.</p>
			</div>
			<input type="checkbox" id="opt-automark" ${current.autoMarkCompleted ? "checked" : ""} />
		</label>
		<div class="modal-actions">
			<button type="button" class="btn btn-danger" id="btn-clear-history">Clear Puzzle History</button>
		</div>
	`;

	body
		.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				const theme = btn.dataset.themeChoice as ThemePreference;
				current.theme = theme;
				body
					.querySelectorAll<HTMLButtonElement>("[data-theme-choice]")
					.forEach((el) =>
						el.classList.toggle("is-active", el.dataset.themeChoice === theme)
					);
				opts.onChange({ ...current });
			});
		});

	body
		.querySelectorAll<HTMLButtonElement>("[data-default-size]")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				const size = Number(btn.dataset.defaultSize) as GridSize;
				current.defaultSize = size;
				body
					.querySelectorAll<HTMLButtonElement>("[data-default-size]")
					.forEach((el) =>
						el.classList.toggle(
							"is-active",
							Number(el.dataset.defaultSize) === size
						)
					);
				opts.onChange({ ...current });
			});
		});

	body
		.querySelector<HTMLInputElement>("#opt-automark")
		?.addEventListener("change", (e) => {
			current.autoMarkCompleted = (e.target as HTMLInputElement).checked;
			opts.onChange({ ...current });
		});

	const clearBtn = body.querySelector<HTMLButtonElement>("#btn-clear-history")!;
	let armed = false;
	clearBtn.addEventListener("click", () => {
		if (!armed) {
			armed = true;
			clearBtn.textContent = "Click again to confirm";
			return;
		}
		opts.onClearHistory();
		clearBtn.textContent = "History cleared";
		clearBtn.disabled = true;
	});

	dialog.showModal();
}

export interface RandomPuzzleModalOptions {
	initialSize: GridSize;
	onStart: (size: GridSize) => void;
}

export function openRandomPuzzleModal(opts: RandomPuzzleModalOptions): void {
	const dialog = createDialog("Random Puzzle", "modal-random");
	const body = dialog.querySelector(".modal-body")!;
	let selectedSize: GridSize = opts.initialSize;

	body.innerHTML = `
		<div class="modal-section">
			<div class="field-label">Puzzle Size</div>
			<div class="size-pills">
				${GRID_SIZES.map(
					(s) =>
						`<button type="button" class="size-pill${s === selectedSize ? " is-active" : ""}" data-random-size="${s}">${s}×${s}</button>`
				).join("")}
			</div>
		</div>
		<div class="modal-actions">
			<button type="button" class="btn btn-primary" data-action="start">${icons.shuffle}<span>Start Puzzle</span></button>
			<button type="button" class="btn" data-action="cancel">Cancel</button>
		</div>
	`;

	body
		.querySelectorAll<HTMLButtonElement>("[data-random-size]")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				selectedSize = Number(btn.dataset.randomSize) as GridSize;
				body
					.querySelectorAll<HTMLButtonElement>("[data-random-size]")
					.forEach((el) =>
						el.classList.toggle(
							"is-active",
							Number(el.dataset.randomSize) === selectedSize
						)
					);
			});
		});

	body
		.querySelector('[data-action="cancel"]')
		?.addEventListener("click", () => dialog.close());
	body.querySelector('[data-action="start"]')?.addEventListener("click", () => {
		dialog.close();
		opts.onStart(selectedSize);
	});

	dialog.showModal();
}

export interface ConfirmNewPuzzleModalOptions {
	title?: string;
	message?: string;
	confirmLabel?: string;
	onConfirm: () => void;
}

export function openConfirmNewPuzzleModal(
	opts: ConfirmNewPuzzleModalOptions
): void {
	const dialog = createDialog(
		opts.title ?? "Start a new puzzle?",
		"modal-confirm"
	);
	const body = dialog.querySelector(".modal-body")!;
	body.innerHTML = `
		<p class="confirm-message">${escapeHtml(opts.message ?? "You won't be able to come back to this one.")}</p>
		<div class="modal-actions">
			<button type="button" class="btn btn-primary" data-action="confirm">${escapeHtml(opts.confirmLabel ?? "New Puzzle")}</button>
			<button type="button" class="btn" data-action="cancel">Cancel</button>
		</div>
	`;

	body
		.querySelector('[data-action="cancel"]')
		?.addEventListener("click", () => dialog.close());
	body
		.querySelector('[data-action="confirm"]')
		?.addEventListener("click", () => {
			dialog.close();
			opts.onConfirm();
		});

	dialog.showModal();
}

export interface VictoryModalOptions {
	mode: PlayMode;
	level?: number;
	dateKey?: string;
	seed: string;
	size: number;
	moves: number;
	mistakes: number;
	best?: CompletionRecord;
	onShare: () => void;
	onPrimaryAction: () => void;
}

export function openVictoryModal(opts: VictoryModalOptions): void {
	let title = "Puzzle Solved!";
	if (opts.mode === "daily") {
		title = "Daily Complete!";
	} else if (opts.mode === "levels") {
		title = `Level ${opts.level ?? ""} Complete!`.trim();
	}
	const dialog = createDialog(title, "modal-victory");
	const body = dialog.querySelector(".modal-body")!;

	let badge = `Random · ${opts.seed}`;
	if (opts.mode === "daily") {
		badge = `Daily · ${opts.dateKey ?? ""}`;
	} else if (opts.mode === "levels") {
		badge = `Level ${opts.level ?? ""}`;
	}

	let subNote = "";
	if (opts.mode === "daily") {
		subNote = `<p class="victory-note">New Daily Puzzle in ${formatTimeUntilNextDaily()}</p>`;
	}

	const primaryLabel = opts.mode === "random" ? "New Puzzle" : "Next Level";
	const primaryIcon = opts.mode === "random" ? icons.shuffle : icons.arrowRight;

	body.innerHTML = `
		<div class="victory-badge">${escapeHtml(badge)}</div>
		<div class="stats-grid">
			<div class="stat-box"><div class="stat-value">${opts.size}×${opts.size}</div><div class="stat-label">Size</div></div>
			<div class="stat-box"><div class="stat-value">${opts.moves}</div><div class="stat-label">Moves</div></div>
			<div class="stat-box"><div class="stat-value">${opts.mistakes}</div><div class="stat-label">Mistakes</div></div>
		</div>
		${subNote}
		<div class="modal-actions">
			<button type="button" class="btn" data-action="share">${icons.share}<span>Copy Result</span></button>
			<button type="button" class="btn btn-primary" data-action="new">${primaryIcon}<span>${primaryLabel}</span></button>
		</div>
	`;

	body
		.querySelector('[data-action="share"]')
		?.addEventListener("click", () => opts.onShare());
	body.querySelector('[data-action="new"]')?.addEventListener("click", () => {
		dialog.close();
		opts.onPrimaryAction();
	});

	dialog.showModal();
}
