import type { CutoffSweep, Step } from "./patterns"

const BASE_MIDI_C2 = 36
/** The hardware drops its gate halfway through the fourth of a step's six clock pulses. */
const GATE_LENGTH = 3.5 / 6
/** Long enough for the synth to see both notes held, which is what makes it slide. */
const TIE_OVERLAP = 0.002

/** Where the cutoff knob is, `position` steps after play began. The top of the turn drifts, as a hand's does. */
export function sweptCutoff({ low, high, steps }: CutoffSweep, position: number): number {
	const turn = 0.5 - 0.5 * Math.cos((2 * Math.PI * position) / steps)
	const reach = 0.85 + 0.15 * Math.sin((2 * Math.PI * position) / (steps * 4.3))
	return low * (high / low) ** (turn * reach)
}

export interface TimedMidi {
	time: number
	bytes: [number, number, number]
}

/**
 * The MIDI for one step. A slid step keeps its note held into the next, so the synth glides there
 * without starting its envelopes again; on the same pitch it just goes on. Returns the note still
 * held, to pass to the next step.
 */
export function playStep(
	step: Step,
	time: number,
	duration: number,
	held: number | null,
	transpose = 0
): { messages: TimedMidi[]; held: number | null } {
	if (!step.gate) {
		return {
			messages: held === null ? [] : [{ time, bytes: [0x80, held, 0] }],
			held: null
		}
	}
	const midi = BASE_MIDI_C2 + step.note + step.octave * 12 + transpose
	const messages: TimedMidi[] = []
	// A held note keeps the accent it started with.
	if (held !== midi || step.accent) {
		messages.push({ time, bytes: [0x90, midi, step.accent ? 120 : 80] })
	}
	if (held !== null && held !== midi) {
		messages.push({ time: time + TIE_OVERLAP, bytes: [0x80, held, 0] })
	}
	if (!step.slide) {
		messages.push({ time: time + duration * GATE_LENGTH, bytes: [0x80, midi, 0] })
	}
	return { messages, held: step.slide ? midi : null }
}
