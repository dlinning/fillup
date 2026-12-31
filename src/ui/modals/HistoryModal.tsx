import type { DailyRecord } from "../../core/types";
import {
	computeDailyStreak,
	listDailyScores,
	loadLifetimeLevelStats,
} from "../../storage/localStore";
import { openDialog } from "./openDialog";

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

export function HistoryModal({ todayKey }: HistoryModalOptions) {
	const dailyScores = listDailyScores();
	const streak = computeDailyStreak(todayKey);
	const levelStats = loadLifetimeLevelStats();

	let accuracyPct = "-";
	if (levelStats.totalMoves > 0) {
		const accuracyNum =
			(Math.max(0, levelStats.totalMoves - levelStats.totalMistakes) /
				levelStats.totalMoves) *
			100;
		accuracyPct = `${accuracyNum.toFixed(1)}%`;
	}

	let perfectPct = "-";
	if (levelStats.gamesPlayed > 0) {
		perfectPct = `${Math.round((levelStats.perfectGames / levelStats.gamesPlayed) * 100)}%`;
	}

	return (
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
	);
}

export function openHistoryModal(opts: HistoryModalOptions): void {
	openDialog("Play Stats", "modal-history", () => <HistoryModal {...opts} />);
}
