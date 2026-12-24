// Read a video once more, and what was read of the places of the players.
import { enqueue } from '../Helpers/reading/jobs.js';
import { fileOf, hasFile, removeFiles } from '../Helpers/reading/matchFiles.js';

// For a match that failed, or when the reader has become better.
//   analyzeOnly      people and shuttle stay as they were found; only what is worked out from them is done again
//   autoCalibrate    false: corners that were marked by hand stay
export async function reprocessMatch(req, res) {
  const { match } = req;
  if (['queued', 'processing', 'analyzing'].includes(match.status)) {
    return res.status(409).json({ error: 'This match is already being read. Please wait until it is ready.' });
  }
  const again = async (status, stage) => {
    await match.update({ status, progressPct: 0, progressStage: null, error: null });
    enqueue(match.id, stage);
    return res.json({ ok: true, stage });
  };
  if (req.body?.analyzeOnly === true && hasFile(match, 'tracking.json') && hasFile(match, 'corners.json')) return again('analyzing', 'analyze');
  if (req.body?.autoCalibrate !== false) removeFiles(match, 'corners.json', 'corners_auto.json');
  return again('queued', 'perception');
}

export async function getPositions(req, res) {
  if (!hasFile(req.match, 'positions.json')) return res.status(404).json({ error: 'Positions not ready' });
  return res.sendFile(fileOf(req.match, 'positions.json'));
}
