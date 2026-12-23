import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { ARTIFACTS_DIR, ML_DIR, PYTHON_BIN, findVideo } from '../Utils/paths.js';
import { Match, Op } from '../Models/index.js';
import { buildMatchInsightReport } from './matchInsights.js';
import { carryOver } from './corrections.js';

const queue = [];
let running = false;

const UNKNOWN_PROBLEM = 'Something went wrong while reading this video. Press "Try again". If it happens a second time, the video itself needs a closer look.';

export function enqueue(matchId, stage) {
  queue.push({ matchId, stage });
  pump();
}

export async function recoverOnBoot() {
  const stuck = await Match.findAll({
    where: { status: { [Op.in]: ['queued', 'processing', 'analyzing'] } },
  });

  for (const match of stuck) {
    const stage = match.status === 'analyzing' ? 'analyze' : 'perception';
    await match.update({ status: stage === 'analyze' ? 'analyzing' : 'queued', progressPct: 0 });
    queue.push({ matchId: match.id, stage });
  }

  pump();
}

function pump() {
  if (running || queue.length === 0) return;

  const job = queue.shift();
  running = true;
  runStage(job).finally(() => {
    running = false;
    pump();
  });
}

async function runStage({ matchId, stage }) {
  const match = await Match.findByPk(matchId);
  if (!match) return;

  if (!fs.existsSync(PYTHON_BIN)) {
    await match.update({ status: 'failed', error: 'The video reader is not set up on this computer (NetCordML/README, "Setup").' });
    return;
  }

  const videoPath = findVideo(match.videoPath);
  if (!videoPath) {
    await match.update({ status: 'failed', error: 'The video file of this match is gone. Please upload it again.' });
    return;
  }
  if (videoPath !== match.videoPath) await match.update({ videoPath });

  const outDir = path.join(ARTIFACTS_DIR, matchId);
  fs.mkdirSync(outDir, { recursive: true });
  const readJson = (name) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(outDir, name), 'utf8'));
    } catch {
      return null;
    }
  };
  const shotsBefore = stage === 'analyze' ? readJson('shots.json') : null;

  const args = ['run.py', '--input', videoPath, '--output-dir', outDir, '--stage', stage];
  if (match.maxFrames) args.push('--max-frames', String(match.maxFrames));
  if (stage === 'analyze' && ['near', 'far'].includes(match.playerSide)) args.push('--focus-side', match.playerSide);
  if (stage === 'analyze' && match.pickedAt != null) args.push('--focus-at', String(match.pickedAt));

  console.log(`[job ${matchId}/${stage}] ${PYTHON_BIN} ${args.join(' ')}`);
  await match.update({
    status: stage === 'analyze' ? 'analyzing' : 'processing',
    progressPct: 0,
    progressStage: 'starting',
    progressDetail: '',
    error: null,
  });

  await new Promise((resolve) => {
    const child = spawn(PYTHON_BIN, args, { cwd: ML_DIR });
    let stderrTail = '';
    let problem = null; // { message, fix }: something the person can fix, in words for them
    let rest = '';

    child.stdout.on('data', (buf) => {
      const lines = (rest + buf.toString()).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (line.startsWith('PROBLEM ')) {
          try {
            problem = JSON.parse(line.slice(8));
          } catch {
            // Falls back to the general message below.
          }
          continue;
        }
        if (!line.startsWith('PROGRESS ')) continue;
        try {
          const progress = JSON.parse(line.slice(9));
          Match.update(
            {
              progressPct: progress.pct,
              progressStage: progress.stage,
              progressDetail: progress.detail || '',
            },
            { where: { id: matchId } }
          ).catch(() => {});
        } catch {
          // Ignore malformed progress lines from the Python runner.
        }
      }
    });

    child.stderr.on('data', (buf) => {
      stderrTail = (stderrTail + buf.toString()).slice(-2000);
    });

    child.on('close', async (code) => {
      const freshMatch = await Match.findByPk(matchId);
      if (!freshMatch) return resolve();

      if (code !== 0) {
        // The person sees a sentence; the technical story goes to the log.
        console.error(`[job ${matchId}/${stage}] failed (${code})\n${stderrTail}`);
        fs.writeFileSync(path.join(outDir, 'error.log'), stderrTail);
        const markAgain = problem?.fix === 'corners';
        if (markAgain) fs.rmSync(path.join(outDir, 'corners.json'), { force: true });
        await freshMatch.update({
          status: markAgain ? 'awaiting_calibration' : 'failed',
          error: problem?.message || UNKNOWN_PROBLEM,
        });
        return resolve();
      }

      if (stage === 'perception') {
        const hasCorners = fs.existsSync(path.join(outDir, 'corners.json'));
        await freshMatch.update({
          meta: readJson('meta.json'),
          status: hasCorners ? 'analyzing' : 'awaiting_calibration',
          progressPct: hasCorners ? 0 : 100,
        });
        if (hasCorners) enqueue(matchId, 'analyze');
        console.log(`[job ${matchId}/perception] done${hasCorners ? ', analyze queued' : ' -> awaiting calibration'}`);
      } else {
        const court = readJson('court.json');
        const stats = readJson('stats.json');
        const corrections = carryOver(freshMatch, shotsBefore, readJson('shots.json'));
        if (Object.keys(freshMatch.strokeCorrections || {}).length) {
          fs.writeFileSync(path.join(outDir, 'stroke_corrections.json'), JSON.stringify(corrections.strokeCorrections, null, 2));
        }
        const insightMatch = {
          ...freshMatch.toJSON(),
          ...corrections,
          status: 'done',
          progressPct: 100,
          progressStage: 'done',
          court,
          stats,
        };
        const aiInsights = await buildMatchInsightReport(insightMatch);

        await freshMatch.update({
          status: 'done',
          progressPct: 100,
          progressStage: 'done',
          court,
          stats,
          ...corrections,
          aiInsights,
          aiInsightsStatus: aiInsights.source,
        });
        console.log(`[job ${matchId}/analyze] done`);
      }

      resolve();
    });

    child.on('error', async (err) => {
      console.error(`[job ${matchId}/${stage}] could not start: ${err.message}`);
      await match.update({ status: 'failed', error: UNKNOWN_PROBLEM });
      resolve();
    });
  });
}
