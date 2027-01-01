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
	PATTERN_GROUPS,
	randomAcidSteps,
	randomSound,
	SOUND_GROUPS,
	type AcidPattern,
	type CutoffSweep,
	type SoundValues,
	type Step
} from "./patterns"
import { randomMelody } from "./melody"
import { RECORD_GROUPS, RECORDS, type RecordedPattern } from "./records"
import { playStep, sweptCutoff } from "./sequencer"

const PATTERNS = [...RECORDS, ...ACID_PATTERNS]

let context: AudioContext | null = null
let plugin: any = null
let audioNode: any = null
let analyser: AnalyserNode | null = null
let bootPromise: Promise<void> | null = null

let playing = false
let bpm = PATTERNS[0].bpm
let swing = 0
let currentStep = 0
/** Steps since play began, so swing stays on the beat through patterns of odd length. */
let playedSteps = 0
let nextStepTime = 0
let heldSeqNote: number | null = null
let schedulerTimer: number | null = null
let scopeSpectrum = false
let baseOctave = 2
let shiftHeld = false
let accentOn = false

let currentSound: SoundValues = {}
/** The bars in playing order. A bar that comes round again is the same array, so it stays one bar to edit. */
let bars: Step[][] = []
let currentBar = 0
let transpose = 0
let cutoffSweep: CutoffSweep | null = null
/** Off while the player has the knob. */
let sweeping = false
/** The bar in the grid. While playing, the scheduler works slightly ahead of it. */
let steps: Step[] = []

const playLabel = document.getElementById("play-label") as HTMLElement
const playBtn = document.getElementById("play-btn") as HTMLButtonElement
const bpmInput = document.getElementById("bpm") as HTMLInputElement
const bpmOut = document.getElementById("bpm-out") as HTMLOutputElement
const swingInput = document.getElementById("swing") as HTMLInputElement
const swingOut = document.getElementById("swing-out") as HTMLOutputElement
const patternSelect = document.getElementById("pattern-select") as HTMLSelectElement
const patchSelect = document.getElementById("patch-select") as HTMLSelectElement
const randomBtn = document.getElementById("random-btn") as HTMLButtonElement
const melodyBtn = document.getElementById("melody-btn") as HTMLButtonElement
const randomSoundBtn = document.getElementById("random-sound-btn") as HTMLButtonElement
const synthMount = document.getElementById("synth-mount") as HTMLElement
const fewerSteps = document.getElementById("fewer-steps") as HTMLButtonElement
const moreSteps = document.getElementById("more-steps") as HTMLButtonElement
const lengthOut = document.getElementById("length-out") as HTMLOutputElement
const patternRecord = document.getElementById("pattern-record") as HTMLElement
const patternCredit = document.getElementById("pattern-credit") as HTMLElement
const patternSource = document.getElementById("pattern-source") as HTMLAnchorElement
const patternBar = document.getElementById("pattern-bar") as HTMLElement
const sweepBtn = document.getElementById("sweep-btn") as HTMLButtonElement
const patternTranspose = document.getElementById("pattern-transpose") as HTMLElement
const stepGrid = document.getElementById("step-grid") as HTMLElement
const scopeCanvas = document.getElementById("scope-canvas") as HTMLCanvasElement
const scopeBtn = document.getElementById("scope-btn") as HTMLButtonElement
const slidersBtn = document.getElementById("sliders-btn") as HTMLButtonElement
const midiBtn = document.getElementById("midi-btn") as HTMLButtonElement
const synthMessage = document.getElementById("synth-message") as HTMLElement
const midiStatus = document.getElementById("midi-status") as HTMLElement
const keyboardEl = document.getElementById("keyboard") as HTMLElement
const octDownBtn = document.getElementById("oct-down") as HTMLButtonElement
const octUpBtn = document.getElementById("oct-up") as HTMLButtonElement
const octLabel = document.getElementById("oct-label") as HTMLElement
const kbdAccent = document.getElementById("kbd-accent") as HTMLButtonElement

