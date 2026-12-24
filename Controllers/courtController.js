// The court of a match: a picture to mark its corners in, and the corners somebody marked.
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { enqueue } from '../Helpers/reading/jobs.js';
import { fileOf, hasFile, writeFile } from '../Helpers/reading/matchFiles.js';
import { findVideo } from '../Utils/paths.js';

// A picture from the first third of the video, when the reader did not leave a better one.
function takeFrame(match, to) {
  const second = Math.max(1, Math.round((match.meta?.duration_sec || 10) * 0.3));
  const args = ['-y', '-ss', String(second), '-i', findVideo(match.videoPath) || match.videoPath, '-frames:v', '1', '-vf', "scale='min(1920,iw)':-2", '-q:v', '3', to];
  fs.mkdirSync(path.dirname(to), { recursive: true });
  return new Promise((resolve) => execFile('ffmpeg', args, () => resolve()));
}

export async function getMatchFrame(req, res) {
  const file = fileOf(req.match, 'frame.jpg');
  if (!fs.existsSync(file)) await takeFrame(req.match, file);
  if (!fs.existsSync(file)) return res.status(500).json({ error: 'Frame extraction failed' });
  return res.sendFile(file);
}

// each corner as a share of the picture; -3 to 4 allows corners outside it
const isCorner = (c) => Array.isArray(c) && c.length === 2 && c.every((v) => v >= -3 && v <= 4);

export async function saveCalibration(req, res) {
  const { match } = req;
  const corners = req.body?.corners;
  if (!Array.isArray(corners) || corners.length !== 4 || !corners.every(isCorner)) {
    return res.status(400).json({ error: 'Please mark all four corners of the court.' });
  }
  writeFile(match, 'corners.json', { corners });

  const perceptionDone = hasFile(match, 'people.npz') || hasFile(match, 'tracking.json');
  if (perceptionDone) {
    await match.update({ status: 'analyzing', progressPct: 0, error: null });
    enqueue(match.id, 'analyze');
  }
  return res.json({ ok: true, queued: perceptionDone });
}
