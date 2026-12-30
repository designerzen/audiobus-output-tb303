import { TB303_ID, TB303_PARAMETERS, type TB303ParameterId } from "../src/parameters"
import registerTB303Processor from "../src/processor.js"

export const SAMPLE_RATE = 48000

export function createProcessor(overrides: Partial<Record<TB303ParameterId, number>> = {}) {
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

export function renderSamples(proc: any, totalSamples: number): Float32Array {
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

export function rms(buf: Float32Array, start = 0, end = buf.length): number {
	let sum = 0
	for (let i = start; i < end; i++) {
		sum += buf[i] * buf[i]
	}
	return Math.sqrt(sum / Math.max(1, end - start))
}

export function peak(buf: Float32Array, start = 0, end = buf.length): number {
	let max = 0
	for (let i = start; i < end; i++) {
		const a = Math.abs(buf[i])
		if (a > max) {
			max = a
		}
	}
	return max
}

/** Renders `seconds` of audio, delivering each message at its time from the start. */
export function renderEvents(
	proc: any,
	seconds: number,
	events: Array<{ time: number; bytes: number[] }>
): Float32Array {
	const out = new Float32Array(Math.round(seconds * SAMPLE_RATE))
	let position = 0
	const renderTo = (end: number) => {
		out.set(renderSamples(proc, end - position), position)
		position = end
	}
	for (const { time, bytes } of [...events].sort((a, b) => a.time - b.time)) {
		renderTo(Math.min(out.length, Math.max(position, Math.round(time * SAMPLE_RATE))))
		proc._onMidi({ bytes })
	}
	renderTo(out.length)
	return out
}
