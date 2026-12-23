// Progress: a player's matches in a row, what changed, and what to train.

import { buildDrillPlan } from './drills.js';

function playerStats(match, side) {
  const players = match.stats?.players || [];
  return players.find((p) => p.side === side) || null;
}

export function buildProgress(player, matches) {
  const finished = matches
    .filter((m) => m.status === 'done' && m.stats && m.analysisSubject !== 'other')
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  // Matches without a camera report were read by the version that measured
  // distances too long. Mixed in, they would show changes that never happened.
  const done = finished.filter((m) => m.court?.report);

  const series = done
    .map((m) => {
      const s = playerStats(m, m.playerSide);
      if (!s) return null;
      const opponentSide = m.playerSide === 'near' ? 'far' : 'near';
      // the score counts once most rallies have a winner
      const all = m.stats?.pointSummary;
      const pointSummary = all && all.unknown <= 0.3 * (all.near + all.far + all.unknown) ? all : null;
      return {
        matchId: m.id,
        title: m.title,
        date: m.createdAt,
        durationSec: m.meta?.duration_sec ?? null,
        distanceM: s.distance_m,
        distancePerMin: s.distance_m_per_min,
        avgSpeed: s.avg_speed_mps,
        topSpeed: s.top_speed_mps,
        coverage: s.coverage_percent,
        // while the shuttle was in play, where the match has it
        zones: s.in_rallies?.zones || s.zones,
        perRallyM: s.in_rallies && m.stats?.rallies?.count ? Math.round((s.in_rallies.distance_m / m.stats.rallies.count) * 10) / 10 : null,
        pointsWon: pointSummary ? pointSummary[m.playerSide] ?? null : null,
        pointsLost: pointSummary ? pointSummary[opponentSide] ?? null : null,
        strokeMix: m.stats?.strokeSummary?.[m.playerSide] || null,
        rallyCount: m.stats?.rallyCount ?? null,
        calibrationQuality: m.court?.quality ?? null,
      };
    })
    .filter(Boolean);

  const insights = [];
  const latest = series[series.length - 1];

  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : null);
  const trend = (key) => {
    if (series.length < 2) return null;
    const recent = series.slice(-4);
    return pct(recent[recent.length - 1][key], recent[0][key]);
  };

  if (series.length >= 2) {
    for (const [key, label, goodUp] of [
      ['avgSpeed', 'your usual speed on court', true],
      ['topSpeed', 'your fastest moves', true],
    ]) {
      const t = trend(key);
      if (t === null || Math.abs(t) < 15) continue;     // smaller changes are within the measuring error
      const improved = goodUp ? t > 0 : t < 0;
      insights.push({
        kind: improved ? 'improvement' : 'regression',
        metric: key,
        text: `${improved ? 'Faster' : 'Slower'}: ${label} went ${improved ? 'up' : 'down'} ${Math.abs(t)}% over the last ${Math.min(series.length, 4)} matches.`,
      });
    }
  }

  if (latest?.calibrationQuality && latest.calibrationQuality.residual_cm > 15) {
    insights.push({
      kind: 'note',
      metric: 'calibration',
      text: 'In your latest match the court lines do not fit perfectly. Open the match and choose "Fix the court" to get better numbers.',
    });
  }

  // Points trend deserves its own insight when enough rallies were decided.
  const pointsMatches = series.filter((s) => s.pointsWon !== null);
  if (pointsMatches.length >= 2) {
    const totalWon = pointsMatches.reduce((sum, s) => sum + s.pointsWon, 0);
    const totalLost = pointsMatches.reduce((sum, s) => sum + s.pointsLost, 0);
    if (totalWon + totalLost >= 6) {
      insights.push({
        kind: totalWon >= totalLost ? 'improvement' : 'weakness',
        metric: 'point_deficit',
        text: `Rallies over ${pointsMatches.length} matches: ${totalWon} won, ${totalLost} lost.`,
      });
    }
  }

  return {
    player: { id: player.id, name: player.name, handedness: player.handedness, level: player.level },
    matchesAnalyzed: series.length,
    series,
    latest,
    drillPlan: buildDrillPlan(insights, done),
    olderMatches: finished.length - done.length,
    insights,
  };
}
