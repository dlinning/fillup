import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
	base: "./",
	esbuild: {
		jsx: "automatic",
		jsxImportSource: "preact",
	},
	plugins: [
		VitePWA({
			registerType: "autoUpdate",
			includeAssets: ["icon.svg", "icon-192.png", "icon-512.png"],
			manifest: {
				id: "./",
				name: "FillUp - Water Nonogram Puzzle",
				short_name: "FillUp",
				description:
					"Minimalist daily and infinite seed-based Aquarium water-level logic puzzles.",
				start_url: "./",
				scope: "./",
				display: "standalone",
				theme_color: "#f1faee",
				background_color: "#f1faee",
				icons: [
					{
						src: "icon-192.png",
						sizes: "192x192",
						type: "image/png",
						purpose: "any maskable",
					},
					{
						src: "icon-512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "any maskable",
					},
					{
						src: "icon.svg",
						sizes: "any",
						type: "image/svg+xml",
						purpose: "any",
					},
				],
			},
			workbox: {
				globPatterns: ["**/*.{js,css,html,svg,png,ico,webmanifest}"],
			},
		}),
	],
});
