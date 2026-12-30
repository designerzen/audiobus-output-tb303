import { make } from "./panel/controls"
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
	slideTime: "Slide",
	filterMode: "Mode",
	cutoff: "Cutoff",
	overdrive: "Overdrive",
	accentDecay: "Acc Decay",
	distMode: "Mode",
	threshold: "Drive",
	shape: "Shape",
	tone: "Tone",
	delaySend: "Send",
	delayFeedback: "Feedback",
	delayTime: "Time"
}

const BOTTOM = SCOPE_HEIGHT - 1
const LADDER_W_RES = Math.sqrt(90 / 47)

// The scopes mirror the processor's formulas, which run in the isolated worklet scope.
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
	return Math.min(20000, Math.max(15, baseCutoff * 2 ** (depth * (envelope - offset))))
}
/** The raw oscillator: sawtooth or Q8 waveshaped hollow square with sloped edges. */
function oscillatorPath(waveform: number, cents: number): string {
	const cycles = 2 * 2 ** (cents / 1200)
	const mid = SCOPE_HEIGHT / 2
	const amp = SCOPE_HEIGHT / 2 - SCOPE_EDGE - 3
	const points: string[] = []
	const duty = 0.645
	const thresh = 2 * duty - 1
	for (let x = 0; x <= SCOPE_WIDTH; x += 1.5) {
		const phase = ((x / SCOPE_WIDTH) * cycles) % 1
		const rawSaw = 2 * phase - 1
		let sample: number
		if (waveform) {
			const q8 = Math.tanh(16 * (thresh - rawSaw))
			const droop = 0.22 * (phase - 0.5)
			sample = (q8 - droop) * 0.82
		} else {
			sample = rawSaw - 0.035 * (rawSaw * rawSaw - 1 / 3)
		}
		points.push(scopePoint(x, mid - sample * amp))
	}
	return `M${points.join("L")}`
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
/** Smooth ~3.4 ms RC attack then exponential decay to a tenth over `decay` seconds. */
function decayPath(height: number, decay: number): string {
	const points: string[] = [scopePoint(0, BOTTOM)]
	for (let x = 2; x <= SCOPE_WIDTH; x += 4) {
		const t = 2.5 * (x / SCOPE_WIDTH) ** 2
		const env = t < 0.0034 ? t / 0.0034 : 10 ** (-(t - 0.0034) / decay)
		const level = height * env
		points.push(scopePoint(x, BOTTOM - level * (BOTTOM - SCOPE_EDGE)))
	}
	return `M${points.join("L")}`
}
/** Two cycles of a sine through the selected distortion mode. */
function distortPath(amount: number, shape: number, mode: number): string {
	const points: string[] = []
	const mid = SCOPE_HEIGHT / 2
	const amp = SCOPE_HEIGHT / 2 - SCOPE_EDGE
	for (let x = 0; x <= SCOPE_WIDTH; x += 1.5) {
		let sample = Math.sin((4 * Math.PI * x) / SCOPE_WIDTH) * 0.75
		if (amount > 0.0005) {
			if (mode < 0.5) {
				const drive = 1 + 16 * amount * amount
				const s = sample * drive
				const negScale = 1 - 0.5 * shape
				sample =
					s >= 0 ? Math.tanh(s) : Math.tanh(s * negScale) / (0.65 + 0.35 * negScale)
				sample *= 0.9 / (1 + 0.15 * amount)
			} else if (mode < 1.5) {
				const drive = 1 + 42 * amount * amount
				const s = sample * drive
				const asym = s >= 0 ? 1 : 1 - 0.45 * shape
				const sa = s * asym
				sample = (sa / (1 + Math.abs(sa) ** 2.4) ** (1 / 2.4)) * 0.92
			} else if (mode < 2.5) {
				const threshold = 1 - 0.9 * amount
				if (Math.abs(sample) > threshold) {
					const mixed = (1 - shape) * Math.sign(sample) * threshold + shape * sample
					sample =
						Math.abs(Math.abs((mixed - threshold) % (4 * threshold)) - 2 * threshold) -
						threshold
				}
				sample /= threshold
			} else {
				const drive = 1 + 68 * amount * amount
				const biased = sample * drive + 0.08 * shape
				const s = biased * (biased >= 0 ? 1 : 0.92)
				const a = Math.abs(s)
				sample = (s / (1 + a * a * a * a) ** 0.25) * 0.94
			}
		}
		points.push(scopePoint(x, mid - Math.max(-1, Math.min(1, sample)) * amp))
	}
	return `M${points.join("L")}`
}
/** The note and its echoes over four seconds. */
function echoPath(send: number, feedback: number, time: number): string {
	let path = ""
	const bar = (seconds: number, level: number) => {
		path += `M${scopePoint(4 + (seconds / 4) * (SCOPE_WIDTH - 8), BOTTOM)}V${(BOTTOM - level * (BOTTOM - SCOPE_EDGE)).toFixed(1)}`
	}
	bar(0, 1)
	for (let at = time, level = send; at <= 4 && level > 0.02; at += time, level *= feedback) {
		bar(at, level)
	}
	return path
}

const SCOPES: Partial<Record<keyof typeof TB303_CONTROL_GROUPS, (values: Values) => ScopePaths>> = {
	Oscillator: (v) => ({ trace: oscillatorPath(Math.round(v.waveform), v.tuning) }),
	Filter: (v) => ({
		trace: `${responsePath(envelopeCutoff(v, 0), v.resonance, v.filterMode)}V${SCOPE_HEIGHT + 4}H-4Z`,
		ghost: responsePath(envelopeCutoff(v, 1), v.resonance, v.filterMode)
	}),
	Envelope: (v) => ({
		trace: `${decayPath(v.envMod, v.decay)}V${SCOPE_HEIGHT + 4}H-4Z`,
		ghost: v.accent ? decayPath(v.accent, v.accentDecay) : ""
	}),
	Distortion: (v) => ({ trace: distortPath(v.threshold, v.shape, Math.round(v.distMode)) }),
	Delay: (v) => ({ trace: echoPath(v.delaySend, v.delayFeedback, v.delayTime) })
}

function hint(term: string, text: string): HTMLElement {
	return make("p", "hint", make("strong", "", term), ` ${text}`)
}

export const destroyTB303Gui = destroySynthPanel
export async function createTB303Gui(node: any): Promise<HTMLElement> {
	const { host, root } = await createSynthPanel(node, {
		label: "TB-303 bass synthesizer",
		parameters: TB303_PARAMETERS,
		groups: TB303_CONTROL_GROUPS,
		captions: CAPTIONS,
		scopes: SCOPES,
		large: "cutoff",
		beside: ["Oscillator"],
		style: TB303_STYLE
	})
	root.querySelector('[data-module="output"] .knobs')!.append(
		make(
			"div",
			"playing",
			hint("Slide:", "overlap two notes."),
			hint("Accent:", "play at velocity 100 or more.")
		)
	)
	return host
}
