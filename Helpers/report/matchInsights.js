// What is kept with a match when it has been read: both players in numbers, what stands out, and the coach's note.
import { readArtifact } from '../../Utils/paths.js';
import { buildBrainContext, buildRallyContext } from './coachFacts.js';
import { fetchCoachNote } from './coachNote.js';
import { buildPlayerReport } from './playerReport.js';
import { profilePlayer } from './profile.js';

export async function buildMatchInsightReport(matchLike) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const shots = readArtifact(match.id, 'shots.json');
  const points = readArtifact(match.id, 'points.json');
  const plain = buildPlayerReport(match, { shots, points, book: readArtifact(match.id, 'match.json') });
  const profiles = (match.stats?.players || []).map((player) => profilePlayer(match, player));
  const focus = profiles.find((player) => player.side === match.playerSide) || profiles[0] || null;
  const rallyContext = buildRallyContext(match, shots, points);
  const brainContext = buildBrainContext(match, shots);

  const report = {
    version: 4,
    generatedAt: new Date().toISOString(),
    scope: 'singles',
    analysisSubject: match.analysisSubject || 'self',
    identityMethod: match.identityMethod || 'side_selection',
    focusSide: match.playerSide,
    focusLabel: focus?.label || match.focusLabel || null,
    summary: plain.headline,
    players: profiles,
    // read by the training plan (drills.js)
    weaknesses: plain.notes.filter((n) => n.tone === 'watch').map((n) => ({ metric: n.key, severity: 'medium', text: n.text, evidence: null })),
    rallies: rallyContext
      ? {
          count: rallyContext.rallyCount,
          pointSummary: rallyContext.pointSummary,
          strokeMix: rallyContext.strokeMix,
          shuttleCoverage: rallyContext.shuttleCoverage,
        }
      : null,
    brain: brainContext,
    coach: null,
    source: 'local',
  };

  try {
    const coach = await fetchCoachNote(plain, rallyContext, brainContext);
    if (coach) {
      report.coach = coach;
      report.source = 'openrouter';
    }
  } catch (error) {
    // The report is complete without the note.
    console.error(`Coach note unavailable: ${error.message}`);
    report.source = 'local_with_openrouter_error';
  }

  return report;
}
