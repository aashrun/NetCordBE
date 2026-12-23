// The match in plain words: what a player wants to know, and only what the
// video can really show.
//
// Every comparison here has to be clearly larger than the measuring error the
// camera report (court.report, NetCordML/services/view_report.py) expects for
// this very camera. If it is not, the report says nothing about it.

const KMH = 3.6;

// Share of the rally time (%) professional singles players spend at the back, measured
// with the same pipeline (six players, three matches). Inside is simply a style; only
// clearly outside is worth a word. The net is left out: they are there for 1 to 5% of
// the time, too little to tell players apart. side: left against right.
export const PRO = { back: [17, 38], clearly: 6, side: 30 };

const num = (v, d = 0) => (v == null || Number.isNaN(Number(v)) ? null : Number(Number(v).toFixed(d)));
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const variance = (a, m = mean(a)) => a.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, a.length - 1);

// "You ran" or "Priya ran": the report talks to the player, or about somebody else.
function voice(match) {
  if (match.analysisSubject === 'other') {
    const name = match.focusLabel || 'The player';
    const his = `${name}${/s$/i.test(name) ? "'" : "'s"}`;
    return { self: false, You: name, you: name, Your: his, your: 'their', them: 'the opponent', Them: 'The opponent', their: "the opponent's" };
  }
  return { self: true, You: 'You', you: 'you', Your: 'Your', your: 'your', them: 'your opponent', Them: 'Your opponent', their: "your opponent's" };
}

export function rallyRows(match, shots, points) {
  const side = match.playerSide || 'near';
  const own = match.stats?.players?.find((p) => p.side === side)?.in_rallies?.distance_per_rally_m || [];
  const other = match.stats?.players?.find((p) => p.side !== side)?.in_rallies?.distance_per_rally_m || [];
  const fixes = match.pointCorrections || {};
  const auto = Object.fromEntries((points?.points || []).map((p) => [p.rallyId, p]));
  return (shots?.rallies || []).map((r, i) => {
    const said = fixes[String(r.id)];
    const winner = said ?? auto[r.id]?.winner ?? null;
    return {
      id: r.id,
      number: i + 1,
      startSec: r.startSec,
      endSec: r.endSec,
      seconds: num(r.endSec - r.startSec, 1),
      shots: r.shots.length,
      winner: winner ? (winner === side ? 'you' : 'them') : null,
      winnerFrom: said ? 'person' : winner ? (auto[r.id].winnerFrom === 'next serve' ? 'serve' : 'video') : null,
      served: r.server ? (r.server === side ? 'you' : 'them') : null,
      youRanM: own[i] ?? null,
      theyRanM: other[i] ?? null,
    };
  });
}

// How far off the numbers may be, for each player. The camera report has it for
// each half of the court; players who changed ends were measured on both.
function expectedErrors(match) {
  const e = match.court?.report?.expected || {};
  const side = match.playerSide || 'near';
  const [mine, other] = [e[side] || {}, e[side === 'near' ? 'far' : 'near'] || {}];
  if (!match.stats?.ends?.changes?.length) return { you: mine, them: other };
  const both = Object.fromEntries(Object.keys({ ...mine, ...other }).filter((k) => mine[k] != null && other[k] != null)
    .map((k) => [k, (mine[k] + other[k]) / 2]));
  return { you: both, them: both };
}

function shares(zones) {
  if (!zones || zones.front_left == null) return null;
  const at = (...k) => k.reduce((s, key) => s + Number(zones[key] || 0), 0);
  return {
    front: num(at('front_left', 'front_right')),
    middle: num(at('mid_left', 'mid_right')),
    back: num(at('rear_left', 'rear_right')),
    left: num(at('front_left', 'mid_left', 'rear_left')),
    right: num(at('front_right', 'mid_right', 'rear_right')),
  };
}

// Difference between two groups of rallies that is too big to be chance.
function realChange(a, b, atLeast) {
  if (a.length < 5 || b.length < 5) return null;
  const [ma, mb] = [mean(a), mean(b)];
  const se = Math.sqrt(variance(a, ma) / a.length + variance(b, mb) / b.length);
  const change = (mb - ma) / Math.max(ma, 1e-6);
  return Math.abs(mb - ma) > 2 * se && Math.abs(change) >= atLeast ? change : null;
}

