/** Dark legends on the silver case. */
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
	/* A module is one row: its switches, then its knobs. */
	.modules { gap: 8px; }
	.module, .module > .choices { display: flex; flex-flow: row wrap; place-content: flex-start; align-items: center; gap: 6px 14px; }
	.module { padding: 8px 12px; background: #ffffff2e; }
	legend { inline-size: auto; }
	.choice { flex: 0 1 auto; display: flex; align-items: center; gap: 8px; }
	.module > .knobs { flex: 1 1 100%; gap: 6px 0; }
	[data-module="bass-line"] legend { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); }
	:is([data-module="bass-line"], [data-module="distortion"]) .choice .caption { display: none; }
	ag-segmented ui-segmented-control { padding: 1px; }
	ag-segmented ui-segmented-control-item { gap: 6px; min-block-size: var(--synth-target); min-height: var(--synth-target); }
	@media (pointer: fine) { :host { --synth-target: 28px; } }

	/* The name gives way to the value while the knob is in use. */
	.knob-cell { --knob: 56px; --cell: 70px; gap: 2px; }
	.knob-cell[data-size="large"] { --knob: 68px; --cell: 82px; }
	.knob-cell ag-dial { inline-size: 100%; margin: 0; }
	.knob-cell :is(.caption, .value) { grid-area: 1 / 1; block-size: auto; position: static; line-height: 1.2; white-space: nowrap; }
	:host(:not([data-controls="sliders"])) .knob-cell:is(:hover, :focus-within) .caption,
	:host(:not([data-controls="sliders"])) .knob-cell:not(:hover, :focus-within) .value { visibility: hidden; }

	:host([data-controls="sliders"]) .knobs { gap: 2px 10px; }
	:host([data-controls="sliders"]) [data-module="bass-line"] .knobs { gap: 2px 16px; }
	:host([data-controls="sliders"]) .knob-cell { grid-template-columns: 1fr auto; justify-items: start; gap: 0 6px; flex: 1 1 88px; max-inline-size: none; }
	:host([data-controls="sliders"]) .knob-cell[data-size="large"] { flex-grow: 2; }
	:host([data-controls="sliders"]) .knob-cell .value { grid-area: 1 / 2; }
	:host([data-controls="sliders"]) ag-dial { display: none; }
	:host([data-controls="sliders"]) .slider {
		--at: calc(var(--fill-start) * 1%);
		--to: calc((var(--fill-start) + var(--fill-size)) * 1%);
		display: block;
		grid-column: 1 / -1;
		appearance: none;
		inline-size: 100%;
		block-size: var(--synth-target);
		margin: 0;
		background: linear-gradient(to right, var(--ag-track) var(--at), var(--synth-accent) var(--at) var(--to), var(--ag-track) var(--to)) center / 100% 4px no-repeat;
		cursor: ew-resize;
		touch-action: pan-y;
	}
	.slider::-webkit-slider-thumb { appearance: none; inline-size: 12px; block-size: 22px; border: 1px solid #000; border-radius: 3px; background: linear-gradient(to right, #2b302d 45%, #fff 45% 55%, #2b302d 55%); }
	.slider::-moz-range-thumb { box-sizing: border-box; inline-size: 12px; block-size: 22px; border: 1px solid #000; border-radius: 3px; background: linear-gradient(to right, #2b302d 45%, #fff 45% 55%, #2b302d 55%); }
	.slider:focus-visible { outline: var(--ag-focus-width) solid var(--ag-focus); outline-offset: 0; }
	@media (forced-colors: active) { :host([data-controls="sliders"]) .slider { appearance: auto; } }

	@container (max-width: 26rem) {
		:host(:not([data-controls="sliders"])) .knobs:has(> .knob-cell:nth-child(4)) > .knob-cell { flex-basis: 25%; max-inline-size: 25%; }
		:host([data-controls="sliders"]) .knobs:has(> .knob-cell:nth-child(4)) > .knob-cell { flex-basis: 40%; max-inline-size: none; }
	}
	@container (min-width: 43rem) {
		.module[data-module="bass-line"], .module[data-module="delay"] { grid-column: 1 / -1; }
		:is([data-module="bass-line"], [data-module="delay"]) > .knobs { flex: 1; }
	}
	@container (min-width: 68rem) {
		.modules { grid-template-columns: repeat(24, minmax(0, 1fr)); }
		.module[data-module="mods"] { grid-column: span 9; }
		.module[data-module="distortion"] { grid-column: span 8; }
		.module[data-module="delay"] { grid-column: span 7; }
		[data-module="delay"] > .knobs { flex: 1 1 100%; }
		[data-module="delay"] legend { line-height: calc(var(--synth-target) + 4px); }
	}
`
