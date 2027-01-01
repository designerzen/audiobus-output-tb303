import { isAudibleSlide, pick, pitchOf, shuffled, type Step } from "./patterns"

/** Minor scales, in semitones above the root. The ones listed twice come up twice as often. */
const PENTATONIC = [0, 3, 5, 7, 10]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const DORIAN = [0, 2, 3, 5, 7, 9, 10]
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10]
const SCALES = [PENTATONIC, PENTATONIC, MINOR, MINOR, DORIAN, PHRYGIAN]
/** The notes of the minor seventh chord, which sound settled on a beat. */
const CHORD = [0, 3, 7, 10]

/**
 * Half-bar rhythms: T is a note of the tune, p the low root under it, = holds and . rests.
 * The tune mostly falls off the beat. Each set has the same number of tune notes throughout.
 */
const RHYTHMS = [
	["TppTp.Tp", "T=pT=pTp", "p.TppT.T", "pTp.T=pT", "T.pTppT.", "ppTp.TpT"],
	["TpTp.TpT", "TTp.TpTp", "pTpT.TpT", "T.TpT=pT", "TpTT.pT=", "ppTT.pTT"]
]
/** Ways home to the root, in steps of the scale above it. */
const CADENCES = [
	[2, 1, 0],
	[3, 2, 0],
	[4, 2, 0],
	[1, -1, 0],
	[2, -1, 0]
]
const MOVES = [-2, -1, -1, 0, 1, 1, 2]

const mod = (value: number, size: number) => ((value % size) + size) % size
const tuneSteps = (rhythm: string) => [...rhythm].flatMap((kind, index) => (kind === "T" ? index : []))

/** The rules a tune of four phrases has to follow. Notes are semitones from its root; it loops. */
function singsWell(phrases: number[][], rhythms: string[], top: number): boolean {
	const tune = phrases.flat()
	// Struck on a beat, or held across one.
	const onBeat = rhythms.flatMap((rhythm) =>
		tuneSteps(rhythm).map((index) => index % 4 === 0 || (index % 4 === 3 && rhythm[index + 1] === "="))
	)
	if (Math.min(...tune) < -5 || Math.max(...tune) > top) {
		return false
	}
	// The question climbs above the opening and is left open; the answer comes home.
	if (Math.max(...phrases[1]) <= Math.max(...phrases[0]) || mod(phrases[1].at(-1)!, 12) === 0) {
		return false
	}
	if (new Set(tune.map((note) => mod(note, 12))).size < 4) {
		return false
	}
	return tune.every((note, index) => {
		const interval = tune[(index + 1) % tune.length] - note
		const following = tune[(index + 2) % tune.length] - tune[(index + 1) % tune.length]
		const settled = CHORD.includes(mod(note, 12))
		const size = Math.abs(interval)
		return (
			(settled || !onBeat[index]) &&
			// A note outside the chord passes by step to its neighbour; the fourth may also hang.
			(settled || mod(note, 12) === 5 || size === 1 || size === 2) &&
			size !== 6 &&
			size <= 9 &&
			// After a leap the tune turns back.
			(size < 5 || interval * following <= 0)
		)
	})
}

/** Whether one pitch is struck more than three times running, which loses the tune. */
function drones(steps: Step[]): boolean {
	const struck = steps.filter((step, index) => {
		const previous = steps.at(index - 1)!
		const held = previous.slide && pitchOf(previous) === pitchOf(step)
		return step.gate && !held
	})
	return struck.some((step, index) =>
		[1, 2, 3].every((ahead) => pitchOf(struck[(index + ahead) % struck.length]) === pitchOf(step))
	)
}

/** Slides and accents for one rhythm, so that a phrase keeps its phrasing when it returns. */
function articulate(rhythm: string) {
	const tune = tuneSteps(rhythm)
	const slides = shuffled(
		[...rhythm].flatMap((kind, index) => {
			const next = rhythm[index + 1]
			return kind !== "." && (next === "T" || (next === "p" && kind !== "p")) ? index : []
		})
	).slice(0, pick([1, 2, 2]))
	// An accent belongs on a note that is struck, not on one slid into.
	const struck = tune.filter((index) => !slides.includes(index - 1))
	return { slides, accents: shuffled(struck).slice(0, pick([1, 2])) }
}

/**
 * A two-bar line built like a tune: a short motif, the same idea climbing to an open end, the motif
 * again, then a way home to the root. A low root runs underneath, as in most acid lines.
 */
export function randomMelody(): Step[][] {
	// Most tries break a rule somewhere. One that passes turns up well within a few milliseconds.
	for (;;) {
		const scale = pick(SCALES)
		const set = pick(RHYTHMS)
		const [first, second] = [pick(set), pick(set)]
		const rhythms = [first, second, first, second]
		const toNote = (degree: number) =>
			Math.floor(degree / scale.length) * 12 + scale[mod(degree, scale.length)]

		const motif = [pick([0, 3, 7].map((note) => scale.indexOf(note)))]
		while (motif.length < tuneSteps(first).length) {
			motif.push(motif.at(-1)! + pick(MOVES))
		}
		const climb = pick([1, 2, 2, 3])
		const question = motif.map((degree) => degree + climb)
		question[question.length - 1] += pick([-2, -1, 0, 1])
		const answer = [...motif.slice(0, -3), ...pick(CADENCES)]

		// The tune sits an octave over the low root, or for a darker line, around it.
		const lift = pick([12, 12, 0])
		const phrases = [motif, question, motif, answer].map((phrase) => phrase.map(toNote))
		if (!singsWell(phrases, rhythms, lift ? 8 : 12)) {
			continue
		}

		// The motif needs a shape of its own against the low root.
		const moving = phrases[0].filter((note) => note + lift !== 0)
		if (new Set(moving).size < 2) {
			continue
		}

		const root = pick([-7, -5, -4, -3, -2, 0, 1])
		const phrasing = new Map([first, second].map((rhythm) => [rhythm, articulate(rhythm)]))
		const steps = phrases.flatMap((phrase, half): Step[] => {
			const { slides, accents } = phrasing.get(rhythms[half])!
			let played = 0
			let pitch = root
			return [...rhythms[half]].map((kind, index) => {
				if (kind === "T") {
					pitch = root + lift + phrase[played++]
				} else if (kind === "p") {
					pitch = root
				}
				return {
					note: mod(pitch, 12),
					octave: Math.floor(pitch / 12) as Step["octave"],
					gate: kind !== ".",
					accent: accents.includes(index),
					slide: slides.includes(index) || rhythms[half][index + 1] === "="
				}
			})
		})
		// A slide that goes nowhere would only join two notes, and a very wide one is a siren.
		steps.forEach((step, index) => {
			const next = steps[(index + 1) % steps.length]
			const held = rhythms.join("")[index + 1] === "="
			const wide = Math.abs(pitchOf(next) - pitchOf(step)) > 15
			step.slide &&= held || (isAudibleSlide(steps, index) && !wide)
		})
		const bars = [steps.slice(0, 16), steps.slice(16)]
		if (!drones(steps) && bars.every((bar) => bar.filter((_, index) => index < 15 && isAudibleSlide(bar, index)).length >= 2)) {
			return bars
		}
	}
}
