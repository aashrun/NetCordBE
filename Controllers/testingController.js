import { execFile } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, DATA_DIR, ML_DIR, PYTHON_BIN } from '../Utils/paths.js';
import { Match, Player } from '../Models/index.js';
import { getCurrentAccount } from '../Helpers/accountScope.js';

const EVALUATOR = path.join(ML_DIR, 'scripts', 'eval', 'eval_pipeline.py');
const TESTING_DIR = path.join(DATA_DIR, 'testing');

const LAB_STAGES = {
  1: {
    slug: 'video-intake',
    title: 'Video intake and reference frame',
    inputs: ['video', 'meta.json', 'frame.jpg', 'thumb.jpg'],
    productionTargets: ['NetCordBE/Helpers/uploads.js', 'NetCordML/run.py:read_video_meta', 'NetCordML/run.py:grab_frame'],
  },
  2: {
    slug: 'court-lines',
    title: 'Court line detection and calibration',
    inputs: ['frame.jpg', 'thumb.jpg', 'corners.json', 'corners_auto.json', 'court.json'],
    productionTargets: ['NetCordML/services/court_detect.py', 'NetCordML/services/court_geometry.py'],
  },
  3: {
    slug: 'player-pose',
    title: 'Player pose detection',
    inputs: ['video', 'meta.json'],
    productionTargets: ['NetCordML/run.py:run_perception_stage (pose block)'],
  },
  4: {
    slug: 'shuttle-tracking',
    title: 'Shuttle detection and tracking',
    inputs: ['video', 'meta.json', 'shuttle.json'],
    productionTargets: ['NetCordML/services/shuttle_tracknet.py', 'NetCordML/services/shuttle_track.py'],
  },
  5: {
    slug: 'player-identity',
    title: 'Player identity and filtering',
    inputs: ['tracks_raw.json.gz', 'track_colors.json', 'court.json', 'meta.json', 'tracking.json', 'positions.json'],
    productionTargets: ['NetCordML/run.py:select_players_by_court'],
  },
  6: {
    slug: 'rally-boundaries',
    title: 'Rally start and end detection',
    inputs: ['positions.json', 'meta.json', 'shots.json'],
    productionTargets: ['NetCordML/services/rally_engine.py:segment_rallies'],
  },
  7: {
    slug: 'stroke-detection',
    title: 'Hit, stroke, and point detection',
    inputs: ['shuttle.json', 'tracking.json', 'positions.json', 'court.json', 'meta.json', 'shots.json', 'points.json'],
    productionTargets: ['NetCordML/services/rally_engine.py:detect_hits', 'NetCordML/services/rally_engine.py:build_shots', 'NetCordML/services/rally_engine.py:attribute_points'],
  },
  8: {
    slug: 'strategy-summaries',
    title: 'Strategy and rally summaries',
    inputs: ['shots.json', 'points.json', 'stats.json', 'stroke_corrections.json'],
    productionTargets: ['NetCordBE/Helpers/matchInsights.js'],
  },
  9: {
    slug: 'metrics-reveal',
    title: 'Metrics and final reveal',
    inputs: ['positions.json', 'stats.json', 'heatmap.png', 'movement_trail.png', 'overlay.mp4', 'source.mp4', 'shots.json', 'points.json'],
    productionTargets: ['NetCordML/services/match_stats.py', 'NetCordML/services/court_plot.py', 'NetCordFE/src/pages/MatchDetail.jsx', 'NetCordFE/src/pages/PlayerProgress.jsx'],
  },
};

function testingEnabled() {
  return process.env.NODE_ENV !== 'production' || process.env.TESTING_CONSOLE_ENABLED === 'true';
}

async function ownedMatch(req) {
  const match = await Match.findByPk(req.params.id, {
    include: { model: Player, attributes: ['id', 'accountId'] },
  });
  const account = await getCurrentAccount(req);
  if (!match || !account || match.player?.accountId !== account.id) return null;
  return match;
}

