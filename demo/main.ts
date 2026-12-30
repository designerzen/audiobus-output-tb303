import {
	createTB303Plugin,
	initializeWamHost,
	TB303_PARAMETERS,
	WAM_AUTOMATION_EVENT,
	WAM_MIDI_EVENT,
	type TB303ParameterId
} from "../index"
import {
	ACID_PATCHES,
	ACID_PATTERNS,
	NOTE_NAMES,
	randomAcidSteps,
	type Step
} from "./patterns"

const BASE_MIDI_C2 = 36

let context: AudioContext | null = null
let plugin: any = null
let audioNode: any = null
let analyser: AnalyserNode | null = null
let bootPromise: Promise<void> | null = null

let playing = false
let bpm = ACID_PATTERNS[0].bpm
let swing = 0
let currentStep = 0
let nextStepTime = 0
let heldSeqNote: number | null = null
let schedulerTimer: number | null = null
let scopeSpectrum = false
let baseOctave = 2
let shiftHeld = false

let steps: Step[] = ACID_PATTERNS[0].steps.map((step) => ({ ...step }))

const playBtn = document.getElementById("play-btn") as HTMLButtonElement
const bpmInput = document.getElementById("bpm") as HTMLInputElement
const bpmOut = document.getElementById("bpm-out") as HTMLOutputElement
const swingInput = document.getElementById("swing") as HTMLInputElement
const swingOut = document.getElementById("swing-out") as HTMLOutputElement
const patternSelect = document.getElementById("pattern-select") as HTMLSelectElement
const patchSelect = document.getElementById("patch-select") as HTMLSelectElement
const randomBtn = document.getElementById("random-btn") as HTMLButtonElement
const synthMount = document.getElementById("synth-mount") as HTMLElement
const stepGrid = document.getElementById("step-grid") as HTMLElement
const scopeCanvas = document.getElementById("scope-canvas") as HTMLCanvasElement
const scopeModeBtn = document.getElementById("scope-mode") as HTMLButtonElement
const midiStatus = document.getElementById("midi-status") as HTMLElement
const keyboardEl = document.getElementById("keyboard") as HTMLElement
const octDownBtn = document.getElementById("oct-down") as HTMLButtonElement
const octUpBtn = document.getElementById("oct-up") as HTMLButtonElement
const octLabel = document.getElementById("oct-label") as HTMLElement
const kbdAccent = document.getElementById("kbd-accent") as HTMLInputElement

async function ensureAudio(): Promise<void> {
	if (bootPromise) {
		await bootPromise
		if (context?.state === "suspended") {
			await context.resume()
		}
		return
	}
	bootPromise = (async () => {
		context = new AudioContext()
		const groupId = await initializeWamHost(context)
		plugin = await createTB303Plugin(groupId, context)
		audioNode = plugin.audioNode
		analyser = context.createAnalyser()
		analyser.fftSize = 2048
		analyser.smoothingTimeConstant = 0.78
		audioNode.connect(analyser)
		analyser.connect(context.destination)

		const gui = await plugin.createGui()
		synthMount.replaceChildren(gui)
		applyPatch(0)
		startScope()
		void initWebMidi()
	})()
	await bootPromise
	if (context?.state === "suspended") {
		await context.resume()
	}
}

function sendMidi(bytes: [number, number, number], time?: number): void {
	if (!audioNode || !context) {
		return
	}
	audioNode.scheduleEvents({
		type: WAM_MIDI_EVENT,
		time: time ?? context.currentTime,
		data: { bytes }
	})
}

function applyPatch(index: number): void {
	const patch = ACID_PATCHES[index]
	if (!patch || !audioNode || !context) {
		return
	}
	const now = context.currentTime
	for (const id of Object.keys(TB303_PARAMETERS) as TB303ParameterId[]) {
		const value = patch.values[id] ?? TB303_PARAMETERS[id].defaultValue
		audioNode.scheduleEvents({
			type: WAM_AUTOMATION_EVENT,
			time: now,
			data: { id, value, normalized: false }
		})
		audioNode.dispatchEvent(
			new CustomEvent(WAM_AUTOMATION_EVENT, {
				detail: { data: { id, value, normalized: false } }
			})
		)
	}
}

