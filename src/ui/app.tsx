import { render } from "preact";
import { ControlFooter } from "./ControlFooter";
import { GameProvider, useGame } from "./GameContext";
import { HudHeader } from "./HudHeader";
import { ToastDisplay } from "./ToastDisplay";

function AppLayout() {
	const { boardMountRef } = useGame();

	return (
		<div class="app-shell">
			<HudHeader />
			<main ref={boardMountRef} class="board-area" />
			<ControlFooter />
			<ToastDisplay />
		</div>
	);
}

export function App() {
	return (
		<GameProvider>
			<AppLayout />
		</GameProvider>
	);
}

export function mountApp(root: HTMLElement): void {
	render(<App />, root);
}
