// The two Python programs behind the Lab: one runs a candidate in its workspace, the other one grades the files of a match.
import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ML_DIR, PYTHON_BIN } from '../../Utils/paths.js';

const EVALUATOR = path.join(ML_DIR, 'scripts', 'eval', 'eval_pipeline.py');
const CANDIDATE_RUNNER = path.join(ML_DIR, 'lab', 'run_candidate.py');
const MINUTE = 60_000;
const MB = 1024 * 1024;

export const canRunCandidates = () => fs.existsSync(PYTHON_BIN) && fs.existsSync(CANDIDATE_RUNNER);
export const canEvaluate = () => fs.existsSync(PYTHON_BIN) && fs.existsSync(EVALUATOR);

// { error, stdout, stderr }: a program that ends with an error can still have said something
const run = (args, options) => new Promise((resolve) => {
  execFile(PYTHON_BIN, args, options, (error, stdout, stderr) => resolve({ error, stdout: stdout.trim(), stderr: stderr.trim() }));
});

export async function runCandidate(workspace) {
  const { error, stdout, stderr } = await run([CANDIDATE_RUNNER, '--workspace', workspace], { cwd: path.resolve(ML_DIR, '..'), timeout: 10 * MINUTE, maxBuffer: 8 * MB });
  if (error) throw new Error(stderr || stdout || error.message);
}

// step: 1 to 9, or null for all of them
export async function evaluate(matchId, step) {
  const args = [EVALUATOR, '--match', matchId, '--json', ...(step ? ['--step', String(step)] : [])];
  const { error, stdout, stderr } = await run(args, { cwd: ML_DIR, timeout: 2 * MINUTE, maxBuffer: 4 * MB });
  try {
    return JSON.parse(stdout);
  } catch {
    throw new Error(stderr || error?.message || 'Evaluator returned no scorecard');
  }
}
