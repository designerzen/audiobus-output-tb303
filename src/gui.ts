import { createSynthPanel, destroySynthPanel } from "./panel/synth-panel"
import { TB303_STYLE } from "./gui-style"
import { TB303_CONTROL_GROUPS, TB303_PARAMETERS, type TB303ParameterId } from "./parameters"

const CAPTIONS: Partial<Record<TB303ParameterId, string>> = {
	filterMode: "Filter",
	overdrive: "Filter drive",
	envMod: "Env mod",
	slideTime: "Slide time",
	accentDecay: "Accent decay",
	threshold: "Drive",
	shape: "Shape",
	tone: "Tone",
	delayTime: "Time",
	delayFeedback: "Feedback",
	delaySend: "Level"
}
const HINTS: Partial<Record<TB303ParameterId, string>> = {
	accent: "Applies to notes played at velocity 100 or more.",
	accentDecay: "Applies to notes played at velocity 100 or more.",
	slideMode: "RC eases into the note. Linear glides evenly in Hz like the HarmonEasy wavetable 303.",
	slideTime: "Overlap two notes to slide between them."
}

export const destroyTB303Gui = destroySynthPanel
/** Set `data-controls="sliders"` on the panel it returns to swap the knobs for sliders. */
export async function createTB303Gui(node: any): Promise<HTMLElement> {
	const { host } = await createSynthPanel(node, {
		label: "TB-303 bass synthesizer",
		parameters: TB303_PARAMETERS,
		groups: TB303_CONTROL_GROUPS,
		captions: CAPTIONS,
		hints: HINTS,
		large: "cutoff",
		style: TB303_STYLE
	})
	return host
}
