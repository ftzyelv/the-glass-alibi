import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const timingsPath = path.join(root, 'scripts', 'audio_timings.json');
const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf-8'));

const requiredAudio = [
  'evelyn_statement.mp3',
  'evelyn_crack.mp3',
  'julian_statement.mp3',
  'julian_crack.mp3',
  'clara_statement.mp3',
  'clara_crack.mp3',
  'arthur_final_tape.mp3'
];
const requiredImages = [
  'cover_thumbnail.jpg',
  'suspect_evelyn.jpg',
  'suspect_julian.jpg',
  'suspect_clara.jpg',
  'scene_crime_vault.jpg',
  'ending_truth.jpg'
];

let failed = 0;
for (const file of requiredAudio) {
  const p = path.join(root, 'public', 'assets', 'audio', file);
  if (!fs.existsSync(p) || fs.statSync(p).size < 10_000) {
    console.error('MISSING/SMALL AUDIO:', file);
    failed++;
  } else {
    console.log('OK AUDIO:', file, `${Math.round(fs.statSync(p).size / 1024)} KB`);
  }
}
for (const file of requiredImages) {
  const p = path.join(root, 'public', 'assets', 'images', file);
  if (!fs.existsSync(p) || fs.statSync(p).size < 10_000) {
    console.warn('MISSING IMAGE:', file);
    failed++;
  } else {
    console.log('OK IMAGE:', file, `${Math.round(fs.statSync(p).size / 1024)} KB`);
  }
}

for (const key of ['evelyn_statement', 'julian_statement', 'clara_statement', 'arthur_final_tape']) {
  const entry = timings[key];
  const lie = entry.transcript.find((t) => t.isLieSegment);
  if (!lie || lie.start < 0 || lie.end > entry.duration) {
    console.error('BAD TIMING WINDOW:', key, lie, entry.duration);
    failed++;
  } else {
    console.log('OK TIMING:', key, `lie=${lie.start}s..${lie.end}s / ${entry.duration}s`);
  }
}

if (failed > 0) {
  console.error(`VERIFY FAILED (${failed} issue(s))`);
  process.exit(1);
}
console.log('ALL TRUTH GRAPH & ASSET CHECKS PASSED.');
