import { useCallback, useEffect, useRef, useState } from "preact/hooks";

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detectStandalone(): boolean {
	if (window.matchMedia?.("(display-mode: standalone)").matches) {
		return true;
	}
	return (
		(navigator as Navigator & { standalone?: boolean }).standalone === true
	);
}

export function usePwaInstall(onFallbackUnavailable: () => void) {
	const [isInstalled, setIsInstalled] = useState<boolean>(detectStandalone);
	const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

	useEffect(() => {
		const handleBeforeInstallPrompt = (e: Event) => {
			e.preventDefault();
			deferredPromptRef.current = e as BeforeInstallPromptEvent;
		};

		const handleAppInstalled = () => {
			setIsInstalled(true);
			deferredPromptRef.current = null;
		};

		window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
		window.addEventListener("appinstalled", handleAppInstalled);
		return () => {
			window.removeEventListener(
				"beforeinstallprompt",
				handleBeforeInstallPrompt
			);
			window.removeEventListener("appinstalled", handleAppInstalled);
		};
	}, []);

	const handleInstallResult = useCallback((e: Event) => {
		if ((e as Event & { result?: string }).result === "success") {
			setIsInstalled(true);
			deferredPromptRef.current = null;
		}
	}, []);

	const promptInstall = useCallback(async () => {
		const prompt = deferredPromptRef.current;
		if (!prompt) {
			onFallbackUnavailable();
			return;
		}
		deferredPromptRef.current = null;
		await prompt.prompt();
		const choice = await prompt.userChoice;
		if (choice.outcome === "accepted") {
			setIsInstalled(true);
		}
	}, [onFallbackUnavailable]);

	return { isInstalled, promptInstall, handleInstallResult };
}
