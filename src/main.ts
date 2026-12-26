import './style.css';
import {
  ARTHUR_FINAL_TAPE,
  CASE_META,
  EVIDENCE_ITEMS,
  SUSPECTS,
  type ChannelMode,
  type EvidenceItem,
  type SuspectCase,
  type SuspectId
} from './data/caseData';
import { AcousticEngine } from './audio/acousticEngine';
import { RainGlassBackdrop } from './visuals/rainGlassCanvas';

type Phase = 'intro' | 'play' | 'accusation' | 'victory' | 'wrongful' | 'gameover';

interface GameState {
  phase: Phase;
  selectedSuspectId: SuspectId;
  selectedEvidenceId: string | null;
  accusedId: SuspectId | null;
  channel: ChannelMode;
  integrity: number;
  mistakes: number;
  hintShown: Record<SuspectId, boolean>;
  startedAt: number;
  finishedAt: number;
  showCredits: boolean;
  cracked: Record<SuspectId, boolean>;
  discoveredAnomaly: Record<SuspectId, boolean>;
  feedback: { kind: 'ok' | 'err' | 'hint' | 'info'; text: string } | null;
  audioSource: 'asset' | 'synth' | null;
}

const MAX_INTEGRITY = 3;
const app = document.querySelector<HTMLDivElement>('#app')!;
const engine = new AcousticEngine();

const rainCanvas = document.createElement('canvas');
rainCanvas.id = 'rain-canvas';
document.body.prepend(rainCanvas);
const backdrop = new RainGlassBackdrop(rainCanvas);

const state: GameState = {
  phase: 'intro',
  selectedSuspectId: 'evelyn',
  selectedEvidenceId: null,
  accusedId: null,
  channel: 'full',
  integrity: MAX_INTEGRITY,
  mistakes: 0,
  hintShown: { evelyn: false, julian: false, clara: false },
  startedAt: 0,
  finishedAt: 0,
  showCredits: false,
  cracked: { evelyn: false, julian: false, clara: false },
  discoveredAnomaly: { evelyn: false, julian: false, clara: false },
  feedback: null,
  audioSource: null
};

let scopeRaf = 0;

function currentSuspect(): SuspectCase {
  return SUSPECTS.find((s) => s.id === state.selectedSuspectId)!;
}

