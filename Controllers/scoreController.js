// What the person knows better than the video: the score, who won a rally, what a stroke was, which of the two they are.
// And the match as it looks with that.
import { artifactUrls } from '../Helpers/reading/matchFiles.js';
import { addCoachNote, buildMatchInsightReport, noteComes } from '../Helpers/report/matchInsights.js';
import { reportOf } from '../Helpers/report/playerReport.js';
import { canKeepScore, keepScore, writeDown } from '../Helpers/reading/scorekeeping.js';
import { NO_POINT, readScoring, readStrokes } from '../Helpers/reading/told.js';

// said: match -> the fields that change, or { error }
async function workOutAgain(match, res, said) {
  if (match.status !== 'done') return res.status(409).json({ error: 'This match is still being read. Please wait until it is ready.' });
  if (!canKeepScore(match)) return res.status(409).json({ error: 'This match was read by an older NetCord. Read it again first, then you can change this.' });
  const { error: wrong, change, before } = await writeDown(match, said);
  if (wrong) return res.status(400).json({ error: wrong });
  const { error } = await keepScore(match);
  if (error) {
    await match.update(before);
    return res.status(500).json({ error });
  }
  await match.reload(); // the run may have been for somebody else's change, too
  const report = reportOf(match);
  const aboutTheOther = change.playerSide && change.playerSide !== before.playerSide;
  if (aboutTheOther) await match.update({ aiInsights: buildMatchInsightReport(match) });
  else if (match.aiInsights) await match.update({ aiInsights: { ...match.aiInsights, summary: report.headline } });
  if (aboutTheOther) addCoachNote(match);
  const { scoring, pointCorrections, strokeCorrections, playerSide, stats, aiInsights } = match;
  return res.json({
    ok: true, scoring, pointCorrections, strokeCorrections, playerSide, stats, aiInsights, report, noteComes: noteComes(match), artifacts: artifactUrls(match),
  });
}

// { zero, start, game, to, result, scores }: only what is in the request changes (Helpers/reading/told.js)
export function tellScore(req, res) {
  return workOutAgain(req.match, res, (match) => readScoring(req.body, match.scoring));
}

// winner: 'near' | 'far' | 'none' (it was no point), or null to take back what was said
export function correctRallyWinner(req, res) {
  const id = String(parseInt(req.params.rallyId, 10));
  const winner = req.body?.winner ?? null;
  if (winner !== null && !['near', 'far', NO_POINT].includes(winner)) {
    return res.status(400).json({ error: 'winner must be "near", "far", "none", or null to clear' });
  }
  return workOutAgain(req.match, res, (match) => {
    const { [id]: _, ...others } = match.pointCorrections || {};
    return { pointCorrections: winner === null ? others : { ...others, [id]: winner } };
  });
}

// { strokes: [{ t, by, name, hand }] }: what these strokes were (Helpers/reading/told.js)
export function correctStrokes(req, res) {
  return workOutAgain(req.match, res, (match) => readStrokes(req.body?.strokes, match.strokeCorrections));
}

// playerSide: 'near' | 'far'. The report was made for the wrong one of the two. What was said about the score stays as it
// is, people say it about themselves; who won a single rally is kept as near or far, so that stays right too.
export function switchPlayer(req, res) {
  const playerSide = req.body?.playerSide;
  if (!['near', 'far'].includes(playerSide)) return res.status(400).json({ error: 'playerSide must be "near" or "far"' });
  return workOutAgain(req.match, res, () => ({ playerSide }));
}
