import type { TB303ParameterId } from "../src/parameters"

export interface Step {
	/** Pitch class 0..11 (C..B) */
	note: number
	/** Octave offset -1, 0, +1 around C2 (MIDI 36) */
	octave: -1 | 0 | 1
	gate: boolean
	accent: boolean
	/** Glides from this step into the next, as the hardware's slide flag does. */
	slide: boolean
}
export interface AcidPattern {
	name: string
	bpm: number
	steps: Step[]
}
export type SoundValues = Partial<Record<TB303ParameterId, number>>
export interface AcidPatch {
	name: string
	values: SoundValues
}

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const

/** Reads sixteen steps such as "C2! C3~ - G1!~": a note, then ! for accent and ~ for slide. */
export function parseSteps(text: string): Step[] {
	return text
		.trim()
		.split(/\s+/)
		.map((token) => {
			if (token === "-") {
				return { note: 0, octave: 0, gate: false, accent: false, slide: false }
			}
			const [, name, octave, flags] = /^([A-G]#?)([123])([!~]*)$/.exec(token) ?? []
			const note = NOTE_NAMES.indexOf(name as (typeof NOTE_NAMES)[number])
			if (note < 0) {
				throw new Error(`Unknown step "${token}"`)
			}
			return {
				note,
				octave: (Number(octave) - 2) as Step["octave"],
				gate: true,
				accent: flags.includes("!"),
				slide: flags.includes("~")
			}
		})
}
const pattern = (name: string, bpm: number, steps: string): AcidPattern => ({
	name,
	bpm,
	steps: parseSteps(steps)
})

export const PATTERN_GROUPS: Record<string, AcidPattern[]> = {
	"Classic Acid": [
		pattern("Higher State", 132, "G2!~ G2~ G1~ G2! G2~ G1!~ B2 G2 B2! G2! G1~ B2 G2! G2 G1~ B2!"),
		pattern("Acid Tracks", 126, "G2! G2~ G1 G2 A#2 A#1~ A#1! A#2 G2! G2~ G1 G2 C2 A#1~ A#2! G2"),
		pattern("Da Funk", 111, "A#1~ F3 D2~ C3 A#2!~ G2 F#1!~ G#2 A#2~ A1 C3~ D3!~ F2 D2~ F1~ D#2"),
		pattern("Acperience 1", 136, "G2!~ G2 F#2!~ E1!~ F1!~ E1!~ C1!~ C#2! A1! G2~ G3! G3!~ F#2~ E2!~ D2~ G2"),
		pattern("Confusion (Blade)", 138, "G2! G2~ G1~ G2 - A#1!~ A#2 - A#1! - A#2~ A#2 A#2! A#1 - A#2!~"),
		pattern("Everybody Needs a 303", 132, "D2! D2 C2~ D2 G2! D2 D2 D2 C3!~ D2 F2~ D2 A2! C3~ D2 C3!"),
		pattern("Voodoo Ray", 124, "- - E2! - C#3! C#3~ A2! - - A2~ A1 - A2! G2!~ G2~ G1!"),
		pattern("Acid Phase", 138, "B2!~ B2 C#1! G#2! D1!~ D#2 D1 - C#3~ F#1 C#2 - G#2!~ D1 G#2 -"),
		pattern("Acid Thunder", 126, "D#2!~ D#2 F#2!~ E2 E2 E2 G2!~ G1 G2 C3!~ C2 B2~ D2 D2 D#2!~ D#1"),
		pattern("Flow Coma", 130, "A1!~ C3~ E3! - G2~ A2!~ D3 - A1!~ E2~ F3! - G2~ E2!~ D2 A1!"),
		pattern("Stakker Humanoid", 126, "F2!~ F3 - F2~ F1! - F2~ G#2! - C2 F1~ C2! - D#3~ C2 -"),
		pattern("This Is Acid", 125, "E2! E1 E2!~ G2 E2! - B1~ E2! E2 D2!~ E2 G2! - E1~ B2!~ G2"),
		pattern("Land of Confusion", 124, "C2! C2~ C3! - D#2~ C2 G2! - A#1~ C2! C3~ G2 D#2! - A#1~ C2!"),
		pattern("Box Energy", 124, "A1! - A2~ A1! C2!~ A1 - G1~ A1! A2~ E2! A1 G2!~ E2 C2~ A1"),
		pattern("Don't Laugh", 128, "F1! F1~ F2! F1 G#1!~ F1 - C2! F1~ F2! D#2~ C2! F1 G#1!~ C2~ F1"),
		pattern("Acid Eiffel", 128, "D2!~ A2 F2!~ D3 A2~ F2 D2! C3!~ A2~ F2 D2! A1~ D2 F2!~ A2~ D3"),
		pattern("No Way Back", 122, "C2!~ D#2~ G2 C3! A#2~ G2 C2~ D#2! F2~ G2 C2~ G#2! G2~ D#2 C2 C2!"),
		pattern("I've Lost Control", 122, "C2!~ C3~ D#2! C2 G#1~ C2! C2~ A#2! C2 C3!~ G2 C2!~ D#2 C2! C1~ C2!"),
		pattern("What Time Is Love?", 120, "E2!~ G3 E2 B1!~ E2 F#2 G2!~ E2 E2!~ A3 G2 E2!~ D2 E2 B2!~ E2"),
		pattern("The First Rebirth", 142, "F2!~ F3 G#2! C3~ F2! F3!~ D#3 C3~ G#2! F2~ C3! D#3~ F3! C3!~ G#2~ F2"),
		pattern("Rez", 132, "D2! F2~ A2! D3~ C3 A2!~ F2 D2!~ A2 C3!~ A2 F2! G2~ A2! F2~ D2"),
		pattern("Set Up 707", 134, "G1! G2~ A#2! G1 - D2!~ G2 G1! F2~ G2! A#2~ G1 - C2!~ D2~ G1"),
		pattern("Plasticine", 130, "C2! - C2~ C3! - G2~ C2! - D#2~ C2! - A#1~ C2! C3~ G2 -"),
		pattern("Analogue Bubblebath", 132, "A2!~ E3 C3!~ A2 G2~ E2! A1~ C2! E2~ G2! A2!~ C3 B2~ G2! E2~ A2"),
		pattern("Digeridoo", 140, "E1! E1~ E2! E1 G1!~ E1 E2!~ D2 E1! E1~ B1! E2!~ G2 E1! D2~ E1"),
		pattern("We Are Phuture", 124, "A1! A2~ A1 - C2!~ A1 E2! - A1~ G2! E2~ C2 A1! - G1~ A2!"),
		pattern("Cafe del Mar", 134, "G2!~ A#2 D3!~ G3 F3!~ D3 A#2!~ G2 C3!~ D#3 G3!~ F3 D3!~ A#2 C3~ D3"),
		pattern("Acid Over", 125, "F#1! F#2~ F#1 A1!~ F#1 - C#2! F#1~ E2! F#2~ C#2 A1! - E1~ F#2!~ A1")
	],
	Grooves: [
		pattern("Squelch Runner", 136, "A1! A2~ C2 A1! E2!~ G2 A1 C3!~ A1 A2! G2!~ E2 D2! C2~ A1! G1~"),
		pattern("Warehouse", 124, "A1! A1 A2!~ A1 - A1 C2~ A1! A1 A2!~ G2 - A1! E2~ G2! A1"),
		pattern("Jack the Box", 122, "F1! F1 - F2!~ F1 - G#1~ F1! F1 - D#2!~ F2 - F1 C2!~ A#1"),
		pattern("Basement", 128, "E1! E2~ E1 E1! G1~ E1 - E2! E1 D2!~ E2 E1! - B1~ E1! D2~")
	],
	Slides: [
		pattern("Rubber Band", 124, "C2!~ C3~ C2 - C2!~ D#3~ C2 - C2!~ C3~ G2~ C2 - A#2!~ C3~ C1"),
		pattern("Octave Glide", 128, "A1!~ A2 A1~ A2! A1 - A2!~ A1 C2~ C3! C2 - G1!~ G2 G1~ G2"),
		pattern("Long Bend", 118, "D2!~ D3~ A2~ D2 - D2 F2!~ D2 C2!~ C3~ G2~ D2 - D2! A2~ F2"),
		pattern("Slippery", 132, "E2!~ G2~ E2~ B1 E2! - E3!~ D3~ B2~ G2 E2! - G2~ A2!~ G2 E1"),
		pattern("Sirens", 138, "G1! G3!~ G2 G1 G1~ G3! F3~ G1 G1! D3!~ G2 G1 A#1~ G3! D3~ G1"),
		pattern("Snake", 126, "C2! C#2~ C2~ D#2 C2! - F#2!~ F2~ D#2~ C2 C3! A#2~ F#2~ F2 D#2!~ C#2")
	],
	Accents: [
		pattern("Build Up", 130, "A1! A1! A1! A1!~ A2 - A1 A1 A1! A1! A1! C2!~ C3 A1 G2~ A1"),
		pattern("Three Three Two", 126, "D2! D2 D2~ F2! D2 C2~ D2! D3 D2! D2 A2~ D2! D2 C3~ A2! F2!"),
		pattern("Hammer", 140, "E1! E1! - E2!~ E1! E1! G2~ E1 E1! E1! - D2!~ E2! E1! B1~ E1"),
		pattern("Off Beat", 128, "C2 - C2!~ C3 C2 - D#2!~ C2 C2 - G2!~ C2 A#1 C2 C3!~ A#2!"),
		pattern("Stabs", 134, "F2! - F1 F3!~ F1 - F2! G#2~ F1 F1 C3!~ F1 - F2! F3!~ D#2")
	],
	Hypnotic: [
		pattern("Sparse", 128, "C2! - - C2~ G2 - D#2! - C2 - A#1~ C2! - G2!~ F2 -"),
		pattern("Two Notes", 125, "A1! A1 - A1~ A2 A1! - A1 A1! - A1~ A2! A1 - A2!~ A1"),
		pattern("Undertow", 120, "G1! - G1 G2~ G1 - - A#1! G1 - F1~ G1! - G1 D2!~ G1"),
		pattern("Sleepwalk", 116, "D2! - A1~ D2 - F2!~ D2 - D2 - C2~ D2! - - A2!~ D2"),
		pattern("Tunnel", 132, "E1! E1 E1~ E2 E1! E1 E1 F1!~ E1 E1! E1~ E2 E1 G1!~ E1 D1")
	],
	Wild: [
		pattern("Hollow Funk", 122, "D2! - D2~ F2! A2 D3!~ C3 - D2 F2!~ G2! A2 - C3!~ A2 G2~"),
		pattern("Screamer", 144, "E1! E2!~ E3! G2 E1~ B2! A#2!~ G2 E1! E2~ D2! E2!~ G2! E3!~ B2 E1!"),
		pattern("Phrygian", 138, "E2! F2~ E2 E3!~ D3 E2! G2~ F2 E2! F3!~ E3 C3 B2!~ G2 F2!~ E2"),
		pattern("Chromatic", 142, "C2! C3!~ B2 A#2!~ A2 C2! G#2~ G2 C2! F#2!~ F2 C2 C3!~ C1 D#2~ D2!"),
		pattern("Broken Robot", 150, "A1! A3!~ A1 - D#2!~ A1 A1! G3~ A1! - A2~ A#2! A1 D#3!~ A2~ A1")
	]
}
export const ACID_PATTERNS: AcidPattern[] = Object.values(PATTERN_GROUPS).flat()

/** The knobs, in panel order. Everything left out keeps its default. */
const sound = (
	name: string,
	waveform: "saw" | "square",
	[cutoff, resonance, envMod, decay, accent]: [number, number, number, number, number],
	extras: SoundValues = {}
): AcidPatch => ({
	name,
	values: {
		waveform: waveform === "square" ? 1 : 0,
		cutoff,
		resonance,
		envMod,
		decay,
		accent,
		...extras
	}
})
const drive = (type: "soft" | "hard" | "fold" | "console", threshold: number, shape = 0.5, tone = 0.65) => ({
	distMode: ["soft", "hard", "fold", "console"].indexOf(type),
	threshold,
	shape,
	tone
})
const echo = (delayTime: number, delayFeedback: number, delaySend: number) => ({
	delayTime,
	delayFeedback,
	delaySend
})
const EXTENDED = { filterMode: 1 }

export const SOUND_GROUPS: Record<string, AcidPatch[]> = {
	"Straight from the box": [
		sound("Classic saw", "saw", [480, 0.8, 0.62, 0.42, 0.85]),
		sound("Hollow square", "square", [420, 0.76, 0.58, 0.5, 0.8]),
		sound("Wet squelch", "saw", [360, 0.94, 0.72, 0.36, 0.9]),
		sound("Rubber", "square", [330, 0.86, 0.5, 0.26, 0.85], { slideTime: 0.08 }),
		sound("Slow wow", "saw", [300, 0.92, 0.45, 1.3, 1]),
		sound("Plucked", "saw", [260, 0.7, 0.85, 0.2, 0.8]),
		sound("Open and bright", "saw", [1500, 0.6, 0.4, 0.8, 0.75]),
		sound("Closed and moody", "square", [220, 0.82, 0.38, 0.6, 0.95])
	],
	Driven: [
		sound("Higher State", "square", [540, 0.95, 0.75, 0.72, 0.95], {
			slideMode: 1,
			slideTime: 0.085,
			overdrive: 0.1,
			...drive("console", 0.42, 0.6, 0.74)
		}),
		sound("Warm drive", "saw", [420, 0.82, 0.62, 0.4, 0.9], drive("soft", 0.32, 0.5, 0.6)),
		sound("Fuzz", "saw", [520, 0.88, 0.65, 0.36, 0.95], drive("hard", 0.42, 0.65, 0.6)),
		sound("Ripped square", "square", [380, 0.92, 0.7, 0.45, 0.95], drive("hard", 0.36, 0.4, 0.66)),
		sound("Hot console", "saw", [640, 0.9, 0.66, 0.5, 0.95], drive("console", 0.36, 0.45, 0.7)),
		sound("Metal fold", "saw", [450, 0.84, 0.6, 0.34, 0.9], drive("fold", 0.4, 0.4, 0.55))
	],
	"Extended filter": [
		sound("Screamer", "saw", [620, 0.9, 0.75, 0.38, 0.95], {
			...EXTENDED,
			overdrive: 0.3,
			slideTime: 0.09,
			accentDecay: 0.16,
			...drive("soft", 0.28, 0.6, 0.68)
		}),
		sound("Whistler", "square", [700, 0.86, 0.55, 0.55, 0.9], { ...EXTENDED, slideTime: 0.14 }),
		sound("Liquid", "saw", [340, 0.84, 0.6, 0.7, 0.9], { ...EXTENDED, slideTime: 0.12, accentDecay: 0.34 }),
		sound("Laser", "saw", [900, 0.88, 0.95, 0.22, 1], { ...EXTENDED, accentDecay: 0.1 }),
		sound("Overfed", "square", [480, 0.8, 0.6, 0.45, 0.9], { ...EXTENDED, overdrive: 0.65 })
	],
	Deep: [
		sound("Sub bass", "square", [240, 0.35, 0.35, 0.65, 0.7], { ...EXTENDED, slideTime: 0.11 }),
		sound("Round", "saw", [280, 0.5, 0.42, 0.4, 0.75], { ...EXTENDED, slideTime: 0.08 }),
		sound("Heavy", "saw", [300, 0.6, 0.5, 0.34, 0.85], { ...EXTENDED, ...drive("soft", 0.36, 0.3, 0.45) })
	],
	Echoes: [
		sound("Dub echo", "saw", [380, 0.84, 0.68, 0.28, 0.9], echo(0.351, 0.55, 0.38)),
		sound("Ping", "square", [520, 0.9, 0.7, 0.24, 0.9], echo(0.238, 0.4, 0.3)),
		sound("Far away", "saw", [340, 0.88, 0.55, 0.6, 0.9], { slideTime: 0.1, ...echo(0.476, 0.68, 0.42) }),
		sound("Acid rain", "saw", [600, 0.92, 0.7, 0.32, 0.95], {
			...drive("hard", 0.3, 0.5, 0.6),
			...echo(0.357, 0.5, 0.28)
		})
	]
}
export const ACID_PATCHES: AcidPatch[] = Object.values(SOUND_GROUPS).flat()

const between = (low: number, high: number) => low + Math.random() * (high - low)
const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]
const shuffled = <T>(items: T[]): T[] =>
	items
		.map((item) => ({ item, order: Math.random() }))
		.sort((a, b) => a.order - b.order)
		.map(({ item }) => item)

