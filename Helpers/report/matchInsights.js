// What is kept with a match when it has been read: both players in numbers and what stands out. Nobody waits for the coach's
// note, which takes some seconds: addCoachNote() brings it to the report later.
import { readArtifact } from '../../Utils/paths.js';
import { buildBrainContext, buildRallyContext } from './coachFacts.js';
import { coachIsThere, fetchCoachNote } from './coachNote.js';
import { buildPlayerReport } from './playerReport.js';
import { profilePlayer } from './profile.js';

function factsOf(matchLike) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const [shots, points, book, skills] = ['shots', 'points', 'match', 'skills'].map((name) => readArtifact(match.id, `${name}.json`));
  const plain = buildPlayerReport(match, { shots, points, book, skills });
  const strong = skills?.players?.[match.playerSide || 'near']?.strong || [];
  return {
    match,
    plain,
    wentWell: [...strong.map((s) => s.say), ...plain.notes.filter((n) => n.tone === 'good').map((n) => n.text)],
    rallies: buildRallyContext(match, shots, points),
    brain: buildBrainContext(match, shots),
  };
}

export function buildMatchInsightReport(matchLike) {
  const { match, plain, rallies, brain } = factsOf(matchLike);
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
    summary: plain.headline,
    players: profiles,
    rallies: rallies
      ? {
          count: rallies.rallyCount,
          pointSummary: rallies.pointSummary,
          strokeMix: rallies.strokeMix,
          shuttleCoverage: rallies.shuttleCoverage,
        }
      : null,
    brain,
    coach: null,
    source: 'local',
  };
}

const writing = new Map(); // match id -> the note that is being written for it
const asked = new Set(); // matches the coach was asked about since the backend started
export const noteComes = (match) => writing.has(match.id);

// Never throws: the report is complete without the note.
export async function addCoachNote(match) {
  const { id, playerSide } = match;
  const mine = Symbol(id);
  writing.set(id, mine);
  asked.add(id);
  try {
    const { plain, wentWell } = factsOf(match);
    const coach = await fetchCoachNote(plain, wentWell);
    await match.reload();
    // turned around in the meantime: this note is about the other player
    if (coach && match.playerSide === playerSide) {
      await match.update({ aiInsights: { ...match.aiInsights, coach, source: 'openrouter' }, aiInsightsStatus: 'openrouter' });
    }
  } catch (error) {
    console.error(`No coach's note for ${id}: ${error.message}`);
  } finally {
    if (writing.get(id) === mine) writing.delete(id);
  }
}

// Somebody opens a match that never got its note (no internet at that time, or it was brought in from elsewhere): asked for once more.
export function addMissingNote(match) {
  if (coachIsThere() && !match.aiInsights?.coach && !asked.has(match.id)) addCoachNote(match);
}
