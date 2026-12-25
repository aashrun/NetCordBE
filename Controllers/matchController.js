// The matches of an account: put one in, list them, show one, take one away.
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, findVideo } from '../Utils/paths.js';
import { Match, Player } from '../Models/index.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';
import { enqueue } from '../Helpers/reading/jobs.js';
import { artifactUrls } from '../Helpers/reading/matchFiles.js';
import { addMissingNote, buildMatchInsightReport, noteComes } from '../Helpers/report/matchInsights.js';
import { reportOf } from '../Helpers/report/playerReport.js';
import { canKeepScore } from '../Helpers/reading/scorekeeping.js';
import { readScoring } from '../Helpers/reading/told.js';

export async function createMatch(req, res) {
  if (!req.file) return res.status(400).json({ error: 'Please choose a video first.' });
  const refuse = (error) => {
    fs.rmSync(req.file.path, { force: true });
    return res.status(400).json({ error });
  };

  const account = await getCurrentAccount(req);
  if (!account) return refuse('Please set up your account first.');
  const player = await Player.findOne({ where: { id: req.body.playerId || '', accountId: account.id } });
  if (!player) return refuse('Please choose whose match this is.');
  const { scoring, error } = readScoring(req.body.score);
  if (error) return refuse(error);

  const pickedAt = parseFloat(req.body.pickedAt);
  const match = await Match.create({
    id: req.matchId,
    playerId: player.id,
    title: (req.body.title || '').trim() || path.parse(req.file.originalname).name,
    filename: req.file.originalname,
    videoPath: req.file.path,
    playerSide: req.body.playerSide === 'far' ? 'far' : 'near',
    pickedAt: pickedAt >= 0 ? pickedAt : null,
    analysisSubject: req.body.analysisSubject === 'other' ? 'other' : 'self',
    identityMethod: 'side_selection',
    focusLabel: (req.body.focusLabel || '').trim() || null,
    maxFrames: parseInt(req.body.maxFrames, 10) || null,
    scoring,
  });

  enqueue(match.id, 'perception');
  return res.status(201).json({ id: match.id, title: match.title, status: match.status });
}

export async function listMatches(req, res) {
  const account = await getCurrentAccount(req);
  if (!account) return res.status(404).json({ error: 'Not onboarded yet' });

  const mine = (await Player.findAll({ where: { accountId: account.id }, attributes: ['id'] })).map((player) => player.id);
  const { playerId } = req.query;
  if (playerId && !mine.includes(playerId)) return res.json([]);
  const matches = await Match.findAll({
    where: { playerId: playerId || mine },
    order: [['createdAt', 'DESC']],
    attributes: ['id', 'title', 'status', 'progressPct', 'progressStage', 'error', 'createdAt', 'playerId', 'playerSide', 'analysisSubject', 'focusLabel', 'aiInsightsStatus'],
    include: { model: Player, attributes: ['id', 'name'] },
  });
  return res.json(matches);
}

export async function getMatch(req, res) {
  const { match } = req;
  if (match.status === 'done' && match.stats) {
    if (!match.aiInsights) await match.update({ aiInsights: buildMatchInsightReport(match), aiInsightsStatus: 'local' });
    addMissingNote(match);
  }

  const result = match.toJSON();
  delete result.videoPath;
  result.report = match.status === 'done' ? reportOf(match) : null;
  result.noteComes = noteComes(match); // the coach's note is being written: ask again
  result.canKeepScore = match.status === 'done' && canKeepScore(match); // false: read by an older NetCord
  result.artifacts = artifactUrls(match);
  return res.json(result);
}

export async function deleteMatch(req, res) {
  const { match } = req;
  const videoPath = findVideo(match.videoPath);
  await match.destroy();
  if (videoPath) fs.rmSync(videoPath, { force: true });
  fs.rmSync(path.join(ARTIFACTS_DIR, match.id), { recursive: true, force: true });
  return res.json({ ok: true });
}
