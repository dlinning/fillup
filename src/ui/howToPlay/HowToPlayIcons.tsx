import { Icon } from "../Icon";

export function ClueRingExampleIcon() {
	const r = 16;
	const circumference = 2 * Math.PI * r;
	const target = 4;
	const filled = 2;
	const step = circumference / target;
	const gap = Math.min(step * 0.4, 7.5);
	const segLen = Math.max(0.5, step - gap);
	const restLen = circumference - segLen;
	const segments = Array.from({ length: target }, (_, i) => ({
		offset: -(i * step + gap / 2),
		isFilled: i < filled,
	}));

	return (
		<div class="clue" style="width: 44px; height: 44px; font-size: 1.05rem;">
			<svg class="clue-ring" viewBox="0 0 40 40">
				<circle class="clue-ring-bg" cx="20" cy="20" r={r} />
				{segments.map((seg, i) => (
					<circle
						key={i}
						class={`clue-ring-seg${seg.isFilled ? " is-filled" : ""}`}
						cx="20"
						cy="20"
						r={r}
						stroke-dasharray={`${segLen.toFixed(2)} ${restLen.toFixed(2)}`}
						stroke-dashoffset={seg.offset.toFixed(2)}
					/>
				))}
			</svg>
			<span class="clue-num">4</span>
		</div>
	);
}

export function FillWaterIcon() {
	return (
		<svg viewBox="0 0 64 64" width="44" height="44">
			<defs>
				<clipPath id="help-fill-clip">
					<rect x="10" y="10" width="44" height="44" rx="10" />
				</clipPath>
			</defs>
			<rect
				x="10"
				y="10"
				width="44"
				height="44"
				rx="10"
				fill="var(--container-cell-bg)"
			/>
			<g clip-path="url(#help-fill-clip)">
				<rect x="10" y="28" width="44" height="26" fill="var(--water-fill)" />
				<rect x="10" y="28" width="44" height="3" fill="var(--water-surface)" />
			</g>
			<rect
				x="10"
				y="10"
				width="44"
				height="44"
				rx="10"
				fill="none"
				stroke="var(--container-wall)"
				stroke-width="3"
			/>
		</svg>
	);
}

export function MarkXIcon() {
	return (
		<svg viewBox="0 0 64 64" width="44" height="44">
			<rect
				x="10"
				y="10"
				width="44"
				height="44"
				rx="10"
				fill="var(--container-cell-bg)"
				stroke="var(--container-wall)"
				stroke-width="3"
			/>
			<line
				x1="22"
				y1="22"
				x2="42"
				y2="42"
				stroke="var(--mark-color)"
				stroke-width="4"
				stroke-linecap="round"
			/>
			<line
				x1="42"
				y1="22"
				x2="22"
				y2="42"
				stroke="var(--mark-color)"
				stroke-width="4"
				stroke-linecap="round"
			/>
		</svg>
	);
}

export function MistakeIcon() {
	return (
		<svg viewBox="0 0 64 64" width="44" height="44">
			<rect
				x="10"
				y="10"
				width="44"
				height="44"
				rx="10"
				fill="var(--mistake-bg)"
				stroke="var(--container-wall)"
				stroke-width="3"
			/>
			<circle
				cx="32"
				cy="32"
				r="12"
				fill="none"
				stroke="var(--mistake-color)"
				stroke-width="4"
				stroke-linecap="round"
			/>
			<line
				x1="23.5"
				y1="23.5"
				x2="40.5"
				y2="40.5"
				stroke="var(--mistake-color)"
				stroke-width="4"
				stroke-linecap="round"
			/>
		</svg>
	);
}

export function FlatWaterIcon() {
	return (
		<svg viewBox="0 0 64 64" width="44" height="44">
			<defs>
				<clipPath id="help-u-clip">
					<path d="M8 12 A6 6 0 0 1 14 6 H20 A6 6 0 0 1 26 12 V32 H38 V12 A6 6 0 0 1 44 6 H50 A6 6 0 0 1 56 12 V50 A8 8 0 0 1 48 58 H16 A8 8 0 0 1 8 50 Z" />
				</clipPath>
			</defs>
			<path
				d="M8 12 A6 6 0 0 1 14 6 H20 A6 6 0 0 1 26 12 V32 H38 V12 A6 6 0 0 1 44 6 H50 A6 6 0 0 1 56 12 V50 A8 8 0 0 1 48 58 H16 A8 8 0 0 1 8 50 Z"
				fill="var(--container-cell-bg)"
			/>
			<g clip-path="url(#help-u-clip)">
				<rect x="0" y="24" width="64" height="36" fill="var(--water-fill)" />
				<rect x="0" y="24" width="64" height="3" fill="var(--water-surface)" />
			</g>
			<path
				d="M8 12 A6 6 0 0 1 14 6 H20 A6 6 0 0 1 26 12 V32 H38 V12 A6 6 0 0 1 44 6 H50 A6 6 0 0 1 56 12 V50 A8 8 0 0 1 48 58 H16 A8 8 0 0 1 8 50 Z"
				fill="none"
				stroke="var(--container-wall)"
				stroke-width="3"
				stroke-linejoin="round"
			/>
		</svg>
	);
}

export function HintIcon() {
	return (
		<div style="width: 44px; height: 44px; display: grid; place-items: center; border-radius: 10px; border: 2px solid var(--border-color); background: var(--bg-subtle); color: var(--accent);">
			<Icon name="help" />
		</div>
	);
}
