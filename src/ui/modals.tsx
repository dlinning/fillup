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

export function openDialog(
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
