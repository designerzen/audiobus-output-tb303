export const TB303_ID = "org.harmoneasy.tb303"
export const TB303_URL = "harmoneasy:tb303"

export const TB303_PARAMETERS = {
	tuning: { label: "Tuning", defaultValue: 0, minValue: -700, maxValue: 700, units: "cents" },
	slideTime: {
		label: "Slide Time",
		defaultValue: 0.06,
		minValue: 0.02,
		maxValue: 0.36,
		units: "s"
	},
	filterMode: {
		label: "Filter Mode",
		type: "choice",
		defaultValue: 0,
		minValue: 0,
		maxValue: 1,
		choices: ["Stock", "Devil Fish"]
	},
	cutoff: { label: "Cutoff Freq", defaultValue: 550, minValue: 180, maxValue: 3200, units: "Hz" },
	resonance: { label: "Resonance", defaultValue: 0.65, minValue: 0, maxValue: 1 },
	overdrive: { label: "VCF Overdrive", defaultValue: 0, minValue: 0, maxValue: 1 },
	envMod: { label: "Env Mod", defaultValue: 0.55, minValue: 0, maxValue: 1 },
	decay: { label: "Decay", defaultValue: 0.45, minValue: 0.2, maxValue: 2.5, units: "s" },
	accent: { label: "Accent", defaultValue: 0.65, minValue: 0, maxValue: 1 },
	accentDecay: {
		label: "Accent Decay",
		defaultValue: 0.2,
		minValue: 0.06,
		maxValue: 0.6,
		units: "s"
	},
	waveform: {
		label: "Waveform",
		type: "choice",
		defaultValue: 0,
		minValue: 0,
		maxValue: 1,
		choices: ["Saw", "Square"]
	},
	distMode: {
		label: "Distortion Mode",
		type: "choice",
		defaultValue: 0,
		minValue: 0,
		maxValue: 3,
		choices: ["Overdrive", "Diode", "Foldback", "Mackie"]
	},
	threshold: { label: "Distortion", defaultValue: 0, minValue: 0, maxValue: 1 },
	shape: { label: "Asymmetry", defaultValue: 0.5, minValue: 0, maxValue: 1 },
	tone: { label: "Tone", defaultValue: 0.65, minValue: 0, maxValue: 1 },
	delaySend: { label: "Delay Send", defaultValue: 0, minValue: 0, maxValue: 1 },
	delayFeedback: { label: "Delay Feedback", defaultValue: 0, minValue: 0, maxValue: 0.85 },
	delayTime: { label: "Delay Time", defaultValue: 0.45, minValue: 0.01, maxValue: 2, units: "s" },
	volume: { label: "Volume", defaultValue: 0.65, minValue: 0, maxValue: 1 }
}

export type TB303ParameterId = keyof typeof TB303_PARAMETERS

/** The front panel's modules, in signal order. */
export const TB303_CONTROL_GROUPS = {
	Oscillator: ["waveform", "tuning", "slideTime"],
	Filter: ["filterMode", "cutoff", "resonance", "overdrive"],
	Envelope: ["envMod", "decay", "accent", "accentDecay"],
	Distortion: ["distMode", "threshold", "shape", "tone"],
	Delay: ["delaySend", "delayFeedback", "delayTime"],
	Output: ["volume"]
} satisfies Record<string, TB303ParameterId[]>

export const TB303_DESCRIPTOR = {
	identifier: TB303_ID,
	name: "TB-303",
	vendor: "Harmoneasy",
	description:
		"Authentic TB-303 virtual analogue bass synthesizer with Q8 waveshaper, nonlinear diode ladder, Devil Fish mods, RC slide and gimmick accents, acid overdrive and delay",
	version: "2.2.0",
	apiVersion: "2.0.0",
	keywords: ["303", "acid", "bass", "monophonic", "devil fish"],
	category: ["Instrument"],
	path: TB303_URL,
	isInstrument: true,
	hasAudioInput: false,
	hasAudioOutput: true,
	hasMidiInput: true,
	hasMidiOutput: false
}
