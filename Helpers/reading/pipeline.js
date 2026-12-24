// Runs one stage of the video reader (NetCordML/run.py) and passes on what it says while it works.
//
//   perception   look at the video: people, shuttle, court      (long)
//   analyze      work out the match                             (minutes)
//   score        only the score and what follows from it, after somebody put something right   (seconds)
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ARTIFACTS_DIR, ML_DIR, PYTHON_BIN, findVideo } from '../../Utils/paths.js';

export const readerIsSetUp = () => fs.existsSync(PYTHON_BIN);

function parsed(line, word) {
  try {
    return JSON.parse(line.slice(word.length));
  } catch {
    return null; // not one of ours: ignored
  }
}

function argumentsFor(match, stage) {
  const args = ['run.py', '--input', findVideo(match.videoPath) || match.videoPath, '--output-dir', path.join(ARTIFACTS_DIR, match.id), '--stage', stage];
  if (match.maxFrames) args.push('--max-frames', String(match.maxFrames));
  if (stage !== 'perception' && ['near', 'far'].includes(match.playerSide)) args.push('--focus-side', match.playerSide);
  if (stage !== 'perception' && match.pickedAt != null) args.push('--focus-at', String(match.pickedAt));
  return args;
}

// Resolves to { ok, problem, log }. problem: { message, fix } - something the person can put right,
// in words for them; log: the last lines of the technical story.
export function runPipeline(match, stage, onProgress = () => {}) {
  const args = argumentsFor(match, stage);
  console.log(`[${match.id}/${stage}] ${PYTHON_BIN} ${args.join(' ')}`);
  return new Promise((resolve) => {
    const child = spawn(PYTHON_BIN, args, { cwd: ML_DIR });
    let log = '';
    let problem = null;
    let rest = '';

    child.stdout.on('data', (buffer) => {
      const lines = (rest + buffer.toString()).split('\n');
      rest = lines.pop();
      for (const line of lines) {
        if (line.startsWith('PROBLEM ')) problem = parsed(line, 'PROBLEM ') || problem;
        const progress = line.startsWith('PROGRESS ') && parsed(line, 'PROGRESS ');
        if (progress) onProgress(progress);
      }
    });
    child.stderr.on('data', (buffer) => {
      log = (log + buffer.toString()).slice(-2000);
    });
    child.on('close', (code) => resolve({ ok: code === 0, problem, log }));
    child.on('error', (error) => resolve({ ok: false, problem: null, log: `could not start: ${error.message}` }));
  });
}
