import { createContext, type ComponentChildren, type RefObject } from "preact";
import { useCallback, useContext, useEffect, useRef } from "preact/hooks";
import { hasSeenHowToPlay, markHowToPlaySeen } from "../storage/localStore";
import { BoardRenderer } from "./boardRenderer";
import { openHowToPlayModal } from "./howToPlay";
import { applyTheme } from "./theme";
import { useGameSession } from "./useGameSession";
import { useToast } from "./useToast";

export type GameSessionValue = ReturnType<typeof useGameSession>;

export interface GameContextValue extends GameSessionValue {
	boardMountRef: RefObject<HTMLElement | null>;
	toastMessage: string | null;
	showToast: (message: string) => void;
}

const GameContext = createContext<GameContextValue | null>(null);

export function GameProvider({ children }: { children: ComponentChildren }) {
	const boardMountRef = useRef<HTMLElement>(null);
	const rendererRef = useRef<BoardRenderer | null>(null);
	const { toastMessage, showToast } = useToast();

	const copyText = useCallback(
		async (text: string, label: string) => {
			try {
				await navigator.clipboard.writeText(text);
				showToast(label);
			} catch {
				showToast("Could not copy automatically");
			}
		},
		[showToast]
	);

	const game = useGameSession({ rendererRef, showToast, copyText });

	useEffect(() => {
		applyTheme(game.settings.theme);
	}, []);

	useEffect(() => {
		const mount = boardMountRef.current;
		if (!mount) {
			return;
		}
		const renderer = new BoardRenderer(mount, {
			onCellAction: game.handleCellAction,
			getCellState: game.getCellState,
			onNewPuzzle: game.handleBoardNewPuzzle,
			onShareResult: game.handleBoardShareResult,
		});
		rendererRef.current = renderer;

		game.bootstrapInitialPuzzle();

		if (!hasSeenHowToPlay()) {
			markHowToPlaySeen();
			openHowToPlayModal();
		}

		return () => {
			renderer.destroy();
			rendererRef.current = null;
		};
	}, []);

	return (
		<GameContext.Provider
			value={{ ...game, boardMountRef, toastMessage, showToast }}
		>
			{children}
		</GameContext.Provider>
	);
}

export function useGame(): GameContextValue {
	const ctx = useContext(GameContext);
	if (!ctx) {
		throw new Error("useGame must be used within a GameProvider");
	}
	return ctx;
}
