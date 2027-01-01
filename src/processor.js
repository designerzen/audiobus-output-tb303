/*!
License

First of all, if you use this software and make a hit song, buy me some coffee!

Copyright (C) 2014 Emil Loer

This program is free software: you can redistribute it and/or modify it under the
terms of the GNU General Public License as published by the Free Software Foundation,
either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU General Public License for more details.

You should have received a copy of the GNU General Public License along with this program.
If not, see http://www.gnu.org/licenses/.
*/

/**
 * TB-303 virtual analogue voice. Self-contained for WAM's addFunctionModule.
 * Circuit references:
 * https://synthfool.com/docs/Roland/TB303/tb303a.jpg
 * https://www.timstinchcombe.co.uk/synth/Moog_ladder_tf.pdf (section 3)
 * https://www.timstinchcombe.co.uk/index.php?pge=diode2
 * https://www.firstpr.com.au/rwi/dfish/303-unique.html
 *
 * Models the Q8 saw-to-square transistor waveshaper, 6-bit R-2R pitch DAC
 * tolerance, IC12 (CD4066) / C35 voltage-dependent continuous slide circuit,
 * C18=0.018uF / C19=0.033uF nonlinear diode ladder with trapezoidal
 * Newton-Raphson feedback solver, Stinchcombe's RC coupling network (Stock vs
 * Devil Fish), C42 RC attack/Vbe-floor MEG, D24/R46/VR4B(50k)/C13/R72/Q10
 * gimmick accent sweep, BA662 VCA (0.6V knee, Q31/C42 retrigger dip, attack
 * thump), and 4x oversampled acid overdrive / diode clipping / foldback.
 */
