import {
	createSynthPanel,
	destroySynthPanel,
	SCOPE_EDGE,
	SCOPE_HEIGHT,
	SCOPE_WIDTH,
	scopePoint,
	type ScopePaths
} from "./panel/synth-panel"
import { TB303_STYLE } from "./gui-style"
import { TB303_CONTROL_GROUPS, TB303_PARAMETERS, type TB303ParameterId } from "./parameters"

type Values = Record<TB303ParameterId, number>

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

const LADDER_W_RES = Math.sqrt(90 / 47)

// The scope mirrors the processor's formulas, which run in the isolated worklet scope.
/** The cutoff once the envelope has moved it: 1 as a note starts, 0 when it has died away. */
function envelopeCutoff({ cutoff, envMod, filterMode }: Values, envelope: number): number {
	const devilFish = Math.max(0, Math.min(1, filterMode))
	const rawPos = Math.log(cutoff / 313.815) / Math.log(2394.412 / 313.815)
	const position = Math.max(-0.35, Math.min(1.35, rawPos))
	const low = 3.774 * envMod + 0.737
	const high = 4.1945 * envMod + 0.8643
	const depth = (low + position * (high - low)) * (1 + 0.25 * devilFish)
	const offset = 0.0483 * position + 0.2944
	const baseCutoff = cutoff * 2 ** (devilFish * 0.7 * (position - 0.5))
	const hz = baseCutoff * 2 ** (depth * (envelope - offset))
	return Math.max(15, hz / Math.sqrt(1 + (hz / 24000) ** 2))
}
/** RC coupling around the ladder, as pole and zero in radians per second. */
const BASE_INPUT_COUPLING = [97.5, 0, 38.5, 109.9, 4.45, 34, 20, 0]
const FEEDBACK_COUPLING = [97.5, 0, 38.5, 0, 578.1, 0, 20, 0, 4.45, 46.5, 7.41, 4.4]
function coupling(sections: number[], omega: number): { gain: number; phase: number } {
	let gain = 1,
		phase = 0
	for (let i = 0; i < sections.length; i += 2) {
		const pole = sections[i],
			zero = sections[i + 1]
		gain *= Math.hypot(zero, omega) / Math.hypot(pole, omega)
		phase += Math.atan2(omega, zero) - Math.atan2(omega, pole)
	}
	return { gain, phase }
}
/** The C18=0.018uF / C19=0.033uF diode ladder's small-signal response from 20 Hz to 20 kHz. */
function responsePath(cutoff: number, resonance: number, filterMode: number): string {
	const devilFish = Math.max(0, Math.min(1, filterMode))
	const r = -Math.expm1(-2.8 * resonance) / -Math.expm1(-2.8)
	const k = (18.1 + 6.4 * devilFish) * r
	const c17Pole = 578.1 * (1 - devilFish) + 180 * devilFish
	const inputSections = [c17Pole, 0, ...BASE_INPUT_COUPLING]
	const points: string[] = []
	for (let x = 0; x <= SCOPE_WIDTH; x += 2) {
		const hz = 20 * 1000 ** (x / SCOPE_WIDTH)
		const w = (hz / cutoff) * LADDER_W_RES
		const omega = 2 * Math.PI * hz
		const input = coupling(inputSections, omega)
		const feedback = coupling(FEEDBACK_COUPLING, omega)
		const real =
			(6 / 11) * w ** 4 -
			(115 / 11) * w ** 2 +
			1 +
			k * feedback.gain * Math.cos(feedback.phase)
		const imaginary =
			(90 / 11) * w - (47 / 11) * w ** 3 + k * feedback.gain * Math.sin(feedback.phase)
		const resMakeup = 1 + 2.0 * r
		const decibels =
			20 *
			Math.log10((1.06 * resMakeup * input.gain) / Math.max(1e-3, Math.hypot(real, imaginary)))
		points.push(scopePoint(x, Math.max(SCOPE_EDGE, Math.min(SCOPE_HEIGHT + 4, 20 - decibels))))
	}
	return `M${points.join("L")}`
}

const SCOPES: Partial<Record<keyof typeof TB303_CONTROL_GROUPS, (values: Values) => ScopePaths>> = {
	"Bass line": (v) => ({
		trace: `${responsePath(envelopeCutoff(v, 0), v.resonance, v.filterMode)}V${SCOPE_HEIGHT + 4}H-4Z`,
		ghost: responsePath(envelopeCutoff(v, 1), v.resonance, v.filterMode)
	})
}

export const destroyTB303Gui = destroySynthPanel
export async function createTB303Gui(node: any): Promise<HTMLElement> {
	const { host } = await createSynthPanel(node, {
		label: "TB-303 bass synthesizer",
		parameters: TB303_PARAMETERS,
		groups: TB303_CONTROL_GROUPS,
		captions: CAPTIONS,
		hints: HINTS,
		scopes: SCOPES,
		large: "cutoff",
		style: TB303_STYLE
	})
	return host
}
