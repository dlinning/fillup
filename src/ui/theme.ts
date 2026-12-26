import type { ThemePreference } from "../core/types";

const LIGHT_THEME_COLOR = "#f1faee";
const DARK_THEME_COLOR = "#212121";

export function getResolvedTheme(theme?: ThemePreference): ThemePreference {
	if (theme) {
		return theme;
	}
	if (window.matchMedia?.("(prefers-color-scheme: dark)").matches) {
		return "dark";
	}
	return "light";
}

export function applyTheme(theme?: ThemePreference): void {
	if (theme) {
		document.documentElement.dataset.theme = theme;
	} else {
		delete document.documentElement.dataset.theme;
	}

	const metas = Array.from(
		document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
	);
	if (metas.length === 0) {
		return;
	}

	if (theme) {
		const themeColor = theme === "dark" ? DARK_THEME_COLOR : LIGHT_THEME_COLOR;
		metas.forEach((meta, idx) => {
			if (idx === 0) {
				meta.removeAttribute("media");
				meta.content = themeColor;
			} else {
				meta.remove();
			}
		});
		return;
	}

	const [firstMeta, secondMeta] = metas;
	if (firstMeta) {
		firstMeta.setAttribute("media", "(prefers-color-scheme: light)");
		firstMeta.content = LIGHT_THEME_COLOR;
	}
	if (secondMeta) {
		secondMeta.setAttribute("media", "(prefers-color-scheme: dark)");
		secondMeta.content = DARK_THEME_COLOR;
	} else {
		const darkMeta = document.createElement("meta");
		darkMeta.name = "theme-color";
		darkMeta.media = "(prefers-color-scheme: dark)";
		darkMeta.content = DARK_THEME_COLOR;
		document.head.appendChild(darkMeta);
	}
}
