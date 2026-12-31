import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Square,
  Wand2,
  RotateCcw,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Download,
  Upload,
} from "lucide-react";
import {
  ChordChoice,
  GrooveStyle,
  KeyInfo,
  MelodyNote,
  MixMode,
  diatonicChords,
  estimateBpm,
  estimateKey,
  exportMidiFile,
  extractNotes,
  getMonoSlice,
  isBlackKey,
  keyOptions,
  midiToHz,
  midiToName,
  monoToStereoWavFile,
  parseMidiFile,
  rankProgressions,
  renderGuidedMono,
  scalePitchClasses,
  snapMidiToKey,
  suggestChords,
} from "./melodyEngine";

export type GuideMeta = {
  bpm: number;
  keyScale: string;
  usedGuide: boolean;
  repeats: number;
};

export type BackingPreset = {
  keyInfo: KeyInfo;
  bpm: number;
  chords: ChordChoice[];
  groove: GrooveStyle;
};

type Props = {
  visible?: boolean;
  sourceBuf?: AudioBuffer;
  startSec: number;
  endSec: number;
  disabled?: boolean;
  backingPreset?: BackingPreset | null;
  onApplyGuide: (file: File, meta: GuideMeta) => Promise<void>;
};

const ROW_H = 22;
const KEY_W = 48;

