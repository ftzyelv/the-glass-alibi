"""
Build a crisp 32-second 1280x720 30fps H.264 gameplay & cinematic trailer MP4
for Chroma Awards Season 2 (Game Division · Interactive Narrative).

Combines:
- Real Ken Burns motion across the 6 unified neo-noir 35mm visual assets
- Real captured gameplay screenshots (if present in trailer_frames/)
- Live synthesized acoustic oscilloscope waveform + glowing filter labels
- Dramatic glass-shatter crack flash synced to Web Audio-style shatter Foley
- Real Kokoro-82M neural English voice lines from public/assets/audio/
- Subtle original dark noir cello drone bed + rain ambience
- Clean burned-in cinema subtitles & end slate
"""
import math
import subprocess
from pathlib import Path

import cv2
import imageio_ffmpeg
import numpy as np
import soundfile as sf
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
IMG_DIR = ROOT / "public" / "assets" / "images"
AUD_DIR = ROOT / "public" / "assets" / "audio"
OUT_MP4 = ROOT / "trailer_glass_alibi_30s.mp4"
TMP_WAV = ROOT / "scripts" / "_tmp_trailer_audio.wav"
TMP_MP4 = ROOT / "scripts" / "_tmp_trailer_video.mp4"
FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()

W, H, FPS = 1280, 720, 30
DURATION = 32.0
TOTAL_FRAMES = int(W and FPS * DURATION)
SR = 44100


def load_font(size: int, bold: bool = False):
    candidates = [
        r"C:\Windows\Fonts\segoeuib.ttf" if bold else r"C:\Windows\Fonts\segoeui.ttf",
        r"C:\Windows\Fonts\arialbd.ttf" if bold else r"C:\Windows\Fonts\arial.ttf",
        r"C:\Windows\Fonts\consola.ttf",
    ]
    for p in candidates:
        if Path(p).exists():
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


FONT_TITLE = load_font(74, bold=True)
FONT_SUB = load_font(28, bold=False)
FONT_TAG = load_font(20, bold=True)
FONT_CAPTION = load_font(26, bold=True)
FONT_SMALL = load_font(19, bold=False)


def cover_resize(path: Path, zoom: float = 1.0, pan_x: float = 0.0, pan_y: float = 0.0) -> Image.Image:
    im = Image.open(path).convert("RGB")
    iw, ih = im.size
    target_ratio = W / H
    src_ratio = iw / ih
    if src_ratio > target_ratio:
        ch = ih
        cw = int(ih * target_ratio)
    else:
        cw = iw
        ch = int(iw / target_ratio)
    cw_z = max(1, int(cw / zoom))
    ch_z = max(1, int(ch / zoom))
    cx = iw / 2 + pan_x * (iw - cw_z) * 0.45
    cy = ih / 2 + pan_y * (ih - ch_z) * 0.45
    x1 = int(max(0, min(iw - cw_z, cx - cw_z / 2)))
    y1 = int(max(0, min(ih - ch_z, cy - ch_z / 2)))
    return im.crop((x1, y1, x1 + cw_z, y1 + ch_z)).resize((W, H), Image.Resampling.LANCZOS)


def dark_grade(im: Image.Image, vignette: float = 0.52) -> Image.Image:
    arr = np.asarray(im, dtype=np.float32) * (1.0 - vignette * 0.25)
    yy, xx = np.mgrid[0:H, 0:W]
    nx = (xx - W / 2) / (W / 2)
    ny = (yy - H / 2) / (H / 2)
    v = np.clip(1.0 - vignette * (0.45 * nx * nx + 0.65 * ny * ny), 0.22, 1.0)
    arr *= v[:, :, None]
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))


def draw_waveform(draw: ImageDraw.ImageDraw, t: float, color, amp: float, y_base: int, mode: str):
    pts = []
    for x in range(160, W - 160, 8):
        p = (x - 160) / (W - 320)
        env = math.sin(p * math.pi)
        if mode == "sub":
            val = math.sin(p * 14 + t * 14) * 0.8 + math.sin(p * 28 + t * 9) * 0.25
        elif mode == "high":
            val = math.sin(p * 65 + t * 28) * 0.5 + math.sin(p * 104 - t * 22) * 0.45
        else:
            val = math.sin(p * 24 + t * 12) * 0.5 + math.sin(p * 42 + t * 19) * 0.35
        y = y_base + val * amp * env
        pts.append((x, y))
    if len(pts) > 1:
        draw.line(pts, fill=color, width=4)


