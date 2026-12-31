"""Neural vocal pitch-to-MIDI analyzer for PP Man Studio (torchcrepe + librosa)."""
import json
import sys
import warnings

warnings.filterwarnings("ignore")

import numpy as np
import soundfile as sf

NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]

# Krumhansl-Schmuckler tonal key profiles (standard music theory weights)
KS_MAJOR = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
KS_MINOR = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])
KS_MAJOR = (KS_MAJOR - KS_MAJOR.mean()) / (KS_MAJOR.std() + 1e-9)
KS_MINOR = (KS_MINOR - KS_MINOR.mean()) / (KS_MINOR.std() + 1e-9)


def estimate_key(notes):
    if not notes:
        return {"root": 0, "minor": True, "label": "C minor"}
    hist = np.zeros(12, dtype=np.float64)
    for n in notes:
        hist[n["midi"] % 12] += n["duration"]
    # Emphasize the final resting note & first sustained note slightly
    last_pc = notes[-1]["midi"] % 12
    hist[last_pc] += 0.35
    h_norm = (hist - hist.mean()) / (hist.std() + 1e-9)

    best = {"root": 0, "minor": True, "label": "C minor"}
    best_score = -1e9
    for root in range(12):
        rot = np.roll(h_norm, -root)
        for is_minor, prof in ((True, KS_MINOR), (False, KS_MAJOR)):
            sc = float(np.dot(rot, prof))
            # Mild tonic/b7 cadence tie-breaker on the closing note
            rel_last = (last_pc - root) % 12
            if rel_last == 0:
                sc += 0.35
            elif is_minor and rel_last in (7, 10):
                sc += 0.18
            elif (not is_minor) and rel_last in (4, 7):
                sc += 0.12
            if sc > best_score:
                best_score = sc
                best = {
                    "root": root,
                    "minor": is_minor,
                    "label": f"{NOTE_NAMES[root]} {'minor' if is_minor else 'major'}",
                }
    return best


def estimate_bpm(notes, clip_dur, audio_16k=None):
    if len(notes) >= 2:
        # Look for natural breath/phrase pause (>0.25s) to lock onto true vocal phrasing
        best_gap = 0.0
        split_idx = -1
        for i in range(1, len(notes)):
            gap = notes[i]["start"] - (notes[i - 1]["start"] + notes[i - 1]["duration"])
            if gap > best_gap:
                best_gap = gap
                split_idx = i
        if best_gap >= 0.25 and split_idx > 0:
            phrase_span = notes[split_idx]["start"] - notes[0]["start"]
            if 1.8 <= phrase_span <= 6.2:
                bpm = (60.0 * 4.0) / phrase_span
                while bpm < 56:
                    bpm *= 2.0
                while bpm > 136:
                    bpm /= 2.0
                return int(round(bpm))
    # Fallback to librosa tempo estimator if available
    if audio_16k is not None:
        try:
            import librosa

            tempo, _ = librosa.beat.beat_track(y=audio_16k, sr=16000)
            t = float(np.asarray(tempo).reshape(-1)[0])
            if 40 <= t <= 200:
                while t > 136:
                    t /= 2.0
                return int(round(t))
        except Exception:
            pass
    return 72


