import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, findVideo, readArtifact } from '../Utils/paths.js';
import { Match, Player } from '../Models/index.js';
import { enqueue } from '../Helpers/jobs.js';
import { buildMatchInsightReport } from '../Helpers/matchInsights.js';
import { buildPlayerReport } from '../Helpers/playerReport.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';

function artifactUrl(matchId, name) {
  const file = path.join(ARTIFACTS_DIR, matchId, name);
  return fs.existsSync(file) ? `/artifacts/${matchId}/${name}` : null;
}

const reportFor = (match) =>
  buildPlayerReport(match, readArtifact(match.id, 'shots.json'), readArtifact(match.id, 'points.json'));

export async function createMatch(req, res, next) {
  try {
    if (!req.file) return res.status(400).json({ error: 'Please choose a video first.' });

    const account = await getCurrentAccount(req);
    if (!account) {
      fs.rmSync(req.file.path, { force: true });
      return res.status(400).json({ error: 'Please set up your account first.' });
    }

    const player = await Player.findOne({ where: { id: req.body.playerId || '', accountId: account.id } });
    if (!player) {
      fs.rmSync(req.file.path, { force: true });
      return res.status(400).json({ error: 'Please choose whose match this is.' });
    }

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
    });

    enqueue(match.id, 'perception');
    return res.status(201).json({ id: match.id, title: match.title, status: match.status });
  } catch (error) {
    return next(error);
  }
}

export async function listMatches(req, res, next) {
  try {
    const account = await getCurrentAccount(req);
    if (!account) return res.status(404).json({ error: 'Not onboarded yet' });

    const accountPlayers = await Player.findAll({ where: { accountId: account.id }, attributes: ['id'] });
    const playerIds = accountPlayers.map((player) => player.id);
    const where = req.query.playerId ? { playerId: req.query.playerId } : {};
    if (req.query.playerId && !playerIds.includes(req.query.playerId)) {
      return res.json([]);
    }
    if (!req.query.playerId) where.playerId = playerIds;
    const matches = await Match.findAll({
      where,
      order: [['createdAt', 'DESC']],
      attributes: [
        'id',
        'title',
        'status',
        'progressPct',
        'progressStage',
        'error',
        'createdAt',
        'playerId',
        'playerSide',
        'analysisSubject',
        'focusLabel',
        'aiInsightsStatus',
      ],
      include: { model: Player, attributes: ['id', 'name'] },
    });
    return res.json(matches);
  } catch (error) {
    return next(error);
  }
}

export async function getMatch(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id, {
      include: { model: Player, attributes: ['id', 'name', 'accountId'] },
    });
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    if (!account || match.player?.accountId !== account.id) {
      return res.status(404).json({ error: 'Match not found' });
    }

    if (match.status === 'done' && match.stats && !match.aiInsights) {
      const aiInsights = await buildMatchInsightReport(match);
      await match.update({ aiInsights, aiInsightsStatus: aiInsights.source });
    }

    const result = match.toJSON();
    delete result.videoPath;
    result.report = match.status === 'done' ? reportFor(match) : null;
    result.artifacts = {
      thumb: artifactUrl(match.id, 'thumb.jpg'),
      frame: artifactUrl(match.id, 'frame.jpg'),
      heatmap: artifactUrl(match.id, 'heatmap.png'),
      movementTrail: artifactUrl(match.id, 'movement_trail.png'),
      overlayVideo: artifactUrl(match.id, 'overlay.mp4'),
      sourceVideo: artifactUrl(match.id, 'source.mp4'),
      live: artifactUrl(match.id, 'live.json'),
      positions: artifactUrl(match.id, 'positions.json'),
      shots: artifactUrl(match.id, 'shots.json'),
      shuttle: artifactUrl(match.id, 'shuttle.json'),
      points: artifactUrl(match.id, 'points.json'),
      cornersAuto: artifactUrl(match.id, 'corners_auto.json'),
      brain: artifactUrl(match.id, 'brain.json'),
    };

    return res.json(result);
  } catch (error) {
    return next(error);
  }
}

export async function getMatchFrame(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const dir = path.join(ARTIFACTS_DIR, match.id);
    fs.mkdirSync(dir, { recursive: true });
    const framePath = path.join(dir, 'frame.jpg');

    if (!fs.existsSync(framePath)) {
      const seekSeconds = Math.max(1, Math.round((match.meta?.duration_sec || 10) * 0.3));
      await new Promise((resolve, reject) => {
        execFile(
          'ffmpeg',
          [
            '-y',
            '-ss',
            String(seekSeconds),
            '-i',
            findVideo(match.videoPath) || match.videoPath,
            '-frames:v',
            '1',
            '-vf',
            "scale='min(1920,iw)':-2",
            '-q:v',
            '3',
            framePath,
          ],
          (err) => (err ? reject(err) : resolve())
        );
      }).catch(() => { });
    }

    if (!fs.existsSync(framePath)) return res.status(500).json({ error: 'Frame extraction failed' });
    return res.sendFile(framePath);
  } catch (error) {
    return next(error);
  }
}

export async function saveCalibration(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const corners = req.body?.corners;
    const valid =
      Array.isArray(corners) &&
      corners.length === 4 &&
      corners.every((corner) =>
        Array.isArray(corner) && corner.length === 2 && corner.every((value) => value >= -3 && value <= 4)
      );

    if (!valid) {
      // each corner as a share of the picture; -3 to 4 allows corners outside it
      return res.status(400).json({ error: 'Please mark all four corners of the court.' });
    }

    const dir = path.join(ARTIFACTS_DIR, match.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'corners.json'), JSON.stringify({ corners }, null, 2));

    const perceptionDone = fs.existsSync(path.join(dir, 'tracking.json'));
    if (perceptionDone) {
      await match.update({ status: 'analyzing', progressPct: 0, error: null });
      enqueue(match.id, 'analyze');
    }

    return res.json({ ok: true, queued: perceptionDone });
  } catch (error) {
    return next(error);
  }
}

