import { GENERATOR_VERSION, GRID_SIZES, type GridSize } from "./types";

export const SEED_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const SEED_CODE_LENGTH = 6;

export type Rng = () => number;

function cyrb128(str: string): [number, number, number, number] {
	let h1 = 1779033703;
	let h2 = 3144134277;
	let h3 = 1013904242;
	let h4 = 2773480762;
	for (let i = 0; i < str.length; i++) {
		const k = str.charCodeAt(i);
		h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
		h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
		h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
		h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
	}
	h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
	h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
	h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
	h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
	h1 ^= h2 ^ h3 ^ h4;
	h2 ^= h1;
	h3 ^= h1;
	h4 ^= h1;
	return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

function sfc32(a: number, b: number, c: number, d: number): Rng {
	let x = a >>> 0;
	let y = b >>> 0;
	let z = c >>> 0;
	let w = d >>> 0;
	return () => {
		x >>>= 0;
		y >>>= 0;
		z >>>= 0;
		w >>>= 0;
		let t = (x + y) | 0;
		x = y ^ (y >>> 9);
		y = (z + (z << 3)) | 0;
		z = (z << 21) | (z >>> 11);
		w = (w + 1) | 0;
		t = (t + w) | 0;
		z = (z + t) | 0;
		return (t >>> 0) / 4294967296;
	};
}

export function createRng(seedKey: string): Rng {
	const [a, b, c, d] = cyrb128(`v${GENERATOR_VERSION}:${seedKey}`);
	const rng = sfc32(a, b, c, d);
	// Warm up generator slightly for cleaner early distribution
	for (let i = 0; i < 8; i++) {
		rng();
	}
	return rng;
}

export function randomCodeFromRng(
	rng: Rng,
	length: number = SEED_CODE_LENGTH
): string {
	let code = "";
	for (let i = 0; i < length; i++) {
		const idx = Math.floor(rng() * SEED_ALPHABET.length);
		code += SEED_ALPHABET[idx] ?? "2";
	}
	return code;
}

export function isValidGridSize(value: number): value is GridSize {
	return (GRID_SIZES as readonly number[]).includes(value);
}

export function generateRandomSeed(size: number): string {
	let safeSize = 7;
	if (isValidGridSize(size)) {
		safeSize = size;
	}
	let code = "";
	if (
		typeof globalThis.crypto !== "undefined" &&
		typeof globalThis.crypto.getRandomValues === "function"
	) {
		const bytes = new Uint32Array(SEED_CODE_LENGTH);
		globalThis.crypto.getRandomValues(bytes);
		for (let i = 0; i < SEED_CODE_LENGTH; i++) {
			const val = bytes[i] ?? 0;
			code += SEED_ALPHABET[val % SEED_ALPHABET.length] ?? "2";
		}
	} else {
		for (let i = 0; i < SEED_CODE_LENGTH; i++) {
			code +=
				SEED_ALPHABET[Math.floor(Math.random() * SEED_ALPHABET.length)] ?? "2";
		}
	}
	return `${safeSize}-${code}`;
}

export interface ParsedSeed {
	seed: string;
	size: GridSize;
	code: string;
}

export function parseSeedInput(
	raw: string,
	fallbackSize: number = 7
): ParsedSeed {
	const cleaned = raw.trim().toUpperCase();
	if (!cleaned) {
		throw new Error("Please enter a seed code.");
	}

	const numericPrefixMatch = /^(\d+)-(.*)$/.exec(cleaned);
	if (numericPrefixMatch) {
		const parsedSize = Number(numericPrefixMatch[1]);
		const code = (numericPrefixMatch[2] ?? "").trim();
		if (!isValidGridSize(parsedSize)) {
			throw new Error("Grid size must be between 5 and 10 (e.g. 7-K9M2PX).");
		}
		if (!/^[A-Z0-9_-]+$/.test(code)) {
			throw new Error(
				"Seed code may only contain letters, numbers, hyphens, or underscores."
			);
		}
		return {
			seed: `${parsedSize}-${code}`,
			size: parsedSize,
			code,
		};
	}

	if (!/^[A-Z0-9_-]+$/.test(cleaned)) {
		throw new Error(
			"Seed code may only contain letters, numbers, hyphens, or underscores."
		);
	}

	let safeSize: GridSize = 7;
	if (isValidGridSize(fallbackSize)) {
		safeSize = fallbackSize;
	}
	return {
		seed: `${safeSize}-${cleaned}`,
		size: safeSize,
		code: cleaned,
	};
}

export function randInt(rng: Rng, minInclusive: number, maxInclusive: number) {
	return minInclusive + Math.floor(rng() * (maxInclusive - minInclusive + 1));
}

export function shuffleInPlace<T>(arr: T[], rng: Rng): T[] {
	for (let i = arr.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		const tmp = arr[i];
		arr[i] = arr[j] as T;
		arr[j] = tmp as T;
	}
	return arr;
}
