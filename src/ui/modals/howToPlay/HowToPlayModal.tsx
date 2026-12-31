import { useState } from "preact/hooks";
import { openDialog } from "../openDialog";
import { BasicsStep } from "./BasicsStep";
import { RulesAndHintsStep } from "./RulesAndHintsStep";

const STEPS = [BasicsStep, RulesAndHintsStep] as const;
const TOTAL_STEPS = STEPS.length;

function HowToPlayBody({ close }: { close: () => void }) {
	const [step, setStep] = useState(0);

	return (
		<>
			<div class="help-rules">
				{step == 0 && <BasicsStep />}
				{step == 1 && <RulesAndHintsStep />}
			</div>
			<div class="help-footer">
				<div
					class="help-steps"
					aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}
				>
					{STEPS.map((_, i) => (
						<span
							key={i}
							class={`help-step-dot${i === step ? " is-active" : ""}`}
						/>
					))}
				</div>
				<div class="modal-actions">
					{step == 0 && (
						<button
							type="button"
							class="btn btn-primary"
							onClick={() => setStep((s) => s + 1)}
						>
							Next
						</button>
					)}
					{step > 0 && (
						<button
							type="button"
							class="btn"
							onClick={() => setStep((s) => s - 1)}
						>
							Back
						</button>
					)}
					{step == 1 && (
						<button type="button" class="btn btn-primary" onClick={close}>
							Got it
						</button>
					)}
				</div>
			</div>
		</>
	);
}

export function openHowToPlayModal(): void {
	openDialog("How to Play", "modal-help", (close) => (
		<HowToPlayBody close={close} />
	));
}
