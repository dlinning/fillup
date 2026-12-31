import { HelpItem } from "./HelpItem";
import { FlatWaterIcon, HintIcon, MistakeIcon } from "./HowToPlayIcons";

export function RulesAndHintsStep() {
	return (
		<>
			<HelpItem
				icon={<MistakeIcon />}
				title="Mistakes"
				content="If you try to fill a cell that cannot hold water, it turns red with a prohibition sign and stays blocked."
			/>
			<HelpItem
				icon={<FlatWaterIcon />}
				title="Water settles flat"
				content="Each container acts like a connected tank: water fills from the bottom up and stays flat across every branch."
			/>
			<HelpItem
				icon={<HintIcon />}
				title="Hint!"
				content="If the number of cells in a container's row/column would go over the target number, mark them with an X."
			/>
		</>
	);
}