const pitchOf = (step: Step) => step.octave * 12 + step.note
/** A slide is only heard when it runs into another note at a different pitch. */
export function isAudibleSlide(steps: Step[], index: number): boolean {
	const step = steps[index]
	const next = steps[(index + 1) % steps.length]
	return step.gate && step.slide && next.gate && pitchOf(next) !== pitchOf(step)
}

const SCALES = [
	[0, 3, 5, 7, 10],
	[0, 2, 3, 5, 7, 8, 10],
	[0, 1, 3, 5, 7, 8, 10],
	[0, 3, 5, 6, 7, 10]
]
/** A new line on one root, always with slides you can hear and accents that stack. */
export function randomAcidSteps(): Step[] {
	const root = pick([-5, -3, -1, 0, 2, 4])
	const scale = pick(SCALES)
	const steps: Step[] = Array.from({ length: 16 }, (_, index) => {
		const gate = index === 0 || Math.random() < 0.82
		// Acid lines lean on the root and leap by octaves more than they walk the scale.
		const degree = index === 0 || Math.random() < 0.45 ? 0 : pick(scale)
		const pitch = Math.max(-12, Math.min(23, root + degree + pick([0, 0, 0, 12, 12, -12])))
		return {
			note: (pitch + 12) % 12,
			octave: Math.floor(pitch / 12) as Step["octave"],
			gate,
			accent: false,
			slide: false
		}
	})

	const slides = 3 + Math.floor(Math.random() * 3)
	for (const index of shuffled(steps.map((_, i) => i)).slice(0, slides)) {
		const step = steps[index]
		const next = steps[(index + 1) % 16]
		step.gate = next.gate = step.slide = true
		if (pitchOf(step) === pitchOf(next)) {
			// Moving the later of the pair keeps the line starting on its root.
			const moved = index === 15 ? step : next
			moved.octave = (moved.octave === 1 ? 0 : moved.octave + 1) as Step["octave"]
		}
	}
	// Moving a note can level it with the one after, which would silence that slide.
	steps.forEach((step, index) => {
		step.slide = isAudibleSlide(steps, index)
	})

	// Two accents in a row push the filter higher the second time.
	const run = Math.floor(Math.random() * 15)
	steps[run].gate = steps[run + 1].gate = true
	steps[run].accent = steps[run + 1].accent = true
	const others = shuffled(steps.filter((step) => step.gate && !step.accent))
	for (const step of others.slice(0, 2 + Math.floor(Math.random() * 3))) {
		step.accent = true
	}
	return steps.filter((_, index) => isAudibleSlide(steps, index)).length >= 2
		? steps
		: randomAcidSteps()
}

