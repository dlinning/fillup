import { render, type ComponentChildren } from "preact";
import { useState } from "preact/hooks";
import { formatTimeUntilNextDaily } from "../core/daily";
import { isPerfectGame } from "../core/game";
import {
	GRID_SIZES,
	type DailyRecord,
	type GameSettings,
	type GridSize,
	type PlayMode,
	type ThemePreference,
} from "../core/types";
import {
	computeDailyStreak,
	listDailyScores,
	loadLifetimeLevelStats,
} from "../storage/localStore";
import { Icon } from "./Icon";

function openDialog(
	title: string,
	className: string,
	renderContent: (close: () => void) => ComponentChildren
): void {
	const dialog = document.createElement("dialog");
	dialog.className = `modal ${className}`.trim();

	const close = () => dialog.close();
	dialog.addEventListener("click", (e) => {
		if (e.target === dialog) {
			close();
		}
	});
	dialog.addEventListener("close", () => {
		render(null, dialog);
		dialog.remove();
	});

	render(
		<>
			<div class="modal-header">
				<h2 class="modal-title">{title}</h2>
				<button
					type="button"
					class="icon-btn modal-close"
					aria-label="Close"
					onClick={close}
				>
					<Icon name="close" />
				</button>
			</div>
			<div class="modal-body">{renderContent(close)}</div>
		</>,
		dialog
	);

	document.body.appendChild(dialog);
	dialog.showModal();
}

function HowToPlayBody() {
	return (
		<div class="help-rules">
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<rect
							x="8"
							y="10"
							width="48"
							height="44"
							rx="10"
							fill="#f1faee"
							stroke="#1d3557"
							stroke-width="3"
						/>
						<path
							d="M10 34 H54 V44 A8 8 0 0 1 46 52 H18 A8 8 0 0 1 10 44 Z"
							fill="#457b9d"
						/>
						<line
							x1="10"
							y1="32"
							x2="54"
							y2="32"
							stroke="#1d3557"
							stroke-width="2"
							stroke-dasharray="4 4"
							opacity="0.35"
						/>
						<text
							x="32"
							y="25"
							text-anchor="middle"
							font-size="12"
							font-weight="700"
							fill="#1d3557"
						>
							2
						</text>
					</svg>
				</div>
				<div>
					<strong>Match the numbers</strong>
					<p>
						Each row and column number tells how many cells in that line must be
						filled with water.
					</p>
				</div>
			</div>
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<path
							d="M10 14 Q10 10 14 10 H24 Q28 10 28 14 V34 H36 V14 Q36 10 40 10 H50 Q54 10 54 14 V50 Q54 54 50 54 H14 Q10 54 10 50 Z"
							fill="#f1faee"
							stroke="#1d3557"
							stroke-width="3"
						/>
						<path
							d="M12 36 H52 V50 Q52 52 50 52 H14 Q12 52 12 50 Z"
							fill="#457b9d"
						/>
					</svg>
				</div>
				<div>
					<strong>Water settles flat</strong>
					<p>
						Filling a cell pours water into every cell of that container at the
						same row and below — even across connected arms.
					</p>
				</div>
			</div>
			<div class="help-item">
				<div class="help-visual" aria-hidden="true">
					<svg viewBox="0 0 64 64" width="44" height="44">
						<rect
							x="10"
							y="10"
							width="44"
							height="44"
							rx="10"
							fill="#f1faee"
							stroke="#1d3557"
							stroke-width="3"
						/>
						<line
							x1="22"
							y1="22"
							x2="42"
							y2="42"
							stroke="#457b9d"
							stroke-width="4"
							stroke-linecap="round"
						/>
						<line
							x1="42"
							y1="22"
							x2="22"
							y2="42"
							stroke="#457b9d"
							stroke-width="4"
							stroke-linecap="round"
						/>
					</svg>
				</div>
				<div>
					<strong>Mark X &amp; Fill</strong>
					<p>
						Click or tap once to mark <strong>X</strong>, drag to mark multiple
						cells with <strong>X</strong>, and double-click or double-tap to
						pour water.
					</p>
				</div>
			</div>
		</div>
	);
}

export function openHowToPlayModal(): void {
	openDialog("How to Play", "modal-help", () => <HowToPlayBody />);
}

export interface HistoryModalOptions {
	todayKey: string;
}

