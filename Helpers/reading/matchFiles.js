// The files the video reader leaves for a match, and where the app finds them.
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, readArtifact } from '../../Utils/paths.js';
import { keyFor } from '../fileKeys.js';

const SHOWN = {
  thumb: 'thumb.jpg',
  frame: 'frame.jpg',
  heatmap: 'heatmap.png',
  movementTrail: 'movement_trail.png',
  overlayVideo: 'overlay.mp4',
  sourceVideo: 'source.mp4',
  live: 'live.json',
  book: 'match.json',
  positions: 'positions.json',
  shots: 'shots.json',
  shuttle: 'shuttle.json',
  points: 'points.json',
  cornersAuto: 'corners_auto.json',
  brain: 'brain.json',
  skills: 'skills.json',
};

export const fileOf = (match, name) => path.join(ARTIFACTS_DIR, match.id, name);
export const hasFile = (match, name) => fs.existsSync(fileOf(match, name));
export const readFile = (match, name) => readArtifact(match.id, name);

export function writeFile(match, name, data) {
  fs.mkdirSync(path.join(ARTIFACTS_DIR, match.id), { recursive: true });
  fs.writeFileSync(fileOf(match, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2));
}

export function removeFiles(match, ...names) {
  for (const name of names) fs.rmSync(fileOf(match, name), { force: true });
}

// { thumb: "/artifacts/<id>/thumb.jpg?k=...&v=...", ... }, null where there is no such file. k: the key that opens it, for the
// holder it was made for (Helpers/fileKeys.js); v changes with the file, so nobody is shown an old one.
export function artifactUrls(match, holder, only = Object.keys(SHOWN)) {
  const key = keyFor(match.id, holder);
  const url = (name) => {
    const at = fs.statSync(fileOf(match, name), { throwIfNoEntry: false });
    return at ? `/artifacts/${match.id}/${name}?k=${key}&v=${Math.round(at.mtimeMs)}` : null;
  };
  const urls = Object.fromEntries(only.map((name) => [name, url(SHOWN[name])]));
  // both bodies in 3D: one file per rally, the app puts in the number of the rally
  return { ...urls, bodies: urls.skills && hasFile(match, 'bodies') ? `/artifacts/${match.id}/bodies/{rally}.json?${urls.skills.split('?')[1]}` : null };
}
