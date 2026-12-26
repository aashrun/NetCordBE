// The match in plain words: what a player wants to know, and only what the video can really show.
// The sentences come from headline.js, movementNotes.js, rallyNotes.js and mistakeNotes.js.
import { headline } from './headline.js';
import { readFile } from '../reading/matchFiles.js';
import { mistakeNotes } from './mistakeNotes.js';
import { movementNotes } from './movementNotes.js';
import { num } from './numbers.js';
import { rallyNotes } from './rallyNotes.js';
import { rallyRows } from './rallyRows.js';
import { gamesOf, isSure } from './scoreLine.js';
import { voice } from './voice.js';
import { nextSteps } from '../training/nextSteps.js';

const KMH = 3.6;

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

// By how many % one of the two ran more, if that is clearly more than the error of the ratio
// of two distances (doubled; never below a tenth).
function whoRanMore(ran, theyRan, expected) {
  const margin = Math.max(0.1, 2 * Math.hypot((expected.you.distance_percent ?? 8) / 100, (expected.them.distance_percent ?? 8) / 100));
  const ratio = ran && theyRan && Math.min(ran, theyRan) >= 20 ? ran / theyRan : null;
  return {
    you: ratio && ratio > 1 + margin ? Math.round((ratio - 1) * 100) : null,
    them: ratio && ratio < 1 / (1 + margin) ? Math.round((1 / ratio - 1) * 100) : null,
  };
}

// Of the rallies that gave a point, as in the comparison with the best (NetCordML/match/level.py).
function averageShots(rallies) {
  const counted = rallies.filter((r) => r.point);
  return counted.length ? num(counted.reduce((sum, r) => sum + r.shots, 0) / counted.length, 1) : null;
}

// The report of a match, from the files the video reader left for it.
export const reportOf = (match) =>
  buildPlayerReport(match, {
    shots: readFile(match, 'shots.json'), points: readFile(match, 'points.json'), book: readFile(match, 'match.json'), skills: readFile(match, 'skills.json'),
  });

export function buildPlayerReport(matchLike, { shots = null, points = null, book = null, skills = null } = {}) {
  const match = typeof matchLike.toJSON === 'function' ? matchLike.toJSON() : matchLike;
  const players = match.stats?.players || [];
  const side = match.playerSide || 'near';
  const you = players.find((p) => p.side === side) || null;
  const them = players.find((p) => p.side !== side) || null;
  const v = voice(match);
  const expected = expectedErrors(match);
  const rallies = rallyRows(match, { shots, points, book });
  const games = gamesOf(match, book);
  const zones = shares(you?.in_rallies?.zones || you?.zones);

  const won = rallies.filter((r) => r.winner === 'you').length;
  const lost = rallies.filter((r) => r.winner === 'them').length;
  const open = rallies.filter((r) => !r.winner && r.point !== false).length;
  const scoreKnown = rallies.length >= 3 && open <= 0.3 * rallies.length;
  // A few seconds of play show what happened in them, not how somebody plays.
  const playSec = rallies.reduce((s, r) => s + r.seconds, 0);
  const enough = rallies.length ? rallies.length >= 5 && playSec >= 40 : (match.meta?.duration_sec ?? 0) >= 120;

  const ran = you?.in_rallies?.distance_m ?? you?.distance_m ?? null;
  const theyRan = them?.in_rallies?.distance_m ?? them?.distance_m ?? null;
  const more = enough ? whoRanMore(ran, theyRan, expected) : { you: null, them: null };
  const on = (who) => {
    const rows = rallies.filter((r) => r.winner && r.served === who);
    return { won: rows.filter((r) => r.winner === 'you').length, of: rows.length };
  };

  const mix = shots?.strokeSummary;
  const topStrokes = (s) => Object.entries(mix?.[s] || {}).filter(([k]) => k !== 'unclear').sort((a, b) => b[1] - a[1]).slice(0, 4)
    .map(([name, count]) => ({ name, count }));

  const notes = [
    ...mistakeNotes(book, side, v),
    ...movementNotes({ more, zones: enough ? zones : null, rallies, v }),
    ...rallyNotes({ rallies, v }),
  ];

  return {
    version: 3,
    // matches made before the camera report and the rally numbers existed
    outdated: Boolean(you) && (!match.court?.report || (rallies.length > 0 && !you.in_rallies)),
    self: v.self,
    name: v.self ? match.player?.name || null : match.focusLabel || null,
    headline: headline({ games, won, lost, scoreKnown, more, rallies: rallies.length, enough, ran: num(ran), seen: Boolean(you), v }),
    enough,
    facts: {
      ranM: num(ran),
      theyRanM: num(theyRan),
      perRallyM: rallies.length && you?.in_rallies ? num(you.in_rallies.distance_m / rallies.length, 1) : null,
      topKmh: you ? num((you.in_rallies?.top_speed_mps ?? you.top_speed_mps) * KMH, 1) : null,
      theirTopKmh: them ? num((them.in_rallies?.top_speed_mps ?? them.top_speed_mps) * KMH, 1) : null,
      rallies: rallies.length,
      playSec: match.stats?.rallies?.seconds ?? null,
      averageShots: averageShots(rallies) ?? match.stats?.rallies?.average_shots ?? null,
      mostShots: rallies.length ? Math.max(...rallies.map((r) => r.shots)) : null,
      longestSec: rallies.length ? Math.max(...rallies.map((r) => r.seconds)) : null,
      inRallies: Boolean(you?.in_rallies),
    },
    zones,
    theirZones: shares(them?.in_rallies?.zones || them?.zones),
    score: { won, lost, open, known: scoreKnown, serving: on('you'), receiving: on('them'), games, sure: isSure(games) },
    expected,
    notes,
    steps: nextSteps({ player: skills?.players?.[side], notes, book, side }),
    rallies,
    // strokes worth a look, those somebody has looked at, and how many of them the reader had right
    check: { open: book?.quality?.check || 0, checked: book?.quality?.checked || 0, right: book?.quality?.right || 0 },
    strokes: { trusted: (shots?.strokeNames || 'guess') === 'tested', you: topStrokes(side), them: topStrokes(side === 'near' ? 'far' : 'near') },
  };
}
