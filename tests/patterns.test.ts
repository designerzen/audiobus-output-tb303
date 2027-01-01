import { describe, expect, it } from "vitest"
import { randomMelody } from "../demo/melody"
import {
	ACID_PATCHES,
	ACID_PATTERNS,
	isAudibleSlide,
	parseSteps,
	pitchOf,
	randomAcidSteps,
	randomSound,
	type SoundValues,
	type Step
} from "../demo/patterns"
import { RECORDS } from "../demo/records"
import { playStep, sweptCutoff } from "../demo/sequencer"
import { TB303_PARAMETERS, type TB303ParameterId } from "../src/parameters"
import { createProcessor, renderEvents, rms, SAMPLE_RATE } from "./harness"

const STEP = 60 / 126 / 4

function countSlides(steps: Step[]): number {
	return steps.filter((_, index) => isAudibleSlide(steps, index)).length
}
function countAccents(steps: Step[]): number {
	return steps.filter((step) => step.gate && step.accent).length
}
/** Level and highest filter frequency of each of four spaced notes: two plain, two accented. */
function measureAccent(values: SoundValues) {
	const proc = createProcessor({ ...values, delaySend: 0 })
	const envelopeCutoff = proc._envelopeCutoff.bind(proc)
	const cutoffs = [0, 0, 0, 0]
	let note = 0
	proc._envelopeCutoff = (...args: number[]) => {
		const hz = envelopeCutoff(...args)
		cutoffs[note] = Math.max(cutoffs[note], hz)
		return hz
	}
	const levels = [80, 80, 120, 120].map((velocity, index) => {
		note = index
		const audio = renderEvents(proc, STEP * 2, [
			{ time: 0, bytes: [0x90, 36, velocity] },
			{ time: STEP * 0.58, bytes: [0x80, 36, 0] }
		])
		return rms(audio, 0, Math.round(STEP * 0.58 * SAMPLE_RATE))
	})
	return { levels, cutoffs }
}

describe("patterns", () => {
	// Only what the hardware can play: how many slides, ties or accents a line has is up to the line.
	it.each([...RECORDS, ...ACID_PATTERNS])("$name fits the hardware", ({ steps, bars = [steps] }) => {
		for (const bar of bars) {
			expect(bar.length).toBeGreaterThanOrEqual(1)
			expect(bar.length).toBeLessThanOrEqual(16)
			expect(bar.some((step) => step.gate)).toBe(true)
		}
	})
	it("credits every line from a record and gives it a sound that exists", () => {
		for (const { credit, sound } of RECORDS) {
			expect(credit).toMatch(/^.+, \d{4}$/)
			expect(ACID_PATCHES.map((patch) => patch.name)).toContain(sound)
		}
	})
	it("carries an accent and a slide through a held note", () => {
		const steps = parseSteps("C3!~ = = A2")
		expect(steps.map((step) => step.accent)).toEqual([true, false, false, false])
		expect(steps.map((step) => step.slide)).toEqual([true, true, true, false])
		expect(parseSteps("C3 = A2").map((step) => step.slide)).toEqual([true, false, false])
		expect(() => parseSteps("- =")).toThrow()
	})
	it("reads short patterns, ties, rests and the top C, and rejects what the hardware lacks", () => {
		const steps = parseSteps("A1~ A1 - C4! B3")
		expect(steps).toHaveLength(5)
		expect(steps[0]).toEqual({ note: 9, octave: -1, gate: true, accent: false, slide: true })
		expect(steps[2].gate).toBe(false)
		expect(steps[3]).toMatchObject({ note: 0, octave: 2, accent: true })
		expect(() => parseSteps("C#4")).toThrow()
		expect(() => parseSteps("C2 ".repeat(17))).toThrow()
	})
	it("always gives a random pattern slides and stacked accents", () => {
		for (let i = 0; i < 500; i++) {
			const steps = randomAcidSteps()
			expect(steps).toHaveLength(16)
			expect(countSlides(steps)).toBeGreaterThanOrEqual(2)
			expect(countSlides(steps)).toBe(steps.filter((step) => step.slide).length)
			expect(countAccents(steps)).toBeGreaterThanOrEqual(4)
			expect(steps.some((step, n) => step.accent && steps[n + 1]?.accent)).toBe(true)
			for (const { note, octave } of steps) {
				expect(note).toBeGreaterThanOrEqual(0)
				expect(Math.abs(octave)).toBeLessThanOrEqual(1)
			}
		}
	})
	it("builds a random melody as a question and an answer in one minor key", () => {
		const scales = [
			[0, 2, 3, 5, 7, 8, 10],
			[0, 2, 3, 5, 7, 9, 10],
			[0, 1, 3, 5, 7, 8, 10]
		]
		const highest = (steps: Step[]) => Math.max(...steps.filter((step) => step.gate).map(pitchOf))
		for (let i = 0; i < 500; i++) {
			const bars = randomMelody()
			expect(bars.map((bar) => bar.length)).toEqual([16, 16])
			const [question, answer] = bars
			// The answer comes home, so its last note is the root.
			const root = answer.filter((step) => step.gate).at(-1)!.note
			const degree = (step: Step) => (step.note - root + 12) % 12
			const played = bars.flat().filter((step) => step.gate)
			expect(scales.some((scale) => played.every((step) => scale.includes(degree(step))))).toBe(true)
			for (const bar of bars) {
				expect(countSlides(bar)).toBeGreaterThanOrEqual(2)
				expect(countAccents(bar)).toBeGreaterThanOrEqual(2)
				for (const beat of [0, 4, 8, 12]) {
					expect(!bar[beat].gate || [0, 3, 7, 10].includes(degree(bar[beat]))).toBe(true)
				}
			}
			expect(answer.slice(0, 7)).toEqual(question.slice(0, 7))
			expect(answer).not.toEqual(question)
			expect(new Set(question.slice(0, 8).filter((step) => step.gate).map(pitchOf)).size).toBeGreaterThanOrEqual(3)
			expect(highest(question.slice(8))).toBeGreaterThan(highest(question.slice(0, 8)))
			for (const step of played) {
				expect(pitchOf(step)).toBeGreaterThanOrEqual(-12)
				expect(pitchOf(step)).toBeLessThanOrEqual(24)
			}
		}
	})
	it("gives every pattern and sound its own name", () => {
		for (const items of [[...RECORDS, ...ACID_PATTERNS], ACID_PATCHES]) {
			expect(new Set(items.map((item) => item.name)).size).toBe(items.length)
		}
	})
})

