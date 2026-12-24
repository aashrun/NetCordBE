// What a person corrected belongs to a moment of the video, not to a number: when a
// video is read again, the rallies and the shots may be counted differently.

const overlap = (a, b) => Math.min(a.endSec, b.endSec) - Math.max(a.startSec, b.startSec);
const sameRally = (a, b) => overlap(a, b) >= 0.5 * Math.min(a.endSec - a.startSec, b.endSec - b.startSec);

// The corrections of a match, moved from the rallies of the old shots.json to those of the new one.
export function carryOver(match, before, after) {
  const old = before?.rallies || [];
  const now = after?.rallies || [];
  const scoring = match.scoring || {};
  if (!old.length) return { pointCorrections: match.pointCorrections, strokeCorrections: match.strokeCorrections, scoring };

  // Of two old rallies that are one now, the end decides who won and the start what the score was.
  const moved = (said, edge) => {
    const out = {};
    for (const rally of now) {
      const from = old.filter((r) => said[String(r.id)] !== undefined && sameRally(r, rally))
        .sort((a, b) => Math.abs(a[edge] - rally[edge]) - Math.abs(b[edge] - rally[edge]))[0];
      if (from) out[String(rally.id)] = said[String(from.id)];
    }
    return out;
  };
  const pointCorrections = moved(match.pointCorrections || {}, 'endSec');
  const scores = moved(scoring.scores || {}, 'startSec');

  const strokeCorrections = {};
  const shots = now.flatMap((r) => r.shots.map((s, i) => ({ key: `${r.id}:${s.idx ?? i}`, sec: s.timeSec, player: s.player })));
  for (const [key, stroke] of Object.entries(match.strokeCorrections || {})) {
    const [rallyId, idx] = key.split(':').map(Number);
    const shot = old.find((r) => r.id === rallyId)?.shots.find((s, i) => (s.idx ?? i) === idx);
    if (!shot) continue;
    const near = shots.filter((s) => s.player === shot.player && Math.abs(s.sec - shot.timeSec) <= 0.25)
      .sort((a, b) => Math.abs(a.sec - shot.timeSec) - Math.abs(b.sec - shot.timeSec))[0];
    if (near) strokeCorrections[near.key] = stroke;
  }
  return { pointCorrections, strokeCorrections, scoring: scoring.scores ? { ...scoring, scores } : scoring };
}
