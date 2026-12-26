import { icons } from "./icons";

export type IconName = keyof typeof icons;

export function Icon({ name }: { name: IconName }) {
	return (
		<span
			style={{ display: "contents" }}
			dangerouslySetInnerHTML={{ __html: icons[name] }}
		/>
	);
}
