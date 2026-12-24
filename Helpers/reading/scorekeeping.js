// The score of a match, worked out once more after somebody put something right. The video is not
// looked at again: it takes seconds, so the person can wait for the new report.
import { hasFile, readFile, writeFile } from './matchFiles.js';
import { runPipeline } from './pipeline.js';
import { toldFor } from './told.js';

const NEEDED = ['rallies.json', 'first_look.json', 'ends.json', 'positions.json', 'stats.json'];
const busy = new Map(); // match id -> the last score that is being worked out for it

export const canKeepScore = (match) => NEEDED.every((name) => hasFile(match, name));

async function workOut(match) {
  writeFile(match, 'told.json', toldFor(match));
  const { ok, problem, log } = await runPipeline(match, 'score');
  if (!ok) {
    console.error(`[${match.id}/score] failed\n${log}`);
    return { error: problem?.message || 'The score could not be worked out. Please try again.' };
  }
  const stats = readFile(match, 'stats.json');
  await match.update({ stats });
  return { stats };
}

// One after the other for each match: two quick corrections must not write the same files at once.
export function keepScore(match) {
  const before = busy.get(match.id) || Promise.resolve();
  const now = before.catch(() => {}).then(() => workOut(match));
  busy.set(match.id, now);
  return now.finally(() => {
    if (busy.get(match.id) === now) busy.delete(match.id);
  });
}