function DailyHistoryRow({ record }: { record: DailyRecord }) {
	const mistakeLabel = record.mistakes === 1 ? "mistake" : "mistakes";
	return (
		<div class="history-row">
			<div>
				<div class="history-primary" title={record.seed}>
					{record.dateKey}
				</div>
			</div>
			<div class="history-metrics">
				<span>{record.moves} moves,</span>
				{record.mistakes > 0 && (
					<span class="metric-mistake">
						{record.mistakes} {mistakeLabel}
					</span>
				)}
			</div>
		</div>
	);
}

export function openHistoryModal(opts: HistoryModalOptions): void {
	const dailyScores = listDailyScores();
	const streak = computeDailyStreak(opts.todayKey);
	const levelStats = loadLifetimeLevelStats();

	let accuracyPct = "-";
	if (levelStats.totalMoves > 0) {
		let accuracyNum =
			(Math.max(0, levelStats.totalMoves - levelStats.totalMistakes) /
				levelStats.totalMoves) *
			100;
		accuracyPct = `${accuracyNum.toFixed(1)}%`;
	}

	let perfectPct = "-";
	if (levelStats.gamesPlayed > 0) {
		perfectPct = `${Math.round((levelStats.perfectGames / levelStats.gamesPlayed) * 100)}%`;
	}

	openDialog("Play Stats", "modal-history", () => (
		<>
			<div class="stats-grid">
				<div class="stat-box">
					<div class="stat-value">{accuracyPct}</div>
					<div class="stat-label">Accuracy</div>
					<span class="stat-sublabel">
						<span class="metric-perfect">
							{levelStats.totalMoves ?? 0} moves
						</span>
						,{" "}
						<span class="metric-mistake">
							{levelStats.totalMistakes ?? 0} mistakes
						</span>
					</span>
				</div>
				<div class="stat-box">
					<div class="stat-value">{perfectPct}</div>
					<div class="stat-label">Perfect Games</div>
				</div>
			</div>

			<div class="stats-grid">
				<div class="stat-box">
					<div class="stat-value">{dailyScores.length}</div>
					<div class="stat-label">Daily Solves</div>
				</div>
				<div class="stat-box">
					<div class="stat-value">{streak}</div>
					<div class="stat-label">Day Streak</div>
				</div>
			</div>

			<div class="history-list">
				{dailyScores.length === 0 ? (
					<p class="empty-note">
						No daily scores yet. Complete today's Daily Puzzle to log your first
						score.
					</p>
				) : (
					dailyScores.map((r) => <DailyHistoryRow key={r.dateKey} record={r} />)
				)}
			</div>
		</>
	));
}

export interface SettingsModalOptions {
	settings: GameSettings;
	resolvedTheme: ThemePreference;
	onChange: (next: GameSettings) => void;
}

function SettingsBody({
	settings,
	resolvedTheme,
	onChange,
}: SettingsModalOptions) {
	const [current, setCurrent] = useState<GameSettings>({ ...settings });
	const activeTheme: ThemePreference = current.theme ?? resolvedTheme;

	const update = (patch: Partial<GameSettings>) => {
		const next = { ...current, ...patch };
		setCurrent(next);
		onChange(next);
	};

	return (
		<>
			<div class="modal-section">
				<div class="field-label">Theme</div>
				<div class="theme-pills">
					{(["light", "dark"] as const).map((theme) => (
						<button
							key={theme}
							type="button"
							class={`size-pill${activeTheme === theme ? " is-active" : ""}`}
							onClick={() => update({ theme })}
						>
							{theme === "light" ? "Light" : "Dark"}
						</button>
					))}
				</div>
			</div>
			<div class="modal-section">
				<div class="field-label">Random Puzzle Size</div>
				<div class="size-pills">
					{GRID_SIZES.map((s) => (
						<button
							key={s}
							type="button"
							class={`size-pill${s === current.defaultSize ? " is-active" : ""}`}
							onClick={() => update({ defaultSize: s })}
						>
							{s}×{s}
						</button>
					))}
				</div>
			</div>
			<label class="toggle-row">
				<div>
					<strong>Auto-X Remaining Cells</strong>
					<p>
						Mark remaining cells when a row or column hits its target number.
					</p>
				</div>
				<input
					type="checkbox"
					checked={current.autoMarkCompleted}
					onChange={(e) =>
						update({ autoMarkCompleted: e.currentTarget.checked })
					}
				/>
			</label>
		</>
	);
}

