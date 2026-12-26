export type ChannelMode = 'full' | 'highpass' | 'subbass';

export type SuspectId = 'evelyn' | 'julian' | 'clara';

export interface TranscriptCue {
  start: number;
  end: number;
  text: string;
  isLieSegment?: boolean;
}

export interface EvidenceItem {
  id: string;
  code: string;
  title: string;
  summary: string;
  tag: string;
  detail: string;
  unlockedBy?: SuspectId;
}

export interface SuspectCase {
  id: SuspectId;
  name: string;
  role: string;
  room: string;
  recordedAt: string;
  audioFile: string;
  crackAudioFile: string;
  portraitFile: string;
  duration: number;
  anomalyStart: number;
  anomalyEnd: number;
  idealChannel: ChannelMode;
  anomalyLabel: string;
  anomalyHint: string;
  correctEvidenceId: string;
  stressBase: number;
  stressCracked: number;
  accentColor: string;
  transcript: TranscriptCue[];
  crackLine: string;
  crackAnalysis: string;
  wrongEvidenceReply: Record<string, string>;
  genericWrongReply: string;
  synthKind: 'clocktower' | 'keyscrape' | 'hum60hz';
}

export const CASE_META = {
  caseNumber: 'CASE #047',
  title: 'The Glass Alibi',
  subtitle: 'Meridian Conservatory — 11:18 PM Acoustic Review',
  victim: 'Arthur Meridian (Curator)',
  briefing:
    'At 11:18 PM, curator Arthur Meridian collapsed inside the locked Meridian Conservatory. Three suspects submitted voice alibis recorded on the estate intercom. Words can be rehearsed — room acoustics cannot.',
  culpritId: 'clara' as SuspectId,
  culpritSummary:
    'Dr. Clara Thorne forged the shutdown log. Beneath her rain-masked voice, the 60 Hz auxiliary generator hum — corroborated by Arthur’s final recorder tape — proves she locked him inside the Glasshouse at 11:18 PM.'
};

export const ARTHUR_FINAL_TAPE = {
  title: 'Recovered Reel #04 — Arthur Meridian',
  subtitle: 'Glasshouse Floor Recorder · 11:18:02 PM',
  audioFile: './assets/audio/arthur_final_tape.mp3',
  duration: 8.62,
  anomalyStart: 4.35,
  anomalyEnd: 8.12,
  transcript: [
    { start: 0.25, end: 3.9, text: 'Wait... the emergency generator just kicked on.', isLieSegment: false },
    {
      start: 4.35,
      end: 8.12,
      text: 'No, Clara... why are you locking the conservatory door?',
      isLieSegment: true
    }
  ]
};

