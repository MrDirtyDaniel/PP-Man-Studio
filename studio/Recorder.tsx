import React, { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Download, FolderOpen, Music, Headphones } from "lucide-react";
import { MelodyEditor, GuideMeta, BackingPreset } from "./MelodyEditor";
import {
  GrooveStyle,
  KeyInfo,
  keyOptions,
  rankProgressions,
  renderBackingLoopMono,
} from "./melodyEngine";

export type Action =
  | "Guided remix"
  | "Add band (Complete)"
  | "Continue"
  | "Add before"
  | "Replace section"
  | "Remix"
  | "Full band"
  | "Inspiration";
export type SongChoice = { id: string; title: string; audioUrl: string };
type Props = {
  visible: boolean;
  isBaseModel?: boolean;
  songs?: SongChoice[];
  apply: (
    file: File,
    mode: Action,
    start: number,
    end: number,
    meta?: GuideMeta,
  ) => Promise<void>;
  lock: (b: boolean) => void;
};
function wav(b: AudioBuffer, start: number, end: number, repeats = 1) {
  const n = Math.min(b.numberOfChannels, 2),
    offset = Math.floor(start * b.sampleRate);
  const clipFrames = Math.min(b.length, Math.round(end * b.sampleRate)) - offset;
  const frames = clipFrames * repeats;
  const data = new ArrayBuffer(44 + frames * n * 2),
    v = new DataView(data);
  const tag = (at: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  const u = (i: number, x: number) => v.setUint32(i, x, true);
  tag(0, "RIFF");
  u(4, data.byteLength - 8);
  tag(8, "WAVEfmt ");
  u(16, 16);
  v.setUint16(20, 1, true);
  v.setUint16(22, n, true);
  u(24, b.sampleRate);
  u(28, b.sampleRate * n * 2);
  v.setUint16(32, n * 2, true);
  v.setUint16(34, 16, true);
  tag(36, "data");
  u(40, data.byteLength - 44);
  for (let c = 0; c < n; c++) {
    const samples = b.getChannelData(c);
    for (let r = 0; r < repeats; r++)
      for (let i = 0; i < clipFrames; i++)
        v.setInt16(
          44 + 2 * ((r * clipFrames + i) * n + c),
          Math.round(Math.max(-1, Math.min(1, samples[offset + i])) * 32767),
          true,
        );
  }
  return new File([data], "Take-" + Date.now() + ".wav", { type: "audio/wav" });
}
export function Recorder({ apply, lock, visible, isBaseModel = false, songs = [] }: Props) {
  const [devices, devicesTo] = useState<MediaDeviceInfo[]>([]),
    [device, choose] = useState("");
  const [status, set] = useState("Ready"),
    [error, fail] = useState(""),
    [buf, load] = useState<AudioBuffer>();
  const [a, A] = useState(0),
    [b, B] = useState(0),
    [more, extend] = useState(30),
    [mode, select] = useState<Action>("Full band");
  useEffect(() => {
    if (!isBaseModel && mode === "Add band (Complete)") select("Full band");
  }, [isBaseModel]);
  const [seconds, time] = useState(0),
    [playing, play] = useState(false),
    [showMidi, setShowMidi] = useState(false);

  // "Sing Over Backing" loop state (headphones recommended!)
  const allKeys = useMemo(() => keyOptions(), []);
  const [showBacking, setShowBacking] = useState(false);
  const [singBackingOn, setSingBackingOn] = useState(false);
  const [bgKey, setBgKey] = useState<KeyInfo>({ root: 0, minor: true, label: "C minor" });
  const [bgBpm, setBgBpm] = useState(62);
  const [bgGroove, setBgGroove] = useState<GrooveStyle>("ballad");
  const bgProgs = useMemo(() => rankProgressions([], bgKey, 8, 8), [bgKey]);
  const [bgProgId, setBgProgId] = useState("m-dark-blues");
  const [loopPlaying, setLoopPlaying] = useState(false);
  const [recordedBacking, setRecordedBacking] = useState<BackingPreset | null>(null);
  const loopNode = useRef<AudioBufferSourceNode | undefined>(undefined);
  const activeBgProg = bgProgs.find((p) => p.id === bgProgId) ?? bgProgs[0];
  const rec = useRef<MediaRecorder | undefined>(undefined),
    ctx = useRef<AudioContext | undefined>(undefined),
    stream = useRef<MediaStream | undefined>(undefined),
    player = useRef<AudioBufferSourceNode | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null),
    meter = useRef<HTMLMeterElement>(null),
    frame = useRef(0),
    alive = useRef(true);
  const active = status === "Recording" || status === "Paused",
    busy = status === "Saving" || status === "Opening";
  function refresh() {
    navigator.mediaDevices
      ?.enumerateDevices()
      .then((list) => devicesTo(list.filter((d) => d.kind === "audioinput")))
      .catch(() => {});
  }
  function release() {
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    if (meter.current) meter.current.value = 0;
  }
  function stopLoop() {
    try {
      loopNode.current?.stop();
    } catch {
      // already stopped
    }
    loopNode.current = undefined;
    setLoopPlaying(false);
  }
  function startLoop() {
    stopLoop();
    const ac = context();
    void ac.resume();
    const { samples, sampleRate } = renderBackingLoopMono(
      activeBgProg.chords,
      bgBpm,
      bgGroove,
      ac.sampleRate,
    );
    const loopBuf = ac.createBuffer(1, samples.length, sampleRate);
    loopBuf.getChannelData(0).set(samples);
    const src = ac.createBufferSource();
    src.buffer = loopBuf;
    src.loop = true;
    const gain = ac.createGain();
    gain.gain.value = 0.65;
    src.connect(gain);
    gain.connect(ac.destination);
    loopNode.current = src;
    src.start();
    setLoopPlaying(true);
  }
  function stop() {
    stopLoop();
    player.current?.stop();
    player.current = undefined;
    play(false);
  }
  useEffect(() => {
    if (!visible) stop();
    else refresh();
  }, [visible]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (rec.current) rec.current.onstop = null;
      release();
      ctx.current?.close();
    };
  }, []);
  useEffect(() => {
    if (status !== "Recording") return;
    const id = setInterval(() => time((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [status]);
  useEffect(() => {
    if (seconds >= 300 && active) rec.current?.stop();
  }, [seconds]);
  function context() {
    return ctx.current ?? (ctx.current = new AudioContext());
  }
  function paint(samples: Float32Array, left = 0, right = 1) {
    const g = canvas.current?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 960, 160);
    g.fillStyle = "#251d33";
    g.fillRect(left * 960, 0, (right - left) * 960, 160);
    const step = Math.max(1, Math.floor(samples.length / 240));
    for (let i = 0; i < 240; i++) {
      let peak = 0;
      for (
        let j = i * step;
        j < (i + 1) * step;
        j += Math.max(1, Math.floor(step / 160))
      )
        peak = Math.max(peak, Math.abs(samples[j] || 0));
      g.fillStyle =
        i / 240 < left || i / 240 > right
          ? "#595366"
          : i < 120
            ? "#f68fbf"
            : "#bca3ff";
      const h = Math.max(2, Math.min(78, peak * 110));
      g.fillRect(i * 4, 80 - h, 2, h * 2);
    }
  }
  useEffect(() => {
    if (buf && !active)
      paint(buf.getChannelData(0), a / buf.duration, b / buf.duration);
  }, [buf, a, b, active]);
  function reset() {
    set("Ready");
    lock(false);
  }
  async function decode(blob: Blob) {
    lock(true);
    set("Opening");
    fail("");
    stop();
    try {
      const audio = await context().decodeAudioData(await blob.arrayBuffer());
      if (audio.duration < 0.2) throw Error();
      load(audio);
      A(0);
      B(audio.duration);
      time(0);
    } catch {
      fail("Could not read this take. Try a longer recording or a WAV file.");
    } finally {
      reset();
    }
  }
  async function record() {
    stop();
    fail("");
    lock(true);
    set("Opening");
    try {
      const ac = context();
      await ac.resume();
      const s = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: device ? { exact: device } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (!alive.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      refresh();
      const analyzer = ac.createAnalyser();
      ac.createMediaStreamSource(s).connect(analyzer);
      const m = new MediaRecorder(s),
        chunks: Blob[] = [];
      rec.current = m;
      m.ondataavailable = (e) => chunks.push(e.data);
      m.onstop = () => {
        stopLoop();
        release();
        void decode(new Blob(chunks, { type: m.mimeType }));
      };
      m.onerror = () => {
        stopLoop();
        release();
        reset();
        fail("Recording interrupted. Check the input device.");
      };
      m.start(500);
      if (singBackingOn) {
        setRecordedBacking({
          keyInfo: bgKey,
          bpm: bgBpm,
          chords: activeBgProg.chords,
          groove: bgGroove,
        });
        startLoop();
      } else {
        setRecordedBacking(null);
      }
      time(0);
      set("Recording");
      const values = new Float32Array(analyzer.fftSize);
      function tick() {
        analyzer.getFloatTimeDomainData(values);
        paint(values);
        if (meter.current)
          meter.current.value = values.reduce(
            (p, x) => Math.max(p, Math.abs(x)),
            0,
          );
        frame.current = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      release();
      reset();
      fail(
        "Microphone unavailable. Allow access in the browser and check your input device.",
      );
    }
  }
  function preview() {
    if (playing) {
      stop();
      return;
    }
    const ac = context();
    void ac.resume();
    const p = ac.createBufferSource();
    p.buffer = buf!;
    p.connect(ac.destination);
    player.current = p;
    p.onended = () => {
      if (player.current === p) stop();
    };
    p.start(0, a, b - a);
    play(true);
  }
  async function useTake() {
    if (!buf) return;
    stop();
    fail("");
    set("Saving");
    lock(true);
    try {
      const replace = mode === "Replace section";
      const before = mode === "Add before";
      const isCover = mode === "Remix" || mode === "Full band";
      const clipLen = b - a;
      // ACE-Step requires >=10s for clean vocal articulation; auto-loop short chorus takes 2x
      const repeats = isCover && clipLen > 0.2 && clipLen < 11 ? 2 : 1;
      const file = replace ? wav(buf, 0, buf.duration) : wav(buf, a, b, repeats);
      if (file.size > 50 * 1024 * 1024)
        throw Error("Select a shorter take. Uploads are limited to 50 MB.");
      await apply(
        file,
        mode,
        replace ? a : before ? -more : Math.max(0, clipLen - 1),
        replace ? b : before ? Math.min(1, clipLen * 0.25) : clipLen + more,
      );
    } catch (e) {
      fail(String(e));
    } finally {
      reset();
    }
  }
  return (
    <div className="st-record">
      <div className="st-row">
        <select
          aria-label="Microphone"
          value={device}
          disabled={active || busy}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Default microphone</option>
          {devices
            .filter((d) => d.deviceId && d.deviceId !== "default")
            .map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || "Input " + (i + 1)}
              </option>
            ))}
        </select>
        <label className="st-btn">
          <FolderOpen /> Import audio
          <input
            type="file"
            accept="audio/*"
            hidden
            disabled={active || busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void decode(f);
              e.target.value = "";
            }}
          />
        </label>
        {songs.length > 0 && (
          <select
            aria-label="Load a generated song"
            defaultValue=""
            disabled={active || busy}
            onChange={async (e) => {
              const url = e.target.value;
              e.target.value = "";
              if (!url) return;
              fail("");
              lock(true);
              set("Opening");
              try {
                const res = await fetch(url);
                if (!res.ok) throw Error("Could not load that song.");
                await decode(await res.blob());
              } catch {
                reset();
                fail("Could not load that song. Try again or import the file.");
              }
            }}
          >
            <option value="">Load song…</option>
            {songs.map((s) => (
              <option key={s.id} value={s.audioUrl}>
                {s.title}
              </option>
            ))}
          </select>
        )}
      </div>
      <div className="st-scope">
        <div className="st-row">
          <b>{status}</b>
          <span>
            {active
              ? seconds + " s"
              : buf
                ? buf.duration.toFixed(1) + " s"
                : "00:00"}
          </span>
        </div>
        <canvas height="160" width="960" ref={canvas} />
        <meter
          aria-label="Input peak"
          ref={meter}
          max={1}
          low={0.68}
          high={0.92}
          optimum={0.3}
        />
      </div>
      <div className="st-row">
        {!active ? (
          <button disabled={busy} className="primary" onClick={record}>
            <Mic />
            {buf ? "New take" : "Record"}
          </button>
        ) : (
          <>
            <button
              onClick={() => {
                if (status === "Paused") {
                  rec.current?.resume();
                  set("Recording");
                } else {
                  rec.current?.pause();
                  set("Paused");
                }
              }}
            >
              <Pause />
              {status === "Paused" ? "Resume" : "Pause"}
            </button>
            <button className="primary" onClick={() => rec.current?.stop()}>
              <Square />
              Stop
            </button>
          </>
        )}
        {buf && !active && (
          <>
            <button onClick={preview}>
              <Play />
              {playing ? "Stop playback" : "Play selection"}
            </button>
            <button
              onClick={() => {
                const f = wav(buf, a, b),
                  link = document.createElement("a");
                link.href = URL.createObjectURL(f);
                link.download = f.name;
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 30000);
              }}
            >
              <Download />
              Save WAV
            </button>
          </>
        )}
        {!active && (
          <>
            <button
              aria-pressed={showBacking}
              disabled={busy}
              onClick={() => setShowBacking((v) => !v)}
              title="Play a chord progression & beat in your headphones while you sing so your take is locked in key and tempo"
            >
              <Headphones />
              {singBackingOn ? `Backing: ${bgKey.label} · ${bgBpm}` : "Sing over backing"}
            </button>
            <button
              aria-pressed={showMidi}
              disabled={busy}
              onClick={() => {
                stop();
                setShowMidi((v) => !v);
              }}
              title="Fix sung notes on a MIDI piano roll and add a tempo-matched chord + beat guide"
            >
              <Music />
              {showMidi
                ? "Hide MIDI editor"
                : buf
                  ? "Edit notes & backing (MIDI)"
                  : "Sketch MIDI melody"}
            </button>
          </>
        )}
      </div>
      {showBacking && !active && (
        <div className="st-backing-bar">
          <div className="st-row">
            <small>Sing Over Backing (use headphones so the mic only hears your voice)</small>
            <label className="st-check">
              <input
                type="checkbox"
                checked={singBackingOn}
                onChange={(e) => setSingBackingOn(e.target.checked)}
              />
              <span>Play while recording</span>
            </label>
          </div>
          <div className="st-midi-bar" style={{ marginTop: 8, marginBottom: 8 }}>
            <label className="st-mini-field">
              <span>Key</span>
              <select
                value={bgKey.label}
                onChange={(e) => {
                  const found = allKeys.find((k) => k.label === e.target.value);
                  if (found) {
                    setBgKey(found);
                    const nextProgs = rankProgressions([], found, 8, 8);
                    if (nextProgs.length) setBgProgId(nextProgs[0].id);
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
                  value={bgBpm}
                  onChange={(e) =>
                    setBgBpm(Math.max(40, Math.min(200, Number(e.target.value) || 62)))
                  }
                />
                <button type="button" onClick={() => setBgBpm((x) => Math.max(40, Math.round(x / 2)))}>
                  ½×
                </button>
                <button type="button" onClick={() => setBgBpm((x) => Math.min(200, Math.round(x * 2)))}>
                  2×
                </button>
              </div>
            </label>
            <label className="st-mini-field">
              <span>Groove</span>
              <select
                value={bgGroove}
                onChange={(e) => setBgGroove(e.target.value as GrooveStyle)}
              >
                <option value="ballad">Slow ballad</option>
                <option value="halftime">Ultra-slow half-time</option>
                <option value="rock">Driving rock</option>
                <option value="chords">Chords only</option>
              </select>
            </label>
            <label className="st-mini-field">
              <span>Progression</span>
              <select
                value={activeBgProg.id}
                onChange={(e) => setBgProgId(e.target.value)}
              >
                {bgProgs.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}: {p.chords.map((c) => c.label).join(" – ")}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="st-row">
            <button
              type="button"
              onClick={() => (loopPlaying ? stopLoop() : startLoop())}
              aria-pressed={loopPlaying}
            >
              {loopPlaying ? <Square /> : <Play />}
              {loopPlaying ? "Stop loop" : "Hear loop"}
            </button>
            <small>
              {activeBgProg.chords.map((c) => c.label).join("  →  ")} · {bgBpm} BPM
            </small>
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {showMidi && !active && (
        <MelodyEditor
          visible={visible && showMidi}
          sourceBuf={buf}
          startSec={buf ? a : 0}
          endSec={buf ? b : 8}
          disabled={busy}
          backingPreset={recordedBacking}
          onApplyGuide={async (file, meta) => {
            fail("");
            set("Saving");
            lock(true);
            try {
              if (file.size > 50 * 1024 * 1024)
                throw Error("Guide is over 50 MB. Trim a shorter selection.");
              await apply(file, "Guided remix", 0, -1, meta);
            } catch (e) {
              fail(String(e));
            } finally {
              reset();
            }
          }}
        />
      )}
      {buf && !active ? (
        <>
          <div className="st-grid">
            {["Start", "End"].map((x, i) => (
              <label key={x}>
                {x} · {(i ? b : a).toFixed(1)} s
                <input
                  type="range"
                  min={0}
                  max={buf.duration}
                  step={0.1}
                  value={i ? b : a}
                  onChange={(e) => {
                    stop();
                    const n = +e.target.value;
                    i ? B(Math.max(a + 0.1, n)) : A(Math.min(b - 0.1, n));
                  }}
                />
              </label>
            ))}
          </div>
          <div className="st-row">
            <select
              aria-label="Use recording"
              value={mode}
              onChange={(e) => {
                const next = e.target.value as Action;
                select(next);
                if (next === "Add before" && more > 60) extend(30);
              }}
            >
              <option value="Full band">Full band (pro singer + band)</option>
              <option value="Remix">Remix (closer to your take)</option>
              <option value="Add before">Add before (intro / verse)</option>
              <option value="Continue">Continue (add after)</option>
              <option value="Replace section">Replace section</option>
              {isBaseModel && (
                <option value="Add band (Complete)">
                  Add band to vocal (Complete)
                </option>
              )}
              <option value="Inspiration">Inspiration (style reference)</option>
            </select>
            {(mode === "Continue" || mode === "Add before") && (
              <select
                aria-label={
                  mode === "Add before" ? "Intro length" : "Extension length"
                }
                value={more}
                onChange={(e) => extend(+e.target.value)}
              >
                {(mode === "Add before"
                  ? [15, 30, 45, 60]
                  : [15, 30, 45, 60, 90]
                ).map((n) => (
                  <option key={n} value={n}>
                    {mode === "Add before"
                      ? `Add ${n} s before`
                      : `Add ${n} s after`}
                  </option>
                ))}
              </select>
            )}
            <button className="primary" disabled={busy} onClick={useTake}>
              Use take
            </button>
          </div>
          <p>
            {
              {
                "Full band":
                  "Best for turning a sung chorus into a pro singer + full band while keeping your melody (Remix Strength 0.30, Melody Retention 0.0). Short clips (<11 s) auto-loop 2× for clean vocals — repeat your chorus lines twice in Lyrics!",
                Remix:
                  "Re-sings your take a bit closer to your original phrasing (Remix Strength 0.40, Melody Retention 0.0). Short clips (<11 s) auto-loop 2× for clean vocals.",
                Continue: "Extends after your selection with a 1-second overlap.",
                "Add before":
                  "Generates an intro or verse leading right into your selection.",
                "Replace section":
                  "Repaints the highlighted range inside the full recording.",
                "Add band (Complete)":
                  "Experimental Base mode that attempts to keep your raw vocal and add instruments.",
                Inspiration: "Uses this sound as a style reference for a new 60 s song.",
              }[mode]
            }{" "}
            Use take saves it locally and opens Custom.
          </p>
          <details>
            <summary>Build a whole song from just a chorus</summary>
            <p>
              <strong>1.</strong> Record your chorus (sing it twice so it’s 12–20 s, or let short clips auto-loop 2×) → pick{" "}
              <b>Full band (pro singer + band)</b> → <b>Use take</b> → write your{" "}
              <code>[Chorus]</code> lyrics (twice if looped) + genre/instruments in Style → <b>Create</b>.
              <br />
              <strong>2.</strong> Pick the take you like from{" "}
              <b>Load song…</b> → choose <b>Add before</b> (e.g. 30 s) → write{" "}
              <code>[Intro]</code> / <code>[Verse 1]</code> → <b>Create</b>.
              <br />
              <strong>3.</strong> Pick that song from <b>Load song…</b> →
              choose <b>Continue (add after)</b> → write{" "}
              <code>[Verse 2]</code> / <code>[Chorus]</code> /{" "}
              <code>[Outro]</code> → <b>Create</b>.
            </p>
          </details>
        </>
      ) : (
        <p>
          Choose your input and allow mic access. Try 20–30 seconds with
          headphones. Recording stops at five minutes.
        </p>
      )}
    </div>
  );
}
