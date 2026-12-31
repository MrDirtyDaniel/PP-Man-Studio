export const examples = [
  [
    "Porch light",
    "Acoustic",
    84,
    "Fingerpicked steel-string guitar, intimate low vocal, small-room sound. Add brushed drums and warm upright bass for the chorus.",
    "[Verse 1 - intimate]\nLeft the porch light on till dawn\nWatched the moths come one by one\n\n[Chorus - two voices]\nCome in slow, the floorboards sing\nThis old house remembers everything",
  ],
  [
    "County line",
    "Country",
    104,
    "Driving train beat, bright acoustic strumming, pedal steel replies, relaxed country vocal and close chorus harmonies.",
    "[Verse]\nThe county line is just a sign\nBut it keeps you on your side and me on mine\n\n[Chorus]\nMeet me where the red dirt ends\nWe can start as strangers once again",
  ],
  [
    "After hours",
    "Blues",
    76,
    "Slow electric blues shuffle, smoky guitar bends answered by Hammond organ, tight kick, roomy snare, leave space between phrases.",
    "",
  ],
  [
    "Signal fire",
    "Rock",
    126,
    "Crunchy double-tracked rhythm guitars, dry verse vocal, stadium drums and wide open chorus chords.",
    "[Verse - restrained]\nI can see the sparks from here\nOne by one they disappear\n\n[Chorus - full band]\nSend a signal through the pines\nLet the smoke draw out the lines",
  ],
  [
    "Low orbit",
    "Electronic",
    112,
    "Analog synth arpeggios, rounded bass, crisp drum machine, glassy lead. Open the filter gradually, then drop to a sparse pulse.",
    "",
  ],
  [
    "Floodgate",
    "Metal",
    156,
    "Palm-muted low guitar riff, syncopated accents, precise double kick, melodic twin guitar lead, half-time breakdown.",
    "",
  ],
  [
    "First snow",
    "Cinematic",
    68,
    "Felt piano opening, quiet cello answer, layered strings swell slowly into a lyrical horn melody. Natural concert hall decay.",
    "",
  ],
  [
    "Lantern market",
    "Game",
    100,
    "Playful town theme with pizzicato strings, hand percussion, wooden flute and bouncing bass. Repeat the opening motif at the end.",
    "",
  ],
  [
    "Last checkpoint",
    "Game",
    148,
    "Boss battle cue, urgent low strings, distorted synth ostinato, taiko hits and short brass calls. Steady energy, no long intro.",
    "",
  ],
  [
    "Blue velvet sky",
    "Soul",
    92,
    "Warm electric piano, muted guitar, laid-back snare, expressive soul vocal and gospel backing harmonies.",
    "[Verse]\nRain on the window, shoes by the door\nWe turn the kitchen to a dance floor\n\n[Chorus]\nStay for the slow song, stay for the spin\nLet that blue velvet sky roll in",
  ],
  [
    "Paper boats",
    "Pop",
    118,
    "Bright indie pop, clean guitar hook, handclaps and a clear lead vocal. Lift the chorus with layered voices.",
    "[Verse]\nFold a little boat from a grocery list\nSend it down the street in the morning mist\n\n[Chorus]\nFollow the water, follow it home\nEven a river starts out alone",
  ],
  [
    "Still water",
    "Ambient",
    60,
    "Soft tape piano, long harmonic pads, distant bowed textures. Slow changes with no percussion, gentle low end.",
    "",
  ],
] as const;
export const guides = [
  [
    "First song",
    "Open Examples and choose a starting point. Applying it fills Custom mode. Edit the style and lyrics, then use Create. Start at 60 seconds and one result. Save a favorite before changing settings.",
  ],
  [
    "Write a prompt",
    "Name the genre, two or three instruments, vocal style and one change over time. Try “Warm acoustic folk, fingerpicked guitar, close vocal, brushed drums enter at the chorus.” Put words to sing in Lyrics.",
  ],
  [
    "Record guitar and voice",
    "Use Record and allow microphone access. Choose a mic or USB interface. Wear headphones and play the loudest part first. Lower input gain if the meter reaches red. Record a clean 20–30 seconds. Stop, listen, trim and save a WAV before experimenting.",
  ],
  [
    "Continue a take",
    "In Record choose Continue and enter how many seconds to add. The tool selects Repaint and overlaps the last second. Add your next lyrics and describe the transition in Style. The voice and playing may change.",
  ],
  [
    "Build a song from a chorus",
    "Record your chorus (12–20 s works best; clips under 11 s automatically loop 2× for clean vocals). Step 1: pick Full band (pro singer + band) — it sets Remix Strength 0.30, Melody Retention 0.0, and 50 steps on Base/XL-Base. Write your [Chorus] lyrics (repeated twice if looped) and describe your genre & instruments in Style, then press Create. Step 2: load your favorite take from Load song…, choose Add before (intro / verse), write [Intro] and [Verse 1], and press Create. Step 3: load that result from Load song…, choose Continue (add after), write [Verse 2], [Chorus] and [Outro], and press Create.",
  ],
  [
    "Replace a chorus",
    "Open a recording or import a finished song in Record. Choose Replace section and mark the start and end using the trim controls. Preview the selection. Apply, then describe the replacement and supply the lyrics. Repaint works in seconds, not by section name.",
  ],
  [
    "Remix or add a band",
    "Remix reinterprets the whole take. Full band adds a rhythm-section prompt. Neither isolates your performance or guarantees the original voice. Inspiration uses the sound as a reference for a new track.",
  ],
  [
    "Arrange sections",
    "Use Builder to add and reorder sections. Duplicate a chorus to repeat the words. Add a direction like “quiet harmonies”. Tags guide the performance. They do not lock timing or guarantee an identical melody.",
  ],
  [
    "Backing tracks",
    "Choose an instrumental example, set your key and tempo, and describe what should leave room for you. Try “Blues shuffle in A, bass, drums and organ, no lead guitar, no vocals.”",
  ],
  [
    "Tempo, key and meter",
    "BPM sets speed. Try 75 for a ballad or 120 for pop. Key sets the tonal center. Time signature groups beats, usually 4/4. Leave values automatic if unsure. Match your recording when you know them.",
  ],
  [
    "Seed, batch and duration",
    "Random seed gives new takes. Keep a seed and the rest of the settings fixed for comparisons. Batch generates several takes at once. Bulk repeats the job. Start with one of each to conserve memory. Duration is in seconds.",
  ],
  [
    "Think and language model",
    "Think uses the optional planner for song structure. Try it for new songs. Remix and Repaint use the source directly. Temperature, Top K and Top P change how freely the planner chooses ideas. Leave them at defaults to start.",
  ],
  [
    "Steps, shift and guidance",
    "For Turbo start with 8 steps and shift 3. Steps refine the audio, shift changes where those steps focus. Guidance is mainly for Base. Custom timesteps override the normal schedule. Keep the default sampler unless comparing results.",
  ],
  [
    "Audio and export",
    "WAV is useful for editing. MP3 is smaller for sharing. Source audio supplies the material to edit. Reference audio guides the overall sound. Download important takes before clearing browser data or reinstalling.",
  ],
  [
    "Troubleshooting",
    "If the mic is silent, check browser permissions, Windows input settings and the selected device. For memory errors use batch 1, shorter clips and close games. If the UI loses connection, reopen the launcher and wait for Ready.",
  ],
];