function writeCandidate(workspace, stage) {
  const candidate = `"""Temporary NetCord lab candidate for stage ${stage.id}: ${stage.title}.

Production never imports this file. Implement and iterate here, then port the
approved behavior into the production targets listed in manifest.json.
"""


def run(context):
    """Read context.input_dir and write isolated artifacts to context.output_dir."""
    return {
        "status": "workspace_ready",
        "message": "Implement the isolated candidate in this file before running accuracy trials.",
    }
`;
  fs.writeFileSync(path.join(workspace, 'candidate.py'), candidate);
}

function writeWorkspaceReadme(workspace, stage) {
  const body = `# Stage ${stage.id}: ${stage.title}\n\nThis workspace is isolated from the production pipeline.\n\n## Loop\n\n1. Treat \`inputs/\` as frozen fixtures.\n2. Make experimental changes only in \`candidate.py\`.\n3. Run with \`NetCordML/venv/bin/python NetCordML/lab/run_candidate.py --workspace ${workspace}\`.\n4. Write generated artifacts only to \`outputs/\`.\n5. Record accuracy and footage notes in \`review.md\`.\n6. Promote by porting the approved implementation to the targets in \`manifest.json\`; never import this candidate from production.\n`;
  fs.writeFileSync(path.join(workspace, 'README.md'), body);
  fs.writeFileSync(path.join(workspace, 'review.md'), '# Review\n\n## Accuracy\n\n## Failure cases\n\n## Promotion decision\n');
}

function snapshotInputs(match, workspace, stage) {
  const inputDir = path.join(workspace, 'inputs');
  const artifactDir = path.join(ARTIFACTS_DIR, match.id);
  const present = [];
  const missing = [];

  for (const name of stage.inputs) {
    if (name === 'video') {
      if (fs.existsSync(match.videoPath)) {
        const target = path.join(inputDir, `source${path.extname(match.videoPath) || '.mp4'}`);
        fs.symlinkSync(match.videoPath, target);
        present.push(path.basename(target));
      } else {
        missing.push('video');
      }
      continue;
    }

    const source = path.join(artifactDir, name);
    if (!fs.existsSync(source)) {
      missing.push(name);
      continue;
    }
    fs.copyFileSync(source, path.join(inputDir, name));
    present.push(name);
  }

  return { present, missing };
}

function evaluateArtifacts(matchId, step) {
  const args = [EVALUATOR, '--match', matchId, '--json'];
  if (step) args.push('--step', String(step));

  return new Promise((resolve, reject) => {
    execFile(
      PYTHON_BIN,
      args,
      { cwd: ML_DIR, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        try {
          resolve(JSON.parse(stdout.trim()));
        } catch {
          const detail = stderr.trim() || error?.message || 'Evaluator returned no scorecard';
          reject(new Error(detail));
        }
      }
    );
  });
}

function coachResult(match) {
  const insights = match.aiInsights || null;
  const priorities = insights?.coach?.priorities || [];
  const citedPriorities = priorities.filter((item) => /rally\s+\d+/i.test(item)).length;
  const guardedPatterns = (insights?.weaknesses || []).filter(
    (item) => item.metric === 'losing_pattern'
  ).length;

  return {
    step: 8,
    name: 'Coach insights',
    status: insights ? 'pass' : 'fail',
    metrics: {
      source: insights?.source || 'none',
      has_coach: Boolean(insights?.coach),
      weakness_count: insights?.weaknesses?.length || 0,
      rally_count: insights?.rallies?.count || 0,
      rally_citations: citedPriorities,
      guarded_losing_patterns: guardedPatterns,
    },
    notes: insights
      ? 'Insights exist. Human review should confirm every tactical claim is supported by the cited rallies.'
      : 'No insight report has been generated for this match.',
  };
}