export const EVIDENCE_ITEMS: EvidenceItem[] = [
  {
    id: 'E1',
    code: 'E-01',
    title: 'East Wing Acoustic Blueprint',
    tag: 'ARCHITECTURE',
    summary: 'East Wing archive doors are rated −48 dB soundproof when sealed.',
    detail:
      'Dual-pane laminated glass and pneumatic gaskets completely block exterior bells, rain, and sirens whenever the archive door is shut.'
  },
  {
    id: 'E2',
    code: 'E-02',
    title: 'Bell Tower Chime Log (11:18 PM)',
    tag: 'TIMESTAMP',
    summary: 'Courtyard bronze bell struck three clear notes at 11:18:05 PM.',
    detail:
      'Municipal acoustic relay verified the 11:18 PM strike (587 Hz / 880 Hz harmonics). Audible only through unsealed doors or exterior walkways.'
  },
  {
    id: 'E3',
    code: 'E-03',
    title: 'Valet Gate Receipt (11:24 PM)',
    tag: 'LOGISTICS',
    summary: 'Julian’s silver sedan left the North Gate at 11:24 PM.',
    detail:
      'Ticket punched six minutes after the conservatory incident. Leaves an unexplained 12-minute gap inside the main corridor.'
  },
  {
    id: 'E4',
    code: 'E-04',
    title: 'Vault Cylinder Scratch Report',
    tag: 'FORENSICS',
    summary: 'Fresh brass micro-grooves inside Arthur’s rare-manuscript safe.',
    detail:
      'Lab microscope matched striations to a jagged brass key forced under tension — producing a distinct 2.8–4.5 kHz metallic scrape.',
    unlockedBy: 'evelyn'
  },
  {
    id: 'E5',
    code: 'E-05',
    title: 'West Wing Breaker Log',
    tag: 'ELECTRICAL',
    summary: 'Main power dropped across the West Wing from 11:10 to 11:22 PM.',
    detail:
      'Substation telemetry confirms grid silence during the window — meaning any continuous 60 Hz hum came from an independent backup unit.'
  },
  {
    id: 'E6',
    code: 'E-06',
    title: 'Conservatory Generator Log',
    tag: 'SUB-BASS',
    summary: 'Glasshouse auxiliary diesel unit auto-fired at 11:11 PM (60 Hz).',
    detail:
      'Acoustic signature peaks strictly at 60 Hz / 120 Hz. Only detectable beneath speech using a Sub-Bass isolation filter inside the Conservatory.',
    unlockedBy: 'julian'
  }
];

