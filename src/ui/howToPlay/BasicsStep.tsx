import { HelpItem } from "./HelpItem";
import {
	ClueRingExampleIcon,
	FillWaterIcon,
	MarkXIcon,
} from "./HowToPlayIcons";

export function BasicsStep() {
	return (
		<>
			<HelpItem
				icon={<ClueRingExampleIcon />}
				title="Match the numbers"
				content="Each row and column number tells how many cells in that line must be filled with water. For example, this shows a target of 4 cells, with 2 cells already filled."
			/>
			<HelpItem
				icon={<FillWaterIcon />}
				title="Double-tap to fill"
				content="Double-tap or double-click a cell to pour water. Tap-and-hold also works."
			/>
			<HelpItem
				icon={<MarkXIcon />}
				title="Tap to mark X"
				content={
					<>
						Tap or click once to mark a cell with <strong>X</strong>, or drag
						across cells to mark multiple at once.
					</>
				}
			/>
		</>
	);
}
