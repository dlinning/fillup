import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_GRID_SIZE, type DailyRecord } from "../core/types";
import {
	computeDailyStreak,
	hasSeenHowToPlay,
	listDailyScores,
	loadActiveLevel,
	loadLastMode,
	loadLifetimeLevelStats,
	loadSettings,
	markHowToPlaySeen,
	recordLevelCompletionProof,
	saveActiveLevel,
	saveDailyRecord,
	saveLastMode,
	saveSettings,
} from "./localStore";

function createMemoryStorage(): Storage {
	const store = new Map<string, string>();
	return {
		get length() {
			return store.size;
		},
		clear() {
			store.clear();
		},
		getItem(key: string) {
			return store.get(key) ?? null;
		},
		key(index: number) {
			return Array.from(store.keys())[index] ?? null;
		},
		removeItem(key: string) {
			store.delete(key);
		},
		setItem(key: string, value: string) {
			store.set(key, String(value));
		},
	};
}

function makeDaily(
	dateKey: string,
	status: "completed" | "in_progress" = "completed"
): DailyRecord {
	return {
		dateKey,
		startIso: `${dateKey}T00:00:00.000Z`,
		seed: `seed-${dateKey}`,
		status,
		board: [],
		moves: 5,
		mistakes: 0,
		regionMistakes: {},
		completedRegionOrder: [],
		mistakeMarkKeys: [],
	};
}