function isEvidenceUnlocked(ev: EvidenceItem): boolean {
  if (!ev.unlockedBy) return true;
  return state.cracked[ev.unlockedBy];
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function crackOverlaySvg(): string {
  return `
    <svg class="crack-overlay" viewBox="0 0 600 260" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <path d="M312 118 L244 38 M312 118 L398 22 M312 118 L480 124 M312 118 L420 232 M312 118 L266 244 M312 118 L142 152 M244 38 L190 6 M398 22 L448 0 M142 152 L84 198 M420 232 L512 252"
        stroke="rgba(220,248,255,0.8)" stroke-width="1.6"/>
      <path d="M276 76 L354 70 L394 122 L364 176 L288 182 L228 134 Z"
        stroke="rgba(180,235,250,0.45)" stroke-width="1"/>
    </svg>
  `;
}

function renderTopbar(): string {
  const pips = Array.from({ length: MAX_INTEGRITY }, (_, i) => {
    const isCracked = i >= state.integrity;
    return `<div class="pip ${isCracked ? 'cracked' : ''}"></div>`;
  }).join('');
  return `
    <header class="topbar">
      <div class="brand">
        <span class="case-tag">${CASE_META.caseNumber}</span>
        <h1>${CASE_META.title}</h1>
      </div>
      <div class="topbar-right">
        <div class="integrity-box">
          <span>GLASS INTEGRITY</span>
          <div class="pips">${pips}</div>
          <span>${state.integrity}/${MAX_INTEGRITY}</span>
        </div>
        <button class="icon-btn" data-action="toggle-mute">${engine.isMuted() ? 'AUDIO OFF' : 'AUDIO ON'}</button>
        ${state.phase !== 'intro' ? '<button class="icon-btn" data-action="restart">RESET CASE</button>' : ''}
      </div>
    </header>
  `;
}

function renderIntro(): string {
  return `
    <section class="intro-screen">
      <div class="intro-card">
        <img class="card-bg-img" src="./assets/images/cover_thumbnail.jpg" alt="" />
        <div class="card-bg-vignette"></div>
        <div class="intro-inner">
          <div class="intro-eyebrow">${CASE_META.caseNumber} · ${CASE_META.subtitle}</div>
          <h2>${CASE_META.title}</h2>
          <p class="intro-sub">Victim: ${CASE_META.victim} · Acoustic Forensic Mystery</p>
          <p class="intro-copy">${CASE_META.briefing}</p>
          <div class="intro-steps">
            <div class="step-pill">
              <span>01 / LISTEN & FILTER</span>
              <strong>Sweep High-Pass & Sub-Bass live</strong>
            </div>
            <div class="step-pill">
              <span>02 / LOCK ANOMALY</span>
              <strong>Press SPACE inside the acoustic spike</strong>
            </div>
            <div class="step-pill">
              <span>03 / SHATTER & ACCUSE</span>
              <strong>Pair evidence & name the killer</strong>
            </div>
          </div>
          <button class="primary-btn" data-action="start-case">
            ENTER INTERROGATION ROOM →
          </button>
        </div>
      </div>
    </section>
  `;
}

function renderPlay(): string {
  const s = currentSuspect();
  const isCracked = state.cracked[s.id];
  const isLocked = state.discoveredAnomaly[s.id] || isCracked;
  const stress = isCracked ? s.stressCracked : s.stressBase + (isLocked ? 18 : 0);
  const stressColor = stress >= 80 ? '#e05263' : stress >= 50 ? '#e0a458' : '#58b4d1';
  const aLeft = (s.anomalyStart / s.duration) * 100;
  const aWidth = ((s.anomalyEnd - s.anomalyStart) / s.duration) * 100;
  const solvedCount = Object.values(state.cracked).filter(Boolean).length;

  const suspectList = SUSPECTS.map((item) => {
    const itemCracked = state.cracked[item.id];
    const itemStress = itemCracked ? item.stressCracked : item.stressBase + (state.discoveredAnomaly[item.id] ? 18 : 0);
    const barCol = itemCracked ? '#3bd6a4' : itemStress >= 50 ? '#e0a458' : '#58b4d1';
    return `
      <button class="suspect-card ${item.id === s.id ? 'active' : ''} ${itemCracked ? 'cracked' : ''}" data-suspect="${item.id}">
        <img class="suspect-thumb" src="${item.portraitFile}" alt="${item.name}" />
        <div>
          <div class="suspect-head">
            <span class="suspect-name">${item.name}</span>
            <span class="badge ${itemCracked ? 'badge-ok' : 'badge-pending'}">${itemCracked ? 'BROKEN' : 'ACTIVE'}</span>
          </div>
          <div class="suspect-role">${item.role}</div>
          <div class="stress-row">
            <span>STRESS</span>
            <div class="stress-track"><div class="stress-fill" style="width:${itemStress}%;background:${barCol}"></div></div>
            <span>${itemStress}%</span>
          </div>
        </div>
      </button>
    `;
  }).join('');

  const cues = s.transcript
    .map(
      (c, idx) => `
      <div class="cue-line ${c.isLieSegment && isLocked ? 'lie-spotted' : ''}" data-cue-idx="${idx}" data-seek="${c.start}">
        <span class="cue-time">${c.start.toFixed(1)}s</span>${c.text}
      </div>
    `
    )
    .join('');

  const evidenceList = EVIDENCE_ITEMS.map((ev) => {
    const unlocked = isEvidenceUnlocked(ev);
    const unlockName = ev.unlockedBy ? SUSPECTS.find((x) => x.id === ev.unlockedBy)?.name : '';
    return `
      <button class="ev-card ${unlocked ? '' : 'locked-ev'} ${state.selectedEvidenceId === ev.id ? 'selected' : ''}" data-evidence="${ev.id}" ${unlocked ? '' : 'disabled'}>
        <div class="ev-top"><span>${ev.code}</span><span>${unlocked ? ev.tag : 'SEALED'}</span></div>
        <div class="ev-title">${unlocked ? ev.title : 'Classified Forensic Report'}</div>
        <div class="ev-summary">${unlocked ? ev.summary : `Shatter ${unlockName}'s alibi to unlock.`}</div>
      </button>
    `;
  }).join('');

  const feedbackHtml = state.feedback
    ? `<div class="feedback ${state.feedback.kind === 'info' ? '' : state.feedback.kind}" id="feedback-box">${state.feedback.text}</div>`
    : `<div class="feedback" id="feedback-box" style="display:none"></div>`;

  return `
    <main class="grid">
      <aside class="panel">
        <div class="panel-label"><span>SUSPECTS</span><span>${solvedCount}/3 BROKEN</span></div>
        ${suspectList}
        <div class="feedback hint" id="field-tip" style="margin-top:12px;">
          <strong>FIELD GUIDE</strong><br/>
          ${
            isLocked
              ? `Anomaly locked: <b>${s.anomalyLabel}</b>. Pick the matching evidence on the right and hit SHATTER ALIBI.`
              : state.hintShown[s.id]
                ? s.anomalyHint
                : 'Listen to the tape and toggle HIGH-PASS or SUB-BASS. When the oscilloscope pulses amber, press LOCK ANOMALY (Space).'
          }
          ${!isLocked && !state.hintShown[s.id] ? '<div style="margin-top:8px"><button class="link-btn" data-action="show-hint">Need a Hint?</button></div>' : ''}
        </div>
      </aside>

      <section class="panel">
        <div class="portrait-stage ${isCracked ? 'cracked' : ''}" style="border-color:${isCracked ? 'rgba(59,214,164,0.58)' : `${s.accentColor}66`}">
          <img class="portrait-photo" src="${s.portraitFile}" alt="${s.name}" />
          <div class="portrait-vignette"></div>
          ${isCracked ? crackOverlaySvg() : ''}
          <div class="portrait-meta">
            <h3>${s.name}</h3>
            <p>${s.room} · ${s.recordedAt}</p>
          </div>
          <div class="portrait-status">
            <span style="color:${stressColor}">${isCracked ? 'ALIBI SHATTERED' : 'STRESS INDEX'}</span>
            <strong>${stress}%</strong>
          </div>
        </div>

        <div class="scope-wrap" id="scope-wrap">
          <div class="scope-header">
            <span id="scope-mode-label">ACOUSTIC OSCILLOSCOPE · ${state.channel.toUpperCase()}</span>
            <span id="time-readout">0.0s / ${s.duration.toFixed(1)}s</span>
          </div>
          <canvas id="scope-canvas" width="680" height="112"></canvas>
          <div class="fft-meters">
            <div class="fft-meter"><span>SUB-BASS (60–180 Hz)</span><div class="fft-track"><div class="fft-fill" id="fft-sub" style="background:var(--ok)"></div></div></div>
            <div class="fft-meter"><span>VOICE MID (0.2–2 kHz)</span><div class="fft-track"><div class="fft-fill" id="fft-mid" style="background:var(--accent)"></div></div></div>
            <div class="fft-meter"><span>HIGH AMBIENT (2–7.5 kHz)</span><div class="fft-track"><div class="fft-fill" id="fft-high" style="background:var(--amber)"></div></div></div>
          </div>
          <div class="progress-bar" id="seek-bar" title="Click anywhere to jump and replay">
            <div class="anomaly-zone" id="anomaly-zone" style="left:${aLeft}%;width:${aWidth}%;display:${isLocked ? 'block' : 'none'}"></div>
            <div class="progress-fill" id="progress-fill"></div>
          </div>
          <div class="seek-hint">
            <span>Click bar or transcript line to replay</span>
            <span>BEST WITH HEADPHONES</span>
          </div>
        </div>

        <div class="controls-row">
          <div class="filter-group">
            <button class="filter-btn ${state.channel === 'full' ? 'active' : ''}" data-channel="full">FULL MIX</button>
            <button class="filter-btn ${state.channel === 'highpass' ? 'active' : ''}" data-channel="highpass">HIGH-PASS</button>
            <button class="filter-btn ${state.channel === 'subbass' ? 'active' : ''}" data-channel="subbass">SUB-BASS (60Hz)</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="lock-btn ${isLocked ? 'locked' : ''}" id="lock-btn" data-action="lock-anomaly" ${isLocked ? 'disabled' : ''}>
              ${isLocked ? '✓ ANOMALY LOCKED' : '◎ LOCK ANOMALY (SPACE)'}
            </button>
            <button class="play-btn" data-action="play-tape">${engine.isPlaying() ? '■ STOP' : '▶ PLAY'}</button>
          </div>
        </div>

        <div class="transcript-box">
          <div class="panel-label"><span>INTERCOM TRANSCRIPT</span><span id="audio-mode-label">${state.audioSource === 'asset' ? 'NEURAL VOICE + REAL FILTERS' : 'INTERCOM READY'}</span></div>
          ${cues}
        </div>

        ${
          isCracked
            ? `<div class="feedback ok"><strong>CONTRADICTION CONFIRMED:</strong> “${s.crackLine}”<br/><span style="opacity:0.86">${s.crackAnalysis}</span>
               ${
                 Object.values(state.cracked).every(Boolean)
                   ? '<div style="margin-top:10px"><button class="primary-btn" data-action="go-accusation">PLAY RECOVERED REEL #04 & NAME THE KILLER →</button></div>'
                   : ''
               }</div>`
            : feedbackHtml
        }
      </section>

      <aside class="panel">
        <div class="panel-label"><span>EVIDENCE LOCKER</span><span id="ev-selected-label">${state.selectedEvidenceId ? state.selectedEvidenceId : 'SELECT ONE'}</span></div>
        ${evidenceList}
        <button class="shatter-btn" data-action="shatter" ${isCracked || !state.selectedEvidenceId ? 'disabled' : ''}>
          ${isCracked ? 'ALIBI ALREADY SHATTERED' : 'SHATTER ALIBI'}
        </button>
      </aside>
    </main>
  `;
}

function renderAccusation(): string {
  const cards = SUSPECTS.map(
    (s) => `
    <button class="accuse-card ${state.accusedId === s.id ? 'selected' : ''}" data-accuse="${s.id}">
      <img src="${s.portraitFile}" alt="${s.name}" />
      <div style="font-weight:700;font-size:15px">${s.name}</div>
      <div style="font-size:11px;color:var(--muted);margin-top:3px">${s.role}</div>
    </button>
  `
  ).join('');

  return `
    <section class="accusation-card">
      <img class="card-bg-img" src="./assets/images/scene_crime_vault.jpg" alt="" />
      <div class="card-bg-vignette"></div>
      <div class="intro-inner">
        <div class="intro-eyebrow">${CASE_META.caseNumber} · FINAL ACCUSATION</div>
        <h2 style="margin:0 0 8px;font-size:36px">${ARTHUR_FINAL_TAPE.title}</h2>
        <p style="margin:0 0 18px;color:#b7ccdc;font-family:var(--font-mono);font-size:12px">${ARTHUR_FINAL_TAPE.subtitle}</p>
        <div class="feedback hint" style="margin-bottom:18px">
          <div style="margin-bottom:8px">
            <button class="play-btn" data-action="play-final-tape">▶ PLAY ARTHUR'S FINAL 8.6s TAPE</button>
          </div>
          <div>“${ARTHUR_FINAL_TAPE.transcript[0].text}”<br/>“<strong>${ARTHUR_FINAL_TAPE.transcript[1].text}</strong>”</div>
        </div>
        <p style="margin:0 0 8px;font-size:14px">All three alibis are shattered. Based on the acoustic logs and Arthur’s final reel, <strong>who locked the Conservatory door?</strong></p>
        <div class="accuse-grid">${cards}</div>
        <button class="shatter-btn" data-action="confirm-accusation" ${state.accusedId ? '' : 'disabled'}>
          FILE FINAL INDICTMENT
        </button>
      </div>
    </section>
  `;
}

function renderEnding(): string {
  const won = state.phase === 'victory';
  const wrongful = state.phase === 'wrongful';
  const elapsed = formatDuration((state.finishedAt || Date.now()) - (state.startedAt || Date.now()));
  const accusedName = SUSPECTS.find((s) => s.id === state.accusedId)?.name ?? 'an innocent suspect';
  const bg = won ? './assets/images/ending_truth.jpg' : './assets/images/scene_crime_vault.jpg';

  const recapRows = SUSPECTS.map(
    (s) => `
    <div class="timeline-row">
      <code>${s.correctEvidenceId}</code>
      <strong>${s.name}</strong> — ${s.anomalyLabel} (${s.anomalyStart.toFixed(1)}s–${s.anomalyEnd.toFixed(1)}s)
    </div>`
  ).join('');

  const heading = won ? 'The Glass Alibi Shattered' : wrongful ? 'Wrongful Arrest' : 'Glass Integrity Lost';
  const color = won ? 'var(--ok)' : 'var(--danger)';
  const desc = won
    ? CASE_META.culpritSummary
    : wrongful
      ? `You indicted ${accusedName}. While their alibi hid a lesser crime, Arthur’s final 11:18 PM reel and the 60 Hz Conservatory generator hum clearly pointed to Dr. Clara Thorne.`
      : 'Three faulty objections shattered your credibility before the acoustic timeline held. Sweep the filters and verify each spike before striking.';

  return `
    <section class="ending-card">
      <img class="card-bg-img" src="${bg}" alt="" />
      <div class="card-bg-vignette"></div>
      <div class="intro-inner">
        <div class="intro-eyebrow">${CASE_META.caseNumber} · ${won ? 'TRUE ENDING' : wrongful ? 'BAD ENDING' : 'CASE DISMISSED'}</div>
        <h2 style="color:${color}">${heading}</h2>
        <p>${desc}</p>
        <div class="debrief-stats">
          <div class="stat-box"><span>CASE TIME</span><strong>${elapsed}</strong></div>
          <div class="stat-box"><span>GLASS INTEGRITY</span><strong>${state.integrity}/${MAX_INTEGRITY}</strong></div>
          <div class="stat-box"><span>FALSE OBJECTIONS</span><strong>${state.mistakes}</strong></div>
        </div>
        ${won ? `<div class="timeline-recap">${recapRows}</div>` : ''}
        <button class="primary-btn" data-action="restart">${won ? 'PLAY AGAIN' : 'RETRY CASE #047'}</button>
      </div>
    </section>
  `;
}

function renderFooter(): string {
  return `
    <footer class="footer-bar">
      <span>100% Client-Side Static Build · Zero Backend / Zero API Latency</span>
      <button class="link-btn" data-action="open-credits">AI Disclosure & Credits</button>
    </footer>
  `;
}

function renderCreditsModal(): string {
  if (!state.showCredits) return '';
  return `
    <div class="modal-backdrop" data-action="close-credits">
      <div class="modal-card" id="credits-dialog">
        <h3>AI Disclosure & Credits</h3>
        <p><strong>The Glass Alibi — Case #047</strong> is an original interactive noir mystery built for Chroma Awards Season 2 (Game Division · Interactive Narrative).</p>
        <p>
          • <strong>Visual Art:</strong> Neo-noir frosted-glass portraits & scenes generated with Google Gemini (Nano Banana).<br/>
          • <strong>English Voice Acting:</strong> Offline open-source Kokoro-82M neural TTS (Apache-2.0 licensed voices: bf_emma, am_michael, af_bella, bm_george).<br/>
          • <strong>Music & Acoustic Engine:</strong> Original instrumental score generated with Google Flow Music Plus (“Rain and Shadows” & “Noir Climax”, commercial Plus tier), paired with real-time Web Audio API three-band BiquadFilterNode isolation, 587/880 Hz bell harmonic, 2.8–4.5 kHz brass scrape, 60/120 Hz diesel hum, and glass shatter Foley.<br/>
          • <strong>Code & Design:</strong> Deterministic TypeScript Truth Graph, Vite static bundle, zero third-party copyrighted IP.
        </p>
        <div style="text-align:right;margin-top:14px;">
          <button class="icon-btn" data-action="close-credits">CLOSE</button>
        </div>
      </div>
    </div>
  `;
}

function render(): void {
  let body = '';
  if (state.phase === 'intro') body = renderIntro();
  else if (state.phase === 'play') body = renderPlay();
  else if (state.phase === 'accusation') body = renderAccusation();
  else body = renderEnding();

  app.innerHTML = `<div class="shell">${renderTopbar()}${body}${renderFooter()}${renderCreditsModal()}</div>`;

  const col =
    state.phase === 'gameover' || state.phase === 'wrongful'
      ? '#e05263'
      : state.phase === 'victory'
        ? '#3bd6a4'
        : state.phase === 'accusation'
          ? '#e0a458'
          : currentSuspect().accentColor;
  backdrop.setTint(col);

  bindEvents();
  if (state.phase === 'play') {
    startScopeLoop();
  } else {
    cancelAnimationFrame(scopeRaf);
  }
}

function triggerShake(): void {
  const shell = app.querySelector<HTMLElement>('.shell');
  if (!shell) return;
  shell.classList.remove('shake');
  void shell.offsetWidth;
  shell.classList.add('shake');
}

function lockCurrentAnomaly(): void {
  if (state.phase !== 'play') return;
  const s = currentSuspect();
  if (state.discoveredAnomaly[s.id] || state.cracked[s.id]) return;

  const elapsed = engine.getElapsed();
  const inWindow = elapsed >= s.anomalyStart - 0.6 && elapsed <= s.anomalyEnd + 0.6;
  const rightFilter = state.channel === s.idealChannel;

  if (inWindow && rightFilter) {
    engine.playLockPingSfx();
    state.discoveredAnomaly[s.id] = true;
    state.feedback = {
      kind: 'hint',
      text: `ANOMALY LOCKED (${s.anomalyStart.toFixed(1)}s–${s.anomalyEnd.toFixed(1)}s): ${s.anomalyLabel}. Pick the matching evidence on the right and hit SHATTER ALIBI!`
    };
    render();
    return;
  }

  engine.playUiTick();
  state.feedback = {
    kind: 'info',
    text: !rightFilter
      ? `Wrong isolation band for ${s.name}. Try switching to ${s.idealChannel === 'subbass' ? 'SUB-BASS (60Hz)' : 'HIGH-PASS'} and press LOCK ANOMALY when the spike peaks.`
      : `Not inside the anomaly spike yet (current ${elapsed.toFixed(1)}s). Keep listening or click the bar to replay.`
  };
  const fb = app.querySelector<HTMLElement>('#feedback-box');
  if (fb) {
    fb.style.display = 'block';
    fb.className = 'feedback';
    fb.textContent = state.feedback.text;
  }
}

function updateChannelInPlace(mode: ChannelMode): void {
  state.channel = mode;
  engine.setChannel(mode);
  app.querySelectorAll<HTMLElement>('[data-channel]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.channel === mode);
  });
  const modeLabel = app.querySelector<HTMLElement>('#scope-mode-label');
  if (modeLabel) {
    modeLabel.textContent = `ACOUSTIC OSCILLOSCOPE · ${mode.toUpperCase()}`;
  }
}

function updateEvidenceInPlace(evId: string): void {
  const ev = EVIDENCE_ITEMS.find((x) => x.id === evId);
  if (!ev || !isEvidenceUnlocked(ev)) return;
  state.selectedEvidenceId = evId;
  app.querySelectorAll<HTMLElement>('[data-evidence]').forEach((card) => {
    card.classList.toggle('selected', card.dataset.evidence === evId);
  });
  const lbl = app.querySelector<HTMLElement>('#ev-selected-label');
  if (lbl) lbl.textContent = evId;
  const btn = app.querySelector<HTMLButtonElement>('[data-action="shatter"]');
  if (btn && !state.cracked[currentSuspect().id]) {
    btn.disabled = false;
  }
}

function bindEvents(): void {
  app.querySelectorAll<HTMLElement>('[data-action="start-case"]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.ensureContext();
      void engine.startAmbientBed();
      engine.playUiTick();
      state.phase = 'play';
      state.startedAt = Date.now();
      state.feedback = {
        kind: 'info',
        text: 'Toggle HIGH-PASS or SUB-BASS while listening, then press LOCK ANOMALY (Space) during the hidden spike.'
      };
      render();
      void startCurrentTape(0);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="toggle-mute"]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.setMuted(!engine.isMuted());
      el.textContent = engine.isMuted() ? 'AUDIO OFF' : 'AUDIO ON';
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="open-credits"]').forEach((el) => {
    el.addEventListener('click', () => {
      state.showCredits = true;
      render();
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="close-credits"]').forEach((el) => {
    el.addEventListener('click', (evt) => {
      if (evt.target === el || el.tagName === 'BUTTON') {
        state.showCredits = false;
        render();
      }
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="show-hint"]').forEach((el) => {
    el.addEventListener('click', () => {
      state.hintShown[currentSuspect().id] = true;
      render();
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="lock-anomaly"]').forEach((el) => {
    el.addEventListener('click', () => lockCurrentAnomaly());
  });

  app.querySelectorAll<HTMLElement>('[data-action="restart"]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.stop(true);
      engine.stopCrackVoice();
      engine.playUiTick();
      backdrop.clearCracks();
      state.phase = 'play';
      state.selectedSuspectId = 'evelyn';
      state.selectedEvidenceId = null;
      state.accusedId = null;
      state.channel = 'full';
      engine.setChannel('full');
      state.integrity = MAX_INTEGRITY;
      state.mistakes = 0;
      state.hintShown = { evelyn: false, julian: false, clara: false };
      state.startedAt = Date.now();
      state.finishedAt = 0;
      state.cracked = { evelyn: false, julian: false, clara: false };
      state.discoveredAnomaly = { evelyn: false, julian: false, clara: false };
      state.feedback = {
        kind: 'info',
        text: 'Case reset. Isolate the hidden frequency behind each intercom testimony.'
      };
      render();
      void startCurrentTape(0);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-suspect]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.suspect as SuspectId;
      if (id === state.selectedSuspectId) return;
      engine.stop(true);
      engine.stopCrackVoice();
      engine.playUiTick();
      state.selectedSuspectId = id;
      state.selectedEvidenceId = null;
      state.feedback = null;
      render();
    });
  });

  app.querySelectorAll<HTMLElement>('[data-channel]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.playUiTick();
      updateChannelInPlace(el.dataset.channel as ChannelMode);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-evidence]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.playUiTick();
      if (el.dataset.evidence) updateEvidenceInPlace(el.dataset.evidence);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-seek]').forEach((el) => {
    el.addEventListener('click', () => {
      const offset = Number(el.dataset.seek || 0);
      engine.playUiTick();
      void startCurrentTape(offset);
    });
  });

  const seekBar = app.querySelector<HTMLElement>('#seek-bar');
  if (seekBar) {
    seekBar.addEventListener('click', (evt) => {
      const rect = seekBar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (evt.clientX - rect.left) / rect.width));
      engine.playUiTick();
      void startCurrentTape(ratio * currentSuspect().duration);
    });
  }

  app.querySelectorAll<HTMLElement>('[data-action="play-tape"]').forEach((el) => {
    el.addEventListener('click', () => {
      if (engine.isPlaying()) {
        engine.stop(true);
        engine.duckBed(false);
        el.textContent = '▶ PLAY';
      } else {
        void startCurrentTape(0);
      }
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="shatter"]').forEach((el) => {
    el.addEventListener('click', () => handleShatter());
  });

  app.querySelectorAll<HTMLElement>('[data-action="go-accusation"]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.stop(true);
      engine.stopCrackVoice();
      state.phase = 'accusation';
      render();
      void engine.playCrackVoice(ARTHUR_FINAL_TAPE.audioFile);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="play-final-tape"]').forEach((el) => {
    el.addEventListener('click', () => {
      void engine.playCrackVoice(ARTHUR_FINAL_TAPE.audioFile);
    });
  });

  app.querySelectorAll<HTMLElement>('[data-accuse]').forEach((el) => {
    el.addEventListener('click', () => {
      engine.playUiTick();
      state.accusedId = el.dataset.accuse as SuspectId;
      render();
    });
  });

  app.querySelectorAll<HTMLElement>('[data-action="confirm-accusation"]').forEach((el) => {
    el.addEventListener('click', () => {
      if (!state.accusedId) return;
      engine.stopCrackVoice();
      engine.playShatterSfx();
      backdrop.triggerShatter('major');
      state.finishedAt = Date.now();
      state.phase = state.accusedId === CASE_META.culpritId ? 'victory' : 'wrongful';
      void engine.playRevelationMusic();
      render();
      triggerShake();
    });
  });
}

async function startCurrentTape(offsetSeconds = 0): Promise<void> {
  const s = currentSuspect();
  const source = await engine.playTestimony(
    s,
    () => {
      if (state.phase === 'play') {
        const btn = app.querySelector<HTMLElement>('[data-action="play-tape"]');
        if (btn) btn.textContent = '▶ PLAY';
      }
    },
    offsetSeconds
  );
  state.audioSource = source;
  const btn = app.querySelector<HTMLElement>('[data-action="play-tape"]');
  if (btn) btn.textContent = '■ STOP';
  const lbl = app.querySelector<HTMLElement>('#audio-mode-label');
  if (lbl) lbl.textContent = source === 'asset' ? 'NEURAL VOICE + REAL FILTERS' : 'SYNTH FALLBACK';
}

function handleShatter(): void {
  const s = currentSuspect();
  const evId = state.selectedEvidenceId;
  if (!evId || state.cracked[s.id]) return;

  engine.stop(true);
  if (evId === s.correctEvidenceId) {
    engine.playShatterSfx();
    backdrop.triggerShatter('major');
    state.cracked[s.id] = true;
    state.discoveredAnomaly[s.id] = true;
    state.selectedEvidenceId = null;

    const allBroken = Object.values(state.cracked).every(Boolean);
    const unlockedEv = EVIDENCE_ITEMS.find((e) => e.unlockedBy === s.id);
    const next = SUSPECTS.find((x) => !state.cracked[x.id]);

    state.feedback = {
      kind: 'ok',
      text: allBroken
        ? 'All three alibis shattered! Play Recovered Reel #04 to file the final indictment.'
        : `Alibi shattered! ${unlockedEv ? `New evidence unlocked: ${unlockedEv.code} (${unlockedEv.title}). ` : ''}Move to ${next?.name ?? 'the next suspect'}.`
    };
    render();
    triggerShake();
    void engine.playCrackVoice(s.crackAudioFile);
  } else {
    state.mistakes += 1;
    engine.playErrorCrackSfx();
    backdrop.triggerShatter('minor');
    state.integrity = Math.max(0, state.integrity - 1);
    const reply = s.wrongEvidenceReply[evId] ?? s.genericWrongReply;
    state.feedback = {
      kind: 'err',
      text: `OBJECTION FAILED (−1 Glass Integrity): “${reply}”`
    };
    if (state.integrity === 0) {
      state.finishedAt = Date.now();
      state.phase = 'gameover';
      void engine.playRevelationMusic();
    }
    render();
    triggerShake();
  }
}

function startScopeLoop(): void {
  cancelAnimationFrame(scopeRaf);
  const draw = () => {
    const canvas = document.querySelector<HTMLCanvasElement>('#scope-canvas');
    if (!canvas || state.phase !== 'play') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const s = currentSuspect();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(148, 197, 218, 0.1)';
    ctx.lineWidth = 1;
    for (let y = 0; y <= h; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const elapsed = engine.getElapsed();
    const inAnomaly = engine.isPlaying() && elapsed >= s.anomalyStart && elapsed <= s.anomalyEnd;
    const armed = inAnomaly && state.channel === s.idealChannel && !state.discoveredAnomaly[s.id];

    const wrap = app.querySelector<HTMLElement>('#scope-wrap');
    if (wrap) wrap.classList.toggle('anomaly-live', armed);
    const lockBtn = app.querySelector<HTMLElement>('#lock-btn');
    if (lockBtn && !state.discoveredAnomaly[s.id] && !state.cracked[s.id]) {
      lockBtn.classList.toggle('armed', armed);
    }

    if (engine.isPlaying()) {
      app.querySelectorAll<HTMLElement>('.cue-line').forEach((el, idx) => {
        const cue = s.transcript[idx];
        el.classList.toggle('active', Boolean(cue && elapsed >= cue.start && elapsed < cue.end));
      });
    }

    const readout = document.querySelector<HTMLElement>('#time-readout');
    if (readout) readout.textContent = `${elapsed.toFixed(1)}s / ${s.duration.toFixed(1)}s`;
    const pFill = document.querySelector<HTMLElement>('#progress-fill');
    if (pFill) pFill.style.width = `${(elapsed / s.duration) * 100}%`;

    // 3-band live FFT meters
    const bands = engine.getBandEnergies();
    const subEl = document.querySelector<HTMLElement>('#fft-sub');
    const midEl = document.querySelector<HTMLElement>('#fft-mid');
    const hiEl = document.querySelector<HTMLElement>('#fft-high');
    if (subEl) subEl.style.width = `${Math.min(100, Math.max(4, Math.round(bands.sub * 145)))}%`;
    if (midEl) midEl.style.width = `${Math.min(100, Math.max(4, Math.round(bands.mid * 185)))}%`;
    if (hiEl) hiEl.style.width = `${Math.min(100, Math.max(4, Math.round(bands.high * 220)))}%`;

    const samples = engine.getWaveSamples();
    const strokeCol = armed
      ? '#e0a458'
      : state.channel === 'highpass'
        ? '#8ce4ff'
        : state.channel === 'subbass'
          ? '#3bd6a4'
          : '#58b4d1';

    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = armed ? 2.8 : 2;
    ctx.beginPath();
    const slice = w / samples.length;
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i] / 128.0;
      const y = (v * h) / 2;
      if (i === 0) ctx.moveTo(0, y);
      else ctx.lineTo(i * slice, y);
    }
    ctx.stroke();

    scopeRaf = window.requestAnimationFrame(draw);
  };
  scopeRaf = window.requestAnimationFrame(draw);
}

window.addEventListener('keydown', (evt) => {
  if (evt.code === 'Space' && state.phase === 'play' && !(evt.target instanceof HTMLButtonElement)) {
    evt.preventDefault();
    lockCurrentAnomaly();
  }
});

render();
