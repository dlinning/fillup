import "./styles/theme.css";
import "./styles/base.css";
import "./styles/board.css";
import { registerSW } from "virtual:pwa-register";
import { FillupApp } from "./ui/app";

const root = document.getElementById("app");
if (!root) {
	throw new Error("Missing #app root element");
}

new FillupApp(root);

registerSW({ immediate: true });
