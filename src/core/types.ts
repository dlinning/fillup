export const GRID_SIZES = [5, 6, 7, 8, 9, 10] as const;
export type GridSize = (typeof GRID_SIZES)[number];

export const DEFAULT_GRID_SIZE: GridSize = 7;
export const GENERATOR_VERSION = 1;

export interface CellCoord {
	row: number;
	col: number;
}

export type RegionId = number;

export interface RegionData {
	id: RegionId;
	cells: CellCoord[];
	rows: number[];
	cellsByRow: Map<number, CellCoord[]>;
}

export interface DifficultyInfo {
	propagationSolved: boolean;
	backtracks: number;
	score: number;
}

export interface Puzzle {
	seed: string;
	size: number;
	regionGrid: number[][];
	regions: RegionData[];
	rowClues: number[];
	colClues: number[];
	solution: boolean[][];
	solutionLevels: number[];
	isUnique: boolean;
	difficulty: DifficultyInfo;
}

export type CellState = "unknown" | "water" | "marked";
export type InputMode = "fill" | "mark";

export type ActionResult =
	| { kind: "noop" }
	| {
			kind: "filled";
			cells: CellCoord[];
			autoMarked: CellCoord[];
			solved: boolean;
	  }
	| { kind: "marked"; cell: CellCoord; value: boolean }
	| {
			kind: "mistake";
			attempt: "fill" | "mark";
			cells: CellCoord[];
			markedCell?: CellCoord;
	  };

export interface CompletionRecord {
	seed: string;
	size: number;
	moves: number;
	mistakes: number;
	completedAt: string;
	isDaily?: boolean;
	dateKey?: string;
}

export interface SavedActiveGame {
	seed: string;
	board: CellState[][];
	moves: number;
	mistakes: number;
	regionMistakes?: Record<number, number>;
	completedRegionOrder?: number[];
	mistakeMarkKeys?: string[];
	updatedAt: string;
}

export interface DailyRecord {
	dateKey: string;
	startIso: string;
	seed: string;
	status: "in_progress" | "completed";
	board: CellState[][];
	moves: number;
	mistakes: number;
	regionMistakes?: Record<number, number>;
	completedRegionOrder?: number[];
	mistakeMarkKeys?: string[];
	completedAt?: string;
}

export type ThemePreference = "light" | "dark";

export interface GameSettings {
	defaultSize: GridSize;
	autoMarkCompleted: boolean;
	doubleTapToFill: boolean;
	theme?: ThemePreference;
}
