// Progress computation: turns a player's completed matches into a metric
// time-series, deltas, and rule-based improvement/weakness insights.

import { buildDrillPlan } from './drills.js';

function playerStats(match, side) {
  const players = match.stats?.players || [];
  return players.find((p) => p.side === side) || null;
}

export function buildProgress(player, matches) {
  const done = matches
    .filter((m) => m.status === 'done' && m.stats && m.analysisSubject !== 'other')
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const series = done
    .map((m) => {
      const s = playerStats(m, m.playerSide);
      if (!s) return null;
      const opponentSide = m.playerSide === 'near' ? 'far' : 'near';
      const pointSummary = m.stats?.pointSummary || null;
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
        zones: s.zones,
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
      ['coverage', 'court coverage', true],
      ['distancePerMin', 'work rate (distance per minute)', true],
      ['avgSpeed', 'average movement speed', true],
      ['topSpeed', 'top speed', true],
    ]) {
      const t = trend(key);
      if (t === null || Math.abs(t) < 8) continue;
      const improved = goodUp ? t > 0 : t < 0;
      insights.push({
        kind: improved ? 'improvement' : 'regression',
        metric: key,
        text: `${improved ? 'Up' : 'Down'} ${Math.abs(t)}% - ${label} over your last ${Math.min(series.length, 4)} matches`,
      });
    }
  }

  if (latest?.zones) {
    const z = latest.zones;
    const rear = (z.rear_left ?? 0) + (z.rear_right ?? 0);
    const left = (z.front_left ?? 0) + (z.mid_left ?? 0) + (z.rear_left ?? 0);
    const right = (z.front_right ?? 0) + (z.mid_right ?? 0) + (z.rear_right ?? 0);

    if (rear < 18) {
      insights.push({
        kind: 'weakness',
        metric: 'rear_court',
        text: `Only ${Math.round(rear)}% of time spent in the rear court - likely getting pinned mid-court or avoiding deep clears`,
      });
    }

    const total = left + right;
    if (total > 0) {
      const leftShare = (left / total) * 100;
      const backhand = player.handedness === 'left' ? 'right' : 'left';
      const backhandShare = backhand === 'left' ? leftShare : 100 - leftShare;
      if (backhandShare < 38) {
        insights.push({
          kind: 'weakness',
          metric: 'backhand_side',
          text: `Court positioning skews away from your backhand side (${Math.round(backhandShare)}% of side-to-side time) - common sign of backhand avoidance`,
        });
      }
    }
  }

  if (latest?.calibrationQuality && latest.calibrationQuality.residual_cm > 15) {
    insights.push({
      kind: 'note',
      metric: 'calibration',
      text: `Latest match calibration residual is ${latest.calibrationQuality.residual_cm}cm - re-do the corner calibration for tighter numbers`,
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
        text: `Tracked points across ${pointsMatches.length} matches: ${totalWon} won — ${totalLost} lost`,
      });
    }
  }

  return {
    player: { id: player.id, name: player.name, handedness: player.handedness, level: player.level },
    matchesAnalyzed: series.length,
    series,
    latest,
    drillPlan: buildDrillPlan(insights, done),
    deltas: series.length >= 2
      ? {
          vsPrevious: {
            coverage: pct(latest.coverage, series[series.length - 2].coverage),
            distancePerMin: pct(latest.distancePerMin, series[series.length - 2].distancePerMin),
            avgSpeed: pct(latest.avgSpeed, series[series.length - 2].avgSpeed),
            topSpeed: pct(latest.topSpeed, series[series.length - 2].topSpeed),
          },
          vsFirst: {
            coverage: pct(latest.coverage, series[0].coverage),
            distancePerMin: pct(latest.distancePerMin, series[0].distancePerMin),
            avgSpeed: pct(latest.avgSpeed, series[0].avgSpeed),
            topSpeed: pct(latest.topSpeed, series[0].topSpeed),
          },
        }
      : null,
    insights,
  };
}