// Re-run the whole pipeline (perception + automatic court detection, then
// analysis) - for a match that is waiting for manual calibration or failed,
// or after the pipeline improved. Manual corners are kept unless the caller
// asks for automatic detection again.
export async function reprocessMatch(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });
    if (['queued', 'processing', 'analyzing'].includes(match.status)) {
      return res.status(409).json({ error: 'This match is already being read. Please wait until it is ready.' });
    }

    const dir = path.join(ARTIFACTS_DIR, match.id);
    // analyzeOnly: perception outputs (pose, shuttle) are kept and only the
    // analysis runs again - for pipeline improvements that are analysis-side.
    const canAnalyzeOnly =
      req.body?.analyzeOnly === true &&
      fs.existsSync(path.join(dir, 'tracking.json')) &&
      fs.existsSync(path.join(dir, 'corners.json'));
    if (canAnalyzeOnly) {
      await match.update({ status: 'analyzing', progressPct: 0, progressStage: null, error: null });
      enqueue(match.id, 'analyze');
      return res.json({ ok: true, stage: 'analyze' });
    }
    if (req.body?.autoCalibrate !== false) {
      for (const name of ['corners.json', 'corners_auto.json']) {
        const file = path.join(dir, name);
        if (fs.existsSync(file)) fs.unlinkSync(file);
      }
    }
    await match.update({ status: 'queued', progressPct: 0, progressStage: null, error: null });
    enqueue(match.id, 'perception');
    return res.json({ ok: true, stage: 'perception' });
  } catch (error) {
    return next(error);
  }
}

export async function correctRallyWinner(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const rallyId = String(parseInt(req.params.rallyId, 10));
    const winner = req.body?.winner ?? null;
    if (winner !== null && !['near', 'far'].includes(winner)) {
      return res.status(400).json({ error: 'winner must be "near", "far", or null to clear' });
    }

    const pointsFile = path.join(ARTIFACTS_DIR, match.id, 'points.json');
    if (!fs.existsSync(pointsFile)) return res.status(400).json({ error: 'No point data for this match yet' });
    const points = JSON.parse(fs.readFileSync(pointsFile, 'utf8'));

    const corrections = { ...(match.pointCorrections || {}) };
    if (winner === null) delete corrections[rallyId];
    else corrections[rallyId] = winner;

    // Effective summary = auto attribution overlaid with operator corrections.
    const summary = { near: 0, far: 0, unknown: 0 };
    for (const p of points.points) {
      const effective = corrections[String(p.rallyId)] ?? p.winner;
      summary[effective || 'unknown'] += 1;
    }

    await match.update({
      pointCorrections: corrections,
      stats: { ...match.stats, pointSummary: summary, pointSummaryCorrected: Object.keys(corrections).length > 0 },
    });

    return res.json({ ok: true, pointCorrections: corrections, pointSummary: summary, report: reportFor(match) });
  } catch (error) {
    return next(error);
  }
}

// Labels the classifier emits (v2) plus legacy rule-engine labels, so old
// matches stay correctable.
const STROKE_LABELS = [
  'short serve', 'long serve', 'flick serve',
  'smash', 'half smash', 'drop', 'clear', 'rear attack',
  'net shot', 'dribble', 'cross net', 'block', 'cross convert',
  'lift', 'flat lift', 'push', 'attacking push', 'tap', 'drive', 'mid shot', 'unclear',
];

export async function correctShotStroke(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const key = `${parseInt(req.params.rallyId, 10)}:${parseInt(req.params.shotIdx, 10)}`;
    const stroke = req.body?.stroke ?? null;
    if (stroke !== null && !STROKE_LABELS.includes(stroke)) {
      return res.status(400).json({ error: `stroke must be one of: ${STROKE_LABELS.join(', ')} (or null to clear)` });
    }

    const corrections = { ...(match.strokeCorrections || {}) };
    if (stroke === null) delete corrections[key];
    else corrections[key] = stroke;
    await match.update({ strokeCorrections: corrections });

    // Mirror to the artifacts dir so the Python classifier trainer can read
    // labels without a database connection.
    const dir = path.join(ARTIFACTS_DIR, match.id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'stroke_corrections.json'), JSON.stringify(corrections, null, 2));

    return res.json({ ok: true, strokeCorrections: corrections });
  } catch (error) {
    return next(error);
  }
}

export async function getPositions(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const file = path.join(ARTIFACTS_DIR, req.params.id, 'positions.json');
    if (!fs.existsSync(file)) return res.status(404).json({ error: 'Positions not ready' });
    return res.sendFile(file);
  } catch (error) {
    return next(error);
  }
}

export async function deleteMatch(req, res, next) {
  try {
    const match = await Match.findByPk(req.params.id);
    if (!match) return res.status(404).json({ error: 'Match not found' });
    const account = await getCurrentAccount(req);
    const player = await Player.findOne({ where: { id: match.playerId, accountId: account?.id || '' } });
    if (!player) return res.status(404).json({ error: 'Match not found' });

    const videoPath = findVideo(match.videoPath);
    await match.destroy();
    if (videoPath) fs.rmSync(videoPath, { force: true });
    fs.rmSync(path.join(ARTIFACTS_DIR, req.params.id), { recursive: true, force: true });

    return res.json({ ok: true });
  } catch (error) {
    return next(error);
  }
}
