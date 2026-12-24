// One player in numbers: metres, speeds, and the share of time in each part of the court.
function round(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Number(Number(value).toFixed(digits));
}

function zoneTotal(zones, keys) {
  return round(keys.reduce((sum, key) => sum + Number(zones?.[key] || 0), 0), 1);
}

function playerLabel(match, player) {
  if (!player) return 'Unknown player';
  if (player.side === match.playerSide) {
    if (match.analysisSubject === 'self') return match.player?.name || 'You';
    return match.focusLabel || 'Focus player';
  }
  return 'Opponent';
}

export function profilePlayer(match, player) {
  const zones = player?.zones || {};
  const left = zoneTotal(zones, ['front_left', 'mid_left', 'rear_left']);
  const right = zoneTotal(zones, ['front_right', 'mid_right', 'rear_right']);
  const front = zoneTotal(zones, ['front_left', 'front_right']);
  const mid = zoneTotal(zones, ['mid_left', 'mid_right']);
  const rear = zoneTotal(zones, ['rear_left', 'rear_right']);
  const sideGap = left !== null && right !== null ? round(Math.abs(left - right), 1) : null;

  return {
    id: player.id,
    side: player.side,
    label: playerLabel(match, player),
    coveragePercent: round(player.coverage_percent),
    distanceM: round(player.distance_m),
    workRateMPerMin: round(player.distance_m_per_min),
    avgSpeedMps: round(player.avg_speed_mps),
    topSpeedMps: round(player.top_speed_mps),
    presence: round((player.presence || 0) * 100),
    zones: {
      front,
      mid,
      rear,
      left,
      right,
      sideGap,
      raw: zones,
    },
  };
}
