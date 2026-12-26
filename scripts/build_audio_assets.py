import json
import os
import subprocess
import urllib.request
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
MODELS_DIR = ROOT / "scripts" / "models"
OUT_DIR = ROOT / "public" / "assets" / "audio"
MODELS_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)

MODEL_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx"
VOICES_URL = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin"

MODEL_PATH = MODELS_DIR / "kokoro-v1.0.onnx"
VOICES_PATH = MODELS_DIR / "voices-v1.0.bin"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()


def ensure_models() -> None:
    for url, path in [(MODEL_URL, MODEL_PATH), (VOICES_URL, VOICES_PATH)]:
        if path.exists() and path.stat().st_size > 1_000_000:
            print(f"Cached: {path.name} ({path.stat().st_size / 1e6:.1f} MB)")
            continue
        print(f"Downloading {path.name} ...")
        urllib.request.urlretrieve(url, path)
        print(f"Downloaded: {path.name} ({path.stat().st_size / 1e6:.1f} MB)")


def add_intercom_color(samples: np.ndarray, sr: int) -> np.ndarray:
    """Gentle vintage intercom warmth + subtle room air without losing voice clarity."""
    x = samples.astype(np.float32)
    peak = np.max(np.abs(x)) + 1e-8
    x = x / peak * 0.88
    # Soft saturation
    x = np.tanh(x * 1.15) / np.tanh(1.15)
    return x.astype(np.float32)


def synth_segments_to_mp3(
    kokoro: Kokoro,
    name: str,
    voice: str,
    lang: str,
    speed: float,
    lines: list[dict],
) -> dict:
    sr = 24000
    parts: list[np.ndarray] = []
    timings: list[dict] = []
    cursor = 0.25
    parts.append(np.zeros(int(sr * 0.25), dtype=np.float32))

    for item in lines:
        audio, out_sr = kokoro.create(item["text"], voice=voice, speed=speed, lang=lang)
        if out_sr != sr:
            # Simple linear resample safeguard
            idx = np.linspace(0, len(audio) - 1, int(len(audio) * sr / out_sr))
            audio = np.interp(idx, np.arange(len(audio)), audio).astype(np.float32)
        dur = len(audio) / sr
        timings.append(
            {
                "start": round(cursor, 2),
                "end": round(cursor + dur, 2),
                "text": item["text"],
                "isLieSegment": bool(item.get("isLieSegment", False)),
            }
        )
        parts.append(audio)
        cursor += dur
        pause = float(item.get("pauseAfter", 0.35))
        parts.append(np.zeros(int(sr * pause), dtype=np.float32))
        cursor += pause

    combined = add_intercom_color(np.concatenate(parts), sr)
    wav_path = OUT_DIR / f"_tmp_{name}.wav"
    mp3_path = OUT_DIR / f"{name}.mp3"
    sf.write(str(wav_path), combined, sr)

    subprocess.run(
        [
            FFMPEG,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(wav_path),
            "-af",
            "highpass=f=120,lowpass=f=9500,loudnorm=I=-16:TP=-1.5:LRA=11",
            "-codec:a",
            "libmp3lame",
            "-b:a",
            "128k",
            str(mp3_path),
        ],
        check=True,
    )
    wav_path.unlink(missing_ok=True)
    return {
        "file": f"./assets/audio/{name}.mp3",
        "duration": round(cursor, 2),
        "bytes": mp3_path.stat().st_size,
        "transcript": timings,
    }


def main() -> None:
    ensure_models()
    kokoro = Kokoro(str(MODEL_PATH), str(VOICES_PATH))
    available = set(kokoro.get_voices())
    print(f"Loaded Kokoro with {len(available)} voices.")

    def pick(*candidates: str) -> str:
        for c in candidates:
            if c in available:
                return c
        return sorted(available)[0]

    v_evelyn = pick("bf_emma", "bf_alice", "af_sarah")
    v_julian = pick("am_michael", "am_adam", "bm_lewis")
    v_clara = pick("af_bella", "af_nicole", "bf_isabella")
    v_arthur = pick("bm_george", "bm_daniel", "am_onyx")
    print("Selected voices:", {"evelyn": v_evelyn, "julian": v_julian, "clara": v_clara, "arthur": v_arthur})

    specs = [
        (
            "evelyn_statement",
            v_evelyn,
            "en-gb",
            0.96,
            [
                {"text": "I stayed locked inside the East Wing archive all night.", "pauseAfter": 0.35},
                {"text": "The glass doors are soundproof. I never heard a thing.", "pauseAfter": 0.4},
                {
                    "text": "At eleven eighteen, I was cataloging Arthur's letters in dead silence.",
                    "isLieSegment": True,
                    "pauseAfter": 0.45,
                },
                {"text": "You can verify the gasket seals yourself.", "pauseAfter": 0.35},
            ],
        ),
        (
            "evelyn_crack",
            v_evelyn,
            "en-gb",
            1.02,
            [
                {
                    "text": "Fine! The door was propped open. I stepped onto the colonnade at eleven eighteen, and I saw Julian rushing away from Arthur's safe.",
                    "pauseAfter": 0.3,
                }
            ],
        ),
        (
            "julian_statement",
            v_julian,
            "en-us",
            1.02,
            [
                {"text": "Arthur owed me a signature, nothing more.", "pauseAfter": 0.3},
                {"text": "I waited by the valet booth with empty hands.", "pauseAfter": 0.35},
                {
                    "text": "I never touched his study or that antique vault all evening.",
                    "isLieSegment": True,
                    "pauseAfter": 0.4,
                },
                {"text": "Check my parking stub if you doubt the clock.", "pauseAfter": 0.3},
            ],
        ),
        (
            "julian_crack",
            v_julian,
            "en-us",
            1.08,
            [
                {
                    "text": "Alright, stop! I tried the safe for the unsigned provenance deed, not Arthur. When the lights died at eleven ten, Clara was already inside the Glasshouse!",
                    "pauseAfter": 0.3,
                }
            ],
        ),
        (
            "clara_statement",
            v_clara,
            "en-us",
            0.94,
            [
                {"text": "My West Wing lab went dark at eleven ten sharp.", "pauseAfter": 0.35},
                {"text": "No power, no vents, just cold rain on the windowpane.", "pauseAfter": 0.4},
                {
                    "text": "I never set foot inside the Conservatory once the breaker tripped.",
                    "isLieSegment": True,
                    "pauseAfter": 0.45,
                },
                {"text": "There is no machine running anywhere near me.", "pauseAfter": 0.35},
            ],
        ),
        (
            "clara_crack",
            v_clara,
            "en-us",
            0.97,
            [
                {
                    "text": "That hum... you filtered out the rain. The Conservatory switched to backup at eleven eleven. Arthur discovered the compound. I locked the glass behind him.",
                    "pauseAfter": 0.35,
                }
            ],
        ),
        (
            "arthur_final_tape",
            v_arthur,
            "en-gb",
            0.84,
            [
                {"text": "Wait... the emergency generator just kicked on.", "pauseAfter": 0.45},
                {"text": "No, Clara... why are you locking the conservatory door?", "isLieSegment": True, "pauseAfter": 0.5},
            ],
        ),
    ]

    manifest = {}
    for name, voice, lang, speed, lines in specs:
        info = synth_segments_to_mp3(kokoro, name, voice, lang, speed, lines)
        manifest[name] = info
        print(f"Generated {name}.mp3 | {info['duration']}s | {info['bytes'] // 1024} KB")

    manifest_path = ROOT / "scripts" / "audio_timings.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print(f"Wrote timings manifest: {manifest_path}")


if __name__ == "__main__":
    main()
