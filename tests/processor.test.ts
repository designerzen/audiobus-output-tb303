import { describe, expect, it } from "vitest"
import { TB303_ID, TB303_PARAMETERS, type TB303ParameterId } from "../src/parameters"
import registerTB303Processor from "../src/processor.js"

const SAMPLE_RATE = 48000

function createProcessor(overrides: Partial<Record<TB303ParameterId, number>> = {}) {
	let RegisteredClass: any = null
	const g = globalThis as any
	const prevRate = g.sampleRate
	const prevWam = g.webAudioModules
	const prevRegister = g.registerProcessor

	class MockWamProcessor {
		_parameterInterpolators: Record<string, { values: Float32Array }>
		constructor() {
			this._parameterInterpolators = Object.fromEntries(
				Object.entries(TB303_PARAMETERS).map(([id, def]) => [
					id,
					{
						values: new Float32Array([
							overrides[id as TB303ParameterId] ?? def.defaultValue
						])
					}
				])
			)
		}
	}
	class MockWamParameterInfo {
		id: string
		config: any
		constructor(id: string, config: any) {
			this.id = id
			this.config = config
		}
	}

	g.sampleRate = SAMPLE_RATE
	g.webAudioModules = {
		getModuleScope: () => ({
			WamProcessor: MockWamProcessor,
			WamParameterInfo: MockWamParameterInfo
		})
	}
	g.registerProcessor = (_id: string, cls: any) => {
		RegisteredClass = cls
	}

	try {
		registerTB303Processor(TB303_ID, TB303_PARAMETERS)
	} finally {
		g.sampleRate = prevRate
		g.webAudioModules = prevWam
		g.registerProcessor = prevRegister
	}

	const proc = new RegisteredClass({})
	for (const [id, val] of Object.entries(overrides)) {
		if (val !== undefined) {
			proc.controls[id] = val
		}
	}
	return proc
}

function renderSamples(proc: any, totalSamples: number): Float32Array {
	const out = new Float32Array(totalSamples)
	const block = 128
	const left = new Float32Array(block)
	const right = new Float32Array(block)
	for (let offset = 0; offset < totalSamples; offset += block) {
		const len = Math.min(block, totalSamples - offset)
		proc._process(0, len, [], [[left, right]])
		out.set(left.subarray(0, len), offset)
	}
	return out
}

function rms(buf: Float32Array, start = 0, end = buf.length): number {
	let sum = 0
	for (let i = start; i < end; i++) {
		sum += buf[i] * buf[i]
	}
	return Math.sqrt(sum / Math.max(1, end - start))
}

function peak(buf: Float32Array, start = 0, end = buf.length): number {
	let max = 0
	for (let i = start; i < end; i++) {
		const a = Math.abs(buf[i])
		if (a > max) {
			max = a
		}
	}
	return max
}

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
		expect(maxAccentedCutoff).toBeGreaterThan(2500)
		expect(stepPeaks[1]).toBeGreaterThan(stepPeaks[0])
		expect(stepPeaks[2]).toBeGreaterThanOrEqual(stepPeaks[1])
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
		expect(Math.abs(mean)).toBeLessThan(0.01)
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
		expect(dfTail).toBeGreaterThan(0.1)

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

	it("stays finite and bounded across overdrive and all three distortion modes", () => {
		for (const distMode of [0, 1, 2]) {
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
})
