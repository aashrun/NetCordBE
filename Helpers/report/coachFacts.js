// What the coach's note may be about: the rallies, and the habits with how often they were seen.
import { readArtifact } from '../../Utils/paths.js';
import { NO_POINT } from '../reading/told.js';

// Rallies for the coach's note. Stroke names are only passed on where they were
// tested (a high broadcast-like camera); a guess would become confident advice.
export function buildRallyContext(match, shots, points) {
  if (!shots?.rallies?.length) return null;
  const trusted = shots.strokeNames === 'tested';

  const corrections = match.pointCorrections || {};
  const winnerOf = {};
  const summary = { near: 0, far: 0, unknown: 0 };
  for (const p of points?.points || []) {
    const said = corrections[String(p.rallyId)];
    const winner = said === NO_POINT ? null : said ?? p.winner;
    winnerOf[p.rallyId] = winner;
    summary[winner || 'unknown'] += 1;
  }

  const digest = shots.rallies.slice(0, 40).map((rally) => ({
    rally: rally.id + 1,
    durationSec: Math.round((rally.endSec - rally.startSec) * 10) / 10,
    winner: winnerOf[rally.id] || 'unknown',
    shots: rally.shots.length,
    corrected: corrections[String(rally.id)] !== undefined,
    ...(trusted
      ? { sequence: rally.shots.map((s) => `${s.player} ${s.stroke}${s.direction && s.direction !== 'straight' ? ` (${s.direction})` : ''}${s.hand === 'backhand' ? ' [bh]' : ''}`) }
      : {}),
  }));

  return {
    rallyCount: shots.rallies.length,
    shuttleCoverage: shots.shuttleCoverage,
    strokeNames: trusted ? 'tested' : 'guess',
    strokeMix: trusted ? shots.strokeSummary : null,
    pointSummary: points ? summary : null,
    corrected: Object.keys(corrections).length,
    digest,
  };
}

// Compact, evidence-carrying view of brain.json for the report + LLM prompt.
export function buildBrainContext(match, shots) {
  const brain = shots?.strokeNames === 'tested' ? readArtifact(match.id, 'brain.json') : null;
  if (!brain?.players) return null;
  const focusSide = match.playerSide || 'near';
  const oppSide = focusSide === 'near' ? 'far' : 'near';
  const pick = (side) => {
    const p = brain.players[side];
    if (!p) return null;
    const findings = [
      ...(p.movement?.findings || []),
      ...(p.footwork?.findings || []),
      ...(p.technique?.findings || []),
    ].map((f) => ({ text: f.text, evidence: f.evidence, severity: f.severity }));
    return {
      shots: p.shots,
      handedness: p.handedness?.hand || null,
      style: p.style
        ? { primary: p.style.primary, headline: p.style.headline, traits: (p.style.traits || []).slice(0, 3).map((t) => t.text) }
        : null,
      patterns: (p.patterns || [])
        .filter((x) => x.confidence !== 'low')
        .slice(0, 5)
        .map((x) => ({ text: x.text, support: x.support, confidence: x.confidence })),
      predictability: p.predictions?.predictability || null,
      findings: findings.slice(0, 5),
    };
  };
  return {
    focus: pick(focusSide),
    opponent: pick(oppSide),
    gamePlan: (brain.gamePlan?.[focusSide] || []).map((g) => ({ text: g.text, why: g.why })),
    quality: brain.quality || null,
  };
}
