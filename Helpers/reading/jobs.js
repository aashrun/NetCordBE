// The queue: one video at a time goes through the reader, first "perception", then "analyze".
import { Match, Op } from '../../Models/index.js';
import { findVideo } from '../../Utils/paths.js';
import { carryOver } from './corrections.js';
import { hasFile, readFile, removeFiles, writeFile } from './matchFiles.js';
import { addCoachNote, buildMatchInsightReport } from '../report/matchInsights.js';
import { readerIsSetUp, runPipeline } from './pipeline.js';
import { canKeepScore, keepScore } from './scorekeeping.js';
import { saidSomethingAboutRallies, toldFor } from './told.js';

const queue = [];
let running = false;

const UNKNOWN_PROBLEM = 'Something went wrong while reading this video. Press "Try again". If it happens a second time, the video itself needs a closer look.';

// Whatever has been looked at is worked out first: one report after the other gets ready, and not all of them at the end.
function add(matchId, stage) {
  const at = stage === 'analyze' ? queue.findLastIndex((job) => job.stage === 'analyze') + 1 : queue.length;
  queue.splice(at, 0, { matchId, stage });
}

export function enqueue(matchId, stage) {
  add(matchId, stage);
  pump();
}

export const AT_WORK = ['queued', 'processing', 'analyzing']; // a match in one of these states is being read, or waits for its turn

export async function recoverOnBoot() {
  const stuck = await Match.findAll({
    where: { status: { [Op.in]: AT_WORK } },
  });

  for (const match of stuck) {
    const stage = match.status === 'analyzing' ? 'analyze' : 'perception';
    await match.update({ status: stage === 'analyze' ? 'analyzing' : 'queued', progressPct: 0 });
    add(match.id, stage);
  }

  pump();
}

function pump() {
  if (running || queue.length === 0) return;

  const job = queue.shift();
  running = true;
  runStage(job)
    .catch((error) => console.error(`[${job.matchId}/${job.stage}] ${error.stack || error}`))
    .finally(() => {
      running = false;
      pump();
    });
}

const fail = (match, error) => match.update({ status: 'failed', error });

async function runStage({ matchId, stage }) {
  const match = await Match.findByPk(matchId);
  if (!match) return;
  if (!readerIsSetUp()) return void (await fail(match, 'The video reader is not set up on this computer (NetCordML/README, "Setup").'));

  const videoPath = findVideo(match.videoPath);
  if (!videoPath) return void (await fail(match, 'The video file of this match is gone. Please upload it again.'));
  await match.update({
    videoPath,
    status: stage === 'analyze' ? 'analyzing' : 'processing',
    progressPct: 0,
    progressStage: 'starting',
    progressDetail: '',
    error: null,
  });

  const before = stage === 'analyze' ? readFile(match, 'shots.json') : null;
  // what was said about single rallies follows when their new numbers are known (finishAnalysis)
  if (stage === 'analyze') writeFile(match, 'told.json', toldFor(match, { aboutRallies: false }));

  const { ok, problem, log } = await runPipeline(match, stage, (p) => {
    Match.update({ progressPct: p.pct, progressStage: p.stage, progressDetail: p.detail || '' }, { where: { id: matchId } }).catch(() => {});
  });

  const fresh = await Match.findByPk(matchId);
  if (!fresh) return; // deleted meanwhile
  if (!ok) {
    // The person sees a sentence; the technical story goes to the log.
    console.error(`[${matchId}/${stage}] failed\n${log}`);
    writeFile(match, 'error.log', log);
    const markAgain = problem?.fix === 'corners';
    if (markAgain) removeFiles(match, 'corners.json');
    await fresh.update({ status: markAgain ? 'awaiting_calibration' : 'failed', error: problem?.message || UNKNOWN_PROBLEM });
    return;
  }
  if (stage === 'perception') await finishPerception(fresh);
  else await finishAnalysis(fresh, before);
  console.log(`[${matchId}/${stage}] done`);
}

async function finishPerception(match) {
  const courtKnown = hasFile(match, 'corners.json');
  await match.update({
    meta: readFile(match, 'meta.json'),
    status: courtKnown ? 'analyzing' : 'awaiting_calibration',
    progressPct: courtKnown ? 0 : 100,
  });
  if (courtKnown) enqueue(match.id, 'analyze');
}

async function finishAnalysis(match, before) {
  const corrections = carryOver(match, before, readFile(match, 'shots.json'));
  await match.update({ ...corrections, court: readFile(match, 'court.json'), stats: readFile(match, 'stats.json') });
  if (saidSomethingAboutRallies(match) && canKeepScore(match)) await keepScore(match);

  await match.update({ status: 'done', progressPct: 100, progressStage: 'done', aiInsights: buildMatchInsightReport(match), aiInsightsStatus: 'local' });
  addCoachNote(match);
}