export function openSettingsModal(opts: SettingsModalOptions): void {
	openDialog("Settings", "modal-settings", () => <SettingsBody {...opts} />);
}

export interface RandomPuzzleModalOptions {
	initialSize: GridSize;
	onStart: (size: GridSize) => void;
}

function RandomPuzzleBody({
	initialSize,
	onStart,
	close,
}: RandomPuzzleModalOptions & { close: () => void }) {
	const [selectedSize, setSelectedSize] = useState<GridSize>(initialSize);

	return (
		<>
			<div class="modal-section">
				<div class="field-label">Puzzle Size</div>
				<div class="size-pills">
					{GRID_SIZES.map((s) => (
						<button
							key={s}
							type="button"
							class={`size-pill${s === selectedSize ? " is-active" : ""}`}
							onClick={() => setSelectedSize(s)}
						>
							{s}×{s}
						</button>
					))}
				</div>
			</div>
			<div class="modal-actions">
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						onStart(selectedSize);
					}}
				>
					<Icon name="shuffle" />
					<span>Start Puzzle</span>
				</button>
				<button type="button" class="btn" onClick={close}>
					Cancel
				</button>
			</div>
		</>
	);
}

export function openRandomPuzzleModal(opts: RandomPuzzleModalOptions): void {
	openDialog("Random Puzzle", "modal-random", (close) => (
		<RandomPuzzleBody {...opts} close={close} />
	));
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
	openDialog(opts.title ?? "Start a new puzzle?", "modal-confirm", (close) => (
		<>
			<p class="confirm-message">
				{opts.message ?? "You won't be able to come back to this one."}
			</p>
			<div class="modal-actions">
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						opts.onConfirm();
					}}
				>
					{opts.confirmLabel ?? "New Puzzle"}
				</button>
				<button type="button" class="btn" onClick={close}>
					Cancel
				</button>
			</div>
		</>
	));
}

export interface VictoryModalOptions {
	mode: PlayMode;
	level?: number;
	dateKey?: string;
	seed: string;
	size: number;
	moves: number;
	perfectMoves: number;
	mistakes: number;
	onShare?: () => void;
	onPrimaryAction: () => void;
}

export function openVictoryModal(opts: VictoryModalOptions): void {
	let title = "Puzzle Solved!";
	if (opts.mode === "daily") {
		title = "Daily Complete!";
	} else if (opts.mode === "levels") {
		title = `Level ${opts.level ?? ""} Complete!`.trim();
	}

	let badge = `Random · ${opts.seed}`;
	if (opts.mode === "daily") {
		badge = `Daily · ${opts.dateKey ?? ""}`;
	} else if (opts.mode === "levels") {
		badge = `Level ${opts.level ?? ""}`;
	}

	const primaryLabel = opts.mode === "random" ? "New Puzzle" : "Next Level";
	const primaryIcon = opts.mode === "random" ? "shuffle" : "arrowRight";
	const isPerfect = isPerfectGame(opts.moves, opts.perfectMoves);

	openDialog(title, "modal-victory", (close) => (
		<>
			<div class="victory-badge">{badge}</div>
			<div class="stats-grid">
				<div class="stat-box">
					<div class="stat-value">
						{opts.size}×{opts.size}
					</div>
					<div class="stat-label">Size</div>
				</div>
				<div class="stat-box">
					<div class="stat-value">
						<span class={isPerfect ? "is-perfect" : ""}>{opts.moves}</span>
						<span class="moves-perfect">/{opts.perfectMoves}</span>
					</div>
					<div class="stat-label">Moves</div>
				</div>
				<div class="stat-box">
					<div class="stat-value">{opts.mistakes}</div>
					<div class="stat-label">Mistakes</div>
				</div>
			</div>
			{isPerfect && <p class="victory-perfect">Perfect Game!</p>}
			{opts.mode === "daily" && (
				<p class="victory-note">
					New Daily Puzzle in {formatTimeUntilNextDaily()}
				</p>
			)}
			<div class="modal-actions">
				{opts.mode === "daily" && opts.onShare && (
					<button type="button" class="btn" onClick={() => opts.onShare!()}>
						<Icon name="share" />
						<span>Share Result</span>
					</button>
				)}
				<button
					type="button"
					class="btn btn-primary"
					onClick={() => {
						close();
						opts.onPrimaryAction();
					}}
				>
					<Icon name={primaryIcon} />
					<span>{primaryLabel}</span>
				</button>
			</div>
		</>
	));
}
