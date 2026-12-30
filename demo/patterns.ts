import type { TB303ParameterId } from "../src/parameters"

export interface Step {
	/** Pitch class 0..11 (C..B) */
	note: number
	/** Octave offset -1, 0, +1 around C2 (MIDI 36) */
	octave: -1 | 0 | 1
	gate: boolean
	accent: boolean
	slide: boolean
}

export interface AcidPattern {
	name: string
	bpm: number
	steps: Step[]
}

export interface AcidPatch {
	name: string
	values: Partial<Record<TB303ParameterId, number>>
}

const s = (
	note: number,
	octave: -1 | 0 | 1 = 0,
	gate = true,
	accent = false,
	slide = false
): Step => ({ note, octave, gate, accent, slide })
const rest = (): Step => ({ note: 0, octave: 0, gate: false, accent: false, slide: false })

export const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const

export const ACID_PATTERNS: AcidPattern[] = [
	{
		name: "Higher State of Consciousness",
		bpm: 126,
		steps: [
			// Iconic Josh Wink 1995 G / B / octave-down chained-slide acid pattern
			s(7, 0, true, true, true),
			s(7, 0, true, false, true),
			s(7, -1, true, false, true),
			s(7, 0, true, true, false),
			rest(),
			s(7, -1, true, true, true),
			s(11, 0, true, false, false),
			rest(),
			s(11, 0, true, true, false),
			s(7, 0, true, false, true),
			s(7, -1, true, true, true),
			s(11, 0, true, false, false),
			s(7, 0, true, true, false),
			s(7, 0, true, false, false),
			rest(),
			s(11, 0, true, true, false)
		]
	},
	{
		name: "Acid Tracks (Classic)",
		bpm: 126,
		steps: [
			s(0, 0, true, true, false),
			s(0, 0, true, false, false),
			s(0, 1, true, false, true),
			s(3, 0, true, true, false),
			rest(),
			s(0, 0, true, false, true),
			s(7, 0, true, true, false),
			s(5, 0, true, false, false),
			s(0, 0, true, true, false),
			s(0, 1, true, true, true),
			s(10, 0, true, false, false),
			s(7, 0, true, false, true),
			s(3, 0, true, true, false),
			rest(),
			s(10, -1, true, false, true),
			s(0, 0, true, true, false)
		]
	},
	{
		name: "Squelch Runner",
		bpm: 136,
		steps: [
			s(9, -1, true, true, false),
			s(9, 0, true, false, true),
			s(0, 0, true, false, false),
			s(9, -1, true, true, false),
			s(4, 0, true, true, true),
			s(7, 0, true, false, false),
			s(9, -1, true, false, false),
			s(0, 1, true, true, true),
			s(9, -1, true, false, false),
			s(9, 0, true, true, false),
			s(7, 0, true, true, true),
			s(4, 0, true, false, false),
			s(2, 0, true, true, false),
			s(0, 0, true, false, true),
			s(9, -1, true, true, false),
			s(7, -1, true, false, true)
		]
	},
	{
		name: "Hollow Square Funk",
		bpm: 122,
		steps: [
			s(2, 0, true, true, false),
			rest(),
			s(2, 0, true, false, true),
			s(5, 0, true, true, false),
			s(9, 0, true, false, false),
			s(2, 1, true, true, true),
			s(0, 1, true, false, false),
			rest(),
			s(2, 0, true, false, false),
			s(5, 0, true, true, true),
			s(7, 0, true, true, false),
			s(9, 0, true, false, false),
			rest(),
			s(0, 1, true, true, true),
			s(9, 0, true, false, false),
			s(7, 0, true, false, true)
		]
	},
	{
		name: "Devil Fish Scream",
		bpm: 144,
		steps: [
			s(4, -1, true, true, false),
			s(4, 0, true, true, true),
			s(4, 1, true, true, false),
			s(7, 0, true, false, false),
			s(4, -1, true, false, true),
			s(11, 0, true, true, false),
			s(10, 0, true, true, true),
			s(7, 0, true, false, false),
			s(4, -1, true, true, false),
			s(4, 0, true, false, true),
			s(2, 0, true, true, false),
			s(4, 0, true, true, true),
			s(7, 0, true, true, false),
			s(4, 1, true, true, true),
			s(11, 0, true, false, false),
			s(4, -1, true, true, false)
		]
	},
	{
		name: "Hypnotic Minimal",
		bpm: 128,
		steps: [
			s(0, 0, true, true, false),
			rest(),
			rest(),
			s(0, 0, true, false, true),
			s(7, 0, true, false, false),
			rest(),
			s(3, 0, true, true, false),
			rest(),
			s(0, 0, true, false, false),
			rest(),
			s(10, -1, true, false, true),
			s(0, 0, true, true, false),
			rest(),
			s(7, 0, true, true, true),
			s(5, 0, true, false, false),
			rest()
		]
	}
]