export function buildPlayerReport(matchLike, shots, points) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const players = match.stats?.players || [];
  const side = match.playerSide || 'near';
  const you = players.find((p) => p.side === side) || null;
  const them = players.find((p) => p.side !== side) || null;
  const v = voice(match);
  const expected = expectedErrors(match);
  const other = side === 'near' ? 'far' : 'near';
  const rallies = rallyRows(match, shots, points);
  const zones = shares(you?.in_rallies?.zones || you?.zones);

  const won = rallies.filter((r) => r.winner === 'you').length;
  const lost = rallies.filter((r) => r.winner === 'them').length;
  const open = rallies.length - won - lost;
  const scoreKnown = rallies.length >= 3 && open <= 0.3 * rallies.length;
  // A few seconds of play show what happened in them, not how somebody plays.
  const playSec = rallies.reduce((s, r) => s + r.seconds, 0);
  const enough = rallies.length ? rallies.length >= 5 && playSec >= 40 : (match.meta?.duration_sec ?? 0) >= 120;

  const ran = you?.in_rallies?.distance_m ?? you?.distance_m ?? null;
  const theyRan = them?.in_rallies?.distance_m ?? them?.distance_m ?? null;
  // the error of a ratio of two distances, doubled; never below a tenth
  const errYou = (expected.you.distance_percent ?? 8) / 100;
  const errThem = (expected.them.distance_percent ?? 8) / 100;
  const margin = Math.max(0.1, 2 * Math.hypot(errYou, errThem));
  const ratio = ran && theyRan && Math.min(ran, theyRan) >= 20 ? ran / theyRan : null;
  const moreYou = enough && ratio && ratio > 1 + margin ? Math.round((ratio - 1) * 100) : null;
  const moreThem = enough && ratio && ratio < 1 / (1 + margin) ? Math.round((1 / ratio - 1) * 100) : null;

  const little = (p) => (p < 1 ? 'hardly any' : `only ${p}%`);
  const notes = [];
  const add = (key, tone, title, text, work) => notes.push({ key, tone, title, text, work: work || null });

  if (moreYou) {
    add('ran_more', 'watch', `${v.You} had to run more`,
      `${v.You} ran ${moreYou}% more than ${v.them}. That usually means the other player decided where the rally went.`,
      'Aim for the corners furthest away from the opponent, and step back to the middle after every shot.');
  } else if (moreThem) {
    add('ran_less', 'good', v.self ? 'You made them run' : `${v.You} made the opponent run`,
      `${v.Them} ran ${moreThem}% more than ${v.you}. That usually means ${v.you} decided where the rally went.`);
  }

  const usual = enough ? zones : null;             // where the player usually stood
  if (usual && usual.back < PRO.back[0] - PRO.clearly) {
    add('rear_court', 'watch', 'Hardly any time at the back',
      `${v.You} spent ${little(zones.back)} of the rally time in the back part of the court. Top players: ${PRO.back[0]} to ${PRO.back[1]}%.`,
      'Move behind the shuttle early on high shots, so it is in front of you when you hit it.');
  } else if (usual && usual.back > PRO.back[1] + PRO.clearly) {
    add('pushed_back', 'watch', 'Pushed to the back',
      `${v.You} spent ${zones.back}% of the rally time in the back part of the court. Top players: ${PRO.back[0]} to ${PRO.back[1]}%.`,
      'After a shot from the back, step forward to the middle right away.');
  }
  if (usual && Math.abs(usual.left - usual.right) > PRO.side) {
    const more = zones.left > zones.right ? 'left' : 'right';
    add('side_bias', 'watch', `Mostly on the ${more} side`,
      `${v.You} spent ${Math.max(zones.left, zones.right)}% of the rally time on ${v.your} ${more} side, so the other side is open more often.`,
      'Come back to the centre line after every shot, not to where the last shot was played.');
  }

  const timed = rallies.filter((r) => r.youRanM != null && r.seconds >= 2);
  if (timed.length >= 15) {
    const third = Math.floor(timed.length / 3);
    const pace = (rows) => rows.map((r) => r.youRanM / r.seconds);
    const change = realChange(pace(timed.slice(0, third)), pace(timed.slice(-third)), 0.1);
    if (change != null && change < 0) {
      add('tired', 'watch', 'Slower at the end',
        `In the last third of the rallies ${v.you} moved ${Math.round(-change * 100)}% slower than in the first third.`,
        'Train short, fast bursts with short breaks, so the end of a match feels like the start.');
    } else if (change != null) {
      add('fresh', 'good', 'Still fast at the end',
        `In the last third of the rallies ${v.you} moved ${Math.round(change * 100)}% faster than in the first third.`);
    }
  }

  const decided = rallies.filter((r) => r.winner);
  const wins = (rows) => rows.filter((r) => r.winner === 'you').length;
  const count = (rows) => `${wins(rows)} of ${rows.length}`;
  // Which of two kinds of rallies went better, if the difference is too big to be chance.
  const better = (a, b) => {
    if (a.length < 6 || b.length < 6) return null;
    const [p, q] = [wins(a) / a.length, wins(b) / b.length];
    const se = Math.sqrt((p * (1 - p)) / a.length + (q * (1 - q)) / b.length);
    if (Math.abs(p - q) < 0.25 || Math.abs(p - q) <= 1.6 * se) return null;
    return p > q ? 'first' : 'second';
  };
  if (decided.length >= 12) {
    const middle = [...decided].map((r) => r.shots).sort((a, b) => a - b)[Math.floor(decided.length / 2)];
    const long = decided.filter((r) => r.shots >= middle);
    const short = decided.filter((r) => r.shots < middle);
    const which = better(long, short);
    if (which) {
      add(which === 'first' ? 'short_rallies' : 'long_rallies', 'watch', `Better in ${which === 'first' ? 'long' : 'short'} rallies`,
        `${v.You} won ${count(long)} rallies with ${middle} or more shots, and ${count(short)} of the shorter ones.`,
        which === 'first'
          ? 'The first four shots cost points: practise the serve, the return and the shot after it.'
          : 'Long rallies cost points: be patient, play high and deep when under pressure, and wait for a short shot.');
    }
  }
  const serving = decided.filter((r) => r.served === 'you');
  const receiving = decided.filter((r) => r.served === 'them');
  const start = better(serving, receiving);
  if (start) {
    const bad = start === 'first' ? 'return' : 'serve';
    add(`${bad}_loses`, 'watch', start === 'first' ? 'Better when serving' : 'Better when receiving',
      `${v.You} won ${count(serving)} rallies on ${v.your} own serve, and ${count(receiving)} when ${v.them} served.`,
      bad === 'return'
        ? 'Practise the return: move in early, take the serve high, and place it away from the middle.'
        : 'Practise the serve and the shot after it: low and close to the net, or high to the back line, and then be ready.');
  }

  let headline;
  if (!you) headline = 'We could not follow the player well enough in this video.';
  else if (scoreKnown) headline = `${v.You} won ${won} of ${won + lost} rallies.`;
  else if (moreThem) headline = `${v.You} made ${v.them} run ${moreThem}% more.`;
  else if (moreYou) headline = `${v.You} ran ${moreYou}% more than ${v.them}.`;
  else if (rallies.length && !enough) headline = `A short clip with ${rallies.length === 1 ? 'one rally' : `${rallies.length} rallies`}.`;
  else if (rallies.length) headline = `${rallies.length} rallies, and both players ran about the same.`;
  else headline = `${v.You} ran ${num(ran)} metres.`;

  const mix = shots?.strokeSummary;
  const strokeNames = shots?.strokeNames || (shots ? 'guess' : null);
  const topStrokes = (s) => Object.entries(mix?.[s] || {}).filter(([k]) => k !== 'unclear').sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  return {
    version: 1,
    // matches made before the camera report and the rally numbers existed
    outdated: Boolean(you) && (!match.court?.report || (rallies.length > 0 && !you.in_rallies)),
    self: v.self,
    name: v.self ? match.player?.name || null : match.focusLabel || null,
    headline,
    enough,
    facts: {
      ranM: num(ran),
      theyRanM: num(theyRan),
      perRallyM: rallies.length && you?.in_rallies ? num(you.in_rallies.distance_m / rallies.length, 1) : null,
      topKmh: you ? num((you.in_rallies?.top_speed_mps ?? you.top_speed_mps) * KMH, 1) : null,
      theirTopKmh: them ? num((them.in_rallies?.top_speed_mps ?? them.top_speed_mps) * KMH, 1) : null,
      rallies: rallies.length,
      playSec: match.stats?.rallies?.seconds ?? null,
      averageShots: match.stats?.rallies?.average_shots ?? null,
      mostShots: rallies.length ? Math.max(...rallies.map((r) => r.shots)) : null,
      longestSec: rallies.length ? Math.max(...rallies.map((r) => r.seconds)) : null,
      inRallies: Boolean(you?.in_rallies),
    },
    zones,
    theirZones: shares(them?.in_rallies?.zones || them?.zones),
    score: {
      won, lost, open, known: scoreKnown,
      serving: { won: wins(serving), of: serving.length }, receiving: { won: wins(receiving), of: receiving.length },
    },
    expected,
    notes,
    rallies,
    strokes: { trusted: strokeNames === 'tested', you: topStrokes(side), them: topStrokes(other) },
  };
}
