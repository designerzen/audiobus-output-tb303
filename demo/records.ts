import { parseSteps, type AcidPattern, type CutoffSweep } from "./patterns"

/** Whoever wrote down a line's notes, octaves, accents, slides, holds and transposition. */
export interface Transcription {
	by: string
	url: string
}
const PIKANT: Transcription = { by: "Captain Pikant", url: "https://youtu.be/kf2-WLK3gPA" }
const DUCKTRONIC: Transcription = { by: "DUCKTRONIC", url: "https://www.youtube.com/@ducktronic" }
const JONDENT: Transcription = {
	by: "Jondent",
	url: "https://djjondent.blogspot.com/2020/04/famous-303-bassline-patterns-page-1.html"
}
export type RecordedPattern = AcidPattern & { transcription: Transcription }

interface Line {
	artist: string
	year: number
	bpm: number
	/** A sound from SOUND_GROUPS, driven where the video uses an overdrive pedal. */
	sound: string
	/** Semitones, as set by the hardware's transpose. */
	transpose?: number
	cutoffSweep?: CutoffSweep
	from?: Transcription
	bars: string[]
	/** The bars to play, counted from 1, where that is not simply each once. */
	order?: number[]
}

function record(name: string, { artist, year, bars, order, transpose = 0, from = PIKANT, ...line }: Line): RecordedPattern {
	const parsed = bars.map(parseSteps)
	const played = order?.map((bar) => parsed[bar - 1]) ?? parsed
	return {
		...line,
		name,
		steps: played[0],
		bars: played,
		transpose,
		credit: `${artist}, ${year}`,
		transcription: from
	}
}

const ACCEDE = { artist: "Carbon Based Lifeforms", year: 2017, bpm: 85, sound: "Classic saw" }
const ACPERIENCE = { artist: "Hardfloor", year: 1992, bpm: 125, sound: "Warm drive" }
const ACID_TRACKS = { artist: "Phuture", year: 1987, bpm: 120.6, sound: "Warm drive" }

