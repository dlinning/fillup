interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export interface PwaInstallOptions {
	installEl: HTMLElement;
	dividerEl: HTMLElement;
	fallbackBtn: HTMLElement | null;
	onBeforePrompt?: () => void;
	onFallbackUnavailable: () => void;
}

export class PwaInstallController {
	private installEl: HTMLElement;
	private dividerEl: HTMLElement;
	private deferredPrompt: BeforeInstallPromptEvent | null = null;
	private isInstalled = false;

	constructor(options: PwaInstallOptions) {
		this.installEl = options.installEl;
		this.dividerEl = options.dividerEl;
		this.updateMenuState();

		window.addEventListener("beforeinstallprompt", (e) => {
			e.preventDefault();
			this.deferredPrompt = e as BeforeInstallPromptEvent;
		});

		window.addEventListener("appinstalled", () => {
			this.markInstalled();
		});

		this.installEl.addEventListener("installresult", (e) => {
			if ((e as Event & { result?: string }).result === "success") {
				this.markInstalled();
			}
		});

		options.fallbackBtn?.addEventListener("click", async () => {
			options.onBeforePrompt?.();
			if (this.deferredPrompt) {
				const prompt = this.deferredPrompt;
				this.deferredPrompt = null;
				await prompt.prompt();
				const choice = await prompt.userChoice;
				if (choice.outcome === "accepted") {
					this.markInstalled();
				}
				return;
			}
			options.onFallbackUnavailable();
		});
	}

	private markInstalled(): void {
		this.isInstalled = true;
		this.deferredPrompt = null;
		this.updateMenuState();
	}

	private isPwaInstalled(): boolean {
		if (this.isInstalled) {
			return true;
		}
		if (window.matchMedia?.("(display-mode: standalone)").matches) {
			return true;
		}
		if (
			(navigator as Navigator & { standalone?: boolean }).standalone === true
		) {
			return true;
		}
		return false;
	}

	updateMenuState(): void {
		const hide = this.isPwaInstalled();
		this.dividerEl.hidden = hide;
		this.installEl.hidden = hide;
	}
}