describe("localStore", () => {
	let storage: Storage;

	beforeEach(() => {
		storage = createMemoryStorage();
		vi.stubGlobal("window", { localStorage: storage });
	});

	afterEach(() => {
		vi.unstubAllGlobals();
	});

	describe("computeDailyStreak and listDailyScores", () => {
		it("returns 0 when no daily puzzles are completed", () => {
			saveDailyRecord(makeDaily("2026-12-26", "in_progress"));
			expect(listDailyScores()).toEqual([]);
			expect(computeDailyStreak("2026-12-26")).toBe(0);
		});

		it("lists completed scores sorted newest first", () => {
			saveDailyRecord(makeDaily("2026-12-24", "completed"));
			saveDailyRecord(makeDaily("2026-12-26", "completed"));
			saveDailyRecord(makeDaily("2026-12-25", "in_progress"));
			expect(listDailyScores().map((r) => r.dateKey)).toEqual([
				"2026-12-26",
				"2026-12-24",
			]);
		});

		it("counts consecutive days ending today", () => {
			saveDailyRecord(makeDaily("2026-12-24"));
			saveDailyRecord(makeDaily("2026-12-25"));
			saveDailyRecord(makeDaily("2026-12-26"));
			expect(computeDailyStreak("2026-12-26")).toBe(3);
		});

		it("preserves streak when today is not yet completed but yesterday is", () => {
			saveDailyRecord(makeDaily("2026-12-23"));
			saveDailyRecord(makeDaily("2026-12-24"));
			saveDailyRecord(makeDaily("2026-12-25"));
			expect(computeDailyStreak("2026-12-26")).toBe(3);
		});

		it("resets streak when both today and yesterday are missed", () => {
			saveDailyRecord(makeDaily("2026-12-24"));
			expect(computeDailyStreak("2026-12-26")).toBe(0);
		});
	});

	describe("loadSettings", () => {
		it("returns defaults when storage is empty", () => {
			expect(loadSettings()).toEqual({
				defaultSize: DEFAULT_GRID_SIZE,
				autoMarkCompleted: false,
				theme: undefined,
			});
		});

		it("falls back to default size when stored defaultSize is invalid", () => {
			storage.setItem(
				"fillup:v1:settings",
				JSON.stringify({
					defaultSize: 99,
					autoMarkCompleted: true,
					theme: "dark",
				})
			);
			expect(loadSettings()).toEqual({
				defaultSize: DEFAULT_GRID_SIZE,
				autoMarkCompleted: true,
				theme: "dark",
			});
		});

		it("round-trips valid settings", () => {
			saveSettings({
				defaultSize: 6,
				autoMarkCompleted: true,
				theme: "light",
			});
			expect(loadSettings()).toEqual({
				defaultSize: 6,
				autoMarkCompleted: true,
				theme: "light",
			});
		});
	});

	describe("mode, onboarding, and active level validation", () => {
		it("defaults lastMode to levels and validates stored values", () => {
			expect(loadLastMode()).toBe("levels");
			saveLastMode("daily");
			expect(loadLastMode()).toBe("daily");
			storage.setItem("fillup:v1:lastMode", "bogus");
			expect(loadLastMode()).toBe("levels");
		});

		it("tracks how-to-play seen state", () => {
			expect(hasSeenHowToPlay()).toBe(false);
			markHowToPlaySeen();
			expect(hasSeenHowToPlay()).toBe(true);
		});

		it("rejects invalid saved active levels and loads valid ones", () => {
			storage.setItem(
				"fillup:v1:activeLevel",
				JSON.stringify({ level: 0, seed: "abc", board: [] })
			);
			expect(loadActiveLevel()).toBeNull();

			saveActiveLevel({
				level: 3,
				seed: "lvl-3",
				board: [],
				moves: 2,
				mistakes: 0,
				regionMistakes: {},
				completedRegionOrder: [],
				mistakeMarkKeys: [],
				updatedAt: "2026-12-26T00:00:00.000Z",
			});
			expect(loadActiveLevel()?.level).toBe(3);
		});
	});

	describe("lifetime level stats", () => {
		it("returns zeros when both stats and level chain are empty", () => {
			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 0,
				perfectGames: 0,
				totalMoves: 0,
				totalMistakes: 0,
			});
		});

		it("accumulates stats across completions and ignores duplicate levels", () => {
			recordLevelCompletionProof({
				level: 1,
				seed: "lvl-1",
				moves: 10,
				perfectMoves: 10,
				mistakes: 0,
			});
			recordLevelCompletionProof({
				level: 2,
				seed: "lvl-2",
				moves: 12,
				perfectMoves: 10,
				mistakes: 2,
			});
			// Duplicate level should not double-count
			recordLevelCompletionProof({
				level: 2,
				seed: "lvl-2",
				moves: 12,
				perfectMoves: 10,
				mistakes: 2,
			});

			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 2,
				perfectGames: 1,
				totalMoves: 22,
				totalMistakes: 2,
			});
		});

		it("does not count zero-mistake games over perfectMoves as perfect", () => {
			recordLevelCompletionProof({
				level: 1,
				seed: "lvl-1",
				moves: 6,
				perfectMoves: 5,
				mistakes: 0,
			});
			recordLevelCompletionProof({
				level: 2,
				seed: "lvl-2",
				moves: 5,
				perfectMoves: 5,
				mistakes: 0,
			});

			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 2,
				perfectGames: 1,
				totalMoves: 11,
				totalMistakes: 0,
			});

			storage.removeItem("fillup:v1:levelStats");
			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 2,
				perfectGames: 1,
				totalMoves: 11,
				totalMistakes: 0,
			});
		});

		it("recreates stats from the level chain when levelStats is missing or invalid", () => {
			recordLevelCompletionProof({
				level: 1,
				seed: "lvl-1",
				moves: 8,
				perfectMoves: 8,
				mistakes: 0,
			});
			recordLevelCompletionProof({
				level: 2,
				seed: "lvl-2",
				moves: 10,
				perfectMoves: 9,
				mistakes: 1,
			});

			storage.removeItem("fillup:v1:levelStats");
			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 2,
				perfectGames: 1,
				totalMoves: 18,
				totalMistakes: 1,
			});

			storage.setItem("fillup:v1:levelStats", JSON.stringify({ bad: true }));
			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 2,
				perfectGames: 1,
				totalMoves: 18,
				totalMistakes: 1,
			});
		});

		it("continues accumulating beyond the 50-level proof window", () => {
			for (let level = 1; level <= 55; level++) {
				const mistakes = level % 5 === 0 ? 1 : 0;
				recordLevelCompletionProof({
					level,
					seed: `lvl-${level}`,
					moves: 10,
					perfectMoves: mistakes === 0 ? 10 : 9,
					mistakes,
				});
			}

			expect(loadLifetimeLevelStats()).toEqual({
				gamesPlayed: 55,
				perfectGames: 44,
				totalMoves: 550,
				totalMistakes: 11,
			});
		});
	});
});
