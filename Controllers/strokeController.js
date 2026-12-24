// A stroke that has another name than the reader gave it.
import { writeFile } from '../Helpers/reading/matchFiles.js';

// What the reader calls them today, and names from older readings, so old matches stay correctable.
const STROKES = [
  'short serve', 'long serve', 'flick serve',
  'smash', 'half smash', 'drop', 'clear', 'rear attack',
  'net shot', 'dribble', 'cross net', 'block', 'cross convert',
  'lift', 'flat lift', 'push', 'attacking push', 'tap', 'drive', 'mid shot', 'unclear',
];

export async function correctShotStroke(req, res) {
  const { match } = req;
  const key = `${parseInt(req.params.rallyId, 10)}:${parseInt(req.params.shotIdx, 10)}`;
  const stroke = req.body?.stroke ?? null;
  if (stroke !== null && !STROKES.includes(stroke)) {
    return res.status(400).json({ error: `stroke must be one of: ${STROKES.join(', ')} (or null to clear)` });
  }
  const strokeCorrections = { ...(match.strokeCorrections || {}) };
  if (stroke === null) delete strokeCorrections[key];
  else strokeCorrections[key] = stroke;
  await match.update({ strokeCorrections });
  // also in the folder of the match: the training scripts read it there, without a database
  writeFile(match, 'stroke_corrections.json', strokeCorrections);
  return res.json({ ok: true, strokeCorrections });
}
