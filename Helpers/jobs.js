import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { ARTIFACTS_DIR, ML_DIR, PYTHON_BIN } from '../Utils/paths.js';
import { Match, Op } from '../Models/index.js';
import { buildMatchInsightReport } from './matchInsights.js';

const queue = [];
let running = false;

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
    await match.update({ status: 'failed', error: 'Python env missing in NetCordML (see README)' });
    return;
  }

  const outDir = path.join(ARTIFACTS_DIR, matchId);
  fs.mkdirSync(outDir, { recursive: true });

  const args = ['run.py', '--input', match.videoPath, '--output-dir', outDir, '--stage', stage];
  if (match.maxFrames) args.push('--max-frames', String(match.maxFrames));
  if (stage === 'analyze' && ['near', 'far'].includes(match.playerSide)) args.push('--focus-side', match.playerSide);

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

    child.stdout.on('data', (buf) => {
      for (const line of buf.toString().split('\n')) {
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
        await freshMatch.update({
          status: 'failed',
          error: `pipeline ${stage} exited ${code}: ${stderrTail.slice(-600)}`,
        });
        console.error(`[job ${matchId}/${stage}] failed (${code})`);
        return resolve();
      }

      const readJson = (name) => {
        try {
          return JSON.parse(fs.readFileSync(path.join(outDir, name), 'utf8'));
        } catch {
          return null;
        }
      };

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
        const insightMatch = {
          ...freshMatch.toJSON(),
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
          aiInsights,
          aiInsightsStatus: aiInsights.source,
        });
        console.log(`[job ${matchId}/analyze] done`);
      }

      resolve();
    });

    child.on('error', async (err) => {
      await match.update({ status: 'failed', error: `spawn error: ${err.message}` });
      resolve();
    });
  });
}
