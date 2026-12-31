import { parseSteps, type AcidPattern, type CutoffSweep } from "./patterns"

/** The notes, octaves, accents, slides, holds, tempos and transpositions here are copied from this video. */
export const TRANSCRIPTION = {
	by: "Captain Pikant",
	url: "https://youtu.be/kf2-WLK3gPA"
}

interface Line {
	artist: string
	year: number
	bpm: number
	/** A sound from SOUND_GROUPS, driven where the video uses an overdrive pedal. */
	sound: string
	/** Semitones, as set by the hardware's transpose. */
	transpose?: number
	cutoffSweep?: CutoffSweep
	bars: string[]
	/** The bars to play, counted from 1, where that is not simply each once. */
	order?: number[]
}

function record(name: string, { artist, year, bars, order, transpose = 0, ...line }: Line): AcidPattern {
	const parsed = bars.map(parseSteps)
	const played = order?.map((bar) => parsed[bar - 1]) ?? parsed
	return { ...line, name, steps: played[0], bars: played, transpose, credit: `${artist}, ${year}` }
}

const ACCEDE = { artist: "Carbon Based Lifeforms", year: 2017, bpm: 85, sound: "Classic saw" }
const ACPERIENCE = { artist: "Hardfloor", year: 1992, bpm: 125, sound: "Warm drive" }
const ACID_TRACKS = { artist: "Phuture", year: 1987, bpm: 120.6, sound: "Warm drive" }

