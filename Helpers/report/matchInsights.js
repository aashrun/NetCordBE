// What is kept with a match when it has been read: both players in numbers and what stands out.
import { readArtifact } from '../../Utils/paths.js';
import { buildBrainContext, buildRallyContext } from './coachFacts.js';
import { buildPlayerReport } from './playerReport.js';
import { profilePlayer } from './profile.js';

export function buildMatchInsightReport(matchLike) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const [shots, points, book, skills] = ['shots', 'points', 'match', 'skills'].map((name) => readArtifact(match.id, `${name}.json`));
  const rallies = buildRallyContext(match, shots, points);
  const profiles = (match.stats?.players || []).map((player) => profilePlayer(match, player));
  const focus = profiles.find((player) => player.side === match.playerSide) || profiles[0] || null;
  return {
    version: 4,
    generatedAt: new Date().toISOString(),
    scope: 'singles',
    analysisSubject: match.analysisSubject || 'self',
    identityMethod: match.identityMethod || 'side_selection',
    focusSide: match.playerSide,
    focusLabel: focus?.label || match.focusLabel || null,
    summary: buildPlayerReport(match, { shots, points, book, skills }).headline,
    players: profiles,
    rallies: rallies
      ? {
          count: rallies.rallyCount,
          pointSummary: rallies.pointSummary,
          strokeMix: rallies.strokeMix,
          shuttleCoverage: rallies.shuttleCoverage,
        }
      : null,
    brain: buildBrainContext(match, shots),
    source: 'local',
  };
}
