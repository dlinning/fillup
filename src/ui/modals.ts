import { parseSeedInput } from "../core/prng";
import {
	GRID_SIZES,
	type CompletionRecord,
	type DailyRecord,
	type GameSettings,
	type GridSize,
	type ThemePreference,
} from "../core/types";
import {
	computeDailyStreak,
	getAggregateStats,
	listDailyScores,
	loadHistory,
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

export function openSeedModal(opts: SeedModalOptions): void {
	const dialog = createDialog("Puzzle Seed", "modal-seed");
	const body = dialog.querySelector(".modal-body")!;
	const shareUrl = `${window.location.origin}${window.location.pathname}?seed=${encodeURIComponent(opts.currentSeed)}`;

	body.innerHTML = `
		<div class="modal-section">
			<div class="field-label">Current Seed</div>
			<div class="seed-display-row">
				<code class="seed-code-box">${escapeHtml(opts.currentSeed)}</code>
				<button type="button" class="btn" data-action="copy-seed">${icons.copy}<span>Copy</span></button>
				<button type="button" class="btn" data-action="copy-url">${icons.share}<span>Share URL</span></button>
			</div>
		</div>
		<form class="modal-section seed-form" novalidate>
			<label class="field-label" for="seed-input">Load a Seed</label>
			<div class="seed-input-row">
				<input id="seed-input" type="text" class="text-input" placeholder="e.g. 7-K9M2PX" autocomplete="off" spellcheck="false" />
				<button type="submit" class="btn btn-primary">Load</button>
			</div>
			<p class="form-error" role="alert" hidden></p>
		</form>
		<div class="modal-section">
			<div class="field-label">New Random Puzzle</div>
			<div class="size-pills">
				${GRID_SIZES.map(
					(s) =>
						`<button type="button" class="size-pill${s === opts.currentSize ? " is-active" : ""}" data-random-size="${s}">${s}×${s}</button>`
				).join("")}
			</div>
		</div>
	`;

	body
		.querySelector('[data-action="copy-seed"]')
		?.addEventListener("click", () =>
			opts.onCopyText(opts.currentSeed, "Seed copied")
		);
	body
		.querySelector('[data-action="copy-url"]')
		?.addEventListener("click", () =>
			opts.onCopyText(shareUrl, "Share URL copied")
		);

	const form = body.querySelector<HTMLFormElement>(".seed-form")!;
	const input = body.querySelector<HTMLInputElement>("#seed-input")!;
	const errEl = body.querySelector<HTMLParagraphElement>(".form-error")!;

	form.addEventListener("submit", (e) => {
		e.preventDefault();
		try {
			const parsed = parseSeedInput(input.value, opts.currentSize);
			errEl.hidden = true;
			dialog.close();
			opts.onLoadSeed(parsed.seed);
		} catch (err) {
			let msg = "Invalid seed.";
			if (err instanceof Error) {
				msg = err.message;
			}
			errEl.textContent = msg;
			errEl.hidden = false;
		}
	});

	body
		.querySelectorAll<HTMLButtonElement>("[data-random-size]")
		.forEach((btn) => {
			btn.addEventListener("click", () => {
				const size = Number(btn.dataset.randomSize) as GridSize;
				dialog.close();
				opts.onRandomSeed(size);
			});
		});

	dialog.showModal();
}

export interface HistoryModalOptions {
	todayKey: string;
	onReplaySeed: (seed: string) => void;
}

export function openHistoryModal(opts: HistoryModalOptions): void {
	const dialog = createDialog("History & Scores", "modal-history");
	const body = dialog.querySelector(".modal-body")!;
	const dailyScores = listDailyScores();
	const streak = computeDailyStreak(opts.todayKey);
	const stats = getAggregateStats();
	const history = loadHistory().filter((r) => !r.isDaily);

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

	const renderFreeRow = (r: CompletionRecord): string => `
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

	let dailyListHtml = `<p class="empty-note">No daily scores yet. Complete today's 7×7 Daily Puzzle to log your first score.</p>`;
	if (dailyScores.length > 0) {
		dailyListHtml = dailyScores.map(renderDailyRow).join("");
	}

	let freeListHtml = `<p class="empty-note">No free-play puzzles completed yet.</p>`;
	if (history.length > 0) {
		freeListHtml = history.slice(0, 50).map(renderFreeRow).join("");
	}

	body.innerHTML = `
		<div class="tabs" role="tablist">
			<button type="button" class="tab is-active" role="tab" aria-selected="true" data-tab="daily">Daily Scores</button>
			<button type="button" class="tab" role="tab" aria-selected="false" data-tab="free">Free Play</button>
		</div>
		<div class="tab-panel" data-panel="daily">
			<div class="stats-grid">
				<div class="stat-box"><div class="stat-value">${dailyScores.length}</div><div class="stat-label">Completed</div></div>
				<div class="stat-box"><div class="stat-value">${streak}</div><div class="stat-label">Day Streak</div></div>
			</div>
			<div class="history-list">
				${dailyListHtml}
			</div>
		</div>
		<div class="tab-panel" data-panel="free" hidden>
			<div class="stats-grid">
				<div class="stat-box"><div class="stat-value">${stats.totalPlayed}</div><div class="stat-label">Solved</div></div>
				<div class="stat-box"><div class="stat-value">${stats.perfectWins}</div><div class="stat-label">0 Mistakes</div></div>
				<div class="stat-box"><div class="stat-value">${stats.avgMoves}</div><div class="stat-label">Avg Moves</div></div>
			</div>
			<div class="history-list">
				${freeListHtml}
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
			<div class="field-label">Default Grid Size</div>
			<div class="size-pills">
				${GRID_SIZES.map(
					(s) =>
						`<button type="button" class="size-pill${s === current.defaultSize ? " is-active" : ""}" data-default-size="${s}">${s}×${s}</button>`
				).join("")}
			</div>
		</div>
		<label class="toggle-row">
			<div>
				<strong>Auto-mark X</strong>
				<p>Mark remaining cells when a row or column hits its number.</p>
			</div>
			<input type="checkbox" id="opt-automark" ${current.autoMarkCompleted ? "checked" : ""} />
		</label>
		<div class="modal-actions">
			<button type="button" class="btn btn-danger" id="btn-clear-history">Clear Free-Play History</button>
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

export interface VictoryModalOptions {
	isDaily: boolean;
	dateKey?: string;
	seed: string;
	size: number;
	moves: number;
	mistakes: number;
	best?: CompletionRecord;
	onShare: () => void;
	onNewRandom: () => void;
}

export function openVictoryModal(opts: VictoryModalOptions): void {
	let title = "Puzzle Solved!";
	if (opts.isDaily) {
		title = "Daily Complete!";
	}
	const dialog = createDialog(title, "modal-victory");
	const body = dialog.querySelector(".modal-body")!;

	let badge = `Free Play · ${opts.seed}`;
	if (opts.isDaily) {
		badge = `Daily · ${opts.dateKey ?? ""}`;
	}

	let subNote = "";
	if (opts.isDaily) {
		subNote = `<p class="victory-note">Daily Score recorded. Come back tomorrow at 12:00:01 AM Central for a new puzzle.</p>`;
	} else if (opts.best) {
		subNote = `<p class="victory-note">Personal best for this seed: ${opts.best.moves} moves, ${opts.best.mistakes} mistakes.</p>`;
	}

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
			<button type="button" class="btn btn-primary" data-action="new">${icons.shuffle}<span>New Puzzle</span></button>
		</div>
	`;

	body
		.querySelector('[data-action="share"]')
		?.addEventListener("click", () => opts.onShare());
	body.querySelector('[data-action="new"]')?.addEventListener("click", () => {
		dialog.close();
		opts.onNewRandom();
	});

	dialog.showModal();
}