// ── 16-Step Lookahead Sequencer ──────────────────────────────────────────────
function stepDurationSeconds(stepIndex: number): number {
	const sixteenth = 60 / bpm / 4
	const swingRatio = (swing / 100) * 0.5
	return stepIndex % 2 === 0 ? sixteenth * (1 + swingRatio) : sixteenth * (1 - swingRatio)
}

function scheduleStep(stepIndex: number, when: number): void {
	const step = steps[stepIndex]
	const duration = stepDurationSeconds(stepIndex)
	if (step.gate) {
		const midi = BASE_MIDI_C2 + step.note + step.octave * 12
		const velocity = step.accent ? 120 : 80
		const prevHeld = heldSeqNote
		// Send new note-on while any previous slid note is still held so tie=true
		// triggers C35 glide without resetting MEG/VEG; release different old pitch right after.
		sendMidi([0x90, midi, velocity], when)
		if (prevHeld !== null && prevHeld !== midi) {
			sendMidi([0x80, prevHeld, 0], when + 0.002)
		}
		if (step.slide) {
			heldSeqNote = midi
		} else {
			sendMidi([0x80, midi, 0], when + duration * 0.52)
			heldSeqNote = null
		}
	} else if (heldSeqNote !== null) {
		sendMidi([0x80, heldSeqNote, 0], when)
		heldSeqNote = null
	}
	const delayMs = Math.max(0, (when - (context?.currentTime ?? when)) * 1000)
	window.setTimeout(() => highlightStep(stepIndex), delayMs)
}

function schedulerTick(): void {
	if (!playing || !context) {
		return
	}
	while (nextStepTime < context.currentTime + 0.1) {
		scheduleStep(currentStep, nextStepTime)
		nextStepTime += stepDurationSeconds(currentStep)
		currentStep = (currentStep + 1) % 16
	}
}

async function togglePlay(): Promise<void> {
	await ensureAudio()
	if (playing) {
		playing = false
		if (schedulerTimer !== null) {
			window.clearInterval(schedulerTimer)
			schedulerTimer = null
		}
		heldSeqNote = null
		sendMidi([0xb0, 123, 0])
		highlightStep(-1)
		playBtn.textContent = "Play Pattern"
		playBtn.classList.remove("playing")
	} else {
		playing = true
		currentStep = 0
		nextStepTime = context!.currentTime + 0.03
		schedulerTick()
		schedulerTimer = window.setInterval(schedulerTick, 25)
		playBtn.textContent = "Stop Pattern"
		playBtn.classList.add("playing")
	}
}

// ── Sequencer Grid UI ────────────────────────────────────────────────────────
const stepElements: HTMLElement[] = []

