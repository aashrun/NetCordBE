// A match the way the pages need it. holder: whose key the addresses of its files carry (Helpers/fileKeys.js).
import { artifactUrls } from './reading/matchFiles.js';
import { canKeepScore } from './reading/scorekeeping.js';
import { noteComes } from './report/matchInsights.js';
import { reportOf } from './report/playerReport.js';
import { OWN } from './fileKeys.js';

export function shownMatch(match, holder = OWN) {
  const { videoPath: _, ...result } = match.toJSON();
  const own = holder === OWN;
  if (!own) for (const key of ['filename', 'error', 'progressDetail', 'aiInsightsStatus']) delete result[key];
  return {
    ...result,
    report: match.status === 'done' ? reportOf(match) : null,
    noteComes: own && noteComes(match), // the coach's note is being written: ask again
    canKeepScore: own && match.status === 'done' && canKeepScore(match), // false: read by an older NetCord
    artifacts: artifactUrls(match, holder),
  };
}

// One line in a list of matches.
export function listedMatch(match, holder = OWN) {
  return { ...match.toJSON(), thumb: artifactUrls(match, holder, ['thumb']).thumb };
}
