import { describe, expect, it } from "vitest"
import { createProcessor, peak, renderSamples, rms, SAMPLE_RATE } from "./harness"

describe("TB-303 WAM authentic DSP", () => {
	it("preserves clean VCA dynamics with a strong accent volume jump", () => {
		const normalProc = createProcessor({
			cutoff: 800,
			resonance: 0.5,
			envMod: 0.5,
			accent: 0.9,
			volume: 1
		})
		normalProc._onMidi({ bytes: [0x90, 36, 80] })
		const normalAudio = renderSamples(normalProc, Math.round(0.15 * SAMPLE_RATE))

		const accentProc = createProcessor({
			cutoff: 800,
			resonance: 0.5,
			envMod: 0.5,
			accent: 0.9,
			volume: 1
		})
		accentProc._onMidi({ bytes: [0x90, 36, 120] })
		const accentAudio = renderSamples(accentProc, Math.round(0.15 * SAMPLE_RATE))

		const normalPeak = peak(normalAudio)
		const accentPeak = peak(accentAudio)
		expect(normalPeak).toBeGreaterThan(0.15)
		expect(normalPeak).toBeLessThan(0.75)
		expect(accentPeak / normalPeak).toBeGreaterThan(1.45)
	})

	it("opens the filter dramatically on accent even at low cutoff and zero EnvMod, and accumulates C13 charge", () => {
		const proc = createProcessor({
			cutoff: 314,
			envMod: 0,
			resonance: 0.9,
			accent: 1,
			volume: 1
		})
		proc._onMidi({ bytes: [0x90, 36, 80] })
		let maxNormalCutoff = 0
		for (let i = 0; i < 40; i++) {
			renderSamples(proc, 128)
			const c = proc._envelopeCutoff(314, 0, proc.mainEnvelope, 0, 0)
			if (c > maxNormalCutoff) {
				maxNormalCutoff = c
			}
		}

		const accProc = createProcessor({
			cutoff: 314,
			envMod: 0,
			resonance: 0.9,
			accent: 1,
			volume: 1
		})
		const stepPeaks: number[] = []
		let maxAccentedCutoff = 0
		for (let step = 0; step < 3; step++) {
			accProc._onMidi({ bytes: [0x90, 36, 120] })
			let peakCap = 0
			for (let b = 0; b < 24; b++) {
				renderSamples(accProc, 128)
				if (accProc.accentCapacitor > peakCap) {
					peakCap = accProc.accentCapacitor
				}
				const c = accProc._envelopeCutoff(
					314,
					0,
					accProc.mainEnvelope,
					accProc.accentCapacitor * 0.95,
					0
				)
				if (c > maxAccentedCutoff) {
					maxAccentedCutoff = c
				}
			}
			accProc._onMidi({ bytes: [0x80, 36, 0] })
			renderSamples(accProc, 24 * 128)
			stepPeaks.push(peakCap)
		}

		expect(maxNormalCutoff).toBeLessThan(600)
		expect(maxAccentedCutoff).toBeGreaterThan(maxNormalCutoff * 1.7)
		expect(maxAccentedCutoff).toBeLessThan(5000)
		expect(stepPeaks[1]).toBeGreaterThan(stepPeaks[0])
		expect(stepPeaks[2]).toBeGreaterThanOrEqual(stepPeaks[1])
	})

	it("keeps the square hollow on low notes, with more even harmonics away from D2", () => {
		const second = (note: number) => {
			const proc = createProcessor({ waveform: 1, cutoff: 3200, resonance: 0, envMod: 0, decay: 2.5 })
			proc._onMidi({ bytes: [0x90, note, 80] })
			const audio = renderSamples(proc, SAMPLE_RATE / 2)
			const hz = 440 * 2 ** ((note - 69) / 12)
			const level = (harmonic: number) => {
				let re = 0
				let im = 0
				for (let i = SAMPLE_RATE / 4; i < audio.length; i++) {
					const window = 1 - Math.cos((8 * Math.PI * i) / SAMPLE_RATE)
					const angle = (2 * Math.PI * hz * harmonic * i) / SAMPLE_RATE
					re += audio[i] * window * Math.cos(angle)
					im += audio[i] * window * Math.sin(angle)
				}
				return 20 * Math.log10(Math.hypot(re, im))
			}
			return level(2) - (level(1) + level(3)) / 2
		}
		// The hardware on Land of Confusion has this harmonic 16 dB or more down around D2, and about 6 dB at D4.
		expect(second(38)).toBeLessThan(-16)
		expect(second(24)).toBeGreaterThan(-9)
		expect(second(62)).toBeGreaterThan(-9)
	})
	it("matches Q8 square and sawtooth RMS balance and avoids DC offset", () => {
		const sawProc = createProcessor({
			waveform: 0,
			cutoff: 3200,
			resonance: 0,
			envMod: 0,
			volume: 1
		})
		sawProc._onMidi({ bytes: [0x90, 36, 80] })
		const sawAudio = renderSamples(sawProc, Math.round(0.2 * SAMPLE_RATE))

		const sqProc = createProcessor({
			waveform: 1,
			cutoff: 3200,
			resonance: 0,
			envMod: 0,
			volume: 1
		})
		sqProc._onMidi({ bytes: [0x90, 36, 80] })
		const sqAudio = renderSamples(sqProc, Math.round(0.2 * SAMPLE_RATE))

		const sawRms = rms(sawAudio, 2000)
		const sqRms = rms(sqAudio, 2000)
		const ratioDb = 20 * Math.log10(sqRms / sawRms)
		expect(Math.abs(ratioDb)).toBeLessThan(3.0)

		let mean = 0
		for (let i = 2000; i < sqAudio.length; i++) {
			mean += sqAudio[i]
		}
		mean /= sqAudio.length - 2000
		expect(Math.abs(mean)).toBeLessThan(0.1 * sqRms)
	})

	it("keeps Stock mode below self-oscillation and lets Devil Fish self-oscillate with deeper bass", () => {
		const stockProc = createProcessor({
			filterMode: 0,
			cutoff: 1200,
			resonance: 1,
			envMod: 0
		})
		const dfProc = createProcessor({
			filterMode: 1,
			cutoff: 1200,
			resonance: 1,
			envMod: 0
		})
		const stockRes = stockProc._resonance(1)
		const dfRes = dfProc._resonance(1)
		const samples = Math.round(0.35 * SAMPLE_RATE * 4)
		let stockTail = 0
		let dfTail = 0
		for (let i = 0; i < samples; i++) {
			const imp = i === 0 ? 0.5 : 0
			const sOut = stockProc._filterSample(imp, 1200, stockRes, 0, 0)
			const dOut = dfProc._filterSample(imp, 1200, dfRes, 0, 1)
			if (i > samples - 4000) {
				stockTail = Math.max(stockTail, Math.abs(sOut))
				dfTail = Math.max(dfTail, Math.abs(dOut))
			}
		}
		expect(stockTail).toBeLessThan(0.02)
		expect(dfTail).toBeGreaterThan(0.05)

		const stockBass = createProcessor({ filterMode: 0, cutoff: 1200, resonance: 0 })
		const dfBass = createProcessor({ filterMode: 1, cutoff: 1200, resonance: 0 })
		let sSum = 0
		let dSum = 0
		const n = Math.round(0.1 * SAMPLE_RATE * 4)
		for (let i = 0; i < n; i++) {
			const sine55 = Math.sin((2 * Math.PI * 55 * i) / (SAMPLE_RATE * 4))
			const s = stockBass._filterSample(sine55, 1200, 0, 0, 0)
			const d = dfBass._filterSample(sine55, 1200, 0, 0, 1)
			if (i > n / 2) {
				sSum += s * s
				dSum += d * d
			}
		}
		expect(dSum).toBeGreaterThan(sSum * 1.4)
	})

	it("ramps MEG smoothly over ~3 ms instead of jumping in 1 sample", () => {
		const proc = createProcessor({ decay: 0.5 })
		proc._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(proc, 24)
		const early = proc.mainEnvelope
		renderSamples(proc, 180)
		const peaked = proc.mainEnvelope
		expect(early).toBeGreaterThan(0.1)
		expect(early).toBeLessThan(0.85)
		expect(peaked).toBeGreaterThan(0.88)
	})

	it("honors slideTime and accentDecay controls", () => {
		const fastSlide = createProcessor({ slideTime: 0.06 })
		const slowSlide = createProcessor({ slideTime: 0.3 })
		fastSlide._onMidi({ bytes: [0x90, 36, 80] })
		slowSlide._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(fastSlide, 256)
		renderSamples(slowSlide, 256)
		fastSlide._onMidi({ bytes: [0x90, 48, 80] })
		slowSlide._onMidi({ bytes: [0x90, 48, 80] })
		renderSamples(fastSlide, Math.round(0.04 * SAMPLE_RATE))
		renderSamples(slowSlide, Math.round(0.04 * SAMPLE_RATE))
		expect(fastSlide.pitch).toBeGreaterThan(slowSlide.pitch + 3)

		const shortAcc = createProcessor({ accentDecay: 0.08 })
		const longAcc = createProcessor({ accentDecay: 0.5 })
		shortAcc._onMidi({ bytes: [0x90, 36, 120] })
		longAcc._onMidi({ bytes: [0x90, 36, 120] })
		renderSamples(shortAcc, Math.round(0.1 * SAMPLE_RATE))
		renderSamples(longAcc, Math.round(0.1 * SAMPLE_RATE))
		expect(longAcc.mainEnvelope).toBeGreaterThan(shortAcc.mainEnvelope * 2.5)
	})

	it("stays finite and bounded across overdrive and all four distortion modes", () => {
		for (const distMode of [0, 1, 2, 3]) {
			const proc = createProcessor({
				filterMode: 1,
				overdrive: 1,
				resonance: 1,
				accent: 1,
				distMode,
				threshold: 0.9,
				shape: 0.75,
				tone: 0.6,
				volume: 1
			})
			proc._onMidi({ bytes: [0x90, 33, 127] })
			const audio = renderSamples(proc, Math.round(0.15 * SAMPLE_RATE))
			for (let i = 0; i < audio.length; i++) {
				expect(Number.isFinite(audio[i])).toBe(true)
				expect(Math.abs(audio[i])).toBeLessThanOrEqual(1)
			}
			expect(rms(audio)).toBeGreaterThan(0.05)
		}
	})

	it("settles non-slid pitch continuously via IC12 CD4066 and exhibits asymmetric upward/downward slides", () => {
		const proc = createProcessor({ slideTime: 0.06 })
		// First note snaps immediately
		proc._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(proc, 128)
		proc._onMidi({ bytes: [0x80, 36, 0] })
		renderSamples(proc, 64)
		// Non-slid jump to C3 (48): after 2 output samples (~42 us), C35 is mid-settling, not teleported
		proc._onMidi({ bytes: [0x90, 48, 80] })
		renderSamples(proc, 2)
		expect(proc.pitch).toBeGreaterThan(37)
		expect(proc.pitch).toBeLessThan(47.5)
		// Settles completely within 1.5 ms
		renderSamples(proc, 80)
		expect(Math.abs(proc.pitch - proc.targetPitch)).toBeLessThan(0.01)

		// Compare upward vs downward 1-octave slide progress at 25 ms
		const up = createProcessor({ slideTime: 0.06 })
		up._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(up, 128)
		up._onMidi({ bytes: [0x90, 48, 80] })
		renderSamples(up, Math.round(0.025 * SAMPLE_RATE))
		const upFrac = (up.pitch - 36) / 12

		const down = createProcessor({ slideTime: 0.06 })
		down._onMidi({ bytes: [0x90, 48, 80] })
		renderSamples(down, 128)
		down._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(down, Math.round(0.025 * SAMPLE_RATE))
		const downFrac = (48 - down.pitch) / 12

		expect(upFrac).toBeGreaterThan(0.5)
		expect(downFrac).toBeGreaterThan(upFrac)
	})

	it("applies D24+Q10 diode thresholds in the gimmick sweep and snaps MEG tail via C42 Vbe floor", () => {
		const proc = createProcessor({ resonance: 0.8, accent: 0.04 })
		// Tiny accent below D24+Q10 knee should produce zero gimmick sweep
		let maxTinySweep = 0
		for (let i = 0; i < 400; i++) {
			maxTinySweep = Math.max(maxTinySweep, proc._accentSweep(0.04, 0.8))
		}
		expect(maxTinySweep).toBe(0)

		// After a strong accent pulse, sweep cuts off cleanly to exact 0 once C13 falls below Q10 knee
		for (let i = 0; i < 4000; i++) {
			proc._accentSweep(1.0, 0.85)
		}
		let tailSweep = 1
		for (let i = 0; i < Math.round(0.6 * SAMPLE_RATE * 4); i++) {
			tailSweep = proc._accentSweep(0, 0.85)
		}
		expect(tailSweep).toBe(0)

		// C42 Vbe floor closes MEG cleanly to exact 0 in finite time
		const envProc = createProcessor({ decay: 0.2 })
		envProc._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(envProc, Math.round(0.5 * SAMPLE_RATE))
		expect(envProc.mainEnvelope).toBe(0)
	})

	it("produces a C42/Q31 retrigger VCA dip on rapid non-slid notes but stays smooth across ties", () => {
		const retrigger = createProcessor({ volume: 1 })
		retrigger._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(retrigger, Math.round(0.02 * SAMPLE_RATE))
		const before = retrigger.volumeEnvelope
		retrigger._onMidi({ bytes: [0x80, 36, 0] })
		retrigger._onMidi({ bytes: [0x90, 40, 80] })
		renderSamples(retrigger, Math.round(0.001 * SAMPLE_RATE))
		expect(retrigger.volumeEnvelope).toBeLessThan(before - 0.1)

		const tied = createProcessor({ volume: 1 })
		tied._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(tied, Math.round(0.02 * SAMPLE_RATE))
		const tiedBefore = tied.volumeEnvelope
		// Overlapping note-on = slide tie -> no retrigger dip
		tied._onMidi({ bytes: [0x90, 40, 80] })
		renderSamples(tied, Math.round(0.001 * SAMPLE_RATE))
		expect(tied.volumeEnvelope).toBeGreaterThan(tiedBefore - 0.02)
	})
})

