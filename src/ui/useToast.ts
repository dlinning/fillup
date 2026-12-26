import { useCallback, useEffect, useRef, useState } from "preact/hooks";

const TOAST_DURATION_MS = 2200;

export function useToast() {
	const [toastMessage, setToastMessage] = useState<string | null>(null);
	const timerRef = useRef<number | null>(null);

	const showToast = useCallback((message: string) => {
		setToastMessage(message);
		if (timerRef.current !== null) {
			window.clearTimeout(timerRef.current);
		}
		timerRef.current = window.setTimeout(() => {
			setToastMessage(null);
			timerRef.current = null;
		}, TOAST_DURATION_MS);
	}, []);

	useEffect(() => {
		return () => {
			if (timerRef.current !== null) {
				window.clearTimeout(timerRef.current);
			}
		};
	}, []);

	return { toastMessage, showToast };
}