export const RECORD_GROUPS: Record<string, RecordedPattern[]> = {
	"Acid house": [
		record("Acid Tracks, plain", { ...ACID_TRACKS, bars: ["A3 A1 C1 A#1 E1 C#3 C#1 A#2"] }),
		record("Acid Tracks", { ...ACID_TRACKS, bars: ["A3~ A1 C1! A#1! E1 C#3! C#1 A#2!"] }),
		record("Phuture Jacks", {
			artist: "Phuture",
			year: 1987,
			bpm: 119.7,
			sound: "Land of Confusion",
			from: DUCKTRONIC,
			bars: ["A1 = = C1 = = C2 = = A1 = = D1 = = ="]
		}),
		record("Your Only Friend", {
			artist: "Phuture",
			year: 1987,
			bpm: 117.4,
			sound: "Land of Confusion",
			transpose: -3,
			from: DUCKTRONIC,
			bars: ["D#1 = - - D#1 D1 - D#1 = - F1 = = C1 = ="]
		}),
		record("Land of Confusion", {
			artist: "Armando",
			year: 1987,
			bpm: 126,
			sound: "Land of Confusion",
			transpose: 8,
			from: DUCKTRONIC,
			bars: ["C#2! D1~ A#3! F#1~ F#3 F#3 G1! F#3 F2 G1 F3~ D1!~ F3~ F#1 F#1~ F1!"]
		}),
		record("Downfall", {
			artist: "Armando",
			year: 1988,
			bpm: 120.9,
			sound: "Open and bright",
			transpose: 3,
			from: DUCKTRONIC,
			bars: ["E1~ C4! A3! E1~ C1 C4~ A3! G#3~ G#1 - D#1!~ E3~ G#3~ A3 F#3 F3"]
		}),
		record("Where's Your Child?", {
			artist: "Bam Bam",
			year: 1988,
			bpm: 129.1,
			sound: "Open and bright",
			transpose: 5,
			from: DUCKTRONIC,
			bars: ["B1 C4 D2 B3 F#3"]
		}),
		record("Lack of Love", {
			artist: "Charles B",
			year: 1988,
			bpm: 122.3,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["D1 = = F1 - A1 C2 C2 = - A2 = - F2 = G#1"]
		}),
		record("Acid Thunder", {
			artist: "Fast Eddie",
			year: 1988,
			bpm: 124.3,
			sound: "Land of Confusion",
			from: JONDENT,
			bars: ["D#2 = F#2! E2 = = G2! = = C3 = B2 D2 = D#2 ="]
		}),
		record("Stakker Humanoid", {
			artist: "Humanoid",
			year: 1988,
			bpm: 124.8,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["D2 D2 B1 = B1 B1 = B1 D2 = B1 D2 = B1 F2 ="]
		})
	],
	"Acid techno": [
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
		record("Substance Abuse", {
			artist: "F.U.S.E.",
			year: 1991,
			bpm: 126,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["D#1!~ A#1~ E3!~ C#3"]
		}),
		record("The Seawolf", {
			artist: "Underground Resistance",
			year: 1992,
			bpm: 136.2,
			sound: "Land of Confusion",
			from: DUCKTRONIC,
			bars: ["C#2 G1 G1 B1 C#2 C#2 G1 B1 G1 C#2 A#1 C4 C4 G1 B1 G1"]
		}),
		record("Set Up 707", {
			artist: "Edge of Motion",
			year: 1992,
			bpm: 138.1,
			sound: "Hot console",
			transpose: -4,
			from: DUCKTRONIC,
			bars: ["C1 = = C1 = - C4 = - C4! = - C4 = C4 -"]
		}),
		record("Acperience 1, line A", { ...ACPERIENCE, bars: ["G1 = B1 G2 = E2 = B2"] }),
		record("Acperience 1, line B", { ...ACPERIENCE, bars: ["G1 = G2!"] }),
		record("Acperience 1, line C", {
			...ACPERIENCE,
			sound: "Hot console",
			bars: ["G2~ G1~ G2~ G1~ G2~ G1~ G2~ G1 - G2 G3! G3 = G3! - G3!"]
		}),
		record("Circus Bells (Hardfloor Mix)", {
			artist: "Robert Armani",
			year: 1993,
			bpm: 130.3,
			sound: "Round",
			from: DUCKTRONIC,
			bars: ["F#1 - F#1 - - - F#1 A#1 - - E2 - - - F#2 -"]
		}),
		record("Fever Called Love (Hardfloor Mix)", {
			artist: "Rising High Collective",
			year: 1993,
			bpm: 125.7,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["C#3 - C#2 C#3 - C#2 C#2 - C#3 C#3 C#2 - C#3 - C#2 -"]
		}),
		record("Yeke Yeke (Hardfloor Mix)", {
			artist: "Mory Kanté",
			year: 1994,
			bpm: 128.1,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["C2 C3!~ C2 - D#3 - - C4!"]
		}),
		record("Turkish Bazar", {
			artist: "Emmanuel Top",
			year: 1994,
			bpm: 131.8,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["C2 C2 C2 C#2 C2 C2 C2 C#3~ C2 C2 C2 C#2 C2 C2 C2 C#3!~"]
		}),
		record("Claustrophobic Sting", {
			artist: "The Prodigy",
			year: 1994,
			bpm: 150,
			sound: "Fuzz",
			transpose: 9,
			from: DUCKTRONIC,
			bars: ["A2 A1~ A3! A1 A3~ A1 A2! G#2!~"]
		}),
		record("Confusion (Reconstruction Mix)", {
			artist: "Pump Panel",
			year: 1995,
			bpm: 136.3,
			sound: "Fuzz",
			bars: ["G#2! = = G#2 - G#1 G#2 - B2! - B1 = B1 B2 - B1"]
		}),
		record("Brain Tool", {
			artist: "Junk Project",
			year: 1995,
			bpm: 128,
			sound: "Fuzz",
			bars: ["D1 D2! D2 D2 D2! D2 D2 D2"]
		}),
		record("Access", {
			artist: "DJ Misjah & DJ Tim",
			year: 1995,
			bpm: 140.8,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["A2 - A2 A3 - A2 A2 - A2 A2 A3 A2 - A2 A2 -"]
		}),
		record("An Acid Memory", {
			artist: "Mike Dearborn",
			year: 1995,
			bpm: 129.8,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["D#2 F#1 B1 = G#1 = = C#2 G1 = A#1 = - A1 = C2"]
		}),
		record("Happy Answer, line A", {
			artist: "Rob Acid",
			year: 1993,
			bpm: 146,
			sound: "Higher State",
			transpose: 9,
			from: DUCKTRONIC,
			bars: ["C1! C1~ C4!~ = = = = = = = = A3~ F3~ D3~ C3 C3~"]
		}),
		record("Happy Answer, line B", {
			artist: "Rob Acid",
			year: 1993,
			bpm: 146,
			sound: "Higher State",
			transpose: 9,
			from: DUCKTRONIC,
			bars: ["C2! = C2~ = D2! = E2~ = F2! = F2~ = F2! = C3~ B2!"]
		}),
		record("Golden Times", {
			artist: "Microwave Prince",
			year: 1994,
			bpm: 135.8,
			sound: "Land of Confusion",
			from: DUCKTRONIC,
			bars: ["B1 B2 - B1 = B1 F#2! B2 B1 B1 D3 = B1 C#2 B1! B1"]
		}),
		record("Acid Bites", {
			artist: "Acid Warrior",
			year: 1994,
			bpm: 141.8,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["B2 D3! E2 F1!~ F3~ G#2"]
		}),
		record("Tone", {
			artist: "Emmanuel Top",
			year: 1995,
			bpm: 141.8,
			sound: "Fuzz",
			from: DUCKTRONIC,
			bars: ["C2! C2! C3! C2! C2! C3! C2! C2! C3! C2! C2! C3! C2! C2! C3! C2!"]
		}),
		record("Rubycon", {
			artist: "Emmanuel Top",
			year: 1995,
			bpm: 127.8,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["F#2! E2~ F2~ F#2! F#2! G2 F#2! = F#2~ F2"]
		}),
		record("It's Our Future", {
			artist: "AWeX",
			year: 1995,
			bpm: 137.8,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["C1~ C3 C2~ C3"]
		}),
		record("Back on Plastic", {
			artist: "AWeX",
			year: 1995,
			bpm: 137.9,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["G1~ G2 G1~ G2 G1~ G3 G3! G3! G2~ G2~ G3~ G1 G2~ G2 G3!~ G2"]
		}),
		record("Keep Your Love", {
			artist: "DJ Misjah & DJ Tim",
			year: 1995,
			bpm: 138,
			sound: "Fuzz",
			from: DUCKTRONIC,
			bars: ["D#2! - E2 D#2! - E2 E2 D#3"]
		}),
		record("Psycho City", {
			artist: "DJ Misjah & Groovehead",
			year: 1995,
			bpm: 135.8,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["D#2 D#2 D#3 = D#1 D#2!~ A#2 - D#2 - G#2 D#1 = D#3 D#2 D#2"]
		}),
		record("Dry Ray", {
			artist: "Lausen",
			year: 1995,
			bpm: 127.2,
			sound: "Higher State",
			from: DUCKTRONIC,
			bars: ["E1 = = F1 = = B3~ = B1 = C4 A2 = = A2! ="]
		}),
		record("Heulender Wolf", {
			artist: "Future Breeze",
			year: 1995,
			bpm: 133.9,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["F3 F1 F2 F1 = F2 F1 = F2 F1 F2 F2 = F1 = F3"]
		})
	],
	"Acid since 1996": [
		record("Exceed", {
			artist: "Junk Project",
			year: 1996,
			bpm: 138.9,
			sound: "Fuzz",
			transpose: 1,
			from: DUCKTRONIC,
			bars: ["D#2! E1 D2 D#2 E2 D3! D#2! E1 D2 D#2 E2 D3! D#2 E1 D2 D2"]
		}),
		record("Up to No Good", {
			artist: "Porn Kings",
			year: 1996,
			bpm: 130.2,
			sound: "Open and bright",
			transpose: -12,
			from: DUCKTRONIC,
			bars: ["G#2 = G#2 G#2 = B2 G#2 B2 G#2 B2 G#2 = B2 C3 G#2 E2"]
		}),
		record("The Birdman", {
			artist: "Woody McBride",
			year: 1996,
			bpm: 139.9,
			sound: "Round",
			transpose: -1,
			from: DUCKTRONIC,
			bars: ["D#1 = D#1~ = E1! = F#1~ = D#1! = D#1~ = F1! = G1~ ="]
		}),
		record("Check Your Head (Live in Zürich)", {
			artist: "Ultra-Sonic",
			year: 1996,
			bpm: 153.5,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["F2! F2~ A2 F3 F2! F3 F3! = F2 F2! A2 A2!~ F3 F2! F3 F2!"]
		}),
		record("Destructions", {
			artist: "Kai Tracid",
			year: 1999,
			bpm: 130,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["C2! C4! C#3! C2! C3! C#2~ C3! C3!"]
		}),
		record("Still Raving", {
			artist: "Regal",
			year: 2018,
			bpm: 135,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["C2 C2 D#2! D2~ C2 C2 C2 D2! C2 D2! C2 C2 C2! = C2 C2"]
		}),
		record("303 State", {
			artist: "Ramon Tapia & Kai Tracid",
			year: 2020,
			bpm: 133,
			sound: "Fuzz",
			from: DUCKTRONIC,
			bars: ["C2 C2 C3 C2 C2 C3 C2 C#2 C2 C2 C3 C2 C3!~ C2 C2 C#3!~"]
		}),
		record("Around the Clock", {
			artist: "Nakadia",
			year: 2021,
			bpm: 128,
			sound: "Open and bright",
			from: DUCKTRONIC,
			bars: ["F2 D#2 F2!~ C#2 F1 = F1~ D#2! - D#2 F2! G#1 F1 = = G#1"]
		}),
		record("Rave the Planet", {
			artist: "A*S*Y*S & Kai Tracid",
			year: 2022,
			bpm: 133,
			sound: "Hot console",
			from: DUCKTRONIC,
			bars: ["E2 E2! E3! E2! E2 E3! E2! F2! E2 E2! E2! F3! E2 E2! E3! G2!"]
		})
	],
	"Other records": [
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
		record("Da Funk", {
			artist: "Daft Punk",
			year: 1995,
			bpm: 111,
			sound: "Fuzz",
			transpose: 5,
			bars: ["D1 F3 D2~ A#3 A#2!~ F1 C1!~ A#1 A#3~ D2 C3~ D3!~ D2 D2~ D1~ D#2~"]
		}),
		record("Everybody Needs a 303", {
			artist: "Fatboy Slim",
			year: 1996,
			bpm: 127.4,
			sound: "Ripped square",
			transpose: 12,
			from: JONDENT,
			bars: ["D#1! D#1! C#2! D#1! G#1! D#1! D#2! D#1! C#3! D#1! F#2! D#1! A#1! C#3! D#2! G3!"]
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
		})
	]
}
export const RECORDS: RecordedPattern[] = Object.values(RECORD_GROUPS).flat()