export default function registerTB303Processor(moduleId, definitions) {
	const { WamProcessor, WamParameterInfo } = globalThis.webAudioModules.getModuleScope(moduleId)
	const rate = globalThis.sampleRate
	const oversampling = 4
	const internalRate = rate * oversampling
	const dt = 1 / internalRate
	const approach = (time) => -Math.expm1(-dt / time)
	const fastApproach = (time) => {
		const x = dt / Math.max(dt, time)
		return x / (1 + 0.5 * x)
	}

	// Authentic TB-303 hardware RC time constants
	const megAttackCoefficient = approach(0.0014) // C42 ~3.4 ms exponential rise to peak
	const vegAttackCoefficient = approach(0.0012) // BA662 VCA ~3 ms attack
	const vcaDipCoefficient = approach(0.00055) // C42/Q31 rapid-retrigger dip slew
	const releaseCoefficient = Math.exp(-dt / 0.006) // ~6 ms click-free gate release
	const volumeDecay = Math.exp(-dt / 1.2) // C41 ~1.2 s sustain droop
	const accentCoefficient = approach(47000 * 0.033e-6) // R119/C36 = 1.55 ms
	const controlCoefficient = approach(0.003)
	const controlCoefficientSample = 1 - (1 - controlCoefficient) ** oversampling
	const fastSlideCoefficient = approach(0.00012) // IC12 (CD4066) R_on + C35 non-slide settling

	// Semiconductor knees & floors
	const MEG_VBE_FLOOR = -0.025 // C42 finite Vbe discharge asymptote
	const D24_THRESHOLD = 0.05 // D24 ~0.55V forward drop
	const Q10_THRESHOLD = 0.035 // Q10 base ~0.45-0.6V conduction knee on R72
	const ACCENT_SWEEP_OCTAVES = 5
	const BA662_KNEE = 0.025 // BA662A ~0.6V control-pin turn-on threshold
	const ba662Control = (v) => {
		const shifted = v - BA662_KNEE
		const raw = 0.5 * (shifted + Math.hypot(shifted, 0.012))
		return Math.max(0, raw - 0.0014)
	}
	const OUTPUT_GAIN = 1.5
	const softLimit = (x) => {
		const over = Math.abs(x) - 0.6
		return over <= 0 ? x : Math.sign(x) * (0.6 + 0.4 * Math.tanh(over / 0.4))
	}
	// 6-bit R-2R pitch DAC resistor-ladder tolerance (~±1.1 cents deterministic per-note character)
	const dacBitErrors = [0.12, -0.18, 0.25, -0.35, 0.48, -0.62]
	const dacOffsetSemitones = (midiNote) => {
		const code = Math.max(0, Math.min(63, Math.round(midiNote) - 24))
		let cents = 0
		for (let b = 0; b < 6; b++) {
			if (code & (1 << b)) {
				cents += dacBitErrors[b]
			}
		}
		return cents / 100
	}

	// The square's pulse width at a MIDI pitch, measured from the even harmonics of the 303s on
	// Land of Confusion, Phuture Jacks and Your Only Friend: even near D2, wider below, narrower above.
	const squareDuty = (note) => {
		const above = note - 38
		return Math.max(0.35, Math.min(0.68, 0.5 - above * (above > 0 ? 0.0035 : 0.006)))
	}
	// VCO reset flyback & Q8 square waveshaper RC constants
	const sawSlewCoefficient = approach(1 / (2 * Math.PI * 60000))
	const q8SlewCoefficient = approach(1 / (2 * Math.PI * 16000))
	const q8DroopCoefficient = approach(1 / (2 * Math.PI * 28))
	const vcaClickCoefficient = approach(0.00014)
	const distPreCoefficient = approach(1 / (2 * Math.PI * 200))
	const mackieSubCoefficient = approach(1 / (2 * Math.PI * 48))
	const mackiePresCoefficient = approach(1 / (2 * Math.PI * 1400))
	const mackieSagAttack = approach(0.002)
	const mackieSagRelease = approach(0.045)
	const distDcCoefficient = approach(1 / (2 * Math.PI * 15))

	// Exact C18=0.018uF, C19=C24=C26=0.033uF diode ladder ratios
	const LADDER_ALPHA = 33 / 18
	const LADDER_W_RES = Math.sqrt(90 / 47) // ~1.3838, exact resonant peak alignment
	const LADDER_ASYM = 0.04
	const LADDER_ASYM_TANH = Math.tanh(LADDER_ASYM)
	const BA662_ASYM = 0.045
	const BA662_ASYM_TANH = Math.tanh(BA662_ASYM)

	const blep = (phase, step) => {
		if (phase < step) {
			const t = phase / step
			return t + t - t * t - 1
		}
		if (phase > 1 - step) {
			const t = (phase - 1) / step
			return t * t + t + t + 1
		}
		return 0
	}
	// H(s)=(s+zero)/(s+pole), pole/zero in radians/sec. TPT state.
	const section = (pole, zero) => {
		const g = Math.tan((pole * dt) / 2)
		return { g: g / (1 + g), mix: zero / pole - 1, state: 0 }
	}
	const tick = (filter, input) => {
		const v = (input - filter.state) * filter.g
		const low = v + filter.state
		filter.state = low + v
		return input + filter.mix * low
	}

	class TB303Processor extends WamProcessor {
		constructor(options) {
			super(options)
			this.held = []
			this.bend = new Float64Array(16)
			this.portamento = new Uint8Array(16)
			this.sustain = new Uint8Array(16)
			this.active = null
			this.voiceChannel = 0
			this.gate = false
			this.hasPlayed = false
			this.sliding = false
			this.accented = false
			this.tieAccent = 0
			this.glideRemaining = 0
			this.pitch = 36
			this.targetPitch = 36
			this.phase = 0
			this.driftPhase = 0
			this.sawState = 0
			this.q8Slew = 0
			this.q8Droop = 0
			this.mainEnvelope = 0
			this.megAttacking = false
			this.volumeEnvelope = 0
			this.volumePeak = 0
			this.vcaDipSamples = 0
			this.accentVca = 0
			this.accentCapacitor = 0
			this.prevVca = 0
			this.vcaClickState = 0
			this.distPreLow = 0
			this.mackieSubLow = 0
			this.mackiePresLow = 0
			this.mackieSagEnv = 0
			this.distToneState = 0
			this.distDcState = 0
			this.state = new Float64Array(4)
			this.solution = new Float64Array(4)
			this.controls = Object.fromEntries(
				Object.entries(definitions).map(([id, p]) => [id, p.defaultValue])
			)
			this.controlIds = Object.keys(this.controls)
			this.lastDevilFish = -1
			this.lastCutoffParam = -1
			this.lastEnvModParam = -1
			this.lastCutoffDevil = -1
			this.cachedEnvDepth = 0
			this.cachedEnvOffset = 0
			this.cachedBaseCutoff = 550
			this.firFlushSamples = 0
			this.delayTailSamples = 0
			// Forward path RC coupling: C17 (~92 Hz in Stock, ~28.6 Hz in Devil Fish)
			// sits physically at the filter input before the nonlinear differential pair.
			this.inputCoupling = [section(97.5, 0), section(38.5, 109.9), section(4.45, 34)]
			this.c17Coupling = section(578.1, 0)
			this.outputCoupling = [section(20, 0)]
			this.bassCoupling = section(2 * Math.PI * 95, 0)
			this.vcaCoupling = section(1 / (47000 * 1e-6), 0) // output DC blocking, C59/R155
			this.feedbackCoupling = [
				section(97.5, 0),
				section(38.5, 0),
				section(578.1, 0),
				section(20, 0),
				section(4.45, 46.5),
				section(7.41, 4.4)
			]
			this.feedbackA = 1
			for (const f of this.feedbackCoupling) {
				this.feedbackA *= 1 + f.mix * f.g
			}
			// Blackman-windowed sinc, evaluated once per output sample.
			this.fir = new Float64Array(127)
			this.history = new Float64Array(128)
			this.historyPosition = 0
			this.delayBuffer = new Float32Array(Math.ceil(2 * rate) + 1)
			this.delayPosition = 0
			let sum = 0
			for (let i = 0; i < this.fir.length; i++) {
				const n = i - 63,
					cutoff = 0.1125
				const sinc =
					n === 0 ? 2 * cutoff : Math.sin(2 * Math.PI * cutoff * n) / (Math.PI * n)
				this.fir[i] =
					sinc *
					(0.42 -
						0.5 * Math.cos((2 * Math.PI * i) / 126) +
						0.08 * Math.cos((4 * Math.PI * i) / 126))
				sum += this.fir[i]
			}
			for (let i = 0; i < this.fir.length; i++) {
				this.fir[i] /= sum
			}
		}
		_generateWamParameterInfo() {
			return Object.fromEntries(
				Object.entries(definitions).map(([id, p]) => [id, new WamParameterInfo(id, p)])
			)
		}
		_select(note, tie) {
			this.active = note
			if (!note) {
				this.gate = false
				return
			}
			this.voiceChannel = note.channel
			this.targetPitch =
				note.note + dacOffsetSemitones(note.note) + this.bend[note.channel]
			this.sliding = tie || !!this.portamento[note.channel]
			// Only snap on the very first note after reset; thereafter C35 charges
			// continuously (fast ~120 us via IC12 CD4066 when not sliding, RC glide when sliding).
			if (!this.hasPlayed) {
				this.pitch = this.targetPitch
				this.hasPlayed = true
			}
			this.accented = note.velocity >= 100
			// Keep the main envelopes running across ties. A fresh accent still gets
			// its own pulse even when an earlier accent has fully exhausted the MEG.
			this.tieAccent = tie && this.accented ? 1 : 0
			this.linearSlide = this.sliding && this.controls.slideMode >= 0.5
			this.glideRemaining = this.linearSlide ? Math.round(this.controls.slideTime * internalRate) : 0
			if (!tie) {
				this.megAttacking = true
				this.volumePeak = 1
				// C42/Q31 rapid-retrigger dip separates tightly spaced non-slid notes
				if (this.volumeEnvelope > 0.08) {
					this.vcaDipSamples = Math.round(0.0011 * internalRate)
				}
			}
			this.gate = true
		}
		_releaseChannel(channel, immediate) {
			this.held = this.held.filter((n) => n.channel !== channel)
			if (!this.active && immediate && this.voiceChannel === channel) {
				this._silence()
			}
			if (this.active?.channel !== channel) {
				return
			}
			this._select(this.held[this.held.length - 1] ?? null, true)
			if (immediate && !this.active) {
				this._silence()
			}
		}
		_silence() {
			this.gate = false
			this.hasPlayed = false
			this.megAttacking = false
			this.mainEnvelope = this.volumeEnvelope = this.volumePeak = 0
			this.vcaDipSamples = 0
			this.tieAccent = this.accentCapacitor = this.accentVca = 0
			this.prevVca = this.vcaClickState = 0
			this.sawState = this.q8Slew = this.q8Droop = 0
			this.distPreLow = this.mackieSubLow = this.mackiePresLow = this.mackieSagEnv = 0
			this.distToneState = this.distDcState = 0
			this.state.fill(0)
			this.solution.fill(0)
			this.history.fill(0)
			this.delayBuffer.fill(0)
			this.firFlushSamples = 0
			this.delayTailSamples = 0
			for (const f of this.inputCoupling) {
				f.state = 0
			}
			this.c17Coupling.state = this.bassCoupling.state = 0
			for (const f of this.outputCoupling) {
				f.state = 0
			}
			for (const f of this.feedbackCoupling) {
				f.state = 0
			}
			this.vcaCoupling.state = 0
		}
		_onMidi({ bytes }) {
			const [status, number, value] = bytes
			const channel = status & 15,
				kind = status & 0xf0
			if (kind === 0x90 && value > 0) {
				const tie = this.gate
				this.held = this.held.filter((n) => n.channel !== channel || n.note !== number)
				const note = { note: number, channel, velocity: value, down: true }
				this.held.push(note)
				this._select(note, tie)
			} else if (kind === 0x80 || kind === 0x90) {
				const note = this.held.find((n) => n.channel === channel && n.note === number)
				if (!note) {
					return
				}
				note.down = false
				if (this.sustain[channel]) {
					return
				}
				this.held = this.held.filter((n) => n !== note)
				if (this.active === note) {
					this._select(this.held[this.held.length - 1] ?? null, true)
				}
			} else if (kind === 0xe0) {
				this.bend[channel] = (((number | (value << 7)) - 8192) / 8192) * 2
				if (this.active?.channel === channel) {
					this.targetPitch =
						this.active.note +
						dacOffsetSemitones(this.active.note) +
						this.bend[channel]
				}
			} else if (kind === 0xb0) {
				if (number === 64) {
					this.sustain[channel] = value >= 64 ? 1 : 0
					if (!this.sustain[channel]) {
						this.held = this.held.filter((n) => n.channel !== channel || n.down)
						if (this.active && !this.held.includes(this.active)) {
							this._select(this.held[this.held.length - 1] ?? null, true)
						}
					}
				} else if (number === 65) {
					this.portamento[channel] = value >= 64 ? 1 : 0
				} else if (number === 120 || number === 123) {
					this._releaseChannel(channel, number === 120)
				} else if (number === 121) {
					this.bend[channel] = this.sustain[channel] = this.portamento[channel] = 0
					this.held = this.held.filter((n) => n.channel !== channel || n.down)
					if (this.active && !this.held.includes(this.active)) {
						this._select(this.held[this.held.length - 1] ?? null, true)
					}
					if (this.active?.channel === channel) {
						this.targetPitch =
							this.active.note + dacOffsetSemitones(this.active.note)
					}
				}
			}
		}
		_accentSweep(source, resonance) {
			// D24 (1N4148, ~0.55V drop), R46=47k, second gang of VR4=50k (progressive
			// upper-half wiper taper), C13=1uF, and R72=100k into Q10 base (~0.6V knee).
			// D24 disconnects on discharge; C13 retains charge across consecutive accents,
			// while Q10's base knee cuts the tail cleanly once C13 falls below threshold.
			const diodeSource = Math.max(0, source - D24_THRESHOLD)
			const vr4b = resonance * (0.6 + 0.4 * resonance)
			const ra = 47000 + 50000 * vr4b
			const rb = 50000 * (1 - vr4b)
			const load = 100000
			const nodeVoltage = (this.accentCapacitor * load) / (load + rb)
			const conducting = diodeSource > nodeVoltage
			const target = conducting ? (diodeSource * load) / (ra + load) : 0
			const resistance = rb + (conducting ? (ra * load) / (ra + load) : load)
			this.accentCapacitor += (target - this.accentCapacitor) * fastApproach(resistance * 1e-6)
			const rawOut = conducting
				? (diodeSource * rb * load + this.accentCapacitor * ra * load) /
						(ra * rb + ra * load + rb * load)
				: nodeVoltage
			return Math.max(0, rawOut - Q10_THRESHOLD)
		}
		_oscillatorSample(hz, waveform, drift = 1) {
			const step = Math.min(0.45, (hz * drift) / internalRate)
			const phase = this.phase
			const rawSaw = 2 * phase - 1 - blep(phase, step)
			// Slight ramp curvature + finite ~9us reset flyback
			const curvedSaw = rawSaw - 0.035 * (rawSaw * rawSaw - 1 / 3)
			this.sawState += (curvedSaw - this.sawState) * sawSlewCoefficient
			this.phase = (phase + step) % 1
			if (waveform < 0.0001) {
				return this.sawState
			}
			// Q8 single-transistor saw-to-square waveshaper: sharp reset edge,
			// curved tanh ramp crossing, pitch-dependent duty cycle, and C11/R45 droop.
			const note = 69 + 12 * Math.log2(hz / 440)
			const duty = squareDuty(note)
			const thresh = 2 * duty - 1
			const rawQ8 = Math.tanh(16 * (thresh - rawSaw))
			this.q8Slew += (rawQ8 - this.q8Slew) * q8SlewCoefficient
			this.q8Droop += (this.q8Slew - this.q8Droop) * q8DroopCoefficient
			// Trim square level (~0.68x peak) so Saw and Square match in RMS and filter drive.
			const square = (this.q8Slew - this.q8Droop) * 0.68
			return this.sawState * (1 - waveform) + square * waveform
		}
		_updateCoupling(devilFish) {
			if (devilFish !== this.lastDevilFish) {
				this.lastDevilFish = devilFish
				const c17Pole = 578.1 * (1 - devilFish) + 180 * devilFish
				const c17Tan = Math.tan((c17Pole * dt) / 2)
				this.c17Coupling.g = c17Tan / (1 + c17Tan)
				const bassTan = Math.tan(Math.PI * (95 - 83 * devilFish) * dt)
				this.bassCoupling.g = bassTan / (1 + bassTan)
			}
		}
		_filterSample(input, frequency, resonance, overdrive, devilFish) {
			this._updateCoupling(devilFish)
			const k = (18.1 + 6.4 * devilFish) * resonance
			const drive = 0.55 * 7.5 ** overdrive
			const res2 = resonance * resonance
			const res4 = res2 * res2
			const makeup =
				(1 + (2 - 1.6 * devilFish * res4 * res4) * resonance) / (1 + 0.45 * overdrive)
			return this._filterCore(input, frequency, k, drive, makeup)
		}
		_filterCore(input, frequency, k, drive, makeup) {
			input = tick(this.c17Coupling, input * drive)
			const inputCoupling = this.inputCoupling
			for (let j = 0; j < inputCoupling.length; j++) {
				input = tick(inputCoupling[j], input)
			}
			// Feedback chain is linear: express its current output as A*y4+B
			// before Newton, then advance its states only after convergence.
			const feedbackCoupling = this.feedbackCoupling
			let feedbackB = 0
			for (let j = 0; j < feedbackCoupling.length; j++) {
				const f = feedbackCoupling[j]
				feedbackB = (1 + f.mix * f.g) * feedbackB + f.mix * (1 - f.g) * f.state
			}
			const h =
				Math.tan(
					(Math.PI * Math.min(internalRate * 0.14, Math.max(15, frequency))) /
						internalRate
				) / LADDER_W_RES
			const g = LADDER_ALPHA * h
			const z = this.state,
				x = this.solution
			let x0 = x[0],
				x1 = x[1],
				x2 = x[2],
				x3 = x[3]
			for (let iteration = 0; iteration < 6; iteration++) {
				// Subtle asymmetric bias models Q12/Q13/feedback transistor mismatch
				// while remaining zero-DC at rest and C-infinity for exact Newton steps.
				const th0 = Math.tanh(input - k * (this.feedbackA * x3 + feedbackB) + LADDER_ASYM)
				const t0 = th0 - LADDER_ASYM_TANH
				const t1 = Math.tanh(x0 - x1),
					t2 = Math.tanh(x1 - x2)
				const t3 = Math.tanh(x2 - x3),
					t4 = Math.tanh(x3)
				const d0 = 1 - th0 * th0,
					d1 = 1 - t1 * t1,
					d2 = 1 - t2 * t2
				const d3 = 1 - t3 * t3,
					d4 = 1 - t4 * t4
				const r0 = x0 - z[0] - g * (t0 - t1)
				const r1 = x1 - z[1] - h * (t1 - t2)
				const r2 = x2 - z[2] - h * (t2 - t3)
				const r3 = x3 - z[3] - h * (t3 - t4)
				const denom3 = 1 + h * (d3 + d4)
				const a3 = (h * d3) / denom3
				const b3 = r3 / denom3
				const j2 = 1 + h * (d2 + d3) - h * d3 * a3
				const a2 = (h * d2) / j2,
					b2 = (r2 + h * d3 * b3) / j2
				const j1 = 1 + h * (d1 + d2) - h * d2 * a2
				const a1 = (h * d1) / j1,
					b1 = (r1 + h * d2 * b2) / j1
				const corner = g * k * d0 * this.feedbackA
				let delta0 =
					(r0 + g * d1 * b1 - corner * (a3 * (a2 * b1 + b2) + b3)) /
					(1 + g * d1 - g * d1 * a1 + corner * a3 * a2 * a1)
				delta0 = Math.max(-1, Math.min(1, delta0))
				const delta1 = a1 * delta0 + b1,
					delta2 = a2 * delta1 + b2,
					delta3 = a3 * delta2 + b3
				x0 -= delta0
				x1 -= delta1
				x2 -= delta2
				x3 -= delta3
				if (
					delta0 * delta0 + delta1 * delta1 + delta2 * delta2 + delta3 * delta3 <
					1e-14
				) {
					break
				}
			}
			x[0] = x0
			x[1] = x1
			x[2] = x2
			x[3] = x3
			z[0] = 2 * x0 - z[0]
			z[1] = 2 * x1 - z[1]
			z[2] = 2 * x2 - z[2]
			z[3] = 2 * x3 - z[3]
			let feedback = x3
			for (let j = 0; j < feedbackCoupling.length; j++) {
				feedback = tick(feedbackCoupling[j], feedback)
			}
			let output = x3 * 1.06
			const outputCoupling = this.outputCoupling
			for (let j = 0; j < outputCoupling.length; j++) {
				output = tick(outputCoupling[j], output)
			}
			output = tick(this.bassCoupling, output)
			return output * makeup
		}
		_envelopeCutoff(cutoff, envMod, envelope, sweep, devilFish) {
			if (
				cutoff !== this.lastCutoffParam ||
				envMod !== this.lastEnvModParam ||
				devilFish !== this.lastCutoffDevil
			) {
				this.lastCutoffParam = cutoff
				this.lastEnvModParam = envMod
				this.lastCutoffDevil = devilFish
				const rawPos =
					Math.log(cutoff / 313.8152786059267) /
					Math.log(2394.411986817546 / 313.8152786059267)
				const position = Math.max(-0.35, Math.min(1.35, rawPos))
				const low = 3.773996325111173 * envMod + 0.736965594166206
				const high = 4.194548788411135 * envMod + 0.864344900642434
				this.cachedEnvDepth = (low + position * (high - low)) * (1 + 0.25 * devilFish)
				this.cachedEnvOffset = 0.048292930943553 * position + 0.294391201442418
				this.cachedBaseCutoff = cutoff * 2 ** (devilFish * 0.7 * (position - 0.5))
			}
			const hz =
				this.cachedBaseCutoff *
				2 **
					(this.cachedEnvDepth * (envelope - this.cachedEnvOffset) +
						ACCENT_SWEEP_OCTAVES * sweep)
			const limited = hz / Math.sqrt(1 + (hz / 24000) ** 2)
			return Math.min(internalRate * 0.14, Math.max(15, limited))
		}
		_resonance(value) {
			return -Math.expm1(-2.8 * value) / -Math.expm1(-2.8)
		}
		_distortSample(sample, amount, shape, mode, tone) {
			if (amount <= 0.0005) {
				return sample
			}
			// Mid-focus pre-emphasis keeps sub-bass tight while resonant squelch clips cleanly.
			this.distPreLow += (sample - this.distPreLow) * distPreCoefficient
			let out = sample
			if (mode < 0.5) {
				// Mode 0: Warm asymmetric acid overdrive (Boss OD-1 / SD-1 / Mackie style)
				const drive = 1 + 12 * amount * amount
				const focused = sample - 0.45 * this.distPreLow
				const x = focused * drive
				const negScale = 1 - 0.5 * shape
				out =
					x >= 0
						? Math.tanh(x)
						: Math.tanh(x * negScale) / (0.65 + 0.35 * negScale)
				out *= 0.9 / (1 + 0.15 * amount)
			} else if (mode < 1.5) {
				// Mode 1: Hard silicon/LED diode acid clipping (Boss DS-1 / ProCo RAT style)
				const drive = 1 + 26 * amount * amount
				const focused = sample - 0.65 * this.distPreLow
				const x = focused * drive
				const asym = x >= 0 ? 1 : 1 - 0.45 * shape
				const xa = x * asym
				const ax = Math.abs(xa)
				out = (xa / (1 + ax ** 2.4) ** (1 / 2.4)) * 0.92
			} else if (mode < 2.5) {
				// Mode 2: Legacy foldback wavefolder
				const threshold = 1 - 0.9 * amount
				if (Math.abs(sample) > threshold) {
					const clipped = Math.sign(sample) * threshold
					out =
						Math.abs(
							Math.abs(
								((1 - shape) * clipped + shape * sample - threshold) %
									(4 * threshold)
							) -
								2 * threshold
						) - threshold
				}
				out /= threshold
			} else {
				// Mode 3: Mackie CR-1604 console preamp overdrive (Higher State of Consciousness).
				// Keeps bass fundamental intact to intermodulate ("rip") against the resonant
				// peak, boosts upper-mid presence into hard asymmetric op-amp rail clipping
				// with subtle power-rail sag.
				this.mackieSubLow += (sample - this.mackieSubLow) * mackieSubCoefficient
				const tight = sample - this.mackieSubLow
				this.mackiePresLow += (tight - this.mackiePresLow) * mackiePresCoefficient
				const highPres = tight - this.mackiePresLow
				const eqSignal = tight + highPres * (0.55 + 0.95 * shape)
				const drive = 1 + 30 * amount * amount
				const railInput = eqSignal * drive
				const absIn = Math.abs(railInput)
				const sagCoeff = absIn > this.mackieSagEnv ? mackieSagAttack : mackieSagRelease
				this.mackieSagEnv += (Math.min(8, absIn) - this.mackieSagEnv) * sagCoeff
				const sag = 1 / (1 + 0.08 * this.mackieSagEnv)
				const biased = railInput * sag + 0.08 * shape
				const asym = biased >= 0 ? 1 : 0.92
				const x = biased * asym
				const ax = Math.abs(x)
				// Hard-kneed op-amp rail saturation (p = 4)
				out = (x / (1 + ax * ax * ax * ax) ** 0.25) * 0.66
			}
			// Post-clipping analog tone LPF (700 Hz - 16 kHz) + DC blocker for asymmetry.
			const toneHz = 700 * (16000 / 700) ** tone
			const toneCoeff = fastApproach(1 / (2 * Math.PI * toneHz))
			this.distToneState += (out - this.distToneState) * toneCoeff
			this.distDcState += (this.distToneState - this.distDcState) * distDcCoefficient
			// Trim what the drive adds, so turning it up changes the tone more than the level.
			return (this.distToneState - this.distDcState) / (1 + 3 * amount)
		}
		_delaySample(sample, controls) {
			const length = this.delayBuffer.length
			const read = (this.delayPosition - controls.delayTime * rate + length) % length
			const index = Math.floor(read)
			const fraction = read - index
			const delayed =
				this.delayBuffer[index] * (1 - fraction) +
				this.delayBuffer[(index + 1) % length] * fraction
			this.delayBuffer[this.delayPosition] =
				sample * controls.delaySend + delayed * controls.delayFeedback
			this.delayPosition = (this.delayPosition + 1) % length
			return sample + delayed
		}
		_process(start, end, _inputs, outputs) {
			const channels = outputs[0]
			if (!channels?.length) {
				return
			}
			const p = this._parameterInterpolators,
				c = this.controls,
				controlIds = this.controlIds,
				controlCount = controlIds.length,
				channelCount = channels.length,
				fir = this.fir,
				history = this.history
			for (let i = start; i < end; i++) {
				for (let k = 0; k < controlCount; k++) {
					const id = controlIds[k]
					const values = p[id].values
					const value = values.length === 1 ? values[0] : values[i]
					c[id] += (value - c[id]) * controlCoefficientSample
				}
				const devilFish = Math.max(0, Math.min(1, c.filterMode))
				const voiceActive =
					this.gate ||
					this.megAttacking ||
					this.volumeEnvelope >= 1e-6 ||
					this.accentVca >= 1e-6 ||
					Math.abs(this.vcaClickState) >= 1e-6 ||
					(devilFish >= 0.5 && c.resonance >= 0.85)
				if (voiceActive) {
					this.firFlushSamples = 32
					if (c.delaySend > 0.0001) {
						this.delayTailSamples = Math.ceil(
							Math.max(0.5, c.delayTime * (1 + 6 * c.delayFeedback)) * rate
						)
					}
				} else if (this.firFlushSamples <= 0 && this.delayTailSamples <= 0) {
					for (let ch = 0; ch < channelCount; ch++) {
						channels[ch][i] = 0
					}
					continue
				}
				let sample = 0
				if (voiceActive || this.firFlushSamples > 0) {
					if (!voiceActive) {
						this.firFlushSamples--
					}
					this._updateCoupling(devilFish)
					// Subtle thermal analog VCO drift (~±0.35 cents), updated once per output sample.
					this.driftPhase += 0.23 * dt * oversampling
					if (this.driftPhase >= 1) {
						this.driftPhase -= 1
					}
					const drift = 1 + 0.0002 * Math.sin(2 * Math.PI * this.driftPhase)
					const res = this._resonance(c.resonance)
					const k = (18.1 + 6.4 * devilFish) * res
					const drive = 0.55 * 7.5 ** c.overdrive
					const res2 = res * res
					const res4 = res2 * res2
					const resMakeup = 1 + (2 - 1.6 * devilFish * res4 * res4) * res
					const makeup = resMakeup / (1 + 0.45 * c.overdrive)
					const decay = this.accented ? c.accentDecay : c.decay
					const decayFactor = Math.exp((-Math.LN10 * dt) / decay)
					const tieDecayFactor =
						this.tieAccent > 0
							? this.gate
								? Math.exp((-Math.LN10 * dt) / c.accentDecay)
								: releaseCoefficient
							: 0
					const hasDist = c.threshold > 0.0005
					for (let sub = 0; sub < oversampling; sub++) {
						// Continuous C35 slide CV: fast ~120 us IC12 (CD4066) settling when not
						// sliding, or voltage- and direction-dependent RC glide when sliding.
						let slideCoeff = fastSlideCoefficient
						if (this.linearSlide) {
							if (this.glideRemaining > 0) {
								this.pitch +=
									12 *
									Math.log2(
										1 +
											(2 ** ((this.targetPitch - this.pitch) / 12) - 1) /
												this.glideRemaining
									)
								this.glideRemaining--
								slideCoeff = 0
							}
						} else if (this.sliding) {
							const vNorm = Math.max(0, Math.min(4, (this.pitch - 24) / 12))
							const cvFactor = 1 + 0.08 * Math.sin(Math.PI * (vNorm / 4))
							const dirFactor = this.targetPitch >= this.pitch ? 1.04 : 0.96
							const slideTau =
								Math.max(0.002, c.slideTime * 0.3667) * cvFactor * dirFactor
							slideCoeff = fastApproach(slideTau)
						}
						this.pitch += (this.targetPitch - this.pitch) * slideCoeff
						const hz = 440 * 2 ** ((this.pitch - 69 + c.tuning / 100) / 12)
						const oscillator = this._oscillatorSample(hz, c.waveform, drift)
						// MEG: smooth ~3.4 ms RC attack (C42), then exponential decay with
						// finite semiconductor Vbe floor so fast 16th-note tails snap shut cleanly.
						if (this.megAttacking) {
							this.mainEnvelope += (1.08 - this.mainEnvelope) * megAttackCoefficient
							if (this.mainEnvelope >= 1) {
								this.mainEnvelope = 1
								this.megAttacking = false
							}
						} else {
							this.mainEnvelope = Math.max(
								0,
								(this.mainEnvelope - MEG_VBE_FLOOR) * decayFactor + MEG_VBE_FLOOR
							)
						}
						this.volumePeak *= this.gate ? volumeDecay : releaseCoefficient
						if (this.vcaDipSamples > 0) {
							this.vcaDipSamples--
							this.volumeEnvelope += (0.08 - this.volumeEnvelope) * vcaDipCoefficient
						} else {
							this.volumeEnvelope +=
								(this.volumePeak - this.volumeEnvelope) * vegAttackCoefficient
						}
						if (this.tieAccent > 0) {
							this.tieAccent *= tieDecayFactor
							if (this.tieAccent < 1e-5) this.tieAccent = 0
						}
						const accentSource = this.accented
							? Math.max(this.tieAccent, this.mainEnvelope) * c.accent
							: 0
						this.accentVca += (accentSource - this.accentVca) * accentCoefficient
						const sweep = this._accentSweep(accentSource, c.resonance)
						const cutoff = this._envelopeCutoff(
							c.cutoff,
							c.envMod,
							this.mainEnvelope,
							sweep,
							devilFish
						)
						const filtered = this._filterCore(oscillator, cutoff, k, drive, makeup)
						// BA662 VCA: ~0.6V control-pin knee, VEG + smoothed accent + attack thump.
						const vcaRaw = 0.55 * this.volumeEnvelope + 1.3 * this.accentVca
						const vca = ba662Control(vcaRaw)
						const vcaRise = Math.max(0, vca - this.prevVca) * internalRate * 0.00009
						this.prevVca = vca
						this.vcaClickState += (vcaRise - this.vcaClickState) * vcaClickCoefficient
						const vcaOut = tick(
							this.vcaCoupling,
							filtered * vca * 3.1 + this.vcaClickState
						)
						let subSample =
							(Math.tanh(0.95 * vcaOut + BA662_ASYM) - BA662_ASYM_TANH) / 0.95
						if (hasDist) {
							const accentGain = 1 + c.threshold * this.accentVca
							subSample =
								accentGain *
								this._distortSample(
									subSample,
									c.threshold,
									c.shape,
									c.distMode,
									c.tone
								)
						}
						history[this.historyPosition] = subSample
						this.historyPosition = (this.historyPosition + 1) & 127
					}
					// Symmetric 127-tap Blackman-windowed sinc decimation (64 multiplies instead of 127).
					const head = this.historyPosition - 1
					sample = fir[63] * history[(head - 63) & 127]
					for (let tap = 0; tap < 63; tap++) {
						sample +=
							fir[tap] *
							(history[(head - tap) & 127] + history[(head - (126 - tap)) & 127])
					}
				}
				if (this.delayTailSamples > 0 || c.delaySend > 0.0001) {
					sample = this._delaySample(sample, c)
					if (!voiceActive && this.delayTailSamples > 0) {
						this.delayTailSamples--
					}
				}
				// Round off only the hottest accent peaks; everything below 0.6 passes untouched.
				sample = softLimit(sample * c.volume * OUTPUT_GAIN)
				for (let ch = 0; ch < channelCount; ch++) {
					channels[ch][i] = sample
				}
			}
		}
	}
	globalThis.registerProcessor(moduleId, TB303Processor)
}