export const SUSPECTS: SuspectCase[] = [
  {
    id: 'evelyn',
    name: 'Evelyn Vance',
    role: 'Estate Archivist',
    room: 'Claimed: Sealed East Wing Archive',
    recordedAt: '11:18 PM INTERCOM',
    audioFile: './assets/audio/evelyn_statement.mp3',
    crackAudioFile: './assets/audio/evelyn_crack.mp3',
    portraitFile: './assets/images/suspect_evelyn.jpg',
    duration: 14.07,
    anomalyStart: 6.67,
    anomalyEnd: 10.77,
    idealChannel: 'highpass',
    anomalyLabel: 'DISTANT BELL HARMONIC (587 / 880 Hz)',
    anomalyHint: 'Switch to HIGH-PASS while she claims “dead silence”, then press LOCK ANOMALY (Space).',
    correctEvidenceId: 'E2',
    stressBase: 28,
    stressCracked: 84,
    accentColor: '#58b4d1',
    synthKind: 'clocktower',
    transcript: [
      { start: 0.25, end: 3.24, text: 'I stayed locked inside the East Wing archive all night.' },
      { start: 3.59, end: 6.27, text: 'The glass doors are soundproof. I never heard a thing.' },
      {
        start: 6.67,
        end: 10.77,
        text: "At eleven eighteen, I was cataloging Arthur's letters in dead silence.",
        isLieSegment: true
      },
      { start: 11.22, end: 13.72, text: 'You can verify the gasket seals yourself.' }
    ],
    crackLine:
      "Fine! The door was propped open. I stepped onto the colonnade at eleven eighteen, and I saw Julian rushing away from Arthur's safe.",
    crackAnalysis:
      'High-pass filtering isolated the 11:18:05 PM courtyard bell bleeding through an unsealed doorway — unlocking forensic report E-04.',
    wrongEvidenceReply: {
      E1: 'That blueprint proves the room IS soundproof. Find proof of the sound I actually missed.',
      E5: 'A breaker log has nothing to do with exterior noise. Check the upper ambient band.'
    },
    genericWrongReply:
      'That does not contradict the silence on my tape. Listen to HIGH-PASS around 6.7s–10.8s.'
  },
  {
    id: 'julian',
    name: 'Julian Mercer',
    role: 'Auction Broker',
    room: 'Claimed: North Gate Valet Stand',
    recordedAt: '11:19 PM INTERCOM',
    audioFile: './assets/audio/julian_statement.mp3',
    crackAudioFile: './assets/audio/julian_crack.mp3',
    portraitFile: './assets/images/suspect_julian.jpg',
    duration: 13.59,
    anomalyStart: 6.43,
    anomalyEnd: 10.24,
    idealChannel: 'highpass',
    anomalyLabel: 'METALLIC SCRAPE (2.8 – 4.5 kHz)',
    anomalyHint: 'Isolate HIGH-PASS around 6.4s–10.2s to catch a forced brass key scraping steel.',
    correctEvidenceId: 'E4',
    stressBase: 41,
    stressCracked: 89,
    accentColor: '#e0a458',
    synthKind: 'keyscrape',
    transcript: [
      { start: 0.25, end: 2.94, text: 'Arthur owed me a signature, nothing more.' },
      { start: 3.24, end: 6.08, text: 'I waited by the valet booth with empty hands.' },
      {
        start: 6.43,
        end: 10.24,
        text: 'I never touched his study or that antique vault all evening.',
        isLieSegment: true
      },
      { start: 10.64, end: 13.29, text: 'Check my parking stub if you doubt the clock.' }
    ],
    crackLine:
      'Alright, stop! I tried the safe for the unsigned provenance deed, not Arthur. When the lights died at eleven ten, Clara was already inside the Glasshouse!',
    crackAnalysis:
      'High-pass filtering exposed brass-on-steel scraping matching Arthur’s vault cylinder — unlocking generator log E-06.',
    wrongEvidenceReply: {
      E3: 'My valet ticket only proves when I drove out. It doesn’t explain the metal sound on the tape.',
      E2: 'Everyone outside heard the bell. Focus on the sharp metallic scrape behind my voice.'
    },
    genericWrongReply:
      'Wrong artifact, detective. Compare that high-frequency scrape against the newly unlocked forensic report.'
  },
  {
    id: 'clara',
    name: 'Dr. Clara Thorne',
    role: 'Botanical Chemist',
    room: 'Claimed: Unpowered West Wing Lab',
    recordedAt: '11:20 PM INTERCOM',
    audioFile: './assets/audio/clara_statement.mp3',
    crackAudioFile: './assets/audio/clara_crack.mp3',
    portraitFile: './assets/images/suspect_clara.jpg',
    duration: 15.45,
    anomalyStart: 8.19,
    anomalyEnd: 12.16,
    idealChannel: 'subbass',
    anomalyLabel: '60 Hz / 120 Hz GENERATOR HUM',
    anomalyHint: 'Drop into SUB-BASS (60 Hz) around 8.2s–12.2s to unmask the diesel backup humming beneath the rain.',
    correctEvidenceId: 'E6',
    stressBase: 33,
    stressCracked: 100,
    accentColor: '#3bd6a4',
    synthKind: 'hum60hz',
    transcript: [
      { start: 0.25, end: 3.62, text: 'My West Wing lab went dark at eleven ten sharp.' },
      { start: 3.97, end: 7.79, text: 'No power, no vents, just cold rain on the windowpane.' },
      {
        start: 8.19,
        end: 12.16,
        text: 'I never set foot inside the Conservatory once the breaker tripped.',
        isLieSegment: true
      },
      { start: 12.61, end: 15.1, text: 'There is no machine running anywhere near me.' }
    ],
    crackLine:
      'That hum... you filtered out the rain. The Conservatory switched to backup at eleven eleven. Arthur discovered the compound. I locked the glass behind him.',
    crackAnalysis:
      'Sub-bass filtering revealed a steady 60 Hz / 120 Hz diesel harmonic impossible in the dead West Wing — triggering Recovered Reel #04.',
    wrongEvidenceReply: {
      E5: 'Yes, the West Wing had zero power — so what proves I was standing near a running engine?',
      E2: 'A bell outside could carry anywhere. Listen below 180 Hz to what is vibrating under my voice.'
    },
    genericWrongReply:
      'You’re listening to the surface noise. Switch to SUB-BASS and pair the frequency with the Conservatory generator log.'
  }
];