const SLIDERS_KEY = "tb303-sliders"
function storedSliders(): boolean {
	try {
		return localStorage.getItem(SLIDERS_KEY) === "true"
	} catch {
		return false
	}
}
let slidersOn = storedSliders()
function showSliders(on: boolean): void {
	slidersOn = on
	slidersBtn.setAttribute("aria-pressed", String(on))
	const panel = synthMount.querySelector<HTMLElement>("[data-dynamic-gui]")
	if (panel) {
		panel.dataset.controls = on ? "sliders" : "knobs"
	}
}

/** Builds the synth while the audio context is still suspended, so its panel shows straight away. */
function loadSynth(): Promise<void> {
	bootPromise ??= (async () => {
		context = new AudioContext()
		const groupId = await initializeWamHost(context)
		plugin = await createTB303Plugin(groupId, context)
		audioNode = plugin.audioNode
		analyser = context.createAnalyser()
		analyser.fftSize = 2048
		analyser.smoothingTimeConstant = 0.78
		audioNode.connect(analyser)
		analyser.connect(context.destination)
		synthMount.replaceChildren(await plugin.createGui())
		showSliders(slidersOn)
		applySound(currentSound)
		startScope()
	})().catch((error) => {
		console.error(error)
		synthMessage.textContent =
			"The synthesizer couldn’t load. Check your connection, then reload the page."
		throw error
	})
	return bootPromise
}