describe("HarmonEasy glide and accent articulation", () => {
	const patch = {
		waveform: 1,
		cutoff: 540,
		resonance: 0.95,
		envMod: 0.75,
		decay: 0.72,
		accent: 0.95,
		slideMode: 1,
		slideTime: 0.085,
		overdrive: 0.1,
		distMode: 3,
		threshold: 0.42,
		shape: 0.6,
		tone: 0.74
	}
	const hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)

	it("ramps evenly in Hz, including when reversing a slide halfway through", () => {
		const proc = createProcessor(patch)
		const half = Math.round(0.085 * SAMPLE_RATE / 2)
		proc._onMidi({ bytes: [0x90, 36, 80] })
		renderSamples(proc, half)
		const low = hz(proc.pitch)
		proc._onMidi({ bytes: [0x90, 48, 80] })
		const high = hz(proc.targetPitch)
		renderSamples(proc, half)
		expect(hz(proc.pitch)).toBeCloseTo((low + high) / 2, 2)
		proc._onMidi({ bytes: [0x80, 48, 0] })
		renderSamples(proc, half)
		expect(hz(proc.pitch)).toBeCloseTo((3 * low + high) / 4, 2)
		renderSamples(proc, half)
		expect(hz(proc.pitch)).toBeCloseTo(low, 2)
	})

	it.each([false, true])("keeps accents audible through console drive (tie %s)", (tie) => {
		const level = (velocity: number) => {
			const proc = createProcessor(patch)
			if (tie) {
				proc._onMidi({ bytes: [0x90, 36, 120] })
				renderSamples(proc, Math.round(0.26 * SAMPLE_RATE))
				expect(proc.mainEnvelope).toBe(0)
			}
			proc._onMidi({ bytes: [0x90, 48, velocity] })
			const audio = renderSamples(proc, Math.round(0.07 * SAMPLE_RATE))
			if (tie) {
				expect(proc.mainEnvelope).toBe(0)
				if (velocity >= 100) expect(proc.accentCapacitor).toBeGreaterThan(0.1)
			}
			return rms(audio)
		}
		expect(20 * Math.log10(level(120) / level(80))).toBeGreaterThan(3.5)
	})
})