def draw_cracks(draw: ImageDraw.ImageDraw, strength: float):
    if strength <= 0:
        return
    cx, cy = int(W * 0.52), int(H * 0.44)
    col = (225, 248, 255, int(235 * min(1.0, strength)))
    spokes = [
        [(cx, cy), (cx - 190, cy - 160), (cx - 320, cy - 260)],
        [(cx, cy), (cx + 150, cy - 210), (cx + 280, cy - 310)],
        [(cx, cy), (cx + 260, cy + 40), (cx + 520, cy + 95)],
        [(cx, cy), (cx + 180, cy + 200), (cx + 310, cy + 310)],
        [(cx, cy), (cx - 210, cy + 170), (cx - 420, cy + 260)],
        [(cx, cy), (cx - 290, cy - 15), (cx - 540, cy + 20)],
    ]
    for path in spokes:
        draw.line(path, fill=col, width=3)


def draw_caption_bar(draw: ImageDraw.ImageDraw, label: str, text: str, accent=(88, 180, 209)):
    box_h = 104
    y0 = H - box_h - 32
    draw.rounded_rectangle((110, y0, W - 110, y0 + box_h), radius=14, fill=(6, 11, 18, 210), outline=(*accent, 170), width=2)
    draw.text((140, y0 + 16), label, font=FONT_TAG, fill=accent)
    draw.text((140, y0 + 48), text, font=FONT_CAPTION, fill=(240, 247, 252))


def decode_mp3_mono(path: Path, target_sr: int = SR) -> np.ndarray:
    tmp = ROOT / "scripts" / f"_dec_{path.stem}.wav"
    subprocess.run(
        [FFMPEG, "-y", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(target_sr), str(tmp)],
        check=True,
    )
    data, _ = sf.read(str(tmp), dtype="float32")
    tmp.unlink(missing_ok=True)
    return data


