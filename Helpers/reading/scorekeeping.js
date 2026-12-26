// A match worked out once more after somebody put a score, a winner or a stroke right. The video is not
// looked at again: it takes seconds, so the person can wait for the new report.
import { hasFile, readFile, writeFile } from './matchFiles.js';
import { runPipeline } from './pipeline.js';
import { toldFor } from './told.js';

const NEEDED = ['rallies.json', 'first_look.json', 'ends.json', 'positions.json', 'stats.json'];
const FAILED = 'That could not be worked out. Please try again.';
const lines = new Map(); // match id -> { now, next }: the run that works, and the one that waits for it
const pens = new Map(); // match id -> what is being written down

export const canKeepScore = (match) => NEEDED.every((name) => hasFile(match, name));

// What somebody said is added to what the database holds at that moment, one after the other: two people can put the same
// match right at once. said: match -> the fields that change, or { error }. -> { change, before } or { error }
export function writeDown(match, said) {
  const mine = (pens.get(match.id) || Promise.resolve()).then(async () => {
    await match.reload();
    const { error, ...change } = said(match);
    if (error) return { error };
    const before = Object.fromEntries(Object.keys(change).map((field) => [field, match[field]]));
    await match.update(change);
    return { change, before };
  });
  const quiet = mine.catch(() => {}).finally(() => { if (pens.get(match.id) === quiet) pens.delete(match.id); });
  pens.set(match.id, quiet);
  return mine;
}

async function workOut(match) {
  await match.reload(); // with everything that was said while it waited
  writeFile(match, 'told.json', toldFor(match));
  const { ok, problem, log } = await runPipeline(match, 'score');
  if (!ok) {
    console.error(`[${match.id}/score] failed\n${log}`);
    return { error: problem?.message || FAILED };
  }
  const stats = readFile(match, 'stats.json');
  await match.update({ stats });
  return { stats };
}

// One after the other for each match: two runs must not write the same files at once. Whoever comes while one run works
// and another one waits already joins the one that waits.
export function keepScore(match) {
  const line = lines.get(match.id) || {};
  lines.set(match.id, line);
  if (line.next) return line.next;
  const run = (line.now || Promise.resolve()).then(() => {
    line.now = run;
    line.next = null;
    return workOut(match);
  }).catch((error) => {
    console.error(`[${match.id}/score] ${error.stack || error}`);
    return { error: FAILED };
  }).finally(() => {
    if (line.now === run && !line.next) lines.delete(match.id);
  });
  line.next = run;
  return run;
}