function renderStepGrid(): void {
	stepGrid.innerHTML = ""
	stepElements.length = 0
	steps.forEach((step, idx) => {
		const cell = document.createElement("div")
		cell.className = "step"

		const num = document.createElement("div")
		num.className = "step-num"
		num.textContent = String(idx + 1).padStart(2, "0")

		const noteSel = document.createElement("select")
		noteSel.setAttribute("aria-label", `Step ${idx + 1} note`)
		NOTE_NAMES.forEach((name, pitch) => {
			const opt = document.createElement("option")
			opt.value = String(pitch)
			opt.textContent = name
			if (pitch === step.note) {
				opt.selected = true
			}
			noteSel.append(opt)
		})
		noteSel.addEventListener("change", () => {
			step.note = Number(noteSel.value)
		})

		const octSel = document.createElement("select")
		octSel.setAttribute("aria-label", `Step ${idx + 1} octave`)
		for (const oct of [-1, 0, 1] as const) {
			const opt = document.createElement("option")
			opt.value = String(oct)
			opt.textContent = oct === -1 ? "−1" : oct === 0 ? "0" : "+1"
			if (oct === step.octave) {
				opt.selected = true
			}
			octSel.append(opt)
		}
		octSel.addEventListener("change", () => {
			step.octave = Number(octSel.value) as -1 | 0 | 1
		})

		const gateBtn = document.createElement("button")
		gateBtn.type = "button"
		gateBtn.className = `step-btn ${step.gate ? "on-gate" : ""}`
		gateBtn.textContent = "GATE"
		gateBtn.addEventListener("click", () => {
			step.gate = !step.gate
			gateBtn.classList.toggle("on-gate", step.gate)
		})

		const accBtn = document.createElement("button")
		accBtn.type = "button"
		accBtn.className = `step-btn ${step.accent ? "on-accent" : ""}`
		accBtn.textContent = "ACC"
		accBtn.addEventListener("click", () => {
			step.accent = !step.accent
			accBtn.classList.toggle("on-accent", step.accent)
		})

		const slideBtn = document.createElement("button")
		slideBtn.type = "button"
		slideBtn.className = `step-btn ${step.slide ? "on-slide" : ""}`
		slideBtn.textContent = "SLD"
		slideBtn.addEventListener("click", () => {
			step.slide = !step.slide
			slideBtn.classList.toggle("on-slide", step.slide)
		})

		cell.append(num, noteSel, octSel, gateBtn, accBtn, slideBtn)
		stepGrid.append(cell)
		stepElements.push(cell)
	})
}

function highlightStep(activeIndex: number): void {
	stepElements.forEach((el, idx) => {
		el.classList.toggle("current", idx === activeIndex)
	})
}

// ── Live Oscilloscope / Spectrum Canvas ──────────────────────────────────────
function startScope(): void {
	const ctx2d = scopeCanvas.getContext("2d")
	if (!ctx2d || !analyser) {
		return
	}
	const timeData = new Float32Array(analyser.fftSize)
	const freqData = new Uint8Array(analyser.frequencyBinCount)

	const draw = () => {
		requestAnimationFrame(draw)
		if (!analyser) {
			return
		}
		const { width, height } = scopeCanvas
		ctx2d.fillStyle = "#140a08"
		ctx2d.fillRect(0, 0, width, height)

		// Grid lines
		ctx2d.strokeStyle = "rgba(255, 106, 69, 0.12)"
		ctx2d.lineWidth = 1
		ctx2d.beginPath()
		ctx2d.moveTo(0, height / 2)
		ctx2d.lineTo(width, height / 2)
		for (let i = 1; i < 8; i++) {
			const gx = (width / 8) * i
			ctx2d.moveTo(gx, 0)
			ctx2d.lineTo(gx, height)
		}
		ctx2d.stroke()

		if (scopeSpectrum) {
			analyser.getByteFrequencyData(freqData)
			const bars = 96
			ctx2d.fillStyle = "#ff6a45"
			for (let i = 0; i < bars; i++) {
				// Log frequency mapping so bass & acid mids fill the screen
				const idx = Math.min(
					freqData.length - 1,
					Math.floor(2 * (freqData.length / 2) ** (i / bars))
				)
				const mag = freqData[idx] / 255
				const h = mag * (height - 10)
				const x = (i / bars) * width
				ctx2d.fillRect(x, height - h, width / bars - 2, h)
			}
		} else {
			analyser.getFloatTimeDomainData(timeData)
			// Rising-edge trigger stabilizes the saw/Q8 square waveform
			let start = 0
			for (let i = 1; i < timeData.length / 2; i++) {
				if (timeData[i - 1] <= 0 && timeData[i] > 0) {
					start = i
					break
				}
			}
			const span = 512
			ctx2d.strokeStyle = "#ff6a45"
			ctx2d.lineWidth = 2
			ctx2d.beginPath()
			for (let i = 0; i < span; i++) {
				const x = (i / (span - 1)) * width
				const y = height / 2 - timeData[start + i] * (height * 0.44)
				if (i === 0) {
					ctx2d.moveTo(x, y)
				} else {
					ctx2d.lineTo(x, y)
				}
			}
			ctx2d.stroke()
		}
	}
	draw()
}

