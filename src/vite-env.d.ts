/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

import "preact";

declare module "preact" {
	namespace JSX {
		interface IntrinsicElements {
			// Adds support for new-ish <install> element.
			// See https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/install
			install: HTMLAttributes<HTMLElement>;
		}
	}
}