def segment_notes(f0_hz, periodicity, rms, hop_sec):
    n_frames = len(f0_hz)
    if n_frames == 0:
        return []
    rms_gate = max(0.012, float(np.max(rms)) * 0.10)
    midi_track = np.zeros(n_frames, dtype=np.float64)
    for i in range(n_frames):
        if f0_hz[i] > 55.0 and periodicity[i] >= 0.32 and rms[i] >= rms_gate:
            midi_track[i] = 69.0 + 12.0 * np.log2(f0_hz[i] / 440.0)

    # 5-frame median filter on voiced frames to smooth vibrato without blurring note changes
    smooth = np.zeros(n_frames, dtype=np.float64)
    for i in range(n_frames):
        if midi_track[i] <= 0:
            continue
        win = midi_track[max(0, i - 2) : min(n_frames, i + 3)]
        voiced = win[win > 0]
        if len(voiced) >= 2:
            smooth[i] = float(np.median(voiced))

    notes = []
    cur_start = -1
    cur_vals = []
    seq = 1

    def flush(end_f):
        nonlocal cur_start, cur_vals, seq
        if cur_start < 0:
            return
        dur = (end_f - cur_start) * hop_sec
        if dur >= 0.10 and len(cur_vals) >= 4:
            # Trim first & last 15% of frames when taking median to ignore vocal scoop glides!
            arr = np.array(cur_vals, dtype=np.float64)
            trim = max(0, int(len(arr) * 0.15))
            core = arr[trim : len(arr) - trim] if len(arr) - 2 * trim >= 3 else arr
            med = int(round(float(np.median(core))))
            st = round(cur_start * hop_sec, 3)
            d = round(dur, 3)
            notes.append(
                {
                    "id": f"n{seq}",
                    "start": st,
                    "duration": d,
                    "midi": med,
                    "origMidi": med,
                    "origStart": st,
                    "origDuration": d,
                }
            )
            seq += 1
        cur_start = -1
        cur_vals = []

    for f in range(n_frames):
        m = smooth[f]
        if m <= 0:
            flush(f)
            continue
        if cur_start < 0:
            cur_start = f
            cur_vals = [m]
        else:
            ref = float(np.median(cur_vals))
            # Also split if RMS dips noticeably (re-articulated syllable on same pitch)
            is_dip = (
                len(cur_vals) >= 5
                and f > 0
                and f + 1 < n_frames
                and rms[f] < rms[f - 1] * 0.62
                and rms[f] < rms[f + 1] * 0.72
            )
            if abs(m - ref) > 0.72 or is_dip:
                flush(f)
                cur_start = f
                cur_vals = [m]
            else:
                cur_vals.append(m)
    flush(n_frames)

    # Merge adjacent identical-pitch notes separated by tiny <70ms consonant gaps
    merged = []
    for n in notes:
        if (
            merged
            and merged[-1]["midi"] == n["midi"]
            and n["start"] - (merged[-1]["start"] + merged[-1]["duration"]) < 0.07
        ):
            new_dur = round(n["start"] + n["duration"] - merged[-1]["start"], 3)
            merged[-1]["duration"] = new_dur
            merged[-1]["origDuration"] = new_dur
        else:
            merged.append(n)
    return merged


def analyze(audio_path):
    import librosa
    import torch
    import torchcrepe

    wav, sr = sf.read(audio_path, always_2d=False)
    if wav.ndim > 1:
        wav = wav.mean(axis=1)
    wav = wav.astype(np.float32)
    clip_dur = len(wav) / float(sr)
    if sr != 16000:
        audio_16k = librosa.resample(wav, orig_sr=sr, target_sr=16000)
    else:
        audio_16k = wav

    hop = 320  # 20ms at 16 kHz
    hop_sec = hop / 16000.0
    tensor = torch.from_numpy(audio_16k).unsqueeze(0)

    device = "cpu"
    model = "tiny"
    if torch.cuda.is_available():
        try:
            free_bytes, _ = torch.cuda.mem_get_info()
            if free_bytes > 900 * 1024 * 1024:
                device = "cuda"
                model = "full"
        except Exception:
            pass

    with torch.no_grad():
        f0, periodicity = torchcrepe.predict(
            tensor,
            16000,
            hop_length=hop,
            fmin=65.0,
            fmax=700.0,
            model=model,
            batch_size=512,
            device=device,
            return_periodicity=True,
        )
        periodicity = torchcrepe.filter.median(periodicity, 3)
        f0 = torchcrepe.filter.mean(f0, 3)

    f0_np = f0.squeeze(0).cpu().numpy()
    per_np = periodicity.squeeze(0).cpu().numpy()

    # Frame RMS aligned with hop
    n_frames = len(f0_np)
    rms = np.zeros(n_frames, dtype=np.float32)
    win = 640
    for i in range(n_frames):
        c = i * hop
        s0 = max(0, c - win // 2)
        s1 = min(len(audio_16k), s0 + win)
        if s1 > s0:
            rms[i] = float(np.sqrt(np.mean(audio_16k[s0:s1] ** 2)))

    notes = segment_notes(f0_np, per_np, rms, hop_sec)
    key = estimate_key(notes)
    bpm = estimate_bpm(notes, clip_dur, audio_16k)
    return {
        "engine": f"torchcrepe-{model} ({device})",
        "notes": notes,
        "key": key,
        "bpm": bpm,
    }


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "Missing audio path"}))
        sys.exit(1)
    try:
        res = analyze(sys.argv[1])
        print(json.dumps(res))
    except Exception as exc:
        print(json.dumps({"error": str(exc)}))
        sys.exit(1)