describe("slides through the sequencer", () => {
	const melodies = Array.from({ length: 8 }, (_, index) => {
		const bars = randomMelody()
		return { name: `Random melody ${index + 1}`, steps: bars[0], bars, transpose: 0 }
	})
	const lines = [...RECORDS, ...ACID_PATTERNS, ...melodies].map(({ name, steps: first, bars = [first], transpose }) => ({
		name,
		transpose,
		// Each different bar once, end to end, so slides from bar to bar are covered.
		steps: [...new Set(bars)].flat()
	}))
	// The longest line renders 96 steps of audio, which needs more than the default five seconds.
	it.each(lines)("$name glides on slid steps and only on those", ({ steps, transpose }) => {
		const proc = createProcessor()
		let held: number | null = null
		// Start on the last step, so its slide into the first is covered too.
		const length = steps.length
		for (let n = length - 1; n < length * 2; n++) {
			const index = n % length
			const previous = (index + length - 1) % length
			const from = proc.pitch
			const volumeBefore = proc.volumeEnvelope
			const result = playStep(steps[index], 0, STEP, held, transpose)
			held = result.held
			const early = result.messages.filter(({ time }) => time < 0.01)
			const late = result.messages.filter(({ time }) => time >= 0.01)
			renderEvents(proc, 0.01, early)
			if (n >= length && steps[index].gate) {
				const progress = (proc.pitch - from) / (proc.targetPitch - from)
				if (isAudibleSlide(steps, previous)) {
					expect(progress).toBeGreaterThan(0.2)
					expect(progress).toBeLessThan(0.6)
					expect(proc.megAttacking).toBe(false)
					expect(proc.volumeEnvelope).toBeGreaterThan(volumeBefore - 0.03)
				} else {
					// A held note may still be landing from a wide slide; a struck one starts on pitch.
					const tied = steps[previous].gate && steps[previous].slide
					expect(Math.abs(proc.targetPitch - proc.pitch)).toBeLessThan(tied ? 0.35 : 0.05)
				}
			}
			renderEvents(proc, STEP - 0.01, late.map(({ time, bytes }) => ({ time: time - 0.01, bytes })))
			if (steps[index].gate) {
				// The glide lands before the step is over, and the gate stays up only for a slide.
				expect(Math.abs(proc.targetPitch - proc.pitch)).toBeLessThan(0.35)
				expect(proc.gate).toBe(steps[index].slide)
			}
		}
	}, 30_000)
})