/** Browsers only let sound start from a click or key press, so call this from one. */
async function ensureAudio(): Promise<void> {
	await loadSynth()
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

function applySound(values: SoundValues): void {
	currentSound = values
	if (!audioNode || !context) {
		return
	}
	const now = context.currentTime
	for (const id of Object.keys(TB303_PARAMETERS) as TB303ParameterId[]) {
		// The player's level carries over from one sound to the next.
		if (id === "volume") {
			continue
		}
		const value = values[id] ?? TB303_PARAMETERS[id].defaultValue
		scheduleParameter(id, value, now)
		showParameter(id, value)
	}
}

function scheduleParameter(id: TB303ParameterId, value: number, time: number): void {
	audioNode?.scheduleEvents({
		type: WAM_AUTOMATION_EVENT,
		time,
		data: { id, value, normalized: false }
	})
}

/** Turns the panel's knob without sending the value to the synth again. */
function showParameter(id: TB303ParameterId, value: number): void {
	audioNode?.dispatchEvent(
		new CustomEvent(WAM_AUTOMATION_EVENT, {
			detail: { data: { id, value, normalized: false } }
		})
	)
}

/** Often enough that the filter glides instead of stepping. */
const SWEEP_POINTS = 16
const SWEEP_REDRAW = 4

function sweepCutoff(when: number, duration: number): void {
	if (!cutoffSweep || !sweeping || !context) {
		return
	}
	for (let point = 0; point < SWEEP_POINTS; point++) {
		const fraction = point / SWEEP_POINTS
		const time = when + fraction * duration
		const value = sweptCutoff(cutoffSweep, playedSteps + fraction)
		scheduleParameter("cutoff", value, time)
		if (point % SWEEP_REDRAW === 0) {
			window.setTimeout(
				() => {
					if (playing && sweeping) {
						showParameter("cutoff", value)
					}
				},
				Math.max(0, (time - context.currentTime) * 1000)
			)
		}
	}
}

function setSweeping(on: boolean): void {
	sweeping = on
	sweepBtn.setAttribute("aria-pressed", String(on))
}

/** Puts the knob back where the sound has it, after the turns already queued. */
function endSweep(): void {
	if (sweeping) {
		const cutoff = currentSound.cutoff ?? TB303_PARAMETERS.cutoff.defaultValue
		scheduleParameter("cutoff", cutoff, Math.max(nextStepTime, context?.currentTime ?? 0))
		showParameter("cutoff", cutoff)
	}
	setSweeping(false)
}

// ── Lookahead Sequencer ──────────────────────────────────────────────────────
function stepDurationSeconds(): number {
	const sixteenth = 60 / bpm / 4
	const swingRatio = (swing / 100) * 0.5
	return playedSteps % 2 === 0 ? sixteenth * (1 + swingRatio) : sixteenth * (1 - swingRatio)
}

function scheduleStep(bar: Step[], barIndex: number, stepIndex: number, when: number): void {
	const { messages, held } = playStep(
		bar[stepIndex],
		when,
		stepDurationSeconds(),
		heldSeqNote,
		transpose
	)
	heldSeqNote = held
	for (const { bytes, time } of messages) {
		sendMidi(bytes, time)
	}
	const delayMs = Math.max(0, (when - (context?.currentTime ?? when)) * 1000)
	window.setTimeout(() => {
		// The pattern may have been changed or edited since this step was queued.
		if (playing && bars[barIndex] === bar) {
			if (steps !== bar) {
				steps = bar
				renderStepGrid()
			}
			showBar(barIndex)
			highlightStep(stepIndex)
		}
	}, delayMs)
}

function schedulerTick(): void {
	if (!playing || !context) {
		return
	}
	while (nextStepTime < context.currentTime + 0.1) {
		if (currentStep >= bars[currentBar].length) {
			currentStep = 0
			currentBar = (currentBar + 1) % bars.length
		}
		sweepCutoff(nextStepTime, stepDurationSeconds())
		scheduleStep(bars[currentBar], currentBar, currentStep, nextStepTime)
		nextStepTime += stepDurationSeconds()
		currentStep++
		playedSteps++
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
		// Notes already queued ahead would otherwise start after that and hang.
		sendMidi([0xb0, 123, 0], nextStepTime)
		highlightStep(-1)
		playLabel.textContent = "Play"
		playBtn.classList.remove("playing")
	} else {
		playing = true
		currentStep = 0
		currentBar = 0
		playedSteps = 0
		nextStepTime = context!.currentTime + 0.03
		schedulerTick()
		schedulerTimer = window.setInterval(schedulerTick, 25)
		playLabel.textContent = "Stop"
		playBtn.classList.add("playing")
	}
}

// ── Sequencer Grid UI ────────────────────────────────────────────────────────
const stepElements: HTMLElement[] = []
const LOWEST_OCTAVE = -1
const MAX_STEPS = 16
const HIGHEST_PITCH = 36

function createPad(kind: string, label: string, on: boolean, toggle: () => boolean) {
	const pad = document.createElement("button")
	pad.type = "button"
	pad.className = `pad pad-${kind}`
	pad.setAttribute("aria-label", label)
	pad.setAttribute("aria-pressed", String(on))
	pad.addEventListener("click", () => {
		pad.setAttribute("aria-pressed", String(toggle()))
		markPatternEdited()
	})
	return pad
}

function createStepLabels(): HTMLElement {
	const labels = document.createElement("div")
	labels.className = "step-labels"
	labels.setAttribute("aria-hidden", "true")
	for (const text of ["Note", "Pitch", "Accent", "Slide"]) {
		const label = document.createElement("span")
		label.textContent = text
		labels.append(label)
	}
	return labels
}

function createStep(step: Step, index: number): HTMLElement {
	const number = index + 1
	const cell = document.createElement("div")
	cell.className = "step"
	cell.classList.toggle("beat", index % 4 === 0)
	cell.classList.toggle("rest", !step.gate)

	const notePad = createPad("note", `Step ${number}`, step.gate, () => {
		step.gate = !step.gate
		cell.classList.toggle("rest", !step.gate)
		return step.gate
	})

	const pitch = document.createElement("input")
	pitch.type = "range"
	pitch.className = "pitch"
	pitch.min = "0"
	pitch.max = String(HIGHEST_PITCH)
	pitch.value = String((step.octave - LOWEST_OCTAVE) * 12 + step.note)
	pitch.setAttribute("aria-label", `Step ${number} pitch`)
	const showPitch = () => {
		const name = `${NOTE_NAMES[step.note].replace("#", "♯")}${step.octave + 2}`
		notePad.textContent = name
		pitch.setAttribute("aria-valuetext", name)
		pitch.style.setProperty("--at", String(Number(pitch.value) / HIGHEST_PITCH))
	}
	pitch.addEventListener("input", () => {
		const value = Number(pitch.value)
		step.note = value % 12
		step.octave = (Math.floor(value / 12) + LOWEST_OCTAVE) as Step["octave"]
		showPitch()
		markPatternEdited()
	})
	showPitch()

	cell.append(
		notePad,
		pitch,
		createPad("accent", `Step ${number} accent`, step.accent, () => (step.accent = !step.accent)),
		createPad("slide", `Step ${number} slide`, step.slide, () => (step.slide = !step.slide))
	)
	return cell
}

function renderStepGrid(): void {
	lengthOut.textContent = String(steps.length)
	fewerSteps.disabled = steps.length === 1
	moreSteps.disabled = steps.length === MAX_STEPS
	stepElements.splice(0, stepElements.length, ...steps.map(createStep))
	// Narrow screens fold the pattern into two lines, each with its own row names.
	stepGrid.replaceChildren(
		createStepLabels(),
		...stepElements.slice(0, 8),
		...(steps.length > 8 ? [createStepLabels(), ...stepElements.slice(8)] : [])
	)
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

	new ResizeObserver(() => {
		scopeCanvas.width = Math.round(scopeCanvas.clientWidth * devicePixelRatio)
		scopeCanvas.height = Math.round(scopeCanvas.clientHeight * devicePixelRatio)
	}).observe(scopeCanvas)

	const draw = () => {
		requestAnimationFrame(draw)
		if (!analyser) {
			return
		}
		const { width, height } = scopeCanvas
		ctx2d.fillStyle = "#1b0d0a"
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
			ctx2d.lineWidth = 2 * devicePixelRatio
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
	{ semitone: 0, black: false, kbd: "z", code: "KeyZ" },
	{ semitone: 1, black: true, kbd: "s", code: "KeyS" },
	{ semitone: 2, black: false, kbd: "x", code: "KeyX" },
	{ semitone: 3, black: true, kbd: "d", code: "KeyD" },
	{ semitone: 4, black: false, kbd: "c", code: "KeyC" },
	{ semitone: 5, black: false, kbd: "v", code: "KeyV" },
	{ semitone: 6, black: true, kbd: "g", code: "KeyG" },
	{ semitone: 7, black: false, kbd: "b", code: "KeyB" },
	{ semitone: 8, black: true, kbd: "h", code: "KeyH" },
	{ semitone: 9, black: false, kbd: "n", code: "KeyN" },
	{ semitone: 10, black: true, kbd: "j", code: "KeyJ" },
	{ semitone: 11, black: false, kbd: "m", code: "KeyM" },
	{ semitone: 12, black: false, kbd: ",", code: "Comma" },
	{ semitone: 13, black: true, kbd: "l", code: "KeyL" },
	{ semitone: 14, black: false, kbd: ".", code: "Period" },
	{ semitone: 15, black: true, kbd: ";", code: "Semicolon" },
	{ semitone: 16, black: false, kbd: "/", code: "Slash" },
	{ semitone: 17, black: false, kbd: "", code: "" },
	{ semitone: 18, black: true, kbd: "", code: "" },
	{ semitone: 19, black: false, kbd: "", code: "" },
	{ semitone: 20, black: true, kbd: "", code: "" },
	{ semitone: 21, black: false, kbd: "", code: "" },
	{ semitone: 22, black: true, kbd: "", code: "" },
	{ semitone: 23, black: false, kbd: "", code: "" },
	{ semitone: 24, black: false, kbd: "", code: "" }
]

const keyButtons = new Map<number, HTMLElement>()
const activeKeys = new Map<string, number>()

function noteOn(midi: number, accent: boolean): void {
	void ensureAudio().then(() => {
		sendMidi([0x90, midi, accent ? 120 : 80])
	})
}

function noteOff(midi: number): void {
	void ensureAudio().then(() => sendMidi([0x80, midi, 0]))
}

function buildKeyboard(): void {
	keyboardEl.innerHTML = ""
	keyButtons.clear()
	for (const item of KEY_LAYOUT) {
		const el = document.createElement("button")
		el.type = "button"
		el.className = `key ${item.black ? "black" : "white"} ${item.semitone > 12 ? "upper" : ""}`
		el.setAttribute("aria-label", `${NOTE_NAMES[item.semitone % 12]}, key ${item.semitone + 1}`)
		el.tabIndex = -1
		el.textContent = item.kbd ? item.kbd.toUpperCase() : ""
		const getMidi = () => (baseOctave + 1) * 12 + item.semitone

		el.addEventListener("pointerdown", (event) => {
			event.preventDefault()
			el.setPointerCapture(event.pointerId)
			const midi = getMidi()
			el.dataset.activeMidi = String(midi)
			el.classList.add("active")
			noteOn(midi, accentOn || shiftHeld)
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

// A clicked button would keep focus and take the next press of Space from the transport.
document.addEventListener("mousedown", (event) => {
	if ((event.target as Element).closest("button")) {
		event.preventDefault()
	}
})

window.addEventListener("keydown", (event) => {
	if (event.key === "Shift") {
		shiftHeld = true
		return
	}
	// The panel's controls sit in a shadow tree, so look past the event's own target.
	const target = event.composedPath()[0]
	if (
		event.ctrlKey ||
		event.metaKey ||
		event.altKey ||
		(target instanceof Element &&
			target.matches("select, textarea, input:not([type='range'])"))
	) {
		return
	}
	if (event.code === "Space") {
		if (target instanceof Element && target.matches("button, a, [role='radio']")) {
			return
		}
		event.preventDefault()
		if (!event.repeat) {
			void togglePlay()
		}
		return
	}
	const entry = KEY_LAYOUT.find((item) => item.code && item.code === event.code)
	if (!entry) {
		return
	}
	event.preventDefault()
	if (activeKeys.has(event.code)) {
		return
	}
	const midi = (baseOctave + 1) * 12 + entry.semitone
	activeKeys.set(event.code, midi)
	keyButtons.get(entry.semitone)?.classList.add("active")
	noteOn(midi, accentOn || shiftHeld)
})

function releaseKey(code: string): void {
	const midi = activeKeys.get(code)
	if (midi === undefined) {
		return
	}
	activeKeys.delete(code)
	const entry = KEY_LAYOUT.find((item) => item.code === code)
	if (entry) {
		keyButtons.get(entry.semitone)?.classList.remove("active")
	}
	noteOff(midi)
}
window.addEventListener("keyup", (event) => {
	if (event.key === "Shift") {
		shiftHeld = false
		return
	}
	releaseKey(event.code)
})
window.addEventListener("blur", () => {
	shiftHeld = false
	for (const code of [...activeKeys.keys()]) {
		releaseKey(code)
	}
})

// ── Web MIDI Input ───────────────────────────────────────────────────────────
async function connectMidi(): Promise<void> {
	try {
		const access = await navigator.requestMIDIAccess()
		await ensureAudio()
		const bindInputs = () => {
			const inputs = [...access.inputs.values()].filter((input) => input.state === "connected")
			for (const input of inputs) {
				input.onmidimessage = (ev: MIDIMessageEvent) => {
					const data = ev.data
					if (data && data.length >= 2) {
						sendMidi([data[0], data[1], data[2] ?? 0])
					}
				}
			}
			midiStatus.textContent = inputs.length
				? `Playing from ${inputs.map((input) => input.name ?? "MIDI device").join(", ")}`
				: "Plug in a MIDI device to play it here."
		}
		bindInputs()
		access.onstatechange = bindInputs
		midiBtn.hidden = true
	} catch {
		midiStatus.textContent = "MIDI is blocked. Allow it in your browser’s site settings."
	}
}

// ── Populate Selects & Wire Controls ─────────────────────────────────────────
function fillSelect(select: HTMLSelectElement, groups: Record<string, { name: string }[]>): void {
	let index = 0
	for (const [label, items] of Object.entries(groups)) {
		const group = document.createElement("optgroup")
		group.label = label
		for (const { name } of items) {
			group.append(new Option(name, String(index++)))
		}
		select.append(group)
	}
}
fillSelect(patternSelect, { ...RECORD_GROUPS, ...PATTERN_GROUPS })
fillSelect(patchSelect, SOUND_GROUPS)
const randomSoundOption = new Option("Random sound", "random")
randomSoundOption.hidden = true
patchSelect.append(randomSoundOption)
const editedOption = document.createElement("option")
editedOption.value = "edited"
editedOption.textContent = "Your pattern"
editedOption.hidden = true
patternSelect.append(editedOption)

/** An edit keeps the bar on show and loops it. */
function markPatternEdited(): void {
	useOwnBars([steps])
}
function useOwnBars(own: Step[][]): void {
	editedOption.hidden = false
	patternSelect.value = "edited"
	bars = own
	currentBar = 0
	showBar(0)
	patternRecord.hidden = true
	showTranspose()
}
function showBar(index: number): void {
	patternBar.textContent = bars.length > 1 ? `Bar ${index + 1} of ${bars.length}` : ""
}
function showTranspose(): void {
	patternTranspose.textContent = transpose
		? `Sounds ${Math.abs(transpose)} ${Math.abs(transpose) === 1 ? "semitone" : "semitones"} ${transpose > 0 ? "higher" : "lower"}`
		: ""
}
function selectPattern(pat: AcidPattern | RecordedPattern): void {
	const copies = new Map<Step[], Step[]>()
	bars = (pat.bars ?? [pat.steps]).map((bar) => {
		const copy = copies.get(bar) ?? bar.map((step) => ({ ...step }))
		copies.set(bar, copy)
		return copy
	})
	steps = bars[0]
	currentBar = 0
	currentStep = 0
	transpose = pat.transpose ?? 0
	endSweep()
	cutoffSweep = pat.cutoffSweep ?? null
	sweepBtn.hidden = !cutoffSweep
	bpm = pat.bpm
	const sound = ACID_PATCHES.findIndex((patch) => patch.name === pat.sound)
	if (sound >= 0) {
		patchSelect.value = String(sound)
		applySound(ACID_PATCHES[sound].values)
	}
	setSweeping(!!cutoffSweep)
	patternRecord.hidden = !("transcription" in pat)
	if ("transcription" in pat) {
		patternCredit.textContent = pat.credit ?? ""
		patternSource.textContent = pat.transcription.by
		patternSource.href = pat.transcription.url
	}
	showTranspose()
	showBar(0)
	showTempo()
	renderStepGrid()
}
function showTempo(): void {
	bpmInput.value = String(bpm)
	bpmOut.textContent = `${bpm} BPM`
}

playBtn.addEventListener("click", () => void togglePlay())
bpmInput.addEventListener("input", () => {
	bpm = Number(bpmInput.value)
	showTempo()
})
swingInput.addEventListener("input", () => {
	swing = Number(swingInput.value)
	swingOut.textContent = `${swing}%`
})
patternSelect.addEventListener("change", () => {
	const pat = PATTERNS[Number(patternSelect.value)]
	if (pat) {
		selectPattern(pat)
	}
})
fewerSteps.addEventListener("click", () => {
	steps.pop()
	renderStepGrid()
	markPatternEdited()
})
moreSteps.addEventListener("click", () => {
	steps.push({ note: 0, octave: 0, gate: false, accent: false, slide: false })
	renderStepGrid()
	markPatternEdited()
})
patchSelect.addEventListener("change", () => {
	const patch = ACID_PATCHES[Number(patchSelect.value)]
	if (patch) {
		applySound(patch.values)
	}
})
randomSoundBtn.addEventListener("click", () => {
	applySound(randomSound())
	randomSoundOption.hidden = false
	patchSelect.value = "random"
})
function playNewLine(line: Step[][]): void {
	steps = line[0]
	transpose = 0
	endSweep()
	cutoffSweep = null
	sweepBtn.hidden = true
	renderStepGrid()
	useOwnBars(line)
}
randomBtn.addEventListener("click", () => playNewLine([randomAcidSteps()]))
melodyBtn.addEventListener("click", () => playNewLine(randomMelody()))
scopeBtn.addEventListener("click", () => {
	scopeSpectrum = !scopeSpectrum
	scopeBtn.setAttribute("aria-pressed", String(scopeSpectrum))
})
slidersBtn.addEventListener("click", () => {
	showSliders(!slidersOn)
	try {
		localStorage.setItem(SLIDERS_KEY, String(slidersOn))
	} catch {
		// Storage is blocked, so the choice lasts until the page closes.
	}
})
sweepBtn.addEventListener("click", () => {
	if (sweeping) {
		endSweep()
	} else {
		setSweeping(true)
	}
})
const cutoffControl = (event: Event) =>
	event
		.composedPath()
		.find(
			(target): target is HTMLInputElement =>
				target instanceof Element &&
				target.matches("[label='Cutoff'], [aria-label='Cutoff']")
		)
/** When the last turn queued by a sweep that the player stopped will have played. */
let sweepTail = 0
let resendTimer = 0
// Taking hold of the cutoff stops it moving by itself.
for (const type of ["pointerdown", "wheel", "keydown"]) {
	synthMount.addEventListener(
		type,
		(event) => {
			if (sweeping && cutoffControl(event)) {
				sweepTail = nextStepTime
				setSweeping(false)
			}
		},
		{ capture: true, passive: true }
	)
}
// Turns already queued would land on top of the player's, so send that again after them.
for (const type of ["input", "dblclick"]) {
	synthMount.addEventListener(
		type,
		(event) => {
			const wait = sweepTail - (context?.currentTime ?? 0)
			const control = cutoffControl(event)
			if (wait <= 0 || !control) {
				return
			}
			const { value } = control
			window.clearTimeout(resendTimer)
			resendTimer = window.setTimeout(
				() => {
					control.value = value
					control.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
				},
				wait * 1000 + 50
			)
		},
		{ capture: true }
	)
}
kbdAccent.addEventListener("click", () => {
	accentOn = !accentOn
	kbdAccent.setAttribute("aria-pressed", String(accentOn))
})
midiBtn.hidden = !("requestMIDIAccess" in navigator)
midiBtn.addEventListener("click", () => void connectMidi())
octDownBtn.addEventListener("click", () => {
	baseOctave = Math.max(0, baseOctave - 1)
	octLabel.textContent = `Oct ${baseOctave}`
})
octUpBtn.addEventListener("click", () => {
	baseOctave = Math.min(5, baseOctave + 1)
	octLabel.textContent = `Oct ${baseOctave}`
})

const opening = RECORDS.findIndex(({ name }) => name === "Higher State of Consciousness")
patternSelect.value = String(opening)
selectPattern(PATTERNS[opening])
buildKeyboard()
showSliders(slidersOn)
loadSynth().catch(() => {})
