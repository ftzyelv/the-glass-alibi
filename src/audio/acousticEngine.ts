import type { ChannelMode, SuspectCase } from '../data/caseData';

/**
 * v2.0 Dual-track real-filter acoustic engine:
 * - Plays recorded neural English MP3 voice tracks (Kokoro-82M Apache-2.0) routed through
 *   real Web Audio BiquadFilterNode chains so switching Full / High-Pass / Sub-Bass genuinely
 *   carves the spectrum and exposes hidden acoustic clues.
 * - Seamlessly falls back to synthetic intercom cadence if an MP3 is absent.
 * - Plays optional Flow Music Plus instrumental BGM loops (bgm_noir_loop.mp3 & bgm_revelation.mp3)
 *   with automatic dark-chord drone fallback.
 */
export class AcousticEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private voiceGain: GainNode | null = null;
  private voiceFilter: BiquadFilterNode | null = null;
  private ambientGain: GainNode | null = null;
  private subGain: GainNode | null = null;
  private bedGain: GainNode | null = null;
  private bedStarted = false;
  private bedEl: HTMLAudioElement | null = null;
  private revEl: HTMLAudioElement | null = null;
  private crackEl: HTMLAudioElement | null = null;
  private mode: ChannelMode = 'full';

  private playing = false;
  private playStartedAt = 0;
  private startOffset = 0;
  private duration = 12.0;
  private currentEl: HTMLAudioElement | null = null;
  private synthTimers: number[] = [];
  private activeNodes: AudioNode[] = [];
  private activeStops: Array<() => void> = [];
  private timeData = new Uint8Array(256);
  private freqData = new Uint8Array(128);
  private muted = false;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.78;

      this.voiceFilter = this.ctx.createBiquadFilter();
      this.voiceFilter.type = 'allpass';
      this.voiceFilter.frequency.value = 1000;

      this.voiceGain = this.ctx.createGain();
      this.ambientGain = this.ctx.createGain();
      this.subGain = this.ctx.createGain();
      this.bedGain = this.ctx.createGain();
      this.bedGain.gain.value = 0.0;

      this.voiceFilter.connect(this.voiceGain);
      this.voiceGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.subGain.connect(this.masterGain);
      this.bedGain.connect(this.masterGain);

      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      this.timeData = new Uint8Array(this.analyser.fftSize);
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.applyChannelGains();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public async startAmbientBed(): Promise<void> {
    const ctx = this.ensureContext();
    if (!this.bedGain || this.bedStarted) {
      if (this.bedGain && this.ctx) {
        this.bedGain.gain.setTargetAtTime(0.42, this.ctx.currentTime, 0.35);
      }
      return;
    }
    this.bedStarted = true;

    // Prefer Flow Music Plus instrumental BGM if placed in /public/assets/audio/bgm_noir_loop.mp3
    const hasBgm = await this.probeAudio('./assets/audio/bgm_noir_loop.mp3');
    if (hasBgm) {
      const audio = new Audio('./assets/audio/bgm_noir_loop.mp3');
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(audio);
      src.connect(this.bedGain);
      this.bedEl = audio;
      try {
        await audio.play();
      } catch {
        // autoplay deferred until next click
      }
      this.bedGain.gain.setTargetAtTime(0.36, ctx.currentTime, 0.5);
      return;
    }

    // Fallback subtle dark noir minor chord drone (D2 + A2 + F3)
    const freqs = [73.42, 110.0, 174.61];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 2 ? 'sine' : 'triangle';
      osc.frequency.value = f;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 280;

      const g = ctx.createGain();
      g.gain.value = idx === 0 ? 0.055 : idx === 1 ? 0.032 : 0.018;

      osc.connect(lp);
      lp.connect(g);
      g.connect(this.bedGain!);
      osc.start();
    });
    this.bedGain.gain.setTargetAtTime(0.6, ctx.currentTime, 0.4);
  }

  public async playRevelationMusic(): Promise<void> {
    const ctx = this.ensureContext();
    if (this.bedEl) {
      this.bedEl.pause();
    }
    if (this.revEl) {
      this.revEl.currentTime = 0;
      void this.revEl.play();
      return;
    }
    const hasRev = await this.probeAudio('./assets/audio/bgm_revelation.mp3');
    if (hasRev && this.masterGain) {
      const audio = new Audio('./assets/audio/bgm_revelation.mp3');
      audio.loop = true;
      audio.crossOrigin = 'anonymous';
      const src = ctx.createMediaElementSource(audio);
      const g = ctx.createGain();
      g.gain.value = 0.4;
      src.connect(g);
      g.connect(this.masterGain);
      this.revEl = audio;
      try {
        await audio.play();
      } catch {
        // ignored
      }
    } else if (this.bedGain) {
      this.bedGain.gain.setTargetAtTime(0.42, ctx.currentTime, 0.5);
    }
  }

  public duckBed(mutedForImpact: boolean): void {
    if (!this.ctx || !this.bedGain) return;
    this.bedGain.gain.setTargetAtTime(mutedForImpact ? 0.0 : 0.36, this.ctx.currentTime, 0.08);
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setChannel(mode: ChannelMode): void {
    this.mode = mode;
    this.applyChannelGains();
  }

  public getChannel(): ChannelMode {
    return this.mode;
  }

  private applyChannelGains(): void {
    if (!this.ctx || !this.voiceGain || !this.voiceFilter || !this.ambientGain || !this.subGain) return;
    const now = this.ctx.currentTime;
    if (this.mode === 'full') {
      this.voiceFilter.type = 'allpass';
      this.voiceFilter.frequency.setTargetAtTime(1000, now, 0.05);
      this.voiceGain.gain.setTargetAtTime(1.0, now, 0.05);
      this.ambientGain.gain.setTargetAtTime(0.28, now, 0.05);
      this.subGain.gain.setTargetAtTime(0.24, now, 0.05);
    } else if (this.mode === 'highpass') {
      this.voiceFilter.type = 'highpass';
      this.voiceFilter.frequency.setTargetAtTime(1850, now, 0.05);
      this.voiceGain.gain.setTargetAtTime(0.22, now, 0.05);
      this.ambientGain.gain.setTargetAtTime(1.25, now, 0.05);
      this.subGain.gain.setTargetAtTime(0.03, now, 0.05);
    } else {
      this.voiceFilter.type = 'lowpass';
      this.voiceFilter.frequency.setTargetAtTime(190, now, 0.05);
      this.voiceGain.gain.setTargetAtTime(0.2, now, 0.05);
      this.ambientGain.gain.setTargetAtTime(0.04, now, 0.05);
      this.subGain.gain.setTargetAtTime(1.4, now, 0.05);
    }
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getElapsed(): number {
    if (!this.playing) return this.startOffset;
    const elapsed = this.startOffset + (performance.now() - this.playStartedAt) / 1000;
    return Math.min(elapsed, this.duration);
  }

  public getWaveSamples(): Uint8Array {
    if (this.analyser && this.playing) {
      this.analyser.getByteTimeDomainData(this.timeData);
      return this.timeData;
    }
    this.timeData.fill(128);
    return this.timeData;
  }

  public getBandEnergies(): { sub: number; mid: number; high: number } {
    if (!this.analyser || !this.playing || !this.ctx) {
      return { sub: 0, mid: 0, high: 0 };
    }
    this.analyser.getByteFrequencyData(this.freqData);
    const binHz = this.ctx.sampleRate / this.analyser.fftSize;
    let subSum = 0,
      subCnt = 0;
    let midSum = 0,
      midCnt = 0;
    let hiSum = 0,
      hiCnt = 0;
    for (let i = 0; i < this.freqData.length; i++) {
      const hz = i * binHz;
      const v = this.freqData[i] / 255;
      if (hz <= 180) {
        subSum += v;
        subCnt++;
      } else if (hz <= 2000) {
        midSum += v;
        midCnt++;
      } else if (hz <= 7500) {
        hiSum += v;
        hiCnt++;
      }
    }
    return {
      sub: subCnt ? subSum / subCnt : 0,
      mid: midCnt ? midSum / midCnt : 0,
      high: hiCnt ? hiSum / hiCnt : 0
    };
  }

  public stop(resetOffset = true): void {
    this.playing = false;
    if (resetOffset) {
      this.startOffset = 0;
    }
    for (const id of this.synthTimers) {
      window.clearTimeout(id);
    }
    this.synthTimers = [];
    for (const stopFn of this.activeStops) {
      try {
        stopFn();
      } catch {
        // node already stopped
      }
    }
    this.activeStops = [];
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // ignored
      }
    }
    this.activeNodes = [];
    if (this.currentEl) {
      this.currentEl.pause();
      this.currentEl.currentTime = 0;
      this.currentEl = null;
    }
  }

  public stopCrackVoice(): void {
    if (this.crackEl) {
      this.crackEl.pause();
      this.crackEl.currentTime = 0;
      this.crackEl = null;
    }
  }

  public async playCrackVoice(url: string): Promise<void> {
    this.stopCrackVoice();
    const ok = await this.probeAudio(url);
    if (!ok || !this.masterGain) return;
    const ctx = this.ensureContext();
    const audio = new Audio(url);
    audio.crossOrigin = 'anonymous';
    const src = ctx.createMediaElementSource(audio);
    src.connect(this.masterGain);
    this.crackEl = audio;
    try {
      await audio.play();
    } catch {
      // ignored
    }
  }

  public async playTestimony(
    suspect: SuspectCase,
    onEnded?: () => void,
    offsetSeconds = 0
  ): Promise<'asset' | 'synth'> {
    this.stop(false);
    this.stopCrackVoice();
    const ctx = this.ensureContext();
    void this.startAmbientBed();
    this.duckBed(true);

    const safeOffset = Math.max(0, Math.min(offsetSeconds, suspect.duration - 0.25));
    this.startOffset = safeOffset;
    this.duration = suspect.duration;
    this.playing = true;
    this.playStartedAt = performance.now();

    const assetLoaded = await this.tryAttachMp3(suspect.audioFile, safeOffset);
    this.startRainBed(ctx);
    if (!assetLoaded) {
      this.startFallbackVoiceCadence(ctx, suspect, safeOffset);
    }
    this.scheduleAnomalyCue(ctx, suspect, safeOffset);

    const remainingMs = Math.max(120, Math.ceil((suspect.duration - safeOffset) * 1000) + 120);
    const endTimer = window.setTimeout(() => {
      if (this.playing) {
        this.stop(true);
        this.duckBed(false);
        onEnded?.();
      }
    }, remainingMs);
    this.synthTimers.push(endTimer);

    return assetLoaded ? 'asset' : 'synth';
  }

  private async probeAudio(url: string): Promise<boolean> {
    try {
      const head = await fetch(url, { method: 'HEAD' });
      if (!head.ok) return false;
      const ct = head.headers.get('content-type') || '';
      return ct.includes('audio') || ct.includes('octet-stream');
    } catch {
      return false;
    }
  }

  private async tryAttachMp3(url: string, offsetSeconds: number): Promise<boolean> {
    if (!this.ctx || !this.voiceFilter) return false;
    try {
      const audio = new Audio(url);
      audio.crossOrigin = 'anonymous';
      audio.currentTime = offsetSeconds;
      const src = this.ctx.createMediaElementSource(audio);
      src.connect(this.voiceFilter);
      this.activeNodes.push(src);
      this.currentEl = audio;
      await audio.play();
      return true;
    } catch {
      return false;
    }
  }

  private startRainBed(ctx: AudioContext): void {
    if (!this.ambientGain) return;
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    const rain = ctx.createBufferSource();
    rain.buffer = noiseBuffer;
    rain.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1450;
    rainFilter.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.1;

    rain.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.ambientGain);
    rain.start();

    this.activeNodes.push(rain, rainFilter, rainGain);
    this.activeStops.push(() => rain.stop());
  }

  private startFallbackVoiceCadence(ctx: AudioContext, suspect: SuspectCase, offset: number): void {
    if (!this.voiceFilter) return;
    const cadenceOsc = ctx.createOscillator();
    cadenceOsc.type = 'sawtooth';
    cadenceOsc.frequency.value = suspect.id === 'julian' ? 128 : suspect.id === 'clara' ? 210 : 196;

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = suspect.id === 'julian' ? 760 : 1080;
    formant.Q.value = 2.6;

    const voiceEnv = ctx.createGain();
    voiceEnv.gain.value = 0.0001;

    cadenceOsc.connect(formant);
    formant.connect(voiceEnv);
    voiceEnv.connect(this.voiceFilter);
    cadenceOsc.start();

    this.activeNodes.push(cadenceOsc, formant, voiceEnv);
    this.activeStops.push(() => cadenceOsc.stop());

    const now = ctx.currentTime;
    for (const cue of suspect.transcript) {
      if (cue.end <= offset) continue;
      let t = now + Math.max(0.05, cue.start - offset + 0.06);
      const cueEnd = now + (cue.end - offset) - 0.12;
      while (t < cueEnd) {
        const syllableDur = 0.12 + Math.random() * 0.11;
        const pitchBase = suspect.id === 'julian' ? 118 : suspect.id === 'clara' ? 195 : 185;
        const pitchShift = cue.isLieSegment ? 22 : Math.random() * 26 - 10;
        cadenceOsc.frequency.setTargetAtTime(pitchBase + pitchShift, t, 0.03);
        voiceEnv.gain.setTargetAtTime(0.08, t, 0.02);
        voiceEnv.gain.setTargetAtTime(0.004, t + syllableDur, 0.03);
        t += syllableDur + 0.07 + Math.random() * 0.08;
      }
    }
  }

  private scheduleAnomalyCue(ctx: AudioContext, suspect: SuspectCase, offset: number): void {
    if (!this.ambientGain || !this.subGain) return;
    const now = ctx.currentTime;

    if (suspect.synthKind === 'clocktower') {
      [0, 1.0, 2.0].forEach((strikeOffset) => {
        const absStrike = suspect.anomalyStart + strikeOffset;
        if (absStrike + 1.2 < offset) return;
        const strikeTime = now + Math.max(0.02, absStrike - offset);
        [587.3, 880, 1760].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(freq, strikeTime);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0001, strikeTime);
          g.gain.exponentialRampToValueAtTime(idx === 0 ? 0.36 : 0.17 / (idx + 0.5), strikeTime + 0.015);
          g.gain.exponentialRampToValueAtTime(0.0001, strikeTime + 1.45);

          osc.connect(g);
          g.connect(this.ambientGain!);
          osc.start(strikeTime);
          osc.stop(strikeTime + 1.55);
          this.activeNodes.push(osc, g);
        });
      });
    } else if (suspect.synthKind === 'keyscrape') {
      if (suspect.anomalyEnd <= offset) return;
      const playStart = Math.max(suspect.anomalyStart, offset);
      const remDur = suspect.anomalyEnd - playStart;
      if (remDur <= 0.1) return;
      const aStart = now + Math.max(0.02, playStart - offset);

      const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * remDur), ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const env = Math.sin((i / data.length) * Math.PI);
        data[i] = (Math.random() * 2 - 1) * env;
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;

      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.Q.value = 14;
      hp.frequency.setValueAtTime(2950, aStart);
      hp.frequency.linearRampToValueAtTime(4350, aStart + remDur * 0.45);
      hp.frequency.linearRampToValueAtTime(3250, aStart + remDur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, aStart);
      g.gain.linearRampToValueAtTime(0.7, aStart + Math.min(0.18, remDur * 0.25));
      g.gain.linearRampToValueAtTime(0.78, aStart + remDur * 0.65);
      g.gain.exponentialRampToValueAtTime(0.0001, aStart + remDur);

      src.connect(hp);
      hp.connect(g);
      g.connect(this.ambientGain);
      src.start(aStart);
      this.activeNodes.push(src, hp, g);
      this.activeStops.push(() => src.stop());
    } else {
      const remTotal = Math.max(0.3, suspect.duration - offset);
      const relAStart = Math.max(0.02, suspect.anomalyStart - offset);
      const relAEnd = Math.max(relAStart + 0.1, suspect.anomalyEnd - offset);
      [60, 120].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sine' : 'sawtooth';
        osc.frequency.value = freq;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 165;

        const g = ctx.createGain();
        const inAnomalyNow = offset >= suspect.anomalyStart && offset <= suspect.anomalyEnd;
        g.gain.setValueAtTime(inAnomalyNow ? (idx === 0 ? 0.6 : 0.2) : idx === 0 ? 0.14 : 0.04, now);
        if (!inAnomalyNow && offset < suspect.anomalyStart) {
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.66 : 0.22, now + relAStart + 0.2);
          g.gain.setValueAtTime(idx === 0 ? 0.66 : 0.22, now + relAEnd);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.04, now + Math.min(remTotal, relAEnd + 0.7));
        } else if (inAnomalyNow) {
          g.gain.setValueAtTime(idx === 0 ? 0.66 : 0.22, now + relAEnd);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.16 : 0.04, now + Math.min(remTotal, relAEnd + 0.7));
        }

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.subGain!);
        osc.start(now);
        osc.stop(now + remTotal + 0.15);
        this.activeNodes.push(osc, lp, g);
      });
    }
  }

  public playShatterSfx(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    this.duckBed(true);
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(145, now);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.4);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.75, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.48);

    const shardBuf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.05), ctx.sampleRate);
    const d = shardBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const decay = Math.exp(-i / (ctx.sampleRate * 0.16));
      const sparkle = Math.sin(i * 0.42) * 0.35 + Math.sin(i * 0.89) * 0.18;
      d[i] = ((Math.random() * 2 - 1) * 0.85 + sparkle) * decay;
    }
    const shards = ctx.createBufferSource();
    shards.buffer = shardBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const sg = ctx.createGain();
    sg.gain.value = 0.7;
    shards.connect(hp);
    hp.connect(sg);
    sg.connect(this.masterGain);
    shards.start(now);

    window.setTimeout(() => this.duckBed(false), 1200);
  }

  public playLockPingSfx(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    [740, 1110].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, now + i * 0.06);
      g.gain.exponentialRampToValueAtTime(0.22, now + i * 0.06 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 0.25);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.28);
    });
  }

  public playErrorCrackSfx(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.linearRampToValueAtTime(86, now + 0.32);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playUiTick(): void {
    const ctx = this.ensureContext();
    if (!this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }
}
