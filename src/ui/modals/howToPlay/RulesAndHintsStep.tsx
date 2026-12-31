import { HelpItem } from "./HelpItem";
import { FlatWaterIcon, HintIcon, MistakeIcon } from "./HowToPlayIcons";

export function RulesAndHintsStep() {
	return (
		<>
			<HelpItem
				icon={<MistakeIcon />}
				title="Mistakes"
				content="If you try to fill a cell cannot be filled, it will be marked as a mistake. Try to think through all possibilities!"
			/>
			<HelpItem
				icon={<FlatWaterIcon />}
				title="Water settles flat"
				content="All Cells in a Container are connected. Water will fill the entire row in a Container, even across gaps."
			/>
			<HelpItem
				icon={<HintIcon />}
				title="Hint!"
				content="If the number of cells in a container's row/column would go over the target number, mark them with an X so you know not to fill that cell."
			/>
		</>
	);
}
