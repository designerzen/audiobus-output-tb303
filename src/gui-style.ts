/** Dark legends on the silver case, with red-lit screens. */
export const TB303_STYLE = `
	:host {
		--synth-screen: #1b0d0a;
		--synth-well: #eceee9;
		--synth-ink: #1c211e;
		--synth-ink-dim: #3f4742;
		--synth-line: #868e89;
		--synth-accent: #a3260f;
		--synth-value: #8f1f0b;
		--synth-trace: #ff6a45;
		--knob-skirt:
			radial-gradient(circle at 50% 15%, #ffffff3d, transparent 60%),
			linear-gradient(#3d4340, #191c1a);
		--knob-cap: linear-gradient(160deg, #4b524e, #262a28);
		--knob-cap-inset: 25%;
		--knob-shadow: #0007;
		--ag-control-border: #59615c;
		--ag-track: #9aa19c;
		--ag-accent-soft: #dcd2cc;
		--ag-on-accent: #fff;
		--ag-focus: #7a1604;
	}
	.panel {
		padding: 12px;
		border: 1px solid #8b928e;
		border-block-end: 6px solid #6f7672;
		border-radius: 9px;
		background: linear-gradient(135deg, #dfe2dc, #c8cdc8 55%, #d9dcd6);
		box-shadow: inset 0 1px 1px #fffb;
	}
	.module { padding: 12px 14px 8px; background: #ffffff2e; }
	/* The added modules carry their switch on the title line, so every knob row lines up. */
	.module:not([data-module="bass-line"]) { display: grid; grid-template-columns: auto minmax(0, 1fr); grid-template-rows: minmax(calc(var(--synth-target) + 6px), auto) 1fr; align-items: center; gap: 8px 12px; }
	.module:not([data-module="bass-line"]) legend { grid-row: 1; line-height: var(--synth-target); }
	.module:not([data-module="bass-line"]) .choices { grid-row: 1; justify-content: end; }
	.module:not([data-module="bass-line"]) .choice { flex: 0 1 auto; display: flex; align-items: center; gap: 8px; }
	.module:not([data-module="bass-line"]) .knobs { grid-column: 1 / -1; }
	.module[data-module="mods"] .choices { flex-direction: column; align-items: end; gap: 4px; }
	[data-module="distortion"] .choice .caption { display: none; }
	ag-segmented ui-segmented-control-item { gap: 6px; }
	@container (min-width: 43rem) {
		.module[data-module="bass-line"], .module[data-module="delay"] { grid-column: 1 / -1; }
	}
	@container (min-width: 58rem) {
		.module, .module[data-module="delay"] { grid-column: span 4; }
		.module[data-module="bass-line"] { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: 10px 20px; }
		[data-module="bass-line"] legend { grid-column: 1; grid-row: 1; }
		[data-module="bass-line"] .scope { grid-column: 1; grid-row: 2; }
		[data-module="bass-line"] .choices { grid-column: 1; grid-row: 3; }
		[data-module="bass-line"] .choice { max-inline-size: none; }
		[data-module="bass-line"] .knobs { grid-column: 2; grid-row: 1 / 4; }
	}
`
