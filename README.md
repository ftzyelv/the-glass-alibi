# The Glass Alibi — Case #047

An interactive neo-noir acoustic detective mystery built for **Chroma Awards Season 2** (Game Division · Interactive Narrative).

> *Words can be rehearsed — room acoustics cannot.*

## Play Free in Your Browser
- **Live Game**: https://ftzyelv.github.io/the-glass-alibi/
- Zero signup, zero backend, zero runtime API keys, works offline/statically with instant loading.

## Core Mechanics
1. **Listen & Filter** — Play each suspect's intercom tape and sweep three real-time Web Audio `BiquadFilterNode` channels (`FULL MIX`, `HIGH-PASS`, `SUB-BASS 60 Hz`) alongside live oscilloscope + 3-band FFT meters.
2. **Lock the Anomaly** — Press `LOCK ANOMALY (SPACE)` inside the hidden frequency spike (587/880 Hz courtyard bell, 2.8–4.5 kHz brass key scrape, 60/120 Hz diesel backup generator hum).
3. **Shatter & Uncover** — Match each acoustic contradiction to the forensic Evidence Locker to unlock sealed reports (`E-04` → `E-06`), recover Arthur's final 11:18 PM reel (`#04`), and reach one of **3 endings**.

## Local Development
```bash
npm install
npm run dev
npm run build
```

## AI Disclosure & Credits
- **Visual Art (6 scenes & portraits)**: Google Gemini (Nano Banana).
- **English Voice Acting (7 neural clips)**: Offline open-source [Kokoro-82M](https://github.com/thewh1teagle/kokoro-onnx) (Apache-2.0 licensed voices: `bf_emma`, `am_michael`, `af_bella`, `bm_george`).
- **Original Score**: Google Flow Music Plus ("Rain and Shadows" & "Noir Climax", commercial Plus tier).
- **Acoustic Engine & Foley**: Real-time Web Audio API synthesis & three-band filtering (`BiquadFilterNode`).
- **Code & Design**: Deterministic TypeScript Truth Graph + Vite static bundle. Zero third-party copyrighted IP.