export async function evaluateMatchPipeline(req, res, next) {
  try {
    if (!testingEnabled()) return res.status(404).json({ error: 'Testing console is disabled.' });
    const step = req.body?.step == null ? null : Number(req.body.step);
    if (step !== null && (!Number.isInteger(step) || step < 1 || step > 9)) {
      return res.status(400).json({ error: 'step must be an integer from 1 to 9' });
    }

    if (!fs.existsSync(PYTHON_BIN) || !fs.existsSync(EVALUATOR)) {
      return res.status(503).json({ error: 'The local ML evaluator is not available.' });
    }

    const match = await ownedMatch(req);
    if (!match) {
      return res.status(404).json({ error: 'Match not found' });
    }

    const artifacts = path.join(ARTIFACTS_DIR, match.id);
    if (!fs.existsSync(artifacts)) {
      return res.status(409).json({ error: 'This match does not have an artifact folder yet.' });
    }

    const scorecard = await evaluateArtifacts(match.id, step);
    scorecard.results = scorecard.results.map((result) => {
      if (result.step === 1) {
        return {
          ...result,
          metrics: { match_row: true, status: match.status, ...result.metrics },
        };
      }
      return result.step === 8 ? coachResult(match) : result;
    });

    if (step === 8 && scorecard.results.length === 0) {
      scorecard.results = [coachResult(match)];
    }

    return res.json(scorecard);
  } catch (error) {
    return next(error);
  }
}

export async function createTestingWorkspace(req, res, next) {
  try {
    if (!testingEnabled()) return res.status(404).json({ error: 'Testing console is disabled.' });
    const stageId = Number(req.body?.stage);
    const stage = LAB_STAGES[stageId];
    if (!stage) return res.status(400).json({ error: 'stage must be an integer from 1 to 9' });

    const match = await ownedMatch(req);
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const experimentId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${crypto.randomUUID().slice(0, 8)}`;
    const stageFolder = `stage-${String(stageId).padStart(2, '0')}-${stage.slug}`;
    const workspace = path.join(TESTING_DIR, match.id, stageFolder, experimentId);
    fs.mkdirSync(path.join(workspace, 'inputs'), { recursive: true });
    fs.mkdirSync(path.join(workspace, 'outputs'), { recursive: true });

    const inputs = snapshotInputs(match, workspace, { ...stage, id: stageId });
    const manifest = {
      version: 1,
      experimentId,
      matchId: match.id,
      matchTitle: match.title,
      stage: stageId,
      slug: stage.slug,
      title: stage.title,
      status: 'draft',
      createdAt: new Date().toISOString(),
      inputs,
      productionTargets: stage.productionTargets,
      promotionRule: 'Port approved behavior into production and run the full regression set. Production must never import candidate.py.',
    };

    fs.writeFileSync(path.join(workspace, 'manifest.json'), JSON.stringify(manifest, null, 2));
    writeCandidate(workspace, { ...stage, id: stageId });
    writeWorkspaceReadme(workspace, { ...stage, id: stageId });

    return res.status(201).json({
      ...manifest,
      workspace: path.relative(path.resolve(DATA_DIR, '..'), workspace),
      candidate: path.relative(path.resolve(DATA_DIR, '..'), path.join(workspace, 'candidate.py')),
    });
  } catch (error) {
    return next(error);
  }
}

export async function listTestingWorkspaces(req, res, next) {
  try {
    if (!testingEnabled()) return res.status(404).json({ error: 'Testing console is disabled.' });
    const stageId = Number(req.query.stage);
    const stage = LAB_STAGES[stageId];
    if (!stage) return res.status(400).json({ error: 'stage must be an integer from 1 to 9' });

    const match = await ownedMatch(req);
    if (!match) return res.status(404).json({ error: 'Match not found' });

    const stageFolder = `stage-${String(stageId).padStart(2, '0')}-${stage.slug}`;
    const root = path.join(TESTING_DIR, match.id, stageFolder);
    const workspaces = fs.existsSync(root)
      ? fs.readdirSync(root, { withFileTypes: true })
          .filter((entry) => entry.isDirectory())
          .map((entry) => {
            try {
              const manifest = JSON.parse(fs.readFileSync(path.join(root, entry.name, 'manifest.json'), 'utf8'));
              return { ...manifest, workspace: path.relative(path.resolve(DATA_DIR, '..'), path.join(root, entry.name)) };
            } catch {
              return null;
            }
          })
          .filter(Boolean)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      : [];

    return res.json(workspaces);
  } catch (error) {
    return next(error);
  }
}