/** A new sound kept to settings where the squelch, slides and accents all still speak. */
export function randomSound(): SoundValues {
	const extended = Math.random() < 0.3
	const driven = Math.random() < 0.5
	const echoing = Math.random() < 0.25
	// The extended filter is already hot; much drive after it would flatten the accents.
	return {
		waveform: Math.random() < 0.6 ? 0 : 1,
		cutoff: 240 * (700 / 240) ** Math.random(),
		resonance: between(0.68, extended ? 0.86 : 0.92),
		envMod: between(0.35, 0.75),
		decay: 0.22 * (1.2 / 0.22) ** Math.random(),
		accent: between(0.85, 1),
		filterMode: extended ? 1 : 0,
		overdrive: Math.random() < 0.3 ? between(0.1, 0.45) : 0,
		slideTime: Math.random() < 0.5 ? 0.06 : between(0.05, 0.14),
		accentDecay: Math.random() < 0.6 ? 0.15 : between(0.12, 0.3),
		...(driven && drive(pick(extended ? ["soft", "hard"] : ["soft", "hard", "console"]), between(0.18, extended ? 0.28 : 0.42), between(0.3, 0.7), between(0.5, 0.75))),
		...(echoing && echo(between(0.2, 0.48), between(0.25, 0.6), between(0.15, 0.4)))
	}
}
