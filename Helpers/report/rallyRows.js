// One row for every rally of a match, for the player it is about: when, how long, who served, who won
// it and what the score was. From the book of the match (match.json, NetCordML/match/book.py); matches
// that an older NetCord read have none, their rows go without a score.
import { num } from './numbers.js';
import { forPlayer } from '../reading/told.js';

function metres(match, side) {
  const of = (own) => match.stats?.players?.find((p) => (p.side === side) === own)?.in_rallies?.distance_per_rally_m || [];
  return { mine: of(true), theirs: of(false) };
}

function fromBook(match, book, side, who) {
  const said = match.pointCorrections || {};
  return book.points.map((p, i) => ({
    id: p.id,
    number: i + 1,
    startSec: p.startSec,
    endSec: p.endSec,
    seconds: num(p.sec, 1),
    shots: p.strokes.length,
    winner: who(p.winner),
    winnerFrom: said[String(p.id)] ? 'person' : p.winner ? 'score' : null,
    winnerSure: p.winnerSure,
    served: who(p.server),
    game: p.game,
    before: forPlayer(p.before, side),
    after: forPlayer(p.after, side),
    scoreSure: p.scoreSure,
    point: p.point,
    youRanM: num(p.metres?.[side], 1),
    theyRanM: num(p.metres?.[side === 'near' ? 'far' : 'near'], 1),
  }));
}

function fromShots(match, shots, points, side, who) {
  const { mine, theirs } = metres(match, side);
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
      winner: who(winner),
      winnerFrom: said ? 'person' : winner ? (auto[r.id].winnerFrom === 'next serve' ? 'serve' : 'video') : null,
      served: who(r.server),
      youRanM: mine[i] ?? null,
      theyRanM: theirs[i] ?? null,
    };
  });
}

export function rallyRows(match, { shots, points, book } = {}) {
  const side = match.playerSide || 'near';
  const who = (name) => (['near', 'far'].includes(name) ? (name === side ? 'you' : 'them') : null);
  return book?.points?.length ? fromBook(match, book, side, who) : fromShots(match, shots, points, side, who);
}
