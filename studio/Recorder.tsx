import React, { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square, Download, FolderOpen } from "lucide-react";

export type Action =
  "Continue" | "Replace section" | "Remix" | "Full band" | "Inspiration";
type Props = {
  visible: boolean;
  apply: (
    file: File,
    mode: Action,
    start: number,
    end: number,
  ) => Promise<void>;
  lock: (b: boolean) => void;
};
function wav(b: AudioBuffer, start: number, end: number) {
  const n = Math.min(b.numberOfChannels, 2),
    offset = Math.floor(start * b.sampleRate);
  const frames = Math.min(b.length, Math.round(end * b.sampleRate)) - offset;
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
    for (let i = 0; i < frames; i++)
      v.setInt16(
        44 + 2 * (i * n + c),
        Math.round(Math.max(-1, Math.min(1, samples[offset + i])) * 32767),
        true,
      );
  }
  return new File([data], "Take-" + Date.now() + ".wav", { type: "audio/wav" });
}
export function Recorder({ apply, lock, visible }: Props) {
  const [devices, devicesTo] = useState<MediaDeviceInfo[]>([]),
    [device, choose] = useState("");
  const [status, set] = useState("Ready"),
    [error, fail] = useState(""),
    [buf, load] = useState<AudioBuffer>();
  const [a, A] = useState(0),
    [b, B] = useState(0),
    [more, extend] = useState(30),
    [mode, select] = useState<Action>("Continue");
  const [seconds, time] = useState(0),
    [playing, play] = useState(false);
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
  function stop() {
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
        release();
        void decode(new Blob(chunks, { type: m.mimeType }));
      };
      m.onerror = () => {
        release();
        reset();
        fail("Recording interrupted. Check the input device.");
      };
      m.start(500);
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
      const file = replace ? wav(buf, 0, buf.duration) : wav(buf, a, b);
      if (file.size > 50 * 1024 * 1024)
        throw Error("Select a shorter take. Uploads are limited to 50 MB.");
      await apply(
        file,
        mode,
        replace ? a : Math.max(0, b - a - 1),
        replace ? b : b - a + more,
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
      </div>
      {error && <p role="alert">{error}</p>}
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
              onChange={(e) => select(e.target.value as Action)}
            >
              {[
                "Continue",
                "Replace section",
                "Remix",
                "Full band",
                "Inspiration",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {mode === "Continue" && (
              <select
                aria-label="Extension length"
                value={more}
                onChange={(e) => extend(+e.target.value)}
              >
                {[15, 30, 60, 90].map((n) => (
                  <option key={n} value={n}>
                    Add {n} seconds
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
                Continue: "Extends your selection with a one-second overlap.",
                "Replace section":
                  "Repaints the highlighted range inside the full recording.",
                Remix: "Reinterprets your selection in a new style.",
                "Full band":
                  "Remixes your take with a band prompt. The performance may change.",
                Inspiration: "Uses this sound as a style reference.",
              }[mode]
            }{" "}
            Use take saves it in your local audio library and opens Custom.
          </p>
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
