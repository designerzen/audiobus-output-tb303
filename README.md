# audiobus-output-tb303

An authentic, circuit-modelled **TB-303** Web Audio Module (**WAM2**) bass synthesizer with **Devil Fish** mods, 4× oversampled analog DSP, a silver front panel laid out like the hardware, and a playable 16-step acid sequencer demo.

**[Live Demo →](https://designerzen.github.io/audiobus-output-tb303/)**

## Features & Circuit Authenticity

Built to capture the physical behavior of a real Roland TB-303 rather than a generic subtractive synth:

- **Q8 Saw-to-Square Waveshaper & Free-Running VCO:** PolyBLEP sawtooth with finite reset flyback and subtle curvature, 6-bit R-2R pitch DAC micro-tolerances, and a modelled Q8 single-transistor saturating stage with pitch-dependent duty cycle, curved ramp-crossing transition, C11/R45 high-pass droop, and RMS-matched Saw/Square balance.
- **IC12 (CD4066) / C35 Continuous Slide Circuit:** Pitch CV evolves continuously on capacitor C35—fast ~120 µs CD4066 settling on non-slid notes, and voltage- and direction-dependent exponential RC glide on tied notes (60 ms stock, 20–360 ms Devil Fish) with no envelope reset.
- **C18/C19 Nonlinear Diode Ladder (4× Oversampled):** Models bidirectional interstage loading with the real capacitor ratio (`C18 = 0.018 µF`, `C19 = C24 = C26 = 0.033 µF`), trapezoidal integration + bounded Newton-Raphson feedback solver, subtle Q12/Q13 differential-pair asymmetry, Stinchcombe's RC coupling pole/zero network (C17 placed physically before the nonlinear core), and a 127-tap Blackman-windowed sinc decimator.
- **Stock vs. Devil Fish Filter Modes** (*Original* and *Extended* on the panel):
  - **Stock:** Authentic razor-edge resonance ceiling (`k_max = 18.1` — wet, shrieking acid squelch from 1–5 kHz without breaking into pure bass self-oscillation) and tight ~92 Hz C17 bass coupling.
  - **Devil Fish:** Extended cutoff/EnvMod range, screaming self-oscillation (`k_max = 24.5`), deeper ~28.6 Hz bass coupling, and pre-filter **VCF Overdrive** (R62 mod).
- **D24 / R46 / VR4B (50 kΩ) / C13 / R72 / Q10 Gimmick Accent Sweep:** Models the dual-gang resonance/accent RC network with progressive upper-half VR4B taper, D24 forward drop, Q10 base conduction knee (~0.6 V) for clean accent tails, and inter-note C13 charge accumulation across consecutive accented 16th notes.
- **Analog C42 MEG & BA662 VCA:** Smooth ~3.4 ms exponential filter-envelope RC attack with finite semiconductor Vbe discharge floor, BA662A ~0.6 V control-pin turn-on knee, C42/Q31 rapid-retrigger dip for tight 16th-note separation, subtle attack CV thump, and warm asymmetric OTA saturation on hot accented peaks.
- **4× Oversampled Acid Distortion & Delay:** True-bypass at 0, with **Overdrive** (Boss OD-1/SD-1 warm drive), **Diode** (Boss DS-1 / ProCo RAT hard silicon/LED clipping), **Foldback** (legacy wavefolder), **Mackie** (CR-1604 console preamp op-amp rail overdrive with presence emphasis and rail sag, modelled on Josh Wink's *Higher State of Consciousness* chain), post-clipping **Tone** filter, and fractional stereo delay.

## Installation

```sh
pnpm add github:designerzen/audiobus-output-tb303
```

The panel's controls come from another Git-hosted package, which current pnpm blocks by default. Allow it in the host's `pnpm-workspace.yaml`:

```yaml
blockExoticSubdeps: false
```

## Quick Start

```ts
import {
	createTB303Plugin,
	initializeWamHost,
	WAM_AUTOMATION_EVENT,
	WAM_MIDI_EVENT
} from "audiobus-output-tb303"

const context = new AudioContext()
const groupId = await initializeWamHost(context)
const plugin = await createTB303Plugin(groupId, context)

plugin.audioNode.connect(context.destination)

// Mount the front panel
const gui = await plugin.createGui()
document.querySelector("#synth")!.append(gui)

// Trigger an accented C2 note (velocity >= 100 triggers Accent)
const now = context.currentTime
plugin.audioNode.scheduleEvents(
	{ type: WAM_MIDI_EVENT, time: now, data: { bytes: [0x90, 36, 120] } },
	{ type: WAM_MIDI_EVENT, time: now + 0.14, data: { bytes: [0x80, 36, 0] } }
)

// Automate Cutoff Freq via WAM2 parameter events
plugin.audioNode.scheduleEvents({
	type: WAM_AUTOMATION_EVENT,
	time: now,
	data: { id: "cutoff", value: 680, normalized: false }
})
```

> Browsers suspend audio until a user gesture — call `await context.resume()` inside a click or key handler.

## MIDI & Playing Behavior

| Input | TB-303 Behavior |
| --- | --- |
| **Overlapping Note-On** | Triggers **Slide** (ties MEG & VEG, glides pitch via C35 RC time constant) |
| **Velocity ≥ 100** | Triggers **Accent** (switches MEG to Accent Decay, drives D24/C13 gimmick sweep & BA662 VCA boost) |
| **Velocity < 100** | Normal unaccented note |
| **Pitch Bend** | ±2 semitones |
| **CC 64 / CC 65** | Sustain / Portamento |
| **CC 120 / CC 123** | All Sound Off / All Notes Off |

## Front Panel

The top row holds the hardware's own controls in their original order: Tuning, Cutoff, Resonance, Env mod, Decay and Accent, with Waveform and Volume. **Mods**, **Distortion** and **Delay** sit below and are additions to the original. Double-click a knob to reset it.

To swap the knobs for sliders, set `data-controls` on the panel. The demo's **Sliders** button does this and remembers the choice.

```ts
gui.dataset.controls = "sliders" // or "knobs", the default
```

## Slides and Accents

- **Slide:** play a note before releasing the last one. Under Mods, RC is the original curved glide. Linear moves evenly in Hz like the HarmonEasy wavetable 303. Both keep the main envelopes running. In the demo a step's slide runs into the step after it, as on the hardware.
- **Accent:** play at velocity 100 or more. The note gets louder, takes the shorter accent decay and opens the filter further. A tied accent gets a separate pulse even after the filter envelope has decayed. Drive compensation keeps the accent audible through clipping. Accents in a row stack, because C13 has not discharged, so each opens higher than the last.

The demo has 57 lines from 51 records, 25 original patterns, 28 sounds and a randomiser for each. **Melody** makes a random two-bar tune instead: a short motif in a minor key that climbs to an open end, then returns and comes home to the root, over a low root note. The notes, octaves, accents, slides, holds, tempos and transpositions of the lines from records are copied from published transcriptions, credited under each pattern: Captain Pikant's [*A Short History of the 303 in 12 songs*](https://youtu.be/kf2-WLK3gPA), the pattern sheets of [DUCKTRONIC](https://www.youtube.com/@ducktronic) and [Jondent's list](https://djjondent.blogspot.com/2020/04/famous-303-bassline-patterns-page-1.html). For the last two, the tempo and transposition were measured on the original recordings, where the notes were also checked; the sounds chosen for them are ours, except that Singing slides, Higher State and Land of Confusion were fitted to the 303 in the original recordings. Higher State of Consciousness also turns the cutoff while it plays, as the record does; **Move cutoff** or the knob itself stops it. A pattern has 1 to 16 steps, and a slide onto the same pitch ties the two. The tests check that slides glide, that ties hold and that accents come through on every sound.

## Calibration

The filter range, bass roll-off, input drive, accent decay, accent level and note release were fitted to dry recordings of a hardware TB-303 clone: the synth's knobs were matched to 55 plain notes and the error that remained was traced to the engine. Slide time and gate length were checked against the same recordings. They hold only the saw wave and no knob positions, so the depth of the accent sweep is still an estimate. The square wave's pulse width was measured instead from the even harmonics of the 303s on Land of Confusion, Phuture Jacks and Your Only Friend. It is even near D2, wider below and narrower above; the exact point differs from one hardware unit to the next.

## Parameters

All parameters default to **stock Roland TB-303** calibration out of the box:

| Module | Parameter ID | Range | Default | Notes |
| --- | --- | --- | --- | --- |
| **Bass line** | `waveform` | `0` Saw, `1` Square | `0` | Sawtooth or Q8 waveshaped hollow square |
| | `tuning` | −700 .. +700 cents | `0` | Master fine/coarse tuning |
| | `cutoff` | 180 .. 3200 Hz | `550` | Logarithmic resonant peak frequency |
| | `resonance` | 0 .. 1 | `0.65` | Feedback Q & VR4B gimmick sweep taper |
| | `envMod` | 0 .. 1 | `0.55` | Filter envelope depth (with authentic negative resting-floor shift) |
| | `decay` | 0.1 .. 2.5 s | `0.45` | Normal MEG decay time to 10% |
| | `accent` | 0 .. 1 | `0.65` | Accent gimmick sweep & VCA boost amount |
| | `volume` | 0 .. 1 | `0.65` | Master output gain |
| **Mods** | `filterMode` | `0` Original, `1` Extended | `0` | Stock liquid squelch vs. self-oscillating Devil Fish + deep bass |
| | `overdrive` | 0 .. 1 | `0` | Pre-filter VCF Overdrive (Devil Fish R62 mod, up to +17.5 dB) |
| | `slideMode` | 0 RC, 1 Linear | `0` | Glide curve selected at note onset |
| | `slideTime` | 0.02 .. 0.36 s | `0.06` | RC slide setting or exact linear ramp duration |
| | `accentDecay` | 0.06 .. 0.6 s | `0.15` | Accented MEG decay time |
| **Distortion** | `distMode` | `0` Soft (overdrive), `1` Hard (diode), `2` Fold, `3` Console (Mackie) | `0` | 4× oversampled acid pedal & CR-1604 console overdrive |
| | `threshold` | 0 .. 1 | `0` | Drive amount (`0` = true bypass) |
| | `shape` | 0 .. 1 | `0.5` | Clipping asymmetry / foldback shape |
| | `tone` | 0 .. 1 | `0.65` | Post-distortion tone filter (700 Hz – 16 kHz) |
| **Delay** | `delayTime` | 0.01 .. 2 s | `0.45` | Fractional interpolated delay time |
| | `delayFeedback` | 0 .. 0.85 | `0` | Delay feedback amount |
| | `delaySend` | 0 .. 1 | `0` | Delay send level |

## Entry Points

- `audiobus-output-tb303` — full package (`createTB303Plugin`, `createTB303Gui`, `destroyTB303Gui`, `initializeWamHost`, parameters, descriptor, processor)
- `audiobus-output-tb303/parameters` — parameter definitions, control groups & WAM2 descriptor
- `audiobus-output-tb303/processor` — self-contained AudioWorklet processor module
- `audiobus-output-tb303/gui` — front panel
- `audiobus-output-tb303/host` — WAM2 host initializer & event constants

## Development

Requires Node.js 22.12+ and pnpm.

```sh
pnpm install
pnpm dev          # Launch the interactive demo
pnpm type-check   # Strict TypeScript check
pnpm test         # Run quantitative DSP verification tests
pnpm build        # Build the static demo site into site/
```

## References & License

- Roland TB-303 Service Notes & Schematic
- Robin Whittle — [*TB-303's Unique Characteristics*](https://www.firstpr.com.au/rwi/dfish/303-unique.html), [*TB-303 Slide Analysis*](https://www.firstpr.com.au/rwi/dfish/303-slide.html), and BA662 VCA click notes (Real World Interfaces / Devil Fish)
- Prismal Labs — [*TB-303: accent, slide and original pattern behavior*](https://prismallabs.com/research/tb-303-accent-slide-and-original-pattern-behavior/) and [*TB-303: tracing the oscillator, filter and amplifier*](https://prismallabs.com/research/tb-303-tracing-the-oscillator-filter-and-amplifier/)
- Tim Stinchcombe — *Analysis of the Moog Transistor Ladder and Derivative Filters* & TB-303 diode ladder notes
- Vadim Zavalishin — *The Art of VA Filter Design*; Will Pirkle — *Virtual Analog Diode Ladder Filter* (App Note 6)
- Antti Huovilainen (DAFx-04), Federico Fontana (IEEE TASLP 2010), Stefano D'Angelo & Vesa Välimäki (IEEE TASLP 2014), Kurt J. Werner et al. (AES 2015 / DAFx-17)

Licensed under **GPL-3.0-or-later** (building upon Emil Loer's GPL-3.0 TB-303 foundation). See [LICENSE](LICENSE).
