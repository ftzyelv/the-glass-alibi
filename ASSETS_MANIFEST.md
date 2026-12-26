# The Glass Alibi — Asset Replacement Manifest

Zero-code swap-in manifest for `public/assets/`. When an MP3 file is placed at its path below, `src/audio/acousticEngine.ts` automatically plays the recorded/AI-generated asset instead of the built-in Web Audio synthesis fallback.

## Audio Assets (`public/assets/audio/`)
- `bgm_noir_loop.mp3` — Subtle rainy jazz/drone noir bed (Flow Music Plus, loopable, -16 LUFS)
- `sfx_glass_shatter.mp3` — Crisp tempered-glass crack & shatter impact (ElevenLabs SFX or high-res Foley)
- `evelyn_statement.mp3` — Evelyn Vance testimony (ElevenLabs English female voice, measured calm tone, ~11s)
- `julian_statement.mp3` — Julian Mercer testimony (ElevenLabs English male voice, slick defensive tone, ~11s)
- `clara_statement.mp3` — Dr. Clara Thorne testimony (ElevenLabs English female voice, crisp clinical tone, ~11s)
- `evelyn_crack.mp3` — Evelyn break line after E2 contradiction (~5s)
- `julian_crack.mp3` — Julian break line after E4 contradiction (~5s)
- `clara_crack.mp3` — Clara break line after E6 contradiction (~5s)

## Image Assets (`public/assets/images/`)
- `suspect_evelyn.png` — Frosted-glass noir silhouette portrait (512×640, cool slate/teal rim light)
- `suspect_julian.png` — Frosted-glass noir silhouette portrait (512×640, sodium amber rim light)
- `suspect_clara.png` — Frosted-glass noir silhouette portrait (512×640, sterile emerald/cyan rim light)
- `cover_thumbnail.png` — Chroma S2 submission thumbnail (16:9, 1280×720 or 1920×1080)

## Video Assets (`public/assets/video/`)
- `intro_rain_glass.mp4` — 8–12s muted ambient rain-on-conservatory-glass loop (Flow / Wan, no lip-sync)
- `break_evelyn.mp4` — 3–4s glass tremor / silhouette recoil reaction (optional)
- `break_julian.mp4` — 3–4s briefcase / key shadow recoil reaction (optional)
- `break_clara.mp4` — 3–4s green emergency generator strobe flicker (optional)

## Audio-Clue Sync Timing (must match `src/data/caseData.ts`)
- Evelyn `anomaly`: `5.2s – 8.0s` (distant clocktower chime bleeding through open door)
- Julian `anomaly`: `4.6s – 7.4s` (metallic safe-key scrape + sharp breathing tremor)
- Clara `anomaly`: `5.0s – 8.4s` (60Hz backup generator sub-bass hum beneath rain)
