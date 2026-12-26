import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_GRID_SIZE, type DailyRecord } from "../core/types";
import {
	computeDailyStreak,
	hasSeenHowToPlay,
	listDailyScores,
	loadActiveLevel,
	loadLastMode,
	loadSettings,
	markHowToPlaySeen,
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
});