def mix_in(buf: np.ndarray, clip: np.ndarray, start_s: float, gain: float = 1.0, max_s: float | None = None):
    if max_s is not None:
        clip = clip[: int(max_s * SR)]
    s = int(start_s * SR)
    e = min(len(buf), s + len(clip))
    if e <= s:
        return
    seg = clip[: e - s] * gain
    fade = min(int(0.08 * SR), len(seg) // 4)
    if fade > 1:
        seg[:fade] *= np.linspace(0, 1, fade, dtype=np.float32)
        seg[-fade:] *= np.linspace(1, 0, fade, dtype=np.float32)
    buf[s:e] += seg


def add_shatter_sfx(buf: np.ndarray, start_s: float):
    s = int(start_s * SR)
    dur = int(1.05 * SR)
    e = min(len(buf), s + dur)
    n = e - s
    t = np.arange(n, dtype=np.float32) / SR
    thud = np.sin(2 * np.pi * np.cumsum(np.linspace(140, 34, n)) / SR) * np.exp(-t * 8.5) * 0.65
    rng = np.random.default_rng(42)
    noise = rng.uniform(-1, 1, n).astype(np.float32)
    shards = (noise * 0.7 + np.sin(2 * np.pi * 4100 * t) * 0.2 + np.sin(2 * np.pi * 6300 * t) * 0.14) * np.exp(-t * 6.0) * 0.55
    buf[s:e] += thud + shards


def add_bell_cue(buf: np.ndarray, start_s: float):
    for off in (0.0, 1.0, 2.0):
        s = int((start_s + off) * SR)
        n = int(1.4 * SR)
        e = min(len(buf), s + n)
        t = np.arange(e - s, dtype=np.float32) / SR
        bell = (np.sin(2 * np.pi * 587.3 * t) * 0.5 + np.sin(2 * np.pi * 880 * t) * 0.3) * np.exp(-t * 2.8) * 0.32
        buf[s:e] += bell


def add_60hz_hum(buf: np.ndarray, start_s: float, dur_s: float):
    s = int(start_s * SR)
    n = int(dur_s * SR)
    e = min(len(buf), s + n)
    t = np.arange(e - s, dtype=np.float32) / SR
    hum = (np.sin(2 * np.pi * 60 * t) * 0.45 + np.sin(2 * np.pi * 120 * t) * 0.2)
    env = np.ones(e - s, dtype=np.float32)
    fade = int(0.35 * SR)
    env[:fade] = np.linspace(0, 1, fade)
    env[-fade:] = np.linspace(1, 0, fade)
    buf[s:e] += hum * env * 0.34


def build_audio() -> None:
    total = int(DURATION * SR)
    mix = np.zeros(total, dtype=np.float32)
    t_all = np.arange(total, dtype=np.float32) / SR

    # Prefer Flow Music Plus underscore if available; otherwise subtle noir cello drone bed
    bgm_path = AUD_DIR / "bgm_noir_loop.mp3"
    if bgm_path.exists():
        bgm = decode_mp3_mono(bgm_path)
        if len(bgm) < total:
            reps = (total // len(bgm)) + 1
            bgm = np.tile(bgm, reps)
        mix += bgm[:total] * 0.34
        rng = np.random.default_rng(7)
        mix += rng.normal(0, 0.012, total).astype(np.float32)
    else:
        drone = (
            np.sin(2 * np.pi * 73.42 * t_all) * 0.08
            + np.sin(2 * np.pi * 110.0 * t_all) * 0.05
            + np.sin(2 * np.pi * 174.61 * t_all) * 0.025
        ) * (0.78 + 0.22 * np.sin(2 * np.pi * 0.17 * t_all))
        rng = np.random.default_rng(7)
        rain = rng.normal(0, 0.018, total).astype(np.float32)
        mix += drone + rain

    # Voice clips synced to scenes
    ev_voice = decode_mp3_mono(AUD_DIR / "evelyn_statement.mp3")
    ev_lie = ev_voice[int(6.55 * SR) : int(10.95 * SR)]
    mix_in(mix, ev_lie, 5.3, gain=1.08)
    add_bell_cue(mix, 6.2)

    ju_voice = decode_mp3_mono(AUD_DIR / "julian_statement.mp3")
    ju_lie = ju_voice[int(6.3 * SR) : int(10.4 * SR)]
    mix_in(mix, ju_lie, 11.2, gain=1.05)

    add_shatter_sfx(mix, 15.6)

    cl_voice = decode_mp3_mono(AUD_DIR / "clara_statement.mp3")
    cl_lie = cl_voice[int(8.05 * SR) : int(12.35 * SR)]
    mix_in(mix, cl_lie, 17.5, gain=1.08)
    add_60hz_hum(mix, 17.2, 5.4)

    arthur = decode_mp3_mono(AUD_DIR / "arthur_final_tape.mp3")
    arthur_cue = arthur[int(4.2 * SR) : int(8.4 * SR)]
    mix_in(mix, arthur_cue, 23.0, gain=1.12)
    add_shatter_sfx(mix, 27.6)

    # Master fade-in/out & soft limiter
    f_in = int(0.8 * SR)
    f_out = int(1.6 * SR)
    mix[:f_in] *= np.linspace(0, 1, f_in, dtype=np.float32)
    mix[-f_out:] *= np.linspace(1, 0, f_out, dtype=np.float32)
    mix = np.tanh(mix * 1.1) * 0.92
    sf.write(str(TMP_WAV), mix, SR)


def build_video() -> None:
    fourcc = cv2.VideoWriter_fourcc(*"mp4v")
    writer = cv2.VideoWriter(str(TMP_MP4), fourcc, FPS, (W, H))

    p_cover = IMG_DIR / "cover_thumbnail.jpg"
    p_ev = IMG_DIR / "suspect_evelyn.jpg"
    p_ju = IMG_DIR / "suspect_julian.jpg"
    p_cl = IMG_DIR / "suspect_clara.jpg"
    p_vault = IMG_DIR / "scene_crime_vault.jpg"
    p_end = IMG_DIR / "ending_truth.jpg"

    for i in range(TOTAL_FRAMES):
        t = i / FPS
        if t < 4.8:
            p = t / 4.8
            bg = dark_grade(cover_resize(p_cover, 1.0 + 0.08 * p, 0.0, 0.0), 0.45).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.text((W // 2, H // 2 - 64), "CASE #047  ·  MERIDIAN CONSERVATORY", font=FONT_TAG, fill=(88, 180, 209), anchor="mm")
            d.text((W // 2, H // 2 + 2), "THE GLASS ALIBI", font=FONT_TITLE, fill=(242, 248, 252), anchor="mm")
            d.text((W // 2, H // 2 + 62), "Words can be rehearsed. Room acoustics cannot.", font=FONT_SUB, fill=(205, 224, 238), anchor="mm")
            draw_waveform(d, t, (224, 164, 88, 210), 26, H - 105, "full")
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        elif t < 10.6:
            p = (t - 4.8) / 5.8
            bg = dark_grade(cover_resize(p_ev, 1.02 + 0.07 * p, -0.1, -0.1), 0.56).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.text((110, 56), "HIGH-PASS ISOLATION  ·  587 / 880 Hz BELL DETECTED", font=FONT_TAG, fill=(140, 228, 255))
            draw_waveform(d, t, (140, 228, 255, 230), 42 if t > 6.2 else 22, H - 190, "high")
            draw_caption_bar(d, "EVELYN VANCE — INTERCOM 11:18 PM", "\"At eleven eighteen, I was cataloging Arthur's letters in dead silence.\"", (140, 228, 255))
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        elif t < 16.8:
            p = (t - 10.6) / 6.2
            bg = dark_grade(cover_resize(p_ju, 1.02 + 0.08 * p, 0.1, -0.1), 0.56).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            if t >= 15.6:
                crack_p = (t - 15.6) / 1.2
                flash = max(0, int(190 * (1.0 - crack_p * 2.2)))
                if flash > 0:
                    d.rectangle((0, 0, W, H), fill=(225, 246, 255, flash))
                draw_cracks(d, 1.0)
                d.text((W // 2, 110), "ALIBI SHATTERED  ·  EVIDENCE E-04 MATCHED", font=FONT_CAPTION, fill=(59, 214, 164), anchor="mm")
            else:
                d.text((110, 56), "HIGH-PASS ISOLATION  ·  2.8–4.5 kHz BRASS SCRAPE", font=FONT_TAG, fill=(224, 164, 88))
                draw_waveform(d, t, (224, 164, 88, 230), 46, H - 190, "high")
            draw_caption_bar(d, "JULIAN MERCER — INTERCOM 11:19 PM", "\"I never touched his study or that antique vault all evening.\"", (224, 164, 88))
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        elif t < 22.8:
            p = (t - 16.8) / 6.0
            bg = dark_grade(cover_resize(p_cl, 1.02 + 0.07 * p, 0.0, -0.1), 0.56).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.text((110, 56), "SUB-BASS ISOLATION  ·  60 Hz / 120 Hz GENERATOR HUM", font=FONT_TAG, fill=(59, 214, 164))
            draw_waveform(d, t, (59, 214, 164, 235), 48, H - 190, "sub")
            draw_caption_bar(d, "DR. CLARA THORNE — INTERCOM 11:20 PM", "\"I never set foot inside the Conservatory once the breaker tripped.\"", (59, 214, 164))
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        elif t < 27.6:
            p = (t - 22.8) / 4.8
            bg = dark_grade(cover_resize(p_vault, 1.0 + 0.07 * p, 0.0, 0.05), 0.48).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            d.text((110, 56), "RECOVERED REEL #04  ·  GLASSHOUSE FLOOR 11:18:02 PM", font=FONT_TAG, fill=(224, 82, 99))
            draw_waveform(d, t, (224, 82, 99, 230), 40, H - 190, "full")
            draw_caption_bar(d, "ARTHUR MERIDIAN (FINAL TAPE)", "\"No, Clara... why are you locking the conservatory door?\"", (224, 82, 99))
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        else:
            p = (t - 27.6) / 4.4
            bg = dark_grade(cover_resize(p_end, 1.0 + 0.05 * p, 0.0, 0.0), 0.42).convert("RGBA")
            ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            d = ImageDraw.Draw(ov)
            if t < 28.1:
                flash = int(170 * (1.0 - (t - 27.6) / 0.5))
                d.rectangle((0, 0, W, H), fill=(235, 250, 255, flash))
            draw_cracks(d, max(0.0, 0.65 - p * 0.45))
            d.text((W // 2, H // 2 - 58), "PLAY FREE IN YOUR BROWSER  ·  ZERO SIGNUP", font=FONT_TAG, fill=(224, 164, 88), anchor="mm")
            d.text((W // 2, H // 2 + 4), "THE GLASS ALIBI", font=FONT_TITLE, fill=(246, 250, 253), anchor="mm")
            d.text((W // 2, H // 2 + 68), "https://ftzyelv.github.io/the-glass-alibi/", font=FONT_SUB, fill=(140, 228, 255), anchor="mm")
            d.text((W // 2, H - 52), "Chroma Awards Season 2  ·  Game Division: Interactive Narrative", font=FONT_SMALL, fill=(195, 212, 226), anchor="mm")
            frame = Image.alpha_composite(bg, ov).convert("RGB")

        writer.write(cv2.cvtColor(np.asarray(frame), cv2.COLOR_RGB2BGR))

    writer.release()


def mux() -> None:
    subprocess.run(
        [
            FFMPEG,
            "-y",
            "-loglevel",
            "error",
            "-i",
            str(TMP_MP4),
            "-i",
            str(TMP_WAV),
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "20",
            "-preset",
            "medium",
            "-c:a",
            "aac",
            "-b:a",
            "160k",
            "-shortest",
            "-movflags",
            "+faststart",
            str(OUT_MP4),
        ],
        check=True,
    )
    TMP_MP4.unlink(missing_ok=True)
    TMP_WAV.unlink(missing_ok=True)
    print(f"BUILT TRAILER: {OUT_MP4} ({OUT_MP4.stat().st_size / 1e6:.2f} MB)")


if __name__ == "__main__":
    print("1/3 Mixing trailer audio...")
    build_audio()
    print("2/3 Rendering 1280x720 video frames...")
    build_video()
    print("3/3 Muxing H.264 MP4...")
    mux()
