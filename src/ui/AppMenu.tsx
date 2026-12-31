import { useEffect, useRef, useState } from "preact/hooks";
import { useGame } from "./GameContext";
import { Icon } from "./Icon";
import { openHowToPlayModal } from "./howToPlay";
import { openHistoryModal, openRandomPuzzleModal } from "./modals";
import { usePwaInstall } from "./usePwaInstall";

export function AppMenu() {
	const game = useGame();
	const [menuOpen, setMenuOpen] = useState(false);
	const menuBtnRef = useRef<HTMLButtonElement>(null);
	const menuElRef = useRef<HTMLDivElement>(null);
	const installElRef = useRef<HTMLElement>(null);

	const { isInstalled, promptInstall, handleInstallResult } = usePwaInstall(
		() => game.showToast("Use your browser's menu to install FillUp")
	);

	const nextLevelLocked =
		game.mode === "levels" && !(game.session?.solved ?? false);
	const nextLevelTitle = nextLevelLocked
		? `Complete Level ${game.activeLevelNumber} to unlock Level ${game.activeLevelNumber + 1}`
		: "";

	useEffect(() => {
		const el = installElRef.current;
		if (!el) {
			return;
		}
		el.addEventListener("installresult", handleInstallResult);
		return () => {
			el.removeEventListener("installresult", handleInstallResult);
		};
	}, [handleInstallResult, isInstalled]);

	useEffect(() => {
		const handleClickOutside = (e: MouseEvent) => {
			if (
				menuOpen &&
				menuElRef.current &&
				!menuElRef.current.contains(e.target as Node) &&
				e.target !== menuBtnRef.current
			) {
				setMenuOpen(false);
			}
		};

		const handleKeyDown = (e: KeyboardEvent) => {
			if (e.key === "Escape" && menuOpen) {
				setMenuOpen(false);
				menuBtnRef.current?.focus();
			}
		};

		document.addEventListener("click", handleClickOutside);
		document.addEventListener("keydown", handleKeyDown);
		return () => {
			document.removeEventListener("click", handleClickOutside);
			document.removeEventListener("keydown", handleKeyDown);
		};
	}, [menuOpen]);

	const runAndClose = (action: () => void) => {
		setMenuOpen(false);
		action();
	};

	const toggleMenu = () => {
		if (!menuOpen) {
			game.refreshDailyStatus();
		}
		setMenuOpen((prev) => !prev);
	};

	return (
		<div class="menu-wrap">
			<button
				ref={menuBtnRef}
				type="button"
				class={`icon-btn menu-btn${game.dailyCompleted ? "" : " has-daily-dot"}`}
				title="Menu"
				aria-label="Menu"
				aria-haspopup="menu"
				aria-expanded={menuOpen ? "true" : "false"}
				aria-controls="app-menu"
				onClick={(e) => {
					e.stopPropagation();
					toggleMenu();
				}}
			>
				<Icon name="menu" />
			</button>
			<div
				ref={menuElRef}
				class="menu-dropdown"
				id="app-menu"
				role="menu"
				hidden={!menuOpen}
			>
				<button
					type="button"
					class={`menu-item${game.dailyCompleted ? "" : " has-daily-dot"}`}
					role="menuitem"
					onClick={() => runAndClose(game.openDaily)}
				>
					<Icon name={game.dailyCompleted ? "check" : "calendar"} />
					<span>{game.dailyCompleted ? "Daily Result" : "Daily Puzzle"}</span>
				</button>
				<button
					type="button"
					class="menu-item"
					role="menuitem"
					disabled={nextLevelLocked}
					title={nextLevelTitle}
					onClick={() => runAndClose(game.requestNextLevel)}
				>
					<Icon name="arrowRight" />
					<span>Next Level</span>
				</button>
				<button
					type="button"
					class="menu-item"
					role="menuitem"
					onClick={() =>
						runAndClose(() =>
							openRandomPuzzleModal({
								initialSize: game.settings.defaultSize,
								onStart: game.requestNewRandomPuzzle,
							})
						)
					}
				>
					<Icon name="shuffle" />
					<span>Random Puzzle</span>
				</button>
				<hr class="menu-divider" />
				<button
					type="button"
					class="menu-item"
					role="menuitem"
					onClick={() => runAndClose(openHowToPlayModal)}
				>
					<Icon name="help" />
					<span>How to Play</span>
				</button>
				<button
					type="button"
					class="menu-item"
					role="menuitem"
					onClick={() =>
						runAndClose(() => {
							const info = game.refreshDailyStatus();
							openHistoryModal({ todayKey: info.dateKey });
						})
					}
				>
					<Icon name="history" />
					<span>History</span>
				</button>
				{!isInstalled && (
					<>
						<hr class="menu-divider" />
						<install ref={installElRef} class="menu-install">
							<button
								type="button"
								class="menu-item"
								role="menuitem"
								onClick={() => runAndClose(() => void promptInstall())}
							>
								<Icon name="install" />
								<span>Install</span>
							</button>
						</install>
					</>
				)}
			</div>
		</div>
	);
}