export function MelodyEditor({
  visible = true,
  sourceBuf,
  startSec,
  endSec,
  disabled = false,
  backingPreset = null,
  onApplyGuide,
}: Props) {
  const baseDur = sourceBuf ? Math.max(1, endSec - startSec) : 8;
  const [customDur, setCustomDur] = useState(8);
  const clipDur = sourceBuf ? baseDur : customDur;
  const allKeys = useMemo(() => keyOptions(), []);

  const [initialNotes, setInitialNotes] = useState<MelodyNote[]>([]);
  const [notes, setNotes] = useState<MelodyNote[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [keyInfo, setKeyInfo] = useState<KeyInfo>(
    backingPreset?.keyInfo ?? { root: 0, minor: true, label: "C minor" },
  );
  const [bpm, setBpm] = useState(backingPreset?.bpm ?? 62);
  const [chords, setChords] = useState<ChordChoice[]>(
    () =>
      backingPreset?.chords ??
      suggestChords([], { root: 0, minor: true, label: "C minor" }, 8, 4),
  );
  const [groove, setGroove] = useState<GrooveStyle>(
    backingPreset?.groove ?? "ballad",
  );
  const [mixMode, setMixMode] = useState<MixMode>(sourceBuf ? "tuned" : "midi");
  const [backingLevel, setBackingLevel] = useState(0.85);
  const [loop2x, setLoop2x] = useState(clipDur < 11);
  const [playKind, setPlayKind] = useState<"guide" | "midi" | null>(null);
  const playing = playKind !== null;
  const [playTime, setPlayTime] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [engineLabel, setEngineLabel] = useState<string>(
    sourceBuf ? "Analyzing…" : "Manual MIDI",
  );
  const [midiError, setMidiError] = useState("");

  const acRef = useRef<AudioContext | null>(null);
  const srcRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number>(0);
  const playStartWall = useRef<number>(0);
  const gridRef = useRef<HTMLDivElement>(null);

  const dragRef = useRef<{
    id: string;
    kind: "move" | "resize";
    startX: number;
    startY: number;
    origStart: number;
    origDur: number;
    origMidi: number;
    lastMidi: number;
  } | null>(null);

  function getAc() {
    return acRef.current ?? (acRef.current = new AudioContext());
  }

  function auditionNote(midi: number, dur = 0.24) {
    try {
      const ac = getAc();
      void ac.resume();
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = "triangle";
      osc2.type = "sine";
      osc.frequency.value = midiToHz(midi);
      osc2.frequency.value = midiToHz(midi) * 2;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc2.start(now);
      osc.stop(now + dur + 0.02);
      osc2.stop(now + dur + 0.02);
    } catch {
      // ignore Web Audio block before gesture
    }
  }

  function stopPreview() {
    cancelAnimationFrame(rafRef.current);
    try {
      srcRef.current?.stop();
    } catch {
      // already stopped
    }
    srcRef.current = null;
    setPlayKind(null);
    setPlayTime(-1);
  }

  useEffect(() => {
    if (!visible) stopPreview();
  }, [visible]);

  useEffect(() => {
    return () => {
      stopPreview();
      acRef.current?.close();
    };
  }, []);

  // Extract notes when source audio or trim range changes (instant local YIN, then auto-upgrade to neural torchcrepe!)
  useEffect(() => {
    stopPreview();
    setMidiError("");
    if (!sourceBuf) {
      setInitialNotes([]);
      setNotes([]);
      setMixMode("midi");
      setLoop2x(true);
      setEngineLabel("Manual MIDI");
      if (backingPreset) {
        setKeyInfo(backingPreset.keyInfo);
        setBpm(backingPreset.bpm);
        setChords(backingPreset.chords);
        setGroove(backingPreset.groove);
      }
      return;
    }

    const dur = Math.max(1, endSec - startSec);
    // Immediate browser preview so the grid populates with zero lag
    const quickNotes = extractNotes(sourceBuf, startSec, endSec);
    const initKey = backingPreset?.keyInfo ?? estimateKey(quickNotes);
    const initBpm = backingPreset?.bpm ?? estimateBpm(quickNotes, dur);
    const initChords =
      backingPreset?.chords ?? suggestChords(quickNotes, initKey, dur, 4);
    setInitialNotes(quickNotes.map((n) => ({ ...n })));
    setNotes(quickNotes);
    setSelectedId(null);
    setKeyInfo(initKey);
    setBpm(initBpm);
    setChords(initChords);
    if (backingPreset) setGroove(backingPreset.groove);
    setMixMode("tuned");
    setLoop2x(dur < 11);
    setEngineLabel("Analyzing with neural CREPE…");

    // Upgrade via local Python neural analyzer (torchcrepe + librosa)
    const ac = new AbortController();
    (async () => {
      try {
        const mono = getMonoSlice(sourceBuf, startSec, endSec);
        const wavFile = monoToStereoWavFile(mono, sourceBuf.sampleRate, "analyze");
        const fd = new FormData();
        fd.append("audio", wavFile);
        const res = await fetch("/api/reference-tracks/analyze-melody", {
          method: "POST",
          body: fd,
          signal: ac.signal,
        });
        if (!res.ok) throw new Error("fallback");
        const data = (await res.json()) as {
          engine?: string;
          notes?: MelodyNote[];
          key?: KeyInfo;
          bpm?: number;
        };
        if (ac.signal.aborted || !Array.isArray(data.notes)) return;
        const neuralNotes = data.notes;
        const nextKey = backingPreset?.keyInfo ?? data.key ?? estimateKey(neuralNotes);
        const nextBpm = backingPreset?.bpm ?? data.bpm ?? estimateBpm(neuralNotes, dur);
        const nextChords =
          backingPreset?.chords ?? suggestChords(neuralNotes, nextKey, dur, 4);
        setInitialNotes(neuralNotes.map((n) => ({ ...n })));
        setNotes(neuralNotes);
        setSelectedId(null);
        setKeyInfo(nextKey);
        setBpm(nextBpm);
        setChords(nextChords);
        setEngineLabel(data.engine || "torchcrepe");
      } catch {
        if (!ac.signal.aborted) setEngineLabel("Browser YIN");
      }
    })();

    return () => ac.abort();
  }, [sourceBuf, startSec, endSec, backingPreset]);

  // Top 5 real chord progressions ranked against current notes + key
  const topProgressions = useMemo(
    () => rankProgressions(notes, keyInfo, clipDur, 5),
    [notes, keyInfo, clipDur],
  );

  // Determine vertical MIDI range shown on piano roll
  const { minMidi, maxMidi } = useMemo(() => {
    if (!notes.length) return { minMidi: 43, maxMidi: 64 };
    let lo = 127;
    let hi = 0;
    for (const n of notes) {
      if (n.midi < lo) lo = n.midi;
      if (n.midi > hi) hi = n.midi;
    }
    return {
      minMidi: Math.max(33, lo - 3),
      maxMidi: Math.min(84, Math.max(lo + 14, hi + 3)),
    };
  }, [notes]);

  const rows = useMemo(() => {
    const out: number[] = [];
    for (let m = maxMidi; m >= minMidi; m--) out.push(m);
    return out;
  }, [minMidi, maxMidi]);

  const scaleSet = useMemo(
    () => new Set(scalePitchClasses(keyInfo.root, keyInfo.minor)),
    [keyInfo],
  );

  const chordPalette = useMemo(
    () => diatonicChords(keyInfo.root, keyInfo.minor),
    [keyInfo],
  );

  const outOfKeyCount = useMemo(
    () => notes.filter((n) => !scaleSet.has(((n.midi % 12) + 12) % 12)).length,
    [notes, scaleSet],
  );

  const editedCount = useMemo(
    () =>
      notes.filter(
        (n) =>
          n.origMidi < 0 ||
          n.midi !== n.origMidi ||
          Math.abs(n.start - n.origStart) > 0.03,
      ).length,
    [notes],
  );

  const selectedNote = notes.find((n) => n.id === selectedId) ?? null;

  // Pointer drag handling for moving/resizing notes
  useEffect(() => {
    function onMove(e: PointerEvent) {
      const d = dragRef.current;
      const grid = gridRef.current;
      if (!d || !grid) return;
      const rect = grid.getBoundingClientRect();
      const dx = e.clientX - d.startX;
      const dy = e.clientY - d.startY;
      const secPerPx = clipDur / Math.max(120, rect.width);

      if (d.kind === "move") {
        const dSemi = -Math.round(dy / ROW_H);
        const nextMidi = Math.max(33, Math.min(84, d.origMidi + dSemi));
        const nextStart = Math.max(
          0,
          Math.min(clipDur - d.origDur, +(d.origStart + dx * secPerPx).toFixed(3)),
        );
        if (nextMidi !== d.lastMidi) {
          d.lastMidi = nextMidi;
          auditionNote(nextMidi, 0.16);
        }
        setNotes((prev) =>
          prev.map((n) =>
            n.id === d.id ? { ...n, midi: nextMidi, start: nextStart } : n,
          ),
        );
      } else {
        const nextDur = Math.max(
          0.08,
          Math.min(clipDur - d.origStart, +(d.origDur + dx * secPerPx).toFixed(3)),
        );
        setNotes((prev) =>
          prev.map((n) => (n.id === d.id ? { ...n, duration: nextDur } : n)),
        );
      }
    }
    function onUp() {
      dragRef.current = null;
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [clipDur]);

  function snapAllToKey() {
    setNotes((prev) =>
      prev.map((n) => ({
        ...n,
        midi: snapMidiToKey(n.midi, keyInfo.root, keyInfo.minor),
      })),
    );
  }

  function resetNotes() {
    setNotes(initialNotes.map((n) => ({ ...n })));
    setSelectedId(null);
  }

  function nudgeSelected(delta: number) {
    if (!selectedId) return;
    setNotes((prev) =>
      prev.map((n) => {
        if (n.id !== selectedId) return n;
        const nextMidi = Math.max(33, Math.min(84, n.midi + delta));
        auditionNote(nextMidi, 0.2);
        return { ...n, midi: nextMidi };
      }),
    );
  }

  function deleteSelected() {
    if (!selectedId) return;
    setNotes((prev) => prev.filter((n) => n.id !== selectedId));
    setSelectedId(null);
  }

  function addNoteAt(start: number, midi: number) {
    const id = `m${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const dur = Math.min(0.45, Math.max(0.15, clipDur - start));
    const clampedStart = Math.max(0, Math.min(clipDur - 0.15, +start.toFixed(3)));
    setNotes((prev) => [
      ...prev,
      {
        id,
        start: clampedStart,
        duration: +dur.toFixed(3),
        midi,
        origMidi: -1,
        origStart: clampedStart,
        origDuration: +dur.toFixed(3),
      },
    ]);
    setSelectedId(id);
    auditionNote(midi, 0.22);
  }

  function handleGridDoubleClick(e: React.MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest(".st-note")) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const start = (x / rect.width) * clipDur;
    const rowIdx = Math.floor(y / ROW_H);
    const midi = rows[Math.max(0, Math.min(rows.length - 1, rowIdx))];
    addNoteAt(start, midi);
  }

  async function handleImportMidi(file: File) {
    setMidiError("");
    stopPreview();
    try {
      const parsed = parseMidiFile(await file.arrayBuffer());
      if (!parsed.notes.length) {
        setMidiError("That .mid file has no note events.");
        return;
      }
      const maxEnd = Math.max(...parsed.notes.map((n) => n.start + n.duration));
      if (!sourceBuf) setCustomDur(Math.max(4, Math.min(30, Math.ceil(maxEnd + 0.5))));
      const nextKey = estimateKey(parsed.notes);
      const dur = sourceBuf ? baseDur : Math.max(4, maxEnd + 0.5);
      setNotes(parsed.notes);
      setSelectedId(null);
      setKeyInfo(nextKey);
      setBpm(parsed.bpm);
      setChords(suggestChords(parsed.notes, nextKey, dur, 4));
      if (!sourceBuf) setMixMode("midi");
      setEngineLabel("Imported .mid");
    } catch (e) {
      setMidiError(e instanceof Error ? e.message : "Could not read .mid file.");
    }
  }

  function handleExportMidi() {
    if (!notes.length) return;
    const f = exportMidiFile(notes, bpm, "PPManMelody");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(f);
    link.download = f.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  function buildRendered(
    repeats: number,
    overrides?: { mixMode?: MixMode; groove?: GrooveStyle },
  ) {
    return renderGuidedMono({
      sourceBuf,
      startSec,
      endSec: sourceBuf ? endSec : startSec + clipDur,
      notes,
      chords,
      bpm,
      groove: overrides?.groove ?? groove,
      mixMode: overrides?.mixMode ?? mixMode,
      repeats,
      backingLevel,
    });
  }

  function playPreview(kind: "guide" | "midi" = "guide") {
    if (playKind === kind) {
      stopPreview();
      return;
    }
    if (playKind !== null) stopPreview();
    const ac = getAc();
    void ac.resume();
    const { samples, sampleRate } = buildRendered(
      1,
      kind === "midi" ? { mixMode: "midi", groove: "none" } : undefined,
    );
    const buf = ac.createBuffer(1, samples.length, sampleRate);
    buf.getChannelData(0).set(samples);

    const node = ac.createBufferSource();
    node.buffer = buf;
    node.connect(ac.destination);
    srcRef.current = node;

    const firstNoteStart = notes.length
      ? Math.min(...notes.map((n) => n.start))
      : 0;
    const leadIn = sourceBuf ? Math.max(0.25, Math.min(0.6, firstNoteStart)) : 0.35;

    playStartWall.current = ac.currentTime;
    node.onended = () => {
      if (srcRef.current === node) stopPreview();
    };
    node.start();
    setPlayKind(kind);

    function tick() {
      const elapsed = ac.currentTime - playStartWall.current;
      const tInClip = elapsed - leadIn + firstNoteStart;
      setPlayTime(tInClip);
      if (elapsed < buf.duration) {
        rafRef.current = requestAnimationFrame(tick);
      }
    }
    rafRef.current = requestAnimationFrame(tick);
  }

  async function applyToCreate() {
    stopPreview();
    setBusy(true);
    try {
      const repeats = loop2x ? 2 : 1;
      const { samples, sampleRate } = buildRendered(repeats);
      const file = monoToStereoWavFile(samples, sampleRate, "MelodyGuide");
      await onApplyGuide(file, {
        bpm,
        keyScale: keyInfo.label,
        usedGuide: groove !== "none",
        repeats,
      });
    } finally {
      setBusy(false);
    }
  }

  function downloadGuideWav() {
    const repeats = loop2x ? 2 : 1;
    const { samples, sampleRate } = buildRendered(repeats);
    const f = monoToStereoWavFile(samples, sampleRate, "MelodyGuide");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(f);
    link.download = f.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  // Beat grid lines inside clipDur
  const beatSec = 60 / Math.max(40, Math.min(200, bpm));
  const firstStart = notes.length ? Math.min(...notes.map((n) => n.start)) : 0;
  const beatLines: { pct: number; isBar: boolean }[] = [];
  for (let b = 0; ; b++) {
    const t = firstStart + b * beatSec;
    if (t > clipDur) break;
    beatLines.push({ pct: (t / clipDur) * 100, isBar: b % 4 === 0 });
  }

  const currentChordStr = chords.map((c) => c.label).join("-");

  return (
    <div
      className="st-midi"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Delete" || e.key === "Backspace") {
          if (selectedId && document.activeElement?.tagName !== "INPUT") {
            e.preventDefault();
            deleteSelected();
          }
        } else if (e.key === "ArrowUp" && selectedId) {
          e.preventDefault();
          nudgeSelected(1);
        } else if (e.key === "ArrowDown" && selectedId) {
          e.preventDefault();
          nudgeSelected(-1);
        }
      }}
    >
      <div className="st-row" style={{ marginBottom: 8 }}>
        <small>MIDI Melody &amp; Backing Guide</small>
        <span className="st-engine">{engineLabel}</span>
      </div>

      <div className="st-midi-bar">
        <label className="st-mini-field">
          <span>Key</span>
          <select
            aria-label="Musical key"
            value={keyInfo.label}
            onChange={(e) => {
              const found = allKeys.find((k) => k.label === e.target.value);
              if (found) {
                setKeyInfo(found);
                setChords(suggestChords(notes, found, clipDur, 4));
              }
            }}
          >
            {allKeys.map((k) => (
              <option key={k.label} value={k.label}>
                {k.label}
              </option>
            ))}
          </select>
        </label>

        <label className="st-mini-field">
          <span>BPM</span>
          <div className="st-bpm-box">
            <input
              type="number"
              min={40}
              max={200}
              value={bpm}
              onChange={(e) =>
                setBpm(Math.max(40, Math.min(200, Number(e.target.value) || 62)))
              }
            />
            <button
              type="button"
              title="Half-time (slower groove)"
              onClick={() => setBpm((b) => Math.max(40, Math.round(b / 2)))}
            >
              ½×
            </button>
            <button
              type="button"
              title="Double-time (faster groove)"
              onClick={() => setBpm((b) => Math.min(200, Math.round(b * 2)))}
            >
              2×
            </button>
          </div>
        </label>

        <label className="st-mini-field">
          <span>Backing beat</span>
          <select
            aria-label="Backing groove"
            value={groove}
            onChange={(e) => setGroove(e.target.value as GrooveStyle)}
          >
            <option value="ballad">Slow ballad (kick + snare)</option>
            <option value="halftime">Ultra-slow half-time</option>
            <option value="rock">Driving rock (with hats)</option>
            <option value="chords">Chords &amp; bass only</option>
            <option value="none">No backing (voice/notes only)</option>
          </select>
        </label>

        <label className="st-mini-field">
          <span>Guide mix</span>
          <select
            aria-label="Guide mix mode"
            value={mixMode}
            onChange={(e) => setMixMode(e.target.value as MixMode)}
          >
            {sourceBuf && (
              <option value="tuned">Auto-tuned voice + backing</option>
            )}
            <option value="midi">MIDI melody synth + backing</option>
            {sourceBuf && (
              <option value="voice">Original voice + backing</option>
            )}
          </select>
        </label>
      </div>

      <div className="st-row st-midi-tools">
        <div className="st-row" style={{ gap: 6 }}>
          <button
            type="button"
            onClick={snapAllToKey}
            disabled={!notes.length}
            title="Move any out-of-key notes onto the nearest note in the selected key"
          >
            <Wand2 />
            Snap to {keyInfo.label}
            {outOfKeyCount > 0 && (
              <span className="st-badge">{outOfKeyCount}</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              const t = notes.length
                ? Math.min(
                    clipDur - 0.35,
                    notes[notes.length - 1].start +
                      notes[notes.length - 1].duration +
                      0.1,
                  )
                : 0.4;
              addNoteAt(Math.max(0, t), 48 + keyInfo.root);
            }}
            title="Add a new MIDI note (or double-click anywhere on the grid)"
          >
            <Plus /> Add
          </button>
          <label className="st-btn st-btn-sm" title="Import a .mid file into the piano roll">
            <Upload /> Import .mid
            <input
              type="file"
              accept=".mid,.midi,audio/midi"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportMidi(f);
                e.target.value = "";
              }}
            />
          </label>
          <button
            type="button"
            onClick={handleExportMidi}
            disabled={!notes.length}
            title="Download these notes as a standard .mid file"
          >
            <Download /> .mid
          </button>
          {selectedNote && (
            <>
              <button
                type="button"
                title="Move selected note up 1 semitone"
                onClick={() => nudgeSelected(1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                title="Move selected note down 1 semitone"
                onClick={() => nudgeSelected(-1)}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                title="Delete selected note"
                onClick={deleteSelected}
              >
                <Trash2 />
              </button>
            </>
          )}
          {sourceBuf && editedCount > 0 && (
            <button
              type="button"
              onClick={resetNotes}
              title="Restore original detected vocal notes"
            >
              <RotateCcw /> Reset
            </button>
          )}
        </div>
        <small>
          {selectedNote
            ? `${midiToName(selectedNote.midi)}${
                selectedNote.origMidi >= 0 &&
                selectedNote.midi !== selectedNote.origMidi
                  ? ` (${selectedNote.midi > selectedNote.origMidi ? "+" : ""}${
                      selectedNote.midi - selectedNote.origMidi
                    } st)`
                  : ""
              }`
            : `${notes.length} notes · drag to fix pitch · double-click to add`}
        </small>
      </div>

      {midiError && <p role="alert">{midiError}</p>}

      {/* Piano Roll */}
      <div className="st-roll-wrap">
        <div className="st-roll" style={{ height: rows.length * ROW_H }}>
          <div className="st-keys" style={{ width: KEY_W }}>
            {rows.map((m) => {
              const black = isBlackKey(m);
              const inKey = scaleSet.has(((m % 12) + 12) % 12);
              return (
                <button
                  key={m}
                  type="button"
                  className={`st-key ${black ? "black" : "white"} ${
                    inKey ? "in-key" : ""
                  }`}
                  style={{ height: ROW_H }}
                  onClick={() => auditionNote(m, 0.28)}
                  title={`Click to hear ${midiToName(m)}`}
                >
                  {midiToName(m)}
                </button>
              );
            })}
          </div>

          <div
            ref={gridRef}
            className="st-grid-roll"
            onDoubleClick={handleGridDoubleClick}
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest(".st-note"))
                setSelectedId(null);
            }}
          >
            {rows.map((m, idx) => {
              const black = isBlackKey(m);
              const inKey = scaleSet.has(((m % 12) + 12) % 12);
              return (
                <div
                  key={m}
                  className={`st-lane ${black ? "black" : ""} ${
                    inKey ? "in-key" : "out-key"
                  }`}
                  style={{ top: idx * ROW_H, height: ROW_H }}
                />
              );
            })}

            {beatLines.map((bl, idx) => (
              <div
                key={idx}
                className={`st-beat ${bl.isBar ? "bar" : ""}`}
                style={{ left: `${bl.pct}%` }}
              />
            ))}

            {playing && playTime >= 0 && playTime <= clipDur && (
              <div
                className="st-playhead"
                style={{ left: `${(playTime / clipDur) * 100}%` }}
              />
            )}

            {notes.map((n) => {
              const rowIdx = maxMidi - n.midi;
              if (rowIdx < 0 || rowIdx >= rows.length) return null;
              const leftPct = (n.start / clipDur) * 100;
              const widthPct = Math.max(1.8, (n.duration / clipDur) * 100);
              const inKey = scaleSet.has(((n.midi % 12) + 12) % 12);
              const moved = n.origMidi < 0 || n.midi !== n.origMidi;
              const cls = [
                "st-note",
                selectedId === n.id ? "sel" : "",
                !inKey ? "offkey" : moved ? "edited" : "",
              ]
                .filter(Boolean)
                .join(" ");
              return (
                <div
                  key={n.id}
                  className={cls}
                  style={{
                    top: rowIdx * ROW_H + 2,
                    height: ROW_H - 4,
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                  }}
                  title={`${midiToName(n.midi)} (${n.start.toFixed(2)}s)${
                    !inKey ? " — outside " + keyInfo.label : ""
                  }`}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setSelectedId(n.id);
                    auditionNote(n.midi, 0.18);
                    dragRef.current = {
                      id: n.id,
                      kind: "move",
                      startX: e.clientX,
                      startY: e.clientY,
                      origStart: n.start,
                      origDur: n.duration,
                      origMidi: n.midi,
                      lastMidi: n.midi,
                    };
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setNotes((prev) => prev.filter((x) => x.id !== n.id));
                    if (selectedId === n.id) setSelectedId(null);
                  }}
                >
                  <span>{midiToName(n.midi)}</span>
                  <div
                    className="st-note-resize"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(n.id);
                      dragRef.current = {
                        id: n.id,
                        kind: "resize",
                        startX: e.clientX,
                        startY: e.clientY,
                        origStart: n.start,
                        origDur: n.duration,
                        origMidi: n.midi,
                        lastMidi: n.midi,
                      };
                    }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top-5 Chord Progression Picker + 4 Editable Chord Slots */}
      {groove !== "none" && (
        <div className="st-chords">
          <div className="st-row">
            <small>Top matching chord progressions in {keyInfo.label}</small>
            <button
              type="button"
              onClick={() => {
                if (topProgressions.length) setChords(topProgressions[0].chords);
              }}
            >
              Best fit
            </button>
          </div>
          <div className="st-progs">
            {topProgressions.map((prog) => {
              const sig = prog.chords.map((c) => c.label).join("-");
              return (
                <button
                  key={prog.id}
                  type="button"
                  aria-pressed={currentChordStr === sig}
                  onClick={() => setChords(prog.chords)}
                  title={`${prog.name}: ${prog.chords.map((c) => c.label).join(" – ")}`}
                >
                  <b>{prog.name}</b>
                  <span>{prog.chords.map((c) => c.label).join(" · ")}</span>
                </button>
              );
            })}
          </div>
          <div className="st-chord-row">
            {chords.map((ch, idx) => (
              <select
                key={idx}
                aria-label={`Chord ${idx + 1}`}
                value={ch.label}
                onChange={(e) => {
                  const found = chordPalette.find((c) => c.label === e.target.value);
                  if (found) {
                    setChords((prev) => prev.map((c, i) => (i === idx ? found : c)));
                  }
                }}
              >
                {chordPalette.map((c) => (
                  <option key={c.label} value={c.label}>
                    {c.label}
                  </option>
                ))}
              </select>
            ))}
          </div>
        </div>
      )}

      {/* Playback & Apply bar */}
      <div className="st-midi-foot">
        <div className="st-row" style={{ gap: 8 }}>
          <button type="button" onClick={() => playPreview("guide")} disabled={busy}>
            {playKind === "guide" ? <Square /> : <Play />}
            {playKind === "guide" ? "Stop guide" : "Preview guide"}
          </button>
          <button
            type="button"
            onClick={() => playPreview("midi")}
            disabled={busy || !notes.length}
            aria-pressed={playKind === "midi"}
            title="Play only the piano-roll MIDI notes (no voice or drums) to verify pitches"
          >
            {playKind === "midi" ? <Square /> : <Play />}
            {playKind === "midi" ? "Stop MIDI" : "Play MIDI only"}
          </button>
          <button
            type="button"
            onClick={downloadGuideWav}
            disabled={busy}
            title="Download this tuned guide WAV"
          >
            <Download /> WAV
          </button>
          {groove !== "none" && (
            <label className="st-inline-slider">
              <span>Backing</span>
              <input
                type="range"
                min={0.2}
                max={1}
                step={0.05}
                value={backingLevel}
                onChange={(e) => setBackingLevel(Number(e.target.value))}
              />
            </label>
          )}
          <label className="st-check">
            <input
              type="checkbox"
              checked={loop2x}
              onChange={(e) => setLoop2x(e.target.checked)}
            />
            <span>Loop 2× (clean chorus)</span>
          </label>
        </div>
        <button
          type="button"
          className="primary"
          disabled={disabled || busy || (!sourceBuf && !notes.length)}
          onClick={applyToCreate}
        >
          <Sparkles />
          {busy ? "Rendering…" : "Send edited notes + backing to Create"}
        </button>
      </div>
    </div>
  );
}