describe("cutoff sweep", () => {
	it("stays inside its range and inside the knob's, and reaches near both ends", () => {
		const sweeps = RECORDS.flatMap(({ cutoffSweep }) => cutoffSweep ?? [])
		expect(sweeps.length).toBeGreaterThan(0)
		for (const sweep of sweeps) {
			const { minValue, maxValue } = TB303_PARAMETERS.cutoff
			expect(sweep.low).toBeGreaterThanOrEqual(minValue)
			expect(sweep.high).toBeLessThanOrEqual(maxValue)
			const values = Array.from({ length: 1000 }, (_, i) => sweptCutoff(sweep, i / 10))
			expect(Math.min(...values)).toBeCloseTo(sweep.low)
			expect(Math.max(...values)).toBeLessThanOrEqual(sweep.high)
			expect(Math.max(...values)).toBeGreaterThan(sweep.high * 0.9)
		}
	})
})

describe("sounds for lines from records", () => {
	it("keeps Emotinium's slid notes about as loud as its struck ones", () => {
		const { bars, bpm, transpose, sound } = RECORDS.find(({ name }) => name === "Emotinium")!
		const proc = createProcessor(ACID_PATCHES.find(({ name }) => name === sound)!.values)
		const duration = 15 / bpm
		const struck: number[] = []
		const slid: number[] = []
		let held: number | null = null
		for (const step of bars!.flat()) {
			const tied = held !== null
			const result = playStep(step, 0, duration, held, transpose)
			held = result.held
			const audio = renderEvents(proc, duration, result.messages)
			if (step.gate) {
				;(tied ? slid : struck).push(rms(audio, 0, Math.round(audio.length / 2)))
			}
		}
		const typical = struck.sort((a, b) => a - b)[struck.length >> 1]
		// A filter that shuts before the slide arrives leaves it some 20 dB down, too quiet to hear it glide.
		expect(20 * Math.log10(Math.min(...slid) / typical)).toBeGreaterThan(-8)
	}, 30_000)
})

describe("ties through the sequencer", () => {
	it("holds a tied note without starting it again, then lets it go", () => {
		const proc = createProcessor()
		let held: number | null = null
		let before = 0
		parseSteps("A1~ A1~ A1 -").forEach((step, index) => {
			const result = playStep(step, 0, STEP, held)
			held = result.held
			before = proc.mainEnvelope
			const early = result.messages.filter(({ time }) => time < 0.01)
			const late = result.messages.filter(({ time }) => time >= 0.01)
			renderEvents(proc, 0.01, early)
			if (index === 1 || index === 2) {
				expect(proc.gate).toBe(true)
				expect(proc.megAttacking).toBe(false)
				expect(proc.mainEnvelope).toBeLessThan(before)
			}
			renderEvents(proc, STEP - 0.01, late.map(({ time, bytes }) => ({ time: time - 0.01, bytes })))
		})
		expect(proc.gate).toBe(false)
		expect(proc.held).toHaveLength(0)
	})
})

describe("sounds", () => {
	const checkSound = (values: SoundValues) => {
		for (const [id, value] of Object.entries(values)) {
			const { minValue, maxValue } = TB303_PARAMETERS[id as TB303ParameterId]
			expect(value).toBeGreaterThanOrEqual(minValue)
			expect(value).toBeLessThanOrEqual(maxValue)
		}
		const { levels, cutoffs } = measureAccent(values)
		// Accents are louder and brighter, and stay where the squelch can be heard.
		expect(20 * Math.log10(levels[2] / levels[1])).toBeGreaterThan(1.5)
		expect(cutoffs[2]).toBeGreaterThan(cutoffs[1])
		expect(cutoffs[3]).toBeGreaterThan(cutoffs[2] * 1.02)
		expect(cutoffs[3]).toBeLessThan(18000)
	}
	it.each(ACID_PATCHES)("$name lets accents through", ({ values }) => checkSound(values))
	it("lets accents through every random sound", () => {
		for (let i = 0; i < 8; i++) {
			checkSound(randomSound())
		}
	}, 60_000)
})
