import type { ComponentChildren } from "preact";

export interface HelpItemProps {
	icon: ComponentChildren;
	title: string;
	content: ComponentChildren;
}

export function HelpItem({ icon, title, content }: HelpItemProps) {
	return (
		<div class="help-item">
			<div class="help-visual" aria-hidden="true">
				{icon}
			</div>
			<div>
				<strong>{title}</strong>
				<p>{content}</p>
			</div>
		</div>
	);
}