// ── Playable Keyboard & QWERTY ───────────────────────────────────────────────
const KEY_LAYOUT = [
	{ semitone: 0, black: false, kbd: "z" },
	{ semitone: 1, black: true, kbd: "s" },
	{ semitone: 2, black: false, kbd: "x" },
	{ semitone: 3, black: true, kbd: "d" },
	{ semitone: 4, black: false, kbd: "c" },
	{ semitone: 5, black: false, kbd: "v" },
	{ semitone: 6, black: true, kbd: "g" },
	{ semitone: 7, black: false, kbd: "b" },
	{ semitone: 8, black: true, kbd: "h" },
	{ semitone: 9, black: false, kbd: "n" },
	{ semitone: 10, black: true, kbd: "j" },
	{ semitone: 11, black: false, kbd: "m" },
	{ semitone: 12, black: false, kbd: "," },
	{ semitone: 13, black: true, kbd: "l" },
	{ semitone: 14, black: false, kbd: "." },
	{ semitone: 15, black: true, kbd: ";" },
	{ semitone: 16, black: false, kbd: "/" },
	{ semitone: 17, black: false, kbd: "" },
	{ semitone: 18, black: true, kbd: "" },
	{ semitone: 19, black: false, kbd: "" },
	{ semitone: 20, black: true, kbd: "" },
	{ semitone: 21, black: false, kbd: "" },
	{ semitone: 22, black: true, kbd: "" },
	{ semitone: 23, black: false, kbd: "" },
	{ semitone: 24, black: false, kbd: "" }
]

const keyButtons = new Map<number, HTMLElement>()
const activeKeys = new Map<string, number>()

function noteOn(midi: number, accent: boolean): void {
	void ensureAudio().then(() => {
		sendMidi([0x90, midi, accent ? 120 : 80])
	})
}

function noteOff(midi: number): void {
	sendMidi([0x80, midi, 0])
}

function buildKeyboard(): void {
	keyboardEl.innerHTML = ""
	keyButtons.clear()
	for (const item of KEY_LAYOUT) {
		const el = document.createElement("button")
		el.type = "button"
		el.className = `key ${item.black ? "black" : "white"}`
		el.textContent = item.kbd ? item.kbd.toUpperCase() : ""
		const getMidi = () => (baseOctave + 1) * 12 + item.semitone

		el.addEventListener("pointerdown", (event) => {
			event.preventDefault()
			el.setPointerCapture(event.pointerId)
			const midi = getMidi()
			el.dataset.activeMidi = String(midi)
			el.classList.add("active")
			noteOn(midi, kbdAccent.checked || shiftHeld)
		})
		const release = () => {
			const midi = Number(el.dataset.activeMidi)
			if (Number.isFinite(midi)) {
				delete el.dataset.activeMidi
				el.classList.remove("active")
				noteOff(midi)
			}
		}
		el.addEventListener("pointerup", release)
		el.addEventListener("pointercancel", release)

		keyboardEl.append(el)
		keyButtons.set(item.semitone, el)
	}
}

window.addEventListener("keydown", (event) => {
	if (event.key === "Shift") {
		shiftHeld = true
		return
	}
	const tag = (event.target as HTMLElement)?.tagName
	if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") {
		return
	}
	if (event.code === "Space") {
		event.preventDefault()
		void togglePlay()
		return
	}
	if (event.repeat) {
		return
	}
	const k = event.key.toLowerCase()
	const entry = KEY_LAYOUT.find((item) => item.kbd === k)
	if (!entry) {
		return
	}
	const midi = (baseOctave + 1) * 12 + entry.semitone
	activeKeys.set(k, midi)
	keyButtons.get(entry.semitone)?.classList.add("active")
	noteOn(midi, kbdAccent.checked || shiftHeld)
})