export const RECORDS: AcidPattern[] = [
	record("Higher State of Consciousness", {
		artist: "Josh Wink",
		year: 1995,
		bpm: 134,
		sound: "Higher State",
		// On the record the filter's peak travels between about 600 Hz and 4 kHz, straight through the notes.
		cutoffSweep: { low: 740, high: 3000, steps: 6 },
		bars: [
			"G#1~ C2 - G#1 = G#1 G#1~ C2 G#1~ C2 - - - - - -",
			"G#1~ C2 - G#1 G#1~ C2 G#1~ C2 G#1~ C2 - - G#1~ C2 G#1~ C2",
			"G#1~ C2 G#1 = = G#1 C2 G#1 C2 G#1 = C2 G#1 = = C2",
			"G#1~ C2 G#1~ C2 G#1~ C2 G#1~ C2 G#1~ C2 G#1~ C2 G#1~ C2 G#1~ C2",
			"G#1~ C2 G#1~ C2 G#1 = = G#1 C2 G#1 C2 G#1 = C2 G#1~ =",
			"G#1 C2 G#1 = G#1 = = G#1 C2 G#1 C2 G#1 = C2 G#1~ =",
			"G#1 C2 G#1 = G#1 = = G#1 C2 G#1 C2 G#1 = C2 G#1 =",
			"G#1~ C2 G#1 = = G#1 C2 G#1 G#1~ C2 G#1 = = G#1 C2 G#1"
		],
		order: [1, 2, 3, 3, 3, 4, 5, 6, 6, 7, 7, 8, 8, 8, 8, 8, 8, 8]
	}),
	record("Acid Tracks, plain", { ...ACID_TRACKS, bars: ["A3 A1 C1 A#1 E1 C#3 C#1 A#2"] }),
	record("Acid Tracks", { ...ACID_TRACKS, bars: ["A3~ A1 C1! A#1! E1 C#3! C#1 A#2!"] }),
	record("Acperience 1, line A", { ...ACPERIENCE, bars: ["G1 = B1 G2 = E2 = B2"] }),
	record("Acperience 1, line B", { ...ACPERIENCE, bars: ["G1 = G2!"] }),
	record("Acperience 1, line C", {
		...ACPERIENCE,
		sound: "Hot console",
		bars: ["G2~ G1~ G2~ G1~ G2~ G1~ G2~ G1 - G2 G3! G3 = G3! - G3!"]
	}),
	record("Confusion (Reconstruction Mix)", {
		artist: "Pump Panel",
		year: 1995,
		bpm: 136.3,
		sound: "Fuzz",
		bars: ["G#2! = = G#2 - G#1 G#2 - B2! - B1 = B1 B2 - B1"]
	}),
	record("Da Funk", {
		artist: "Daft Punk",
		year: 1995,
		bpm: 111,
		sound: "Fuzz",
		transpose: 5,
		bars: ["D1 F3 D2~ A#3 A#2!~ F1 C1!~ A#1 A#3~ D2 C3~ D3!~ D2 D2~ D1~ D#2~"]
	}),
	record("Brain Tool", {
		artist: "Junk Project",
		year: 1995,
		bpm: 128,
		sound: "Fuzz",
		bars: ["D1 D2! D2 D2 D2! D2 D2 D2"]
	}),
	record("Overpowered", {
		artist: "Róisín Murphy",
		year: 2007,
		bpm: 117,
		sound: "Warm drive",
		transpose: 5,
		bars: [
			"D#1 D#1 D#3! D#2 D#3 D#2~ F#3 D#2~ D#1!~ F#3! D#1~ = D#3 F#3 D#2 C2",
			"D#1 D#1 D#3! D#2 D#3 D#2~ F#3 D#2~ D#1!~ G#3! D#1~ = D#3 F#3 D#2 C2"
		]
	}),
	record("Emotinium", {
		artist: "Roy of the Ravers",
		year: 2015,
		bpm: 127.1,
		sound: "Singing slides",
		transpose: 12,
		bars: [
			"- - F3 D#3 F3 D#3~ G#3~ F3 - F3 = D#3 F3 - F3~ F2~",
			"F2 = C4~ = A#3!~ G#3 = F3~ F2~ G#2~ F3~ = G#3 = A#3! F3!",
			"- - G#3! = F3! G#3 D#3! F3! F2 = G#3! - F3~ F2 G#3!~ F3~",
			"F3 = = D#3!~ D#2! = = G#2! D#3! F3~ D#3~ C3 D#2~ C3 C2!~ D#3"
		]
	}),
	record("Accede, line A", {
		...ACCEDE,
		bars: ["D3! = = F3! = = G3! = = A3 C4! G3 F3! G3! A3! F3!"]
	}),
	record("Accede, line B", { ...ACCEDE, bars: ["D3 D2 D2 D2 D3 D2 D2! D3~"] }),
	record("Accede, line C", {
		...ACCEDE,
		transpose: 12,
		bars: [
			"D2! = = = = - A2! - C3! F2! = = A2! - F3! =",
			"D2! = = = = - A2! - C3! F2! = = A2! - C3! D3!",
			"D2! = = = = - A2! - C3! F2! = = A2! - D3! F3!",
			"D2! = = = = - A2! - C3! F2! = = G2! - D3! ="
		]
	}),
	record("Gym Leader Battle", {
		artist: "Pokémon Sword and Shield",
		year: 2019,
		bpm: 139.9,
		sound: "Fuzz",
		transpose: 12,
		bars: [
			"G3!~ = D3 D2 - D1 D2 - D3! - D#2! = D#2 D#2! D2!~ =",
			"D1 D3 - D1 D2! - A#2 - C3~ C#3 C#3! C#3 - C#3 A#2 =",
			"G2 = = G2 G3 = = G3 D3 = = D3 C3 = = C3",
			"B2 = D3 G1 B2 - B2 = = B2 C3 - D3 = = D3",
			"B2 = = B2 - B1 C3 = B2 - A2 - G2 = = F2",
			"G2 = = G2 - - G1 = B1 - C2 - D2 = = D2"
		],
		order: [1, 2, 1, 2, 1, 2, 1, 2, 3, 4, 5, 6, 3, 4, 5, 6, 3, 4, 5, 6]
	}),
	record("Raga Bhairav", {
		artist: "Charanjit Singh",
		year: 1982,
		bpm: 119.8,
		sound: "Classic saw",
		bars: [
			"D2 = D3 = D2 = D3 D2 = D#3 = D#2 D#3 = D3 =",
			"A#2~ C#3 = A2~ A#2 = G2~ A2 = F#2~ G2 = D#2~ F#2~ = =",
			"D2 = D3 = D2 D3 = D2 = D3 = D2 D3 = D2 =",
			"F#2~ D#2 = G2~ F#2 = A2~ G2 = A#2~ A2 = C#3~ A#2 = ="
		]
	}),
	record("Rip It Up", {
		artist: "Orange Juice",
		year: 1982,
		bpm: 105.7,
		sound: "Round",
		bars: [
			"E2 = C2 = G1 = = = = = D1 E1 G1 = E1 =",
			"D2 = A1 = D1 = = = G2 = = = F#2 = = =",
			"A1 = = = = = B2 = = = A2 = E2 = C2 =",
			"G1 = = = = = A2 = = = G2 = D2 = G1 =",
			"G1 = - - G1 = - - G1 = - - G1 = G1 ="
		],
		order: [1, 2, 1, 2, 1, 2, 3, 4, 3, 5, 5, 5, 5]
	})
]