export const ACID_PATCHES: AcidPatch[] = [
	{
		name: "Higher State (Mackie CR-1604)",
		values: {
			waveform: 1,
			tuning: 0,
			slideTime: 0.06,
			filterMode: 0,
			cutoff: 540,
			resonance: 0.96,
			overdrive: 0.14,
			envMod: 0.78,
			decay: 0.72,
			accent: 0.9,
			accentDecay: 0.2,
			distMode: 3,
			threshold: 0.72,
			shape: 0.65,
			tone: 0.74,
			delaySend: 0,
			delayFeedback: 0
		}
	},
	{
		name: "Stock Acid Saw",
		values: {
			waveform: 0,
			tuning: 0,
			slideTime: 0.06,
			filterMode: 0,
			cutoff: 480,
			resonance: 0.78,
			overdrive: 0,
			envMod: 0.62,
			decay: 0.42,
			accent: 0.8,
			accentDecay: 0.2,
			distMode: 0,
			threshold: 0,
			shape: 0.5,
			tone: 0.65,
			delaySend: 0,
			delayFeedback: 0
		}
	},
	{
		name: "Hollow Q8 Square",
		values: {
			waveform: 1,
			tuning: 0,
			slideTime: 0.06,
			filterMode: 0,
			cutoff: 420,
			resonance: 0.72,
			overdrive: 0.12,
			envMod: 0.58,
			decay: 0.5,
			accent: 0.75,
			accentDecay: 0.2,
			distMode: 0,
			threshold: 0,
			shape: 0.45,
			tone: 0.7,
			delaySend: 0.18,
			delayFeedback: 0.35,
			delayTime: 0.34
		}
	},
	{
		name: "Devil Fish Scream",
		values: {
			waveform: 0,
			tuning: 0,
			slideTime: 0.09,
			filterMode: 1,
			cutoff: 620,
			resonance: 0.92,
			overdrive: 0.48,
			envMod: 0.78,
			decay: 0.38,
			accent: 0.95,
			accentDecay: 0.14,
			distMode: 0,
			threshold: 0.35,
			shape: 0.6,
			tone: 0.68,
			delaySend: 0.15,
			delayFeedback: 0.3,
			delayTime: 0.31
		}
	},
	{
		name: "DS-1 Acid Fuzz",
		values: {
			waveform: 0,
			tuning: 0,
			slideTime: 0.06,
			filterMode: 0,
			cutoff: 520,
			resonance: 0.85,
			overdrive: 0.3,
			envMod: 0.65,
			decay: 0.36,
			accent: 0.88,
			accentDecay: 0.18,
			distMode: 1,
			threshold: 0.58,
			shape: 0.65,
			tone: 0.55,
			delaySend: 0.12,
			delayFeedback: 0.25
		}
	},
	{
		name: "Deep Sub Bass",
		values: {
			waveform: 1,
			tuning: 0,
			slideTime: 0.11,
			filterMode: 1,
			cutoff: 240,
			resonance: 0.35,
			overdrive: 0.18,
			envMod: 0.32,
			decay: 0.65,
			accent: 0.55,
			accentDecay: 0.24,
			distMode: 0,
			threshold: 0.15,
			shape: 0.3,
			tone: 0.42,
			delaySend: 0,
			delayFeedback: 0
		}
	},
	{
		name: "Dub Acid Delay",
		values: {
			waveform: 0,
			tuning: 0,
			slideTime: 0.075,
			filterMode: 0,
			cutoff: 380,
			resonance: 0.82,
			overdrive: 0.15,
			envMod: 0.7,
			decay: 0.28,
			accent: 0.85,
			accentDecay: 0.15,
			distMode: 0,
			threshold: 0.22,
			shape: 0.5,
			tone: 0.58,
			delaySend: 0.48,
			delayFeedback: 0.58,
			delayTime: 0.351
		}
	}
]

const MINOR_PENTATONIC = [0, 3, 5, 7, 10]

export function randomAcidSteps(): Step[] {
	return Array.from({ length: 16 }, (_, i) => {
		const gate = i === 0 ? true : Math.random() < 0.78
		if (!gate) {
			return rest()
		}
		const note = MINOR_PENTATONIC[Math.floor(Math.random() * MINOR_PENTATONIC.length)]
		const r = Math.random()
		const octave: -1 | 0 | 1 = r < 0.2 ? -1 : r > 0.75 ? 1 : 0
		return {
			note,
			octave,
			gate: true,
			accent: i % 4 === 0 ? Math.random() < 0.65 : Math.random() < 0.28,
			slide: Math.random() < 0.25
		}
	})
}