window.addEventListener("keyup", (event) => {
	if (event.key === "Shift") {
		shiftHeld = false
		return
	}
	const k = event.key.toLowerCase()
	const midi = activeKeys.get(k)
	if (midi !== undefined) {
		activeKeys.delete(k)
		const entry = KEY_LAYOUT.find((item) => item.kbd === k)
		if (entry) {
			keyButtons.get(entry.semitone)?.classList.remove("active")
		}
		noteOff(midi)
	}
})

// ── Web MIDI Input ───────────────────────────────────────────────────────────
async function initWebMidi(): Promise<void> {
	if (!("requestMIDIAccess" in navigator)) {
		midiStatus.textContent = "MIDI: Unsupported"
		return
	}
	try {
		const access = await navigator.requestMIDIAccess()
		const bindInputs = () => {
			let count = 0
			for (const input of access.inputs.values()) {
				count++
				input.onmidimessage = (ev: MIDIMessageEvent) => {
					const data = ev.data
					if (data && data.length >= 2) {
						sendMidi([data[0], data[1], data[2] ?? 0])
					}
				}
			}
			midiStatus.textContent = count > 0 ? `MIDI: ${count} connected` : "MIDI: Waiting"
			midiStatus.classList.toggle("active", count > 0)
		}
		bindInputs()
		access.onstatechange = bindInputs
	} catch {
		midiStatus.textContent = "MIDI: Blocked"
	}
}

// ── Populate Selects & Wire Controls ─────────────────────────────────────────
ACID_PATTERNS.forEach((pat, i) => {
	const opt = document.createElement("option")
	opt.value = String(i)
	opt.textContent = pat.name
	patternSelect.append(opt)
})
ACID_PATCHES.forEach((patch, i) => {
	const opt = document.createElement("option")
	opt.value = String(i)
	opt.textContent = patch.name
	patchSelect.append(opt)
})

playBtn.addEventListener("click", () => void togglePlay())
bpmInput.addEventListener("input", () => {
	bpm = Number(bpmInput.value)
	bpmOut.textContent = String(bpm)
})
swingInput.addEventListener("input", () => {
	swing = Number(swingInput.value)
	swingOut.textContent = `${swing}%`
})
patternSelect.addEventListener("change", () => {
	const pat = ACID_PATTERNS[Number(patternSelect.value)]
	if (pat) {
		steps = pat.steps.map((step) => ({ ...step }))
		bpm = pat.bpm
		bpmInput.value = String(bpm)
		bpmOut.textContent = String(bpm)
		renderStepGrid()
	}
})
patchSelect.addEventListener("change", () => {
	void ensureAudio().then(() => applyPatch(Number(patchSelect.value)))
})
randomBtn.addEventListener("click", () => {
	steps = randomAcidSteps()
	renderStepGrid()
})
scopeModeBtn.addEventListener("click", () => {
	scopeSpectrum = !scopeSpectrum
	scopeModeBtn.textContent = scopeSpectrum ? "Spectrum" : "Waveform"
})
octDownBtn.addEventListener("click", () => {
	baseOctave = Math.max(0, baseOctave - 1)
	octLabel.textContent = `C${baseOctave}`
})
octUpBtn.addEventListener("click", () => {
	baseOctave = Math.min(5, baseOctave + 1)
	octLabel.textContent = `C${baseOctave}`
})

bpmInput.value = String(bpm)
bpmOut.textContent = String(bpm)
renderStepGrid()
buildKeyboard()
// Mount the WAM2 synth automatically if user clicks anywhere inside the synth mount
synthMount.addEventListener("pointerdown", () => void ensureAudio(), { once: true })
